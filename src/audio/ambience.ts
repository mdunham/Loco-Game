/**
 * Outdoor ambience for the sandbox: prairie wind, birdsong by day, crickets
 * at night, and grade-crossing bells that get louder as you close in.
 * Recorded CC0 loops (wind, birds, crossing bell) take over from the
 * synthesized versions as soon as they decode; crickets stay synthesized. update() is called from the sandbox loop with the camera-side
 * distances to any crossing that is working.
 */
import type { TimeOfDay } from '../sim/sandbox/physics';
import { bus, cached, noise, playBuffer, type Bus } from './context';
import { loopSource, preloadSamples, sample, type SampleId } from './samples';

function crossingBellBuffer(ac: AudioContext) {
  // Electro-mechanical crossing bell: a bright gong strike with a quick ring-down.
  const parts: [number, number, number][] = [[1180, 1, 7], [2830, 0.55, 11], [4620, 0.3, 16], [590, 0.35, 5]];
  return cached(ac, 'xbell', 0.6, (d, rate) => {
    for (let i = 0; i < d.length; i++) {
      const t = i / rate;
      let v = 0;
      for (const [f, a, k] of parts) v += Math.sin(2 * Math.PI * f * t) * a * Math.exp(-t * k);
      v += (Math.random() * 2 - 1) * Math.exp(-t * 200) * 0.4;
      d[i] = v * 0.3;
    }
  });
}

function chirpBuffer(ac: AudioContext, key: string, f0: number, f1: number, dur: number) {
  return cached(ac, key, dur, (d, rate) => {
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / rate;
      const f = f0 + (f1 - f0) * (t / dur);
      ph += (2 * Math.PI * f) / rate;
      const env = Math.sin(Math.PI * (t / dur));
      d[i] = Math.sin(ph) * env * env * 0.5;
    }
  });
}

export interface CrossingHeard {
  active: boolean;
  /** Metres from the listener (your engine). */
  dist: number;
}

export class Ambience {
  private b: Bus;
  private time: TimeOfDay;
  private wind: { src: AudioBufferSourceNode; gain: GainNode; bp: BiquadFilterNode };
  private windT = 0;
  private birdT = 2;
  private cricketT = 0;
  private bellT = 0;
  private disposed = false;
  private rec: Partial<Record<'wind' | 'birds' | 'crossing-bell', { src: AudioBufferSourceNode; gain: GainNode }>> = {};

  constructor(b: Bus, time: TimeOfDay) {
    this.b = b;
    this.time = time;
    const { ac, out } = b;
    const src = ac.createBufferSource();
    src.buffer = noise(ac);
    src.loop = true;
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 380;
    bp.Q.value = 0.6;
    const gain = ac.createGain();
    gain.gain.value = 0.02;
    src.connect(bp).connect(gain).connect(out);
    src.start(ac.currentTime, Math.random());
    this.wind = { src, gain, bp };
  }

  static create(time: TimeOfDay): Ambience | null {
    const b = bus();
    if (!b) return null;
    void preloadSamples();
    return new Ambience(b, time);
  }

  /** Starts a recorded loop (silent) once its file has decoded. */
  private adopt(id: 'wind' | 'birds' | 'crossing-bell') {
    if (this.rec[id]) return this.rec[id];
    const buf = sample(id as SampleId);
    if (!buf) return undefined;
    const { ac, out } = this.b;
    const src = loopSource(ac, buf, id as SampleId);
    const gain = ac.createGain();
    gain.gain.value = 0;
    src.connect(gain).connect(out);
    this.rec[id] = { src, gain };
    if (id === 'wind') this.wind.gain.gain.setTargetAtTime(0, ac.currentTime, 0.5);
    return this.rec[id];
  }

  setTime(time: TimeOfDay) {
    this.time = time;
  }

  update(dt: number, crossings: CrossingHeard[]) {
    if (this.disposed) return;
    const { ac } = this.b;
    const now = ac.currentTime;
    // Wind gusts: a new target every few seconds.
    this.windT -= dt;
    if (this.windT <= 0) {
      this.windT = 2 + Math.random() * 4;
      const gust = 0.5 + Math.random() * 1.2;
      const recWind = this.adopt('wind');
      if (recWind) {
        recWind.gain.gain.setTargetAtTime((this.time === 'night' ? 0.22 : 0.32) * gust, now, 1.2);
      } else {
        const base = this.time === 'night' ? 0.012 : 0.022;
        this.wind.gain.gain.setTargetAtTime(base * gust, now, 1.2);
        this.wind.bp.frequency.setTargetAtTime(260 + Math.random() * 320, now, 1.5);
      }
    }
    // Birds by day (fewer at dusk): the recording if it has loaded, else synthesized chirps.
    const recBirds = this.adopt('birds');
    if (recBirds) recBirds.gain.gain.setTargetAtTime(this.time === 'day' ? 0.3 : this.time === 'dusk' ? 0.1 : 0, now, 1.5);
    else if (this.time !== 'night') {
      this.birdT -= dt;
      if (this.birdT <= 0) {
        this.birdT = (this.time === 'dusk' ? 6 : 2.5) + Math.random() * 5;
        const n = 2 + Math.floor(Math.random() * 4);
        const base = 2600 + Math.random() * 1600;
        const buf = chirpBuffer(ac, `chirp${Math.round(base / 400)}`, base, base * 1.35, 0.09);
        const gain = 0.02 + Math.random() * 0.02;
        for (let i = 0; i < n; i++) playBuffer(this.b, buf, { gain, rate: 0.95 + Math.random() * 0.15, when: now + i * (0.11 + Math.random() * 0.05) });
      }
    }
    // Crickets at night (a few at dusk).
    if (this.time !== 'day') {
      this.cricketT -= dt;
      if (this.cricketT <= 0) {
        this.cricketT = 0.32 + Math.random() * 0.12;
        const buf = chirpBuffer(ac, 'cricket', 4400, 4500, 0.018);
        const gain = this.time === 'night' ? 0.014 : 0.006;
        for (let i = 0; i < 3; i++) playBuffer(this.b, buf, { gain, when: now + i * 0.028 });
      }
    }
    // Crossing bells: the nearest working crossing strikes about twice a second.
    let nearest = Infinity;
    for (const c of crossings) if (c.active && c.dist < nearest) nearest = c.dist;
    const recBell = this.adopt('crossing-bell');
    if (recBell) {
      const g = nearest < 450 ? Math.min(0.8, 1 / (1 + nearest / 30)) : 0;
      recBell.gain.gain.setTargetAtTime(g, now, g > 0 ? 0.05 : 0.25);
      return;
    }
    this.bellT -= dt;
    if (nearest < 450 && this.bellT <= 0) {
      this.bellT = 0.46;
      const gain = Math.min(0.32, 0.4 / (1 + nearest / 35));
      playBuffer(this.b, crossingBellBuffer(ac), { gain, echo: 0.2 });
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const t = this.b.ac.currentTime;
    this.wind.gain.gain.setTargetAtTime(0, t, 0.1);
    try {
      this.wind.src.stop(t + 0.3);
    } catch {
      /* already stopped */
    }
    for (const r of Object.values(this.rec)) {
      r.gain.gain.setTargetAtTime(0, t, 0.1);
      try {
        r.src.stop(t + 0.3);
      } catch {
        /* already stopped */
      }
    }
    window.setTimeout(() => {
      this.wind.gain.disconnect();
      for (const r of Object.values(this.rec)) r.gain.disconnect();
    }, 500);
  }
}
