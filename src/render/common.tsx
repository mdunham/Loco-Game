/**
 * Shared scene plumbing: the canvas wrapper, gradient sky dome, a sun light
 * whose single shadow map follows the train, and small hooks.
 */
import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { makeVertexColorMaterial } from './geom';

export function LocoCanvas({ children, fov = 50, label }: { children: ReactNode; fov?: number; label?: string }) {
  return (
    <Canvas
      dpr={[1, 2]}
      flat
      shadows="percentage"
      gl={{ antialias: true, powerPreference: 'high-performance', alpha: false }}
      camera={{ fov, near: 0.5, far: 1400, position: [0, 10, 30] }}
      style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none' }}
      aria-label={label}
      role="img"
    >
      {children}
    </Canvas>
  );
}

/** Shared flat-shaded vertex-colour material, disposed with the scene. */
export function useVertexColorMaterial(): THREE.MeshLambertMaterial {
  const mat = useMemo(() => makeVertexColorMaterial(), []);
  useEffect(() => () => mat.dispose(), [mat]);
  return mat;
}

/** Dispose a GPU resource when it is replaced or the component unmounts. */
export function useDisposeOnChange(resource: { dispose(): void }): void {
  useEffect(() => () => resource.dispose(), [resource]);
}

const DOME_R = 700;

/** Gradient sky sphere that follows the camera (no fog, drawn first). */
export function SkyDome({ top, horizon, tint = '#ffffff' }: { top: string; horizon: string; tint?: string }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const geo = useMemo(() => {
    const g = new THREE.SphereGeometry(DOME_R, 18, 12);
    const pos = g.getAttribute('position');
    const cTop = new THREE.Color(top);
    const cHor = new THREE.Color(horizon);
    const cBelow = new THREE.Color(horizon).multiplyScalar(0.92);
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / DOME_R;
      if (y < 0) c.copy(cBelow);
      else c.copy(cHor).lerp(cTop, Math.pow(y, 0.55));
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
  }, [top, horizon]);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame(({ camera }) => {
    meshRef.current?.position.copy(camera.position);
  });
  return (
    <mesh ref={meshRef} geometry={geo} renderOrder={-10} frustumCulled={false}>
      <meshBasicMaterial vertexColors side={THREE.BackSide} fog={false} depthWrite={false} color={tint} />
    </mesh>
  );
}

/**
 * Warm key light with one small shadow map that tracks `followRef` so the
 * train always has a crisp contact shadow without a huge shadow camera.
 */
export function SunRig({
  followRef,
  color = '#ffe2b4',
  intensity = 2.6,
  offset = [18, 30, 14],
  hemiSky = '#fff1d6',
  hemiGround = '#7a6a48',
  hemiIntensity = 1.5,
  shadowSize = 18,
}: {
  followRef: RefObject<THREE.Vector3>;
  color?: string;
  intensity?: number;
  offset?: [number, number, number];
  hemiSky?: string;
  hemiGround?: string;
  hemiIntensity?: number;
  shadowSize?: number;
}) {
  const lightRef = useRef<THREE.DirectionalLight>(null);
  useFrame(() => {
    const light = lightRef.current;
    const t = followRef.current;
    if (!light || !t) return;
    light.position.set(t.x + offset[0], t.y + offset[1], t.z + offset[2]);
    light.target.position.copy(t);
    light.target.updateMatrixWorld();
  });
  return (
    <>
      <hemisphereLight args={[hemiSky, hemiGround, hemiIntensity]} />
      <directionalLight
        ref={lightRef}
        color={color}
        intensity={intensity}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0006}
        shadow-normalBias={0.03}
        shadow-camera-left={-shadowSize}
        shadow-camera-right={shadowSize}
        shadow-camera-top={shadowSize}
        shadow-camera-bottom={-shadowSize}
        shadow-camera-near={1}
        shadow-camera-far={120}
      />
    </>
  );
}

/** Distance needed for a perspective camera to frame width×height at the target. */
export function fitDistance(camera: THREE.Camera, aspect: number, width: number, height: number): number {
  const fov = camera instanceof THREE.PerspectiveCamera ? camera.fov : 50;
  const v = THREE.MathUtils.degToRad(fov) / 2;
  const tanV = Math.tan(v);
  const tanH = tanV * Math.max(0.1, aspect);
  return Math.max(width / 2 / tanH, height / 2 / tanV);
}

/** Frame-rate independent smoothing factor. */
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * Math.min(dt, 0.1));

/** True if the OS asks for reduced motion (used as the default when the prop is omitted). */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
