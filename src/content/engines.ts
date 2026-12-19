/**
 * Sandbox engine roster. The first three are the campaign locomotives (see
 * locomotives.ts); the rest are sandbox-only. Physics numbers are rounded
 * real-world figures for each type, so they feel different to drive:
 * the Switcher lugs but tops out low, the Hauler moves anything, the
 * Streamliner and Electric are fast, and the steam engines need sand on grades.
 */
import type { HornIdRef, LocoId } from './types';

export type EngineId = LocoId | 'mogul' | 'switcher' | 'hauler' | 'streamliner' | 'electric' | 'heavy';
/** How the wheels are driven: AC traction control creeps at the adhesion limit, DC and steam slip and lose grip. */
export type Traction = 'steam' | 'dc' | 'ac';
export type EngineFamily = 'steam' | 'diesel' | 'electric';

export interface EngineDef {
  id: EngineId;
  name: string;
  era: string;
  blurb: string;
  family: EngineFamily;
  horn: HornIdRef;
  colors: { body: string; trim: string; cab: string };
  /** Coupler-to-coupler length (steam includes the tender), metres. */
  length: number;
  /** Mass, kg. */
  mass: number;
  drive: {
    tractiveEffort: number; power: number; maxSpeed: number; adhesion: number; notches: number;
    traction: Traction;
    /** Peak dynamic brake force, N (0 = none fitted). */
    dynamicBrake: number;
    /** How fast power builds, fraction of full output per second (diesel engines take seconds to load up). */
    loadRate: number;
  };
  /** Cab camera: metres ahead of centre, eye height, offset to the engineer's (right) side. */
  cab: { ahead: number; up: number; side: number };
  /** Engine sound pitch relative to the recording (1 = Road). */
  pitch: number;
}

