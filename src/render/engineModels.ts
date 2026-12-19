/**
 * Procedural bodies for the sandbox-only engines (Mogul, Switcher,
 * Streamliner, Freight Hauler, Electric). Same conventions as trainRig.ts:
 * origin at rail-top centre, facing +X, one merged vertex-coloured mesh.
 */
import * as THREE from 'three';
import { MeshBuilder, xf } from './geom';

export interface Axle {
  x: number;
  r: number;
  driven: boolean;
}

export interface TrainSpec {
  body: THREE.BufferGeometry;
  wheelColor: string;
  axles: Axle[];
  /** Smoke emitter (steam only). */
  stack: THREE.Vector3 | null;
  length: number;
  /** Diesel exhaust outlets: smoke that follows the engine's load. */
  exhaust?: THREE.Vector3[];
  /** Roof fans that spin up with load (radiator and dynamic-brake fans). */
  fans?: { x: number; y: number; z: number; r: number }[];
  /** Lamps drawn bright: headlights and number boards, and ditch lights that flash with the horn. */
  lamps?: { heads: THREE.BufferGeometry; ditchL: THREE.BufferGeometry; ditchR: THREE.BufferGeometry };
}

type Colors = { body: string; trim: string; cab: string };

const DARK = '#1f1c1a';
const IRON = '#3a3633';
const GLASS = '#18202a';
const BRASS = '#c9a24a';
const LAMP = '#ffe7a3';
const RAIL = '#d8d0b8';
const SAFETY = '#e8c547';

function handrails(b: MeshBuilder, x0: number, x1: number, halfWidth: number, y = 2.05) {
  for (const z of [-halfWidth, halfWidth]) {
    for (let x = x0; x <= x1 + 1e-6; x += 1.4) b.box(0.06, 0.9, 0.06, RAIL, xf(x, y, z));
    b.box(x1 - x0, 0.06, 0.06, RAIL, xf((x0 + x1) / 2, y + 0.45, z));
  }
}

function truck(b: MeshBuilder, x: number, len: number) {
  b.box(len, 0.4, 1.3, DARK, xf(x, 0.9, 0));
  for (const z of [-0.88, 0.88]) b.box(len + 0.2, 0.42, 0.12, IRON, xf(x, 0.55, z));
}

function ends(b: MeshBuilder, half: number, trim: string) {
  b.wedge(0.55, 0.55, 2.6, trim, xf(half - 0.1, 0.3, 0));
  b.wedge(0.55, 0.55, 2.6, trim, xf(-half + 0.1, 0.3, 0, 0, Math.PI, 0));
  for (const x of [-half - 0.2, half + 0.2]) b.box(0.5, 0.25, 0.3, IRON, xf(x, 1.0, 0));
}

