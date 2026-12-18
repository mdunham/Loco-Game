/**
 * Sandbox train physics: notched throttle with power and adhesion limits,
 * automatic train brake with pipe delay, independent loco brake, grade and
 * rolling resistance, coupling on contact, uncoupling, spring switches.
 * Pure and deterministic (no randomness at all); state in, state out.
 */
import { LOCO_DRIVE, VEHICLES, isLoco, type VehicleKind } from '../../content/rollingStock';
import type { EngineId } from '../../content/engines';
import type { JobsState } from './jobs';
import { flip, locPose, walk, type Loc, type Network, type SwitchState } from './network';

export const SANDBOX_SCHEMA_VERSION = 2;

export type TimeOfDay = 'day' | 'dusk' | 'night';
const G = 9.81;
const COUPLER_GAP = 0.6;
/** Couplings faster than this are "hard" (still couple, but flagged). */
export const SAFE_COUPLE_SPEED = 2.2;
/** Vehicles within this distance of a switch lock it. */
export const SWITCH_LOCK_RADIUS = 18;

export interface Vehicle {
  id: number;
  kind: VehicleKind;
  /** True when the vehicle's own front faces the train's rear. */
  reversed: boolean;
}

export interface Train {
  id: number;
  vehicles: Vehicle[];
  /** Front end of the first vehicle, facing outward (the train's "forward"). */
  front: Loc;
  /** m/s, positive toward the front. */
  speed: number;
  /** Brake cylinder level 0..1 from the automatic (train) brake. */
  trainBrake: number;
  /** Brake cylinder level 0..1 from the independent brake (loco only). */
  indepBrake: number;
  /** Cuts without a loco sit on handbrakes. */
  handbrake: boolean;
}

export interface Controls {
  /** 0 = idle, 1..8 notches. */
  notch: number;
  /** -1 reverse, 0 neutral, 1 forward (relative to the loco's own front). */
  reverser: -1 | 0 | 1;
  /** Automatic brake lever 0 (release) .. 1 (full service). */
  trainBrake: number;
  emergency: boolean;
  /** Independent brake lever 0..1. */
  indep: number;
  sand: boolean;
}

export interface SandboxState {
  schemaVersion: number;
  switches: SwitchState;
  trains: Train[];
  playerTrain: number;
  controls: Controls;
  nextId: number;
  /** v2: switching jobs progress. */
  jobs: JobsState;
  /** v2: lighting the player chose. */
  time: TimeOfDay;
}

export interface StepEvents {
  coupled?: { hard: boolean; cars: number };
  bufferHit?: boolean;
  slipping: boolean;
  /** Tractive effort actually applied, N (for gauges). */
  tractive: number;
}

export const defaultControls = (): Controls => ({ notch: 0, reverser: 0, trainBrake: 0, emergency: false, indep: 1, sand: false });

// ---------------------------------------------------------------- geometry

export function trainLength(t: Train): number {
  return t.vehicles.reduce((a, v) => a + VEHICLES[v.kind].length, 0) + COUPLER_GAP * Math.max(0, t.vehicles.length - 1);
}

export function trainMass(t: Train): number {
  return t.vehicles.reduce((a, v) => a + VEHICLES[v.kind].mass, 0);
}

/** Rear end of the train, facing outward (backwards). */
export function rearLoc(net: Network, sw: SwitchState, t: Train): Loc {
  return walk(net, sw, flip(t.front), trainLength(t)).loc;
}

export interface VehiclePlacement {
  vehicle: Vehicle;
  /** Centre location, facing the train's forward direction. */
  loc: Loc;
  x: number;
  y: number;
  z: number;
  /** Heading of the vehicle's own front. */
  heading: number;
  /** Grade in the train's forward direction. */
  grade: number;
}

export function placeVehicles(net: Network, sw: SwitchState, t: Train): VehiclePlacement[] {
  const out: VehiclePlacement[] = [];
  let back = 0;
  const behind = flip(t.front);
  for (const v of t.vehicles) {
    const len = VEHICLES[v.kind].length;
    const c = walk(net, sw, behind, back + len / 2).loc;
    const fwd = flip(c);
    const p = locPose(net, fwd);
    out.push({ vehicle: v, loc: fwd, x: p.x, y: p.y, z: p.z, heading: v.reversed ? p.heading + Math.PI : p.heading, grade: p.grade });
    back += len + COUPLER_GAP;
  }
  return out;
}

