import type { Leg } from '../content/types';

export type Terrain = Leg['terrain'];

export interface TerrainPalette {
  skyTop: string;
  horizon: string;
  ground: [string, string, string];
  grass: [string, string];
  accent: string;
  tree: [string, string];
  trunk: string;
  rock: [string, string];
  far: [string, string];
  water: string;
}

export const YARD_PALETTE: TerrainPalette = {
  skyTop: '#6fa6d6',
  horizon: '#f2ddb0',
  ground: ['#c9a654', '#bf9b4b', '#d3b263'],
  grass: ['#e0c071', '#b89a48'],
  accent: '#9c3b2a',
  tree: ['#6f8a3c', '#56713a'],
  trunk: '#5e4430',
  rock: ['#9a8f80', '#857a6c'],
  far: ['#a99a66', '#8f8a6e'],
  water: '#5b93b5',
};

export const TERRAIN_PALETTES: Record<Terrain, TerrainPalette> = {
  prairie: YARD_PALETTE,
  grade: {
    skyTop: '#7aaed6',
    horizon: '#e3e2cc',
    ground: ['#8f8c62', '#7f7d58', '#9a9568'],
    grass: ['#a7a467', '#7e7c4c'],
    accent: '#7a5434',
    tree: ['#3f5b3a', '#4c6a40'],
    trunk: '#4e3a2a',
    rock: ['#8d8479', '#7a7268'],
    far: ['#7d8a96', '#6c7884'],
    water: '#5b8fae',
  },
  trestle: {
    skyTop: '#76abd6',
    horizon: '#eadbbc',
    ground: ['#8f7a55', '#7f6b4a', '#9b8660'],
    grass: ['#a59a5c', '#857a46'],
    accent: '#7a5434',
    tree: ['#41603b', '#52703f'],
    trunk: '#4e3a2a',
    rock: ['#a08a6c', '#8a755a'],
    far: ['#8a8790', '#78767f'],
    water: '#5c90ab',
  },
  river: {
    skyTop: '#73abd9',
    horizon: '#e9e4c4',
    ground: ['#a4ae60', '#95a056', '#b0b86a'],
    grass: ['#93a84c', '#78903e'],
    accent: '#8a6a3a',
    tree: ['#6c8f3e', '#5a7d36'],
    trunk: '#5a4330',
    rock: ['#9a9284', '#878071'],
    far: ['#8fa07a', '#7f9070'],
    water: '#4f8fb3',
  },
  badlands: {
    skyTop: '#79a9d0',
    horizon: '#f3cfa0',
    ground: ['#c98359', '#bb754e', '#d39064'],
    grass: ['#9a9450', '#857e42'],
    accent: '#b4553a',
    tree: ['#7f8045', '#6c6e3c'],
    trunk: '#5e4430',
    rock: ['#b65a3c', '#d39a6c'],
    far: ['#c07a58', '#a96b52'],
    water: '#5b93b5',
  },
};
