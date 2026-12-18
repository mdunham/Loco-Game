import { describe, expect, it } from 'vitest';
import { DRIVER_ORDER } from '../src/content/drivers';
import { EVENTS, type Effects } from '../src/content/events';
import { LOCOMOTIVES, LOCO_ORDER } from '../src/content/locomotives';
import { BASE_PRICES, CREW_SIZE, DEPOTS, LEGS, SAND_CAP, SUPPLIES_PER_PERSON_DAY } from '../src/content/route';
import { STORIES, STORY_ORDER } from '../src/content/stories';
import { PACES } from '../src/content/pace';
import {
  abandon,
  buy,
  choiceAvailable,
  dailyRates,
  depart,
  DOUBLE_DAYS,
  DOUBLE_FUEL,
  failureCause,
  fieldRepair,
  HELPER_COST,
  isSuccess,
  maxBuyable,
  repair,
  repairQuote,
  rescueCost,
  resolveCrisis,
  resolveEvent,
  rest,
  RUN_SCHEMA_VERSION,
  setPace,
  travelTick,
  unitPrice,
  type RunState,
} from '../src/sim/run';
import { validateRun } from '../src/save/schemas';
import { deepFreeze, FIXED_NOW, json, makeRun, playRun, travelling } from './helpers';

const LEG1 = LEGS[0]!;
const CATTLE_MILE = 0.3 * LEG1.miles; // 51
const CRISIS_MILE = Math.round(0.88 * LEG1.miles * 10) / 10; // 149.6

/** Ticks / resolves first-available events until predicate holds (or the run ends). */
function advanceUntil(s0: RunState, done: (s: RunState) => boolean, max = 500): RunState {
  let s = s0;
  for (let i = 0; i < max && !done(s) && s.phase !== 'ended'; i++) {
    if (s.phase === 'event') s = resolveEvent(s, s.pendingEvent!.instanceId, firstChoice(s));
    else if (s.phase === 'travel') s = travelTick(s);
    else break;
  }
  return s;
}

function firstChoice(s: RunState): string {
  const ev = EVENTS[s.pendingEvent!.eventId]!;
  return ev.choices.find((c) => choiceAvailable(s, c))!.id;
}

/** Effects of a single-outcome choice, read from content so balance tuning does not break tests. */
function singleOutcome(eventId: string, choiceId: string): Effects {
  const c = EVENTS[eventId]!.choices.find((x) => x.id === choiceId)!;
  expect(c.outcomes).toHaveLength(1);
  return c.outcomes[0]!.effects;
}

function requirement(eventId: string, choiceId: string, resource: string): number {
  const c = EVENTS[eventId]!.choices.find((x) => x.id === choiceId)!;
  const r = c.requires?.find((x) => x.resource === resource);
  expect(r).toBeDefined();
  return r!.min;
}

function crisisState(over: Partial<RunState> = {}): RunState {
  return { ...makeRun(), phase: 'crisis', crisis: 'switchback-grade', legMiles: CRISIS_MILE, fired: ['leg-1:cattle', 'leg-1:switchback-grade'], ...over };
}

function eventState(eventId: string, over: Partial<RunState> = {}): RunState {
  return { ...travelling(makeRun(), 1, 50), phase: 'event', pendingEvent: { instanceId: 7, eventId }, nextInstanceId: 8, ...over };
}

// ---------------------------------------------------------------- newRun

describe('newRun', () => {
  it('starting values for every story/loco/driver: cash = startCash - lease', () => {
    for (const story of STORY_ORDER) {
      for (const loco of LOCO_ORDER) {
        for (const driver of DRIVER_ORDER) {
          const s = makeRun({ story, loco, driver, seed: 99 });
          const L = LOCOMOTIVES[loco];
          expect(s.cash).toBe(STORIES[story].startCash - L.lease);
          expect(s.fuel).toBe(Math.round(L.fuelCap * 0.5));
          expect(s.water).toBe(Math.round(L.waterCap * 0.5));
          expect(s).toMatchObject({
            schemaVersion: RUN_SCHEMA_VERSION, story, loco, driver, pace: 'steady', phase: 'depot',
            depotIndex: 0, legMiles: 0, day: 0, supplies: 24, spares: 1, sand: 2, condition: 100, morale: 75,
            pendingEvent: null, crisis: null, outcome: null, nextInstanceId: 1,
          });
          expect(s.paidDepots).toEqual([0]);
          expect(s.fired).toEqual([]);
          expect(s.eventLog).toEqual([]);
          expect(s.createdAt).toBe(FIXED_NOW.toISOString());
          expect(validateRun(s)).toEqual([]);
        }
      }
    }
  });

  it('spot values match startCash - lease', () => {
    expect(makeRun({ story: 'frontier', loco: 'kettle' }).cash).toBe(STORIES.frontier.startCash - LOCOMOTIVES.kettle.lease);
    expect(makeRun({ story: 'midnight', loco: 'bullet' }).cash).toBe(STORIES.midnight.startCash - LOCOMOTIVES.bullet.lease);
    expect(makeRun({ story: 'silver', loco: 'road' }).cash).toBe(STORIES.silver.startCash - LOCOMOTIVES.road.lease);
  });

  it('seed and rng are normalized to uint32', () => {
    const s = makeRun({ seed: -1 });
    expect(s.seed).toBe(4294967295);
    expect(s.rng.s).toBe(4294967295);
  });
});

