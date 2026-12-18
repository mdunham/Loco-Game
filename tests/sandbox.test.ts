// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { SANDBOX_LAYOUT } from '../src/content/sandboxLayout';
import { SANDBOX_NET, initialSandbox } from '../src/content/sandboxSetup';
import { buildNetwork, locPose, networkLength, poseAt, walk, type Loc } from '../src/sim/sandbox/network';
import {
  defaultControls, newSandbox, placeVehicles, playerTrain, stepSandbox, swapLoco, switchLocked, throwSwitch, trainLength, uncouple,
  type Controls, type SandboxState,
} from '../src/sim/sandbox/physics';

const net = SANDBOX_NET;
const run = (s: SandboxState, c: Partial<Controls>, seconds: number, dt = 1 / 30) => {
  const ctl = { ...defaultControls(), ...c };
  let st = s;
  const events = [];
  for (let t = 0; t < seconds; t += dt) {
    const r = stepSandbox(net, st, ctl, dt);
    st = r.state;
    events.push(r.events);
  }
  return { s: st, events };
};

describe('sandbox network', () => {
  it('builds the layout with switches and a few km of track', () => {
    expect(net.switches.size).toBe(14);
    const total = networkLength(net);
    expect(total).toBeGreaterThan(5500);
    expect(total).toBeLessThan(8000);
  });

  it('rejects broken layouts', () => {
    expect(() => buildNetwork({ nodes: [], edges: [{ id: 'x', a: 'A', aSide: 'fwd', b: 'B', bSide: 'back' }] })).toThrow();
  });

  it('edges join their nodes smoothly (position and heading continuous)', () => {
    for (const e of SANDBOX_LAYOUT.edges) {
      const ed = net.edges.get(e.id)!;
      const a = net.nodes.get(e.a)!;
      const p0 = poseAt(net, e.id, 0);
      const p1 = poseAt(net, e.id, ed.length);
      expect(Math.hypot(p0.x - a.x, p0.z - a.z)).toBeLessThan(1e-6);
      const b = net.nodes.get(e.b)!;
      expect(Math.hypot(p1.x - b.x, p1.z - b.z)).toBeLessThan(1e-6);
      const h = e.aSide === 'fwd' ? a.heading : a.heading + Math.PI;
      const dh = Math.atan2(Math.sin(p0.heading - h), Math.cos(p0.heading - h));
      expect(Math.abs(dh)).toBeLessThan(0.08);
    }
  });

  it('grades stay drivable (under 4%)', () => {
    for (const e of net.edges.values()) expect(Math.abs((e.yb - e.ya) / e.length)).toBeLessThan(0.04);
  });

  it('walking the main loop returns to the start', () => {
    const start: Loc = { edge: 'm3', s: 10, dir: 1 };
    let total = 0;
    for (const e of ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9', 'm10', 'm11', 'm12', 'm13', 'm14']) total += net.edges.get(e)!.length;
    const r = walk(net, {}, start, total);
    expect(r.loc.edge).toBe('m3');
    expect(r.loc.s).toBeCloseTo(10, 6);
    expect(r.blocked).toBe(0);
  });

  it('facing switches follow their state; trailing moves report the leg', () => {
    const at: Loc = { edge: 'm1', s: net.edges.get('m1')!.length - 1, dir: 1 };
    expect(walk(net, { P1: 0 }, at, 5).loc.edge).toBe('m2');
    expect(walk(net, { P1: 1 }, at, 5).loc.edge).toBe('s1');
    const fromSiding: Loc = { edge: 's3', s: net.edges.get('s3')!.length - 1, dir: 1 };
    const r = walk(net, { P2: 0 }, fromSiding, 5);
    expect(r.loc.edge).toBe('m4');
    expect(r.trailed).toEqual([{ node: 'P2', leg: 1 }]);
  });

  it('buffer stops block the walk', () => {
    const r = walk(net, {}, { edge: 'y2', s: 5, dir: 1 }, 1000);
    expect(r.blocked).toBeGreaterThan(0);
    expect(r.loc.s).toBeCloseTo(net.edges.get('y2')!.length, 6);
  });
});

describe('sandbox physics', () => {
  it('idle with the independent brake on: stays put', () => {
    const s = initialSandbox('road');
    const r = run(s, {}, 5);
    expect(playerTrain(r.s).speed).toBe(0);
  });

  it('throttle in forward accelerates forward; reverse goes backward', () => {
    const s = initialSandbox('road');
    const f = run(s, { reverser: 1, notch: 4, indep: 0 }, 10);
    expect(playerTrain(f.s).speed).toBeGreaterThan(2);
    const b = run(s, { reverser: -1, notch: 4, indep: 0 }, 10);
    expect(playerTrain(b.s).speed).toBeLessThan(-2);
  });

  it('neutral reverser gives no traction', () => {
    const r = run(initialSandbox('road'), { reverser: 0, notch: 8, indep: 0 }, 5);
    expect(Math.abs(playerTrain(r.s).speed)).toBeLessThan(0.05);
  });

  it('heavier/faster engines differ: Bullet reaches a higher speed than Kettle in 60 s', () => {
    const k = run(initialSandbox('kettle'), { reverser: 1, notch: 8, indep: 0 }, 60);
    const b = run(initialSandbox('bullet'), { reverser: 1, notch: 8, indep: 0 }, 60);
    expect(playerTrain(b.s).speed).toBeGreaterThan(playerTrain(k.s).speed * 1.5);
  });

  it('train brake stops a moving train, with a delay (momentum)', () => {
    const moving = run(initialSandbox('road'), { reverser: 1, notch: 6, indep: 0 }, 15).s;
    const v0 = playerTrain(moving).speed;
    const half = run(moving, { trainBrake: 1, indep: 0 }, 0.5).s;
    expect(playerTrain(half).speed).toBeGreaterThan(v0 * 0.9); // the brake pipe takes time
    const stopped = run(moving, { trainBrake: 1, indep: 0 }, 40).s;
    expect(playerTrain(stopped).speed).toBe(0);
  });

  it('emergency brake stops faster than service', () => {
    const moving = run(initialSandbox('road'), { reverser: 1, notch: 6, indep: 0 }, 15).s;
    const svc = run(moving, { trainBrake: 1, indep: 0 }, 6).s;
    const emg = run(moving, { emergency: true, indep: 0 }, 6).s;
    expect(playerTrain(emg).speed).toBeLessThan(playerTrain(svc).speed);
  });

  it('an unbraked train rolls down a grade', () => {
    const s = newSandbox('road', { edge: 'm6', s: 150, dir: 1 }, []);
    const r = run(s, { indep: 0 }, 20).s;
    expect(playerTrain(r).speed).toBeLessThan(-0.5); // m6 climbs in +s, so it rolls backwards
  });

  it('wheels slip when a light engine is given full throttle on a heavy start', () => {
    const r = run(initialSandbox('bullet'), { reverser: 1, notch: 8, indep: 0 }, 0.5);
    expect(r.events.some((e) => e.slipping)).toBe(true);
    const sanded = run(initialSandbox('bullet'), { reverser: 1, notch: 5, indep: 0, sand: true }, 0.5);
    expect(sanded.events.every((e) => !e.slipping)).toBe(true);
  });

  it('is deterministic', () => {
    const a = run(initialSandbox('kettle'), { reverser: 1, notch: 5, indep: 0 }, 30).s;
    const b = run(initialSandbox('kettle'), { reverser: 1, notch: 5, indep: 0 }, 30).s;
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});

describe('coupling, uncoupling and switches', () => {
  // Engine on the passing siding behind the cut (boxcar + flat at s=120 on s2).
  const behindCut = () => {
    const s = initialSandbox('road');
    const t = playerTrain(s);
    return { ...s, trains: s.trains.map((x) => (x.id === t.id ? { ...x, front: { edge: 's2', s: 60, dir: 1 as const } } : x)) };
  };

  it('backing gently into cars couples them', () => {
    // Put the engine ahead of the cut and reverse into it.
    const s0 = initialSandbox('road');
    const t = playerTrain(s0);
    const s = { ...s0, trains: s0.trains.map((x) => (x.id === t.id ? { ...x, front: { edge: 's2', s: 137, dir: 1 as const } } : x)) };
    const before = s.trains.length;
    let st = s;
    let coupled = false;
    for (let i = 0; i < 30 * 60 && !coupled; i++) {
      const r = stepSandbox(net, st, { ...defaultControls(), reverser: -1, notch: 1, indep: 0 }, 1 / 30);
      st = r.state;
      if (r.events.coupled) {
        coupled = true;
        expect(r.events.coupled.hard).toBe(false);
      }
    }
    expect(coupled).toBe(true);
    expect(st.trains.length).toBe(before - 1);
    expect(playerTrain(st).vehicles.map((v) => v.kind)).toEqual(['road', 'boxcar', 'flat']);
  });

  it('pulling forward into the rear of a cut couples it ahead of the engine', () => {
    let st: SandboxState = behindCut();
    let coupled = false;
    for (let i = 0; i < 30 * 90 && !coupled; i++) {
      const r = stepSandbox(net, st, { ...defaultControls(), reverser: 1, notch: 1, indep: 0 }, 1 / 30);
      st = r.state;
      coupled = !!r.events.coupled;
    }
    expect(coupled).toBe(true);
    expect(playerTrain(st).vehicles.map((v) => v.kind)).toEqual(['boxcar', 'flat', 'road']);
  });

  it('uncoupling leaves a cut on handbrakes and keeps you in the engine', () => {
    const s0 = initialSandbox('road');
    const t = playerTrain(s0);
    const withCars = { ...s0, trains: s0.trains.map((x) => (x.id === t.id ? { ...x, vehicles: [...x.vehicles, { id: 900, kind: 'boxcar' as const, reversed: false }, { id: 901, kind: 'flat' as const, reversed: false }] } : x)) };
    const lenBefore = trainLength(playerTrain(withCars));
    const s = uncouple(net, withCars, t.id, 0);
    expect(s.trains.length).toBe(withCars.trains.length + 1);
    const p = playerTrain(s);
    expect(p.vehicles.map((v) => v.kind)).toEqual(['road']);
    const cut = s.trains.find((x) => x.vehicles[0]?.id === 900)!;
    expect(cut.handbrake).toBe(true);
    // The cut sits right behind the engine, in the same place as before.
    const all = [...placeVehicles(net, s.switches, p), ...placeVehicles(net, s.switches, cut)];
    const orig = placeVehicles(net, withCars.switches, playerTrain(withCars));
    for (const o of orig) {
      const n = all.find((a) => a.vehicle.id === o.vehicle.id)!;
      expect(Math.hypot(n.x - o.x, n.z - o.z)).toBeLessThan(0.01);
    }
    expect(trainLength(p) + trainLength(cut)).toBeLessThan(lenBefore);
  });

  it('switches cannot be thrown under a train, but can when clear', () => {
    const s = initialSandbox('road');
    expect(switchLocked(net, s, 'P1')).toBe(false);
    expect(throwSwitch(net, s, 'P1').switches.P1).toBe(1);
    const onP2 = { ...s, trains: s.trains.map((x) => (x.id === s.playerTrain ? { ...x, front: { edge: 'm4', s: 5, dir: 1 as const } } : x)) };
    expect(switchLocked(net, onP2, 'P2')).toBe(true);
    expect(throwSwitch(net, onP2, 'P2')).toBe(onP2);
  });

  it('a trailing move through a switch set against you throws it (spring switch)', () => {
    // Engine on the siding heading east toward P2, P2 set for the main.
    const s0 = initialSandbox('road');
    const s = { ...s0, trains: s0.trains.filter((t) => t.id === s0.playerTrain).map((x) => ({ ...x, front: { edge: 's3', s: 2, dir: 1 as const } })) };
    const r = run(s, { reverser: 1, notch: 3, indep: 0 }, 20).s;
    expect(r.switches.P2).toBe(1);
    expect(playerTrain(r).front.edge).toBe('m4');
  });

  it('buffer stops halt the train', () => {
    const s0 = initialSandbox('road');
    const s = { ...s0, trains: s0.trains.filter((t) => t.id === s0.playerTrain).map((x) => ({ ...x, front: { edge: 'q3', s: 20, dir: 1 as const } })) };
    const r = run(s, { reverser: 1, notch: 2, indep: 0 }, 60);
    expect(r.events.some((e) => e.bufferHit)).toBe(true);
    const p = playerTrain(r.s);
    expect(locPose(net, p.front).x).toBeCloseTo(net.nodes.get('Q3')!.x, 0);
  });

  it('swapping engines only works when stopped', () => {
    const s = initialSandbox('road');
    expect(playerTrain(swapLoco(s, 'bullet')).vehicles[0]!.kind).toBe('bullet');
    const moving = run(s, { reverser: 1, notch: 4, indep: 0 }, 5).s;
    expect(swapLoco(moving, 'bullet')).toBe(moving);
  });
});
