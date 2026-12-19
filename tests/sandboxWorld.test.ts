import { describe, expect, it } from 'vitest';
import { SANDBOX_NET as net, initialSandbox } from '../src/content/sandboxSetup';
import { allPlacements, crossingActive, crossingSpots } from '../src/sim/sandbox/crossings';
import { checkJobs, jobProgress, JOBS, nextJobIndex } from '../src/sim/sandbox/jobs';
import { flip, walk, type Loc } from '../src/sim/sandbox/network';
import { newSandbox, type SandboxState } from '../src/sim/sandbox/physics';
import { SANDBOX_KEY, SANDBOX_SLOT, validateSandbox } from '../src/save/sandboxSchema';
import { loadSlot, MemoryStore } from '../src/save/storage';
import { asV2 } from './helpers';

const len = (e: string) => net.edges.get(e)!.length;

describe('the bigger railroad', () => {
  it('lets a train turn on the Lookout wye', () => {
    const start: Loc = { edge: 'h3', s: 10, dir: 1 };
    const a = walk(net, { WA: 0 }, start, 5000);
    expect(a.loc.edge).toBe('w4');
    expect(a.blocked).toBeGreaterThan(0);
    const b = walk(net, { WB: 1 }, flip(a.loc), 5000);
    expect(b.loc.edge).toBe('w5');
    const c = walk(net, { WC: 0 }, flip(b.loc), len('w5') + len('w2') + 10);
    expect(c.loc.edge).toBe('h3');
    expect(c.loc.dir).toBe(-1); // came in heading south, leaves heading north
  });

  it('reaches Coldwater and runs around a train there', () => {
    const toCw = walk(net, { M3: 1 }, { edge: 'm4', s: len('m4') - 5, dir: 1 }, 5000);
    expect(toCw.loc.edge).toBe('c8');
    const around = walk(net, { CB: 1, CA: 1 }, flip(toCw.loc), len('c8') + len('c7') + len('c6') + len('c5') + 5);
    expect(around.loc.edge).toBe('c3');
    const elevator = walk(net, { C2: 1, M3: 1 }, { edge: 'm4', s: len('m4') - 5, dir: 1 }, 5000);
    expect(elevator.loc.edge).toBe('e2');
  });
});

const spot = (s: SandboxState, edge: string, kinds: SandboxState['trains'][number]['vehicles'][number]['kind'][], speed = 0): SandboxState => {
  const id = s.nextId;
  return {
    ...s,
    nextId: id + 1,
    trains: [...s.trains, { id, vehicles: kinds.map((k, i) => ({ id: 9000 + id * 10 + i, kind: k, reversed: false })), front: { edge, s: len(edge) - 3, dir: 1 }, speed, trainBrake: 0, indepBrake: 0, handbrake: true, load: 0, dyn: 0, slack: 0, slackVel: 0 }],
  };
};

describe('switching jobs', () => {
  const base = () => newSandbox('road', { edge: 'm3', s: 30, dir: 1 }, [{ edge: 'y5', s: len('y5') - 4, dir: 1, kinds: ['tank', 'tank'] }]);

  it('counts only standing cars at the industry', () => {
    const job = JOBS[0]!; // 2 tanks to the oil dock
    expect(jobProgress(net, base(), job)).toBe(0);
    expect(jobProgress(net, spot(base(), 'w5', ['tank', 'tank']), job)).toBe(2);
    expect(jobProgress(net, spot(base(), 'w5', ['tank', 'tank'], 2), job)).toBe(0);
    expect(jobProgress(net, spot(base(), 'w5', ['tank', 'boxcar']), job)).toBe(1);
  });

  it('completes the job and moves to the next possible one', () => {
    const s = spot(base(), 'w5', ['tank', 'tank']);
    const r = checkJobs(net, s, s.jobs);
    expect(r.completed).toBe(JOBS[0]);
    expect(r.jobs.done).toBe(1);
    expect(r.jobs.index).not.toBe(0);
    expect(checkJobs(net, base(), base().jobs).completed).toBeNull();
  });

  it('skips jobs that are impossible or already done', () => {
    const s = base(); // only tanks exist
    expect(JOBS[nextJobIndex(net, s, 1)]!.kind).toBe('tank');
  });

  it('every job can be done from the starting world', () => {
    const s = initialSandbox('road');
    const kinds = new Map<string, number>();
    for (const t of s.trains) for (const v of t.vehicles) kinds.set(v.kind, (kinds.get(v.kind) ?? 0) + 1);
    for (const j of JOBS) expect(kinds.get(j.kind) ?? 0).toBeGreaterThanOrEqual(j.count);
  });
});

describe('grade crossings', () => {
  const spots = crossingSpots(net);
  const x1 = spots.find((c) => c.id === 'X1')!;
  const at = (s: number, speed: number) => {
    const w = newSandbox('road', { edge: 'c1', s, dir: 1 }, []);
    return allPlacements(net, { ...w, trains: w.trains.map((t) => ({ ...t, speed })) });
  };

  it('works for an approaching train, a train on it, and not for one leaving', () => {
    expect(crossingActive(x1, at(60, 10))).toBe(true);
    expect(crossingActive(x1, at(140, 0))).toBe(true);
    expect(crossingActive(x1, at(60, 0))).toBe(false);
    expect(crossingActive(x1, at(220, 10))).toBe(false);
  });
});

describe('sandbox save v2', () => {
  it('migrates a v1 save by adding jobs and daylight (then on to v3)', () => {
    const store = new MemoryStore();
    const v1: Record<string, unknown> = { ...asV2(initialSandbox('road')), schemaVersion: 1 };
    delete v1.jobs;
    delete v1.time;
    store.setItem(SANDBOX_KEY, JSON.stringify(v1));
    const r = loadSlot(store, SANDBOX_SLOT);
    expect(r.status).toBe('ok');
    if (r.status !== 'ok') return;
    expect(r.data.schemaVersion).toBe(3);
    expect(r.data.jobs).toEqual({ index: 0, done: 0 });
    expect(r.data.time).toBe('day');
  });

  it('rejects a bad time of day', () => {
    expect(validateSandbox({ ...initialSandbox('road'), time: 'noon' })).not.toEqual([]);
  });
});