// ---------------------------------------------------------------- depart / travel

describe('depart and travelTick', () => {
  it('depart moves depot -> travel; ignored when not at a depot', () => {
    const s = depart(makeRun());
    expect(s.phase).toBe('travel');
    expect(s.legMiles).toBe(0);
    expect(depart(s)).toBe(s);
    const ended = abandon(makeRun());
    expect(depart(ended)).toBe(ended);
  });

  it('depart is refused at the final depot', () => {
    const s: RunState = { ...makeRun(), depotIndex: DEPOTS.length - 1 };
    expect(depart(s)).toBe(s);
  });

  it('travelTick is a no-op outside travel', () => {
    const s = makeRun();
    expect(travelTick(s)).toBe(s);
  });

  it('a full day on a leg without beats consumes fuel/water/supplies/condition and advances a day', () => {
    const s0 = travelling(makeRun(), 1, 0);
    const r = dailyRates(s0);
    const s = travelTick(s0);
    expect(s.legMiles).toBeCloseTo(r.miles, 5);
    expect(s.day).toBe(1);
    expect(s.fuel).toBeCloseTo(45 - r.fuel, 1); // 45 - 7.92
    expect(s.water).toBeCloseTo(45 - r.water, 1);
    expect(s.condition).toBeCloseTo(100 - r.wear, 1);
    expect(s.supplies).toBeCloseTo(24 - 3, 5);
    expect(s.morale).toBeCloseTo(75 + PACES.steady.moralePerDay, 5);
  });

  it('pace changes rates (hard is faster, burns more, lowers morale)', () => {
    const steady = travelling(makeRun(), 1, 0);
    const hard = setPace(steady, 'hard');
    expect(hard.pace).toBe('hard');
    expect(setPace(hard, 'hard')).toBe(hard);
    const a = dailyRates(steady);
    const b = dailyRates(hard);
    expect(b.miles).toBeGreaterThan(a.miles);
    expect(b.fuel).toBeGreaterThan(a.fuel);
    expect(b.morale).toBeLessThan(a.morale);
  });

  it('does not mutate its input', () => {
    const s0 = deepFreeze(depart(makeRun()));
    const before = json(s0);
    travelTick(s0);
    expect(json(s0)).toBe(before);
  });

  it('a dry boiler (steam, water 0) scorches condition', () => {
    const wet = travelTick(travelling(makeRun(), 1, 0));
    const dry = travelTick(travelling(makeRun(), 1, 0, { water: 0 }));
    expect(dry.condition).toBeLessThan(wet.condition - 10);
    // diesel has no water and suffers no scorch
    const road = travelTick(travelling(makeRun({ loco: 'road' }), 1, 0));
    expect(road.condition).toBeCloseTo(100 - dailyRates(travelling(makeRun({ loco: 'road' }), 1, 0)).wear, 1);
  });

  it('running out of supplies hurts morale', () => {
    const r = dailyRates(travelling(makeRun(), 1, 0, { supplies: 0 }));
    expect(r.morale).toBeCloseTo(PACES.steady.moralePerDay - 15, 5);
  });
});

// ---------------------------------------------------------------- scripted beats

describe('scripted cattle event (leg 1 at 30%)', () => {
  for (const loco of LOCO_ORDER) {
    it(`fires on the first tick for ${loco}, stopping exactly at mile ${CATTLE_MILE}`, () => {
      const s = travelTick(depart(makeRun({ loco })));
      expect(s.phase).toBe('event');
      expect(s.pendingEvent).toEqual({ instanceId: 1, eventId: 'cattle' });
      expect(s.legMiles).toBe(CATTLE_MILE);
      expect(s.fired).toEqual(['leg-1:cattle']);
      expect(s.nextInstanceId).toBe(2);
      expect(s.day).toBeCloseTo(Math.max(CATTLE_MILE / dailyRates(s).miles, 0.1), 1);
    });
  }

  it('fires exactly once, even when re-ticking or rewinding the mile counter', () => {
    const opened = travelTick(depart(makeRun()));
    // re-ticking while the event is open does nothing
    expect(travelTick(opened)).toBe(opened);
    expect(travelTick(travelTick(opened))).toBe(opened);
    const resolved = resolveEvent(opened, 1, 'horn');
    expect(resolved.phase).toBe('travel');
    // rewind to before the beat: it must not fire again
    const rewound: RunState = { ...resolved, legMiles: 10 };
    let s = rewound;
    for (let i = 0; i < 3 && s.phase === 'travel'; i++) s = travelTick(s);
    const cattleOpens = s.eventLog.filter((e) => e.eventId === 'cattle').length + (s.pendingEvent?.eventId === 'cattle' ? 1 : 0);
    expect(cattleOpens).toBe(1);
    expect(s.fired.filter((f) => f === 'leg-1:cattle')).toHaveLength(1);
  });

  it('does not fire on other legs', () => {
    let s = travelling(makeRun(), 1, 0, { fired: [] });
    for (let i = 0; i < 2 && s.phase === 'travel'; i++) s = travelTick(s);
    expect(s.fired.some((f) => f.endsWith(':cattle'))).toBe(false);
  });
});

