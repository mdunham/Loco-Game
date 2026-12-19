import { buildNetwork } from '../sim/sandbox/network';
import { newSandbox, type SandboxState } from '../sim/sandbox/physics';
import { SANDBOX_LAYOUT } from './sandboxLayout';
import type { EngineId } from './engines';

/** Built once; the layout is static content. */
export const SANDBOX_NET = buildNetwork(SANDBOX_LAYOUT);

const len = (edge: string) => SANDBOX_NET.edges.get(edge)!.length;

/** The loaded unit train waiting at Black Ridge mine: 16 hoppers, about 1,760 tonnes. */
export const COAL_TRAIN_CARS = 16;
export const coalTrainSpot = () => ({ edge: 'k3', s: len('k3') - 4, dir: 1 as const });

/** Starting world: your engine at Ember Tank, freight cars waiting in the yard and at the quarry, a coal train at the mine. */
export function initialSandbox(loco: EngineId): SandboxState {
  return newSandbox(loco, { edge: 'm3', s: 30, dir: 1 }, [
    { edge: 'y2', s: len('y2') - 4, dir: 1, kinds: ['caboose', 'flat'] },
    { edge: 'y4', s: len('y4') - 4, dir: 1, kinds: ['boxcar', 'boxcar', 'boxcar'] },
    { edge: 'y5', s: len('y5') - 4, dir: 1, kinds: ['tank', 'tank', 'hopper'] },
    { edge: 'q3', s: len('q3') - 4, dir: 1, kinds: ['hopper', 'hopper', 'hopper'] },
    { edge: 's2', s: 120, dir: 1, kinds: ['boxcar', 'flat'] },
    { edge: 'e2', s: len('e2') - 4, dir: 1, kinds: ['hopper', 'boxcar'] },
    { ...coalTrainSpot(), kinds: Array.from({ length: COAL_TRAIN_CARS }, () => 'coal' as const) },
  ]);
}
