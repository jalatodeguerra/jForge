/* Biome presets: a matching set of assets plus scatter settings, created in one click. */
import type { ForgeMode, ForgeParams, ScatterLayerCfg, ScatterTerrain } from './types';

export interface BiomeItem {
  mode: ForgeMode;
  /** Name of a preset for that mode (see presets.ts). */
  preset: string;
  name: string;
  seed?: number;
  /** Optional ForgeParams overrides applied after the preset. */
  params?: Partial<ForgeParams>;
  /** Scatter layer overrides for this asset. */
  layer?: Partial<ScatterLayerCfg>;
}

export interface Biome {
  key: string;
  label: string;
  blurb: string;
  items: BiomeItem[];
  terrain?: Partial<ScatterTerrain>;
  season?: number;
  fog?: number;
}

export const BIOMES: Biome[] = [
  {
    key: 'forest',
    label: 'Forest floor',
    blurb: 'Oak and birch over ferns, shrubs and mossy boulders.',
    items: [
      { mode: 'tree', preset: 'Oak', name: 'Forest oak', seed: 11, layer: { density: 0.7 } },
      { mode: 'tree', preset: 'Birch clump', name: 'Forest birch', seed: 23, layer: { density: 0.45 } },
      { mode: 'bush', preset: 'Fern mound', name: 'Forest fern', seed: 5, layer: { density: 5, clump: 0.85 } },
      { mode: 'bush', preset: 'Shrub', name: 'Forest shrub', seed: 8, layer: { density: 1.6 } },
      { mode: 'grass', preset: 'Forest fern grass', name: 'Forest grass', seed: 3, layer: { density: 200 } },
      { mode: 'rock', preset: 'Mossy boulder', name: 'Mossy boulder', seed: 4, layer: { density: 0.7 } },
    ],
    terrain: { color: '#43582c', color2: '#6b5a33', height: 3, variation: 0.6 },
  },
  {
    key: 'desert',
    label: 'Desert',
    blurb: 'Acacia and dead trees, dry savanna grass and cliff chunks on sand.',
    items: [
      { mode: 'tree', preset: 'Acacia (umbrella)', name: 'Desert acacia', seed: 6, layer: { density: 0.12 } },
      { mode: 'tree', preset: 'Dead tree', name: 'Dead tree', seed: 9, layer: { density: 0.1 } },
      { mode: 'bush', preset: 'Juniper', name: 'Desert scrub', seed: 2, layer: { density: 0.9, clump: 0.9 } },
      { mode: 'grass', preset: 'Savanna dry', name: 'Dry grass', seed: 7, layer: { density: 60, clump: 0.7 } },
      { mode: 'rock', preset: 'Cliff chunk', name: 'Sandstone', seed: 12, layer: { density: 0.6 } },
      { mode: 'rock', preset: 'Pebble pile', name: 'Pebbles', seed: 14, layer: { density: 0.8 } },
    ],
    terrain: { color: '#c9a869', color2: '#a67c45', height: 2.2, variation: 0.5 },
    fog: 320,
  },
  {
    key: 'alpine',
    label: 'Alpine',
    blurb: 'Spruce and pine with sedge, junipers and granite.',
    items: [
      { mode: 'tree', preset: 'Spruce / Fir', name: 'Alpine spruce', seed: 31, layer: { density: 0.5 } },
      { mode: 'tree', preset: 'Pine', name: 'Alpine pine', seed: 17, layer: { density: 0.25 } },
      { mode: 'bush', preset: 'Juniper', name: 'Alpine juniper', seed: 4, layer: { density: 0.9 } },
      { mode: 'grass', preset: 'Sedge', name: 'Alpine sedge', seed: 5, layer: { density: 140 } },
      { mode: 'rock', preset: 'Granite', name: 'Granite', seed: 3, layer: { density: 1.2 } },
      { mode: 'rock', preset: 'Boulder', name: 'Boulder', seed: 8, layer: { density: 0.6 } },
    ],
    terrain: { color: '#6b7a58', color2: '#8c8c84', height: 7, rough: 0.6, variation: 0.7 },
  },
  {
    key: 'meadow',
    label: 'Meadow',
    blurb: 'Open grass and reeds with a few birches and stones.',
    items: [
      { mode: 'tree', preset: 'Birch', name: 'Meadow birch', seed: 41, layer: { density: 0.1 } },
      { mode: 'bush', preset: 'Shrub', name: 'Meadow shrub', seed: 2, layer: { density: 0.5 } },
      { mode: 'grass', preset: 'Meadow tuft', name: 'Meadow grass', seed: 1, layer: { density: 320 } },
      { mode: 'grass', preset: 'Tall reeds', name: 'Reeds', seed: 2, layer: { density: 40, clump: 0.8 } },
      { mode: 'rock', preset: 'Round stone', name: 'Field stone', seed: 6, layer: { density: 0.5 } },
    ],
    terrain: { color: '#6f9a3c', color2: '#b0a655', height: 1.6, variation: 0.5 },
  },
  {
    key: 'autumn',
    label: 'Autumn woodland',
    blurb: 'Maple and autumn birch with a leaf-covered floor, season set to autumn.',
    items: [
      { mode: 'tree', preset: 'Maple', name: 'Autumn maple', seed: 13, layer: { density: 0.55 } },
      { mode: 'tree', preset: 'Autumn Birch', name: 'Autumn birch', seed: 19, layer: { density: 0.35 } },
      { mode: 'bush', preset: 'Autumn shrub', name: 'Autumn shrub', seed: 3, layer: { density: 1.8 } },
      { mode: 'grass', preset: 'Lawn patch', name: 'Woodland grass', seed: 9, layer: { density: 160 } },
      { mode: 'rock', preset: 'Mossy boulder', name: 'Mossy boulder', seed: 21, layer: { density: 0.5 } },
    ],
    terrain: { color: '#5d6a33', color2: '#8a6a34', height: 3, variation: 0.65 },
    season: 0.5,
  },
  {
    key: 'ps1_woodland',
    label: 'PS1 Woodland',
    blurb: 'Retro 64px nearest-filtered oak, pine, birch, dead haunted tree and mossy boulder.',
    items: [
      { mode: 'tree', preset: 'PS1 Oak', name: 'PS1 Oak', seed: 51, layer: { density: 0.5 } },
      { mode: 'tree', preset: 'PS1 Pine', name: 'PS1 Pine', seed: 52, layer: { density: 0.4 } },
      { mode: 'tree', preset: 'PS1 Birch', name: 'PS1 Birch', seed: 53, layer: { density: 0.35 } },
      { mode: 'tree', preset: 'PS1 Dead Haunted', name: 'PS1 Dead Haunted', seed: 54, layer: { density: 0.14 } },
      {
        mode: 'rock',
        preset: 'Mossy boulder',
        name: 'PS1 Mossy boulder',
        seed: 55,
        params: { rUseTex: true, texFilter: 'nearest', texMax: 64, texPreview: true },
        layer: { density: 0.6 },
      },
    ],
    terrain: { color: '#3b5228', color2: '#5c4d2e', height: 3.5, variation: 0.65 },
    fog: 160,
  },
  {
    key: 'ps1_winter',
    label: 'PS1 Winter Forest',
    blurb: 'Retro 64px nearest-filtered snowy spruce, windswept pine, bare birch, snag and boulder.',
    items: [
      {
        mode: 'tree',
        preset: 'Winter spruce',
        name: 'PS1 Winter spruce',
        seed: 61,
        params: { texFilter: 'nearest', texMax: 64, texPreview: true, texAlphaBinary: true, nMode: 'hard' },
        layer: { density: 0.55 },
      },
      {
        mode: 'tree',
        preset: 'Windswept pine',
        name: 'PS1 Windswept pine',
        seed: 62,
        params: { texFilter: 'nearest', texMax: 64, texPreview: true, texAlphaBinary: true, nMode: 'hard' },
        layer: { density: 0.3 },
      },
      {
        mode: 'tree',
        preset: 'Winter birch',
        name: 'PS1 Winter birch',
        seed: 63,
        params: { texFilter: 'nearest', texMax: 64, texPreview: true, texAlphaBinary: true, nMode: 'hard' },
        layer: { density: 0.3 },
      },
      {
        mode: 'tree',
        preset: 'Winter snag',
        name: 'PS1 Winter snag',
        seed: 64,
        params: { texFilter: 'nearest', texMax: 64, texPreview: true, texAlphaBinary: true, nMode: 'hard' },
        layer: { density: 0.16 },
      },
      {
        mode: 'rock',
        preset: 'Boulder',
        name: 'PS1 Winter boulder',
        seed: 65,
        params: { rUseTex: true, texFilter: 'nearest', texMax: 64, texPreview: true },
        layer: { density: 0.65 },
      },
    ],
    terrain: { color: '#dce4ee', color2: '#9aa8b8', height: 4.5, rough: 0.55, variation: 0.6 },
    fog: 140,
  },
];
