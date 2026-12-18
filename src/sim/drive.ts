/**
 * Free-drive train model for The Yard. Pure and deterministic: given the same
 * inputs and dt sequence it produces the same state. No physics engine.
 */
export interface DriveSpec {
  /** Top speed in m/s. */
  maxSpeed: number;
  /** Acceleration at full throttle from standstill, m/s^2. */
  accel: number;
  /** Deceleration at full brake, m/s^2. */
  brake: number;
  /** Passive rolling/air drag coefficient (per second, proportional to speed). */
  drag: number;
}

export interface DriveState {
  /** Distance along the loop, metres. */
  position: number;
  /** Signed speed, m/s. Forward only in v1 (>= 0). */
  speed: number;
}

export interface DriveInput {
  throttle: number; // 0..1
  brake: number; // 0..1
}

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function stepDrive(state: DriveState, input: DriveInput, spec: DriveSpec, dt: number): DriveState {
  const throttle = clamp01(input.throttle);
  const brake = clamp01(input.brake);
  const dtc = Math.min(Math.max(dt, 0), 0.1); // guard against tab-switch spikes
  // Tractive effort fades as the engine approaches top speed.
  const headroom = Math.max(0, 1 - state.speed / spec.maxSpeed);
  const a = throttle * spec.accel * headroom - spec.drag * state.speed - brake * spec.brake;
  let speed = state.speed + a * dtc;
  if (speed < 0) speed = 0;
  if (speed > spec.maxSpeed) speed = spec.maxSpeed;
  return { position: state.position + speed * dtc, speed };
}

export const MPS_TO_MPH = 2.236936;
