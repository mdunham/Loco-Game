import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CROSSING_PATTERN, hornSounding, playHornPattern } from '../audio/horns';
import { Ambience } from '../audio/ambience';
import { nextWeather, readWeather, WEATHER_LABEL, writeWeather, type Weather } from './weather';
import { TrainSound } from '../audio/trainAudio';
import { ENGINES, type EngineId } from '../content/engines';
import { VEHICLES, isLoco } from '../content/rollingStock';
import { SWITCH_NAMES } from '../content/sandboxLayout';
import { allPlacements, crossingActive, crossingSpots } from '../sim/sandbox/crossings';
import { checkJobs, describeJob, industryOf, jobProgress, JOBS } from '../sim/sandbox/jobs';
import { SANDBOX_NET as NET, initialSandbox } from '../content/sandboxSetup';
import type { CameraMode } from '../render/SandboxScene';
import type { EngineFx } from '../render/trainRig';
import { MPS_TO_MPH } from '../sim/drive';
import { divergingSide, flip, locPose, routePoints, switchAhead, type SwitchAhead } from '../sim/sandbox/network';
import {
  leadingEnd, placeVehicles, playerLoco, playerTrain, stepSandbox, swapLoco, switchLocked, throwSwitch, uncouple,
  type Controls, type SandboxState,
} from '../sim/sandbox/physics';
import { SANDBOX_SLOT } from '../save/sandboxSchema';
import { loadSlot, writeSlot } from '../save/storage';
import { useGame } from '../state/store';
import { EngineIcon, EngineShed } from './EngineShed';
import { HornButton } from './HornButton';
import { Lever, type LeverStop } from './Lever';
import { LoadingScreen } from './LoadingScreen';
import { FLUSH_EVERY, MeterCounter } from '../net/meters';
import { DYN_TIP, DYN_TIP_KEY, markTutorialSeen, nextStep, stepsFor, tutorialSeen, type TutorialTarget } from './tutorial';
import { loadControlMode, newPedals, saveControlMode, simpleControls, type ControlMode, type Pedals } from './simpleDrive';

const SandboxScene = lazy(() => import('../render/SandboxScene').then((m) => ({ default: m.SandboxScene })));

function loadWorld(store: Storage | ReturnType<typeof useGame.getState>['store']): { state: SandboxState; problem: string | null } {
  const r = loadSlot(store, SANDBOX_SLOT);
  if (r.status === 'ok') return { state: r.data, problem: null };
  if (r.status === 'empty') return { state: initialSandbox('road'), problem: null };
  return { state: initialSandbox('road'), problem: r.status === 'future' ? 'Your sandbox was saved by a newer version of Loco.' : 'Your saved sandbox could not be read.' };
}

interface Hud {
  mph: number;
  grade: number;
  trainBrake: number;
  indepBrake: number;
  slipping: boolean;
  /** AC traction control holding at the adhesion limit. */
  creep: boolean;
  /** Load meter, amps (negative while dynamic braking). */
  amps: number;
  /** Trailing tonnage behind (or ahead of) the engine, tonnes. */
  tons: number;
  ahead: SwitchAhead | null;
  aheadLocked: boolean;
  stopped: boolean;
  consist: { id: number; kind: string }[];
  loco: EngineId;
  tick: number;
  /** Snapshot of the world for rendering UI (the live state stays in a ref). */
  state: SandboxState;
}

const THROTTLE_STOPS: LeverStop[] = [...[8, 7, 6, 5, 4, 3, 2, 1].map((n): LeverStop => ({ label: String(n), tone: 'power' })), { label: 'IDLE' }];
/** Engines with a dynamic brake get a combined handle: power up top, idle, then four dynamic-brake steps below. */
const DYN_STEPS = 4;
const THROTTLE_DB_STOPS: LeverStop[] = [...THROTTLE_STOPS, ...Array.from({ length: DYN_STEPS }, (_, i): LeverStop => ({ label: `B${i + 1}`, tone: 'brake' }))];
/** Where the station sounds come from: Ember Tank's depot and the Coldwater team track (offsets from a track node, metres). */
const DEPOT_SPOTS = [{ node: 'M2', dx: 0, dz: -13 }, { node: 'CE', dx: -30, dz: 5.5 }];
const TB_VALUES = [0, 0.15, 0.3, 0.5, 0.75, 1];
const TB_STOPS: LeverStop[] = [{ label: 'REL' }, { label: 'MIN' }, { label: '30' }, { label: '50' }, { label: '75' }, { label: 'FULL', tone: 'brake' }, { label: 'EMER', tone: 'danger' }];
const IB_VALUES = [0, 0.25, 0.5, 0.75, 1];
const IB_STOPS: LeverStop[] = [{ label: 'REL' }, { label: '25' }, { label: '50' }, { label: '75' }, { label: 'FULL', tone: 'brake' }];
const REV_STOPS: LeverStop[] = [{ label: 'FWD' }, { label: 'N' }, { label: 'REV' }];
const nearest = (vals: number[], v: number) => vals.reduce((best, x, i) => (Math.abs(x - v) < Math.abs(vals[best]! - v) ? i : best), 0);

/** Axle positions behind the train's front, for rail-joint clicks. */
function axleOffsets(kinds: string[]): number[] {
  const out: number[] = [];
  let off = 0;
  for (const k of kinds) {
    const len = VEHICLES[k as keyof typeof VEHICLES].length;
    for (const truck of [1.9, len - 1.9]) out.push(off + truck - 0.9, off + truck + 0.9);
    off += len + 0.6;
  }
  return out;
}

/** Consecutive cars of the same kind, so a long unit train shows as one chip. */
function groupConsist(consist: { id: number; kind: string }[]): { kind: string; start: number; count: number }[] {
  const out: { kind: string; start: number; count: number }[] = [];
  consist.forEach((v, i) => {
    const last = out[out.length - 1];
    if (last && last.kind === v.kind && !isLoco(v.kind as never)) last.count++;
    else out.push({ kind: v.kind, start: i, count: 1 });
  });
  return out;
}

