import { describe, expect, it } from 'vitest';
import { HORN_SAMPLES, startHorn, type HornId } from '../src/audio/horns';
import { loadSamples, preloadSamples, sample, samplesWithPrefix, SAMPLES, type SampleId } from '../src/audio/samples';
import { LOCOMOTIVES } from '../src/content/locomotives';

const ids = Object.keys(SAMPLES) as SampleId[];
// Each shipped file as a base64 data URL, keyed by path.
const files = import.meta.glob<string>('../public/audio/*.mp3', { query: '?inline', import: 'default', eager: true });
const bytesOf = (dataUrl: string) => Math.floor((dataUrl.length - dataUrl.indexOf(',') - 1) * 0.75);

describe('recorded sounds', () => {
  it('ships every file the manifest names, each small enough for phones', () => {
    let total = 0;
    let lazyTotal = 0;
    for (const id of ids) {
      const data = files[`../public/${SAMPLES[id].url}`];
      expect(data, id).toBeDefined();
      const bytes = bytesOf(data!);
      expect(bytes, id).toBeGreaterThan(2 * 1024);
      expect(bytes, id).toBeLessThan(80 * 1024);
      if ((SAMPLES[id] as { lazy?: boolean }).lazy) lazyTotal += bytes;
      else total += bytes;
    }
    expect(Object.keys(files).length).toBe(ids.length);
    // What every player downloads up front, and the on-demand diesel set.
    expect(total).toBeLessThan(800 * 1024);
    expect(lazyTotal).toBeLessThan(1500 * 1024);
  });

  it('has sane loop and release points', () => {
    for (const id of ids) {
      const s = SAMPLES[id] as { loopStart?: number; loopEnd?: number; tailStart?: number };
      if (s.loopStart !== undefined || s.loopEnd !== undefined) {
        expect(s.loopStart, id).toBeGreaterThanOrEqual(0.3);
        expect(s.loopEnd! - s.loopStart!, id).toBeGreaterThan(1);
      }
      if (s.tailStart !== undefined) expect(s.tailStart, id).toBeGreaterThan(s.loopEnd!);
    }
  });

  it('gives every engine its own recorded horn with a sustain loop', () => {
    const horns = new Set<string>();
    for (const loco of Object.values(LOCOMOTIVES)) {
      const sid = HORN_SAMPLES[loco.horn as HornId];
      expect(sid, loco.id).toBeDefined();
      expect((SAMPLES[sid] as { loopEnd?: number }).loopEnd, sid).toBeDefined();
      horns.add(sid);
    }
    expect(horns.size).toBe(Object.keys(LOCOMOTIVES).length);
  });

  it('keeps the diesel set and the ambience out of the up-front download', () => {
    const lazy = ids.filter((id) => (SAMPLES[id] as { lazy?: boolean }).lazy);
    expect(lazy.length).toBeGreaterThanOrEqual(8);
    for (const id of lazy) expect(/^(diesel|amb)-/.test(id), id).toBe(true);
    for (const id of [...samplesWithPrefix('diesel-'), ...samplesWithPrefix('amb-')]) expect(lazy, id).toContain(id);
  });

  it('falls back quietly where Web Audio or the files are missing', async () => {
    await preloadSamples();
    await loadSamples(['diesel-idle']);
    expect(sample('horn-road')).toBeNull();
    expect(sample('diesel-idle')).toBeNull();
    const voice = startHorn('diesel-air');
    expect(() => voice.stop()).not.toThrow();
  });
});
