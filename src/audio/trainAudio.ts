/**
 * Running sounds for the player's train. Recorded CC0 sounds (samples.ts) are
 * used where they have loaded: the Road's prime mover (idle and running loops,
 * pitched with the throttle), Kettle's exhaust chuff, rail-joint clacks,
 * flange and brake squeal, brake release, coupler clanks and the bell. Each
 * one falls back to the synthesized version below until its file has decoded,
 * or for good if it fails to load. The synthesized set:
 * - Road (diesel-electric): prime mover that spools between notches, exhaust,
 *   turbo whine and traction-motor hum.
 * - Kettle (steam): exhaust chuffs locked to wheel rotation (four per driver
 *   turn, accented), blower hiss and a quiet air pump at a stand.
 * - Bullet (electric): inverter "singing" at low speed, motor whine, fans.
 * - Everyone: rail-joint clicks per axle, rolling rumble, flange squeal on
 *   curves, brake-pipe exhaust, brake-shoe squeal, coupler clanks, the bell.
 * TrainSound.update() is called every animation frame with the sim's state.
 */
import { ENGINES, type EngineFamily, type EngineId } from '../content/engines';
import { bus, cached, noise, playBuffer, steer, type Bus } from './context';
import { loadSamples, loopSource, preloadSamples, sample, samplesWithPrefix } from './samples';
import type { SampleId } from './sampleManifest';

export interface TrainSoundInput {
  loco: EngineId;
  notch: number;
  /** m/s, signed. */
  speed: number;
  /** Actual train-brake application 0..1 and the handle's target. */
  trainBrake: number;
  trainBrakeTarget: number;
  indep: number;
  emergency: boolean;
  slipping: boolean;
  /** 1/m, absolute. */
  curvature: number;
  /** Axle positions behind the front of the train, metres. */
  axles: number[];
  /** Engine output 0..1 from the sim (load builds up behind the throttle). */
  load?: number;
  /** Dynamic brake effort 0..1: the grid blowers roar. */
  dyn?: number;
}

const JOINT = 11.9; // 39 ft jointed rail
/**
 * Rail clacks are scheduled this far ahead, at the moment each axle actually
 * crossed its joint, so a slow or skipped animation frame doesn't bunch them up.
 */
const CLACK_LOOKAHEAD = 0.05;
/** Most rail clacks sounding at once; a long train at speed would otherwise stack dozens. */
const MAX_CLACKS = 10;
/** Continuous layers (pitch, volume, filters) are steered at most this often. */
const STEER_HZ = 30;
const DRIVER_CIRCUMFERENCE = 4.4; // Kettle's 1.4 m drivers

function clickBuffer(ac: AudioContext) {
  return cached(ac, 'click', 0.14, (d, rate) => {
    for (let i = 0; i < d.length; i++) {
      const t = i / rate;
      const thud = Math.sin(2 * Math.PI * 62 * t) * Math.exp(-t * 38);
      const tick = (Math.random() * 2 - 1) * Math.exp(-t * 160);
      const ring = Math.sin(2 * Math.PI * 1830 * t) * Math.exp(-t * 90) * 0.25;
      d[i] = thud * 0.9 + tick * 0.6 + ring;
    }
  });
}

function chuffBuffer(ac: AudioContext) {
  // A burst of exhaust: noise with a quick attack and a breathy tail.
  return cached(ac, 'chuff', 0.45, (d, rate) => {
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / rate;
      const env = Math.min(1, t / 0.008) * Math.exp(-t * 9);
      const n = Math.random() * 2 - 1;
      lp += (n - lp) * 0.35;
      d[i] = (lp * 0.8 + n * 0.25) * env;
    }
  });
}

function clankBuffer(ac: AudioContext) {
  // Knuckle coupler: inharmonic steel partials, a crack and a low body thump.
  const partials = [187, 433, 1121, 1764, 2390, 3480];
  return cached(ac, 'clank', 1.2, (d, rate) => {
    for (let i = 0; i < d.length; i++) {
      const t = i / rate;
      let v = 0;
      partials.forEach((f, k) => {
        v += Math.sin(2 * Math.PI * f * t + k) * Math.exp(-t * (4 + k * 3)) / (k + 1.2);
      });
      v += (Math.random() * 2 - 1) * Math.exp(-t * 60) * 0.9;
      v += Math.sin(2 * Math.PI * 48 * t) * Math.exp(-t * 14) * 1.1;
      d[i] = v * 0.5;
    }
  });
}

function bellBuffer(ac: AudioContext) {
  // Locomotive bell: brass partials around 520 Hz with a long ring.
  const f0 = 520;
  const ratios: [number, number, number][] = [[0.5, 0.5, 1.2], [1, 1, 2], [1.19, 0.55, 2.6], [1.5, 0.45, 3.2], [2, 0.6, 3.5], [2.66, 0.35, 5], [3.4, 0.2, 7]];
  return cached(ac, 'bell', 2.2, (d, rate) => {
    for (let i = 0; i < d.length; i++) {
      const t = i / rate;
      let v = 0;
      for (const [r, a, decay] of ratios) v += Math.sin(2 * Math.PI * f0 * r * t) * a * Math.exp(-t * decay);
      v *= Math.min(1, t / 0.002);
      d[i] = v * 0.28;
    }
  });
}

