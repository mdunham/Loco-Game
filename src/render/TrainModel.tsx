import { useEffect, useMemo, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import type { EngineId } from '../content/engines';
import { createTrainRig, type EngineFx } from './trainRig';

export interface TrainModelProps {
  loco: EngineId;
  /** Speed in m/s (drives wheel spin and smoke rate). Ignored if speedRef is given. */
  speed?: number;
  /** Per-frame speed source (m/s) that avoids React re-renders. */
  speedRef?: RefObject<number>;
  /** Wheel slip: wheels spin fast, sparks and smoke at the rail. */
  slipping?: boolean;
  /** Disables particles (smoke, sparks). */
  reducedMotion?: boolean;
  /** Live engine state (load, dynamic brake, horn) for exhaust, fans and ditch lights. */
  fxRef?: RefObject<EngineFx>;
}

/**
 * Procedural low-poly locomotive. Origin at rail-top centre, facing +X,
 * gauge 1.5 units. Must be rendered inside an R3F <Canvas>.
 */
export function TrainModel({ loco, speed = 0, speedRef, slipping = false, reducedMotion = false, fxRef }: TrainModelProps) {
  const rig = useMemo(() => createTrainRig(loco), [loco]);
  useEffect(() => () => rig.dispose(), [rig]);
  useFrame((_, dt) => {
    rig.update(dt, speedRef ? speedRef.current : speed, slipping, reducedMotion, fxRef?.current ?? undefined);
  });
  return <primitive object={rig.group} />;
}
