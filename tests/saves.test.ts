import { describe, expect, it } from 'vitest';
import { newProfile, type Profile } from '../src/sim/profile';
import { depart, travelTick } from '../src/sim/run';
import { PROFILE_KEY, PROFILE_SLOT, RUN_KEY, RUN_SLOT, validateProfile, validateRun } from '../src/save/schemas';
import {
  backupKey,
  clearSlot,
  loadSlot,
  MemoryStore,
  migrate,
  readBackup,
  restoreBackup,
  SaveBlockedError,
  writeSlot,
  type SlotDef,
  type StoreLike,
} from '../src/save/storage';
import { FIXED_NOW, makeRun, playRun } from './helpers';

const T1 = new Date('2026-03-01T10:00:00.000Z');
const T2 = new Date('2026-03-02T11:00:00.000Z');

const profile = (over: Partial<Profile> = {}): Profile => ({ ...newProfile(FIXED_NOW), ...over });

describe('loadSlot', () => {
  it('reports empty', () => {
    expect(loadSlot(new MemoryStore(), PROFILE_SLOT)).toEqual({ status: 'empty' });
  });

  it('round-trips valid data', () => {
    const store = new MemoryStore();
    const p = profile({ runsStarted: 3 });
    writeSlot(store, PROFILE_SLOT, p);
    const r = loadSlot(store, PROFILE_SLOT);
    expect(r).toEqual({ status: 'ok', data: p });
    const run = travelTick(depart(makeRun()));
    writeSlot(store, RUN_SLOT, run);
    expect(loadSlot(store, RUN_SLOT)).toEqual({ status: 'ok', data: run });
  });

  it('reports corrupt JSON without replacing it', () => {
    const store = new MemoryStore();
    store.setItem(PROFILE_KEY, '{not json');
    const r = loadSlot(store, PROFILE_SLOT);
    expect(r).toEqual({ status: 'corrupt', raw: '{not json', reason: 'not valid JSON' });
    expect(store.getItem(PROFILE_KEY)).toBe('{not json');
  });

  it('reports a missing schemaVersion as corrupt', () => {
    const store = new MemoryStore();
    store.setItem(PROFILE_KEY, '{"hello":1}');
    expect(loadSlot(store, PROFILE_SLOT)).toMatchObject({ status: 'corrupt', reason: 'missing schemaVersion' });
    store.setItem(PROFILE_KEY, '[1,2]');
    expect(loadSlot(store, PROFILE_SLOT).status).toBe('corrupt');
  });

  it('reports invalid data with issues', () => {
    const store = new MemoryStore();
    const bad = profile();
    bad.settings.volume = 5;
    store.setItem(PROFILE_KEY, JSON.stringify(bad));
    const r = loadSlot(store, PROFILE_SLOT);
    expect(r.status).toBe('invalid');
    if (r.status !== 'invalid') return;
    expect(r.issues.join(' ')).toContain('settings.volume');
    expect(r.raw).toBe(JSON.stringify(bad));
    expect(store.getItem(PROFILE_KEY)).toBe(JSON.stringify(bad));
  });

  it('reports a future version', () => {
    const store = new MemoryStore();
    const raw = JSON.stringify({ ...profile(), schemaVersion: 99 });
    store.setItem(PROFILE_KEY, raw);
    expect(loadSlot(store, PROFILE_SLOT)).toEqual({ status: 'future', raw, version: 99 });
  });

  it('a throwing storage backend reads as empty', () => {
    const broken: StoreLike = {
      getItem: () => { throw new Error('SecurityError'); },
      setItem: () => undefined,
      removeItem: () => undefined,
    };
    expect(loadSlot(broken, RUN_SLOT)).toEqual({ status: 'empty' });
  });
});