interface Loop {
  src: AudioScheduledSourceNode;
  gain: GainNode;
}

export class TrainSound {
  private b: Bus;
  private nodes: AudioNode[] = [];
  private loops: AudioScheduledSourceNode[] = [];
  // Diesel
  private rpm = 0.3;
  private load = 0;
  private fire?: OscillatorNode;
  private sub?: OscillatorNode;
  private engineLp?: BiquadFilterNode;
  private engineGain?: GainNode;
  private lope?: OscillatorNode;
  private exhaust?: Loop & { bp: BiquadFilterNode };
  private turbo?: Loop & { osc: OscillatorNode };
  // Electric / traction motors
  private motor?: Loop & { osc: OscillatorNode; osc2: OscillatorNode };
  private inverter?: Loop & { osc: OscillatorNode };
  // Steam
  private chuffAcc = 0;
  private chuffCount = 0;
  private blower?: Loop;
  /** Dynamic-brake grid blowers. */
  private dbFan?: Loop & { bp: BiquadFilterNode; whine: OscillatorNode; whineGain: GainNode };
  private recSteam?: Loop & { node: AudioBufferSourceNode };
  private pumpT = 0;
  // Shared
  private rumble?: Loop & { lp: BiquadFilterNode };
  private squeal?: Loop & { osc: OscillatorNode; osc2: OscillatorNode };
  private brakeSqueal?: Loop & { osc: OscillatorNode };
  private airHiss?: Loop & { bp: BiquadFilterNode };
  private travelled = 0;
  private lastAxleJoint: number[] = [];
  /** When each sounding clack ends (audio clock). */
  private clackEnds: number[] = [];
  private steerT = 1;
  private lastTB = 0;
  private lastIndep = 0;
  private wasMoving = false;
  private bellTimer: ReturnType<typeof setInterval> | null = null;
  private disposed = false;
  // Recorded layers, built once their files have decoded.
  private recEngine?: { idle: AudioBufferSourceNode; run: AudioBufferSourceNode; idleGain: GainNode; runGain: GainNode };
  private recFlange?: Loop & { node: AudioBufferSourceNode };
  private recBrake?: Loop & { node: AudioBufferSourceNode };
  private recDone = false;
  private lastReleaseAt = -10;
  // Recorded lineside layers from the ambience set (amb-*), once loaded.
  private recRoar?: Loop & { node: AudioBufferSourceNode };
  private recComp?: Loop & { node: AudioBufferSourceNode };
  /** Compressor duty cycle at a stand: seconds until it next cuts in or out. */
  private compT = 20 + Math.random() * 20;
  private compOn = false;

  private family: EngineFamily;
  /** Engine sound pitch (1 = the recording). */
  private pitch: number;
  private hasDynamic: boolean;
  /** Big Iron runs on the full recorded notch set (idle, low, mid, high) instead of the two-loop engine. */
  private notchSet: boolean;
  private recNotch?: { gains: GainNode[]; srcs: AudioBufferSourceNode[] };
  private createdAt: number;
  private duckUntil = 0;
  private lastNotch = 0;
  private wasRevved = false;

  constructor(b: Bus, loco: EngineId) {
    this.b = b;
    this.family = ENGINES[loco].family;
    this.pitch = ENGINES[loco].pitch;
    this.hasDynamic = ENGINES[loco].drive.dynamicBrake > 0;
    this.notchSet = loco === 'heavy';
    this.createdAt = b.ac.currentTime;
    this.build();
    if (this.notchSet) {
      // Fetched only when this engine is picked; the engine cranks over as soon as the start clip arrives.
      void loadSamples(samplesWithPrefix('diesel-')).then(() => {
        const buf = sample('diesel-start');
        if (this.disposed || !buf || this.b.ac.currentTime - this.createdAt > 4) return;
        playBuffer(this.b, buf, { gain: 0.55, rate: 0.87, echo: 0.2 });
        this.duckUntil = this.b.ac.currentTime + 4.5;
      });
    }
  }

  private oneShot(id: SampleId, gain: number, duck: number) {
    const buf = sample(id);
    if (!buf) return;
    playBuffer(this.b, buf, { gain, echo: 0.2 });
    this.duckUntil = Math.max(this.duckUntil, this.b.ac.currentTime + Math.min(duck, buf.duration));
  }

  static create(loco: EngineId): TrainSound | null {
    const b = bus();
    if (!b) return null;
    void preloadSamples();
    return new TrainSound(b, loco);
  }

