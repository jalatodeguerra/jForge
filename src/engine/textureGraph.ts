import type {
  TextureEvalResult,
  TextureGraphEdge,
  TextureGraphNode,
  TextureGraphRecord,
  TextureNodeDef,
  TextureNodeType,
  TextureOutputChannel,
} from './types';
import { makeZip } from './zip';

/* ============================================================================
   NODE DEFINITIONS
   ============================================================================ */

export const NODE_DEFS: Record<TextureNodeType, TextureNodeDef> = {
  simplex: {
    type: 'simplex',
    label: 'Simplex Noise',
    category: 'Generator',
    inputs: [],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'scale', label: 'Scale', type: 'range', min: 1, max: 32, step: 1, default: 4 },
      { key: 'octaves', label: 'Octaves', type: 'range', min: 1, max: 8, step: 1, default: 5 },
      { key: 'persistence', label: 'Persistence', type: 'range', min: 0.1, max: 0.9, step: 0.05, default: 0.5 },
      { key: 'lacunarity', label: 'Lacunarity', type: 'range', min: 1, max: 4, step: 1, default: 2 },
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        options: [
          { value: 'fbm', label: 'FBM' },
          { value: 'ridged', label: 'Ridged' },
          { value: 'turbulence', label: 'Turbulence' },
        ],
        default: 'fbm',
      },
      { key: 'seed', label: 'Seed', type: 'range', min: 0, max: 999, step: 1, default: 1 },
    ],
  },
  voronoi: {
    type: 'voronoi',
    label: 'Voronoi',
    category: 'Generator',
    inputs: [],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'scale', label: 'Scale', type: 'range', min: 1, max: 32, step: 1, default: 6 },
      { key: 'jitter', label: 'Jitter', type: 'range', min: 0, max: 1, step: 0.05, default: 0.85 },
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        options: [
          { value: 'f1', label: 'F1 Distance' },
          { value: 'f2mf1', label: 'F2 - F1 Cracks' },
          { value: 'edge', label: 'Edge Distance' },
          { value: 'cell', label: 'Cell ID' },
        ],
        default: 'f1',
      },
      { key: 'seed', label: 'Seed', type: 'range', min: 0, max: 999, step: 1, default: 1 },
    ],
  },
  fibers: {
    type: 'fibers',
    label: 'Fibers',
    category: 'Generator',
    inputs: [],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'scaleX', label: 'Scale X', type: 'range', min: 2, max: 64, step: 1, default: 20 },
      { key: 'scaleY', label: 'Scale Y', type: 'range', min: 1, max: 16, step: 1, default: 3 },
      { key: 'warp', label: 'Warp', type: 'range', min: 0, max: 1, step: 0.05, default: 0.35 },
      { key: 'contrast', label: 'Contrast', type: 'range', min: 0.5, max: 3, step: 0.1, default: 1.4 },
      { key: 'seed', label: 'Seed', type: 'range', min: 0, max: 999, step: 1, default: 1 },
    ],
  },
  gradient: {
    type: 'gradient',
    label: 'Gradient',
    category: 'Generator',
    inputs: [],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        options: [
          { value: 'linear', label: 'Linear' },
          { value: 'radial', label: 'Radial' },
          { value: 'mirror_x', label: 'Mirror X' },
          { value: 'mirror_y', label: 'Mirror Y' },
        ],
        default: 'mirror_y',
      },
      { key: 'angle', label: 'Angle', type: 'range', min: 0, max: 360, step: 15, default: 0 },
      { key: 'repeat', label: 'Repeat', type: 'range', min: 1, max: 8, step: 1, default: 1 },
      { key: 'smooth', label: 'Smooth', type: 'range', min: 0, max: 1, step: 0.05, default: 0.5 },
    ],
  },
  shape: {
    type: 'shape',
    label: 'Shape',
    category: 'Generator',
    inputs: [],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      {
        key: 'shape',
        label: 'Shape',
        type: 'select',
        options: [
          { value: 'circle', label: 'Circle' },
          { value: 'polygon', label: 'Polygon' },
          { value: 'grid', label: 'Grid' },
          { value: 'brick', label: 'Brick' },
          { value: 'stripes', label: 'Stripes' },
        ],
        default: 'circle',
      },
      { key: 'repeat', label: 'Repeat', type: 'range', min: 1, max: 16, step: 1, default: 2 },
      { key: 'size', label: 'Size', type: 'range', min: 0.05, max: 1, step: 0.05, default: 0.7 },
      { key: 'softness', label: 'Softness', type: 'range', min: 0, max: 0.5, step: 0.02, default: 0.08 },
      { key: 'sides', label: 'Sides', type: 'range', min: 3, max: 12, step: 1, default: 6 },
    ],
  },
  wave: {
    type: 'wave',
    label: 'Wave',
    category: 'Generator',
    inputs: [],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      {
        key: 'waveType',
        label: 'Type',
        type: 'select',
        options: [
          { value: 'bands', label: 'Bands' },
          { value: 'rings', label: 'Rings' },
        ],
        default: 'bands',
      },
      {
        key: 'direction',
        label: 'Direction',
        type: 'select',
        options: [
          { value: 'x', label: 'X' },
          { value: 'y', label: 'Y' },
          { value: 'diagonal', label: 'Diagonal' },
        ],
        default: 'x',
      },
      {
        key: 'profile',
        label: 'Profile',
        type: 'select',
        options: [
          { value: 'sine', label: 'Sine' },
          { value: 'saw', label: 'Saw' },
          { value: 'triangle', label: 'Triangle' },
        ],
        default: 'sine',
      },
      { key: 'scale', label: 'Scale', type: 'range', min: 1, max: 24, step: 1, default: 4 },
      { key: 'distortion', label: 'Distortion', type: 'range', min: 0, max: 8, step: 0.25, default: 2 },
      { key: 'detail', label: 'Detail', type: 'range', min: 1, max: 6, step: 1, default: 3 },
      { key: 'seed', label: 'Seed', type: 'range', min: 0, max: 999, step: 1, default: 1 },
    ],
  },
  checker: {
    type: 'checker',
    label: 'Checker',
    category: 'Generator',
    inputs: [],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'scaleX', label: 'Scale X', type: 'range', min: 1, max: 16, step: 1, default: 4 },
      { key: 'scaleY', label: 'Scale Y', type: 'range', min: 1, max: 16, step: 1, default: 4 },
      { key: 'mortar', label: 'Mortar', type: 'range', min: 0, max: 0.3, step: 0.01, default: 0.02 },
      { key: 'softness', label: 'Softness', type: 'range', min: 0, max: 0.2, step: 0.01, default: 0.01 },
      { key: 'contrast', label: 'Contrast', type: 'range', min: 0.1, max: 1, step: 0.05, default: 1.0 },
    ],
  },
  brick: {
    type: 'brick',
    label: 'Brick',
    category: 'Generator',
    inputs: [],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'cols', label: 'Columns', type: 'range', min: 1, max: 16, step: 1, default: 4 },
      { key: 'rows', label: 'Rows', type: 'range', min: 2, max: 24, step: 2, default: 8 },
      { key: 'offset', label: 'Offset', type: 'range', min: 0, max: 0.5, step: 0.05, default: 0.5 },
      { key: 'mortarSize', label: 'Mortar Size', type: 'range', min: 0.01, max: 0.2, step: 0.01, default: 0.04 },
      { key: 'bevel', label: 'Bevel', type: 'range', min: 0, max: 0.25, step: 0.01, default: 0.06 },
      { key: 'variation', label: 'Variation', type: 'range', min: 0, max: 1, step: 0.05, default: 0.35 },
      { key: 'seed', label: 'Seed', type: 'range', min: 0, max: 999, step: 1, default: 1 },
    ],
  },
  musgrave: {
    type: 'musgrave',
    label: 'Musgrave',
    category: 'Generator',
    inputs: [],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        options: [
          { value: 'hetero', label: 'Hetero Terrain' },
          { value: 'hybrid', label: 'Hybrid Multifractal' },
          { value: 'ridged', label: 'Ridged Multifractal' },
          { value: 'fbm', label: 'FBM' },
        ],
        default: 'hetero',
      },
      { key: 'scale', label: 'Scale', type: 'range', min: 1, max: 24, step: 1, default: 4 },
      { key: 'octaves', label: 'Octaves', type: 'range', min: 1, max: 8, step: 1, default: 5 },
      { key: 'dimension', label: 'Dimension', type: 'range', min: 0.2, max: 2.0, step: 0.05, default: 0.8 },
      { key: 'lacunarity', label: 'Lacunarity', type: 'range', min: 1, max: 4, step: 0.25, default: 2 },
      { key: 'offset', label: 'Offset', type: 'range', min: 0, max: 2, step: 0.05, default: 1.0 },
      { key: 'seed', label: 'Seed', type: 'range', min: 0, max: 999, step: 1, default: 7 },
    ],
  },
  weave: {
    type: 'weave',
    label: 'Weave',
    category: 'Generator',
    inputs: [],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'scaleX', label: 'Scale X', type: 'range', min: 2, max: 24, step: 2, default: 6 },
      { key: 'scaleY', label: 'Scale Y', type: 'range', min: 2, max: 24, step: 2, default: 6 },
      { key: 'width', label: 'Thread Width', type: 'range', min: 0.3, max: 0.95, step: 0.05, default: 0.75 },
      { key: 'depth', label: 'Depth', type: 'range', min: 0.1, max: 1.0, step: 0.05, default: 0.5 },
      { key: 'roundness', label: 'Roundness', type: 'range', min: 0.1, max: 1.0, step: 0.05, default: 0.7 },
    ],
  },
  image: {
    type: 'image',
    label: 'Image',
    category: 'Generator',
    inputs: [],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'src', label: 'Source', type: 'image', default: '' },
      {
        key: 'fit',
        label: 'Fit',
        type: 'select',
        options: [
          { value: 'cover', label: 'Cover' },
          { value: 'contain', label: 'Contain' },
          { value: 'stretch', label: 'Stretch' },
        ],
        default: 'cover',
      },
      {
        key: 'channel',
        label: 'Channel',
        type: 'select',
        options: [
          { value: 'rgb', label: 'RGB Color' },
          { value: 'luma', label: 'Grayscale' },
          { value: 'alpha', label: 'Alpha Mask' },
          { value: 'r', label: 'Red' },
          { value: 'g', label: 'Green' },
          { value: 'b', label: 'Blue' },
        ],
        default: 'rgb',
      },
      { key: 'repeat', label: 'Repeat', type: 'range', min: 1, max: 8, step: 1, default: 1 },
    ],
  },
  levels: {
    type: 'levels',
    label: 'Levels',
    category: 'Filter',
    inputs: [{ id: 'in', label: 'In' }],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'inMin', label: 'In Min', type: 'range', min: 0, max: 0.95, step: 0.01, default: 0 },
      { key: 'inMax', label: 'In Max', type: 'range', min: 0.05, max: 1, step: 0.01, default: 1 },
      { key: 'gamma', label: 'Gamma', type: 'range', min: 0.2, max: 3, step: 0.05, default: 1 },
      { key: 'outMin', label: 'Out Min', type: 'range', min: 0, max: 1, step: 0.01, default: 0 },
      { key: 'outMax', label: 'Out Max', type: 'range', min: 0, max: 1, step: 0.01, default: 1 },
    ],
  },
  colorize: {
    type: 'colorize',
    label: 'Colorize',
    category: 'Filter',
    inputs: [{ id: 'in', label: 'In' }],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'colorA', label: 'Shadow', type: 'color', default: '#1f1814' },
      { key: 'colorB', label: 'Midtone', type: 'color', default: '#6b5340' },
      { key: 'colorC', label: 'Highlight', type: 'color', default: '#b89f82' },
      { key: 'midpoint', label: 'Midpoint', type: 'range', min: 0.1, max: 0.9, step: 0.02, default: 0.5 },
      { key: 'contrast', label: 'Contrast', type: 'range', min: 0.5, max: 2.5, step: 0.05, default: 1 },
    ],
  },
  blend: {
    type: 'blend',
    label: 'Blend',
    category: 'Filter',
    inputs: [
      { id: 'a', label: 'Base' },
      { id: 'b', label: 'Top' },
      { id: 'mask', label: 'Mask' },
    ],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        options: [
          { value: 'mix', label: 'Mix' },
          { value: 'add', label: 'Add' },
          { value: 'multiply', label: 'Multiply' },
          { value: 'screen', label: 'Screen' },
          { value: 'overlay', label: 'Overlay' },
          { value: 'max', label: 'Max' },
          { value: 'min', label: 'Min' },
          { value: 'subtract', label: 'Subtract' },
        ],
        default: 'mix',
      },
      { key: 'opacity', label: 'Opacity', type: 'range', min: 0, max: 1, step: 0.02, default: 0.5 },
    ],
  },
  warp: {
    type: 'warp',
    label: 'Warp',
    category: 'Filter',
    inputs: [
      { id: 'in', label: 'In' },
      { id: 'map', label: 'Warp Map' },
    ],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'intensity', label: 'Intensity', type: 'range', min: 0, max: 0.5, step: 0.01, default: 0.08 },
      { key: 'angle', label: 'Angle', type: 'range', min: 0, max: 360, step: 15, default: 0 },
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        options: [
          { value: 'gradient', label: 'Slope Gradient' },
          { value: 'directional', label: 'Directional' },
        ],
        default: 'gradient',
      },
    ],
  },
  blur: {
    type: 'blur',
    label: 'Blur',
    category: 'Filter',
    inputs: [{ id: 'in', label: 'In' }],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [{ key: 'radius', label: 'Radius', type: 'range', min: 0, max: 16, step: 0.5, default: 2 }],
  },
  invert: {
    type: 'invert',
    label: 'Invert',
    category: 'Filter',
    inputs: [{ id: 'in', label: 'In' }],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [{ key: 'amount', label: 'Amount', type: 'range', min: 0, max: 1, step: 0.05, default: 1 }],
  },
  transform: {
    type: 'transform',
    label: 'Transform',
    category: 'Filter',
    inputs: [{ id: 'in', label: 'In' }],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'scaleX', label: 'Repeat X', type: 'range', min: 1, max: 8, step: 1, default: 1 },
      { key: 'scaleY', label: 'Repeat Y', type: 'range', min: 1, max: 8, step: 1, default: 1 },
      { key: 'offsetX', label: 'Offset X', type: 'range', min: -1, max: 1, step: 0.05, default: 0 },
      { key: 'offsetY', label: 'Offset Y', type: 'range', min: -1, max: 1, step: 0.05, default: 0 },
      { key: 'rotate', label: 'Rotate', type: 'range', min: 0, max: 360, step: 90, default: 0 },
    ],
  },
  tile_sampler: {
    type: 'tile_sampler',
    label: 'Tile Sampler',
    category: 'Tiling',
    inputs: [
      { id: 'in', label: 'Pattern' },
      { id: 'mask', label: 'Mask' },
    ],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'tileX', label: 'Tile X', type: 'range', min: 1, max: 12, step: 1, default: 4 },
      { key: 'tileY', label: 'Tile Y', type: 'range', min: 1, max: 12, step: 1, default: 4 },
      { key: 'offset', label: 'Offset', type: 'range', min: 0, max: 0.5, step: 0.05, default: 0 },
      { key: 'scale', label: 'Scale', type: 'range', min: 0.3, max: 1.5, step: 0.05, default: 0.9 },
      { key: 'scaleRand', label: 'Scale Rand', type: 'range', min: 0, max: 0.6, step: 0.05, default: 0.15 },
      { key: 'rotRand', label: 'Rot Rand', type: 'range', min: 0, max: 1, step: 0.05, default: 0.25 },
      { key: 'posRand', label: 'Pos Rand', type: 'range', min: 0, max: 0.5, step: 0.05, default: 0.15 },
      { key: 'lumRand', label: 'Lum Rand', type: 'range', min: 0, max: 0.8, step: 0.05, default: 0.2 },
      {
        key: 'blendMode',
        label: 'Blend Mode',
        type: 'select',
        options: [
          { value: 'max', label: 'Max' },
          { value: 'alpha', label: 'Alpha Over' },
          { value: 'add', label: 'Add' },
        ],
        default: 'max',
      },
      { key: 'seed', label: 'Seed', type: 'range', min: 0, max: 999, step: 1, default: 1 },
    ],
  },
  make_tileable: {
    type: 'make_tileable',
    label: 'Make Tileable',
    category: 'Tiling',
    inputs: [{ id: 'in', label: 'In' }],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        options: [
          { value: 'blend', label: 'Toroidal Blend' },
          { value: 'mirror', label: 'Mirror Fold' },
        ],
        default: 'blend',
      },
      { key: 'blendWidth', label: 'Blend Width', type: 'range', min: 0.05, max: 0.5, step: 0.02, default: 0.25 },
      { key: 'offset', label: 'Offset', type: 'range', min: 0, max: 0.5, step: 0.05, default: 0.5 },
    ],
  },
  hex_tile: {
    type: 'hex_tile',
    label: 'Hex Tile',
    category: 'Tiling',
    inputs: [{ id: 'in', label: 'In' }],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'scale', label: 'Scale', type: 'range', min: 1, max: 8, step: 1, default: 2 },
      { key: 'rotRand', label: 'Rot Rand', type: 'range', min: 0, max: 1, step: 0.05, default: 0.5 },
      { key: 'blend', label: 'Blend', type: 'range', min: 0.05, max: 0.5, step: 0.05, default: 0.25 },
      { key: 'seed', label: 'Seed', type: 'range', min: 0, max: 999, step: 1, default: 1 },
    ],
  },
  mirror_tile: {
    type: 'mirror_tile',
    label: 'Mirror Tile',
    category: 'Tiling',
    inputs: [{ id: 'in', label: 'In' }],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'tileX', label: 'Tile X', type: 'range', min: 1, max: 8, step: 1, default: 2 },
      { key: 'tileY', label: 'Tile Y', type: 'range', min: 1, max: 8, step: 1, default: 2 },
      {
        key: 'mirrorX',
        label: 'Mirror X',
        type: 'select',
        options: [
          { value: 'none', label: 'None' },
          { value: 'alt', label: 'Alternating' },
          { value: 'sym', label: 'Symmetric' },
        ],
        default: 'alt',
      },
      {
        key: 'mirrorY',
        label: 'Mirror Y',
        type: 'select',
        options: [
          { value: 'none', label: 'None' },
          { value: 'alt', label: 'Alternating' },
          { value: 'sym', label: 'Symmetric' },
        ],
        default: 'alt',
      },
      { key: 'offsetX', label: 'Offset X', type: 'range', min: -1, max: 1, step: 0.05, default: 0 },
      { key: 'offsetY', label: 'Offset Y', type: 'range', min: -1, max: 1, step: 0.05, default: 0 },
    ],
  },
  normal: {
    type: 'normal',
    label: 'Normal Map',
    category: 'PBR',
    inputs: [{ id: 'in', label: 'Height' }],
    outputs: [{ id: 'out', label: 'Normal' }],
    params: [
      { key: 'strength', label: 'Strength', type: 'range', min: 0.1, max: 16, step: 0.1, default: 4 },
      {
        key: 'invertY',
        label: 'Invert Y',
        type: 'select',
        options: [
          { value: 'no', label: 'OpenGL (+Y)' },
          { value: 'yes', label: 'DirectX (-Y)' },
        ],
        default: 'no',
      },
    ],
  },
  ao: {
    type: 'ao',
    label: 'Ambient Occlusion',
    category: 'PBR',
    inputs: [{ id: 'in', label: 'Height' }],
    outputs: [{ id: 'out', label: 'AO' }],
    params: [
      { key: 'radius', label: 'Radius', type: 'range', min: 1, max: 24, step: 1, default: 8 },
      { key: 'strength', label: 'Strength', type: 'range', min: 0, max: 3, step: 0.1, default: 1.2 },
    ],
  },
  curvature: {
    type: 'curvature',
    label: 'Curvature',
    category: 'PBR',
    inputs: [{ id: 'in', label: 'Height' }],
    outputs: [{ id: 'out', label: 'Curvature' }],
    params: [
      { key: 'radius', label: 'Radius', type: 'range', min: 1, max: 8, step: 1, default: 2 },
      { key: 'contrast', label: 'Contrast', type: 'range', min: 0.5, max: 8, step: 0.25, default: 2.5 },
    ],
  },
  output: {
    type: 'output',
    label: 'PBR Output',
    category: 'Output',
    inputs: [
      { id: 'albedo', label: 'Albedo' },
      { id: 'normal', label: 'Normal' },
      { id: 'roughness', label: 'Roughness' },
      { id: 'ao', label: 'AO' },
      { id: 'height', label: 'Height' },
    ],
    outputs: [],
    params: [
      { key: 'roughnessDefault', label: 'Default Rough', type: 'range', min: 0, max: 1, step: 0.05, default: 0.75 },
      { key: 'aoDefault', label: 'Default AO', type: 'range', min: 0, max: 1, step: 0.05, default: 1.0 },
    ],
  },
};

export function getDefaultParams(nodeType: TextureNodeType): Record<string, number | string> {
  const def = NODE_DEFS[nodeType];
  const out: Record<string, number | string> = {};
  for (const p of def.params) out[p.key] = p.default;
  return out;
}

export function createTextureNode(
  nodeType: TextureNodeType,
  position: { x: number; y: number },
  paramOverrides?: Record<string, number | string>,
  id?: string
): TextureGraphNode {
  const def = NODE_DEFS[nodeType];
  return {
    id: id || `n_${nodeType}_${Math.random().toString(36).slice(2, 8)}`,
    type: 'textureNode',
    position,
    data: {
      nodeType,
      label: def.label,
      params: { ...getDefaultParams(nodeType), ...(paramOverrides || {}) },
    },
  };
}

function mkEdge(
  source: string,
  target: string,
  targetHandle: string,
  sourceHandle = 'out'
): TextureGraphEdge {
  return {
    id: `e_${source}_${sourceHandle}__${target}_${targetHandle}`,
    source,
    sourceHandle,
    target,
    targetHandle,
  };
}

/* ============================================================================
   TEMPLATES
   ============================================================================ */

export const TEXTURE_TEMPLATES: Record<
  string,
  () => { nodes: TextureGraphNode[]; edges: TextureGraphEdge[] }
