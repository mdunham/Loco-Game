import { describe, expect, it } from 'vitest';
import { newProfile, recordRunEnded } from '../src/sim/profile';
import { abandon, depart, travelTick } from '../src/sim/run';
import { PROFILE_KEY, PROFILE_SLOT, RUN_KEY, RUN_SLOT } from '../src/save/schemas';
import { loadSlot, MemoryStore, readBackup, writeSlot } from '../src/save/storage';
import {
  applyImport,
  buildExport,
  EXPORT_FORMAT,
  EXPORT_VERSION,
  exportFileName,
  MAX_IMPORT_BYTES,
  parseImport,
  type ImportPreview,
} from '../src/save/transfer';
import { FIXED_NOW, makeRun } from './helpers';

const NOW = new Date('2026-12-18T05:06:07.890Z');

function seeded() {
  const store = new MemoryStore();
  const profile = { ...newProfile(FIXED_NOW), runsStarted: 2 };
  const run = travelTick(depart(makeRun()));
  writeSlot(store, PROFILE_SLOT, profile);
  writeSlot(store, RUN_SLOT, run);
  return { store, profile, run };
}

function preview(text: string): ImportPreview {
  const r = parseImport(text);
  if (!r.ok) throw new Error(`expected ok import, got: ${r.error}`);
  return r;
}

describe('buildExport', () => {
  it('has the documented shape on an empty store', () => {
    expect(buildExport(new MemoryStore(), NOW)).toEqual({
      format: EXPORT_FORMAT,
      exportVersion: EXPORT_VERSION,
      exportedAt: NOW.toISOString(),
      game: 'Loco',
      profileSchemaVersion: PROFILE_SLOT.currentVersion,
      runSchemaVersion: RUN_SLOT.currentVersion,
      profile: null,
      run: null,
    });
    expect(EXPORT_FORMAT).toBe('loco-save');
  });

  it('includes valid stored data', () => {
    const { store, profile, run } = seeded();
    const e = buildExport(store, NOW);
    expect(e.profile).toEqual(profile);
    expect(e.run).toEqual(run);
  });

  it('omits unreadable slots instead of throwing', () => {
    const { store, profile } = seeded();
    store.setItem(RUN_KEY, '{corrupt');
    const e = buildExport(store, NOW);
    expect(e.run).toBeNull();
    expect(e.profile).toEqual(profile);
  });
});

describe('parseImport', () => {
  it('accepts a valid export round-trip and summarizes it', () => {
    const { store, profile, run } = seeded();
    const r = preview(JSON.stringify(buildExport(store, NOW)));
    expect(r.profile).toEqual(profile);
    expect(r.run).toEqual(run);
    expect(r.exportedAt).toBe(NOW.toISOString());
    expect(r.summary[0]).toBe(`Exported: ${NOW.toISOString()}`);
    expect(r.summary.join('\n')).toContain('Midnight locked');
    expect(r.summary.join('\n')).toContain('Run in progress: frontier story, patrick, kettle');
  });

  it('accepts a profile-only export', () => {
    const p = recordRunEnded(newProfile(FIXED_NOW), { ...abandon(makeRun()), outcome: { result: 'success', cause: null, score: 10, day: 5 } }, FIXED_NOW);
    const r = preview(JSON.stringify({ format: 'loco-save', exportVersion: 1, exportedAt: 'then', profile: p, run: null }));
    expect(r.run).toBeNull();
    expect(r.summary).toContain('No run in progress');
    expect(r.summary.join('\n')).toContain('1 completed run(s), Midnight unlocked');
  });

  it('rejects non-JSON', () => {
    expect(parseImport('not json at all')).toEqual({ ok: false, error: 'That file is not valid JSON.' });
  });

  it('rejects the wrong format', () => {
    for (const t of ['[]', '42', '{"format":"other-game"}', 'null']) {
      expect(parseImport(t)).toEqual({ ok: false, error: 'That file is not a Loco save export.' });
    }
  });

  it('rejects a newer or missing exportVersion', () => {
    const newer = JSON.stringify({ format: 'loco-save', exportVersion: EXPORT_VERSION + 1, profile: newProfile(), run: null });
    const n = parseImport(newer);
    expect(n.ok).toBe(false);
    if (!n.ok) expect(n.error).toContain('newer version');
    const missing = JSON.stringify({ format: 'loco-save', profile: newProfile(), run: null });
    expect(parseImport(missing).ok).toBe(false);
  });

  it('rejects oversize files before parsing', () => {
    const big = JSON.stringify({ format: 'loco-save', exportVersion: 1, pad: 'x'.repeat(MAX_IMPORT_BYTES) });
    expect(parseImport(big)).toEqual({ ok: false, error: 'That file is too large to be a Loco save.' });
  });

  it('rejects an invalid run or profile', () => {
    const badRun = JSON.stringify({ format: 'loco-save', exportVersion: 1, profile: null, run: { ...makeRun(), story: 'moon' } });
    const r = parseImport(badRun);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/^Run is not valid: .*story/);

    const badProfile = JSON.stringify({ format: 'loco-save', exportVersion: 1, profile: { ...newProfile(), runsStarted: -3 }, run: null });
    const q = parseImport(badProfile);
    expect(q.ok).toBe(false);
    if (!q.ok) expect(q.error).toMatch(/^Profile is not valid/);

    const futureRun = JSON.stringify({ format: 'loco-save', exportVersion: 1, profile: null, run: { ...makeRun(), schemaVersion: 9 } });
    expect(parseImport(futureRun).ok).toBe(false);
  });

  it('rejects an empty export', () => {
    expect(parseImport(JSON.stringify({ format: 'loco-save', exportVersion: 1, profile: null, run: null }))).toEqual({ ok: false, error: 'That save is empty.' });
  });
});

