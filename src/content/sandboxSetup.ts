import { buildNetwork } from '../sim/sandbox/network';
import { addCuts, newSandbox, type SandboxState, type Spot } from '../sim/sandbox/physics';
import { SANDBOX_LAYOUT } from './sandboxLayout';
import type { EngineId } from './engines';

/** Built once; the layout is static content. */
export const SANDBOX_NET = buildNetwork(SANDBOX_LAYOUT);

const len = (edge: string) => SANDBOX_NET.edges.get(edge)!.length;

/** The loaded unit train waiting at Black Ridge mine: 16 hoppers, about 1,760 tonnes. */
export const COAL_TRAIN_CARS = 16;
export const coalTrainSpot = () => ({ edge: 'k3', s: len('k3') - 4, dir: 1 as const });

/** Starting world: your engine at Ember Tank, freight cars waiting in the yards and at the industries, a coal train at the mine. */
export function initialSandbox(loco: EngineId): SandboxState {
  return addCuts(newSandbox(loco, { edge: 'm3', s: 30, dir: 1 }, [
    { edge: 'y2', s: len('y2') - 4, dir: 1, kinds: ['caboose', 'flat'] },
    { edge: 'y4', s: len('y4') - 4, dir: 1, kinds: ['boxcar', 'boxcar', 'boxcar'] },
    { edge: 'y5', s: len('y5') - 4, dir: 1, kinds: ['tank', 'tank', 'hopper'] },
    { edge: 'q3', s: len('q3') - 4, dir: 1, kinds: ['hopper', 'hopper', 'hopper'] },
    { edge: 's2', s: 120, dir: 1, kinds: ['boxcar', 'flat'] },
    { edge: 'e2', s: len('e2') - 4, dir: 1, kinds: ['hopper', 'boxcar'] },
    { ...coalTrainSpot(), kinds: Array.from({ length: COAL_TRAIN_CARS }, () => 'coal' as const) },
  ]), v4Cuts());
}

/**
 * Cars added with the v4 railroad: a full Hollis yard, coaches at Northgate,
 * and a few cars waiting at the new industries. Every spot is on track that
 * did not exist before v4, so old saves take them without collisions.
 */
export function v4Cuts(): Spot[] {
  return [
    { edge: 'ht1', s: len('ht1') - 6, dir: 1, kinds: ['boxcar', 'boxcar', 'reefer', 'reefer', 'gondola'] },
    { edge: 'ht2', s: len('ht2') - 6, dir: 1, kinds: ['tank', 'tank', 'tank', 'grain', 'grain'] },
    { edge: 'ht3', s: len('ht3') - 6, dir: 1, kinds: ['gondola', 'gondola', 'flat', 'flat'] },
    { edge: 'ht4', s: len('ht4') - 6, dir: 1, kinds: ['caboose'] },
    { edge: 'g5', s: len('g5') - 4, dir: 1, kinds: ['coach', 'coach', 'coach'] },
    { edge: 'f2', s: len('f2') - 4, dir: 1, kinds: ['reefer'] },
    { edge: 'sa2', s: len('sa2') - 4, dir: 1, kinds: ['boxcar', 'boxcar'] },
  ];
}
