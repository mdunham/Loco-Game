/**
 * First-drive coaching for The Yard. Each step names one control and is done
 * when the player has actually done it, so nobody has to read a manual. The
 * "seen" flag is a plain localStorage key (not a save slot): losing it only
 * means the tips show again.
 */
import type { StoreLike } from '../save/storage';

export type TutorialTarget = 'reverser' | 'throttle' | 'trainBrake' | 'engineBrake' | 'switch' | 'map' | 'job' | 'dynamic' | null;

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
    text: 'Tap the little map (bottom left) to open it big, then tap a dot to throw that switch: green goes straight, gold turns off. Tap the map again to shrink it.',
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

/**
 * One extra tip, shown the first time you drive an engine with a dynamic
 * brake (after the main tips, or straight away if you've done them).
 */
export const DYN_TIP: TutorialStep = {
  title: 'Dynamic brake and load meter',
  text: 'This engine has a dynamic brake on the throttle handle. Drag it below IDLE to B1 to B4 (DB on the readout): the traction motors turn into generators and hold the train back, saving your air brakes on long grades. The load meter (A, by the speed) shows the amps; it turns blue and reads DB while braking. With a heavy train, open up a notch at a time and let the amps build, and set the dynamic brake one step at a time, so the slack doesn\'t slam.',
  target: 'dynamic',
  done: null,
};
export const DYN_TIP_KEY = 'loco-dyn-tip-done';

export function tutorialSeen(store: StoreLike, key = TUTORIAL_KEY): boolean {
  try {
    return store.getItem(key) === '1';
  } catch {
    return false;
  }
}

export function markTutorialSeen(store: StoreLike, key = TUTORIAL_KEY) {
  try {
    store.setItem(key, '1');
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
