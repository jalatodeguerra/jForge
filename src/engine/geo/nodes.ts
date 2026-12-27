import { BUSH_PRESETS, GRASS_PRESETS, P0, PRESETS, ROCK_PRESETS } from '../presets';
import { DEFAULT_CURVE } from '../rampCurve';
import { MIXED_TEXTURE_NODE_DEFS } from './mixedTexture';
import type {
  GeoGraphData,
  GeoGraphEdge,
  GeoGraphNode,
  GeoGroupDef,
  GeoGroupInputPort,
  GeoGroupOutputPort,
  GeoNodeCategory,
  GeoNodeDef,
  GeoParamOption,
  GeoSocketType,
} from './types';

function presetOptions(map: Record<string, any>): GeoParamOption[] {
  return Object.keys(map).map((k) => ({ value: k, label: k }));
}

const TREE_PRESET_OPTS = presetOptions(PRESETS);
const ROCK_PRESET_OPTS = presetOptions(ROCK_PRESETS);
const GRASS_PRESET_OPTS = presetOptions(GRASS_PRESETS);
const BUSH_PRESET_OPTS = presetOptions(BUSH_PRESETS);

const STYLE_OPTS: GeoParamOption[] = [
  { value: 'lowpoly', label: 'Low poly' },
  { value: 'stylized', label: 'Stylized' },
  { value: 'cards', label: 'Realistic' },
];

export const GEO_CATEGORIES: GeoNodeCategory[] = [
  'jForge',
  'Scene',
  'Texture',
  'Tex Filter',
  'Primitive',
  'Geometry',
  'Curve',
  'Instances',
  'Field',
  'Math',
  'Output',
];

export const GEO_CATEGORY_COLORS: Record<GeoNodeCategory, string> = {
  jForge: '#5FD38D',
  Scene: '#38BDF8',
  Texture: '#F59E42',
  'Tex Filter': '#E07A5F',
  Primitive: '#6BC2F3',
  Geometry: '#00D6A3',
  Curve: '#4FD1C5',
  Instances: '#F59E42',
  Field: '#7373F5',
  Math: '#C084FC',
  Output: '#B6F36B',
};

const BARK_STYLE_OPTS: GeoParamOption[] = [
  { value: 'brown', label: 'Brown' },
  { value: 'dark', label: 'Dark' },
  { value: 'birch', label: 'Birch' },
  { value: 'pine', label: 'Pine' },
  { value: 'palm', label: 'Palm' },
  { value: 'bamboo', label: 'Bamboo' },
];