  /** Swaps in recorded loops as their files finish decoding. Cheap once all are built. */
  private adoptRecordings() {
    const { ac, out } = this.b;
    if (this.family === 'diesel' && !this.recEngine && !this.recNotch) {
      const idleBuf = sample('engine-idle');
      const runBuf = sample('engine-run');
      if (idleBuf && runBuf) {
        const idle = loopSource(ac, idleBuf, 'engine-idle');
        const run = loopSource(ac, runBuf, 'engine-run');
        const idleGain = this.gainNode(0);
        const runGain = this.gainNode(0);
        idle.connect(idleGain).connect(out);
        run.connect(runGain).connect(out);
        this.loops.push(idle, run);
        this.recEngine = { idle, run, idleGain, runGain };
        // The synthesized prime mover steps aside; its exhaust roar and turbo stay as a load layer.
        this.retireSynthEngine();
      }
    }
    if (this.notchSet && !this.recNotch) {
      const ids: SampleId[] = ['diesel-idle', 'diesel-notch-low', 'diesel-notch-mid', 'diesel-notch-high'];
      const bufs = ids.map((id) => sample(id));
      if (bufs.every((x) => x)) {
        const gains: GainNode[] = [];
        const srcs = ids.map((id, i) => {
          const src = loopSource(ac, bufs[i]!, id);
          const g = this.gainNode(0);
          src.connect(g).connect(out);
          this.loops.push(src);
          gains.push(g);
          return src;
        });
        this.recNotch = { gains, srcs };
        this.retireSynthEngine();
        // The notch set replaces the two-loop recorded engine too.
        if (this.recEngine) {
          const { idle, run, idleGain, runGain } = this.recEngine;
          this.retire([idle, run], [idleGain, runGain]);
        }
      }
    }
    if (!this.recFlange) {
      const buf = sample('flange');
      if (buf) {
        const node = loopSource(ac, buf, 'flange');
        const gain = this.gainNode(0);
        node.connect(gain).connect(out);
        this.loops.push(node);
        this.recFlange = { src: node, node, gain };
        if (this.squeal) this.retire([this.squeal.osc, this.squeal.osc2], [this.squeal.gain]);
        this.squeal = undefined;
      }
    }
    if (!this.recBrake) {
      const buf = sample('brake-squeal');
      if (buf) {
        const node = loopSource(ac, buf, 'brake-squeal');
        const gain = this.gainNode(0);
        node.connect(gain).connect(out);
        this.loops.push(node);
        this.recBrake = { src: node, node, gain };
        if (this.brakeSqueal) this.retire([this.brakeSqueal.osc], [this.brakeSqueal.gain]);
        this.brakeSqueal = undefined;
      }
    }
    if (this.family === 'steam' && !this.recSteam) {
      const buf = sample('steam-idle');
      if (buf) {
        // Recorded engine simmering at a stand: safety valve, blower and air pump.
        const node = loopSource(ac, buf, 'steam-idle');
        node.playbackRate.value = this.pitch;
        const gain = this.gainNode(0);
        node.connect(gain).connect(out);
        this.loops.push(node);
        this.recSteam = { src: node, node, gain };
        if (this.blower) this.retire([this.blower.src], [this.blower.gain]);
        this.blower = undefined;
      }
    }
    this.recDone = (this.family !== 'diesel' || !!this.recEngine || !!this.recNotch) && (!this.notchSet || !!this.recNotch) && (this.family !== 'steam' || !!this.recSteam) && !!this.recFlange && !!this.recBrake;
  }

  /**
   * Fades out and switches off layers the recordings have replaced, so the audio
   * thread stops computing oscillators and filters that only ever play silence.
   */
  private retire(sources: AudioScheduledSourceNode[], gains: GainNode[]) {
    const t = this.b.ac.currentTime;
    for (const g of gains) {
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(0, t, 0.1);
    }
    for (const s of sources) {
      try {
        s.stop(t + 0.6);
      } catch {
        /* already stopped */
      }
      s.onended = () => s.disconnect();
    }
    this.loops = this.loops.filter((l) => !sources.includes(l));
    window.setTimeout(() => gains.forEach((g) => g.disconnect()), 900);
  }

  private retireSynthEngine() {
    if (!this.fire || !this.sub || !this.lope || !this.engineGain) return;
    this.retire([this.fire, this.sub, this.lope], [this.engineGain]);
    this.fire = this.sub = this.lope = this.engineLp = this.engineGain = undefined;
  }

  private gainNode(v = 0): GainNode {
    const g = this.b.ac.createGain();
    g.gain.value = v;
    this.nodes.push(g);
    return g;
  }

  private noiseLoop(): { src: AudioBufferSourceNode } {
    const src = this.b.ac.createBufferSource();
    src.buffer = noise(this.b.ac);
    src.loop = true;
    src.start(this.b.ac.currentTime, Math.random());
    this.loops.push(src);
    return { src };
  }

  private osc(type: OscillatorType, f: number): OscillatorNode {
    const o = this.b.ac.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.start();
    this.loops.push(o);
    return o;
  }

  private filter(type: BiquadFilterType, f: number, q = 0.7): BiquadFilterNode {
    const n = this.b.ac.createBiquadFilter();
    n.type = type;
    n.frequency.value = f;
    n.Q.value = q;
    this.nodes.push(n);
    return n;
  }

