import type { Driver, DriverId } from './types';

export const DRIVERS: Record<DriverId, Driver> = {
  patrick: {
    id: 'patrick', name: 'Patrick', role: 'Engineer', portrait: 'patrick-engineer.jpg',
    blurb: 'Reads a grade like a book and keeps the fire just right.',
    perk: 'Burns 12% less fuel and grips better on grades.',
    fuelMult: 0.88, wearMult: 1.0, repairMult: 1.0, gripBonus: 0.08,
  },
  matthew: {
    id: 'matthew', name: 'Matthew', role: 'Mechanic', portrait: 'matthew-mechanic.jpg',
    blurb: 'Can fix anything with a wrench, wire, and a strong opinion.',
    perk: 'Engine wears 18% slower and repairs restore 50% more.',
    fuelMult: 1.0, wearMult: 0.82, repairMult: 1.5, gripBonus: 0,
  },
};

export const DRIVER_ORDER: DriverId[] = ['patrick', 'matthew'];

/** Emmy rides with every crew as lookout; she narrates events. */
export const LOOKOUT = { name: 'Emmy', role: 'Lookout', portrait: 'emmy-lookout.jpg' };