/** 2-6-0 tender engine: long boiler, three big drivers, separate tender (one vehicle). */
export function buildMogul(c: Colors): TrainSpec {
  const b = new MeshBuilder();
  // Engine frame, running boards, cylinders
  b.box(10, 0.5, 1.2, DARK, xf(4.0, 0.9, 0));
  for (const z of [-1.2, 1.2]) b.box(8.2, 0.1, 0.5, DARK, xf(4.6, 1.75, z));
  for (const z of [-1.18, 1.18]) b.cylX(0.42, 1.2, 10, IRON, 7.6, 1.15, z);
  // Boiler, bands, smokebox
  b.cylX(0.9, 6.2, 14, c.body, 4.6, 2.35, 0);
  for (const x of [2.8, 4.3, 5.8]) b.cylX(0.93, 0.1, 14, BRASS, x, 2.35, 0);
  b.cylX(0.96, 1.2, 14, DARK, 8.2, 2.35, 0);
  b.cylX(0.7, 0.08, 14, IRON, 8.82, 2.35, 0);
  // Stack, domes, bell
  b.cyl(0.32, 0.26, 1.2, 10, DARK, xf(8.1, 3.7, 0));
  b.cyl(0.46, 0.36, 0.26, 10, c.trim, xf(8.1, 4.35, 0));
  b.cyl(0.4, 0.5, 0.55, 10, BRASS, xf(4.4, 3.4, 0));
  b.ico(0.4, BRASS, xf(4.4, 3.65, 0, 0, 0, 0, 1, 0.55, 1));
  b.cyl(0.32, 0.4, 0.45, 10, c.body, xf(6.0, 3.38, 0));
  b.cyl(0.18, 0.24, 0.3, 8, BRASS, xf(5.2, 3.45, 0));
  // Cab
  b.box(2.4, 2.5, 2.7, c.cab, xf(0.6, 2.65, 0));
  b.box(2.42, 0.12, 2.72, c.trim, xf(0.6, 1.5, 0));
  b.box(2.9, 0.14, 3.0, DARK, xf(0.6, 3.95, 0));
  b.box(0.9, 0.75, 2.74, GLASS, xf(1.0, 3.2, 0));
  for (const z of [-0.7, 0.7]) b.box(0.08, 0.6, 0.55, GLASS, xf(1.82, 3.25, z));
  // Pilot and headlamp
  b.wedge(0.9, 0.9, 2.3, c.trim, xf(9.05, 0.15, 0));
  b.box(0.2, 0.45, 2.5, c.trim, xf(9.0, 1.05, 0));
  b.box(0.42, 0.44, 0.42, DARK, xf(8.55, 3.4, 0));
  b.cylX(0.15, 0.06, 8, LAMP, 8.78, 3.4, 0);
  // Tender: tank, coal, frame, trucks
  b.box(6.6, 2.0, 2.7, c.body, xf(-5.4, 2.15, 0));
  b.box(6.62, 0.14, 2.72, c.trim, xf(-5.4, 2.9, 0));
  b.box(6.62, 0.12, 2.72, c.trim, xf(-5.4, 1.25, 0));
  b.ico(1.0, '#141312', xf(-4.4, 3.2, 0, 0, 0.3, 0, 1.8, 0.4, 1.1));
  b.box(7.2, 0.5, 1.4, DARK, xf(-5.4, 0.9, 0));
  b.box(0.2, 0.45, 2.5, c.trim, xf(-9.0, 1.05, 0));
  b.box(0.5, 0.25, 0.3, IRON, xf(-9.3, 1.0, 0));
  for (const x of [-3.6, -7.4]) truck(b, x, 2.4);
  return {
    body: b.build(),
    wheelColor: c.trim,
    axles: [
      { x: 8.3, r: 0.4, driven: false },
      { x: 6.4, r: 0.78, driven: true },
      { x: 4.7, r: 0.78, driven: true },
      { x: 3.0, r: 0.78, driven: true },
      ...[-3.0, -4.2, -6.8, -8.0].map((x) => ({ x, r: 0.45, driven: false })),
    ],
    stack: new THREE.Vector3(8.1, 4.5, 0),
    length: 18.5,
  };
}

/** Yard switcher: long low hood forward, tall cab at the back with big windows. */
export function buildSwitcher(c: Colors): TrainSpec {
  const b = new MeshBuilder();
  b.box(12.8, 0.3, 2.8, DARK, xf(0, 1.45, 0));
  b.box(12.82, 0.16, 2.84, c.trim, xf(0, 1.32, 0));
  // Hood with radiator grille and stack
  b.box(8.2, 2.3, 2.0, c.body, xf(1.8, 2.75, 0));
  b.box(8.22, 0.22, 2.02, c.trim, xf(1.8, 2.05, 0));
  b.box(0.1, 1.6, 1.6, IRON, xf(5.92, 2.8, 0));
  for (const x of [-0.5, 1.5, 3.5]) b.box(1.2, 0.9, 2.04, IRON, xf(x, 2.9, 0));
  b.cyl(0.16, 0.16, 0.45, 8, DARK, xf(3.2, 4.1, 0));
  b.cyl(0.08, 0.1, 0.3, 6, BRASS, xf(4.8, 4.05, 0));
  // Cab
  b.box(3.6, 3.0, 2.8, c.cab, xf(-4.4, 3.1, 0));
  b.box(3.9, 0.16, 3.0, DARK, xf(-4.4, 4.68, 0));
  b.box(0.1, 0.9, 2.2, GLASS, xf(-2.58, 3.85, 0));
  b.box(0.1, 0.9, 2.2, GLASS, xf(-6.22, 3.85, 0));
  for (const z of [-0.7, 0.7]) b.box(2.4, 0.8, 1.44, GLASS, xf(-4.4, 3.85, z * 1.0));
  b.box(3.62, 0.18, 2.82, c.trim, xf(-4.4, 2.0, 0));
  // Lamps
  b.box(0.12, 0.3, 0.5, DARK, xf(5.98, 3.75, 0));
  b.box(0.06, 0.18, 0.36, LAMP, xf(6.04, 3.75, 0));
  b.box(0.12, 0.3, 0.5, DARK, xf(-6.25, 4.3, 0));
  handrails(b, -6.2, 6.2, 1.32);
  ends(b, 6.4, c.trim);
  for (const x of [-6.2, 6.2]) b.box(0.5, 0.5, 2.9, DARK, xf(x, 1.05, 0));
  for (const x of [-3.9, 3.9]) truck(b, x, 2.8);
  return {
    body: b.build(),
    wheelColor: '#34302d',
    axles: [-4.8, -3.0, 3.0, 4.8].map((x) => ({ x, r: 0.5, driven: true })),
    stack: null,
    length: 13.0,
    exhaust: [new THREE.Vector3(3.2, 4.35, 0)],
  };
}