export const GEO_NODE_DEFS: Record<string, GeoNodeDef> = {
  /* ------------------------------------------------------------- jForge */
  jforge_tree: {
    type: 'jforge_tree',
    label: 'jForge Tree',
    category: 'jForge',
    description: 'Procedural tree with separate bark, leaves, and skeleton curve outputs',
    inputs: [
      { id: 'seed', label: 'Seed', type: 'int', default: 1, min: 0, max: 9999, step: 1 },
      { id: 'trunkLen', label: 'Trunk Len', type: 'float', default: 3.4, min: 0.5, max: 12, step: 0.1 },
      { id: 'trunkRad', label: 'Trunk Rad', type: 'float', default: 0.16, min: 0.03, max: 1.2, step: 0.01 },
      { id: 'leafSize', label: 'Leaf Size', type: 'float', default: 0.65, min: 0.1, max: 2.5, step: 0.05 },
      { id: 'age', label: 'Age', type: 'float', default: 1, min: 0.1, max: 1, step: 0.05 },
    ],
    outputs: [
      { id: 'geometry', label: 'Full', type: 'geometry' },
      { id: 'bark', label: 'Bark', type: 'geometry' },
      { id: 'leaves', label: 'Leaves', type: 'geometry' },
      { id: 'skeleton', label: 'Skeleton', type: 'geometry' },
    ],
    params: [
      { key: 'preset', label: 'Preset', type: 'select', options: TREE_PRESET_OPTS, default: TREE_PRESET_OPTS[0]?.value || 'Oak' },
      { key: 'style', label: 'Style', type: 'select', options: STYLE_OPTS, default: 'lowpoly' },
      { key: 'levels', label: 'Levels', type: 'int', min: 1, max: 3, step: 1, default: 2 },
      { key: 'leafColor', label: 'Leaf Color', type: 'color', default: '' },
    ],
  },
  jforge_rock: {
    type: 'jforge_rock',
    label: 'jForge Rock',
    category: 'jForge',
    description: 'Procedural faceted, column, or weathered rock generator',
    inputs: [
      { id: 'size', label: 'Size', type: 'float', default: 1.2, min: 0.1, max: 8, step: 0.05 },
      { id: 'moss', label: 'Moss', type: 'float', default: 0.25, min: 0, max: 1, step: 0.05 },
      { id: 'seed', label: 'Seed', type: 'int', default: 1, min: 0, max: 9999, step: 1 },
    ],
    outputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    params: [
      { key: 'preset', label: 'Preset', type: 'select', options: ROCK_PRESET_OPTS, default: ROCK_PRESET_OPTS[0]?.value || 'Boulder' },
      { key: 'style', label: 'Style', type: 'select', options: STYLE_OPTS, default: 'lowpoly' },
      { key: 'color', label: 'Color', type: 'color', default: '' },
    ],
  },
  jforge_grass: {
    type: 'jforge_grass',
    label: 'jForge Grass',
    category: 'jForge',
    description: 'Procedural grass tuft generator',
    inputs: [
      { id: 'count', label: 'Blades', type: 'int', default: 28, min: 4, max: 120, step: 1 },
      { id: 'height', label: 'Height', type: 'float', default: 0.45, min: 0.1, max: 2, step: 0.02 },
      { id: 'seed', label: 'Seed', type: 'int', default: 1, min: 0, max: 9999, step: 1 },
      { id: 'material', label: 'Material', type: 'material' },
    ],
    outputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    params: [
      { key: 'preset', label: 'Preset', type: 'select', options: GRASS_PRESET_OPTS, default: GRASS_PRESET_OPTS[0]?.value || 'Meadow' },
      { key: 'style', label: 'Style', type: 'select', options: STYLE_OPTS, default: 'lowpoly' },
      { key: 'color', label: 'Color', type: 'color', default: '' },
      { key: 'color2', label: 'Tip Color', type: 'color', default: '', inspectorOnly: true },
      { key: 'radius', label: 'Clump Radius', type: 'range', min: 0.05, max: 1.5, step: 0.02, default: 0.22, inspectorOnly: true },
      { key: 'width', label: 'Blade Width', type: 'range', min: 0.01, max: 0.25, step: 0.005, default: 0.05, inspectorOnly: true },
      { key: 'lean', label: 'Lean', type: 'range', min: 0, max: 60, step: 1, default: 18, inspectorOnly: true },
      { key: 'bend', label: 'Bend', type: 'range', min: 0, max: 90, step: 1, default: 35, inspectorOnly: true },
    ],
  },
  jforge_bush: {
    type: 'jforge_bush',
    label: 'jForge Bush',
    category: 'jForge',
    description: 'Procedural shrub / bush generator',
    inputs: [
      { id: 'size', label: 'Size', type: 'float', default: 0.85, min: 0.2, max: 3, step: 0.05 },
      { id: 'density', label: 'Density', type: 'float', default: 1.0, min: 0.2, max: 3, step: 0.05 },
      { id: 'seed', label: 'Seed', type: 'int', default: 1, min: 0, max: 9999, step: 1 },
      { id: 'material', label: 'Material', type: 'material' },
    ],
    outputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    params: [
      { key: 'preset', label: 'Preset', type: 'select', options: BUSH_PRESET_OPTS, default: BUSH_PRESET_OPTS[0]?.value || 'Rounded' },
      { key: 'style', label: 'Style', type: 'select', options: STYLE_OPTS, default: 'lowpoly' },
      { key: 'color', label: 'Color', type: 'color', default: '' },
      { key: 'color2', label: 'Color 2', type: 'color', default: '', inspectorOnly: true },
      { key: 'blobs', label: 'Blobs', type: 'int', min: 3, max: 40, step: 1, default: 14, inspectorOnly: true },
      { key: 'leafSize', label: 'Leaf Size', type: 'range', min: 0.1, max: 1.5, step: 0.02, default: 0.42, inspectorOnly: true },
      { key: 'shell', label: 'Shell Bias', type: 'range', min: 0, max: 1, step: 0.05, default: 0.55, inspectorOnly: true },
      { key: 'snow', label: 'Snow', type: 'range', min: 0, max: 1, step: 0.05, default: 0, inspectorOnly: true },
      { key: 'fruit', label: 'Berries / Fruit', type: 'range', min: 0, max: 1, step: 0.05, default: 0, inspectorOnly: true },
    ],
  },
  grass_blade: {
    type: 'grass_blade',
    label: 'Grass Blade / Frond',
    category: 'jForge',
    description: 'Single tapered grass blade, reed, wheat stalk, or fern frond with vertex gradient and tip attachment point',
    inputs: [
      { id: 'height', label: 'Height', type: 'float', default: 0.55, min: 0.05, max: 3, step: 0.02 },
      { id: 'width', label: 'Width', type: 'float', default: 0.06, min: 0.005, max: 0.4, step: 0.005 },
      { id: 'bend', label: 'Bend', type: 'float', default: 28, min: -90, max: 120, step: 1 },
      { id: 'twist', label: 'Twist', type: 'float', default: 8, min: -180, max: 180, step: 2 },
      { id: 'material', label: 'Material', type: 'material' },
    ],
    outputs: [
      { id: 'geometry', label: 'Blade', type: 'geometry' },
      { id: 'tip', label: 'Tip Point', type: 'geometry' },
    ],
    params: [
      {
        key: 'kind',
        label: 'Kind',
        type: 'select',
        options: [
          { value: 'blade', label: 'Blade' },
          { value: 'reed', label: 'Reed' },
          { value: 'fern', label: 'Fern Frond' },
          { value: 'wheat', label: 'Wheat Stalk' },
        ],
        default: 'blade',
      },
      { key: 'colorBase', label: 'Root Color', type: 'color', default: '#2c5a22' },
      { key: 'colorTip', label: 'Tip Color', type: 'color', default: '#8ac044' },
      { key: 'segments', label: 'Segments', type: 'int', min: 1, max: 12, step: 1, default: 4, inspectorOnly: true },
      { key: 'taper', label: 'Taper', type: 'range', min: 0, max: 1, step: 0.02, default: 0.92, inspectorOnly: true },
      { key: 'fold', label: 'Midrib Fold', type: 'range', min: 0, max: 1, step: 0.02, default: 0.35, inspectorOnly: true },
      { key: 'leaflets', label: 'Fern Pairs', type: 'int', min: 2, max: 16, step: 1, default: 7, inspectorOnly: true },
    ],
  },
  flower_head: {
    type: 'flower_head',
    label: 'Flower / Seed Head',
    category: 'jForge',
    description: 'Procedural wildflower, bell, clover/berry cluster, wheat ear, or cattail spike for blade tips and shrubs',
    inputs: [
      { id: 'size', label: 'Size', type: 'float', default: 0.1, min: 0.02, max: 0.8, step: 0.01 },
      { id: 'petals', label: 'Petals / Florets', type: 'int', default: 7, min: 3, max: 18, step: 1 },
      { id: 'droop', label: 'Droop', type: 'float', default: 12, min: -45, max: 75, step: 1 },
      { id: 'seed', label: 'Seed', type: 'int', default: 1, min: 0, max: 9999, step: 1 },
      { id: 'material', label: 'Material', type: 'material' },
    ],
    outputs: [{ id: 'geometry', label: 'Head', type: 'geometry' }],
    params: [
      {
        key: 'kind',
        label: 'Kind',
        type: 'select',
        options: [
          { value: 'daisy', label: 'Daisy' },
          { value: 'bell', label: 'Bell' },
          { value: 'clover', label: 'Clover / Berry' },
          { value: 'wheat', label: 'Wheat Ear' },
          { value: 'cattail', label: 'Cattail' },
        ],
        default: 'daisy',
      },
      { key: 'petalColor', label: 'Petal Color', type: 'color', default: '#f5efe0' },
      { key: 'centerColor', label: 'Center Color', type: 'color', default: '#e0a928' },
    ],
  },
  grass_clump: {
    type: 'grass_clump',
    label: 'Tuft / Clump',
    category: 'jForge',
    description: 'Arrange blades and optional flowering stalks into a radial tuft, optionally snapped onto a terrain surface',
    inputs: [
      { id: 'blade', label: 'Blade', type: 'geometry' },
      { id: 'accent', label: 'Accent', type: 'geometry' },
      { id: 'surface', label: 'Surface', type: 'geometry' },
      { id: 'count', label: 'Count', type: 'int', default: 28, min: 1, max: 160, step: 1 },
      { id: 'radius', label: 'Radius', type: 'float', default: 0.28, min: 0.02, max: 3, step: 0.02 },
      { id: 'splay', label: 'Splay', type: 'float', default: 26, min: 0, max: 80, step: 1 },
      { id: 'accentRatio', label: 'Accent Ratio', type: 'float', default: 0.2, min: 0, max: 1, step: 0.02 },
      { id: 'seed', label: 'Seed', type: 'int', default: 1, min: 0, max: 9999, step: 1 },
    ],
    outputs: [
      { id: 'geometry', label: 'Clump', type: 'geometry' },
      { id: 'points', label: 'Points', type: 'geometry' },
    ],
    params: [
      { key: 'heightVar', label: 'Height Var', type: 'range', min: 0, max: 0.8, step: 0.02, default: 0.28 },
      { key: 'edgeFalloff', label: 'Edge Falloff', type: 'range', min: 0, max: 0.85, step: 0.02, default: 0.25, inspectorOnly: true },
      { key: 'colorJitter', label: 'Color Jitter', type: 'range', min: 0, max: 0.4, step: 0.02, default: 0.12, inspectorOnly: true },
      { key: 'realize', label: 'Merge Mesh', type: 'bool', default: true, inspectorOnly: true },
    ],
  },
  foliage_wind: {
    type: 'foliage_wind',
    label: 'Wind & Trample',
    category: 'jForge',
    description: 'Deform grass or shrubs with directional wind gusts and optional collider trample/parting',
    inputs: [
      { id: 'geometry', label: 'Geometry', type: 'geometry' },
      { id: 'collider', label: 'Collider', type: 'geometry' },
      { id: 'strength', label: 'Wind Strength', type: 'float', default: 0.35, min: 0, max: 2, step: 0.02 },
      { id: 'windAngle', label: 'Wind Angle', type: 'float', default: 25, min: -180, max: 180, step: 5 },
      { id: 'trampleRadius', label: 'Trample Rad', type: 'float', default: 0.75, min: 0, max: 4, step: 0.05 },
    ],
    outputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    params: [
      { key: 'turbulence', label: 'Turbulence', type: 'range', min: 0, max: 1, step: 0.02, default: 0.25 },
      { key: 'gustScale', label: 'Gust Scale', type: 'range', min: 0.1, max: 5, step: 0.1, default: 1.4, inspectorOnly: true },
      { key: 'phase', label: 'Phase', type: 'range', min: 0, max: 6.28, step: 0.1, default: 0, inspectorOnly: true },
      { key: 'heightPivot', label: 'Base Y', type: 'range', min: -2, max: 2, step: 0.02, default: 0, inspectorOnly: true },
    ],
  },
  shrub_frame: {
    type: 'shrub_frame',
    label: 'Shrub Stems & Shell',
    category: 'jForge',
    description: 'Modular shrub with woody inner stems, sculpted foliage volume, and shell points for custom berries or flowers',
    inputs: [
      { id: 'size', label: 'Size', type: 'float', default: 0.85, min: 0.2, max: 3, step: 0.05 },
      { id: 'stems', label: 'Woody Stems', type: 'int', default: 6, min: 0, max: 18, step: 1 },
      { id: 'clusters', label: 'Clusters', type: 'int', default: 14, min: 2, max: 40, step: 1 },
      { id: 'seed', label: 'Seed', type: 'int', default: 1, min: 0, max: 9999, step: 1 },
      { id: 'woodMat', label: 'Wood Material', type: 'material' },
      { id: 'leafMat', label: 'Leaf Material', type: 'material' },
    ],
    outputs: [
      { id: 'geometry', label: 'Full', type: 'geometry' },
      { id: 'stems', label: 'Stems', type: 'geometry' },
      { id: 'foliage', label: 'Foliage', type: 'geometry' },
      { id: 'shellPoints', label: 'Shell Points', type: 'geometry' },
    ],
    params: [
      {
        key: 'shape',
        label: 'Shape',
        type: 'select',
        options: [
          { value: 'rounded', label: 'Rounded' },
          { value: 'sprawling', label: 'Sprawling' },
          { value: 'upright', label: 'Upright' },
          { value: 'hedge', label: 'Hedge' },
        ],
        default: 'rounded',
      },
      { key: 'leafColor', label: 'Leaf Color', type: 'color', default: '#2f6128' },
      { key: 'leafColor2', label: 'Leaf Color 2', type: 'color', default: '#6fa33c' },
      { key: 'woodColor', label: 'Wood Color', type: 'color', default: '#4e3824', inspectorOnly: true },
      { key: 'heightRatio', label: 'Height Ratio', type: 'range', min: 0.3, max: 2, step: 0.05, default: 0.85, inspectorOnly: true },
      { key: 'shellBias', label: 'Shell Bias', type: 'range', min: 0, max: 1, step: 0.05, default: 0.65, inspectorOnly: true },
      { key: 'blobSize', label: 'Cluster Size', type: 'range', min: 0.15, max: 0.85, step: 0.02, default: 0.4, inspectorOnly: true },
      { key: 'lump', label: 'Lumpiness', type: 'range', min: 0, max: 0.8, step: 0.02, default: 0.3, inspectorOnly: true },
    ],
  },
  tree_skeleton: {
    type: 'tree_skeleton',
    label: 'Tree Skeleton',
    category: 'jForge',
    description: 'Generate a branching tree skeleton to feed Tree Bark, Tree Canopy, or curve nodes',
    inputs: [
      { id: 'seed', label: 'Seed', type: 'int', default: 1, min: 0, max: 9999, step: 1 },
      { id: 'trunkLen', label: 'Trunk Len', type: 'float', default: 3.4, min: 0.5, max: 12, step: 0.1 },
      { id: 'trunkRad', label: 'Trunk Rad', type: 'float', default: 0.18, min: 0.03, max: 1.2, step: 0.01 },
      { id: 'age', label: 'Age', type: 'float', default: 1, min: 0.1, max: 1, step: 0.05 },
      { id: 'gnarl', label: 'Gnarl', type: 'float', default: 0.12, min: 0, max: 0.6, step: 0.02 },
      { id: 'angle', label: 'Branch Angle', type: 'float', default: 50, min: 10, max: 85, step: 1 },
      { id: 'droop', label: 'Twig Droop', type: 'float', default: 0, min: -0.5, max: 1.5, step: 0.05 },
      { id: 'branchCount', label: 'Branches', type: 'int', default: 8, min: 1, max: 20, step: 1 },
    ],
    outputs: [
      { id: 'skeleton', label: 'Skeleton', type: 'skeleton' },
      { id: 'curves', label: 'Curves', type: 'geometry' },
    ],
    params: [
      { key: 'preset', label: 'Preset', type: 'select', options: TREE_PRESET_OPTS, default: TREE_PRESET_OPTS[0]?.value || 'Oak' },
      { key: 'levels', label: 'Levels', type: 'int', min: 1, max: 3, step: 1, default: 2 },
      {
        key: 'shape',
        label: 'Crown Shape',
        type: 'select',
        options: [
          { value: 'spherical', label: 'Spherical' },
          { value: 'conical', label: 'Conical' },
          { value: 'flame', label: 'Flame' },
          { value: 'inverse', label: 'Inverse' },
          { value: 'uniform', label: 'Uniform' },
        ],
        default: 'spherical',
        inspectorOnly: true,
      },
      {
        key: 'phyllo',
        label: 'Branching',
        type: 'select',
        options: [
          { value: 'spiral', label: 'Spiral' },
          { value: 'alternate', label: 'Alternate' },
          { value: 'opposite', label: 'Opposite' },
          { value: 'whorled', label: 'Whorled' },
        ],
        default: 'spiral',
        inspectorOnly: true,
      },
      { key: 'trunkGnarl', label: 'Trunk Gnarl', type: 'range', min: 0, max: 0.4, step: 0.01, default: 0.05, inspectorOnly: true },
      { key: 'upPull', label: 'Upward Pull', type: 'range', min: -0.4, max: 0.4, step: 0.02, default: 0.04, inspectorOnly: true },
      { key: 'taper', label: 'Taper', type: 'range', min: 0, max: 0.8, step: 0.02, default: 0.15, inspectorOnly: true },
      { key: 'flare', label: 'Base Flare', type: 'range', min: 0, max: 2.0, step: 0.05, default: 0.6, inspectorOnly: true },
      { key: 'lenRatio', label: 'Length Ratio', type: 'range', min: 0.25, max: 0.9, step: 0.02, default: 0.55, inspectorOnly: true },
      { key: 'trunks', label: 'Trunks', type: 'int', min: 1, max: 7, step: 1, default: 1, inspectorOnly: true },
      { key: 'roots', label: 'Surface Roots', type: 'int', min: 0, max: 10, step: 1, default: 0, inspectorOnly: true },
    ],
  },
  tree_bark: {
    type: 'tree_bark',
    label: 'Tree Bark',
    category: 'jForge',
    description: 'Mesh trunk and branches from a Tree Skeleton with optional custom PBR material',
    inputs: [
      { id: 'skeleton', label: 'Skeleton', type: 'skeleton' },
      { id: 'material', label: 'Material', type: 'material' },
      { id: 'flutes', label: 'Flutes', type: 'int', default: 0, min: 0, max: 12, step: 1 },
      { id: 'twist', label: 'Twist', type: 'float', default: 0, min: -360, max: 360, step: 5 },
    ],
    outputs: [{ id: 'geometry', label: 'Bark', type: 'geometry' }],
    params: [
      { key: 'barkStyle', label: 'Bark Style', type: 'select', options: BARK_STYLE_OPTS, default: 'brown' },
      { key: 'barkTint', label: 'Bark Tint', type: 'color', default: '' },
      { key: 'radial', label: 'Radial Segs', type: 'int', min: 3, max: 20, step: 1, default: 9, inspectorOnly: true },
      { key: 'segs', label: 'Length Segs', type: 'int', min: 3, max: 24, step: 1, default: 10, inspectorOnly: true },
      { key: 'barkU', label: 'UV Tile U', type: 'range', min: 0.5, max: 8, step: 0.1, default: 2, inspectorOnly: true },
      { key: 'barkV', label: 'UV Tile V', type: 'range', min: 0.1, max: 4, step: 0.1, default: 0.6, inspectorOnly: true },
      { key: 'fluteDepth', label: 'Flute Depth', type: 'range', min: 0, max: 0.5, step: 0.02, default: 0, inspectorOnly: true },
      { key: 'buttress', label: 'Buttresses', type: 'int', min: 0, max: 10, step: 1, default: 0, inspectorOnly: true },
    ],
  },
  tree_canopy: {
    type: 'tree_canopy',
    label: 'Tree Canopy',
    category: 'jForge',
    description: 'Generate foliage cards or stylized canopy meshes from a Tree Skeleton',
    inputs: [
      { id: 'skeleton', label: 'Skeleton', type: 'skeleton' },
      { id: 'material', label: 'Material', type: 'material' },
      { id: 'leafSize', label: 'Leaf Size', type: 'float', default: 0.65, min: 0.1, max: 2.5, step: 0.05 },
      { id: 'leafDensity', label: 'Leaf Density', type: 'float', default: 1.6, min: 0.2, max: 4, step: 0.1 },
      { id: 'snow', label: 'Snow', type: 'float', default: 0, min: 0, max: 1, step: 0.05 },
      { id: 'fruit', label: 'Fruit / Blossom', type: 'float', default: 0, min: 0, max: 1, step: 0.05 },
    ],
    outputs: [{ id: 'geometry', label: 'Canopy', type: 'geometry' }],
    params: [
      { key: 'style', label: 'Style', type: 'select', options: STYLE_OPTS, default: 'lowpoly' },
      { key: 'leafColor', label: 'Leaf Color', type: 'color', default: '' },
      { key: 'leafColor2', label: 'Leaf Color 2', type: 'color', default: '' },
      {
        key: 'canopy',
        label: 'Canopy Form',
        type: 'select',
        options: [
          { value: 'auto', label: 'Auto' },
          { value: 'blobs', label: 'Blobs' },
          { value: 'hull', label: 'Hull' },
          { value: 'cones', label: 'Cones' },
          { value: 'skirts', label: 'Skirts' },
          { value: 'pads', label: 'Pads' },
        ],
        default: 'auto',
        inspectorOnly: true,
      },
      { key: 'blobs', label: 'Blobs', type: 'int', min: 3, max: 40, step: 1, default: 14, inspectorOnly: true },
      { key: 'blobSize', label: 'Blob Size', type: 'range', min: 0.2, max: 2.5, step: 0.05, default: 0.9, inspectorOnly: true },
      { key: 'blobLump', label: 'Blob Lump', type: 'range', min: 0, max: 0.8, step: 0.02, default: 0.22, inspectorOnly: true },
      { key: 'leafCount', label: 'Leaves / Twig', type: 'int', min: 1, max: 24, step: 1, default: 9, inspectorOnly: true },
      { key: 'leafVar', label: 'Size Variation', type: 'range', min: 0, max: 0.8, step: 0.02, default: 0.25, inspectorOnly: true },
      { key: 'leafAngle', label: 'Leaf Angle', type: 'range', min: 0, max: 90, step: 1, default: 45, inspectorOnly: true },
      {
        key: 'fruitKind',
        label: 'Extra Type',
        type: 'select',
        options: [
          { value: 'fruit', label: 'Fruit' },
          { value: 'blossom', label: 'Blossom' },
        ],
        default: 'fruit',
        inspectorOnly: true,
      },
      { key: 'fruitColor', label: 'Fruit Color', type: 'color', default: '#c8322a', inspectorOnly: true },
      {
        key: 'season',
        label: 'Season',
        type: 'select',
        options: [
          { value: 'summer', label: 'Summer' },
          { value: 'autumn', label: 'Autumn' },
          { value: 'winter', label: 'Winter' },
        ],
        default: 'summer',
        inspectorOnly: true,
      },
    ],
  },
  tree_prune: {
    type: 'tree_prune',
    label: 'Prune Branches',
    category: 'jForge',
    description: 'Remove or shorten branches by level, height band, or random chance with optional deadwood stubs',
    inputs: [
      { id: 'skeleton', label: 'Skeleton', type: 'skeleton' },
      { id: 'chance', label: 'Prune Chance', type: 'float', default: 0.25, min: 0, max: 1, step: 0.02 },
      { id: 'trim', label: 'Trim Tips', type: 'float', default: 0, min: 0, max: 0.85, step: 0.02 },
      { id: 'minHeight', label: 'Min Height', type: 'float', default: 0, min: 0, max: 12, step: 0.1 },
      { id: 'maxHeight', label: 'Max Height', type: 'float', default: 99, min: 0.5, max: 99, step: 0.5 },
      { id: 'seed', label: 'Seed', type: 'int', default: 1, min: 0, max: 9999, step: 1 },
    ],
    outputs: [
      { id: 'skeleton', label: 'Skeleton', type: 'skeleton' },
      { id: 'curves', label: 'Curves', type: 'geometry' },
    ],
    params: [
      { key: 'minLevel', label: 'Min Level', type: 'int', min: 1, max: 3, step: 1, default: 1 },
      { key: 'maxLevel', label: 'Max Level', type: 'int', min: 1, max: 3, step: 1, default: 3 },
      { key: 'keepStubs', label: 'Keep Stubs', type: 'bool', default: true },
      { key: 'stubFrac', label: 'Stub Length', type: 'range', min: 0.05, max: 0.6, step: 0.02, default: 0.25, inspectorOnly: true },
    ],
  },
  tree_bend: {
    type: 'tree_bend',
    label: 'Wind & Gravity',
    category: 'jForge',
    description: 'Bend trunk and branches with directional wind, gravity droop, twist, and organic gnarl',
    inputs: [
      { id: 'skeleton', label: 'Skeleton', type: 'skeleton' },
      { id: 'wind', label: 'Wind Bend', type: 'float', default: 0.35, min: 0, max: 2, step: 0.02 },
      { id: 'windAngle', label: 'Wind Angle', type: 'float', default: 0, min: -180, max: 180, step: 5 },
      { id: 'gravity', label: 'Gravity', type: 'float', default: 0, min: -1.5, max: 1.5, step: 0.02 },
      { id: 'twist', label: 'Twist', type: 'float', default: 0, min: -180, max: 180, step: 5 },
      { id: 'gnarl', label: 'Gnarl', type: 'float', default: 0, min: 0, max: 0.8, step: 0.02 },
      { id: 'seed', label: 'Seed', type: 'int', default: 1, min: 0, max: 9999, step: 1 },
    ],
    outputs: [
      { id: 'skeleton', label: 'Skeleton', type: 'skeleton' },
      { id: 'curves', label: 'Curves', type: 'geometry' },
    ],
    params: [
      { key: 'minLevel', label: 'Min Level', type: 'int', min: 0, max: 3, step: 1, default: 0 },
      { key: 'exponent', label: 'Falloff Exp', type: 'range', min: 0.5, max: 3, step: 0.1, default: 1.5, inspectorOnly: true },
    ],
  },
  tree_roots: {
    type: 'tree_roots',
    label: 'Surface Roots',
    category: 'jForge',
    description: 'Grow flaring buttress and spreading roots from a trunk base, optionally hugging terrain or rocks',
    inputs: [
      { id: 'skeleton', label: 'Skeleton', type: 'skeleton' },
      { id: 'surface', label: 'Surface', type: 'geometry' },
      { id: 'count', label: 'Count', type: 'int', default: 5, min: 0, max: 16, step: 1 },
      { id: 'length', label: 'Length', type: 'float', default: 1.6, min: 0.2, max: 6, step: 0.05 },
      { id: 'thickness', label: 'Thickness', type: 'float', default: 0.55, min: 0.1, max: 1.5, step: 0.02 },
      { id: 'seed', label: 'Seed', type: 'int', default: 1, min: 0, max: 9999, step: 1 },
    ],
    outputs: [
      { id: 'skeleton', label: 'Skeleton', type: 'skeleton' },
      { id: 'curves', label: 'Curves', type: 'geometry' },
    ],
    params: [
      { key: 'arch', label: 'Arch', type: 'range', min: 0, max: 2, step: 0.05, default: 0.45 },
      { key: 'gnarl', label: 'Wiggle', type: 'range', min: 0, max: 1, step: 0.02, default: 0.35 },
      { key: 'bury', label: 'Bury Tips', type: 'range', min: 0, max: 0.6, step: 0.02, default: 0.12, inspectorOnly: true },
      { key: 'subRoots', label: 'Forks / Root', type: 'int', min: 0, max: 3, step: 1, default: 1, inspectorOnly: true },
      { key: 'replace', label: 'Replace Existing', type: 'bool', default: false, inspectorOnly: true },
    ],
  },
  tree_branch_points: {
    type: 'tree_branch_points',
    label: 'Branch Points',
    category: 'jForge',
    description: 'Extract oriented points along branches, tips, joints, or crown for instancing custom leaves, fruit, or moss',
    inputs: [
      { id: 'skeleton', label: 'Skeleton', type: 'skeleton' },
      { id: 'density', label: 'Density', type: 'float', default: 1, min: 0.05, max: 4, step: 0.05 },
      { id: 'offsetAlong', label: 'Along (Tips)', type: 'float', default: 1, min: 0, max: 1, step: 0.02 },
      { id: 'scaleMul', label: 'Scale Mul', type: 'float', default: 1, min: 0.1, max: 5, step: 0.05 },
      { id: 'seed', label: 'Seed', type: 'int', default: 1, min: 0, max: 9999, step: 1 },
    ],
    outputs: [{ id: 'points', label: 'Points', type: 'geometry' }],
    params: [
      {
        key: 'mode',
        label: 'Source',
        type: 'select',
        options: [
          { value: 'tips', label: 'Twig Tips' },
          { value: 'along', label: 'Along Branches' },
          { value: 'joints', label: 'Branch Joints' },
          { value: 'crown', label: 'Crown Cards' },
        ],
        default: 'tips',
      },
      { key: 'minLevel', label: 'Min Level', type: 'int', min: 0, max: 3, step: 1, default: 1 },
      { key: 'maxLevel', label: 'Max Level', type: 'int', min: 0, max: 3, step: 1, default: 3 },
    ],
  },
  tree_graft: {
    type: 'tree_graft',
    label: 'Join Skeletons',
    category: 'jForge',
    description: 'Combine two tree skeletons or graft a Branch Sketch onto a procedural Tree Skeleton',
    inputs: [
      { id: 'skeletonA', label: 'Skeleton A', type: 'skeleton' },
      { id: 'skeletonB', label: 'Skeleton B', type: 'skeleton' },
      { id: 'offset', label: 'B Offset', type: 'vector', default: [0, 0, 0] },
      { id: 'scale', label: 'B Scale', type: 'float', default: 1, min: 0.1, max: 4, step: 0.05 },
      { id: 'rotY', label: 'B Rotate Y', type: 'float', default: 0, min: -180, max: 180, step: 5 },
    ],
    outputs: [
      { id: 'skeleton', label: 'Skeleton', type: 'skeleton' },
      { id: 'curves', label: 'Curves', type: 'geometry' },
    ],
    params: [{ key: 'asBranches', label: 'Bump B Level', type: 'bool', default: false }],
  },
  rock_shape: {
    type: 'rock_shape',
    label: 'Rock Shape',
    category: 'jForge',
    description: 'Generate base faceted or column rock geometry before surface weathering',
    inputs: [
      { id: 'size', label: 'Size', type: 'float', default: 1.6, min: 0.1, max: 8, step: 0.05 },
      { id: 'cracks', label: 'Cracks', type: 'float', default: 0, min: 0, max: 1, step: 0.05 },
      { id: 'strata', label: 'Strata', type: 'float', default: 0, min: 0, max: 1, step: 0.05 },
      { id: 'warp', label: 'Warp', type: 'float', default: 0, min: 0, max: 1, step: 0.05 },
      { id: 'seed', label: 'Seed', type: 'int', default: 1, min: 0, max: 9999, step: 1 },
    ],
    outputs: [{ id: 'geometry', label: 'Rock', type: 'geometry' }],
    params: [
      { key: 'preset', label: 'Preset', type: 'select', options: ROCK_PRESET_OPTS, default: ROCK_PRESET_OPTS[0]?.value || 'Boulder' },
      { key: 'style', label: 'Style', type: 'select', options: STYLE_OPTS, default: 'lowpoly' },
      { key: 'color', label: 'Color', type: 'color', default: '' },
      {
        key: 'kind',
        label: 'Kind',
        type: 'select',
        options: [
          { value: 'faceted', label: 'Faceted' },
          { value: 'columns', label: 'Columns' },
          { value: 'river', label: 'River boulder / stones' },
          { value: 'riverCluster', label: 'River cluster' },
          { value: 'riverLedge', label: 'River ledge' },
        ],
        default: 'faceted',
        inspectorOnly: true,
      },
      { key: 'riverMoss', label: 'Moss (river forms)', type: 'range', min: 0, max: 1, step: 0.05, default: 0.7, inspectorOnly: true },
      { key: 'scaleX', label: 'Scale X', type: 'range', min: 0.2, max: 3, step: 0.05, default: 1, inspectorOnly: true },
      { key: 'scaleY', label: 'Scale Y', type: 'range', min: 0.2, max: 3, step: 0.05, default: 0.75, inspectorOnly: true },
      { key: 'scaleZ', label: 'Scale Z', type: 'range', min: 0.2, max: 3, step: 0.05, default: 0.9, inspectorOnly: true },
      { key: 'planes', label: 'Cut Planes', type: 'int', min: 4, max: 40, step: 1, default: 16, inspectorOnly: true },
      { key: 'depth', label: 'Cut Depth', type: 'range', min: 0, max: 0.5, step: 0.01, default: 0.14, inspectorOnly: true },
      { key: 'chips', label: 'Chips', type: 'int', min: 0, max: 16, step: 1, default: 3, inspectorOnly: true },
      { key: 'bevel', label: 'Bevel', type: 'range', min: 0, max: 0.25, step: 0.01, default: 0.07, inspectorOnly: true },
      { key: 'count', label: 'Pile Count', type: 'int', min: 1, max: 16, step: 1, default: 1, inspectorOnly: true },
      { key: 'pileR', label: 'Pile Radius', type: 'range', min: 0, max: 4, step: 0.05, default: 0.8, inspectorOnly: true },
    ],
  },
  rock_surface: {
    type: 'rock_surface',
    label: 'Rock Surface',
    category: 'jForge',
    description: 'Apply custom PBR material, upward moss blend, and snow cap to rock geometry',
    inputs: [
      { id: 'geometry', label: 'Geometry', type: 'geometry' },
      { id: 'material', label: 'Material', type: 'material' },
      { id: 'moss', label: 'Moss', type: 'float', default: 0.3, min: 0, max: 1, step: 0.05 },
      { id: 'snow', label: 'Snow', type: 'float', default: 0, min: 0, max: 1, step: 0.05 },
      { id: 'edgeWear', label: 'Edge Wear', type: 'float', default: 0, min: 0, max: 1, step: 0.05 },
    ],
    outputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    params: [
      { key: 'mossColor', label: 'Moss Color', type: 'color', default: '#5c7c32' },
      { key: 'mossHeight', label: 'Moss Height', type: 'range', min: 0, max: 1, step: 0.05, default: 0.45 },
      { key: 'topColor', label: 'Top Tint', type: 'color', default: '', inspectorOnly: true },
      { key: 'topAmt', label: 'Top Amount', type: 'range', min: 0, max: 1, step: 0.05, default: 0, inspectorOnly: true },
      { key: 'roughness', label: 'Roughness', type: 'range', min: 0, max: 1, step: 0.02, default: 0.88, inspectorOnly: true },
    ],
  },
  rock_fracture: {
    type: 'rock_fracture',
    label: 'Chisel / Facet Cuts',
    category: 'jForge',
    description: 'Carve planar facet cuts, angular chips, smooth bevels, and flat plateaus into any mesh',
    inputs: [
      { id: 'geometry', label: 'Geometry', type: 'geometry' },
      { id: 'planes', label: 'Cut Planes', type: 'int', default: 14, min: 0, max: 40, step: 1 },
      { id: 'depth', label: 'Cut Depth', type: 'float', default: 0.22, min: 0, max: 0.65, step: 0.01 },
      { id: 'chips', label: 'Chips', type: 'int', default: 4, min: 0, max: 20, step: 1 },
      { id: 'bevel', label: 'Bevel', type: 'float', default: 0.06, min: 0, max: 0.3, step: 0.01 },
      { id: 'seed', label: 'Seed', type: 'int', default: 1, min: 0, max: 9999, step: 1 },
    ],
    outputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    params: [
      { key: 'flatTop', label: 'Flat Top', type: 'range', min: 0, max: 0.6, step: 0.02, default: 0.1 },
      { key: 'flatBottom', label: 'Flat Bottom', type: 'bool', default: true },
    ],
  },
  rock_strata: {
    type: 'rock_strata',
    label: 'Strata / Terraces',
    category: 'jForge',
    description: 'Sculpt sedimentary ledges, overhangs, and tilted canyon rock bands with optional color banding',
    inputs: [
      { id: 'geometry', label: 'Geometry', type: 'geometry' },
      { id: 'layers', label: 'Layers', type: 'float', default: 3.5, min: 0.5, max: 12, step: 0.25 },
      { id: 'strength', label: 'Strength', type: 'float', default: 0.25, min: 0, max: 1, step: 0.02 },
      { id: 'tilt', label: 'Tilt', type: 'float', default: 8, min: -45, max: 45, step: 1 },
      { id: 'sharpness', label: 'Sharpness', type: 'float', default: 0.55, min: 0, max: 1, step: 0.02 },
      { id: 'seed', label: 'Seed', type: 'int', default: 1, min: 0, max: 9999, step: 1 },
    ],
    outputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    params: [
      { key: 'noise', label: 'Wave Noise', type: 'range', min: 0, max: 1.5, step: 0.05, default: 0.35 },
      { key: 'bandColor', label: 'Band Color', type: 'color', default: '#9e6240' },
      { key: 'bandAmt', label: 'Band Blend', type: 'range', min: 0, max: 1, step: 0.02, default: 0.35 },
    ],
  },
  rock_erode: {
    type: 'rock_erode',
    label: 'Cracks & Water Wear',
    category: 'jForge',
    description: 'Carve Voronoi fissures with crevice AO darkening, seam-safe river smoothing, and wet waterline tint',
    inputs: [
      { id: 'geometry', label: 'Geometry', type: 'geometry' },
      { id: 'cracks', label: 'Cracks', type: 'float', default: 0.45, min: 0, max: 1, step: 0.02 },
      { id: 'wear', label: 'Water Wear', type: 'float', default: 0.15, min: 0, max: 1, step: 0.02 },
      { id: 'darken', label: 'Crevice AO', type: 'float', default: 0.65, min: 0, max: 1, step: 0.02 },
      { id: 'wetLevel', label: 'Wet Level Y', type: 'float', default: -10, min: -10, max: 4, step: 0.05 },
      { id: 'seed', label: 'Seed', type: 'int', default: 1, min: 0, max: 9999, step: 1 },
    ],
    outputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    params: [
      { key: 'crackScale', label: 'Crack Scale', type: 'range', min: 0.2, max: 6, step: 0.1, default: 1.8 },
      { key: 'crackWidth', label: 'Crack Width', type: 'range', min: 0.03, max: 0.5, step: 0.01, default: 0.18 },
    ],
  },
  rock_pile: {
    type: 'rock_pile',
    label: 'Boulder Stack / Talus',
    category: 'jForge',
    description: 'Stack and cluster boulders with scree pebbles seated on ground or an optional terrain surface',
    inputs: [
      { id: 'rock', label: 'Rock', type: 'geometry' },
      { id: 'pebble', label: 'Pebble', type: 'geometry' },
      { id: 'surface', label: 'Surface', type: 'geometry' },
      { id: 'count', label: 'Boulders', type: 'int', default: 3, min: 1, max: 16, step: 1 },
      { id: 'radius', label: 'Spread', type: 'float', default: 1.15, min: 0.2, max: 5, step: 0.05 },
      { id: 'stackHeight', label: 'Stack Height', type: 'float', default: 0.35, min: 0, max: 1, step: 0.02 },
      { id: 'pebbles', label: 'Pebbles', type: 'int', default: 12, min: 0, max: 50, step: 1 },
      { id: 'seed', label: 'Seed', type: 'int', default: 1, min: 0, max: 9999, step: 1 },
    ],
    outputs: [
      { id: 'geometry', label: 'Pile', type: 'geometry' },
      { id: 'points', label: 'Points', type: 'geometry' },
    ],
    params: [
      { key: 'scaleFalloff', label: 'Scale Falloff', type: 'range', min: 0, max: 0.75, step: 0.02, default: 0.42 },
      { key: 'embed', label: 'Ground Embed', type: 'range', min: 0, max: 0.5, step: 0.02, default: 0.14, inspectorOnly: true },
      { key: 'realize', label: 'Merge Mesh', type: 'bool', default: true, inspectorOnly: true },
    ],
  },
  branch_sketch: {
    type: 'branch_sketch',
    label: 'Branch Sketch',
    category: 'jForge',
    description: 'Hand-drawn branch skeleton (click Draw Branches to sketch trunk & limbs)',
    inputs: [
      { id: 'seed', label: 'Seed', type: 'int', default: 1, min: 0, max: 9999, step: 1 },
      { id: 'trunkRad', label: 'Trunk Rad', type: 'float', default: 0.18, min: 0.03, max: 1.2, step: 0.01 },
      { id: 'age', label: 'Age', type: 'float', default: 1, min: 0.1, max: 1, step: 0.05 },
    ],
    outputs: [
      { id: 'skeleton', label: 'Skeleton', type: 'skeleton' },
      { id: 'curves', label: 'Curves', type: 'geometry' },
    ],
    params: [
      { key: 'preset', label: 'Preset', type: 'select', options: TREE_PRESET_OPTS, default: TREE_PRESET_OPTS[0]?.value || 'Oak' },
      { key: 'levels', label: 'Levels', type: 'int', min: 1, max: 3, step: 1, default: 2 },
      { key: 'depthSwing', label: 'Depth Swing', type: 'range', min: 0, max: 1.5, step: 0.05, default: 0.5 },
      { key: 'strokesJson', label: 'Strokes', type: 'string', default: '[]', inspectorOnly: true },
    ],
  },
  draw_leaf: {
    type: 'draw_leaf',
    label: 'Draw Leaf',
    category: 'jForge',
    description: 'Hand-drawn leaf or blade texture & alpha-cutout material (click Draw Leaf)',
    inputs: [],
    outputs: [
      { id: 'image', label: 'Image', type: 'image' },
      { id: 'material', label: 'Material', type: 'material' },
    ],
    params: [
      { key: 'alphaCut', label: 'Alpha Cut', type: 'range', min: 0, max: 0.95, step: 0.02, default: 0.45 },
      { key: 'doubleSide', label: 'Double Side', type: 'bool', default: true },
      {
        key: 'filter',
        label: 'Filter',
        type: 'select',
        options: [
          { value: 'linear', label: 'Smooth' },
          { value: 'nearest', label: 'Pixelated' },
        ],
        default: 'linear',
      },
      { key: 'imageDataUrl', label: 'Drawn PNG', type: 'string', default: '', inspectorOnly: true },
    ],
  },
  sprite_atlas: {
    type: 'sprite_atlas',
    label: 'Sprite Atlas',
    category: 'jForge',
    description: 'Turn a wired 2D image or uploaded sprite sheet into an alpha-cutout foliage material',
    inputs: [{ id: 'in', label: 'Image', type: 'image' }],
    outputs: [
      { id: 'image', label: 'Image', type: 'image' },
      { id: 'material', label: 'Material', type: 'material' },
    ],
    params: [
      { key: 'src', label: 'Image File', type: 'image_file', default: '' },
      { key: 'alphaCut', label: 'Alpha Cut', type: 'range', min: 0, max: 0.95, step: 0.02, default: 0.45 },
      { key: 'doubleSide', label: 'Double Side', type: 'bool', default: true },
      {
        key: 'filter',
        label: 'Filter',
        type: 'select',
        options: [
          { value: 'linear', label: 'Smooth' },
          { value: 'nearest', label: 'Pixelated' },
        ],
        default: 'linear',
      },
      {
        key: 'res',
        label: 'Resolution',
        type: 'select',
        options: [
          { value: '128', label: '128 px' },
          { value: '256', label: '256 px' },
          { value: '512', label: '512 px' },
        ],
        default: '256',
      },
    ],
  },
  jforge_asset: {
    type: 'jforge_asset',
    label: 'Library Asset',
    category: 'jForge',
    description: 'Import another saved asset from the current project',
    inputs: [],
    outputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    params: [{ key: 'assetId', label: 'Asset', type: 'asset', default: '' }],
  },
  jforge_texture: {
    type: 'jforge_texture',
    label: 'Texture Maker',
    category: 'jForge',
    description: 'Sample a saved Texture Maker PBR material and height/color fields',
    inputs: [
      { id: 'vector', label: 'UV', type: 'vector', field: true },
      { id: 'scale', label: 'Scale', type: 'float', default: 1, min: 0.1, max: 16, step: 0.1 },
    ],
    outputs: [
      { id: 'material', label: 'Material', type: 'material' },
      { id: 'color', label: 'Color', type: 'color', field: true },
      { id: 'height', label: 'Height', type: 'float', field: true },
    ],
    params: [{ key: 'textureId', label: 'Texture', type: 'texture', default: '' }],
  },
  surface_vines: {
    type: 'surface_vines',
    label: 'Surface Vines',
    category: 'jForge',
    description: 'Grow organic vine or root curves hugging any surface mesh',
    inputs: [
      { id: 'target', label: 'Surface', type: 'geometry' },
      { id: 'count', label: 'Count', type: 'int', default: 7, min: 1, max: 40, step: 1 },
      { id: 'length', label: 'Length', type: 'float', default: 4.5, min: 0.3, max: 20, step: 0.1 },
      { id: 'spiral', label: 'Spiral', type: 'float', default: 0.75, min: 0, max: 3, step: 0.05 },
      { id: 'upward', label: 'Upward', type: 'float', default: 0.9, min: -2, max: 2, step: 0.05 },
      { id: 'noise', label: 'Noise', type: 'float', default: 0.28, min: 0, max: 2, step: 0.02 },
      { id: 'offset', label: 'Offset', type: 'float', default: 0.02, min: 0, max: 0.4, step: 0.005 },
      { id: 'seed', label: 'Seed', type: 'int', default: 1, min: 0, max: 9999, step: 1 },
    ],
    outputs: [{ id: 'curves', label: 'Vines', type: 'geometry' }],
    params: [{ key: 'step', label: 'Step Size', type: 'range', min: 0.05, max: 0.6, step: 0.01, default: 0.14 }],
  },
  material_preview: {
    type: 'material_preview',
    label: 'Material Preview',
    category: 'Texture',
    description: 'Preview any PBR material on a Material Ball, Cube, Tiled Plane, or Cylinder',
    inputs: [{ id: 'material', label: 'Material', type: 'material' }],
    outputs: [{ id: 'geometry', label: 'Preview', type: 'geometry' }],
    params: [
      {
        key: 'shape',
        label: 'Preview Shape',
        type: 'select',
        options: [
          { value: 'sphere', label: 'Material Ball' },
          { value: 'cube', label: 'Cube' },
          { value: 'plane', label: 'Tiled Plane' },
          { value: 'cylinder', label: 'Cylinder' },
        ],
        default: 'sphere',
      },
      { key: 'tiling', label: 'UV Tiling', type: 'range', min: 1, max: 6, step: 1, default: 2 },
      { key: 'size', label: 'Size', type: 'range', min: 0.5, max: 4, step: 0.1, default: 1.8, inspectorOnly: true },
    ],
  },

  /* -------------------------------------------------------------- Scene */
  scene_terrain: {
    type: 'scene_terrain',
    label: 'Terrain',
    category: 'Scene',
    description: 'Generate a procedural FBM heightfield terrain with slope and biome vertex shading',
    inputs: [
      { id: 'size', label: 'Size', type: 'float', default: 24, min: 4, max: 80, step: 2 },
      { id: 'height', label: 'Height', type: 'float', default: 2.5, min: 0, max: 15, step: 0.25 },
      { id: 'rough', label: 'Roughness', type: 'float', default: 0.45, min: 0, max: 1, step: 0.05 },
      { id: 'seed', label: 'Seed', type: 'int', default: 1, min: 0, max: 9999, step: 1 },
      { id: 'material', label: 'Material', type: 'material' },
    ],
    outputs: [{ id: 'geometry', label: 'Terrain', type: 'geometry' }],
    params: [
      { key: 'res', label: 'Resolution', type: 'int', min: 16, max: 96, step: 4, default: 44 },
      { key: 'color', label: 'Primary Color', type: 'color', default: '#4b6333' },
      { key: 'color2', label: 'Secondary Color', type: 'color', default: '#72613b' },
      { key: 'variation', label: 'Variation', type: 'range', min: 0, max: 1, step: 0.05, default: 0.55 },
      { key: 'edgeFalloff', label: 'Edge Falloff', type: 'range', min: 0, max: 0.4, step: 0.02, default: 0.14, inspectorOnly: true },
    ],
  },
  scene_scatter: {
    type: 'scene_scatter',
    label: 'Scatter Layer',
    category: 'Scene',
    description: 'Scatter asset instances across a terrain surface with spacing, slope, height, and clump rules',
    inputs: [
      { id: 'terrain', label: 'Terrain', type: 'geometry' },
      { id: 'asset', label: 'Asset', type: 'geometry' },
      { id: 'density', label: 'Density', type: 'float', default: 1.2, min: 0, max: 30, step: 0.1 },
      { id: 'seed', label: 'Seed', type: 'int', default: 1, min: 0, max: 9999, step: 1 },
      { id: 'selection', label: 'Selection', type: 'bool', field: true },
    ],
    outputs: [
      { id: 'geometry', label: 'Instances', type: 'geometry' },
      { id: 'points', label: 'Points', type: 'geometry' },
    ],
    params: [
      { key: 'enabled', label: 'Enabled', type: 'bool', default: true },
      { key: 'minScale', label: 'Min Scale', type: 'range', min: 0.1, max: 3, step: 0.05, default: 0.8 },
      { key: 'maxScale', label: 'Max Scale', type: 'range', min: 0.1, max: 4, step: 0.05, default: 1.25 },
      { key: 'spacing', label: 'Spacing', type: 'range', min: 0, max: 12, step: 0.1, default: 1.6 },
      { key: 'maxSlope', label: 'Max Slope°', type: 'range', min: 0, max: 85, step: 1, default: 35 },
      { key: 'align', label: 'Normal Align', type: 'range', min: 0, max: 1, step: 0.05, default: 0.2, inspectorOnly: true },
      { key: 'sink', label: 'Ground Sink', type: 'range', min: 0, max: 0.5, step: 0.02, default: 0.05, inspectorOnly: true },
      { key: 'clump', label: 'Clumping', type: 'range', min: 0, max: 1, step: 0.05, default: 0.3, inspectorOnly: true },
      { key: 'clumpScale', label: 'Clump Scale', type: 'range', min: 1, max: 30, step: 0.5, default: 8, inspectorOnly: true },
      { key: 'minHeight', label: 'Min Height', type: 'range', min: -20, max: 20, step: 0.25, default: -10, inspectorOnly: true },
      { key: 'maxHeight', label: 'Max Height', type: 'range', min: -20, max: 30, step: 0.25, default: 20, inspectorOnly: true },
      { key: 'maxCount', label: 'Max Count', type: 'int', min: 1, max: 600, step: 1, default: 60, inspectorOnly: true },
    ],
  },
  scene_mask_paint: {
    type: 'scene_mask_paint',
    label: 'Paint Mask / Path',
    category: 'Scene',
    description: 'Paint density masks, clearings, or winding paths over terrain for Scatter Layer selection',
    inputs: [
      { id: 'size', label: 'Terrain Size', type: 'float', default: 24, min: 4, max: 80, step: 2 },
    ],
    outputs: [
      { id: 'selection', label: 'Selection', type: 'bool', field: true },
      { id: 'density', label: 'Mask', type: 'float', field: true },
    ],
    params: [
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        options: [
          { value: 'exclude', label: 'Clear painted (path)' },
          { value: 'include', label: 'Keep painted' },
        ],
        default: 'exclude',
      },
      { key: 'threshold', label: 'Threshold', type: 'range', min: 0.05, max: 0.95, step: 0.05, default: 0.35 },
      { key: 'maskDataUrl', label: 'Mask Image', type: 'string', default: '', inspectorOnly: true },
    ],
  },
  scene_season: {
    type: 'scene_season',
    label: 'Season / Climate',
    category: 'Scene',
    description: 'Shift foliage colors for autumn/winter and deposit slope-masked snow across scene geometry',
    inputs: [
      { id: 'geometry', label: 'Geometry', type: 'geometry' },
      { id: 'season', label: 'Season', type: 'float', default: 0, min: 0, max: 1, step: 0.05 },
      { id: 'snow', label: 'Snow', type: 'float', default: 0, min: 0, max: 1, step: 0.05 },
    ],
    outputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    params: [
      { key: 'autumnHue', label: 'Autumn Tint', type: 'color', default: '#c86a24', inspectorOnly: true },
      { key: 'snowColor', label: 'Snow Color', type: 'color', default: '#eef4fa', inspectorOnly: true },
      { key: 'snowSlope', label: 'Snow Slope', type: 'range', min: 0.1, max: 0.95, step: 0.05, default: 0.55, inspectorOnly: true },
    ],
  },
  scene_arrange: {
    type: 'scene_arrange',
    label: 'Arrange Group',
    category: 'Scene',
    description: 'Arrange multiple assets in a row, grid, or ring showcase lineup',
    inputs: [
      { id: 'geometry', label: 'Assets', type: 'geometry', multi: true },
      { id: 'spacing', label: 'Spacing', type: 'float', default: 3.2, min: 0.5, max: 12, step: 0.1 },
    ],
    outputs: [{ id: 'geometry', label: 'Group', type: 'geometry' }],
    params: [
      {
        key: 'layout',
        label: 'Layout',
        type: 'select',
        options: [
          { value: 'row', label: 'Row' },
          { value: 'grid', label: 'Grid' },
          { value: 'ring', label: 'Ring' },
        ],
        default: 'row',
      },
      { key: 'seed', label: 'Seed', type: 'int', min: 0, max: 9999, step: 1, default: 1 },
    ],
  },

  /* ---------------------------------------------------------- Primitive */
  mesh_grid: {
    type: 'mesh_grid',
    label: 'Grid',
    category: 'Primitive',
    inputs: [
      { id: 'sizeX', label: 'Size X', type: 'float', default: 4, min: 0.1, max: 40, step: 0.1 },
      { id: 'sizeZ', label: 'Size Z', type: 'float', default: 4, min: 0.1, max: 40, step: 0.1 },
      { id: 'vertsX', label: 'Verts X', type: 'int', default: 32, min: 2, max: 160, step: 1 },
      { id: 'vertsZ', label: 'Verts Z', type: 'int', default: 32, min: 2, max: 160, step: 1 },
    ],
    outputs: [{ id: 'geometry', label: 'Mesh', type: 'geometry' }],
    params: [],
  },
  mesh_cube: {
    type: 'mesh_cube',
    label: 'Cube',
    category: 'Primitive',
    inputs: [
      { id: 'size', label: 'Size', type: 'vector', default: [1, 1, 1] },
      { id: 'segs', label: 'Subdivs', type: 'int', default: 1, min: 1, max: 12, step: 1 },
    ],
    outputs: [{ id: 'geometry', label: 'Mesh', type: 'geometry' }],
    params: [],
  },
  mesh_cylinder: {
    type: 'mesh_cylinder',
    label: 'Cylinder',
    category: 'Primitive',
    inputs: [
      { id: 'radiusTop', label: 'Rad Top', type: 'float', default: 0.4, min: 0, max: 5, step: 0.02 },
      { id: 'radiusBottom', label: 'Rad Bot', type: 'float', default: 0.5, min: 0, max: 5, step: 0.02 },
      { id: 'height', label: 'Height', type: 'float', default: 1.4, min: 0.05, max: 12, step: 0.05 },
      { id: 'sides', label: 'Sides', type: 'int', default: 12, min: 3, max: 48, step: 1 },
    ],
    outputs: [{ id: 'geometry', label: 'Mesh', type: 'geometry' }],
    params: [{ key: 'heightSegs', label: 'Height Segs', type: 'int', min: 1, max: 24, step: 1, default: 1 }],
  },
  mesh_cone: {
    type: 'mesh_cone',
    label: 'Cone',
    category: 'Primitive',
    inputs: [
      { id: 'radius', label: 'Radius', type: 'float', default: 0.35, min: 0.02, max: 5, step: 0.02 },
      { id: 'height', label: 'Height', type: 'float', default: 1.2, min: 0.05, max: 10, step: 0.05 },
      { id: 'sides', label: 'Sides', type: 'int', default: 6, min: 3, max: 48, step: 1 },
    ],
    outputs: [{ id: 'geometry', label: 'Mesh', type: 'geometry' }],
    params: [],
  },
  mesh_icosphere: {
    type: 'mesh_icosphere',
    label: 'Ico Sphere',
    category: 'Primitive',
    inputs: [
      { id: 'radius', label: 'Radius', type: 'float', default: 0.75, min: 0.02, max: 8, step: 0.02 },
      { id: 'subdivisions', label: 'Subdivs', type: 'int', default: 2, min: 0, max: 4, step: 1 },
    ],
    outputs: [{ id: 'geometry', label: 'Mesh', type: 'geometry' }],
    params: [],
  },
  curve_line: {
    type: 'curve_line',
    label: 'Curve Line',
    category: 'Primitive',
    inputs: [
      { id: 'start', label: 'Start', type: 'vector', default: [0, 0, 0] },
      { id: 'end', label: 'End', type: 'vector', default: [0, 2, 0] },
      { id: 'count', label: 'Points', type: 'int', default: 12, min: 2, max: 256, step: 1 },
    ],
    outputs: [{ id: 'geometry', label: 'Curve', type: 'geometry' }],
    params: [],
  },
  curve_bezier: {
    type: 'curve_bezier',
    label: 'Quadratic/Bezier',
    category: 'Primitive',
    inputs: [
      { id: 'p0', label: 'Start', type: 'vector', default: [-1.4, 0.25, 0] },
      { id: 'p1', label: 'Ctrl 1', type: 'vector', default: [-0.5, 0.45, 0.35] },
      { id: 'p2', label: 'Ctrl 2', type: 'vector', default: [0.5, 0.25, -0.3] },
      { id: 'p3', label: 'End', type: 'vector', default: [1.5, 0.18, 0.15] },
      { id: 'resolution', label: 'Resolution', type: 'int', default: 24, min: 4, max: 128, step: 1 },
    ],
    outputs: [{ id: 'geometry', label: 'Curve', type: 'geometry' }],
    params: [],
  },
  curve_circle: {
    type: 'curve_circle',
    label: 'Curve Circle',
    category: 'Primitive',
    inputs: [
      { id: 'radius', label: 'Radius', type: 'float', default: 0.6, min: 0.02, max: 10, step: 0.02 },
      { id: 'resolution', label: 'Resolution', type: 'int', default: 16, min: 3, max: 128, step: 1 },
    ],
    outputs: [{ id: 'geometry', label: 'Curve', type: 'geometry' }],
    params: [],
  },
  curve_spiral: {
    type: 'curve_spiral',
    label: 'Curve Spiral',
    category: 'Primitive',
    inputs: [
      { id: 'rotations', label: 'Turns', type: 'float', default: 2, min: 0.25, max: 12, step: 0.25 },
      { id: 'radiusStart', label: 'Start Rad', type: 'float', default: 0.6, min: 0.01, max: 8, step: 0.02 },
      { id: 'radiusEnd', label: 'End Rad', type: 'float', default: 0.15, min: 0.01, max: 8, step: 0.02 },
      { id: 'height', label: 'Height', type: 'float', default: 2, min: 0, max: 12, step: 0.1 },
      { id: 'resolution', label: 'Resolution', type: 'int', default: 48, min: 8, max: 256, step: 1 },
    ],
    outputs: [{ id: 'geometry', label: 'Curve', type: 'geometry' }],
    params: [],
  },
  mesh_uv_sphere: {
    type: 'mesh_uv_sphere',
    label: 'UV Sphere',
    category: 'Primitive',
    inputs: [
      { id: 'radius', label: 'Radius', type: 'float', default: 0.75, min: 0.02, max: 8, step: 0.02 },
      { id: 'segs', label: 'Segments', type: 'int', default: 24, min: 4, max: 64, step: 1 },
      { id: 'rings', label: 'Rings', type: 'int', default: 16, min: 3, max: 48, step: 1 },
    ],
    outputs: [{ id: 'geometry', label: 'Mesh', type: 'geometry' }],
    params: [],
  },
  mesh_torus: {
    type: 'mesh_torus',
    label: 'Torus',
    category: 'Primitive',
    inputs: [
      { id: 'majorRadius', label: 'Major Rad', type: 'float', default: 0.85, min: 0.05, max: 8, step: 0.05 },
      { id: 'minorRadius', label: 'Minor Rad', type: 'float', default: 0.25, min: 0.01, max: 3, step: 0.02 },
      { id: 'majorSegs', label: 'Major Segs', type: 'int', default: 24, min: 6, max: 64, step: 1 },
      { id: 'minorSegs', label: 'Minor Segs', type: 'int', default: 12, min: 4, max: 48, step: 1 },
    ],
    outputs: [{ id: 'geometry', label: 'Mesh', type: 'geometry' }],
    params: [],
  },
  curve_star: {
    type: 'curve_star',
    label: 'Curve Star',
    category: 'Primitive',
    inputs: [
      { id: 'points', label: 'Points', type: 'int', default: 6, min: 3, max: 24, step: 1 },
      { id: 'outerRadius', label: 'Outer Rad', type: 'float', default: 0.35, min: 0.02, max: 4, step: 0.02 },
      { id: 'innerRadius', label: 'Inner Rad', type: 'float', default: 0.22, min: 0.01, max: 4, step: 0.02 },
      { id: 'twist', label: 'Twist °', type: 'float', default: 0, min: -180, max: 180, step: 5 },
    ],
    outputs: [{ id: 'geometry', label: 'Curve', type: 'geometry' }],
    params: [],
  },
  curve_arc: {
    type: 'curve_arc',
    label: 'Curve Arc',
    category: 'Primitive',
    inputs: [
      { id: 'radius', label: 'Radius', type: 'float', default: 2.0, min: 0.1, max: 12, step: 0.05 },
      { id: 'startDeg', label: 'Start °', type: 'float', default: 0, min: -360, max: 360, step: 5 },
      { id: 'sweepDeg', label: 'Sweep °', type: 'float', default: 180, min: 10, max: 360, step: 5 },
      { id: 'resolution', label: 'Resolution', type: 'int', default: 24, min: 4, max: 128, step: 1 },
    ],
    outputs: [{ id: 'geometry', label: 'Curve', type: 'geometry' }],
    params: [],
  },
  points_grid: {
    type: 'points_grid',
    label: 'Points Grid',
    category: 'Primitive',
    inputs: [
      { id: 'countX', label: 'Count X', type: 'int', default: 4, min: 1, max: 24, step: 1 },
      { id: 'countY', label: 'Count Y', type: 'int', default: 1, min: 1, max: 24, step: 1 },
      { id: 'countZ', label: 'Count Z', type: 'int', default: 4, min: 1, max: 24, step: 1 },
      { id: 'sizeX', label: 'Size X', type: 'float', default: 4, min: 0.1, max: 24, step: 0.1 },
      { id: 'sizeY', label: 'Size Y', type: 'float', default: 2, min: 0.1, max: 24, step: 0.1 },
      { id: 'sizeZ', label: 'Size Z', type: 'float', default: 4, min: 0.1, max: 24, step: 0.1 },
    ],
    outputs: [{ id: 'points', label: 'Points', type: 'geometry' }],
    params: [],
  },

  /* ----------------------------------------------------------- Geometry */
  join_geometry: {
    type: 'join_geometry',
    label: 'Join Geometry',
    category: 'Geometry',
    inputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry', multi: true }],
    outputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    params: [],
  },
  transform_geometry: {
    type: 'transform_geometry',
    label: 'Transform Geometry',
    category: 'Geometry',
    inputs: [
      { id: 'geometry', label: 'Geometry', type: 'geometry' },
      { id: 'translation', label: 'Translation', type: 'vector', default: [0, 0, 0] },
      { id: 'rotation', label: 'Rotation °', type: 'vector', default: [0, 0, 0] },
      { id: 'scale', label: 'Scale', type: 'vector', default: [1, 1, 1] },
    ],
    outputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    params: [],
  },
  set_position: {
    type: 'set_position',
    label: 'Set Position',
    category: 'Geometry',
    inputs: [
      { id: 'geometry', label: 'Geometry', type: 'geometry' },
      { id: 'selection', label: 'Selection', type: 'bool', field: true, default: true },
      { id: 'position', label: 'Position', type: 'vector', field: true },
      { id: 'offset', label: 'Offset', type: 'vector', field: true, default: [0, 0, 0] },
    ],
    outputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    params: [],
  },
  subdivide_mesh: {
    type: 'subdivide_mesh',
    label: 'Subdivide Mesh',
    category: 'Geometry',
    inputs: [
      { id: 'geometry', label: 'Mesh', type: 'geometry' },
      { id: 'level', label: 'Level', type: 'int', default: 1, min: 0, max: 3, step: 1 },
    ],
    outputs: [{ id: 'geometry', label: 'Mesh', type: 'geometry' }],
    params: [],
  },
  extrude_mesh: {
    type: 'extrude_mesh',
    label: 'Extrude Mesh',
    category: 'Geometry',
    inputs: [
      { id: 'geometry', label: 'Mesh', type: 'geometry' },
      { id: 'selection', label: 'Selection', type: 'bool', field: true, default: true },
      { id: 'offset', label: 'Offset', type: 'vector', field: true },
      { id: 'offsetScale', label: 'Scale', type: 'float', default: 0.2, min: -2, max: 2, step: 0.02 },
    ],
    outputs: [{ id: 'geometry', label: 'Mesh', type: 'geometry' }],
    params: [{ key: 'individual', label: 'Individual', type: 'bool', default: true }],
  },
  delete_geometry: {
    type: 'delete_geometry',
    label: 'Delete Geometry',
    category: 'Geometry',
    inputs: [
      { id: 'geometry', label: 'Geometry', type: 'geometry' },
      { id: 'selection', label: 'Selection', type: 'bool', field: true, default: false },
    ],
    outputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    params: [
      {
        key: 'domain',
        label: 'Domain',
        type: 'select',
        options: [
          { value: 'face', label: 'Face' },
          { value: 'point', label: 'Point' },
          { value: 'instance', label: 'Instance' },
        ],
        default: 'face',
      },
    ],
  },
  set_shade_smooth: {
    type: 'set_shade_smooth',
    label: 'Set Shade Smooth',
    category: 'Geometry',
    inputs: [
      { id: 'geometry', label: 'Geometry', type: 'geometry' },
      { id: 'smooth', label: 'Smooth', type: 'bool', default: true },
    ],
    outputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    params: [],
  },
  set_material: {
    type: 'set_material',
    label: 'Set Material',
    category: 'Geometry',
    inputs: [
      { id: 'geometry', label: 'Geometry', type: 'geometry' },
      { id: 'selection', label: 'Selection', type: 'bool', field: true, default: true },
      { id: 'material', label: 'Material', type: 'material' },
    ],
    outputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    params: [],
  },
  merge_by_distance: {
    type: 'merge_by_distance',
    label: 'Merge by Distance',
    category: 'Geometry',
    inputs: [
      { id: 'geometry', label: 'Geometry', type: 'geometry' },
      { id: 'distance', label: 'Distance', type: 'float', default: 0.005, min: 0.0001, max: 0.5, step: 0.001 },
    ],
    outputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    params: [],
  },
  bounding_box: {
    type: 'bounding_box',
    label: 'Bounding Box',
    category: 'Geometry',
    inputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    outputs: [
      { id: 'geometry', label: 'Box', type: 'geometry' },
      { id: 'min', label: 'Min', type: 'vector' },
      { id: 'max', label: 'Max', type: 'vector' },
    ],
    params: [],
  },
  set_wind: {
    type: 'set_wind',
    label: 'Set Wind Attribute',
    category: 'Geometry',
    description: 'Write wind_weight / wind_flutter attributes for GLB and Godot export',
    inputs: [
      { id: 'geometry', label: 'Geometry', type: 'geometry' },
      { id: 'weight', label: 'Weight', type: 'float', field: true, default: 0.5, min: 0, max: 1, step: 0.05 },
      { id: 'flutter', label: 'Flutter', type: 'float', field: true, default: 0.3, min: 0, max: 1, step: 0.05 },
    ],
    outputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    params: [],
  },
  geometry_proximity: {
    type: 'geometry_proximity',
    label: 'Geometry Proximity',
    category: 'Geometry',
    description: 'Distance & nearest position to a target mesh or point cloud',
    inputs: [
      { id: 'target', label: 'Target', type: 'geometry' },
      { id: 'sourcePosition', label: 'Source Pos', type: 'vector', field: true },
    ],
    outputs: [
      { id: 'position', label: 'Position', type: 'vector', field: true },
      { id: 'distance', label: 'Distance', type: 'float', field: true },
    ],
    params: [
      {
        key: 'element',
        label: 'Target Elem',
        type: 'select',
        options: [
          { value: 'faces', label: 'Faces' },
          { value: 'points', label: 'Points' },
        ],
        default: 'faces',
      },
    ],
  },
  raycast: {
    type: 'raycast',
    label: 'Raycast',
    category: 'Geometry',
    description: 'Cast rays against a target mesh using Möller-Trumbore intersection',
    inputs: [
      { id: 'target', label: 'Target Geo', type: 'geometry' },
      { id: 'sourcePosition', label: 'Origin', type: 'vector', field: true },
      { id: 'rayDirection', label: 'Direction', type: 'vector', field: true, default: [0, -1, 0] },
      { id: 'rayLength', label: 'Ray Len', type: 'float', default: 10, min: 0.1, max: 100, step: 0.5 },
    ],
    outputs: [
      { id: 'isHit', label: 'Is Hit', type: 'bool', field: true },
      { id: 'hitPosition', label: 'Hit Pos', type: 'vector', field: true },
      { id: 'hitNormal', label: 'Hit Normal', type: 'vector', field: true },
      { id: 'hitDistance', label: 'Hit Dist', type: 'float', field: true },
    ],
    params: [],
  },
  sample_nearest_surface: {
    type: 'sample_nearest_surface',
    label: 'Sample Nearest Surface',
    category: 'Geometry',
    description: 'Interpolate nearest triangle position, normal, and named attribute',
    inputs: [
      { id: 'mesh', label: 'Mesh', type: 'geometry' },
      { id: 'samplePosition', label: 'Sample Pos', type: 'vector', field: true },
    ],
    outputs: [
      { id: 'position', label: 'Position', type: 'vector', field: true },
      { id: 'normal', label: 'Normal', type: 'vector', field: true },
      { id: 'value', label: 'Value', type: 'float', field: true },
    ],
    params: [{ key: 'attrName', label: 'Attribute', type: 'string', default: '' }],
  },
  mesh_boolean: {
    type: 'mesh_boolean',
    label: 'SDF Boolean',
    category: 'Geometry',
    description: 'Smooth CSG union, difference, or intersect using Naive Surface Nets',
    inputs: [
      { id: 'meshA', label: 'Mesh A', type: 'geometry' },
      { id: 'meshB', label: 'Mesh B', type: 'geometry' },
    ],
    outputs: [{ id: 'geometry', label: 'Mesh', type: 'geometry' }],
    params: [
      {
        key: 'op',
        label: 'Operation',
        type: 'select',
        options: [
          { value: 'union', label: 'Union' },
          { value: 'difference', label: 'Difference' },
          { value: 'intersect', label: 'Intersect' },
        ],
        default: 'union',
      },
      { key: 'resolution', label: 'Resolution', type: 'int', min: 12, max: 52, step: 2, default: 26 },
      { key: 'smoothK', label: 'Smooth Blend', type: 'range', min: 0, max: 0.6, step: 0.02, default: 0.08 },
      { key: 'smoothPasses', label: 'Relax Passes', type: 'int', min: 0, max: 6, step: 1, default: 1 },
    ],
  },
  voxel_remesh: {
    type: 'voxel_remesh',
    label: 'Voxel Remesh',
    category: 'Geometry',
    description: 'Remesh meshes, curves, and points into a unified organic surface',
    inputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    outputs: [{ id: 'geometry', label: 'Mesh', type: 'geometry' }],
    params: [
      { key: 'resolution', label: 'Resolution', type: 'int', min: 12, max: 52, step: 2, default: 26 },
      { key: 'pointRadius', label: 'Radius Scale', type: 'range', min: 0.25, max: 4, step: 0.05, default: 1.4 },
      { key: 'smoothPasses', label: 'Relax Passes', type: 'int', min: 0, max: 6, step: 1, default: 2 },
      { key: 'flatShading', label: 'Flat Shaded', type: 'bool', default: false },
    ],
  },
  simple_deform: {
    type: 'simple_deform',
    label: 'Simple Deform',
    category: 'Geometry',
    inputs: [
      { id: 'geometry', label: 'Geometry', type: 'geometry' },
      { id: 'factor', label: 'Factor', type: 'float', default: 1.2, min: -6.28, max: 6.28, step: 0.05 },
    ],
    outputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    params: [
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        options: [
          { value: 'twist', label: 'Twist (rad)' },
          { value: 'bend', label: 'Bend (rad)' },
          { value: 'taper', label: 'Taper' },
          { value: 'stretch', label: 'Stretch' },
        ],
        default: 'twist',
      },
      {
        key: 'axis',
        label: 'Axis',
        type: 'select',
        options: [
          { value: 'Y', label: 'Y' },
          { value: 'X', label: 'X' },
          { value: 'Z', label: 'Z' },
        ],
        default: 'Y',
      },
    ],
  },
  solidify_mesh: {
    type: 'solidify_mesh',
    label: 'Solidify Mesh',
    category: 'Geometry',
    inputs: [
      { id: 'geometry', label: 'Mesh', type: 'geometry' },
      { id: 'thickness', label: 'Thickness', type: 'float', default: 0.08, min: -1, max: 1, step: 0.01 },
      { id: 'offset', label: 'Offset', type: 'float', default: -1, min: -1, max: 1, step: 0.1 },
    ],
    outputs: [{ id: 'geometry', label: 'Mesh', type: 'geometry' }],
    params: [],
  },
  scale_elements: {
    type: 'scale_elements',
    label: 'Scale Elements',
    category: 'Geometry',
    inputs: [
      { id: 'geometry', label: 'Mesh', type: 'geometry' },
      { id: 'selection', label: 'Selection', type: 'bool', field: true, default: true },
      { id: 'scale', label: 'Scale', type: 'float', field: true, default: 0.85, min: 0.05, max: 2.5, step: 0.02 },
    ],
    outputs: [{ id: 'geometry', label: 'Mesh', type: 'geometry' }],
    params: [],
  },
  flip_faces: {
    type: 'flip_faces',
    label: 'Flip Faces',
    category: 'Geometry',
    inputs: [{ id: 'geometry', label: 'Mesh', type: 'geometry' }],
    outputs: [{ id: 'geometry', label: 'Mesh', type: 'geometry' }],
    params: [],
  },
  convex_hull: {
    type: 'convex_hull',
    label: 'Convex Hull',
    category: 'Geometry',
    inputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    outputs: [{ id: 'geometry', label: 'Hull', type: 'geometry' }],
    params: [],
  },
  set_vertex_color: {
    type: 'set_vertex_color',
    label: 'Set Vertex Color',
    category: 'Geometry',
    description: 'Write linear vertex colors from any color field (e.g. Color Ramp)',
    inputs: [
      { id: 'geometry', label: 'Mesh', type: 'geometry' },
      { id: 'selection', label: 'Selection', type: 'bool', field: true, default: true },
      { id: 'color', label: 'Color', type: 'color', field: true, default: '#6da84b' },
      { id: 'factor', label: 'Factor', type: 'float', field: true, default: 1, min: 0, max: 1, step: 0.02 },
    ],
    outputs: [{ id: 'geometry', label: 'Mesh', type: 'geometry' }],
    params: [
      {
        key: 'blendMode',
        label: 'Blend',
        type: 'select',
        options: [
          { value: 'replace', label: 'Replace' },
          { value: 'mix', label: 'Mix' },
          { value: 'multiply', label: 'Multiply' },
          { value: 'add', label: 'Add' },
        ],
        default: 'replace',
      },
    ],
  },
  uv_project: {
    type: 'uv_project',
    label: 'UV Project',
    category: 'Geometry',
    inputs: [
      { id: 'geometry', label: 'Mesh', type: 'geometry' },
      { id: 'scale', label: 'Scale', type: 'float', default: 1, min: 0.05, max: 16, step: 0.05 },
    ],
    outputs: [{ id: 'geometry', label: 'Mesh', type: 'geometry' }],
    params: [
      {
        key: 'projection',
        label: 'Mode',
        type: 'select',
        options: [
          { value: 'box', label: 'Box (Triplanar)' },
          { value: 'planar_y', label: 'Planar Y' },
          { value: 'planar_z', label: 'Planar Z' },
          { value: 'cylindrical', label: 'Cylindrical' },
          { value: 'spherical', label: 'Spherical' },
        ],
        default: 'box',
      },
      { key: 'offsetU', label: 'Offset U', type: 'range', min: -5, max: 5, step: 0.05, default: 0 },
      { key: 'offsetV', label: 'Offset V', type: 'range', min: -5, max: 5, step: 0.05, default: 0 },
    ],
  },
  repeat_group: {
    type: 'repeat_group',
    label: 'Repeat Group',
    category: 'Geometry',
    description: 'Run a saved Node Group repeatedly, feeding each output into the next iteration',
    inputs: [
      { id: 'geometry', label: 'Geometry', type: 'geometry' },
      { id: 'iterations', label: 'Iterations', type: 'int', default: 3, min: 1, max: 16, step: 1 },
    ],
    outputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    params: [
      { key: 'groupId', label: 'Node Group', type: 'group_select', default: '' },
      { key: 'keepAll', label: 'Join All Steps', type: 'bool', default: false },
    ],
  },

  /* -------------------------------------------------------------- Curve */
  resample_curve: {
    type: 'resample_curve',
    label: 'Resample Curve',
    category: 'Curve',
    inputs: [
      { id: 'curve', label: 'Curve', type: 'geometry' },
      { id: 'count', label: 'Count', type: 'int', default: 20, min: 2, max: 256, step: 1 },
      { id: 'length', label: 'Length', type: 'float', default: 0.25, min: 0.02, max: 4, step: 0.02 },
    ],
    outputs: [{ id: 'curve', label: 'Curve', type: 'geometry' }],
    params: [
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        options: [
          { value: 'count', label: 'Count' },
          { value: 'length', label: 'Length' },
        ],
        default: 'count',
      },
    ],
  },
  set_curve_radius: {
    type: 'set_curve_radius',
    label: 'Set Curve Radius',
    category: 'Curve',
    inputs: [
      { id: 'curve', label: 'Curve', type: 'geometry' },
      { id: 'selection', label: 'Selection', type: 'bool', field: true, default: true },
      { id: 'radius', label: 'Radius', type: 'float', field: true, default: 0.2, min: 0.005, max: 3, step: 0.01 },
    ],
    outputs: [{ id: 'curve', label: 'Curve', type: 'geometry' }],
    params: [],
  },
  set_curve_tilt: {
    type: 'set_curve_tilt',
    label: 'Set Curve Tilt',
    category: 'Curve',
    inputs: [
      { id: 'curve', label: 'Curve', type: 'geometry' },
      { id: 'selection', label: 'Selection', type: 'bool', field: true, default: true },
      { id: 'tilt', label: 'Tilt (rad)', type: 'float', field: true, default: 0, min: -6.28, max: 6.28, step: 0.05 },
    ],
    outputs: [{ id: 'curve', label: 'Curve', type: 'geometry' }],
    params: [],
  },
  curve_to_mesh: {
    type: 'curve_to_mesh',
    label: 'Curve to Mesh',
    category: 'Curve',
    inputs: [
      { id: 'curve', label: 'Curve', type: 'geometry' },
      { id: 'profile', label: 'Profile Curve', type: 'geometry' },
      { id: 'radius', label: 'Base Rad', type: 'float', default: 0.1, min: 0.005, max: 2, step: 0.005 },
      { id: 'sides', label: 'Sides', type: 'int', default: 8, min: 3, max: 32, step: 1 },
    ],
    outputs: [{ id: 'geometry', label: 'Mesh', type: 'geometry' }],
    params: [{ key: 'fillCaps', label: 'Fill Caps', type: 'bool', default: true }],
  },
  curve_to_points: {
    type: 'curve_to_points',
    label: 'Curve to Points',
    category: 'Curve',
    inputs: [
      { id: 'curve', label: 'Curve', type: 'geometry' },
      { id: 'count', label: 'Count', type: 'int', default: 16, min: 2, max: 256, step: 1 },
      { id: 'length', label: 'Length', type: 'float', default: 0.3, min: 0.02, max: 4, step: 0.02 },
    ],
    outputs: [{ id: 'points', label: 'Points', type: 'geometry' }],
    params: [
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        options: [
          { value: 'evaluated', label: 'Evaluated' },
          { value: 'count', label: 'Count' },
          { value: 'length', label: 'Length' },
        ],
        default: 'count',
      },
    ],
  },
  trim_curve: {
    type: 'trim_curve',
    label: 'Trim Curve',
    category: 'Curve',
    description: 'Trim spline segments by normalized start/end arc length factor',
    inputs: [
      { id: 'curve', label: 'Curve', type: 'geometry' },
      { id: 'start', label: 'Start', type: 'float', default: 0, min: 0, max: 1, step: 0.02 },
      { id: 'end', label: 'End', type: 'float', default: 0.75, min: 0, max: 1, step: 0.02 },
    ],
    outputs: [{ id: 'curve', label: 'Curve', type: 'geometry' }],
    params: [],
  },
  smooth_curve: {
    type: 'smooth_curve',
    label: 'Smooth Curve',
    category: 'Curve',
    description: 'Subdivide and smooth spline paths using Chaikin corner cutting',
    inputs: [
      { id: 'curve', label: 'Curve', type: 'geometry' },
      { id: 'iterations', label: 'Iterations', type: 'int', default: 2, min: 1, max: 5, step: 1 },
    ],
    outputs: [{ id: 'curve', label: 'Curve', type: 'geometry' }],
    params: [],
  },

  /* ---------------------------------------------------------- Instances */
  distribute_points: {
    type: 'distribute_points',
    label: 'Distribute Points on Faces',
    category: 'Instances',
    inputs: [
      { id: 'mesh', label: 'Mesh', type: 'geometry' },
      { id: 'selection', label: 'Selection', type: 'bool', field: true, default: true },
      { id: 'density', label: 'Density', type: 'float', default: 14, min: 0, max: 200, step: 0.5 },
      { id: 'densityFactor', label: 'Density Mask', type: 'float', field: true, default: 1, min: 0, max: 1, step: 0.05 },
      { id: 'distanceMin', label: 'Dist Min', type: 'float', default: 0.28, min: 0.02, max: 4, step: 0.02 },
      { id: 'seed', label: 'Seed', type: 'int', default: 1, min: 0, max: 9999, step: 1 },
    ],
    outputs: [{ id: 'points', label: 'Points', type: 'geometry' }],
    params: [
      {
        key: 'mode',
        label: 'Method',
        type: 'select',
        options: [
          { value: 'random', label: 'Random' },
          { value: 'poisson', label: 'Poisson Disk' },
        ],
        default: 'random',
      },
    ],
  },
  mesh_to_points: {
    type: 'mesh_to_points',
    label: 'Mesh to Points',
    category: 'Instances',
    inputs: [
      { id: 'mesh', label: 'Mesh', type: 'geometry' },
      { id: 'selection', label: 'Selection', type: 'bool', field: true, default: true },
    ],
    outputs: [{ id: 'points', label: 'Points', type: 'geometry' }],
    params: [
      {
        key: 'mode',
        label: 'From',
        type: 'select',
        options: [
          { value: 'vertices', label: 'Vertices' },
          { value: 'faces', label: 'Faces' },
        ],
        default: 'vertices',
      },
    ],
  },
  instance_on_points: {
    type: 'instance_on_points',
    label: 'Instance on Points',
    category: 'Instances',
    inputs: [
      { id: 'points', label: 'Points', type: 'geometry' },
      { id: 'instance', label: 'Instance', type: 'geometry' },
      { id: 'selection', label: 'Selection', type: 'bool', field: true, default: true },
      { id: 'rotation', label: 'Rotation', type: 'vector', field: true },
      { id: 'scale', label: 'Scale', type: 'vector', field: true, default: [1, 1, 1] },
    ],
    outputs: [{ id: 'instances', label: 'Instances', type: 'geometry' }],
    params: [
      { key: 'alignToNormal', label: 'Align Normal', type: 'bool', default: true },
      { key: 'pickRandom', label: 'Pick Random Part', type: 'bool', default: false },
      { key: 'scaleJitter', label: 'Scale Jitter', type: 'range', min: 0, max: 0.9, step: 0.05, default: 0.25 },
      { key: 'yawJitter', label: 'Yaw Jitter °', type: 'range', min: 0, max: 180, step: 5, default: 180 },
    ],
  },
  transform_instances: {
    type: 'transform_instances',
    label: 'Transform Instances',
    category: 'Instances',
    inputs: [
      { id: 'instances', label: 'Instances', type: 'geometry' },
      { id: 'selection', label: 'Selection', type: 'bool', field: true, default: true },
      { id: 'vector', label: 'Value', type: 'vector', field: true, default: [0, 0, 0] },
    ],
    outputs: [{ id: 'instances', label: 'Instances', type: 'geometry' }],
    params: [
      {
        key: 'mode',
        label: 'Operation',
        type: 'select',
        options: [
          { value: 'translate', label: 'Translate' },
          { value: 'rotate', label: 'Rotate °' },
          { value: 'scale', label: 'Scale' },
        ],
        default: 'rotate',
      },
      { key: 'localSpace', label: 'Local Space', type: 'bool', default: true },
    ],
  },
  realize_instances: {
    type: 'realize_instances',
    label: 'Realize Instances',
    category: 'Instances',
    inputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    outputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    params: [],
  },
  array_duplicate: {
    type: 'array_duplicate',
    label: 'Array Duplicate',
    category: 'Instances',
    description: 'Duplicate geometry in a linear or radial array of instances',
    inputs: [
      { id: 'geometry', label: 'Geometry', type: 'geometry' },
      { id: 'count', label: 'Count', type: 'int', default: 5, min: 1, max: 256, step: 1 },
      { id: 'offset', label: 'Offset', type: 'vector', default: [1.5, 0, 0] },
      { id: 'rotDeg', label: 'Rotate °', type: 'vector', default: [0, 0, 0] },
      { id: 'scale', label: 'Scale Step', type: 'float', default: 1.0, min: 0.1, max: 2.0, step: 0.02 },
      { id: 'radius', label: 'Radius', type: 'float', default: 2.0, min: 0, max: 20, step: 0.1 },
    ],
    outputs: [{ id: 'instances', label: 'Instances', type: 'geometry' }],
    params: [
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        options: [
          { value: 'linear', label: 'Linear' },
          { value: 'radial', label: 'Radial' },
        ],
        default: 'linear',
      },
      {
        key: 'axis',
        label: 'Radial Axis',
        type: 'select',
        options: [
          { value: 'Y', label: 'Y' },
          { value: 'X', label: 'X' },
          { value: 'Z', label: 'Z' },
        ],
        default: 'Y',
      },
    ],
  },

  /* -------------------------------------------------------------- Field */
  input_position: {
    type: 'input_position',
    label: 'Position',
    category: 'Field',
    inputs: [],
    outputs: [{ id: 'position', label: 'Position', type: 'vector', field: true }],
    params: [],
  },
  input_normal: {
    type: 'input_normal',
    label: 'Normal',
    category: 'Field',
    inputs: [],
    outputs: [{ id: 'normal', label: 'Normal', type: 'vector', field: true }],
    params: [],
  },
  input_index: {
    type: 'input_index',
    label: 'Index',
    category: 'Field',
    inputs: [],
    outputs: [{ id: 'index', label: 'Index', type: 'int', field: true }],
    params: [],
  },
  spline_parameter: {
    type: 'spline_parameter',
    label: 'Spline Parameter',
    category: 'Field',
    inputs: [],
    outputs: [
      { id: 'factor', label: 'Factor', type: 'float', field: true },
      { id: 'length', label: 'Length', type: 'float', field: true },
      { id: 'index', label: 'Spline Idx', type: 'int', field: true },
    ],
    params: [],
  },
  noise_3d: {
    type: 'noise_3d',
    label: 'Noise Texture (3D)',
    category: 'Field',
    inputs: [
      { id: 'vector', label: 'Vector', type: 'vector', field: true },
      { id: 'scale', label: 'Scale', type: 'float', field: true, default: 2.0, min: 0.05, max: 32, step: 0.05 },
      { id: 'detail', label: 'Detail', type: 'int', default: 3, min: 1, max: 8, step: 1 },
      { id: 'roughness', label: 'Roughness', type: 'float', default: 0.5, min: 0, max: 1, step: 0.05 },
    ],
    outputs: [
      { id: 'fac', label: 'Fac', type: 'float', field: true },
      { id: 'color', label: 'Color', type: 'color', field: true },
    ],
    params: [
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        options: [
          { value: 'fbm', label: 'FBM' },
          { value: 'ridged', label: 'Ridged' },
          { value: 'billow', label: 'Billow' },
        ],
        default: 'fbm',
      },
      { key: 'seed', label: 'Seed', type: 'int', min: 0, max: 9999, step: 1, default: 0 },
    ],
  },
  voronoi_3d: {
    type: 'voronoi_3d',
    label: 'Voronoi Texture (3D)',
    category: 'Field',
    inputs: [
      { id: 'vector', label: 'Vector', type: 'vector', field: true },
      { id: 'scale', label: 'Scale', type: 'float', field: true, default: 4, min: 0.1, max: 32, step: 0.1 },
      { id: 'randomness', label: 'Randomness', type: 'float', default: 1, min: 0, max: 1, step: 0.05 },
    ],
    outputs: [
      { id: 'distance', label: 'Distance', type: 'float', field: true },
      { id: 'edge', label: 'Edge', type: 'float', field: true },
      { id: 'color', label: 'Color', type: 'color', field: true },
    ],
    params: [{ key: 'seed', label: 'Seed', type: 'int', min: 0, max: 9999, step: 1, default: 0 }],
  },
  wave_texture: {
    type: 'wave_texture',
    label: 'Wave Texture (3D)',
    category: 'Field',
    description: 'Procedural 3D bands or rings wave field',
    inputs: [
      { id: 'vector', label: 'Vector', type: 'vector', field: true },
      { id: 'scale', label: 'Scale', type: 'float', field: true, default: 4, min: 0.1, max: 32, step: 0.1 },
      { id: 'distortion', label: 'Distortion', type: 'float', field: true, default: 1.5, min: 0, max: 12, step: 0.1 },
      { id: 'detail', label: 'Detail', type: 'int', default: 2, min: 1, max: 6, step: 1 },
    ],
    outputs: [
      { id: 'fac', label: 'Fac', type: 'float', field: true },
      { id: 'color', label: 'Color', type: 'color', field: true },
    ],
    params: [
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        options: [
          { value: 'bands', label: 'Bands' },
          { value: 'rings', label: 'Rings' },
        ],
        default: 'bands',
      },
      {
        key: 'axis',
        label: 'Axis',
        type: 'select',
        options: [
          { value: 'Y', label: 'Y' },
          { value: 'X', label: 'X' },
          { value: 'Z', label: 'Z' },
          { value: 'diagonal', label: 'Diagonal' },
        ],
        default: 'Y',
      },
      { key: 'seed', label: 'Seed', type: 'int', min: 0, max: 9999, step: 1, default: 0 },
    ],
  },
  gradient_texture: {
    type: 'gradient_texture',
    label: 'Gradient Texture (3D)',
    category: 'Field',
    description: 'Procedural linear, spherical, quadratic sphere, or radial gradient field',
    inputs: [
      { id: 'vector', label: 'Vector', type: 'vector', field: true },
      { id: 'center', label: 'Center', type: 'vector', default: [0, 0, 0] },
      { id: 'radius', label: 'Radius', type: 'float', default: 1.5, min: 0.05, max: 20, step: 0.05 },
    ],
    outputs: [
      { id: 'fac', label: 'Fac', type: 'float', field: true },
      { id: 'color', label: 'Color', type: 'color', field: true },
    ],
    params: [
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        options: [
          { value: 'linear', label: 'Linear' },
          { value: 'spherical', label: 'Spherical' },
          { value: 'quadratic_sphere', label: 'Quad Sphere' },
          { value: 'radial', label: 'Radial' },
        ],
        default: 'linear',
      },
    ],
  },
  random_value: {
    type: 'random_value',
    label: 'Random Value',
    category: 'Field',
    inputs: [
      { id: 'min', label: 'Min', type: 'float', field: true, default: 0.5, min: -100, max: 100, step: 0.05 },
      { id: 'max', label: 'Max', type: 'float', field: true, default: 1.2, min: -100, max: 100, step: 0.05 },
      { id: 'seed', label: 'Seed', type: 'int', default: 0, min: 0, max: 9999, step: 1 },
    ],
    outputs: [{ id: 'value', label: 'Value', type: 'float', field: true }],
    params: [
      {
        key: 'dataType',
        label: 'Type',
        type: 'select',
        options: [
          { value: 'float', label: 'Float' },
          { value: 'vector', label: 'Vector' },
          { value: 'bool', label: 'Boolean' },
        ],
        default: 'float',
      },
    ],
  },
  material_pbr: {
    type: 'material_pbr',
    label: 'PBR Material',
    category: 'Field',
    description: 'Build a PBR material from wireable inputs or tint/override an incoming base material',
    inputs: [
      { id: 'baseMaterial', label: 'Base Mat', type: 'material' },
      { id: 'color', label: 'Color', type: 'color', default: '#4d7c3f' },
      { id: 'roughness', label: 'Roughness', type: 'float', default: 0.72, min: 0, max: 1, step: 0.02 },
      { id: 'metalness', label: 'Metalness', type: 'float', default: 0.0, min: 0, max: 1, step: 0.02 },
      { id: 'emissive', label: 'Emissive', type: 'color', default: '#000000' },
      { id: 'emissiveIntensity', label: 'Glow', type: 'float', default: 0, min: 0, max: 4, step: 0.05 },
    ],
    outputs: [{ id: 'material', label: 'Material', type: 'material' }],
    params: [
      { key: 'name', label: 'Name', type: 'string', default: 'Material', inspectorOnly: true },
      { key: 'doubleSide', label: 'Double Side', type: 'bool', default: false },
      { key: 'flatShading', label: 'Flat Shaded', type: 'bool', default: false },
    ],
  },
  value_float: {
    type: 'value_float',
    label: 'Value',
    category: 'Field',
    inputs: [],
    outputs: [{ id: 'value', label: 'Value', type: 'float' }],
    params: [{ key: 'value', label: 'Value', type: 'range', min: -10, max: 10, step: 0.01, default: 1 }],
  },
  value_vector: {
    type: 'value_vector',
    label: 'Vector',
    category: 'Field',
    inputs: [],
    outputs: [{ id: 'vector', label: 'Vector', type: 'vector' }],
    params: [{ key: 'value', label: 'XYZ', type: 'vec3', default: [0, 1, 0] }],
  },
  value_color: {
    type: 'value_color',
    label: 'Color',
    category: 'Field',
    inputs: [],
    outputs: [{ id: 'color', label: 'Color', type: 'color' }],
    params: [{ key: 'value', label: 'Color', type: 'color', default: '#5fa34d' }],
  },
  store_named_attribute: {
    type: 'store_named_attribute',
    label: 'Store Named Attr',
    category: 'Field',
    inputs: [
      { id: 'geometry', label: 'Geometry', type: 'geometry' },
      { id: 'value', label: 'Value', type: 'float', field: true, default: 0 },
    ],
    outputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    params: [{ key: 'name', label: 'Name', type: 'string', default: 'mask' }],
  },
  named_attribute: {
    type: 'named_attribute',
    label: 'Named Attribute',
    category: 'Field',
    inputs: [],
    outputs: [{ id: 'value', label: 'Attribute', type: 'float', field: true }],
    params: [{ key: 'name', label: 'Name', type: 'string', default: 'mask' }],
  },
  attribute_statistic: {
    type: 'attribute_statistic',
    label: 'Attribute Statistic',
    category: 'Field',
    description: 'Compute min, max, mean, and range of a field across a geometry domain',
    inputs: [
      { id: 'geometry', label: 'Geometry', type: 'geometry' },
      { id: 'attribute', label: 'Attribute', type: 'float', field: true, default: 0 },
    ],
    outputs: [
      { id: 'min', label: 'Min', type: 'float' },
      { id: 'max', label: 'Max', type: 'float' },
      { id: 'mean', label: 'Mean', type: 'float' },
      { id: 'range', label: 'Range', type: 'float' },
    ],
    params: [],
  },
  capture_attribute: {
    type: 'capture_attribute',
    label: 'Capture Attribute',
    category: 'Field',
    description: 'Freeze a field evaluation onto geometry vertices/points for downstream nodes',
    inputs: [
      { id: 'geometry', label: 'Geometry', type: 'geometry' },
      { id: 'value', label: 'Value', type: 'float', field: true, default: 0 },
    ],
    outputs: [
      { id: 'geometry', label: 'Geometry', type: 'geometry' },
      { id: 'attribute', label: 'Attribute', type: 'float', field: true },
    ],
    params: [],
  },

  /* --------------------------------------------------------------- Math */
  math: {
    type: 'math',
    label: 'Math',
    category: 'Math',
    inputs: [
      { id: 'a', label: 'Value', type: 'float', field: true, default: 0, min: -100, max: 100, step: 0.05 },
      { id: 'b', label: 'Value', type: 'float', field: true, default: 1, min: -100, max: 100, step: 0.05 },
    ],
    outputs: [{ id: 'value', label: 'Value', type: 'float', field: true }],
    params: [
      {
        key: 'op',
        label: 'Op',
        type: 'select',
        options: [
          { value: 'add', label: 'Add' },
          { value: 'sub', label: 'Subtract' },
          { value: 'mul', label: 'Multiply' },
          { value: 'div', label: 'Divide' },
          { value: 'pow', label: 'Power' },
          { value: 'min', label: 'Minimum' },
          { value: 'max', label: 'Maximum' },
          { value: 'sin', label: 'Sine' },
          { value: 'cos', label: 'Cosine' },
          { value: 'abs', label: 'Absolute' },
          { value: 'sqrt', label: 'Sqrt' },
          { value: 'smooth_min', label: 'Clamp 0-1' },
        ],
        default: 'mul',
      },
    ],
  },
  vector_math: {
    type: 'vector_math',
    label: 'Vector Math',
    category: 'Math',
    inputs: [
      { id: 'a', label: 'Vector', type: 'vector', field: true, default: [0, 0, 0] },
      { id: 'b', label: 'Vector', type: 'vector', field: true, default: [0, 0, 0] },
      { id: 'scale', label: 'Scale', type: 'float', field: true, default: 1, min: -20, max: 20, step: 0.05 },
    ],
    outputs: [
      { id: 'vector', label: 'Vector', type: 'vector', field: true },
      { id: 'value', label: 'Value', type: 'float', field: true },
    ],
    params: [
      {
        key: 'op',
        label: 'Op',
        type: 'select',
        options: [
          { value: 'add', label: 'Add' },
          { value: 'sub', label: 'Subtract' },
          { value: 'mul', label: 'Multiply' },
          { value: 'scale', label: 'Scale' },
          { value: 'normalize', label: 'Normalize' },
          { value: 'length', label: 'Length' },
          { value: 'dot', label: 'Dot Product' },
          { value: 'cross', label: 'Cross Product' },
        ],
        default: 'scale',
      },
    ],
  },
  combine_xyz: {
    type: 'combine_xyz',
    label: 'Combine XYZ',
    category: 'Math',
    inputs: [
      { id: 'x', label: 'X', type: 'float', field: true, default: 0 },
      { id: 'y', label: 'Y', type: 'float', field: true, default: 0 },
      { id: 'z', label: 'Z', type: 'float', field: true, default: 0 },
    ],
    outputs: [{ id: 'vector', label: 'Vector', type: 'vector', field: true }],
    params: [],
  },
  separate_xyz: {
    type: 'separate_xyz',
    label: 'Separate XYZ',
    category: 'Math',
    inputs: [{ id: 'vector', label: 'Vector', type: 'vector', field: true, default: [0, 0, 0] }],
    outputs: [
      { id: 'x', label: 'X', type: 'float', field: true },
      { id: 'y', label: 'Y', type: 'float', field: true },
      { id: 'z', label: 'Z', type: 'float', field: true },
    ],
    params: [],
  },
  map_range: {
    type: 'map_range',
    label: 'Map Range',
    category: 'Math',
    inputs: [
      { id: 'value', label: 'Value', type: 'float', field: true, default: 0.5 },
      { id: 'fromMin', label: 'From Min', type: 'float', default: 0 },
      { id: 'fromMax', label: 'From Max', type: 'float', default: 1 },
      { id: 'toMin', label: 'To Min', type: 'float', default: 0 },
      { id: 'toMax', label: 'To Max', type: 'float', default: 1 },
    ],
    outputs: [{ id: 'result', label: 'Result', type: 'float', field: true }],
    params: [
      {
        key: 'interpolation',
        label: 'Interp',
        type: 'select',
        options: [
          { value: 'linear', label: 'Linear' },
          { value: 'smoothstep', label: 'Smooth Step' },
          { value: 'smootherstep', label: 'Smoother Step' },
          { value: 'stepped', label: 'Stepped' },
        ],
        default: 'linear',
      },
      { key: 'steps', label: 'Steps', type: 'int', min: 2, max: 32, step: 1, default: 4, inspectorOnly: true },
      { key: 'clamp', label: 'Clamp', type: 'bool', default: true },
    ],
  },
  float_curve: {
    type: 'float_curve',
    label: 'Float Curve',
    category: 'Math',
    inputs: [{ id: 'value', label: 'Value', type: 'float', field: true, default: 0.5 }],
    outputs: [{ id: 'value', label: 'Value', type: 'float', field: true }],
    params: [{ key: 'curve', label: 'Curve', type: 'curve', default: DEFAULT_CURVE }],
  },
  color_ramp: {
    type: 'color_ramp',
    label: 'Color Ramp',
    category: 'Math',
    inputs: [{ id: 'fac', label: 'Fac', type: 'float', field: true, default: 0.5 }],
    outputs: [
      { id: 'color', label: 'Color', type: 'color', field: true },
      { id: 'value', label: 'Alpha', type: 'float', field: true },
    ],
    params: [
      {
        key: 'ramp',
        label: 'Ramp',
        type: 'gradient',
        default: '[[0,"#243b21"],[0.5,"#4e8238"],[1,"#a5cf59"]]',
      },
    ],
  },
  compare: {
    type: 'compare',
    label: 'Compare',
    category: 'Math',
    inputs: [
      { id: 'a', label: 'A', type: 'float', field: true, default: 0 },
      { id: 'b', label: 'B', type: 'float', field: true, default: 0.5 },
    ],
    outputs: [{ id: 'result', label: 'Result', type: 'bool', field: true }],
    params: [
      {
        key: 'op',
        label: 'Op',
        type: 'select',
        options: [
          { value: 'gt', label: 'Greater Than (>)' },
          { value: 'gte', label: 'Greater/Equal (>=)' },
          { value: 'lt', label: 'Less Than (<)' },
          { value: 'lte', label: 'Less/Equal (<=)' },
          { value: 'eq', label: 'Equal (≈)' },
          { value: 'neq', label: 'Not Equal' },
        ],
        default: 'gt',
      },
    ],
  },
  boolean_math: {
    type: 'boolean_math',
    label: 'Boolean Math',
    category: 'Math',
    inputs: [
      { id: 'a', label: 'A', type: 'bool', field: true, default: true },
      { id: 'b', label: 'B', type: 'bool', field: true, default: true },
    ],
    outputs: [{ id: 'result', label: 'Result', type: 'bool', field: true }],
    params: [
      {
        key: 'op',
        label: 'Op',
        type: 'select',
        options: [
          { value: 'and', label: 'AND' },
          { value: 'or', label: 'OR' },
          { value: 'not', label: 'NOT' },
          { value: 'xor', label: 'XOR' },
        ],
        default: 'and',
      },
    ],
  },
  mix: {
    type: 'mix',
    label: 'Mix',
    category: 'Math',
    inputs: [
      { id: 'factor', label: 'Factor', type: 'float', field: true, default: 0.5, min: 0, max: 1, step: 0.02 },
      { id: 'a', label: 'A', type: 'float', field: true, default: 0 },
      { id: 'b', label: 'B', type: 'float', field: true, default: 1 },
    ],
    outputs: [{ id: 'result', label: 'Result', type: 'float', field: true }],
    params: [
      {
        key: 'dataType',
        label: 'Type',
        type: 'select',
        options: [
          { value: 'float', label: 'Float' },
          { value: 'vector', label: 'Vector' },
          { value: 'color', label: 'Color' },
        ],
        default: 'float',
      },
    ],
  },
  switch: {
    type: 'switch',
    label: 'Switch',
    category: 'Math',
    inputs: [
      { id: 'switch', label: 'Switch', type: 'bool', default: false },
      { id: 'false', label: 'False', type: 'geometry' },
      { id: 'true', label: 'True', type: 'geometry' },
    ],
    outputs: [{ id: 'output', label: 'Output', type: 'geometry' }],
    params: [],
  },
  align_euler: {
    type: 'align_euler',
    label: 'Align Euler to Vector',
    category: 'Math',
    inputs: [
      { id: 'vector', label: 'Vector', type: 'vector', field: true, default: [0, 1, 0] },
      { id: 'factor', label: 'Factor', type: 'float', field: true, default: 1, min: 0, max: 1, step: 0.05 },
    ],
    outputs: [{ id: 'rotation', label: 'Rotation', type: 'vector', field: true }],
    params: [
      {
        key: 'axis',
        label: 'Axis',
        type: 'select',
        options: [
          { value: 'Y', label: 'Y' },
          { value: 'X', label: 'X' },
          { value: 'Z', label: 'Z' },
        ],
        default: 'Y',
      },
    ],
  },

  /* ------------------------------------------------------------- Output */
  group_input: {
    type: 'group_input',
    label: 'Group Input',
    category: 'Output',
    inputs: [],
    outputs: [],
    params: [],
  },
  group_output: {
    type: 'group_output',
    label: 'Group Output',
    category: 'Output',
    inputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    outputs: [],
    params: [],
  },
  viewer: {
    type: 'viewer',
    label: 'Viewer',
    category: 'Output',
    inputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    outputs: [],
    params: [],
  },
  export_glb: {
    type: 'export_glb',
    label: 'Export GLB',
    category: 'Output',
    description: 'Download what is connected here as GLB, one file per LOD',
    inputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    outputs: [],
    params: [],
  },
  export_godot: {
    type: 'export_godot',
    label: 'Export Godot',
    category: 'Output',
    description: 'Download what is connected here as a Godot zip (scene, LODs, wind shader)',
    inputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    outputs: [],
    params: [],
  },
  export_sprites: {
    type: 'export_sprites',
    label: 'Export Sprite Sheet',
    category: 'Output',
    description: '2D sprite sheet of what is connected here',
    inputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    outputs: [],
    params: [
      { key: 'views', label: 'Views', type: 'select', options: ['1', '4', '8', '16'].map((v) => ({ value: v, label: v })), default: '8' },
      { key: 'size', label: 'Frame px', type: 'int', default: 256, min: 16, max: 1024, step: 1 },
      { key: 'pixel', label: 'Pixel art', type: 'bool', default: false },
    ],
  },
  export_pbr: {
    type: 'export_pbr',
    label: 'Export PBR Maps',
    category: 'Output',
    description: 'Download the connected material as PNG maps',
    inputs: [{ id: 'material', label: 'Material', type: 'material' }],
    outputs: [],
    params: [
      { key: 'size', label: 'Map px', type: 'select', options: ['256', '512', '1024'].map((v) => ({ value: v, label: v })), default: '1024' },
    ],
  },
  export_live_link: {
    type: 'export_live_link',
    label: 'Send to Engine',
    category: 'Output',
    description: 'Push connected geometry over live link to Godot, Blender, Unity, or Unreal',
    inputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    outputs: [],
    params: [
      {
        key: 'engine',
        label: 'Engine',
        type: 'select',
        options: [
          { value: 'godot', label: 'Godot' },
          { value: 'blender', label: 'Blender' },
          { value: 'unity', label: 'Unity' },
          { value: 'unreal', label: 'Unreal' },
        ],
        default: 'godot',
      },
      { key: 'autoSync', label: 'Auto-sync on save', type: 'bool', default: false },
    ],
  },
  export_variants: {
    type: 'export_variants',
    label: 'Export Variants / LODs',
    category: 'Output',
    description: 'Batch-export seed variations and LOD chains as a single ZIP with manifest.json',
    inputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry' }],
    outputs: [],
    params: [
      { key: 'count', label: 'Variants', type: 'int', default: 4, min: 1, max: 24, step: 1 },
      { key: 'startSeed', label: 'Start Seed', type: 'int', default: 1, min: 1, max: 9999, step: 1 },
      { key: 'seedStep', label: 'Seed Step', type: 'int', default: 1, min: 1, max: 100, step: 1 },
      {
        key: 'lods',
        label: 'LODs',
        type: 'select',
        options: [
          { value: 'all', label: 'LOD0–LOD2 (3)' },
          { value: 'lod0', label: 'LOD0 only (1)' },
          { value: 'asset', label: 'Asset LODs' },
        ],
        default: 'all',
      },
    ],
  },
  geo_group: {
    type: 'geo_group',
    label: 'Node Group',
    category: 'Output',
    inputs: [],
    outputs: [],
    params: [],
  },
  reroute: {
    type: 'reroute',
    label: 'Reroute',
    category: 'Output',
    description: 'Compact pass-through dot node to route and split wires cleanly',
    inputs: [{ id: 'in', label: 'In', type: 'any' }],
    outputs: [{ id: 'out', label: 'Out', type: 'any' }],
    params: [],
  },
  ...MIXED_TEXTURE_NODE_DEFS,
};

