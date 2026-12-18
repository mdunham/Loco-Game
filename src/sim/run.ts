/**
 * The Line: deterministic campaign simulation. Pure functions over RunState.
 * Every function returns a NEW state (inputs are never mutated) and draws
 * randomness only from state.rng, so a saved state replays identically.
 */
import { DRIVERS } from '../content/drivers';
import { EVENTS, type Choice, type Effects, type GameEvent, RANDOM_EVENT_IDS, type Resource } from '../content/events';
import { LOCOMOTIVES } from '../content/locomotives';
import { PACES } from '../content/pace';
import { BASE_PRICES, CREW_SIZE, DEPOTS, LEGS, SAND_CAP, SPARES_CAP, SUPPLIES_CAP, SUPPLIES_PER_PERSON_DAY } from '../content/route';
import { STORIES } from '../content/stories';
import type { DriverId, LocoId, PaceId, StoryId } from '../content/types';
import { createRng, nextFloat, type RngState } from './rng';

export const RUN_SCHEMA_VERSION = 1;

export type RunPhase = 'depot' | 'travel' | 'event' | 'crisis' | 'ended';
export type FailCause = 'stranded' | 'breakdown' | 'mutiny' | 'deadline' | 'abandoned';

export interface PendingEvent {
  instanceId: number;
  eventId: string;
}

export interface EventLogEntry {
  instanceId: number;
  eventId: string;
  choiceId: string;
  text: string;
  effects: Effects;
  day: number;
}

export interface RunOutcome {
  result: 'success' | 'failed';
  cause: FailCause | null;
  score: number;
  day: number;
}

export interface RunState {
  schemaVersion: number;
  runId: string;
  seed: number;
  rng: RngState;
  createdAt: string;
  story: StoryId;
  driver: DriverId;
  loco: LocoId;
  pace: PaceId;
  phase: RunPhase;
  /** Depot the train is at (phase 'depot') or last departed. */
  depotIndex: number;
  /** Miles covered on the current leg (0 when at a depot). */
  legMiles: number;
  day: number;
  cash: number;
  fuel: number;
  water: number;
  supplies: number;
  spares: number;
  sand: number;
  condition: number;
  morale: number;
  pendingEvent: PendingEvent | null;
  /** Crisis id while phase === 'crisis'. */
  crisis: string | null;
  eventLog: EventLogEntry[];
  /** Scripted beat keys already fired, e.g. "leg-1:cattle". */
  fired: string[];
  /** Depot indexes whose delivery pay has been collected. */
  paidDepots: number[];
  nextInstanceId: number;
  /** Short human-readable journal of the last few happenings. */
  journal: string[];
  outcome: RunOutcome | null;
}

export interface NewRunOptions {
  story: StoryId;
  driver: DriverId;
  loco: LocoId;
  seed: number;
  runId: string;
  now?: Date;
}

export function newRun(o: NewRunOptions): RunState {
  const story = STORIES[o.story];
  const loco = LOCOMOTIVES[o.loco];
  return {
    schemaVersion: RUN_SCHEMA_VERSION,
    runId: o.runId,
    seed: o.seed >>> 0,
    rng: createRng(o.seed),
    createdAt: (o.now ?? new Date()).toISOString(),
    story: o.story,
    driver: o.driver,
    loco: o.loco,
    pace: 'steady',
    phase: 'depot',
    depotIndex: 0,
    legMiles: 0,
    day: 0,
    cash: story.startCash - loco.lease,
    fuel: Math.round(loco.fuelCap * 0.5),
    water: Math.round(loco.waterCap * 0.5),
    supplies: 24,
    spares: 1,
    sand: 2,
    condition: 100,
    morale: 75,
    pendingEvent: null,
    crisis: null,
    eventLog: [],
    fired: [],
    paidDepots: [0],
    nextInstanceId: 1,
    journal: [`Day 0: The crew gathers at ${DEPOTS[0]!.name}.`],
    outcome: null,
  };
}

// ---------------------------------------------------------------- helpers

const clone = (s: RunState): RunState => ({
  ...s,
  rng: { ...s.rng },
  eventLog: s.eventLog.slice(),
  fired: s.fired.slice(),
  paidDepots: s.paidDepots.slice(),
  journal: s.journal.slice(),
  pendingEvent: s.pendingEvent ? { ...s.pendingEvent } : null,
});

const round1 = (n: number) => Math.round(n * 10) / 10;