> = {
  'Oak Bark': () => {
    const nodes: TextureGraphNode[] = [
      createTextureNode('fibers', { x: 40, y: 40 }, { scaleX: 18, scaleY: 3, warp: 0.45, contrast: 1.6, seed: 3 }, 'n_fibers'),
      createTextureNode('simplex', { x: 40, y: 290 }, { scale: 6, octaves: 5, persistence: 0.55, mode: 'fbm', seed: 11 }, 'n_simplex'),
      createTextureNode('voronoi', { x: 40, y: 540 }, { scale: 8, jitter: 0.72, mode: 'f2mf1', seed: 7 }, 'n_voronoi'),
      createTextureNode('warp', { x: 320, y: 60 }, { intensity: 0.06, mode: 'gradient' }, 'n_warp'),
      createTextureNode('blend', { x: 600, y: 180 }, { mode: 'multiply', opacity: 0.55 }, 'n_blend_h'),
      createTextureNode('levels', { x: 880, y: 180 }, { inMin: 0.08, inMax: 0.88, gamma: 1.1 }, 'n_levels_h'),
      createTextureNode(
        'colorize',
        { x: 1160, y: 20 },
        { colorA: '#24170f', colorB: '#593d29', colorC: '#8e6c4f', midpoint: 0.52, contrast: 1.1 },
        'n_color'
      ),
      createTextureNode('normal', { x: 1160, y: 240 }, { strength: 6.0, invertY: 'no' }, 'n_normal'),
      createTextureNode('levels', { x: 1160, y: 460 }, { inMin: 0, inMax: 1, gamma: 1, outMin: 0.94, outMax: 0.62 }, 'n_rough'),
      createTextureNode('ao', { x: 1160, y: 680 }, { radius: 10, strength: 1.4 }, 'n_ao'),
      createTextureNode('output', { x: 1460, y: 240 }, {}, 'n_out'),
    ];
    const edges: TextureGraphEdge[] = [
      mkEdge('n_fibers', 'n_warp', 'in'),
      mkEdge('n_simplex', 'n_warp', 'map'),
      mkEdge('n_warp', 'n_blend_h', 'a'),
      mkEdge('n_voronoi', 'n_blend_h', 'b'),
      mkEdge('n_blend_h', 'n_levels_h', 'in'),
      mkEdge('n_levels_h', 'n_color', 'in'),
      mkEdge('n_levels_h', 'n_normal', 'in'),
      mkEdge('n_levels_h', 'n_rough', 'in'),
      mkEdge('n_levels_h', 'n_ao', 'in'),
      mkEdge('n_color', 'n_out', 'albedo'),
      mkEdge('n_normal', 'n_out', 'normal'),
      mkEdge('n_rough', 'n_out', 'roughness'),
      mkEdge('n_ao', 'n_out', 'ao'),
      mkEdge('n_levels_h', 'n_out', 'height'),
    ];
    return { nodes, edges };
  },

  'Granite Rock': () => {
    const nodes: TextureGraphNode[] = [
      createTextureNode('voronoi', { x: 40, y: 40 }, { scale: 5, jitter: 0.9, mode: 'f2mf1', seed: 19 }, 'n_voronoi'),
      createTextureNode('simplex', { x: 40, y: 290 }, { scale: 8, octaves: 6, persistence: 0.55, mode: 'ridged', seed: 5 }, 'n_simplex'),
      createTextureNode('voronoi', { x: 40, y: 540 }, { scale: 20, jitter: 0.95, mode: 'cell', seed: 23 }, 'n_speckle'),
      createTextureNode('warp', { x: 320, y: 110 }, { intensity: 0.05, mode: 'gradient' }, 'n_warp'),
      createTextureNode('blend', { x: 600, y: 180 }, { mode: 'mix', opacity: 0.55 }, 'n_blend_h'),
      createTextureNode('curvature', { x: 880, y: 20 }, { radius: 2, contrast: 3.0 }, 'n_curv'),
      createTextureNode('blend', { x: 880, y: 260 }, { mode: 'overlay', opacity: 0.35 }, 'n_blend_col'),
      createTextureNode(
        'colorize',
        { x: 1160, y: 40 },
        { colorA: '#35383d', colorB: '#6f7378', colorC: '#b0b3b6', midpoint: 0.5, contrast: 1.1 },
        'n_color'
      ),
      createTextureNode('normal', { x: 1160, y: 260 }, { strength: 5.5, invertY: 'no' }, 'n_normal'),
      createTextureNode('levels', { x: 1160, y: 480 }, { inMin: 0.1, inMax: 0.9, outMin: 0.55, outMax: 0.92 }, 'n_rough'),
      createTextureNode('ao', { x: 1160, y: 700 }, { radius: 10, strength: 1.3 }, 'n_ao'),
      createTextureNode('output', { x: 1460, y: 260 }, {}, 'n_out'),
    ];
    const edges: TextureGraphEdge[] = [
      mkEdge('n_voronoi', 'n_warp', 'in'),
      mkEdge('n_simplex', 'n_warp', 'map'),
      mkEdge('n_warp', 'n_blend_h', 'a'),
      mkEdge('n_simplex', 'n_blend_h', 'b'),
      mkEdge('n_blend_h', 'n_curv', 'in'),
      mkEdge('n_blend_h', 'n_blend_col', 'a'),
      mkEdge('n_speckle', 'n_blend_col', 'b'),
      mkEdge('n_blend_col', 'n_color', 'in'),
      mkEdge('n_blend_h', 'n_normal', 'in'),
      mkEdge('n_curv', 'n_rough', 'in'),
      mkEdge('n_blend_h', 'n_ao', 'in'),
      mkEdge('n_color', 'n_out', 'albedo'),
      mkEdge('n_normal', 'n_out', 'normal'),
      mkEdge('n_rough', 'n_out', 'roughness'),
      mkEdge('n_ao', 'n_out', 'ao'),
      mkEdge('n_blend_h', 'n_out', 'height'),
    ];
    return { nodes, edges };
  },

  'Mossy Stone': () => {
    const nodes: TextureGraphNode[] = [
      createTextureNode('simplex', { x: 40, y: 40 }, { scale: 6, octaves: 5, persistence: 0.5, mode: 'ridged', seed: 13 }, 'n_stone_n'),
      createTextureNode('voronoi', { x: 40, y: 290 }, { scale: 5, jitter: 0.85, mode: 'f2mf1', seed: 29 }, 'n_cracks'),
      createTextureNode('simplex', { x: 40, y: 540 }, { scale: 4, octaves: 5, persistence: 0.6, mode: 'fbm', seed: 42 }, 'n_moss_n'),
      createTextureNode('blend', { x: 320, y: 120 }, { mode: 'multiply', opacity: 0.65 }, 'n_stone_h'),
      createTextureNode('levels', { x: 320, y: 500 }, { inMin: 0.42, inMax: 0.62, gamma: 0.9 }, 'n_moss_mask'),
      createTextureNode(
        'colorize',
        { x: 600, y: 40 },
        { colorA: '#2e3136', colorB: '#666b70', colorC: '#989d9f', midpoint: 0.5 },
        'n_stone_col'
      ),
      createTextureNode(
        'colorize',
        { x: 600, y: 280 },
        { colorA: '#1e3315', colorB: '#3f6324', colorC: '#6d8f3a', midpoint: 0.5 },
        'n_moss_col'
      ),
      createTextureNode('blend', { x: 900, y: 120 }, { mode: 'mix', opacity: 0.95 }, 'n_albedo'),
      createTextureNode('blend', { x: 900, y: 360 }, { mode: 'mix', opacity: 0.45 }, 'n_final_h'),
      createTextureNode('normal', { x: 1180, y: 220 }, { strength: 5.0, invertY: 'no' }, 'n_normal'),
      createTextureNode('levels', { x: 1180, y: 440 }, { inMin: 0, inMax: 1, outMin: 0.65, outMax: 0.96 }, 'n_rough'),
      createTextureNode('ao', { x: 1180, y: 660 }, { radius: 9, strength: 1.3 }, 'n_ao'),
      createTextureNode('output', { x: 1480, y: 240 }, {}, 'n_out'),
    ];
    const edges: TextureGraphEdge[] = [
      mkEdge('n_stone_n', 'n_stone_h', 'a'),
      mkEdge('n_cracks', 'n_stone_h', 'b'),
      mkEdge('n_moss_n', 'n_moss_mask', 'in'),
      mkEdge('n_stone_h', 'n_stone_col', 'in'),
      mkEdge('n_moss_n', 'n_moss_col', 'in'),
      mkEdge('n_stone_col', 'n_albedo', 'a'),
      mkEdge('n_moss_col', 'n_albedo', 'b'),
      mkEdge('n_moss_mask', 'n_albedo', 'mask'),
      mkEdge('n_stone_h', 'n_final_h', 'a'),
      mkEdge('n_moss_n', 'n_final_h', 'b'),
      mkEdge('n_moss_mask', 'n_final_h', 'mask'),
      mkEdge('n_final_h', 'n_normal', 'in'),
      mkEdge('n_moss_mask', 'n_rough', 'in'),
      mkEdge('n_final_h', 'n_ao', 'in'),
      mkEdge('n_albedo', 'n_out', 'albedo'),
      mkEdge('n_normal', 'n_out', 'normal'),
      mkEdge('n_rough', 'n_out', 'roughness'),
      mkEdge('n_ao', 'n_out', 'ao'),
      mkEdge('n_final_h', 'n_out', 'height'),
    ];
    return { nodes, edges };
  },

  'Brick Wall': () => {
    const nodes: TextureGraphNode[] = [
      createTextureNode(
        'brick',
        { x: 40, y: 40 },
        { cols: 4, rows: 8, offset: 0.5, mortarSize: 0.04, bevel: 0.08, variation: 0.45, seed: 3 },
        'n_brick'
      ),
      createTextureNode(
        'musgrave',
        { x: 40, y: 310 },
        { mode: 'hetero', scale: 6, octaves: 5, dimension: 0.75, lacunarity: 2, offset: 1.0, seed: 11 },
        'n_musgrave'
      ),
      createTextureNode(
        'simplex',
        { x: 40, y: 580 },
        { scale: 12, octaves: 5, persistence: 0.55, mode: 'fbm', seed: 19 },
        'n_detail'
      ),
      createTextureNode('warp', { x: 340, y: 90 }, { intensity: 0.02, mode: 'gradient' }, 'n_warp'),
      createTextureNode('blend', { x: 640, y: 200 }, { mode: 'multiply', opacity: 0.3 }, 'n_blend_h'),
      createTextureNode('levels', { x: 920, y: 200 }, { inMin: 0.02, inMax: 0.95, gamma: 1.05 }, 'n_levels_h'),
      createTextureNode(
        'colorize',
        { x: 1200, y: 20 },
        { colorA: '#3a322d', colorB: '#8a4633', colorC: '#b8684a', midpoint: 0.42, contrast: 1.15 },
        'n_color'
      ),
      createTextureNode('normal', { x: 1200, y: 240 }, { strength: 6.5, invertY: 'no' }, 'n_normal'),
      createTextureNode('levels', { x: 1200, y: 460 }, { inMin: 0, inMax: 1, gamma: 1, outMin: 0.92, outMax: 0.65 }, 'n_rough'),
      createTextureNode('ao', { x: 1200, y: 680 }, { radius: 10, strength: 1.5 }, 'n_ao'),
      createTextureNode('output', { x: 1500, y: 240 }, {}, 'n_out'),
    ];
    const edges: TextureGraphEdge[] = [
      mkEdge('n_brick', 'n_warp', 'in'),
      mkEdge('n_musgrave', 'n_warp', 'map'),
      mkEdge('n_warp', 'n_blend_h', 'a'),
      mkEdge('n_detail', 'n_blend_h', 'b'),
      mkEdge('n_blend_h', 'n_levels_h', 'in'),
      mkEdge('n_levels_h', 'n_color', 'in'),
      mkEdge('n_levels_h', 'n_normal', 'in'),
      mkEdge('n_levels_h', 'n_rough', 'in'),
      mkEdge('n_levels_h', 'n_ao', 'in'),
      mkEdge('n_color', 'n_out', 'albedo'),
      mkEdge('n_normal', 'n_out', 'normal'),
      mkEdge('n_rough', 'n_out', 'roughness'),
      mkEdge('n_ao', 'n_out', 'ao'),
      mkEdge('n_levels_h', 'n_out', 'height'),
    ];
    return { nodes, edges };
  },

  'Woven Fabric': () => {
    const nodes: TextureGraphNode[] = [
      createTextureNode(
        'weave',
        { x: 40, y: 40 },
        { scaleX: 8, scaleY: 8, width: 0.78, depth: 0.55, roundness: 0.7 },
        'n_weave'
      ),
      createTextureNode(
        'fibers',
        { x: 40, y: 310 },
        { scaleX: 24, scaleY: 4, warp: 0.25, contrast: 1.3, seed: 5 },
        'n_fibers'
      ),
      createTextureNode(
        'mirror_tile',
        { x: 340, y: 310 },
        { tileX: 2, tileY: 2, mirrorX: 'alt', mirrorY: 'alt', offsetX: 0, offsetY: 0 },
        'n_tile'
      ),
      createTextureNode('blend', { x: 640, y: 140 }, { mode: 'multiply', opacity: 0.25 }, 'n_blend_h'),
      createTextureNode(
        'colorize',
        { x: 940, y: 20 },
        { colorA: '#1c2430', colorB: '#485b73', colorC: '#8397ad', midpoint: 0.5, contrast: 1.1 },
        'n_color'
      ),
      createTextureNode('normal', { x: 940, y: 240 }, { strength: 5.0, invertY: 'no' }, 'n_normal'),
      createTextureNode('levels', { x: 940, y: 460 }, { inMin: 0, inMax: 1, gamma: 1, outMin: 0.95, outMax: 0.72 }, 'n_rough'),
      createTextureNode('ao', { x: 940, y: 680 }, { radius: 6, strength: 1.4 }, 'n_ao'),
      createTextureNode('output', { x: 1260, y: 240 }, {}, 'n_out'),
    ];
    const edges: TextureGraphEdge[] = [
      mkEdge('n_fibers', 'n_tile', 'in'),
      mkEdge('n_weave', 'n_blend_h', 'a'),
      mkEdge('n_tile', 'n_blend_h', 'b'),
      mkEdge('n_blend_h', 'n_color', 'in'),
      mkEdge('n_blend_h', 'n_normal', 'in'),
      mkEdge('n_blend_h', 'n_rough', 'in'),
      mkEdge('n_blend_h', 'n_ao', 'in'),
      mkEdge('n_color', 'n_out', 'albedo'),
      mkEdge('n_normal', 'n_out', 'normal'),
      mkEdge('n_rough', 'n_out', 'roughness'),
      mkEdge('n_ao', 'n_out', 'ao'),
      mkEdge('n_blend_h', 'n_out', 'height'),
    ];
    return { nodes, edges };
  },

  'Blank Graph': () => {
    const nodes: TextureGraphNode[] = [
      createTextureNode('output', { x: 520, y: 200 }, {}, 'n_out'),
    ];
    return { nodes, edges: [] };
  },
};

/* ============================================================================
   DAG TOPOLOGICAL SORT
   ============================================================================ */

export function topoSortNodes(nodes: TextureGraphNode[], edges: TextureGraphEdge[]): TextureGraphNode[] {
  const byId = new Map<string, TextureGraphNode>();
  const inDeg = new Map<string, number>();
  const adj = new Map<string, string[]>();

  for (const n of nodes) {
    byId.set(n.id, n);
    inDeg.set(n.id, 0);
    adj.set(n.id, []);
  }

  for (const e of edges) {
    if (!byId.has(e.source) || !byId.has(e.target) || e.source === e.target) continue;
    adj.get(e.source)!.push(e.target);
    inDeg.set(e.target, (inDeg.get(e.target) || 0) + 1);
  }

  const queue: string[] = [];
  for (const n of nodes) {
    if ((inDeg.get(n.id) || 0) === 0) queue.push(n.id);
  }

  const ordered: TextureGraphNode[] = [];
  const visited = new Set<string>();

  while (queue.length > 0) {
    const id = queue.shift()!;
    if (visited.has(id)) continue;
    visited.add(id);
    const node = byId.get(id);
    if (node) ordered.push(node);
    for (const next of adj.get(id) || []) {
      const deg = (inDeg.get(next) || 0) - 1;
      inDeg.set(next, deg);
      if (deg <= 0 && !visited.has(next)) queue.push(next);
    }
  }

  // Safely append any remaining nodes involved in cycles
  for (const n of nodes) {
    if (!visited.has(n.id)) ordered.push(n);
  }

  return ordered;
}

/* ============================================================================
   SHARED HELPERS
   ============================================================================ */

function parseHexRGB(hex: unknown): [number, number, number] {
  const s = typeof hex === 'string' ? hex.trim() : '';
  const m6 = /^#?([0-9a-f]{6})$/i.exec(s);
  if (m6) {
    const v = parseInt(m6[1], 16);
    return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
  }
  const m3 = /^#?([0-9a-f]{3})$/i.exec(s);
  if (m3) {
    const h = m3[1];
    return [
      parseInt(h[0] + h[0], 16) / 255,
      parseInt(h[1] + h[1], 16) / 255,
      parseInt(h[2] + h[2], 16) / 255,
    ];
  }
  return [0.5, 0.5, 0.5];
}

function numParam(params: Record<string, number | string> | undefined, key: string, fallback: number): number {
  const v = params?.[key];
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function strParam(params: Record<string, number | string> | undefined, key: string, fallback: string): string {
  const v = params?.[key];
  return typeof v === 'string' ? v : fallback;
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function makeSolidCanvas(size: number, r: number, g: number, b: number, a = 255): HTMLCanvasElement {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = `rgba(${r},${g},${b},${a / 255})`;
    ctx.fillRect(0, 0, size, size);
  }
  return c;
}

function canvasThumbUrl(src: HTMLCanvasElement, thumbSize = 128): string {
  if (src.width <= thumbSize && src.height <= thumbSize) {
    return src.toDataURL('image/png');
  }
  const c = makeCanvas(thumbSize, thumbSize);
  const ctx = c.getContext('2d');
  if (ctx) ctx.drawImage(src, 0, 0, thumbSize, thumbSize);
  return c.toDataURL('image/png');
}

/* ============================================================================
   IMAGE CACHE & PRELOADING
   ============================================================================ */

interface CachedImageEntry {
  status: 'loading' | 'ready' | 'error';
  width: number;
  height: number;
  rgba: Uint8ClampedArray | null;
  canvas: HTMLCanvasElement | null;
  listeners: Set<() => void>;
}

const imageCache = new Map<string, CachedImageEntry>();

export function registerCachedImageData(
  src: string,
  width: number,
  height: number,
  rgba: Uint8ClampedArray,
  canvas: HTMLCanvasElement | null = null
): void {
  if (!src) return;
  const existing = imageCache.get(src);
  const listeners = existing?.listeners || new Set<() => void>();
  imageCache.set(src, {
    status: 'ready',
    width,
    height,
    rgba,
    canvas,
    listeners: new Set(),
  });
  for (const fn of listeners) {
    try {
      fn();
    } catch {}
  }
}

function getCachedImage(src: string, onReady?: () => void): CachedImageEntry | null {
  if (!src) return null;
  const existing = imageCache.get(src);
  if (existing) {
    if (existing.status === 'loading' && onReady) {
      existing.listeners.add(onReady);
    }
    return existing;
  }

  const entry: CachedImageEntry = {
    status: 'loading',
    width: 0,
    height: 0,
    rgba: null,
    canvas: null,
    listeners: new Set(),
  };
  if (onReady) entry.listeners.add(onReady);
  imageCache.set(src, entry);

  if (typeof Image === 'undefined') {
    entry.status = 'error';
    const fns = Array.from(entry.listeners);
    entry.listeners.clear();
    for (const fn of fns) {
      try {
        fn();
      } catch {}
    }
    return entry;
  }

  const img = new Image();
  if (/^https?:/i.test(src)) {
    img.crossOrigin = 'anonymous';
  }
  img.onload = () => {
    try {
      const natW = Math.max(1, img.naturalWidth || img.width || 1);
      const natH = Math.max(1, img.naturalHeight || img.height || 1);
      const maxDim = 2048;
      const scale = Math.min(1, maxDim / Math.max(natW, natH));
      const w = Math.max(1, Math.round(natW * scale));
      const h = Math.max(1, Math.round(natH * scale));
      let canvas: HTMLCanvasElement | null = null;
      let rgba: Uint8ClampedArray | null = null;
      if (typeof document !== 'undefined') {
        canvas = makeCanvas(w, h);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          rgba = ctx.getImageData(0, 0, w, h).data;
        }
      }
      entry.width = w;
      entry.height = h;
      entry.canvas = canvas;
      entry.rgba = rgba;
      entry.status = rgba ? 'ready' : 'error';
    } catch {
      entry.status = 'error';
    }
    const fns = Array.from(entry.listeners);
    entry.listeners.clear();
    for (const fn of fns) {
      try {
        fn();
      } catch {}
    }
  };
  img.onerror = () => {
    entry.status = 'error';
    const fns = Array.from(entry.listeners);
    entry.listeners.clear();
    for (const fn of fns) {
      try {
        fn();
      } catch {}
    }
  };
  img.src = src;
  return entry;
}

export function preloadGraphImages(nodes: TextureGraphNode[]): Promise<void> {
  const pending: Promise<void>[] = [];
  for (const node of nodes) {
    if (node.data?.nodeType !== 'image') continue;
    const src = strParam(node.data?.params, 'src', '');
    if (!src) continue;
    const cached = getCachedImage(src);
    if (cached && cached.status === 'loading') {
      pending.push(
        new Promise<void>((resolve) => {
          cached.listeners.add(resolve);
        })
      );
    }
  }
  return pending.length ? Promise.all(pending).then(() => undefined) : Promise.resolve();
}

/* ============================================================================
   WEBGL2 SHADER LIBRARY (ALL GENERATORS & FILTERS SEAMLESSLY TILEABLE)
   ============================================================================ */

