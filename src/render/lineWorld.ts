/**
 * Geometry for the campaign travel view (LineScene): endless recycled chunks
 * of ground + ties + scenery per terrain, a static rail/underlay layer, and a
 * slow parallax backdrop. Chunk content is periodic in X so copies tile.
 */
import * as THREE from 'three';
import { MeshBuilder, groundPatch, makeRng, pick, range, smooth01, xf, type Rng } from './geom';
import { TERRAIN_PALETTES, type Terrain, type TerrainPalette } from './palette';
import { addTrack, straightPath } from './track';
import { gable, pine, rock, tree, tuft } from './yardWorld';

export const CHUNK_LEN = 120;
export const BACK_LEN = 420;
const W = (k: number) => (Math.PI * 2 * k) / CHUNK_LEN;
const TERRAIN_SEED: Record<Terrain, number> = { prairie: 101, grade: 202, trestle: 303, river: 404, badlands: 505 };

/** Ground height in chunk-local coordinates (periodic in x over CHUNK_LEN). Track runs along z = 0. */
export function lineHeight(terrain: Terrain, x: number, z: number): number {
  switch (terrain) {
    case 'prairie': {
      if (z < -6) {
        return smooth01((-z - 6) / 30) * (1.2 * Math.sin(W(2) * x + z * 0.05) + 0.8 * Math.cos(W(3) * x - z * 0.07) + 1.2) + (z < -90 ? (-z - 90) * 0.12 : 0);
      }
      if (z > 5) return -smooth01((z - 5) / 20) * 0.6 + 0.3 * Math.sin(W(4) * x) * smooth01((z - 8) / 10);
      return 0;
    }
    case 'grade': {
      if (z < -5) return (-z - 5) * 0.32 + smooth01((-z - 5) / 20) * (1.5 * Math.sin(W(3) * x + z * 0.1) + 1.0 * Math.sin(W(5) * x));
      if (z > 4) return Math.max(-7, -(z - 4) * 0.25 + 0.3 * Math.sin(W(4) * x));
      return 0;
    }
    case 'trestle': {
      const floor = -10 + 0.5 * Math.sin(W(2) * x + z * 0.2);
      if (z < -22) return Math.min(16, floor + (-z - 22) * 0.55 + 1.2 * Math.sin(W(3) * x) * smooth01((-z - 22) / 10));
      if (z > 20) return floor + (z - 20) * 0.45;
      return floor;
    }
    case 'river': {
      if (z < -36) return -0.3 + smooth01((-z - 36) / 30) * (1.2 + 0.8 * Math.sin(W(3) * x)) + (z < -100 ? (-z - 100) * 0.08 : 0);
      if (z < -10) return -1.6;
      if (z < -4) return -1.6 * smooth01((-z - 4) / 6);
      if (z > 5) return 0.25 * Math.sin(W(4) * x) * smooth01((z - 8) / 10);
      return 0;
    }
    case 'badlands': {
      if (z < -8) return smooth01((-z - 8) / 25) * (0.8 * Math.sin(W(3) * x) + 0.6 * Math.cos(W(2) * x + z * 0.04) + 0.6);
      if (z > 6) return 0.3 * Math.sin(W(5) * x) * smooth01((z - 8) / 8);
      return 0;
    }
  }
}

function groundColor(p: TerrainPalette, rng: Rng, terrain: Terrain) {
  return (_x: number, y: number, z: number) => {
    if (terrain === 'trestle' && y < -8.5) return pick(rng, ['#7d6a48', '#8a7550', '#6f5e40'] as const);
    if (terrain === 'river' && z < -8 && z > -38 && y < -0.8) return '#8f8566';
    if (terrain === 'grade' && y > 8 && rng() < 0.35) return pick(rng, p.rock);
    if (terrain === 'badlands' && rng() < 0.25) return pick(rng, p.rock);
    return pick(rng, p.ground);
  };
}