export const GEO_NODE_LIST: GeoNodeDef[] = Object.values(GEO_NODE_DEFS).filter(
  (d) => d.type !== 'geo_group'
);

const GEO_NODE_SUBCATEGORY_MAP: Record<string, string> = {
  // jForge
  jforge_tree: 'Trees',
  tree_skeleton: 'Trees',
  tree_bark: 'Trees',
  tree_canopy: 'Trees',
  tree_prune: 'Trees',
  tree_bend: 'Trees',
  tree_roots: 'Trees',
  tree_branch_points: 'Trees',
  tree_graft: 'Trees',
  branch_sketch: 'Trees',
  jforge_bush: 'Foliage & Plants',
  jforge_grass: 'Foliage & Plants',
  grass_blade: 'Foliage & Plants',
  flower_head: 'Foliage & Plants',
  grass_clump: 'Foliage & Plants',
  foliage_wind: 'Foliage & Plants',
  shrub_frame: 'Foliage & Plants',
  draw_leaf: 'Foliage & Plants',
  surface_vines: 'Foliage & Plants',
  jforge_rock: 'Rocks',
  rock_shape: 'Rocks',
  rock_fracture: 'Rocks',
  rock_strata: 'Rocks',
  rock_erode: 'Rocks',
  rock_pile: 'Rocks',
  rock_surface: 'Rocks',
  jforge_asset: 'Library & Assets',
  jforge_texture: 'Library & Assets',
  sprite_atlas: 'Library & Assets',
  // Texture (native)
  material_preview: 'Materials & Maps',
  // Primitive
  mesh_grid: 'Mesh Primitives',
  mesh_cube: 'Mesh Primitives',
  mesh_cylinder: 'Mesh Primitives',
  mesh_cone: 'Mesh Primitives',
  mesh_icosphere: 'Mesh Primitives',
  mesh_uv_sphere: 'Mesh Primitives',
  mesh_torus: 'Mesh Primitives',
  curve_line: 'Curves & Points',
  curve_bezier: 'Curves & Points',
  curve_circle: 'Curves & Points',
  curve_spiral: 'Curves & Points',
  curve_star: 'Curves & Points',
  curve_arc: 'Curves & Points',
  points_grid: 'Curves & Points',
  // Geometry
  join_geometry: 'Transform & Combine',
  transform_geometry: 'Transform & Combine',
  set_position: 'Transform & Combine',
  bounding_box: 'Transform & Combine',
  repeat_group: 'Transform & Combine',
  subdivide_mesh: 'Mesh Modeling',
  extrude_mesh: 'Mesh Modeling',
  solidify_mesh: 'Mesh Modeling',
  scale_elements: 'Mesh Modeling',
  delete_geometry: 'Mesh Modeling',
  merge_by_distance: 'Mesh Modeling',
  flip_faces: 'Mesh Modeling',
  convex_hull: 'Mesh Modeling',
  simple_deform: 'Mesh Modeling',
  mesh_boolean: 'SDF & Proximity',
  voxel_remesh: 'SDF & Proximity',
  geometry_proximity: 'SDF & Proximity',
  raycast: 'SDF & Proximity',
  sample_nearest_surface: 'SDF & Proximity',
  set_material: 'Shading & UVs',
  set_shade_smooth: 'Shading & UVs',
  set_vertex_color: 'Shading & UVs',
  uv_project: 'Shading & UVs',
  set_wind: 'Shading & UVs',
  // Field
  input_position: 'Geometry Inputs',
  input_normal: 'Geometry Inputs',
  input_index: 'Geometry Inputs',
  spline_parameter: 'Geometry Inputs',
  noise_3d: '3D Textures',
  voronoi_3d: '3D Textures',
  wave_texture: '3D Textures',
  gradient_texture: '3D Textures',
  random_value: '3D Textures',
  value_float: 'Constants & Materials',
  value_vector: 'Constants & Materials',
  value_color: 'Constants & Materials',
  material_pbr: 'Constants & Materials',
  store_named_attribute: 'Attributes',
  named_attribute: 'Attributes',
  attribute_statistic: 'Attributes',
  capture_attribute: 'Attributes',
  // Math
  math: 'Scalar & Logic',
  compare: 'Scalar & Logic',
  boolean_math: 'Scalar & Logic',
  map_range: 'Scalar & Logic',
  float_curve: 'Scalar & Logic',
  switch: 'Scalar & Logic',
  vector_math: 'Vector & Rotation',
  combine_xyz: 'Vector & Rotation',
  separate_xyz: 'Vector & Rotation',
  align_euler: 'Vector & Rotation',
  mix: 'Color & Mix',
  color_ramp: 'Color & Mix',
};

