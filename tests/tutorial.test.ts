import { describe, expect, it } from 'vitest';
import { MemoryStore } from '../src/save/storage';
import { markTutorialSeen, nextStep, TUTORIAL_STEPS, tutorialSeen, type TutorialView } from '../src/ui/tutorial';

const fresh: TutorialView = { reverser: 0, notch: 0, trainBrake: 0, indep: 1, emergency: false, mph: 0 };

describe('yard tutorial', () => {
  it('starts on the reverser for a brand-new sandbox and waits there', () => {
    expect(nextStep(0, fresh)).toBe(0);
    expect(TUTORIAL_STEPS[0]!.target).toBe('reverser');
  });

  it('walks reverser -> brakes -> throttle -> slowing -> tips as the player does each thing', () => {
    let v = { ...fresh, reverser: 1 as const };
    let s = nextStep(0, v);
    expect(TUTORIAL_STEPS[s]!.target).toBe('engineBrake');
    v = { ...v, indep: 0 };
    s = nextStep(s, v);
    expect(TUTORIAL_STEPS[s]!.target).toBe('throttle');
    v = { ...v, notch: 3, mph: 2 };
    expect(nextStep(s, v)).toBe(s);
    v = { ...v, mph: 6 };
    s = nextStep(s, v);
    expect(TUTORIAL_STEPS[s]!.target).toBe('trainBrake');
    // Speed dropping back doesn't rewind the lesson.
    expect(nextStep(s, { ...v, mph: 1 })).toBe(s);
    v = { ...v, notch: 0, trainBrake: 0.5 };
    s = nextStep(s, v);
    expect(TUTORIAL_STEPS[s]!.done).toBeNull();
    expect(nextStep(s, v)).toBe(s);
    // Then tap-through tips: switches, the big map, and the job pill last.
    expect(TUTORIAL_STEPS.slice(s).map((t) => t.target)).toEqual(['switch', 'map', 'job']);
    expect(TUTORIAL_STEPS.slice(s).every((t) => t.done === null)).toBe(true);
  });

  it('skips steps an experienced driver has already done', () => {
    const rolling = { ...fresh, reverser: 1 as const, indep: 0, notch: 4, mph: 12 };
    expect(TUTORIAL_STEPS[nextStep(0, rolling)]!.target).toBe('trainBrake');
  });

  it('remembers that it was finished, and copes with blocked storage', () => {
    const store = new MemoryStore();
    expect(tutorialSeen(store)).toBe(false);
    markTutorialSeen(store);
    expect(tutorialSeen(store)).toBe(true);
    const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => {} };
    expect(tutorialSeen(broken)).toBe(false);
    expect(() => markTutorialSeen(broken)).not.toThrow();
  });
});
