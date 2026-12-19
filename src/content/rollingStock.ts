import { ENGINES, ENGINE_ORDER, type EngineId } from './engines';

export type CarKind = 'boxcar' | 'hopper' | 'tank' | 'flat' | 'caboose' | 'coal' | 'gondola' | 'grain' | 'reefer' | 'coach';
export type VehicleKind = EngineId | CarKind;

export interface VehicleSpec {
  name: string;
  /** Coupler-to-coupler length, metres. */
  length: number;
  /** Mass, kg. */
  mass: number;
  color: string;
}

export interface LocoDrive {
  /** Max tractive effort at standstill, N. */
  tractiveEffort: number;
  /** Rail horsepower equivalent, W. */
  power: number;
  /** Design top speed, m/s (traction fades past this). */
  maxSpeed: number;
  /** Adhesion coefficient on dry rail. */
  adhesion: number;
  /** Throttle positions (excluding idle). */
  notches: number;
  traction: 'steam' | 'dc' | 'ac';
  /** Peak dynamic brake force, N (0 = none). */
  dynamicBrake: number;
  /** Power build-up rate, fraction of full output per second. */
  loadRate: number;
}

const engineSpecs = Object.fromEntries(
  ENGINE_ORDER.map((id) => [id, { name: ENGINES[id].name, length: ENGINES[id].length, mass: ENGINES[id].mass, color: ENGINES[id].colors.body }]),
) as Record<EngineId, VehicleSpec>;

export const VEHICLES: Record<VehicleKind, VehicleSpec> = {
  ...engineSpecs,
  boxcar: { name: 'Boxcar', length: 13.0, mass: 30_000, color: '#8a3b26' },
  hopper: { name: 'Ore hopper', length: 11.0, mass: 42_000, color: '#3d3a36' },
  tank: { name: 'Tank car', length: 12.0, mass: 38_000, color: '#262626' },
  flat: { name: 'Flatcar', length: 13.0, mass: 18_000, color: '#6b4a30' },
  caboose: { name: 'Caboose', length: 9.0, mass: 20_000, color: '#b8232f' },
  coal: { name: 'Loaded coal hopper', length: 12.2, mass: 110_000, color: '#4a4440' },
  gondola: { name: 'Gondola', length: 14.0, mass: 34_000, color: '#4f5a3a' },
  grain: { name: 'Covered hopper', length: 15.0, mass: 40_000, color: '#b9ad94' },
  reefer: { name: 'Reefer', length: 15.0, mass: 36_000, color: '#e6e1d2' },
  coach: { name: 'Coach', length: 22.0, mass: 48_000, color: '#2f5a46' },
};

export const LOCO_DRIVE = Object.fromEntries(ENGINE_ORDER.map((id) => [id, ENGINES[id].drive])) as Record<EngineId, LocoDrive>;

export const CAR_KINDS: CarKind[] = ['boxcar', 'hopper', 'tank', 'flat', 'caboose', 'coal', 'gondola', 'grain', 'reefer', 'coach'];

export const isLoco = (k: VehicleKind): k is EngineId => k in ENGINES;
