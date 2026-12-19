/**
 * Sandbox train physics: notched throttle with a diesel's power curve and
 * load build-up, speed-dependent adhesion with sand and dew, AC creep control
 * versus DC/steam wheelslip, dynamic braking, automatic train brake with pipe
 * delay, independent loco brake, grade and Davis resistance, and slack action
 * (the loco and its train are two masses joined by coupler slack and draft-gear
 * springs). Coupling on contact, uncoupling, spring switches.
 * Pure and deterministic (no randomness at all); state in, state out.
 */
import { LOCO_DRIVE, VEHICLES, isLoco, type VehicleKind } from '../../content/rollingStock';
import type { EngineId } from '../../content/engines';
import type { JobsState } from './jobs';
import { flip, locPose, walk, type Loc, type Network, type SwitchState } from './network';

export const SANDBOX_SCHEMA_VERSION = 4;

export type TimeOfDay = 'day' | 'dusk' | 'night';
const G = 9.81;
const COUPLER_GAP = 0.6;
/** Couplings faster than this are "hard" (still couple, but flagged). */
export const SAFE_COUPLE_SPEED = 2.2;
/** Vehicles within this distance of a switch lock it. */
export const SWITCH_LOCK_RADIUS = 18;

export interface Vehicle {
  id: number;
  kind: VehicleKind;
  /** True when the vehicle's own front faces the train's rear. */
  reversed: boolean;
}

export interface Train {
  id: number;
  vehicles: Vehicle[];
  /** Front end of the first vehicle, facing outward (the train's "forward"). */
  front: Loc;
  /** m/s, positive toward the front. */
  speed: number;
  /** Brake cylinder level 0..1 from the automatic (train) brake. */
  trainBrake: number;
  /** Brake cylinder level 0..1 from the independent brake (loco only). */
  indepBrake: number;
  /** Cuts without a loco sit on handbrakes. */
  handbrake: boolean;
  /** v3: engine output 0..1 (main generator excitation building up behind the throttle). */
  load: number;
  /** v3: dynamic brake effort 0..1 (blowers and grids spooling up). */
  dyn: number;
  /** v3: loco displacement relative to its cars along the train, m (+ toward the train's front). */
  slack: number;
  /** v3: rate of change of `slack`, m/s (loco speed minus car speed). */
  slackVel: number;
}

export interface Controls {
  /** 0 = idle, 1..8 notches. */
  notch: number;
  /** -1 reverse, 0 neutral, 1 forward (relative to the loco's own front). */
  reverser: -1 | 0 | 1;
  /** Automatic brake lever 0 (release) .. 1 (full service). */
  trainBrake: number;
  emergency: boolean;
  /** Independent brake lever 0..1. */
  indep: number;
  sand: boolean;
  /** v3: dynamic brake handle 0..1 (only with the throttle at idle, on engines that have it). */
  dynamic: number;
}

export interface SandboxState {
  schemaVersion: number;
  switches: SwitchState;
  trains: Train[];
  playerTrain: number;
  controls: Controls;
  nextId: number;
  /** v2: switching jobs progress. */
  jobs: JobsState;
  /** v2: lighting the player chose. */
  time: TimeOfDay;
}

export interface StepEvents {
  coupled?: { hard: boolean; cars: number };
  bufferHit?: boolean;
  slipping: boolean;
  /** Tractive effort actually applied, N (for gauges). */
  tractive: number;
  /** AC traction control is holding the wheels at the adhesion limit. */
  creep?: boolean;
  /** Load meter: traction motor amps, negative while dynamic braking. */
  amps?: number;
  /** Coupler force between the loco and its cars, N (+ = pulling, - = pushing). */
  drawbar?: number;
  /** The slack ran out or in hard enough to feel: relative speed at the bump, m/s. */
  slack?: { kind: 'run-in' | 'run-out'; severity: number };
}

export const defaultControls = (): Controls => ({ notch: 0, reverser: 0, trainBrake: 0, emergency: false, indep: 1, sand: false, dynamic: 0 });

// ---------------------------------------------------------------- geometry

export function trainLength(t: Train): number {
  return t.vehicles.reduce((a, v) => a + VEHICLES[v.kind].length, 0) + COUPLER_GAP * Math.max(0, t.vehicles.length - 1);
}

export function trainMass(t: Train): number {
  return t.vehicles.reduce((a, v) => a + VEHICLES[v.kind].mass, 0);
}

