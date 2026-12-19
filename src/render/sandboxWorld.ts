/**
 * Static geometry for the sandbox: terrain that follows the track, track for
 * every edge, buffer stops, station, yard shed, quarry and scenery. Also the
 * freight-car models. Everything is merged into a few vertex-coloured meshes.
 */
import * as THREE from 'three';
import type { CarKind } from '../content/rollingStock';
import { VEHICLES } from '../content/rollingStock';
import { crossingSpots } from '../sim/sandbox/crossings';
import { poseAt, type Network } from '../sim/sandbox/network';
import { MeshBuilder, groundPatch, makeRng, pick, range, smooth01, xf } from './geom';
import { YARD_PALETTE as P } from './palette';
import { addTrack, GAUGE, RAIL_TOP, type PathFn } from './track';
import { gable, pine, rock, tree, tuft } from './yardWorld';

export const WORLD_BOUNDS = { x0: -1260, x1: 1360, z0: -900, z1: 540 };

/** Static geometry is split into square tiles this big so off-screen parts are culled. */
export const TILE = 450;

interface TrackIndex {
  cell: number;
  grid: Map<string, { x: number; z: number; y: number }[]>;
}

function indexTrack(net: Network): TrackIndex {
  const cell = 25;
  const grid = new Map<string, { x: number; z: number; y: number }[]>();
  for (const [id, e] of net.edges) {
    for (let s = 0; s <= e.length; s += 4) {
      const p = poseAt(net, id, s);
      const k = `${Math.floor(p.x / cell)},${Math.floor(p.z / cell)}`;
      let list = grid.get(k);
      if (!list) grid.set(k, (list = []));
      list.push({ x: p.x, z: p.z, y: p.y });
    }
  }
  return { cell, grid };
}

function nearestTrack(ix: TrackIndex, x: number, z: number, reach = 3): { d: number; y: number } {
  const cx = Math.floor(x / ix.cell);
  const cz = Math.floor(z / ix.cell);
  let best = { d: Infinity, y: 0 };
  for (let i = -reach; i <= reach; i++) {
    for (let j = -reach; j <= reach; j++) {
      const list = ix.grid.get(`${cx + i},${cz + j}`);
      if (!list) continue;
      for (const p of list) {
        const d = Math.hypot(p.x - x, p.z - z);
        if (d < best.d) best = { d, y: p.y };
      }
    }
  }
  return best;
}

function hills(x: number, z: number): number {
  const base = 5 * Math.sin(x / 95) * Math.cos(z / 120) + 3 * Math.sin((x + z) / 63) + 2 * Math.cos((x - 2 * z) / 140);
  // Higher ground to the north (the summit side), and a ridge ring at the edges.
  const north = Math.max(0, (-z - 100) / 40);
  const edge = Math.max(0, Math.hypot(x / 1330, (z + 180) / 730) - 0.9) * 120;
  return base + north + edge + 4;
}

export function makeHeightFn(net: Network) {
  const ix = indexTrack(net);
  return (x: number, z: number): number => {
    const t = nearestTrack(ix, x, z);
    const h = hills(x, z);
    if (!Number.isFinite(t.d)) return h;
    const formation = t.y - 0.05;
    const k = smooth01((t.d - 5) / 45);
    return formation + (h - formation) * k;
  };
}

/**
 * Split a merged, non-indexed geometry into square tiles by triangle centroid,
 * so each tile is its own mesh and the camera culls the ones it can't see.
 */
