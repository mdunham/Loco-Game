/**
 * Horns and whistles. Each engine has a recorded CC0 horn (src/audio/samples.ts):
 * the attack plays once, the sustain loops while the button is held, and the
 * recording's own release plays on stop where it has one. If the recording
 * hasn't loaded (or failed to), the synthesized voice below is used. Each voice
 * sustains until stop() is called; callers wire stop() to pointerup,
 * pointercancel, lostpointercapture, blur and visibilitychange.
 *
 * Model: every chime is a pair of slightly detuned oscillators feeding a
 * resonant band-pass (the bell of the horn), a soft clipper for brassiness,
 * and a breath-noise band tuned to the chime. Pitch "scoops" up as air or
 * steam pressure builds, with a slow vibrato. The whole voice also feeds the
 * shared outdoor echo.
 */
import { bus, driveCurve, noise, type Bus } from './context';
import type { HornIdRef } from '../content/types';
import { preloadSamples, sample, SAMPLES, type SampleId } from './samples';

export { setMasterVolume } from './context';

export type HornId = HornIdRef;

export interface HornVoice {
  stop(): void;
}

interface HornRecipe {
  /** Chime fundamentals, Hz. */
  notes: number[];
  wave: OscillatorType;
  /** Resonance of each chime's bell, as a multiple of its fundamental. */
  bell: number;
  bellQ: number;
  /** Overall tone ceiling, Hz. */
  cutoff: number;
  /** Soft-clip drive (1 = clean). */
  drive: number;
  /** Breath noise level 0..1 per chime. */
  breath: number;
  breathQ: number;
  attack: number;
  release: number;
  /** Start pitch as a fraction below the note. */
  scoop: number;
  scoopTime: number;
  vibratoHz: number;
  vibratoCents: number;
  /** Two-tone alternation period in seconds (0 = chord). */
  alternate: number;
  gain: number;
  echo: number;
}

export const HORN_RECIPES: Record<HornId, HornRecipe> = {
  // Kettle: a three-chime steam whistle, low and mournful (C# minor), lots of steam.
  'steam-chime': {
    notes: [277, 330, 415], wave: 'triangle', bell: 1, bellQ: 9, cutoff: 3800, drive: 1.4,
    breath: 0.55, breathQ: 22, attack: 0.18, release: 0.32, scoop: 0.09, scoopTime: 0.35,
    vibratoHz: 4.2, vibratoCents: 9, alternate: 0, gain: 0.34, echo: 0.6,
  },
  // Road: a five-chime air horn (D#, F#, G#, B, D#), brassy and loud.
  'diesel-air': {
    notes: [311, 370, 415, 494, 622], wave: 'sawtooth', bell: 2, bellQ: 2.2, cutoff: 2600, drive: 3.2,
    breath: 0.06, breathQ: 6, attack: 0.06, release: 0.16, scoop: 0.05, scoopTime: 0.12,
    vibratoHz: 6.5, vibratoCents: 4, alternate: 0, gain: 0.3, echo: 0.5,
  },
  // Bullet: a bright high-low two-tone, the kind an express sounds through a station.
  'electric-twotone': {
    notes: [740, 587], wave: 'sawtooth', bell: 1.5, bellQ: 3, cutoff: 4200, drive: 2.4,
    breath: 0.03, breathQ: 6, attack: 0.025, release: 0.09, scoop: 0.02, scoopTime: 0.05,
    vibratoHz: 0, vibratoCents: 0, alternate: 0.55, gain: 0.26, echo: 0.4,
  },
  // Synthesized fallbacks for the sandbox engines (used only until the recordings load).
  'steam-hooter': {
    notes: [196, 233, 294, 349, 392], wave: 'triangle', bell: 1, bellQ: 9, cutoff: 3000, drive: 1.4,
    breath: 0.6, breathQ: 20, attack: 0.22, release: 0.4, scoop: 0.1, scoopTime: 0.4,
    vibratoHz: 3.8, vibratoCents: 10, alternate: 0, gain: 0.34, echo: 0.65,
  },
  'diesel-single': {
    notes: [440], wave: 'sawtooth', bell: 2, bellQ: 2.5, cutoff: 3000, drive: 3.6,
    breath: 0.05, breathQ: 6, attack: 0.04, release: 0.12, scoop: 0.04, scoopTime: 0.1,
    vibratoHz: 7, vibratoCents: 5, alternate: 0, gain: 0.3, echo: 0.45,
  },
  'diesel-heavy': {
    notes: [262, 330, 392, 466, 523], wave: 'sawtooth', bell: 2, bellQ: 2, cutoff: 2200, drive: 3.4,
    breath: 0.06, breathQ: 6, attack: 0.08, release: 0.2, scoop: 0.06, scoopTime: 0.14,
    vibratoHz: 6, vibratoCents: 4, alternate: 0, gain: 0.32, echo: 0.6,
  },
  airchime: {
    notes: [370, 440, 554], wave: 'sawtooth', bell: 2, bellQ: 2.4, cutoff: 2800, drive: 2.8,
    breath: 0.06, breathQ: 6, attack: 0.05, release: 0.16, scoop: 0.04, scoopTime: 0.1,
    vibratoHz: 6, vibratoCents: 4, alternate: 0, gain: 0.3, echo: 0.55,
  },
  'electric-high': {
    notes: [622, 523], wave: 'sawtooth', bell: 1.5, bellQ: 3, cutoff: 3800, drive: 2.4,
    breath: 0.03, breathQ: 6, attack: 0.03, release: 0.1, scoop: 0.02, scoopTime: 0.05,
    vibratoHz: 0, vibratoCents: 0, alternate: 0.6, gain: 0.26, echo: 0.45,
  },
};

