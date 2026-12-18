export type StoryId = 'frontier' | 'silver' | 'homestead' | 'midnight';
export type DriverId = 'patrick' | 'matthew';
export type LocoId = 'kettle' | 'road' | 'bullet';
export type PaceId = 'easy' | 'steady' | 'hard';
export type HornIdRef =
  | 'steam-chime' | 'diesel-air' | 'electric-twotone'
  | 'steam-hooter' | 'diesel-single' | 'diesel-heavy' | 'airchime' | 'electric-high';

export interface Locomotive {
  id: LocoId;
  name: string;
  era: string;
  blurb: string;
  horn: HornIdRef;
  /** Campaign: miles per day at steady pace, full condition. */
  milesPerDay: number;
  /** Campaign: fuel units burned per day at steady pace. */
  fuelPerDay: number;
  /** Campaign: water units per day (steam only, others ~0). */
  waterPerDay: number;
  /** Campaign: condition points lost per day at steady pace. */
  wearPerDay: number;
  fuelCap: number;
  waterCap: number;
  /** Multiplier on depot fuel price (Bullet uses refined fuel). */
  fuelPriceMult: number;
  /** Deducted from story starting cash: the lease for this engine. */
  lease: number;
  /** Grade crisis: tractive grip 0..1 (higher = slips later). */
  grip: number;
  /** Grade crisis: power 0..1. */
  power: number;
  /** Yard free-drive tuning. */
  yard: { maxSpeed: number; accel: number; brake: number; drag: number };
  /** Fallback-geometry palette. */
  colors: { body: string; trim: string; cab: string };
}

export interface Depot {
  id: string;
  name: string;
  blurb: string;
  /** Price multipliers vs. base prices. */
  prices: { fuel: number; water: number; supplies: number; spares: number; sand: number; repair: number };
}

export interface Leg {
  id: string;
  name: string;
  from: number; // depot index
  to: number;
  miles: number;
  terrain: 'prairie' | 'grade' | 'trestle' | 'badlands' | 'river';
  /** Scripted beats: fire at a fraction of the leg (0..1). */
  scripted: { at: number; kind: 'event' | 'crisis'; id: string }[];
}

export interface Story {
  id: StoryId;
  name: string;
  tagline: string;
  cargo: string;
  startCash: number;
  /** Paid on arrival at each depot after the first. */
  deliveryPay: number;
  /** Multiplies fuel burn (heavier consists). */
  loadFactor: number;
  /** Event weight overrides by event id. */
  eventWeights: Partial<Record<string, number>>;
  /** Fails the run if day exceeds this (Midnight only). */
  deadlineDay: number | null;
  scoreMult: number;
  lockedUntil: 'first-success' | null;
}

export interface Driver {
  id: DriverId;
  name: string;
  role: string;
  portrait: string;
  blurb: string;
  perk: string;
  fuelMult: number;
  wearMult: number;
  repairMult: number;
  /** Bonus to grade-crisis grip. */
  gripBonus: number;
}