export const ENGINES: Record<EngineId, EngineDef> = {
  kettle: {
    id: 'kettle', name: 'Kettle', era: 'Steam tank engine, 1880s', family: 'steam', horn: 'steam-chime',
    blurb: 'A stubborn little tank engine. Slow, thirsty, and almost impossible to kill.',
    colors: { body: '#2f2a26', trim: '#c8502a', cab: '#6b3b22' }, length: 9.4, mass: 48_000,
    drive: { tractiveEffort: 95_000, power: 420_000, maxSpeed: 22, adhesion: 0.24, notches: 8, traction: 'steam', dynamicBrake: 0, loadRate: 0.8 },
    cab: { ahead: -0.6, up: 3.7, side: 1.05 }, pitch: 1,
  },
  mogul: {
    id: 'mogul', name: 'Mogul', era: 'Steam 2-6-0 with tender, 1900s', family: 'steam', horn: 'steam-hooter',
    blurb: 'A proper road engine with a tender full of coal. Deep whistle, long legs.',
    colors: { body: '#1f2a24', trim: '#b38a3a', cab: '#2a3b30' }, length: 18.5, mass: 95_000,
    drive: { tractiveEffort: 135_000, power: 700_000, maxSpeed: 27, adhesion: 0.25, notches: 8, traction: 'steam', dynamicBrake: 0, loadRate: 0.8 },
    cab: { ahead: 2.0, up: 3.9, side: 1.05 }, pitch: 0.85,
  },
  switcher: {
    id: 'switcher', name: 'Switcher', era: 'Diesel yard switcher, 1940s', family: 'diesel', horn: 'diesel-single',
    blurb: 'Short hood, big window, all low-end grunt. Made for shoving cars around the yard.',
    colors: { body: '#2e5d3a', trim: '#e8c547', cab: '#2e5d3a' }, length: 13.0, mass: 105_000,
    drive: { tractiveEffort: 210_000, power: 750_000, maxSpeed: 20, adhesion: 0.28, notches: 8, traction: 'dc', dynamicBrake: 0, loadRate: 0.3 },
    cab: { ahead: -2.4, up: 4.4, side: 1.15 }, pitch: 1.18,
  },
  road: {
    id: 'road', name: 'Road', era: 'Diesel road-switcher, 1950s', family: 'diesel', horn: 'diesel-air',
    blurb: 'A road-switcher built for work. Honest power, honest fuel bill.',
    colors: { body: '#e2a44a', trim: '#2b4a6b', cab: '#2b4a6b' }, length: 13.4, mass: 110_000,
    drive: { tractiveEffort: 260_000, power: 1_300_000, maxSpeed: 31, adhesion: 0.27, notches: 8, traction: 'dc', dynamicBrake: 180_000, loadRate: 0.25 },
    cab: { ahead: 3.5, up: 4.15, side: 1.2 }, pitch: 1,
  },
  streamliner: {
    id: 'streamliner', name: 'Streamliner', era: 'Streamlined passenger diesel, 1930s', family: 'diesel', horn: 'airchime',
    blurb: 'Chrome nose, chime horn and a long stride. It wants a clear line and a timetable.',
    colors: { body: '#c9ccd1', trim: '#b8232f', cab: '#1d2a36' }, length: 20.5, mass: 140_000,
    drive: { tractiveEffort: 170_000, power: 1_500_000, maxSpeed: 45, adhesion: 0.25, notches: 8, traction: 'dc', dynamicBrake: 0, loadRate: 0.25 },
    cab: { ahead: 8.0, up: 4.05, side: 0.6 }, pitch: 1.07,
  },
  hauler: {
    id: 'hauler', name: 'Freight Hauler', era: 'Six-axle freight diesel, 1990s', family: 'diesel', horn: 'diesel-heavy',
    blurb: 'Six motors, 4,400 horsepower and a wide-nose cab. It will drag the whole yard uphill.',
    colors: { body: '#1f3f7a', trim: '#f2c230', cab: '#1f3f7a' }, length: 22.5, mass: 190_000,
    drive: { tractiveEffort: 420_000, power: 3_300_000, maxSpeed: 33, adhesion: 0.33, notches: 8, traction: 'dc', dynamicBrake: 380_000, loadRate: 0.18 },
    cab: { ahead: 6.7, up: 4.3, side: 0.75 }, pitch: 0.86,
  },
  heavy: {
    id: 'heavy', name: 'Big Iron', era: 'Six-axle AC heavy-haul diesel, 2000s', family: 'diesel', horn: 'diesel-heavy',
    blurb: 'Two hundred tonnes, 4,400 hp and AC traction that grips like a vice. Built to drag a mile of coal up a grade. Give it time to load up.',
    colors: { body: '#363b42', trim: '#d4462f', cab: '#363b42' }, length: 22.6, mass: 195_000,
    drive: { tractiveEffort: 800_000, power: 3_280_000, maxSpeed: 33.5, adhesion: 0.36, notches: 8, traction: 'ac', dynamicBrake: 500_000, loadRate: 0.12 },
    cab: { ahead: 6.9, up: 4.35, side: 0.75 }, pitch: 0.8,
  },
  electric: {
    id: 'electric', name: 'Electric', era: 'Mainline electric, 1970s', family: 'electric', horn: 'electric-high',
    blurb: 'Boxy, quiet and brutally quick off the mark. Draws power from the wire overhead.',
    colors: { body: '#a8322c', trim: '#e9e4d8', cab: '#20262d' }, length: 17.0, mass: 120_000,
    drive: { tractiveEffort: 300_000, power: 4_000_000, maxSpeed: 44, adhesion: 0.3, notches: 8, traction: 'dc', dynamicBrake: 260_000, loadRate: 0.5 },
    cab: { ahead: 8.3, up: 3.9, side: 0.7 }, pitch: 1,
  },
  bullet: {
    id: 'bullet', name: 'Bullet', era: 'High-speed electric, 1990s', family: 'electric', horn: 'electric-twotone',
    blurb: 'Sleek, quick, and delicate. Light on its feet, so mind the grades.',
    colors: { body: '#e8ecef', trim: '#b8232f', cab: '#1d2a36' }, length: 14.5, mass: 68_000,
    drive: { tractiveEffort: 160_000, power: 3_200_000, maxSpeed: 70, adhesion: 0.22, notches: 8, traction: 'ac', dynamicBrake: 200_000, loadRate: 0.6 },
    cab: { ahead: 4.3, up: 3.6, side: 0 }, pitch: 1,
  },
};

/** Picker order: steam, then diesel, then electric. */
export const ENGINE_ORDER: EngineId[] = ['kettle', 'mogul', 'switcher', 'road', 'streamliner', 'hauler', 'heavy', 'electric', 'bullet'];

export const isEngineId = (k: string): k is EngineId => k in ENGINES;

/** 0..1 ratings for the picker's stat bars. */
export function engineRatings(id: EngineId) {
  const d = ENGINES[id].drive;
  return {
    pull: Math.min(1, d.tractiveEffort / 800_000),
    speed: Math.min(1, d.maxSpeed / 70),
    power: Math.min(1, d.power / 4_000_000),
    grip: Math.min(1, (d.adhesion - 0.18) / 0.16),
  };
}
