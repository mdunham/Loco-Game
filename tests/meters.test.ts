import { describe, expect, it, vi } from 'vitest';
import { MAX_BATCH, MINE_KEY, MeterCounter, PENDING_KEY } from '../src/net/meters';
import { odometerDigits } from '../src/ui/Title';

function memStore() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

function reply(status: number, body: unknown) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

describe('meters-driven counter (client)', () => {
  it('sends a batch and keeps nothing once the server takes it', async () => {
    const store = memStore();
    const send = reply(200, { total: 5000, added: 1234 });
    const c = new MeterCounter(store, send);
    c.add(1234.6);
    expect(await c.flush()).toBe(true);
    const [url, init] = send.mock.calls[0]!;
    expect(url).toBe('/api/meters.php');
    expect(JSON.parse(init.body)).toEqual({ m: 1234 });
    expect(c.unsent).toBeCloseTo(0.6);
    expect(Number(store.m.get(MINE_KEY))).toBeCloseTo(1234.6);
  });

  it('keeps the meters when the server refuses or is unreachable, and they survive a reload', async () => {
    const store = memStore();
    const c = new MeterCounter(store, reply(429, { error: 'slow down' }));
    c.add(800);
    expect(await c.flush()).toBe(false);
    expect(c.unsent).toBe(800);
    const offline = vi.fn(async () => { throw new TypeError('offline'); }) as unknown as typeof fetch;
    const c2 = new MeterCounter(store, offline);
    expect(c2.unsent).toBe(800);
    c2.add(200);
    expect(await c2.flush()).toBe(false);
    expect(Number(store.m.get(PENDING_KEY))).toBe(1000);
  });

  it('never sends more than one batch worth at a time, and ignores junk', async () => {
    const send = reply(200, { total: 1 });
    const c = new MeterCounter(memStore(), send);
    c.add(Number.NaN);
    c.add(-50);
    expect(await c.flush()).toBe(false);
    expect(send).not.toHaveBeenCalled();
    c.add(10_000);
    await c.flush();
    expect(JSON.parse(send.mock.calls[0]![1].body).m).toBe(MAX_BATCH);
    expect(c.unsent).toBe(10_000 - MAX_BATCH);
  });

  it('shows the total like an odometer', () => {
    expect(odometerDigits(0)).toBe('0000000');
    expect(odometerDigits(1234.9)).toBe('0001234');
    expect(odometerDigits(123456789)).toBe('123456789');
  });
});
