/**
 * Imperative locomotive rig: procedural body (one merged vertex-coloured mesh),
 * instanced wheels that spin, and cheap pooled particles (stack smoke, slip
 * smoke, sparks). Origin is rail-top centre, model faces +X, gauge 1.5.
 *
 * Draw calls: body 1 + wheels 1 + smoke 1 (only while puffs alive) + sparks 1
 * (only while slipping). Only the body casts a shadow.
 */
import * as THREE from 'three';
import { ENGINES, type EngineId } from '../content/engines';
import { buildElectric, buildHauler, buildHeavy, buildMogul, buildStreamliner, buildSwitcher, type Axle, type TrainSpec } from './engineModels';
import { MeshBuilder, makeVertexColorMaterial, xf } from './geom';
import { GAUGE } from './track';

const DARK = '#1f1c1a';
const IRON = '#3a3633';
const GLASS = '#18202a';
const BRASS = '#c9a24a';
const LAMP = '#ffe7a3';


function buildKettle(colors: { body: string; trim: string; cab: string }): TrainSpec {
  const b = new MeshBuilder();
  const { body, trim, cab } = colors;
  // Frame and footplate
  b.box(7.2, 0.6, 1.2, DARK, xf(0.1, 0.85, 0));
  b.box(8.8, 0.22, 2.5, DARK, xf(0.1, 1.27, 0));
  b.box(8.8, 0.16, 2.54, trim, xf(0.1, 1.1, 0));
  // Boiler, bands, smokebox
  b.cylX(0.82, 4.4, 14, body, 1.5, 2.15, 0);
  for (const x of [0.2, 1.4, 2.6]) b.cylX(0.85, 0.1, 14, BRASS, x, 2.15, 0);
  b.cylX(0.88, 0.9, 14, DARK, 4.0, 2.15, 0);
  b.cylX(0.62, 0.08, 14, IRON, 4.48, 2.15, 0);
  // Chimney with copper-ish cap
  b.cyl(0.3, 0.24, 1.1, 10, DARK, xf(3.95, 3.35, 0));
  b.cyl(0.42, 0.34, 0.24, 10, trim, xf(3.95, 3.98, 0));
  // Steam dome + safety valve
  b.cyl(0.36, 0.46, 0.5, 10, BRASS, xf(1.8, 3.1, 0));
  b.ico(0.37, BRASS, xf(1.8, 3.33, 0, 0, 0, 0, 1, 0.6, 1));
  b.cyl(0.12, 0.16, 0.4, 8, BRASS, xf(0.3, 3.1, 0));
  // Side tanks
  for (const z of [-0.98, 0.98]) {
    b.box(3.4, 1.25, 0.5, body, xf(1.5, 1.95, z));
    b.box(3.42, 0.08, 0.52, trim, xf(1.5, 2.45, z));
  }
  // Cab
  b.box(2.3, 2.3, 2.4, cab, xf(-1.6, 2.5, 0));
  b.box(2.32, 0.1, 2.42, trim, xf(-1.6, 1.75, 0));
  b.box(2.7, 0.14, 2.7, DARK, xf(-1.6, 3.72, 0));
  b.box(0.85, 0.75, 2.44, GLASS, xf(-1.25, 3.0, 0));
  for (const z of [-0.65, 0.65]) b.cyl(0.24, 0.24, 0.06, 10, GLASS, xf(-0.44, 3.1, z, 0, 0, Math.PI / 2));
  b.cyl(0.05, 0.08, 0.35, 6, BRASS, xf(-0.35, 3.5, 0));
  // Bunker and coal
  b.box(1.4, 1.5, 2.3, body, xf(-3.5, 2.1, 0));
  b.box(1.42, 0.08, 2.32, trim, xf(-3.5, 2.6, 0));
  b.ico(0.75, '#141312', xf(-3.5, 2.85, 0, 0, 0.4, 0, 0.9, 0.35, 1.3));
  // Buffer beams, buffers
  b.box(0.2, 0.5, 2.5, trim, xf(4.55, 1.05, 0));
  b.box(0.2, 0.5, 2.5, trim, xf(-4.3, 1.05, 0));
  for (const z of [-0.8, 0.8]) {
    b.cylX(0.12, 0.35, 8, IRON, 4.8, 1.05, z);
    b.cylX(0.12, 0.35, 8, IRON, -4.55, 1.05, z);
  }
  // Cowcatcher
  b.wedge(0.9, 0.85, 2.3, trim, xf(4.62, 0.15, 0));
  // Headlamp
  b.box(0.36, 0.38, 0.36, DARK, xf(4.3, 2.98, 0));
  b.cylX(0.13, 0.06, 8, LAMP, 4.5, 2.98, 0);
  return {
    body: b.build(),
    wheelColor: trim,
    axles: [
      { x: 2.45, r: 0.62, driven: true },
      { x: 1.1, r: 0.62, driven: true },
      { x: -0.25, r: 0.62, driven: true },
      { x: -2.7, r: 0.42, driven: false },
    ],
    stack: new THREE.Vector3(3.95, 4.15, 0),
    length: 9.4,
  };
}