const VS_QUAD = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const GLSL_NOISE_COMMON = `
vec2 hash22(ivec2 p, ivec2 period, int seed) {
  int px = ((p.x % period.x) + period.x) % period.x;
  int py = ((p.y % period.y) + period.y) % period.y;
  uint h1 = uint(px) * 1597334677u ^ uint(py) * 3812015801u ^ uint(seed) * 2654435761u + 17u;
  h1 = (h1 ^ (h1 >> 15u)) * 0x85ebca6bu;
  h1 = (h1 ^ (h1 >> 13u)) * 0xc2b2ae35u;
  h1 = h1 ^ (h1 >> 16u);
  uint h2 = uint(py) * 1597334677u ^ uint(px) * 3812015801u ^ uint(seed + 131) * 2246822519u + 31u;
  h2 = (h2 ^ (h2 >> 15u)) * 0x85ebca6bu;
  h2 = (h2 ^ (h2 >> 13u)) * 0xc2b2ae35u;
  h2 = h2 ^ (h2 >> 16u);
  return vec2(float(h1 & 0x00ffffffu), float(h2 & 0x00ffffffu)) / float(0x01000000u);
}

float periodicGradNoise(vec2 uv, ivec2 period, int seed) {
  vec2 p = fract(uv) * vec2(period);
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);

  float a0 = hash22(i + ivec2(0, 0), period, seed).x * 6.2831853;
  float a1 = hash22(i + ivec2(1, 0), period, seed).x * 6.2831853;
  float a2 = hash22(i + ivec2(0, 1), period, seed).x * 6.2831853;
  float a3 = hash22(i + ivec2(1, 1), period, seed).x * 6.2831853;

  float n00 = dot(vec2(cos(a0), sin(a0)), f - vec2(0.0, 0.0));
  float n10 = dot(vec2(cos(a1), sin(a1)), f - vec2(1.0, 0.0));
  float n01 = dot(vec2(cos(a2), sin(a2)), f - vec2(0.0, 1.0));
  float n11 = dot(vec2(cos(a3), sin(a3)), f - vec2(1.0, 1.0));

  return mix(mix(n00, n10, u.x), mix(n01, n11, u.x), u.y) * 0.70710678 + 0.5;
}
`;

const FS_SIMPLEX = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform float u_scale;
uniform int u_octaves;
uniform float u_persistence;
uniform float u_lacunarity;
uniform int u_mode; // 0=fbm, 1=ridged, 2=turbulence
uniform int u_seed;
uniform float u_size;
${GLSL_NOISE_COMMON}
void main() {
  int basePeriod = max(1, int(round(u_scale)));
  int lac = max(1, int(round(u_lacunarity)));
  float sum = 0.0;
  float amp = 1.0;
  float norm = 0.0;
  int period = basePeriod;
  for (int o = 0; o < 8; o++) {
    if (o >= u_octaves) break;
    float nyq = o == 0 ? 1.0 : clamp(1.0 - (float(period) / (u_size * 0.5) - 0.5) * 2.0, 0.0, 1.0);
    if (o > 0 && nyq <= 0.0) break;
    float n = periodicGradNoise(v_uv, ivec2(period), u_seed + o * 97);
    if (u_mode == 1) {
      float r = 1.0 - abs(n * 2.0 - 1.0);
      n = r * r;
    } else if (u_mode == 2) {
      n = abs(n * 2.0 - 1.0);
    }
    float w = amp * nyq;
    sum += n * w;
    norm += w;
    amp *= u_persistence;
    period = min(2048, period * lac);
  }
  float v = clamp(sum / max(norm, 0.0001), 0.0, 1.0);
  outColor = vec4(vec3(v), 1.0);
}
`;

const FS_VORONOI = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform float u_scale;
uniform float u_jitter;
uniform int u_mode; // 0=f1, 1=f2mf1, 2=edge, 3=cell
uniform int u_seed;
${GLSL_NOISE_COMMON}
void main() {
  int p = max(1, int(round(u_scale)));
  ivec2 period = ivec2(p);
  vec2 x = fract(v_uv) * vec2(period);
  ivec2 n = ivec2(floor(x));
  vec2 f = fract(x);

  float md1 = 8.0;
  float md2 = 8.0;
  vec2 mr = vec2(0.0);
  ivec2 bestG = ivec2(0);
  float cellVal = 0.0;

  for (int j = -2; j <= 2; j++) {
    for (int i = -2; i <= 2; i++) {
      ivec2 g = ivec2(i, j);
      vec2 rnd = hash22(n + g, period, u_seed);
      vec2 o = 0.5 + (rnd - 0.5) * u_jitter;
      vec2 r = vec2(g) - f + o;
      float d = dot(r, r);
      if (d < md1) {
        md2 = md1;
        md1 = d;
        mr = r;
        bestG = g;
        cellVal = rnd.x;
      } else if (d < md2) {
        md2 = d;
      }
    }
  }

  float val = 0.0;
  if (u_mode == 0) {
    val = clamp(sqrt(md1), 0.0, 1.0);
  } else if (u_mode == 1) {
    val = clamp(sqrt(md2) - sqrt(md1), 0.0, 1.0);
  } else if (u_mode == 2) {
    float md = 8.0;
    for (int j = -2; j <= 2; j++) {
      for (int i = -2; i <= 2; i++) {
        ivec2 g = bestG + ivec2(i, j);
        vec2 rnd = hash22(n + g, period, u_seed);
        vec2 o = 0.5 + (rnd - 0.5) * u_jitter;
        vec2 r = vec2(g) - f + o;
        if (dot(mr - r, mr - r) > 0.00001) {
          md = min(md, dot(0.5 * (mr + r), normalize(r - mr)));
        }
      }
    }
    md = clamp(md, 0.0, 1.0);
    val = md;
  } else {
    val = cellVal;
  }
  outColor = vec4(vec3(val), 1.0);
}
`;

const FS_FIBERS = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform float u_scaleX;
uniform float u_scaleY;
uniform float u_warp;
uniform float u_contrast;
uniform int u_seed;
uniform float u_size;
${GLSL_NOISE_COMMON}
void main() {
  int px = max(1, int(round(u_scaleX)));
  int py = max(1, int(round(u_scaleY)));
  float w1 = periodicGradNoise(v_uv, ivec2(2, max(1, py)), u_seed + 17) - 0.5;
  float w2 = periodicGradNoise(v_uv, ivec2(4, max(2, py * 2)), u_seed + 53) - 0.5;
  vec2 uv = fract(vec2(v_uv.x + (w1 * 0.7 + w2 * 0.3) * u_warp * 0.25, v_uv.y));

  float nyq2 = clamp(1.0 - (float(max(px * 2, py * 2)) / (u_size * 0.5) - 0.5) * 2.0, 0.0, 1.0);
  float nyq3 = clamp(1.0 - (float(max(px * 4, py * 4)) / (u_size * 0.5) - 0.5) * 2.0, 0.0, 1.0);
  float wt1 = 0.55;
  float wt2 = 0.30 * nyq2;
  float wt3 = 0.15 * nyq3;

  float n1 = periodicGradNoise(uv, ivec2(px, py), u_seed);
  float n2 = nyq2 > 0.0 ? periodicGradNoise(uv, ivec2(min(1024, px * 2), min(1024, py * 2)), u_seed + 97) : 0.0;
  float n3 = nyq3 > 0.0 ? periodicGradNoise(uv, ivec2(min(1024, px * 4), min(1024, py * 4)), u_seed + 193) : 0.0;
  float f = (n1 * wt1 + n2 * wt2 + n3 * wt3) / (wt1 + wt2 + wt3);
  f = clamp((f - 0.5) * u_contrast + 0.5, 0.0, 1.0);
  outColor = vec4(vec3(f), 1.0);
}
`;

const FS_GRADIENT = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform int u_mode; // 0=linear, 1=radial, 2=mirror_x, 3=mirror_y
uniform float u_angle;
uniform float u_repeat;
uniform float u_smooth;
void main() {
  float rep = max(1.0, round(u_repeat));
  float t = 0.0;
  if (u_mode == 0) {
    float a = radians(u_angle);
    vec2 dir = vec2(cos(a), sin(a));
    if (rep > 1.0) {
      vec2 kv = round(dir * rep);
      if (dot(kv, kv) < 0.5) kv = vec2(1.0, 0.0);
      t = fract(dot(v_uv, kv));
    } else {
      float span = max(0.001, abs(dir.x) + abs(dir.y));
      t = clamp(dot(v_uv - 0.5, dir) / span + 0.5, 0.0, 1.0);
    }
  } else if (u_mode == 1) {
    vec2 p = fract(v_uv * rep) - 0.5;
    t = 1.0 - clamp(length(p) * 2.0, 0.0, 1.0);
  } else if (u_mode == 2) {
    t = 1.0 - abs(2.0 * fract(v_uv.x * rep) - 1.0);
  } else {
    t = 1.0 - abs(2.0 * fract(v_uv.y * rep) - 1.0);
  }
  float sm = t * t * (3.0 - 2.0 * t);
  t = clamp(mix(t, sm, u_smooth), 0.0, 1.0);
  outColor = vec4(vec3(t), 1.0);
}
`;

const FS_SHAPE = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform int u_shape; // 0=circle, 1=polygon, 2=grid, 3=brick, 4=stripes
uniform float u_repeat;
uniform float u_size;
uniform float u_softness;
uniform float u_sides;
uniform vec2 u_texel;
void main() {
  float rep = max(1.0, round(u_repeat));
  float soft = max(u_texel.x * rep * 1.5, u_softness);
  float val = 0.0;
  if (u_shape == 0) {
    vec2 p = fract(v_uv * rep) - 0.5;
    float d = length(p) * 2.0;
    val = 1.0 - smoothstep(u_size - soft, u_size + soft, d);
  } else if (u_shape == 1) {
    vec2 p = (fract(v_uv * rep) - 0.5) * 2.0;
    float n = max(3.0, round(u_sides));
    float len = length(p);
    float d = 0.0;
    if (len >= 1e-5) {
      float a = atan(p.x, p.y) + 3.14159265;
      float r = 6.28318530 / n;
      d = cos(floor(0.5 + a / r) * r - a) * len;
    }
    float inR = u_size * cos(3.14159265 / n);
    val = 1.0 - smoothstep(inR - soft, inR + soft, d);
  } else if (u_shape == 2) {
    if (u_size >= 0.999) {
      val = 1.0;
    } else {
      vec2 p = fract(v_uv * rep);
      float edge = min(min(p.x, 1.0 - p.x), min(p.y, 1.0 - p.y)) * 2.0;
      float thr = 1.0 - u_size;
      float lo = max(0.0, thr - soft);
      float hi = max(lo + 0.001, min(1.0, thr + soft));
      val = thr <= 0.001 ? 1.0 : smoothstep(lo, hi, edge);
    }
  } else if (u_shape == 3) {
    if (u_size >= 0.999) {
      val = 1.0;
    } else {
      float rows = rep * 2.0;
      vec2 st = vec2(v_uv.x * rep, v_uv.y * rows);
      float row = floor(st.y);
      st.x += mod(row, 2.0) * 0.5;
      vec2 p = fract(st);
      float ex = min(p.x, 1.0 - p.x) * 4.0;
      float ey = min(p.y, 1.0 - p.y) * 2.0;
      float edge = min(ex, ey);
      float thr = 1.0 - u_size;
      float lo = max(0.0, thr - soft);
      float hi = max(lo + 0.001, min(1.0, thr + soft));
      val = thr <= 0.001 ? 1.0 : smoothstep(lo, hi, edge);
    }
  } else {
    vec2 p = fract(v_uv * rep);
    float d = abs(p.x - 0.5) * 2.0;
    val = 1.0 - smoothstep(u_size - soft, u_size + soft, d);
  }
  outColor = vec4(vec3(clamp(val, 0.0, 1.0)), 1.0);
}
`;

const FS_LEVELS = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform float u_inMin;
uniform float u_inMax;
uniform float u_gamma;
uniform float u_outMin;
uniform float u_outMax;
void main() {
  vec4 c = texture(u_in, v_uv);
  float span = max(0.0001, u_inMax - u_inMin);
  vec3 t = clamp((c.rgb - u_inMin) / span, 0.0, 1.0);
  float invG = 1.0 / max(0.05, u_gamma);
  t = vec3(
    t.r <= 0.0 ? 0.0 : pow(t.r, invG),
    t.g <= 0.0 ? 0.0 : pow(t.g, invG),
    t.b <= 0.0 ? 0.0 : pow(t.b, invG)
  );
  vec3 res = mix(vec3(u_outMin), vec3(u_outMax), t);
  outColor = vec4(clamp(res, 0.0, 1.0), c.a);
}
`;

const FS_COLORIZE = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform vec3 u_colorA;
uniform vec3 u_colorB;
uniform vec3 u_colorC;
uniform float u_midpoint;
uniform float u_contrast;
void main() {
  vec4 c = texture(u_in, v_uv);
  float lum = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  lum = clamp((lum - 0.5) * u_contrast + 0.5, 0.0, 1.0);
  float mid = clamp(u_midpoint, 0.05, 0.95);
  vec3 col = lum < mid
    ? mix(u_colorA, u_colorB, lum / mid)
    : mix(u_colorB, u_colorC, (lum - mid) / (1.0 - mid));
  outColor = vec4(col, c.a);
}
`;

const FS_BLEND = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_a;
uniform sampler2D u_b;
uniform sampler2D u_mask;
uniform int u_hasA;
uniform int u_hasB;
uniform int u_hasMask;
uniform int u_mode;
uniform float u_opacity;
void main() {
  if (u_hasA == 0 && u_hasB == 0) {
    outColor = vec4(0.5, 0.5, 0.5, 1.0);
    return;
  }
  if (u_hasA == 0 && u_hasB == 1) {
    outColor = texture(u_b, v_uv);
    return;
  }
  if (u_hasA == 1 && u_hasB == 0) {
    outColor = texture(u_a, v_uv);
    return;
  }
  vec4 ca = texture(u_a, v_uv);
  vec4 cb = texture(u_b, v_uv);
  float m = u_hasMask == 1 ? dot(texture(u_mask, v_uv).rgb, vec3(0.299, 0.587, 0.114)) : 1.0;
  float sa = clamp(u_opacity * m, 0.0, 1.0) * cb.a;
  float outA = clamp(ca.a + sa * (1.0 - ca.a), 0.0, 1.0);
  if (u_mode == 0) {
    vec3 outRgb = outA > 0.0001
      ? (ca.rgb * ca.a * (1.0 - sa) + cb.rgb * sa) / outA
      : vec3(0.0);
    outColor = vec4(clamp(outRgb, 0.0, 1.0), outA);
    return;
  }
  vec3 a = ca.rgb;
  vec3 b = cb.rgb;
  vec3 blended = b;
  if (u_mode == 1) blended = min(vec3(1.0), a + b);
  else if (u_mode == 2) blended = a * b;
  else if (u_mode == 3) blended = 1.0 - (1.0 - a) * (1.0 - b);
  else if (u_mode == 4) {
    vec3 lo = 2.0 * a * b;
    vec3 hi = 1.0 - 2.0 * (1.0 - a) * (1.0 - b);
    blended = vec3(
      a.r < 0.5 ? lo.r : hi.r,
      a.g < 0.5 ? lo.g : hi.g,
      a.b < 0.5 ? lo.b : hi.b
    );
  }
  else if (u_mode == 5) blended = max(a, b);
  else if (u_mode == 6) blended = min(a, b);
  else if (u_mode == 7) blended = max(vec3(0.0), a - b);
  outColor = vec4(clamp(mix(a, blended, sa), 0.0, 1.0), outA);
}
`;

const FS_WARP = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform sampler2D u_map;
uniform int u_hasMap;
uniform vec2 u_texel;
uniform float u_resScale;
uniform float u_intensity;
uniform float u_angle;
uniform int u_mode; // 0=gradient, 1=directional
void main() {
  if (u_hasMap == 0) {
    outColor = texture(u_in, v_uv);
    return;
  }
  vec2 offset = vec2(0.0);
  const vec3 lumW = vec3(0.299, 0.587, 0.114);
  if (u_mode == 0) {
    float hL = dot(texture(u_map, v_uv - vec2(u_texel.x, 0.0)).rgb, lumW);
    float hR = dot(texture(u_map, v_uv + vec2(u_texel.x, 0.0)).rgb, lumW);
    float hD = dot(texture(u_map, v_uv - vec2(0.0, u_texel.y)).rgb, lumW);
    float hU = dot(texture(u_map, v_uv + vec2(0.0, u_texel.y)).rgb, lumW);
    offset = vec2(hR - hL, hU - hD) * u_intensity * 8.0 * u_resScale;
  } else {
    float v = dot(texture(u_map, v_uv).rgb, lumW) - 0.5;
    float a = radians(u_angle);
    offset = vec2(cos(a), sin(a)) * v * u_intensity;
  }
  outColor = texture(u_in, v_uv + offset);
}
`;

const FS_BLUR = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform vec2 u_dir;
uniform float u_step;
uniform int u_taps;
uniform float u_sigma;
void main() {
  if (u_taps <= 0) {
    outColor = texture(u_in, v_uv);
    return;
  }
  vec4 acc = vec4(0.0);
  float wsum = 0.0;
  float inv2s2 = 1.0 / (2.0 * u_sigma * u_sigma);
  for (int i = -32; i <= 32; i++) {
    if (i < -u_taps || i > u_taps) continue;
    float dist = float(i) * u_step;
    float w = exp(-(dist * dist) * inv2s2);
    acc += texture(u_in, v_uv + u_dir * dist) * w;
    wsum += w;
  }
  outColor = acc / max(wsum, 0.0001);
}
`;

const FS_INVERT = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform float u_amount;
void main() {
  vec4 c = texture(u_in, v_uv);
  float amt = clamp(u_amount, 0.0, 1.0);
  outColor = vec4(mix(c.rgb, 1.0 - c.rgb, amt), c.a);
}
`;

const FS_TRANSFORM = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform vec2 u_scale;
uniform vec2 u_offset;
uniform float u_rotate;
void main() {
  float a = radians(u_rotate);
  float ca = cos(a);
  float sa = sin(a);
  vec2 p = v_uv - 0.5;
  p = vec2(p.x * ca - p.y * sa, p.x * sa + p.y * ca);
  p = (p + 0.5) * u_scale - u_offset;
  outColor = texture(u_in, p);
}
`;

const FS_NORMAL = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform vec2 u_texel;
uniform float u_strength;
uniform float u_invertY;
float sampleH(vec2 uv) {
  return dot(texture(u_in, uv).rgb, vec3(0.299, 0.587, 0.114));
}
void main() {
  float tl = sampleH(v_uv + vec2(-u_texel.x,  u_texel.y));
  float t  = sampleH(v_uv + vec2( 0.0,        u_texel.y));
  float tr = sampleH(v_uv + vec2( u_texel.x,  u_texel.y));
  float l  = sampleH(v_uv + vec2(-u_texel.x,  0.0));
  float r  = sampleH(v_uv + vec2( u_texel.x,  0.0));
  float bl = sampleH(v_uv + vec2(-u_texel.x, -u_texel.y));
  float b  = sampleH(v_uv + vec2( 0.0,       -u_texel.y));
  float br = sampleH(v_uv + vec2( u_texel.x, -u_texel.y));

  float dX = (tr + 2.0 * r + br) - (tl + 2.0 * l + bl);
  float dY = (tl + 2.0 * t + tr) - (bl + 2.0 * b + br);
  vec3 n = normalize(vec3(-dX * u_strength, -dY * u_strength * u_invertY, 1.0));
  outColor = vec4(n * 0.5 + 0.5, 1.0);
}
`;

const FS_AO = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform vec2 u_texel;
uniform float u_radius;
uniform float u_strength;
float sampleH(vec2 uv) {
  return dot(texture(u_in, uv).rgb, vec3(0.299, 0.587, 0.114));
}
void main() {
  float h0 = sampleH(v_uv);
  float occ = 0.0;
  for (int i = 0; i < 16; i++) {
    float ang = float(i) * (6.2831853 / 16.0);
    vec2 dir = vec2(cos(ang), sin(ang));
    float maxSlope = 0.0;
    for (int s = 1; s <= 6; s++) {
      float dist = (float(s) / 6.0) * u_radius;
      vec2 delta = dir * u_texel * dist;
      float hs = sampleH(v_uv + delta);
      float uvDist = length(delta);
      float slope = (hs - h0) / max(uvDist * 8.0, 0.001);
      maxSlope = max(maxSlope, slope);
    }
    occ += maxSlope / sqrt(1.0 + maxSlope * maxSlope);
  }
  float avgSinH = occ / 16.0;
  float ao = clamp(1.0 - avgSinH * u_strength, 0.0, 1.0);
  outColor = vec4(vec3(ao), 1.0);
}
`;

const FS_CURVATURE = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform vec2 u_texel;
uniform float u_radius;
uniform float u_contrast;
float sampleH(vec2 uv) {
  return dot(texture(u_in, uv).rgb, vec3(0.299, 0.587, 0.114));
}
void main() {
  float h0 = sampleH(v_uv);
  vec2 d = u_texel * u_radius;
  float axial =
    sampleH(v_uv + vec2( d.x, 0.0)) +
    sampleH(v_uv + vec2(-d.x, 0.0)) +
    sampleH(v_uv + vec2(0.0,  d.y)) +
    sampleH(v_uv + vec2(0.0, -d.y));
  float diag =
    sampleH(v_uv + vec2( d.x,  d.y)) +
    sampleH(v_uv + vec2(-d.x,  d.y)) +
    sampleH(v_uv + vec2( d.x, -d.y)) +
    sampleH(v_uv + vec2(-d.x, -d.y));
  float avg = (axial * 2.0 + diag) / 12.0;
  float curv = clamp(0.5 + (h0 - avg) * u_contrast * 4.0, 0.0, 1.0);
  outColor = vec4(vec3(curv), 1.0);
}
`;

const FS_SOLID = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform vec3 u_color;
void main() {
  outColor = vec4(u_color, 1.0);
}
`;

const FS_WAVE = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform int u_waveType; // 0=bands, 1=rings
uniform int u_direction; // 0=x, 1=y, 2=diagonal
uniform int u_profile; // 0=sine, 1=saw, 2=triangle
uniform float u_scale;
uniform float u_distortion;
uniform int u_detail;
uniform int u_seed;
${GLSL_NOISE_COMMON}
void main() {
  float sc = max(1.0, round(u_scale));
  float coord = 0.0;
  if (u_waveType == 1) {
    vec2 p = fract(v_uv) - 0.5;
    coord = length(p) * sc * 2.0;
  } else {
    if (u_direction == 1) coord = v_uv.y * sc;
    else if (u_direction == 2) coord = (v_uv.x + v_uv.y) * sc;
    else coord = v_uv.x * sc;
  }
  float dist = 0.0;
  if (u_distortion > 0.0) {
    float amp = 1.0;
    float norm = 0.0;
    int per = max(2, int(sc));
    for (int o = 0; o < 6; o++) {
      if (o >= u_detail) break;
      float n = periodicGradNoise(v_uv, ivec2(per), u_seed + o * 73) - 0.5;
      dist += n * amp;
      norm += amp;
      amp *= 0.5;
      per = min(1024, per * 2);
    }
    dist /= max(norm, 0.0001);
  }
  float phase = coord + dist * u_distortion;
  float fr = fract(phase);
  float val = 0.0;
  if (u_profile == 1) {
    val = fr;
  } else if (u_profile == 2) {
    val = 1.0 - abs(2.0 * fr - 1.0);
  } else {
    val = 0.5 + 0.5 * sin(phase * 6.2831853);
  }
  outColor = vec4(vec3(clamp(val, 0.0, 1.0)), 1.0);
}
`;

const FS_CHECKER = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform float u_scaleX;
uniform float u_scaleY;
uniform float u_mortar;
uniform float u_softness;
uniform float u_contrast;
void main() {
  float cx = max(2.0, round(u_scaleX) * 2.0);
  float cy = max(2.0, round(u_scaleY) * 2.0);
  vec2 st = fract(v_uv) * vec2(cx, cy);
  vec2 cell = floor(st);
  vec2 f = fract(st);
  float parity = mod(cell.x + cell.y, 2.0);
  float lo = 0.5 - 0.5 * u_contrast;
  float hi = 0.5 + 0.5 * u_contrast;
  float cellVal = mix(lo, hi, parity);
  float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)) * 2.0;
  float val = cellVal;
  if (u_mortar > 0.0001) {
    float soft = max(0.001, u_softness);
    float mask = smoothstep(max(0.0, u_mortar - soft), min(1.0, u_mortar + soft), edge);
    val = cellVal * mask;
  } else if (u_softness > 0.0001) {
    float mask = smoothstep(0.0, u_softness, edge);
    val = mix(0.5, cellVal, mask);
  }
  outColor = vec4(vec3(clamp(val, 0.0, 1.0)), 1.0);
}
`;