/** Rear end of the train, facing outward (backwards). */
export function rearLoc(net: Network, sw: SwitchState, t: Train): Loc {
  return walk(net, sw, flip(t.front), trainLength(t)).loc;
}

export interface VehiclePlacement {
  vehicle: Vehicle;
  /** Centre location, facing the train's forward direction. */
  loc: Loc;
  x: number;
  y: number;
  z: number;
  /** Heading of the vehicle's own front. */
  heading: number;
  /** Grade in the train's forward direction. */
  grade: number;
}

export function placeVehicles(net: Network, sw: SwitchState, t: Train): VehiclePlacement[] {
  const out: VehiclePlacement[] = [];
  let back = 0;
  const behind = flip(t.front);
  for (const v of t.vehicles) {
    const len = VEHICLES[v.kind].length;
    const c = walk(net, sw, behind, back + len / 2).loc;
    const fwd = flip(c);
    const p = locPose(net, fwd);
    out.push({ vehicle: v, loc: fwd, x: p.x, y: p.y, z: p.z, heading: v.reversed ? p.heading + Math.PI : p.heading, grade: p.grade });
    back += len + COUPLER_GAP;
  }
  return out;
}

export function playerTrain(s: SandboxState): Train {
  return s.trains.find((t) => t.id === s.playerTrain)!;
}

export function locoOf(t: Train): Vehicle | undefined {
  return t.vehicles.find((v) => isLoco(v.kind));
}

// ---------------------------------------------------------------- switches

export function switchLocked(net: Network, s: SandboxState, node: string): boolean {
  const n = net.nodes.get(node);
  if (!n) return true;
  for (const t of s.trains) {
    for (const p of placeVehicles(net, s.switches, t)) {
      const half = VEHICLES[p.vehicle.kind].length / 2;
      if (Math.hypot(p.x - n.x, p.z - n.z) < SWITCH_LOCK_RADIUS + half) return true;
    }
  }
  return false;
}

export function throwSwitch(net: Network, s: SandboxState, node: string): SandboxState {
  if (!net.switches.has(node) || switchLocked(net, s, node)) return s;
  const cur = s.switches[node] ?? 0;
  return { ...s, switches: { ...s.switches, [node]: cur === 0 ? 1 : 0 } };
}

// ---------------------------------------------------------------- forces

function brakeStep(level: number, target: number, applyRate: number, releaseRate: number, dt: number) {
  if (target > level) return Math.min(target, level + applyRate * dt);
  return Math.max(target, level - releaseRate * dt);
}

/** Fraction of full power in each throttle notch for a diesel (notch 0..8): power rises faster in the top notches. */
const DIESEL_NOTCH_POWER = [0, 0.05, 0.12, 0.21, 0.32, 0.45, 0.6, 0.79, 1];

function dieselPower(load: number): number {
  const x = Math.max(0, Math.min(1, load)) * 8;
  const i = Math.min(7, Math.floor(x));
  const a = DIESEL_NOTCH_POWER[i] as number;
  const b = DIESEL_NOTCH_POWER[i + 1] as number;
  return a + (b - a) * (x - i);
}

/** Adhesion falls with speed (Curtius-Kniffler shape), normalised to 1 at a stand. */
export function adhesionFactor(speed: number): number {
  const kmh = Math.abs(speed) * 3.6;
  return (0.161 + 7.5 / (kmh + 44)) / (0.161 + 7.5 / 44);
}

/** Dew on the rail at dusk and at night costs grip. */
const RAIL_CONDITION: Record<TimeOfDay, number> = { day: 1, dusk: 0.93, night: 0.88 };
const SAND_BONUS = 1.22;

/** Dynamic brake force curve: builds with speed to a plateau, then falls off as the grids hit their power limit. */
export function dynamicCurve(speed: number): number {
  const v = Math.abs(speed);
  return Math.min(v / 4.5, 1) * (v > 13 ? 13 / v : 1);
}

/** Per-coupler free slack and draft-gear travel, m. */
const FREE_SLACK = 0.015;
/** Lumped train-spring period grows with train length: s = BASE + PER * couplers. */
const SLACK_PERIOD_BASE = 0.45;
const SLACK_PERIOD_PER = 0.05;
const SLACK_DAMPING = 0.45;
/** Relative speeds (m/s) when the slack takes up that are worth reporting. */
export const SLACK_FELT = 0.25;

interface Part {
  mass: number;
  /** Non-brake force toward the train's front, N. */
  drive: number;
  /** Available brake force magnitude, N. */
  brake: number;
}