function buildRoad(colors: { body: string; trim: string; cab: string }): TrainSpec {
  const b = new MeshBuilder();
  const { body, trim, cab } = colors;
  const hoodShade = new THREE.Color(body).multiplyScalar(0.82).getStyle();
  const rail = '#e6dcc0';
  // Deck and edge
  b.box(13.2, 0.3, 2.8, DARK, xf(0, 1.45, 0));
  b.box(13.22, 0.14, 2.84, body, xf(0, 1.35, 0));
  // Long hood
  b.box(7.2, 2.0, 1.9, body, xf(-2.4, 2.6, 0));
  b.box(7.0, 0.12, 1.7, hoodShade, xf(-2.4, 3.66, 0));
  b.box(7.22, 0.22, 1.92, trim, xf(-2.4, 2.1, 0));
  for (const x of [-5.4, -4.6, -1.0]) b.box(0.55, 1.1, 1.94, IRON, xf(x, 2.85, 0));
  for (const x of [-5.1, -4.0]) b.cyl(0.42, 0.42, 0.08, 10, DARK, xf(x, 3.72, 0));
  for (const x of [-1.6, -0.9]) b.box(0.3, 0.26, 0.3, DARK, xf(x, 3.8, 0));
  // Cab
  b.box(2.5, 2.9, 2.7, cab, xf(2.45, 3.05, 0));
  b.box(2.8, 0.16, 2.95, DARK, xf(2.45, 4.56, 0));
  b.box(1.4, 0.8, 2.74, GLASS, xf(2.6, 3.75, 0));
  for (const z of [-0.6, 0.6]) b.box(2.54, 0.7, 0.75, GLASS, xf(2.45, 3.8, z));
  // Short hood
  b.box(2.6, 1.6, 1.8, body, xf(5.05, 2.4, 0));
  b.box(2.62, 0.22, 1.82, trim, xf(5.05, 2.1, 0));
  // Lights
  b.box(0.12, 0.3, 0.5, DARK, xf(6.38, 3.0, 0));
  b.box(0.06, 0.18, 0.36, LAMP, xf(6.45, 3.0, 0));
  b.box(0.12, 0.3, 0.5, DARK, xf(-6.05, 3.4, 0));
  b.box(0.06, 0.18, 0.36, LAMP, xf(-6.12, 3.4, 0));
  // Handrails: stanchions + top rail, both sides, plus end rails
  for (const z of [-1.32, 1.32]) {
    for (let x = -6.3; x <= 6.4; x += 1.4) b.box(0.06, 0.9, 0.06, rail, xf(x, 2.05, z));
    b.box(12.7, 0.06, 0.06, rail, xf(0, 2.5, z));
  }
  for (const x of [-6.5, 6.5]) b.box(0.06, 0.06, 2.64, rail, xf(x, 2.5, 0));
  // Steps, pilots, couplers
  for (const x of [-6.3, 6.3]) b.box(0.5, 0.5, 2.9, DARK, xf(x, 1.05, 0));
  b.wedge(0.55, 0.55, 2.6, trim, xf(6.55, 0.3, 0));
  b.wedge(0.55, 0.55, 2.6, trim, xf(-6.55, 0.3, 0, 0, Math.PI, 0));
  for (const x of [-6.85, 6.85]) b.box(0.5, 0.25, 0.3, IRON, xf(x, 1.0, 0));
  // Fuel tank and trucks
  b.box(4.6, 0.9, 2.1, '#4a4743', xf(0, 0.85, 0));
  for (const x of [-4.1, 4.1]) {
    b.box(3.0, 0.4, 1.3, DARK, xf(x, 0.9, 0));
    for (const z of [-0.88, 0.88]) b.box(3.2, 0.4, 0.12, IRON, xf(x, 0.55, z));
  }
  return {
    body: b.build(),
    wheelColor: '#34302d',
    axles: [-5.0, -3.2, 3.2, 5.0].map((x) => ({ x, r: 0.5, driven: true })),
    stack: null,
    length: 13.4,
    exhaust: [new THREE.Vector3(-5.1, 3.8, 0), new THREE.Vector3(-4.0, 3.8, 0)],
  };
}

