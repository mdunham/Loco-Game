import type { LocoId } from './types';

export type CarKind = 'boxcar' | 'hopper' | 'tank' | 'flat' | 'caboose';
export type VehicleKind = LocoId | CarKind;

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
}

export const VEHICLES: Record<VehicleKind, VehicleSpec> = {
  kettle: { name: 'Kettle', length: 9.4, mass: 48_000, color: '#2f2a26' },
  road: { name: 'Road', length: 13.4, mass: 110_000, color: '#e2a44a' },
  bullet: { name: 'Bullet', length: 14.5, mass: 68_000, color: '#e8ecef' },
  boxcar: { name: 'Boxcar', length: 13.0, mass: 30_000, color: '#8a3b26' },
  hopper: { name: 'Ore hopper', length: 11.0, mass: 42_000, color: '#3d3a36' },
  tank: { name: 'Tank car', length: 12.0, mass: 38_000, color: '#262626' },
  flat: { name: 'Flatcar', length: 13.0, mass: 18_000, color: '#6b4a30' },
  caboose: { name: 'Caboose', length: 9.0, mass: 20_000, color: '#b8232f' },
};

export const LOCO_DRIVE: Record<LocoId, LocoDrive> = {
  kettle: { tractiveEffort: 95_000, power: 420_000, maxSpeed: 22, adhesion: 0.24, notches: 8 },
  road: { tractiveEffort: 260_000, power: 1_300_000, maxSpeed: 31, adhesion: 0.27, notches: 8 },
  bullet: { tractiveEffort: 160_000, power: 3_200_000, maxSpeed: 70, adhesion: 0.22, notches: 8 },
};

export const CAR_KINDS: CarKind[] = ['boxcar', 'hopper', 'tank', 'flat', 'caboose'];

export const isLoco = (k: VehicleKind): k is LocoId => k === 'kettle' || k === 'road' || k === 'bullet';
