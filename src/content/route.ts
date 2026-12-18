import type { Depot, Leg } from './types';

const P = (fuel: number, water: number, supplies: number, spares: number, sand: number, repair: number) => ({ fuel, water, supplies, spares, sand, repair });

/** Six depots → exactly five legs. */
export const DEPOTS: Depot[] = [
  { id: 'ember-tank', name: 'Ember Tank', blurb: 'A water tank, a coal stage, and a town that grew up around them.', prices: P(1.0, 1.0, 1.0, 1.0, 1.0, 1.0) },
  { id: 'switchback', name: 'Switchback', blurb: 'A mountain siding at the top of the worst grade on the line.', prices: P(1.2, 0.8, 1.15, 1.1, 0.9, 1.1) },
  { id: 'silver-bend', name: 'Silver Bend', blurb: 'A boomtown that charges boomtown prices.', prices: P(1.35, 1.2, 1.3, 1.2, 1.2, 1.25) },
  { id: 'coldwater', name: 'Coldwater Junction', blurb: 'Three lines meet at a river crossing. Cheap water, fair dealing.', prices: P(1.05, 0.6, 1.0, 0.95, 1.0, 0.9) },
  { id: 'dust-hollow', name: 'Dust Hollow', blurb: 'Last stop before the badlands. Stock up or regret it.', prices: P(1.3, 1.5, 1.25, 1.3, 1.1, 1.3) },
  { id: 'terminus', name: 'Golden Terminus', blurb: 'The end of the line, and the start of everything else.', prices: P(1, 1, 1, 1, 1, 1) },
];

export const LEGS: Leg[] = [
  { id: 'leg-1', name: 'The Open Prairie', from: 0, to: 1, miles: 170, terrain: 'grade',
    scripted: [ { at: 0.3, kind: 'event', id: 'cattle' }, { at: 0.88, kind: 'crisis', id: 'switchback-grade' } ] },
  { id: 'leg-2', name: 'High Trestles', from: 1, to: 2, miles: 190, terrain: 'trestle', scripted: [ { at: 0.5, kind: 'event', id: 'trestle' } ] },
  { id: 'leg-3', name: 'Silver River Run', from: 2, to: 3, miles: 200, terrain: 'river', scripted: [ { at: 0.55, kind: 'event', id: 'flood' } ] },
  { id: 'leg-4', name: 'The Long Flats', from: 3, to: 4, miles: 210, terrain: 'prairie', scripted: [ { at: 0.35, kind: 'event', id: 'rival' }, { at: 0.7, kind: 'event', id: 'dust' } ] },
  { id: 'leg-5', name: 'The Badlands', from: 4, to: 5, miles: 230, terrain: 'badlands', scripted: [ { at: 0.6, kind: 'event', id: 'ambush' } ] },
];

export const TOTAL_MILES = LEGS.reduce((s, l) => s + l.miles, 0);

/** Base prices (multiplied by depot.prices and, for fuel, loco.fuelPriceMult). */
export const BASE_PRICES = { fuel: 5, water: 1, supplies: 3, spares: 45, sand: 12, repair: 6 };

/** Crew of three: driver, Emmy, and a fireman/porter. */
export const CREW_SIZE = 3;
export const SUPPLIES_PER_PERSON_DAY = 1;
export const SUPPLIES_CAP = 90;
export const SPARES_CAP = 8;
export const SAND_CAP = 6;