/** The recording used for each horn. */
export const HORN_SAMPLES: Record<HornId, SampleId> = {
  'steam-chime': 'horn-kettle',
  'diesel-air': 'horn-road',
  'electric-twotone': 'horn-bullet',
  // Sandbox engines reuse the three recordings at other pitches, so each still sounds distinct.
  'steam-hooter': 'horn-kettle',
  'diesel-single': 'horn-road',
  'diesel-heavy': 'horn-road',
  airchime: 'horn-road',
  'electric-high': 'horn-bullet',
};

/** Playback level, echo and pitch (playback rate) for each recorded horn. */
const HORN_SAMPLE_MIX: Record<HornId, { gain: number; echo: number; rate: number }> = {
  'steam-chime': { gain: 0.75, echo: 0.55, rate: 1 },
  'diesel-air': { gain: 0.62, echo: 0.5, rate: 1 },
  'electric-twotone': { gain: 0.55, echo: 0.4, rate: 1 },
  'steam-hooter': { gain: 0.8, echo: 0.65, rate: 0.78 },
  'diesel-single': { gain: 0.55, echo: 0.45, rate: 1.26 },
  'diesel-heavy': { gain: 0.7, echo: 0.6, rate: 0.84 },
  airchime: { gain: 0.6, echo: 0.55, rate: 1.12 },
  'electric-high': { gain: 0.55, echo: 0.45, rate: 0.82 },
};

