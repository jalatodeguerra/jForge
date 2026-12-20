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

const REALISTIC_BIOME_PARAMS: Partial<ForgeParams> = {
  style: 'cards',
  tSolidTex: false,
  texFilter: 'linear',
  texMax: 2048,
  texPreview: false,
  texAlphaBinary: false,
  nMode: 'default',
};

const PS1_VEG_PARAMS: Partial<ForgeParams> = {
  style: 'lowpoly',
  tSolidTex: true,
  texFilter: 'nearest',
  texMax: 64,
  texPreview: true,
  texAlphaBinary: true,
  nMode: 'hard',
};

const PS1_BUSH_PARAMS: Partial<ForgeParams> = {
  style: 'lowpoly',
  tSolidTex: false,
  texFilter: 'nearest',
  texMax: 64,
  texPreview: true,
  texAlphaBinary: true,
  nMode: 'hard',
};

const PS1_ROCK_PARAMS: Partial<ForgeParams> = {
  style: 'lowpoly',
  rUseTex: true,
  texFilter: 'nearest',
  texMax: 64,
  texPreview: true,
  texAlphaBinary: true,
  nMode: 'hard',
};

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
    blurb: 'Retro 64px nearest-filtered oak, pine, birch, shrub, grass and mossy boulder.',
    items: [
      { mode: 'tree', preset: 'PS1 Oak', name: 'PS1 Oak', seed: 51, layer: { density: 0.5 } },
      { mode: 'tree', preset: 'PS1 Pine', name: 'PS1 Pine', seed: 52, layer: { density: 0.4 } },
      { mode: 'tree', preset: 'PS1 Birch', name: 'PS1 Birch', seed: 53, layer: { density: 0.35 } },
      { mode: 'tree', preset: 'PS1 Dead Haunted', name: 'PS1 Dead Haunted', seed: 54, layer: { density: 0.14 } },
      { mode: 'bush', preset: 'PS1 Woodland Shrub', name: 'PS1 Woodland Shrub', seed: 101, layer: { density: 1.4 } },
      { mode: 'grass', preset: 'PS1 Meadow Grass Tuft', name: 'PS1 Meadow Grass Tuft', seed: 201, layer: { density: 160 } },
      { mode: 'rock', preset: 'PS1 Mossy Forest Boulder', name: 'PS1 Mossy Forest Boulder', seed: 302, layer: { density: 0.6 } },
    ],
    terrain: { color: '#3b5228', color2: '#5c4d2e', height: 3.5, variation: 0.65 },
    fog: 160,
  },
  {
    key: 'ps1_winter',
    label: 'PS1 Winter Forest',
    blurb: 'Retro 64px snowy spruce, windswept pine, winter bush, tundra grass and alpine rock.',
    items: [
      { mode: 'tree', preset: 'PS1 Snow Spruce', name: 'PS1 Snow Spruce', seed: 101, layer: { density: 0.55 } },
      { mode: 'tree', preset: 'PS1 Windswept Snow Pine', name: 'PS1 Windswept Snow Pine', seed: 103, layer: { density: 0.3 } },
      { mode: 'tree', preset: 'PS1 Bare Winter Birch', name: 'PS1 Bare Winter Birch', seed: 502, layer: { density: 0.3 } },
      { mode: 'tree', preset: 'PS1 Splintered Snow Snag', name: 'PS1 Splintered Snow Snag', seed: 504, layer: { density: 0.16 } },
      { mode: 'bush', preset: 'PS1 Snowy Winter Bush', name: 'PS1 Snowy Winter Bush', seed: 111, layer: { density: 1.1 } },
      { mode: 'grass', preset: 'PS1 Snow-Tipped Tundra', name: 'PS1 Snow-Tipped Tundra', seed: 210, layer: { density: 120 } },
      { mode: 'rock', preset: 'PS1 Snow-Capped Alpine', name: 'PS1 Snow-Capped Alpine', seed: 303, layer: { density: 0.65 } },
    ],
    terrain: { color: '#dce4ee', color2: '#9aa8b8', height: 4.5, rough: 0.55, variation: 0.6 },
    fog: 140,
  },
  {
    key: 'ps1_autumn',
    label: 'PS1 Autumn Forest',
    blurb: 'Retro 64px maple, golden birch, larch, flame shrub, rust grass and boulders.',
    items: [
      { mode: 'tree', preset: 'PS1 Autumn Maple', name: 'PS1 Autumn Maple', seed: 301, layer: { density: 0.5 } },
      { mode: 'tree', preset: 'PS1 Golden Birch Clump', name: 'PS1 Golden Birch Clump', seed: 302, layer: { density: 0.35 } },
      { mode: 'tree', preset: 'PS1 Golden Larch', name: 'PS1 Golden Larch', seed: 305, layer: { density: 0.25 } },
      { mode: 'bush', preset: 'PS1 Autumn Flame Shrub', name: 'PS1 Autumn Flame Shrub', seed: 112, layer: { density: 1.5 } },
      { mode: 'grass', preset: 'PS1 Autumn Rust Grass', name: 'PS1 Autumn Rust Grass', seed: 211, layer: { density: 150 } },
      { mode: 'rock', preset: 'PS1 Classic Boulder', name: 'PS1 Classic Boulder', seed: 301, layer: { density: 0.55 } },
    ],
    terrain: { color: '#6b5c2c', color2: '#8c4c24', height: 3.2, variation: 0.65 },
    season: 0.5,
    fog: 170,
  },
  {
    key: 'ps1_tropical',
    label: 'PS1 Tropical Island',
    blurb: 'Retro 64px palms, fan palms, tropical fan bush, wide jungle fern and sandstone.',
    items: [
      { mode: 'tree', preset: 'PS1 Palm', name: 'PS1 Palm', seed: 401, layer: { density: 0.45 } },
      { mode: 'tree', preset: 'PS1 Twin Beach Palms', name: 'PS1 Twin Beach Palms', seed: 402, layer: { density: 0.3 } },
      { mode: 'tree', preset: 'PS1 Fan Palm', name: 'PS1 Fan Palm', seed: 403, layer: { density: 0.25 } },
      { mode: 'bush', preset: 'PS1 Tropical Fan Bush', name: 'PS1 Tropical Fan Bush', seed: 106, layer: { density: 1.4 } },
      { mode: 'grass', preset: 'PS1 Wide Jungle Fern', name: 'PS1 Wide Jungle Fern', seed: 213, layer: { density: 110 } },
      { mode: 'rock', preset: 'PS1 Desert Sandstone', name: 'PS1 Desert Sandstone', seed: 310, layer: { density: 0.5 } },
    ],
    terrain: { color: '#d8be7c', color2: '#5a8e38', height: 2.5, variation: 0.6 },
    fog: 220,
  },
  {
    key: 'taiga',
    label: 'Taiga Forest',
    blurb: 'Siberian larch, Scots pine, fir and silver birch over lingonberry shrubs, boreal sedge and lichen boulders.',
    items: [
      { mode: 'tree', preset: 'Siberian Larch (Summer)', name: 'Siberian Larch', seed: 601, params: REALISTIC_BIOME_PARAMS, layer: { density: 0.45 } },
      { mode: 'tree', preset: 'Siberian Larch (Golden)', name: 'Golden Larch', seed: 602, params: REALISTIC_BIOME_PARAMS, layer: { density: 0.25 } },
      { mode: 'tree', preset: 'Scots Pine (Taiga)', name: 'Scots Pine', seed: 603, params: REALISTIC_BIOME_PARAMS, layer: { density: 0.35 } },
      { mode: 'tree', preset: 'Siberian Fir', name: 'Siberian Fir', seed: 605, params: REALISTIC_BIOME_PARAMS, layer: { density: 0.4 } },
      { mode: 'tree', preset: 'Russian Silver Birch', name: 'Silver Birch', seed: 607, params: REALISTIC_BIOME_PARAMS, layer: { density: 0.25 } },
      { mode: 'bush', preset: 'Taiga Lingonberry Shrub', name: 'Lingonberry Shrub', seed: 701, params: REALISTIC_BIOME_PARAMS, layer: { density: 1.5, clump: 0.7 } },
      { mode: 'grass', preset: 'Taiga Boreal Sedge', name: 'Boreal Sedge', seed: 703, params: REALISTIC_BIOME_PARAMS, layer: { density: 180 } },
      { mode: 'rock', preset: 'Taiga Lichen Boulder', name: 'Lichen Boulder', seed: 704, params: REALISTIC_BIOME_PARAMS, layer: { density: 0.6 } },
    ],
    terrain: { color: '#445832', color2: '#6d5e3c', height: 4.2, rough: 0.55, variation: 0.65 },
    fog: 210,
  },
  {
    key: 'siberian_winter',
    label: 'Siberian Winter',
    blurb: 'Snow-laden Siberian firs, narrow snow candles, bare larch and berry rowans over frost grass and snow boulders.',
    items: [
      { mode: 'tree', preset: 'Siberian Snow Candle', name: 'Snow Candle Spruce', seed: 609, params: REALISTIC_BIOME_PARAMS, layer: { density: 0.45 } },
      { mode: 'tree', preset: 'Heavy-Snow Siberian Fir', name: 'Heavy-Snow Fir', seed: 610, params: REALISTIC_BIOME_PARAMS, layer: { density: 0.4 } },
      { mode: 'tree', preset: 'Bare Winter Larch', name: 'Bare Winter Larch', seed: 611, params: REALISTIC_BIOME_PARAMS, layer: { density: 0.25 } },
      { mode: 'tree', preset: 'Siberian Rowan (Berries)', name: 'Siberian Rowan', seed: 613, params: REALISTIC_BIOME_PARAMS, layer: { density: 0.2 } },
      { mode: 'bush', preset: 'Siberian Snow Shrub', name: 'Snow Shrub', seed: 711, params: REALISTIC_BIOME_PARAMS, layer: { density: 1.2, clump: 0.65 } },
      { mode: 'grass', preset: 'Siberian Frost Grass', name: 'Frost Grass', seed: 713, params: REALISTIC_BIOME_PARAMS, layer: { density: 140 } },
      { mode: 'rock', preset: 'Siberian Snow Boulder', name: 'Snow Boulder', seed: 714, params: REALISTIC_BIOME_PARAMS, layer: { density: 0.65 } },
    ],
    terrain: { color: '#dde6f0', color2: '#99a9ba', height: 4.8, rough: 0.55, variation: 0.6 },
    fog: 165,
  },
  {
    key: 'ps1_taiga',
    label: 'PS1 Taiga',
    blurb: 'Retro 64px nearest-filtered taiga forest built from the same unified Siberian presets.',
    items: [
      { mode: 'tree', preset: 'Siberian Larch (Summer)', name: 'PS1 Siberian Larch', seed: 601, params: PS1_VEG_PARAMS, layer: { density: 0.45 } },
      { mode: 'tree', preset: 'Siberian Larch (Golden)', name: 'PS1 Golden Larch', seed: 602, params: PS1_VEG_PARAMS, layer: { density: 0.25 } },
      { mode: 'tree', preset: 'Scots Pine (Taiga)', name: 'PS1 Scots Pine', seed: 603, params: PS1_VEG_PARAMS, layer: { density: 0.35 } },
      { mode: 'tree', preset: 'Siberian Fir', name: 'PS1 Siberian Fir', seed: 605, params: PS1_VEG_PARAMS, layer: { density: 0.4 } },
      { mode: 'tree', preset: 'Russian Silver Birch', name: 'PS1 Silver Birch', seed: 607, params: PS1_VEG_PARAMS, layer: { density: 0.25 } },
      { mode: 'bush', preset: 'Taiga Lingonberry Shrub', name: 'PS1 Lingonberry Shrub', seed: 701, params: PS1_BUSH_PARAMS, layer: { density: 1.5, clump: 0.7 } },
      { mode: 'grass', preset: 'Taiga Boreal Sedge', name: 'PS1 Boreal Sedge', seed: 703, params: PS1_VEG_PARAMS, layer: { density: 180 } },
      { mode: 'rock', preset: 'Taiga Lichen Boulder', name: 'PS1 Lichen Boulder', seed: 704, params: PS1_ROCK_PARAMS, layer: { density: 0.6 } },
    ],
    terrain: { color: '#3b4e2b', color2: '#625435', height: 4.2, rough: 0.55, variation: 0.65 },
    fog: 165,
  },
  {
    key: 'ps1_siberian_winter',
    label: 'PS1 Siberian Winter',
    blurb: 'Retro 64px nearest-filtered snowy Siberian forest built from the same unified winter taiga presets.',
    items: [
      { mode: 'tree', preset: 'Siberian Snow Candle', name: 'PS1 Snow Candle', seed: 609, params: PS1_VEG_PARAMS, layer: { density: 0.45 } },
      { mode: 'tree', preset: 'Heavy-Snow Siberian Fir', name: 'PS1 Heavy-Snow Fir', seed: 610, params: PS1_VEG_PARAMS, layer: { density: 0.4 } },
      { mode: 'tree', preset: 'Bare Winter Larch', name: 'PS1 Bare Winter Larch', seed: 611, params: PS1_VEG_PARAMS, layer: { density: 0.25 } },
      { mode: 'tree', preset: 'Siberian Rowan (Berries)', name: 'PS1 Siberian Rowan', seed: 613, params: PS1_VEG_PARAMS, layer: { density: 0.2 } },
      { mode: 'bush', preset: 'Siberian Snow Shrub', name: 'PS1 Snow Shrub', seed: 711, params: PS1_BUSH_PARAMS, layer: { density: 1.2, clump: 0.65 } },
      { mode: 'grass', preset: 'Siberian Frost Grass', name: 'PS1 Frost Grass', seed: 713, params: PS1_VEG_PARAMS, layer: { density: 140 } },
      { mode: 'rock', preset: 'Siberian Snow Boulder', name: 'PS1 Snow Boulder', seed: 714, params: PS1_ROCK_PARAMS, layer: { density: 0.65 } },
    ],
    terrain: { color: '#dce4ee', color2: '#94a4b6', height: 4.8, rough: 0.55, variation: 0.6 },
    fog: 140,
  },
];