function butte(b: MeshBuilder, rng: Rng, p: TerrainPalette, x: number, y: number, z: number, scale: number): void {
  let r = range(rng, 8, 14) * scale;
  let h = y;
  const layers = 3 + Math.floor(rng() * 3);
  for (let i = 0; i < layers; i++) {
    const lh = range(rng, 2.5, 5) * scale;
    const top = r * range(rng, 0.82, 0.95);
    b.cyl(top, r, lh, 7, i % 2 === 0 ? (p.rock[0] as string) : (p.rock[1] as string), xf(x, h + lh / 2, z, 0, i * 0.3, 0));
    h += lh;
    r = i === layers - 2 ? top * 0.98 : top;
  }
}

/** One scrolling chunk, x in [-CHUNK_LEN/2, CHUNK_LEN/2]. */
export function buildLineChunk(terrain: Terrain): THREE.BufferGeometry {
  const p = TERRAIN_PALETTES[terrain];
  const rng = makeRng(TERRAIN_SEED[terrain]);
  const b = new MeshBuilder();
  const half = CHUNK_LEN / 2;
  const h = (x: number, z: number) => lineHeight(terrain, x, z);

  groundPatch(b, { x0: -half, x1: half, z0: -150, z1: 45, segX: 12, segZ: 26, height: h, color: groundColor(p, rng, terrain) });
  // Ties scroll with the chunk; rails are static and uniform.
  addTrack(b, straightPath, -half, half, { ballast: false, rails: false, tieSpacing: 0.8, tieOffset: 0.4, rng });

  const scatter = (n: number, z0: number, z1: number, fn: (x: number, y: number, z: number) => void, keepOff = 3) => {
    for (let i = 0; i < n; i++) {
      const x = range(rng, -half, half);
      const z = range(rng, z0, z1);
      if (Math.abs(z) < keepOff) continue;
      fn(x, h(x, z), z);
    }
  };

  switch (terrain) {
    case 'prairie': {
      scatter(320, -95, 40, (x, y, z) => tuft(b, rng, x, y, z, p.grass));
      scatter(7, -80, -22, (x, y, z) => tree(b, rng, x, y - 0.2, z, p.tree, p.trunk, 1.3));
      // Fence along the far side, telegraph line on the near side
      for (let x = -half; x < half; x += 6) b.box(0.2, 1.4, 0.2, '#7a5a3a', xf(x, 0.6, -8));
      for (const y of [0.8, 1.2]) b.box(CHUNK_LEN, 0.1, 0.08, '#8a6a46', xf(0, y, -8));
      for (let x = -half + 10; x < half; x += 30) {
        b.cyl(0.12, 0.16, 7, 5, '#5e4430', xf(x, 3.5, -11));
        b.box(0.15, 0.15, 2.0, '#5e4430', xf(x, 6.5, -11));
      }
      b.box(CHUNK_LEN, 0.04, 0.04, '#3a3430', xf(0, 6.6, -10.4));
      b.box(CHUNK_LEN, 0.04, 0.04, '#3a3430', xf(0, 6.6, -11.6));
      for (let i = 0; i < 5; i++) b.cyl(0.8, 0.8, 1.2, 10, '#d7b660', xf(range(rng, -40, 40), 0.75, range(rng, -40, -18), Math.PI / 2, rng() * 3, 0));
      // Windmill
      {
        const x = 24;
        const z = -48;
        const y = h(x, z);
        for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) b.cyl(0.08, 0.1, 9, 4, '#6e655c', xf(x + dx * 0.7, y + 4.5, z + dz * 0.7, dz * 0.08, 0, -dx * 0.08));
        for (let k = 0; k < 6; k++) b.box(0.3, 2.6, 0.06, '#d8d0c0', xf(x, y + 9.5, z + 0.9, 0, 0, (k * Math.PI) / 3));
        b.box(0.1, 1.2, 1.4, '#b8502a', xf(x - 1.4, y + 9.5, z));
      }
      break;
    }
    case 'grade': {
      scatter(60, -110, -9, (x, y, z) => pine(b, rng, x, y - 0.2, z, p.tree, p.trunk, 1.3));
      scatter(40, -90, -6, (x, y, z) => rock(b, rng, x, y, z, p.rock, 1.6));
      scatter(14, 12, 40, (x, y, z) => pine(b, rng, x, y - 0.2, z, p.tree, p.trunk, 1.0));
      scatter(120, -40, 30, (x, y, z) => tuft(b, rng, x, y, z, p.grass));
      // Rock cutting face right behind the track
      for (let x = -half; x < half; x += 4) b.add(new THREE.DodecahedronGeometry(2.2, 0), pick(rng, p.rock), xf(x + range(rng, -1, 1), range(rng, 0.2, 1.4), -7.5, rng() * 3, rng() * 3, 0, 1.3, 1.0, 0.8));
      break;
    }
    case 'trestle': {
      // Bents every 5 m (periodic), timber colour
      const wood = '#7a5434';
      const woodDark = '#5f402a';
      for (let x = -half + 2.5; x < half; x += 5) {
        const ground = -11;
        const top = -0.4;
        const hgt = top - ground;
        b.box(0.45, 0.35, 4.0, woodDark, xf(x, -0.25, 0));
        for (const zc of [-0.6, 0.6]) b.box(0.3, hgt, 0.3, wood, xf(x, ground + hgt / 2, zc));
        for (const side of [-1, 1]) {
          const lean = Math.atan2(1.2, hgt);
          b.box(0.3, hgt / Math.cos(lean), 0.3, wood, xf(x, ground + hgt / 2, side * 1.9, side * lean, 0, 0));
        }
        for (const y of [-3.8, -7.4]) b.box(0.22, 0.22, 4.4 + (-y / hgt) * 2, woodDark, xf(x, y, 0));
        const brace = Math.atan2(3.4, 4.2);
        for (const s of [-1, 1]) b.box(0.14, 5.3, 0.14, woodDark, xf(x + 0.18, -5.6, 0, s * brace, 0, 0));
      }
      scatter(40, -110, -26, (x, y, z) => pine(b, rng, x, y - 0.2, z, p.tree, p.trunk, 1.3));
      scatter(30, -100, -18, (x, y, z) => rock(b, rng, x, y, z, p.rock, 1.5));
      scatter(18, -16, 18, (x, y, z) => rock(b, rng, x, y, z, p.rock, 0.8), 4);
      scatter(10, 24, 42, (x, y, z) => pine(b, rng, x, y - 0.2, z, p.tree, p.trunk, 0.9));
      break;
    }
    case 'river': {
      scatter(200, -4, 40, (x, y, z) => tuft(b, rng, x, y, z, p.grass));
      scatter(60, -10, -7, (x, y, z) => b.cone(0.12, 1.6, 3, pick(rng, ['#7f9a3e', '#94a84a'] as const), xf(x, y + 0.6, z, range(rng, -0.2, 0.2), 0, range(rng, -0.2, 0.2))), 0);
      scatter(60, -40, -36, (x, y, z) => b.cone(0.12, 1.6, 3, pick(rng, ['#7f9a3e', '#94a84a'] as const), xf(x, y + 0.6, z, range(rng, -0.2, 0.2), 0, range(rng, -0.2, 0.2))), 0);
      scatter(18, -80, -42, (x, y, z) => tree(b, rng, x, y - 0.2, z, p.tree, p.trunk, 1.6));
      scatter(4, 12, 35, (x, y, z) => tree(b, rng, x, y - 0.2, z, p.tree, p.trunk, 1.2));
      // Water glints drift with the chunk
      for (let i = 0; i < 40; i++) b.box(range(rng, 0.6, 1.8), 0.02, 0.12, '#d9ecf4', xf(range(rng, -half, half), -0.52, range(rng, -34, -11)));
      // A little dock
      b.box(6, 0.2, 2, '#7a5a3a', xf(-20, -0.35, -11));
      for (const dx of [-2.6, 0, 2.6]) b.cyl(0.12, 0.12, 2, 5, '#5e4430', xf(-20 + dx, -1, -12));
      break;
    }
    case 'badlands': {
      scatter(4, -125, -55, (x, y, z) => butte(b, rng, p, x, y - 1, z, range(rng, 0.8, 1.4)));
      scatter(10, -50, -14, (x, y, z) => {
        // Hoodoo: stacked pillars with a cap rock
        const s = range(rng, 0.6, 1.2);
        b.cyl(0.9 * s, 1.3 * s, 3 * s, 6, p.rock[0], xf(x, y + 1.5 * s, z));
        b.cyl(0.7 * s, 0.9 * s, 2 * s, 6, p.rock[1], xf(x, y + 4 * s, z));
        b.cyl(1.2 * s, 1.0 * s, 0.6 * s, 6, '#7a4a34', xf(x, y + 5.3 * s, z));
      });
      scatter(60, -60, 40, (x, y, z) => b.ico(range(rng, 0.35, 0.7), pick(rng, p.grass), xf(x, y + 0.2, z, 0, 0, 0, 1.3, 0.7, 1.3)));
      scatter(40, -80, 40, (x, y, z) => rock(b, rng, x, y, z, p.rock, 0.8));
      // Bleached fence posts, half fallen
      for (let x = -half; x < half; x += 9) b.box(0.18, 1.2, 0.18, '#b8a58a', xf(x, 0.5, 8, 0, 0, range(rng, -0.25, 0.25)));
      break;
    }
  }
  return b.build();
}

