import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { CAR_KINDS, isLoco, type CarKind } from '../content/rollingStock';
import type { LocoId } from '../content/types';
import type { Network } from '../sim/sandbox/network';
import { placeVehicles, type SandboxState, type VehiclePlacement } from '../sim/sandbox/physics';
import { LocoCanvas, SkyDome, SunRig, damp, useDisposeOnChange, useVertexColorMaterial } from './common';
import { YARD_PALETTE as P } from './palette';
import { RAIL_TOP } from './track';
import { TrainModel } from './TrainModel';
import { buildCar, buildSandboxScenery, buildSandboxTrack, makeHeightFn } from './sandboxWorld';

export type CameraMode = 'chase' | 'cab' | 'orbit';

export interface SandboxSceneProps {
  net: Network;
  simRef: MutableRefObject<SandboxState>;
  /** m/s of the player's train (for wheel spin / smoke). */
  speedRef: MutableRefObject<number>;
  /** Player's engine type and wheelslip, updated by the parent at UI rate. */
  locoKind: LocoId;
  slipping: boolean;
  camera: CameraMode;
  reducedMotion: boolean;
}

export function SandboxScene(props: SandboxSceneProps) {
  return (
    <LocoCanvas fov={props.camera === 'cab' ? 62 : 55} label="Sandbox railroad: your train on the layout">
      <World {...props} />
    </LocoCanvas>
  );
}

const _e = new THREE.Euler(0, 0, 0, 'YZX');

function pose(obj: THREE.Object3D, p: VehiclePlacement) {
  obj.position.set(p.x, p.y + 0.05, p.z);
  const own = p.vehicle.reversed ? -p.grade : p.grade;
  _e.set(0, p.heading, Math.atan(own), 'YZX');
  obj.rotation.copy(_e);
}

function World({ net, simRef, speedRef, locoKind, slipping, camera, reducedMotion }: SandboxSceneProps) {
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
    if (g) pose(g, locoP);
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
      const cabBack = locoKind === 'kettle' ? -0.6 : locoKind === 'road' ? 3.5 : 4.3;
      const cabUp = locoKind === 'kettle' ? 3.7 : locoKind === 'road' ? 4.15 : 3.6;
      // The engineer sits on the right, looking along the hood or boiler.
      const side = locoKind === 'kettle' ? 1.05 : locoKind === 'road' ? 1.2 : 0;
      const sx = -fz * side;
      const sz = fx * side;
      want.set(locoP.x + fx * cabBack + sx, locoP.y + cabUp, locoP.z + fz * cabBack + sz);
      look.set(locoP.x + sx + fx * (cabBack + 40), locoP.y + cabUp - 1.2 + Math.tan(Math.atan(locoP.vehicle.reversed ? -locoP.grade : locoP.grade)) * 40, locoP.z + sz + fz * (cabBack + 40));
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
    threeCam.lookAt(c.look);
  });

  return (
    <>
      <SkyDome top={P.skyTop} horizon={P.horizon} />
      <fog attach="fog" args={[P.horizon, 160, 900]} />
      <SunRig followRef={followRef} shadowSize={30} />
      <mesh geometry={scenery} material={material} receiveShadow />
      <mesh geometry={track} material={material} receiveShadow />
      {Array.from({ length: MAX_CARS }, (_, i) => (
        <mesh key={i} ref={(m) => { carMeshes.current[i] = m; }} material={material} castShadow visible={false} position={[0, RAIL_TOP, 0]} />
      ))}
      <group ref={locoRef}>
        <group position={[0, 0, 0]}>
          <TrainModel loco={locoKind} speedRef={speedRef} slipping={slipping} reducedMotion={reducedMotion} />
        </group>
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
