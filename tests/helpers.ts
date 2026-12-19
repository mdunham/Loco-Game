/**
 * Shared test helpers for the Loco QA suite (not a test file itself).
 */
import { EVENTS } from '../src/content/events';
import { LEGS } from '../src/content/route';
import type { DriverId, LocoId, StoryId } from '../src/content/types';
import { autoDrive, climbResult } from '../src/sim/grade';
import {
  buy,
  choiceAvailable,
  depart,
  maxBuyable,
  newRun,
  resolveCrisis,
  resolveEvent,
  travelTick,
  type RunState,
} from '../src/sim/run';

export const FIXED_NOW = new Date('2026-01-02T03:04:05.000Z');

export function makeRun(
  over: Partial<{ story: StoryId; driver: DriverId; loco: LocoId; seed: number; runId: string }> = {},
): RunState {
  return newRun({
    story: over.story ?? 'frontier',
    driver: over.driver ?? 'patrick',
    loco: over.loco ?? 'kettle',
    seed: over.seed ?? 12345,
    runId: over.runId ?? 'run-test',
    now: FIXED_NOW,
  });
}

/** Both leg-1 scripted beats already fired (so a crafted leg-1 state is "clean"). */
export const LEG1_FIRED = ['leg-1:cattle', 'leg-1:switchback-grade'];

/** A run in travel on the given leg, at the given mile, with scripted beats on that leg marked fired. */
export function travelling(base: RunState, depotIndex: number, legMiles: number, extra: Partial<RunState> = {}): RunState {
  const leg = LEGS[depotIndex]!;
  return {
    ...base,
    phase: 'travel',
    depotIndex,
    legMiles,
    fired: leg.scripted.map((b) => `${leg.id}:${b.id}`),
    paidDepots: Array.from({ length: depotIndex + 1 }, (_, i) => i),
    ...extra,
  };
}

export const json = (v: unknown) => JSON.stringify(v);

/** Deep-freeze a value so any accidental mutation throws in strict mode. */
export function deepFreeze<T>(v: T): T {
  if (v && typeof v === 'object') {
    Object.freeze(v);
    for (const k of Object.keys(v)) deepFreeze((v as Record<string, unknown>)[k]);
  }
  return v;
}

export interface PlayOptions {
  /** JSON round-trip the state after every step (simulates a refresh/reload each step). */
  refreshEveryStep?: boolean;
  maxSteps?: number;
}

/**
 * Deterministic scripted player. At depots it tops up fuel/water/supplies and a
 * spare, then departs; it picks the first available choice for events and climbs
 * crises with autoDrive (doubling the hill if the climb stalls).
 */
export function playRun(start: RunState, opts: PlayOptions = {}): { state: RunState; steps: string[] } {
  let s = start;
  const steps: string[] = [];
  const max = opts.maxSteps ?? 3000;
  for (let i = 0; i < max && s.phase !== 'ended'; i++) {
    switch (s.phase) {
      case 'depot': {
        for (const item of ['fuel', 'water', 'supplies'] as const) {
          const n = item === 'supplies' ? Math.min(30, maxBuyable(s, item)) : maxBuyable(s, item);
          if (n > 0) s = buy(s, item, n);
        }
        if (s.spares < 2) s = buy(s, 'spares', 1);
        s = depart(s);
        steps.push(`depart@${s.depotIndex}`);
        break;
      }
      case 'travel':
        s = travelTick(s);
        steps.push('tick');
        break;
      case 'event': {
        const pend = s.pendingEvent!;
        const ev = EVENTS[pend.eventId]!;
        const choice = ev.choices.find((c) => choiceAvailable(s, c))!;
        s = resolveEvent(s, pend.instanceId, choice.id);
        steps.push(`event:${ev.id}:${choice.id}`);
        break;
      }
      case 'crisis': {
        const g = autoDrive(s.seed + s.nextInstanceId, s.sand, s.loco, s.driver);
        const r = climbResult(g);
        s = r.summit ? resolveCrisis(s, { kind: 'climb', result: r }) : resolveCrisis(s, { kind: 'double' });
        steps.push(`crisis:${r.summit ? 'summit' : 'double'}`);
        break;
      }
    }
    if (opts.refreshEveryStep) s = JSON.parse(JSON.stringify(s)) as RunState;
  }
  return { state: s, steps };
}

/** A v2-shaped sandbox save made from a current state: no coal train, no engine/slack fields, no dynamic handle. */
/** Edges that arrived with sandbox v4 (the joined-up railroad). */
export const V4_EDGES = new Set([
  'x1', 'x2', 'x3', 'x4', 'f1', 'f2', 'i1', 'i2', 'i3', 'sa1', 'sa2', 'sb1', 'sb2',
  'n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'hy1', 'hy2', 'hy3', 'hy4', 'ht1', 'ht2', 'ht3', 'ht4',
  'hw1', 'hw2', 'hw3', 'hw4', 'u1', 'g1', 'g2', 'g3', 'g4', 'g5', 'p1', 'p2',
]);

/** A v4 world as a v3 save would hold it: no cars on track that v3 didn't have. */
export function asV3(s: import('../src/sim/sandbox/physics').SandboxState): import('../src/sim/sandbox/physics').SandboxState {
  return { ...s, schemaVersion: 3, trains: s.trains.filter((t) => !V4_EDGES.has(t.front.edge)) };
}

export function asV2(s0: import('../src/sim/sandbox/physics').SandboxState): Record<string, unknown> {
  const s = asV3(s0);
  const trains = s.trains
    .filter((t) => !t.vehicles.every((v) => v.kind === 'coal'))
    .map((t) => {
      const o: Record<string, unknown> = { ...t };
      delete o.load; delete o.dyn; delete o.slack; delete o.slackVel;
      return o;
    });
  const controls: Record<string, unknown> = { ...s.controls };
  delete controls.dynamic;
  return { ...s, schemaVersion: 2, trains, controls };
}
