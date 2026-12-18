/**
 * Synthesized horns (Web Audio, no sample files). Each voice sustains until
 * stop() is called; callers wire stop() to pointerup, pointercancel,
 * pointerleave, lostpointercapture, blur and visibilitychange.
 */
export type HornId = 'steam-chime' | 'diesel-air' | 'electric-twotone';

export interface HornVoice {
  stop(): void;
}

interface HornRecipe {
  /** Fundamental frequencies of the chord, Hz. */
  notes: number[];
  wave: OscillatorType;
  /** Low-pass cutoff, Hz. */
  cutoff: number;
  /** Amount of breathy noise 0..1. */
  breath: number;
  attack: number;
  release: number;
  /** Slight pitch scoop on attack (fraction of pitch). */
  scoop: number;
  /** Two-tone alternation period in seconds (0 = chord). */
  alternate: number;
  gain: number;
}

export const HORN_RECIPES: Record<HornId, HornRecipe> = {
  // Kettle: a steam chime whistle, soft and breathy, minor-sixth chord.
  'steam-chime': { notes: [370, 440, 554, 622], wave: 'triangle', cutoff: 2600, breath: 0.35, attack: 0.12, release: 0.35, scoop: 0.04, alternate: 0, gain: 0.16 },
  // Road: a diesel five-chime air horn, brassy and loud.
  'diesel-air': { notes: [262, 311, 370, 415, 494], wave: 'sawtooth', cutoff: 1500, breath: 0.08, attack: 0.05, release: 0.18, scoop: 0.02, alternate: 0, gain: 0.09 },
  // Bullet: a bright electric two-tone horn that alternates.
  'electric-twotone': { notes: [660, 880], wave: 'square', cutoff: 3200, breath: 0, attack: 0.02, release: 0.08, scoop: 0, alternate: 0.42, gain: 0.07 },
};

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let volume = 0.8;

export function setMasterVolume(v: number) {
  volume = Math.max(0, Math.min(1, v));
  if (master) master.gain.value = volume;
}

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) {
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function noiseBuffer(ac: AudioContext): AudioBuffer {
  const buf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

export function startHorn(id: HornId): HornVoice {
  const ac = audio();
  if (!ac || !master) return { stop() {} };
  const r = HORN_RECIPES[id];
  const t0 = ac.currentTime;
  const out = ac.createGain();
  out.gain.setValueAtTime(0, t0);
  out.gain.linearRampToValueAtTime(r.gain, t0 + r.attack);
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = r.cutoff;
  lp.Q.value = 0.8;
  lp.connect(out);
  out.connect(master);

  const sources: AudioScheduledSourceNode[] = [];
  const gains: GainNode[] = [];
  r.notes.forEach((f, i) => {
    const o = ac.createOscillator();
    o.type = r.wave;
    o.frequency.setValueAtTime(f * (1 - r.scoop), t0);
    o.frequency.linearRampToValueAtTime(f, t0 + r.attack * 1.5);
    o.detune.value = (i % 2 ? 1 : -1) * 4;
    const g = ac.createGain();
    g.gain.value = r.alternate ? (i === 0 ? 1 : 0) : 1 / r.notes.length;
    o.connect(g).connect(lp);
    o.start(t0);
    sources.push(o);
    gains.push(g);
  });

  let altTimer: ReturnType<typeof setInterval> | null = null;
  if (r.alternate && gains.length >= 2) {
    let which = 0;
    altTimer = setInterval(() => {
      which = 1 - which;
      const t = ac.currentTime;
      gains.forEach((g, i) => g.gain.setTargetAtTime(i === which ? 1 : 0, t, 0.01));
    }, r.alternate * 1000);
  }

  if (r.breath > 0) {
    const n = ac.createBufferSource();
    n.buffer = noiseBuffer(ac);
    n.loop = true;
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = r.notes[0]! * 3;
    bp.Q.value = 1.2;
    const ng = ac.createGain();
    ng.gain.value = r.breath;
    n.connect(bp).connect(ng).connect(lp);
    n.start(t0);
    sources.push(n);
  }

  let stopped = false;
  return {
    stop() {
      if (stopped) return;
      stopped = true;
      if (altTimer) clearInterval(altTimer);
      const t = ac.currentTime;
      out.gain.cancelScheduledValues(t);
      out.gain.setValueAtTime(out.gain.value, t);
      out.gain.linearRampToValueAtTime(0, t + r.release);
      sources.forEach((s) => s.stop(t + r.release + 0.05));
      setTimeout(() => out.disconnect(), (r.release + 0.2) * 1000);
    },
  };
}
