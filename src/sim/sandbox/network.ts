/**
 * Track network for the sandbox: nodes joined by edges (cubic Bézier curves
 * with linear grades). Nodes with two edges on one side are switches.
 * Pure data + geometry; no rendering and no randomness.
 *
 * Heading convention (shared with src/render): direction = (cos h, 0, -sin h).
 */

export type Side = 'fwd' | 'back';

export interface NodeDef {
  id: string;
  x: number;
  z: number;
  /** Elevation of the rail head datum, metres. */
  y: number;
  heading: number;
  /** Display name for stations / sidings, optional. */
  label?: string;
}

export interface EdgeDef {
  id: string;
  a: string;
  aSide: Side;
  b: string;
  bSide: Side;
  /** Tangent length factor for the Bézier (0.2-0.6). */
  bend?: number;
}

export interface Layout {
  nodes: NodeDef[];
  edges: EdgeDef[];
}

export interface Pose {
  x: number;
  y: number;
  z: number;
  /** Heading of the +s direction of the edge. */
  heading: number;
  /** Rise over run in the +s direction. */
  grade: number;
}

export interface Edge {
  def: EdgeDef;
  length: number;
  /** Arc-length lookup: cumulative length at each sample. */
  lut: Float64Array;
  pts: { x: number; z: number }[];
  ya: number;
  yb: number;
}

interface NodeLinks {
  fwd: { edge: string; end: 'a' | 'b' }[];
  back: { edge: string; end: 'a' | 'b' }[];
}

export interface Network {
  nodes: Map<string, NodeDef>;
  edges: Map<string, Edge>;
  links: Map<string, NodeLinks>;
  /** Switch nodes: node id → the side that has two edges. */
  switches: Map<string, { side: Side; legs: [string, string] }>;
}

/** Switch state: node id → index (0 = normal, 1 = reverse) of the selected diverging leg. */
export type SwitchState = Record<string, 0 | 1>;

const SAMPLES = 64;

function dirOf(n: NodeDef, side: Side) {
  const h = side === 'fwd' ? n.heading : n.heading + Math.PI;
  return { x: Math.cos(h), z: -Math.sin(h) };
}

export function buildNetwork(layout: Layout): Network {
  const nodes = new Map(layout.nodes.map((n) => [n.id, n]));
  const edges = new Map<string, Edge>();
  const links = new Map<string, NodeLinks>();
  for (const n of layout.nodes) links.set(n.id, { fwd: [], back: [] });
  for (const e of layout.edges) {
    const A = nodes.get(e.a);
    const B = nodes.get(e.b);
    if (!A || !B) throw new Error(`edge ${e.id} references a missing node`);
    const da = dirOf(A, e.aSide);
    const db = dirOf(B, e.bSide);
    const dist = Math.hypot(B.x - A.x, B.z - A.z);
    const t = dist * (e.bend ?? 0.38);
    const p0 = { x: A.x, z: A.z };
    const p1 = { x: A.x + da.x * t, z: A.z + da.z * t };
    const p2 = { x: B.x + db.x * t, z: B.z + db.z * t };
    const p3 = { x: B.x, z: B.z };
    const pts: { x: number; z: number }[] = [];
    for (let i = 0; i <= SAMPLES; i++) {
      const u = i / SAMPLES;
      const v = 1 - u;
      pts.push({
        x: v * v * v * p0.x + 3 * v * v * u * p1.x + 3 * v * u * u * p2.x + u * u * u * p3.x,
        z: v * v * v * p0.z + 3 * v * v * u * p1.z + 3 * v * u * u * p2.z + u * u * u * p3.z,
      });
    }
    const lut = new Float64Array(SAMPLES + 1);
    for (let i = 1; i <= SAMPLES; i++) lut[i] = lut[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.z - pts[i - 1]!.z);
    edges.set(e.id, { def: e, length: lut[SAMPLES]!, lut, pts, ya: A.y, yb: B.y });
    links.get(e.a)![e.aSide].push({ edge: e.id, end: 'a' });
    links.get(e.b)![e.bSide].push({ edge: e.id, end: 'b' });
  }
  const switches = new Map<string, { side: Side; legs: [string, string] }>();
  for (const [id, l] of links) {
    for (const side of ['fwd', 'back'] as const) {
      const list = l[side];
      if (list.length > 2) throw new Error(`node ${id} has more than two edges on one side`);
      if (list.length === 2) {
        if (l[side === 'fwd' ? 'back' : 'fwd'].length !== 1) throw new Error(`switch ${id} needs exactly one trunk edge`);
        switches.set(id, { side, legs: [list[0]!.edge, list[1]!.edge] });
      }
    }
  }
  return { nodes, edges, links, switches };
}

