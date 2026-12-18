/**
 * The one shared Web Audio graph: master volume -> limiter -> speakers, plus
 * an outdoor "echo" send (a distant slap-back off the hills) for horns,
 * bells and clanks. Recorded sounds (samples.ts) and synthesized ones share it.
 */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let echo: GainNode | null = null;
let volume = 0.8;
const buffers = new Map<string, AudioBuffer>();

export function setMasterVolume(v: number) {
  volume = Math.max(0, Math.min(1, v));
  if (master && ctx) master.gain.setTargetAtTime(volume, ctx.currentTime, 0.05);
}

export function getVolume() {
  return volume;
}

export interface Bus {
  ac: AudioContext;
  out: AudioNode;
  echo: AudioNode;
}

/** Returns the audio graph, creating it on first use. Null where Web Audio is missing. */
export function bus(): Bus | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) {
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = volume;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 6;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.2;
    master.connect(limiter).connect(ctx.destination);

    // Echo: two delayed, darkened repeats, like a horn coming back off a ridge.
    echo = ctx.createGain();
    echo.gain.value = 1;
    const d1 = ctx.createDelay(2);
    d1.delayTime.value = 0.38;
    const d2 = ctx.createDelay(2);
    d2.delayTime.value = 0.71;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1400;
    const g1 = ctx.createGain();
    g1.gain.value = 0.22;
    const g2 = ctx.createGain();
    g2.gain.value = 0.1;
    echo.connect(lp);
    lp.connect(d1).connect(g1).connect(master);
    lp.connect(d2).connect(g2).connect(master);
    installUnlock(ctx);
  }
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  return { ac: ctx, out: master!, echo: echo! };
}

/** Mobile browsers start audio suspended until a gesture; resume on the first one. */
function installUnlock(ac: AudioContext) {
  const resume = () => {
    if (ac.state !== 'running') void ac.resume().catch(() => {});
  };
  window.addEventListener('pointerdown', resume, { passive: true });
  window.addEventListener('keydown', resume);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void ac.suspend().catch(() => {});
    else resume();
  });
}

/** One second of white noise, cached. */
export function noise(ac: AudioContext): AudioBuffer {
  return cached(ac, 'noise', 1, (d) => {
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  });
}

/** Builds (once) and caches a mono buffer of `seconds` length. */
export function cached(ac: AudioContext, key: string, seconds: number, fill: (d: Float32Array, rate: number) => void): AudioBuffer {
  const hit = buffers.get(key);
  if (hit && hit.sampleRate === ac.sampleRate) return hit;
  const buf = ac.createBuffer(1, Math.max(1, Math.round(ac.sampleRate * seconds)), ac.sampleRate);
  fill(buf.getChannelData(0), ac.sampleRate);
  buffers.set(key, buf);
  return buf;
}

/** Plays a cached buffer once. */
export function playBuffer(
  b: Bus, buf: AudioBuffer, opts: { gain: number; rate?: number; when?: number; echo?: number; filter?: BiquadFilterNode },
) {
  const src = b.ac.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = opts.rate ?? 1;
  const g = b.ac.createGain();
  g.gain.value = opts.gain;
  if (opts.filter) src.connect(opts.filter).connect(g);
  else src.connect(g);
  g.connect(b.out);
  if (opts.echo) {
    const e = b.ac.createGain();
    e.gain.value = opts.echo;
    g.connect(e).connect(b.echo);
  }
  src.start(opts.when ?? b.ac.currentTime);
  src.onended = () => g.disconnect();
}

/** A soft-clipping curve for brassy horns. */
export function driveCurve(amount: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const c = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = Math.tanh(x * amount) / Math.tanh(amount);
  }
  return c;
}