function note(s: RunState, text: string) {
  s.journal.push(`Day ${Math.floor(s.day)}: ${text}`);
  if (s.journal.length > 30) s.journal.splice(0, s.journal.length - 30);
}

export function caps(s: Pick<RunState, 'loco'>): Record<Resource, number> {
  const l = LOCOMOTIVES[s.loco];
  return { cash: Infinity, fuel: l.fuelCap, water: l.waterCap, supplies: SUPPLIES_CAP, spares: SPARES_CAP, sand: SAND_CAP, condition: 100, morale: 100 };
}

function applyEffects(s: RunState, e: Effects) {
  const c = caps(s);
  for (const key of Object.keys(e) as (keyof Effects)[]) {
    const v = e[key] ?? 0;
    if (key === 'days') {
      // Lost time also eats supplies and fuel idling.
      s.day = round1(s.day + v);
      s.supplies = Math.max(0, round1(s.supplies - v * CREW_SIZE * SUPPLIES_PER_PERSON_DAY));
    } else {
      s[key] = Math.min(c[key], Math.max(key === 'cash' ? -Infinity : 0, round1(s[key] + v)));
    }
  }
}

export function currentLeg(s: RunState) {
  return LEGS[s.depotIndex] ?? null;
}

export function legProgress(s: RunState): number {
  const leg = currentLeg(s);
  return leg ? Math.min(1, s.legMiles / leg.miles) : 0;
}

export function totalMilesDone(s: RunState): number {
  let m = 0;
  for (let i = 0; i < s.depotIndex; i++) m += LEGS[i]!.miles;
  return m + s.legMiles;
}

export interface DailyRates {
  miles: number;
  fuel: number;
  water: number;
  wear: number;
  supplies: number;
  morale: number;
}

export function dailyRates(s: RunState): DailyRates {
  const loco = LOCOMOTIVES[s.loco];
  const pace = PACES[s.pace];
  const driver = DRIVERS[s.driver];
  const story = STORIES[s.story];
  // A battered engine runs slower; a miserable crew runs slower too.
  const condFactor = 0.55 + 0.45 * (s.condition / 100);
  const moraleFactor = s.morale < 25 ? 0.85 : 1;
  return {
    miles: loco.milesPerDay * pace.speed * condFactor * moraleFactor,
    fuel: loco.fuelPerDay * pace.fuel * driver.fuelMult * story.loadFactor,
    water: loco.waterPerDay * pace.fuel,
    wear: loco.wearPerDay * pace.wear * driver.wearMult * story.loadFactor,
    supplies: CREW_SIZE * SUPPLIES_PER_PERSON_DAY,
    morale: pace.moralePerDay - (s.supplies <= 0 ? 15 : 0),
  };
}

// ---------------------------------------------------------------- predicates

export function failureCause(s: RunState): FailCause | null {
  const story = STORIES[s.story];
  if (story.deadlineDay !== null && s.day > story.deadlineDay) return 'deadline';
  if (s.morale <= 0) return 'mutiny';
  if (s.phase === 'depot') return null;
  if (s.condition <= 0 && s.spares <= 0) return 'breakdown';
  if (s.fuel <= 0 && s.cash < rescueCost(s)) return 'stranded';
  return null;
}

export function isSuccess(s: RunState): boolean {
  return s.depotIndex === DEPOTS.length - 1 && s.phase !== 'travel';
}

/** Cost of a rescue fuel drop when stranded mid-leg. */
export function rescueCost(s: RunState): number {
  return Math.round(150 + 20 * LOCOMOTIVES[s.loco].fuelPriceMult * 5);
}

// ---------------------------------------------------------------- scoring

export function computeScore(s: RunState): number {
  const story = STORIES[s.story];
  const delivered = s.paidDepots.length - 1;
  const base = delivered * 200 + Math.max(0, s.cash) * 0.5 + s.condition * 3 + s.morale * 3;
  const speedBonus = s.outcome?.result === 'success' || isSuccess(s) ? Math.max(0, 30 - s.day) * 25 : 0;
  return Math.round((base + speedBonus) * story.scoreMult);
}

function endRun(s: RunState, result: 'success' | 'failed', cause: FailCause | null) {
  s.phase = 'ended';
  s.pendingEvent = null;
  s.crisis = null;
  s.outcome = { result, cause, score: 0, day: s.day };
  s.outcome.score = computeScore(s);
  note(s, result === 'success' ? 'The line is complete!' : `The run ends: ${causeText(cause)}`);
}

