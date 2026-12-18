/**
 * First-drive coaching for The Yard. Each step names one control and is done
 * when the player has actually done it, so nobody has to read a manual. The
 * "seen" flag is a plain localStorage key (not a save slot): losing it only
 * means the tips show again.
 */
import type { StoreLike } from '../save/storage';

export type TutorialTarget = 'reverser' | 'throttle' | 'trainBrake' | 'engineBrake' | 'switch' | 'map' | 'job' | null;

export interface TutorialView {
  reverser: -1 | 0 | 1;
  notch: number;
  trainBrake: number;
  indep: number;
  emergency: boolean;
  mph: number;
}

export interface TutorialStep {
  title: string;
  text: string;
  target: TutorialTarget;
  /** Null: a "Got it" step the player dismisses. */
  done: ((v: TutorialView) => boolean) | null;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    title: 'Pick a direction',
    text: 'Drag the black REVERSER handle up to FWD.',
    target: 'reverser',
    done: (v) => v.reverser === 1,
  },
  {
    title: 'Let the brakes off',
    text: 'Drag the grey ENGINE BRAKE handle all the way up to REL. The red TRAIN BRAKE must be at REL too.',
    target: 'engineBrake',
    done: (v) => v.indep === 0 && v.trainBrake === 0 && !v.emergency,
  },
  {
    title: 'Give it some power',
    text: 'Drag the gold THROTTLE up to 2 or 3. Higher notches pull harder. Get her rolling to 5 mph.',
    target: 'throttle',
    done: (v) => v.mph >= 5,
  },
  {
    title: 'Slow down',
    text: 'Pull the THROTTLE back down to IDLE, then drag the red TRAIN BRAKE down to 30 or 50. Back to REL to let it off.',
    target: 'trainBrake',
    done: (v) => v.notch === 0 && v.trainBrake >= 0.3,
  },
  {
    title: 'Switches, cars and the horn',
    text: 'Tap the ⇄ pill at the top to change the switch ahead. Back slowly into cars to couple; tap ✂ under the levers to uncouple. Hold 📯 for the horn. Tap 🚂 to pick another engine from the shed.',
    target: 'switch',
    done: null,
  },
  {
    title: 'The big map',
    text: 'Tap the little map to make it big. On the big map, tap a dot to throw that switch (green = straight through, gold = turned). Tap the map again to shrink it; 🗺 at the top hides it.',
    target: 'map',
    done: null,
  },
  {
    title: 'Your job',
    text: 'The pill at the top left is your switching job: which cars to move and where. Tap it for directions. Leave the cars standing there, uncoupled from your engine, and the next job comes up. Tap ? any time to see these tips again.',
    target: 'job',
    done: null,
  },
];

export const TUTORIAL_KEY = 'loco-yard-tutorial-done';

export function tutorialSeen(store: StoreLike): boolean {
  try {
    return store.getItem(TUTORIAL_KEY) === '1';
  } catch {
    return false;
  }
}

export function markTutorialSeen(store: StoreLike) {
  try {
    store.setItem(TUTORIAL_KEY, '1');
  } catch {
    /* storage blocked: the tips just show again next time */
  }
}

/** The first step at or after `from` that isn't already satisfied (players who know skip ahead). */
export function nextStep(from: number, v: TutorialView): number {
  let i = from;
  while (i < TUTORIAL_STEPS.length && TUTORIAL_STEPS[i]!.done?.(v)) i++;
  return i;
}