const FS_BRICK = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform float u_cols;
uniform float u_rows;
uniform float u_offset;
uniform float u_mortarSize;
uniform float u_bevel;
uniform float u_variation;
uniform int u_seed;
${GLSL_NOISE_COMMON}
void main() {
  int c = max(1, int(round(u_cols)));
  int r = max(2, int(round(u_rows * 0.5)) * 2);
  vec2 st = vec2(fract(v_uv.x) * float(c), fract(v_uv.y) * float(r));
  int rawRow = int(floor(st.y));
  int rowId = ((rawRow % r) + r) % r;
  float shift = (rowId % 2 == 1) ? u_offset : 0.0;
  float sx = st.x + shift;
  int rawCol = int(floor(sx));
  int colId = ((rawCol % c) + c) % c;
  vec2 f = vec2(fract(sx), fract(st.y));
  float ratio = clamp(float(r) / float(c), 0.5, 4.0);
  float ex = min(f.x, 1.0 - f.x) * 2.0 * ratio;
  float ey = min(f.y, 1.0 - f.y) * 2.0;
  float edge = min(ex, ey);
  float soft = max(0.002, u_bevel);
  float brickMask = smoothstep(u_mortarSize, u_mortarSize + soft, edge);
  float rnd = hash22(ivec2(colId, rowId), ivec2(c, r), u_seed).x;
  float brickH = mix(1.0, 0.35 + 0.65 * rnd, u_variation);
  outColor = vec4(vec3(clamp(brickMask * brickH, 0.0, 1.0)), 1.0);
}
`;

const FS_MUSGRAVE = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform int u_mode; // 0=hetero, 1=hybrid, 2=ridged, 3=fbm
uniform float u_scale;
uniform int u_octaves;
uniform float u_dimension;
uniform float u_lacunarity;
uniform float u_offset;
uniform int u_seed;
uniform float u_size;
${GLSL_NOISE_COMMON}
void main() {
  int basePeriod = max(1, int(round(u_scale)));
  float lac = max(1.0, u_lacunarity);
  float stepGain = pow(lac, -u_dimension);
  float val = 0.0;
  if (u_mode == 3) {
    float sum = 0.0;
    float amp = 1.0;
    float norm = 0.0;
    for (int o = 0; o < 8; o++) {
      if (o >= u_octaves) break;
      int period = min(2048, max(1, int(round(float(basePeriod) * pow(lac, float(o))))));
      float nyq = o == 0 ? 1.0 : clamp(1.0 - (float(period) / (u_size * 0.5) - 0.5) * 2.0, 0.0, 1.0);
      if (o > 0 && nyq <= 0.0) break;
      float n01 = periodicGradNoise(v_uv, ivec2(period), u_seed + o * 97);
      sum += n01 * amp * nyq;
      norm += amp * nyq;
      amp *= stepGain;
    }
    val = clamp(sum / max(norm, 0.0001), 0.0, 1.0);
  } else if (u_mode == 0) {
    float n0 = periodicGradNoise(v_uv, ivec2(basePeriod), u_seed) * 2.0 - 1.0;
    float result = max(0.0, u_offset + n0);
    float weight = clamp(result * 0.5, 0.0, 1.0);
    float maxVal = 1.0 + u_offset;
    float amp = stepGain;
    for (int o = 1; o < 8; o++) {
      if (o >= u_octaves) break;
      int period = min(2048, max(1, int(round(float(basePeriod) * pow(lac, float(o))))));
      float nyq = clamp(1.0 - (float(period) / (u_size * 0.5) - 0.5) * 2.0, 0.0, 1.0);
      if (nyq <= 0.0) break;
      float s = periodicGradNoise(v_uv, ivec2(period), u_seed + o * 97) * 2.0 - 1.0;
      result += (u_offset + s) * amp * nyq * weight;
      maxVal += (1.0 + u_offset) * amp * nyq * 0.5;
      weight = clamp(weight * max(0.0, u_offset + s) * 0.5, 0.0, 1.0);
      amp *= stepGain;
    }
    val = clamp(result / max(maxVal * 0.85, 0.001), 0.0, 1.0);
  } else if (u_mode == 1) {
    float n0 = periodicGradNoise(v_uv, ivec2(basePeriod), u_seed) * 2.0 - 1.0;
    float result = max(0.0, (n0 + u_offset) * 0.5);
    float weight = clamp(result, 0.0, 1.0);
    float maxVal = (1.0 + u_offset) * 0.5;
    float amp = stepGain;
    for (int o = 1; o < 8; o++) {
      if (o >= u_octaves) break;
      int period = min(2048, max(1, int(round(float(basePeriod) * pow(lac, float(o))))));
      float nyq = clamp(1.0 - (float(period) / (u_size * 0.5) - 0.5) * 2.0, 0.0, 1.0);
      if (nyq <= 0.0) break;
      float s = periodicGradNoise(v_uv, ivec2(period), u_seed + o * 97) * 2.0 - 1.0;
      float sig = (s + u_offset) * 0.5 * amp;
      result += weight * sig * nyq;
      maxVal += weight * (1.0 + u_offset) * 0.5 * amp * nyq;
      weight = clamp(weight * max(0.0, s + u_offset) * 0.5, 0.0, 1.0);
      amp *= stepGain;
    }
    val = clamp(result / max(maxVal * 0.85, 0.001), 0.0, 1.0);
  } else {
    float n0 = periodicGradNoise(v_uv, ivec2(basePeriod), u_seed) * 2.0 - 1.0;
    float sig0 = max(0.0, u_offset - abs(n0));
    sig0 = sig0 * sig0;
    float result = sig0;
    float weight = clamp(sig0, 0.0, 1.0);
    float norm = 1.0;
    float amp = stepGain;
    for (int o = 1; o < 8; o++) {
      if (o >= u_octaves) break;
      int period = min(2048, max(1, int(round(float(basePeriod) * pow(lac, float(o))))));
      float nyq = clamp(1.0 - (float(period) / (u_size * 0.5) - 0.5) * 2.0, 0.0, 1.0);
      if (nyq <= 0.0) break;
      float s = periodicGradNoise(v_uv, ivec2(period), u_seed + o * 97) * 2.0 - 1.0;
      float sig = max(0.0, u_offset - abs(s));
      sig = sig * sig * weight;
      weight = clamp(sig * 2.0, 0.0, 1.0);
      result += sig * amp * nyq;
      norm += amp * nyq;
      amp *= stepGain;
    }
    val = clamp(result / max(norm * max(1.0, u_offset * u_offset) * 0.65, 0.001), 0.0, 1.0);
  }
  outColor = vec4(vec3(val), 1.0);
}
`;

const FS_WEAVE = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform float u_scaleX;
uniform float u_scaleY;
uniform float u_width;
uniform float u_depth;
uniform float u_roundness;
void main() {
  int cx = max(2, int(round(u_scaleX * 0.5)) * 2);
  int cy = max(2, int(round(u_scaleY * 0.5)) * 2);
  vec2 st = fract(v_uv) * vec2(float(cx), float(cy));
  int cellX = int(floor(st.x));
  int cellY = int(floor(st.y));
  vec2 f = fract(st);
  float invW = 1.0 / max(0.05, u_width);
  float dx = abs(f.x - 0.5) * 2.0 * invW;
  float dy = abs(f.y - 0.5) * 2.0 * invW;
  float profX = dx < 1.0 ? pow(max(0.0001, 1.0 - dx * dx), u_roundness) : 0.0;
  float profY = dy < 1.0 ? pow(max(0.0001, 1.0 - dy * dy), u_roundness) : 0.0;
  float warpWave = cos(3.14159265 * (st.y - 0.5) + 3.14159265 * float(((cellX % 2) + 2) % 2));
  float weftWave = cos(3.14159265 * (st.x - 0.5) + 3.14159265 * float((((cellY + 1) % 2) + 2) % 2));
  float hWarp = dx < 1.0 ? profX * (1.0 - 0.5 * u_depth * (1.0 - warpWave)) : 0.0;
  float hWeft = dy < 1.0 ? profY * (1.0 - 0.5 * u_depth * (1.0 - weftWave)) : 0.0;
  outColor = vec4(vec3(clamp(max(hWarp, hWeft), 0.0, 1.0)), 1.0);
}
`;

const FS_TILE_SAMPLER = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform sampler2D u_mask;
uniform int u_hasMask;
uniform float u_tileX;
uniform float u_tileY;
uniform float u_offset;
uniform float u_scale;
uniform float u_scaleRand;
uniform float u_rotRand;
uniform float u_posRand;
uniform float u_lumRand;
uniform int u_blendMode; // 0=max, 1=alpha, 2=add
uniform int u_seed;
${GLSL_NOISE_COMMON}
void main() {
  int tx = max(1, int(round(u_tileX)));
  int ty = max(1, int(round(u_tileY)));
  vec2 grid = vec2(float(tx), float(ty));
  vec2 p = fract(v_uv) * grid;
  int baseY = int(floor(p.y));
  vec4 acc = vec4(0.0);
  for (int j = -1; j <= 1; j++) {
    int gy = baseY + j;
    int cy = ((gy % ty) + ty) % ty;
    float rowOff = (cy % 2 == 1) ? u_offset : 0.0;
    float pRowX = p.x - rowOff;
    int baseX = int(floor(pRowX));
    for (int i = -1; i <= 1; i++) {
      int gx = baseX + i;
      int cx = ((gx % tx) + tx) % tx;
      ivec2 cid = ivec2(cx, cy);
      ivec2 per = ivec2(tx, ty);
      vec2 rnd1 = hash22(cid, per, u_seed);
      vec2 rnd2 = hash22(cid, per, u_seed + 137);
      vec2 jitter = (rnd1 - 0.5) * u_posRand;
      vec2 cellCenter = vec2(float(gx) + 0.5 + rowOff, float(gy) + 0.5) + jitter;
      vec2 centerUV = fract(cellCenter / grid);
      float maskVal = u_hasMask == 1 ? dot(texture(u_mask, centerUV).rgb, vec3(0.299, 0.587, 0.114)) : 1.0;
      if (maskVal <= 0.001) continue;
      vec2 d = p - cellCenter;
      float tileScale = max(0.05, u_scale * (1.0 + (rnd2.x - 0.5) * 2.0 * u_scaleRand));
      float rot = (rnd2.y - 0.5) * 6.2831853 * u_rotRand;
      float ca = cos(rot);
      float sa = sin(rot);
      vec2 suv = vec2(d.x * ca + d.y * sa, -d.x * sa + d.y * ca) / tileScale + 0.5;
      if (suv.x > 0.0 && suv.x < 1.0 && suv.y > 0.0 && suv.y < 1.0) {
        float edgeDist = min(min(suv.x, 1.0 - suv.x), min(suv.y, 1.0 - suv.y));
        float falloff = smoothstep(0.0, 0.08, edgeDist);
        float lumHash = hash22(cid, per, u_seed + 311).x;
        float lumMul = clamp(1.0 - lumHash * u_lumRand, 0.05, 1.0);
        vec4 texel = texture(u_in, suv);
        float alpha = falloff * maskVal * texel.a;
        if (u_blendMode == 1) {
          acc.rgb = texel.rgb * lumMul * alpha + acc.rgb * (1.0 - alpha);
          acc.a = alpha + acc.a * (1.0 - alpha);
        } else if (u_blendMode == 2) {
          acc.rgb += texel.rgb * lumMul * alpha;
          acc.a = clamp(acc.a + alpha, 0.0, 1.0);
        } else {
          acc.rgb = max(acc.rgb, texel.rgb * lumMul * alpha);
          acc.a = max(acc.a, alpha);
        }
      }
    }
  }
  if (u_blendMode == 1) {
    vec3 outRgb = acc.a > 0.0001 ? acc.rgb / acc.a : vec3(0.0);
    outColor = vec4(clamp(outRgb, 0.0, 1.0), clamp(acc.a, 0.0, 1.0));
  } else {
    outColor = vec4(clamp(acc.rgb, 0.0, 1.0), clamp(acc.a, 0.0, 1.0));
  }
}
`;

const FS_MAKE_TILEABLE = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform int u_mode; // 0=blend, 1=mirror
uniform float u_blendWidth;
uniform float u_offset;
float edgeWeight(float x, float bw) {
  return smoothstep(0.0, bw, x) * smoothstep(0.0, bw, 1.0 - x);
}
void main() {
  vec2 uv0 = fract(v_uv + u_offset);
  if (u_mode == 1) {
    vec2 muv = abs(uv0 * 2.0 - 1.0);
    outColor = texture(u_in, muv);
    return;
  }
  float bw = max(0.01, u_blendWidth);
  vec2 s0 = vec2(0.0, 0.0);
  vec2 s1 = vec2(0.5, 0.0);
  vec2 s2 = vec2(0.0, 0.5);
  vec2 s3 = vec2(0.5, 0.5);
  vec2 uvA = fract(uv0 + s0);
  vec2 uvB = fract(uv0 + s1);
  vec2 uvC = fract(uv0 + s2);
  vec2 uvD = fract(uv0 + s3);
  float wA = edgeWeight(uvA.x, bw) * edgeWeight(uvA.y, bw);
  float wB = edgeWeight(uvB.x, bw) * edgeWeight(uvB.y, bw);
  float wC = edgeWeight(uvC.x, bw) * edgeWeight(uvC.y, bw);
  float wD = edgeWeight(uvD.x, bw) * edgeWeight(uvD.y, bw);
  float wsum = wA + wB + wC + wD;
  vec4 cA = texture(u_in, uvA);
  vec4 cB = texture(u_in, uvB);
  vec4 cC = texture(u_in, uvC);
  vec4 cD = texture(u_in, uvD);
  vec4 col = wsum > 0.0001
    ? (cA * wA + cB * wB + cC * wC + cD * wD) / wsum
    : 0.25 * (cA + cB + cC + cD);
  outColor = clamp(col, 0.0, 1.0);
}
`;

const FS_HEX_TILE = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform float u_scale;
uniform float u_rotRand;
uniform float u_blend;
uniform int u_seed;
${GLSL_NOISE_COMMON}
vec4 sampleVertex(ivec2 vid, ivec2 per, vec2 delta, float sc) {
  ivec2 wid = ivec2(((vid.x % per.x) + per.x) % per.x, ((vid.y % per.y) + per.y) % per.y);
  vec2 rnd = hash22(wid, per, u_seed);
  float rotRnd = hash22(wid, per, u_seed + 173).x;
  float ang = (rotRnd - 0.5) * 6.2831853 * u_rotRand;
  float ca = cos(ang);
  float sa = sin(ang);
  vec2 rDelta = vec2(delta.x * ca - delta.y * sa, delta.x * sa + delta.y * ca);
  vec2 suv = fract(rnd + rDelta * sc);
  return texture(u_in, suv);
}
void main() {
  int sc = max(1, int(round(u_scale)));
  int cols = sc * 2;
  int rows = sc * 2;
  ivec2 per = ivec2(cols, rows);
  vec2 grid = vec2(float(cols), float(rows));
  vec2 st = fract(v_uv) * grid;
  int k = int(floor(st.x));
  int r0 = int(floor(st.y));
  int r1 = r0 + 1;
  float fx = st.x - float(k);
  float fy = st.y - float(r0);

  ivec2 id0, id1, id2;
  vec2 d0, d1, d2;
  float w0, w1, w2;

  if ((r0 & 1) == 0) {
    if (fx < 0.5 * fy) {
      id0 = ivec2(k, r0);     d0 = vec2(fx, fy);
      id1 = ivec2(k, r1);     d1 = vec2(fx - 0.5, fy - 1.0);
      id2 = ivec2(k - 1, r1); d2 = vec2(fx + 0.5, fy - 1.0);
      w0 = 1.0 - fy;
      w1 = 0.5 * fy + fx;
      w2 = 0.5 * fy - fx;
    } else if (fx > 1.0 - 0.5 * fy) {
      id0 = ivec2(k + 1, r0); d0 = vec2(fx - 1.0, fy);
      id1 = ivec2(k + 1, r1); d1 = vec2(fx - 1.5, fy - 1.0);
      id2 = ivec2(k, r1);     d2 = vec2(fx - 0.5, fy - 1.0);
      w0 = 1.0 - fy;
      w1 = fx - (1.0 - 0.5 * fy);
      w2 = fy - w1;
    } else {
      id0 = ivec2(k, r0);     d0 = vec2(fx, fy);
      id1 = ivec2(k + 1, r0); d1 = vec2(fx - 1.0, fy);
      id2 = ivec2(k, r1);     d2 = vec2(fx - 0.5, fy - 1.0);
      w2 = fy;
      w1 = fx - 0.5 * fy;
      w0 = 1.0 - w1 - w2;
    }
  } else {
    float g = 1.0 - fy;
    if (fx < 0.5 * g) {
      id0 = ivec2(k, r1);     d0 = vec2(fx, fy - 1.0);
      id1 = ivec2(k, r0);     d1 = vec2(fx - 0.5, fy);
      id2 = ivec2(k - 1, r0); d2 = vec2(fx + 0.5, fy);
      w0 = fy;
      w1 = 0.5 * g + fx;
      w2 = 0.5 * g - fx;
    } else if (fx > 1.0 - 0.5 * g) {
      id0 = ivec2(k + 1, r1); d0 = vec2(fx - 1.0, fy - 1.0);
      id1 = ivec2(k + 1, r0); d1 = vec2(fx - 1.5, fy);
      id2 = ivec2(k, r0);     d2 = vec2(fx - 0.5, fy);
      w0 = fy;
      w1 = fx - (1.0 - 0.5 * g);
      w2 = g - w1;
    } else {
      id0 = ivec2(k, r1);     d0 = vec2(fx, fy - 1.0);
      id1 = ivec2(k + 1, r1); d1 = vec2(fx - 1.0, fy - 1.0);
      id2 = ivec2(k, r0);     d2 = vec2(fx - 0.5, fy);
      w2 = g;
      w1 = fx - 0.5 * g;
      w0 = 1.0 - w1 - w2;
    }
  }

  vec4 c0 = sampleVertex(id0, per, d0 / grid, float(sc));
  vec4 c1 = sampleVertex(id1, per, d1 / grid, float(sc));
  vec4 c2 = sampleVertex(id2, per, d2 / grid, float(sc));
  float expPow = 1.0 / max(0.05, u_blend * 2.0);
  float bw0 = w0 <= 0.0 ? 0.0 : pow(w0, expPow);
  float bw1 = w1 <= 0.0 ? 0.0 : pow(w1, expPow);
  float bw2 = w2 <= 0.0 ? 0.0 : pow(w2, expPow);
  float bsum = max(bw0 + bw1 + bw2, 0.0001);
  outColor = clamp((c0 * bw0 + c1 * bw1 + c2 * bw2) / bsum, 0.0, 1.0);
}
`;

const FS_MIRROR_TILE = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform float u_tileX;
uniform float u_tileY;
uniform int u_mirrorX; // 0=none, 1=alt, 2=sym
uniform int u_mirrorY; // 0=none, 1=alt, 2=sym
uniform float u_offsetX;
uniform float u_offsetY;
float mirrorCoord(float p, int mode) {
  if (mode == 1) {
    return 1.0 - abs(mod(p, 2.0) - 1.0);
  } else if (mode == 2) {
    return 1.0 - abs(2.0 * fract(p) - 1.0);
  }
  return fract(p);
}
void main() {
  float tx = max(1.0, round(u_tileX));
  float ty = max(1.0, round(u_tileY));
  if (u_mirrorX == 1) tx = max(2.0, round(tx * 0.5) * 2.0);
  if (u_mirrorY == 1) ty = max(2.0, round(ty * 0.5) * 2.0);
  float px = v_uv.x * tx + u_offsetX;
  float py = v_uv.y * ty + u_offsetY;
  vec2 muv = vec2(mirrorCoord(px, u_mirrorX), mirrorCoord(py, u_mirrorY));
  outColor = texture(u_in, muv);
}
`;

const FS_IMAGE = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_tex;
uniform int u_hasTex;
uniform vec2 u_imgSize;
uniform int u_fit; // 0=cover, 1=contain, 2=stretch
uniform int u_channel; // 0=rgb, 1=luma, 2=alpha, 3=r, 4=g, 5=b
uniform float u_repeat;
void main() {
  if (u_hasTex == 0) {
    float cx = floor(v_uv.x * 8.0);
    float cy = floor(v_uv.y * 8.0);
    float chk = mod(cx + cy, 2.0);
    float v = mix(0.13, 0.18, chk);
    outColor = vec4(vec3(v), 1.0);
    return;
  }
  vec2 uv = fract(v_uv * max(1.0, round(u_repeat)));
  vec2 suv = uv;
  float aspect = u_imgSize.x / max(1.0, u_imgSize.y);
  if (u_fit == 0) {
    if (aspect > 1.0) {
      suv.x = (uv.x - 0.5) / aspect + 0.5;
    } else {
      suv.y = (uv.y - 0.5) * aspect + 0.5;
    }
  } else if (u_fit == 1) {
    if (aspect > 1.0) {
      suv.y = (uv.y - 0.5) * aspect + 0.5;
    } else {
      suv.x = (uv.x - 0.5) / aspect + 0.5;
    }
    if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) {
      outColor = vec4(0.0, 0.0, 0.0, 0.0);
      return;
    }
  }
  vec4 texel = texture(u_tex, clamp(suv, 0.0, 1.0));
  if (u_channel == 2) {
    outColor = vec4(vec3(texel.a), 1.0);
    return;
  }
  vec3 rgb = texel.rgb;
  if (u_channel == 1) {
    rgb = vec3(dot(rgb, vec3(0.299, 0.587, 0.114)));
  } else if (u_channel == 3) {
    rgb = vec3(rgb.r);
  } else if (u_channel == 4) {
    rgb = vec3(rgb.g);
  } else if (u_channel == 5) {
    rgb = vec3(rgb.b);
  }
  outColor = vec4(rgb, texel.a);
}
`;