/** 1930s streamliner: long rounded nose, chrome-and-red stripes, A1A trucks. */
export function buildStreamliner(c: Colors): TrainSpec {
  const b = new MeshBuilder();
  // Carbody and roof
  b.box(15, 3.0, 3.0, c.body, xf(-2.5, 2.9, 0));
  b.cylX(1.5, 15, 12, c.body, -2.5, 4.3, 0);
  b.box(15.1, 0.5, 2.9, c.body, xf(-2.5, 4.15, 0));
  // Nose: an ellipsoid, front half shows
  b.add(new THREE.SphereGeometry(1.5, 14, 10), c.body, xf(5.0, 3.0, 0, 0, 0, 0, 3.6, 1.45, 1.0));
  // Windscreen and portholes
  b.box(1.2, 0.45, 2.3, GLASS, xf(6.5, 4.05, 0, 0, 0, -0.55));
  for (let x = -8.5; x <= 2.5; x += 2.2) for (const z of [-1.51, 1.51]) b.cyl(0.3, 0.3, 0.04, 10, GLASS, xf(x, 3.4, z, Math.PI / 2));
  // Stripes
  b.box(15.4, 0.35, 3.04, c.trim, xf(-2.4, 2.15, 0));
  b.box(15.4, 0.12, 3.04, c.cab, xf(-2.4, 2.45, 0));
  b.box(3.2, 0.35, 2.6, c.trim, xf(7.0, 2.15, 0));
  // Skirt, tail
  b.box(19.6, 0.65, 2.9, DARK, xf(-0.4, 1.35, 0));
  b.box(0.2, 2.6, 2.8, c.trim, xf(-10.05, 2.8, 0));
  b.box(0.5, 0.25, 0.3, IRON, xf(-10.35, 1.0, 0));
  // Headlight and horn
  b.box(0.3, 0.5, 0.6, DARK, xf(8.5, 3.0, 0));
  b.cylX(0.22, 0.08, 10, LAMP, 8.7, 3.0, 0);
  b.cylX(0.12, 0.5, 8, IRON, 4.0, 4.9, 0.4);
  for (const x of [-7.5, 4.5]) truck(b, x, 3.8);
  return {
    body: b.build(),
    wheelColor: '#2f2f33',
    axles: [-8.7, -7.5, -6.3, 3.3, 4.5, 5.7].map((x, i) => ({ x, r: 0.5, driven: i % 3 !== 1 })),
    stack: null,
    length: 20.5,
  };
}