export function playerTrain(s: SandboxState): Train {
  return s.trains.find((t) => t.id === s.playerTrain)!;
}

export function locoOf(t: Train): Vehicle | undefined {
  return t.vehicles.find((v) => isLoco(v.kind));
}

// ---------------------------------------------------------------- switches

export function switchLocked(net: Network, s: SandboxState, node: string): boolean {
  const n = net.nodes.get(node);
  if (!n) return true;
  for (const t of s.trains) {
    for (const p of placeVehicles(net, s.switches, t)) {
      const half = VEHICLES[p.vehicle.kind].length / 2;
      if (Math.hypot(p.x - n.x, p.z - n.z) < SWITCH_LOCK_RADIUS + half) return true;
    }
  }
  return false;
}

export function throwSwitch(net: Network, s: SandboxState, node: string): SandboxState {
  if (!net.switches.has(node) || switchLocked(net, s, node)) return s;
  const cur = s.switches[node] ?? 0;
  return { ...s, switches: { ...s.switches, [node]: cur === 0 ? 1 : 0 } };
}

// ---------------------------------------------------------------- forces

function brakeStep(level: number, target: number, applyRate: number, releaseRate: number, dt: number) {
  if (target > level) return Math.min(target, level + applyRate * dt);
  return Math.max(target, level - releaseRate * dt);
}

interface Forces {
  /** Net non-brake force toward the front, N. */
  drive: number;
  /** Total available brake force magnitude, N. */
  brake: number;
  tractive: number;
  slipping: boolean;
}

function forces(net: Network, sw: SwitchState, t: Train, c: Controls | null): Forces {
  const placements = placeVehicles(net, sw, t);
  const mass = trainMass(t);
  let grade = 0;
  for (const p of placements) grade -= VEHICLES[p.vehicle.kind].mass * G * Math.sin(Math.atan(p.grade));
  const v = t.speed;
  // Davis-style resistance: bearing + flange + air.
  const resist = mass * G * 0.0015 + 9 * t.vehicles.length * Math.abs(v) + (3.5 + 0.6 * t.vehicles.length) * v * v;
  let drive = grade - Math.sign(v) * resist;
  let brake = 0;
  let tractive = 0;
  let slipping = false;
  const loco = locoOf(t);
  for (const veh of t.vehicles) {
    const m = VEHICLES[veh.kind].mass;
    brake += t.trainBrake * 0.11 * m * G;
    if (t.handbrake) brake += 0.12 * m * G;
    if (veh === loco) brake += t.indepBrake * 0.3 * m * G;
  }
  if (loco && c && c.reverser !== 0 && c.notch > 0) {
    const d = LOCO_DRIVE[loco.kind as EngineId];
    const frac = c.notch / d.notches;
    const speed = Math.abs(v);
    const fade = speed > d.maxSpeed ? Math.max(0, 1 - (speed - d.maxSpeed) / (d.maxSpeed * 0.15)) : 1;
    let te = Math.min(d.tractiveEffort * frac, (d.power * frac) / Math.max(speed, 1)) * fade;
    const grip = (d.adhesion + (c.sand ? 0.08 : 0)) * VEHICLES[loco.kind].mass * G;
    if (te > grip) {
      slipping = true;
      te = grip * 0.55;
    }
    tractive = te;
    const dirSign = (loco.reversed ? -1 : 1) * c.reverser;
    drive += dirSign * te;
  }
  return { drive, brake, tractive, slipping };
}

// ---------------------------------------------------------------- coupling

function ends(net: Network, sw: SwitchState, t: Train) {
  const f = locPose(net, t.front);
  const r = locPose(net, rearLoc(net, sw, t));
  return { front: f, rear: r };
}

const reverseVehicles = (vs: Vehicle[]) => vs.slice().reverse().map((v) => ({ ...v, reversed: !v.reversed }));