interface Forces {
  loco: Part | null;
  cars: Part | null;
  tractive: number;
  slipping: boolean;
  creep: boolean;
  amps: number;
}

function forces(net: Network, sw: SwitchState, t: Train, c: Controls | null, time: TimeOfDay): Forces {
  const placements = placeVehicles(net, sw, t);
  const loco = locoOf(t);
  const v = t.speed;
  const lp: Part = { mass: 0, drive: 0, brake: 0 };
  const cp: Part = { mass: 0, drive: 0, brake: 0 };
  for (const p of placements) {
    const veh = p.vehicle;
    const m = VEHICLES[veh.kind].mass;
    const part = veh === loco ? lp : cp;
    part.mass += m;
    // Grade, then Davis-style resistance: bearings, flanges, and air (the lead unit takes the most).
    part.drive -= m * G * Math.sin(Math.atan(p.grade));
    const air = (veh === t.vehicles[0] ? 3.5 : 0) + 0.6;
    part.drive -= Math.sign(v) * (m * G * 0.0015 + 9 * Math.abs(v) + air * v * v);
    part.brake += t.trainBrake * 0.11 * m * G;
    if (t.handbrake) part.brake += 0.12 * m * G;
    if (veh === loco) part.brake += t.indepBrake * 0.3 * m * G;
  }
  let tractive = 0;
  let slipping = false;
  let creep = false;
  let amps = 0;
  if (loco) {
    const d = LOCO_DRIVE[loco.kind as EngineId];
    const lv = v + t.slackVel;
    const speed = Math.abs(lv);
    const mass = VEHICLES[loco.kind].mass;
    const sand = !!c?.sand;
    const grip = d.adhesion * adhesionFactor(lv) * RAIL_CONDITION[time] * (sand ? SAND_BONUS : 1) * mass * G;
    if (c && c.reverser !== 0 && t.load > 0.001) {
      const power = d.traction === 'steam' ? t.load : dieselPower(t.load);
      const fade = speed > d.maxSpeed ? Math.max(0, 1 - (speed - d.maxSpeed) / (d.maxSpeed * 0.15)) : 1;
      let te = Math.min(d.tractiveEffort * t.load, (d.power * power) / Math.max(speed, 1)) * fade;
      if (te > grip) {
        if (d.traction === 'ac') {
          // Traction control: run the wheels at the creep peak instead of breaking away.
          creep = true;
          te = grip * 0.97;
        } else {
          slipping = true;
          te = grip * (d.traction === 'steam' ? 0.5 : 0.6);
        }
      }
      tractive = te;
      amps = (te / d.tractiveEffort) * 1500;
      lp.drive += (loco.reversed ? -1 : 1) * c.reverser * te;
    }
    if (d.dynamicBrake > 0 && t.dyn > 0.001) {
      const f = Math.min(t.dyn * d.dynamicBrake * dynamicCurve(lv), grip * 0.95);
      lp.brake += f;
      amps = -(f / d.dynamicBrake) * 900;
    }
  }
  return { loco: lp.mass > 0 ? lp : null, cars: cp.mass > 0 ? cp : null, tractive, slipping, creep, amps };
}

/** One body under drive and brakes for dt; brakes hold it at a stand when they can. */
function integrate(v: number, part: Part, extra: number, dt: number): number {
  const drive = part.drive + extra;
  if (Math.abs(v) < 0.02 && Math.abs(drive) <= part.brake) return 0;
  const dir = v !== 0 ? Math.sign(v) : Math.sign(drive);
  const next = v + ((drive - dir * part.brake) / part.mass) * dt;
  return v !== 0 && Math.sign(next) !== Math.sign(v) ? 0 : next;
}

// ---------------------------------------------------------------- coupling

function ends(net: Network, sw: SwitchState, t: Train) {
  const f = locPose(net, t.front);
  const r = locPose(net, rearLoc(net, sw, t));
  return { front: f, rear: r };
}

const reverseVehicles = (vs: Vehicle[]) => vs.slice().reverse().map((v) => ({ ...v, reversed: !v.reversed }));