describe('scripted beats on legs 2-5', () => {
  for (const leg of LEGS.slice(1)) {
    it(`${leg.id} fires each beat exactly once, in order`, () => {
      let s = travelling(makeRun({ seed: 99 }), LEGS.indexOf(leg), 0, { fired: [], fuel: 100, supplies: 90, condition: 100, morale: 100, cash: 5000 });
      const seen: string[] = [];
      for (let i = 0; i < 200 && s.phase !== 'depot' && s.phase !== 'ended'; i++) {
        if (s.phase === 'event' && s.pendingEvent) {
          const ev = EVENTS[s.pendingEvent.eventId]!;
          if (leg.scripted.some((b) => b.id === ev.id)) seen.push(ev.id);
          const choice = ev.choices.find((c) => (c.requires ?? []).every((r) => s[r.resource] >= r.min))!;
          s = resolveEvent(s, s.pendingEvent.instanceId, choice.id);
        } else s = travelTick(s);
      }
      expect(seen).toEqual(leg.scripted.map((b) => b.id));
      for (const b of leg.scripted) expect(EVENTS[b.id]!.weight).toBe(0);
    });
  }
});

describe('grade crisis opens at 88% of leg 1', () => {
  for (const loco of LOCO_ORDER) {
    it(`opens at mile ${CRISIS_MILE} for ${loco}`, () => {
      const start = resolveEvent(travelTick(depart(makeRun({ loco, seed: 4242 }))), 1, 'horn');
      const s = advanceUntil(start, (x) => x.phase === 'crisis');
      expect(s.phase).toBe('crisis');
      expect(s.crisis).toBe('switchback-grade');
      expect(s.legMiles).toBe(CRISIS_MILE);
      expect(s.depotIndex).toBe(0);
      expect(s.fired).toContain('leg-1:switchback-grade');
      expect(travelTick(s)).toBe(s);
    });
  }
});

// ---------------------------------------------------------------- events