function tryCouple(net: Network, s: SandboxState, moverId: number, events: StepEvents): SandboxState {
  const mover = s.trains.find((t) => t.id === moverId)!;
  if (mover.speed === 0) return s;
  const me = ends(net, s.switches, mover);
  const leading = mover.speed > 0 ? 'front' : 'rear';
  const lp = me[leading];
  for (const other of s.trains) {
    if (other.id === mover.id) continue;
    const oe = ends(net, s.switches, other);
    for (const oEnd of ['front', 'rear'] as const) {
      const op = oe[oEnd];
      if (Math.hypot(lp.x - op.x, lp.z - op.z) > 1.0 || Math.abs(lp.y - op.y) > 1.5) continue;
      let vehicles: Vehicle[];
      let front: Loc;
      if (leading === 'front') {
        if (oEnd === 'rear') {
          vehicles = [...other.vehicles, ...mover.vehicles];
          front = other.front;
        } else {
          vehicles = [...reverseVehicles(other.vehicles), ...mover.vehicles];
          front = rearLoc(net, s.switches, other);
        }
      } else {
        front = mover.front;
        vehicles = oEnd === 'front' ? [...mover.vehicles, ...other.vehicles] : [...mover.vehicles, ...reverseVehicles(other.vehicles)];
      }
      const m1 = trainMass(mover);
      const m2 = trainMass(other);
      const hard = Math.abs(mover.speed - 0) > SAFE_COUPLE_SPEED;
      // Speed keeps its sign relative to the mover's front, which stays the merged front
      // except when the cut was joined ahead of it (same direction in both cases).
      const merged: Train = {
        ...mover,
        vehicles,
        front,
        speed: (mover.speed * m1) / (m1 + m2),
        handbrake: false,
        trainBrake: Math.max(mover.trainBrake, 0),
      };
      events.coupled = { hard, cars: other.vehicles.length };
      return { ...s, trains: s.trains.filter((t) => t.id !== other.id && t.id !== mover.id).concat(merged) };
    }
  }
  return s;
}

/** Split the player's train behind vehicle index `afterIndex` (0-based). The part without the loco becomes a cut on handbrakes. */
export function uncouple(net: Network, s: SandboxState, trainId: number, afterIndex: number): SandboxState {
  const t = s.trains.find((x) => x.id === trainId);
  if (!t || afterIndex < 0 || afterIndex >= t.vehicles.length - 1) return s;
  const head = t.vehicles.slice(0, afterIndex + 1);
  const tail = t.vehicles.slice(afterIndex + 1);
  const headTrain: Train = { ...t, vehicles: head };
  const headLen = trainLength(headTrain);
  const tailFront = flip(walk(net, s.switches, flip(t.front), headLen + COUPLER_GAP).loc);
  const tailTrain: Train = { ...t, id: s.nextId, vehicles: tail, front: tailFront };
  const headHasLoco = head.some((v) => isLoco(v.kind));
  const a: Train = { ...headTrain, handbrake: !headHasLoco };
  const b: Train = { ...tailTrain, handbrake: headHasLoco, trainBrake: 0, indepBrake: 0 };
  const playerTrain = headHasLoco ? a.id : b.id;
  return {
    ...s,
    nextId: s.nextId + 1,
    playerTrain: s.playerTrain === t.id ? playerTrain : s.playerTrain,
    trains: s.trains.filter((x) => x.id !== t.id).concat(a, b),
  };
}

// ---------------------------------------------------------------- step

function moveTrain(net: Network, sw: SwitchState, t: Train, d: number): { train: Train; sw: SwitchState; blocked: boolean } {
  if (d === 0) return { train: t, sw, blocked: false };
  let newSw = sw;
  const throwTrailed = (trailed: { node: string; leg: 0 | 1 }[]) => {
    for (const tr of trailed) if ((newSw[tr.node] ?? 0) !== tr.leg) newSw = { ...newSw, [tr.node]: tr.leg };
  };
  const len = trainLength(t);
  if (d > 0) {
    const r = walk(net, sw, t.front, d);
    throwTrailed(r.trailed);
    return { train: { ...t, front: r.loc }, sw: newSw, blocked: r.blocked > 0 };
  }
  const rear = walk(net, sw, flip(t.front), len).loc;
  const r = walk(net, sw, rear, -d);
  throwTrailed(r.trailed);
  const front = walk(net, newSw, flip(r.loc), len).loc;
  return { train: { ...t, front }, sw: newSw, blocked: r.blocked > 0 };
}

