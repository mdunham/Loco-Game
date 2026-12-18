/** Save slot for the sandbox world (positions, switches, consists, controls). */
import { SANDBOX_NET } from '../content/sandboxSetup';
import { VEHICLES } from '../content/rollingStock';
import { SANDBOX_SCHEMA_VERSION, type SandboxState } from '../sim/sandbox/physics';
import type { SlotDef } from './storage';
import { Checker } from './validate';

export const SANDBOX_KEY = 'loco-sandbox-v1';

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
  if (trains.length === 0 || trains.length > 60) c.issues.push('sandbox.trains must have 1-60 trains');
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
  });
  if (vehicleCount > 60) c.issues.push('sandbox has too many vehicles');
  const player = c.num(d.playerTrain, 'playerTrain', { int: true, min: 1 });
  if (c.ok && !ids.has(player)) c.issues.push('sandbox.playerTrain does not exist');
  const ct = c.obj(d.controls, 'controls');
  c.num(ct.notch, 'controls.notch', { int: true, min: 0, max: 8 });
  if (ct.reverser !== -1 && ct.reverser !== 0 && ct.reverser !== 1) c.issues.push('sandbox.controls.reverser must be -1, 0 or 1');
  c.num(ct.trainBrake, 'controls.trainBrake', { min: 0, max: 1 });
  c.bool(ct.emergency, 'controls.emergency');
  c.num(ct.indep, 'controls.indep', { min: 0, max: 1 });
  c.bool(ct.sand, 'controls.sand');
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
  },
  validate: validateSandbox,
};