function tryCouple(net: Network, s: SandboxState, moverId: number, events: StepEvents): SandboxState {
  const mover = s.trains.find((t) => t.id === moverId)!;
  if (mover.speed === 0) return s;
  const me = ends(net, s.switches, mover);
  const leading = mover.speed > 0 ? 'front' : 'rear';
  const lp = me[leading];
  for (const other of s.trains) {
    if (other.id === mover.id) continue;
    const oe = ends(net, s.switches, other);
    for (const oEnd of ['front', 'rear'] as const) {
      const op = oe[oEnd];
      if (Math.hypot(lp.x - op.x, lp.z - op.z) > 1.0 || Math.abs(lp.y - op.y) > 1.5) continue;
      let vehicles: Vehicle[];
      let front: Loc;
      if (leading === 'front') {
        if (oEnd === 'rear') {
          vehicles = [...other.vehicles, ...mover.vehicles];
          front = other.front;
        } else {
          vehicles = [...reverseVehicles(other.vehicles), ...mover.vehicles];
          front = rearLoc(net, s.switches, other);
        }
      } else {
        front = mover.front;
        vehicles = oEnd === 'front' ? [...mover.vehicles, ...other.vehicles] : [...mover.vehicles, ...reverseVehicles(other.vehicles)];
      }
      const m1 = trainMass(mover);
      const m2 = trainMass(other);
      const hard = Math.abs(mover.speed - 0) > SAFE_COUPLE_SPEED;
      // Speed keeps its sign relative to the mover's front, which stays the merged front
      // except when the cut was joined ahead of it (same direction in both cases).
      const merged: Train = {
        ...mover,
        vehicles,
        front,
        speed: (mover.speed * m1) / (m1 + m2),
        handbrake: false,
        trainBrake: Math.max(mover.trainBrake, 0),
        slack: 0,
        slackVel: 0,
      };
      events.coupled = { hard, cars: other.vehicles.length };
      return { ...s, trains: s.trains.filter((t) => t.id !== other.id && t.id !== mover.id).concat(merged) };
    }
  }
  return s;
}

/** Split the player's train behind vehicle index `afterIndex` (0-based). The part without the loco becomes a cut on handbrakes. */
export function uncouple(net: Network, s: SandboxState, trainId: number, afterIndex: number): SandboxState {
  const t = s.trains.find((x) => x.id === trainId);
  if (!t || afterIndex < 0 || afterIndex >= t.vehicles.length - 1) return s;
  const head = t.vehicles.slice(0, afterIndex + 1);
  const tail = t.vehicles.slice(afterIndex + 1);
  const headTrain: Train = { ...t, vehicles: head, slack: 0, slackVel: 0 };
  const headLen = trainLength(headTrain);
  const tailFront = flip(walk(net, s.switches, flip(t.front), headLen + COUPLER_GAP).loc);
  const tailTrain: Train = { ...t, id: s.nextId, vehicles: tail, front: tailFront, slack: 0, slackVel: 0, load: 0, dyn: 0 };
  const headHasLoco = head.some((v) => isLoco(v.kind));
  const a: Train = { ...headTrain, handbrake: !headHasLoco };
  const b: Train = { ...tailTrain, handbrake: headHasLoco, trainBrake: 0, indepBrake: 0 };
  const playerTrain = headHasLoco ? a.id : b.id;
  return {
    ...s,
    nextId: s.nextId + 1,
    playerTrain: s.playerTrain === t.id ? playerTrain : s.playerTrain,
    trains: s.trains.filter((x) => x.id !== t.id).concat(a, b),
  };
}

// ---------------------------------------------------------------- step

function moveTrain(net: Network, sw: SwitchState, t: Train, d: number): { train: Train; sw: SwitchState; blocked: boolean } {
  if (d === 0) return { train: t, sw, blocked: false };
  let newSw = sw;
  const throwTrailed = (trailed: { node: string; leg: 0 | 1 }[]) => {
    for (const tr of trailed) if ((newSw[tr.node] ?? 0) !== tr.leg) newSw = { ...newSw, [tr.node]: tr.leg };
  };
  const len = trainLength(t);
  if (d > 0) {
    const r = walk(net, sw, t.front, d);
    throwTrailed(r.trailed);
    return { train: { ...t, front: r.loc }, sw: newSw, blocked: r.blocked > 0 };
  }
  const rear = walk(net, sw, flip(t.front), len).loc;
  const r = walk(net, sw, rear, -d);
  throwTrailed(r.trailed);
  const front = walk(net, newSw, flip(r.loc), len).loc;
  return { train: { ...t, front }, sw: newSw, blocked: r.blocked > 0 };
}

