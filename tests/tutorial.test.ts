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

describe('dynamic-brake tip', () => {
  it('is a separate one-time tip with its own key that coaches the throttle and load meter', async () => {
    const { DYN_TIP, DYN_TIP_KEY, TUTORIAL_KEY } = await import('../src/ui/tutorial');
    expect(DYN_TIP.target).toBe('dynamic');
    expect(DYN_TIP.done).toBeNull();
    expect(DYN_TIP.text).toMatch(/B1 to B4/);
    expect(DYN_TIP.text).toMatch(/load meter/i);
    expect(DYN_TIP_KEY).not.toBe(TUTORIAL_KEY);
    const mem = new Map<string, string>();
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
    markTutorialSeen(store, DYN_TIP_KEY);
    expect(tutorialSeen(store, DYN_TIP_KEY)).toBe(true);
    expect(tutorialSeen(store)).toBe(false);
  });
});

describe('simple-controls tutorial', () => {
  it('coaches the pedals, then shares the switch, map and job tips', async () => {
    const { SIMPLE_STEPS, stepsFor } = await import('../src/ui/tutorial');
    expect(stepsFor('simple')).toBe(SIMPLE_STEPS);
    expect(stepsFor('advanced')).toBe(TUTORIAL_STEPS);
    expect(SIMPLE_STEPS.map((s) => s.target)).toEqual(['gas', 'brake', 'switch', 'map', 'job']);
    const v: TutorialView = { reverser: 1, notch: 0, trainBrake: 0, indep: 0, emergency: false, mph: 0 };
    expect(nextStep(0, v, SIMPLE_STEPS)).toBe(0);
    expect(nextStep(0, { ...v, mph: 6 }, SIMPLE_STEPS)).toBe(1);
    expect(nextStep(1, { ...v, mph: 6, pedalBrake: true }, SIMPLE_STEPS)).toBe(2);
    // Tip steps wait for the player.
    expect(nextStep(2, { ...v, mph: 6, pedalBrake: true }, SIMPLE_STEPS)).toBe(2);
  });
});
