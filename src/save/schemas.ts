/**
 * Save slot definitions: keys, versions, migrations and validators for the
 * run and the profile. Add a migration here whenever a schema version bumps.
 */
import { EVENTS } from '../content/events';
import { DEPOTS, LEGS } from '../content/route';
import { PROFILE_SCHEMA_VERSION, type Profile } from '../sim/profile';
import { RUN_SCHEMA_VERSION, type RunState } from '../sim/run';
import type { SlotDef } from './storage';
import { Checker } from './validate';

export const RUN_KEY = 'loco-run-v1';
export const PROFILE_KEY = 'loco-profile-v1';

const STORIES = ['frontier', 'silver', 'homestead', 'midnight'] as const;
const DRIVERS = ['patrick', 'matthew'] as const;
const LOCOS = ['kettle', 'road', 'bullet'] as const;
const PACES = ['easy', 'steady', 'hard'] as const;
const PHASES = ['depot', 'travel', 'event', 'crisis', 'ended'] as const;
const CAUSES = ['stranded', 'breakdown', 'mutiny', 'deadline', 'abandoned'] as const;

export function validateRun(data: unknown): string[] {
  const c = new Checker('run');
  const d = c.obj(data, '');
  if (!c.ok) return c.issues;
  c.num(d.schemaVersion, 'schemaVersion', { int: true, min: RUN_SCHEMA_VERSION, max: RUN_SCHEMA_VERSION });
  c.str(d.runId, 'runId');
  c.num(d.seed, 'seed', { int: true, min: 0, max: 4294967295 });
  c.num(c.obj(d.rng, 'rng').s, 'rng.s', { int: true, min: 0, max: 4294967295 });
  c.str(d.createdAt, 'createdAt');
  c.str(d.story, 'story', STORIES);
  c.str(d.driver, 'driver', DRIVERS);
  c.str(d.loco, 'loco', LOCOS);
  c.str(d.pace, 'pace', PACES);
  const phase = c.str(d.phase, 'phase', PHASES);
  c.num(d.depotIndex, 'depotIndex', { int: true, min: 0, max: DEPOTS.length - 1 });
  const leg = LEGS[d.depotIndex as number];
  c.num(d.legMiles, 'legMiles', { min: 0, max: leg ? leg.miles : 0 });
  c.num(d.day, 'day', { min: 0, max: 10000 });
  c.num(d.cash, 'cash', { min: -100000, max: 10000000 });
  for (const k of ['fuel', 'water', 'supplies', 'spares', 'sand'] as const) c.num(d[k], k, { min: 0, max: 1000 });
  c.num(d.condition, 'condition', { min: 0, max: 100 });
  c.num(d.morale, 'morale', { min: 0, max: 100 });
  if (d.pendingEvent !== null) {
    const pe = c.obj(d.pendingEvent, 'pendingEvent');
    c.num(pe.instanceId, 'pendingEvent.instanceId', { int: true, min: 1 });
    const id = c.str(pe.eventId, 'pendingEvent.eventId');
    if (id && !EVENTS[id]) c.issues.push(`run.pendingEvent.eventId unknown "${id}"`);
  }
  if (phase === 'event' && d.pendingEvent === null) c.issues.push('run.phase is event but no pendingEvent');
  if (d.crisis !== null) c.str(d.crisis, 'crisis');
  if (phase === 'crisis' && d.crisis === null) c.issues.push('run.phase is crisis but no crisis');
  c.arr(d.eventLog, 'eventLog').forEach((e, i) => {
    const o = c.obj(e, `eventLog[${i}]`);
    c.num(o.instanceId, `eventLog[${i}].instanceId`, { int: true, min: 1 });
    c.str(o.eventId, `eventLog[${i}].eventId`);
    c.str(o.choiceId, `eventLog[${i}].choiceId`);
    c.str(o.text, `eventLog[${i}].text`);
    c.obj(o.effects, `eventLog[${i}].effects`);
    c.num(o.day, `eventLog[${i}].day`, { min: 0 });
  });
  c.arr(d.fired, 'fired').forEach((f, i) => c.str(f, `fired[${i}]`));
  c.arr(d.paidDepots, 'paidDepots').forEach((p, i) => c.num(p, `paidDepots[${i}]`, { int: true, min: 0, max: DEPOTS.length - 1 }));
  c.num(d.nextInstanceId, 'nextInstanceId', { int: true, min: 1 });
  c.arr(d.journal, 'journal').forEach((j, i) => c.str(j, `journal[${i}]`));
  if (d.outcome !== null) {
    const o = c.obj(d.outcome, 'outcome');
    c.str(o.result, 'outcome.result', ['success', 'failed']);
    if (o.cause !== null) c.str(o.cause, 'outcome.cause', CAUSES);
    c.num(o.score, 'outcome.score');
    c.num(o.day, 'outcome.day', { min: 0 });
  }
  if (phase === 'ended' && d.outcome === null) c.issues.push('run.phase is ended but no outcome');
  return c.issues;
}

export function validateProfile(data: unknown): string[] {
  const c = new Checker('profile');
  const d = c.obj(data, '');
  if (!c.ok) return c.issues;
  c.num(d.schemaVersion, 'schemaVersion', { int: true, min: PROFILE_SCHEMA_VERSION, max: PROFILE_SCHEMA_VERSION });
  c.str(d.createdAt, 'createdAt');
  c.num(d.runsStarted, 'runsStarted', { int: true, min: 0 });
  c.num(d.successfulRuns, 'successfulRuns', { int: true, min: 0 });
  c.bool(c.obj(d.unlocks, 'unlocks').midnight, 'unlocks.midnight');
  const best = c.obj(d.bestScores, 'bestScores');
  for (const [k, v] of Object.entries(best)) {
    if (!(STORIES as readonly string[]).includes(k)) c.issues.push(`profile.bestScores has unknown story "${k}"`);
    c.num(v, `bestScores.${k}`);
  }
  c.arr(d.history, 'history').forEach((h, i) => {
    const o = c.obj(h, `history[${i}]`);
    c.str(o.runId, `history[${i}].runId`);
    c.str(o.story, `history[${i}].story`, STORIES);
    c.str(o.result, `history[${i}].result`, ['success', 'failed']);
    c.num(o.score, `history[${i}].score`);
    c.num(o.day, `history[${i}].day`, { min: 0 });
    c.str(o.endedAt, `history[${i}].endedAt`);
  });
  const s = c.obj(d.settings, 'settings');
  c.num(s.volume, 'settings.volume', { min: 0, max: 1 });
  c.bool(s.reducedMotion, 'settings.reducedMotion');
  c.num(s.travelSpeedMs, 'settings.travelSpeedMs', { min: 200, max: 10000 });
  return c.issues;
}

export const RUN_SLOT: SlotDef<RunState> = {
  key: RUN_KEY,
  currentVersion: RUN_SCHEMA_VERSION,
  migrations: {},
  validate: validateRun,
};

export const PROFILE_SLOT: SlotDef<Profile> = {
  key: PROFILE_KEY,
  currentVersion: PROFILE_SCHEMA_VERSION,
  migrations: {},
  validate: validateProfile,
};