const CAMERAS: CameraMode[] = ['chase', 'cab', 'orbit'];
const CAMERA_LABEL: Record<CameraMode, string> = { chase: 'Chase cam', cab: 'Cab view', orbit: 'Orbit (drag)' };

export function Sandbox() {
  const { go, store, profile } = useGame();
  const reducedMotion = profile.settings.reducedMotion;
  const initial = useMemo(() => loadWorld(store), [store]);
  const simRef = useRef<SandboxState>(initial.state);
  const speedRef = useRef(0);
  const fxRef = useRef<EngineFx>({ load: 0, dyn: 0, horn: false });
  /** Simple (gas and brake pedals) or advanced (cab levers); null until the player picks on first play. */
  const [mode, setModeState] = useState<ControlMode | null>(() => loadControlMode(store));
  const modeRef = useRef(mode);
  const startDir = initial.state.controls.reverser === -1 ? -1 : 1;
  const pedalsRef = useRef<Pedals>(newPedals(startDir));
  const [pedalView, setPedalView] = useState<Pick<Pedals, 'gas' | 'brake' | 'direction'>>(() => ({ gas: false, brake: false, direction: startDir }));
  const joltRef = useRef(0);
  const [controls, setControls] = useState<Controls>(() => ({ ...initial.state.controls, emergency: false, sand: false }));
  const controlsRef = useRef(controls);
  const [camera, setCamera] = useState<CameraMode>('chase');
  /** Map: hidden, small corner map, or a big one for throwing switches. */
  const [mapMode, setMapMode] = useState<'off' | 'small' | 'big'>('small');
  const [weather, setWeather] = useState<Weather>(() => readWeather(store));
  const [lightning, setLightning] = useState(0);
  const weatherRef = useRef(weather);
  const cycleMap = useCallback(() => setMapMode((m) => (m === 'off' ? 'small' : m === 'small' ? 'big' : 'off')), []);
  const [toast, setToast] = useState<string | null>(initial.problem);
  const [hud, setHud] = useState<Hud | null>(null);
  const [bell, setBell] = useState(false);
  const [shedOpen, setShedOpen] = useState(false);
  /** Which folded run of identical cars is opened up in the consist strip. */
  const [openRun, setOpenRun] = useState<number | null>(null);
  const [tutStep, setTutStep] = useState<number | null>(() => (tutorialSeen(store) ? null : 0));
  const [dynTipSeen, setDynTipSeen] = useState(() => tutorialSeen(store, DYN_TIP_KEY));
  const tutRef = useRef(tutStep);
  useEffect(() => {
    tutRef.current = tutStep;
  }, [tutStep]);
  const saveBlocked = useRef(initial.problem !== null);
  const sound = useRef<TrainSound | null>(null);
  const soundLoco = playerLoco(hud?.state ?? initial.state);

  // Running sounds follow the active engine.
  useEffect(() => {
    const snd = TrainSound.create(soundLoco);
    sound.current = snd;
    return () => {
      snd?.dispose();
      if (sound.current === snd) sound.current = null;
    };
  }, [soundLoco]);
  useEffect(() => {
    sound.current?.setBell(bell);
  }, [bell, soundLoco]);
  const time = hud?.state.time ?? initial.state.time;
  const ambience = useRef<Ambience | null>(null);
  useEffect(() => {
    const a = Ambience.create(simRef.current.time);
    ambience.current = a;
    if (a) {
      a.setWeather(weatherRef.current);
      a.onLightning = (k) => {
        setLightning(k);
        window.setTimeout(() => setLightning(0), 160);
      };
    }
    return () => {
      a?.dispose();
      if (ambience.current === a) ambience.current = null;
    };
  }, []);
  useEffect(() => {
    ambience.current?.setTime(time);
  }, [time]);
  useEffect(() => {
    weatherRef.current = weather;
    ambience.current?.setWeather(weather);
    writeWeather(store, weather);
  }, [weather, store]);

  useEffect(() => {
    controlsRef.current = controls;
  }, [controls]);

  const flash = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 2500);
  }, []);

  const save = useCallback(() => {
    if (saveBlocked.current) return;
    try {
      writeSlot(store, SANDBOX_SLOT, { ...simRef.current, controls: { ...controlsRef.current, emergency: false, sand: false } });
    } catch {
      /* storage full or blocked: keep driving */
    }
  }, [store]);

  // Simulation loop.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let hudT = 0;
    let saveT = 0;
    let tick = 0;
    let lastHeading: number | null = null;
    let curvature = 0;
    let axleKey = '';
    const spots = crossingSpots(NET);
    let heard = spots.map(() => ({ active: false, dist: Infinity }));
    const depots = DEPOT_SPOTS.map((d) => NET.nodes.get(d.node)).flatMap((n, i) => (n ? [{ x: n.x + DEPOT_SPOTS[i]!.dx, z: n.z + DEPOT_SPOTS[i]!.dz }] : []));
    let depotDist = Infinity;
    let axles: number[] = [];
    let lastSlackToast = 0;
    let lastSlip = false;
    // Meters driven, for the shared counter on the title screen.
    const meters = new MeterCounter();
    let metersAcc = 0;
    let flushT = 0;
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      if (modeRef.current === 'simple') {
        // Pedals stand in for the cab controls; the sim is the same in both modes.
        const pt = playerTrain(simRef.current);
        const sr = simpleControls(pedalsRef.current, dt, {
          speed: pt.speed, hasDynamic: ENGINES[playerLoco(simRef.current)].drive.dynamicBrake > 0, slipping: lastSlip,
        });
        pedalsRef.current = sr.pedals;
        controlsRef.current = sr.controls;
      }
      const r = stepSandbox(NET, simRef.current, controlsRef.current, dt);
      lastSlip = r.events.slipping || !!r.events.creep;
      simRef.current = r.state;
      const t = playerTrain(r.state);
      speedRef.current = t.speed;
      metersAcc += Math.abs(t.speed) * dt;
      if (r.events.coupled) {
        flash(r.events.coupled.hard ? `Hard coupling! ${r.events.coupled.cars} car(s) attached. Ease in slower.` : `Coupled ${r.events.coupled.cars} car(s).`);
        sound.current?.clank(r.events.coupled.hard ? 1 : 0.65, Math.min(4, r.events.coupled.cars));
      }
      if (r.events.bufferHit) {
        flash('Bump! End of track.');
        sound.current?.clank(1, 2);
      }
      fxRef.current = { load: t.load, dyn: t.dyn, horn: hornSounding() };
      // Slack running in or out: a ripple of clanks down the train, a jolt in the cab.
      const sl = r.events.slack;
      if (sl) {
        joltRef.current = Math.max(joltRef.current, sl.severity);
        sound.current?.slack(sl.severity, t.vehicles.length - 1);
        if (sl.severity >= 0.6 && now - lastSlackToast > 5000) {
          lastSlackToast = now;
          flash(sl.severity >= 1.2
            ? 'Rough handling! A run like that can break a knuckle.'
            : sl.kind === 'run-in'
              ? 'Slack ran in hard. Bunch it gently: ease the dynamic brake on a step at a time.'
              : 'Slack ran out hard. Stretch it gently: open the throttle a notch at a time.');
        }
      }
      // Track curvature under the engine, for flange squeal.
      const h = locPose(NET, t.front).heading;
      const ds = Math.abs(t.speed) * dt;
      if (lastHeading !== null && ds > 0.01) {
        let dh = h - lastHeading;
        dh = Math.atan2(Math.sin(dh), Math.cos(dh));
        curvature += (Math.abs(dh) / ds - curvature) * Math.min(1, dt * 4);
      }
      lastHeading = h;
      const key = t.vehicles.map((v) => v.kind).join();
      if (key !== axleKey) {
        axleKey = key;
        axles = axleOffsets(t.vehicles.map((v) => v.kind));
      }
      const c = controlsRef.current;
      sound.current?.update({
        loco: playerLoco(r.state), notch: c.reverser === 0 ? 0 : c.notch, speed: t.speed,
        trainBrake: t.trainBrake, trainBrakeTarget: c.emergency ? 1 : c.trainBrake, indep: t.indepBrake,
        emergency: c.emergency, slipping: r.events.slipping, curvature, axles, load: t.load, dyn: t.dyn,
      }, dt);
      ambience.current?.update(dt, heard, depotDist);
      hudT += dt;
      saveT += dt;
      if (hudT > 0.1) {
        hudT = 0;
        // Crossings: which are working, and how far each is from your engine.
        const all = allPlacements(NET, r.state);
        const me = all.find((v) => isLoco(v.p.vehicle.kind) && t.vehicles.includes(v.p.vehicle));
        heard = spots.map((c) => ({ active: crossingActive(c, all), dist: me ? Math.hypot(me.p.x - c.x, me.p.z - c.z) : Infinity }));
        depotDist = me ? Math.min(...depots.map((d) => Math.hypot(me.p.x - d.x, me.p.z - d.z))) : Infinity;
        // Jobs: done when the cars are spotted, standing and cut off from the engine.
        const jr = checkJobs(NET, simRef.current, simRef.current.jobs);
        if (jr.completed) {
          simRef.current = { ...simRef.current, jobs: jr.jobs };
          flash(`Job done: ${describeJob(jr.completed)}. Next: ${describeJob(JOBS[jr.jobs.index]!)}.`);
          sound.current?.jobDone();
        }
        const { loc: lead, forward } = leadingEnd(NET, r.state);
        const ahead = switchAhead(NET, lead, 400);
        const pose = locPose(NET, forward ? t.front : flip(lead));
        setHud({
          mph: Math.abs(t.speed) * MPS_TO_MPH,
          grade: pose.grade * 100,
          trainBrake: t.trainBrake,
          indepBrake: t.indepBrake,
          slipping: r.events.slipping,
          creep: !!r.events.creep,
          amps: r.events.amps ?? 0,
          tons: Math.round(t.vehicles.filter((v) => !isLoco(v.kind)).reduce((a, v) => a + VEHICLES[v.kind].mass, 0) / 1000),
          ahead,
          aheadLocked: ahead ? switchLocked(NET, r.state, ahead.node) : false,
          stopped: Math.abs(t.speed) < 0.05,
          consist: t.vehicles.map((v) => ({ id: v.id, kind: v.kind })),
          loco: playerLoco(r.state),
          tick: tick++,
          state: simRef.current,
        });
        // Tutorial: advance as soon as the player has done what the current step asks.
        if (modeRef.current === 'simple') setControls((prev) => (JSON.stringify(prev) === JSON.stringify(controlsRef.current) ? prev : controlsRef.current));
        const ts = tutRef.current;
        if (ts !== null && modeRef.current !== null) {
          const steps = stepsFor(modeRef.current);
          const n = nextStep(ts, { ...controlsRef.current, mph: Math.abs(t.speed) * MPS_TO_MPH, pedalBrake: pedalsRef.current.brake }, steps);
          if (n !== ts) {
            const done = n >= steps.length;
            if (done) markTutorialSeen(store);
            tutRef.current = done ? null : n;
            setTutStep(tutRef.current);
          }
        }
      }
      if (saveT > 3) {
        saveT = 0;
        save();
        meters.add(metersAcc);
        metersAcc = 0;
        meters.persist();
      }
      flushT += dt;
      if (flushT > FLUSH_EVERY) {
        flushT = 0;
        meters.add(metersAcc);
        metersAcc = 0;
        void meters.flush();
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const leave = () => {
      meters.add(metersAcc);
      metersAcc = 0;
      meters.close();
    };
    const onHide = () => {
      if (!document.hidden) return;
      save();
      leave();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', save);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', save);
      save();
      leave();
    };
  }, [flash, save, store]);

  const set = useCallback((patch: Partial<Controls>) => setControls((c) => ({ ...c, ...patch })), []);

  const doThrow = useCallback((node: string) => {
    const before = simRef.current;
    const after = throwSwitch(NET, before, node);
    if (after === before) {
      flash('That switch is under a train and is locked.');
      return;
    }
    simRef.current = after;
    const names = SWITCH_NAMES[node];
    flash(`${names?.name ?? node}: set for ${names?.legs[after.switches[node] ?? 0] ?? 'the other leg'}.`);
  }, [flash]);

  const flipDirection = useCallback(() => {
    if (Math.abs(speedRef.current) > 0.3) {
      flash('Stop the train before changing direction.');
      return;
    }
    const d = pedalsRef.current.direction === 1 ? -1 : 1;
    pedalsRef.current = { ...pedalsRef.current, direction: d };
    setPedalView((v) => ({ ...v, direction: d }));
  }, [flash]);

  const press = useCallback((k: 'gas' | 'brake', on: boolean) => {
    pedalsRef.current = { ...pedalsRef.current, [k]: on };
    setPedalView((v) => (v[k] === on ? v : { ...v, [k]: on }));
  }, []);

  const chooseMode = useCallback((m: ControlMode) => {
    saveControlMode(store, m);
    modeRef.current = m;
    setModeState(m);
    if (m === 'simple') {
      const dir = controlsRef.current.reverser === -1 ? -1 : 1;
      pedalsRef.current = newPedals(dir);
      setPedalView({ gas: false, brake: false, direction: dir });
    }
    // Walk through the controls the player just picked.
    tutRef.current = 0;
    setTutStep(0);
  }, [store]);

  // Keyboard controls.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement && e.target.type !== 'range') return;
      const c = controlsRef.current;
      if (modeRef.current === 'simple') {
        // Car keys: W/↑ gas, S/↓ brake, A/D or ←/→ direction.
        const pedal = (k: 'gas' | 'brake') => { pedalsRef.current = { ...pedalsRef.current, [k]: true }; setPedalView((v) => ({ ...v, [k]: true })); };
        switch (e.code) {
          case 'KeyW': case 'ArrowUp': pedal('gas'); e.preventDefault(); return;
          case 'KeyS': case 'ArrowDown': pedal('brake'); e.preventDefault(); return;
          case 'KeyA': case 'KeyD': case 'ArrowLeft': case 'ArrowRight': if (!e.repeat) flipDirection(); e.preventDefault(); return;
          default: break;
        }
      }
      switch (e.code) {
        case 'KeyW': case 'ArrowUp':
          if (c.dynamic > 0) set({ dynamic: Math.max(0, c.dynamic - 1 / DYN_STEPS) });
          else set({ notch: Math.min(8, c.notch + 1) });
          break;
        case 'KeyS': case 'ArrowDown':
          if (c.notch > 0) set({ notch: c.notch - 1 });
          else if (ENGINES[playerLoco(simRef.current)].drive.dynamicBrake > 0) set({ dynamic: Math.min(1, c.dynamic + 1 / DYN_STEPS) });
          break;
        case 'KeyD': set({ reverser: Math.min(1, c.reverser + 1) as Controls['reverser'] }); break;
        case 'KeyA': set({ reverser: Math.max(-1, c.reverser - 1) as Controls['reverser'] }); break;
        case 'BracketRight': set({ trainBrake: TB_VALUES[Math.min(TB_VALUES.length - 1, nearest(TB_VALUES, c.trainBrake) + 1)]! }); break;
        case 'BracketLeft': set({ trainBrake: TB_VALUES[Math.max(0, nearest(TB_VALUES, c.trainBrake) - 1)]! }); break;
        case 'Quote': set({ indep: IB_VALUES[Math.min(IB_VALUES.length - 1, nearest(IB_VALUES, c.indep) + 1)]! }); break;
        case 'Semicolon': set({ indep: IB_VALUES[Math.max(0, nearest(IB_VALUES, c.indep) - 1)]! }); break;
        case 'KeyB': setBell((b) => !b); break;
        case 'KeyE':
          if (!c.emergency) set({ emergency: true, notch: 0 });
          else if (Math.abs(speedRef.current) < 0.05) set({ emergency: false });
          else flash('Emergency! It holds until the train stops.');
          break;
        case 'KeyX': if (!e.repeat) set({ sand: true }); break;
        case 'KeyC': setCamera((m) => CAMERAS[(CAMERAS.indexOf(m) + 1) % CAMERAS.length]!); break;
        case 'KeyM': cycleMap(); break;
        default: return;
      }
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'KeyX') set({ sand: false });
      const k = e.code === 'KeyW' || e.code === 'ArrowUp' ? 'gas' : e.code === 'KeyS' || e.code === 'ArrowDown' ? 'brake' : null;
      if (k) {
        pedalsRef.current = { ...pedalsRef.current, [k]: false };
        setPedalView((v) => ({ ...v, [k]: false }));
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [set, flash, cycleMap, flipDirection]);

  const endTutorial = useCallback(() => {
    markTutorialSeen(store);
    setTutStep(null);
  }, [store]);
  const endDynTip = useCallback(() => {
    markTutorialSeen(store, DYN_TIP_KEY);
    setDynTipSeen(true);
  }, [store]);
  const loco = hud?.loco ?? playerLoco(initial.state);
  const hasDyn = ENGINES[loco].drive.dynamicBrake > 0;
  // The dynamic-brake tip waits for the main tips to finish, then shows once.
  const showDynTip = mode === 'advanced' && tutStep === null && hasDyn && !dynTipSeen;
  const steps = stepsFor(mode === 'simple' ? 'simple' : 'advanced');
  const step = tutStep === null ? (showDynTip ? DYN_TIP : null) : steps[tutStep] ?? null;
  const coach: TutorialTarget = step?.target ?? null;

  const horn = ENGINES[loco].horn;
  const dynIndex = Math.round(controls.dynamic * DYN_STEPS);
  const ahead = hud?.ahead ?? null;
  const swName = ahead ? SWITCH_NAMES[ahead.node] : null;
  const swState = ahead && hud ? (hud.state.switches[ahead.node] ?? 0) : 0;

  return (
    <div className="screen sandbox">
      <div className="viewport">
        <Suspense fallback={<LoadingScreen />}>
          <SandboxScene net={NET} simRef={simRef} speedRef={speedRef} locoKind={loco} slipping={hud?.slipping ?? false} camera={camera} reducedMotion={reducedMotion} time={time} weather={weather} onThrow={doThrow} />
        </Suspense>
        {weather !== 'clear' && <div className={`rain-fx ${weather} ${reducedMotion ? 'still' : ''}`} aria-hidden="true" />}
        {lightning > 0 && !reducedMotion && <div className="lightning-fx" style={{ opacity: 0.25 + lightning * 0.45 }} aria-hidden="true" />}
        <div className="overlay top">
          <button type="button" className="btn small" onClick={() => { save(); go('title'); }}>☰</button>
          <div className="gauges">
            <span className="big">{Math.round(hud?.mph ?? 0)}</span> mph
            <span className="muted small"> · {hud ? `${hud.grade >= 0 ? '+' : ''}${hud.grade.toFixed(1)}%` : ''}</span>
            {hud?.slipping && <span className="warn small"> · WHEELSLIP</span>}
            {hud?.creep && !hud.slipping && <span className="amber small" title="Traction control is holding the wheels at the limit of grip. Sand helps."> · SLIP CTRL</span>}
            {hud && hud.tons > 0 && <span className="muted small"> · {hud.tons.toLocaleString()} t</span>}
            <div className="bars">
              <span title="Train brake">TB<i style={{ width: `${(hud?.trainBrake ?? 0) * 100}%` }} /></span>
              <span title="Engine brake">EB<i style={{ width: `${(hud?.indepBrake ?? 0) * 100}%` }} /></span>
              <span title={`Load meter: ${Math.round(Math.abs(hud?.amps ?? 0))} A${(hud?.amps ?? 0) < 0 ? ' dynamic braking' : ''}`} className={`${(hud?.amps ?? 0) < 0 ? 'dyn' : ''} ${coach === 'dynamic' ? 'coach' : ''}`}>
                {(hud?.amps ?? 0) < 0 ? 'DB' : 'A'}<i style={{ width: `${Math.min(100, (Math.abs(hud?.amps ?? 0) / ((hud?.amps ?? 0) < 0 ? 900 : 1500)) * 100)}%` }} />
              </span>
            </div>
          </div>
          <button type="button" className="btn small" aria-label={`Camera: ${CAMERA_LABEL[camera]}`} onClick={() => setCamera((m) => CAMERAS[(CAMERAS.indexOf(m) + 1) % CAMERAS.length]!)}>🎥<span className="wide-only"> {CAMERA_LABEL[camera]}</span></button>
          <button type="button" className="btn small" aria-pressed={mapMode !== 'off'} aria-label="Map: small, big or hidden" onClick={cycleMap}>🗺</button>
          <button type="button" className="btn small shed-open" onClick={() => setShedOpen(true)} aria-label="Engine shed: change engine">🚂</button>
          <button type="button" className="btn small" aria-label="How to drive" title="How to drive" onClick={() => {
            setTutStep(0);
            if (mode === 'advanced') setDynTipSeen(false);
          }}>?</button>
        </div>
        {ahead && ahead.facing && swName && hud && (
          <SwitchCard node={ahead.node} distance={ahead.distance} facing={ahead.facing} fromLeg={ahead.fromLeg} setTo={swState} locked={hud.aheadLocked}
            coach={coach === 'switch'} onThrow={() => doThrow(ahead.node)} />
        )}
        {mapMode !== 'off' && hud && <Minimap state={hud.state} ahead={ahead?.node ?? null} onThrow={doThrow} big={mapMode === 'big'} coach={coach === 'map'} onResize={() => setMapMode((m) => (m === 'big' ? 'small' : 'big'))} />}
        {hud && (() => {
          const job = JOBS[hud.state.jobs.index % JOBS.length]!;
          const have = Math.min(job.count, jobProgress(NET, hud.state, job));
          return (
            <button type="button" className={`overlay job-pill ${coach === 'job' ? 'coach' : ''}`} aria-label={`Job ${hud.state.jobs.done + 1}: ${describeJob(job)}, ${have} of ${job.count} done. Tap for directions.`} onClick={() => flash(`${describeJob(job)}: ${industryOf(job.industry).where}. Leave the cars standing there, uncoupled from your engine.`)}>
              <strong>{have}/{job.count}</strong> {shortJob(job)}
            </button>
          );
        })()}
        {toast && <div className="overlay toast" role="status">{toast}</div>}
        {mode === null && (
          <div className="overlay tutorial mode-pick" role="dialog" aria-label="Choose your controls">
            <strong>How do you want to drive?</strong>
            <p>You can change this any time with the controls button under the cab.</p>
            <button type="button" className="btn primary" onClick={() => chooseMode('simple')}>🎮 Simple: gas and brake pedals, like a car</button>
            <button type="button" className="btn" onClick={() => chooseMode('advanced')}>🎛 Cab levers: reverser, throttle and air brakes, like the real thing</button>
          </div>
        )}
        {mode !== null && step && (
          <div className={`overlay tutorial ${step.target === 'map' ? 'tut-top' : step.target === 'dynamic' ? 'tut-wide' : ''}`} role="dialog" aria-label="How to drive">
            <div className="tut-head">
              <span className="muted small">{tutStep !== null ? `Step ${tutStep + 1} of ${steps.length}` : 'New engine'}</span>
              <button type="button" className="link small" onClick={tutStep !== null ? endTutorial : endDynTip}>Skip tips</button>
            </div>
            <strong>{step.title}</strong>
            <p>{step.text}</p>
            {step.done === null && (tutStep !== null && tutStep < steps.length - 1
              ? <button type="button" className="btn small primary" onClick={() => setTutStep(tutStep + 1)}>Next</button>
              : <button type="button" className="btn small primary" onClick={tutStep !== null ? endTutorial : endDynTip}>Got it</button>)}
            {(step.target === 'reverser' || step.target === 'throttle' || step.target === 'trainBrake' || step.target === 'engineBrake' || step.target === 'dynamic' || step.target === 'gas' || step.target === 'brake') && <p className="tut-arrow" aria-hidden="true">▼ below ▼</p>}
          </div>
        )}
        <div className="overlay horn-dock">
          <HornButton horn={horn} />
          <button type="button" className="btn small" onClick={() => playHornPattern(horn, CROSSING_PATTERN)} title="Grade-crossing signal: long, long, short, long"aria-label="Crossing signal"><span className="wide-only">Crossing </span>▬▬▪▬</button>
        </div>
      </div>

      {mode === 'simple' ? (
        <div className="cab-controls simple-controls">
          <button type="button" className="btn dir-toggle" onClick={flipDirection} aria-label={`Direction: ${pedalView.direction === 1 ? 'forward' : 'reverse'}. Tap to change while stopped.`}>
            <span className="big">{pedalView.direction === 1 ? '▲' : '▼'}</span>{pedalView.direction === 1 ? 'FWD' : 'REV'}<small>direction</small>
          </button>
          {(['brake', 'gas'] as const).map((k) => {
            const fill = k === 'gas' ? controls.notch / 8 : pedalView.brake ? Math.max(controls.dynamic, controls.trainBrake / 0.75) : 0;
            return (
              <button key={k} type="button" className={`btn pedal ${k} ${pedalView[k] ? 'active' : ''} ${coach === k ? 'coach' : ''}`} aria-pressed={pedalView[k]}
                onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); press(k, true); }}
                onPointerUp={() => press(k, false)} onPointerCancel={() => press(k, false)} onLostPointerCapture={() => press(k, false)}
                onContextMenu={(e) => e.preventDefault()}>
                <i style={{ height: `${Math.round(fill * 100)}%` }} aria-hidden="true" />
                <span>{k === 'gas' ? 'GAS' : 'BRAKE'}</span>
                <small>{k === 'gas' ? (controls.notch > 0 ? `power ${controls.notch}/8` : 'hold to go') : controls.dynamic > 0 ? 'dynamic + air' : 'hold to stop'}</small>
              </button>
            );
          })}
          <div className="cab-buttons">
            <button type="button" className={`btn ${bell ? 'active' : ''}`} aria-pressed={bell} aria-label="Bell" onClick={() => setBell((b) => !b)}>🔔</button>
          </div>
        </div>
      ) : (
      <div className="cab-controls">
          <Lever name="Reverser" hint="direction" highlight={coach === 'reverser'} color="black" stops={REV_STOPS} index={1 - controls.reverser}
            readout={controls.reverser === 1 ? 'FWD' : controls.reverser === -1 ? 'REV' : 'N'}
            onSelect={(i) => {
              const r = (1 - i) as Controls['reverser'];
              const v = speedRef.current;
              if (r !== 0 && Math.abs(v) > 0.05 && Math.sign(v) !== r) {
                flash('Stop the train before reversing.');
                return false;
              }
              set({ reverser: r });
            }} />
          {hasDyn ? (
            <Lever name="Throttle · Dyn" hint="▲ power ▼ brake" highlight={coach === 'throttle' || coach === 'dynamic'} color="brass" stops={THROTTLE_DB_STOPS}
              index={controls.dynamic > 0 ? 8 + dynIndex : 8 - controls.notch}
              readout={controls.dynamic > 0 ? `DB${dynIndex}` : controls.notch === 0 ? 'IDLE' : `N${controls.notch}`}
              onSelect={(i) => set(i <= 8 ? { notch: 8 - i, dynamic: 0 } : { notch: 0, dynamic: (i - 8) / DYN_STEPS })} />
          ) : (
            <Lever name="Throttle" hint="▲ more power" highlight={coach === 'throttle'} color="brass" stops={THROTTLE_STOPS} index={8 - controls.notch}
              readout={controls.notch === 0 ? 'IDLE' : `N${controls.notch}`}
              onSelect={(i) => set({ notch: 8 - i, dynamic: 0 })} />
          )}
          <Lever name="Train brake" hint="▼ to stop" highlight={coach === 'trainBrake'} color="red" stops={TB_STOPS} index={controls.emergency ? 6 : nearest(TB_VALUES, controls.trainBrake)}
            readout={controls.emergency ? 'EMERG' : controls.trainBrake === 0 ? 'REL' : `${Math.round(controls.trainBrake * 100)}%`}
            onSelect={(i) => {
              if (i === 6) {
                set({ emergency: true, notch: 0 });
                return;
              }
              if (controls.emergency && !hud?.stopped) {
                flash('Emergency! It holds until the train stops.');
                return false;
              }
              set({ trainBrake: TB_VALUES[i]!, emergency: false });
            }} />
          <Lever name="Engine brake" hint="▲ REL to go" highlight={coach === 'engineBrake'} color="steel" stops={IB_STOPS} index={nearest(IB_VALUES, controls.indep)}
            readout={controls.indep === 0 ? 'REL' : `${Math.round(controls.indep * 100)}%`}
            onSelect={(i) => set({ indep: IB_VALUES[i]! })} />
          <div className="cab-buttons">
            <button type="button" className={`btn ${controls.sand ? 'active' : ''}`}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); set({ sand: true }); }}
              onPointerUp={() => set({ sand: false })} onPointerCancel={() => set({ sand: false })} onLostPointerCapture={() => set({ sand: false })}>
              Sand
            </button>
            <button type="button" className={`btn ${bell ? 'active' : ''}`} aria-pressed={bell} onClick={() => setBell((b) => !b)}>🔔 Bell</button>
          </div>
        </div>
  
      )}
      {hud && (
        <div className="consist" aria-label="Your train">
          {groupConsist(hud.consist).map((g) => {
            const cut = (i: number) => i > 0 && (
              <button type="button" className="cut" disabled={!hud.stopped} title={hud.stopped ? 'Uncouple here' : 'Stop to uncouple'}
                onClick={() => {
                  simRef.current = uncouple(NET, simRef.current, simRef.current.playerTrain, i - 1);
                  flash('Uncoupled. The cars are on their handbrakes.');
                }}>✂</button>
            );
            const name = VEHICLES[g.kind as keyof typeof VEHICLES].name;
            // Long runs of the same car fold into one chip; tap it to open them up for uncoupling.
            if (g.count > 3 && openRun !== g.start) {
              return (
                <span key={g.start} className="consist-item">
                  {cut(g.start)}
                  <button type="button" className="chip run" onClick={() => setOpenRun(g.start)} title="Show each car">{name} ×{g.count} ▸</button>
                </span>
              );
            }
            return Array.from({ length: g.count }, (_, k) => {
              const i = g.start + k;
              return (
                <span key={hud.consist[i]!.id} className="consist-item">
                  {cut(i)}
                  <span className={`chip ${isLoco(g.kind as never) ? 'loco' : ''}`}>{name}</span>
                </span>
              );
            });
          })}
          {openRun !== null && <button type="button" className="link small" onClick={() => setOpenRun(null)}>Fold cars</button>}
          <button type="button" className="btn small engine-pick" onClick={() => setShedOpen(true)}>
            <EngineIcon id={loco} /> {ENGINES[loco].name} · Change
          </button>
          <button type="button" className="btn small" onClick={() => chooseMode(mode === 'simple' ? 'advanced' : 'simple')}
            title="Switch between simple pedals and realistic cab levers">
            {mode === 'simple' ? '🎛 Use cab levers' : '🎮 Use simple pedals'}
          </button>
          <button type="button" className="btn small" onClick={() => {
            if (!window.confirm('Reset the sandbox? Your train and all cars go back to their starting places.')) return;
            simRef.current = initialSandbox(loco);
            saveBlocked.current = false;
            save();
            flash('Sandbox reset.');
          }}>Reset world</button>
          <button type="button" className="btn small" onClick={() => {
            const next = time === 'day' ? 'dusk' : time === 'dusk' ? 'night' : 'day';
            simRef.current = { ...simRef.current, time: next };
            flash(next === 'day' ? 'Daylight.' : next === 'dusk' ? 'Dusk: headlight on.' : 'Night: headlight on. Watch for the crossing lights.');
          }}>{time === 'day' ? '☀️ Day' : time === 'dusk' ? '🌅 Dusk' : '🌙 Night'}</button>
          <button type="button" className="btn small" onClick={() => {
            const next = nextWeather(weather);
            setWeather(next);
            flash(next === 'clear' ? 'The weather clears.' : next === 'rain' ? 'Rain coming in: headlight on.' : 'Storm! Thunder rolling across the prairie.');
          }}>{WEATHER_LABEL[weather]}</button>
        </div>
      )}
      {shedOpen && (
        <EngineShed current={loco} canSwap={hud?.stopped ?? true} onClose={() => setShedOpen(false)}
          onPick={(id) => {
            const next = swapLoco(simRef.current, id);
            if (next === simRef.current) {
              flash('Stop the train to change engines.');
              return;
            }
            simRef.current = next;
            // Engines without a dynamic brake can't hold the handle in braking.
            if (ENGINES[id].drive.dynamicBrake === 0) set({ dynamic: 0 });
            setShedOpen(false);
            flash(`${ENGINES[id].name} is on your train.`);
          }} />
      )}
      <p className="hint muted">Switches: tap the card at the top to change the next one, tap a switch stand beside the track, or tap a dot on the big map. Arrows on the track and the blue line on the map show where you'll go. Back slowly into cars to couple them; tap ✂ to uncouple. Drag the levers: throttle up for power, brake handles down to apply. Keys: W/S throttle (S past idle sets the dynamic brake on engines that have one), A/D reverser, [ ] train brake, ; ' engine brake, Space horn, B bell, X sand, E emergency, C camera.</p>
    </div>
  );
}