export function splitIntoTiles(geo: THREE.BufferGeometry, size = TILE): THREE.BufferGeometry[] {
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const col = geo.getAttribute('color');
  const buckets = new Map<string, number[]>();
  for (let t = 0; t < pos.count; t += 3) {
    const cx = (pos.getX(t) + pos.getX(t + 1) + pos.getX(t + 2)) / 3;
    const cz = (pos.getZ(t) + pos.getZ(t + 1) + pos.getZ(t + 2)) / 3;
    const k = `${Math.floor(cx / size)},${Math.floor(cz / size)}`;
    let list = buckets.get(k);
    if (!list) buckets.set(k, (list = []));
    list.push(t);
  }
  const out: THREE.BufferGeometry[] = [];
  for (const tris of buckets.values()) {
    const n = tris.length * 3;
    const p = new Float32Array(n * 3);
    const nn = new Float32Array(n * 3);
    const c = new Float32Array(n * 3);
    let o = 0;
    for (const t of tris) {
      for (let v = t; v < t + 3; v++) {
        p[o] = pos.getX(v); p[o + 1] = pos.getY(v); p[o + 2] = pos.getZ(v);
        nn[o] = nor.getX(v); nn[o + 1] = nor.getY(v); nn[o + 2] = nor.getZ(v);
        c[o] = col.getX(v); c[o + 1] = col.getY(v); c[o + 2] = col.getZ(v);
        o += 3;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.computeBoundingSphere();
    out.push(g);
  }
  geo.dispose();
  return out;
}

export function buildSandboxTrack(net: Network): THREE.BufferGeometry {
  const b = new MeshBuilder();
  const rng = makeRng(77);
  for (const [id, e] of net.edges) {
    const path: PathFn = (d) => {
      const p = poseAt(net, id, d);
      return { x: p.x, y: p.y, z: p.z, heading: p.heading };
    };
    addTrack(b, path, 0, e.length, { step: 3, tieSpacing: 1.2, rng });
  }
  // Buffer stops at every dead end.
  for (const [id, l] of net.links) {
    const n = net.nodes.get(id)!;
    const dead = l.fwd.length === 0 ? 'fwd' : l.back.length === 0 ? 'back' : null;
    if (!dead) continue;
    const h = dead === 'fwd' ? n.heading : n.heading + Math.PI;
    const dx = Math.cos(h);
    const dz = -Math.sin(h);
    const x = n.x + dx * 1.2;
    const z = n.z + dz * 1.2;
    b.box(0.8, 1.4, 3.0, '#3b2a20', xf(x, n.y + 0.9, z, 0, h, 0));
    b.box(0.5, 0.5, 2.4, '#d8c040', xf(x - dx * 0.5, n.y + 1.2, z - dz * 0.5, 0, h, 0));
    b.box(1.6, 0.25, 0.25, '#3b2a20', xf(x + dx * 0.6, n.y + 0.5, z + dz * 0.6 + 0.9, 0, h, 0));
  }
  return b.build();
}

/** Building plots (x0, x1, z0, z1) where no trees or rocks grow. */
const KEEP_CLEAR: [number, number, number, number][] = [
  [410, 470, -756, -730], [-520, -240, -752, -728], [1040, 1345, -385, -225],
  [-1075, -960, -445, -255], [918, 955, -125, -5],
];

export function buildSandboxScenery(net: Network, height: (x: number, z: number) => number): THREE.BufferGeometry {
  const b = new MeshBuilder();
  const rng = makeRng(4242);
  const ix = indexTrack(net);
  const { x0, x1, z0, z1 } = WORLD_BOUNDS;
  groundPatch(b, {
    x0, x1, z0, z1, segX: 210, segZ: 116,
    height,
    color: (x, _y, z) => {
      const d = nearestTrack(ix, x, z, 1).d;
      return d < 4.5 ? '#a8916a' : pick(rng, P.ground);
    },
  });

  // Station at Ember Tank (inside the loop, north of M2).
  const st = net.nodes.get('M2')!;
  b.box(90, 0.9, 6, '#b9a88a', xf(st.x, st.y + 0.45, st.z - 5.2));
  b.box(18, 5, 8, P.accent, xf(st.x, st.y + 3.2, st.z - 13));
  gable(b, 19, 9.4, 3, '#4a3b33', st.x, st.y + 5.6, st.z - 13);
  b.box(3.5, 0.6, 0.2, '#e8dcc0', xf(st.x, st.y + 4.4, st.z - 8.85));
  // Water tower near the station.
  {
    const x = st.x + 60;
    const z = st.z - 10;
    const y = st.y;
    for (const [dx, dz] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]] as const) b.cyl(0.22, 0.28, 7.2, 6, '#4a3626', xf(x + dx, y + 3.4, z + dz));
    b.cyl(2.8, 2.8, 3.4, 12, '#8a5a35', xf(x, y + 8.85, z));
    b.cone(3.2, 1.6, 12, '#5b3a25', xf(x, y + 11.35, z));
  }
  // Engine shed beside the yard.
  {
    const x = -335;
    const z = 60;
    const y = height(x, z);
    b.box(14, 7, 30, '#7a4a32', xf(x, y + 3.5, z));
    gable(b, 30.5, 15, 3.5, '#4a3b33', x, y + 7, z, Math.PI / 2);
  }
  // Quarry: rock faces and a loading chute at the end of the branch.
  {
    const q = net.nodes.get('Q3')!;
    for (let i = 0; i < 14; i++) rock(b, rng, q.x + range(rng, -30, 60), q.y + range(rng, -1, 2), q.z - range(rng, 15, 45), ['#a99b86', '#8c7f6c'], range(rng, 3, 7));
    b.box(6, 0.6, 6, '#5f402a', xf(q.x + 30, q.y + 6, q.z - 6));
    for (const [dx, dz] of [[-2.6, -2.6], [2.6, -2.6], [-2.6, 2.6], [2.6, 2.6]] as const) b.box(0.4, 6, 0.4, '#4a3626', xf(q.x + 30 + dx, q.y + 3, q.z - 6 + dz));
    b.wedge(6, 4, 5, '#6b4a30', xf(q.x + 30, q.y + 8, q.z - 6));
  }
  // Coldwater: a little town south of the line, and the grain elevator at the spur.
  {
    const ce = net.nodes.get('CE')!;
    const town: [number, number, number, number, string][] = [
      [-60, 30, 10, 8, '#9a6a45'], [-40, 34, 8, 10, '#7f8a6a'], [-20, 30, 12, 9, '#b08a5a'],
      [5, 36, 9, 7, '#8a5a40'], [-90, 40, 14, 10, '#a37a52'], [-120, 30, 8, 8, '#6f7a8a'],
    ];
    for (const [dx, dz, w, d, c] of town) {
      const x = ce.x + dx;
      const z = ce.z + dz;
      const y = height(x, z);
      const h = 4 + (Math.abs(dx) % 3);
      b.box(w, h, d, c, xf(x, y + h / 2, z));
      gable(b, w + 0.6, d + 0.6, 2.2, '#4a3b33', x, y + h, z);
    }
    // Team-track platform
    b.box(60, 1.0, 5, '#b9a88a', xf(ce.x - 30, ce.y + 0.5, ce.z + 5.5));
    const el = net.nodes.get('EL2')!;
    const ex = el.x - 30;
    const ez = el.z - 9;
    for (let i = 0; i < 4; i++) b.cyl(3.2, 3.2, 22, 14, '#d8d2c4', xf(ex - 10 + i * 6.6, el.y + 11, ez - 3));
    b.box(8, 30, 8, '#c9c1b0', xf(ex + 18, el.y + 15, ez - 3));
    gable(b, 9, 9, 3, '#6b5a4a', ex + 18, el.y + 30, ez - 3);
    b.box(30, 1.2, 4, '#7a6a58', xf(ex, el.y + 9, ez + 3));
  }
  // Oil dock at the end of the wye tail: storage tanks and a loading rack.
  {
    const o = net.nodes.get('WT2')!;
    for (const [dx, dz, r] of [[-60, -22, 9], [-35, -24, 7], [-80, -26, 6]] as const) {
      const x = o.x + dx;
      const z = o.z + dz;
      const y = height(x, z);
      b.cyl(r, r, 8, 16, '#d9d4c8', xf(x, y + 4, z));
      b.cyl(r * 0.9, r, 0.8, 16, '#b8b2a4', xf(x, y + 8.4, z));
    }
    b.box(50, 0.4, 2, '#5a5550', xf(o.x - 40, o.y + 4.2, o.z - 4.5));
    for (let k = 0; k < 6; k++) b.box(0.3, 4.2, 0.3, '#5a5550', xf(o.x - 62 + k * 9, o.y + 2.1, o.z - 4.5));
  }
  // Black Ridge mine: a flood loader over the loaded track, silos, a headframe and coal piles.
  {
    const k = net.nodes.get('KL1')!;
    const lx = k.x - 70;
    const lz = k.z;
    const y = k.y;
    for (const dz of [-3.6, 3.6]) for (const dx of [-2.5, 2.5]) b.box(0.5, 9, 0.5, '#4d4a46', xf(lx + dx, y + 4.5, lz + dz));
    b.box(7, 3.2, 9, '#6e6a64', xf(lx, y + 10.6, lz));
    b.box(1.6, 1.4, 1.6, '#2a2826', xf(lx, y + 8.3, lz)); // chute
    b.cone(1.2, 1.2, 8, '#2a2826', xf(lx, y + 7.3, lz, Math.PI));
    // Conveyor up to the loader and two storage silos beside the track.
    b.box(46, 1.1, 1.6, '#55524d', xf(lx - 25, y + 8.8, lz - 18, 0, -0.38, 0.28));
    for (const [dx, dz, r] of [[-30, -30, 6], [-14, -30, 6]] as const) {
      const x = lx + dx;
      const z = lz + dz;
      b.cyl(r, r, 20, 16, '#bdb7ab', xf(x, height(x, z) + 10, z));
      b.cone(r + 0.3, 2.4, 16, '#8a8478', xf(x, height(x, z) + 21.2, z));
    }
    // Headframe and winding house.
    {
      const x = k.x - 250;
      const z = k.z + 52;
      const hy = height(x, z);
      for (const [dx, dz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]] as const) b.box(0.6, 24, 0.6, '#5b3f2c', xf(x + dx * (1 - 0.3), hy + 12, z + dz * (1 - 0.3), dz * 0.03, 0, -dx * 0.03));
      b.box(7, 0.6, 7, '#5b3f2c', xf(x, hy + 24, z));
      for (const dz of [-1.5, 1.5]) b.cylX(1.8, 0.3, 14, '#3a3633', x, hy + 25.6, z + dz);
      b.box(16, 7, 12, '#7d6a58', xf(x + 22, hy + 3.5, z + 6));
      gable(b, 16.6, 12.6, 2.4, '#4a3b33', x + 22, hy + 7, z + 6);
    }
    // Coal piles south of the empties track.
    for (const [dx, dz, r] of [[-160, 48, 12], [-120, 58, 9], [-200, 62, 8], [-90, 46, 7]] as const) {
      const x = k.x + dx;
      const z = k.z + dz;
      b.cone(r, r * 0.55, 10, '#1a1817', xf(x, height(x, z) + r * 0.27, z));
    }
  }
  // Hollis classification yard: yard office south of the main, light towers along the north edge.
  {
    const ox = 440;
    const oz = -744;
    const y = 14;
    b.box(16, 4.5, 7, '#8a6a4a', xf(ox, y + 2.25, oz));
    gable(b, 16.6, 7.6, 2, '#4a3b33', ox, y + 4.5, oz);
    b.box(4, 2.6, 4, '#8a6a4a', xf(ox + 5, y + 5.8, oz)); // tower cab for the yardmaster
    b.box(4.6, 0.3, 4.6, '#4a3b33', xf(ox + 5, y + 7.25, oz));
    for (const x of [280, 440, 600]) {
      b.cyl(0.25, 0.35, 22, 6, '#6e6a64', xf(x, y + 11, -824));
      b.box(3.2, 1.2, 0.8, '#3a3836', xf(x, y + 22, -823));
    }
  }
  // Northgate station: side platform and station house south of platform 1, an island platform
  // with a canopy between platforms 1 and 2.
  {
    const y = 16;
    const cx = -380;
    b.box(230, 0.9, 6, '#b9a88a', xf(cx, y + 0.45, -755));
    b.box(220, 0.9, 12.4, '#b9a88a', xf(cx, y + 0.45, -768));
    for (let x = cx - 90; x <= cx + 90; x += 15) b.cyl(0.18, 0.18, 4, 6, '#4a3b33', xf(x, y + 2.9, -768));
    b.box(190, 0.3, 8, '#7a3b2a', xf(cx, y + 5, -768));
    b.box(34, 7, 11, '#a5714a', xf(cx, y + 3.5, -743));
    gable(b, 35, 11.6, 3.4, '#4a3b33', cx, y + 7, -743);
    b.box(5, 6, 5, '#a5714a', xf(cx, y + 11.5, -743)); // clock tower
    b.cone(4, 4, 4, '#4a3b33', xf(cx, y + 16.5, -743, 0, Math.PI / 4, 0));
    b.cyl(1.2, 1.2, 0.2, 12, '#f2efe6', xf(cx, y + 12, -745.6, Math.PI / 2, 0, 0));
  }
  // Ironworks: lumber mill (north), scrap yard (middle), chemical plant (south).
  {
    const y = 6;
    b.box(70, 9, 16, '#8a6a48', xf(1165, y + 4.5, -358));
    gable(b, 70.6, 16.6, 3.5, '#4a3b33', 1165, y + 9, -358, 0);
    b.cyl(0.9, 0.9, 16, 8, '#6e6a64', xf(1120, y + 13, -362));
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3 - (i % 2); j++) b.cylX(0.55, 12, 7, '#9a7048', 1245 + i * 0.1, y + 0.6 + j * 1.05, -356 + i * 1.2 + (j % 2) * 0.5);
    for (let i = 0; i < 5; i++) b.cylX(0.5, 11, 7, '#7e5a3a', 1225, y + 0.55, -364 + i * 1.05);
    for (const [x, z, r] of [[1285, -300, 9], [1300, -314, 6], [1272, -286, 6], [1310, -292, 5]] as const) b.cone(r, r * 0.7, 7, '#6a4e3a', xf(x, y + r * 0.33, z));
    b.box(1.4, 14, 1.4, '#c7942f', xf(1268, y + 7, -316));
    b.box(16, 1.2, 1.2, '#c7942f', xf(1262, y + 14, -316));
    for (const [x, r] of [[1150, 7], [1180, 6], [1206, 6], [1232, 5]] as const) {
      b.cyl(r, r, 13, 14, '#d9d4c8', xf(x, y + 6.5, -240));
      b.cyl(r * 0.6, r, 1.2, 14, '#b8b2a4', xf(x, y + 13.6, -240));
    }
    b.box(130, 0.5, 0.5, '#8a8f94', xf(1195, y + 5.5, -254));
    for (let x = 1135; x <= 1255; x += 15) b.box(0.3, 5.5, 0.3, '#8a8f94', xf(x, y + 2.75, -254));
  }
  // Power plant beside its spur on the west line: turbine hall, stack, cooling tower, coal pile.
  {
    const y = height(-1040, -370);
    b.box(32, 18, 46, '#9a8f80', xf(-1045, y + 9, -370));
    gable(b, 46.6, 32.6, 4, '#4a4440', -1045, y + 18, -370, Math.PI / 2);
    b.cyl(2.2, 3.2, 60, 12, '#b8b2a4', xf(-1030, y + 30, -415));
    for (const k of [0, 1]) b.cyl(1.8 + 0.5 * k, 1.8 + 0.5 * k, 1, 12, '#b8232f', xf(-1030, y + 52 + k * 4, -415));
    b.cyl(11, 15, 30, 18, '#cfcac0', xf(-985, height(-985, -320) + 15, -320));
    for (const [x, z, r] of [[-1066, -300, 13], [-1062, -280, 9]] as const) b.cone(r, r * 0.6, 9, '#1a1817', xf(x, y + r * 0.25, z));
  }
  // Cold storage: a long white warehouse with a loading dock along the spur.
  {
    const y = 2.5;
    b.box(20, 9, 110, '#e6e1d2', xf(935, y + 4.5, -65));
    b.box(3.4, 1.1, 110, '#9a948a', xf(923.3, y + 0.55, -65));
    b.box(21, 0.5, 111, '#6f7a8a', xf(935, y + 9.25, -65));
    for (let z = -110; z <= -20; z += 30) b.box(3, 2.4, 3, '#8a9aa8', xf(940, y + 10.7, z));
  }
  // Lookout: a little stone shelter inside the wye.
  {
    const w = net.nodes.get('WA')!;
    const x = w.x;
    const z = w.z + 100;
    const y = height(x, z);
    b.box(6, 3, 5, '#9a9286', xf(x, y + 1.5, z));
    gable(b, 6.6, 5.6, 1.6, '#5a4a3e', x, y + 3, z);
  }
  // Grade crossings: a road across the track with crossbuck posts.
  for (const c of crossingSpots(net)) {
    const ax = Math.cos(c.heading + Math.PI / 2);
    const az = -Math.sin(c.heading + Math.PI / 2);
    for (let t = -90; t < 90; t += 4) {
      const xa = c.x + ax * t;
      const za = c.z + az * t;
      const xb = c.x + ax * (t + 4);
      const zb = c.z + az * (t + 4);
      const ya = Math.abs(t) < 4 ? c.y + 0.12 : height(xa, za) + 0.08;
      const yb = Math.abs(t + 4) < 4 ? c.y + 0.12 : height(xb, zb) + 0.08;
      const mx = (xa + xb) / 2;
      const mz = (za + zb) / 2;
      const pitch = Math.atan2(yb - ya, 4);
      b.box(4.2, 0.12, 6.5, Math.abs(t) < 6 ? '#5b5248' : '#6e6255', xf(mx, (ya + yb) / 2, mz, 0, c.heading + Math.PI / 2, pitch, 1, 1, 1));
    }
    for (const side of [-1, 1]) {
      // Posts stand on the road's right-hand side, facing the traffic.
      const px = c.x + ax * side * 6 + Math.cos(c.heading) * side * 4.5;
      const pz = c.z + az * side * 6 - Math.sin(c.heading) * side * 4.5;
      b.cyl(0.12, 0.14, 4.4, 8, '#e8e4dc', xf(px, c.y + 2.2, pz));
      for (const r of [0.6, -0.6]) b.box(2.4, 0.32, 0.06, '#f2efe6', xf(px, c.y + 3.9, pz, r, c.heading, 0));
      b.box(1.3, 0.4, 0.3, '#1d1b1a', xf(px, c.y + 3.1, pz, 0, c.heading, 0));
    }
  }

  // Labels as signboards at named nodes.
  for (const n of net.nodes.values()) {
    if (!n.label || n.id === 'M2') continue;
    const lx = Math.sin(n.heading) * 5;
    const lz = Math.cos(n.heading) * 5;
    b.box(0.2, 2.6, 0.2, '#3a2c22', xf(n.x + lx, n.y + 1.3, n.z + lz));
    b.box(0.15, 0.9, 2.8, '#e8dcc0', xf(n.x + lx, n.y + 2.5, n.z + lz, 0, n.heading + Math.PI / 2, 0));
  }

  // Trees, tufts and rocks away from the track.
  const place = (n: number, minD: number, fn: (x: number, y: number, z: number) => void) => {
    for (let i = 0; i < n; i++) {
      const x = range(rng, x0 + 20, x1 - 20);
      const z = range(rng, z0 + 20, z1 - 20);
      if (nearestTrack(ix, x, z, 1).d < minD) continue;
      if (KEEP_CLEAR.some(([ax, bx, az, bz]) => x > ax && x < bx && z > az && z < bz)) continue;
      fn(x, height(x, z), z);
    }
  };
  place(420, 14, (x, y, z) => (z < -150 ? pine(b, rng, x, y, z, P.tree, P.trunk, range(rng, 0.9, 1.6)) : tree(b, rng, x, y, z, P.tree, P.trunk, range(rng, 0.8, 1.4))));
  place(1000, 6, (x, y, z) => tuft(b, rng, x, y, z, P.grass, range(rng, 0.8, 1.6)));
  place(140, 10, (x, y, z) => rock(b, rng, x, y, z, P.rock, range(rng, 0.6, 2)));
  return b.build();
}