describe('resolveEvent', () => {
  it('applies the chosen outcome exactly once and returns to travel', () => {
    const opened = travelTick(depart(makeRun()));
    const fx = singleOutcome('cattle', 'wait');
    const s = resolveEvent(opened, 1, 'wait');
    expect(s.phase).toBe('travel');
    expect(s.pendingEvent).toBeNull();
    expect(s.day).toBeCloseTo(opened.day + (fx.days ?? 0), 5);
    expect(s.morale).toBeCloseTo(Math.min(100, opened.morale + (fx.morale ?? 0)), 5);
    // lost days also eat CREW_SIZE * SUPPLIES_PER_PERSON_DAY supplies per day
    expect(s.supplies).toBeCloseTo(Math.max(0, opened.supplies + (fx.supplies ?? 0) - (fx.days ?? 0) * CREW_SIZE * SUPPLIES_PER_PERSON_DAY), 5);
    expect(s.eventLog).toHaveLength(1);
    expect(s.eventLog[0]).toMatchObject({ instanceId: 1, eventId: 'cattle', choiceId: 'wait' });
    // duplicate submit of the same instance does nothing
    expect(resolveEvent(s, 1, 'wait')).toBe(s);
    expect(resolveEvent(s, 1, 'push')).toBe(s);
  });

  it('does not mutate its input', () => {
    const opened = deepFreeze(travelTick(depart(makeRun())));
    const before = json(opened);
    resolveEvent(opened, 1, 'push');
    expect(json(opened)).toBe(before);
  });

  it('rejects stale instance ids, unknown choices and wrong phases', () => {
    const opened = travelTick(depart(makeRun()));
    expect(resolveEvent(opened, 2, 'wait')).toBe(opened);
    expect(resolveEvent(opened, 0, 'wait')).toBe(opened);
    expect(resolveEvent(opened, 1, 'nope')).toBe(opened);
    const travel = depart(makeRun());
    expect(resolveEvent(travel, 1, 'wait')).toBe(travel);
  });

  it('rejects an instance already present in the event log (duplicate)', () => {
    const s = eventState('drifter', {
      eventLog: [{ instanceId: 7, eventId: 'drifter', choiceId: 'decline', text: 'x', effects: {}, day: 1 }],
    });
    expect(resolveEvent(s, 7, 'decline')).toBe(s);
  });

  it('respects `requires`', () => {
    const noSpares = eventState('washout', { spares: 0 });
    expect(resolveEvent(noSpares, 7, 'shore')).toBe(noSpares);
    const withSpares = eventState('washout', { spares: 1 });
    const r = resolveEvent(withSpares, 7, 'shore');
    const shore = singleOutcome('washout', 'shore');
    expect(r.spares).toBe(1 + (shore.spares ?? 0));
    expect(r.day).toBeCloseTo(withSpares.day + (shore.days ?? 0), 5);

    const payMin = requirement('bandits', 'pay', 'cash');
    const poor = eventState('bandits', { cash: payMin - 1 });
    expect(resolveEvent(poor, 7, 'pay')).toBe(poor);
    const rich = resolveEvent(eventState('bandits', { cash: payMin }), 7, 'pay');
    expect(rich.phase).toBe('travel');
    expect(rich.cash).toBe(payMin + (singleOutcome('bandits', 'pay').cash ?? 0));
  });

  it('effects clamp to caps and floors', () => {
    expect(singleOutcome('tower', 'pump').water).toBeGreaterThan(1);
    const s = resolveEvent(eventState('tower', { water: LOCOMOTIVES.kettle.waterCap - 1 }), 7, 'pump');
    expect(s.water).toBe(LOCOMOTIVES.kettle.waterCap);
    expect(singleOutcome('tools', 'leave').spares).toBeLessThan(0);
    const t = resolveEvent(eventState('tools', { spares: 0 }), 7, 'leave');
    expect(t.spares).toBe(0);
  });

  it('multi-outcome roll is deterministic for a given state (refresh cannot reroll)', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const opened = travelTick(depart(makeRun({ seed })));
      const reloaded = JSON.parse(JSON.stringify(opened)) as RunState;
      const a = resolveEvent(opened, 1, 'push');
      const b = resolveEvent(reloaded, 1, 'push');
      expect(json(b)).toBe(json(a));
    }
  });

  it('both outcomes of a 55/45 choice occur across seeds', () => {
    const texts = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const r = resolveEvent(travelTick(depart(makeRun({ seed }))), 1, 'push');
      texts.add(r.eventLog[0]!.text);
    }
    expect(texts.size).toBe(2);
  });

  it('an event that breaks the engine uses a spare or ends the run', () => {
    expect(singleOutcome('sickness', 'push').condition).toBeLessThanOrEqual(-3);
    const withSpare = resolveEvent(eventState('sickness', { condition: 3, spares: 1 }), 7, 'push');
    expect(withSpare.phase).toBe('travel');
    expect(withSpare.spares).toBe(0);
    expect(withSpare.condition).toBe(15);
    const noSpare = resolveEvent(eventState('sickness', { condition: 3, spares: 0 }), 7, 'push');
    expect(noSpare.phase).toBe('ended');
    expect(noSpare.outcome?.cause).toBe('breakdown');
  });
});

// ---------------------------------------------------------------- replay determinism

describe('replay determinism', () => {
  const combos: [string, Parameters<typeof makeRun>[0]][] = [
    ['frontier/kettle/patrick', { story: 'frontier', loco: 'kettle', driver: 'patrick' }],
    ['silver/road/matthew', { story: 'silver', loco: 'road', driver: 'matthew' }],
    ['homestead/bullet/patrick', { story: 'homestead', loco: 'bullet', driver: 'patrick' }],
    ['midnight/bullet/matthew', { story: 'midnight', loco: 'bullet', driver: 'matthew' }],
  ];
  for (const [name, opts] of combos) {
    it(`same seed + same choices => identical state (${name})`, () => {
      for (const seed of [1, 777, 31337]) {
        const a = playRun(makeRun({ ...opts, seed }));
        const b = playRun(makeRun({ ...opts, seed }));
        expect(a.state.phase).toBe('ended');
        expect(json(b.state)).toBe(json(a.state));
        expect(b.steps).toEqual(a.steps);
      }
    });

    it(`JSON round-trip after every step ("refresh") cannot change the outcome (${name})`, () => {
      for (const seed of [2, 888]) {
        const a = playRun(makeRun({ ...opts, seed }));
        const b = playRun(makeRun({ ...opts, seed }), { refreshEveryStep: true });
        expect(json(b.state)).toBe(json(a.state));
      }
    });
  }

  it('different seeds diverge', () => {
    const outs = new Set<string>();
    for (let seed = 1; seed <= 6; seed++) outs.add(json(playRun(makeRun({ seed })).state.eventLog));
    expect(outs.size).toBeGreaterThan(1);
  });

  it('every state reached during a full playthrough passes validateRun', () => {
    let s = makeRun({ seed: 5150 });
    for (let i = 0; i < 2000 && s.phase !== 'ended'; i++) {
      s = playRun(s, { maxSteps: 1 }).state;
      expect(validateRun(s)).toEqual([]);
    }
    expect(s.phase).toBe('ended');
  });
});