describe('writeSlot', () => {
  it('refuses to write invalid data', () => {
    const store = new MemoryStore();
    const bad = { ...profile(), runsStarted: -1 };
    expect(() => writeSlot(store, PROFILE_SLOT, bad)).toThrow(/Refusing to save invalid/);
    expect(store.getItem(PROFILE_KEY)).toBeNull();
  });

  const unreadable: [string, string][] = [
    ['corrupt', '{oops'],
    ['invalid', JSON.stringify({ ...newProfile(FIXED_NOW), runsStarted: 'many' })],
    ['future', JSON.stringify({ ...newProfile(FIXED_NOW), schemaVersion: 7 })],
  ];
  for (const [label, raw] of unreadable) {
    it(`refuses to overwrite ${label} data unless forced; force preserves <key>.unreadable`, () => {
      const store = new MemoryStore();
      store.setItem(PROFILE_KEY, raw);
      expect(() => writeSlot(store, PROFILE_SLOT, profile())).toThrow(SaveBlockedError);
      expect(store.getItem(PROFILE_KEY)).toBe(raw);
      expect(store.getItem(`${PROFILE_KEY}.unreadable`)).toBeNull();

      const p = profile({ runsStarted: 9 });
      writeSlot(store, PROFILE_SLOT, p, { force: true, now: T1 });
      expect(store.getItem(`${PROFILE_KEY}.unreadable`)).toBe(raw);
      expect(loadSlot(store, PROFILE_SLOT)).toEqual({ status: 'ok', data: p });
      // unreadable data is not put in the backup slot (it would not validate)
      expect(store.getItem(backupKey(PROFILE_KEY))).toBeNull();
    });
  }

  it('first write creates no backup; each later write backs up the previous value first', () => {
    const store = new MemoryStore();
    const a = profile({ runsStarted: 1 });
    const b = profile({ runsStarted: 2 });
    const c = profile({ runsStarted: 3 });
    writeSlot(store, PROFILE_SLOT, a, { now: T1 });
    expect(readBackup(store, PROFILE_KEY)).toBeNull();

    writeSlot(store, PROFILE_SLOT, b, { now: T1 });
    expect(readBackup(store, PROFILE_KEY)).toEqual({ savedAt: T1.toISOString(), schemaVersion: 1, data: a });

    writeSlot(store, PROFILE_SLOT, c, { now: T2 });
    expect(readBackup(store, PROFILE_KEY)).toEqual({ savedAt: T2.toISOString(), schemaVersion: 1, data: b });
    expect(loadSlot(store, PROFILE_SLOT)).toEqual({ status: 'ok', data: c });
  });

  it('backs up run and profile in separate keys', () => {
    const store = new MemoryStore();
    writeSlot(store, RUN_SLOT, makeRun());
    writeSlot(store, RUN_SLOT, depart(makeRun()));
    expect(readBackup(store, RUN_KEY)?.data).toEqual(makeRun());
    expect(readBackup(store, PROFILE_KEY)).toBeNull();
  });
});