/** Simple, recognisable freight cars. Origin rail-top centre, facing +X. */
export function buildCar(kind: CarKind): THREE.BufferGeometry {
  const b = new MeshBuilder();
  const spec = VEHICLES[kind];
  const L = spec.length - 0.6;
  const c = spec.color;
  const dark = '#1f1c1a';
  // Underframe, bogies and couplers.
  b.box(L, 0.35, 2.4, dark, xf(0, 1.0, 0));
  for (const s of [-1, 1]) {
    const bx = s * (L / 2 - 2);
    b.box(2.4, 0.5, GAUGE + 0.5, '#2b2825', xf(bx, 0.55, 0));
    for (const ax of [-0.7, 0.7]) for (const wz of [-GAUGE / 2, GAUGE / 2]) b.cyl(0.42, 0.42, 0.12, 10, '#3a3633', xf(bx + ax, 0.42, wz, Math.PI / 2, 0, 0));
    b.box(0.6, 0.25, 0.3, dark, xf(s * (L / 2 + 0.25), 1.0, 0));
  }
  switch (kind) {
    case 'boxcar':
      b.box(L, 2.9, 2.9, c, xf(0, 2.65, 0));
      b.box(L + 0.05, 0.12, 3.0, '#5e2a1b', xf(0, 4.12, 0));
      for (const z of [-1.46, 1.46]) b.box(2.4, 2.5, 0.06, '#6e2e1e', xf(0, 2.5, z));
      break;
    case 'hopper':
      b.box(L, 1.6, 2.9, c, xf(0, 2.8, 0));
      b.wedge(L * 0.45, 1.0, 2.6, c, xf(-L * 0.22, 1.6, 0, 0, Math.PI, 0));
      b.wedge(L * 0.45, 1.0, 2.6, c, xf(L * 0.22, 1.6, 0));
      b.box(L - 0.4, 0.5, 2.6, '#7d6b55', xf(0, 3.55, 0));
      break;
    case 'tank':
      b.cylX(1.35, L - 0.8, 16, c, 0, 2.55, 0);
      b.cyl(0.5, 0.5, 0.5, 10, c, xf(0, 4.0, 0));
      b.box(L - 1, 0.1, 0.1, '#bbb', xf(0, 3.95, 1.1));
      break;
    case 'flat':
      b.box(L, 0.25, 2.8, c, xf(0, 1.3, 0));
      b.box(L * 0.35, 1.1, 2.2, '#8a7a5c', xf(-L * 0.2, 1.95, 0));
      b.box(L * 0.3, 0.8, 2.0, '#5b6a73', xf(L * 0.22, 1.8, 0));
      break;
    case 'gondola':
      // Low open car with ribbed sides and a load of scrap showing over the top.
      b.box(L, 1.4, 3.0, c, xf(0, 2.0, 0));
      for (let x = -L / 2 + 0.8; x <= L / 2 - 0.6; x += 1.4) for (const z of [-1.52, 1.52]) b.box(0.12, 1.4, 0.06, '#3d4630', xf(x, 2.0, z));
      b.box(L - 0.5, 0.3, 2.7, '#5a4436', xf(0, 2.6, 0));
      for (const x of [-L * 0.3, 0, L * 0.28]) b.ico(0.8, '#6a4e3a', xf(x, 2.8, 0, x, 1, 0, 1.6, 0.45, 1.2));
      break;
    case 'grain':
      // Covered hopper: rounded roof with hatches, three bays underneath.
      b.box(L, 2.6, 3.0, c, xf(0, 2.95, 0));
      b.cylX(1.5, L, 12, c, 0, 4.1, 0);
      b.box(L - 1, 0.2, 0.7, '#9a8f78', xf(0, 5.55, 0));
      for (const bx of [-L * 0.3, 0, L * 0.3]) for (const sx of [-1, 1]) b.box(1.7, 0.1, 2.6, c, xf(bx + sx * 0.6, 1.35, 0, 0, 0, sx * 0.75));
      break;
    case 'reefer':
      // Refrigerator car: white insulated box with a plug door and an end cooling unit.
      b.box(L, 3.0, 2.9, c, xf(0, 2.7, 0));
      b.box(L + 0.05, 0.12, 3.0, '#b8b2a4', xf(0, 4.25, 0));
      for (const z of [-1.47, 1.47]) b.box(2.6, 2.6, 0.06, '#cfc9b8', xf(0, 2.6, z));
      for (const z of [-1.48, 1.48]) b.box(L - 1, 0.35, 0.04, '#2f5a8a', xf(0, 3.6, z));
      b.box(0.5, 1.6, 2.2, '#6e6a64', xf(L / 2 - 0.4, 3.0, 0));
      break;
    case 'coach': {
      // Passenger coach: long green body, window band, roof and end vestibules.
      b.box(L, 2.8, 3.0, c, xf(0, 2.7, 0));
      b.cylX(1.55, L - 0.2, 12, '#3a3a38', 0, 3.6, 0);
      b.box(L - 0.3, 0.3, 2.9, '#3a3a38', xf(0, 4.05, 0));
      for (let x = -L / 2 + 2.2; x <= L / 2 - 2.2; x += 1.6) for (const z of [-1.52, 1.52]) b.box(1.0, 0.8, 0.05, '#ffe7a3', xf(x, 3.15, z));
      for (const z of [-1.53, 1.53]) b.box(L - 0.4, 0.12, 0.04, '#d8c040', xf(0, 2.55, z));
      for (const sx of [-1, 1]) b.box(0.5, 2.6, 2.2, '#2a2826', xf(sx * (L / 2 - 0.2), 2.6, 0));
      break;
    }
    case 'coal': {
      // Loaded unit-train hopper: tall ribbed sides, sloped bays below, a heaped load of coal.
      const body = '#3f3a36';
      b.box(L, 2.3, 3.0, body, xf(0, 2.95, 0));
      for (let x = -L / 2 + 0.6; x <= L / 2 - 0.5; x += 1.05) for (const z of [-1.52, 1.52]) b.box(0.12, 2.3, 0.06, '#2e2a27', xf(x, 2.95, z));
      b.box(L + 0.04, 0.14, 3.06, '#2e2a27', xf(0, 4.12, 0));
      for (const bx of [-L * 0.3, 0, L * 0.3]) {
        for (const sx of [-1, 1]) b.box(1.5, 0.1, 2.6, body, xf(bx + sx * 0.55, 1.4, 0, 0, 0, sx * 0.75));
        b.box(0.6, 0.25, 1.4, '#2a2623', xf(bx, 0.95, 0));
      }
      for (const hx of [-L * 0.3, 0, L * 0.3]) b.ico(1.0, '#121110', xf(hx, 4.15, 0, 0, hx, 0, 2.2, 0.55, 1.4));
      b.box(L - 0.4, 0.3, 2.8, '#171514', xf(0, 4.0, 0));
      b.box(0.5, 0.3, 0.08, '#e8e4dc', xf(L * 0.35, 2.2, 1.53)); // reporting-mark patch
      break;
    }
    case 'caboose':
      b.box(L, 2.6, 2.7, c, xf(0, 2.45, 0));
      b.box(L * 0.35, 1.1, 2.1, c, xf(0, 4.3, 0));
      b.box(L + 0.3, 0.12, 2.9, '#3a2a20', xf(0, 3.8, 0));
      for (const x of [-L * 0.25, 0, L * 0.25]) for (const z of [-1.36, 1.36]) b.box(0.8, 0.7, 0.05, '#ffe7a3', xf(x, 2.9, z));
      break;
  }
  return b.build();
}

export { RAIL_TOP };
