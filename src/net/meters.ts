/**
 * The shared "meters driven" counter on the title screen (D-34). The one thing
 * Loco sends anywhere: a number of meters, in batches, to /api/meters.php on the
 * same site. Nothing else about the player leaves the browser. If the counter
 * can't be reached the game carries on and unsent meters wait in localStorage.
 */
export const METERS_URL = '/api/meters.php';
export const PENDING_KEY = 'loco-meters-pending';
export const MINE_KEY = 'loco-meters-mine';
/** Seconds between batches while driving. */
export const FLUSH_EVERY = 30;
/** Most meters sent in one batch (the server caps a batch by elapsed time too). */
export const MAX_BATCH = 3000;

type Store = Pick<Storage, 'getItem' | 'setItem'>;

function num(store: Store | null, key: string): number {
  try {
    const v = Number(store?.getItem(key));
    return Number.isFinite(v) && v > 0 ? v : 0;
  } catch {
    return 0;
  }
}

function put(store: Store | null, key: string, v: number) {
  try {
    store?.setItem(key, String(Math.round(v * 10) / 10));
  } catch {
    /* storage full or blocked */
  }
}

function defaultStore(): Store | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

let listeners: ((total: number) => void)[] = [];
let lastTotal: number | null = null;

/** The last total the server reported, or null if it hasn't answered yet. */
export function knownTotal() {
  return lastTotal;
}

export function onTotal(fn: (total: number) => void) {
  listeners.push(fn);
  return () => {
    listeners = listeners.filter((l) => l !== fn);
  };
}

function report(total: unknown) {
  if (typeof total !== 'number' || !Number.isFinite(total)) return;
  lastTotal = total;
  for (const l of listeners) l(total);
}

/** Asks the server for the total. Resolves null if it can't be reached. */
export async function fetchTotal(): Promise<number | null> {
  try {
    const r = await fetch(METERS_URL, { cache: 'no-store' });
    if (!r.ok) return null;
    const j = (await r.json()) as { total?: unknown };
    report(j.total);
    return typeof j.total === 'number' ? j.total : null;
  } catch {
    return null;
  }
}

/** Meters this browser has driven, sent or not. */
export function myMeters(store: Store | null = defaultStore()) {
  return num(store, MINE_KEY);
}

/**
 * Counts meters driven and sends them in batches. One per drive session:
 * call add() as the train moves, flush() now and then, and close() on leaving.
 */
export class MeterCounter {
  private pending: number;
  private mine: number;
  private sending = false;
  private lastSent = 0;

  constructor(private store: Store | null = defaultStore(), private send: typeof fetch | null = typeof fetch === 'function' ? fetch.bind(globalThis) : null) {
    this.pending = num(store, PENDING_KEY);
    this.mine = num(store, MINE_KEY);
  }

  get unsent() {
    return this.pending;
  }

  add(meters: number) {
    if (!Number.isFinite(meters) || meters <= 0) return;
    this.pending += meters;
    this.mine += meters;
  }

  /** Writes the running totals to localStorage (cheap; call every few seconds). */
  persist() {
    put(this.store, PENDING_KEY, this.pending);
    put(this.store, MINE_KEY, this.mine);
  }

  /** Sends one batch. Keeps the meters if the server refuses or can't be reached. */
  async flush(now = Date.now()): Promise<boolean> {
    this.persist();
    if (this.sending || !this.send || this.pending < 1) return false;
    const batch = Math.min(MAX_BATCH, Math.floor(this.pending));
    this.sending = true;
    try {
      const r = await this.send(METERS_URL, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ m: batch }), keepalive: true,
      });
      const j = (await r.json().catch(() => ({}))) as { total?: unknown };
      report(j.total);
      if (!r.ok) return false;
      this.pending = Math.max(0, this.pending - batch);
      this.lastSent = now;
      this.persist();
      return true;
    } catch {
      return false;
    } finally {
      this.sending = false;
    }
  }

  /** Leaving the drive: save what's unsent and try one last batch if it has been a while. */
  close(now = Date.now()) {
    this.persist();
    if (now - this.lastSent > 15_000) void this.flush(now);
  }
}