/** Advance the sandbox by dt seconds, substepping so no train moves more than 0.4 m per substep. */
export function stepSandbox(net: Network, s0: SandboxState, controls: Controls, dtIn: number): { state: SandboxState; events: StepEvents } {
  const dt = Math.min(Math.max(dtIn, 0), 0.1);
  const vmax = Math.max(1, ...s0.trains.map((t) => Math.abs(t.speed)));
  const n = Math.min(40, Math.max(Math.ceil(dt / 0.017), Math.ceil((vmax * dt) / 0.4)));
  let state = s0;
  const all: StepEvents = { slipping: false, tractive: 0 };
  for (let i = 0; i < n; i++) {
    const r = substep(net, state, controls, dt / n);
    state = r.state;
    all.slipping = r.events.slipping;
    all.tractive = r.events.tractive;
    all.creep = r.events.creep;
    all.amps = r.events.amps;
    all.drawbar = r.events.drawbar;
    if (r.events.slack && (!all.slack || r.events.slack.severity > all.slack.severity)) all.slack = r.events.slack;
    all.coupled = all.coupled ?? r.events.coupled;
    all.bufferHit = all.bufferHit || r.events.bufferHit;
  }
  return { state, events: all };
}

function approach(level: number, target: number, up: number, down: number, dt: number): number {
  return target > level ? Math.min(target, level + up * dt) : Math.max(target, level - down * dt);
}

function substep(net: Network, s0: SandboxState, controls: Controls, dt: number): { state: SandboxState; events: StepEvents } {
  const events: StepEvents = { slipping: false, tractive: 0 };
  let s: SandboxState = { ...s0, controls };
  for (const t0 of s0.trains) {
    const isPlayer = t0.id === s.playerTrain;
    let t: Train = { ...t0 };
    const loco = locoOf(t);
    const d = loco ? LOCO_DRIVE[loco.kind as EngineId] : null;
    if (isPlayer) {
      const target = controls.emergency ? 1 : controls.trainBrake;
      t.trainBrake = brakeStep(t.trainBrake, target, controls.emergency ? 2.5 : 0.35, 0.18, dt);
      t.indepBrake = brakeStep(t.indepBrake, controls.indep, 1.2, 0.9, dt);
    }
    // Engine output follows the throttle at the engine's own pace; dynamic braking needs the throttle at idle.
    const dynWanted = isPlayer && d && d.dynamicBrake > 0 && controls.notch === 0 && !controls.emergency ? controls.dynamic : 0;
    const loadWanted = isPlayer && d && controls.reverser !== 0 && dynWanted === 0 && !controls.emergency ? controls.notch / d.notches : 0;
    t.load = approach(t.load, loadWanted, d?.loadRate ?? 1, 0.6, dt);
    t.dyn = approach(t.dyn, dynWanted, 0.25, 0.8, dt);

    const f = forces(net, s.switches, t, isPlayer ? controls : null, s.time);
    if (isPlayer) {
      events.slipping = f.slipping;
      events.creep = f.creep;
      events.tractive = f.tractive;
      events.amps = f.amps;
    }
    if (f.loco && f.cars) {
      // Two masses joined by slack: free play, then a stiff, well-damped draft-gear spring.
      const couplers = t.vehicles.length - 1;
      const free = FREE_SLACK * couplers;
      const mu = (f.loco.mass * f.cars.mass) / (f.loco.mass + f.cars.mass);
      const w = (2 * Math.PI) / (SLACK_PERIOD_BASE + SLACK_PERIOD_PER * couplers);
      const k = mu * w * w;
      const cDamp = 2 * SLACK_DAMPING * mu * w;
      const x = t.slack;
      const over = Math.abs(x) > free ? x - Math.sign(x) * free : 0;
      // Force the loco puts on its cars, toward the front.
      const fc = over !== 0 ? k * over + cDamp * t.slackVel : 0;
      const vCars = integrate(t.speed, f.cars, fc, dt);
      const vLoco = integrate(t.speed + t.slackVel, f.loco, -fc, dt);
      const u = vLoco - vCars;
      const nx = x + u * dt;
      // Report the bump when the slack takes up (enters the spring) fast enough to feel.
      if (isPlayer && Math.abs(nx) > free && Math.abs(x) <= free && Math.abs(u) > SLACK_FELT) {
        const locoIdx = t.vehicles.indexOf(loco!);
        const locoAhead = locoIdx < t.vehicles.length / 2;
        const stretching = (nx > 0) === locoAhead;
        events.slack = { kind: stretching ? 'run-out' : 'run-in', severity: Math.abs(u) };
      }
      if (isPlayer) events.drawbar = (t.vehicles.indexOf(loco!) < t.vehicles.length / 2 ? 1 : -1) * fc;
      t.speed = vCars;
      t.slackVel = u;
      t.slack = Math.max(-free * 4 - 0.5, Math.min(free * 4 + 0.5, nx));
    } else {
      const part = (f.loco ?? f.cars)!;
      t.speed = integrate(t.speed + t.slackVel, part, 0, dt);
      t.slack = 0;
      t.slackVel = 0;
    }
    const mv = moveTrain(net, s.switches, t, t.speed * dt);
    t = mv.train;
    if (mv.blocked) {
      t.speed = 0;
      t.slackVel = 0;
      if (isPlayer) events.bufferHit = true;
    }
    s = { ...s, switches: mv.sw, trains: s.trains.map((x) => (x.id === t.id ? t : x)) };
    if (t.speed !== 0) s = tryCouple(net, s, t.id, events);
  }
  return { state: s, events };
}

