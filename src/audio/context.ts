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
    // Laptops and desktops: ask for a roomier output buffer. Sound then starts a few tens of
    // milliseconds later, but the audio thread has headroom for every loop, clack and horn at
    // once instead of crackling when the page is busy. Phones keep the low-latency default.
    ctx = desktopPointer() ? new Ctor({ latencyHint: 'playback' }) : new Ctor();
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

function desktopPointer(): boolean {
  try {
    return window.matchMedia('(pointer: fine) and (hover: hover)').matches;
  } catch {
    return false;
  }
}

const lastTarget = new WeakMap<AudioParam, number>();

/**
 * setTargetAtTime, but only when the target has really moved. Sound layers are
 * steered from the animation frame; sending every parameter every frame (thousands
 * of automation events a second) makes the browser's audio thread contend with the
 * page for each parameter's event list, which is heard as crackles and dropouts.
 */
export function steer(param: AudioParam, value: number, now: number, tc: number) {
  const last = lastTarget.get(param);
  if (last !== undefined && Math.abs(value - last) <= Math.max(1e-3, Math.abs(last) * 0.004)) return;
  lastTarget.set(param, value);
  param.setTargetAtTime(value, now, tc);
}

/**
 * Mobile browsers start audio suspended and only let a page start it from a
 * real user activation. On iPhone a touch's pointerdown is NOT one (only
 * pointerup/touchend/click are), so resume on every kind of gesture, and keep
 * listening: iOS suspends ("interrupted") again after calls, Siri or the lock
 * screen.
 */
const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;
let primed = false;

function installUnlock(ac: AudioContext) {
  const resume = () => unlockAudio();
  for (const g of GESTURES) window.addEventListener(g, resume, { passive: true, capture: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      void ac.suspend().catch(() => {});
      silentEl?.pause();
    } else if (ac.state !== 'running') void ac.resume().catch(() => {});
  });
}

const isIOS = () =>
  typeof navigator !== 'undefined' &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

/** A short silent 8 kHz mono WAV, as a data URL. */
function silentWav(): string {
  const n = 800;
  const bytes = new Uint8Array(44 + n);
  const v = new DataView(bytes.buffer);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  str(36, 'data'); v.setUint32(40, n, true);
  bytes.fill(128, 44);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return `data:audio/wav;base64,${btoa(bin)}`;
}

let silentEl: HTMLAudioElement | null = null;

/**
 * iPhone mutes Web Audio when the ring/silent switch is on, unless the page's
 * audio session is "playback". Safari 16.4+ lets us say so directly; older iOS
 * only switches category while an <audio> element is playing, so play a
 * silent one in a loop.
 */
function preferPlaybackSession() {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) {
    if (session.type !== 'playback') {
      try {
        session.type = 'playback';
      } catch {
        /* not allowed here */
      }
    }
    return;
  }
  if (!isIOS()) return;
  if (!silentEl) {
    silentEl = document.createElement('audio');
    silentEl.src = silentWav();
    silentEl.loop = true;
    silentEl.setAttribute('playsinline', '');
    silentEl.setAttribute('x-webkit-airplay', 'deny');
  }
  if (silentEl.paused) void silentEl.play().catch(() => {});
}

/**
 * Call from a user gesture: creates the audio graph if needed, resumes it,
 * switches iOS to the playback session and plays one silent sample (older iOS
 * needs a sound started inside the gesture before anything is heard).
 */
export function unlockAudio() {
  const b = bus();
  if (!b) return;
  const { ac } = b;
  preferPlaybackSession();
  if (ac.state !== 'running') void ac.resume().catch(() => {});
  if (!primed) {
    primed = true;
    const src = ac.createBufferSource();
    src.buffer = ac.createBuffer(1, 1, ac.sampleRate);
    src.connect(ac.destination);
    src.start(0);
  }
}

/** For the settings screen and diagnostics. */
export function audioState(): AudioContextState | 'unavailable' | 'not-started' {
  if (typeof window === 'undefined') return 'unavailable';
  return ctx ? ctx.state : 'not-started';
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
