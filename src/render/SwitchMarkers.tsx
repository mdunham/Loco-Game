/**
 * Makes switches readable in 3D: a switch stand beside every switch (its
 * target shows green for the normal route, gold for the diverging one, and
 * it can be tapped to throw the switch), and a route preview painted on the
 * track past the next switch ahead: arrows along the way the train will go,
 * red crosses on the way it won't. Visual only; throwing goes through onThrow.
 */
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { routePoints, switchAhead, switchStandSpot, walk, type Network, type Pose } from '../sim/sandbox/network';
import { leadingEnd, type SandboxState } from '../sim/sandbox/physics';
import { MeshBuilder, xf } from './geom';
import { RAIL_TOP } from './track';

const NORMAL = new THREE.Color('#5fd35a');
const REVERSE = new THREE.Color('#ffc23d');
const ARROWS = 22;
const CROSSES = 2;
const SHAPES = ARROWS + CROSSES;
const VERTS_PER_SHAPE = 12; // two quads

export function SwitchMarkers({ net, simRef, onThrow }: { net: Network; simRef: MutableRefObject<SandboxState>; onThrow?: (node: string) => void }) {
  const nodes = useMemo(() => [...net.switches.keys()], [net]);
  const spots = useMemo(() => nodes.map((n) => switchStandSpot(net, n)), [net, nodes]);

  // Static stands: a post, a lever box at its foot and a crossbar.
  const posts = useMemo(() => {
    const b = new MeshBuilder();
    for (const p of spots) {
      b.box(0.9, 0.5, 0.6, '#3a3633', xf(p.x, p.y + 0.25, p.z, 0, p.heading, 0));
      b.cyl(0.09, 0.11, 2.7, 6, '#2b2825', xf(p.x, p.y + 1.35, p.z));
    }
    return b.build();
  }, [spots]);
  const postMat = useMemo(() => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), []);
  // Targets: a disc on top of each post facing along the track (lit, so it reads at night too).
  const targetGeo = useMemo(() => new THREE.CylinderGeometry(0.75, 0.75, 0.1, 16).rotateZ(Math.PI / 2), []);
  const targetMat = useMemo(() => new THREE.MeshBasicMaterial({ toneMapped: false }), []);
  const targets = useRef<THREE.InstancedMesh>(null);
  // Invisible finger-sized tap targets around each stand.
  const hitGeo = useMemo(() => new THREE.SphereGeometry(5.5, 8, 6), []);
  const hitMat = useMemo(() => new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), []);
  const hits = useRef<THREE.InstancedMesh>(null);
  useEffect(() => () => { posts.dispose(); postMat.dispose(); targetGeo.dispose(); targetMat.dispose(); hitGeo.dispose(); hitMat.dispose(); }, [posts, postMat, targetGeo, targetMat, hitGeo, hitMat]);

  const m = useMemo(() => new THREE.Matrix4(), []);
  const sv = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => {
    const tg = targets.current;
    const ht = hits.current;
    if (!tg || !ht) return;
    spots.forEach((p, i) => {
      ht.setMatrixAt(i, xf(p.x, p.y + 2, p.z));
    });
    ht.instanceMatrix.needsUpdate = true;
    ht.computeBoundingSphere();
    tg.computeBoundingSphere();
  }, [spots]);

  // Route preview geometry, rewritten in place a few times a second.
  const route = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SHAPES * VERTS_PER_SHAPE * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(SHAPES * VERTS_PER_SHAPE * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    return g;
  }, []);
  const routeMat = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false, transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), []);
  useEffect(() => () => { route.dispose(); routeMat.dispose(); }, [route, routeMat]);

  const last = useRef({ t: 1, sw: null as SandboxState['switches'] | null, ahead: '' as string, pulse: 0 });

  useFrame((_, dt) => {
    const s = simRef.current;
    const L = last.current;
    L.t += dt;
    L.pulse += dt;
    const tg = targets.current;
    if (!tg) return;
    const { loc } = leadingEnd(net, s);
    if (L.t > 0.12 || L.sw !== s.switches) {
      L.t = 0;
      const ahead = switchAhead(net, loc, 450);
      L.ahead = ahead?.node ?? '';
      // Stand targets follow switch state.
      if (L.sw !== s.switches || !tg.instanceColor) {
        nodes.forEach((n, i) => tg.setColorAt(i, (s.switches[n] ?? 0) ? REVERSE : NORMAL));
        if (tg.instanceColor) tg.instanceColor.needsUpdate = true;
      }
      L.sw = s.switches;
      writeRoute(net, s, loc, ahead, route);
    }
    // The next switch's target is bigger and pulses gently. Targets always face along the track so the colour reads from a train.
    nodes.forEach((n, i) => {
      const p = spots[i]!;
      const big = n === L.ahead ? 1.7 + 0.25 * Math.sin(L.pulse * 5) : 1;
      m.makeRotationY(p.heading).scale(sv.set(big, big, big)).setPosition(p.x, p.y + 2.9 + (big - 1) * 0.8, p.z);
      tg.setMatrixAt(i, m);
    });
    tg.instanceMatrix.needsUpdate = true;
  });

  const onTap = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const i = e.instanceId;
    if (i === undefined || !onThrow) return;
    onThrow(nodes[i]!);
  };

  return (
    <>
      <mesh geometry={posts} material={postMat} />
      <instancedMesh ref={targets} args={[targetGeo, targetMat, nodes.length]} frustumCulled={false} />
      <instancedMesh ref={hits} args={[hitGeo, hitMat, nodes.length]} onClick={onTap} renderOrder={-1} />
      <mesh geometry={route} material={routeMat} frustumCulled={false} renderOrder={2} />
    </>
  );
}

