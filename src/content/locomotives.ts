import type { Locomotive, LocoId } from './types';

export const LOCOMOTIVES: Record<LocoId, Locomotive> = {
  kettle: {
    id: 'kettle', name: 'Kettle', era: 'Steam, 1880s',
    blurb: 'A stubborn little tank engine. Slow, thirsty, and almost impossible to kill.',
    horn: 'steam-chime',
    milesPerDay: 58, fuelPerDay: 6.5, waterPerDay: 8, wearPerDay: 1.6,
    fuelCap: 90, waterCap: 90, fuelPriceMult: 1.0, lease: 150,
    grip: 0.8, power: 0.55,
    yard: { maxSpeed: 16, accel: 1.1, brake: 2.4, drag: 0.03 },
    colors: { body: '#2f2a26', trim: '#c8502a', cab: '#6b3b22' },
  },
  road: {
    id: 'road', name: 'Road', era: 'Diesel, 1950s',
    blurb: 'A road-switcher built for work. Honest power, honest fuel bill.',
    horn: 'diesel-air',
    milesPerDay: 76, fuelPerDay: 8, waterPerDay: 0, wearPerDay: 2.8,
    fuelCap: 100, waterCap: 0, fuelPriceMult: 1.0, lease: 450,
    grip: 0.65, power: 0.75,
    yard: { maxSpeed: 28, accel: 1.6, brake: 2.8, drag: 0.025 },
    colors: { body: '#e2a44a', trim: '#2b4a6b', cab: '#2b4a6b' },
  },
  bullet: {
    id: 'bullet', name: 'Bullet', era: 'High-speed, 1990s',
    blurb: 'Sleek, quick, and delicate. It eats miles and spare parts.',
    horn: 'electric-twotone',
    milesPerDay: 104, fuelPerDay: 6, waterPerDay: 0, wearPerDay: 5.0,
    fuelCap: 60, waterCap: 0, fuelPriceMult: 1.7, lease: 600,
    grip: 0.42, power: 0.95,
    yard: { maxSpeed: 55, accel: 2.4, brake: 3.4, drag: 0.02 },
    colors: { body: '#e8ecef', trim: '#b8232f', cab: '#1d2a36' },
  },
};

export const LOCO_ORDER: LocoId[] = ['kettle', 'road', 'bullet'];

/**
 * The fourteen-engine target roster. Only the three above are implemented in v1;
 * the rest are planned and NOT shown in the UI until they are playable.
 */
export const PLANNED_ROSTER = [
  'Kettle', 'Road', 'Bullet', 'Mogul', 'Prairie', 'Consolidation', 'Mallet', 'Shay',
  'Switcher', 'Streamliner', 'Freight Hauler', 'Commuter', 'Electric', 'Maglev',
] as const;