// ---------------------------------------------------------------- crisis

describe('resolveCrisis', () => {
  it('summit climb: consumes sand, applies wear/morale/fuel, returns to travel', () => {
    const s0 = crisisState();
    const s = resolveCrisis(s0, { kind: 'climb', result: { slips: 0, slipTime: 0, sandUsed: 1, summit: true } });
    expect(s.phase).toBe('travel');
    expect(s.crisis).toBeNull();
    expect(s.sand).toBe(1);
    expect(s.condition).toBe(100);
    expect(s.morale).toBe(85);
    expect(s.fuel).toBe(s0.fuel - 4);
    expect(s.day).toBe(s0.day);
    // and it is applied only once
    expect(resolveCrisis(s, { kind: 'climb', result: { slips: 0, slipTime: 0, sandUsed: 1, summit: true } })).toBe(s);
  });

  it('summit with slips costs wear and gives smaller morale', () => {
    const s = resolveCrisis(crisisState(), { kind: 'climb', result: { slips: 2, slipTime: 1.5, sandUsed: 0, summit: true } });
    expect(s.condition).toBe(100 - Math.round(1.5 * 4 + 2 * 2));
    expect(s.morale).toBe(79);
  });

  it('stalled climb keeps the crisis open and costs wear, morale, fuel, time', () => {
    const s0 = crisisState();
    const s = resolveCrisis(s0, { kind: 'climb', result: { slips: 3, slipTime: 2.5, sandUsed: 2, summit: false } });
    expect(s.phase).toBe('crisis');
    expect(s.crisis).toBe('switchback-grade');
    expect(s.sand).toBe(0);
    expect(s.condition).toBe(100 - (Math.round(2.5 * 4 + 3 * 2) + 6));
    expect(s.morale).toBe(69);
    expect(s.fuel).toBe(s0.fuel - 4);
    expect(s.day).toBeCloseTo(s0.day + 0.3, 5);
  });

  it('sand usage is clamped to what is carried and never negative', () => {
    const s = resolveCrisis(crisisState({ sand: 1 }), { kind: 'climb', result: { slips: 0, slipTime: 0, sandUsed: 5, summit: true } });
    expect(s.sand).toBe(0);
    const t = resolveCrisis(crisisState({ sand: 2 }), { kind: 'climb', result: { slips: -1, slipTime: -3, sandUsed: -4, summit: true } });
    expect(t.sand).toBe(2);
    expect(t.condition).toBe(100);
  });

  it('double the hill: days, fuel, morale', () => {
    const s0 = crisisState();
    const s = resolveCrisis(s0, { kind: 'double' });
    expect(s.phase).toBe('travel');
    expect(s.crisis).toBeNull();
    expect(s.day).toBeCloseTo(s0.day + DOUBLE_DAYS, 5);
    expect(s.fuel).toBe(s0.fuel - DOUBLE_FUEL);
    expect(s.morale).toBe(73);
  });

  it('helper engine costs cash; insufficient cash is rejected', () => {
    const s0 = crisisState({ cash: 500 });
    const s = resolveCrisis(s0, { kind: 'helper' });
    expect(s.phase).toBe('travel');
    expect(s.cash).toBe(500 - HELPER_COST);
    expect(s.day).toBeCloseTo(s0.day + 0.3, 5);
    const poor = crisisState({ cash: HELPER_COST - 1 });
    expect(resolveCrisis(poor, { kind: 'helper' })).toBe(poor);
    const exact = resolveCrisis(crisisState({ cash: HELPER_COST }), { kind: 'helper' });
    expect(exact.cash).toBe(0);
  });

  it('is a no-op outside the crisis phase', () => {
    const s = depart(makeRun());
    expect(resolveCrisis(s, { kind: 'double' })).toBe(s);
    const noId = crisisState({ crisis: null });
    expect(resolveCrisis(noId, { kind: 'double' })).toBe(noId);
  });

  it('after the summit, travel continues to Switchback depot', () => {
    const s = resolveCrisis(crisisState({ fuel: 40 }), { kind: 'double' });
    const arrived = advanceUntil(s, (x) => x.phase === 'depot');
    expect(arrived.phase).toBe('depot');
    expect(arrived.depotIndex).toBe(1);
  });
});

// ---------------------------------------------------------------- arrival / success

