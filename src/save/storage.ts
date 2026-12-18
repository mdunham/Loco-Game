/**
 * Versioned, validated localStorage slots with last-known-good backups.
 *
 * Rules (see docs/ARCHITECTURE.md "Local saves"):
 *  - Every load is validated. Corrupt or future-version data is reported, never
 *    silently replaced: writes to that slot are refused until the player chooses
 *    to restore the backup, export the raw data, or explicitly discard it.
 *  - Before each write, the currently stored (valid) value is copied to the
 *    backup key with a timestamp.
 *  - Nothing here touches the network.
 */
import { isObj } from './validate';

export interface StoreLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SlotDef<T> {
  key: string;
  currentVersion: number;
  /** Migrations keyed by the version they upgrade FROM. Each returns data at version+1. */
  migrations: Record<number, (data: Record<string, unknown>) => Record<string, unknown>>;
  /** Returns a list of problems; empty means valid. */
  validate: (data: unknown) => string[];
  /** Type marker only. */
  readonly _type?: T;
}

export type LoadResult<T> =
  | { status: 'empty' }
  | { status: 'ok'; data: T; migratedFrom?: number }
  | { status: 'corrupt'; raw: string; reason: string }
  | { status: 'invalid'; raw: string; issues: string[] }
  | { status: 'future'; raw: string; version: number };

export interface BackupEnvelope {
  savedAt: string;
  schemaVersion: number;
  data: unknown;
}

export const backupKey = (key: string) => `${key}.backup`;

export function migrate<T>(
  def: SlotDef<T>,
  input: unknown,
): { ok: true; data: T; from: number } | { ok: false; reason: string; future?: number } {
  if (!isObj(input)) return { ok: false, reason: 'not an object' };
  const v = input.schemaVersion;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) return { ok: false, reason: 'missing schemaVersion' };
  if (v > def.currentVersion) return { ok: false, reason: `schema v${v} is newer than this game (v${def.currentVersion})`, future: v };
  let data: Record<string, unknown> = structuredClone(input);
  for (let from = v; from < def.currentVersion; from++) {
    const step = def.migrations[from];
    if (!step) return { ok: false, reason: `no migration from v${from}` };
    data = step(data);
    data.schemaVersion = from + 1;
  }
  const issues = def.validate(data);
  if (issues.length) return { ok: false, reason: issues.join('; ') };
  return { ok: true, data: data as T, from: v };
}

export function loadSlot<T>(store: StoreLike, def: SlotDef<T>): LoadResult<T> {
  let raw: string | null;
  try {
    raw = store.getItem(def.key);
  } catch {
    return { status: 'empty' };
  }
  if (raw === null) return { status: 'empty' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { status: 'corrupt', raw, reason: 'not valid JSON' };
  }
  if (!isObj(parsed) || typeof parsed.schemaVersion !== 'number') {
    return { status: 'corrupt', raw, reason: 'missing schemaVersion' };
  }
  if (parsed.schemaVersion > def.currentVersion) {
    return { status: 'future', raw, version: parsed.schemaVersion };
  }
  const m = migrate(def, parsed);
  if (!m.ok) return { status: 'invalid', raw, issues: [m.reason] };
  return m.from === def.currentVersion ? { status: 'ok', data: m.data } : { status: 'ok', data: m.data, migratedFrom: m.from };
}

export function readBackup(store: StoreLike, key: string): BackupEnvelope | null {
  try {
    const raw = store.getItem(backupKey(key));
    if (!raw) return null;
    const env = JSON.parse(raw) as unknown;
    if (!isObj(env) || typeof env.savedAt !== 'string' || typeof env.schemaVersion !== 'number') return null;
    return env as unknown as BackupEnvelope;
  } catch {
    return null;
  }
}

export class SaveBlockedError extends Error {}

/**
 * Validates and writes. Refuses to overwrite corrupt/future data unless `force`
 * is passed (only after an explicit player confirmation).
 */
export function writeSlot<T>(store: StoreLike, def: SlotDef<T>, data: T, opts: { force?: boolean; now?: Date } = {}): void {
  const issues = def.validate(data);
  if (issues.length) throw new Error(`Refusing to save invalid ${def.key}: ${issues.join('; ')}`);
  const current = loadSlot(store, def);
  if (!opts.force && (current.status === 'corrupt' || current.status === 'invalid' || current.status === 'future')) {
    throw new SaveBlockedError(`${def.key} holds unreadable data; resolve it before saving`);
  }
  if (current.status === 'ok') {
    const env: BackupEnvelope = {
      savedAt: (opts.now ?? new Date()).toISOString(),
      schemaVersion: def.currentVersion,
      data: current.data,
    };
    store.setItem(backupKey(def.key), JSON.stringify(env));
  } else if (opts.force && current.status !== 'empty') {
    // Preserve the unreadable bytes once, so a forced overwrite is still recoverable by export.
    store.setItem(`${def.key}.unreadable`, current.raw);
  }
  store.setItem(def.key, JSON.stringify(data));
}

export function clearSlot(store: StoreLike, def: SlotDef<unknown>): void {
  const current = loadSlot(store, def);
  if (current.status === 'ok') {
    store.setItem(backupKey(def.key), JSON.stringify({ savedAt: new Date().toISOString(), schemaVersion: def.currentVersion, data: current.data }));
  }
  store.removeItem(def.key);
}

export function restoreBackup<T>(store: StoreLike, def: SlotDef<T>): T | null {
  const env = readBackup(store, def.key);
  if (!env) return null;
  const m = migrate(def, env.data);
  if (!m.ok) return null;
  store.setItem(def.key, JSON.stringify(m.data));
  return m.data;
}

/** In-memory store for tests and for browsers with storage disabled. */
export class MemoryStore implements StoreLike {
  map = new Map<string, string>();
  getItem(k: string) {
    return this.map.has(k) ? (this.map.get(k) as string) : null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

export function browserStore(): StoreLike {
  try {
    const t = '__loco_probe__';
    window.localStorage.setItem(t, '1');
    window.localStorage.removeItem(t);
    return window.localStorage;
  } catch {
    return new MemoryStore();
  }
}