/** Advance the sandbox by dt seconds, substepping so no train moves more than 0.4 m per substep. */
export function stepSandbox(net: Network, s0: SandboxState, controls: Controls, dtIn: number): { state: SandboxState; events: StepEvents } {
  const dt = Math.min(Math.max(dtIn, 0), 0.1);
  const vmax = Math.max(1, ...s0.trains.map((t) => Math.abs(t.speed)));
  const n = Math.min(40, Math.max(1, Math.ceil((vmax * dt) / 0.4)));
  let state = s0;
  const all: StepEvents = { slipping: false, tractive: 0 };
  for (let i = 0; i < n; i++) {
    const r = substep(net, state, controls, dt / n);
    state = r.state;
    all.slipping = r.events.slipping;
    all.tractive = r.events.tractive;
    all.coupled = all.coupled ?? r.events.coupled;
    all.bufferHit = all.bufferHit || r.events.bufferHit;
  }
  return { state, events: all };
}

function substep(net: Network, s0: SandboxState, controls: Controls, dt: number): { state: SandboxState; events: StepEvents } {
  const events: StepEvents = { slipping: false, tractive: 0 };
  let s: SandboxState = { ...s0, controls };
  for (const t0 of s0.trains) {
    const isPlayer = t0.id === s.playerTrain;
    let t: Train = { ...t0 };
    if (isPlayer) {
      const target = controls.emergency ? 1 : controls.trainBrake;
      t.trainBrake = brakeStep(t.trainBrake, target, controls.emergency ? 2.5 : 0.35, 0.18, dt);
      t.indepBrake = brakeStep(t.indepBrake, controls.indep, 1.2, 0.9, dt);
    }
    const f = forces(net, s.switches, t, isPlayer ? controls : null);
    if (isPlayer) {
      events.slipping = f.slipping;
      events.tractive = f.tractive;
    }
    const mass = trainMass(t);
    let v = t.speed;
    if (Math.abs(v) < 0.02 && Math.abs(f.drive) <= f.brake) {
      v = 0;
    } else {
      const before = v;
      const dir = v !== 0 ? Math.sign(v) : Math.sign(f.drive);
      v = v + ((f.drive - dir * f.brake) / mass) * dt;
      if (before !== 0 && Math.sign(v) !== Math.sign(before)) v = 0;
    }
    t.speed = v;
    const mv = moveTrain(net, s.switches, t, v * dt);
    t = mv.train;
    if (mv.blocked) {
      t.speed = 0;
      if (isPlayer) events.bufferHit = true;
    }
    s = { ...s, switches: mv.sw, trains: s.trains.map((x) => (x.id === t.id ? t : x)) };
    if (t.speed !== 0) s = tryCouple(net, s, t.id, events);
  }
  return { state: s, events };
}

// ---------------------------------------------------------------- setup

export interface Spot {
  edge: string;
  s: number;
  dir: 1 | -1;
  kinds: VehicleKind[];
}

export function newSandbox(loco: EngineId, playerSpot: Omit<Spot, 'kinds'>, cuts: Spot[]): SandboxState {
  let id = 1;
  const mk = (kinds: VehicleKind[], spot: Omit<Spot, 'kinds'>, handbrake: boolean): Train => ({
    id: id++,
    vehicles: kinds.map((k) => ({ id: 1000 + id * 20 + kinds.indexOf(k), kind: k, reversed: false })),
    front: { edge: spot.edge, s: spot.s, dir: spot.dir },
    speed: 0,
    trainBrake: 0,
    indepBrake: handbrake ? 0 : 1,
    handbrake,
  });
  const player = mk([loco], playerSpot, false);
  const trains = [player, ...cuts.map((c) => mk(c.kinds, c, true))];
  // Unique vehicle ids
  let vid = 1;
  for (const t of trains) for (const v of t.vehicles) v.id = vid++;
  return { schemaVersion: SANDBOX_SCHEMA_VERSION, switches: {}, trains, playerTrain: player.id, controls: defaultControls(), nextId: id, jobs: { index: 0, done: 0 }, time: 'day' };
}

/** Replace the player's locomotive type (only while stopped). */
export function swapLoco(s: SandboxState, loco: EngineId): SandboxState {
  const t = playerTrain(s);
  if (t.speed !== 0) return s;
  return { ...s, trains: s.trains.map((x) => (x.id !== t.id ? x : { ...x, vehicles: x.vehicles.map((v) => (isLoco(v.kind) ? { ...v, kind: loco } : v)) })) };
}

export function playerLoco(s: SandboxState): EngineId {
  return (locoOf(playerTrain(s))?.kind ?? 'kettle') as EngineId;
}
