/**
 * Grade crossings: where each one is, and whether its lights and bell should
 * be working (a moving train within warning distance, or any train standing
 * on it). Pure helpers used by the scene and the sound; no game rules.
 */
import { CROSSINGS } from '../../content/sandboxLayout';
import { poseAt, type Network } from './network';
import type { SandboxState, VehiclePlacement } from './physics';
import { placeVehicles } from './physics';

export interface CrossingSpot {
  id: string;
  road: string;
  x: number;
  y: number;
  z: number;
  heading: number;
}

export function crossingSpots(net: Network): CrossingSpot[] {
  return CROSSINGS.map((c) => {
    const p = poseAt(net, c.edge, c.s);
    return { id: c.id, road: c.road, x: p.x, y: p.y, z: p.z, heading: p.heading };
  });
}

const WARN = 190; // metres: roughly 25 seconds' warning at 17 mph
const OCCUPIED = 14;

/** All vehicles with their train's speed, for crossing checks. */
export function allPlacements(net: Network, s: SandboxState): { p: VehiclePlacement; speed: number }[] {
  return s.trains.flatMap((t) => placeVehicles(net, s.switches, t).map((p) => ({ p, speed: t.speed })));
}

export function crossingActive(spot: CrossingSpot, vehicles: { p: VehiclePlacement; speed: number }[]): boolean {
  for (const { p, speed } of vehicles) {
    const d = Math.hypot(p.x - spot.x, p.z - spot.z);
    if (d < OCCUPIED) return true;
    if (d < WARN && Math.abs(speed) > 0.3) {
      // Only when heading towards the crossing (or still on the approach behind it).
      const toX = spot.x - p.x;
      const toZ = spot.z - p.z;
      const hx = Math.cos(p.heading) * Math.sign(speed) * (p.vehicle.reversed ? -1 : 1);
      const hz = -Math.sin(p.heading) * Math.sign(speed) * (p.vehicle.reversed ? -1 : 1);
      if (toX * hx + toZ * hz > -OCCUPIED) return true;
    }
  }
  return false;
}
