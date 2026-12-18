/**
 * Switchback grade crisis: a short, deterministic climbing challenge.
 * The player modulates throttle and drops sand to keep the drivers biting
 * without stalling. Wet patches on the rail lower grip at seeded positions.
 */
import { DRIVERS } from '../content/drivers';
import { LOCOMOTIVES } from '../content/locomotives';
import type { DriverId, LocoId } from '../content/types';
import { createRng, nextFloat } from './rng';

export const GRADE_LENGTH = 600; // metres of steepest climb
const GRAVITY_DECEL = 0.55; // m/s^2 pulling back on the train
const ENTRY_SPEED = 6; // m/s at the foot of the grade
const SAND_DURATION = 4; // seconds
const SAND_GRIP = 0.25;

export interface WetPatch {
  start: number;
  end: number;
  gripLoss: number;
}

export interface GradeState {
  position: number;
  speed: number;
  time: number;
  slipping: boolean;
  slipTime: number;
  slips: number;
  sandLeft: number;
  sandUsed: number;
  sandTimer: number;
  patches: WetPatch[];
  status: 'climbing' | 'summit' | 'stalled';
}

export interface GradeInput {
  throttle: number;
  /** Edge-triggered: true on the frame the sand button is pressed. */
  sand: boolean;
}

export function gradePatches(seed: number): WetPatch[] {
  const rng = createRng((seed ^ 0x9e3779b9) >>> 0);
  const out: WetPatch[] = [];
  let at = 90;
  while (at < GRADE_LENGTH - 60) {
    const len = 30 + nextFloat(rng) * 50;
    out.push({ start: at, end: at + len, gripLoss: 0.15 + nextFloat(rng) * 0.2 });
    at += len + 80 + nextFloat(rng) * 90;
  }
  return out;
}

export function newGrade(seed: number, sand: number): GradeState {
  return {
    position: 0, speed: ENTRY_SPEED, time: 0, slipping: false, slipTime: 0, slips: 0,
    sandLeft: sand, sandUsed: 0, sandTimer: 0, patches: gradePatches(seed), status: 'climbing',
  };
}

export function onWetPatch(g: GradeState): boolean {
  return g.patches.some((p) => g.position >= p.start && g.position <= p.end);
}

export function gripAt(g: GradeState, loco: LocoId, driver: DriverId): number {
  const base = LOCOMOTIVES[loco].grip + DRIVERS[driver].gripBonus;
  const wet = g.patches.find((p) => g.position >= p.start && g.position <= p.end);
  return base - (wet ? wet.gripLoss : 0) + (g.sandTimer > 0 ? SAND_GRIP : 0);
}

/** Throttle above this fraction makes the wheels slip right now. */
export function slipThreshold(g: GradeState, loco: LocoId, driver: DriverId): number {
  return Math.min(1, gripAt(g, loco, driver) / LOCOMOTIVES[loco].power);
}

export function stepGrade(g0: GradeState, input: GradeInput, loco: LocoId, driver: DriverId, dt: number): GradeState {
  if (g0.status !== 'climbing') return g0;
  const g: GradeState = { ...g0 };
  const d = Math.min(Math.max(dt, 0), 0.1);
  if (input.sand && g.sandLeft > 0 && g.sandTimer <= 0) {
    g.sandLeft -= 1;
    g.sandUsed += 1;
    g.sandTimer = SAND_DURATION;
  }
  g.sandTimer = Math.max(0, g.sandTimer - d);
  const throttle = Math.max(0, Math.min(1, input.throttle));
  const threshold = slipThreshold(g, loco, driver);
  const wasSlipping = g.slipping;
  // Once slipping, you must back off well below the threshold to regain grip.
  g.slipping = wasSlipping ? throttle > threshold * 0.8 : throttle > threshold;
  if (g.slipping && !wasSlipping) g.slips += 1;
  if (g.slipping) g.slipTime += d;
  const power = LOCOMOTIVES[loco].power;
  const effort = throttle * power * (g.slipping ? 0.25 : 1);
  const accel = effort * 2.0 - GRAVITY_DECEL;
  g.speed = Math.min(12, g.speed + accel * d);
  g.position += Math.max(0, g.speed) * d;
  g.time += d;
  if (g.position >= GRADE_LENGTH) g.status = 'summit';
  else if (g.speed <= 0) {
    g.speed = 0;
    g.status = 'stalled';
  }
  return g;
}

/** A scripted driver, used by the economy simulator and tests. skill < 1 rides below the slip line. */
export function autoDrive(seed: number, sand: number, loco: LocoId, driver: DriverId, skill = 0.92): GradeState {
  let g = newGrade(seed, sand);
  const dt = 1 / 30;
  for (let i = 0; i < 30 * 240 && g.status === 'climbing'; i++) {
    const th = slipThreshold(g, loco, driver);
    const wantSand = th < 0.45 && g.sandTimer <= 0 && g.sandLeft > 0;
    const throttle = g.slipping ? th * 0.7 : Math.min(1, th * skill);
    g = stepGrade(g, { throttle, sand: wantSand }, loco, driver, dt);
  }
  return g;
}

export interface CrisisClimbResult {
  slips: number;
  slipTime: number;
  sandUsed: number;
  summit: boolean;
}

export function climbResult(g: GradeState): CrisisClimbResult {
  return { slips: g.slips, slipTime: Math.round(g.slipTime * 10) / 10, sandUsed: g.sandUsed, summit: g.status === 'summit' };
}
