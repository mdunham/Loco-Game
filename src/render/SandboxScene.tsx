import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CAR_KINDS, isLoco, type CarKind } from '../content/rollingStock';
import { ENGINES, type EngineId } from '../content/engines';
import type { Network } from '../sim/sandbox/network';
import { allPlacements, crossingActive, crossingSpots } from '../sim/sandbox/crossings';
import { placeVehicles, type SandboxState, type TimeOfDay, type VehiclePlacement } from '../sim/sandbox/physics';
import { LocoCanvas, SkyDome, SunRig, damp, useDisposeOnChange, useVertexColorMaterial } from './common';
import { YARD_PALETTE as P } from './palette';
import { RAIL_TOP } from './track';
import { TrainModel } from './TrainModel';
import type { EngineFx } from './trainRig';
import { buildCar, buildSandboxScenery, buildSandboxTrack, makeHeightFn } from './sandboxWorld';

export type CameraMode = 'chase' | 'cab' | 'orbit';

export interface SandboxSceneProps {
  net: Network;
  simRef: MutableRefObject<SandboxState>;
  /** m/s of the player's train (for wheel spin / smoke). */
  speedRef: MutableRefObject<number>;
  /** Player's engine type and wheelslip, updated by the parent at UI rate. */
  locoKind: EngineId;
  slipping: boolean;
  camera: CameraMode;
  reducedMotion: boolean;
  time: TimeOfDay;
  /** Cosmetic weather: rain greys the sky, dims the sun and pulls the fog in. */
  weather?: 'clear' | 'rain' | 'storm';
  /** Live engine state for exhaust, fans and ditch lights. */
  fxRef?: MutableRefObject<EngineFx>;
  /** Slack bumps: set to the bump's size; the cab and chase cameras shake and it decays. */
  joltRef?: MutableRefObject<number>;
}

/** Sky, sun and fog for each time of day. */
const LIGHTING: Record<TimeOfDay, { top: string; horizon: string; sun: string; sunI: number; hemiSky: string; hemiGround: string; hemiI: number; fog: [number, number]; head: number }> = {
  day: { top: P.skyTop, horizon: P.horizon, sun: '#ffe2b4', sunI: 2.6, hemiSky: '#fff1d6', hemiGround: '#7a6a48', hemiI: 1.5, fog: [160, 900], head: 0 },
  dusk: { top: '#2f3d6e', horizon: '#eea067', sun: '#ffab66', sunI: 1.3, hemiSky: '#f3c39a', hemiGround: '#4a3a30', hemiI: 0.75, fog: [140, 800], head: 30 },
  night: { top: '#03050c', horizon: '#18213b', sun: '#9fb4ff', sunI: 0.22, hemiSky: '#3d4b78', hemiGround: '#08080c', hemiI: 0.32, fog: [90, 650], head: 70 },
};

export function SandboxScene(props: SandboxSceneProps) {
  return (
    <LocoCanvas fov={props.camera === 'cab' ? 62 : 55} label="Sandbox railroad: your train on the layout">
      <World {...props} />
    </LocoCanvas>
  );
}

const _e = new THREE.Euler(0, 0, 0, 'YZX');
const _jolt = new THREE.Vector3();

function pose(obj: THREE.Object3D, p: VehiclePlacement) {
  obj.position.set(p.x, p.y + 0.05, p.z);
  const own = p.vehicle.reversed ? -p.grade : p.grade;
  _e.set(0, p.heading, Math.atan(own), 'YZX');
  obj.rotation.copy(_e);
}

/** Overcast version of a time of day's lighting. */
function wetLight(l: (typeof LIGHTING)[TimeOfDay], weather: 'clear' | 'rain' | 'storm'): (typeof LIGHTING)[TimeOfDay] {
  if (weather === 'clear') return l;
  const k = weather === 'storm' ? 0.7 : 0.5;
  const grey = (c: string) => '#' + new THREE.Color(c).lerp(new THREE.Color('#5b6170'), k).multiplyScalar(weather === 'storm' ? 0.7 : 0.85).getHexString();
  return {
    ...l,
    top: grey(l.top), horizon: grey(l.horizon), hemiSky: grey(l.hemiSky),
    sunI: l.sunI * (weather === 'storm' ? 0.2 : 0.35), hemiI: l.hemiI * 0.8,
    fog: [l.fog[0] * 0.4, l.fog[1] * (weather === 'storm' ? 0.45 : 0.6)],
    head: Math.max(l.head, 40),
  };
}