/** Big-map label tweaks so neighbouring names don't overlap (null hides a label). */
const MAP_LABELS: Record<string, { text?: string; dx?: number; dy?: number } | null> = {
  T1: null,
  T3: null,
  T2: { text: 'Yard', dy: 70 },
  CE: { dx: 40, dy: 60 },
  EL2: { dx: -30 },
  NGc: null,
  SC: { dx: 40, dy: 12 },
  SA2: { dx: 10, dy: -40 },
  SB2: { dx: 10, dy: 60 },
  NJ: { text: 'Hollis yard', dx: 330, dy: -90 },
  CS2: { dy: -40 },
  PP2: { dx: 150, dy: 0 },
};

/** Extra labels for places that have no single labelled node. */
const MAP_EXTRA: { text: string; x: number; z: number }[] = [
  { text: 'Northgate', x: -380, z: -820 },
  { text: 'Ironworks', x: 1150, z: -420 },
];

const WHOLE = { x: -1290, z: -900, w: 2680, h: 1380 };
const ZOOM_W = 760;
const ZOOM_H = 520;

/** The first stretch of a switch's selected leg, as a path from the switch node (map space). */
function legStub(id: string, leg: 0 | 1, metres = 70): string {
  const swi = NET.switches.get(id)!;
  const e = NET.edges.get(swi.legs[leg])!;
  const pts = e.def.a === id ? e.pts : e.pts.slice().reverse();
  const n = Math.max(2, Math.min(pts.length, Math.ceil((metres / e.length) * (pts.length - 1)) + 1));
  return pts.slice(0, n).map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.z.toFixed(1)}`).join('');
}

function Minimap({ state, ahead, onThrow, big, onResize, coach = false }: { state: SandboxState; ahead: string | null; onThrow: (node: string) => void; big: boolean; onResize: () => void; coach?: boolean }) {
  const [zoom, setZoom] = useState(true);
  const paths = useMemo(() => {
    const out: string[] = [];
    for (const e of NET.edges.values()) out.push(e.pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.z.toFixed(1)}`).join(''));
    return out;
  }, []);
  const vehicles = useMemo(
    () => state.trains.flatMap((t) => placeVehicles(NET, state.switches, t).map((p) => ({ x: p.x, z: p.z, player: t.id === state.playerTrain, loco: isLoco(p.vehicle.kind) }))),
    [state],
  );
  // Where your train will go from here, following the switches as they're set.
  const route = useMemo(() => {
    const { loc } = leadingEnd(NET, state);
    return routePoints(NET, state.switches, loc, 0, 1600, 12).map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(0)},${p.z.toFixed(0)}`).join('');
  }, [state]);
  const me = vehicles.find((v) => v.player && v.loco) ?? vehicles[0]!;
  const view = big && zoom
    ? { x: me.x - ZOOM_W / 2, z: me.z - ZOOM_H / 2, w: ZOOM_W, h: ZOOM_H }
    : WHOLE;
  const k = view.w / WHOLE.w; // scale marks with the view so they stay finger-sized
  return (
    <div className={`overlay minimap-wrap ${big ? 'big' : ''}`}>
      <svg className={`minimap ${big ? 'big' : ''} ${coach ? 'coach' : ''}`} viewBox={`${view.x} ${view.z} ${view.w} ${view.h}`} role="img"
        aria-label="Track map. The bright line is where your train will go. Tap a switch dot to throw it." onClick={onResize}>
        {paths.map((d, i) => <path key={i} d={d} style={{ strokeWidth: 9 * Math.max(k, 0.45) }} />)}
        <path d={route} className="route" style={{ strokeWidth: 16 * Math.max(k, 0.45) }} />
        {[...NET.switches.keys()].map((id) => {
          const n = NET.nodes.get(id)!;
          const st = (state.switches[id] ?? 0) as 0 | 1;
          return (
            <g key={id} className={`sw ${id === ahead ? 'next' : ''}`} onClick={(e) => {
              if (!big) return; // the small map just opens the big one
              e.stopPropagation();
              onThrow(id);
            }}>
              <path d={legStub(id, st, 70 * Math.max(k, 0.5))} className={`stub ${st ? 'rev' : 'norm'}`} style={{ strokeWidth: 14 * Math.max(k, 0.45) }} />
              {/* A finger-sized invisible target around each dot on the big map. */}
              {big && <circle cx={n.x} cy={n.z} r={58 * k} className="hit" />}
              <circle cx={n.x} cy={n.z} r={(big ? 24 : 20) * Math.max(k, 0.4)} className={st ? 'rev' : 'norm'} style={{ strokeWidth: 5 * Math.max(k, 0.4) }} />
              <title>{SWITCH_NAMES[id]?.name}: {SWITCH_NAMES[id]?.legs[st]}</title>
            </g>
          );
        })}
        {vehicles.map((v, i) => <circle key={i} cx={v.x} cy={v.z} r={(v.loco ? 16 : 10) * Math.max(k, 0.45)} className={v.player ? 'me' : 'car'} />)}
        {big && [...NET.nodes.values()].filter((n) => n.label && MAP_LABELS[n.id] !== null).map((n) => {
          const o = MAP_LABELS[n.id];
          return <text key={n.id} x={n.x + (o?.dx ?? 0) * k} y={n.z + (o?.dy ?? -30) * k} className="map-label" style={{ fontSize: 42 * k, strokeWidth: 8 * k }}>{o?.text ?? n.label}</text>;
        })}
        {big && MAP_EXTRA.map((l) => <text key={l.text} x={l.x} y={l.z} className="map-label" style={{ fontSize: 42 * k, strokeWidth: 8 * k }}>{l.text}</text>)}
      </svg>
      {big && (
        <div className="map-tools">
          <button type="button" className="btn small" onClick={() => setZoom((z) => !z)}>{zoom ? '🔍 Whole railroad' : '🔍 Near my train'}</button>
          <span className="map-key"><i className="k-route" /> your route <i className="k-norm" /> straight <i className="k-rev" /> turnout</span>
        </div>
      )}
    </div>
  );
}

/** The next switch, drawn as a little track diagram: which way it's set, and a big target to change it. */
/** One-line job label for the pill: "tank cars → Oil dock". */
function shortJob(job: (typeof JOBS)[number]): string {
  const name = describeJob(job).replace(/^Spot \d+ /, '');
  return name.replace(/ at (the )?/, ' → ');
}

function SwitchCard({ node, distance, facing, fromLeg, setTo, locked, coach, onThrow }: {
  node: string; distance: number; facing: boolean; fromLeg: 0 | 1 | null; setTo: 0 | 1; locked: boolean; coach: boolean; onThrow: () => void;
}) {
  const names = SWITCH_NAMES[node]!;
  const side = useMemo(() => divergingSide(NET, node), [node]);
  // Diagram: trunk at the bottom, the straight leg up, the turnout leg bending to its real side.
  const leg = (i: 0 | 1) => (i === 0 ? 'M30,34 L30,4' : `M30,34 C30,20 ${30 + side * 4},14 ${30 + side * 20},4`);
  const active = facing ? setTo : (fromLeg ?? 0);
  const other = (active === 0 ? 1 : 0) as 0 | 1;
  const canThrow = facing && !locked;
  return (
    <div className={`overlay switch-ahead ${coach ? 'coach' : ''}`}>
      <button type="button" className={`switch-card ${active ? 'rev' : 'norm'}`} disabled={!canThrow} onClick={onThrow} title={`${names.name}: set for ${names.legs[setTo]}`}
        aria-label={facing ? `Switch in ${Math.round(distance)} metres, set for ${names.legs[setTo]}. ${locked ? 'Locked under a train.' : `Tap to change to ${names.legs[other]}.`}` : `Trailing switch in ${Math.round(distance)} metres.`}>
        <svg viewBox="0 0 60 50" className="sw-diagram" aria-hidden="true">
          <path d={leg(other)} className="leg off" />
          <path d={leg(active)} className="leg on" />
          <path d="M30,48 L30,34" className="leg on" />
          {facing && <text x={other === 0 ? 30 : 30 + side * 16} y={13} className="x">✕</text>}
          <path d="M24,46 L30,40 L36,46" className="me-arrow" />
        </svg>
        <span className="sw-text">
          <span className="sw-dist">{Math.round(distance)} m</span>
          <strong>{names.legs[setTo]}</strong>
          {locked ? <span aria-hidden="true">🔒</span> : <span className="sw-flip" aria-hidden="true">⇄</span>}
        </span>
      </button>
    </div>
  );
}
