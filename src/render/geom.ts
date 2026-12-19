/**
 * Procedural geometry helpers. Everything static is merged into a single
 * vertex-coloured BufferGeometry so a whole model / scenery layer is one draw
 * call with one shared flat-shaded Lambert material.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type Rng = () => number;

/** Small deterministic PRNG (mulberry32) so scenery is identical every visit. */
export function makeRng(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const range = (rng: Rng, a: number, b: number) => a + (b - a) * rng();
export const pick = <T,>(rng: Rng, items: readonly T[]): T => items[Math.floor(rng() * items.length) % items.length] as T;

const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();

/** Compose a transform: translate, rotate (XYZ Euler, radians), scale. */
export function xf(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): THREE.Matrix4 {
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
}

export type ColorFn = (x: number, y: number, z: number, face: number) => THREE.ColorRepresentation;

/** Shared flat-shaded vertex-colour material (cheap on mobile). */
export function makeVertexColorMaterial(): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
}

export class MeshBuilder {
  private parts: THREE.BufferGeometry[] = [];
  private readonly c = new THREE.Color();

  /** Add a geometry (consumed: it is disposed) with a flat colour or per-face colour function. */
  add(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation | ColorFn, matrix?: THREE.Matrix4): this {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    geo.dispose();
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    }
    g.clearGroups();
    if (matrix) g.applyMatrix4(matrix);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const pos = g.getAttribute('position');
    const n = pos.count;
    const colors = new Float32Array(n * 3);
    if (typeof color === 'function') {
      for (let f = 0; f < n / 3; f++) {
        const i = f * 3;
        const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
        const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
        const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
        this.c.set(color(cx, cy, cz, f));
        for (let k = 0; k < 3; k++) {
          colors[(i + k) * 3] = this.c.r;
          colors[(i + k) * 3 + 1] = this.c.g;
          colors[(i + k) * 3 + 2] = this.c.b;
        }
      }
    } else {
      this.c.set(color);
      for (let i = 0; i < n; i++) {
        colors[i * 3] = this.c.r;
        colors[i * 3 + 1] = this.c.g;
        colors[i * 3 + 2] = this.c.b;
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(g);
    return this;
  }

  /** Raw triangles (flat array of xyz triplets, CCW = front face). */
  tris(positions: number[], color: THREE.ColorRepresentation | ColorFn): this {
    if (positions.length === 0) return this;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.computeVertexNormals();
    return this.add(g, color);
  }

  /** Raw triangles with per-vertex colours (rgb 0..1), for bulk items like ties. */
  coloredTris(positions: number[], colors: number[]): this {
    if (positions.length === 0) return this;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.computeVertexNormals();
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    this.parts.push(g);
    return this;
  }

  box(w: number, h: number, d: number, color: THREE.ColorRepresentation | ColorFn, m?: THREE.Matrix4): this {
    return this.add(new THREE.BoxGeometry(w, h, d), color, m);
  }

  cyl(rTop: number, rBot: number, h: number, seg: number, color: THREE.ColorRepresentation | ColorFn, m?: THREE.Matrix4): this {
    return this.add(new THREE.CylinderGeometry(rTop, rBot, h, seg), color, m);
  }

  /** Cylinder lying along the X axis. */
  cylX(r: number, len: number, seg: number, color: THREE.ColorRepresentation, x: number, y: number, z: number): this {
    return this.cyl(r, r, len, seg, color, xf(x, y, z, 0, 0, Math.PI / 2));
  }

  cone(r: number, h: number, seg: number, color: THREE.ColorRepresentation | ColorFn, m?: THREE.Matrix4): this {
    return this.add(new THREE.ConeGeometry(r, h, seg), color, m);
  }

  ico(r: number, color: THREE.ColorRepresentation | ColorFn, m?: THREE.Matrix4, detail = 0): this {
    return this.add(new THREE.IcosahedronGeometry(r, detail), color, m);
  }

  /** Right-triangle prism: vertical back face at x=0, slope down to x=len. Width along Z, centred. */
  wedge(len: number, h: number, width: number, color: THREE.ColorRepresentation, m?: THREE.Matrix4): this {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(len, 0);
    shape.lineTo(0, h);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
    g.translate(0, 0, -width / 2);
    return this.add(g, color, m);
  }

  get size(): number {
    return this.parts.length;
  }

  build(): THREE.BufferGeometry {
    if (this.parts.length === 0) {
      const empty = new THREE.BufferGeometry();
      empty.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
      empty.setAttribute('normal', new THREE.Float32BufferAttribute([], 3));
      empty.setAttribute('color', new THREE.Float32BufferAttribute([], 3));
      return empty;
    }
    const merged = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    if (!merged) throw new Error('MeshBuilder: merge failed');
    merged.computeBoundingSphere();
    merged.computeBoundingBox();
    return merged;
  }
}

/**
 * Splits static geometry into square tiles so the camera can frustum-cull
 * what it can't see: one MeshBuilder (one draw call) per tile.
 */
export class TiledBuilder {
  private tiles = new Map<string, MeshBuilder>();
  constructor(readonly size: number) {}

  at(x: number, z: number): MeshBuilder {
    const k = `${Math.floor(x / this.size)},${Math.floor(z / this.size)}`;
    let b = this.tiles.get(k);
    if (!b) this.tiles.set(k, (b = new MeshBuilder()));
    return b;
  }

  build(): THREE.BufferGeometry[] {
    const out: THREE.BufferGeometry[] = [];
    for (const b of this.tiles.values()) if (b.size > 0) out.push(b.build());
    this.tiles.clear();
    return out;
  }
}

/** A tiled, height-displaced ground patch (XZ plane) with per-face colours. */
export function groundPatch(
  b: MeshBuilder,
  opts: {
    x0: number; x1: number; z0: number; z1: number; segX: number; segZ: number;
    height: (x: number, z: number) => number;
    color: ColorFn;
  },
): void {
  const { x0, x1, z0, z1, segX, segZ } = opts;
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, segX, segZ);
  g.rotateX(-Math.PI / 2);
  g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, opts.height(pos.getX(i), pos.getZ(i)));
  }
  g.computeVertexNormals();
  b.add(g, opts.color);
}

/** Smoothstep helper. */
export function smooth01(v: number): number {
  const t = v < 0 ? 0 : v > 1 ? 1 : v;
  return t * t * (3 - 2 * t);
}

/** Lerp two hex colours to a new Color. */
export function mixColor(a: THREE.ColorRepresentation, b: THREE.ColorRepresentation, t: number): THREE.Color {
  return new THREE.Color(a).lerp(new THREE.Color(b), t);
}