function startRecordedHorn(b: Bus, id: HornId, buf: AudioBuffer): HornVoice {
  const { ac } = b;
  const sid = HORN_SAMPLES[id];
  const info = SAMPLES[sid] as { loopStart?: number; loopEnd?: number; tailStart?: number };
  const mix = HORN_SAMPLE_MIX[id];
  const t0 = ac.currentTime;
  const out = ac.createGain();
  out.gain.value = mix.gain;
  out.connect(b.out);
  const send = ac.createGain();
  send.gain.value = mix.echo;
  out.connect(send).connect(b.echo);

  const body = ac.createBufferSource();
  body.buffer = buf;
  body.loop = true;
  body.loopStart = info.loopStart ?? 0;
  body.loopEnd = info.loopEnd ?? buf.duration;
  body.playbackRate.value = mix.rate;
  const bodyGain = ac.createGain();
  bodyGain.gain.setValueAtTime(1, t0);
  body.connect(bodyGain).connect(out);
  body.start(t0, 0);

  let stopped = false;
  return {
    stop() {
      if (stopped) return;
      stopped = true;
      const t = ac.currentTime;
      bodyGain.gain.cancelScheduledValues(t);
      bodyGain.gain.setValueAtTime(bodyGain.gain.value, t);
      let end: number;
      if (info.tailStart !== undefined && info.tailStart < buf.duration) {
        // Crossfade into the recording's own release: the valve closing.
        const tail = ac.createBufferSource();
        tail.buffer = buf;
        tail.playbackRate.value = mix.rate;
        const tg = ac.createGain();
        tg.gain.setValueAtTime(0, t);
        tg.gain.linearRampToValueAtTime(1, t + 0.05);
        tail.connect(tg).connect(out);
        tail.start(t, info.tailStart);
        bodyGain.gain.linearRampToValueAtTime(0, t + 0.07);
        body.stop(t + 0.1);
        end = t + (buf.duration - info.tailStart) / mix.rate;
      } else {
        // No recorded release: let the air die away with a slight pitch sag.
        bodyGain.gain.setTargetAtTime(0, t, 0.06);
        body.playbackRate.setTargetAtTime(0.96 * mix.rate, t, 0.08);
        body.stop(t + 0.45);
        end = t + 0.45;
      }
      setTimeout(() => {
        out.disconnect();
        send.disconnect();
      }, (end - t + 1.2) * 1000);
    },
  };
}

/** How many horns are sounding right now (ditch lights flash while one is). */
let sounding = 0;
export const hornSounding = () => sounding > 0;

export function startHorn(id: HornId): HornVoice {
  const v = startHornVoice(id);
  sounding++;
  let stopped = false;
  return {
    stop() {
      if (!stopped) {
        stopped = true;
        sounding = Math.max(0, sounding - 1);
      }
      v.stop();
    },
  };
}