// ---------------------------------------------------------------- setup

export interface Spot {
  edge: string;
  s: number;
  dir: 1 | -1;
  kinds: VehicleKind[];
}

export function newSandbox(loco: EngineId, playerSpot: Omit<Spot, 'kinds'>, cuts: Spot[]): SandboxState {
  let id = 1;
  const mk = (kinds: VehicleKind[], spot: Omit<Spot, 'kinds'>, handbrake: boolean): Train => ({
    id: id++,
    vehicles: kinds.map((k) => ({ id: 1000 + id * 20 + kinds.indexOf(k), kind: k, reversed: false })),
    front: { edge: spot.edge, s: spot.s, dir: spot.dir },
    speed: 0,
    trainBrake: 0,
    indepBrake: handbrake ? 0 : 1,
    handbrake,
    load: 0,
    dyn: 0,
    slack: 0,
    slackVel: 0,
  });
  const player = mk([loco], playerSpot, false);
  const trains = [player, ...cuts.map((c) => mk(c.kinds, c, true))];
  // Unique vehicle ids
  let vid = 1;
  for (const t of trains) for (const v of t.vehicles) v.id = vid++;
  return { schemaVersion: SANDBOX_SCHEMA_VERSION, switches: {}, trains, playerTrain: player.id, controls: defaultControls(), nextId: id, jobs: { index: 0, done: 0 }, time: 'day' };
}

/**
 * The end of the player's train that is leading: the front when moving (or
 * set to move) forward, otherwise the rear. Facing outward, so walking from it
 * follows the route the train is about to take.
 */
export function leadingEnd(net: Network, s: SandboxState): { loc: Loc; forward: boolean } {
  const t = playerTrain(s);
  const forward = t.speed > 0.2 || (Math.abs(t.speed) <= 0.2 && s.controls.reverser >= 0);
  return { loc: forward ? t.front : rearLoc(net, s.switches, t), forward };
}

/** Add parked cuts (on handbrakes) with fresh train and vehicle ids. */
export function addCuts(s: SandboxState, cuts: Spot[]): SandboxState {
  let nextId = s.nextId;
  let vid = s.trains.reduce((m, t) => t.vehicles.reduce((mm, v) => Math.max(mm, v.id), m), 0) + 1;
  const added: Train[] = cuts.map((c) => ({
    id: nextId++,
    vehicles: c.kinds.map((k) => ({ id: vid++, kind: k, reversed: false })),
    front: { edge: c.edge, s: c.s, dir: c.dir },
    speed: 0,
    trainBrake: 0,
    indepBrake: 0,
    handbrake: true,
    load: 0,
    dyn: 0,
    slack: 0,
    slackVel: 0,
  }));
  return { ...s, nextId, trains: [...s.trains, ...added] };
}

/** Replace the player's locomotive type (only while stopped). */
export function swapLoco(s: SandboxState, loco: EngineId): SandboxState {
  const t = playerTrain(s);
  if (t.speed !== 0) return s;
  return { ...s, trains: s.trains.map((x) => (x.id !== t.id ? x : { ...x, vehicles: x.vehicles.map((v) => (isLoco(v.kind) ? { ...v, kind: loco } : v)) })) };
}

export function playerLoco(s: SandboxState): EngineId {
  return (locoOf(playerTrain(s))?.kind ?? 'kettle') as EngineId;
}
