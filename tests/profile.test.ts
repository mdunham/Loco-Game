import { describe, expect, it } from 'vitest';
import { STORY_ORDER } from '../src/content/stories';
import type { StoryId } from '../src/content/types';
import { isStoryUnlocked, newProfile, PROFILE_SCHEMA_VERSION, recordRunEnded, recordRunStarted, type Profile } from '../src/sim/profile';
import { abandon, type RunState } from '../src/sim/run';
import { validateProfile } from '../src/save/schemas';
import { FIXED_NOW, makeRun } from './helpers';

function endedRun(runId: string, result: 'success' | 'failed', score: number, story: StoryId = 'frontier'): RunState {
  return {
    ...makeRun({ runId, story }),
    phase: 'ended',
    outcome: { result, cause: result === 'success' ? null : 'abandoned', score, day: 12 },
  };
}

describe('profile', () => {
  it('newProfile is valid and locked', () => {
    const p = newProfile(FIXED_NOW);
    expect(p.schemaVersion).toBe(PROFILE_SCHEMA_VERSION);
    expect(p.createdAt).toBe(FIXED_NOW.toISOString());
    expect(p.unlocks.midnight).toBe(false);
    expect(p.history).toEqual([]);
    expect(validateProfile(p)).toEqual([]);
  });

  it('isStoryUnlocked: midnight locked until first success; others always open', () => {
    const p = newProfile(FIXED_NOW);
    for (const s of STORY_ORDER) expect(isStoryUnlocked(p, s)).toBe(s !== 'midnight');
    const q = recordRunEnded(p, endedRun('a', 'success', 100), FIXED_NOW);
    for (const s of STORY_ORDER) expect(isStoryUnlocked(q, s)).toBe(true);
  });

  it('recordRunStarted increments without mutating', () => {
    const p = newProfile(FIXED_NOW);
    const q = recordRunStarted(p);
    expect(q.runsStarted).toBe(1);
    expect(p.runsStarted).toBe(0);
  });

  it('recordRunEnded ignores runs without an outcome', () => {
    const p = newProfile(FIXED_NOW);
    expect(recordRunEnded(p, makeRun(), FIXED_NOW)).toBe(p);
  });

  it('success unlocks midnight, counts, records history and best score', () => {
    const p = recordRunEnded(newProfile(FIXED_NOW), endedRun('r1', 'success', 1500), FIXED_NOW);
    expect(p.successfulRuns).toBe(1);
    expect(p.unlocks.midnight).toBe(true);
    expect(p.bestScores.frontier).toBe(1500);
    expect(p.history).toEqual([{ runId: 'r1', story: 'frontier', result: 'success', score: 1500, day: 12, endedAt: FIXED_NOW.toISOString() }]);
    expect(validateProfile(p)).toEqual([]);
  });

  it('failure does not unlock midnight or count as a success', () => {
    const p = recordRunEnded(newProfile(FIXED_NOW), abandon(makeRun({ runId: 'f1' })), FIXED_NOW);
    expect(p.successfulRuns).toBe(0);
    expect(p.unlocks.midnight).toBe(false);
    expect(p.history).toHaveLength(1);
    expect(p.history[0]!.result).toBe('failed');
  });

  it('a later failure never re-locks midnight', () => {
    let p = recordRunEnded(newProfile(FIXED_NOW), endedRun('s', 'success', 10), FIXED_NOW);
    p = recordRunEnded(p, endedRun('f', 'failed', 5), FIXED_NOW);
    expect(p.unlocks.midnight).toBe(true);
  });

  it('is idempotent by runId (refresh after a run ends cannot double-count)', () => {
    const run = endedRun('dup', 'success', 900);
    const p1 = recordRunEnded(newProfile(FIXED_NOW), run, FIXED_NOW);
    const p2 = recordRunEnded(p1, run, FIXED_NOW);
    expect(p2).toBe(p1);
    // even after a JSON round-trip of both profile and run
    const p3 = recordRunEnded(JSON.parse(JSON.stringify(p1)) as Profile, JSON.parse(JSON.stringify(run)) as RunState, FIXED_NOW);
    expect(p3.successfulRuns).toBe(1);
    expect(p3.history).toHaveLength(1);
  });

  it('bestScores keeps the maximum per story', () => {
    let p = newProfile(FIXED_NOW);
    p = recordRunEnded(p, endedRun('a', 'success', 800), FIXED_NOW);
    p = recordRunEnded(p, endedRun('b', 'success', 1200), FIXED_NOW);
    p = recordRunEnded(p, endedRun('c', 'success', 1000), FIXED_NOW);
    p = recordRunEnded(p, endedRun('d', 'success', 300, 'silver'), FIXED_NOW);
    expect(p.bestScores).toEqual({ frontier: 1200, silver: 300 });
    expect(p.successfulRuns).toBe(4);
  });

  it('history is capped at 20, newest last', () => {
    let p = newProfile(FIXED_NOW);
    for (let i = 0; i < 25; i++) p = recordRunEnded(p, endedRun(`run-${i}`, i % 2 ? 'success' : 'failed', i), FIXED_NOW);
    expect(p.history).toHaveLength(20);
    expect(p.history[0]!.runId).toBe('run-5');
    expect(p.history[19]!.runId).toBe('run-24');
    expect(p.successfulRuns).toBe(12);
    expect(validateProfile(p)).toEqual([]);
  });

  it('does not mutate the input profile', () => {
    const p = newProfile(FIXED_NOW);
    const before = JSON.stringify(p);
    recordRunEnded(p, endedRun('x', 'success', 1), FIXED_NOW);
    expect(JSON.stringify(p)).toBe(before);
  });
});
