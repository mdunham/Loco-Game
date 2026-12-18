/**
 * The Yard loop: a rounded rectangle (two straights + two semicircles) whose
 * total length is exactly YARD_LOOP_LENGTH metres. Pure maths, no React.
 */
export const YARD_LOOP_RADIUS = 40;
export const YARD_LOOP_LENGTH = 400;
/** Length of each straight. */
export const YARD_STRAIGHT = (YARD_LOOP_LENGTH - 2 * Math.PI * YARD_LOOP_RADIUS) / 2;

export interface LoopPoint {
  x: number;
  z: number;
  /** Rotation about +Y for a +X-facing model. Travel direction = (cos h, 0, -sin h). */
  heading: number;
}

/** Point on the loop at `distance` metres (any real number; wraps). */
export function loopPoint(distance: number): LoopPoint {
  const L = YARD_LOOP_LENGTH;
  const R = YARD_LOOP_RADIUS;
  const S = YARD_STRAIGHT;
  let d = distance % L;
  if (d < 0) d += L;
  if (!Number.isFinite(d)) d = 0;
  const arc = Math.PI * R;
  if (d < S) return { x: -S / 2 + d, z: R, heading: 0 };
  d -= S;
  if (d < arc) {
    const t = d / R;
    return { x: S / 2 + R * Math.sin(t), z: R * Math.cos(t), heading: t };
  }
  d -= arc;
  if (d < S) return { x: S / 2 - d, z: -R, heading: Math.PI };
  d -= S;
  const t = Math.PI + d / R;
  return { x: -S / 2 + R * Math.sin(t), z: R * Math.cos(t), heading: t };
}

/** Approximate distance from (x, z) to the loop centreline. */
export function distanceToLoop(x: number, z: number): number {
  const dx = Math.max(Math.abs(x) - YARD_STRAIGHT / 2, 0);
  return Math.abs(Math.hypot(dx, z) - YARD_LOOP_RADIUS);
}