export function causeText(c: FailCause | null): string {
  switch (c) {
    case 'stranded': return 'out of fuel with no money for a rescue.';
    case 'breakdown': return 'the engine broke down with no spare parts.';
    case 'mutiny': return 'the crew walked off the job.';
    case 'deadline': return 'the delivery deadline passed.';
    case 'abandoned': return 'the run was abandoned.';
    default: return '';
  }
}

function checkFailure(s: RunState): boolean {
  const cause = failureCause(s);
  if (cause) {
    endRun(s, 'failed', cause);
    return true;
  }
  return false;
}

// ---------------------------------------------------------------- depot actions

export type BuyItem = 'fuel' | 'water' | 'supplies' | 'spares' | 'sand';

export function unitPrice(s: RunState, item: BuyItem | 'repair'): number {
  const depot = DEPOTS[s.depotIndex]!;
  const mult = depot.prices[item];
  const extra = item === 'fuel' ? LOCOMOTIVES[s.loco].fuelPriceMult : 1;
  return Math.round(BASE_PRICES[item] * mult * extra * 100) / 100;
}

export function maxBuyable(s: RunState, item: BuyItem): number {
  const room = Math.floor(caps(s)[item] - s[item]);
  const afford = Math.floor(s.cash / unitPrice(s, item));
  return Math.max(0, Math.min(room, afford));
}

export function buy(s0: RunState, item: BuyItem, qty: number): RunState {
  if (s0.phase !== 'depot' || qty <= 0) return s0;
  const n = Math.min(Math.floor(qty), maxBuyable(s0, item));
  if (n <= 0) return s0;
  const s = clone(s0);
  s.cash = round1(s.cash - n * unitPrice(s, item));
  s[item] = s[item] + n;
  return s;
}

/** Condition points restored per repair purchase "point" of cash. */
export function repairQuote(s: RunState, points: number): { points: number; cost: number } {
  const driver = DRIVERS[s.driver];
  const missing = 100 - s.condition;
  const pts = Math.max(0, Math.min(points, missing));
  const perPoint = unitPrice(s, 'repair') / driver.repairMult;
  const affordable = Math.floor(s.cash / perPoint);
  let p = Math.min(pts, affordable);
  while (p > 0 && Math.round(p * perPoint) > s.cash) p -= 1;
  return { points: p, cost: Math.round(p * perPoint) };
}

export function repair(s0: RunState, points: number): RunState {
  if (s0.phase !== 'depot') return s0;
  const q = repairQuote(s0, points);
  if (q.points <= 0) return s0;
  const s = clone(s0);
  s.cash -= q.cost;
  s.condition = Math.min(100, s.condition + q.points);
  return s;
}

/** Rest a day at the depot: morale up, supplies used. */
export function rest(s0: RunState): RunState {
  if (s0.phase !== 'depot') return s0;
  const s = clone(s0);
  applyEffects(s, { days: 1, morale: 15 });
  note(s, `The crew rests a day at ${DEPOTS[s.depotIndex]!.name}.`);
  checkFailure(s);
  return s;
}

/** Use a spare part on the road to restore condition. */
export function fieldRepair(s0: RunState): RunState {
  if (s0.phase !== 'travel' || s0.spares <= 0 || s0.condition >= 100) return s0;
  const s = clone(s0);
  const gain = Math.round(18 * DRIVERS[s.driver].repairMult);
  s.spares -= 1;
  s.condition = Math.min(100, s.condition + gain);
  applyEffects(s, { days: 0.3 });
  note(s, `Field repair: +${gain} condition.`);
  return s;
}

export function setPace(s0: RunState, pace: PaceId): RunState {
  if (s0.phase === 'ended' || s0.pace === pace) return s0;
  return { ...clone(s0), pace };
}

export function depart(s0: RunState): RunState {
  if (s0.phase !== 'depot' || s0.depotIndex >= LEGS.length) return s0;
  const s = clone(s0);
  s.phase = 'travel';
  s.legMiles = 0;
  note(s, `Departed ${DEPOTS[s.depotIndex]!.name} bound for ${DEPOTS[s.depotIndex + 1]!.name}.`);
  return s;
}

export function abandon(s0: RunState): RunState {
  if (s0.phase === 'ended') return s0;
  const s = clone(s0);
  endRun(s, 'failed', 'abandoned');
  return s;
}

// ---------------------------------------------------------------- travel

function eventWeight(s: RunState, ev: GameEvent): number {
  if (ev.requiresLoco && !ev.requiresLoco.includes(s.loco)) return 0;
  if (ev.stories && !ev.stories.includes(s.story)) return 0;
  const mult = STORIES[s.story].eventWeights[ev.id] ?? 1;
  return ev.weight * mult;
}