const FS_BY_TYPE: Record<string, string> = {
  simplex: FS_SIMPLEX,
  voronoi: FS_VORONOI,
  fibers: FS_FIBERS,
  gradient: FS_GRADIENT,
  shape: FS_SHAPE,
  wave: FS_WAVE,
  checker: FS_CHECKER,
  brick: FS_BRICK,
  musgrave: FS_MUSGRAVE,
  weave: FS_WEAVE,
  image: FS_IMAGE,
  levels: FS_LEVELS,
  colorize: FS_COLORIZE,
  blend: FS_BLEND,
  warp: FS_WARP,
  blur: FS_BLUR,
  invert: FS_INVERT,
  transform: FS_TRANSFORM,
  tile_sampler: FS_TILE_SAMPLER,
  make_tileable: FS_MAKE_TILEABLE,
  hex_tile: FS_HEX_TILE,
  mirror_tile: FS_MIRROR_TILE,
  normal: FS_NORMAL,
  ao: FS_AO,
  curvature: FS_CURVATURE,
  solid: FS_SOLID,
};

/* ============================================================================
   LAZY WEBGL2 GPU CONTEXT
   ============================================================================ */

interface GLState {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  vao: WebGLVertexArrayObject;
  vbo: WebGLBuffer;
  programs: Map<string, WebGLProgram>;
}

let cachedGL: GLState | null = null;
let webglUnavailable = false;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s) || 'Shader compile error';
    gl.deleteShader(s);
    throw new Error(log);
  }
  return s;
}

function getGLState(): GLState | null {
  if (webglUnavailable || typeof document === 'undefined') return null;
  if (cachedGL) {
    if (cachedGL.gl.isContextLost()) {
      cachedGL = null;
    } else {
      return cachedGL;
    }
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
      premultipliedAlpha: false,
    });
    if (!gl) {
      webglUnavailable = true;
      return null;
    }
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      cachedGL = null;
    });

    const vao = gl.createVertexArray()!;
    const vbo = gl.createBuffer()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    cachedGL = { canvas, gl, vao, vbo, programs: new Map() };
    return cachedGL;
  } catch {
    webglUnavailable = true;
    return null;
  }
}

function getProgram(state: GLState, key: string): WebGLProgram {
  const existing = state.programs.get(key);
  if (existing) return existing;
  const { gl } = state;
  const vs = compileShader(gl, gl.VERTEX_SHADER, VS_QUAD);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FS_BY_TYPE[key]);
  const prog = gl.createProgram()!;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.bindAttribLocation(prog, 0, 'a_pos');
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog) || 'Program link error';
    gl.deleteProgram(prog);
    throw new Error(log);
  }
  state.programs.set(key, prog);
  return prog;
}

function createRenderTarget(gl: WebGL2RenderingContext, size: number) {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);

  const fbo = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  return { tex, fbo };
}

function readFBOToCanvas(gl: WebGL2RenderingContext, fbo: WebGLFramebuffer, size: number): HTMLCanvasElement {
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  const raw = new Uint8Array(size * size * 4);
  gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, raw);

  // Flip vertically so WebGL bottom-up matches HTMLCanvasElement top-down
  const flipped = new Uint8ClampedArray(size * size * 4);
  const row = size * 4;
  for (let y = 0; y < size; y++) {
    flipped.set(raw.subarray((size - 1 - y) * row, (size - y) * row), y * row);
  }
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d')!;
  const img = new ImageData(flipped, size, size);
  ctx.putImageData(img, 0, 0);
  return c;
}

function bindTex(gl: WebGL2RenderingContext, unit: number, tex: WebGLTexture | null, uniformLoc: WebGLUniformLocation | null) {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  if (uniformLoc) gl.uniform1i(uniformLoc, unit);
}

/* ============================================================================
   WEBGL2 GRAPH EVALUATOR
   ============================================================================ */

function evaluateTextureGraphWebGL2(
  st: GLState,
  nodes: TextureGraphNode[],
  edges: TextureGraphEdge[],
  size: number,
  includeThumbs: boolean,
  onImageReady?: () => void,
  targetNodeId?: string
): TextureEvalResult {
  const { gl } = st;
  if (st.canvas.width !== size || st.canvas.height !== size) {
    st.canvas.width = size;
    st.canvas.height = size;
  }

  const ordered = topoSortNodes(nodes, edges);
  const incoming = new Map<string, Map<string, string>>();
  for (const e of edges) {
    let m = incoming.get(e.target);
    if (!m) {
      m = new Map();
      incoming.set(e.target, m);
    }
    m.set(e.targetHandle || 'in', e.source);
  }

  const targets = new Map<string, { tex: WebGLTexture; fbo: WebGLFramebuffer }>();
  const scratchTargets: { tex: WebGLTexture; fbo: WebGLFramebuffer }[] = [];
  const tempTextures: WebGLTexture[] = [];
  const readCanvases = new Map<string, HTMLCanvasElement>();
  const nodeThumbs: Record<string, string> = {};
  const nodeCanvases: Record<string, HTMLCanvasElement> = {};
  const nodeDataUrls: Record<string, string> = {};

  const getScratch = () => {
    const rt = createRenderTarget(gl, size);
    scratchTargets.push(rt);
    return rt;
  };

  const getNodeCanvas = (nodeId: string, fbo: WebGLFramebuffer): HTMLCanvasElement => {
    let c = readCanvases.get(nodeId);
    if (!c) {
      c = readFBOToCanvas(gl, fbo, size);
      readCanvases.set(nodeId, c);
    }
    return c;
  };

  try {
    gl.viewport(0, 0, size, size);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(st.vao);

    // Fallback neutral texture for unconnected required inputs
    const neutralRT = getScratch();
    const solidProg = getProgram(st, 'solid');
    gl.useProgram(solidProg);
    gl.bindFramebuffer(gl.FRAMEBUFFER, neutralRT.fbo);
    gl.uniform3f(gl.getUniformLocation(solidProg, 'u_color'), 0.5, 0.5, 0.5);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    let blurPing: { tex: WebGLTexture; fbo: WebGLFramebuffer } | null = null;
    let outputNode: TextureGraphNode | null = null;

    for (const node of ordered) {
      const nt = node.data?.nodeType;
      if (!nt) continue;
      if (nt === 'output') {
        outputNode = node;
        continue;
      }

      const params = { ...getDefaultParams(nt), ...(node.data?.params || {}) };
      const inMap = incoming.get(node.id);
      const getInTex = (portId: string): WebGLTexture | null => {
        const srcId = inMap?.get(portId);
        return srcId ? targets.get(srcId)?.tex ?? null : null;
      };

      const rt = createRenderTarget(gl, size);
      targets.set(node.id, rt);
      gl.bindFramebuffer(gl.FRAMEBUFFER, rt.fbo);

      if (nt === 'simplex') {
        const prog = getProgram(st, 'simplex');
        gl.useProgram(prog);
        const modeStr = strParam(params, 'mode', 'fbm');
        const mode = modeStr === 'ridged' ? 1 : modeStr === 'turbulence' ? 2 : 0;
        gl.uniform1f(gl.getUniformLocation(prog, 'u_scale'), numParam(params, 'scale', 4));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_octaves'), Math.round(numParam(params, 'octaves', 5)));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_persistence'), numParam(params, 'persistence', 0.5));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_lacunarity'), numParam(params, 'lacunarity', 2));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_mode'), mode);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_seed'), Math.round(numParam(params, 'seed', 1)));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_size'), size);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'voronoi') {
        const prog = getProgram(st, 'voronoi');
        gl.useProgram(prog);
        const modeStr = strParam(params, 'mode', 'f1');
        const mode = modeStr === 'f2mf1' ? 1 : modeStr === 'edge' ? 2 : modeStr === 'cell' ? 3 : 0;
        gl.uniform1f(gl.getUniformLocation(prog, 'u_scale'), numParam(params, 'scale', 6));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_jitter'), numParam(params, 'jitter', 0.85));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_mode'), mode);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_seed'), Math.round(numParam(params, 'seed', 1)));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'fibers') {
        const prog = getProgram(st, 'fibers');
        gl.useProgram(prog);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_scaleX'), numParam(params, 'scaleX', 20));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_scaleY'), numParam(params, 'scaleY', 3));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_warp'), numParam(params, 'warp', 0.35));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_contrast'), numParam(params, 'contrast', 1.4));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_seed'), Math.round(numParam(params, 'seed', 1)));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_size'), size);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'gradient') {
        const prog = getProgram(st, 'gradient');
        gl.useProgram(prog);
        const modeStr = strParam(params, 'mode', 'mirror_y');
        const mode = modeStr === 'radial' ? 1 : modeStr === 'mirror_x' ? 2 : modeStr === 'mirror_y' ? 3 : 0;
        gl.uniform1i(gl.getUniformLocation(prog, 'u_mode'), mode);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_angle'), numParam(params, 'angle', 0));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_repeat'), numParam(params, 'repeat', 1));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_smooth'), numParam(params, 'smooth', 0.5));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'shape') {
        const prog = getProgram(st, 'shape');
        gl.useProgram(prog);
        const shapeStr = strParam(params, 'shape', 'circle');
        const shape =
          shapeStr === 'polygon' ? 1 : shapeStr === 'grid' ? 2 : shapeStr === 'brick' ? 3 : shapeStr === 'stripes' ? 4 : 0;
        gl.uniform1i(gl.getUniformLocation(prog, 'u_shape'), shape);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_repeat'), numParam(params, 'repeat', 2));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_size'), numParam(params, 'size', 0.7));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_softness'), numParam(params, 'softness', 0.08));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_sides'), numParam(params, 'sides', 6));
        gl.uniform2f(gl.getUniformLocation(prog, 'u_texel'), 1 / size, 1 / size);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'levels') {
        const prog = getProgram(st, 'levels');
        gl.useProgram(prog);
        bindTex(gl, 0, getInTex('in') || neutralRT.tex, gl.getUniformLocation(prog, 'u_in'));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_inMin'), numParam(params, 'inMin', 0));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_inMax'), numParam(params, 'inMax', 1));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_gamma'), numParam(params, 'gamma', 1));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_outMin'), numParam(params, 'outMin', 0));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_outMax'), numParam(params, 'outMax', 1));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'colorize') {
        const prog = getProgram(st, 'colorize');
        gl.useProgram(prog);
        bindTex(gl, 0, getInTex('in') || neutralRT.tex, gl.getUniformLocation(prog, 'u_in'));
        const cA = parseHexRGB(params.colorA);
        const cB = parseHexRGB(params.colorB);
        const cC = parseHexRGB(params.colorC);
        gl.uniform3f(gl.getUniformLocation(prog, 'u_colorA'), cA[0], cA[1], cA[2]);
        gl.uniform3f(gl.getUniformLocation(prog, 'u_colorB'), cB[0], cB[1], cB[2]);
        gl.uniform3f(gl.getUniformLocation(prog, 'u_colorC'), cC[0], cC[1], cC[2]);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_midpoint'), numParam(params, 'midpoint', 0.5));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_contrast'), numParam(params, 'contrast', 1));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'blend') {
        const prog = getProgram(st, 'blend');
        gl.useProgram(prog);
        const texA = getInTex('a');
        const texB = getInTex('b');
        const texM = getInTex('mask');
        const modeMap: Record<string, number> = {
          mix: 0,
          add: 1,
          multiply: 2,
          screen: 3,
          overlay: 4,
          max: 5,
          min: 6,
          subtract: 7,
        };
        bindTex(gl, 0, texA || neutralRT.tex, gl.getUniformLocation(prog, 'u_a'));
        bindTex(gl, 1, texB || neutralRT.tex, gl.getUniformLocation(prog, 'u_b'));
        bindTex(gl, 2, texM || neutralRT.tex, gl.getUniformLocation(prog, 'u_mask'));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_hasA'), texA ? 1 : 0);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_hasB'), texB ? 1 : 0);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_hasMask'), texM ? 1 : 0);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_mode'), modeMap[strParam(params, 'mode', 'mix')] ?? 0);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_opacity'), numParam(params, 'opacity', 0.5));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'warp') {
        const prog = getProgram(st, 'warp');
        gl.useProgram(prog);
        const texIn = getInTex('in');
        const texMap = getInTex('map');
        bindTex(gl, 0, texIn || neutralRT.tex, gl.getUniformLocation(prog, 'u_in'));
        bindTex(gl, 1, texMap || neutralRT.tex, gl.getUniformLocation(prog, 'u_map'));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_hasMap'), texMap ? 1 : 0);
        gl.uniform2f(gl.getUniformLocation(prog, 'u_texel'), 1 / size, 1 / size);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_resScale'), size / 256);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_intensity'), numParam(params, 'intensity', 0.08));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_angle'), numParam(params, 'angle', 0));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_mode'), strParam(params, 'mode', 'gradient') === 'directional' ? 1 : 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'blur') {
        const prog = getProgram(st, 'blur');
        gl.useProgram(prog);
        const radPx = (numParam(params, 'radius', 2) * size) / 256;
        const inTex = getInTex('in') || neutralRT.tex;
        const uInLoc = gl.getUniformLocation(prog, 'u_in');
        const uDirLoc = gl.getUniformLocation(prog, 'u_dir');
        if (radPx <= 0.01) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, rt.fbo);
          bindTex(gl, 0, inTex, uInLoc);
          gl.uniform2f(uDirLoc, 1 / size, 0);
          gl.uniform1f(gl.getUniformLocation(prog, 'u_step'), 1);
          gl.uniform1i(gl.getUniformLocation(prog, 'u_taps'), 0);
          gl.uniform1f(gl.getUniformLocation(prog, 'u_sigma'), 1);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        } else {
          if (!blurPing) blurPing = getScratch();
          const passes = radPx > 64 ? 2 : 1;
          const passRad = passes === 2 ? radPx / Math.SQRT2 : radPx;
          const taps = Math.min(32, Math.max(1, Math.ceil(passRad)));
          const step = passRad / taps;
          const sigma = Math.max(0.5, passRad * 0.45);
          gl.uniform1f(gl.getUniformLocation(prog, 'u_step'), step);
          gl.uniform1i(gl.getUniformLocation(prog, 'u_taps'), taps);
          gl.uniform1f(gl.getUniformLocation(prog, 'u_sigma'), sigma);
          for (let pass = 0; pass < passes; pass++) {
            // Horizontal -> blurPing
            gl.bindFramebuffer(gl.FRAMEBUFFER, blurPing.fbo);
            bindTex(gl, 0, pass === 0 ? inTex : rt.tex, uInLoc);
            gl.uniform2f(uDirLoc, 1 / size, 0);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            // Vertical -> rt
            gl.bindFramebuffer(gl.FRAMEBUFFER, rt.fbo);
            bindTex(gl, 0, blurPing.tex, uInLoc);
            gl.uniform2f(uDirLoc, 0, 1 / size);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          }
        }
      } else if (nt === 'invert') {
        const prog = getProgram(st, 'invert');
        gl.useProgram(prog);
        bindTex(gl, 0, getInTex('in') || neutralRT.tex, gl.getUniformLocation(prog, 'u_in'));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), numParam(params, 'amount', 1));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'transform') {
        const prog = getProgram(st, 'transform');
        gl.useProgram(prog);
        bindTex(gl, 0, getInTex('in') || neutralRT.tex, gl.getUniformLocation(prog, 'u_in'));
        gl.uniform2f(
          gl.getUniformLocation(prog, 'u_scale'),
          numParam(params, 'scaleX', 1),
          numParam(params, 'scaleY', 1)
        );
        gl.uniform2f(
          gl.getUniformLocation(prog, 'u_offset'),
          numParam(params, 'offsetX', 0),
          numParam(params, 'offsetY', 0)
        );
        gl.uniform1f(gl.getUniformLocation(prog, 'u_rotate'), numParam(params, 'rotate', 0));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'normal') {
        const prog = getProgram(st, 'normal');
        gl.useProgram(prog);
        bindTex(gl, 0, getInTex('in') || neutralRT.tex, gl.getUniformLocation(prog, 'u_in'));
        gl.uniform2f(gl.getUniformLocation(prog, 'u_texel'), 1 / size, 1 / size);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_strength'), numParam(params, 'strength', 4) * (size / 256));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_invertY'), strParam(params, 'invertY', 'no') === 'yes' ? -1 : 1);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'ao') {
        const prog = getProgram(st, 'ao');
        gl.useProgram(prog);
        bindTex(gl, 0, getInTex('in') || neutralRT.tex, gl.getUniformLocation(prog, 'u_in'));
        gl.uniform2f(gl.getUniformLocation(prog, 'u_texel'), 1 / size, 1 / size);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_radius'), (numParam(params, 'radius', 8) * size) / 256);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_strength'), numParam(params, 'strength', 1.2));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'wave') {
        const prog = getProgram(st, 'wave');
        gl.useProgram(prog);
        const wtStr = strParam(params, 'waveType', 'bands');
        const dirStr = strParam(params, 'direction', 'x');
        const profStr = strParam(params, 'profile', 'sine');
        gl.uniform1i(gl.getUniformLocation(prog, 'u_waveType'), wtStr === 'rings' ? 1 : 0);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_direction'), dirStr === 'y' ? 1 : dirStr === 'diagonal' ? 2 : 0);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_profile'), profStr === 'saw' ? 1 : profStr === 'triangle' ? 2 : 0);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_scale'), numParam(params, 'scale', 4));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_distortion'), numParam(params, 'distortion', 2));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_detail'), Math.round(numParam(params, 'detail', 3)));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_seed'), Math.round(numParam(params, 'seed', 1)));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'checker') {
        const prog = getProgram(st, 'checker');
        gl.useProgram(prog);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_scaleX'), numParam(params, 'scaleX', 4));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_scaleY'), numParam(params, 'scaleY', 4));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_mortar'), numParam(params, 'mortar', 0.02));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_softness'), numParam(params, 'softness', 0.01));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_contrast'), numParam(params, 'contrast', 1.0));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'brick') {
        const prog = getProgram(st, 'brick');
        gl.useProgram(prog);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_cols'), numParam(params, 'cols', 4));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_rows'), numParam(params, 'rows', 8));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_offset'), numParam(params, 'offset', 0.5));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_mortarSize'), numParam(params, 'mortarSize', 0.04));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_bevel'), numParam(params, 'bevel', 0.06));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_variation'), numParam(params, 'variation', 0.35));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_seed'), Math.round(numParam(params, 'seed', 1)));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'musgrave') {
        const prog = getProgram(st, 'musgrave');
        gl.useProgram(prog);
        const modeStr = strParam(params, 'mode', 'hetero');
        const mode = modeStr === 'hybrid' ? 1 : modeStr === 'ridged' ? 2 : modeStr === 'fbm' ? 3 : 0;
        gl.uniform1i(gl.getUniformLocation(prog, 'u_mode'), mode);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_scale'), numParam(params, 'scale', 4));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_octaves'), Math.round(numParam(params, 'octaves', 5)));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_dimension'), numParam(params, 'dimension', 0.8));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_lacunarity'), numParam(params, 'lacunarity', 2));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_offset'), numParam(params, 'offset', 1.0));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_seed'), Math.round(numParam(params, 'seed', 7)));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_size'), size);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'weave') {
        const prog = getProgram(st, 'weave');
        gl.useProgram(prog);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_scaleX'), numParam(params, 'scaleX', 6));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_scaleY'), numParam(params, 'scaleY', 6));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_width'), numParam(params, 'width', 0.75));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_depth'), numParam(params, 'depth', 0.5));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_roundness'), numParam(params, 'roundness', 0.7));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'tile_sampler') {
        const prog = getProgram(st, 'tile_sampler');
        gl.useProgram(prog);
        const texIn = getInTex('in');
        const texMask = getInTex('mask');
        const bmStr = strParam(params, 'blendMode', 'max');
        const bm = bmStr === 'alpha' ? 1 : bmStr === 'add' ? 2 : 0;
        bindTex(gl, 0, texIn || neutralRT.tex, gl.getUniformLocation(prog, 'u_in'));
        bindTex(gl, 1, texMask || neutralRT.tex, gl.getUniformLocation(prog, 'u_mask'));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_hasMask'), texMask ? 1 : 0);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_tileX'), numParam(params, 'tileX', 4));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_tileY'), numParam(params, 'tileY', 4));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_offset'), numParam(params, 'offset', 0));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_scale'), numParam(params, 'scale', 0.9));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_scaleRand'), numParam(params, 'scaleRand', 0.15));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_rotRand'), numParam(params, 'rotRand', 0.25));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_posRand'), numParam(params, 'posRand', 0.15));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_lumRand'), numParam(params, 'lumRand', 0.2));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_blendMode'), bm);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_seed'), Math.round(numParam(params, 'seed', 1)));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'make_tileable') {
        const prog = getProgram(st, 'make_tileable');
        gl.useProgram(prog);
        bindTex(gl, 0, getInTex('in') || neutralRT.tex, gl.getUniformLocation(prog, 'u_in'));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_mode'), strParam(params, 'mode', 'blend') === 'mirror' ? 1 : 0);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_blendWidth'), numParam(params, 'blendWidth', 0.25));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_offset'), numParam(params, 'offset', 0.5));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'hex_tile') {
        const prog = getProgram(st, 'hex_tile');
        gl.useProgram(prog);
        bindTex(gl, 0, getInTex('in') || neutralRT.tex, gl.getUniformLocation(prog, 'u_in'));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_scale'), numParam(params, 'scale', 2));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_rotRand'), numParam(params, 'rotRand', 0.5));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_blend'), numParam(params, 'blend', 0.25));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_seed'), Math.round(numParam(params, 'seed', 1)));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'mirror_tile') {
        const prog = getProgram(st, 'mirror_tile');
        gl.useProgram(prog);
        bindTex(gl, 0, getInTex('in') || neutralRT.tex, gl.getUniformLocation(prog, 'u_in'));
        const mxStr = strParam(params, 'mirrorX', 'alt');
        const myStr = strParam(params, 'mirrorY', 'alt');
        gl.uniform1f(gl.getUniformLocation(prog, 'u_tileX'), numParam(params, 'tileX', 2));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_tileY'), numParam(params, 'tileY', 2));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_mirrorX'), mxStr === 'alt' ? 1 : mxStr === 'sym' ? 2 : 0);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_mirrorY'), myStr === 'alt' ? 1 : myStr === 'sym' ? 2 : 0);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_offsetX'), numParam(params, 'offsetX', 0));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_offsetY'), numParam(params, 'offsetY', 0));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'curvature') {
        const prog = getProgram(st, 'curvature');
        gl.useProgram(prog);
        bindTex(gl, 0, getInTex('in') || neutralRT.tex, gl.getUniformLocation(prog, 'u_in'));
        gl.uniform2f(gl.getUniformLocation(prog, 'u_texel'), 1 / size, 1 / size);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_radius'), (numParam(params, 'radius', 2) * size) / 256);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_contrast'), numParam(params, 'contrast', 2.5));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'image') {
        const prog = getProgram(st, 'image');
        gl.useProgram(prog);
        const src = strParam(params, 'src', '');
        const cached = getCachedImage(src, onImageReady);
        const hasTex = !!(cached && cached.status === 'ready' && cached.width > 0 && cached.height > 0 && (cached.canvas || cached.rgba));
        if (hasTex && cached) {
          const imgTex = gl.createTexture()!;
          tempTextures.push(imgTex);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, imgTex);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
          if (cached.canvas) {
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cached.canvas);
          } else if (cached.rgba) {
            const bytes = new Uint8Array(cached.rgba.buffer, cached.rgba.byteOffset, cached.rgba.byteLength);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cached.width, cached.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
          }
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
          gl.uniform1i(gl.getUniformLocation(prog, 'u_tex'), 0);
        } else {
          bindTex(gl, 0, neutralRT.tex, gl.getUniformLocation(prog, 'u_tex'));
        }
        const fitStr = strParam(params, 'fit', 'cover');
        const fit = fitStr === 'contain' ? 1 : fitStr === 'stretch' ? 2 : 0;
        const chStr = strParam(params, 'channel', 'rgb');
        const ch = chStr === 'luma' ? 1 : chStr === 'alpha' ? 2 : chStr === 'r' ? 3 : chStr === 'g' ? 4 : chStr === 'b' ? 5 : 0;
        gl.uniform1i(gl.getUniformLocation(prog, 'u_hasTex'), hasTex ? 1 : 0);
        gl.uniform2f(gl.getUniformLocation(prog, 'u_imgSize'), hasTex && cached ? cached.width : 1, hasTex && cached ? cached.height : 1);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_fit'), fit);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_channel'), ch);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_repeat'), numParam(params, 'repeat', 1));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      if (includeThumbs || (targetNodeId && node.id === targetNodeId)) {
        const nodeCanvas = getNodeCanvas(node.id, rt.fbo);
        nodeCanvases[node.id] = nodeCanvas;
        const dataUrl = nodeCanvas.toDataURL('image/png');
        nodeDataUrls[node.id] = dataUrl;
        if (includeThumbs) nodeThumbs[node.id] = dataUrl;
      }
    }

    // Resolve output node channels
    const outIn = outputNode ? incoming.get(outputNode.id) : undefined;
    const outParams = outputNode?.data?.params || {};
    const defRough = Math.round(clamp01(numParam(outParams, 'roughnessDefault', 0.75)) * 255);
    const defAo = Math.round(clamp01(numParam(outParams, 'aoDefault', 1.0)) * 255);

    const readChannel = (ch: TextureOutputChannel, defR: number, defG: number, defB: number): HTMLCanvasElement => {
      const srcId = outIn?.get(ch);
      const srcTarget = srcId ? targets.get(srcId) : undefined;
      if (srcId && srcTarget) return getNodeCanvas(srcId, srcTarget.fbo);
      return makeSolidCanvas(size, defR, defG, defB);
    };

    const channels: Record<TextureOutputChannel, HTMLCanvasElement> = {
      albedo: readChannel('albedo', 128, 128, 128),
      normal: readChannel('normal', 128, 128, 255),
      roughness: readChannel('roughness', defRough, defRough, defRough),
      ao: readChannel('ao', defAo, defAo, defAo),
      height: readChannel('height', 128, 128, 128),
    };

    const channelDataUrls: Record<TextureOutputChannel, string> = {
      albedo: channels.albedo.toDataURL('image/png'),
      normal: channels.normal.toDataURL('image/png'),
      roughness: channels.roughness.toDataURL('image/png'),
      ao: channels.ao.toDataURL('image/png'),
      height: channels.height.toDataURL('image/png'),
    };

    if (outputNode && (includeThumbs || (targetNodeId && outputNode.id === targetNodeId))) {
      nodeCanvases[outputNode.id] = channels.albedo;
      nodeDataUrls[outputNode.id] = channelDataUrls.albedo;
      if (includeThumbs) nodeThumbs[outputNode.id] = channelDataUrls.albedo;
    }

    return { size, nodeThumbs, nodeCanvases, nodeDataUrls, channels, channelDataUrls, usedFallback: false };
  } finally {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindVertexArray(null);
    for (const rt of targets.values()) {
      gl.deleteFramebuffer(rt.fbo);
      gl.deleteTexture(rt.tex);
    }
    for (const rt of scratchTargets) {
      gl.deleteFramebuffer(rt.fbo);
      gl.deleteTexture(rt.tex);
    }
    for (const tex of tempTextures) {
      gl.deleteTexture(tex);
    }
  }
}

