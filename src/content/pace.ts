import type { PaceId } from './types';

export interface Pace {
  id: PaceId;
  name: string;
  blurb: string;
  speed: number;
  fuel: number;
  wear: number;
  eventChance: number;
  moralePerDay: number;
}

export const PACES: Record<PaceId, Pace> = {
  easy: { id: 'easy', name: 'Easy', blurb: 'Gentle on the engine and the crew.', speed: 0.75, fuel: 0.72, wear: 0.6, eventChance: 0.24, moralePerDay: 1 },
  steady: { id: 'steady', name: 'Steady', blurb: 'The timetable pace.', speed: 1.0, fuel: 1.0, wear: 1.0, eventChance: 0.38, moralePerDay: -1.5 },
  hard: { id: 'hard', name: 'Hard', blurb: 'Wide open throttle. Fast, costly, tiring.', speed: 1.3, fuel: 1.45, wear: 2.0, eventChance: 0.42, moralePerDay: -4 },
};

export const PACE_ORDER: PaceId[] = ['easy', 'steady', 'hard'];