function buildBullet(colors: { body: string; trim: string; cab: string }): TrainSpec {
  const b = new MeshBuilder();
  const { body, trim, cab } = colors;
  const skirt = new THREE.Color(body).multiplyScalar(0.8).getStyle();
  const R = 1.35;
  const oct = Math.PI / 8;
  // Main body: octagonal tube with flat sides
  b.cyl(R, R, 9.5, 8, body, xf(-2.25, 2.45, 0, oct, 0, Math.PI / 2));
  // Nose: cone pointing +X, sheared so the tip drops low
  {
    const g = new THREE.ConeGeometry(R, 4.6, 8);
    g.applyMatrix4(xf(4.8, 2.45, 0, oct, 0, -Math.PI / 2));
    const shear = new THREE.Matrix4().makeShear(-0.2, 0, 0, 0, 0, 0);
    g.applyMatrix4(shear);
    g.translate(0, 0.2 * 2.5, 0);
    b.add(g, body);
  }
  // Tail: truncated cone
  b.cyl(0.85, R, 1.0, 8, body, xf(-7.5, 2.45, 0, oct, 0, Math.PI / 2));
  // Window band, red stripe, nose windscreen
  b.box(9.2, 0.42, 2.52, cab, xf(-2.4, 2.75, 0));
  b.box(9.6, 0.14, 2.52, trim, xf(-2.3, 2.15, 0));
  b.box(1.7, 0.06, 0.74, cab, xf(3.55, 3.22, 0, 0, 0, -0.44));
  b.box(0.6, 0.14, 0.5, trim, xf(6.35, 1.75, 0, 0, 0, -0.2));
  // Skirt and bogies
  b.box(13.6, 0.42, 2.36, skirt, xf(-0.5, 1.05, 0));
  for (const x of [-4.8, 2.2]) b.box(2.8, 0.4, 1.3, DARK, xf(x, 0.55, 0));
  // Pantograph
  b.box(1.2, 0.12, 0.8, DARK, xf(-4.2, 3.76, 0));
  b.box(1.5, 0.06, 0.06, IRON, xf(-4.5, 4.05, 0, 0, 0, 0.45));
  b.box(1.5, 0.06, 0.06, IRON, xf(-4.5, 4.55, 0, 0, 0, -0.45));
  b.box(0.1, 0.06, 1.4, IRON, xf(-3.85, 4.86, 0));
  // Tail lamps
  for (const z of [-0.5, 0.5]) b.box(0.08, 0.14, 0.24, '#ff5544', xf(-7.98, 2.1, z));
  return {
    body: b.build(),
    wheelColor: '#2f2f33',
    axles: [-5.7, -3.9, 1.3, 3.1].map((x) => ({ x, r: 0.45, driven: true })),
    stack: null,
    length: 14.5,
  };
}

/** Unit-radius wheel along Z with visible hub, spoke bar, crank pin and counterweight so rotation reads. */
function buildWheel(color: string): THREE.BufferGeometry {
  const b = new MeshBuilder();
  const alongZ = Math.PI / 2;
  b.cyl(1, 1, 0.16, 14, color, xf(0, 0, 0, alongZ));
  b.cyl(1.12, 1.12, 0.05, 14, DARK, xf(0, 0, 0, alongZ));
  b.cyl(0.26, 0.26, 0.26, 8, IRON, xf(0, 0, 0, alongZ));
  b.box(1.7, 0.16, 0.22, IRON, xf(0, 0, 0));
  b.box(0.2, 0.2, 0.32, BRASS, xf(0, 0.62, 0));
  b.box(0.7, 0.32, 0.2, DARK, xf(0, -0.62, 0));
  return b.build();
}

