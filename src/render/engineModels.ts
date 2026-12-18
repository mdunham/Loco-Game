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
}

type Colors = { body: string; trim: string; cab: string };

const DARK = '#1f1c1a';
const IRON = '#3a3633';
const GLASS = '#18202a';
const BRASS = '#c9a24a';
const LAMP = '#ffe7a3';
const RAIL = '#d8d0b8';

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
