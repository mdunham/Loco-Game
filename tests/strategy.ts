/**
 * A parameterised player-bot for The Line campaign. Used by the economy
 * simulator (tests/economy.sim.test.ts) to measure completion rates, money
 * and time across stories, locomotives, drivers and play styles.
 *
 * The bot only uses the public sim API (the same calls the UI makes) and
 * always respects choiceAvailable, so whatever it does a player could do.
 */
import { DRIVERS } from '../src/content/drivers';
import { EVENTS, type Choice, type Effects } from '../src/content/events';
import { LOCOMOTIVES } from '../src/content/locomotives';
import { PACES, PACE_ORDER } from '../src/content/pace';
import { CREW_SIZE, DEPOTS, LEGS, SPARES_CAP, SUPPLIES_PER_PERSON_DAY } from '../src/content/route';
import { STORIES } from '../src/content/stories';
import type { DriverId, LocoId, PaceId, StoryId } from '../src/content/types';
import { autoDrive, climbResult } from '../src/sim/grade';
import { createRng, nextFloat, type RngState } from '../src/sim/rng';
import {
  buy, caps, choiceAvailable, depart, failureCause, fieldRepair, HELPER_COST, newRun, repair,
  resolveCrisis, resolveEvent, rest, setPace, travelTick, unitPrice, type FailCause, type RunState,
} from '../src/sim/run';

export type StrategyId = 'cautious' | 'balanced' | 'reckless' | 'greedy';
export const STRATEGIES: StrategyId[] = ['cautious', 'balanced', 'reckless', 'greedy'];

export interface PlayResult {
  result: 'success' | 'failed' | 'timeout';
  cause: FailCause | null;
  day: number;
  cash: number;
  score: number;
  condition: number;
  morale: number;
  eventsSeen: number;
  /** How the Switchback grade was finally handled. */
  crisis: 'climb' | 'double' | 'helper' | null;
  climbAttempts: number;
  rescues: number;
  rests: number;
  /** Miles-weighted progress through the five legs when the run ended (0..5). */
  legsDone: number;
}

export interface StrategyProfile {
  pace: PaceId;
  /** Fuel/water/supplies safety multiplier on the leg estimate. */
  margin: number;
  /** After essentials, top fuel/water/supplies up to the caps while keeping this much cash (null = never). */
  fillKeep: number | null;
  /** Flat extra fuel units on top of the estimate. */
  fuelPad: number;
  spares: number;
  /** Repair to this condition at a depot... */
  repairTo: number;
  /** ...but only if condition is below this. */
  repairBelow: number;
  /** Field repair on the road below this condition (if a spare is in hand). */
  fieldRepairBelow: number;
  /** Rest a day at a depot when morale is below this. */
  restBelow: number;
  /** Grade crisis: autoDrive skill, or null to always double the hill. */
  climbSkill: number | null;
  climbRetries: number;
  /** Sand to carry into the grade. */
  sand: number;
  useHelper: boolean;
  /** Risk attitude for events: >0 weighs worst outcome, <0 weighs best outcome. */
  risk: number;
  /** Dollar value of one lost day. */
  dayValue: number;
  /** Multiplier on cash in event utility. */
  cashWeight: number;
  /**
   * Chance of an "imperfect read" on an event: a human does not know the odds,
   * so sometimes picks any available option instead of the best one.
   */
  mistakeRate: number;
}

export const PROFILES: Readonly<Record<StrategyId, Readonly<StrategyProfile>>> = {
  cautious: {
    pace: 'easy', margin: 1.5, fillKeep: 250, fuelPad: 4, spares: 2, repairTo: 90, repairBelow: 90, fieldRepairBelow: 45,
    restBelow: 50, climbSkill: null, climbRetries: 0, sand: 2, useHelper: false, risk: 0.6, dayValue: 25, cashWeight: 1, mistakeRate: 0.05,
  },
  balanced: {
    pace: 'steady', margin: 1.3, fillKeep: null, fuelPad: 6, spares: 1, repairTo: 80, repairBelow: 65, fieldRepairBelow: 30,
    restBelow: 35, climbSkill: 0.92, climbRetries: 0, sand: 3, useHelper: false, risk: 0.15, dayValue: 45, cashWeight: 1, mistakeRate: 0.2,
  },
  reckless: {
    pace: 'hard', margin: 1.1, fillKeep: null, fuelPad: 3, spares: 0, repairTo: 55, repairBelow: 35, fieldRepairBelow: 12,
    restBelow: 18, climbSkill: 0.8, climbRetries: 1, sand: 2, useHelper: true, risk: -0.5, dayValue: 70, cashWeight: 0.8, mistakeRate: 0.35,
  },
  greedy: {
    pace: 'steady', margin: 1.1, fillKeep: null, fuelPad: 2, spares: 1, repairTo: 65, repairBelow: 45, fieldRepairBelow: 25,
    restBelow: 30, climbSkill: 0.92, climbRetries: 1, sand: 2, useHelper: false, risk: 0.2, dayValue: 30, cashWeight: 2.2, mistakeRate: 0.15,
  },
};