describe('arrival and success', () => {
  it('arrival pays deliveryPay once per depot', () => {
    const s0 = travelling(makeRun(), 1, LEGS[1]!.miles - 1);
    const s = travelTick(s0);
    expect(s.phase).toBe('depot');
    expect(s.depotIndex).toBe(2);
    expect(s.legMiles).toBe(0);
    expect(s.cash).toBe(s0.cash + STORIES.frontier.deliveryPay);
    expect(s.paidDepots).toEqual([0, 1, 2]);
  });

  it('arriving at an already-paid depot does not pay again', () => {
    const s0 = travelling(makeRun(), 1, LEGS[1]!.miles - 1, { paidDepots: [0, 1, 2] });
    const s = travelTick(s0);
    expect(s.depotIndex).toBe(2);
    expect(s.cash).toBe(s0.cash);
    expect(s.paidDepots).toEqual([0, 1, 2]);
  });

  it('reaching the final depot ends the run in success', () => {
    for (const story of STORY_ORDER) {
      const s0 = travelling(makeRun({ story }), 4, LEGS[4]!.miles - 1);
      const s = travelTick(s0);
      expect(s.depotIndex).toBe(DEPOTS.length - 1);
      expect(s.phase).toBe('ended');
      expect(s.outcome).toMatchObject({ result: 'success', cause: null });
      expect(s.outcome!.score).toBeGreaterThan(0);
      expect(s.cash).toBe(s0.cash + STORIES[story].deliveryPay);
      expect(isSuccess(s)).toBe(true);
      expect(validateRun(s)).toEqual([]);
    }
  });

  it('isSuccess is false mid-route', () => {
    expect(isSuccess(makeRun())).toBe(false);
    expect(isSuccess(travelling(makeRun(), 4, 10))).toBe(false);
  });
});

// ---------------------------------------------------------------- failures

describe('failure predicates', () => {
  it('stranded: no fuel and not enough cash for a rescue', () => {
    const cost = rescueCost(makeRun());
    expect(cost).toBeGreaterThan(0);
    expect(failureCause(travelling(makeRun(), 1, 10, { fuel: 0, cash: cost - 1 }))).toBe('stranded');
    expect(failureCause(travelling(makeRun(), 1, 10, { fuel: 0, cash: cost }))).toBeNull();
    const s = travelTick(travelling(makeRun(), 1, 10, { fuel: 0, cash: 100 }));
    expect(s.phase).toBe('ended');
    expect(s.outcome).toMatchObject({ result: 'failed', cause: 'stranded' });
  });

  it('running dry with cash buys a rescue instead', () => {
    const s0 = travelling(makeRun(), 1, 10, { fuel: 0, cash: 1000 });
    const s = travelTick(s0);
    expect(s.phase).not.toBe('ended');
    expect(s.cash).toBe(1000 - rescueCost(s0));
    expect(s.fuel).toBe(15);
    expect(s.day).toBeGreaterThanOrEqual(2);
  });

  it('bullet rescue costs more (refined fuel)', () => {
    expect(rescueCost(makeRun({ loco: 'bullet' }))).toBeGreaterThan(rescueCost(makeRun({ loco: 'kettle' })));
  });

  it('breakdown: condition 0 with no spares', () => {
    expect(failureCause(travelling(makeRun(), 1, 10, { condition: 0, spares: 0 }))).toBe('breakdown');
    expect(failureCause(travelling(makeRun(), 1, 10, { condition: 0, spares: 1 }))).toBeNull();
    const s = travelTick(travelling(makeRun(), 1, 10, { condition: 0.5, spares: 0 }));
    expect(s.outcome).toMatchObject({ result: 'failed', cause: 'breakdown' });
  });

  it('a breakdown with a spare limps on', () => {
    const s = travelTick(travelling(makeRun({ driver: 'matthew' }), 1, 10, { condition: 0.5, spares: 1 }));
    expect(s.phase).not.toBe('ended');
    expect(s.spares).toBe(0);
    expect(s.condition).toBe(Math.round(15 * 1.5));
  });

  it('breakdown and stranded are not checked at a depot', () => {
    expect(failureCause({ ...makeRun(), condition: 0, spares: 0 })).toBeNull();
    expect(failureCause({ ...makeRun(), fuel: 0, cash: 0 })).toBeNull();
  });

  it('mutiny: morale 0 (also at a depot)', () => {
    expect(failureCause({ ...makeRun(), morale: 0 })).toBe('mutiny');
    const s = travelTick(setPace(travelling(makeRun(), 1, 10, { morale: 1 }), 'hard'));
    expect(s.outcome).toMatchObject({ result: 'failed', cause: 'mutiny' });
  });

  it('deadline: midnight fails once day > deadline, not at it', () => {
    const m = makeRun({ story: 'midnight', loco: 'road' });
    const D = STORIES.midnight.deadlineDay!;
    expect(failureCause({ ...m, day: D })).toBeNull();
    expect(failureCause({ ...m, day: D + 0.1 })).toBe('deadline');
    expect(failureCause({ ...makeRun({ story: 'frontier' }), day: 500 })).toBeNull();
    const rested = rest({ ...m, day: D - 0.5 });
    expect(rested.phase).toBe('ended');
    expect(rested.outcome).toMatchObject({ result: 'failed', cause: 'deadline' });
    const ticked = travelTick(travelling(m, 1, 0, { day: D - 0.1 }));
    expect(ticked.outcome?.cause).toBe('deadline');
  });

  it('deadline takes priority over mutiny', () => {
    expect(failureCause({ ...makeRun({ story: 'midnight' }), day: 20, morale: 0 })).toBe('deadline');
  });

  it('abandoned', () => {
    const s = abandon(travelling(makeRun(), 2, 30, { phase: 'event', pendingEvent: { instanceId: 3, eventId: 'storm' } }));
    expect(s.phase).toBe('ended');
    expect(s.pendingEvent).toBeNull();
    expect(s.outcome).toMatchObject({ result: 'failed', cause: 'abandoned' });
    expect(abandon(s)).toBe(s);
    expect(validateRun(s)).toEqual([]);
  });

  it('an ended run ignores every action', () => {
    const s = abandon(makeRun());
    expect(travelTick(s)).toBe(s);
    expect(buy(s, 'fuel', 1)).toBe(s);
    expect(repair(s, 1)).toBe(s);
    expect(rest(s)).toBe(s);
    expect(setPace(s, 'hard')).toBe(s);
    expect(fieldRepair(s)).toBe(s);
  });
});

