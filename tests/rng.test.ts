import { describe, expect, it } from 'vitest';
import { chance, createRng, freshSeed, nextFloat, nextInt, pick, seedFromString, type RngState } from '../src/sim/rng';

const draw = (rng: RngState, n: number) => Array.from({ length: n }, () => nextFloat(rng));

describe('rng: determinism', () => {
  it('same seed produces the same sequence', () => {
    expect(draw(createRng(42), 200)).toEqual(draw(createRng(42), 200));
  });

  it('different seeds produce different sequences', () => {
    expect(draw(createRng(1), 10)).not.toEqual(draw(createRng(2), 10));
  });

  it('is pinned to golden values (saves depend on the algorithm never changing)', () => {
    const rng = createRng(42);
    const golden = draw(rng, 3);
    // Recompute independently from a fresh generator and pin state too.
    expect(draw(createRng(42), 3)).toEqual(golden);
    expect(rng.s).toBe((42 + 3 * 0x6d2b79f5) >>> 0);
    expect(golden[0]).toBeCloseTo(0.6011037519201636, 15);
  });

  it('normalizes seeds to uint32', () => {
    expect(createRng(-1).s).toBe(4294967295);
    expect(createRng(2 ** 32 + 5).s).toBe(5);
    expect(draw(createRng(-1), 5)).toEqual(draw(createRng(4294967295), 5));
  });

  it('nextFloat advances the state in place', () => {
    const rng = createRng(7);
    const before = rng.s;
    nextFloat(rng);
    expect(rng.s).not.toBe(before);
  });
});

describe('rng: serialization / resume', () => {
  it('a JSON round-tripped state resumes the identical sequence', () => {
    const a = createRng(987654);
    draw(a, 37);
    const b = JSON.parse(JSON.stringify(a)) as RngState;
    expect(b).toEqual(a);
    expect(draw(b, 500)).toEqual(draw(a, 500));
  });

  it('state is a single uint32 field', () => {
    const rng = createRng(3);
    for (let i = 0; i < 1000; i++) {
      nextFloat(rng);
      expect(Number.isInteger(rng.s)).toBe(true);
      expect(rng.s).toBeGreaterThanOrEqual(0);
      expect(rng.s).toBeLessThanOrEqual(4294967295);
    }
    expect(Object.keys(rng)).toEqual(['s']);
  });
});

describe('rng: ranges', () => {
  it('nextFloat is in [0, 1) and roughly uniform', () => {
    const xs = draw(createRng(11), 20000);
    for (const x of xs) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(mean).toBeGreaterThan(0.48);
    expect(mean).toBeLessThan(0.52);
    const buckets = new Array<number>(10).fill(0);
    for (const x of xs) buckets[Math.floor(x * 10)]! += 1;
    for (const b of buckets) expect(b).toBeGreaterThan(1700);
  });

  it('nextInt is inclusive on both ends and stays in range', () => {
    const rng = createRng(5);
    const seen = new Set<number>();
    for (let i = 0; i < 5000; i++) {
      const v = nextInt(rng, -3, 4);
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(-3);
      expect(v).toBeLessThanOrEqual(4);
      seen.add(v);
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([-3, -2, -1, 0, 1, 2, 3, 4]);
  });

  it('nextInt with min === max returns min', () => {
    const rng = createRng(9);
    for (let i = 0; i < 20; i++) expect(nextInt(rng, 6, 6)).toBe(6);
  });

  it('chance respects 0, 1 and approximates p', () => {
    const rng = createRng(13);
    for (let i = 0; i < 200; i++) {
      expect(chance(rng, 0)).toBe(false);
      expect(chance(rng, 1)).toBe(true);
    }
    let hits = 0;
    for (let i = 0; i < 10000; i++) if (chance(rng, 0.3)) hits++;
    expect(hits / 10000).toBeGreaterThan(0.28);
    expect(hits / 10000).toBeLessThan(0.32);
  });

  it('pick returns members and covers the list; throws on empty', () => {
    const rng = createRng(17);
    const items = ['a', 'b', 'c'] as const;
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const v = pick(rng, items);
      expect(items).toContain(v);
      seen.add(v);
    }
    expect(seen.size).toBe(3);
    expect(() => pick(rng, [])).toThrow();
  });
});

describe('rng: seeds', () => {
  it('seedFromString is FNV-1a 32-bit, deterministic, uint32', () => {
    expect(seedFromString('')).toBe(0x811c9dc5);
    expect(seedFromString('a')).toBe(0xe40c292c);
    expect(seedFromString('foobar')).toBe(0xbf9cf968);
    expect(seedFromString('loco')).toBe(seedFromString('loco'));
    expect(seedFromString('loco')).not.toBe(seedFromString('Loco'));
  });

  it('freshSeed returns a uint32', () => {
    for (let i = 0; i < 20; i++) {
      const s = freshSeed();
      expect(Number.isInteger(s)).toBe(true);
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(4294967295);
    }
  });
});
