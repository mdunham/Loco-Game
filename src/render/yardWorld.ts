/**
 * Static world for The Yard: ground, the 400 m loop of track, buildings and
 * scenery, all merged into two vertex-coloured geometries (track + scenery).
 */
import * as THREE from 'three';
import { MeshBuilder, groundPatch, makeRng, pick, range, smooth01, xf, type Rng } from './geom';
import { YARD_PALETTE as P } from './palette';
import { addTrack, type PathFn } from './track';
import { YARD_LOOP_LENGTH, YARD_LOOP_RADIUS as R, YARD_STRAIGHT as S, distanceToLoop, loopPoint } from './yardPath';

export const yardPath: PathFn = (d) => {
  const p = loopPoint(d);
  return { x: p.x, y: 0, z: p.z, heading: p.heading };
};

/** Engine-shed spur: from the shed door out toward the loop. */
const SHED = { x: -14, z: -6 };
const spurPath: PathFn = (d) => ({ x: SHED.x + 9 + d, y: 0, z: SHED.z, heading: 0 });

const EXCLUDE: { x: number; z: number; r: number }[] = [
  { x: 12, z: R + 13, r: 9 }, // water tower
  { x: SHED.x, z: SHED.z, r: 16 }, // shed
  { x: SHED.x + 20, z: SHED.z, r: 10 }, // spur
  { x: -4, z: -R - 8, r: 16 }, // depot + platform
];

const clear = (x: number, z: number, track = 10) =>
  distanceToLoop(x, z) > track && EXCLUDE.every((e) => Math.hypot(x - e.x, z - e.z) > e.r);

/** Gable roof: ridge along X. */
export function gable(b: MeshBuilder, len: number, width: number, height: number, color: string, x: number, y: number, z: number, ry = 0): void {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, height);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false });
  g.translate(0, 0, -len / 2);
  b.add(g, color, xf(x, y, z, 0, Math.PI / 2 + ry, 0));
}

export function tree(b: MeshBuilder, rng: Rng, x: number, y: number, z: number, colors: [string, string], trunk: string, scale = 1): void {
  const s = scale * range(rng, 0.8, 1.3);
  b.cyl(0.22 * s, 0.32 * s, 2.4 * s, 5, trunk, xf(x, y + 1.2 * s, z));
  b.ico(1.7 * s, pick(rng, colors), xf(x, y + 3.4 * s, z, rng(), rng(), 0, 1, 0.85, 1));
  b.ico(1.2 * s, pick(rng, colors), xf(x + 0.6 * s, y + 4.5 * s, z - 0.3 * s, rng(), rng(), 0));
}

export function pine(b: MeshBuilder, rng: Rng, x: number, y: number, z: number, colors: [string, string], trunk: string, scale = 1): void {
  const s = scale * range(rng, 0.8, 1.4);
  b.cyl(0.18 * s, 0.25 * s, 1.4 * s, 5, trunk, xf(x, y + 0.7 * s, z));
  b.cone(1.6 * s, 3.2 * s, 6, pick(rng, colors), xf(x, y + 2.6 * s, z, 0, rng() * 3, 0));
  b.cone(1.15 * s, 2.4 * s, 6, pick(rng, colors), xf(x, y + 4.2 * s, z, 0, rng() * 3, 0));
}

export function tuft(b: MeshBuilder, rng: Rng, x: number, y: number, z: number, colors: [string, string], scale = 1): void {
  const s = scale * range(rng, 0.6, 1.3);
  b.cone(0.35 * s, 0.9 * s, 3, pick(rng, colors), xf(x, y + 0.4 * s, z, range(rng, -0.2, 0.2), rng() * 3, range(rng, -0.2, 0.2)));
}

export function rock(b: MeshBuilder, rng: Rng, x: number, y: number, z: number, colors: [string, string], scale = 1): void {
  const s = scale * range(rng, 0.5, 1.4);
  b.add(new THREE.DodecahedronGeometry(s, 0), pick(rng, colors), xf(x, y + s * 0.25, z, rng() * 3, rng() * 3, rng() * 3, 1.2, 0.7, 1));
}