  private build() {
    const { out } = this.b;
    // Rolling rumble (everyone).
    {
      const { src } = this.noiseLoop();
      const lp = this.filter('lowpass', 180, 0.5);
      const gain = this.gainNode(0);
      src.connect(lp).connect(gain).connect(out);
      this.rumble = { src, gain, lp };
    }
    // Flange squeal.
    {
      const osc = this.osc('sine', 2700);
      const osc2 = this.osc('sine', 4150);
      const gain = this.gainNode(0);
      const g2 = this.gainNode(0.4);
      osc.connect(gain);
      osc2.connect(g2).connect(gain);
      gain.connect(out);
      this.squeal = { src: osc, gain, osc, osc2 };
    }
    // Brake shoe squeal.
    {
      const osc = this.osc('triangle', 1650);
      const gain = this.gainNode(0);
      const bp = this.filter('bandpass', 1650, 4);
      osc.connect(bp).connect(gain).connect(out);
      this.brakeSqueal = { src: osc, gain, osc };
    }
    // Dynamic-brake grid blowers: a rushing fan roar with a faint motor whine.
    if (this.hasDynamic) {
      const { src } = this.noiseLoop();
      const bp = this.filter('bandpass', 650, 0.7);
      const gain = this.gainNode(0);
      src.connect(bp).connect(gain).connect(out);
      const whine = this.osc('sine', 300);
      const whineGain = this.gainNode(0);
      whine.connect(whineGain).connect(out);
      this.dbFan = { src, gain, bp, whine, whineGain };
    }
    // Brake pipe exhaust.
    {
      const { src } = this.noiseLoop();
      const bp = this.filter('bandpass', 2400, 0.8);
      const gain = this.gainNode(0);
      src.connect(bp).connect(gain).connect(out);
      this.airHiss = { src, gain, bp };
    }

    if (this.family === 'diesel') {
      // Prime mover: firing pulses through a body filter, a half-rate sub and a lumpy
      // once-per-revolution amplitude lope.
      const fire = this.osc('sawtooth', 84);
      const sub = this.osc('square', 42);
      const subG = this.gainNode(0.35);
      const engineLp = this.filter('lowpass', 320, 1.5);
      const lopeDepth = this.gainNode(0.07);
      const engineGain = this.gainNode(0.18);
      const lope = this.osc('sine', 5.3);
      lope.connect(lopeDepth).connect(engineGain.gain);
      fire.connect(engineLp);
      sub.connect(subG).connect(engineLp);
      engineLp.connect(engineGain).connect(out);
      Object.assign(this, { fire, sub, engineLp, engineGain, lope });
      // Exhaust roar.
      const { src } = this.noiseLoop();
      const bp = this.filter('bandpass', 260, 1.1);
      const eg = this.gainNode(0);
      src.connect(bp).connect(eg).connect(out);
      this.exhaust = { src, gain: eg, bp };
      // Turbo.
      const t = this.osc('sine', 1200);
      const tg = this.gainNode(0);
      t.connect(tg).connect(out);
      this.turbo = { src: t, gain: tg, osc: t };
    }
    if (this.family === 'diesel' || this.family === 'electric') {
      const osc = this.osc('sawtooth', 100);
      const osc2 = this.osc('sine', 200);
      const lp = this.filter('lowpass', 1800, 1);
      const gain = this.gainNode(0);
      const g2 = this.gainNode(0.6);
      osc.connect(lp);
      osc2.connect(g2).connect(lp);
      lp.connect(gain).connect(out);
      this.motor = { src: osc, gain, osc, osc2 };
    }
    if (this.family === 'electric') {
      const osc = this.osc('square', 340);
      const bp = this.filter('bandpass', 700, 1.2);
      const gain = this.gainNode(0);
      osc.connect(bp).connect(gain).connect(out);
      this.inverter = { src: osc, gain, osc };
      // Cooling fans: a steady low whoosh.
      const { src } = this.noiseLoop();
      const fbp = this.filter('bandpass', 180, 0.9);
      const fg = this.gainNode(0.035);
      src.connect(fbp).connect(fg).connect(out);
    }
    if (this.family === 'steam') {
      // Blower / safety-valve simmer.
      const { src } = this.noiseLoop();
      const hp = this.filter('highpass', 3000, 0.5);
      const gain = this.gainNode(0.018);
      src.connect(hp).connect(gain).connect(out);
      this.blower = { src, gain };
    }
  }

  private chuff(when: number, strength: number, speed: number, accent: number) {
    const { ac } = this.b;
    const rec = sample('chuff');
    if (rec) {
      // Recorded exhaust beat: brighter and a touch quicker as speed rises.
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1400 + Math.min(speed, 25) * 90 + Math.random() * 300;
      const rate = 0.92 + Math.min(speed, 25) * 0.012 + Math.random() * 0.08;
      playBuffer(this.b, rec, { gain: strength * accent * 1.15, rate, when, filter: lp });
      return;
    }
    const f = this.filter('bandpass', 380 + Math.random() * 160 + speed * 6, 0.9);
    const rate = 0.85 + Math.min(speed, 25) * 0.025 + Math.random() * 0.06;
    playBuffer(this.b, chuffBuffer(ac), { gain: strength * accent, rate, when, filter: f });
  }

