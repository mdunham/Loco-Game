// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { ENGINES } from '../src/content/engines';
import { COAL_TRAIN_CARS, SANDBOX_NET as net, coalTrainSpot, initialSandbox } from '../src/content/sandboxSetup';
import {
  adhesionFactor, defaultControls, dynamicCurve, newSandbox, playerTrain, stepSandbox, trainMass,
  type Controls, type SandboxState, type StepEvents,
} from '../src/sim/sandbox/physics';
import { SANDBOX_KEY, SANDBOX_SLOT, validateSandbox } from '../src/save/sandboxSchema';
import { loadSlot, MemoryStore } from '../src/save/storage';
import { asV2 } from './helpers';

/** Big Iron with `cars` loaded coal hoppers behind it, front on `edge`. */
const heavyTrain = (cars: number, edge = 'm6', s = 60): SandboxState => {
  const st = newSandbox('heavy', { edge, s, dir: 1 }, []);
  const t = playerTrain(st);
  t.vehicles = [t.vehicles[0]!, ...Array.from({ length: cars }, (_, i) => ({ id: 100 + i, kind: 'coal' as const, reversed: false }))];
  return st;
};

const run = (s: SandboxState, c: Partial<Controls>, seconds: number) => {
  const ctl = { ...defaultControls(), ...c };
  let st = s;
  const events: StepEvents[] = [];
  for (let t = 0; t < seconds; t += 1 / 30) {
    const r = stepSandbox(net, st, ctl, 1 / 30);
    st = r.state;
    events.push(r.events);
  }
  return { s: st, events };
};

describe('Big Iron heavy haul', () => {
  it('is the strongest engine, with AC traction and a dynamic brake', () => {
    const d = ENGINES.heavy.drive;
    for (const e of Object.values(ENGINES)) expect(d.tractiveEffort).toBeGreaterThanOrEqual(e.drive.tractiveEffort);
    expect(d.traction).toBe('ac');
    expect(d.dynamicBrake).toBeGreaterThan(0);
  });

  it('starts with a loaded coal train waiting at the mine', () => {
    const s = initialSandbox('heavy');
    const coal = s.trains.find((t) => t.vehicles.every((v) => v.kind === 'coal'))!;
    expect(coal.vehicles).toHaveLength(COAL_TRAIN_CARS);
    expect(coal.front).toEqual(coalTrainSpot());
    expect(trainMass(coal)).toBeGreaterThan(1_500_000);
    expect(validateSandbox(s)).toEqual([]);
  });

  it('loads up over seconds instead of jumping to full power', () => {
    const r = run(heavyTrain(0, 'm3', 30), { reverser: 1, notch: 8, indep: 0 }, 2);
    const p = playerTrain(r.s);
    expect(p.load).toBeGreaterThan(0.15);
    expect(p.load).toBeLessThan(0.4);
  });

  it('drags 16 loaded hoppers (about 1,760 t) up the 2.7% grade, faster with sand', () => {
    const sanded = run(heavyTrain(16), { reverser: 1, notch: 8, indep: 0, sand: true }, 60);
    const dry = run(heavyTrain(16), { reverser: 1, notch: 8, indep: 0 }, 60);
    expect(playerTrain(sanded.s).speed).toBeGreaterThan(4); // ~9+ mph on the hill
    expect(playerTrain(sanded.s).speed).toBeGreaterThan(playerTrain(dry.s).speed);
    // AC traction control creeps at the limit; it never breaks into a wild slip.
    expect(dry.events.some((e) => e.creep)).toBe(true);
    expect(dry.events.every((e) => !e.slipping)).toBe(true);
  });

  it('takes up slack when starting: the loco moves first, then the train', () => {
    const r = run(heavyTrain(16), { reverser: 1, notch: 3, indep: 0, sand: true }, 8);
    expect(r.events.some((e) => e.slack?.kind === 'run-out')).toBe(true);
    expect(playerTrain(r.s).slack).toBeGreaterThan(0);
    expect(r.events.at(-1)!.drawbar!).toBeGreaterThan(0); // pulling
  });

  it('dynamic braking slows a heavy train, bunches the slack and shows negative amps', () => {
    let s = run(heavyTrain(16, 'm3', 160), { reverser: 1, notch: 8, indep: 0, sand: true }, 70).s;
    const v0 = playerTrain(s).speed;
    expect(v0).toBeGreaterThan(6);
    const r = run(s, { reverser: 1, notch: 0, indep: 0, dynamic: 1 }, 20);
    s = r.s;
    expect(playerTrain(s).speed).toBeLessThan(v0 - 2);
    expect(r.events.some((e) => e.slack?.kind === 'run-in')).toBe(true);
    expect(r.events.at(-1)!.amps!).toBeLessThan(0);
    expect(playerTrain(s).slack).toBeLessThan(0);
  });

  it('ignores the dynamic brake while the throttle is open, and on engines without one', () => {
    const open = run(heavyTrain(0, 'm3', 30), { reverser: 1, notch: 4, indep: 0, dynamic: 1 }, 3);
    expect(playerTrain(open.s).dyn).toBe(0);
    const kettle = run(newSandbox('kettle', { edge: 'm3', s: 30, dir: 1 }, []), { reverser: 1, notch: 0, indep: 0, dynamic: 1 }, 3);
    expect(playerTrain(kettle.s).dyn).toBe(0);
  });

  it('has grip that falls with speed and a dynamic-brake curve that peaks in the middle', () => {
    expect(adhesionFactor(0)).toBeCloseTo(1, 6);
    expect(adhesionFactor(20)).toBeLessThan(0.8);
    expect(dynamicCurve(0)).toBe(0);
    expect(dynamicCurve(10)).toBe(1);
    expect(dynamicCurve(30)).toBeLessThan(0.5);
  });

  it('is deterministic with slack and load', () => {
    const a = run(heavyTrain(16), { reverser: 1, notch: 6, indep: 0, sand: true }, 20).s;
    const b = run(heavyTrain(16), { reverser: 1, notch: 6, indep: 0, sand: true }, 20).s;
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});

describe('sandbox save v3', () => {
  it('migrates a v2 save: engine state at rest, dynamic handle off, coal train added', () => {
    const store = new MemoryStore();
    const v2 = asV2(initialSandbox('road'));
    store.setItem(SANDBOX_KEY, JSON.stringify(v2));
    const r = loadSlot(store, SANDBOX_SLOT);
    expect(r.status).toBe('ok');
    if (r.status !== 'ok') return;
    expect(r.data.schemaVersion).toBe(4);
    expect(r.data.controls.dynamic).toBe(0);
    for (const t of r.data.trains) expect([t.load, t.dyn, t.slack, t.slackVel]).toEqual([0, 0, 0, 0]);
    const coal = r.data.trains.filter((t) => t.vehicles.every((v) => v.kind === 'coal'));
    expect(coal).toHaveLength(1);
    const ids = r.data.trains.flatMap((t) => t.vehicles.map((v) => v.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(r.data.trains.map((t) => t.id)).size).toBe(r.data.trains.length);
  });

  it('rejects bad engine state', () => {
    const s = initialSandbox('road');
    expect(validateSandbox({ ...s, controls: { ...s.controls, dynamic: 2 } })).not.toEqual([]);
    expect(validateSandbox({ ...s, trains: s.trains.map((t) => ({ ...t, load: -1 })) })).not.toEqual([]);
  });
});