function startHornVoice(id: HornId): HornVoice {
  const b = bus();
  if (!b) return { stop() {} };
  void preloadSamples();
  const recorded = sample(HORN_SAMPLES[id]);
  if (recorded) return startRecordedHorn(b, id, recorded);
  const { ac } = b;
  const r = HORN_RECIPES[id];
  const t0 = ac.currentTime;

  const out = ac.createGain();
  out.gain.setValueAtTime(0, t0);
  out.gain.linearRampToValueAtTime(r.gain, t0 + r.attack);
  const shaper = ac.createWaveShaper();
  shaper.curve = driveCurve(r.drive);
  shaper.oversample = '2x';
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = r.cutoff;
  lp.Q.value = 0.7;
  shaper.connect(lp).connect(out);
  out.connect(b.out);
  const send = ac.createGain();
  send.gain.value = r.echo;
  out.connect(send).connect(b.echo);

  const sources: AudioScheduledSourceNode[] = [];
  const chimeGains: GainNode[] = [];

  // Shared vibrato.
  let vib: OscillatorNode | null = null;
  let vibAmt: GainNode | null = null;
  if (r.vibratoHz > 0) {
    vib = ac.createOscillator();
    vib.frequency.value = r.vibratoHz;
    vibAmt = ac.createGain();
    vibAmt.gain.setValueAtTime(0, t0);
    vibAmt.gain.linearRampToValueAtTime(r.vibratoCents, t0 + 0.6);
    vib.connect(vibAmt);
    vib.start(t0);
    sources.push(vib);
  }

  const chimeMix = r.alternate ? 1 : 1 / Math.sqrt(r.notes.length);
  r.notes.forEach((f, i) => {
    const chime = ac.createGain();
    chime.gain.value = r.alternate ? (i === 0 ? 1 : 0) : 1;
    const bell = ac.createBiquadFilter();
    bell.type = 'bandpass';
    bell.frequency.value = f * r.bell;
    bell.Q.value = r.bellQ;
    const dry = ac.createGain();
    dry.gain.value = chimeMix * 0.5;
    const body = ac.createGain();
    body.gain.value = chimeMix * 1.6;
    for (const det of [-5, 6]) {
      const o = ac.createOscillator();
      o.type = r.wave;
      o.frequency.setValueAtTime(f * (1 - r.scoop), t0);
      o.frequency.exponentialRampToValueAtTime(f, t0 + r.scoopTime);
      o.detune.value = det + (i % 2 ? 3 : -3);
      if (vibAmt) vibAmt.connect(o.detune);
      o.connect(dry);
      o.connect(bell);
      o.start(t0);
      sources.push(o);
    }
    bell.connect(body);
    dry.connect(chime);
    body.connect(chime);
    if (r.breath > 0) {
      const n = ac.createBufferSource();
      n.buffer = noise(ac);
      n.loop = true;
      n.loopStart = Math.random() * 0.5;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(f * (1 - r.scoop), t0);
      bp.frequency.exponentialRampToValueAtTime(f, t0 + r.scoopTime);
      bp.Q.value = r.breathQ;
      const ng = ac.createGain();
      ng.gain.value = r.breath * chimeMix * 3;
      n.connect(bp).connect(ng).connect(chime);
      n.start(t0, Math.random() * 0.5);
      sources.push(n);
    }
    chime.connect(shaper);
    chimeGains.push(chime);
  });

  // Steam whistles hiss a little as the valve cracks open.
  if (id === 'steam-chime') {
    const n = ac.createBufferSource();
    n.buffer = noise(ac);
    n.loop = true;
    const hp = ac.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2500;
    const ng = ac.createGain();
    ng.gain.setValueAtTime(0.25, t0);
    ng.gain.exponentialRampToValueAtTime(0.04, t0 + 0.5);
    n.connect(hp).connect(ng).connect(out);
    n.start(t0);
    sources.push(n);
  }

  let altTimer: ReturnType<typeof setInterval> | null = null;
  if (r.alternate && chimeGains.length >= 2) {
    let which = 0;
    altTimer = setInterval(() => {
      which = 1 - which;
      const t = ac.currentTime;
      chimeGains.forEach((g, i) => g.gain.setTargetAtTime(i === which ? 1 : 0, t, 0.012));
    }, r.alternate * 1000);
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
      // Pitch sags as pressure drops.
      sources.forEach((s) => {
        if (s instanceof OscillatorNode && s !== vib) s.frequency.setTargetAtTime(s.frequency.value * 0.96, t, r.release / 2);
        s.stop(t + r.release + 0.05);
      });
      setTimeout(() => {
        out.disconnect();
        send.disconnect();
      }, (r.release + 1.2) * 1000);
    },
  };
}

/**
 * Plays a horn pattern: durations in seconds, alternating sound/silence,
 * e.g. the grade-crossing signal [1.2, 0.4, 1.2, 0.4, 0.5, 0.4, 2.0]
 * (long, long, short, long). Returns a cancel function.
 */
export function playHornPattern(id: HornId, pattern: number[]): () => void {
  let cancelled = false;
  let voice: HornVoice | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const stepAt = (i: number) => {
    if (cancelled || i >= pattern.length) return;
    if (i % 2 === 0) voice = startHorn(id);
    timer = setTimeout(() => {
      if (i % 2 === 0) {
        voice?.stop();
        voice = null;
      }
      stepAt(i + 1);
    }, pattern[i]! * 1000);
  };
  stepAt(0);
  return () => {
    cancelled = true;
    if (timer) clearTimeout(timer);
    voice?.stop();
  };
}

export const CROSSING_PATTERN = [1.2, 0.35, 1.2, 0.35, 0.45, 0.35, 2.0];
