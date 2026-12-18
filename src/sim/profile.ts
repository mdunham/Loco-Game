/**
 * Permanent player profile: unlocks, records and settings. Pure functions.
 * Recording a finished run is idempotent by runId, so a refresh right after a
 * run ends can never double-count a success or re-grant an unlock.
 */
import type { StoryId } from '../content/types';
import type { RunState } from './run';

export const PROFILE_SCHEMA_VERSION = 1;

export interface ProfileSettings {
  volume: number; // 0..1
  reducedMotion: boolean;
  /** Real-time milliseconds per travel day on The Line. */
  travelSpeedMs: number;
}

export interface RunRecord {
  runId: string;
  story: StoryId;
  result: 'success' | 'failed';
  score: number;
  day: number;
  endedAt: string;
}

export interface Profile {
  schemaVersion: number;
  createdAt: string;
  runsStarted: number;
  successfulRuns: number;
  unlocks: { midnight: boolean };
  bestScores: Partial<Record<StoryId, number>>;
  /** Most recent finished runs, newest last (max 20). Also the idempotency ledger. */
  history: RunRecord[];
  settings: ProfileSettings;
}

export function newProfile(now = new Date()): Profile {
  return {
    schemaVersion: PROFILE_SCHEMA_VERSION,
    createdAt: now.toISOString(),
    runsStarted: 0,
    successfulRuns: 0,
    unlocks: { midnight: false },
    bestScores: {},
    history: [],
    settings: { volume: 0.8, reducedMotion: false, travelSpeedMs: 1400 },
  };
}

export function isStoryUnlocked(p: Profile, story: StoryId): boolean {
  return story === 'midnight' ? p.unlocks.midnight : true;
}

export function recordRunStarted(p: Profile): Profile {
  return { ...p, runsStarted: p.runsStarted + 1 };
}

export function recordRunEnded(p: Profile, run: RunState, now = new Date()): Profile {
  if (!run.outcome) return p;
  if (p.history.some((h) => h.runId === run.runId)) return p; // already recorded
  const success = run.outcome.result === 'success';
  const rec: RunRecord = { runId: run.runId, story: run.story, result: run.outcome.result, score: run.outcome.score, day: run.outcome.day, endedAt: now.toISOString() };
  const best = p.bestScores[run.story] ?? 0;
  return {
    ...p,
    successfulRuns: p.successfulRuns + (success ? 1 : 0),
    unlocks: { ...p.unlocks, midnight: p.unlocks.midnight || success },
    bestScores: { ...p.bestScores, [run.story]: Math.max(best, rec.score) },
    history: [...p.history, rec].slice(-20),
  };
}