function rollRandomEvent(s: RunState): string | null {
  if (nextFloat(s.rng) >= PACES[s.pace].eventChance) return null;
  const weights = RANDOM_EVENT_IDS.map((id) => eventWeight(s, EVENTS[id]!));
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return null;
  let r = nextFloat(s.rng) * total;
  for (let i = 0; i < RANDOM_EVENT_IDS.length; i++) {
    r -= weights[i]!;
    if (r < 0) return RANDOM_EVENT_IDS[i]!;
  }
  return RANDOM_EVENT_IDS[RANDOM_EVENT_IDS.length - 1]!;
}

function openEvent(s: RunState, eventId: string) {
  s.phase = 'event';
  s.pendingEvent = { instanceId: s.nextInstanceId++, eventId };
}

/** Handles running dry mid-leg: pay for a rescue fuel drop or fail. */
function handleEmpty(s: RunState) {
  if (s.fuel > 0) return;
  const cost = rescueCost(s);
  if (s.cash >= cost) {
    s.cash -= cost;
    s.fuel = 15;
    applyEffects(s, { days: 2, morale: -10 });
    note(s, `Out of fuel! A rescue crew brings 15 units for $${cost}. Two days lost.`);
  }
}

function handleBroken(s: RunState) {
  if (s.condition > 0) return;
  if (s.spares > 0) {
    s.spares -= 1;
    s.condition = Math.round(15 * DRIVERS[s.driver].repairMult);
    applyEffects(s, { days: 1, morale: -8 });
    note(s, 'Breakdown! A spare part gets the engine limping again. A day lost.');
  }
}

/**
 * Advance one day of travel. May stop early at a scripted beat, a random event,
 * a depot arrival, or the end of the run.
 */
export function travelTick(s0: RunState): RunState {
  if (s0.phase !== 'travel') return s0;
  const s = clone(s0);
  const leg = currentLeg(s)!;
  const rates = dailyRates(s);
  const start = s.legMiles;
  let end = Math.min(leg.miles, start + rates.miles);

  // Fuel limits how far we can go today.
  const need = rates.miles > 0 ? (rates.fuel * (end - start)) / rates.miles : 0;
  if (need > 0 && s.fuel < need) {
    end = start + (end - start) * (s.fuel / need);
  }
  // Scripted beats inside today's stretch stop the train at that mile.
  const beat = leg.scripted.find((b) => !s.fired.includes(`${leg.id}:${b.id}`) && b.at * leg.miles > start && b.at * leg.miles <= end);
  if (beat) end = beat.at * leg.miles;

  const frac = rates.miles > 0 ? (end - start) / rates.miles : 1;
  s.legMiles = round1(end);
  s.day = round1(s.day + Math.max(frac, 0.1));
  s.fuel = Math.max(0, round1(s.fuel - rates.fuel * frac));
  s.water = Math.max(0, round1(s.water - rates.water * frac));
  // Steam with no water scorches the boiler.
  const dryBoiler = LOCOMOTIVES[s.loco].waterPerDay > 0 && s.water <= 0;
  s.condition = Math.max(0, round1(s.condition - rates.wear * frac - (dryBoiler ? 12 * frac : 0)));
  s.supplies = Math.max(0, round1(s.supplies - rates.supplies * frac));
  s.morale = Math.min(100, Math.max(0, round1(s.morale + rates.morale * frac)));
  if (dryBoiler) note(s, 'The boiler is running dry. Serious damage!');

  handleBroken(s);
  handleEmpty(s);
  if (checkFailure(s)) return s;

  if (beat) {
    s.fired.push(`${leg.id}:${beat.id}`);
    if (beat.kind === 'event') openEvent(s, beat.id);
    else {
      s.phase = 'crisis';
      s.crisis = beat.id;
    }
    return s;
  }

  if (s.legMiles >= leg.miles) {
    arrive(s);
    return s;
  }

  const ev = rollRandomEvent(s);
  if (ev) openEvent(s, ev);
  return s;
}

function arrive(s: RunState) {
  s.depotIndex += 1;
  s.legMiles = 0;
  s.phase = 'depot';
  const depot = DEPOTS[s.depotIndex]!;
  if (!s.paidDepots.includes(s.depotIndex)) {
    s.paidDepots.push(s.depotIndex);
    const pay = STORIES[s.story].deliveryPay;
    s.cash += pay;
    note(s, `Arrived at ${depot.name}. Delivery paid: $${pay}.`);
  } else {
    note(s, `Arrived at ${depot.name}.`);
  }
  if (s.depotIndex === DEPOTS.length - 1) endRun(s, 'success', null);
  else checkFailure(s);
}