/** Six-axle freight diesel with a wide safety cab and nose. */
export function buildHauler(c: Colors): TrainSpec {
  const b = new MeshBuilder();
  b.box(22, 0.35, 3.1, DARK, xf(-0.8, 1.45, 0));
  b.box(22.04, 0.25, 3.14, c.trim, xf(-0.8, 1.25, 0));
  // Long hood, dynamic-brake blister, radiator wings, exhaust stacks
  b.box(14, 2.6, 2.4, c.body, xf(-3.5, 2.95, 0));
  b.box(2.6, 0.45, 2.3, IRON, xf(-2.5, 4.45, 0));
  b.box(3.2, 0.55, 3.0, c.body, xf(-8.8, 4.45, 0));
  for (const x of [-9.6, -8.0]) b.box(1.2, 0.05, 2.6, IRON, xf(x, 4.74, 0));
  for (const x of [-5.6, -4.9]) b.box(0.4, 0.25, 0.55, DARK, xf(x, 4.37, 0));
  for (let x = -9.5; x <= 2.5; x += 2.0) for (const z of [-1.21, 1.21]) b.box(1.2, 1.4, 0.03, IRON, xf(x, 3.0, z));
  // Wide cab and nose
  b.box(3.0, 3.3, 3.1, c.cab, xf(5.0, 3.25, 0));
  b.box(3.2, 0.16, 3.25, DARK, xf(5.0, 4.95, 0));
  b.box(0.08, 0.9, 2.7, GLASS, xf(6.52, 4.2, 0));
  for (const z of [-1.56, 1.56]) b.box(1.8, 0.8, 0.04, GLASS, xf(5.0, 4.1, z));
  b.box(2.0, 2.0, 3.0, c.body, xf(7.5, 2.6, 0));
  b.wedge(0.5, 0.6, 3.0, c.body, xf(8.5, 3.0, 0, 0, 0, 0));
  // Nose chevrons
  for (const z of [-0.75, 0.75]) b.box(0.05, 0.25, 1.3, c.trim, xf(8.52, 2.3, z, z > 0 ? 0.5 : -0.5));
  b.box(0.12, 0.3, 0.8, DARK, xf(8.55, 3.3, 0));
  b.box(0.06, 0.18, 0.6, LAMP, xf(8.62, 3.3, 0));
  // Fuel tank, trucks, ends
  b.box(7, 1.0, 2.4, '#3a3a3a', xf(-1.0, 0.85, 0));
  handrails(b, -11.4, 3.2, 1.5);
  ends(b, 11.4, c.trim);
  for (const x of [-7.5, 4.0]) truck(b, x, 4.4);
  return {
    body: b.build(),
    wheelColor: '#2d2b29',
    axles: [-9.1, -7.5, -5.9, 2.4, 4.0, 5.6].map((x) => ({ x, r: 0.52, driven: true })),
    stack: null,
    length: 22.5,
    exhaust: [new THREE.Vector3(-5.6, 4.5, 0), new THREE.Vector3(-4.9, 4.5, 0)],
  };
}

/** Boxcab mainline electric: flat ends, two pantographs, three trucks. */
export function buildElectric(c: Colors): TrainSpec {
  const b = new MeshBuilder();
  b.box(16, 3.2, 3.0, c.body, xf(0, 3.0, 0));
  b.box(16.04, 0.3, 3.04, c.trim, xf(0, 2.2, 0));
  b.box(16.04, 0.1, 3.04, c.trim, xf(0, 4.25, 0));
  b.box(15.2, 0.25, 2.6, IRON, xf(0, 4.72, 0));
  // Cab windows both ends, side grilles
  for (const s of [-1, 1]) {
    b.box(0.08, 0.85, 2.5, GLASS, xf(s * 8.02, 3.75, 0));
    b.box(0.08, 0.12, 2.6, c.trim, xf(s * 8.02, 3.25, 0));
    b.box(0.12, 0.28, 0.4, DARK, xf(s * 8.04, 2.6, 0.9));
    b.box(0.06, 0.16, 0.3, s > 0 ? LAMP : '#ff5544', xf(s * 8.08, 2.6, 0.9));
    b.box(0.12, 0.28, 0.4, DARK, xf(s * 8.04, 2.6, -0.9));
    b.box(0.06, 0.16, 0.3, s > 0 ? LAMP : '#ff5544', xf(s * 8.08, 2.6, -0.9));
  }
  for (let x = -5; x <= 5; x += 2.5) for (const z of [-1.51, 1.51]) b.box(1.6, 1.0, 0.03, IRON, xf(x, 3.2, z));
  // Pantographs
  for (const px of [-4.5, 4.5]) {
    b.box(1.2, 0.14, 1.0, DARK, xf(px, 4.92, 0));
    b.box(1.6, 0.06, 0.06, IRON, xf(px - 0.3, 5.25, 0, 0, 0, 0.45));
    b.box(1.6, 0.06, 0.06, IRON, xf(px - 0.3, 5.8, 0, 0, 0, -0.45));
    b.box(0.1, 0.06, 1.5, IRON, xf(px + 0.3, 6.12, 0));
  }
  b.box(16.2, 0.5, 2.8, DARK, xf(0, 1.25, 0));
  ends(b, 8.1, c.trim);
  for (const x of [-5.5, 0, 5.5]) truck(b, x, 2.8);
  return {
    body: b.build(),
    wheelColor: '#2d2b29',
    axles: [-6.4, -4.6, -0.9, 0.9, 4.6, 6.4].map((x) => ({ x, r: 0.55, driven: true })),
    stack: null,
    length: 17.0,
  };
}