interface Pool {
  mesh: THREE.InstancedMesh;
  pos: Float32Array;
  vel: Float32Array;
  life: Float32Array;
  maxLife: Float32Array;
  size: Float32Array;
  next: number;
  alive: number;
}

function makePool(geo: THREE.BufferGeometry, mat: THREE.Material, count: number): Pool {
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  mesh.visible = false;
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, zero);
  return {
    mesh,
    pos: new Float32Array(count * 3),
    vel: new Float32Array(count * 3),
    life: new Float32Array(count),
    maxLife: new Float32Array(count),
    size: new Float32Array(count),
    next: 0,
    alive: 0,
  };
}

function spawn(p: Pool, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number): void {
  const i = p.next;
  p.next = (p.next + 1) % p.life.length;
  p.pos[i * 3] = x;
  p.pos[i * 3 + 1] = y;
  p.pos[i * 3 + 2] = z;
  p.vel[i * 3] = vx;
  p.vel[i * 3 + 1] = vy;
  p.vel[i * 3 + 2] = vz;
  p.life[i] = life;
  p.maxLife[i] = life;
  p.size[i] = size;
}

const _m = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();

/** Live engine state for effects: exhaust, fans, ditch lights. */
export interface EngineFx {
  /** Engine output 0..1. */
  load: number;
  /** Dynamic brake effort 0..1 (its blower fan spins up). */
  dyn: number;
  /** Horn sounding: ditch lights flash. */
  horn: boolean;
}

export interface TrainRig {
  group: THREE.Group;
  length: number;
  update(dt: number, speed: number, slipping: boolean, reducedMotion: boolean, fx?: EngineFx): void;
  dispose(): void;
}

const BUILDERS: Record<EngineId, (c: { body: string; trim: string; cab: string }) => TrainSpec> = {
  kettle: buildKettle, road: buildRoad, bullet: buildBullet,
  mogul: buildMogul, switcher: buildSwitcher, streamliner: buildStreamliner, hauler: buildHauler, electric: buildElectric, heavy: buildHeavy,
};

/**
 * Bodies are built the first time an engine is chosen and then kept, so
 * swapping back and forth in the engine shed is instant and nothing is built
 * for engines the player never picks.
 */
const specCache = new Map<EngineId, TrainSpec>();
function specFor(loco: EngineId): TrainSpec {
  let spec = specCache.get(loco);
  if (!spec) {
    spec = BUILDERS[loco](ENGINES[loco].colors);
    specCache.set(loco, spec);
  }
  return spec;
}