export const GEO_SUBCATEGORY_ORDER: Partial<Record<GeoNodeCategory, string[]>> = {
  jForge: ['Trees', 'Foliage & Plants', 'Rocks', 'Library & Assets'],
  Texture: ['Materials & Maps', 'Noise & Organic', 'Patterns & Shapes', 'Foliage & Bark', 'Image & Bake'],
  'Tex Filter': ['Color & Tone', 'Blend & Channels', 'Blur & Detail', 'Warp & Transform', 'Tiling & Sprites'],
  Primitive: ['Mesh Primitives', 'Curves & Points'],
  Geometry: ['Transform & Combine', 'Mesh Modeling', 'SDF & Proximity', 'Shading & UVs'],
  Field: ['Geometry Inputs', '3D Textures', 'Constants & Materials', 'Attributes'],
  Math: ['Scalar & Logic', 'Vector & Rotation', 'Color & Mix'],
};

export function getGeoNodeSubcategory(def: GeoNodeDef): string | null {
  return def.subcategory || GEO_NODE_SUBCATEGORY_MAP[def.type] || null;
}

export const SUBGRAPH_NEW_PORT_HANDLE = '__new_port__';

export const GEO_SOCKET_TYPES: GeoSocketType[] = [
  'geometry',
  'image',
  'material',
  'float',
  'int',
  'bool',
  'color',
  'vector',
  'skeleton',
  'texture',
];