  update(p: TrainSoundInput, dt: number) {
    if (this.disposed) return;
    const { ac } = this.b;
    const now = ac.currentTime;
    const v = Math.abs(p.speed);
    if (!this.recDone) this.adoptRecordings();
    this.steerT += dt;
    const steerNow = this.steerT >= 1 / STEER_HZ;
    if (steerNow) this.steerT = 0;
    const set = (param: AudioParam, value: number, tc = 0.08) => {
      if (steerNow) steer(param, value, now, tc);
    };

    // Rolling rumble.
    if (this.rumble) {
      set(this.rumble.gain.gain, v < 0.05 ? 0 : Math.min(0.2, 0.02 + v * 0.007));
      set(this.rumble.lp.frequency, 120 + v * 22);
    }
    this.updateLineside(v, dt, now, set);

    // Rail joints: one click per axle per joint, quieter further back.
    this.travelled += p.speed * dt;
    const axles = p.axles.slice(0, 24);
    if (this.lastAxleJoint.length !== axles.length) this.lastAxleJoint = axles.map((o) => Math.floor((this.travelled - o) / JOINT));
    if (v > 0.3) {
      const synthClick = clickBuffer(ac);
      const clacks = [sample('clack-1'), sample('clack-2')].filter((c): c is AudioBuffer => c !== null);
      this.clackEnds = this.clackEnds.filter((t) => t > now);
      axles.forEach((o, i) => {
        const pos = this.travelled - o;
        const j = Math.floor(pos / JOINT);
        if (j === this.lastAxleJoint[i]) return;
        this.lastAxleJoint[i] = j;
        // How long ago the axle crossed the joint, so the click lands on time.
        const past = p.speed >= 0 ? pos - j * JOINT : (j + 1) * JOINT - pos;
        const when = now + CLACK_LOOKAHEAD - Math.min(CLACK_LOOKAHEAD, past / v);
        if (this.clackEnds.length >= MAX_CLACKS) return;
        const gain = Math.min(0.55, 0.08 + v * 0.02) / (1 + o / 18);
        const rec = clacks.length ? clacks[Math.floor(Math.random() * clacks.length)]! : null;
        const rate = (rec ? 0.85 : 0.9) + Math.random() * 0.2 + Math.min(v, 30) * 0.004;
        const buf = rec ?? synthClick;
        this.clackEnds.push(when + buf.duration / rate);
        playBuffer(this.b, buf, { gain: rec ? gain * 0.9 : gain, rate, when });
      });
    } else {
      this.lastAxleJoint = axles.map((o) => Math.floor((this.travelled - o) / JOINT));
    }

    // Flange squeal on tight curves.
    if (this.recFlange) {
      const amt = Math.max(0, p.curvature - 1 / 220) * 220;
      const flutter = 0.7 + 0.3 * Math.sin(now * 3.1) * Math.sin(now * 1.3);
      const g = v > 1.5 ? Math.min(0.32, amt * 0.22) * Math.min(1, v / 6) * flutter : 0;
      set(this.recFlange.gain.gain, g, 0.2);
      set(this.recFlange.node.playbackRate, 0.94 + Math.min(v, 20) * 0.005, 0.3);
    } else if (this.squeal) {
      const amt = Math.max(0, p.curvature - 1 / 220) * 220;
      const flutter = 0.6 + 0.4 * Math.sin(now * 7.3) * Math.sin(now * 2.1);
      const g = v > 1.5 ? Math.min(0.05, amt * 0.035) * Math.min(1, v / 6) * flutter : 0;
      set(this.squeal.gain.gain, g, 0.15);
      set(this.squeal.osc.frequency, 2600 + Math.sin(now * 1.7) * 140);
      set(this.squeal.osc2.frequency, 4100 + Math.sin(now * 2.3) * 200);
    }

    // Brakes.
    const brake = Math.max(p.trainBrake, p.indep * 0.7);
    if (this.recBrake) {
      const g = v > 0.2 && v < 7 && brake > 0.2 ? (brake - 0.2) * (1 - v / 7) * 0.5 : 0;
      set(this.recBrake.gain.gain, g, 0.12);
      set(this.recBrake.node.playbackRate, 0.9 + v * 0.03, 0.2);
    } else if (this.brakeSqueal) {
      const g = v > 0.2 && v < 7 && brake > 0.2 ? (brake - 0.2) * (1 - v / 7) * 0.09 : 0;
      set(this.brakeSqueal.gain.gain, g, 0.1);
      set(this.brakeSqueal.osc.frequency, 1500 + v * 40 + Math.sin(now * 5) * 30);
    }
    if (this.airHiss) {
      const applying = p.emergency ? p.trainBrake < 0.98 : p.trainBrakeTarget > p.trainBrake + 0.015;
      const g = applying ? (p.emergency ? 0.32 : 0.07) : 0;
      set(this.airHiss.gain.gain, g, applying ? 0.04 : 0.25);
      set(this.airHiss.bp.frequency, p.emergency ? 900 : 2400);
    }
    // Releasing: a short "pssh". Independent brake moves: a smaller one.
    if (this.lastTB - p.trainBrakeTarget > 0.05) this.brakeRelease(this.lastTB - p.trainBrakeTarget);
    if (Math.abs(p.indep - this.lastIndep) > 0.2) this.puff(0.05, 4000);
    this.lastTB = p.trainBrakeTarget;
    this.lastIndep = p.indep;
    // Slack run-in thunk when a train comes to a stand under brake.
    const moving = v > 0.4;
    if (this.wasMoving && v < 0.08 && brake > 0.1) this.clank(0.25);
    if (moving) this.wasMoving = true;
    else if (v < 0.08) this.wasMoving = false;

    // Motive power.
    const notch = p.notch;
    if (this.family === 'diesel') {
      const targetRpm = 0.35 + (notch / 8) * 0.65 + (p.slipping ? 0.05 : 0);
      const rate = targetRpm > this.rpm ? 0.13 : 0.2; // spools up slower than it drops
      this.rpm += Math.sign(targetRpm - this.rpm) * Math.min(Math.abs(targetRpm - this.rpm), rate * dt);
      // The sim's engine load (it builds up over seconds behind the throttle) drives the labouring layers.
      this.load = p.load ?? this.load + (notch / 8 - this.load) * Math.min(1, dt * 1.5);
      const fireHz = 240 * this.rpm * this.pitch; // 16 cylinders, two-stroke: 16 firings per rev
      if (this.fire && this.sub && this.lope && this.engineLp) {
        // The synthesized prime mover, until the recordings arrive and it is switched off.
        set(this.fire.frequency, fireHz, 0.05);
        set(this.sub.frequency, fireHz / 2, 0.05);
        set(this.lope.frequency, fireHz / 16, 0.05);
        set(this.engineLp.frequency, 220 + fireHz * 1.2 + this.load * 500, 0.1);
      }
      if (this.recNotch) {
        // Recorded notch set from one take: crossfade idle → low (1-3) → mid (4-6) → high (7-8)
        // along the engine's rpm, nudging each loop's pitch within its band.
        const n = ((this.rpm - 0.35) / 0.65) * 8;
        const centres = [0, 2, 5, 7.5];
        const now = this.b.ac.currentTime;
        const duck = now < this.duckUntil ? 0.55 : 1;
        const fadeIn = Math.min(1, Math.max(0, (now - this.createdAt - 2.5) / 2));
        const level = (0.55 + this.load * 0.25) * duck * fadeIn;
        let k = 0;
        while (k < centres.length - 2 && n > centres[k + 1]!) k++;
        const f = Math.max(0, Math.min(1, (n - centres[k]!) / (centres[k + 1]! - centres[k]!)));
        this.recNotch.gains.forEach((g, i) => {
          const w = i === k ? Math.cos((f * Math.PI) / 2) : i === k + 1 ? Math.sin((f * Math.PI) / 2) : 0;
          set(g.gain, level * w, 0.15);
          set(this.recNotch!.srcs[i]!.playbackRate, Math.max(0.9, Math.min(1.12, 1 + (n - centres[i]!) * 0.025)), 0.2);
        });
        // Transitions: the turbo spooling up on a big throttle opening, winding down, then settling at idle.
        if (notch >= 3 && this.lastNotch === 0 && this.rpm < 0.5) this.oneShot('diesel-throttle-up', 0.32, 5);
        if (notch === 0 && this.lastNotch >= 5) this.oneShot('diesel-throttle-down', 0.3, 5);
        if (this.rpm > 0.6) this.wasRevved = true;
        if (this.wasRevved && this.rpm < 0.37 && notch === 0) {
          this.wasRevved = false;
          this.oneShot('diesel-settle-idle', 0.28, 3);
        }
        this.lastNotch = notch;
      } else if (this.recEngine) {
        // Recorded EMD prime mover: the idle loop pitches up through the low notches and
        // hands over to the running loop (recorded about 25% faster) from notch 2-5.
        const pitch = (1 + ((this.rpm - 0.35) / 0.65) * 0.85) * this.pitch;
        const w = Math.max(0, Math.min(1, (this.rpm - 0.45) / 0.28));
        const level = 0.42 + this.load * 0.3;
        set(this.recEngine.idle.playbackRate, pitch, 0.08);
        set(this.recEngine.run.playbackRate, pitch / 1.25, 0.08);
        set(this.recEngine.idleGain.gain, level * Math.cos((w * Math.PI) / 2), 0.15);
        set(this.recEngine.runGain.gain, level * Math.sin((w * Math.PI) / 2) * 1.1, 0.15);
      } else if (this.engineGain) {
        set(this.engineGain.gain, 0.12 + this.load * 0.14, 0.15);
      }
      if (this.exhaust) {
        set(this.exhaust.gain.gain, (this.recEngine || this.recNotch ? 0.5 : 1) * (0.03 + this.load * 0.16), 0.2);
        set(this.exhaust.bp.frequency, 180 + this.rpm * 260, 0.2);
      }
      if (this.turbo) {
        const spool = Math.max(0, this.rpm - 0.55) / 0.45;
        set(this.turbo.gain.gain, spool * spool * 0.025, 0.4);
        set(this.turbo.osc.frequency, 900 + spool * 2600, 0.6);
      }
    }
    if (this.dbFan) {
      const d = p.dyn ?? 0;
      const spin = d * (0.4 + 0.6 * Math.min(1, v / 8));
      set(this.dbFan.gain.gain, spin * 0.09, 0.4);
      set(this.dbFan.bp.frequency, 420 + spin * 900, 0.5);
      set(this.dbFan.whineGain.gain, spin * 0.008, 0.5);
      set(this.dbFan.whine.frequency, 180 + spin * 420, 0.6);
    }
    if (this.motor) {
      const pull = notch > 0 ? notch / 8 : (p.dyn ?? 0) > 0.05 ? 0.5 * (p.dyn ?? 0) : 0.15;
      const base = this.family === 'electric' ? 38 : 22;
      const g = v < 0.2 ? 0 : Math.min(this.family === 'electric' ? 0.07 : 0.035, (0.01 + pull * 0.05) * Math.min(1, v / 2));
      set(this.motor.gain.gain, g, 0.12);
      set(this.motor.osc.frequency, 30 + v * base, 0.05);
      set(this.motor.osc2.frequency, (30 + v * base) * 2.02, 0.05);
    }
    if (this.inverter) {
      // Low-speed inverter "singing": stepped carrier frequencies as the train starts.
      const steps = [340, 382, 428, 454, 509, 572, 642, 680];
      const idx = Math.min(steps.length - 1, Math.floor(v / 1.1));
      const g = notch > 0 && v > 0.05 && v < 9 ? 0.035 * (notch / 8 + 0.3) : 0;
      set(this.inverter.gain.gain, g, 0.08);
      set(this.inverter.osc.frequency, steps[idx]! + (v % 1.1) * 30, 0.03);
    }
    if (this.family === 'steam') {
      // Four exhaust beats per driver revolution, accented like a real two-cylinder engine.
      const wheelSpeed = v * (p.slipping ? 2.6 : 1);
      this.chuffAcc += wheelSpeed * dt;
      const spacing = (DRIVER_CIRCUMFERENCE / this.pitch) / 4; // bigger drivers (lower pitch) chuff less often
      const strength = notch > 0 ? 0.12 + (notch / 8) * 0.5 : v > 0.5 ? 0.03 : 0;
      let n = 0;
      while (this.chuffAcc >= spacing && n < 6) {
        this.chuffAcc -= spacing;
        const accent = [1, 0.7, 0.9, 0.62][this.chuffCount++ % 4]!;
        if (strength > 0) this.chuff(now + n * 0.005, strength, v, accent);
        n++;
      }
      if (this.chuffAcc > spacing) this.chuffAcc = 0;
      if (this.recSteam) {
        set(this.recSteam.gain.gain, v < 0.5 ? 0.45 : Math.max(0.08, 0.3 - v * 0.02), 0.6);
        if (this.blower) set(this.blower.gain.gain, 0, 0.5);
      } else if (this.blower) set(this.blower.gain.gain, notch === 0 ? 0.03 : 0.015, 0.5);
      // Air pump panting at a stand.
      if (v < 0.1 && !this.recSteam) {
        this.pumpT += dt;
        if (this.pumpT > 1.6) {
          this.pumpT = 0;
          this.puff(0.035, 1400);
          this.thump(0.06);
        }
      }
    }
  }