export function createTrainRig(loco: EngineId): TrainRig {
  const spec = specFor(loco);
  const material = makeVertexColorMaterial();
  const group = new THREE.Group();
  group.name = `train-${loco}`;

  const body = new THREE.Mesh(spec.body, material);
  body.castShadow = true;
  group.add(body);

  const wheelGeo = buildWheel(spec.wheelColor);
  const wheelCount = spec.axles.length * 2;
  const wheels = new THREE.InstancedMesh(wheelGeo, material, wheelCount);
  wheels.frustumCulled = false;
  group.add(wheels);

  const smokeGeo = new THREE.IcosahedronGeometry(0.5, 0);
  const smokeMat = new THREE.MeshLambertMaterial({ color: '#ece6dc', flatShading: true });
  const smoke = makePool(smokeGeo, smokeMat, 28);
  group.add(smoke.mesh);

  // Diesel exhaust: darker, softer puffs whose size and rate follow the engine's load.
  const exhaustMat = new THREE.MeshLambertMaterial({ color: '#5d5853', flatShading: true, transparent: true, opacity: 0.7, depthWrite: false });
  const exhaust = makePool(smokeGeo, exhaustMat, 48);
  group.add(exhaust.mesh);

  // Roof fans: one shared blade geometry, a mesh per fan.
  const fanGeo = spec.fans ? (() => {
    const fb = new MeshBuilder();
    for (let k = 0; k < 4; k++) fb.box(1.8, 0.03, 0.32, '#3d4043', xf(0, 0, 0, 0.25, (k * Math.PI) / 4, 0));
    fb.cyl(0.14, 0.14, 0.08, 8, '#5a5d60', xf(0, 0.02, 0));
    return fb.build();
  })() : null;
  const fans = (spec.fans ?? []).map((f) => {
    const m = new THREE.Mesh(fanGeo!, material);
    m.position.set(f.x, f.y, f.z);
    m.scale.setScalar(f.r);
    group.add(m);
    return m;
  });
  let fanSpin = 0;

  // Lamps: unlit and bright so they read at dusk and night.
  const lampMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const lampMeshes = spec.lamps ? {
    heads: new THREE.Mesh(spec.lamps.heads, lampMat),
    l: new THREE.Mesh(spec.lamps.ditchL, lampMat),
    r: new THREE.Mesh(spec.lamps.ditchR, lampMat),
  } : null;
  if (lampMeshes) group.add(lampMeshes.heads, lampMeshes.l, lampMeshes.r);
  let flash = 0;
  let exhaustAcc = 0;
  let lastLoad = 0;

  const sparkGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
  const sparkMat = new THREE.MeshBasicMaterial({ color: '#ffc24a', toneMapped: false });
  const sparks = makePool(sparkGeo, sparkMat, 40);
  group.add(sparks.mesh);

  let roll = 0;
  let smokeAcc = 0;
  let slipSmokeAcc = 0;
  let sparkAcc = 0;
  const driven = spec.axles.filter((a) => a.driven);

  const placeWheels = () => {
    let i = 0;
    for (const a of spec.axles) {
      const angle = -roll / a.r;
      _q.setFromEuler(_e.set(0, 0, angle));
      _s.set(a.r, a.r, 1);
      for (const side of [-1, 1]) {
        _v.set(a.x, a.r, (side * GAUGE) / 2);
        _m.compose(_v, _q, _s);
        wheels.setMatrixAt(i++, _m);
      }
    }
    wheels.instanceMatrix.needsUpdate = true;
  };
  placeWheels();

  const stepPool = (p: Pool, dt: number, gravity: number, drag: number, grow: boolean) => {
    let alive = 0;
    const n = p.life.length;
    for (let i = 0; i < n; i++) {
      const life = p.life[i] as number;
      if (life <= 0) continue;
      const nl = life - dt;
      p.life[i] = nl;
      if (nl <= 0) {
        p.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
        continue;
      }
      alive++;
      const k = i * 3;
      const damp = Math.max(0, 1 - drag * dt);
      p.vel[k] = (p.vel[k] as number) * damp;
      p.vel[k + 1] = (p.vel[k + 1] as number) * damp - gravity * dt;
      p.vel[k + 2] = (p.vel[k + 2] as number) * damp;
      p.pos[k] = (p.pos[k] as number) + (p.vel[k] as number) * dt;
      p.pos[k + 1] = (p.pos[k + 1] as number) + (p.vel[k + 1] as number) * dt;
      p.pos[k + 2] = (p.pos[k + 2] as number) + (p.vel[k + 2] as number) * dt;
      const t = 1 - nl / (p.maxLife[i] as number); // 0 → 1 over life
      const base = p.size[i] as number;
      const sc = grow ? base * (0.5 + 1.6 * t) * (t > 0.7 ? (1 - t) / 0.3 : 1) : base * (1 - t * 0.6);
      _v.set(p.pos[k] as number, p.pos[k + 1] as number, p.pos[k + 2] as number);
      _q.setFromEuler(_e.set(i * 0.7, i * 1.3 + t, 0));
      _s.setScalar(Math.max(0.0001, sc));
      p.mesh.setMatrixAt(i, _m.compose(_v, _q, _s));
    }
    p.alive = alive;
    p.mesh.visible = alive > 0;
    p.mesh.instanceMatrix.needsUpdate = true;
  };

  const killAll = (p: Pool) => {
    if (p.alive === 0 && !p.mesh.visible) return;
    p.life.fill(0);
    for (let i = 0; i < p.life.length; i++) p.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
    p.mesh.instanceMatrix.needsUpdate = true;
    p.alive = 0;
    p.mesh.visible = false;
  };

  return {
    group,
    length: spec.length,
    update(dtRaw, speedRaw, slipping, reducedMotion, fx) {
      const dt = Math.min(Math.max(dtRaw, 0), 0.1);
      const speed = Math.max(0, Number.isFinite(speedRaw) ? speedRaw : 0);
      const wheelSpeed = slipping ? Math.max(speed * 4, 9) : speed;
      roll = (roll + wheelSpeed * dt) % 10000;
      placeWheels();
      const load = fx?.load ?? 0;
      const rising = load > lastLoad + 1e-4;
      lastLoad = load;

      // Radiator fans run harder with load; the last fan is the dynamic-brake blower.
      if (fans.length) {
        fanSpin += dt * (2 + load * 16);
        fans.forEach((m, i) => {
          const blower = spec.fans && i === spec.fans.length - 1 && spec.fans.length > 2;
          m.rotation.y = blower ? (m.rotation.y + dt * (fx?.dyn ?? 0) * 30) % (Math.PI * 2) : fanSpin * (i % 2 ? 1 : -1);
        });
      }
      // Ditch lights alternate while the horn sounds, otherwise steady.
      if (lampMeshes) {
        flash = fx?.horn ? flash + dt : 0;
        const phase = Math.floor(flash * 3) % 2;
        lampMeshes.l.visible = !fx?.horn || phase === 0;
        lampMeshes.r.visible = !fx?.horn || phase === 1;
      }

      if (reducedMotion) {
        killAll(smoke);
        killAll(sparks);
        killAll(exhaust);
        return;
      }
      // Diesel exhaust: a light haze at idle, heavy smoke under load, a dark burst while the turbo catches up.
      if (spec.exhaust?.length) {
        exhaustAcc += dt * (3 + load * 22 + (rising ? 10 : 0));
        while (exhaustAcc >= 1) {
          exhaustAcc -= 1;
          const e = spec.exhaust[Math.floor(Math.random() * spec.exhaust.length)] as THREE.Vector3;
          const size = 0.35 + load * 0.95 + (rising ? 0.5 : 0);
          spawn(exhaust, e.x + (Math.random() - 0.5) * 0.3, e.y, e.z + (Math.random() - 0.5) * 0.2,
            -(0.2 + Math.min(speed, 30) * 0.6), 2.2 + load * 4.5 + Math.random(), (Math.random() - 0.5) * 0.4,
            1.4 + load * 2.0 + Math.random() * 0.5, size);
        }
      }
      // Stack smoke (steam only): faster chuffs at speed, trailing back.
      if (spec.stack) {
        smokeAcc += dt * (1.4 + speed * 0.45 + (slipping ? 5 : 0));
        while (smokeAcc >= 1) {
          smokeAcc -= 1;
          const s = spec.stack;
          spawn(smoke, s.x, s.y, s.z, -(0.4 + Math.min(speed, 14) * 0.55), 2.0 + Math.random() * 0.6, (Math.random() - 0.5) * 0.5, 1.6 + Math.random() * 0.5, 0.55 + Math.random() * 0.2);
        }
      }
      if (slipping && driven.length > 0) {
        slipSmokeAcc += dt * 7;
        while (slipSmokeAcc >= 1) {
          slipSmokeAcc -= 1;
          const a = driven[Math.floor(Math.random() * driven.length)] as Axle;
          const side = Math.random() < 0.5 ? -1 : 1;
          spawn(smoke, a.x, 0.2, side * 1.0, -0.6 - Math.random() * 0.6, 0.7 + Math.random() * 0.5, side * (0.3 + Math.random() * 0.4), 1.0 + Math.random() * 0.4, 0.4);
        }
        sparkAcc += dt * 55;
        while (sparkAcc >= 1) {
          sparkAcc -= 1;
          const a = driven[Math.floor(Math.random() * driven.length)] as Axle;
          const side = Math.random() < 0.5 ? -1 : 1;
          spawn(sparks, a.x - a.r * 0.3, 0.05, side * (GAUGE / 2 + 0.05), -2 - Math.random() * 3, 1.5 + Math.random() * 2.5, side * (0.5 + Math.random() * 1.5), 0.25 + Math.random() * 0.2, 1 + Math.random() * 0.6);
        }
      }
      stepPool(smoke, dt, -0.15, 0.6, true);
      stepPool(exhaust, dt, -0.1, 1.1, true);
      stepPool(sparks, dt, 9, 0.5, false);
    },
    dispose() {
      wheelGeo.dispose();
      smokeGeo.dispose();
      sparkGeo.dispose();
      material.dispose();
      smokeMat.dispose();
      exhaustMat.dispose();
      exhaust.mesh.dispose();
      fanGeo?.dispose();
      lampMat.dispose();
      sparkMat.dispose();
      wheels.dispose();
      smoke.mesh.dispose();
      sparks.mesh.dispose();
    },
  };
}
