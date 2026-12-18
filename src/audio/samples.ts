/**
 * Recorded CC0 sounds (public/audio, credits in docs/ASSET_MANIFEST.md).
 * They load in the background the first time audio is needed. Until a file
 * has decoded, or if it fails to load or decode, sample() returns null and
 * callers fall back to the synthesized sound, so the game never goes silent
 * because of a missing file.
 */
import { bus } from './context';
import { SAMPLES, type SampleId } from './sampleManifest';

export { SAMPLES, type SampleId } from './sampleManifest';

const loaded = new Map<SampleId, AudioBuffer>();
const failed = new Set<SampleId>();
let started = false;

/** The decoded recording, or null while loading or after a failure. */
export function sample(id: SampleId): AudioBuffer | null {
  return loaded.get(id) ?? null;
}

export function sampleFailed(id: SampleId): boolean {
  return failed.has(id);
}

function urlFor(path: string): string {
  const base = import.meta.env.BASE_URL ?? '/';
  return (base.endsWith('/') ? base : `${base}/`) + path;
}

async function loadOne(ac: BaseAudioContext, id: SampleId): Promise<void> {
  try {
    const res = await fetch(urlFor(SAMPLES[id].url));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.arrayBuffer();
    // Callback form: older iOS Safari has no promise-returning decodeAudioData.
    const buf = await new Promise<AudioBuffer>((resolve, reject) => {
      const p = ac.decodeAudioData(data, resolve, reject) as Promise<AudioBuffer> | undefined;
      p?.catch(reject);
    });
    loaded.set(id, buf);
  } catch {
    failed.add(id);
  }
}

/**
 * Starts loading every recording once (about 360 KB in all). Safe to call
 * often; returns when all files have loaded or failed.
 */
export function preloadSamples(): Promise<void> {
  if (started) return Promise.resolve();
  const b = bus();
  if (!b || typeof fetch !== 'function') return Promise.resolve();
  started = true;
  return Promise.all((Object.keys(SAMPLES) as SampleId[]).map((id) => loadOne(b.ac, id))).then(() => undefined);
}

/** A looping source over a sample's sustain region, started now. */
export function loopSource(ac: AudioContext, buf: AudioBuffer, id: SampleId): AudioBufferSourceNode {
  const info = SAMPLES[id] as { loopStart?: number; loopEnd?: number };
  const src = ac.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  if (info.loopStart !== undefined && info.loopEnd !== undefined) {
    src.loopStart = info.loopStart;
    src.loopEnd = info.loopEnd;
  }
  // Start somewhere inside the loop so layers built together don't phase.
  const start = info.loopStart !== undefined && info.loopEnd !== undefined
    ? info.loopStart + Math.random() * (info.loopEnd - info.loopStart)
    : 0;
  src.start(ac.currentTime, start);
  return src;
}
