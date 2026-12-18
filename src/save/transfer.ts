/**
 * User-controlled JSON export / import of the whole local save.
 * Import is two-step: parseImport() validates and summarizes; the caller shows
 * the summary and asks for confirmation; applyImport() backs up then writes.
 */
import type { Profile } from '../sim/profile';
import type { RunState } from '../sim/run';
import { PROFILE_SLOT, RUN_SLOT } from './schemas';
import { clearSlot, loadSlot, migrate, type StoreLike, writeSlot } from './storage';
import { isObj } from './validate';

export const EXPORT_FORMAT = 'loco-save';
export const EXPORT_VERSION = 1;

export interface ExportFile {
  format: typeof EXPORT_FORMAT;
  exportVersion: number;
  exportedAt: string;
  game: 'Loco';
  profileSchemaVersion: number;
  runSchemaVersion: number;
  profile: Profile | null;
  run: RunState | null;
}

export function buildExport(store: StoreLike, now = new Date()): ExportFile {
  const p = loadSlot(store, PROFILE_SLOT);
  const r = loadSlot(store, RUN_SLOT);
  return {
    format: EXPORT_FORMAT,
    exportVersion: EXPORT_VERSION,
    exportedAt: now.toISOString(),
    game: 'Loco',
    profileSchemaVersion: PROFILE_SLOT.currentVersion,
    runSchemaVersion: RUN_SLOT.currentVersion,
    profile: p.status === 'ok' ? p.data : null,
    run: r.status === 'ok' ? r.data : null,
  };
}

export function exportFileName(now = new Date()): string {
  const stamp = now.toISOString().replace(/[:]/g, '-').replace(/\..+$/, '');
  return `loco-save-${stamp}.json`;
}

export interface ImportPreview {
  ok: true;
  exportedAt: string;
  profile: Profile | null;
  run: RunState | null;
  summary: string[];
}

export type ImportResult = ImportPreview | { ok: false; error: string };

export const MAX_IMPORT_BYTES = 512 * 1024;

export function parseImport(text: string): ImportResult {
  if (text.length > MAX_IMPORT_BYTES) return { ok: false, error: 'That file is too large to be a Loco save.' };
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That file is not valid JSON.' };
  }
  if (!isObj(data) || data.format !== EXPORT_FORMAT) return { ok: false, error: 'That file is not a Loco save export.' };
  if (typeof data.exportVersion !== 'number' || data.exportVersion > EXPORT_VERSION) {
    return { ok: false, error: 'That save was made by a newer version of Loco. Update the game first.' };
  }
  let profile: Profile | null = null;
  let run: RunState | null = null;
  if (data.profile !== null && data.profile !== undefined) {
    const m = migrate(PROFILE_SLOT, data.profile);
    if (!m.ok) return { ok: false, error: `Profile is not valid: ${m.reason}` };
    profile = m.data;
  }
  if (data.run !== null && data.run !== undefined) {
    const m = migrate(RUN_SLOT, data.run);
    if (!m.ok) return { ok: false, error: `Run is not valid: ${m.reason}` };
    run = m.data;
  }
  if (!profile && !run) return { ok: false, error: 'That save is empty.' };
  const summary: string[] = [];
  const exportedAt = typeof data.exportedAt === 'string' ? data.exportedAt : 'unknown time';
  summary.push(`Exported: ${exportedAt}`);
  if (profile) summary.push(`Profile: ${profile.successfulRuns} completed run(s), Midnight ${profile.unlocks.midnight ? 'unlocked' : 'locked'}`);
  if (run) summary.push(`Run in progress: ${run.story} story, ${run.driver}, ${run.loco}, day ${Math.floor(run.day)}`);
  else summary.push('No run in progress');
  return { ok: true, exportedAt, profile, run, summary };
}

/** Writes an import (after the player confirmed). Current data is backed up first. */
export function applyImport(store: StoreLike, preview: ImportPreview): void {
  if (preview.profile) writeSlot(store, PROFILE_SLOT, preview.profile, { force: true });
  if (preview.run) writeSlot(store, RUN_SLOT, preview.run, { force: true });
  else clearSlot(store, RUN_SLOT as never);
}