  /** A burst of air. */
  puff(gain: number, freq: number) {
    const { ac } = this.b;
    const f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = 0.7;
    playBuffer(this.b, chuffBuffer(ac), { gain: gain * 3, rate: 0.6, filter: f });
  }

  /** Brake-pipe release: the recorded "pssh", sized to how far the handle came off. */
  private brakeRelease(amount: number) {
    const rec = sample('air-release');
    if (!rec) {
      this.puff(0.08, 3200);
      return;
    }
    const { ac } = this.b;
    const t = ac.currentTime;
    if (t - this.lastReleaseAt < 0.6) return;
    this.lastReleaseAt = t;
    const src = ac.createBufferSource();
    src.buffer = rec;
    src.playbackRate.value = 1 + Math.random() * 0.08;
    const g = ac.createGain();
    const len = 0.5 + Math.min(1, amount * 2) * 2.2;
    const peak = 0.16 + Math.min(1, amount) * 0.22;
    g.gain.setValueAtTime(peak, t);
    g.gain.setValueAtTime(peak, t + len * 0.4);
    g.gain.linearRampToValueAtTime(0, t + len);
    src.connect(g).connect(this.b.out);
    src.start(t);
    src.stop(t + len + 0.05);
    src.onended = () => g.disconnect();
  }