function World({ net, simRef, speedRef, locoKind, slipping, camera, reducedMotion, time, weather = 'clear', fxRef, joltRef }: SandboxSceneProps) {
  const material = useVertexColorMaterial();
  const height = useMemo(() => makeHeightFn(net), [net]);
  const scenery = useMemo(() => buildSandboxScenery(net, height), [net, height]);
  const track = useMemo(() => buildSandboxTrack(net), [net]);
  const cars = useMemo(() => Object.fromEntries(CAR_KINDS.map((k) => [k, buildCar(k)])) as Record<CarKind, THREE.BufferGeometry>, []);
  useDisposeOnChange(scenery);
  useDisposeOnChange(track);
  useEffect(() => () => Object.values(cars).forEach((g) => g.dispose()), [cars]);

  // One pooled mesh per car slot; vehicles are re-assigned each frame.
  const MAX_CARS = 40;
  const carMeshes = useRef<(THREE.Mesh | null)[]>([]);
  const locoRef = useRef<THREE.Group>(null);
  const followRef = useRef(new THREE.Vector3());
  const cam = useRef({ init: false, pos: new THREE.Vector3(), look: new THREE.Vector3() });
  const orbitTarget = useRef<{ target: THREE.Vector3; update: () => void } | null>(null);
  const { camera: threeCam } = useThree();
  const light = useMemo(() => wetLight(LIGHTING[time], weather), [time, weather]);
  const headRef = useRef<THREE.SpotLight>(null);
  const headTarget = useMemo(() => new THREE.Object3D(), []);
  // Crossing lamps: two alternating sets per crossing.
  const spots = useMemo(() => crossingSpots(net), [net]);
  const lampGeo = useMemo(() => {
    const sets: [THREE.BufferGeometry, THREE.BufferGeometry][] = [];
    for (const c of spots) {
      const ax = Math.cos(c.heading + Math.PI / 2);
      const az = -Math.sin(c.heading + Math.PI / 2);
      const pair: THREE.Vector3[][] = [[], []];
      for (const side of [-1, 1]) {
        const px = c.x + ax * side * 6 + Math.cos(c.heading) * side * 4.5;
        const pz = c.z + az * side * 6 - Math.sin(c.heading) * side * 4.5;
        for (const k of [0, 1]) {
          const along = (k === 0 ? -0.45 : 0.45);
          // Lamps face the road traffic approaching this post.
          pair[k]!.push(new THREE.Vector3(px + Math.cos(c.heading) * along - ax * side * 0.2, c.y + 3.1, pz - Math.sin(c.heading) * along - az * side * 0.2));
        }
      }
      const mk = (pts: THREE.Vector3[]) => {
        const parts = pts.map((v) => new THREE.SphereGeometry(0.2, 8, 6).translate(v.x, v.y, v.z));
        const g = mergeGeometries(parts);
        parts.forEach((x) => x.dispose());
        return g;
      };
      sets.push([mk(pair[0]!), mk(pair[1]!)]);
    }
    return sets;
  }, [spots]);
  useEffect(() => () => lampGeo.forEach(([a, b]) => { a.dispose(); b.dispose(); }), [lampGeo]);
  const lampMeshes = useRef<(THREE.Mesh | null)[]>([]);
  const lampMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ff3b2a', toneMapped: false, fog: false }), []);
  useEffect(() => () => lampMat.dispose(), [lampMat]);
  const crossT = useRef(0);

  useEffect(() => {
    cam.current.init = false;
  }, [camera]);

  useFrame((_, dt) => {
    const s = simRef.current;
    let carIdx = 0;
    let locoP: VehiclePlacement | null = null;
    for (const t of s.trains) {
      for (const p of placeVehicles(net, s.switches, t)) {
        if (isLoco(p.vehicle.kind)) {
          if (t.id === s.playerTrain) locoP = p;
          continue;
        }
        const m = carMeshes.current[carIdx++];
        if (!m) continue;
        m.visible = true;
        m.geometry = cars[p.vehicle.kind as CarKind];
        pose(m, p);
      }
    }
    for (let i = carIdx; i < MAX_CARS; i++) {
      const m = carMeshes.current[i];
      if (m) m.visible = false;
    }
    if (!locoP) return;
    const g = locoRef.current;
    if (g) {
      pose(g, locoP);
      // Slack: the engine runs ahead of (or back into) its cars by up to about half a metre.
      const pt = s.trains.find((t) => t.id === s.playerTrain);
      if (pt && pt.slack !== 0) {
        const h = locoP.vehicle.reversed ? locoP.heading - Math.PI : locoP.heading;
        g.position.x += Math.cos(h) * pt.slack;
        g.position.z -= Math.sin(h) * pt.slack;
      }
    }
    // Slack bumps shake the camera a little, then settle.
    let shake = 0;
    if (joltRef && !reducedMotion) {
      joltRef.current *= Math.exp(-dt * 5);
      shake = Math.min(0.25, joltRef.current * 0.12);
    }

    // Crossing lamps flash alternately about once a second while a train approaches.
    crossT.current += dt;
    if (crossT.current > 0.1 || reducedMotion) {
      const all = allPlacements(net, s);
      const phase = Math.floor(performance.now() / 500) % 2;
      spots.forEach((c, i) => {
        const on = crossingActive(c, all);
        const a = lampMeshes.current[i * 2];
        const b = lampMeshes.current[i * 2 + 1];
        if (a) a.visible = on && (reducedMotion || phase === 0);
        if (b) b.visible = on && (reducedMotion || phase === 1);
      });
      crossT.current = 0;
    }

    // Headlight on the end that's leading.
    const h = headRef.current;
    if (h && g) {
      const half = ENGINES[locoKind].length / 2;
      const lead = speedRef.current < -0.3 ? -1 : 1;
      h.position.set(lead * (half + 0.3), 3.1, 0);
      headTarget.position.set(lead * (half + 40), 0.5, 0);
    }
    followRef.current.set(locoP.x, locoP.y, locoP.z);

    // Cameras
    const fx = Math.cos(locoP.heading);
    const fz = -Math.sin(locoP.heading);
    const c = cam.current;
    if (camera === 'orbit') {
      const o = orbitTarget.current;
      if (o && !c.init) {
        o.target.set(locoP.x, locoP.y + 2, locoP.z);
        threeCam.position.set(locoP.x - fx * 22 + fz * 18, locoP.y + 12, locoP.z - fz * 22 - fx * 18);
        o.update();
        c.init = true;
      } else if (o) {
        const delta = new THREE.Vector3(locoP.x, locoP.y + 2, locoP.z).sub(o.target);
        o.target.add(delta);
        threeCam.position.add(delta);
        o.update();
      }
      return;
    }
    const want = new THREE.Vector3();
    const look = new THREE.Vector3();
    if (camera === 'cab') {
      // Eye sits just ahead of each cab's front windows, looking over the hood (see trainRig.ts).
      // The engineer sits on the right, looking along the hood or boiler (offsets in content/engines.ts).
      const { ahead: cabBack, up: cabUp, side } = ENGINES[locoKind].cab;
      const sx = -fz * side;
      const sz = fx * side;
      want.set(locoP.x + fx * cabBack + sx, locoP.y + cabUp, locoP.z + fz * cabBack + sz);
      look.set(locoP.x + sx + fx * (cabBack + 40), locoP.y + cabUp - 1.2 + Math.tan(Math.atan(locoP.vehicle.reversed ? -locoP.grade : locoP.grade)) * 40, locoP.z + sz + fz * (cabBack + 40));
      if (shake > 0.001) want.add(_jolt.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake));
      threeCam.position.copy(want);
      threeCam.lookAt(look);
      c.init = false;
      return;
    }
    // Chase: behind the direction of travel, so reversing shows where you're going.
    const dirSign = speedRef.current < -0.3 ? -1 : 1;
    const back = 20 + Math.min(Math.abs(speedRef.current), 40) * 0.25;
    const sway = reducedMotion ? 0 : Math.sin(performance.now() / 900) * 0.4;
    want.set(locoP.x - fx * back * dirSign + fz * sway, locoP.y + 8, locoP.z - fz * back * dirSign - fx * sway);
    const groundY = height(want.x, want.z) + 2.5;
    if (want.y < groundY) want.y = groundY;
    look.set(locoP.x + fx * 8 * dirSign, locoP.y + 2, locoP.z + fz * 8 * dirSign);
    if (!c.init) {
      c.pos.copy(want);
      c.look.copy(look);
      c.init = true;
    } else {
      c.pos.lerp(want, damp(3, dt));
      c.look.lerp(look, damp(6, dt));
    }
    threeCam.position.copy(c.pos);
    if (shake > 0.001) threeCam.position.setY(threeCam.position.y + (Math.random() - 0.5) * shake);
    threeCam.lookAt(c.look);
  });

  return (
    <>
      <SkyDome top={light.top} horizon={light.horizon} />
      <fog attach="fog" args={[light.horizon, light.fog[0], light.fog[1]]} />
      <SunRig followRef={followRef} shadowSize={30} color={light.sun} intensity={light.sunI} hemiSky={light.hemiSky} hemiGround={light.hemiGround} hemiIntensity={light.hemiI} />
      {lampGeo.map(([a, b], i) => (
        <group key={i}>
          <mesh geometry={a} material={lampMat} visible={false} ref={(m) => { lampMeshes.current[i * 2] = m; }} />
          <mesh geometry={b} material={lampMat} visible={false} ref={(m) => { lampMeshes.current[i * 2 + 1] = m; }} />
        </group>
      ))}
      <mesh geometry={scenery} material={material} receiveShadow />
      <mesh geometry={track} material={material} receiveShadow />
      {Array.from({ length: MAX_CARS }, (_, i) => (
        <mesh key={i} ref={(m) => { carMeshes.current[i] = m; }} material={material} castShadow visible={false} position={[0, RAIL_TOP, 0]} />
      ))}
      <group ref={locoRef}>
        <group position={[0, 0, 0]}>
          <TrainModel loco={locoKind} speedRef={speedRef} slipping={slipping} reducedMotion={reducedMotion} fxRef={fxRef} />
        </group>
        <primitive object={headTarget} />
        {light.head > 0 && (
          <spotLight ref={headRef} color="#fff2c8" intensity={light.head} distance={260} decay={1} angle={0.32} penumbra={0.55} target={headTarget} />
        )}
      </group>
      {camera === 'orbit' && (
        <OrbitControls
          ref={(o) => {
            orbitTarget.current = o as unknown as { target: THREE.Vector3; update: () => void } | null;
          }}
          enablePan={false}
          minDistance={8}
          maxDistance={160}
          maxPolarAngle={Math.PI * 0.48}
        />
      )}
    </>
  );
}