export function defaultValueForSocketType(type: GeoSocketType): any {
  if (type === 'float') return 0.5;
  if (type === 'int') return 1;
  if (type === 'bool') return false;
  if (type === 'color') return '#88aa66';
  if (type === 'vector') return [0, 0, 0];
  return undefined;
}

export function geoGroupNodeDef(group?: GeoGroupDef): GeoNodeDef {
  return {
    type: 'geo_group',
    label: group?.name || 'Node Group',
    category: 'Output',
    inputs: (group?.inputs || []).map((i) => ({
      id: i.id,
      label: i.label,
      type: i.type,
      ...(i.default !== undefined ? { default: i.default } : {}),
      ...(i.min !== undefined ? { min: i.min } : {}),
      ...(i.max !== undefined ? { max: i.max } : {}),
      ...(i.step !== undefined ? { step: i.step } : {}),
    })),
    outputs: (group?.outputs || []).map((o) => ({
      id: o.id,
      label: o.label,
      type: o.type,
    })),
    params: [],
  };
}

export function subgraphInNodeDef(group?: GeoGroupDef): GeoNodeDef {
  return {
    type: 'subgraph_in',
    label: 'Group Inputs',
    category: 'Output',
    inputs: [],
    outputs: (group?.inputs || []).map((i) => ({
      id: i.id,
      label: i.label,
      type: i.type,
    })),
    params: [],
  };
}

