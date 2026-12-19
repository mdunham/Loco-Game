/**
 * First-drive coaching for The Yard. Each step names one control and is done
 * when the player has actually done it, so nobody has to read a manual. The
 * "seen" flag is a plain localStorage key (not a save slot): losing it only
 * means the tips show again.
 */
import type { StoreLike } from '../save/storage';

export type TutorialTarget = 'reverser' | 'throttle' | 'trainBrake' | 'engineBrake' | 'gas' | 'brake' | 'switch' | 'map' | 'job' | 'dynamic' | null;

export interface TutorialView {
  reverser: -1 | 0 | 1;
  notch: number;
  trainBrake: number;
  indep: number;
  emergency: boolean;
  mph: number;
  /** Simple controls: the BRAKE pedal is held. */
  pedalBrake?: boolean;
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
    text: 'The card at the top shows the next switch and which way it sends you: tap it to change. Arrows on the track show your way (a red ✕ marks the way you won\'t go), and you can also tap a switch stand beside the track: green is straight, gold turns off. Back slowly into cars to couple; tap ✂ to uncouple. Hold 📯 for the horn, 🚂 for the engine shed.',
    target: 'switch',
    done: null,
  },
  {
    title: 'The big map',
    text: 'Tap the little map (bottom left) to open it big. The blue line is where your train will go. Tap a dot to throw that switch: green goes straight, gold turns off. 🔍 swaps between near your train and the whole railroad; tap the map to shrink it.',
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

/** Simple controls (pedals): two driving steps, then the same switch, map and job tips. */
export const SIMPLE_STEPS: TutorialStep[] = [
  {
    title: 'Hold the gas',
    text: 'The ▲ FWD button picks your direction (tap it while stopped to go the other way). Hold the green GAS pedal: power builds the longer you hold it. Get her rolling to 5 mph.',
    target: 'gas',
    done: (v) => v.mph >= 5,
  },
  {
    title: 'Hold the brake',
    text: 'Let go of GAS and hold the red BRAKE pedal to slow down; the train holds itself once stopped. Heavy trains take a long way to stop, so brake early. Sand goes on by itself if the wheels slip.',
    target: 'brake',
    done: (v) => v.pedalBrake === true,
  },
  ...TUTORIAL_STEPS.filter((s) => s.target === 'switch' || s.target === 'map' || s.target === 'job'),
];

export function stepsFor(mode: 'simple' | 'advanced'): TutorialStep[] {
  return mode === 'simple' ? SIMPLE_STEPS : TUTORIAL_STEPS;
}

export const TUTORIAL_KEY = 'loco-yard-tutorial-done';

/**
 * One extra tip, shown the first time you drive an engine with a dynamic
 * brake (after the main tips, or straight away if you've done them).
 */
export const DYN_TIP: TutorialStep = {
  title: 'Dynamic brake and load meter',
  text: 'Drag the throttle below IDLE to B1 to B4: the motors hold the train back and save your air brakes on grades. The load meter (A, up top) shows the pull and turns blue DB while braking. With a heavy train, go one notch or step at a time so the slack doesn\'t slam.',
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
export function nextStep(from: number, v: TutorialView, steps: TutorialStep[] = TUTORIAL_STEPS): number {
  let i = from;
  while (i < steps.length && steps[i]!.done?.(v)) i++;
  return i;
}
