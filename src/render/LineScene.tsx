import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Leg, LocoId } from '../content/types';
import { LocoCanvas, SkyDome, SunRig, damp, prefersReducedMotion, useDisposeOnChange, useVertexColorMaterial } from './common';
import { BACK_LEN, CHUNK_LEN, buildLineBackdrop, buildLineChunk, buildLineStatic } from './lineWorld';
import { TERRAIN_PALETTES } from './palette';
import { RAIL_TOP, TRACK_COLORS } from './track';
import { TrainModel } from './TrainModel';

/** Scroll speed of the scenery when the train is rolling, in m/s. */
const SCROLL_SPEED = 16;

export interface LineSceneProps {
  loco: LocoId;
  terrain: Leg['terrain'];
  moving: boolean;
  /** Leg progress 0..1, used for a subtle time-of-day tint. */
  progress: number;
  reducedMotion?: boolean;
}

/**
 * The Line travel view: the train sits still while three terrain chunks
 * leapfrog past it, with a slow parallax backdrop.
 */
export function LineScene({ loco, terrain, moving, progress, reducedMotion }: LineSceneProps) {
  const osReduced = useMemo(() => prefersReducedMotion(), []);
  return (
    <LocoCanvas fov={42} label={`Your train travelling through ${terrain} country`}>
      <LineWorld loco={loco} terrain={terrain} moving={moving} progress={progress} reducedMotion={reducedMotion ?? osReduced} />
    </LocoCanvas>
  );
}

function LineWorld({ loco, terrain, moving, progress, reducedMotion }: Required<LineSceneProps>) {
  const material = useVertexColorMaterial();
  const chunk = useMemo(() => buildLineChunk(terrain), [terrain]);
  const fixed = useMemo(() => buildLineStatic(terrain), [terrain]);
  const backdrop = useMemo(() => buildLineBackdrop(terrain), [terrain]);
  useDisposeOnChange(chunk);
  useDisposeOnChange(fixed);
  useDisposeOnChange(backdrop);
  const p = TERRAIN_PALETTES[terrain];

  const chunks = useRef<(THREE.Mesh | null)[]>([]);
  const backs = useRef<(THREE.Mesh | null)[]>([]);
  const offset = useRef(0);
  const speedRef = useRef(0);
  const followRef = useRef(new THREE.Vector3(0, 0, 0));
  const t = useRef(0);

  useFrame((state, dt) => {
    const target = moving ? SCROLL_SPEED : 0;
    speedRef.current += (target - speedRef.current) * damp(1.2, dt);
    if (speedRef.current < 0.01) speedRef.current = 0;
    offset.current += speedRef.current * Math.min(dt, 0.1);
    t.current += dt;
    const o = offset.current;
    chunks.current.forEach((m, i) => {
      if (!m) return;
      const x = (((i * CHUNK_LEN - o) % (CHUNK_LEN * 3)) + CHUNK_LEN * 3) % (CHUNK_LEN * 3) - CHUNK_LEN;
      m.position.x = x;
    });
    backs.current.forEach((m, i) => {
      if (!m) return;
      const x = (((i * BACK_LEN - o * 0.15) % (BACK_LEN * 2)) + BACK_LEN * 2) % (BACK_LEN * 2) - BACK_LEN / 2;
      m.position.x = x;
    });
    const sway = reducedMotion ? 0 : Math.sin(t.current * 0.6) * 0.6 * Math.min(1, speedRef.current / SCROLL_SPEED);
    state.camera.position.set(-9 + sway, 6.5, 24);
    state.camera.lookAt(2, 1.6, 0);
  });

  // Late afternoon warms the sky as the leg goes on.
  const tint = useMemo(() => new THREE.Color('#ffffff').lerp(new THREE.Color('#ffc58a'), Math.max(0, progress - 0.5) * 0.6).getStyle(), [progress]);

  return (
    <>
      <SkyDome top={p.skyTop} horizon={p.horizon} tint={tint} />
      <fog attach="fog" args={[p.horizon, 80, 420]} />
      <SunRig followRef={followRef} />
      <mesh geometry={fixed} material={material} receiveShadow />
      {[0, 1, 2].map((i) => (
        <mesh key={i} ref={(m) => { chunks.current[i] = m; }} geometry={chunk} material={material} receiveShadow />
      ))}
      {[0, 1].map((i) => (
        <mesh key={i} ref={(m) => { backs.current[i] = m; }} geometry={backdrop} material={material} />
      ))}
      <group position={[0, RAIL_TOP, 0]}>
        <TrainModel loco={loco} speedRef={speedRef} reducedMotion={reducedMotion} />
      </group>
    </>
  );
}

