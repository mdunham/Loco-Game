/** Save slot for the sandbox world (positions, switches, consists, controls). */
import { COAL_TRAIN_CARS, SANDBOX_NET, coalTrainSpot, v4Cuts } from '../content/sandboxSetup';
import { VEHICLES } from '../content/rollingStock';
import { FIRST_V4_JOB } from '../sim/sandbox/jobs';
import { SANDBOX_SCHEMA_VERSION, addCuts, type SandboxState } from '../sim/sandbox/physics';
import type { SlotDef } from './storage';
import { Checker } from './validate';

export const SANDBOX_KEY = 'loco-sandbox-v1';
/** Most vehicles a save may hold (the scene pools car meshes for this many). */
export const MAX_VEHICLES = 120;

export function validateSandbox(data: unknown): string[] {
  const c = new Checker('sandbox');
  const d = c.obj(data, '');
  if (!c.ok) return c.issues;
  c.num(d.schemaVersion, 'schemaVersion', { int: true, min: SANDBOX_SCHEMA_VERSION, max: SANDBOX_SCHEMA_VERSION });
  const sw = c.obj(d.switches, 'switches');
  for (const [k, v] of Object.entries(sw)) {
    if (!SANDBOX_NET.switches.has(k)) c.issues.push(`sandbox.switches has unknown switch "${k}"`);
    if (v !== 0 && v !== 1) c.issues.push(`sandbox.switches.${k} must be 0 or 1`);
  }
  const trains = c.arr(d.trains, 'trains');
  if (trains.length === 0 || trains.length > 120) c.issues.push('sandbox.trains must have 1-120 trains');
  const ids = new Set<number>();
  let vehicleCount = 0;
  trains.forEach((t, i) => {
    const o = c.obj(t, `trains[${i}]`);
    ids.add(c.num(o.id, `trains[${i}].id`, { int: true, min: 1 }));
    const vs = c.arr(o.vehicles, `trains[${i}].vehicles`);
    if (vs.length === 0) c.issues.push(`sandbox.trains[${i}] has no vehicles`);
    vs.forEach((v, j) => {
      const vo = c.obj(v, `trains[${i}].vehicles[${j}]`);
      c.num(vo.id, `trains[${i}].vehicles[${j}].id`, { int: true, min: 1 });
      c.str(vo.kind, `trains[${i}].vehicles[${j}].kind`, Object.keys(VEHICLES));
      c.bool(vo.reversed, `trains[${i}].vehicles[${j}].reversed`);
      vehicleCount++;
    });
    const f = c.obj(o.front, `trains[${i}].front`);
    const edge = c.str(f.edge, `trains[${i}].front.edge`);
    const e = SANDBOX_NET.edges.get(edge);
    if (!e) c.issues.push(`sandbox.trains[${i}].front.edge unknown "${edge}"`);
    c.num(f.s, `trains[${i}].front.s`, { min: 0, max: e ? e.length + 1e-6 : 0 });
    if (f.dir !== 1 && f.dir !== -1) c.issues.push(`sandbox.trains[${i}].front.dir must be 1 or -1`);
    c.num(o.speed, `trains[${i}].speed`, { min: -120, max: 120 });
    c.num(o.trainBrake, `trains[${i}].trainBrake`, { min: 0, max: 1 });
    c.num(o.indepBrake, `trains[${i}].indepBrake`, { min: 0, max: 1 });
    c.bool(o.handbrake, `trains[${i}].handbrake`);
    c.num(o.load, `trains[${i}].load`, { min: 0, max: 1 });
    c.num(o.dyn, `trains[${i}].dyn`, { min: 0, max: 1 });
    c.num(o.slack, `trains[${i}].slack`, { min: -10, max: 10 });
    c.num(o.slackVel, `trains[${i}].slackVel`, { min: -50, max: 50 });
  });
  if (vehicleCount > MAX_VEHICLES) c.issues.push('sandbox has too many vehicles');
  const player = c.num(d.playerTrain, 'playerTrain', { int: true, min: 1 });
  if (c.ok && !ids.has(player)) c.issues.push('sandbox.playerTrain does not exist');
  const ct = c.obj(d.controls, 'controls');
  c.num(ct.notch, 'controls.notch', { int: true, min: 0, max: 8 });
  if (ct.reverser !== -1 && ct.reverser !== 0 && ct.reverser !== 1) c.issues.push('sandbox.controls.reverser must be -1, 0 or 1');
  c.num(ct.trainBrake, 'controls.trainBrake', { min: 0, max: 1 });
  c.bool(ct.emergency, 'controls.emergency');
  c.num(ct.indep, 'controls.indep', { min: 0, max: 1 });
  c.bool(ct.sand, 'controls.sand');
  c.num(ct.dynamic, 'controls.dynamic', { min: 0, max: 1 });
  c.num(d.nextId, 'nextId', { int: true, min: 1 });
  const jobs = c.obj(d.jobs, 'jobs');
  c.num(jobs.index, 'jobs.index', { int: true, min: 0, max: 999 });
  c.num(jobs.done, 'jobs.done', { int: true, min: 0 });
  c.str(d.time, 'time', ['day', 'dusk', 'night']);
  return c.issues;
}

export const SANDBOX_SLOT: SlotDef<SandboxState> = {
  key: SANDBOX_KEY,
  currentVersion: SANDBOX_SCHEMA_VERSION,
  migrations: {
    // v1 → v2: switching jobs and time of day arrive; start at the first job, in daylight.
    1: (d) => ({ ...d, schemaVersion: 2, jobs: { index: 0, done: 0 }, time: 'day' }),
    // v2 → v3: engine load, dynamic brake and slack state arrive (all at rest), and the loaded
    // coal train appears at Black Ridge mine (its track is new, so nothing can be in the way).
    2: (d) => migrateV2(d),
    // v3 → v4: the railroad joins up (East line, north line, Hollis yard, Northgate, Ironworks,
    // power plant). Every v3 edge and switch keeps its id and shape, so trains stay where they
    // were; the new track gets its cars and the job list jumps to the first new job (done is kept).
    3: (d) => {
      const s = d as unknown as SandboxState;
      const withCars = addCuts(s, v4Cuts());
      return { ...withCars, schemaVersion: 4, jobs: { index: FIRST_V4_JOB, done: s.jobs.done } } as unknown as Record<string, unknown>;
    },
  },
  validate: validateSandbox,
};

function migrateV2(d: Record<string, unknown>): Record<string, unknown> {
  type T = { vehicles?: { id?: unknown }[] } & Record<string, unknown>;
  const trains = Array.isArray(d.trains) ? (d.trains as T[]).map((t) => ({ ...t, load: 0, dyn: 0, slack: 0, slackVel: 0 })) : [];
  let maxVid = 0;
  for (const t of trains) for (const v of t.vehicles ?? []) if (typeof v.id === 'number') maxVid = Math.max(maxVid, v.id);
  const nextId = typeof d.nextId === 'number' ? d.nextId : trains.length + 1;
  const coal = {
    id: nextId,
    vehicles: Array.from({ length: COAL_TRAIN_CARS }, (_, i) => ({ id: maxVid + 1 + i, kind: 'coal', reversed: false })),
    front: coalTrainSpot(),
    speed: 0, trainBrake: 0, indepBrake: 0, handbrake: true, load: 0, dyn: 0, slack: 0, slackVel: 0,
  };
  const controls = typeof d.controls === 'object' && d.controls !== null ? { ...(d.controls as object), dynamic: 0 } : d.controls;
  return { ...d, schemaVersion: 3, trains: [...trains, coal], nextId: nextId + 1, controls };
}