describe('applyImport', () => {
  it('backs up existing data first, then writes the import', () => {
    const { store, profile: oldProfile, run: oldRun } = seeded();
    const newP = { ...newProfile(FIXED_NOW), runsStarted: 42 };
    const newR = makeRun({ story: 'silver', loco: 'road', runId: 'imported' });
    applyImport(store, preview(JSON.stringify({ format: 'loco-save', exportVersion: 1, exportedAt: 'x', profile: newP, run: newR })));
    expect(loadSlot(store, PROFILE_SLOT)).toEqual({ status: 'ok', data: newP });
    expect(loadSlot(store, RUN_SLOT)).toEqual({ status: 'ok', data: newR });
    expect(readBackup(store, PROFILE_KEY)?.data).toEqual(oldProfile);
    expect(readBackup(store, RUN_KEY)?.data).toEqual(oldRun);
  });

  it('an import without a run clears the current run (after backing it up)', () => {
    const { store, run: oldRun } = seeded();
    applyImport(store, preview(JSON.stringify({ format: 'loco-save', exportVersion: 1, profile: newProfile(FIXED_NOW), run: null })));
    expect(loadSlot(store, RUN_SLOT)).toEqual({ status: 'empty' });
    expect(readBackup(store, RUN_KEY)?.data).toEqual(oldRun);
  });

  it('overwrites unreadable data but preserves it under <key>.unreadable', () => {
    const store = new MemoryStore();
    store.setItem(PROFILE_KEY, '{broken');
    const p = newProfile(FIXED_NOW);
    applyImport(store, preview(JSON.stringify({ format: 'loco-save', exportVersion: 1, profile: p, run: null })));
    expect(loadSlot(store, PROFILE_SLOT)).toEqual({ status: 'ok', data: p });
    expect(store.getItem(`${PROFILE_KEY}.unreadable`)).toBe('{broken');
  });

  it('export -> import into a fresh store reproduces the data', () => {
    const { store, profile, run } = seeded();
    const fresh = new MemoryStore();
    applyImport(fresh, preview(JSON.stringify(buildExport(store, NOW))));
    expect(loadSlot(fresh, PROFILE_SLOT)).toEqual({ status: 'ok', data: profile });
    expect(loadSlot(fresh, RUN_SLOT)).toEqual({ status: 'ok', data: run });
  });
});

describe('exportFileName', () => {
  it('is a filesystem-safe timestamped name', () => {
    expect(exportFileName(NOW)).toBe('loco-save-2026-12-18T05-06-07.json');
    expect(exportFileName()).toMatch(/^loco-save-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.json$/);
    expect(exportFileName(NOW)).not.toMatch(/[:\\/]/);
  });
});