export interface GradeSceneProps {
  loco: LocoId;
  /** Metres climbed along the grade. */
  position: number;
  /** Total grade length in metres. */
  length: number;
  speed: number;
  slipping: boolean;
  wetPatches: { start: number; end: number }[];
  reducedMotion?: boolean;
}

const GRADE_TILT = (8 * Math.PI) / 180;

/** The Switchback grade crisis: a side-on view of the train climbing a tilted track. */
export function GradeScene(props: GradeSceneProps) {
  const osReduced = useMemo(() => prefersReducedMotion(), []);
  return (
    <LocoCanvas fov={45} label="Your train climbing the Switchback grade">
      <GradeWorld {...props} reducedMotion={props.reducedMotion ?? osReduced} />
    </LocoCanvas>
  );
}

function GradeWorld({ loco, position, length, speed, slipping, wetPatches, reducedMotion }: GradeSceneProps & { reducedMotion: boolean }) {
  const material = useVertexColorMaterial();
  const chunk = useMemo(() => buildLineChunk('grade'), []);
  const fixed = useMemo(() => buildLineStatic('grade'), []);
  useDisposeOnChange(chunk);
  useDisposeOnChange(fixed);
  const p = TERRAIN_PALETTES.grade;
  const n = Math.ceil(length / CHUNK_LEN) + 2;
  const trainRef = useRef<THREE.Group>(null);
  const followRef = useRef(new THREE.Vector3());
  const cam = useRef({ x: 0, init: false });

  useFrame((state, dt) => {
    const g = trainRef.current;
    if (g) g.position.x = position;
    const c = cam.current;
    if (!c.init) {
      c.x = position;
      c.init = true;
    } else c.x += (position - c.x) * damp(4, dt);
    // Camera in the tilted frame, converted to world space.
    const local = new THREE.Vector3(c.x - 4, 5, 26).applyAxisAngle(new THREE.Vector3(0, 0, 1), GRADE_TILT);
    const look = new THREE.Vector3(c.x + 4, 1.5, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), GRADE_TILT);
    state.camera.position.copy(local);
    state.camera.lookAt(look);
    followRef.current.copy(look);
  });

  return (
    <>
      <SkyDome top={p.skyTop} horizon={p.horizon} />
      <fog attach="fog" args={[p.horizon, 70, 380]} />
      <SunRig followRef={followRef} />
      <group rotation={[0, 0, GRADE_TILT]}>
        <mesh geometry={fixed} material={material} receiveShadow />
        {Array.from({ length: n }, (_, i) => (
          <mesh key={i} geometry={chunk} material={material} position={[(i - 1) * CHUNK_LEN, 0, 0]} receiveShadow />
        ))}
        {wetPatches.map((w, i) => (
          <mesh key={i} position={[(w.start + w.end) / 2, RAIL_TOP + 0.01, 0]}>
            <boxGeometry args={[w.end - w.start, 0.04, 2.2]} />
            <meshStandardMaterial color="#2b3440" roughness={0.15} metalness={0.4} transparent opacity={0.75} />
          </mesh>
        ))}
        <mesh position={[length + 2, RAIL_TOP + 2, -2.5]}>
          <boxGeometry args={[0.3, 4, 0.3]} />
          <meshLambertMaterial color={TRACK_COLORS.rail} />
        </mesh>
        <mesh position={[length + 2, RAIL_TOP + 4.2, -2.5]}>
          <boxGeometry args={[2.4, 1, 0.1]} />
          <meshLambertMaterial color="#c8502a" />
        </mesh>
        <group ref={trainRef} position={[position, RAIL_TOP, 0]}>
          <TrainModel loco={loco} speed={slipping ? Math.max(speed, 8) : speed} slipping={slipping} reducedMotion={reducedMotion} />
        </group>
      </group>
    </>
  );
}