/** Hi-adhesion three-axle truck: sideframes, coil springs, journal boxes, brake cylinders, motors and sand boxes. */
function hiAdTruck(b: MeshBuilder, cx: number, spacing: number, color: string) {
  const len = spacing * 2 + 1.6;
  b.box(len - 0.6, 0.35, 1.9, DARK, xf(cx, 1.12, 0)); // bolster and frame
  for (const z of [-1.0, 1.0]) {
    b.box(len, 0.5, 0.16, color, xf(cx, 0.72, z)); // sideframe
    b.box(len - 0.8, 0.14, 0.2, IRON, xf(cx, 1.0, z));
    for (const k of [-1, 0, 1]) {
      const ax = cx + k * spacing;
      b.box(0.42, 0.34, 0.26, IRON, xf(ax, 0.55, z * 1.04)); // journal box
      for (const dx of [-0.16, 0.16]) b.cyl(0.08, 0.08, 0.36, 6, '#8a8580', xf(ax + dx, 0.93, z * 1.02)); // springs
    }
    for (const k of [-0.5, 0.5]) b.cyl(0.13, 0.13, 0.3, 8, DARK, xf(cx + k * spacing, 0.95, z * 1.13, Math.PI / 2)); // brake cylinders
    for (const s of [-1, 1]) b.box(0.4, 0.45, 0.32, color, xf(cx + s * (len / 2 - 0.1), 1.15, z * 0.95)); // sand boxes
  }
  // Traction motors between the wheels, seen under the frame.
  for (const k of [-1, 0, 1]) {
    const b2 = new THREE.CylinderGeometry(0.36, 0.36, 1.2, 10);
    b.add(b2, '#2a2725', xf(cx + k * spacing + 0.55, 0.62, 0, Math.PI / 2));
  }
}

function stepsAt(b: MeshBuilder, x: number, z: number) {
  b.box(0.7, 1.1, 0.06, DARK, xf(x, 1.05, z));
  for (const y of [0.6, 1.05]) b.box(0.7, 0.05, 0.32, SAFETY, xf(x, y, z - Math.sign(z) * 0.12));
}

/**
 * Big Iron: six-axle AC heavy-haul diesel (about 22.6 m). Wide safety cab
 * and nose, long hood with intake filters, engine room doors, exhaust
 * silencer, dynamic-brake hatch and fan, a raised radiator section with two
 * big fans, hi-ad trucks, fuel tank and air reservoirs, pilots with plows,
 * ditch lights and MU hoses, handrails and yellow-edged steps.
 */