// ---------------------------------------------------------------- depot actions

describe('buy', () => {
  it('charges unit price and adds stock', () => {
    const s0 = makeRun();
    const price = unitPrice(s0, 'fuel');
    expect(price).toBe(BASE_PRICES.fuel * DEPOTS[0]!.prices.fuel * LOCOMOTIVES.kettle.fuelPriceMult);
    const s = buy(s0, 'fuel', 10);
    expect(s.fuel).toBe(55);
    expect(s.cash).toBeCloseTo(s0.cash - 10 * price, 5);
    expect(s0.fuel).toBe(45);
  });

  it('caps purchases at tank / cargo capacity', () => {
    const s0 = makeRun();
    expect(maxBuyable(s0, 'fuel')).toBe(45);
    const s = buy(s0, 'fuel', 1000);
    expect(s.fuel).toBe(LOCOMOTIVES.kettle.fuelCap);
    expect(s.cash).toBeCloseTo(s0.cash - 45 * unitPrice(s0, 'fuel'), 5);
    expect(buy(s, 'fuel', 1)).toBe(s);
    const sand = buy(s0, 'sand', 99);
    expect(sand.sand).toBe(SAND_CAP);
  });

  it('caps purchases at what you can afford', () => {
    const price = unitPrice(makeRun(), 'fuel');
    const s0 = { ...makeRun(), cash: 4 * price + price / 2 };
    expect(maxBuyable(s0, 'fuel')).toBe(4);
    const s = buy(s0, 'fuel', 100);
    expect(s.fuel).toBe(49);
    expect(s.cash).toBeCloseTo(price / 2, 1);
    expect(buy({ ...makeRun(), cash: price - 0.5 }, 'fuel', 1).fuel).toBe(45);
  });

  it('diesel cannot buy water; bullet pays a fuel premium', () => {
    const road = makeRun({ loco: 'road' });
    expect(maxBuyable(road, 'water')).toBe(0);
    expect(buy(road, 'water', 5)).toBe(road);
    expect(unitPrice(makeRun({ loco: 'bullet' }), 'fuel')).toBeGreaterThan(unitPrice(makeRun({ loco: 'kettle' }), 'fuel'));
  });

  it('uses the depot price multiplier', () => {
    const s = { ...makeRun(), depotIndex: 2 };
    expect(unitPrice(s, 'fuel')).toBe(Math.round(BASE_PRICES.fuel * DEPOTS[2]!.prices.fuel * 100) / 100);
  });

  it('ignores zero/negative quantities, floors fractions, and refuses outside a depot', () => {
    const s0 = makeRun();
    expect(buy(s0, 'fuel', 0)).toBe(s0);
    expect(buy(s0, 'fuel', -5)).toBe(s0);
    expect(buy(s0, 'fuel', 2.9).fuel).toBe(47);
    const t = depart(s0);
    expect(buy(t, 'fuel', 5)).toBe(t);
  });
});

