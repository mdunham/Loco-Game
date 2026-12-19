import { describe, expect, it } from 'vitest';
import { SANDBOX_NET as net, initialSandbox } from '../src/content/sandboxSetup';
import { allPlacements, crossingActive, crossingSpots } from '../src/sim/sandbox/crossings';
import { checkJobs, FIRST_V4_JOB, jobProgress, JOBS, nextJobIndex } from '../src/sim/sandbox/jobs';
import { flip, walk, type Loc, type SwitchState } from '../src/sim/sandbox/network';
import { newSandbox, type SandboxState } from '../src/sim/sandbox/physics';
import { SANDBOX_KEY, SANDBOX_SLOT, validateSandbox } from '../src/save/sandboxSchema';
import { loadSlot, MemoryStore } from '../src/save/storage';
import { asV2, asV3 } from './helpers';
import { INDUSTRIES } from '../src/content/sandboxLayout';

const len = (e: string) => net.edges.get(e)!.length;

describe('the bigger railroad', () => {
  it('lets a train turn on the Lookout wye', () => {
    // Down the west leg, through the tail and back up the east leg: same track, opposite direction.
    const start: Loc = { edge: 'h3', s: 10, dir: 1 };
    const a = walk(net, { WA: 0 }, start, len('h3') + len('w1') + 20);
    expect(a.loc.edge).toBe('w4');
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

/** Edges visited walking `dist` metres from `loc`, in 20 m steps. */
function trace(sw: SwitchState, loc: Loc, dist: number): { edges: string[]; end: Loc; blocked: boolean } {
  const edges: string[] = [];
  let at = loc;
  for (let d = 0; d < dist; d += 20) {
    const r = walk(net, sw, at, 20);
    at = r.loc;
    if (edges[edges.length - 1] !== at.edge) edges.push(at.edge);
    if (r.blocked > 0) return { edges, end: at, blocked: true };
  }
  return { edges, end: at, blocked: false };
}

describe('the joined-up railroad (v4)', () => {
  it('the grand loop: Coldwater, East line, Hollis, Northgate, the west line and back to the main', () => {
    const r = trace({ M3: 1, C1: 1 }, { edge: 'm4', s: 5, dir: 1 }, 9000);
    expect(r.blocked).toBe(false);
    for (const e of ['c1', 'x1', 'x2', 'x3', 'x4', 'n1', 'n2', 'n3', 'g1', 'n4', 'n5', 'n6', 'n7', 'w4', 'w1', 'h3', 'h1', 'm10', 'm4']) expect(r.edges).toContain(e);
  });

  it('the Summit cutoff ties the main loop to Hollis junction both ways', () => {
    const north = trace({ M5: 1 }, { edge: 'm6', s: 5, dir: 1 }, 1600);
    expect(north.edges).toContain('u1');
    expect(north.edges).toContain('n3');
    const south = trace({ NJ: 1 }, flip({ edge: 'n3', s: 50, dir: 1 }), 1600);
    expect(south.edges).toContain('u1');
    expect(south.edges).toContain('m6');
  });

  it('Hollis yard is double-ended: every classification track runs through to the main', () => {
    const tracks: [SwitchState, string][] = [
      [{ NE1: 1, KE2: 0 }, 'ht1'], [{ NE1: 1, KE2: 1, KE3: 0 }, 'ht2'],
      [{ NE1: 1, KE2: 1, KE3: 1, KE4: 0 }, 'ht3'], [{ NE1: 1, KE2: 1, KE3: 1, KE4: 1 }, 'ht4'],
    ];
    for (const [sw, track] of tracks) {
      const r = trace(sw, { edge: 'x4', s: len('x4') - 5, dir: 1 }, 1000);
      expect(r.blocked).toBe(false);
      expect(r.edges).toContain(track);
      expect(r.edges).toContain('n2');
    }
  });

  it('dead ends are only industries, sidings and yard tracks', () => {
    const allowed = new Set(['T1', 'T2', 'T3', 'Q3', 'CE', 'EL2', 'WT2', 'KL1', 'KL2', 'CS2', 'SA2', 'SC', 'SB2', 'NGc', 'PP2']);
    for (const [id, l] of net.links) if (l.fwd.length === 0 || l.back.length === 0) expect(allowed.has(id), id).toBe(true);
  });

  it('every industry is on a real edge', () => {
    for (const i of INDUSTRIES) expect(net.edges.has(i.edge), i.id).toBe(true);
  });

  it('migrates a v3 save: trains stay put, the new yards fill up, jobs jump to the new places', () => {
    const store = new MemoryStore();
    const v3 = asV3(initialSandbox('road'));
    store.setItem(SANDBOX_KEY, JSON.stringify({ ...v3, jobs: { index: 2, done: 7 } }));
    const r = loadSlot(store, SANDBOX_SLOT);
    expect(r.status).toBe('ok');
    if (r.status !== 'ok') return;
    expect(r.data.schemaVersion).toBe(4);
    expect(r.data.jobs).toEqual({ index: FIRST_V4_JOB, done: 7 });
    for (const t of v3.trains) expect(r.data.trains.find((x) => x.id === t.id)?.front).toEqual(t.front);
    expect(r.data.trains.length).toBe(initialSandbox('road').trains.length);
    const ids = r.data.trains.flatMap((t) => t.vehicles.map((v) => v.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(r.data.trains.some((t) => t.vehicles.some((v) => v.kind === 'coach'))).toBe(true);
  });
});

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
  it('migrates a v1 save by adding jobs and daylight (then on to v4)', () => {
    const store = new MemoryStore();
    const v1: Record<string, unknown> = { ...asV2(initialSandbox('road')), schemaVersion: 1 };
    delete v1.jobs;
    delete v1.time;
    store.setItem(SANDBOX_KEY, JSON.stringify(v1));
    const r = loadSlot(store, SANDBOX_SLOT);
    expect(r.status).toBe('ok');
    if (r.status !== 'ok') return;
    expect(r.data.schemaVersion).toBe(4);
    expect(r.data.jobs).toEqual({ index: FIRST_V4_JOB, done: 0 });
    expect(r.data.time).toBe('day');
  });

  it('rejects a bad time of day', () => {
    expect(validateSandbox({ ...initialSandbox('road'), time: 'noon' })).not.toEqual([]);
  });
});
