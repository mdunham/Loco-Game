/**
 * Outdoor ambience for the sandbox: prairie wind, birdsong by day, crickets
 * at night, and grade-crossing bells that get louder as you close in.
 * Recorded CC0 loops (wind, birds, crossing bell) take over from the
 * synthesized versions as soon as they decode; crickets stay synthesized.
 * The larger ambience set (amb-*, fetched after the everyday sounds) adds
 * other trains far off across the prairie, the station hum near the depots,
 * and rain with thunder. update() is called from the sandbox loop with the
 * distances from your engine to any working crossing and the nearest depot.
 */
import type { TimeOfDay } from '../sim/sandbox/physics';
import { bus, cached, noise, playBuffer, type Bus } from './context';
import { loadSamples, loopSource, preloadSamples, sample, samplesWithPrefix, type SampleId } from './samples';

export type Weather = 'clear' | 'rain' | 'storm';

/** Other trains heard far off, now and then. */
const FAR_TRAINS: SampleId[] = ['amb-horn-far-1', 'amb-horn-far-2', 'amb-train-far'];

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

type RecLoop = 'wind' | 'birds' | 'crossing-bell' | 'amb-rain' | 'amb-depot';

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
  private rec: Partial<Record<RecLoop, { src: AudioBufferSourceNode; gain: GainNode }>> = {};
  private weather: Weather = 'clear';
  /** Seconds until another train is heard far off, and until the next thunder. */
  private farT = 25 + Math.random() * 30;
  private lastFar: SampleId | null = null;
  private thunderT = 6 + Math.random() * 8;
  /** Called a moment before a thunderclap is heard, with how close it is (0..1), for a lightning flash. */
  onLightning: ((closeness: number) => void) | null = null;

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
    // The everyday set first, then the bigger ambience files.
    void preloadSamples().then(() => loadSamples(samplesWithPrefix('amb-')));
    return new Ambience(b, time);
  }

  /** Starts a recorded loop (silent) once its file has decoded. */
  private adopt(id: RecLoop) {
    if (this.rec[id]) return this.rec[id];
    const buf = sample(id);
    if (!buf) return undefined;
    const { ac, out } = this.b;
    const src = loopSource(ac, buf, id);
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

  setWeather(weather: Weather) {
    if (weather !== this.weather) this.thunderT = weather === 'storm' ? 3 + Math.random() * 5 : 20 + Math.random() * 30;
    this.weather = weather;
  }

  /** Far-off trains, the depot, rain and thunder. */
  private updateWorld(dt: number, now: number, depotDist: number) {
    // Another train somewhere out on the prairie: a horn, sometimes the rumble too.
    this.farT -= dt;
    if (this.farT <= 0) {
      this.farT = 70 + Math.random() * 80;
      const choices = FAR_TRAINS.filter((id) => id !== this.lastFar && sample(id));
      const id = choices[Math.floor(Math.random() * choices.length)];
      const buf = id ? sample(id) : null;
      if (id && buf) {
        this.lastFar = id;
        const f = this.b.ac.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = this.weather === 'clear' ? 3200 : 1800;
        const gain = (this.time === 'night' ? 0.42 : 0.32) * (0.75 + Math.random() * 0.35);
        playBuffer(this.b, buf, { gain, rate: 0.93 + Math.random() * 0.1, filter: f, echo: 0.35 });
      }
    }
    // The station: voices, doors and a PA murmur when you're close to a depot.
    const depot = this.adopt('amb-depot');
    if (depot) {
      const g = depotDist < 260 ? Math.min(0.42, 0.55 / (1 + depotDist / 45)) * (this.time === 'night' ? 0.6 : 1) : 0;
      depot.gain.gain.setTargetAtTime(g, now, 0.8);
    }
    // Rain on the roof and the ballast; thunder in a storm, now and then in a shower.
    const rain = this.adopt('amb-rain');
    if (rain) rain.gain.gain.setTargetAtTime(this.weather === 'storm' ? 0.62 : this.weather === 'rain' ? 0.42 : 0, now, 2.5);
    if (this.weather === 'clear') return;
    this.thunderT -= dt;
    if (this.thunderT <= 0) {
      const storm = this.weather === 'storm';
      this.thunderT = storm ? 14 + Math.random() * 26 : 45 + Math.random() * 60;
      const close = storm && Math.random() < 0.45;
      const buf = sample(close ? 'amb-thunder-1' : 'amb-thunder-2');
      if (!buf) return;
      // Light first, sound after: about three seconds per kilometre.
      const delay = close ? 0.3 + Math.random() * 0.8 : 1.8 + Math.random() * 2.5;
      this.onLightning?.(close ? 1 : 0.35);
      playBuffer(this.b, buf, { gain: close ? 0.75 : 0.5, rate: 0.9 + Math.random() * 0.15, when: now + delay, echo: 0.4 });
    }
  }

  update(dt: number, crossings: CrossingHeard[], depotDist = Infinity) {
    if (this.disposed) return;
    const { ac } = this.b;
    const now = ac.currentTime;
    this.updateWorld(dt, now, depotDist);
    // Wind gusts: a new target every few seconds.
    this.windT -= dt;
    if (this.windT <= 0) {
      this.windT = 2 + Math.random() * 4;
      const gust = 0.5 + Math.random() * 1.2;
      const recWind = this.adopt('wind');
      if (recWind) {
        recWind.gain.gain.setTargetAtTime((this.time === 'night' ? 0.22 : 0.32) * gust * (this.weather === 'storm' ? 1.5 : 1), now, 1.2);
      } else {
        const base = this.time === 'night' ? 0.012 : 0.022;
        this.wind.gain.gain.setTargetAtTime(base * gust, now, 1.2);
        this.wind.bp.frequency.setTargetAtTime(260 + Math.random() * 320, now, 1.5);
      }
    }
    // Birds by day (fewer at dusk): the recording if it has loaded, else synthesized chirps.
    const recBirds = this.adopt('birds');
    const wet = this.weather === 'clear' ? 1 : this.weather === 'rain' ? 0.25 : 0;
    if (recBirds) recBirds.gain.gain.setTargetAtTime((this.time === 'day' ? 0.3 : this.time === 'dusk' ? 0.1 : 0) * wet, now, 1.5);
    else if (this.time !== 'night' && wet > 0) {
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
