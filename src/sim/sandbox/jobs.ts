/**
 * Switching jobs: "spot N cars of a kind at an industry". A job is done when
 * enough matching cars stand still inside the industry and are not coupled to
 * your engine. Jobs come from a fixed list in order; a job that is already
 * satisfied when it comes up is skipped. Pure and deterministic.
 */
import { VEHICLES, isLoco, type CarKind } from '../../content/rollingStock';
import { INDUSTRIES, type Industry } from '../../content/sandboxLayout';
import type { Network } from './network';
import { placeVehicles, type SandboxState } from './physics';

export interface JobDef {
  kind: CarKind;
  count: number;
  industry: string;
}

export const JOBS: JobDef[] = [
  { kind: 'tank', count: 2, industry: 'oil' },
  { kind: 'boxcar', count: 2, industry: 'elevator' },
  { kind: 'hopper', count: 2, industry: 'coldwater' },
  { kind: 'flat', count: 1, industry: 'quarry' },
  { kind: 'boxcar', count: 3, industry: 'coldwater' },
  { kind: 'hopper', count: 3, industry: 'quarry' },
  { kind: 'tank', count: 2, industry: 'yard' },
  { kind: 'caboose', count: 1, industry: 'coldwater' },
  { kind: 'hopper', count: 2, industry: 'elevator' },
  { kind: 'flat', count: 2, industry: 'oil' },
  // v4: the north line, Hollis, Northgate and Ironworks
  { kind: 'coach', count: 3, industry: 'platform' },
  { kind: 'gondola', count: 2, industry: 'scrap' },
  { kind: 'tank', count: 3, industry: 'chemical' },
  { kind: 'reefer', count: 2, industry: 'cold' },
  { kind: 'flat', count: 2, industry: 'lumber' },
  { kind: 'hopper', count: 3, industry: 'power' },
  { kind: 'grain', count: 2, industry: 'elevator' },
  { kind: 'boxcar', count: 3, industry: 'hollis3' },
  { kind: 'caboose', count: 1, industry: 'hollis2' },
  { kind: 'gondola', count: 3, industry: 'lumber' },
  { kind: 'reefer', count: 2, industry: 'platform' },
  { kind: 'tank', count: 2, industry: 'hollis2' },
];

/** First job added with the v4 railroad (v3 saves jump here so the new places show up). */
export const FIRST_V4_JOB = 10;

export interface JobsState {
  /** Index into JOBS of the current job. */
  index: number;
  done: number;
}

export const newJobs = (): JobsState => ({ index: 0, done: 0 });

export function industryOf(id: string): Industry {
  return INDUSTRIES.find((i) => i.id === id)!;
}

/** How many matching cars are spotted for a job right now. */
export function jobProgress(net: Network, s: SandboxState, job: JobDef): number {
  const ind = industryOf(job.industry);
  let n = 0;
  for (const t of s.trains) {
    if (t.id === s.playerTrain && t.vehicles.some((v) => isLoco(v.kind))) continue;
    if (Math.abs(t.speed) > 0.05) continue;
    for (const p of placeVehicles(net, s.switches, t)) {
      if (p.vehicle.kind !== job.kind) continue;
      if (p.loc.edge === ind.edge && p.loc.s >= ind.from && p.loc.s <= ind.to) n++;
    }
  }
  return n;
}

/** Cars of a kind that exist in the world. */
function carsOfKind(s: SandboxState, kind: CarKind): number {
  return s.trains.reduce((a, t) => a + t.vehicles.filter((v) => v.kind === kind).length, 0);
}

/** First job from `from` (wrapping) that is possible and not already satisfied. */
export function nextJobIndex(net: Network, s: SandboxState, from: number): number {
  for (let k = 0; k < JOBS.length; k++) {
    const i = (from + k) % JOBS.length;
    const j = JOBS[i]!;
    if (carsOfKind(s, j.kind) >= j.count && jobProgress(net, s, j) < j.count) return i;
  }
  return from % JOBS.length;
}

/** Checks the current job; returns the new jobs state and whether one was just completed. */
export function checkJobs(net: Network, s: SandboxState, jobs: JobsState): { jobs: JobsState; completed: JobDef | null } {
  const job = JOBS[jobs.index % JOBS.length]!;
  if (jobProgress(net, s, job) < job.count) return { jobs, completed: null };
  const done = jobs.done + 1;
  return { jobs: { index: nextJobIndex(net, s, jobs.index + 1), done }, completed: job };
}

export function describeJob(job: JobDef): string {
  const name = VEHICLES[job.kind].name.toLowerCase();
  const plural = job.count === 1 ? name : name === 'caboose' ? 'cabooses' : name === 'coach' ? 'coaches' : `${name}s`;
  return `Spot ${job.count} ${plural} at ${industryOf(job.industry).name}`;
}