describe('backups', () => {
  it('restoreBackup puts the previous value back', () => {
    const store = new MemoryStore();
    const a = profile({ runsStarted: 1 });
    writeSlot(store, PROFILE_SLOT, a, { now: T1 });
    writeSlot(store, PROFILE_SLOT, profile({ runsStarted: 2 }), { now: T2 });
    expect(restoreBackup(store, PROFILE_SLOT)).toEqual(a);
    expect(loadSlot(store, PROFILE_SLOT)).toEqual({ status: 'ok', data: a });
  });

  it('restoreBackup recovers over corrupt data', () => {
    const store = new MemoryStore();
    const a = profile({ runsStarted: 4 });
    writeSlot(store, PROFILE_SLOT, a, { now: T1 });
    writeSlot(store, PROFILE_SLOT, profile({ runsStarted: 5 }), { now: T1 });
    store.setItem(PROFILE_KEY, 'garbage');
    expect(restoreBackup(store, PROFILE_SLOT)).toEqual(a);
    expect(loadSlot(store, PROFILE_SLOT).status).toBe('ok');
  });

  it('restoreBackup returns null with no or invalid backup, leaving the slot alone', () => {
    const store = new MemoryStore();
    expect(restoreBackup(store, PROFILE_SLOT)).toBeNull();
    store.setItem(PROFILE_KEY, 'current');
    store.setItem(backupKey(PROFILE_KEY), JSON.stringify({ savedAt: 'x', schemaVersion: 1, data: { schemaVersion: 1, nope: true } }));
    expect(restoreBackup(store, PROFILE_SLOT)).toBeNull();
    expect(store.getItem(PROFILE_KEY)).toBe('current');
  });

  it('readBackup rejects malformed envelopes', () => {
    const store = new MemoryStore();
    store.setItem(backupKey(PROFILE_KEY), '{bad');
    expect(readBackup(store, PROFILE_KEY)).toBeNull();
    store.setItem(backupKey(PROFILE_KEY), JSON.stringify({ data: {} }));
    expect(readBackup(store, PROFILE_KEY)).toBeNull();
  });

  it('clearSlot backs up valid data before removing it', () => {
    const store = new MemoryStore();
    const run = makeRun();
    writeSlot(store, RUN_SLOT, run);
    clearSlot(store, RUN_SLOT as SlotDef<unknown>);
    expect(store.getItem(RUN_KEY)).toBeNull();
    expect(readBackup(store, RUN_KEY)?.data).toEqual(run);
  });
});

// ---------------------------------------------------------------- migrations

interface V3 {
  schemaVersion: number;
  a?: number;
  b?: number;
}

function fakeDef(migrations: SlotDef<V3>['migrations'], log: number[] = []): SlotDef<V3> {
  const wrapped: SlotDef<V3>['migrations'] = {};
  for (const [k, fn] of Object.entries(migrations)) {
    wrapped[Number(k)] = (d) => {
      log.push(Number(k));
      return fn(d);
    };
  }
  return {
    key: 'fake-slot',
    currentVersion: 3,
    migrations: wrapped,
    validate: (d) => {
      const o = d as V3;
      return o.schemaVersion === 3 && o.a === 1 && o.b === 2 ? [] : ['fake: bad shape'];
    },
  };
}

const FULL = { 1: (d: Record<string, unknown>) => ({ ...d, a: 1 }), 2: (d: Record<string, unknown>) => ({ ...d, b: 2 }) };