/** Position on an edge at arc length s (clamped). */
export function poseAt(net: Network, edgeId: string, s: number): Pose {
  const e = net.edges.get(edgeId)!;
  const ss = Math.max(0, Math.min(e.length, s));
  let lo = 0;
  let hi = SAMPLES;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (e.lut[mid]! <= ss) lo = mid;
    else hi = mid;
  }
  const segLen = e.lut[hi]! - e.lut[lo]! || 1;
  const f = (ss - e.lut[lo]!) / segLen;
  const a = e.pts[lo]!;
  const b = e.pts[hi]!;
  const grade = (e.yb - e.ya) / (e.length || 1);
  return {
    x: a.x + (b.x - a.x) * f,
    z: a.z + (b.z - a.z) * f,
    y: e.ya + grade * ss,
    heading: Math.atan2(-(b.z - a.z), b.x - a.x),
    grade,
  };
}

/** A point on the network, facing along +s (dir 1) or -s (dir -1). */
export interface Loc {
  edge: string;
  s: number;
  dir: 1 | -1;
}

export interface WalkResult {
  loc: Loc;
  /** Distance that could not be travelled because the track ended (buffer stop). */
  blocked: number;
  /** Switches this walk passed through trailing (from a diverging leg), with the leg used. */
  trailed: { node: string; leg: 0 | 1 }[];
  /** Switches passed through facing (from the trunk). */
  faced: string[];
}

/**
 * Walk `dist` metres (>= 0) from `loc` in its facing direction, following
 * switch states for facing moves. Trailing moves pass through whichever leg
 * the walker is on (spring-switch behaviour) and are reported.
 */
export function walk(net: Network, sw: SwitchState, loc: Loc, dist: number): WalkResult {
  let { edge, s, dir } = loc;
  let left = Math.max(0, dist);
  const trailed: { node: string; leg: 0 | 1 }[] = [];
  const faced: string[] = [];
  for (let guard = 0; guard < 1000; guard++) {
    const e = net.edges.get(edge)!;
    const room = dir === 1 ? e.length - s : s;
    if (left <= room) {
      s += dir * left;
      return { loc: { edge, s, dir }, blocked: 0, trailed, faced };
    }
    left -= room;
    // Arrive at the node at this end of the edge.
    const end: 'a' | 'b' = dir === 1 ? 'b' : 'a';
    const nodeId = end === 'a' ? e.def.a : e.def.b;
    const arriveSide = end === 'a' ? e.def.aSide : e.def.bSide;
    const exitSide: Side = arriveSide === 'fwd' ? 'back' : 'fwd';
    const l = net.links.get(nodeId)!;
    const exits = l[exitSide];
    const swi = net.switches.get(nodeId);
    let next: { edge: string; end: 'a' | 'b' } | undefined;
    if (exits.length === 0) {
      s = dir === 1 ? e.length : 0;
      return { loc: { edge, s, dir }, blocked: left, trailed, faced };
    } else if (exits.length === 1) {
      next = exits[0];
      if (swi && swi.side === arriveSide) {
        const leg = swi.legs.indexOf(edge) as 0 | 1;
        trailed.push({ node: nodeId, leg });
      }
    } else {
      const idx = sw[nodeId] ?? 0;
      next = exits.find((x) => x.edge === swi!.legs[idx]);
      faced.push(nodeId);
    }
    edge = next!.edge;
    const ne = net.edges.get(edge)!;
    if (next!.end === 'a') {
      s = 0;
      dir = 1;
    } else {
      s = ne.length;
      dir = -1;
    }
  }
  throw new Error('walk: too many edges');
}

export const flip = (l: Loc): Loc => ({ ...l, dir: l.dir === 1 ? -1 : 1 });

export function locPose(net: Network, l: Loc): Pose {
  const p = poseAt(net, l.edge, l.s);
  return l.dir === 1 ? p : { ...p, heading: p.heading + Math.PI, grade: -p.grade };
}