const MAX_STEPS = 3000;
/** Grade-crisis seed for the k-th attempt of a run (patch layout differs per attempt). */
export const gradeSeed = (runSeed: number, attempt: number) => (runSeed + attempt * 0x9e37) >>> 0;

// ---------------------------------------------------------------- estimates

function milesPerDay(s: RunState, pace: PaceId, condition: number): number {
  const condFactor = 0.55 + 0.45 * (condition / 100);
  return LOCOMOTIVES[s.loco].milesPerDay * PACES[pace].speed * condFactor;
}

function fuelPerDay(s: RunState, pace: PaceId): number {
  return LOCOMOTIVES[s.loco].fuelPerDay * PACES[pace].fuel * DRIVERS[s.driver].fuelMult * STORIES[s.story].loadFactor;
}

function wearPerDay(s: RunState, pace: PaceId): number {
  return LOCOMOTIVES[s.loco].wearPerDay * PACES[pace].wear * DRIVERS[s.driver].wearMult * STORIES[s.story].loadFactor;
}

/** Estimated days of travel for a number of miles (with condition decaying on the way). */
function estDays(s: RunState, pace: PaceId, miles: number, condition = s.condition): number {
  const midCond = Math.max(20, condition - (wearPerDay(s, pace) * (miles / milesPerDay(s, pace, condition))) / 2 - 6);
  return miles / milesPerDay(s, pace, midCond);
}

function remainingMiles(s: RunState): number {
  let m = -s.legMiles;
  for (let i = s.depotIndex; i < LEGS.length; i++) m += LEGS[i]!.miles;
  return m;
}

/** Pick the pace for the next stretch; deadline stories escalate when behind. */
function choosePace(s: RunState, p: StrategyProfile): PaceId {
  const deadline = STORIES[s.story].deadlineDay;
  let pace = p.pace;
  if (s.morale < 22 && pace === 'hard' && deadline === null) pace = 'steady';
  if (deadline === null) return pace;
  const left = deadline - s.day - 0.6; // small buffer for event delays
  const miles = remainingMiles(s);
  const start = PACE_ORDER.indexOf(pace);
  for (let i = start; i < PACE_ORDER.length; i++) {
    const cand = PACE_ORDER[i]!;
    if (estDays(s, cand, miles) * 1.08 <= left) return cand;
  }
  return 'hard';
}

// ---------------------------------------------------------------- depot

function buyUpTo(s: RunState, item: 'fuel' | 'water' | 'supplies' | 'spares' | 'sand', target: number): RunState {
  const want = Math.ceil(Math.min(target, caps(s)[item]) - s[item]);
  return want > 0 ? buy(s, item, want) : s;
}