export function subgraphOutNodeDef(group?: GeoGroupDef): GeoNodeDef {
  return {
    type: 'subgraph_out',
    label: 'Group Outputs',
    category: 'Output',
    inputs: (group?.outputs || []).map((o) => ({
      id: o.id,
      label: o.label,
      type: o.type,
    })),
    outputs: [],
    params: [],
  };
}

export function getGeoNodeDef(data: { nodeType: string; group?: GeoGroupDef }): GeoNodeDef | undefined {
  if (data.nodeType === 'geo_group') return geoGroupNodeDef(data.group);
  if (data.nodeType === 'subgraph_in') return subgraphInNodeDef(data.group);
  if (data.nodeType === 'subgraph_out') return subgraphOutNodeDef(data.group);
  return GEO_NODE_DEFS[data.nodeType];
}

const PRESET_INHERIT_NODES = new Set([
  'tree_skeleton',
  'tree_bark',
  'tree_canopy',
  'rock_shape',
  'rock_surface',
  'jforge_grass',
  'jforge_bush',
]);

export function isPresetInheritedNode(nodeType: string): boolean {
  return PRESET_INHERIT_NODES.has(nodeType);
}

const NODE_PARAM_TO_FORGE_KEY: Record<string, Record<string, string>> = {
  tree_skeleton: {
    levels: 'tLevels',
    shape: 'tShape',
    phyllo: 'tPhyllo',
    gnarl: 'tGnarl',
    trunkGnarl: 'tTrunkGnarl',
    angle: 'tAngle',
    upPull: 'tUpPull',
    taper: 'tTaper',
    flare: 'tFlare',
    branchCount: 'tC1',
    lenRatio: 'tLenRatio',
    droop: 'tTwigDroop',
    trunks: 'tTrunks',
    roots: 'tRoots',
    trunkLen: 'tTrunkLen',
    trunkRad: 'tTrunkRad',
    age: 'tAge',
  },
  tree_bark: {
    barkStyle: 'tBarkStyle',
    barkTint: 'tBarkTint',
    radial: 'tRadial',
    segs: 'tSegs',
    barkU: 'tBarkU',
    barkV: 'tBarkV',
    flutes: 'tFlutes',
    fluteDepth: 'tFluteDepth',
    buttress: 'tButtress',
    twist: 'tTwist',
  },
  tree_canopy: {
    canopy: 'tCanopy',
    blobs: 'tBlobs',
    blobSize: 'tBlobSize',
    blobLump: 'tBlobLump',
    leafDensity: 'tLeafDensity',
    leafCount: 'tLeaves',
    leafVar: 'tLeafVar',
    leafAngle: 'tLeafAngle',
    leafSize: 'tLeafSize',
    leafColor: 'tLeafColor',
    leafColor2: 'tLeafColor2',
    snow: 'tSnow',
    fruit: 'tFruit',
    fruitKind: 'tFruitKind',
    fruitColor: 'tFruitColor',
    season: 'tSeason',
  },
  rock_shape: {
    kind: 'rKind',
    scaleX: 'rSX',
    scaleY: 'rSY',
    scaleZ: 'rSZ',
    planes: 'rPlanes',
    depth: 'rDepth',
    chips: 'rChips',
    bevel: 'rBevel',
    cracks: 'rCracks',
    strata: 'rStrata',
    warp: 'rWarp',
    count: 'rCount',
    pileR: 'rPileR',
    size: 'rSize',
    color: 'rColor',
    riverMoss: 'rMoss',
  },
  jforge_grass: {
    color: 'gColor',
    color2: 'gColor2',
    radius: 'gRadius',
    width: 'gWidth',
    lean: 'gLean',
    bend: 'gBend',
  },
  jforge_bush: {
    color: 'tLeafColor',
    color2: 'tLeafColor2',
    blobs: 'tBlobs',
    leafSize: 'bSize',
    shell: 'bShell',
    snow: 'tSnow',
    fruit: 'tFruit',
  },
};