describe('migrate', () => {
  it('runs the full chain in order from v1 and stamps versions', () => {
    const log: number[] = [];
    const input = { schemaVersion: 1 };
    const m = migrate(fakeDef(FULL, log), input);
    expect(m).toEqual({ ok: true, data: { schemaVersion: 3, a: 1, b: 2 }, from: 1 });
    expect(log).toEqual([1, 2]);
    expect(input).toEqual({ schemaVersion: 1 }); // input not mutated
  });

  it('runs a partial chain from v2 and none at v3', () => {
    const log: number[] = [];
    expect(migrate(fakeDef(FULL, log), { schemaVersion: 2, a: 1 })).toMatchObject({ ok: true, from: 2 });
    expect(log).toEqual([2]);
    log.length = 0;
    expect(migrate(fakeDef(FULL, log), { schemaVersion: 3, a: 1, b: 2 })).toMatchObject({ ok: true, from: 3 });
    expect(log).toEqual([]);
  });

  it('rejects a missing migration step', () => {
    const m = migrate(fakeDef({ 1: FULL[1] }), { schemaVersion: 1 });
    expect(m).toEqual({ ok: false, reason: 'no migration from v2' });
  });

  it('rejects future versions and bad inputs', () => {
    expect(migrate(fakeDef(FULL), { schemaVersion: 4 })).toMatchObject({ ok: false, future: 4 });
    expect(migrate(fakeDef(FULL), 'str')).toEqual({ ok: false, reason: 'not an object' });
    expect(migrate(fakeDef(FULL), null)).toEqual({ ok: false, reason: 'not an object' });
    for (const v of [0, -1, 1.5, '1', undefined]) {
      expect(migrate(fakeDef(FULL), { schemaVersion: v })).toEqual({ ok: false, reason: 'missing schemaVersion' });
    }
  });

  it('rejects data that fails validation after migrating', () => {
    const m = migrate(fakeDef({ 1: (d) => d, 2: (d) => d }), { schemaVersion: 1 });
    expect(m).toEqual({ ok: false, reason: 'fake: bad shape' });
  });

  it('loadSlot reports migratedFrom for old data', () => {
    const store = new MemoryStore();
    store.setItem('fake-slot', JSON.stringify({ schemaVersion: 1 }));
    expect(loadSlot(store, fakeDef(FULL))).toEqual({ status: 'ok', data: { schemaVersion: 3, a: 1, b: 2 }, migratedFrom: 1 });
    store.setItem('fake-slot', JSON.stringify({ schemaVersion: 1 }));
    expect(loadSlot(store, fakeDef({ 1: FULL[1] }))).toEqual({ status: 'invalid', raw: '{"schemaVersion":1}', issues: ['no migration from v2'] });
  });

  it('writeSlot backs up migrated data at the current version', () => {
    const store = new MemoryStore();
    const def = fakeDef(FULL);
    store.setItem('fake-slot', JSON.stringify({ schemaVersion: 1 }));
    writeSlot(store, def, { schemaVersion: 3, a: 1, b: 2 }, { now: T1 });
    expect(readBackup(store, 'fake-slot')).toEqual({ savedAt: T1.toISOString(), schemaVersion: 3, data: { schemaVersion: 3, a: 1, b: 2 } });
  });
});

// ---------------------------------------------------------------- validators

const issuesFor = (over: Record<string, unknown>) => validateRun({ ...makeRun(), ...over }).join(' | ');

describe('validateRun', () => {
  it('accepts fresh, mid-run and ended states', () => {
    expect(validateRun(makeRun())).toEqual([]);
    expect(validateRun(travelTick(depart(makeRun())))).toEqual([]);
    expect(validateRun(playRun(makeRun({ seed: 3 })).state)).toEqual([]);
  });

  it('rejects non-objects', () => {
    expect(validateRun(null)).toEqual(['run must be an object']);
    expect(validateRun([])).toEqual(['run must be an object']);
  });

  it('catches bad enums', () => {
    expect(issuesFor({ story: 'moon' })).toContain('run.story has unknown value "moon"');
    expect(issuesFor({ driver: 'bob' })).toContain('run.driver');
    expect(issuesFor({ loco: 'maglev' })).toContain('run.loco');
    expect(issuesFor({ pace: 'ludicrous' })).toContain('run.pace');
    expect(issuesFor({ phase: 'flying' })).toContain('run.phase');
    expect(issuesFor({ phase: 'ended', outcome: { result: 'meh', cause: 'aliens', score: 1, day: 1 } })).toMatch(/outcome\.result.*outcome\.cause/);
  });

  it('catches out-of-range and non-finite numbers', () => {
    expect(issuesFor({ condition: 101 })).toContain('run.condition must be <= 100');
    expect(issuesFor({ morale: -1 })).toContain('run.morale must be >= 0');
    expect(issuesFor({ seed: -1 })).toContain('run.seed must be >= 0');
    expect(issuesFor({ seed: 1.5 })).toContain('run.seed must be an integer');
    expect(issuesFor({ depotIndex: 6 })).toContain('run.depotIndex must be <= 5');
    expect(issuesFor({ depotIndex: 0, legMiles: 171 })).toContain('run.legMiles must be <= 170');
    expect(issuesFor({ cash: Number.NaN })).toContain('run.cash must be a finite number');
    expect(issuesFor({ fuel: Infinity })).toContain('run.fuel must be a finite number');
    expect(issuesFor({ rng: { s: -5 } })).toContain('run.rng.s must be >= 0');
    expect(issuesFor({ schemaVersion: 2 })).toContain('run.schemaVersion must be <= 1');
    expect(issuesFor({ nextInstanceId: 0 })).toContain('run.nextInstanceId must be >= 1');
    expect(issuesFor({ paidDepots: [0, 9] })).toContain('run.paidDepots[1] must be <= 5');
  });

  it('catches missing fields and wrong types', () => {
    const r = { ...makeRun() } as Record<string, unknown>;
    delete r.journal;
    expect(validateRun(r).join(' ')).toContain('run.journal must be a list');
    expect(issuesFor({ runId: 5 })).toContain('run.runId must be a string');
    expect(issuesFor({ eventLog: [{ instanceId: 0 }] })).toContain('run.eventLog[0].instanceId must be >= 1');
  });

  it('catches phase / pendingEvent / crisis / outcome inconsistency', () => {
    expect(issuesFor({ phase: 'event', pendingEvent: null })).toContain('run.phase is event but no pendingEvent');
    expect(issuesFor({ phase: 'crisis', crisis: null })).toContain('run.phase is crisis but no crisis');
    expect(issuesFor({ phase: 'ended', outcome: null })).toContain('run.phase is ended but no outcome');
    expect(issuesFor({ phase: 'event', pendingEvent: { instanceId: 1, eventId: 'ufo' } })).toContain('run.pendingEvent.eventId unknown "ufo"');
    expect(issuesFor({ phase: 'event', pendingEvent: { instanceId: 0, eventId: 'cattle' } })).toContain('run.pendingEvent.instanceId must be >= 1');
    expect(issuesFor({ phase: 'event', pendingEvent: { instanceId: 1, eventId: 'cattle' } })).toBe('');
  });
});