function atDepot(s0: RunState, p: StrategyProfile, stats: { rests: number }): RunState {
  let s = s0;
  const legIndex = s.depotIndex;
  const leg = LEGS[legIndex]!;
  const first = legIndex === 0;

  // Rest first (it eats supplies, which we then top up).
  let restGuard = 0;
  while (s.morale < p.restBelow && restGuard++ < 3 && s.phase === 'depot') {
    const deadline = STORIES[s.story].deadlineDay;
    if (deadline !== null && estDays(s, 'hard', remainingMiles(s)) + s.day + 1.5 > deadline) break;
    s = rest(s);
    stats.rests++;
  }
  if (s.phase !== 'depot') return s;

  const pace = choosePace(s, p);
  s = setPace(s, pace);
  const repairTarget = s.condition < p.repairBelow ? p.repairTo : s.condition;
  const days = estDays(s, pace, leg.miles, repairTarget);
  const expectedEvents = days * PACES[pace].eventChance + (first ? 1 : 0);
  const crisisFuel = first ? (p.climbSkill === null ? 10 : 8) : 0;
  const crisisDays = first ? (p.climbSkill === null ? 1.5 : 0.5) : 0;
  const fuelNeed = (days + crisisDays) * fuelPerDay(s, pace) + crisisFuel + expectedEvents * 2 + p.fuelPad;
  const waterNeed = days * LOCOMOTIVES[s.loco].waterPerDay * PACES[pace].fuel + expectedEvents;
  const suppliesNeed = (days + crisisDays + expectedEvents * 0.6) * CREW_SIZE * SUPPLIES_PER_PERSON_DAY + 3;
  const target = (need: number) => need * p.margin;

  // Priorities: fuel, water, supplies, then repairs/spares/sand.
  s = buyUpTo(s, 'fuel', target(fuelNeed));
  if (LOCOMOTIVES[s.loco].waterCap > 0) s = buyUpTo(s, 'water', target(waterNeed) + 4);
  s = buyUpTo(s, 'supplies', target(suppliesNeed));
  if (s.condition < p.repairBelow) s = repair(s, Math.round(p.repairTo - s.condition));
  s = buyUpTo(s, 'spares', Math.min(SPARES_CAP, p.spares));
  if (first && p.climbSkill !== null) s = buyUpTo(s, 'sand', p.sand);

  // Cautious players top everything up, but never below a cash reserve.
  if (p.fillKeep !== null) {
    for (const item of ['fuel', 'water', 'supplies'] as const) {
      if (caps(s)[item] <= 0) continue;
      const spare = Math.max(0, s.cash - p.fillKeep);
      s = buy(s, item, Math.floor(spare / unitPrice(s, item)));
    }
  }
  // Insurance: if cash is comfortable, make sure the next leg is properly covered.
  if (s.cash > 300) s = buyUpTo(s, 'fuel', fuelNeed * 1.15 + 4);
  return s;
}

// ---------------------------------------------------------------- events

function effectValue(s: RunState, e: Effects, p: StrategyProfile): number {
  const loco = LOCOMOTIVES[s.loco];
  const deadline = STORIES[s.story].deadlineDay;
  const dayValue = deadline !== null ? Math.max(p.dayValue, 160) : p.dayValue;
  const condW = s.condition < 35 ? 14 : 7;
  const moraleW = s.morale < 35 ? 12 : s.morale < 55 ? 6 : 3;
  const suppliesW = s.supplies < 10 ? 10 : 3;
  const fuelW = 5 * loco.fuelPriceMult * (s.fuel < 15 ? 3 : 1);
  let v = 0;
  v += (e.cash ?? 0) * p.cashWeight;
  v -= (e.days ?? 0) * (dayValue + CREW_SIZE * 3);
  v += (e.fuel ?? 0) * fuelW;
  v += (e.water ?? 0) * (loco.waterCap > 0 ? 1.5 : 0);
  v += (e.supplies ?? 0) * suppliesW;
  v += (e.spares ?? 0) * 45;
  v += (e.sand ?? 0) * 10;
  v += (e.condition ?? 0) * condW;
  v += (e.morale ?? 0) * moraleW;
  // Lethal outcomes.
  if (s.condition + (e.condition ?? 0) <= 0 && s.spares + (e.spares ?? 0) <= 0) v -= 5000;
  if (s.morale + (e.morale ?? 0) <= 0) v -= 5000;
  if (s.cash + (e.cash ?? 0) < 0) v -= 300;
  return v;
}

function choiceValue(s: RunState, c: Choice, p: StrategyProfile): number {
  const weights = c.outcomes.map((o, i) => (i === 0 ? o.weight * (c.firstOutcomeByLoco?.[s.loco] ?? 1) : o.weight));
  const total = weights.reduce((a, b) => a + b, 0);
  const vals = c.outcomes.map((o) => effectValue(s, o.effects, p));
  const mean = vals.reduce((a, v, i) => a + v * weights[i]!, 0) / total;
  const extreme = p.risk >= 0 ? Math.min(...vals) : Math.max(...vals);
  const r = Math.abs(p.risk);
  return mean * (1 - r) + extreme * r;
}