/** Arrows along the route past the next switch, crosses on the other leg. */
function writeRoute(net: Network, s: SandboxState, loc: Parameters<typeof routePoints>[2], ahead: ReturnType<typeof switchAhead>, g: THREE.BufferGeometry) {
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const col = g.getAttribute('color') as THREE.BufferAttribute;
  let v = 0;
  const put = (x: number, y: number, z: number, c: THREE.Color) => {
    pos.setXYZ(v, x, y, z);
    col.setXYZ(v, c.r, c.g, c.b);
    v++;
  };
  const quad = (a: number[], b: number[], c: number[], d: number[], color: THREE.Color) => {
    put(a[0]!, a[1]!, a[2]!, color); put(b[0]!, b[1]!, b[2]!, color); put(c[0]!, c[1]!, c[2]!, color);
    put(a[0]!, a[1]!, a[2]!, color); put(c[0]!, c[1]!, c[2]!, color); put(d[0]!, d[1]!, d[2]!, color);
  };
  if (ahead && ahead.distance > 2) {
    const reverse = (s.switches[ahead.node] ?? 0) === 1;
    const color = ahead.facing ? (reverse ? REVERSE : NORMAL) : new THREE.Color('#bfe3ff');
    // Arrows: a few before the points, the rest down the leg the train will take.
    const start = Math.max(4, ahead.distance - 14);
    const pts = routePoints(net, s.switches, loc, start, ahead.distance + 4 * (ARROWS - 4), 4);
    for (const p of pts.slice(0, ARROWS)) arrow(p, color, quad);
    if (ahead.facing) {
      const other = reverse ? 0 : 1;
      const atSwitch = walk(net, s.switches, loc, ahead.distance).loc;
      const otherSw = { ...s.switches, [ahead.node]: other as 0 | 1 };
      for (const p of routePoints(net, otherSw, atSwitch, 9, 9 + 8 * (CROSSES - 1), 8)) cross(p, new THREE.Color('#ff4a3a'), quad);
    }
  }
  pos.needsUpdate = true;
  col.needsUpdate = true;
  g.setDrawRange(0, v);
}

type Quad = (a: number[], b: number[], c: number[], d: number[], color: THREE.Color) => void;

function frame(p: Pose) {
  const fx = Math.cos(p.heading);
  const fz = -Math.sin(p.heading);
  return { fx, fz, lx: -fz, lz: fx, y: p.y + RAIL_TOP + 0.05 };
}

function arrow(p: Pose, c: THREE.Color, quad: Quad) {
  const { fx, fz, lx, lz, y } = frame(p);
  const tip = [p.x + fx * 1.1, y, p.z + fz * 1.1];
  const t = 0.6;
  for (const side of [-1, 1]) {
    const end = [p.x - fx * 0.7 + lx * 1.25 * side, y, p.z - fz * 0.7 + lz * 1.25 * side];
    quad(tip, [tip[0]! - fx * t, y, tip[2]! - fz * t], [end[0]! - fx * t, y, end[2]! - fz * t], end, c);
  }
}

function cross(p: Pose, c: THREE.Color, quad: Quad) {
  const { fx, fz, lx, lz, y } = frame(p);
  const w = 0.3;
  for (const k of [1, -1]) {
    const ax = fx * 1.1 + lx * 1.1 * k;
    const az = fz * 1.1 + lz * 1.1 * k;
    const nx = (-az / 1.556) * w;
    const nz = (ax / 1.556) * w;
    quad([p.x - ax - nx, y, p.z - az - nz], [p.x - ax + nx, y, p.z - az + nz], [p.x + ax + nx, y, p.z + az + nz], [p.x + ax - nx, y, p.z + az - nz], c);
  }
}
