/**
 * Cosmetic weather for The Yard: rain on the screen and in the speakers,
 * thunder in a storm. It changes nothing in the simulation, so it lives in a
 * plain localStorage preference rather than the sandbox save.
 */
import type { Weather } from '../audio/ambience';
import type { StoreLike } from '../save/storage';

export type { Weather };

export const WEATHER_KEY = 'loco-weather';
const ORDER: Weather[] = ['clear', 'rain', 'storm'];

export function readWeather(store: StoreLike): Weather {
  try {
    const v = store.getItem(WEATHER_KEY);
    return ORDER.includes(v as Weather) ? (v as Weather) : 'clear';
  } catch {
    return 'clear';
  }
}

export function writeWeather(store: StoreLike, w: Weather) {
  try {
    store.setItem(WEATHER_KEY, w);
  } catch {
    /* storage blocked: the weather just resets next time */
  }
}

export function nextWeather(w: Weather): Weather {
  return ORDER[(ORDER.indexOf(w) + 1) % ORDER.length]!;
}

export const WEATHER_LABEL: Record<Weather, string> = { clear: '🌤 Clear', rain: '🌧 Rain', storm: '⛈ Storm' };