describe('repair', () => {
  it('restores condition at the depot repair price, capped at 100', () => {
    const s0 = { ...makeRun(), condition: 70 };
    const perPoint = unitPrice(s0, 'repair'); // patrick: repairMult 1
    const s = repair(s0, 20);
    expect(s.condition).toBe(90);
    expect(s.cash).toBe(s0.cash - Math.round(20 * perPoint));
    const full = repair(s0, 999);
    expect(full.condition).toBe(100);
    expect(full.cash).toBe(s0.cash - Math.round(30 * perPoint));
    expect(repair({ ...makeRun(), condition: 100 }, 10).condition).toBe(100);
  });

  it('mechanic repairs are cheaper per point', () => {
    const m = { ...makeRun({ driver: 'matthew' }), condition: 50 };
    const p = { ...makeRun({ driver: 'patrick' }), condition: 50 };
    const q = repairQuote(m, 10);
    expect(q).toEqual({ points: 10, cost: Math.round((10 * unitPrice(m, 'repair')) / 1.5) });
    expect(q.cost).toBeLessThan(repairQuote(p, 10).cost);
  });

  it('caps repair at what you can afford', () => {
    const perPoint = unitPrice(makeRun(), 'repair');
    const s = repair({ ...makeRun(), condition: 50, cash: 4 * perPoint + 1 }, 50);
    expect(s.condition).toBe(54);
    expect(s.cash).toBeCloseTo(1, 5);
    const broke = { ...makeRun(), condition: 50, cash: perPoint - 1 };
    expect(repair(broke, 10)).toBe(broke);
  });

  it('refuses outside a depot', () => {
    const t = depart({ ...makeRun(), condition: 50 });
    expect(repair(t, 10)).toBe(t);
  });

  // BUG: repairQuote floors affordable points by cash/perPoint but then rounds
  // the cost UP (Math.round), so with fractional cash/prices the cost can exceed
  // cash and leave a negative balance. src/sim/run.ts repairQuote (lines 297-299).
  it('repair never leaves cash negative (fractional prices)', () => {
    // Switchback repair price = 6 * 1.1 = 6.6 per point; with cash 6.6 exactly 1 point is
    // affordable but the cost rounds to 7, leaving -0.4.
    const base: RunState = { ...makeRun(), depotIndex: 1, condition: 50 };
    const perPoint = unitPrice(base, 'repair');
    expect(Math.round(perPoint)).toBeGreaterThan(perPoint); // precondition for the bug
    const s0: RunState = { ...base, cash: perPoint };
    const s = repair(s0, 5);
    expect(s.cash).toBeGreaterThanOrEqual(0);
  });
});

describe('fieldRepair', () => {
  it('uses a spare on the road and costs a little time', () => {
    const s0 = travelling(makeRun(), 1, 20, { condition: 50, spares: 1 });
    const s = fieldRepair(s0);
    expect(s.spares).toBe(0);
    expect(s.condition).toBe(68);
    expect(s.day).toBeCloseTo(s0.day + 0.3, 5);
    expect(s.supplies).toBeCloseTo(s0.supplies - 0.9, 5);
  });

  it('mechanic restores 50% more; capped at 100', () => {
    expect(fieldRepair(travelling(makeRun({ driver: 'matthew' }), 1, 20, { condition: 50, spares: 1 })).condition).toBe(77);
    expect(fieldRepair(travelling(makeRun(), 1, 20, { condition: 95, spares: 1 })).condition).toBe(100);
  });

  it('refuses without spares, at full condition, or outside travel', () => {
    const none = travelling(makeRun(), 1, 20, { condition: 50, spares: 0 });
    expect(fieldRepair(none)).toBe(none);
    const full = travelling(makeRun(), 1, 20, { condition: 100, spares: 2 });
    expect(fieldRepair(full)).toBe(full);
    const depot = { ...makeRun(), condition: 50 };
    expect(fieldRepair(depot)).toBe(depot);
  });
});

describe('rest', () => {
  it('adds a day, +15 morale, eats supplies', () => {
    const s0 = makeRun();
    const s = rest(s0);
    expect(s.day).toBe(1);
    expect(s.morale).toBe(90);
    expect(s.supplies).toBe(21);
    expect(s.phase).toBe('depot');
  });

  it('morale caps at 100 and supplies floor at 0', () => {
    const s = rest({ ...makeRun(), morale: 95, supplies: 1 });
    expect(s.morale).toBe(100);
    expect(s.supplies).toBe(0);
  });

  it('refuses outside a depot', () => {
    const t = depart(makeRun());
    expect(rest(t)).toBe(t);
  });
});

// ---------------------------------------------------------------- known issues

describe('known issues', () => {
  // BUG: travelTick scales the day's distance by s.fuel / rates.fuel (a FULL day's
  // burn) even when the remaining distance to the depot is shorter than a day.
  // With e.g. 5 fuel and 5 miles left (needs ~0.8 fuel) the train only covers
  // ~2.8 miles, so it crawls over several extra ticks, each costing >= 0.1 day
  // and an extra random-event roll. src/sim/run.ts travelTick, "Fuel limits how
  // far we can go today" block (line 416). Fix: compute need = rates.fuel * (end - start) /
  // rates.miles and only scale when s.fuel < need: end = start + (end - start) * (s.fuel / need).
  it('with enough fuel for the remaining miles, one tick reaches the depot', () => {
    const s0 = travelling(makeRun(), 1, LEGS[1]!.miles - 5, { fuel: 5 });
    const s = travelTick(s0);
    expect(s.depotIndex).toBe(2);
  });
});