/** Tree Bark's radial segments are separate settings for realistic, low poly and stylized trunks. */
function forgeKeyOf(node: GeoGraphNode, key: string, graph?: GeoGraphData): string | undefined {
  if (node.data.nodeType === 'tree_bark' && key === 'radial' && graph) {
    if (resolvePresetPatchForNode(node, graph).tSolidTex) return 'tRadial';
    const skelId = graph.edges.find((e) => e.target === node.id && e.targetHandle === 'skeleton')?.source;
    const canopy = graph.nodes.find(
      (n) => n.data.nodeType === 'tree_canopy' && graph.edges.some((e) => e.source === skelId && e.target === n.id)
    );
    const style = canopy?.data.params?.style;
    if (style === 'lowpoly') return 'tRadialLow';
    if (style === 'stylized') return 'tRadialSty';
  }
  return NODE_PARAM_TO_FORGE_KEY[node.data.nodeType]?.[key];
}

/** The node's preset, plus the settings of the classic asset it was converted from. */
function presetPatchOf(node: GeoGraphNode | undefined, presets: Record<string, any>): Record<string, any> {
  const p = String(node?.data.params?.preset || '');
  const classic = node?.data.params?.classic;
  return {
    ...(p && presets[p] ? presets[p] : {}),
    ...(classic && classic.preset === p ? classic.params : {}),
  };
}