/** Total track length in metres. */
export function networkLength(net: Network): number {
  let t = 0;
  for (const e of net.edges.values()) t += e.length;
  return t;
}

export interface SwitchAhead {
  node: string;
  /** Metres from the given location to the switch. */
  distance: number;
  /** True when approaching from the trunk (the switch decides your route). */
  facing: boolean;
  /** For trailing moves: the leg you're on. */
  fromLeg: 0 | 1 | null;
}

/** First switch ahead of `loc` within `maxDist`. */
export function switchAhead(net: Network, loc: Loc, maxDist: number): SwitchAhead | null {
  let { edge, s, dir } = loc;
  let dist = 0;
  for (let guard = 0; guard < 200; guard++) {
    const e = net.edges.get(edge)!;
    dist += dir === 1 ? e.length - s : s;
    if (dist > maxDist) return null;
    const end: 'a' | 'b' = dir === 1 ? 'b' : 'a';
    const nodeId = end === 'a' ? e.def.a : e.def.b;
    const arriveSide = end === 'a' ? e.def.aSide : e.def.bSide;
    const swi = net.switches.get(nodeId);
    if (swi) {
      const facing = swi.side !== arriveSide;
      return { node: nodeId, distance: dist, facing, fromLeg: facing ? null : (swi.legs.indexOf(edge) as 0 | 1) };
    }
    const exits = net.links.get(nodeId)![arriveSide === 'fwd' ? 'back' : 'fwd'];
    if (exits.length === 0) return null;
    const next = exits[0]!;
    edge = next.edge;
    if (next.end === 'a') {
      s = 0;
      dir = 1;
    } else {
      s = net.edges.get(edge)!.length;
      dir = -1;
    }
  }
  return null;
}

/**
 * Points every `step` metres along the route from `loc` (following switch
 * states), from `from` to `to` metres ahead. Stops early at a buffer stop.
 */
export function routePoints(net: Network, sw: SwitchState, loc: Loc, from: number, to: number, step: number): Pose[] {
  const out: Pose[] = [];
  let at = walk(net, sw, loc, from);
  if (at.blocked > 0) return out;
  for (let d = from; d <= to; d += step) {
    out.push(locPose(net, at.loc));
    at = walk(net, sw, at.loc, step);
    if (at.blocked > 0) break;
  }
  return out;
}

/**
 * Where a switch stand goes: beside the trunk, a few metres back from the
 * points, on the side away from the diverging leg. Also the heading of the trunk.
 */
export function switchStandSpot(net: Network, node: string): { x: number; y: number; z: number; heading: number } {
  const n = net.nodes.get(node)!;
  const swi = net.switches.get(node)!;
  // Trunk direction points away from the legs.
  const h = swi.side === 'fwd' ? n.heading + Math.PI : n.heading;
  const fx = Math.cos(h);
  const fz = -Math.sin(h);
  // Which side does the diverging leg (1) bend to? Look a little way down it.
  const leg = net.edges.get(swi.legs[1])!;
  const far = leg.def.a === node ? leg.pts[Math.floor(leg.pts.length / 4)]! : leg.pts[Math.floor((leg.pts.length * 3) / 4)]!;
  const lx = -fz;
  const lz = fx;
  const side = (far.x - n.x) * lx + (far.z - n.z) * lz > 0 ? -1 : 1;
  return { x: n.x + fx * 5 + lx * 3.2 * side, y: n.y, z: n.z + fz * 5 + lz * 3.2 * side, heading: h };
}

/**
 * Which way the diverging leg (leg 1) of a switch bends for a train running
 * through the points from the trunk: -1 left, 1 right (top-down, looking the
 * way the train goes).
 */
export function divergingSide(net: Network, node: string): -1 | 1 {
  const n = net.nodes.get(node)!;
  const swi = net.switches.get(node)!;
  const h = swi.side === 'fwd' ? n.heading : n.heading + Math.PI;
  const dx = Math.cos(h);
  const dz = -Math.sin(h);
  const leg = net.edges.get(swi.legs[1])!;
  const far = leg.def.a === node ? leg.pts[Math.floor(leg.pts.length / 3)]! : leg.pts[Math.floor((leg.pts.length * 2) / 3)]!;
  // Left of the travel direction in x-right, z-down map space is (dz, -dx).
  return (far.x - n.x) * dz + (far.z - n.z) * -dx > 0 ? -1 : 1;
}
