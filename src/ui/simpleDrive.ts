/**
 * Simple controls: drive like a car. A direction toggle, a gas pedal and a
 * brake pedal, held down. This maps them onto the real cab controls each
 * frame, so the simulation is the same in both modes:
 * - Gas: power builds while held (notch 1 to 8 over about 3 s); let go and the throttle closes.
 * - Brake: braking builds while held. Engines with a dynamic brake use it at speed,
 *   blended with a lighter air application; the others use the air brake.
 *   Near a stand the engine brake takes over, and it holds the train when stopped.
 * - Sand goes on by itself when the wheels slip.
 */
import type { Controls } from '../sim/sandbox/physics';

export type ControlMode = 'simple' | 'advanced';
export const CONTROL_MODE_KEY = 'loco-controls-mode';

type StoreLike = Pick<Storage, 'getItem' | 'setItem'>;

/** The saved choice, or null if the player hasn't picked yet. */
export function loadControlMode(store: StoreLike): ControlMode | null {
  try {
    const v = store.getItem(CONTROL_MODE_KEY);
    return v === 'simple' || v === 'advanced' ? v : null;
  } catch {
    return null;
  }
}

export function saveControlMode(store: StoreLike, mode: ControlMode) {
  try {
    store.setItem(CONTROL_MODE_KEY, mode);
  } catch {
    /* storage blocked: the choice lasts for this visit */
  }
}

export interface Pedals {
  direction: 1 | -1;
  gas: boolean;
  brake: boolean;
  /** 0..1, how far each pedal has built up while held. */
  gasLevel: number;
  brakeLevel: number;
}

export const newPedals = (direction: 1 | -1 = 1): Pedals => ({ direction, gas: false, brake: false, gasLevel: 0, brakeLevel: 0 });

const GAS_RISE = 1 / 3; // full power after holding ~3 s
const BRAKE_RISE = 1 / 2; // full braking after holding ~2 s

/** Advance the pedals by dt and work out the cab controls they stand for. */
export function simpleControls(
  p: Pedals,
  dt: number,
  sim: { speed: number; hasDynamic: boolean; slipping: boolean },
): { pedals: Pedals; controls: Controls } {
  const brake = p.brake;
  const gas = p.gas && !brake;
  const gasLevel = gas ? Math.min(1, p.gasLevel + dt * GAS_RISE) : 0;
  const brakeLevel = brake ? Math.min(1, p.brakeLevel + dt * BRAKE_RISE) : 0;
  const v = Math.abs(sim.speed);
  const dynamicOk = sim.hasDynamic && v > 2;
  const stopped = v < 0.3;
  const controls: Controls = {
    reverser: p.direction,
    notch: gas ? Math.max(1, Math.ceil(gasLevel * 8)) : 0,
    dynamic: dynamicOk ? brakeLevel : 0,
    trainBrake: brakeLevel * (dynamicOk ? 0.5 : 0.75),
    emergency: false,
    // Auto-hold when stopped without gas; the engine brake finishes a stop below ~4 mph.
    indep: gas ? 0 : stopped ? 1 : brake && v < 1.8 ? brakeLevel : 0,
    sand: sim.slipping,
  };
  return { pedals: { ...p, gas: p.gas, brake: p.brake, gasLevel, brakeLevel }, controls };
}