  private thump(gain: number) {
    playBuffer(this.b, clickBuffer(this.b.ac), { gain, rate: 0.6 });
  }

  /** Builds a recorded loop from the ambience set, silent, once it has decoded. */
  private ambLoop(id: 'amb-rail-roar' | 'amb-compressor'): (Loop & { node: AudioBufferSourceNode }) | undefined {
    const buf = sample(id);
    if (!buf) return undefined;
    const node = loopSource(this.b.ac, buf, id);
    const gain = this.gainNode(0);
    node.connect(gain).connect(this.b.out);
    this.loops.push(node);
    return { src: node, node, gain };
  }

  /**
   * Wheel-and-rail roar that grows with speed, and the main reservoir
   * compressor cutting in and out while a diesel or electric stands.
   */
  private updateLineside(v: number, dt: number, now: number, set: (param: AudioParam, value: number, tc?: number) => void) {
    this.recRoar ??= this.ambLoop('amb-rail-roar');
    if (this.recRoar) {
      const g = v < 1.2 ? 0 : Math.min(0.3, (v - 1.2) * 0.016);
      set(this.recRoar.gain.gain, g, 0.4);
      set(this.recRoar.node.playbackRate, 0.78 + Math.min(v, 35) * 0.011, 0.5);
    }
    if (this.family === 'steam') return;
    this.recComp ??= this.ambLoop('amb-compressor');
    if (!this.recComp) return;
    this.compT -= dt;
    const standing = v < 0.1;
    if (this.compOn && (this.compT <= 0 || !standing)) {
      // Governor cuts out: the motor runs down and the unloader blows off.
      this.compOn = false;
      this.compT = 35 + Math.random() * 40;
      this.recComp.gain.gain.setTargetAtTime(0, now, 0.25);
      const stop = sample('amb-compressor-stop');
      if (stop && standing) playBuffer(this.b, stop, { gain: 0.16, rate: this.pitch });
    } else if (!this.compOn && standing && this.compT <= 0) {
      this.compOn = true;
      this.compT = 9 + Math.random() * 9;
      this.recComp.node.playbackRate.value = this.pitch;
      this.recComp.gain.gain.setTargetAtTime(0.14, now, 0.6);
    }
  }