/* ============================================================================
   CPU / 2D CANVAS FALLBACK (WHEN WEBGL2 IS UNAVAILABLE)
   ============================================================================ */

function cpuHash(ix: number, iy: number, px: number, py: number, seed: number): [number, number] {
  const x = ((ix % px) + px) % px;
  const y = ((iy % py) + py) % py;
  let h1 = (Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801) ^ Math.imul(seed, 2654435761)) + 17;
  h1 = Math.imul(h1 ^ (h1 >>> 15), 0x85ebca6b);
  h1 = Math.imul(h1 ^ (h1 >>> 13), 0xc2b2ae35);
  h1 = (h1 ^ (h1 >>> 16)) >>> 0;
  let h2 = (Math.imul(y, 1597334677) ^ Math.imul(x, 3812015801) ^ Math.imul(seed + 131, 2246822519)) + 31;
  h2 = Math.imul(h2 ^ (h2 >>> 15), 0x85ebca6b);
  h2 = Math.imul(h2 ^ (h2 >>> 13), 0xc2b2ae35);
  h2 = (h2 ^ (h2 >>> 16)) >>> 0;
  return [(h1 & 0xffffff) / 0x1000000, (h2 & 0xffffff) / 0x1000000];
}

function cpuPeriodicNoise(u: number, v: number, px: number, py: number, seed: number): number {
  const x = (u - Math.floor(u)) * px;
  const y = (v - Math.floor(v)) * py;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const g = (ox: number, oy: number, dx: number, dy: number) => {
    const a = cpuHash(ix + ox, iy + oy, px, py, seed)[0] * Math.PI * 2;
    return Math.cos(a) * dx + Math.sin(a) * dy;
  };
  const n00 = g(0, 0, fx, fy);
  const n10 = g(1, 0, fx - 1, fy);
  const n01 = g(0, 1, fx, fy - 1);
  const n11 = g(1, 1, fx - 1, fy - 1);
  const nx0 = n00 + (n10 - n00) * ux;
  const nx1 = n01 + (n11 - n01) * ux;
  return (nx0 + (nx1 - nx0) * uy) * 0.70710678 + 0.5;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function sampleBuf(buf: Float32Array, size: number, u: number, v: number): [number, number, number, number] {
  const fu = u - Math.floor(u);
  const fv = 1 - (v - Math.floor(v));
  const gx = fu * size - 0.5;
  const gy = fv * size - 0.5;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const tx = gx - ix;
  const ty = gy - iy;
  const x0 = ((ix % size) + size) % size;
  const x1 = (x0 + 1) % size;
  const y0 = ((iy % size) + size) % size;
  const y1 = (y0 + 1) % size;
  const i00 = (y0 * size + x0) * 4;
  const i10 = (y0 * size + x1) * 4;
  const i01 = (y1 * size + x0) * 4;
  const i11 = (y1 * size + x1) * 4;
  const w00 = (1 - tx) * (1 - ty);
  const w10 = tx * (1 - ty);
  const w01 = (1 - tx) * ty;
  const w11 = tx * ty;
  return [
    buf[i00] * w00 + buf[i10] * w10 + buf[i01] * w01 + buf[i11] * w11,
    buf[i00 + 1] * w00 + buf[i10 + 1] * w10 + buf[i01 + 1] * w01 + buf[i11 + 1] * w11,
    buf[i00 + 2] * w00 + buf[i10 + 2] * w10 + buf[i01 + 2] * w01 + buf[i11 + 2] * w11,
    buf[i00 + 3] * w00 + buf[i10 + 3] * w10 + buf[i01 + 3] * w01 + buf[i11 + 3] * w11,
  ];
}

function sampleLum(buf: Float32Array, size: number, u: number, v: number): number {
  const [r, g, b] = sampleBuf(buf, size, u, v);
  return r * 0.299 + g * 0.587 + b * 0.114;
}

function cpuSmoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / Math.max(1e-6, e1 - e0));
  return t * t * (3 - 2 * t);
}

function cpuGaussianBlur(src: Float32Array, out: Float32Array, size: number, radPx: number): void {
  if (radPx <= 0.01) {
    out.set(src);
    return;
  }
  const passes = radPx > 64 ? 2 : 1;
  const passRad = passes === 2 ? radPx / Math.SQRT2 : radPx;
  const taps = Math.min(32, Math.max(1, Math.ceil(passRad)));
  const step = passRad / taps;
  const sigma = Math.max(0.5, passRad * 0.45);
  const inv2s2 = 1 / (2 * sigma * sigma);

  const offsets = new Float32Array(taps * 2 + 1);
  const weights = new Float32Array(taps * 2 + 1);
  let wsum = 0;
  for (let i = -taps; i <= taps; i++) {
    const dist = i * step;
    const w = Math.exp(-(dist * dist) * inv2s2);
    offsets[i + taps] = dist;
    weights[i + taps] = w;
    wsum += w;
  }
  for (let i = 0; i < weights.length; i++) {
    weights[i] /= Math.max(wsum, 1e-4);
  }

  const ping = new Float32Array(size * size * 4);
  const tapCount = weights.length;

  for (let pass = 0; pass < passes; pass++) {
    const hIn = pass === 0 ? src : out;
    // Horizontal pass: hIn -> ping
    for (let py = 0; py < size; py++) {
      const rowBase = py * size;
      for (let px = 0; px < size; px++) {
        let ar = 0;
        let ag = 0;
        let ab = 0;
        let aa = 0;
        for (let k = 0; k < tapCount; k++) {
          const gx = px + offsets[k];
          const ix = Math.floor(gx);
          const tx = gx - ix;
          const x0 = ((ix % size) + size) % size;
          const x1 = (x0 + 1) % size;
          const i0 = (rowBase + x0) * 4;
          const i1 = (rowBase + x1) * 4;
          const w = weights[k];
          ar += (hIn[i0] + (hIn[i1] - hIn[i0]) * tx) * w;
          ag += (hIn[i0 + 1] + (hIn[i1 + 1] - hIn[i0 + 1]) * tx) * w;
          ab += (hIn[i0 + 2] + (hIn[i1 + 2] - hIn[i0 + 2]) * tx) * w;
          aa += (hIn[i0 + 3] + (hIn[i1 + 3] - hIn[i0 + 3]) * tx) * w;
        }
        const oIdx = (rowBase + px) * 4;
        ping[oIdx] = ar;
        ping[oIdx + 1] = ag;
        ping[oIdx + 2] = ab;
        ping[oIdx + 3] = aa;
      }
    }

    // Vertical pass: ping -> out
    for (let py = 0; py < size; py++) {
      const rowBase = py * size;
      for (let px = 0; px < size; px++) {
        let ar = 0;
        let ag = 0;
        let ab = 0;
        let aa = 0;
        for (let k = 0; k < tapCount; k++) {
          const gy = py + offsets[k];
          const iy = Math.floor(gy);
          const ty = gy - iy;
          const y0 = ((iy % size) + size) % size;
          const y1 = (y0 + 1) % size;
          const i0 = (y0 * size + px) * 4;
          const i1 = (y1 * size + px) * 4;
          const w = weights[k];
          ar += (ping[i0] + (ping[i1] - ping[i0]) * ty) * w;
          ag += (ping[i0 + 1] + (ping[i1 + 1] - ping[i0 + 1]) * ty) * w;
          ab += (ping[i0 + 2] + (ping[i1 + 2] - ping[i0 + 2]) * ty) * w;
          aa += (ping[i0 + 3] + (ping[i1 + 3] - ping[i0 + 3]) * ty) * w;
        }
        const oIdx = (rowBase + px) * 4;
        out[oIdx] = clamp01(ar);
        out[oIdx + 1] = clamp01(ag);
        out[oIdx + 2] = clamp01(ab);
        out[oIdx + 3] = clamp01(aa);
      }
    }
  }
}