/** Non-scrolling layer: rails (+ ballast / trestle deck), water, and a deep underlay. */
export function buildLineStatic(terrain: Terrain): THREE.BufferGeometry {
  const p = TERRAIN_PALETTES[terrain];
  const b = new MeshBuilder();
  const span = 500;
  addTrack(b, straightPath, -span, span, { step: span, ties: false, ballast: terrain !== 'trestle' });
  b.box(span * 3, 0.1, span * 3, p.ground[1], xf(0, -14, -span));
  if (terrain === 'trestle') {
    for (const z of [-0.55, 0.55]) b.box(span * 2, 0.42, 0.36, '#5f402a', xf(0, 0.0, z));
    for (const z of [-1.2, 1.2]) b.box(span * 2, 0.25, 0.2, '#5f402a', xf(0, -5.2, z));
    b.box(span * 2, 0.05, 10, p.water, xf(0, -9.5, -7));
  }
  if (terrain === 'river') b.box(span * 2, 0.05, 30, p.water, xf(0, -0.56, -23));
  return b.build();
}

/** Slow parallax backdrop, x in [-BACK_LEN/2, BACK_LEN/2]. */
export function buildLineBackdrop(terrain: Terrain): THREE.BufferGeometry {
  const p = TERRAIN_PALETTES[terrain];
  const rng = makeRng(TERRAIN_SEED[terrain] + 9);
  const b = new MeshBuilder();
  const half = BACK_LEN / 2;
  const n = 9;
  for (let i = 0; i < n; i++) {
    const x = -half + (i + 0.5) * (BACK_LEN / n) + range(rng, -10, 10);
    const z = range(rng, -230, -320);
    const col = pick(rng, p.far);
    switch (terrain) {
      case 'grade':
      case 'trestle': {
        const r = range(rng, 45, 80);
        const ht = range(rng, 70, 120);
        b.cone(r, ht, 6, col, xf(x, ht / 2 - 6, z, 0, rng() * 3, 0));
        if (terrain === 'grade') b.cone(r * 0.32, ht * 0.32, 6, '#f2f1ea', xf(x, ht - 6 - ht * 0.16 + 0.5, z, 0, rng() * 3, 0));
        break;
      }
      case 'badlands': {
        const r = range(rng, 30, 55);
        const ht = range(rng, 22, 40);
        b.cyl(r * 0.85, r, ht, 8, col, xf(x, ht / 2 - 4, z, 0, rng() * 3, 0));
        b.cyl(r * 0.86, r * 0.86, 3, 8, p.rock[1], xf(x, ht * 0.65 - 4, z, 0, rng() * 3, 0));
        break;
      }
      default: {
        b.ico(1, col, xf(x, -6, z, 0, rng() * 3, 0, range(rng, 50, 80), range(rng, 14, 28), range(rng, 30, 50)), 1);
        if (terrain === 'prairie' && i === 4) {
          // Distant grain elevator
          b.box(8, 26, 8, '#b9a88a', xf(x, 13, z + 60));
          gable(b, 8.5, 8.5, 4, '#7a6a58', x, 26, z + 60);
        }
      }
    }
  }
  return b.build();
}
