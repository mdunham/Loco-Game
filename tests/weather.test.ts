import { describe, expect, it } from 'vitest';
import { nextWeather, readWeather, WEATHER_KEY, writeWeather } from '../src/ui/weather';

function memStore() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}

describe('yard weather preference', () => {
  it('cycles clear, rain, storm and back', () => {
    expect(nextWeather('clear')).toBe('rain');
    expect(nextWeather('rain')).toBe('storm');
    expect(nextWeather('storm')).toBe('clear');
  });

  it('remembers the choice and ignores junk or blocked storage', () => {
    const s = memStore();
    expect(readWeather(s)).toBe('clear');
    writeWeather(s, 'storm');
    expect(readWeather(s)).toBe('storm');
    s.setItem(WEATHER_KEY, 'hail');
    expect(readWeather(s)).toBe('clear');
    const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => undefined };
    expect(readWeather(broken)).toBe('clear');
    expect(() => writeWeather(broken, 'rain')).not.toThrow();
  });
});
