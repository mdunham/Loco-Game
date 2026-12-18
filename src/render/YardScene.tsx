import { useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { LocoId } from '../content/types';
import { LocoCanvas, SkyDome, SunRig, damp, prefersReducedMotion, useDisposeOnChange, useVertexColorMaterial } from './common';
import { YARD_PALETTE } from './palette';
import { RAIL_TOP } from './track';
import { TrainModel } from './TrainModel';
import { buildYardScenery, buildYardTrack } from './yardWorld';
import { loopPoint } from './yardPath';

export { YARD_LOOP_LENGTH, loopPoint, type LoopPoint } from './yardPath';

export interface YardSceneProps {
  loco: LocoId;
  /** Metres along the loop (any value; wraps). Written by the parent's sim loop. */
  positionRef: MutableRefObject<number>;
  /** m/s, written by the parent's sim loop. */
  speedRef: MutableRefObject<number>;
  /** Disables camera sway and particles. Defaults to the OS preference. */
  reducedMotion?: boolean;
}

/**
 * The Yard: free-drive loop with a chase camera. Purely presentational: the
 * parent steps the simulation and writes positionRef / speedRef.
 */
export function YardScene({ loco, positionRef, speedRef, reducedMotion }: YardSceneProps) {
  const osReduced = useMemo(() => prefersReducedMotion(), []);
  return (
    <LocoCanvas fov={55} label="The Yard: your locomotive on the practice loop">
      <YardWorld loco={loco} positionRef={positionRef} speedRef={speedRef} reducedMotion={reducedMotion ?? osReduced} />
    </LocoCanvas>
  );
}

const CHASE_BACK = 17;
const CHASE_UP = 7;
const CHASE_SIDE = 4;
const LOOK_AHEAD = 6;
const _want = new THREE.Vector3();
const _look = new THREE.Vector3();

function YardWorld({ loco, positionRef, speedRef, reducedMotion }: Required<YardSceneProps>) {
  const material = useVertexColorMaterial();
  const scenery = useMemo(() => buildYardScenery(), []);
  const track = useMemo(() => buildYardTrack(), []);
  useDisposeOnChange(scenery);
  useDisposeOnChange(track);

  const trainRef = useRef<THREE.Group>(null);
  const followRef = useRef(new THREE.Vector3());
  const camState = useRef({ init: false, pos: new THREE.Vector3(), look: new THREE.Vector3(), t: 0 });

  useFrame((state, dt) => {
    const pos = positionRef.current;
    const p = loopPoint(Number.isFinite(pos) ? pos : 0);
    const g = trainRef.current;
    if (g) {
      g.position.set(p.x, RAIL_TOP, p.z);
      g.rotation.y = p.heading;
    }
    followRef.current.set(p.x, 0, p.z);

    // Chase camera: behind, above and slightly outside the loop.
    const fx = Math.cos(p.heading);
    const fz = -Math.sin(p.heading);
    const lx = Math.sin(p.heading);
    const lz = Math.cos(p.heading);
    const cs = camState.current;
    cs.t += dt;
    const speed = Math.max(0, speedRef.current || 0);
    let swayY = 0;
    let swayL = 0;
    if (!reducedMotion) {
      const k = Math.min(1, speed / 20);
      swayY = Math.sin(cs.t * 1.7) * 0.25 * k;
      swayL = Math.sin(cs.t * 0.9) * 0.4 * k;
    }
    const back = CHASE_BACK + Math.min(speed, 40) * 0.12;
    const wantX = p.x - fx * back + lx * (CHASE_SIDE + swayL);
    const wantY = CHASE_UP + swayY;
    const wantZ = p.z - fz * back + lz * (CHASE_SIDE + swayL);
    const lookX = p.x + fx * LOOK_AHEAD;
    const lookZ = p.z + fz * LOOK_AHEAD;
    _want.set(wantX, wantY, wantZ);
    _look.set(lookX, 1.8, lookZ);
    if (!cs.init) {
      cs.pos.copy(_want);
      cs.look.copy(_look);
      cs.init = true;
    } else {
      cs.pos.lerp(_want, damp(3.2, dt));
      cs.look.lerp(_look, damp(6, dt));
    }
    state.camera.position.copy(cs.pos);
    state.camera.lookAt(cs.look);
  });

  return (
    <>
      <SkyDome top={YARD_PALETTE.skyTop} horizon={YARD_PALETTE.horizon} />
      <fog attach="fog" args={[YARD_PALETTE.horizon, 90, 540]} />
      <SunRig followRef={followRef} />
      <mesh geometry={scenery} material={material} receiveShadow />
      <mesh geometry={track} material={material} receiveShadow />
      <group ref={trainRef}>
        <TrainModel loco={loco} speedRef={speedRef} reducedMotion={reducedMotion} />
      </group>
    </>
  );
}
