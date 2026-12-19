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

const isLazy = (id: SampleId) => (SAMPLES[id] as { lazy?: boolean }).lazy === true;
const requested = new Set<SampleId>();

function loadIds(ids: readonly SampleId[]): Promise<void> {
  const b = bus();
  if (!b || typeof fetch !== 'function') return Promise.resolve();
  const todo = ids.filter((id) => !requested.has(id));
  for (const id of todo) requested.add(id);
  return Promise.all(todo.map((id) => loadOne(b.ac, id))).then(() => undefined);
}

/**
 * Starts loading every everyday recording once. Files marked lazy in the
 * manifest (the big diesel set) are skipped; load those with loadSamples().
 * Safe to call often; returns when the files have loaded or failed.
 */
export function preloadSamples(): Promise<void> {
  if (started) return Promise.resolve();
  if (!bus() || typeof fetch !== 'function') return Promise.resolve();
  started = true;
  return loadIds((Object.keys(SAMPLES) as SampleId[]).filter((id) => !isLazy(id)));
}

/** Loads the named recordings (lazy or not) once each, on demand. */
export function loadSamples(ids: readonly SampleId[]): Promise<void> {
  return loadIds(ids);
}

/** Every recording whose id starts with the prefix, e.g. 'diesel-'. */
export function samplesWithPrefix(prefix: string): SampleId[] {
  return (Object.keys(SAMPLES) as SampleId[]).filter((id) => id.startsWith(prefix));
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