// ---------------------------------------------------------------- events

export function choiceAvailable(s: RunState, c: Choice): boolean {
  return (c.requires ?? []).every((r) => s[r.resource] >= r.min);
}

export function resolveEvent(s0: RunState, instanceId: number, choiceId: string): RunState {
  const pend = s0.pendingEvent;
  if (s0.phase !== 'event' || !pend || pend.instanceId !== instanceId) return s0; // stale or duplicate
  if (s0.eventLog.some((e) => e.instanceId === instanceId)) return s0;
  const ev = EVENTS[pend.eventId];
  const choice = ev?.choices.find((c) => c.id === choiceId);
  if (!ev || !choice || !choiceAvailable(s0, choice)) return s0;
  const s = clone(s0);
  const weights = choice.outcomes.map((o, i) => (i === 0 ? o.weight * (choice.firstOutcomeByLoco?.[s.loco] ?? 1) : o.weight));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = nextFloat(s.rng) * total;
  let idx = 0;
  for (; idx < weights.length - 1; idx++) {
    r -= weights[idx]!;
    if (r < 0) break;
  }
  const outcome = choice.outcomes[idx]!;
  applyEffects(s, outcome.effects);
  s.eventLog.push({ instanceId, eventId: ev.id, choiceId, text: outcome.text, effects: outcome.effects, day: s.day });
  if (s.eventLog.length > 60) s.eventLog.splice(0, s.eventLog.length - 60);
  note(s, `${ev.title}: ${outcome.text}`);
  s.pendingEvent = null;
  s.phase = 'travel';
  if (s.condition <= 0) handleBroken(s);
  checkFailure(s);
  return s;
}

export function lastEventResult(s: RunState): EventLogEntry | null {
  return s.eventLog[s.eventLog.length - 1] ?? null;
}

// ---------------------------------------------------------------- crises

export interface ClimbResult {
  slips: number;
  slipTime: number;
  sandUsed: number;
  summit: boolean;
}

export type CrisisChoice = { kind: 'climb'; result: ClimbResult } | { kind: 'double' } | { kind: 'helper' };

export const HELPER_COST = 120;
export const DOUBLE_DAYS = 1.5;
export const DOUBLE_FUEL = 10;

/**
 * Applies the outcome of the grade crisis exactly once. A stalled climb keeps
 * the crisis open so the player can try again or pick another option.
 */
export function resolveCrisis(s0: RunState, choice: CrisisChoice): RunState {
  if (s0.phase !== 'crisis' || !s0.crisis) return s0;
  const s = clone(s0);
  const label = 'Switchback grade';
  switch (choice.kind) {
    case 'climb': {
      const r = choice.result;
      s.sand -= Math.min(Math.max(0, Math.floor(r.sandUsed)), s.sand);
      const wear = Math.round(Math.max(0, r.slipTime) * 4 + Math.max(0, r.slips) * 2);
      if (r.summit) {
        applyEffects(s, { condition: -wear, morale: r.slips === 0 ? 10 : 4, fuel: -4 });
        note(s, `${label}: you crest the summit${r.slips ? ` after ${r.slips} slip${r.slips > 1 ? 's' : ''}` : ' without a single slip'}!`);
        s.crisis = null;
        s.phase = 'travel';
      } else {
        applyEffects(s, { condition: -(wear + 6), morale: -6, fuel: -4, days: 0.3 });
        note(s, `${label}: the train stalls and rolls back to the foot of the hill.`);
      }
      break;
    }
    case 'double':
      applyEffects(s, { days: DOUBLE_DAYS, fuel: -DOUBLE_FUEL, morale: -2 });
      note(s, `${label}: you split the train and take it up in two trips.`);
      s.crisis = null;
      s.phase = 'travel';
      break;
    case 'helper':
      if (s.cash < HELPER_COST) return s0;
      applyEffects(s, { cash: -HELPER_COST, days: 0.3 });
      note(s, `${label}: a helper engine shoves you over the top for $${HELPER_COST}.`);
      s.crisis = null;
      s.phase = 'travel';
      break;
  }
  if (s.condition <= 0) handleBroken(s);
  checkFailure(s);
  return s;
}
