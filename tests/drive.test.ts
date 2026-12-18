import { describe, expect, it } from 'vitest';
import { LOCOMOTIVES, LOCO_ORDER } from '../src/content/locomotives';
import { clamp01, stepDrive, type DriveSpec, type DriveState } from '../src/sim/drive';

const spec: DriveSpec = LOCOMOTIVES.road.yard;
const rest: DriveState = { position: 0, speed: 0 };

function run(state: DriveState, input: { throttle: number; brake: number }, steps: number, dt = 1 / 60, s = spec) {
  let st = state;
  for (let i = 0; i < steps; i++) st = stepDrive(st, input, s, dt);
  return st;
}

describe('drive: stepDrive', () => {
  it('throttle accelerates from standstill and moves forward', () => {
    const a = stepDrive(rest, { throttle: 1, brake: 0 }, spec, 0.05);
    expect(a.speed).toBeCloseTo(spec.accel * 0.05, 10);
    expect(a.position).toBeGreaterThan(0);
    const b = run(rest, { throttle: 1, brake: 0 }, 120);
    expect(b.speed).toBeGreaterThan(a.speed);
  });

  it('more throttle means more acceleration', () => {
    const half = run(rest, { throttle: 0.5, brake: 0 }, 60);
    const full = run(rest, { throttle: 1, brake: 0 }, 60);
    expect(full.speed).toBeGreaterThan(half.speed);
  });

  it('brake decelerates', () => {
    const moving: DriveState = { position: 100, speed: 10 };
    const next = stepDrive(moving, { throttle: 0, brake: 1 }, spec, 0.05);
    expect(next.speed).toBeLessThan(10);
    expect(next.speed).toBeCloseTo(10 - (spec.brake + spec.drag * 10) * 0.05, 10);
  });

  it('coasting decays via drag', () => {
    const next = run({ position: 0, speed: 10 }, { throttle: 0, brake: 0 }, 60);
    expect(next.speed).toBeLessThan(10);
    expect(next.speed).toBeGreaterThan(0);
  });

  it('speed never goes negative (brake from rest, long braking)', () => {
    expect(stepDrive(rest, { throttle: 0, brake: 1 }, spec, 0.1).speed).toBe(0);
    const stopped = run({ position: 50, speed: 3 }, { throttle: 0, brake: 1 }, 600);
    expect(stopped.speed).toBe(0);
    expect(stopped.position).toBeGreaterThanOrEqual(50);
  });

  it('speed is capped at maxSpeed for every locomotive', () => {
    for (const id of LOCO_ORDER) {
      const s = LOCOMOTIVES[id].yard;
      const fast = run(rest, { throttle: 1, brake: 0 }, 60 * 600, 1 / 60, s);
      expect(fast.speed).toBeLessThanOrEqual(s.maxSpeed);
      // starting above max is clamped back down
      expect(stepDrive({ position: 0, speed: s.maxSpeed * 2 }, { throttle: 1, brake: 0 }, s, 0.1).speed).toBeLessThanOrEqual(s.maxSpeed);
    }
  });

  it('dt spikes are clamped to 0.1s (tab switch)', () => {
    const big = stepDrive(rest, { throttle: 1, brake: 0 }, spec, 30);
    const capped = stepDrive(rest, { throttle: 1, brake: 0 }, spec, 0.1);
    expect(big).toEqual(capped);
  });

  it('negative dt is treated as zero', () => {
    const s: DriveState = { position: 10, speed: 5 };
    expect(stepDrive(s, { throttle: 1, brake: 0 }, spec, -1)).toEqual(s);
  });

  it('inputs are clamped to 0..1', () => {
    const over = stepDrive(rest, { throttle: 5, brake: -3 }, spec, 0.05);
    const norm = stepDrive(rest, { throttle: 1, brake: 0 }, spec, 0.05);
    expect(over).toEqual(norm);
    expect(clamp01(-0.5)).toBe(0);
    expect(clamp01(0.25)).toBe(0.25);
    expect(clamp01(2)).toBe(1);
  });

  it('is pure and deterministic', () => {
    const s = Object.freeze({ position: 1, speed: 2 });
    const a = stepDrive(s, { throttle: 0.7, brake: 0.1 }, spec, 1 / 60);
    const b = stepDrive(s, { throttle: 0.7, brake: 0.1 }, spec, 1 / 60);
    expect(a).toEqual(b);
    expect(s).toEqual({ position: 1, speed: 2 });
  });
});