function pickChoice(s: RunState, p: StrategyProfile, botRng: RngState): string {
  const ev = EVENTS[s.pendingEvent!.eventId]!;
  if (nextFloat(botRng) < p.mistakeRate) {
    const open = ev.choices.filter((c) => choiceAvailable(s, c));
    if (open.length > 0) return open[Math.floor(nextFloat(botRng) * open.length)]!.id;
  }
  let best: Choice | null = null;
  let bestV = -Infinity;
  for (const c of ev.choices) {
    if (!choiceAvailable(s, c)) continue;
    const v = choiceValue(s, c, p);
    if (v > bestV) {
      bestV = v;
      best = c;
    }
  }
  return (best ?? ev.choices[ev.choices.length - 1]!).id;
}

// ---------------------------------------------------------------- crisis

function handleCrisis(s0: RunState, p: StrategyProfile, stats: { attempts: number; crisis: PlayResult['crisis'] }): RunState {
  let s = s0;
  if (p.climbSkill !== null && stats.attempts <= p.climbRetries && s.condition > 25) {
    const g = autoDrive(gradeSeed(s.seed, stats.attempts), s.sand, s.loco, s.driver, p.climbSkill);
    stats.attempts++;
    s = resolveCrisis(s, { kind: 'climb', result: climbResult(g) });
    if (s.phase !== 'crisis') stats.crisis = 'climb';
    return s;
  }
  if (p.useHelper && s.cash >= HELPER_COST + 150) {
    stats.crisis = 'helper';
    return resolveCrisis(s, { kind: 'helper' });
  }
  stats.crisis = 'double';
  return resolveCrisis(s, { kind: 'double' });
}

// ---------------------------------------------------------------- main loop

/**
 * Plays one complete run. `tweak` overrides parts of the strategy profile
 * (used by the simulator for pace and skill experiments).
 */
export function playRun(
  seed: number, story: StoryId, loco: LocoId, driver: DriverId, strategy: StrategyId, tweak: Partial<StrategyProfile> = {},
): PlayResult {
  const p: StrategyProfile = { ...PROFILES[strategy], ...tweak };
  let s = newRun({ story, loco, driver, seed, runId: `sim-${seed}`, now: new Date(0) });
  const stats = { attempts: 0, crisis: null as PlayResult['crisis'], rests: 0 };
  let events = 0;
  let rescues = 0;
  // The bot's own dice (kept apart from the run's rng so the sim stays the sim).
  const botRng = createRng((seed ^ 0x5eed_b07) >>> 0);

  for (let step = 0; step < MAX_STEPS && s.phase !== 'ended'; step++) {
    switch (s.phase) {
      case 'depot':
        s = atDepot(s, p, stats);
        if (s.phase === 'depot') s = depart(s);
        break;
      case 'travel': {
        if (s.condition < p.fieldRepairBelow && s.spares > 0) s = fieldRepair(s);
        const pace = choosePace(s, p);
        s = setPace(s, pace);
        const prev = s;
        s = travelTick(s);
        // A rescue drop refills exactly 15 fuel and is noted in the journal's tail.
        if (s.fuel === 15 && s.cash < prev.cash && s.journal.slice(-2).some((j) => j.includes('rescue crew'))) rescues++;
        break;
      }
      case 'event':
        s = resolveEvent(s, s.pendingEvent!.instanceId, pickChoice(s, p, botRng));
        events++;
        break;
      case 'crisis':
        s = handleCrisis(s, p, stats);
        break;
    }
  }

  const legsDone = s.depotIndex + (LEGS[s.depotIndex] ? s.legMiles / LEGS[s.depotIndex]!.miles : 0);
  return {
    result: s.outcome ? s.outcome.result : 'timeout',
    cause: s.outcome ? s.outcome.cause : failureCause(s),
    day: s.day,
    cash: s.cash,
    score: s.outcome?.score ?? 0,
    condition: s.condition,
    morale: s.morale,
    eventsSeen: events,
    crisis: stats.crisis,
    climbAttempts: stats.attempts,
    rescues,
    rests: stats.rests,
    legsDone: Math.min(DEPOTS.length - 1, legsDone),
  };
}