function yardHeight(x: number, z: number): number {
  const d = distanceToLoop(x, z);
  const near = smooth01((d - 10) / 40);
  const rolling = 1.6 * Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.017) + 1.0 * Math.sin(x * 0.045 - z * 0.03);
  const r = Math.hypot(x, z);
  const rim = smooth01((r - 180) / 140) * (8 + 5 * Math.sin(Math.atan2(z, x) * 5 + 0.7));
  return near * (rolling + rim);
}

export function buildYardTrack(): THREE.BufferGeometry {
  const b = new MeshBuilder();
  addTrack(b, yardPath, 0, YARD_LOOP_LENGTH, { step: 2, rng: makeRng(11) });
  addTrack(b, spurPath, 0, 14, { step: 2, rng: makeRng(12), tieOffset: 0.3 });
  // Buffer stop at the shed end of the spur
  b.box(0.4, 1.0, 2.2, '#9c3b2a', xf(SHED.x + 9.2, 0.9, SHED.z));
  return b.build();
}

export function buildYardScenery(): THREE.BufferGeometry {
  const rng = makeRng(2024);
  const b = new MeshBuilder();

  groundPatch(b, {
    x0: -560, x1: 560, z0: -560, z1: 560, segX: 56, segZ: 56,
    height: yardHeight,
    color: () => pick(rng, P.ground),
  });
  // Cinder apron along the track so the line reads against the grass
  for (let d = 0; d < YARD_LOOP_LENGTH; d += 4) {
    const p = loopPoint(d);
    b.box(4.4, 0.04, 4.2, '#a8916a', xf(p.x, 0.01, p.z, 0, p.heading, 0));
  }

  // Distant hills ring
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + rng() * 0.2;
    const r = range(rng, 330, 420);
    b.ico(1, pick(rng, P.far), xf(Math.cos(a) * r, -4, Math.sin(a) * r, 0, -a, 0, range(rng, 60, 100), range(rng, 16, 34), range(rng, 40, 60)), 1);
  }

  // Water tower
  {
    const x = 12;
    const z = R + 13;
    const wood = '#8a5a35';
    for (const [dx, dz] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]] as const) {
      b.cyl(0.22, 0.28, 7.2, 6, '#4a3626', xf(x + dx, 3.4, z + dz));
    }
    b.box(4.2, 0.2, 0.2, '#4a3626', xf(x, 3.2, z - 1.7));
    b.box(4.2, 0.2, 0.2, '#4a3626', xf(x, 3.2, z + 1.7));
    b.cyl(2.9, 2.9, 0.3, 12, '#4a3626', xf(x, 7.0, z));
    b.cyl(2.8, 2.8, 3.4, 12, wood, xf(x, 8.85, z));
    for (const y of [7.6, 8.85, 10.1]) b.cyl(2.86, 2.86, 0.12, 12, '#2f2620', xf(x, y, z));
    b.cone(3.2, 1.6, 12, '#5b3a25', xf(x, 11.35, z));
    b.box(0.35, 0.35, 3.4, '#3a2c22', xf(x, 7.6, z - 4.0, -0.5, 0, 0));
  }

  // Engine shed
  {
    const { x, z } = SHED;
    b.box(18, 6.5, 11, P.accent, xf(x, 3.0, z));
    b.box(18.2, 0.4, 11.2, '#e8dcc0', xf(x, 6.2, z));
    gable(b, 19, 12.2, 3.6, '#4a3b33', x, 6.4, z);
    b.box(0.2, 5.0, 4.4, '#2a211c', xf(x + 9.05, 2.5, z));
    b.box(0.22, 5.2, 0.3, '#e8dcc0', xf(x + 9.06, 2.6, z));
    for (const wx of [-5, 0, 5]) {
      for (const side of [-1, 1]) b.box(1.6, 1.4, 0.1, '#e9d9a6', xf(x + wx, 3.8, z + side * 5.52));
    }
    b.box(1.0, 2.2, 1.0, '#3a2f29', xf(x - 5, 8.7, z));
    // Hay bales and barrels
    for (let i = 0; i < 4; i++) b.cyl(0.8, 0.8, 1.2, 10, '#d7b660', xf(x - 4 + i * 1.9, 0.8, z + 8.5, Math.PI / 2, 0, 0));
    for (let i = 0; i < 3; i++) b.cyl(0.4, 0.4, 1.0, 8, '#5e6b6e', xf(x + 7 + i * 0.9, 0.5, z - 7));
  }

  // Depot and platform on the far straight
  {
    const x = -4;
    const z = -R - 9.5;
    b.box(12, 4.2, 6.5, '#d8c08e', xf(x, 2.0, z));
    b.box(12.1, 0.3, 6.6, '#6b3b22', xf(x, 0.3, z));
    gable(b, 13, 7.6, 2.4, '#6b3b22', x, 4.1, z);
    for (const wx of [-3.6, 0, 3.6]) b.box(1.2, 1.6, 0.1, '#2b3640', xf(x + wx, 2.4, z + 3.27));
    b.box(1.3, 2.6, 0.12, '#5a3a24', xf(x + 1.8, 1.3, z + 3.28));
    b.box(26, 0.85, 3.2, '#9d9586', xf(x, 0.42, -R - 3.7));
    b.box(26, 0.1, 0.3, '#e8dcc0', xf(x, 0.86, -R - 2.2));
    // Station sign
    for (const sx of [-1.6, 1.6]) b.box(0.15, 2.6, 0.15, '#3a2c22', xf(x + 9 + sx, 2.1, -R - 4.6));
    b.box(4.0, 0.9, 0.18, '#f1e6c8', xf(x + 9, 3.2, -R - 4.6));
    b.box(4.2, 0.12, 0.22, '#6b3b22', xf(x + 9, 3.7, -R - 4.6));
    // Platform lamps
    for (const lx of [-10, -2, 6]) {
      b.cyl(0.07, 0.09, 3.2, 5, '#2b2b2b', xf(x + lx, 2.4, -R - 4.8));
      b.box(0.4, 0.4, 0.4, '#ffe7a3', xf(x + lx, 4.1, -R - 4.8));
    }
  }

  // Telegraph poles along the near straight
  for (let px = -S / 2 - 20; px <= S / 2 + 20; px += 22) {
    if (Math.abs(px - 12) < 8) continue;
    b.cyl(0.12, 0.16, 7, 5, '#5e4430', xf(px, 3.5, R + 7));
    b.box(0.15, 0.15, 2.0, '#5e4430', xf(px, 6.5, R + 7));
  }

  // Fence posts with a top rail, outside the loop
  {
    let prev: THREE.Vector3 | null = null;
    for (let d = 0; d < YARD_LOOP_LENGTH; d += 6) {
      const p = loopPoint(d);
      const fx = p.x + Math.sin(p.heading) * 15;
      const fz = p.z + Math.cos(p.heading) * 15;
      if (!clear(fx, fz, 0)) {
        prev = null;
        continue;
      }
      b.box(0.22, 1.4, 0.22, '#7a5a3a', xf(fx, 0.6, fz));
      const cur = new THREE.Vector3(fx, 1.15, fz);
      if (prev) {
        const mid = prev.clone().add(cur).multiplyScalar(0.5);
        const len = prev.distanceTo(cur);
        const ang = Math.atan2(-(cur.z - prev.z), cur.x - prev.x);
        b.box(len, 0.12, 0.1, '#8a6a46', xf(mid.x, mid.y, mid.z, 0, ang, 0));
      }
      prev = cur;
    }
  }

  // Trees, rocks, grass tufts
  let placed = 0;
  for (let i = 0; i < 400 && placed < 55; i++) {
    const a = rng() * Math.PI * 2;
    const r = range(rng, 18, 260);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (!clear(x, z, 14)) continue;
    const y = yardHeight(x, z) - 0.2;
    if (rng() < 0.75) tree(b, rng, x, y, z, P.tree, P.trunk, r > 120 ? 1.6 : 1.1);
    else pine(b, rng, x, y, z, ['#5f7a3c', '#4e6a38'], P.trunk, 1.2);
    placed++;
  }
  for (let i = 0; i < 60; i++) {
    const x = range(rng, -200, 200);
    const z = range(rng, -200, 200);
    if (!clear(x, z, 6)) continue;
    rock(b, rng, x, yardHeight(x, z), z, P.rock);
  }
  for (let i = 0; i < 1400; i++) {
    const r = Math.sqrt(rng()) * 170;
    const a = rng() * Math.PI * 2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (!clear(x, z, 2.6)) continue;
    tuft(b, rng, x, yardHeight(x, z), z, P.grass);
  }

  return b.build();
}