export function buildHeavy(c: Colors): TrainSpec {
  const b = new MeshBuilder();
  const HALF = 11.3;
  const DECK = 1.68;
  // ---- Frame, deck and walkways
  b.box(22.3, 0.42, 3.06, DARK, xf(-0.1, 1.42, 0));
  b.box(22.3, 0.06, 3.12, '#3c3d3f', xf(-0.1, DECK, 0));
  for (const z of [-1.57, 1.57]) b.box(22.3, 0.12, 0.04, SAFETY, xf(-0.1, 1.3, z)); // deck edge stripe
  // ---- Long hood (rear of cab to the radiator section)
  const hoodTop = 4.15;
  const hoodH = hoodTop - DECK;
  b.box(10.8, hoodH, 2.5, c.body, xf(-1.8, DECK + hoodH / 2, 0));
  b.box(10.84, 0.16, 2.54, c.trim, xf(-1.8, DECK + 0.35, 0)); // red stripe low on the hood
  b.box(10.4, 0.12, 2.3, '#2c3034', xf(-1.8, hoodTop + 0.06, 0)); // roof walkway
  // Engine-room doors: panel seams and latches.
  for (let x = -6.6; x <= 3.0; x += 1.2) {
    for (const z of [-1.255, 1.255]) {
      b.box(0.04, hoodH - 0.5, 0.02, '#15171a', xf(x, DECK + hoodH / 2 + 0.1, z));
      b.box(0.06, 0.18, 0.03, '#8a8580', xf(x + 0.5, DECK + 1.3, z * 1.002));
    }
  }
  // Inertial air filters ("ears") behind the cab and engine air intakes.
  b.box(1.6, 1.3, 3.0, c.body, xf(2.2, 3.4, 0));
  for (const z of [-1.51, 1.51]) for (let k = 0; k < 6; k++) b.box(1.3, 0.06, 0.02, '#15171a', xf(2.2, 2.9 + k * 0.18, z));
  b.box(1.4, 1.1, 2.9, c.body, xf(-6.0, 3.6, 0));
  for (const z of [-1.46, 1.46]) b.box(1.1, 0.8, 0.03, IRON, xf(-6.0, 3.6, z));
  // Dynamic-brake hatch: raised grid box with its blower fan.
  b.box(2.4, 0.42, 2.4, '#2a2d31', xf(0.4, hoodTop + 0.2, 0));
  b.cyl(0.62, 0.62, 0.1, 16, '#151719', xf(0.4, hoodTop + 0.44, 0));
  // Exhaust silencer and stack.
  b.box(1.5, 0.36, 1.0, '#1b1c1e', xf(-3.6, hoodTop + 0.18, 0));
  b.box(0.8, 0.22, 0.42, '#101112', xf(-3.6, hoodTop + 0.46, 0));
  // ---- Radiator section: wider, taller, angled radiator wings and two big fans.
  const radX = -8.65;
  b.box(4.7, 2.9, 3.06, c.body, xf(radX, DECK + 1.45, 0));
  b.box(4.72, 0.16, 3.08, c.trim, xf(radX, DECK + 0.35, 0));
  for (const s of [-1, 1]) {
    b.box(4.6, 0.75, 0.12, c.body, xf(radX, 4.82, s * 1.36, s * 0.32, 0, 0)); // wings
    for (let k = 0; k < 14; k++) b.box(0.05, 0.62, 0.05, '#15171a', xf(radX - 2.1 + k * 0.32, 4.82, s * 1.43, s * 0.32, 0, 0));
    for (let k = 0; k < 9; k++) b.box(4.2, 0.05, 0.02, '#15171a', xf(radX, DECK + 0.8 + k * 0.2, s * 1.535)); // side grilles
  }
  b.box(4.6, 0.2, 2.0, '#2a2d31', xf(radX, 4.6, 0));
  for (const fx of [-9.8, -7.5]) {
    b.cyl(0.92, 0.92, 0.18, 18, '#202326', xf(fx, 4.72, 0));
    b.cyl(0.2, 0.2, 0.06, 8, '#555', xf(fx, 4.84, 0));
  }
  // Rear end: number boards, headlight, end ladder.
  b.box(0.1, 0.4, 0.9, '#1b1c1e', xf(-11.02, 4.15, 0));
  // ---- Safety cab and nose
  const cabX0 = 3.7;
  const cabX1 = 7.0;
  const cabTop = 4.78;
  b.box(cabX1 - cabX0, cabTop - DECK, 3.1, c.cab, xf((cabX0 + cabX1) / 2, (DECK + cabTop) / 2, 0));
  b.cylX(1.55, cabX1 - cabX0 + 0.1, 16, c.cab, (cabX0 + cabX1) / 2, cabTop - 1.38, 0); // rounded roof edge
  b.box(cabX1 - cabX0 + 0.12, 0.1, 2.6, '#1b1c1e', xf((cabX0 + cabX1) / 2, cabTop + 0.18, 0));
  b.box(cabX1 - cabX0 + 0.02, 0.22, 3.14, c.trim, xf((cabX0 + cabX1) / 2, DECK + 0.35, 0));
  // Windscreen (two panes, raked), visors and wipers.
  for (const z of [-0.72, 0.72]) {
    b.box(0.06, 0.92, 1.25, GLASS, xf(cabX1 + 0.04, 3.95, z, 0, 0, -0.12));
    b.box(0.45, 0.05, 1.3, '#111', xf(cabX1 + 0.15, 4.5, z, 0, 0, -0.25));
    b.box(0.03, 0.7, 0.03, '#111', xf(cabX1 + 0.09, 3.9, z - 0.3, 0.6, 0, 0));
  }
  b.box(0.08, 0.95, 0.12, c.cab, xf(cabX1 + 0.04, 3.95, 0));
  // Side windows (sliding) and mirrors.
  for (const z of [-1.56, 1.56]) {
    b.box(1.0, 0.75, 0.03, GLASS, xf(cabX1 - 0.75, 3.95, z));
    b.box(0.9, 0.75, 0.03, GLASS, xf(cabX0 + 0.75, 3.95, z));
    b.box(0.05, 0.85, 0.04, c.cab, xf(cabX1 - 1.3, 3.95, z * 1.001));
    b.box(0.2, 0.3, 0.06, '#111', xf(cabX1 - 0.1, 3.5, z * 1.08));
  }
  // Horn cluster (five bells on a manifold), antenna, cab number boards.
  b.box(0.9, 0.1, 0.25, '#2a2a2a', xf(5.2, cabTop + 0.28, 0));
  for (const [dx, dz, dir] of [[-0.35, -0.08, 1], [-0.1, 0.08, -1], [0.1, -0.08, 1], [0.3, 0.08, -1], [0.45, 0, 1]] as const) {
    b.cyl(0.035, 0.09, 0.42, 8, '#3a3a3a', xf(5.2 + dx, cabTop + 0.4, dz, 0, 0, (dir * Math.PI) / 2));
  }
  b.box(0.12, 0.35, 0.12, '#1b1c1e', xf(4.2, cabTop + 0.35, 0.9));
  b.box(0.3, 0.05, 0.3, '#888', xf(4.2, cabTop + 0.55, 0.9));
  // Nose: short, wide, sloped top, headlights in a recess, red chevrons.
  const noseX0 = cabX1;
  const noseX1 = 9.9;
  const noseTop = 3.25;
  b.box(noseX1 - noseX0, noseTop - DECK, 2.8, c.body, xf((noseX0 + noseX1) / 2, (DECK + noseTop) / 2, 0));
  b.wedge(noseX1 - noseX0, 0.55, 2.8, c.body, xf(noseX0, noseTop, 0));
  for (const z of [-0.7, 0.7]) b.box(0.04, 0.22, 1.5, c.trim, xf(noseX1 + 0.02, 2.05, z, z > 0 ? 0.55 : -0.55));
  b.box(0.1, 0.4, 1.4, '#141516', xf(noseX1 + 0.03, 2.95, 0)); // headlight recess
  // ---- Front and rear platforms, pilots, plows, couplers, MU hoses
  for (const s of [-1, 1]) {
    const px = s * (HALF - 0.25);
    b.box(0.5, 0.65, 3.06, DARK, xf(px, 1.2, 0)); // end sill
    b.box(0.08, 0.2, 3.1, SAFETY, xf(s * (HALF - 0.02), 1.42, 0));
    b.wedge(0.6, 0.7, 2.9, DARK, xf(s * (HALF - 0.3), 0.22, 0, 0, s > 0 ? 0 : Math.PI, 0)); // plow
    for (const z of [-0.9, 0.9]) b.box(0.05, 0.3, 0.6, SAFETY, xf(s * (HALF + 0.15), 0.6, z * 0.6, s * (z > 0 ? 0.5 : -0.5), 0, 0));
    b.box(0.6, 0.3, 0.32, IRON, xf(s * (HALF + 0.25), 1.05, 0)); // coupler
    b.box(0.2, 0.36, 0.36, IRON, xf(s * (HALF + 0.52), 1.05, 0));
    for (const z of [-0.55, -0.35, 0.35, 0.55]) b.cyl(0.04, 0.04, 0.6, 6, '#111', xf(s * (HALF + 0.05), 0.95, z, 0, 0, s * 0.3)); // hoses
    for (const z of [-1.4, 1.4]) stepsAt(b, s * (HALF - 0.55), z);
    // End handrails
    b.box(0.05, 0.05, 2.9, SAFETY, xf(s * (HALF - 0.05), DECK + 0.95, 0));
    for (const z of [-1.4, -0.45, 0.45, 1.4]) b.box(0.05, 0.95, 0.05, SAFETY, xf(s * (HALF - 0.05), DECK + 0.48, z));
  }
  // Side handrails along the long hood and nose.
  for (const z of [-1.5, 1.5]) {
    for (let x = -10.6; x <= 3.4; x += 1.75) b.box(0.05, 0.95, 0.05, RAIL, xf(x, DECK + 0.48, z));
    b.box(14.0, 0.05, 0.05, RAIL, xf(-3.6, DECK + 0.95, z));
    for (const x of [7.3, 8.6, 10.0]) b.box(0.05, 0.95, 0.05, RAIL, xf(x, DECK + 0.48, z));
    b.box(2.7, 0.05, 0.05, RAIL, xf(8.65, DECK + 0.95, z));
  }
  // ---- Underbody: fuel tank with straps, air reservoirs, trucks
  b.box(6.6, 1.0, 2.5, '#2b2d30', xf(-0.6, 0.86, 0));
  b.cylX(0.5, 6.6, 12, '#2b2d30', -0.6, 0.62, 0.75);
  b.cylX(0.5, 6.6, 12, '#2b2d30', -0.6, 0.62, -0.75);
  for (const x of [-3.2, -0.6, 2.0]) b.box(0.08, 1.06, 2.56, '#1a1b1d', xf(x, 0.86, 0));
  b.box(0.6, 0.3, 0.04, SAFETY, xf(2.5, 1.0, 1.26)); // fuel filler
  for (const z of [-1.25, 1.25]) b.cylX(0.26, 3.2, 10, '#3a3c40', -5.5 + 1.1, 1.0, z); // air reservoirs
  const truckC = [-6.85, 6.35];
  for (const x of truckC) hiAdTruck(b, x, 1.95, '#26282b');

  // ---- Lamps (drawn with an unlit, bright material by the rig)
  const heads = new MeshBuilder();
  for (const z of [-0.36, 0.36]) heads.box(0.06, 0.22, 0.3, '#fff6d8', xf(noseX1 + 0.09, 2.95, z));
  for (const z of [-1.0, 1.0]) heads.box(0.05, 0.22, 0.55, '#f5f2e8', xf(cabX1 + 0.05, cabTop - 0.2, z * 0.95)); // number boards
  heads.box(0.06, 0.26, 0.5, '#fff6d8', xf(-11.08, 4.15, 0)); // rear headlight
  const ditch = (z: number) => new MeshBuilder().box(0.08, 0.26, 0.26, '#fff6d8', xf(HALF + 0.05, 1.55, z)).build();

  return {
    body: b.build(),
    wheelColor: '#2b2826',
    axles: truckC.flatMap((cx) => [-1.95, 0, 1.95].map((k) => ({ x: cx + k, r: 0.53, driven: true }))),
    stack: null,
    length: 22.6,
    exhaust: [new THREE.Vector3(-3.6, 4.75, 0)],
    fans: [
      { x: -9.8, y: 4.84, z: 0, r: 0.85 },
      { x: -7.5, y: 4.84, z: 0, r: 0.85 },
      { x: 0.4, y: 4.52, z: 0, r: 0.56 },
    ],
    lamps: { heads: heads.build(), ditchL: ditch(-1.25), ditchR: ditch(1.25) },
  };
}