function bufToCanvas(buf: Float32Array, size: number): HTMLCanvasElement {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let i = 0, j = 0; i < size * size; i++, j += 4) {
    d[i * 4] = Math.round(clamp01(buf[j]) * 255);
    d[i * 4 + 1] = Math.round(clamp01(buf[j + 1]) * 255);
    d[i * 4 + 2] = Math.round(clamp01(buf[j + 2]) * 255);
    d[i * 4 + 3] = Math.round(clamp01(buf[j + 3]) * 255);
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function evaluateTextureGraphFallback(
  nodes: TextureGraphNode[],
  edges: TextureGraphEdge[],
  size: number,
  includeThumbs: boolean,
  onImageReady?: () => void,
  targetNodeId?: string
): TextureEvalResult {
  const ordered = topoSortNodes(nodes, edges);
  const incoming = new Map<string, Map<string, string>>();
  for (const e of edges) {
    let m = incoming.get(e.target);
    if (!m) {
      m = new Map();
      incoming.set(e.target, m);
    }
    m.set(e.targetHandle || 'in', e.source);
  }

  const buffers = new Map<string, Float32Array>();
  const nodeThumbs: Record<string, string> = {};
  const nodeCanvases: Record<string, HTMLCanvasElement> = {};
  const nodeDataUrls: Record<string, string> = {};
  const neutral = new Float32Array(size * size * 4);
  for (let i = 0; i < neutral.length; i += 4) {
    neutral[i] = 0.5;
    neutral[i + 1] = 0.5;
    neutral[i + 2] = 0.5;
    neutral[i + 3] = 1;
  }
  let outputNode: TextureGraphNode | null = null;

  for (const node of ordered) {
    const nt = node.data?.nodeType;
    if (!nt) continue;
    if (nt === 'output') {
      outputNode = node;
      continue;
    }

    const params = { ...getDefaultParams(nt), ...(node.data?.params || {}) };
    const inMap = incoming.get(node.id);
    const getIn = (port: string) => {
      const id = inMap?.get(port);
      return id ? buffers.get(id) ?? null : null;
    };

    const out = new Float32Array(size * size * 4);
    if (nt === 'blur') {
      const src = getIn('in') || neutral;
      const radPx = (numParam(params, 'radius', 2) * size) / 256;
      cpuGaussianBlur(src, out, size, radPx);
    } else if (nt === 'image') {
      const src = strParam(params, 'src', '');
      const cached = getCachedImage(src, onImageReady);
      const hasTex = !!(cached && cached.status === 'ready' && cached.width > 0 && cached.height > 0 && cached.rgba);
      const fitStr = strParam(params, 'fit', 'cover');
      const chStr = strParam(params, 'channel', 'rgb');
      const rep = Math.max(1, Math.round(numParam(params, 'repeat', 1)));
      const imgW = hasTex && cached ? cached.width : 1;
      const imgH = hasTex && cached ? cached.height : 1;
      const rgba = hasTex && cached ? cached.rgba! : null;
      const aspect = imgW / Math.max(1, imgH);
      for (let py = 0; py < size; py++) {
        const v = 1 - (py + 0.5) / size;
        for (let px = 0; px < size; px++) {
          const u = (px + 0.5) / size;
          const idx = (py * size + px) * 4;
          if (!rgba) {
            const cx = Math.floor(u * 8);
            const cy = Math.floor(v * 8);
            const chk = ((cx + cy) % 2 + 2) % 2;
            const val = chk === 1 ? 0.18 : 0.13;
            out[idx] = val;
            out[idx + 1] = val;
            out[idx + 2] = val;
            out[idx + 3] = 1;
            continue;
          }
          const uvx = u * rep - Math.floor(u * rep);
          const uvy = v * rep - Math.floor(v * rep);
          let suvx = uvx;
          let suvy = uvy;
          if (fitStr === 'cover') {
            if (aspect > 1) suvx = (uvx - 0.5) / aspect + 0.5;
            else suvy = (uvy - 0.5) * aspect + 0.5;
          } else if (fitStr === 'contain') {
            if (aspect > 1) suvy = (uvy - 0.5) * aspect + 0.5;
            else suvx = (uvx - 0.5) / aspect + 0.5;
            if (suvx < 0 || suvx > 1 || suvy < 0 || suvy > 1) {
              out[idx] = 0;
              out[idx + 1] = 0;
              out[idx + 2] = 0;
              out[idx + 3] = 0;
              continue;
            }
          }
          const csuvx = clamp01(suvx);
          const csuvy = clamp01(suvy);
          const gx = csuvx * imgW - 0.5;
          const gy = (1 - csuvy) * imgH - 0.5;
          const ix = Math.floor(gx);
          const iy = Math.floor(gy);
          const tx = gx - ix;
          const ty = gy - iy;
          const x0 = Math.max(0, Math.min(imgW - 1, ix));
          const x1 = Math.max(0, Math.min(imgW - 1, ix + 1));
          const y0 = Math.max(0, Math.min(imgH - 1, iy));
          const y1 = Math.max(0, Math.min(imgH - 1, iy + 1));
          const i00 = (y0 * imgW + x0) * 4;
          const i10 = (y0 * imgW + x1) * 4;
          const i01 = (y1 * imgW + x0) * 4;
          const i11 = (y1 * imgW + x1) * 4;
          const w00 = (1 - tx) * (1 - ty);
          const w10 = tx * (1 - ty);
          const w01 = (1 - tx) * ty;
          const w11 = tx * ty;
          const sr = (rgba[i00] * w00 + rgba[i10] * w10 + rgba[i01] * w01 + rgba[i11] * w11) / 255;
          const sg = (rgba[i00 + 1] * w00 + rgba[i10 + 1] * w10 + rgba[i01 + 1] * w01 + rgba[i11 + 1] * w11) / 255;
          const sb = (rgba[i00 + 2] * w00 + rgba[i10 + 2] * w10 + rgba[i01 + 2] * w01 + rgba[i11 + 2] * w11) / 255;
          const sa = (rgba[i00 + 3] * w00 + rgba[i10 + 3] * w10 + rgba[i01 + 3] * w01 + rgba[i11 + 3] * w11) / 255;
          let r = sr;
          let g = sg;
          let b = sb;
          let alpha = sa;
          if (chStr === 'luma') {
            r = g = b = sr * 0.299 + sg * 0.587 + sb * 0.114;
          } else if (chStr === 'alpha') {
            r = g = b = sa;
            alpha = 1;
          } else if (chStr === 'r') {
            r = g = b = sr;
          } else if (chStr === 'g') {
            r = g = b = sg;
          } else if (chStr === 'b') {
            r = g = b = sb;
          }
          out[idx] = clamp01(r);
          out[idx + 1] = clamp01(g);
          out[idx + 2] = clamp01(b);
          out[idx + 3] = clamp01(alpha);
        }
      }
    } else {
      for (let py = 0; py < size; py++) {
        const v = 1 - (py + 0.5) / size;
        for (let px = 0; px < size; px++) {
          const u = (px + 0.5) / size;
          const idx = (py * size + px) * 4;
          let r = 0.5;
          let g = 0.5;
          let b = 0.5;
          let alpha = 1;

          if (nt === 'simplex') {
            const baseP = Math.max(1, Math.round(numParam(params, 'scale', 4)));
            const octs = Math.round(numParam(params, 'octaves', 5));
            const pers = numParam(params, 'persistence', 0.5);
            const lac = Math.max(1, Math.round(numParam(params, 'lacunarity', 2)));
            const mode = strParam(params, 'mode', 'fbm');
            const seed = Math.round(numParam(params, 'seed', 1));
            let sum = 0;
            let amp = 1;
            let norm = 0;
            let p = baseP;
            for (let o = 0; o < octs; o++) {
              const nyq = o === 0 ? 1 : clamp01(1 - (p / (size * 0.5) - 0.5) * 2);
              if (o > 0 && nyq <= 0) break;
              let n = cpuPeriodicNoise(u, v, p, p, seed + o * 97);
              if (mode === 'ridged') {
                const t = 1 - Math.abs(n * 2 - 1);
                n = t * t;
              } else if (mode === 'turbulence') {
                n = Math.abs(n * 2 - 1);
              }
              const w = amp * nyq;
              sum += n * w;
              norm += w;
              amp *= pers;
              p = Math.min(2048, p * lac);
            }
            r = g = b = clamp01(sum / Math.max(norm, 1e-4));
          } else if (nt === 'voronoi') {
            const p = Math.max(1, Math.round(numParam(params, 'scale', 6)));
            const jit = numParam(params, 'jitter', 0.85);
            const mode = strParam(params, 'mode', 'f1');
            const seed = Math.round(numParam(params, 'seed', 1));
            const xu = u * p;
            const yv = v * p;
            const nx = Math.floor(xu);
            const ny = Math.floor(yv);
            const fx = xu - nx;
            const fy = yv - ny;
            let md1 = 8;
            let md2 = 8;
            let mrx = 0;
            let mry = 0;
            let bestGx = 0;
            let bestGy = 0;
            let cellVal = 0;
            for (let j = -2; j <= 2; j++) {
              for (let i = -2; i <= 2; i++) {
                const rnd = cpuHash(nx + i, ny + j, p, p, seed);
                const rx = i - fx + 0.5 + (rnd[0] - 0.5) * jit;
                const ry = j - fy + 0.5 + (rnd[1] - 0.5) * jit;
                const d = rx * rx + ry * ry;
                if (d < md1) {
                  md2 = md1;
                  md1 = d;
                  mrx = rx;
                  mry = ry;
                  bestGx = i;
                  bestGy = j;
                  cellVal = rnd[0];
                } else if (d < md2) {
                  md2 = d;
                }
              }
            }
            let val = 0;
            if (mode === 'f2mf1') {
              val = clamp01(Math.sqrt(md2) - Math.sqrt(md1));
            } else if (mode === 'edge') {
              let md = 8;
              for (let j = -2; j <= 2; j++) {
                for (let i = -2; i <= 2; i++) {
                  const gx = bestGx + i;
                  const gy = bestGy + j;
                  const rnd = cpuHash(nx + gx, ny + gy, p, p, seed);
                  const rx = gx - fx + 0.5 + (rnd[0] - 0.5) * jit;
                  const ry = gy - fy + 0.5 + (rnd[1] - 0.5) * jit;
                  const dx = rx - mrx;
                  const dy = ry - mry;
                  const d2 = dx * dx + dy * dy;
                  if (d2 > 1e-5) {
                    const dist = (0.5 * ((mrx + rx) * dx + (mry + ry) * dy)) / Math.sqrt(d2);
                    if (dist < md) md = dist;
                  }
                }
              }
              val = clamp01(md);
            } else if (mode === 'cell') {
              val = cellVal;
            } else {
              val = clamp01(Math.sqrt(md1));
            }
            r = g = b = val;
          } else if (nt === 'fibers') {
            const sx = Math.max(1, Math.round(numParam(params, 'scaleX', 20)));
            const sy = Math.max(1, Math.round(numParam(params, 'scaleY', 3)));
            const warp = numParam(params, 'warp', 0.35);
            const contrast = numParam(params, 'contrast', 1.4);
            const seed = Math.round(numParam(params, 'seed', 1));
            const w1 = cpuPeriodicNoise(u, v, 2, Math.max(1, sy), seed + 17) - 0.5;
            const w2 = cpuPeriodicNoise(u, v, 4, Math.max(2, sy * 2), seed + 53) - 0.5;
            const uw = u + (w1 * 0.7 + w2 * 0.3) * warp * 0.25;
            const nyq2 = clamp01(1 - (Math.max(sx * 2, sy * 2) / (size * 0.5) - 0.5) * 2);
            const nyq3 = clamp01(1 - (Math.max(sx * 4, sy * 4) / (size * 0.5) - 0.5) * 2);
            const wt1 = 0.55;
            const wt2 = 0.3 * nyq2;
            const wt3 = 0.15 * nyq3;
            const n1 = cpuPeriodicNoise(uw, v, sx, sy, seed);
            const n2 = nyq2 > 0 ? cpuPeriodicNoise(uw, v, Math.min(1024, sx * 2), Math.min(1024, sy * 2), seed + 97) : 0;
            const n3 = nyq3 > 0 ? cpuPeriodicNoise(uw, v, Math.min(1024, sx * 4), Math.min(1024, sy * 4), seed + 193) : 0;
            const f = (n1 * wt1 + n2 * wt2 + n3 * wt3) / (wt1 + wt2 + wt3);
            r = g = b = clamp01((f - 0.5) * contrast + 0.5);
          } else if (nt === 'gradient') {
            const mode = strParam(params, 'mode', 'mirror_y');
            const angle = numParam(params, 'angle', 0);
            const rep = Math.max(1, Math.round(numParam(params, 'repeat', 1)));
            const smoothAmt = numParam(params, 'smooth', 0.5);
            let t = 0;
            if (mode === 'linear') {
              const a = (angle * Math.PI) / 180;
              const dx = Math.cos(a);
              const dy = Math.sin(a);
              if (rep > 1) {
                let kx = Math.round(dx * rep);
                let ky = Math.round(dy * rep);
                if (kx * kx + ky * ky < 0.5) {
                  kx = 1;
                  ky = 0;
                }
                const d = u * kx + v * ky;
                t = d - Math.floor(d);
              } else {
                const span = Math.max(0.001, Math.abs(dx) + Math.abs(dy));
                t = clamp01(((u - 0.5) * dx + (v - 0.5) * dy) / span + 0.5);
              }
            } else if (mode === 'radial') {
              const rx = u * rep - Math.floor(u * rep) - 0.5;
              const ry = v * rep - Math.floor(v * rep) - 0.5;
              t = 1 - clamp01(Math.hypot(rx, ry) * 2);
            } else if (mode === 'mirror_x') {
              t = 1 - Math.abs(2 * (u * rep - Math.floor(u * rep)) - 1);
            } else {
              t = 1 - Math.abs(2 * (v * rep - Math.floor(v * rep)) - 1);
            }
            const sm = t * t * (3 - 2 * t);
            r = g = b = clamp01(t + (sm - t) * smoothAmt);
          } else if (nt === 'shape') {
            const shape = strParam(params, 'shape', 'circle');
            const rep = Math.max(1, Math.round(numParam(params, 'repeat', 2)));
            const sz = numParam(params, 'size', 0.7);
            const softness = numParam(params, 'softness', 0.08);
            const sides = Math.max(3, Math.round(numParam(params, 'sides', 6)));
            const soft = Math.max((1 / size) * rep * 1.5, softness);
            let val = 0;
            if (shape === 'circle') {
              const rx = u * rep - Math.floor(u * rep) - 0.5;
              const ry = v * rep - Math.floor(v * rep) - 0.5;
              val = 1 - cpuSmoothstep(sz - soft, sz + soft, Math.hypot(rx, ry) * 2);
            } else if (shape === 'polygon') {
              const rx = (u * rep - Math.floor(u * rep) - 0.5) * 2;
              const ry = (v * rep - Math.floor(v * rep) - 0.5) * 2;
              const len = Math.hypot(rx, ry);
              let d = 0;
              if (len >= 1e-5) {
                const a = Math.atan2(rx, ry) + Math.PI;
                const rad = (Math.PI * 2) / sides;
                d = Math.cos(Math.floor(0.5 + a / rad) * rad - a) * len;
              }
              const inR = sz * Math.cos(Math.PI / sides);
              val = 1 - cpuSmoothstep(inR - soft, inR + soft, d);
            } else if (shape === 'grid') {
              if (sz >= 0.999) {
                val = 1;
              } else {
                const fx = u * rep - Math.floor(u * rep);
                const fy = v * rep - Math.floor(v * rep);
                const edge = Math.min(Math.min(fx, 1 - fx), Math.min(fy, 1 - fy)) * 2;
                const thr = 1 - sz;
                const lo = Math.max(0, thr - soft);
                const hi = Math.max(lo + 0.001, Math.min(1, thr + soft));
                val = thr <= 0.001 ? 1 : cpuSmoothstep(lo, hi, edge);
              }
            } else if (shape === 'brick') {
              if (sz >= 0.999) {
                val = 1;
              } else {
                const rows = rep * 2;
                const sy = v * rows;
                const row = Math.floor(sy);
                const sx = u * rep + (((row % 2) + 2) % 2) * 0.5;
                const fx = sx - Math.floor(sx);
                const fy = sy - Math.floor(sy);
                const ex = Math.min(fx, 1 - fx) * 4;
                const ey = Math.min(fy, 1 - fy) * 2;
                const edge = Math.min(ex, ey);
                const thr = 1 - sz;
                const lo = Math.max(0, thr - soft);
                const hi = Math.max(lo + 0.001, Math.min(1, thr + soft));
                val = thr <= 0.001 ? 1 : cpuSmoothstep(lo, hi, edge);
              }
            } else {
              const fx = u * rep - Math.floor(u * rep);
              const d = Math.abs(fx - 0.5) * 2;
              val = 1 - cpuSmoothstep(sz - soft, sz + soft, d);
            }
            r = g = b = clamp01(val);
          } else if (nt === 'levels') {
            const src = getIn('in') || neutral;
            const inMin = numParam(params, 'inMin', 0);
            const inMax = numParam(params, 'inMax', 1);
            const gamma = Math.max(0.05, numParam(params, 'gamma', 1));
            const outMin = numParam(params, 'outMin', 0);
            const outMax = numParam(params, 'outMax', 1);
            const span = Math.max(1e-4, inMax - inMin);
            const invG = 1 / gamma;
            const tr = clamp01((src[idx] - inMin) / span);
            const tg = clamp01((src[idx + 1] - inMin) / span);
            const tb = clamp01((src[idx + 2] - inMin) / span);
            r = outMin + (outMax - outMin) * (tr <= 0 ? 0 : Math.pow(tr, invG));
            g = outMin + (outMax - outMin) * (tg <= 0 ? 0 : Math.pow(tg, invG));
            b = outMin + (outMax - outMin) * (tb <= 0 ? 0 : Math.pow(tb, invG));
            alpha = src[idx + 3];
          } else if (nt === 'colorize') {
            const src = getIn('in') || neutral;
            const lum = clamp01(
              (src[idx] * 0.299 + src[idx + 1] * 0.587 + src[idx + 2] * 0.114 - 0.5) *
                numParam(params, 'contrast', 1) +
                0.5
            );
            const mid = clamp01(numParam(params, 'midpoint', 0.5));
            const cA = parseHexRGB(params.colorA);
            const cB = parseHexRGB(params.colorB);
            const cC = parseHexRGB(params.colorC);
            if (lum < mid) {
              const t = lum / Math.max(0.05, mid);
              r = cA[0] + (cB[0] - cA[0]) * t;
              g = cA[1] + (cB[1] - cA[1]) * t;
              b = cA[2] + (cB[2] - cA[2]) * t;
            } else {
              const t = (lum - mid) / Math.max(0.05, 1 - mid);
              r = cB[0] + (cC[0] - cB[0]) * t;
              g = cB[1] + (cC[1] - cB[1]) * t;
              b = cB[2] + (cC[2] - cB[2]) * t;
            }
            alpha = src[idx + 3];
          } else if (nt === 'blend') {
            const a = getIn('a');
            const bBuf = getIn('b');
            const mBuf = getIn('mask');
            if (!a && !bBuf) {
              r = g = b = 0.5;
              alpha = 1;
            } else if (!a && bBuf) {
              r = bBuf[idx];
              g = bBuf[idx + 1];
              b = bBuf[idx + 2];
              alpha = bBuf[idx + 3];
            } else if (a && !bBuf) {
              r = a[idx];
              g = a[idx + 1];
              b = a[idx + 2];
              alpha = a[idx + 3];
            } else if (a && bBuf) {
              const m = mBuf ? mBuf[idx] * 0.299 + mBuf[idx + 1] * 0.587 + mBuf[idx + 2] * 0.114 : 1;
              const aa = a[idx + 3];
              const ba = bBuf[idx + 3];
              const sa = clamp01(numParam(params, 'opacity', 0.5) * m) * ba;
              const outA = clamp01(aa + sa * (1 - aa));
              const mode = strParam(params, 'mode', 'mix');
              if (mode === 'mix') {
                if (outA > 1e-4) {
                  r = (a[idx] * aa * (1 - sa) + bBuf[idx] * sa) / outA;
                  g = (a[idx + 1] * aa * (1 - sa) + bBuf[idx + 1] * sa) / outA;
                  b = (a[idx + 2] * aa * (1 - sa) + bBuf[idx + 2] * sa) / outA;
                } else {
                  r = g = b = 0;
                }
                alpha = outA;
              } else {
                const applyMode = (av: number, bv: number) => {
                  if (mode === 'add') return Math.min(1, av + bv);
                  if (mode === 'multiply') return av * bv;
                  if (mode === 'screen') return 1 - (1 - av) * (1 - bv);
                  if (mode === 'overlay') return av < 0.5 ? 2 * av * bv : 1 - 2 * (1 - av) * (1 - bv);
                  if (mode === 'max') return Math.max(av, bv);
                  if (mode === 'min') return Math.min(av, bv);
                  if (mode === 'subtract') return Math.max(0, av - bv);
                  return bv;
                };
                r = a[idx] + (applyMode(a[idx], bBuf[idx]) - a[idx]) * sa;
                g = a[idx + 1] + (applyMode(a[idx + 1], bBuf[idx + 1]) - a[idx + 1]) * sa;
                b = a[idx + 2] + (applyMode(a[idx + 2], bBuf[idx + 2]) - a[idx + 2]) * sa;
                alpha = outA;
              }
            }
          } else if (nt === 'warp') {
            const src = getIn('in') || neutral;
            const map = getIn('map');
            if (!map) {
              r = src[idx];
              g = src[idx + 1];
              b = src[idx + 2];
              alpha = src[idx + 3];
            } else {
              const mode = strParam(params, 'mode', 'gradient');
              const intensity = numParam(params, 'intensity', 0.08);
              let offU = 0;
              let offV = 0;
              if (mode === 'directional') {
                const vMap = sampleLum(map, size, u, v) - 0.5;
                const ang = (numParam(params, 'angle', 0) * Math.PI) / 180;
                offU = Math.cos(ang) * vMap * intensity;
                offV = Math.sin(ang) * vMap * intensity;
              } else {
                const eps = 1 / size;
                const hL = sampleLum(map, size, u - eps, v);
                const hR = sampleLum(map, size, u + eps, v);
                const hD = sampleLum(map, size, u, v - eps);
                const hU = sampleLum(map, size, u, v + eps);
                const inten = intensity * 8 * (size / 256);
                offU = (hR - hL) * inten;
                offV = (hU - hD) * inten;
              }
              const s = sampleBuf(src, size, u + offU, v + offV);
              r = s[0];
              g = s[1];
              b = s[2];
              alpha = s[3];
            }
          } else if (nt === 'invert') {
            const src = getIn('in') || neutral;
            const amt = clamp01(numParam(params, 'amount', 1));
            r = src[idx] + (1 - 2 * src[idx]) * amt;
            g = src[idx + 1] + (1 - 2 * src[idx + 1]) * amt;
            b = src[idx + 2] + (1 - 2 * src[idx + 2]) * amt;
            alpha = src[idx + 3];
          } else if (nt === 'transform') {
            const src = getIn('in') || neutral;
            const sx = numParam(params, 'scaleX', 1);
            const sy = numParam(params, 'scaleY', 1);
            const ox = numParam(params, 'offsetX', 0);
            const oy = numParam(params, 'offsetY', 0);
            const rot = (numParam(params, 'rotate', 0) * Math.PI) / 180;
            const ca = Math.cos(rot);
            const sa = Math.sin(rot);
            const cx = u - 0.5;
            const cy = v - 0.5;
            const rx = cx * ca - cy * sa;
            const ry = cx * sa + cy * ca;
            const s = sampleBuf(src, size, (rx + 0.5) * sx - ox, (ry + 0.5) * sy - oy);
            r = s[0];
            g = s[1];
            b = s[2];
            alpha = s[3];
          } else if (nt === 'normal') {
            const src = getIn('in') || neutral;
            const eps = 1 / size;
            const str = numParam(params, 'strength', 4) * (size / 256);
            const inv = strParam(params, 'invertY', 'no') === 'yes' ? -1 : 1;
            const tl = sampleLum(src, size, u - eps, v + eps);
            const tH = sampleLum(src, size, u, v + eps);
            const tr = sampleLum(src, size, u + eps, v + eps);
            const lH = sampleLum(src, size, u - eps, v);
            const rH = sampleLum(src, size, u + eps, v);
            const bl = sampleLum(src, size, u - eps, v - eps);
            const bH = sampleLum(src, size, u, v - eps);
            const br = sampleLum(src, size, u + eps, v - eps);
            const dX = tr + 2 * rH + br - (tl + 2 * lH + bl);
            const dY = tl + 2 * tH + tr - (bl + 2 * bH + br);
            const nx = -dX * str;
            const ny = -dY * str * inv;
            const len = Math.hypot(nx, ny, 1);
            r = (nx / len) * 0.5 + 0.5;
            g = (ny / len) * 0.5 + 0.5;
            b = (1 / len) * 0.5 + 0.5;
          } else if (nt === 'ao') {
            const src = getIn('in') || neutral;
            const h0 = src[idx] * 0.299 + src[idx + 1] * 0.587 + src[idx + 2] * 0.114;
            const rad = (numParam(params, 'radius', 8) * size) / 256;
            const str = numParam(params, 'strength', 1.2);
            const texel = 1 / size;
            let occ = 0;
            for (let i = 0; i < 16; i++) {
              const ang = (i * Math.PI * 2) / 16;
              const dx = Math.cos(ang);
              const dy = Math.sin(ang);
              let maxSlope = 0;
              for (let s = 1; s <= 6; s++) {
                const dist = (s / 6) * rad;
                const du = dx * texel * dist;
                const dv = dy * texel * dist;
                const hs = sampleLum(src, size, u + du, v + dv);
                const uvDist = Math.hypot(du, dv);
                const slope = (hs - h0) / Math.max(uvDist * 8, 0.001);
                if (slope > maxSlope) maxSlope = slope;
              }
              occ += maxSlope / Math.sqrt(1 + maxSlope * maxSlope);
            }
            const avgSinH = occ / 16;
            r = g = b = clamp01(1 - avgSinH * str);
          } else if (nt === 'wave') {
            const waveType = strParam(params, 'waveType', 'bands');
            const dir = strParam(params, 'direction', 'x');
            const prof = strParam(params, 'profile', 'sine');
            const sc = Math.max(1, Math.round(numParam(params, 'scale', 4)));
            const distortion = numParam(params, 'distortion', 2);
            const detail = Math.round(numParam(params, 'detail', 3));
            const seed = Math.round(numParam(params, 'seed', 1));
            let coord = 0;
            if (waveType === 'rings') {
              const px = (u - Math.floor(u)) - 0.5;
              const py = (v - Math.floor(v)) - 0.5;
              coord = Math.hypot(px, py) * sc * 2;
            } else {
              if (dir === 'y') coord = v * sc;
              else if (dir === 'diagonal') coord = (u + v) * sc;
              else coord = u * sc;
            }
            let dist = 0;
            if (distortion > 0) {
              let amp = 1;
              let norm = 0;
              let per = Math.max(2, sc);
              for (let o = 0; o < 6; o++) {
                if (o >= detail) break;
                const n = cpuPeriodicNoise(u, v, per, per, seed + o * 73) - 0.5;
                dist += n * amp;
                norm += amp;
                amp *= 0.5;
                per = Math.min(1024, per * 2);
              }
              dist /= Math.max(norm, 1e-4);
            }
            const phase = coord + dist * distortion;
            const fr = phase - Math.floor(phase);
            let val = 0;
            if (prof === 'saw') {
              val = fr;
            } else if (prof === 'triangle') {
              val = 1 - Math.abs(2 * fr - 1);
            } else {
              val = 0.5 + 0.5 * Math.sin(phase * Math.PI * 2);
            }
            r = g = b = clamp01(val);
          } else if (nt === 'checker') {
            const cx = Math.max(2, Math.round(numParam(params, 'scaleX', 4)) * 2);
            const cy = Math.max(2, Math.round(numParam(params, 'scaleY', 4)) * 2);
            const mortar = numParam(params, 'mortar', 0.02);
            const softness = numParam(params, 'softness', 0.01);
            const contrast = numParam(params, 'contrast', 1.0);
            const stX = (u - Math.floor(u)) * cx;
            const stY = (v - Math.floor(v)) * cy;
            const cellX = Math.floor(stX);
            const cellY = Math.floor(stY);
            const fx = stX - cellX;
            const fy = stY - cellY;
            const parity = ((cellX + cellY) % 2 + 2) % 2;
            const lo = 0.5 - 0.5 * contrast;
            const hi = 0.5 + 0.5 * contrast;
            const cellVal = lo + (hi - lo) * parity;
            const edge = Math.min(Math.min(fx, 1 - fx), Math.min(fy, 1 - fy)) * 2;
            let val = cellVal;
            if (mortar > 0.0001) {
              const soft = Math.max(0.001, softness);
              const mask = cpuSmoothstep(Math.max(0, mortar - soft), Math.min(1, mortar + soft), edge);
              val = cellVal * mask;
            } else if (softness > 0.0001) {
              const mask = cpuSmoothstep(0, softness, edge);
              val = 0.5 + (cellVal - 0.5) * mask;
            }
            r = g = b = clamp01(val);
          } else if (nt === 'brick') {
            const c = Math.max(1, Math.round(numParam(params, 'cols', 4)));
            const rows = Math.max(2, Math.round(numParam(params, 'rows', 8) * 0.5) * 2);
            const offset = numParam(params, 'offset', 0.5);
            const mortarSize = numParam(params, 'mortarSize', 0.04);
            const bevel = numParam(params, 'bevel', 0.06);
            const variation = numParam(params, 'variation', 0.35);
            const seed = Math.round(numParam(params, 'seed', 1));
            const stX = (u - Math.floor(u)) * c;
            const stY = (v - Math.floor(v)) * rows;
            const rawRow = Math.floor(stY);
            const rowId = ((rawRow % rows) + rows) % rows;
            const shift = rowId % 2 === 1 ? offset : 0;
            const sx = stX + shift;
            const rawCol = Math.floor(sx);
            const colId = ((rawCol % c) + c) % c;
            const fx = sx - rawCol;
            const fy = stY - rawRow;
            const ratio = Math.min(4, Math.max(0.5, rows / c));
            const ex = Math.min(fx, 1 - fx) * 2 * ratio;
            const ey = Math.min(fy, 1 - fy) * 2;
            const edge = Math.min(ex, ey);
            const soft = Math.max(0.002, bevel);
            const brickMask = cpuSmoothstep(mortarSize, mortarSize + soft, edge);
            const rnd = cpuHash(colId, rowId, c, rows, seed)[0];
            const brickH = 1 + (0.35 + 0.65 * rnd - 1) * variation;
            r = g = b = clamp01(brickMask * brickH);
          } else if (nt === 'musgrave') {
            const mode = strParam(params, 'mode', 'hetero');
            const basePeriod = Math.max(1, Math.round(numParam(params, 'scale', 4)));
            const octaves = Math.round(numParam(params, 'octaves', 5));
            const dim = numParam(params, 'dimension', 0.8);
            const lac = Math.max(1, numParam(params, 'lacunarity', 2));
            const offset = numParam(params, 'offset', 1.0);
            const seed = Math.round(numParam(params, 'seed', 7));
            const stepGain = Math.pow(lac, -dim);
            let val = 0;
            if (mode === 'fbm') {
              let sum = 0;
              let amp = 1;
              let norm = 0;
              for (let o = 0; o < octaves; o++) {
                const period = Math.min(2048, Math.max(1, Math.round(basePeriod * Math.pow(lac, o))));
                const nyq = o === 0 ? 1 : clamp01(1 - (period / (size * 0.5) - 0.5) * 2);
                if (o > 0 && nyq <= 0) break;
                const n01 = cpuPeriodicNoise(u, v, period, period, seed + o * 97);
                sum += n01 * amp * nyq;
                norm += amp * nyq;
                amp *= stepGain;
              }
              val = clamp01(sum / Math.max(norm, 1e-4));
            } else if (mode === 'hetero') {
              const n0 = cpuPeriodicNoise(u, v, basePeriod, basePeriod, seed) * 2 - 1;
              let result = Math.max(0, offset + n0);
              let weight = clamp01(result * 0.5);
              let maxVal = 1 + offset;
              let amp = stepGain;
              for (let o = 1; o < octaves; o++) {
                const period = Math.min(2048, Math.max(1, Math.round(basePeriod * Math.pow(lac, o))));
                const nyq = clamp01(1 - (period / (size * 0.5) - 0.5) * 2);
                if (nyq <= 0) break;
                const s = cpuPeriodicNoise(u, v, period, period, seed + o * 97) * 2 - 1;
                result += (offset + s) * amp * nyq * weight;
                maxVal += (1 + offset) * amp * nyq * 0.5;
                weight = clamp01(weight * Math.max(0, offset + s) * 0.5);
                amp *= stepGain;
              }
              val = clamp01(result / Math.max(maxVal * 0.85, 0.001));
            } else if (mode === 'hybrid') {
              const n0 = cpuPeriodicNoise(u, v, basePeriod, basePeriod, seed) * 2 - 1;
              let result = Math.max(0, (n0 + offset) * 0.5);
              let weight = clamp01(result);
              let maxVal = (1 + offset) * 0.5;
              let amp = stepGain;
              for (let o = 1; o < octaves; o++) {
                const period = Math.min(2048, Math.max(1, Math.round(basePeriod * Math.pow(lac, o))));
                const nyq = clamp01(1 - (period / (size * 0.5) - 0.5) * 2);
                if (nyq <= 0) break;
                const s = cpuPeriodicNoise(u, v, period, period, seed + o * 97) * 2 - 1;
                const sig = (s + offset) * 0.5 * amp;
                result += weight * sig * nyq;
                maxVal += weight * (1 + offset) * 0.5 * amp * nyq;
                weight = clamp01(weight * Math.max(0, s + offset) * 0.5);
                amp *= stepGain;
              }
              val = clamp01(result / Math.max(maxVal * 0.85, 0.001));
            } else {
              const n0 = cpuPeriodicNoise(u, v, basePeriod, basePeriod, seed) * 2 - 1;
              let sig0 = Math.max(0, offset - Math.abs(n0));
              sig0 = sig0 * sig0;
              let result = sig0;
              let weight = clamp01(sig0);
              let norm = 1;
              let amp = stepGain;
              for (let o = 1; o < octaves; o++) {
                const period = Math.min(2048, Math.max(1, Math.round(basePeriod * Math.pow(lac, o))));
                const nyq = clamp01(1 - (period / (size * 0.5) - 0.5) * 2);
                if (nyq <= 0) break;
                const s = cpuPeriodicNoise(u, v, period, period, seed + o * 97) * 2 - 1;
                let sig = Math.max(0, offset - Math.abs(s));
                sig = sig * sig * weight;
                weight = clamp01(sig * 2);
                result += sig * amp * nyq;
                norm += amp * nyq;
                amp *= stepGain;
              }
              val = clamp01(result / Math.max(norm * Math.max(1, offset * offset) * 0.65, 0.001));
            }
            r = g = b = val;
          } else if (nt === 'weave') {
            const cx = Math.max(2, Math.round(numParam(params, 'scaleX', 6) * 0.5) * 2);
            const cy = Math.max(2, Math.round(numParam(params, 'scaleY', 6) * 0.5) * 2);
            const width = numParam(params, 'width', 0.75);
            const depth = numParam(params, 'depth', 0.5);
            const roundness = numParam(params, 'roundness', 0.7);
            const stX = (u - Math.floor(u)) * cx;
            const stY = (v - Math.floor(v)) * cy;
            const cellX = Math.floor(stX);
            const cellY = Math.floor(stY);
            const fx = stX - cellX;
            const fy = stY - cellY;
            const invW = 1 / Math.max(0.05, width);
            const dx = Math.abs(fx - 0.5) * 2 * invW;
            const dy = Math.abs(fy - 0.5) * 2 * invW;
            const profX = dx < 1 ? Math.pow(Math.max(1e-4, 1 - dx * dx), roundness) : 0;
            const profY = dy < 1 ? Math.pow(Math.max(1e-4, 1 - dy * dy), roundness) : 0;
            const warpWave = Math.cos(Math.PI * (stY - 0.5) + Math.PI * (((cellX % 2) + 2) % 2));
            const weftWave = Math.cos(Math.PI * (stX - 0.5) + Math.PI * ((((cellY + 1) % 2) + 2) % 2));
            const hWarp = dx < 1 ? profX * (1 - 0.5 * depth * (1 - warpWave)) : 0;
            const hWeft = dy < 1 ? profY * (1 - 0.5 * depth * (1 - weftWave)) : 0;
            r = g = b = clamp01(Math.max(hWarp, hWeft));
          } else if (nt === 'tile_sampler') {
            const src = getIn('in') || neutral;
            const maskBuf = getIn('mask');
            const tx = Math.max(1, Math.round(numParam(params, 'tileX', 4)));
            const ty = Math.max(1, Math.round(numParam(params, 'tileY', 4)));
            const offset = numParam(params, 'offset', 0);
            const scale = numParam(params, 'scale', 0.9);
            const scaleRand = numParam(params, 'scaleRand', 0.15);
            const rotRand = numParam(params, 'rotRand', 0.25);
            const posRand = numParam(params, 'posRand', 0.15);
            const lumRand = numParam(params, 'lumRand', 0.2);
            const blendMode = strParam(params, 'blendMode', 'max');
            const seed = Math.round(numParam(params, 'seed', 1));
            const pX = (u - Math.floor(u)) * tx;
            const pY = (v - Math.floor(v)) * ty;
            const baseY = Math.floor(pY);
            let accR = 0;
            let accG = 0;
            let accB = 0;
            let accA = 0;
            for (let j = -1; j <= 1; j++) {
              const gy = baseY + j;
              const cy = ((gy % ty) + ty) % ty;
              const rowOff = cy % 2 === 1 ? offset : 0;
              const pRowX = pX - rowOff;
              const baseX = Math.floor(pRowX);
              for (let i = -1; i <= 1; i++) {
                const gx = baseX + i;
                const cx = ((gx % tx) + tx) % tx;
                const rnd1 = cpuHash(cx, cy, tx, ty, seed);
                const rnd2 = cpuHash(cx, cy, tx, ty, seed + 137);
                const cX = gx + 0.5 + rowOff + (rnd1[0] - 0.5) * posRand;
                const cY = gy + 0.5 + (rnd1[1] - 0.5) * posRand;
                const cu = cX / tx - Math.floor(cX / tx);
                const cv = cY / ty - Math.floor(cY / ty);
                const maskVal = maskBuf ? sampleLum(maskBuf, size, cu, cv) : 1;
                if (maskVal <= 0.001) continue;
                const dx = pX - cX;
                const dy = pY - cY;
                const tileScale = Math.max(0.05, scale * (1 + (rnd2[0] - 0.5) * 2 * scaleRand));
                const rot = (rnd2[1] - 0.5) * Math.PI * 2 * rotRand;
                const ca = Math.cos(rot);
                const sa = Math.sin(rot);
                const su = (dx * ca + dy * sa) / tileScale + 0.5;
                const sv = (-dx * sa + dy * ca) / tileScale + 0.5;
                if (su > 0 && su < 1 && sv > 0 && sv < 1) {
                  const edgeDist = Math.min(Math.min(su, 1 - su), Math.min(sv, 1 - sv));
                  const falloff = cpuSmoothstep(0, 0.08, edgeDist);
                  const lumHash = cpuHash(cx, cy, tx, ty, seed + 311)[0];
                  const lumMul = Math.min(1, Math.max(0.05, 1 - lumHash * lumRand));
                  const samp = sampleBuf(src, size, su, sv);
                  const sr = samp[0] * lumMul;
                  const sg = samp[1] * lumMul;
                  const sb = samp[2] * lumMul;
                  const tileAlpha = falloff * maskVal * samp[3];
                  if (blendMode === 'alpha') {
                    accR = sr * tileAlpha + accR * (1 - tileAlpha);
                    accG = sg * tileAlpha + accG * (1 - tileAlpha);
                    accB = sb * tileAlpha + accB * (1 - tileAlpha);
                    accA = tileAlpha + accA * (1 - tileAlpha);
                  } else if (blendMode === 'add') {
                    accR += sr * tileAlpha;
                    accG += sg * tileAlpha;
                    accB += sb * tileAlpha;
                    accA = clamp01(accA + tileAlpha);
                  } else {
                    if (sr * tileAlpha > accR) accR = sr * tileAlpha;
                    if (sg * tileAlpha > accG) accG = sg * tileAlpha;
                    if (sb * tileAlpha > accB) accB = sb * tileAlpha;
                    if (tileAlpha > accA) accA = tileAlpha;
                  }
                }
              }
            }
            if (blendMode === 'alpha') {
              if (accA > 1e-4) {
                r = clamp01(accR / accA);
                g = clamp01(accG / accA);
                b = clamp01(accB / accA);
              } else {
                r = g = b = 0;
              }
              alpha = clamp01(accA);
            } else {
              r = clamp01(accR);
              g = clamp01(accG);
              b = clamp01(accB);
              alpha = clamp01(accA);
            }
          } else if (nt === 'make_tileable') {
            const src = getIn('in') || neutral;
            const mode = strParam(params, 'mode', 'blend');
            const bw = Math.max(0.01, numParam(params, 'blendWidth', 0.25));
            const off = numParam(params, 'offset', 0.5);
            const u0 = u + off - Math.floor(u + off);
            const v0 = v + off - Math.floor(v + off);
            if (mode === 'mirror') {
              const mu = Math.abs(u0 * 2 - 1);
              const mv = Math.abs(v0 * 2 - 1);
              const s = sampleBuf(src, size, mu, mv);
              r = s[0];
              g = s[1];
              b = s[2];
              alpha = s[3];
            } else {
              const ew = (x: number) => cpuSmoothstep(0, bw, x) * cpuSmoothstep(0, bw, 1 - x);
              const shifts = [
                [0, 0],
                [0.5, 0],
                [0, 0.5],
                [0.5, 0.5],
              ];
              let ar = 0;
              let ag = 0;
              let ab = 0;
              let aa = 0;
              let er = 0;
              let eg = 0;
              let eb = 0;
              let ea = 0;
              let wsum = 0;
              for (let k = 0; k < 4; k++) {
                const uk = u0 + shifts[k][0] - Math.floor(u0 + shifts[k][0]);
                const vk = v0 + shifts[k][1] - Math.floor(v0 + shifts[k][1]);
                const wk = ew(uk) * ew(vk);
                const c = sampleBuf(src, size, uk, vk);
                ar += c[0] * wk;
                ag += c[1] * wk;
                ab += c[2] * wk;
                aa += c[3] * wk;
                er += c[0];
                eg += c[1];
                eb += c[2];
                ea += c[3];
                wsum += wk;
              }
              if (wsum > 1e-4) {
                r = ar / wsum;
                g = ag / wsum;
                b = ab / wsum;
                alpha = aa / wsum;
              } else {
                r = er * 0.25;
                g = eg * 0.25;
                b = eb * 0.25;
                alpha = ea * 0.25;
              }
            }
          } else if (nt === 'hex_tile') {
            const src = getIn('in') || neutral;
            const sc = Math.max(1, Math.round(numParam(params, 'scale', 2)));
            const rotRand = numParam(params, 'rotRand', 0.5);
            const blendAmt = numParam(params, 'blend', 0.25);
            const seed = Math.round(numParam(params, 'seed', 1));
            const cols = sc * 2;
            const rows = sc * 2;
            const stX = (u - Math.floor(u)) * cols;
            const stY = (v - Math.floor(v)) * rows;
            const k = Math.floor(stX);
            const r0 = Math.floor(stY);
            const r1 = r0 + 1;
            const fx = stX - k;
            const fy = stY - r0;
            let id0x = 0, id0y = 0, id1x = 0, id1y = 0, id2x = 0, id2y = 0;
            let d0x = 0, d0y = 0, d1x = 0, d1y = 0, d2x = 0, d2y = 0;
            let w0 = 0, w1 = 0, w2 = 0;
            if ((r0 & 1) === 0) {
              if (fx < 0.5 * fy) {
                id0x = k; id0y = r0; d0x = fx; d0y = fy;
                id1x = k; id1y = r1; d1x = fx - 0.5; d1y = fy - 1;
                id2x = k - 1; id2y = r1; d2x = fx + 0.5; d2y = fy - 1;
                w0 = 1 - fy; w1 = 0.5 * fy + fx; w2 = 0.5 * fy - fx;
              } else if (fx > 1 - 0.5 * fy) {
                id0x = k + 1; id0y = r0; d0x = fx - 1; d0y = fy;
                id1x = k + 1; id1y = r1; d1x = fx - 1.5; d1y = fy - 1;
                id2x = k; id2y = r1; d2x = fx - 0.5; d2y = fy - 1;
                w0 = 1 - fy; w1 = fx - (1 - 0.5 * fy); w2 = fy - w1;
              } else {
                id0x = k; id0y = r0; d0x = fx; d0y = fy;
                id1x = k + 1; id1y = r0; d1x = fx - 1; d1y = fy;
                id2x = k; id2y = r1; d2x = fx - 0.5; d2y = fy - 1;
                w2 = fy; w1 = fx - 0.5 * fy; w0 = 1 - w1 - w2;
              }
            } else {
              const gVal = 1 - fy;
              if (fx < 0.5 * gVal) {
                id0x = k; id0y = r1; d0x = fx; d0y = fy - 1;
                id1x = k; id1y = r0; d1x = fx - 0.5; d1y = fy;
                id2x = k - 1; id2y = r0; d2x = fx + 0.5; d2y = fy;
                w0 = fy; w1 = 0.5 * gVal + fx; w2 = 0.5 * gVal - fx;
              } else if (fx > 1 - 0.5 * gVal) {
                id0x = k + 1; id0y = r1; d0x = fx - 1; d0y = fy - 1;
                id1x = k + 1; id1y = r0; d1x = fx - 1.5; d1y = fy;
                id2x = k; id2y = r0; d2x = fx - 0.5; d2y = fy;
                w0 = fy; w1 = fx - (1 - 0.5 * gVal); w2 = gVal - w1;
              } else {
                id0x = k; id0y = r1; d0x = fx; d0y = fy - 1;
                id1x = k + 1; id1y = r1; d1x = fx - 1; d1y = fy - 1;
                id2x = k; id2y = r0; d2x = fx - 0.5; d2y = fy;
                w2 = gVal; w1 = fx - 0.5 * gVal; w0 = 1 - w1 - w2;
              }
            }
            const sampleVert = (vx: number, vy: number, dx: number, dy: number) => {
              const rnd = cpuHash(vx, vy, cols, rows, seed);
              const rotRnd = cpuHash(vx, vy, cols, rows, seed + 173)[0];
              const ang = (rotRnd - 0.5) * Math.PI * 2 * rotRand;
              const ca = Math.cos(ang);
              const sa = Math.sin(ang);
              const rdx = dx * ca - dy * sa;
              const rdy = dx * sa + dy * ca;
              const su = rnd[0] + rdx * sc;
              const sv = rnd[1] + rdy * sc;
              return sampleBuf(src, size, su - Math.floor(su), sv - Math.floor(sv));
            };
            const c0 = sampleVert(id0x, id0y, d0x / cols, d0y / rows);
            const c1 = sampleVert(id1x, id1y, d1x / cols, d1y / rows);
            const c2 = sampleVert(id2x, id2y, d2x / cols, d2y / rows);
            const expPow = 1 / Math.max(0.05, blendAmt * 2);
            const bw0 = w0 <= 0 ? 0 : Math.pow(w0, expPow);
            const bw1 = w1 <= 0 ? 0 : Math.pow(w1, expPow);
            const bw2 = w2 <= 0 ? 0 : Math.pow(w2, expPow);
            const bsum = Math.max(bw0 + bw1 + bw2, 1e-4);
            r = (c0[0] * bw0 + c1[0] * bw1 + c2[0] * bw2) / bsum;
            g = (c0[1] * bw0 + c1[1] * bw1 + c2[1] * bw2) / bsum;
            b = (c0[2] * bw0 + c1[2] * bw1 + c2[2] * bw2) / bsum;
            alpha = (c0[3] * bw0 + c1[3] * bw1 + c2[3] * bw2) / bsum;
          } else if (nt === 'mirror_tile') {
            const src = getIn('in') || neutral;
            const mx = strParam(params, 'mirrorX', 'alt');
            const my = strParam(params, 'mirrorY', 'alt');
            let tx = Math.max(1, Math.round(numParam(params, 'tileX', 2)));
            let ty = Math.max(1, Math.round(numParam(params, 'tileY', 2)));
            if (mx === 'alt') tx = Math.max(2, Math.round(tx * 0.5) * 2);
            if (my === 'alt') ty = Math.max(2, Math.round(ty * 0.5) * 2);
            const ox = numParam(params, 'offsetX', 0);
            const oy = numParam(params, 'offsetY', 0);
            const mirrorCoord = (p: number, mode: string) => {
              if (mode === 'alt') {
                const m = ((p % 2) + 2) % 2;
                return 1 - Math.abs(m - 1);
              }
              if (mode === 'sym') {
                const fr = p - Math.floor(p);
                return 1 - Math.abs(2 * fr - 1);
              }
              return p - Math.floor(p);
            };
            const s = sampleBuf(src, size, mirrorCoord(u * tx + ox, mx), mirrorCoord(v * ty + oy, my));
            r = s[0];
            g = s[1];
            b = s[2];
            alpha = s[3];
          } else if (nt === 'curvature') {
            const src = getIn('in') || neutral;
            const h0 = src[idx] * 0.299 + src[idx + 1] * 0.587 + src[idx + 2] * 0.114;
            const d = numParam(params, 'radius', 2) / 256;
            const axial =
              sampleLum(src, size, u + d, v) +
              sampleLum(src, size, u - d, v) +
              sampleLum(src, size, u, v + d) +
              sampleLum(src, size, u, v - d);
            const diag =
              sampleLum(src, size, u + d, v + d) +
              sampleLum(src, size, u - d, v + d) +
              sampleLum(src, size, u + d, v - d) +
              sampleLum(src, size, u - d, v - d);
            const avg = (axial * 2 + diag) / 12;
            r = g = b = clamp01(0.5 + (h0 - avg) * numParam(params, 'contrast', 2.5) * 4);
          }

          out[idx] = clamp01(r);
          out[idx + 1] = clamp01(g);
          out[idx + 2] = clamp01(b);
          out[idx + 3] = clamp01(alpha);
        }
      }
    }

    buffers.set(node.id, out);
    if (includeThumbs || (targetNodeId && node.id === targetNodeId)) {
      const nodeCanvas = bufToCanvas(out, size);
      nodeCanvases[node.id] = nodeCanvas;
      const dataUrl = nodeCanvas.toDataURL('image/png');
      nodeDataUrls[node.id] = dataUrl;
      if (includeThumbs) nodeThumbs[node.id] = dataUrl;
    }
  }

  const outIn = outputNode ? incoming.get(outputNode.id) : undefined;
  const outParams = outputNode?.data?.params || {};
  const defRough = Math.round(clamp01(numParam(outParams, 'roughnessDefault', 0.75)) * 255);
  const defAo = Math.round(clamp01(numParam(outParams, 'aoDefault', 1.0)) * 255);

  const readCh = (ch: TextureOutputChannel, dr: number, dg: number, db: number) => {
    const id = outIn?.get(ch);
    if (id && nodeCanvases[id]) return nodeCanvases[id];
    const buf = id ? buffers.get(id) : undefined;
    return buf ? bufToCanvas(buf, size) : makeSolidCanvas(size, dr, dg, db);
  };

  const channels: Record<TextureOutputChannel, HTMLCanvasElement> = {
    albedo: readCh('albedo', 128, 128, 128),
    normal: readCh('normal', 128, 128, 255),
    roughness: readCh('roughness', defRough, defRough, defRough),
    ao: readCh('ao', defAo, defAo, defAo),
    height: readCh('height', 128, 128, 128),
  };

  const channelDataUrls: Record<TextureOutputChannel, string> = {
    albedo: channels.albedo.toDataURL('image/png'),
    normal: channels.normal.toDataURL('image/png'),
    roughness: channels.roughness.toDataURL('image/png'),
    ao: channels.ao.toDataURL('image/png'),
    height: channels.height.toDataURL('image/png'),
  };

  if (outputNode && (includeThumbs || (targetNodeId && outputNode.id === targetNodeId))) {
    nodeCanvases[outputNode.id] = channels.albedo;
    nodeDataUrls[outputNode.id] = channelDataUrls.albedo;
    if (includeThumbs) nodeThumbs[outputNode.id] = channelDataUrls.albedo;
  }

  return { size, nodeThumbs, nodeCanvases, nodeDataUrls, channels, channelDataUrls, usedFallback: true };
}

/* ============================================================================
   PUBLIC EVALUATOR & EXPORT
   ============================================================================ */

export function evaluateTextureGraph(
  nodes: TextureGraphNode[],
  edges: TextureGraphEdge[],
  size = 256,
  opts: { thumbs?: boolean; onImageReady?: () => void; targetNodeId?: string } = {}
): TextureEvalResult {
  const includeThumbs = opts.thumbs !== false;
  const glState = getGLState();
  if (glState) {
    try {
      return evaluateTextureGraphWebGL2(glState, nodes, edges, size, includeThumbs, opts.onImageReady, opts.targetNodeId);
    } catch (err) {
      console.warn('WebGL2 texture evaluation failed, falling back to 2D canvas:', err);
    }
  }
  return evaluateTextureGraphFallback(nodes, edges, size, includeThumbs, opts.onImageReady, opts.targetNodeId);
}

function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      if (!blob) {
        reject(new Error('Failed to encode PNG'));
        return;
      }
      resolve(new Uint8Array(await blob.arrayBuffer()));
    }, 'image/png');
  });
}

const safeTexName = (n: string) =>
  String(n)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/[^A-Za-z0-9 _.-]+/g, '_') || 'Texture';

export async function exportTexturePack(rec: TextureGraphRecord, size = 1024): Promise<Blob> {
  await preloadGraphImages(rec.nodes);
  const res = evaluateTextureGraph(rec.nodes, rec.edges, size, { thumbs: false });
  const channels: TextureOutputChannel[] = ['albedo', 'normal', 'roughness', 'ao', 'height'];
  const files = await Promise.all(
    channels.map(async (ch) => ({
      name: `${ch}.png`,
      data: await canvasToPngBytes(res.channels[ch]),
    }))
  );
  const blob = makeZip(files);
  if (typeof document !== 'undefined') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${safeTexName(rec.name)}_textures.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  return blob;
}