  /** Slack running in or out down the train: a rolling slam, then coupler clanks. */
  slack(severity: number, cars: number) {
    const rec = sample('amb-slack');
    if (rec) {
      playBuffer(this.b, rec, { gain: Math.min(0.85, 0.2 + severity * 0.45), rate: 0.92 + Math.random() * 0.12, echo: 0.15 });
      if (severity >= 0.6) this.clank(Math.min(1, 0.2 + severity * 0.4), Math.min(3, cars));
      return;
    }
    this.clank(Math.min(1, 0.25 + severity * 0.5), Math.min(6, cars));
  }

  /** Coupler or slack clank. */
  clank(strength: number, cascade = 0) {
    const { ac } = this.b;
    const now = ac.currentTime;
    const hard = sample('couple-hard');
    const soft = sample('couple-soft');
    if (hard && soft) {
      // Recorded knuckle couplers: the hit, then slack running in down the train.
      playBuffer(this.b, strength >= 0.9 ? hard : soft, { gain: 0.75 * strength, rate: 0.95 + Math.random() * 0.1, echo: 0.2 });
      for (let i = 1; i <= cascade; i++) {
        playBuffer(this.b, soft, { gain: (0.5 * strength) / (1 + i * 0.6), rate: 0.85 + Math.random() * 0.25, when: now + i * 0.18 + Math.random() * 0.04 });
      }
      return;
    }
    const buf = clankBuffer(ac);
    playBuffer(this.b, buf, { gain: 0.35 * strength, rate: 0.95 + Math.random() * 0.1, echo: 0.25 });
    for (let i = 1; i <= cascade; i++) {
      playBuffer(this.b, buf, { gain: (0.28 * strength) / (1 + i * 0.6), rate: 0.85 + Math.random() * 0.2, when: now + i * 0.16 + Math.random() * 0.03 });
    }
  }

  setBell(on: boolean) {
    if (on && !this.bellTimer) {
      const ring = () => {
        const rec = sample('bell');
        playBuffer(this.b, rec ?? bellBuffer(this.b.ac), { gain: rec ? 0.5 : 0.32, echo: 0.3, rate: 1 + Math.random() * 0.004 });
      };
      ring();
      this.bellTimer = setInterval(ring, 640);
    } else if (!on && this.bellTimer) {
      clearInterval(this.bellTimer);
      this.bellTimer = null;
    }
  }

  /** Three quick bell strikes when a switching job is finished. */
  jobDone() {
    const rec = sample('bell');
    const now = this.b.ac.currentTime;
    for (let i = 0; i < 3; i++) playBuffer(this.b, rec ?? bellBuffer(this.b.ac), { gain: rec ? 0.45 : 0.3, echo: 0.3, rate: 1.12, when: now + i * 0.22 });
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    // Big Iron shuts down when it leaves (pitched down: the clip is a smaller engine).
    const off = this.notchSet && this.recNotch ? sample('diesel-shutdown') : null;
    if (off) playBuffer(this.b, off, { gain: 0.4, rate: 0.87, echo: 0.2 });
    this.setBell(false);
    const t = this.b.ac.currentTime;
    for (const s of this.loops) {
      try {
        s.stop(t + 0.05);
      } catch {
        /* already stopped */
      }
    }
    window.setTimeout(() => this.nodes.forEach((n) => n.disconnect()), 200);
  }
}

/** A short mechanical detent click for cab levers. */
export function uiDetent() {
  const b = bus();
  if (!b) return;
  const f = b.ac.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = 900;
  playBuffer(b, clickBuffer(b.ac), { gain: 0.18, rate: 2.2, filter: f });
}