describe('validateProfile', () => {
  it('accepts a fresh profile', () => {
    expect(validateProfile(newProfile())).toEqual([]);
  });

  const pIssues = (mut: (p: Record<string, unknown>) => void) => {
    const p = JSON.parse(JSON.stringify(newProfile(FIXED_NOW))) as Record<string, unknown>;
    mut(p);
    return validateProfile(p).join(' | ');
  };

  it('catches bad enums', () => {
    expect(pIssues((p) => { p.bestScores = { moon: 5 }; })).toContain('profile.bestScores has unknown story "moon"');
    expect(pIssues((p) => { p.history = [{ runId: 'a', story: 'moon', result: 'won', score: 1, day: 1, endedAt: 'x' }]; })).toMatch(/history\[0\]\.story.*history\[0\]\.result/);
  });

  it('catches out-of-range numbers and wrong types', () => {
    expect(pIssues((p) => { (p.settings as Record<string, unknown>).volume = 1.5; })).toContain('profile.settings.volume must be <= 1');
    expect(pIssues((p) => { (p.settings as Record<string, unknown>).travelSpeedMs = 100; })).toContain('profile.settings.travelSpeedMs must be >= 200');
    expect(pIssues((p) => { p.runsStarted = 1.5; })).toContain('profile.runsStarted must be an integer');
    expect(pIssues((p) => { p.successfulRuns = -1; })).toContain('profile.successfulRuns must be >= 0');
    expect(pIssues((p) => { p.unlocks = { midnight: 'yes' }; })).toContain('profile.unlocks.midnight must be true/false');
    expect(pIssues((p) => { p.schemaVersion = 0; })).toContain('profile.schemaVersion must be >= 1');
    expect(pIssues((p) => { delete p.settings; })).toContain('profile.settings must be an object');
    expect(pIssues((p) => { (p.bestScores as Record<string, unknown>).frontier = 'lots'; })).toContain('profile.bestScores.frontier must be a finite number');
  });

  it('rejects non-objects', () => {
    expect(validateProfile('profile')).toEqual(['profile must be an object']);
  });
});
