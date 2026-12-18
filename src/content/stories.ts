import type { Story, StoryId } from './types';

export const STORIES: Record<StoryId, Story> = {
  frontier: {
    id: 'frontier', name: 'Frontier', tagline: 'Carry the mail and the hope of the line.',
    cargo: 'mail and general freight', startCash: 1200, deliveryPay: 260, loadFactor: 1.0,
    eventWeights: {}, deadlineDay: null, scoreMult: 1.0, lockedUntil: null,
  },
  silver: {
    id: 'silver', name: 'Silver', tagline: 'Haul ore out of the hills. Everyone wants a piece.',
    cargo: 'silver ore', startCash: 1050, deliveryPay: 380, loadFactor: 1.25,
    eventWeights: { bandits: 3, washout: 1.3 }, deadlineDay: null, scoreMult: 1.15, lockedUntil: null,
  },
  homestead: {
    id: 'homestead', name: 'Homestead', tagline: 'Bring families west to their new claims.',
    cargo: 'settler families', startCash: 1300, deliveryPay: 210, loadFactor: 0.9,
    eventWeights: { travelers: 2.5, sickness: 1.6, bandits: 0.5 }, deadlineDay: null, scoreMult: 1.0, lockedUntil: null,
  },
  midnight: {
    id: 'midnight', name: 'Midnight', tagline: 'A sealed car, a hard deadline, and no questions.',
    cargo: 'a sealed express car', startCash: 1100, deliveryPay: 420, loadFactor: 1.1,
    eventWeights: { storm: 1.5, bandits: 1.5 }, deadlineDay: 16, scoreMult: 1.4, lockedUntil: 'first-success',
  },
};

export const STORY_ORDER: StoryId[] = ['frontier', 'silver', 'homestead', 'midnight'];
