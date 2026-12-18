/**
 * Zustand store: the bridge between the pure simulation, local saves and React.
 * Every run/profile mutation goes through commitRun/commitProfile, which write
 * to localStorage synchronously so a refresh resumes exactly where it left off.
 */
import { create } from 'zustand';
import type { DriverId, LocoId, PaceId, StoryId } from '../content/types';
import { newProfile, recordRunEnded, recordRunStarted, type Profile, type ProfileSettings } from '../sim/profile';
import { freshSeed } from '../sim/rng';
import * as sim from '../sim/run';
import type { RunState } from '../sim/run';
import { PROFILE_SLOT, RUN_SLOT } from '../save/schemas';
import { browserStore, clearSlot, loadSlot, readBackup, restoreBackup, SaveBlockedError, type LoadResult, type StoreLike, writeSlot } from '../save/storage';

export type Screen = 'title' | 'yard' | 'newRun' | 'line' | 'saves';

export interface SlotProblem {
  slot: 'run' | 'profile';
  status: 'corrupt' | 'invalid' | 'future';
  detail: string;
  raw: string;
  hasBackup: boolean;
}

interface GameStore {
  store: StoreLike;
  screen: Screen;
  profile: Profile;
  run: RunState | null;
  problems: SlotProblem[];
  saveError: string | null;
  go(screen: Screen): void;
  startRun(o: { story: StoryId; driver: DriverId; loco: LocoId }): void;
  act(fn: (r: RunState) => RunState): void;
  setPace(p: PaceId): void;
  endRunAndClear(): void;
  updateSettings(s: Partial<ProfileSettings>): void;
  reload(): void;
  restoreSlotBackup(slot: 'run' | 'profile'): void;
  discardSlot(slot: 'run' | 'profile'): void;
}

function problemFrom(slot: 'run' | 'profile', r: LoadResult<unknown>, store: StoreLike): SlotProblem | null {
  const key = slot === 'run' ? RUN_SLOT.key : PROFILE_SLOT.key;
  const hasBackup = readBackup(store, key) !== null;
  if (r.status === 'corrupt') return { slot, status: 'corrupt', detail: r.reason, raw: r.raw, hasBackup };
  if (r.status === 'invalid') return { slot, status: 'invalid', detail: r.issues.join('; '), raw: r.raw, hasBackup };
  if (r.status === 'future') return { slot, status: 'future', detail: `saved by a newer version (schema v${r.version})`, raw: r.raw, hasBackup };
  return null;
}

export function loadAll(store: StoreLike) {
  const pr = loadSlot(store, PROFILE_SLOT);
  const rr = loadSlot(store, RUN_SLOT);
  const problems = [problemFrom('profile', pr, store), problemFrom('run', rr, store)].filter((p): p is SlotProblem => p !== null);
  const profile = pr.status === 'ok' ? pr.data : newProfile();
  const run = rr.status === 'ok' ? rr.data : null;
  return { profile, run, problems, profileFresh: pr.status === 'empty' };
}

const makeRunId = () => `run-${Date.now().toString(36)}-${freshSeed().toString(36)}`;

export const useGame = create<GameStore>((set, get) => {
  const store = browserStore();
  const initial = loadAll(store);
  if (initial.profileFresh) {
    try {
      writeSlot(store, PROFILE_SLOT, initial.profile);
    } catch {
      /* storage unavailable: keep playing in memory */
    }
  }

  const commitProfile = (profile: Profile) => {
    set({ profile });
    if (get().problems.some((p) => p.slot === 'profile')) return; // never overwrite unreadable data silently
    try {
      writeSlot(store, PROFILE_SLOT, profile);
      set({ saveError: null });
    } catch (e) {
      set({ saveError: e instanceof SaveBlockedError ? e.message : `Could not save profile: ${(e as Error).message}` });
    }
  };

  const commitRun = (run: RunState | null) => {
    const prev = get().run;
    set({ run });
    if (get().problems.some((p) => p.slot === 'run')) return;
    try {
      if (run) writeSlot(store, RUN_SLOT, run);
      else clearSlot(store, RUN_SLOT as never);
      set({ saveError: null });
    } catch (e) {
      set({ saveError: e instanceof SaveBlockedError ? e.message : `Could not save run: ${(e as Error).message}` });
    }
    if (run?.outcome && !prev?.outcome) commitProfile(recordRunEnded(get().profile, run));
  };

  // A run that ended but was never recorded (e.g. closed tab at the wrong moment).
  if (initial.run?.outcome && !initial.profile.history.some((h) => h.runId === initial.run!.runId)) {
    queueMicrotask(() => commitProfile(recordRunEnded(get().profile, initial.run!)));
  }

  return {
    store,
    screen: initial.run && !initial.run.outcome ? 'title' : 'title',
    profile: initial.profile,
    run: initial.run,
    problems: initial.problems,
    saveError: null,
    go: (screen) => set({ screen }),
    startRun: ({ story, driver, loco }) => {
      const run = sim.newRun({ story, driver, loco, seed: freshSeed(), runId: makeRunId() });
      commitProfile(recordRunStarted(get().profile));
      commitRun(run);
      set({ screen: 'line' });
    },
    act: (fn) => {
      const run = get().run;
      if (!run) return;
      const next = fn(run);
      if (next !== run) commitRun(next);
    },
    setPace: (p) => get().act((r) => sim.setPace(r, p)),
    endRunAndClear: () => {
      commitRun(null);
      set({ screen: 'title' });
    },
    updateSettings: (s) => commitProfile({ ...get().profile, settings: { ...get().profile.settings, ...s } }),
    reload: () => {
      const a = loadAll(store);
      set({ profile: a.profile, run: a.run, problems: a.problems });
    },
    restoreSlotBackup: (slot) => {
      if (slot === 'run') restoreBackup(store, RUN_SLOT);
      else restoreBackup(store, PROFILE_SLOT);
      get().reload();
    },
    discardSlot: (slot) => {
      // Explicit player choice after a confirmation dialog. The unreadable bytes
      // are kept under "<key>.unreadable" by writeSlot/force semantics.
      const key = slot === 'run' ? RUN_SLOT.key : PROFILE_SLOT.key;
      const raw = store.getItem(key);
      if (raw !== null) store.setItem(`${key}.unreadable`, raw);
      store.removeItem(key);
      get().reload();
      if (slot === 'profile') commitProfile(newProfile());
    },
  };
});
