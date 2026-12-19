/**
 * Procedural track: ballast bed, two box-section rails and timber ties, all
 * appended to a MeshBuilder so the whole track is a single draw call.
 * Units are ~metres. The rail top sits at RAIL_TOP above the path's y.
 */
import * as THREE from 'three';
import { MeshBuilder, makeRng, type Rng } from './geom';

export const GAUGE = 1.5;
export const BALLAST_TOP = 0.28;
export const TIE_TOP = 0.42;
export const RAIL_TOP = 0.57;
const RAIL_W = 0.13;

export const TRACK_COLORS = {
  ballast: '#8b8172',
  rail: '#b9b4ab',
  railSide: '#5b5249',
  ties: ['#6b4a30', '#5e412b', '#77543a', '#634632'] as const,
};

export interface PathPoint {
  x: number;
  y: number;
  z: number;
  /** Rotation about +Y to apply to a +X-facing model. Direction = (cos h, 0, -sin h). */
  heading: number;
}

export type PathFn = (d: number) => PathPoint;

export const straightPath: PathFn = (d) => ({ x: d, y: 0, z: 0, heading: 0 });

type Profile = [number, number][];

/** Sweep a cross-section profile (lateral, y) along a path. Profile must run clockwise (lat right, y up). */
function sweep(path: PathFn, from: number, to: number, step: number, profile: Profile): number[] {
  const out: number[] = [];
  const n = Math.max(1, Math.ceil((to - from) / step));
  let prev: THREE.Vector3[] | null = null;
  for (let i = 0; i <= n; i++) {
    const p = path(from + ((to - from) * i) / n);
    const lx = Math.sin(p.heading);
    const lz = Math.cos(p.heading);
    const ring = profile.map(([lat, y]) => new THREE.Vector3(p.x + lx * lat, p.y + y, p.z + lz * lat));
    if (prev) {
      for (let j = 0; j < profile.length - 1; j++) {
        const a = prev[j] as THREE.Vector3;
        const b = prev[j + 1] as THREE.Vector3;
        const c = ring[j + 1] as THREE.Vector3;
        const d = ring[j] as THREE.Vector3;
        out.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
        out.push(a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z);
      }
    }
    prev = ring;
  }
  return out;
}

export interface TrackOptions {
  step?: number;
  ballast?: boolean;
  rails?: boolean;
  ties?: boolean;
  tieSpacing?: number;
  /** Offset of the first tie from `from`. */
  tieOffset?: number;
  rng?: Rng;
  ballastColor?: THREE.ColorRepresentation;
}

export function addTrack(b: MeshBuilder, path: PathFn, from: number, to: number, opts: TrackOptions = {}): void {
  const step = opts.step ?? 2;
  if (opts.ballast !== false) {
    b.tris(
      sweep(path, from, to, step, [[-1.75, -0.05], [-1.2, BALLAST_TOP], [1.2, BALLAST_TOP], [1.75, -0.05]]),
      opts.ballastColor ?? TRACK_COLORS.ballast,
    );
  }
  if (opts.rails !== false) {
    for (const side of [-1, 1]) {
      const o = (side * GAUGE) / 2;
      const w = RAIL_W / 2;
      b.tris(sweep(path, from, to, step, [[o - w, TIE_TOP], [o - w, RAIL_TOP - 0.03]]), TRACK_COLORS.railSide);
      b.tris(sweep(path, from, to, step, [[o - w, RAIL_TOP - 0.03], [o - w, RAIL_TOP], [o + w, RAIL_TOP], [o + w, RAIL_TOP - 0.03]]), TRACK_COLORS.rail);
      b.tris(sweep(path, from, to, step, [[o + w, RAIL_TOP - 0.03], [o + w, TIE_TOP]]), TRACK_COLORS.railSide);
    }
  }
  if (opts.ties !== false) {
    // Ties are the bulk of the track, so they are written as raw triangles
    // (top, sides and ends; no bottom) instead of one BoxGeometry each.
    const rng = opts.rng ?? makeRng(7);
    const spacing = opts.tieSpacing ?? 0.8;
    const pos: number[] = [];
    const col: number[] = [];
    const c = new THREE.Color();
    const y0 = BALLAST_TOP - 0.01;
    const y1 = TIE_TOP + 0.01;
    for (let d = from + (opts.tieOffset ?? spacing / 2); d < to; d += spacing) {
      const p = path(d);
      c.set(TRACK_COLORS.ties[Math.floor(rng() * TRACK_COLORS.ties.length) % TRACK_COLORS.ties.length] as string);
      const h = p.heading + (rng() - 0.5) * 0.06;
      const fx = Math.cos(h) * 0.15;
      const fz = -Math.sin(h) * 0.15;
      const lx = Math.sin(h) * 1.3;
      const lz = Math.cos(h) * 1.3;
      // Corners: a = back-left, b = front-left, c = front-right, d = back-right (left = -lateral).
      const q = [
        [p.x - fx - lx, p.z - fz - lz], [p.x + fx - lx, p.z + fz - lz],
        [p.x + fx + lx, p.z + fz + lz], [p.x - fx + lx, p.z - fz + lz],
      ] as const;
      const top = (i: number) => [q[i]![0], p.y + y1, q[i]![1]];
      const bot = (i: number) => [q[i]![0], p.y + y0, q[i]![1]];
      const quad = (A: number[], B: number[], C: number[], D: number[]) => pos.push(...A, ...B, ...C, ...A, ...C, ...D);
      quad(top(0), top(3), top(2), top(1));
      quad(bot(1), top(1), top(2), bot(2)); // front
      quad(bot(3), top(3), top(0), bot(0)); // back
      quad(bot(0), top(0), top(1), bot(1)); // left end
      quad(bot(2), top(2), top(3), bot(3)); // right end
      for (let k = 0; k < 30; k++) col.push(c.r, c.g, c.b);
    }
    b.coloredTris(pos, col);
  }
}