function resolvePresetPatchForNode(node: GeoGraphNode, graph?: GeoGraphData): Record<string, any> {
  const nt = node.data.nodeType;
  if (nt === 'tree_skeleton') return presetPatchOf(node, PRESETS);
  if (nt === 'tree_bark' || nt === 'tree_canopy') {
    if (graph) {
      const skelEdge = graph.edges.find((e) => e.target === node.id && e.targetHandle === 'skeleton');
      if (skelEdge) {
        const skelNode = graph.nodes.find((n) => n.id === skelEdge.source);
        const patch = presetPatchOf(skelNode, PRESETS);
        if (Object.keys(patch).length) return patch;
      }
      return presetPatchOf(graph.nodes.find((n) => n.data.nodeType === 'tree_skeleton'), PRESETS);
    }
    return {};
  }
  if (nt === 'rock_shape') return presetPatchOf(node, ROCK_PRESETS);
  if (nt === 'jforge_grass') return presetPatchOf(node, GRASS_PRESETS);
  if (nt === 'jforge_bush') return presetPatchOf(node, BUSH_PRESETS);
  return {};
}

export function getPresetAwareDefault(node: GeoGraphNode, key: string, graph?: GeoGraphData): any {
  const def = getGeoNodeDef(node.data);
  const paramDef = def?.params.find((p) => p.key === key);
  const portDef = def?.inputs.find((p) => p.id === key);
  const fallback = paramDef?.default ?? portDef?.default;
  const forgeKey = forgeKeyOf(node, key, graph);
  if (forgeKey) {
    const patch = resolvePresetPatchForNode(node, graph);
    if (patch[forgeKey] !== undefined) return patch[forgeKey];
    if ((P0 as Record<string, any>)[forgeKey] !== undefined) return (P0 as Record<string, any>)[forgeKey];
  }
  return fallback;
}

export function getGeoDefaultParams(nodeType: string): Record<string, any> {
  const def = GEO_NODE_DEFS[nodeType];
  if (!def) return {};
  const skipInspOnly = PRESET_INHERIT_NODES.has(nodeType);
  const params: Record<string, any> = {};
  for (const p of def.params) {
    if (skipInspOnly && p.inspectorOnly) continue;
    params[p.key] = Array.isArray(p.default) ? [...p.default] : p.default;
  }
  for (const inp of def.inputs) {
    if (inp.default !== undefined && params[inp.id] === undefined) {
      params[inp.id] = Array.isArray(inp.default) ? [...inp.default] : inp.default;
    }
  }
  return params;
}

let _nodeSeq = 1;
export function createGeoNode(
  nodeType: string,
  position: { x: number; y: number },
  overrides: { id?: string; label?: string; params?: Record<string, any>; group?: GeoGroupDef } = {}
): GeoGraphNode {
  const def = overrides.group ? geoGroupNodeDef(overrides.group) : GEO_NODE_DEFS[nodeType];
  return {
    id: overrides.id || `gn_${nodeType}_${Date.now().toString(36)}_${_nodeSeq++}`,
    type: 'geoNode',
    position: { x: position.x, y: position.y },
    data: {
      nodeType,
      label: overrides.label || def?.label || nodeType,
      params: { ...getGeoDefaultParams(nodeType), ...(overrides.params || {}) },
      ...(overrides.group ? { group: overrides.group } : {}),
    },
  };
}

/* ----------------------------------------------------- Reusable Node Groups */

const GEO_GROUP_LIB_KEY = 'jforge.geoGroups.v1';

function emitGeoGroupsChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('jforge:geo-groups-changed'));
  }
}

export function loadGeoGroupLibrary(projectId?: string): GeoGroupDef[] {
  try {
    const raw = localStorage.getItem(GEO_GROUP_LIB_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    if (!projectId) return arr;
    return arr.filter((g: GeoGroupDef) => !g.projectId || g.projectId === projectId);
  } catch {
    return [];
  }
}

export function saveGeoGroupToLibrary(group: GeoGroupDef): void {
  const list = loadGeoGroupLibrary().filter((g) => g.id !== group.id);
  list.unshift(JSON.parse(JSON.stringify(group)));
  try {
    localStorage.setItem(GEO_GROUP_LIB_KEY, JSON.stringify(list.slice(0, 40)));
  } catch {
    /* ignore quota errors */
  }
  emitGeoGroupsChanged();
}

export function removeGeoGroupFromLibrary(groupId: string): void {
  const list = loadGeoGroupLibrary().filter((g) => g.id !== groupId);
  try {
    localStorage.setItem(GEO_GROUP_LIB_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
  emitGeoGroupsChanged();
}

export function buildGeoGroupFromSelection(
  name: string,
  allNodes: GeoGraphNode[],
  allEdges: GeoGraphEdge[],
  selectedIds: Set<string>,
  projectId?: string
): { groupNode: GeoGraphNode; nextNodes: GeoGraphNode[]; nextEdges: GeoGraphEdge[] } | null {
  const innerNodes = allNodes.filter(
    (n) =>
      selectedIds.has(n.id) &&
      n.data.nodeType !== 'group_output' &&
      n.data.nodeType !== 'group_input' &&
      !n.data.nodeType.startsWith('export_') &&
      n.data.nodeType !== 'subgraph_in' &&
      n.data.nodeType !== 'subgraph_out'
  );
  if (innerNodes.length === 0) return null;
  const innerSet = new Set(innerNodes.map((n) => n.id));
  const innerEdges = allEdges.filter((e) => innerSet.has(e.source) && innerSet.has(e.target));
  const incoming = allEdges.filter((e) => !innerSet.has(e.source) && innerSet.has(e.target));
  const outgoing = allEdges.filter((e) => innerSet.has(e.source) && !innerSet.has(e.target));

  const groupId = `gg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const groupInputs: GeoGroupDef['inputs'] = [];
  const inKeyMap = new Map<string, string>();
  const outerIncoming: GeoGraphEdge[] = [];

  for (const e of incoming) {
    const tNode = innerNodes.find((n) => n.id === e.target);
    const tDef = tNode ? getGeoNodeDef(tNode.data) : undefined;
    const tPort = tDef?.inputs.find((p) => p.id === e.targetHandle);
    const key = `${e.target}:${e.targetHandle || 'in'}`;
    let gid = inKeyMap.get(key);
    if (!gid) {
      gid = `in_${groupInputs.length}`;
      inKeyMap.set(key, gid);
      groupInputs.push({
        id: gid,
        label: tPort?.label || e.targetHandle || 'In',
        type: (tPort?.type || 'geometry') as GeoSocketType,
        nodeId: e.target,
        port: e.targetHandle || '',
        targets: [{ nodeId: e.target, port: e.targetHandle || '' }],
        ...(tPort?.default !== undefined ? { default: Array.isArray(tPort.default) ? [...tPort.default] : tPort.default } : {}),
        ...(tPort?.min !== undefined ? { min: tPort.min } : {}),
        ...(tPort?.max !== undefined ? { max: tPort.max } : {}),
        ...(tPort?.step !== undefined ? { step: tPort.step } : {}),
      });
    }
    outerIncoming.push({
      ...e,
      id: `${groupId}_ei_${outerIncoming.length}`,
      target: groupId,
      targetHandle: gid,
    });
  }

  const groupOutputs: GeoGroupDef['outputs'] = [];
  const outKeyMap = new Map<string, string>();
  const outerOutgoing: GeoGraphEdge[] = [];

  for (const e of outgoing) {
    const sNode = innerNodes.find((n) => n.id === e.source);
    const sDef = sNode ? getGeoNodeDef(sNode.data) : undefined;
    const sPort = sDef?.outputs.find((p) => p.id === e.sourceHandle);
    const key = `${e.source}:${e.sourceHandle || 'out'}`;
    let gid = outKeyMap.get(key);
    if (!gid) {
      gid = `out_${groupOutputs.length}`;
      outKeyMap.set(key, gid);
      groupOutputs.push({
        id: gid,
        label: sPort?.label || e.sourceHandle || 'Out',
        type: (sPort?.type || 'geometry') as GeoSocketType,
        nodeId: e.source,
        port: e.sourceHandle || '',
      });
    }
    outerOutgoing.push({
      ...e,
      id: `${groupId}_eo_${outerOutgoing.length}`,
      source: groupId,
      sourceHandle: gid,
    });
  }

  const cx = innerNodes.reduce((s, n) => s + n.position.x, 0) / innerNodes.length;
  const cy = innerNodes.reduce((s, n) => s + n.position.y, 0) / innerNodes.length;

  const groupDef: GeoGroupDef = {
    id: groupId,
    name: name.trim() || 'Node Group',
    ...(projectId ? { projectId } : {}),
    nodes: JSON.parse(JSON.stringify(innerNodes)),
    edges: JSON.parse(JSON.stringify(innerEdges)),
    inputs: groupInputs,
    outputs: groupOutputs,
  };

  const groupNode = createGeoNode('geo_group', { x: cx, y: cy }, {
    id: groupId,
    label: groupDef.name,
    group: groupDef,
  });

  const remainingNodes = allNodes.filter((n) => !innerSet.has(n.id));
  const remainingEdges = allEdges.filter(
    (e) => !innerSet.has(e.source) && !innerSet.has(e.target)
  );

  return {
    groupNode,
    nextNodes: [...remainingNodes, groupNode],
    nextEdges: [...remainingEdges, ...outerIncoming, ...outerOutgoing],
  };
}

export function ungroupGeoNode(
  groupNodeId: string,
  allNodes: GeoGraphNode[],
  allEdges: GeoGraphEdge[]
): { nextNodes: GeoGraphNode[]; nextEdges: GeoGraphEdge[] } | null {
  const gNode = allNodes.find((n) => n.id === groupNodeId && n.data.nodeType === 'geo_group');
  const grp = gNode?.data.group;
  if (!gNode || !grp || grp.nodes.length === 0) return null;

  const cx = grp.nodes.reduce((s, n) => s + n.position.x, 0) / grp.nodes.length;
  const cy = grp.nodes.reduce((s, n) => s + n.position.y, 0) / grp.nodes.length;
  const dx = gNode.position.x - cx;
  const dy = gNode.position.y - cy;

  const idMap = new Map<string, string>();
  const unpackedNodes: GeoGraphNode[] = grp.nodes.map((n, idx) => {
    const newId = `${groupNodeId}_${idx}_${n.id}`;
    idMap.set(n.id, newId);
    return {
      ...JSON.parse(JSON.stringify(n)),
      id: newId,
      position: { x: n.position.x + dx, y: n.position.y + dy },
    };
  });

  const unpackedEdges: GeoGraphEdge[] = [];
  let eSeq = 0;
  for (const e of grp.edges) {
    const source = idMap.get(e.source);
    const target = idMap.get(e.target);
    if (!source || !target) continue;
    unpackedEdges.push({
      id: `${groupNodeId}_ue_${eSeq++}`,
      source,
      sourceHandle: e.sourceHandle ?? null,
      target,
      targetHandle: e.targetHandle ?? null,
    });
  }

  const nextEdges: GeoGraphEdge[] = [];
  for (const e of allEdges) {
    if (e.target === groupNodeId && e.source === groupNodeId) continue;
    if (e.target === groupNodeId) {
      const gi = grp.inputs.find((i) => i.id === e.targetHandle);
      if (gi) {
        const targets = gi.targets?.length
          ? gi.targets
          : gi.nodeId
            ? [{ nodeId: gi.nodeId, port: gi.port }]
            : [];
        for (const tgt of targets) {
          const target = idMap.get(tgt.nodeId);
          if (!target) continue;
          nextEdges.push({
            ...e,
            id: `${groupNodeId}_ui_${eSeq++}`,
            target,
            targetHandle: tgt.port,
          });
        }
      }
      continue;
    }
    if (e.source === groupNodeId) {
      const go = grp.outputs.find((o) => o.id === e.sourceHandle);
      const source = go ? idMap.get(go.nodeId) : undefined;
      if (go && source) {
        nextEdges.push({
          ...e,
          id: `${groupNodeId}_uo_${eSeq++}`,
          source,
          sourceHandle: go.port,
        });
      }
      continue;
    }
    nextEdges.push(e);
  }

  const remainingNodes = allNodes.filter((n) => n.id !== groupNodeId);
  return {
    nextNodes: [...remainingNodes, ...unpackedNodes],
    nextEdges: [...nextEdges, ...unpackedEdges],
  };
}

function nextUniquePortId(existingIds: Set<string>, prefix: 'in' | 'out'): string {
  let n = existingIds.size;
  while (existingIds.has(`${prefix}_${n}`)) n++;
  return `${prefix}_${n}`;
}

export function addGeoGroupPort(
  group: GeoGroupDef,
  dir: 'input' | 'output',
  spec: {
    label?: string;
    type: GeoSocketType;
    nodeId?: string;
    port?: string;
    default?: any;
    min?: number;
    max?: number;
    step?: number;
  }
): { group: GeoGroupDef; portId: string } {
  const next: GeoGroupDef = JSON.parse(JSON.stringify(group));
  const prefix = dir === 'input' ? 'in' : 'out';
  const list = dir === 'input' ? next.inputs : next.outputs;
  const used = new Set(list.map((p) => p.id));
  const portId = nextUniquePortId(used, prefix);
  const label = (spec.label || '').trim() || (dir === 'input' ? `Input ${list.length + 1}` : `Output ${list.length + 1}`);
  if (dir === 'input') {
    const defVal = spec.default !== undefined ? spec.default : defaultValueForSocketType(spec.type);
    const entry: GeoGroupInputPort = {
      id: portId,
      label,
      type: spec.type,
      nodeId: spec.nodeId || '',
      port: spec.port || '',
      targets: spec.nodeId ? [{ nodeId: spec.nodeId, port: spec.port || '' }] : [],
      ...(defVal !== undefined ? { default: Array.isArray(defVal) ? [...defVal] : defVal } : {}),
      ...(spec.min !== undefined ? { min: spec.min } : {}),
      ...(spec.max !== undefined ? { max: spec.max } : {}),
      ...(spec.step !== undefined ? { step: spec.step } : {}),
    };
    next.inputs.push(entry);
  } else {
    const entry: GeoGroupOutputPort = {
      id: portId,
      label,
      type: spec.type,
      nodeId: spec.nodeId || '',
      port: spec.port || '',
    };
    next.outputs.push(entry);
  }
  return { group: next, portId };
}

export function updateGeoGroupPort(
  group: GeoGroupDef,
  dir: 'input' | 'output',
  portId: string,
  patch: Partial<GeoGroupInputPort & GeoGroupOutputPort>
): GeoGroupDef {
  const next: GeoGroupDef = JSON.parse(JSON.stringify(group));
  const list = dir === 'input' ? next.inputs : next.outputs;
  const idx = list.findIndex((p) => p.id === portId);
  if (idx < 0) return next;
  const cur = list[idx];
  const typeChanged = patch.type !== undefined && patch.type !== cur.type;
  if (dir === 'input') {
    const curIn = cur as GeoGroupInputPort;
    const updated: GeoGroupInputPort = { ...curIn, ...patch };
    if (typeChanged && !('default' in patch)) {
      const nextDef = defaultValueForSocketType(patch.type!);
      if (nextDef !== undefined) {
        updated.default = nextDef;
      } else {
        delete updated.default;
      }
      delete updated.min;
      delete updated.max;
      delete updated.step;
    }
    next.inputs[idx] = updated;
  } else {
    next.outputs[idx] = { ...cur, ...patch } as GeoGroupOutputPort;
  }
  return next;
}

export function removeGeoGroupPort(
  group: GeoGroupDef,
  dir: 'input' | 'output',
  portId: string
): GeoGroupDef {
  const next: GeoGroupDef = JSON.parse(JSON.stringify(group));
  if (dir === 'input') next.inputs = next.inputs.filter((p) => p.id !== portId);
  else next.outputs = next.outputs.filter((p) => p.id !== portId);
  return next;
}

export function reorderGeoGroupPort(
  group: GeoGroupDef,
  dir: 'input' | 'output',
  portId: string,
  delta: -1 | 1
): GeoGroupDef {
  const next: GeoGroupDef = JSON.parse(JSON.stringify(group));
  const list: any[] = dir === 'input' ? next.inputs : next.outputs;
  const idx = list.findIndex((p) => p.id === portId);
  const target = idx + delta;
  if (idx < 0 || target < 0 || target >= list.length) return next;
  const tmp = list[idx];
  list[idx] = list[target];
  list[target] = tmp;
  return next;
}
