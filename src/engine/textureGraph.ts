import { CELL_PARAMS, CELL_PORTS } from './textureNodesFoliage';
import type {
  TextureEvalResult,
  TextureGraphEdge,
  TextureGraphNode,
  TextureGraphRecord,
  TextureGroupDef,
  TextureNodeDef,
  TextureNodeType,
  TextureOutputChannel,
} from './types';
import { encodePNG, makeZip } from './zip';
import { saveBlob } from '../platform/saveFile';
import { godotSafe, makeStandardMaterialTres } from './godotExport';
import * as THREE from 'three';
import { needsPieces, sheetPiece } from './sheetPieces';
import { foliageFilter, foliageShader } from './foliageFilters';
import { classifyMask, distanceField } from './distanceField';
import { EXTRA_NODES } from './textureNodesExtra';
import { bakeMesh, type BakeOutput, type BakeView } from './meshBake';
import { DEFAULT_CURVE, DEFAULT_GRADIENT, GLSL_LUT, LUT_N, curveLut, gradientLutRgba, isIdentityCurve, serializeGradient, type GradientInterp } from './rampCurve';
import {
  DEFAULT_QUAD_CORNERS,
  DEFAULT_QUAD_PARAMS,
  computeQuadHomography,
  mapQuadPoint,
  orderQuadPoints,
  quadCornersToParams,
  readQuadCorners,
  transformQuadST,
  type QuadCorners,
  type QuadPoint,
} from './quadHomography';

import {
  appendSpacedClonePoints,
  flattenCloneDabs,
  parseCloneStrokes,
  serializeCloneStrokes,
  type CloneDab,
  type CloneStroke,
} from './cloneStamp';

export {
  DEFAULT_QUAD_CORNERS,
  DEFAULT_QUAD_PARAMS,
  computeQuadHomography,
  mapQuadPoint,
  orderQuadPoints,
  quadCornersToParams,
  readQuadCorners,
  transformQuadST,
  type QuadCorners,
  type QuadPoint,
  appendSpacedClonePoints,
  flattenCloneDabs,
  parseCloneStrokes,
  serializeCloneStrokes,
  type CloneDab,
  type CloneStroke,
};

/** Color Ramp saves from before the gradient widget: c0..c3 at 0, p1, p2, 1. */
function legacyRamp(p: Record<string, number | string>): string {
  const c = (k: string, d: string) => (typeof p[k] === 'string' && /^#[0-9a-f]{6}$/i.test(p[k] as string) ? (p[k] as string) : d);
  const n = (k: string, d: number) => (Number.isFinite(Number(p[k])) && p[k] !== '' && p[k] !== undefined ? Number(p[k]) : d);
  const p1 = Math.min(0.98, Math.max(0.01, n('p1', 0.33)));
  const p2 = Math.min(0.99, Math.max(p1 + 0.01, n('p2', 0.67)));
  if (p.interpolation === 'step') {
    // the old Step mode switched colour at the middle of each segment
    return serializeGradient([
      [0, c('c0', '#161914')],
      [p1 / 2, c('c1', '#3d5c28')],
      [(p1 + p2) / 2, c('c2', '#71993e')],
      [(p2 + 1) / 2, c('c3', '#bed47b')],
      [1, c('c3', '#bed47b')],
    ]);
  }
  return serializeGradient([
    [0, c('c0', '#161914')],
    [p1, c('c1', '#3d5c28')],
    [p2, c('c2', '#71993e')],
    [1, c('c3', '#bed47b')],
  ]);
}
const rampLutCache = new Map<string, number[]>();
function rampLutFor(
  params: Record<string, number | string>,
  fallbackRamp?: string,
  defaultInterp: GradientInterp = 'smooth'
): number[] {
  const src = typeof params.ramp === 'string' ? params.ramp : fallbackRamp ?? legacyRamp(params);
  const interp = String(params.interpolation ?? defaultInterp) as GradientInterp;
  const key = interp + src;
  let lut = rampLutCache.get(key);
  if (!lut) {
    lut = gradientLutRgba(src, interp);
    if (rampLutCache.size > 256) rampLutCache.clear();
    rampLutCache.set(key, lut);
  }
  return lut;
}

/* ============================================================================
   NODE DEFINITIONS
   ============================================================================ */

const BASE_NODE_DEFS = {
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
    outputs: [
      { id: 'out', label: 'Out' }, { id: 'id', label: 'Cell ID' }, { id: 'edge', label: 'Edge Distance' },
      { id: 'x', label: 'From centre X' }, { id: 'y', label: 'From centre Y' }, { id: 'facet', label: 'Facet height' },
    ],
    portParams: { id: { mode: 'cell' }, edge: { mode: 'edge' }, x: { mode: 'x' }, y: { mode: 'y' }, facet: { mode: 'facet' } },
    params: [
      { key: 'scale', label: 'Scale', type: 'range', min: 1, max: 32, step: 1, default: 6 },
      { key: 'cellsX', label: 'Cells X (0 = Scale)', type: 'range', min: 0, max: 128, step: 1, default: 0 },
      { key: 'cellsY', label: 'Cells Y (0 = Scale)', type: 'range', min: 0, max: 128, step: 1, default: 0 },
      { key: 'tilt', label: 'Facet tilt', type: 'range', min: 0, max: 1, step: 0.01, default: 0.8 },
      { key: 'jitter', label: 'Jitter', type: 'range', min: 0, max: 1, step: 0.05, default: 0.85 },
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        options: [
          { value: 'f1', label: 'F1 Distance' },
          { value: 'f2mf1', label: 'F2 - F1 Cracks' },
          { value: 'edge', label: 'Edge Distance' },
          { value: 'facet', label: 'Facet height' },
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
          { value: 'angular', label: 'Angular (Conic)' },
          { value: 'diamond', label: 'Diamond' },
          { value: 'box', label: 'Box' },
        ],
        default: 'mirror_y',
      },
      { key: 'ramp', label: 'Colors & Alpha', type: 'gradient', default: DEFAULT_GRADIENT },
      {
        key: 'interpolation',
        label: 'Interp',
        type: 'select',
        options: [
          { value: 'linear', label: 'Linear' },
          { value: 'smooth', label: 'Smooth' },
          { value: 'step', label: 'Constant (Stepped)' },
        ],
        default: 'linear',
      },
      { key: 'steps', label: 'Steps (0 = smooth)', type: 'range', min: 0, max: 32, step: 1, default: 0 },
      { key: 'angle', label: 'Angle', type: 'range', min: 0, max: 360, step: 5, default: 0 },
      { key: 'repeat', label: 'Repeat', type: 'range', min: 1, max: 16, step: 1, default: 1 },
      { key: 'offset', label: 'Offset', type: 'range', min: -1, max: 1, step: 0.02, default: 0 },
      { key: 'smooth', label: 'Ease', type: 'range', min: 0, max: 1, step: 0.05, default: 0.5 },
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
          { value: 'rectangle', label: 'Rounded rectangle' },
          { value: 'circle', label: 'Circle' },
          { value: 'polygon', label: 'Polygon' },
          { value: 'grid', label: 'Grid' },
          { value: 'brick', label: 'Brick' },
          { value: 'stripes', label: 'Stripes' },
        ],
        default: 'circle',
      },
      { key: 'positionX', label: 'Position X', type: 'range', min: 0, max: 1, step: 0.001, default: 0.5 },
      { key: 'positionY', label: 'Position Y', type: 'range', min: 0, max: 1, step: 0.001, default: 0.5 },
      { key: 'height', label: 'Rectangle height', type: 'range', min: 0.01, max: 1, step: 0.01, default: 0.5 },
      { key: 'radius', label: 'Corner radius', type: 'range', min: 0, max: 0.5, step: 0.005, default: 0.08 },
      { key: 'radiusVar', label: 'Radius variation', type: 'range', min: 0, max: 1, step: 0.01, default: 0 },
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
    outputs: [{ id: 'out', label: 'Out' }, { id: 'id', label: 'Cell ID' }],
    portParams: { id: { output: 'id' } },
    params: [
      { key: 'cols', label: 'Columns', type: 'range', min: 1, max: 16, step: 1, default: 4 },
      { key: 'rows', label: 'Rows', type: 'range', min: 1, max: 24, step: 1, default: 8 },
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
  leaf_blade: {
    type: 'leaf_blade',
    label: 'Leaf / Blade',
    category: 'Generator',
    inputs: [],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      {
        key: 'kind',
        label: 'Kind',
        type: 'select',
        options: [
          { value: 'leaf', label: 'Leaf' },
          { value: 'blade', label: 'Grass Blade' },
          { value: 'fern', label: 'Fern Frond' },
        ],
        default: 'leaf',
      },
      { key: 'length', label: 'Length', type: 'range', min: 0.3, max: 0.95, step: 0.05, default: 0.8 },
      { key: 'width', label: 'Width', type: 'range', min: 0.08, max: 0.8, step: 0.02, default: 0.36 },
      { key: 'taper', label: 'Taper', type: 'range', min: 0.1, max: 1.0, step: 0.05, default: 0.65 },
      { key: 'curve', label: 'Curve', type: 'range', min: -0.5, max: 0.5, step: 0.05, default: 0.08 },
      { key: 'serration', label: 'Serration', type: 'range', min: 0, max: 0.3, step: 0.02, default: 0.06 },
      { key: 'veins', label: 'Veins', type: 'range', min: 0, max: 1, step: 0.05, default: 0.5 },
      { key: 'stem', label: 'Stem', type: 'range', min: 0, max: 0.3, step: 0.02, default: 0.12 },
      { key: 'colorA', label: 'Base Color', type: 'color', default: '#2e591d' },
      { key: 'colorB', label: 'Tip Color', type: 'color', default: '#70a83b' },
    ],
  },
  veins: {
    type: 'veins',
    label: 'Veins / Cracks',
    category: 'Generator',
    inputs: [],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'scale', label: 'Scale', type: 'range', min: 2, max: 16, step: 1, default: 5 },
      { key: 'jitter', label: 'Jitter', type: 'range', min: 0, max: 1, step: 0.05, default: 0.85 },
      { key: 'thickness', label: 'Thickness', type: 'range', min: 0.01, max: 0.25, step: 0.01, default: 0.06 },
      { key: 'warp', label: 'Warp', type: 'range', min: 0, max: 0.4, step: 0.02, default: 0.12 },
      { key: 'branches', label: 'Branches', type: 'range', min: 1, max: 3, step: 1, default: 2 },
      { key: 'seed', label: 'Seed', type: 'range', min: 0, max: 999, step: 1, default: 1 },
    ],
  },
  splatter: {
    type: 'splatter',
    label: 'Splatter',
    category: 'Generator',
    // Optional stamps: when any are connected one is picked at random per scatter and replaces the built-in Shape.
    inputs: [
      { id: 'stamp', label: 'Stamp' },
      { id: 'stamp2', label: 'Stamp 2' },
      { id: 'stamp3', label: 'Stamp 3' },
      { id: 'stamp4', label: 'Stamp 4' },
    ],
    // 'id' output: same layout, each stamp filled with a random gray value (feeds Color Variation).
    outputs: [
      { id: 'out', label: 'Out' },
      { id: 'id', label: 'ID' },
    ],
    portParams: { id: { output: 'id' } },
    params: [
      {
        key: 'shape',
        label: 'Shape',
        type: 'select',
        options: [
          { value: 'circle', label: 'Circle' },
          { value: 'needle', label: 'Needle' },
          { value: 'diamond', label: 'Diamond' },
          { value: 'leaf', label: 'Leaf' },
        ],
        default: 'leaf',
      },
      {
        key: 'stampMask',
        label: 'Stamp Mask',
        type: 'select',
        options: [
          { value: 'alpha', label: 'Alpha' },
          { value: 'luma', label: 'Luminance' },
        ],
        default: 'alpha',
      },
      { key: 'count', label: 'Count', type: 'range', min: 4, max: 48, step: 2, default: 18 },
      { key: 'size', label: 'Size', type: 'range', min: 0.05, max: 0.4, step: 0.01, default: 0.16 },
      { key: 'sizeRand', label: 'Size Rand', type: 'range', min: 0, max: 0.8, step: 0.05, default: 0.35 },
      { key: 'rotRand', label: 'Rot Rand', type: 'range', min: 0, max: 1, step: 0.05, default: 1 },
      { key: 'opacity', label: 'Opacity', type: 'range', min: 0.3, max: 1, step: 0.05, default: 0.9 },
      {
        key: 'alphaOut',
        label: 'Alpha Out',
        type: 'select',
        options: [
          { value: 'yes', label: 'Transparent BG' },
          { value: 'no', label: 'Opaque Height' },
        ],
        default: 'yes',
      },
      { key: 'seed', label: 'Seed', type: 'range', min: 0, max: 999, step: 1, default: 1 },
      {
        key: 'output',
        label: 'Output',
        type: 'select',
        options: [
          { value: 'image', label: 'Image' },
          { value: 'id', label: 'Stamp ID' },
        ],
        default: 'image',
      },
    ],
  },
  cellular_fbm: {
    type: 'cellular_fbm',
    label: 'Curl / Worley FBM',
    category: 'Generator',
    inputs: [],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        options: [
          { value: 'worley_fbm', label: 'Worley FBM' },
          { value: 'curl', label: 'Curl Noise' },
          { value: 'billow', label: 'Billow' },
        ],
        default: 'worley_fbm',
      },
      { key: 'scale', label: 'Scale', type: 'range', min: 1, max: 24, step: 1, default: 4 },
      { key: 'octaves', label: 'Octaves', type: 'range', min: 1, max: 6, step: 1, default: 4 },
      { key: 'gain', label: 'Gain', type: 'range', min: 0.2, max: 0.8, step: 0.05, default: 0.5 },
      { key: 'curlAmt', label: 'Curl Amount', type: 'range', min: 0, max: 2, step: 0.1, default: 0.8 },
      { key: 'seed', label: 'Seed', type: 'range', min: 0, max: 999, step: 1, default: 1 },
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
      { key: 'cropX', label: 'Crop X', type: 'range', min: 0, max: 0.998, step: 0.001, default: 0 },
      { key: 'cropY', label: 'Crop Y', type: 'range', min: 0, max: 0.998, step: 0.001, default: 0 },
      { key: 'cropW', label: 'Crop W', type: 'range', min: 0.002, max: 1, step: 0.001, default: 1 },
      { key: 'cropH', label: 'Crop H', type: 'range', min: 0.002, max: 1, step: 0.001, default: 1 },
    ],
  },
  quad_grab: {
    type: 'quad_grab',
    label: 'Quad Grab',
    category: 'Generator',
    inputs: [],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'src', label: 'Source', type: 'image', default: '' },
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
      {
        key: 'rotate',
        label: 'Rotate',
        type: 'select',
        options: [
          { value: '0', label: '0°' },
          { value: '90', label: '90°' },
          { value: '180', label: '180°' },
          { value: '270', label: '270°' },
        ],
        default: '0',
      },
      {
        key: 'flip',
        label: 'Flip',
        type: 'select',
        options: [
          { value: 'none', label: 'None' },
          { value: 'h', label: 'Horizontal' },
          { value: 'v', label: 'Vertical' },
        ],
        default: 'none',
      },
      { key: 'p0x', label: 'TL X', type: 'range', min: 0, max: 1, step: 0.001, default: 0.1, inspectorOnly: true },
      { key: 'p0y', label: 'TL Y', type: 'range', min: 0, max: 1, step: 0.001, default: 0.1, inspectorOnly: true },
      { key: 'p1x', label: 'TR X', type: 'range', min: 0, max: 1, step: 0.001, default: 0.9, inspectorOnly: true },
      { key: 'p1y', label: 'TR Y', type: 'range', min: 0, max: 1, step: 0.001, default: 0.1, inspectorOnly: true },
      { key: 'p2x', label: 'BR X', type: 'range', min: 0, max: 1, step: 0.001, default: 0.9, inspectorOnly: true },
      { key: 'p2y', label: 'BR Y', type: 'range', min: 0, max: 1, step: 0.001, default: 0.9, inspectorOnly: true },
      { key: 'p3x', label: 'BL X', type: 'range', min: 0, max: 1, step: 0.001, default: 0.1, inspectorOnly: true },
      { key: 'p3y', label: 'BL Y', type: 'range', min: 0, max: 1, step: 0.001, default: 0.9, inspectorOnly: true },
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
  height_blend: {
    type: 'height_blend',
    label: 'Height Blend',
    category: 'Filter',
    inputs: [
      { id: 'a', label: 'Base' },
      { id: 'b', label: 'Top' },
      { id: 'hA', label: 'Height A' },
      { id: 'hB', label: 'Height B' },
    ],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'offset', label: 'Offset', type: 'range', min: -0.5, max: 0.5, step: 0.02, default: 0 },
      { key: 'contrast', label: 'Contrast', type: 'range', min: 0.01, max: 0.5, step: 0.01, default: 0.12 },
    ],
  },
  rgba_pack: {
    type: 'rgba_pack',
    label: 'RGBA Pack',
    category: 'Filter',
    inputs: [
      { id: 'r', label: 'R / RGB' },
      { id: 'g', label: 'G' },
      { id: 'b', label: 'B' },
      { id: 'a', label: 'Alpha' },
    ],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        options: [
          { value: 'rgb_alpha', label: 'RGB + Alpha' },
          { value: 'channels', label: 'R / G / B / A' },
        ],
        default: 'rgb_alpha',
      },
    ],
  },
  rgba_split: {
    type: 'rgba_split',
    label: 'Channel Split',
    category: 'Filter',
    inputs: [{ id: 'in', label: 'In' }],
    // 'out' follows the Channel param (kept for older graphs); the rest are fixed channels.
    outputs: [
      { id: 'out', label: 'Selected' },
      { id: 'r', label: 'R' },
      { id: 'g', label: 'G' },
      { id: 'b', label: 'B' },
      { id: 'a', label: 'A' },
      { id: 'luma', label: 'Luma' },
    ],
    portParams: {
      r: { channel: 'r' },
      g: { channel: 'g' },
      b: { channel: 'b' },
      a: { channel: 'a' },
      luma: { channel: 'luma' },
    },
    params: [
      {
        key: 'channel',
        label: 'Channel',
        type: 'select',
        options: [
          { value: 'a', label: 'Alpha' },
          { value: 'r', label: 'Red' },
          { value: 'g', label: 'Green' },
          { value: 'b', label: 'Blue' },
          { value: 'luma', label: 'Luminance' },
          { value: 'rgb', label: 'Opaque RGB' },
        ],
        default: 'a',
      },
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
  simplify: {
    type: 'simplify', label: 'Simplify (Kuwahara)', category: 'Filter',
    inputs: [{ id: 'in', label: 'In' }], outputs: [{ id: 'out', label: 'Out' }],
    params: [{ key: 'radius', label: 'Radius (px)', type: 'range', min: 1, max: 8, step: 1, default: 3 }],
  },
  smooth_outline: {
    type: 'smooth_outline', label: 'Smooth Outline', category: 'Filter',
    inputs: [{ id: 'in', label: 'In' }], outputs: [{ id: 'out', label: 'Out' }],
    params: [{ key: 'radius', label: 'Radius (px)', type: 'range', min: 1, max: 8, step: 1, default: 2 }],
  },
  sheet_cell: {
    type: 'sheet_cell', label: 'Sheet Cell', category: 'Tiling',
    inputs: [{ id: 'in', label: 'Sheet' }], outputs: [{ id: 'out', label: 'Cell' }],
    params: [
      { key: 'rows', label: 'Rows', type: 'range', min: 1, max: 64, step: 1, default: 2 },
      { key: 'columns', label: 'Columns', type: 'range', min: 1, max: 64, step: 1, default: 2 },
      { key: 'cell', label: 'Cell / piece (from 1)', type: 'range', min: 1, max: 4096, step: 1, default: 1 },
      { key: 'mode', label: 'Select', type: 'select', default: 'grid', options: [
        {value:'grid',label:'Grid'}, {value:'piece',label:'By detected piece'},
      ] },
      { key: 'removeCrumbs', label: 'Remove crumbs', type: 'select', default: 'off', options: [{value:'off',label:'Off'},{value:'on',label:'On'}] },
      { key: 'expand', label: 'Expand', type: 'select', default: 'off', options: [{value:'off',label:'Off'},{value:'on',label:'On'}] },
      { key: 'trim', label: 'Trim and centre', type: 'select', default: 'off', options: [{value:'off',label:'Off'},{value:'on',label:'On'}] },
      { key: 'minSize', label: 'Min piece (%)', type:'range', min:0, max:100, step:1, default:3, inspectorOnly:true },
      { key: 'merge', label: 'Join nearby (px)', type:'range', min:0, max:32, step:1, default:0, inspectorOnly:true },
      { key: 'margin', label: 'Margin (px)', type:'range', min:0, max:128, step:1, default:0, inspectorOnly:true },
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
  slope_blur: {
    type: 'slope_blur',
    label: 'Slope Blur',
    category: 'Filter',
    inputs: [
      { id: 'in', label: 'In' },
      { id: 'slope', label: 'Slope Map' },
    ],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'intensity', label: 'Intensity', type: 'range', min: 0, max: 0.25, step: 0.01, default: 0.06 },
      { key: 'samples', label: 'Samples', type: 'range', min: 4, max: 16, step: 2, default: 8 },
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        options: [
          { value: 'blur', label: 'Blur' },
          { value: 'min', label: 'Min' },
          { value: 'max', label: 'Max' },
        ],
        default: 'blur',
      },
    ],
  },
  dir_blur: {
    type: 'dir_blur',
    label: 'Directional Blur',
    category: 'Filter',
    inputs: [{ id: 'in', label: 'In' }],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'angle', label: 'Angle', type: 'range', min: 0, max: 360, step: 15, default: 0 },
      { key: 'length', label: 'Length', type: 'range', min: 0, max: 0.25, step: 0.01, default: 0.06 },
      { key: 'samples', label: 'Samples', type: 'range', min: 4, max: 16, step: 2, default: 10 },
    ],
  },
  bevel: {
    type: 'bevel',
    label: 'Bevel / Distance',
    category: 'Filter',
    inputs: [{ id: 'in', label: 'In' }],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
        { key: 'wrap', label: 'Wrap edges', type: 'select', default: 'on',
          options: [{ value: 'on', label: 'Repeat' }, { value: 'off', label: 'No wrapping' }] },
      { key: 'radius', label: 'Radius', type: 'range', min: 1, max: 16, step: 1, default: 6 },
      { key: 'curve', label: 'Curve', type: 'range', min: 0.3, max: 3.0, step: 0.1, default: 1.0 },
      { key: 'threshold', label: 'Threshold', type: 'range', min: 0.05, max: 0.95, step: 0.05, default: 0.5 },
      {
        key: 'source',
        label: 'Source',
        type: 'select',
        options: [
          { value: 'luma', label: 'Luminance' },
          { value: 'alpha', label: 'Alpha' },
        ],
        default: 'luma',
      },
    ],
  },
  color_ramp: {
    type: 'color_ramp',
    label: 'Color Ramp',
    category: 'Filter',
    inputs: [{ id: 'in', label: 'In' }],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      {
        key: 'ramp',
        label: 'Ramp',
        type: 'gradient',
        default: '[[0,"#161914"],[0.33,"#3d5c28"],[0.67,"#71993e"],[1,"#bed47b"]]',
        // saves from before the gradient widget stored 4 colors + 2 positions
        fallback: (p) => legacyRamp(p),
      },
      {
        key: 'interpolation',
        label: 'Interp',
        type: 'select',
        options: [
          { value: 'linear', label: 'Linear' },
          { value: 'smooth', label: 'Smooth' },
          { value: 'step', label: 'Constant' },
        ],
        default: 'smooth',
      },
      {
        key: 'source',
        label: 'Map From',
        type: 'select',
        options: [
          { value: 'luma', label: 'Luminance' },
          { value: 'r', label: 'Red' },
          { value: 'alpha', label: 'Alpha' },
        ],
        default: 'luma',
      },
      {
        key: 'alphaMode',
        label: 'Alpha',
        type: 'select',
        options: [
          { value: 'multiply', label: 'Multiply Input' },
          { value: 'replace', label: 'Use Ramp Alpha' },
          { value: 'keep', label: 'Keep Input' },
        ],
        default: 'multiply',
      },
    ],
  },
  hsl: {
    type: 'hsl',
    label: 'HSL Adjust',
    category: 'Filter',
    inputs: [{ id: 'in', label: 'In' }],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'hue', label: 'Hue', type: 'range', min: -180, max: 180, step: 5, default: 0 },
      { key: 'saturation', label: 'Saturation', type: 'range', min: 0, max: 2, step: 0.05, default: 1 },
      { key: 'lightness', label: 'Lightness', type: 'range', min: -0.5, max: 0.5, step: 0.02, default: 0 },
      { key: 'contrast', label: 'Contrast', type: 'range', min: 0.5, max: 2, step: 0.05, default: 1 },
    ],
  },
  alpha_cutout: {
    type: 'alpha_cutout',
    label: 'Alpha Cutout',
    category: 'Filter',
    inputs: [{ id: 'in', label: 'In' }],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        options: [
          { value: 'auto_key', label: 'Auto Corner Key' },
          { value: 'key', label: 'Color Key' },
          { value: 'luma', label: 'Luminance' },
          { value: 'alpha', label: 'Alpha' },
        ],
        default: 'key',
      },
      { key: 'keyColor', label: 'Key Color', type: 'color', default: '#000000' },
      { key: 'threshold', label: 'Threshold', type: 'range', min: 0.01, max: 0.95, step: 0.02, default: 0.14 },
      { key: 'softness', label: 'Softness', type: 'range', min: 0, max: 0.3, step: 0.01, default: 0.06 },
      { key: 'erode', label: 'Erode / Dilate', type: 'range', min: -4, max: 4, step: 1, default: 0 },
      {
        key: 'invert',
        label: 'Invert Alpha',
        type: 'select',
        options: [
          { value: 'no', label: 'No' },
          { value: 'yes', label: 'Yes' },
        ],
        default: 'no',
      },
      {
        key: 'bleed',
        label: 'Edge Bleed',
        type: 'select',
        options: [
          { value: 'yes', label: 'Yes' },
          { value: 'no', label: 'No' },
        ],
        default: 'yes',
      },
    ],
  },
  high_pass: {
    type: 'high_pass',
    label: 'High-Pass',
    category: 'Filter',
    inputs: [{ id: 'in', label: 'In' }],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'radius', label: 'Radius', type: 'range', min: 2, max: 24, step: 1, default: 8 },
      { key: 'strength', label: 'Strength', type: 'range', min: 0.5, max: 3.0, step: 0.1, default: 1.2 },
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        options: [
          { value: 'delight', label: 'De-Light' },
          { value: 'neutral', label: 'Neutral' },
        ],
        default: 'delight',
      },
    ],
  },
  exposure: {
    type: 'exposure',
    label: 'Exposure / Gamma',
    category: 'Filter',
    inputs: [{ id: 'in', label: 'In' }],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'exposure', label: 'Exposure', type: 'range', min: -3, max: 3, step: 0.1, default: 0 },
      { key: 'gamma', label: 'Gamma', type: 'range', min: 0.2, max: 3, step: 0.05, default: 1 },
      { key: 'offset', label: 'Offset', type: 'range', min: -0.5, max: 0.5, step: 0.02, default: 0 },
      { key: 'desaturate', label: 'Desaturate', type: 'range', min: 0, max: 1, step: 0.05, default: 0 },
    ],
  },
  delight: {
    type: 'delight',
    label: 'De-Light',
    category: 'Filter',
    inputs: [{ id: 'in', label: 'In' }],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'radius', label: 'Radius', type: 'range', min: 4, max: 32, step: 2, default: 14 },
      { key: 'shadowLift', label: 'Shadow Lift', type: 'range', min: 0, max: 1, step: 0.05, default: 0.65 },
      { key: 'highlightRecover', label: 'Highlight Recover', type: 'range', min: 0, max: 1, step: 0.05, default: 0.5 },
      { key: 'detailBoost', label: 'Detail Boost', type: 'range', min: 0.5, max: 2.5, step: 0.05, default: 1 },
    ],
  },
  premultiply: {
    type: 'premultiply',
    label: 'Premultiply',
    category: 'Filter',
    inputs: [{ id: 'in', label: 'In' }],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      {
        key: 'mode',
        label: 'Mode',
        type: 'select',
        options: [
          { value: 'unpremultiply', label: 'Unpremultiply' },
          { value: 'premultiply', label: 'Premultiply' },
        ],
        default: 'unpremultiply',
      },
      { key: 'alphaFloor', label: 'Alpha Floor', type: 'range', min: 0.005, max: 0.1, step: 0.005, default: 0.01 },
    ],
  },
  edge_bleed: {
    type: 'edge_bleed',
    label: 'Edge Bleed',
    category: 'Filter',
    inputs: [{ id: 'in', label: 'In' }],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'radius', label: 'Radius', type: 'range', min: 1, max: 16, step: 1, default: 6 },
      { key: 'threshold', label: 'Threshold', type: 'range', min: 0.01, max: 0.9, step: 0.02, default: 0.1 },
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
    outputs: [{ id: 'out', label: 'Out' }, ...CELL_PORTS],
    portParams: CELL_PARAMS,
    params: [
      { key: 'tileX', label: 'Tile X', type: 'range', min: 1, max: 16, step: 1, default: 4 },
      { key: 'tileY', label: 'Tile Y', type: 'range', min: 1, max: 16, step: 1, default: 4 },
      { key: 'offset', label: 'Offset', type: 'range', min: 0, max: 0.5, step: 0.05, default: 0 },
      { key: 'scale', label: 'Scale', type: 'range', min: 0.2, max: 2, step: 0.05, default: 0.9 },
      { key: 'scaleRand', label: 'Scale Rand', type: 'range', min: 0, max: 0.7, step: 0.05, default: 0.15 },
      { key: 'rotRand', label: 'Rot Rand', type: 'range', min: 0, max: 1, step: 0.05, default: 0.25 },
      { key: 'posRand', label: 'Pos Rand', type: 'range', min: 0, max: 0.5, step: 0.05, default: 0.15 },
      { key: 'flipRand', label: 'Mirror Rand', type: 'range', min: 0, max: 1, step: 0.05, default: 0 },
      { key: 'lumRand', label: 'Lum Rand', type: 'range', min: 0, max: 0.8, step: 0.05, default: 0.2 },
      { key: 'hueRand', label: 'Hue Rand', type: 'range', min: 0, max: 0.5, step: 0.02, default: 0 },
      { key: 'edgeSoft', label: 'Edge Soft', type: 'range', min: 0, max: 0.35, step: 0.01, default: 0.08 },
      { key: 'maskThresh', label: 'Mask Cut', type: 'range', min: 0, max: 0.95, step: 0.02, default: 0.01 },
      { key: 'maskScale', label: 'Mask Scales Size', type: 'range', min: 0, max: 1, step: 0.05, default: 0 },
      {
        key: 'blendMode',
        label: 'Blend Mode',
        type: 'select',
        options: [
          { value: 'max', label: 'Max' },
          { value: 'alpha', label: 'Alpha Over' },
          { value: 'add', label: 'Add' },
          { value: 'height', label: 'Height Blend' },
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
      { key: 'warp', label: 'Seam Warp', type: 'range', min: 0, max: 0.5, step: 0.02, default: 0 },
      { key: 'contrast', label: 'Keep Contrast', type: 'range', min: 0, max: 1, step: 0.05, default: 0.5 },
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
      { key: 'scaleRand', label: 'Scale Rand', type: 'range', min: 0, max: 0.5, step: 0.05, default: 0 },
      { key: 'rotRand', label: 'Rot Rand', type: 'range', min: 0, max: 1, step: 0.05, default: 0.5 },
      { key: 'flipRand', label: 'Mirror Rand', type: 'range', min: 0, max: 1, step: 0.05, default: 0 },
      { key: 'blend', label: 'Blend', type: 'range', min: 0.05, max: 0.5, step: 0.05, default: 0.25 },
      { key: 'contrast', label: 'Keep Contrast', type: 'range', min: 0, max: 1, step: 0.05, default: 0.65 },
      {
        key: 'normalMap',
        label: 'Normal Map',
        type: 'select',
        options: [
          { value: 'no', label: 'Color / Height' },
          { value: 'yes', label: 'Rotate Normals' },
        ],
        default: 'no',
      },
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
  sprite_frame: {
    type: 'sprite_frame',
    label: 'Sprite Frame',
    category: 'Tiling',
    inputs: [{ id: 'in', label: 'In' }],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'margin', label: 'Margin', type: 'range', min: 0, max: 0.35, step: 0.01, default: 0.1 },
      { key: 'scale', label: 'Scale', type: 'range', min: 0.4, max: 1.4, step: 0.05, default: 1 },
      { key: 'offsetX', label: 'Offset X', type: 'range', min: -0.5, max: 0.5, step: 0.02, default: 0 },
      { key: 'offsetY', label: 'Offset Y', type: 'range', min: -0.5, max: 0.5, step: 0.02, default: 0 },
      {
        key: 'bgAlpha',
        label: 'Background',
        type: 'select',
        options: [
          { value: 'transparent', label: 'Transparent' },
          { value: 'opaque', label: 'Opaque Black' },
        ],
        default: 'transparent',
      },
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
  clone_stamp: {
    type: 'clone_stamp',
    label: 'Clone Stamp',
    category: 'Filter',
    inputs: [
      { id: 'in', label: 'Base / Albedo' },
      { id: 'normal', label: 'Normal' },
      { id: 'roughness', label: 'Roughness' },
      { id: 'ao', label: 'AO' },
      { id: 'height', label: 'Height' },
    ],
    outputs: [
      { id: 'out', label: 'Base / Albedo' },
      { id: 'normal', label: 'Normal' },
      { id: 'roughness', label: 'Roughness' },
      { id: 'ao', label: 'AO' },
      { id: 'height', label: 'Height' },
      { id: 'mask', label: 'Stamp Mask' },
    ],
    portParams: {
      normal: { output: 'normal' },
      roughness: { output: 'roughness' },
      ao: { output: 'ao' },
      height: { output: 'height' },
      mask: { output: 'mask' },
    },
    params: [
      {
        key: 'mode',
        label: 'Brush Mode',
        type: 'select',
        options: [
          { value: 'clone', label: 'Clone Stamp' },
          { value: 'heal', label: 'Healing Brush' },
        ],
        default: 'clone',
      },
      { key: 'brushRadius', label: 'Brush Size', type: 'range', min: 0.01, max: 0.35, step: 0.005, default: 0.08 },
      { key: 'hardness', label: 'Hardness', type: 'range', min: 0, max: 1, step: 0.05, default: 0.45 },
      { key: 'opacity', label: 'Opacity', type: 'range', min: 0.05, max: 1, step: 0.05, default: 1.0 },
      {
        key: 'tileWrap',
        label: 'Tile Wrap',
        type: 'select',
        options: [
          { value: 'yes', label: 'Wrap Across Seams' },
          { value: 'no', label: 'Clamp to Canvas' },
        ],
        default: 'yes',
      },
      { key: 'sourceX', label: 'Source U', type: 'range', min: 0, max: 1, step: 0.01, default: 0.25, inspectorOnly: true },
      { key: 'sourceY', label: 'Source V', type: 'range', min: 0, max: 1, step: 0.01, default: 0.5, inspectorOnly: true },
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
} as unknown as Record<TextureNodeType, TextureNodeDef>;

/** Saved Texture: pulls a channel out of another saved Texture Maker texture, so one leaf/bark graph can be reused in many. */
const TEX_REF_NODE_DEF: TextureNodeDef = {
  type: 'tex_ref',
  label: 'Saved Texture',
  category: 'Foliage',
  inputs: [],
  outputs: [
    { id: 'albedo', label: 'Albedo' },
    { id: 'normal', label: 'Normal' },
    { id: 'roughness', label: 'Roughness' },
    { id: 'ao', label: 'AO' },
    { id: 'height', label: 'Height' },
  ],
  params: [{ key: 'tex', label: 'Texture', type: 'texture', default: '' }],
};

const MESH_BAKE_NODE_DEF: TextureNodeDef = {
  type: 'mesh_bake',
  label: 'Bake from Mesh',
  category: 'Generator',
  inputs: [],
  outputs: [
    { id: 'out', label: 'Color' },
    { id: 'normal', label: 'Normal' },
    { id: 'height', label: 'Height' },
    { id: 'mask', label: 'Mask' },
  ],
  portParams: { normal: { output: 'normal' }, height: { output: 'height' }, mask: { output: 'mask' } },
  params: [
    { key: 'asset', label: 'Asset', type: 'asset', default: '' },
    {
      key: 'view',
      label: 'View',
      type: 'select',
      options: [
        { value: 'front', label: 'Front' },
        { value: 'side', label: 'Side' },
        { value: 'back', label: 'Back' },
        { value: 'top', label: 'Top (rosette)' },
      ],
      default: 'front',
    },
    { key: 'margin', label: 'Margin', type: 'range', min: 0, max: 0.3, step: 0.01, default: 0.03 },
    {
      key: 'align',
      label: 'Framing',
      type: 'select',
      options: [
        { value: 'base', label: 'Base on bottom edge' },
        { value: 'center', label: 'Centered' },
      ],
      default: 'base',
    },
    {
      key: 'lod',
      label: 'Mesh LOD',
      type: 'select',
      options: [
        { value: '0', label: 'LOD0 (full)' },
        { value: '1', label: 'LOD1' },
        { value: '2', label: 'LOD2' },
      ],
      default: '0',
    },
    {
      key: 'output',
      label: 'Output',
      type: 'select',
      options: [
        { value: 'color', label: 'Color' },
        { value: 'normal', label: 'Normal' },
        { value: 'height', label: 'Height' },
        { value: 'mask', label: 'Mask' },
      ],
      default: 'color',
    },
  ],
};

const GROUP_NODE_DEF: TextureNodeDef = { type: 'group', label: 'Group', category: 'Filter', inputs: [], outputs: [{ id: 'out', label: 'Out' }], params: [] };

export const NODE_DEFS: Record<TextureNodeType, TextureNodeDef> = {
  ...BASE_NODE_DEFS,
  group: GROUP_NODE_DEF,
  tex_ref: TEX_REF_NODE_DEF,
  mesh_bake: MESH_BAKE_NODE_DEF,
  ...(Object.fromEntries(Object.entries(EXTRA_NODES).map(([k, v]) => [k, v!.def])) as Partial<Record<TextureNodeType, TextureNodeDef>>),
} as Record<TextureNodeType, TextureNodeDef>;

/** Generators that get an inspector-only Contrast Curve applied after they render. */
const REMAP_NODES = new Set<string>(['simplex', 'voronoi', 'fibers', 'musgrave', 'cellular_fbm', 'scratches', 'veins', 'wave']);
for (const t of REMAP_NODES) {
  const d = NODE_DEFS[t as TextureNodeType];
  if (d && !d.params.some((p) => p.key === 'remap'))
    d.params.push({ key: 'remap', label: 'Contrast Curve', type: 'curve', default: DEFAULT_CURVE, inspectorOnly: true });
}

export function getDefaultParams(nodeType: TextureNodeType): Record<string, number | string> {
  const def = NODE_DEFS[nodeType];
  const out: Record<string, number | string> = {};
  for (const p of def.params) out[p.key] = p.default;
  return out;
}

/**
 * A node's params with defaults filled in. A param with a `fallback` (e.g. a
 * curve/gradient that replaced older fixed sliders) is derived from the node's
 * own legacy params instead of the default, so old saves render unchanged.
 */
export function withDefaults(nodeType: TextureNodeType, params?: Record<string, number | string>): Record<string, number | string> {
  const own = params || {};
  const out: Record<string, number | string> = { ...getDefaultParams(nodeType), ...own };
  for (const p of NODE_DEFS[nodeType]?.params || []) if (p.fallback && own[p.key] === undefined) out[p.key] = p.fallback(own);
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

/* Foliage starters: one Foliage node feeding the PBR Output (color, normal from height, height). */
function foliageGraph(
  extra: TextureGraphNode[],
  main: TextureGraphNode,
  extraEdges: TextureGraphEdge[] = [],
  opaque = false
): { nodes: TextureGraphNode[]; edges: TextureGraphEdge[] } {
  const x = main.position.x;
  const nodes: TextureGraphNode[] = [
    ...extra,
    main,
    createTextureNode('normal', { x: x + 320, y: 200 }, { strength: opaque ? 6 : 3, invertY: 'no' }, 'n_normal'),
    createTextureNode('output', { x: x + 620, y: 140 }, { roughnessDefault: opaque ? 0.9 : 0.6, aoDefault: 1 }, 'n_out'),
  ];
  const edges: TextureGraphEdge[] = [
    ...extraEdges,
    mkEdge(main.id, 'n_out', 'albedo', 'out'),
    mkEdge(main.id, 'n_normal', 'in', 'height'),
    mkEdge('n_normal', 'n_out', 'normal'),
    mkEdge(main.id, 'n_out', 'height', 'height'),
  ];
  if (opaque) {
    nodes.push(createTextureNode('ao', { x: x + 320, y: 420 }, { radius: 8, strength: 1.3 }, 'n_ao'));
    nodes.push(createTextureNode('levels', { x: x + 320, y: 640 }, { inMin: 0, inMax: 1, gamma: 1, outMin: 0.95, outMax: 0.7 }, 'n_rough'));
    edges.push(mkEdge(main.id, 'n_ao', 'in', 'height'), mkEdge('n_ao', 'n_out', 'ao'));
    edges.push(mkEdge(main.id, 'n_rough', 'in', 'height'), mkEdge('n_rough', 'n_out', 'roughness'));
  }
  return { nodes, edges };
}
const FOLIAGE_TEMPLATES: Record<string, () => { nodes: TextureGraphNode[]; edges: TextureGraphEdge[] }> = {
  Leaf: () => foliageGraph([], createTextureNode('leaf', { x: 40, y: 80 }, {}, 'n_leaf')),
  'Maple Leaf (autumn)': () =>
    foliageGraph(
      [],
      createTextureNode(
        'leaf',
        { x: 40, y: 80 },
        { shape: 'maple', lobes: 5, lobeDepth: 0.6, tip: 0.8, width: 0.8, colorBase: '#a8361a', colorTip: '#e0902a', colorVein: '#f0c060', edge: 0.4, edgeColor: '#7a2a12', spots: 0.1 },
        'n_leaf'
      )
    ),
  'Leaf Clump': () =>
    foliageGraph(
      [createTextureNode('leaf', { x: 40, y: 80 }, { stem: 0.12 }, 'n_leaf')],
      createTextureNode('leaf_clump', { x: 340, y: 80 }, {}, 'n_clump'),
      [mkEdge('n_leaf', 'n_clump', 'leaf')]
    ),
  'Conifer Twig': () =>
    foliageGraph(
      [createTextureNode('leaf', { x: 40, y: 80 }, { shape: 'needle', length: 0.95, width: 0.3, stem: 0, colorBase: '#1d3a1f', colorTip: '#3f6a3a', veins: 0.2 }, 'n_leaf')],
      createTextureNode('leaf_clump', { x: 340, y: 80 }, { layout: 'needles', count: 80, leafSize: 0.22, sizeRand: 0.25, spread: 0.55, angleRand: 0.3, twig: 0.007 }, 'n_clump'),
      [mkEdge('n_leaf', 'n_clump', 'leaf')]
    ),
  'Grass Tuft': () => foliageGraph([], createTextureNode('grass_tuft', { x: 40, y: 80 }, {}, 'n_grass')),
  // Tileable leaf mass for the canopy core: drop it on the "Canopy core" slot.
  'Canopy Core': () => {
    const nodes: TextureGraphNode[] = [
      createTextureNode('leaf', { x: 40, y: 80 }, { stem: 0.08 }, 'n_leaf'),
      createTextureNode('leaf_clump', { x: 320, y: 80 }, { count: 20, leafSize: 0.42, spread: 0.75, twig: 0.004 }, 'n_clump'),
      createTextureNode('tile_sampler', { x: 600, y: 80 }, { tileX: 3, tileY: 3, scale: 1.4, scaleRand: 0.3, rotRand: 1, posRand: 0.45, lumRand: 0.3, blendMode: 'alpha', seed: 5 }, 'n_tile'),
      createTextureNode('solid_color', { x: 600, y: 360 }, { color: '#1c3312' }, 'n_bg'),
      createTextureNode('blend', { x: 880, y: 160 }, { mode: 'mix', opacity: 1 }, 'n_blend'),
      createTextureNode('normal', { x: 1160, y: 260 }, { strength: 3, invertY: 'no' }, 'n_normal'),
      createTextureNode('output', { x: 1440, y: 140 }, { roughnessDefault: 0.7, aoDefault: 1 }, 'n_out'),
    ];
    const edges: TextureGraphEdge[] = [
      mkEdge('n_leaf', 'n_clump', 'leaf'),
      mkEdge('n_clump', 'n_tile', 'in'),
      mkEdge('n_bg', 'n_blend', 'a'),
      mkEdge('n_tile', 'n_blend', 'b'),
      mkEdge('n_blend', 'n_out', 'albedo'),
      mkEdge('n_tile', 'n_normal', 'in'),
      mkEdge('n_normal', 'n_out', 'normal'),
    ];
    return { nodes, edges };
  },
  'Pine Bark': () =>
    foliageGraph(
      [],
      createTextureNode('bark', { x: 40, y: 80 }, { barkType: 'plated', cols: 5, rows: 3, depth: 0.6, colorA: '#1e130d', colorB: '#5a3a26', colorC: '#9a6a4a' }, 'n_bark'),
      [],
      true
    ),
  'Birch Bark': () =>
    foliageGraph(
      [],
      createTextureNode('bark', { x: 40, y: 80 }, { barkType: 'birch', cols: 3, rows: 4, depth: 0.5, colorA: '#1b1a18', colorB: '#8f8a80', colorC: '#e8e4da', variation: 0.15 }, 'n_bark'),
      [],
      true
    ),
  'Palm Trunk': () =>
    foliageGraph(
      [],
      createTextureNode('bark', { x: 40, y: 80 }, { barkType: 'ringed', cols: 5, rows: 8, depth: 0.5, colorA: '#2a2117', colorB: '#6b5841', colorC: '#a8916c' }, 'n_bark'),
      [],
      true
    ),
};

/** Wood Planks wired to every PBR channel: roughness and AO come from its height. */
function plankTemplate(params: Record<string, number | string>) {
  const nodes: TextureGraphNode[] = [
    createTextureNode('planks', { x: 40, y: 80 }, params, 'n_planks'),
    createTextureNode('levels', { x: 360, y: 420 }, { inMin: 0.2, inMax: 0.82, outMin: 0.95, outMax: 0.72 }, 'n_rough'),
    createTextureNode('ao', { x: 360, y: 780 }, { radius: 8, strength: 0.9 }, 'n_ao'),
    createTextureNode('output', { x: 680, y: 160 }, {}, 'n_out'),
  ];
  const edges: TextureGraphEdge[] = [
    mkEdge('n_planks', 'n_out', 'albedo'),
    mkEdge('n_planks', 'n_out', 'normal', 'normal'),
    mkEdge('n_planks', 'n_out', 'height', 'height'),
    mkEdge('n_planks', 'n_rough', 'in', 'height'),
    mkEdge('n_planks', 'n_ao', 'in', 'height'),
    mkEdge('n_rough', 'n_out', 'roughness'),
    mkEdge('n_ao', 'n_out', 'ao'),
  ];
  return { nodes, edges };
}

const surfaceColors: Record<string, [string, string]> = {
  'Packed Dirt Path': ['#795236', '#d2a774'],
  'Short Grass': ['#42582c', '#abbe56'],
  'Tilled Soil': ['#47291d', '#a16b42'],
  Sand: ['#bf905a', '#f4dda9'],
  Pebbles: ['#625749', '#c4b8a0'],
  'Flagstone Paving': ['#71685a', '#b7ac97'],
  'Roof shingles': ['#283848', '#75879a'],
  'Rock facets': ['#403d42', '#c2aa8c'],
  Plaster: ['#ac967d', '#f2e3bf'],
  Thatch: ['#7d5027', '#e7c468'],
};

export const SURFACE_TEMPLATES = [...Object.keys(surfaceColors), 'Grass to Dirt', 'Transition Strip'];

function surfaceTemplate(name: string) {
  const nodes: TextureGraphNode[] = [];
  const edges: TextureGraphEdge[] = [];
  const channels: TextureOutputChannel[] = ['albedo', 'normal', 'roughness', 'ao', 'height'];
  const layer = (kind: string, id: string, y: number) => {
    const [dark, light] = surfaceColors[kind];
    const height = id + 'height';
    if (kind === 'Rock facets') {
      nodes.push(
        createTextureNode('voronoi', { x: -340, y }, { cellsX: 9, cellsY: 4, jitter: 0.9, tilt: 1, seed: 29 }, 'rock'),
        createTextureNode('colorize', { x: 0, y: y+430 }, { colorA: dark, colorB: '#827367', colorC: light }, id),
        createTextureNode('levels', { x: -40, y: y+850 }, { inMax: 0.07, outMin: 0.52 }, 'cracks'),
        createTextureNode('blend', { x: 240, y: y+520 }, { mode: 'multiply', opacity: 0.85 }, 'stone')
      );
      edges.push(mkEdge('rock',id,'in','id'), mkEdge('rock','cracks','in','edge'),
        mkEdge(id,'stone','a'), mkEdge('cracks','stone','b'), mkEdge('rock',height,'in','facet'));
    } else {
      const roof = kind === 'Roof shingles', paving = kind === 'Flagstone Paving';
      nodes.push(createTextureNode(roof || paving ? 'masonry' : 'ground', { x: 0, y }, roof
        ? { cols: 7, rows: 9, dark, light, mortar: '#182331', jitter: 0.07, gap: 0.035, span: 0,
            widthVar: 0.35, heightVar: 0.08, overlap: 0.34, radius: 0.22, radiusVar: 0.35, facets: 0.12 }
        : paving ? { cols: 5, rows: 6, dark, light, jitter: 0.6, gap: 0.035, span: 0.24 }
        : { kind, dark, light }, id));
      edges.push(mkEdge(id, height, 'in', 'height'));
    }
    nodes.push(
      // A common height range leaves headroom for height-based blending in the engine.
      createTextureNode('levels', { x: 290, y }, { outMin: 0.2, outMax: 0.8 }, id + 'height'),
      createTextureNode('normal', { x: 570, y }, { strength: 2.4 }, id + 'normal'),
      createTextureNode('levels', { x: 570, y: y + 220 }, { outMin: 0.97, outMax: 0.62 }, id + 'roughness'),
      createTextureNode('ao', { x: 570, y: y + 530 }, { radius: 5, strength: 1.2 }, id + 'ao')
    );
    for (const ch of ['normal', 'roughness', 'ao']) edges.push(mkEdge(id + 'height', id + ch, 'in'));
    return (ch: string) => ch === 'albedo' ? (kind === 'Rock facets' ? 'stone' : id) : id + ch;
  };
  const strip = name === 'Transition Strip' || name === 'Grass to Dirt';
  if (strip) nodes.push(createTextureNode('transition_strip', { x: 300, y: -320 }, {}, 'strip'));
  if (name === 'Transition Strip') {
    nodes.push(createTextureNode('material_mix', { x: 620, y: 0 }, { mix: 1, mode: 'height' }, 'mix'));
    edges.push(mkEdge('strip', 'mix', 'mask'));
    for (const ch of channels) edges.push(mkEdge('mix', 'out', ch, ch));
  } else {
    const a = layer(strip ? 'Short Grass' : name, 'a', 0);
    const b = strip ? layer('Packed Dirt Path', 'b', 860) : null;
    channels.forEach((ch, index) => {
      if (!b) return edges.push(mkEdge(a(ch), 'out', ch));
      const id = 'mix_' + ch;
      nodes.push(createTextureNode('blend', { x: 860, y: 250 * index }, { opacity: 1 }, id));
      edges.push(mkEdge(a(ch), id, 'a'), mkEdge(b(ch), id, 'b'), mkEdge('strip', id, 'mask'), mkEdge(id, 'out', ch));
    });
  }
  nodes.push(createTextureNode('output', { x: strip ? 1180 : 870, y: 120 }, {}, 'out'));
  return { nodes, edges };
}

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

  ...FOLIAGE_TEMPLATES,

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

  Snow: () => {
    const nodes: TextureGraphNode[] = [
      createTextureNode('simplex', { x: 40, y: 40 }, { scale: 5, octaves: 5, persistence: 0.5, mode: 'fbm', seed: 7 }, 'n_drift'),
      createTextureNode('voronoi', { x: 40, y: 290 }, { scale: 26, jitter: 0.9, mode: 'f1', seed: 19 }, 'n_sparkle'),
      createTextureNode('blend', { x: 340, y: 140 }, { mode: 'mix', opacity: 0.18 }, 'n_height'),
      createTextureNode(
        'colorize',
        { x: 640, y: 20 },
        { colorA: '#c8d8ee', colorB: '#ebf2fc', colorC: '#ffffff', midpoint: 0.45, contrast: 1.0 },
        'n_color'
      ),
      createTextureNode('normal', { x: 640, y: 240 }, { strength: 2.2, invertY: 'no' }, 'n_normal'),
      createTextureNode('levels', { x: 640, y: 460 }, { inMin: 0, inMax: 1, outMin: 0.48, outMax: 0.82 }, 'n_rough'),
      createTextureNode('ao', { x: 640, y: 680 }, { radius: 7, strength: 0.7 }, 'n_ao'),
      createTextureNode('output', { x: 960, y: 240 }, {}, 'n_out'),
    ];
    const edges: TextureGraphEdge[] = [
      mkEdge('n_drift', 'n_height', 'a'),
      mkEdge('n_sparkle', 'n_height', 'b'),
      mkEdge('n_height', 'n_color', 'in'),
      mkEdge('n_height', 'n_normal', 'in'),
      mkEdge('n_height', 'n_rough', 'in'),
      mkEdge('n_height', 'n_ao', 'in'),
      mkEdge('n_color', 'n_out', 'albedo'),
      mkEdge('n_normal', 'n_out', 'normal'),
      mkEdge('n_rough', 'n_out', 'roughness'),
      mkEdge('n_ao', 'n_out', 'ao'),
      mkEdge('n_height', 'n_out', 'height'),
    ];
    return { nodes, edges };
  },

  Moss: () => {
    const nodes: TextureGraphNode[] = [
      createTextureNode('voronoi', { x: 40, y: 40 }, { scale: 9, jitter: 0.9, mode: 'f1', seed: 31 }, 'n_clump'),
      createTextureNode('simplex', { x: 40, y: 290 }, { scale: 7, octaves: 6, persistence: 0.6, mode: 'fbm', seed: 47 }, 'n_fuzz'),
      createTextureNode('blend', { x: 340, y: 140 }, { mode: 'mix', opacity: 0.55 }, 'n_height'),
      createTextureNode(
        'colorize',
        { x: 640, y: 20 },
        { colorA: '#1d3612', colorB: '#4a7526', colorC: '#8cb342', midpoint: 0.52, contrast: 1.15 },
        'n_color'
      ),
      createTextureNode('normal', { x: 640, y: 240 }, { strength: 5.5, invertY: 'no' }, 'n_normal'),
      createTextureNode('levels', { x: 640, y: 460 }, { inMin: 0, inMax: 1, outMin: 0.82, outMax: 0.98 }, 'n_rough'),
      createTextureNode('ao', { x: 640, y: 680 }, { radius: 9, strength: 1.4 }, 'n_ao'),
      createTextureNode('output', { x: 960, y: 240 }, {}, 'n_out'),
    ];
    const edges: TextureGraphEdge[] = [
      mkEdge('n_clump', 'n_height', 'a'),
      mkEdge('n_fuzz', 'n_height', 'b'),
      mkEdge('n_height', 'n_color', 'in'),
      mkEdge('n_height', 'n_normal', 'in'),
      mkEdge('n_height', 'n_rough', 'in'),
      mkEdge('n_height', 'n_ao', 'in'),
      mkEdge('n_color', 'n_out', 'albedo'),
      mkEdge('n_normal', 'n_out', 'normal'),
      mkEdge('n_rough', 'n_out', 'roughness'),
      mkEdge('n_ao', 'n_out', 'ao'),
      mkEdge('n_height', 'n_out', 'height'),
    ];
    return { nodes, edges };
  },

  'Berry / Fruit': () => {
    const nodes: TextureGraphNode[] = [
      createTextureNode('simplex', { x: 40, y: 40 }, { scale: 5, octaves: 4, persistence: 0.55, mode: 'fbm', seed: 17 }, 'n_mottle'),
      createTextureNode('voronoi', { x: 40, y: 290 }, { scale: 22, jitter: 0.85, mode: 'cell', seed: 29 }, 'n_speck'),
      createTextureNode('blend', { x: 340, y: 140 }, { mode: 'overlay', opacity: 0.22 }, 'n_height'),
      createTextureNode(
        'colorize',
        { x: 640, y: 20 },
        { colorA: '#6b1018', colorB: '#c8282b', colorC: '#f47b4e', midpoint: 0.52, contrast: 1.1 },
        'n_color'
      ),
      createTextureNode('normal', { x: 640, y: 240 }, { strength: 1.8, invertY: 'no' }, 'n_normal'),
      createTextureNode('levels', { x: 640, y: 460 }, { inMin: 0, inMax: 1, outMin: 0.25, outMax: 0.48 }, 'n_rough'),
      createTextureNode('ao', { x: 640, y: 680 }, { radius: 6, strength: 0.6 }, 'n_ao'),
      createTextureNode('output', { x: 960, y: 240 }, {}, 'n_out'),
    ];
    const edges: TextureGraphEdge[] = [
      mkEdge('n_mottle', 'n_height', 'a'),
      mkEdge('n_speck', 'n_height', 'b'),
      mkEdge('n_height', 'n_color', 'in'),
      mkEdge('n_height', 'n_normal', 'in'),
      mkEdge('n_height', 'n_rough', 'in'),
      mkEdge('n_height', 'n_ao', 'in'),
      mkEdge('n_color', 'n_out', 'albedo'),
      mkEdge('n_normal', 'n_out', 'normal'),
      mkEdge('n_rough', 'n_out', 'roughness'),
      mkEdge('n_ao', 'n_out', 'ao'),
      mkEdge('n_height', 'n_out', 'height'),
    ];
    return { nodes, edges };
  },

  ...Object.fromEntries(SURFACE_TEMPLATES.map(name => [name, () => surfaceTemplate(name)])),
  'Wood Floor': () => plankTemplate({ boards: 7, widthVar: 0.2, segments: 2, joint: 0.007, bevel: 0.011, chips: 0.2, seed: 4 }),

  'Wood Wall': () =>
    plankTemplate({
      direction: 'v',
      boards: 6,
      widthVar: 0.55,
      joints: 'none',
      joint: 0.012,
      bevel: 0.02,
      chips: 0.4,
      grainScale: 0.85,
      waviness: 0.35,
      knots: 0.5,
      colorDark: '#76503f',
      colorMid: '#8f6247',
      colorLight: '#a87752',
      grainColor: '#553431',
      edgeColor: '#c79a74',
      jointColor: '#38222c',
      seed: 7,
    }),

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
  /** performance.now() of the last lookup; recently used entries are never evicted. */
  used?: number;
}

const imageCache = new Map<string, CachedImageEntry>();
const cropPiecesCache = new Map<string, Promise<ImageCropPiece[]>>();

/* Decoded images are kept for re-evaluation, but bounded: least recently used first, never one that
   is still loading, has someone waiting on it, or was looked up in the last minute. The last rule
   keeps every image of the graph being edited (each evaluation looks them all up), so a graph with
   more images than the budget can't evict its own images and reload them forever; the cache may
   run over budget while such a graph is open. Each entry holds a canvas plus an RGBA copy. */
const IMAGE_CACHE_MAX_ENTRIES = 40;
const IMAGE_CACHE_MAX_BYTES = 256 * 1024 * 1024;
const IMAGE_CACHE_MIN_IDLE_MS = 60_000;
const CROP_CACHE_MAX_ENTRIES = 40;

function trimImageCaches() {
  let bytes = 0;
  for (const e of imageCache.values()) bytes += e.width * e.height * 8;
  const now = performance.now();
  for (const [k, e] of imageCache) {
    if (imageCache.size <= IMAGE_CACHE_MAX_ENTRIES && bytes <= IMAGE_CACHE_MAX_BYTES) break;
    if (e.status === 'loading' || e.listeners.size || now - (e.used ?? 0) < IMAGE_CACHE_MIN_IDLE_MS) continue;
    imageCache.delete(k);
    cropPiecesCache.delete(k);
    bytes -= e.width * e.height * 8;
  }
  for (const k of cropPiecesCache.keys()) {
    if (cropPiecesCache.size <= CROP_CACHE_MAX_ENTRIES) break;
    cropPiecesCache.delete(k);
  }
}

export interface ImageCropPiece {
  label: string;
  cropX: number;
  cropY: number;
  cropW: number;
  cropH: number;
  width: number;
  height: number;
}

export function registerCachedImageData(
  src: string,
  width: number,
  height: number,
  rgba: Uint8ClampedArray,
  canvas: HTMLCanvasElement | null = null
): void {
  if (!src) return;
  cropPiecesCache.delete(src);
  const existing = imageCache.get(src);
  const listeners = existing?.listeners || new Set<() => void>();
  imageCache.delete(src);
  imageCache.set(src, {
    status: 'ready',
    width,
    height,
    rgba,
    canvas,
    listeners: new Set(),
    used: performance.now(),
  });
  for (const fn of listeners) {
    try {
      fn();
    } catch {}
  }
  trimImageCaches();
}

function getCachedImage(src: string, onReady?: () => void): CachedImageEntry | null {
  if (!src) return null;
  const existing = imageCache.get(src);
  if (existing) {
    if (existing.status === 'loading' && onReady) {
      existing.listeners.add(onReady);
    }
    // Mark as recently used.
    existing.used = performance.now();
    imageCache.delete(src);
    imageCache.set(src, existing);
    return existing;
  }

  const entry: CachedImageEntry = {
    status: 'loading',
    width: 0,
    height: 0,
    rgba: null,
    canvas: null,
    listeners: new Set(),
    used: performance.now(),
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
    trimImageCaches();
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

export function preloadGraphImages(rootNodes: TextureGraphNode[]): Promise<void> {
  const pending: Promise<void>[] = [];
  const nodes: TextureGraphNode[] = [];
  const collect = (list: TextureGraphNode[], depth: number) => {
    for (const n of list) {
      nodes.push(n);
      if (n.data?.group && depth < 5) collect(n.data.group.nodes, depth + 1);
    }
  };
  collect(rootNodes, 0);
  for (const id of textureRefDeps(rootNodes)) {
    const rec = texResolver(id);
    if (rec) collect(rec.nodes, 0);
  }
  for (const node of nodes) {
    if (node.data?.nodeType !== 'image' && node.data?.nodeType !== 'quad_grab') continue;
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

export function detectImageCropPiecesFromRgba(
  width: number,
  height: number,
  rgba: Uint8ClampedArray
): ImageCropPiece[] {
  const W = Math.floor(width);
  const H = Math.floor(height);
  if (W <= 0 || H <= 0 || rgba.length < W * H * 4) return [];
  const pixelCount = W * H;

  let translucent = 0;
  for (let i = 3; i < pixelCount * 4; i += 4) {
    if (rgba[i] < 250) translucent++;
  }
  const hasAlpha = translucent > pixelCount * 0.01;

  const alphaMask = new Uint8Array(pixelCount);
  if (hasAlpha) {
    for (let i = 0; i < pixelCount; i++) alphaMask[i] = rgba[i * 4 + 3];
  } else {
    const s = Math.max(2, Math.round(Math.min(W, H) * 0.02));
    let kr = 0;
    let kg = 0;
    let kb = 0;
    let kCount = 0;
    const corners: [number, number][] = [
      [0, 0],
      [W - s, 0],
      [0, H - s],
      [W - s, H - s],
    ];
    for (const [cx, cy] of corners) {
      for (let yy = Math.max(0, cy); yy < Math.min(H, cy + s); yy++) {
        for (let xx = Math.max(0, cx); xx < Math.min(W, cx + s); xx++) {
          const o = (yy * W + xx) * 4;
          kr += rgba[o];
          kg += rgba[o + 1];
          kb += rgba[o + 2];
          kCount++;
        }
      }
    }
    if (kCount > 0) {
      kr /= kCount;
      kg /= kCount;
      kb /= kCount;
    }
    const t0 = 0.14;
    const t1 = t0 + 0.06;
    for (let i = 0; i < pixelCount; i++) {
      const o = i * 4;
      const dr = rgba[o] - kr;
      const dg = rgba[o + 1] - kg;
      const db = rgba[o + 2] - kb;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db) / 441.67295593;
      const a = Math.min(1, Math.max(0, (dist - t0) / Math.max(1e-4, t1 - t0)));
      const smoothA = a * a * (3 - 2 * a);
      alphaMask[i] = Math.min(rgba[o + 3], Math.round(smoothA * 255));
    }
  }

  const ms = Math.min(1, 480 / Math.max(W, H));
  const mw = Math.max(1, Math.ceil(W * ms));
  const mh = Math.max(1, Math.ceil(H * ms));
  const cellOf = new Int32Array(W);
  for (let xx = 0; xx < W; xx++) cellOf[xx] = Math.min(mw - 1, Math.floor(xx * ms));
  const mask = new Uint8Array(mw * mh);
  for (let yy = 0; yy < H; yy++) {
    const row = Math.min(mh - 1, Math.floor(yy * ms)) * mw;
    for (let xx = 0; xx < W; xx++) {
      const a = alphaMask[yy * W + xx];
      const m = row + cellOf[xx];
      if (a > mask[m]) mask[m] = a;
    }
  }

  const solid = new Uint8Array(mw * mh);
  for (let i = 0; i < mw * mh; i++) solid[i] = mask[i] > 40 ? 1 : 0;

  const mergeR = Math.max(1, Math.min(6, Math.round(6 * ms)));
  const tmp = new Uint8Array(mw * mh);
  const grown = new Uint8Array(mw * mh);
  for (let y = 0; y < mh; y++) {
    let run = 0;
    for (let xx = -mergeR; xx < mw + mergeR; xx++) {
      if (xx + mergeR < mw && solid[y * mw + xx + mergeR]) run++;
      if (xx - mergeR - 1 >= 0 && solid[y * mw + xx - mergeR - 1]) run--;
      if (xx >= 0 && xx < mw) tmp[y * mw + xx] = run > 0 ? 1 : 0;
    }
  }
  for (let xx = 0; xx < mw; xx++) {
    let run = 0;
    for (let y = -mergeR; y < mh + mergeR; y++) {
      if (y + mergeR < mh && tmp[(y + mergeR) * mw + xx]) run++;
      if (y - mergeR - 1 >= 0 && tmp[(y - mergeR - 1) * mw + xx]) run--;
      if (y >= 0 && y < mh) grown[y * mw + xx] = run > 0 ? 1 : 0;
    }
  }

  const lab = new Int32Array(mw * mh).fill(-1);
  const comps: { x0: number; y0: number; x1: number; y1: number; area: number }[] = [];
  const stack: number[] = [];
  for (let sIdx = 0; sIdx < mw * mh; sIdx++) {
    if (!grown[sIdx] || lab[sIdx] >= 0) continue;
    const id = comps.length;
    const cp = { x0: 1e9, y0: 1e9, x1: -1, y1: -1, area: 0 };
    comps.push(cp);
    lab[sIdx] = id;
    stack.push(sIdx);
    while (stack.length > 0) {
      const i = stack.pop()!;
      const px = i % mw;
      const py = (i / mw) | 0;
      if (solid[i]) {
        cp.area++;
        if (px < cp.x0) cp.x0 = px;
        if (py < cp.y0) cp.y0 = py;
        if (px > cp.x1) cp.x1 = px;
        if (py > cp.y1) cp.y1 = py;
      }
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          if (ox === 0 && oy === 0) continue;
          const nx = px + ox;
          const ny = py + oy;
          if (nx < 0 || ny < 0 || nx >= mw || ny >= mh) continue;
          const j = ny * mw + nx;
          if (grown[j] && lab[j] < 0) {
            lab[j] = id;
            stack.push(j);
          }
        }
      }
    }
  }

  let maxArea = 1;
  for (const cp of comps) if (cp.area > maxArea) maxArea = cp.area;
  let keep = comps.filter((cp) => cp.area > 0 && cp.area >= maxArea * 0.03);
  if (keep.length > 64) {
    keep.sort((a, b) => b.area - a.area);
    keep = keep.slice(0, 64);
  }
  if (!keep.length) return [];

  const pad = 2;
  const rects = keep.map((cp) => ({
    x0: Math.max(0, Math.min(W, Math.floor(cp.x0 / ms) - pad)),
    y0: Math.max(0, Math.min(H, Math.floor(cp.y0 / ms) - pad)),
    x1: Math.max(0, Math.min(W, Math.ceil((cp.x1 + 1) / ms) + pad)),
    y1: Math.max(0, Math.min(H, Math.ceil((cp.y1 + 1) / ms) + pad)),
  }));
  let rowH = 1;
  for (const r of rects) rowH = Math.max(rowH, (r.y1 - r.y0) * 0.5);
  rects.sort((a, b) => (Math.abs(a.y0 - b.y0) < rowH ? a.x0 - b.x0 : a.y0 - b.y0));

  return rects.map((r, i) => ({
    label: `Piece ${i + 1}`,
    cropX: r.x0 / W,
    cropY: r.y0 / H,
    cropW: (r.x1 - r.x0) / W,
    cropH: (r.y1 - r.y0) / H,
    width: r.x1 - r.x0,
    height: r.y1 - r.y0,
  }));
}

export function detectImageCropPieces(src: string): Promise<ImageCropPiece[]> {
  if (!src) return Promise.resolve([]);
  const existing = cropPiecesCache.get(src);
  if (existing) return existing;
  const promise = (async () => {
    const cached = getCachedImage(src);
    if (!cached) return [];
    if (cached.status === 'loading') {
      await new Promise<void>((resolve) => {
        cached.listeners.add(resolve);
      });
    }
    if (cached.status !== 'ready' || !cached.rgba || cached.width <= 0 || cached.height <= 0) {
      return [];
    }
    return detectImageCropPiecesFromRgba(cached.width, cached.height, cached.rgba);
  })();
  cropPiecesCache.set(src, promise);
  trimImageCaches();
  return promise;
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

function voronoiCounts(p: Record<string, number | string>) {
  const scale = numParam(p, 'scale', 6);
  const count = (k: string) => Math.max(1, Math.round(numParam(p, k, 0) || scale));
  return { x: count('cellsX'), y: count('cellsY') };
}

const FS_VORONOI = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform vec2 u_count;
uniform float u_tilt;
uniform float u_jitter;
uniform int u_mode; // 0=f1, 1=f2mf1, 2=edge, 3=cell
uniform int u_seed;
${GLSL_NOISE_COMMON}
void main() {
  ivec2 period = ivec2(u_count);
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
  } else if (u_mode == 4 || u_mode == 5) {
    // Centred, signed offsets encoded into [0,1]. One cell unit = 1/3.
    val = 0.5 - (u_mode == 4 ? mr.x : mr.y) / 3.;
  } else if (u_mode == 6) {
    float a = hash22(n + bestG, period, u_seed + 79).y * 6.2831853;
    val = 0.4 + cellVal * 0.2 - dot(mr, vec2(cos(a),sin(a))) * (0.28 * u_tilt);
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
uniform int u_mode; // 0=linear, 1=radial, 2=mirror_x, 3=mirror_y, 4=angular, 5=diamond, 6=box
uniform float u_angle;
uniform float u_repeat;
uniform float u_offset;
uniform float u_smooth;
uniform float u_steps;
uniform highp sampler2D u_ramp;
${GLSL_LUT}
void main() {
  float rep = max(1.0, round(u_repeat));
  float t = 0.0;
  if (u_mode == 0) {
    float a = radians(u_angle);
    vec2 dir = vec2(cos(a), sin(a));
    if (rep > 1.0) {
      vec2 kv = round(dir * rep);
      if (dot(kv, kv) < 0.5) kv = vec2(1.0, 0.0);
      t = fract(dot(v_uv, kv) + u_offset);
    } else {
      float span = max(0.001, abs(dir.x) + abs(dir.y));
      t = clamp(dot(v_uv - 0.5, dir) / span + 0.5 + u_offset, 0.0, 1.0);
    }
  } else if (u_mode == 1) {
    vec2 p = fract(v_uv * rep) - 0.5;
    t = 1.0 - clamp(length(p) * 2.0 - u_offset, 0.0, 1.0);
  } else if (u_mode == 2) {
    t = 1.0 - abs(2.0 * fract(v_uv.x * rep + u_offset) - 1.0);
  } else if (u_mode == 3) {
    t = 1.0 - abs(2.0 * fract(v_uv.y * rep + u_offset) - 1.0);
  } else if (u_mode == 4) {
    vec2 p = fract(v_uv * rep) - 0.5;
    float a = atan(p.y, p.x) / 6.28318530718 + 0.5 + u_angle / 360.0 + u_offset;
    t = fract(a);
  } else if (u_mode == 5) {
    vec2 p = abs(fract(v_uv * rep) - 0.5) * 2.0;
    t = 1.0 - clamp((p.x + p.y) * 0.5 - u_offset, 0.0, 1.0);
  } else {
    vec2 p = abs(fract(v_uv * rep) - 0.5) * 2.0;
    t = 1.0 - clamp(max(p.x, p.y) - u_offset, 0.0, 1.0);
  }
  float sm = t * t * (3.0 - 2.0 * t);
  t = clamp(mix(t, sm, u_smooth), 0.0, 1.0);
  if (u_steps >= 2.0) {
    float s = floor(u_steps + 0.5);
    t = floor(min(t, 0.999999) * s) / max(1.0, s - 1.0);
  }
  outColor = clamp(lutC4(u_ramp, t), 0.0, 1.0);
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
uniform vec2 u_position;
uniform vec3 u_rect;
${GLSL_NOISE_COMMON}
void main() {
  vec2 uv = v_uv + 0.5 - u_position;
  float rep = max(1.0, round(u_repeat));
  float soft = max(u_texel.x * rep * 1.5, u_softness);
  float val = 0.0;
  if (u_shape == 5) {
    vec2 halfSize = vec2(u_size, u_rect.x)*0.5;
    float rnd = hash22(ivec2(floor(uv*rep)), ivec2(int(rep)), 17).x;
    float radius = min(min(halfSize.x,halfSize.y), u_rect.y*(1.+(2.*rnd-1.)*u_rect.z));
    vec2 q = abs(fract(uv*rep)-0.5)-halfSize+radius;
    float sd = length(max(q,0.)) + min(max(q.x,q.y),0.) - radius;
    val = 1. - smoothstep(-soft,soft,sd*2.);
  } else if (u_shape == 0) {
    vec2 p = fract(uv * rep) - 0.5;
    float d = length(p) * 2.0;
    val = 1.0 - smoothstep(u_size - soft, u_size + soft, d);
  } else if (u_shape == 1) {
    vec2 p = (fract(uv * rep) - 0.5) * 2.0;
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
      vec2 p = fract(uv * rep);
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
      vec2 st = vec2(uv.x * rep, uv.y * rows);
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
    vec2 p = fract(uv * rep);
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
  // Cover consecutive texels even for large radii. One bilinear fetch
  // evaluates two adjacent weighted taps exactly when the spacing is one.
  bool pair = u_step == 1.0;
  for (int i = -u_taps; i <= u_taps; i += (pair ? 2 : 1)) {
    float dist = float(i) * u_step;
    float w = exp(-(dist * dist) * inv2s2);
    float w2 = pair && i < u_taps ? exp(-((dist+1.) * (dist+1.)) * inv2s2) : 0.;
    float offset = dist + w2 / max(w + w2, 1e-12);
    acc += texture(u_in, v_uv + u_dir * offset) * (w + w2);
    wsum += w + w2;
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

export function brickRows(params: Record<string, any> = {}) {
  const step = Number(params.offset ?? 0.5) === 0 ? 1 : 2;
  return step * Math.max(1, Math.round(Number(params.rows ?? 8) / step));
}

const FS_BRICK = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform float u_cols;
uniform float u_rows;
uniform float u_offset;
uniform int u_id;
uniform float u_mortarSize;
uniform float u_bevel;
uniform float u_variation;
uniform int u_seed;
${GLSL_NOISE_COMMON}
void main() {
  int c = max(1, int(round(u_cols)));
  int r = max(1, int(round(u_rows)));
  vec2 st = vec2(fract(v_uv.x) * float(c), fract(v_uv.y) * float(r));
  int rawRow = int(floor(st.y));
  int rowId = ((rawRow % r) + r) % r;
  float shift = (rowId % 2 == 1) ? u_offset : 0.0;
  float sx = st.x + shift;
  int rawCol = int(floor(sx));
  int colId = ((rawCol % c) + c) % c;
  vec2 f = vec2(fract(sx), fract(st.y));
  float ratio = float(r) / float(c);
  float ex = min(f.x, 1.0 - f.x) * 2.0 * ratio;
  float ey = min(f.y, 1.0 - f.y) * 2.0;
  float edge = min(ex, ey);
  float soft = max(0.002, u_bevel);
  float brickMask = smoothstep(u_mortarSize, u_mortarSize + soft, edge);
  float rnd = hash22(ivec2(colId, rowId), ivec2(c, r), u_seed).x;
  float brickH = mix(1.0, 0.35 + 0.65 * rnd, u_variation);
  outColor = vec4(vec3(u_id == 1 ? rnd : clamp(brickMask * brickH, 0.0, 1.0)), 1.0);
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
uniform float u_flipRand;
uniform float u_lumRand;
uniform float u_hueRand;
uniform float u_edgeSoft;
uniform float u_maskThresh;
uniform float u_maskScale;
uniform int u_blendMode; // 0=max, 1=alpha, 2=add, 3=height
uniform int u_seed, u_data;
${GLSL_NOISE_COMMON}
vec3 hueShift(vec3 col, float shift) {
  const vec3 k = vec3(0.57735);
  float c = cos(shift);
  return col * c + cross(k, col) * sin(shift) + k * dot(k, col) * (1.0 - c);
}
void main() {
  int tx = max(1, int(round(u_tileX)));
  int ty = max(1, int(round(u_tileY)));
  vec2 grid = vec2(float(tx), float(ty));
  vec2 p = fract(v_uv) * grid;
  int baseY = int(floor(p.y));
  int rad = (u_scale * (1.0 + u_scaleRand) + u_posRand) > 1.35 ? 2 : 1;
  vec4 acc = vec4(0.0);
  float bestH = -1.0;
  float score = -1.;
  vec4 data = vec4(0.);
  for (int j = -2; j <= 2; j++) {
    if (abs(j) > rad) continue;
    int gy = baseY + j;
    int cy = ((gy % ty) + ty) % ty;
    float rowOff = (cy % 2 == 1) ? u_offset : 0.0;
    float pRowX = p.x - rowOff;
    int baseX = int(floor(pRowX));
    for (int i = -2; i <= 2; i++) {
      if (abs(i) > rad) continue;
      int gx = baseX + i;
      int cx = ((gx % tx) + tx) % tx;
      ivec2 cid = ivec2(cx, cy);
      ivec2 per = ivec2(tx, ty);
      vec2 rnd1 = hash22(cid, per, u_seed);
      vec2 rnd2 = hash22(cid, per, u_seed + 137);
      vec2 rnd3 = hash22(cid, per, u_seed + 311);
      vec2 rnd4 = hash22(cid, per, u_seed + 521);
      vec2 jitter = (rnd1 - 0.5) * u_posRand;
      vec2 cellCenter = vec2(float(gx) + 0.5 + rowOff, float(gy) + 0.5) + jitter;
      vec2 centerUV = fract(cellCenter / grid);
      float maskVal = u_hasMask == 1 ? dot(texture(u_mask, centerUV).rgb, vec3(0.299, 0.587, 0.114)) : 1.0;
      if (maskVal <= max(0.001, u_maskThresh)) continue;
      vec2 d = p - cellCenter;
      float mScale = u_hasMask == 1 ? mix(1.0, maskVal, u_maskScale) : 1.0;
      float tileScale = max(0.05, u_scale * mScale * (1.0 + (rnd2.x - 0.5) * 2.0 * u_scaleRand));
      float rot = (rnd2.y - 0.5) * 6.2831853 * u_rotRand;
      float ca = cos(rot);
      float sa = sin(rot);
      vec2 suv = vec2(d.x * ca + d.y * sa, -d.x * sa + d.y * ca) / tileScale + 0.5;
      if (rnd4.x < u_flipRand * 0.5) suv.x = 1.0 - suv.x;
      if (rnd4.y < u_flipRand * 0.5) suv.y = 1.0 - suv.y;
      if (suv.x > 0.0 && suv.x < 1.0 && suv.y > 0.0 && suv.y < 1.0) {
        float edgeDist = min(min(suv.x, 1.0 - suv.x), min(suv.y, 1.0 - suv.y));
        float falloff = u_edgeSoft <= 0.001 ? 1.0 : smoothstep(0.0, u_edgeSoft, edgeDist);
        float lumMul = clamp(1.0 - rnd3.x * u_lumRand, 0.05, 1.0);
        vec4 texel = textureLod(u_in, suv, 0.0);
        vec3 col = texel.rgb * lumMul;
        if (u_hueRand > 0.001) {
          col = clamp(hueShift(col, (rnd3.y - 0.5) * 6.2831853 * u_hueRand), 0.0, 1.0);
        }
        float alpha = falloff * maskVal * texel.a;
        // Metadata belongs to the top visible tile (alpha), or the strongest
        // contributor (max/add/height). Preserve its transformed pattern UV.
        if (u_data > 0) {
          float h = dot(col,vec3(0.299,0.587,0.114))*alpha;
          if (alpha > (u_blendMode==3 ? 0.005 : 0.) && (u_blendMode==1 || h>=score)) {
            score=h;
            data=vec4(rnd1.x,2.*edgeDist,suv);
          }
          continue;
        }
        if (u_blendMode == 1) {
          acc.rgb = col * alpha + acc.rgb * (1.0 - alpha);
          acc.a = alpha + acc.a * (1.0 - alpha);
        } else if (u_blendMode == 2) {
          acc.rgb += col * alpha;
          acc.a = clamp(acc.a + alpha, 0.0, 1.0);
        } else if (u_blendMode == 3) {
          float h = dot(col, vec3(0.299, 0.587, 0.114)) * alpha;
          if (alpha > 0.005 && h >= bestH) {
            bestH = h;
            acc = vec4(col, alpha);
          }
        } else {
          acc.rgb = max(acc.rgb, col * alpha);
          acc.a = max(acc.a, alpha);
        }
      }
    }
  }
  if (u_data>0) outColor=vec4(vec3(data[u_data-1]),1.);
  else if (u_blendMode == 1) {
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
uniform float u_warp;
uniform float u_contrast;
${GLSL_NOISE_COMMON}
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
  float nw = u_warp > 0.001 ? (periodicGradNoise(uv0, ivec2(6), 41) - 0.5) * u_warp : 0.0;
  vec2 s0 = vec2(0.0, 0.0);
  vec2 s1 = vec2(0.5, 0.0);
  vec2 s2 = vec2(0.0, 0.5);
  vec2 s3 = vec2(0.5, 0.5);
  vec2 uvA = fract(uv0 + s0);
  vec2 uvB = fract(uv0 + s1);
  vec2 uvC = fract(uv0 + s2);
  vec2 uvD = fract(uv0 + s3);
  float wA = clamp(edgeWeight(uvA.x, bw) * edgeWeight(uvA.y, bw) + nw, 0.0, 1.0);
  float wB = clamp(edgeWeight(uvB.x, bw) * edgeWeight(uvB.y, bw) - nw, 0.0, 1.0);
  float wC = clamp(edgeWeight(uvC.x, bw) * edgeWeight(uvC.y, bw) - nw, 0.0, 1.0);
  float wD = clamp(edgeWeight(uvD.x, bw) * edgeWeight(uvD.y, bw) + nw, 0.0, 1.0);
  float wsum = wA + wB + wC + wD;
  vec4 cA = texture(u_in, uvA);
  vec4 cB = texture(u_in, uvB);
  vec4 cC = texture(u_in, uvC);
  vec4 cD = texture(u_in, uvD);
  vec4 col;
  if (wsum > 0.0001) {
    float nA = wA / wsum, nB = wB / wsum, nC = wC / wsum, nD = wD / wsum;
    col = cA * nA + cB * nB + cC * nC + cD * nD;
    if (u_contrast > 0.001) {
      vec3 meanCol = 0.25 * (cA.rgb + cB.rgb + cC.rgb + cD.rgb);
      float denom = max(0.35, sqrt(nA * nA + nB * nB + nC * nC + nD * nD));
      vec3 preserved = meanCol + (col.rgb - meanCol) / denom;
      col.rgb = clamp(mix(col.rgb, preserved, u_contrast), 0.0, 1.0);
    }
  } else {
    col = 0.25 * (cA + cB + cC + cD);
  }
  outColor = clamp(col, 0.0, 1.0);
}
`;

const FS_HEX_TILE = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform float u_scale;
uniform float u_scaleRand;
uniform float u_rotRand;
uniform float u_flipRand;
uniform float u_blend;
uniform float u_contrast;
uniform int u_normalMap;
uniform int u_seed;
${GLSL_NOISE_COMMON}
vec4 sampleVertex(ivec2 vid, ivec2 per, vec2 delta, float sc, vec2 ddx, vec2 ddy) {
  ivec2 wid = ivec2(((vid.x % per.x) + per.x) % per.x, ((vid.y % per.y) + per.y) % per.y);
  vec2 rnd = hash22(wid, per, u_seed);
  vec2 rnd2 = hash22(wid, per, u_seed + 173);
  vec2 rnd3 = hash22(wid, per, u_seed + 317);
  float ang = (rnd2.x - 0.5) * 6.2831853 * u_rotRand;
  float tScale = max(0.25, sc * (1.0 + (rnd2.y - 0.5) * 2.0 * u_scaleRand));
  vec2 flipSign = vec2(rnd3.x < u_flipRand * 0.5 ? -1.0 : 1.0, rnd3.y < u_flipRand * 0.5 ? -1.0 : 1.0);
  float ca = cos(ang);
  float sa = sin(ang);
  vec2 rDelta = vec2(delta.x * ca - delta.y * sa, delta.x * sa + delta.y * ca) * flipSign;
  vec2 suv = fract(rnd + rDelta * tScale);
  vec2 rx = vec2(ddx.x * ca - ddx.y * sa, ddx.x * sa + ddx.y * ca) * flipSign * tScale;
  vec2 ry = vec2(ddy.x * ca - ddy.y * sa, ddy.x * sa + ddy.y * ca) * flipSign * tScale;
  vec4 c = textureGrad(u_in, suv, rx, ry);
  if (u_normalMap == 1) {
    vec2 nxy = (c.xy * 2.0 - 1.0) * flipSign;
    vec2 rn = vec2(nxy.x * cos(-ang) - nxy.y * sin(-ang), nxy.x * sin(-ang) + nxy.y * cos(-ang));
    c.rgb = vec3(rn * 0.5 + 0.5, c.b);
  }
  return c;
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

  vec2 ddx = dFdx(v_uv) * float(sc);
  vec2 ddy = dFdy(v_uv) * float(sc);
  vec4 c0 = sampleVertex(id0, per, d0 / grid, float(sc), ddx, ddy);
  vec4 c1 = sampleVertex(id1, per, d1 / grid, float(sc), ddx, ddy);
  vec4 c2 = sampleVertex(id2, per, d2 / grid, float(sc), ddx, ddy);
  float expPow = 1.0 / max(0.05, u_blend * 2.0);
  float bw0 = w0 <= 0.0 ? 0.0 : pow(w0, expPow);
  float bw1 = w1 <= 0.0 ? 0.0 : pow(w1, expPow);
  float bw2 = w2 <= 0.0 ? 0.0 : pow(w2, expPow);
  float bsum = max(bw0 + bw1 + bw2, 0.0001);
  bw0 /= bsum; bw1 /= bsum; bw2 /= bsum;
  vec4 lin = c0 * bw0 + c1 * bw1 + c2 * bw2;
  if (u_contrast > 0.001 && u_normalMap == 0) {
    vec3 meanCol = (c0.rgb + c1.rgb + c2.rgb) / 3.0;
    float denom = max(0.35, sqrt(bw0 * bw0 + bw1 * bw1 + bw2 * bw2));
    vec3 preserved = meanCol + (lin.rgb - meanCol) / denom;
    lin.rgb = clamp(mix(lin.rgb, preserved, u_contrast), 0.0, 1.0);
  }
  if (u_normalMap == 1) {
    vec3 n = normalize(lin.rgb * 2.0 - 1.0);
    lin.rgb = n * 0.5 + 0.5;
  }
  outColor = clamp(lin, 0.0, 1.0);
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
uniform bool u_clampCell;
uniform vec4 u_crop; // cropX, cropY, cropW, cropH
void main() {
  if (u_hasTex == 0) {
    float cx = floor(v_uv.x * 8.0);
    float cy = floor(v_uv.y * 8.0);
    float chk = mod(cx + cy, 2.0);
    float v = mix(0.13, 0.18, chk);
    outColor = vec4(vec3(v), 1.0);
    return;
  }
  float cx = clamp(u_crop.x, 0.0, 0.998);
  float cy = clamp(u_crop.y, 0.0, 0.998);
  float cw = clamp(u_crop.z, 0.002, 1.0 - cx);
  float ch = clamp(u_crop.w, 0.002, 1.0 - cy);
  vec2 uv = fract(v_uv * max(1.0, round(u_repeat)));
  vec2 suv = uv;
  float aspect = (u_imgSize.x * cw) / max(1.0, u_imgSize.y * ch);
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
  vec2 tuv = vec2(cx + clamp(suv.x, 0.0, 1.0) * cw, (1.0 - cy - ch) + clamp(suv.y, 0.0, 1.0) * ch);
  if (u_clampCell) {
    vec2 inset = 0.5 * min(vec2(cw,ch), 1.0 / u_imgSize);
    tuv = clamp(tuv,vec2(cx,1.0-cy-ch)+inset,vec2(cx+cw,1.0-cy)-inset);
  }
  vec4 texel = texture(u_tex, tuv);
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

const FS_QUAD_GRAB = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_tex;
uniform int u_hasTex;
uniform int u_channel; // 0=rgb, 1=luma, 2=alpha, 3=r, 4=g, 5=b
uniform int u_rot; // 0=0, 1=90, 2=180, 3=270 clockwise
uniform int u_flip; // 0=none, 1=h, 2=v
uniform int u_useHomog;
uniform mat3 u_homog;
uniform vec2 u_p0;
uniform vec2 u_p1;
uniform vec2 u_p2;
uniform vec2 u_p3;
void main() {
  if (u_hasTex == 0) {
    float cx = floor(v_uv.x * 8.0);
    float cy = floor(v_uv.y * 8.0);
    float chk = mod(cx + cy, 2.0);
    float v = mix(0.13, 0.18, chk);
    outColor = vec4(vec3(v), 1.0);
    return;
  }
  vec2 st = vec2(v_uv.x, 1.0 - v_uv.y);
  if (u_flip == 1) st.x = 1.0 - st.x;
  else if (u_flip == 2) st.y = 1.0 - st.y;
  if (u_rot == 1) st = vec2(st.y, 1.0 - st.x);
  else if (u_rot == 2) st = vec2(1.0 - st.x, 1.0 - st.y);
  else if (u_rot == 3) st = vec2(1.0 - st.y, st.x);

  vec2 imgPos;
  bool usedH = false;
  if (u_useHomog == 1) {
    vec3 q = u_homog * vec3(st, 1.0);
    if (q.z > 1e-5) {
      imgPos = q.xy / q.z;
      usedH = true;
    }
  }
  if (!usedH) {
    vec2 top = mix(u_p0, u_p1, st.x);
    vec2 bot = mix(u_p3, u_p2, st.x);
    imgPos = mix(top, bot, st.y);
  }
  vec2 tuv = vec2(clamp(imgPos.x, 0.0, 1.0), 1.0 - clamp(imgPos.y, 0.0, 1.0));
  vec4 texel = texture(u_tex, tuv);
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

const FS_LEAF_BLADE = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform int u_kind; // 0=leaf, 1=blade, 2=fern
uniform float u_length;
uniform float u_width;
uniform float u_taper;
uniform float u_curve;
uniform float u_serration;
uniform float u_veins;
uniform float u_stem;
uniform vec3 u_colorA;
uniform vec3 u_colorB;
void main() {
  vec2 p = v_uv - 0.5;
  float len = max(0.01, u_length);
  float tNorm = (p.y + len * 0.5) / len;
  float cx = u_curve * tNorm * tNorm;
  float dx = abs(p.x - cx);

  float tn = clamp(tNorm, 0.0, 1.0);
  float profile = 0.0;
  if (u_kind == 0) {
    float s = sin(tn * 3.14159265);
    float baseP = s <= 0.0001 ? 0.0 : pow(s, u_taper);
    profile = baseP * (1.0 - u_serration * abs(sin(tn * 24.0)));
  } else if (u_kind == 1) {
    float inv = 1.0 - tn;
    float tipP = inv <= 0.0001 ? 0.0 : pow(inv, u_taper);
    profile = tipP * sqrt(clamp(tn * 6.0, 0.0, 1.0));
  } else {
    profile = abs(sin(tn * 22.0)) * (1.0 - 0.55 * tn);
  }
  float halfW = u_width * 0.5 * profile;
  float aa = 0.0075;
  float yDist = tNorm * len;
  float yMask = smoothstep(-0.012, 0.004, yDist) * (1.0 - smoothstep(len - 0.004, len + 0.012, yDist));
  float laminaAlpha = halfW > 0.0005 ? (1.0 - smoothstep(halfW - aa, halfW + aa, dx)) * yMask : 0.0;

  float stemW = clamp(u_width * 0.055, 0.004, 0.016);
  float stemTop = u_kind == 2 ? len * 0.96 : len * 0.06;
  float stemWLocal = u_kind == 2 ? stemW * (1.0 - 0.7 * tn) : stemW;
  float stemAlpha = 0.0;
  if (u_stem > 0.001 || u_kind == 2) {
    float stemBot = -u_stem * len;
    float sY = smoothstep(stemBot - aa, stemBot + aa, yDist) * (1.0 - smoothstep(stemTop - aa, stemTop + aa, yDist));
    stemAlpha = (1.0 - smoothstep(stemWLocal - aa, stemWLocal + aa, dx)) * sY;
  }

  float alpha = clamp(max(laminaAlpha, stemAlpha), 0.0, 1.0);
  if (alpha <= 0.0001) {
    outColor = vec4(0.0);
    return;
  }

  float normDx = halfW > 0.001 ? clamp(dx / halfW, 0.0, 1.0) : 0.0;
  float gradT = clamp(tn * 0.75 + normDx * 0.25, 0.0, 1.0);
  vec3 col = mix(u_colorA, u_colorB, gradT);

  float midrib = (1.0 - smoothstep(0.002, 0.012, dx)) * (1.0 - smoothstep(0.84, 1.0, tn)) * yMask;
  float veinCoord = tn * 14.0 - (dx / max(0.04, u_width * 0.5)) * 2.2;
  float veinWave = abs(sin(veinCoord * 3.14159265));
  float latVein = (1.0 - smoothstep(0.0, 0.14, veinWave)) * smoothstep(0.004, 0.025, dx) * (1.0 - smoothstep(0.65, 1.0, normDx)) * yMask;
  float veinAmt = clamp(max(midrib * 0.9, latVein * 0.7) * u_veins, 0.0, 1.0);
  vec3 veinCol = mix(u_colorA * 0.68, u_colorB * 1.15, midrib * 0.45);
  col = mix(col, veinCol, veinAmt * 0.7);

  if (stemAlpha > laminaAlpha && tNorm < 0.02) {
    col = mix(u_colorA * 0.85, col, clamp(laminaAlpha / max(0.001, alpha), 0.0, 1.0));
  }
  outColor = vec4(clamp(col, 0.0, 1.0), alpha);
}
`;

const FS_VEINS = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform float u_scale;
uniform float u_jitter;
uniform float u_thickness;
uniform float u_warp;
uniform int u_branches;
uniform int u_seed;
${GLSL_NOISE_COMMON}
float voronoiEdge(vec2 uv, int periodInt, float jitter, int seed) {
  ivec2 period = ivec2(periodInt);
  vec2 x = fract(uv) * vec2(period);
  ivec2 n = ivec2(floor(x));
  vec2 f = fract(x);
  float md1 = 8.0;
  vec2 mr = vec2(0.0);
  ivec2 bestG = ivec2(0);
  for (int j = -2; j <= 2; j++) {
    for (int i = -2; i <= 2; i++) {
      ivec2 g = ivec2(i, j);
      vec2 rnd = hash22(n + g, period, seed);
      vec2 o = 0.5 + (rnd - 0.5) * jitter;
      vec2 r = vec2(g) - f + o;
      float d = dot(r, r);
      if (d < md1) {
        md1 = d;
        mr = r;
        bestG = g;
      }
    }
  }
  float md = 8.0;
  for (int j = -2; j <= 2; j++) {
    for (int i = -2; i <= 2; i++) {
      ivec2 g = bestG + ivec2(i, j);
      vec2 rnd = hash22(n + g, period, seed);
      vec2 o = 0.5 + (rnd - 0.5) * jitter;
      vec2 r = vec2(g) - f + o;
      if (dot(mr - r, mr - r) > 0.00001) {
        md = min(md, dot(0.5 * (mr + r), normalize(r - mr)));
      }
    }
  }
  return max(0.0, md);
}
void main() {
  int baseP = max(2, int(round(u_scale)));
  float wx = periodicGradNoise(v_uv, ivec2(baseP), u_seed + 17) - 0.5;
  float wy = periodicGradNoise(v_uv, ivec2(baseP), u_seed + 53) - 0.5;
  vec2 wuv = fract(v_uv + vec2(wx, wy) * u_warp);
  float acc = 0.0;
  float amp = 1.0;
  int p = baseP;
  for (int o = 0; o < 3; o++) {
    if (o >= u_branches) break;
    float ed = voronoiEdge(wuv, p, u_jitter, u_seed + o * 97);
    float thick = max(0.002, u_thickness * (1.0 + float(o) * 0.35));
    float ridge = 1.0 - smoothstep(0.0, thick, ed);
    acc = max(acc, ridge * amp);
    amp *= 0.65;
    p = min(64, p * 2);
  }
  outColor = vec4(vec3(clamp(acc, 0.0, 1.0)), 1.0);
}
`;

const FS_SPLATTER = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform int u_shape; // 0=circle, 1=needle, 2=diamond, 3=leaf
uniform float u_count;
uniform float u_size;
uniform float u_sizeRand;
uniform float u_rotRand;
uniform float u_opacity;
uniform int u_alphaOut; // 1=yes, 0=no
uniform int u_idOut; // 1 = per-stamp random ID instead of colour
uniform int u_seed;
uniform sampler2D u_stamp;
uniform sampler2D u_stamp2;
uniform sampler2D u_stamp3;
uniform sampler2D u_stamp4;
uniform int u_nStamps; // connected stamp inputs (packed into slots 1..n)
uniform int u_hasStamp;
uniform int u_stampLuma;
${GLSL_NOISE_COMMON}
float evalShapeSDF(vec2 lp, int shape) {
  if (shape == 0) {
    return length(lp) - 1.0;
  } else if (shape == 1) {
    return (length(vec2(lp.x / 0.26, lp.y)) - 1.0) * 0.26;
  } else if (shape == 2) {
    return (abs(lp.x) / 0.62 + abs(lp.y) - 1.0) * 0.52;
  } else {
    float a = 0.5;
    float r = (a * a + 1.0) / (2.0 * a);
    float d = r - a;
    return length(vec2(abs(lp.x) + d, lp.y)) - r;
  }
}
void main() {
  int g = max(2, int(ceil(sqrt(u_count))));
  ivec2 per = ivec2(g);
  float keepProb = clamp(u_count / float(g * g), 0.0, 1.0);
  vec2 p = fract(v_uv) * float(g);
  ivec2 base = ivec2(floor(p));
  vec4 acc = vec4(0.0);
  float hAcc = 0.0;
  for (int j = -2; j <= 2; j++) {
    for (int i = -2; i <= 2; i++) {
      ivec2 cell = base + ivec2(i, j);
      vec2 rnd1 = hash22(cell, per, u_seed);
      vec2 rnd2 = hash22(cell, per, u_seed + 137);
      vec2 rnd3 = hash22(cell, per, u_seed + 271);
      if (rnd3.x > keepProb) continue;
      vec2 center = vec2(cell) + 0.15 + rnd1 * 0.7;
      vec2 d = p - center;
      float rad = max(0.02, (u_size * 0.5) * float(g) * (1.0 + (rnd2.x - 0.5) * 2.0 * u_sizeRand));
      if (dot(d, d) > rad * rad * (u_hasStamp == 1 ? 2.1 : 1.4)) continue;
      float ang = (rnd2.y - 0.5) * 6.2831853 * u_rotRand;
      float ca = cos(ang);
      float sa = sin(ang);
      vec2 lp = vec2(d.x * ca + d.y * sa, -d.x * sa + d.y * ca) / rad;
      float mask;
      vec3 col;
      float lum = 0.5 + 0.5 * rnd3.y;
      if (u_hasStamp == 1) {
        vec2 suv = lp * 0.5 + 0.5;
        if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) continue;
        int pick = min(u_nStamps - 1, int(fract(rnd2.x * 5.77 + rnd1.y * 3.31) * float(u_nStamps)));
        vec4 st = pick == 0 ? textureLod(u_stamp, suv, 0.0)
                : pick == 1 ? textureLod(u_stamp2, suv, 0.0)
                : pick == 2 ? textureLod(u_stamp3, suv, 0.0)
                : textureLod(u_stamp4, suv, 0.0);
        float sl = dot(st.rgb, vec3(0.299, 0.587, 0.114));
        mask = u_stampLuma == 1 ? sl : st.a;
        col = ((u_alphaOut == 1 || u_idOut == 1) ? st.rgb : vec3(sl)) * (0.7 + 0.3 * rnd3.y);
        lum = col.r;
      } else {
        float sd = evalShapeSDF(lp, u_shape);
        float aa = clamp(0.03 / max(0.05, rad), 0.005, 0.08);
        mask = 1.0 - smoothstep(-aa, aa, sd);
        col = vec3(lum);
      }
      if (u_idOut == 1) col = vec3(fract(rnd1.x * 13.37 + rnd2.x * 7.1 + 0.05));
      if (mask <= 0.001) continue;
      float saAlpha = mask * u_opacity;
      if ((u_alphaOut == 1 || u_idOut == 1)) {
        acc.rgb = col * saAlpha + acc.rgb * (1.0 - saAlpha);
        acc.a = saAlpha + acc.a * (1.0 - saAlpha);
      } else {
        hAcc = max(hAcc, lum * saAlpha);
      }
    }
  }
  if ((u_alphaOut == 1 || u_idOut == 1)) {
    vec3 outRgb = acc.a > 0.0001 ? acc.rgb / acc.a : vec3(0.0);
    outColor = vec4(clamp(outRgb, 0.0, 1.0), clamp(acc.a, 0.0, 1.0));
  } else {
    outColor = vec4(vec3(clamp(hAcc, 0.0, 1.0)), 1.0);
  }
}
`;

const FS_CELLULAR_FBM = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform int u_mode; // 0=worley_fbm, 1=curl, 2=billow
uniform float u_scale;
uniform int u_octaves;
uniform float u_gain;
uniform float u_curlAmt;
uniform int u_seed;
uniform float u_size;
${GLSL_NOISE_COMMON}
float worleyF1(vec2 uv, int periodInt, int seed) {
  ivec2 period = ivec2(periodInt);
  vec2 x = fract(uv) * vec2(period);
  ivec2 n = ivec2(floor(x));
  vec2 f = fract(x);
  float md1 = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      ivec2 g = ivec2(i, j);
      vec2 rnd = hash22(n + g, period, seed);
      vec2 o = 0.1 + 0.8 * rnd;
      vec2 r = vec2(g) - f + o;
      md1 = min(md1, dot(r, r));
    }
  }
  return clamp(sqrt(md1), 0.0, 1.0);
}
void main() {
  int baseP = max(1, int(round(u_scale)));
  vec2 uv = v_uv;
  if (u_mode == 1 && u_curlAmt > 0.001) {
    float eps = 0.004;
    float pL = periodicGradNoise(uv - vec2(eps, 0.0), ivec2(baseP), u_seed + 19);
    float pR = periodicGradNoise(uv + vec2(eps, 0.0), ivec2(baseP), u_seed + 19);
    float pD = periodicGradNoise(uv - vec2(0.0, eps), ivec2(baseP), u_seed + 19);
    float pU = periodicGradNoise(uv + vec2(0.0, eps), ivec2(baseP), u_seed + 19);
    vec2 curl = vec2((pU - pD) / (2.0 * eps), -(pR - pL) / (2.0 * eps)) / float(baseP);
    uv = fract(uv + curl * u_curlAmt * 0.12);
  }
  float sum = 0.0;
  float amp = 1.0;
  float norm = 0.0;
  int p = baseP;
  for (int o = 0; o < 6; o++) {
    if (o >= u_octaves) break;
    float nyq = o == 0 ? 1.0 : clamp(1.0 - (float(p) / (u_size * 0.5) - 0.5) * 2.0, 0.0, 1.0);
    if (o > 0 && nyq <= 0.0) break;
    float n = 0.0;
    if (u_mode == 0) {
      n = 1.0 - worleyF1(uv, p, u_seed + o * 97);
    } else if (u_mode == 2) {
      n = abs(periodicGradNoise(uv, ivec2(p), u_seed + o * 97) * 2.0 - 1.0);
    } else {
      n = periodicGradNoise(uv, ivec2(p), u_seed + o * 97);
    }
    float w = amp * nyq;
    sum += n * w;
    norm += w;
    amp *= u_gain;
    p = min(1024, p * 2);
  }
  float val = clamp(sum / max(norm, 0.0001), 0.0, 1.0);
  outColor = vec4(vec3(val), 1.0);
}
`;

const FS_SHEET_CELL = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform vec4 u_rect;
void main(){
  vec2 h = min(u_rect.zw,1./vec2(textureSize(u_in,0))) * 0.5;
  outColor = texture(u_in,u_rect.xy+clamp(v_uv*u_rect.zw,h,u_rect.zw-h));
}`;

// Share the image sampler (including aspect fit, channels and interpolation)
// on both backends. Direct Image inputs are split before preview resampling.
function isolateCell(nodes: TextureGraphNode[], source: string | undefined, params: Record<string,number|string>,
  size: number, read: () => Uint8ClampedArray, onReady?: () => void): CachedImageEntry | null {
  const img = nodes.find(n => n.id === source);
  const crop = img?.data.nodeType === 'image' ? withDefaults('image', img.data.params) : null;
  const input = crop ? getCachedImage(strParam(crop,'src',''),onReady) : {width:size,height:size,rgba:read()};
  if (!input?.rgba) return null;
  const result = sheetPiece({width:input.width,height:input.height,rgba:input.rgba}, params, crop ?? {});
  params.channel = crop?.channel ?? 'rgb';
  params.fit = params.mode === 'piece' || params.trim === 'on' || Number(params.trim) === 1 ? 'contain' : 'stretch';
  params.clampCell = 1;
  return { ...result, canvas:null, status:'ready', listeners:new Set() };
}

function sheetRect(params: Record<string,number|string>) {
  const count = (k:string) => Math.min(64,Math.max(1,Math.round(numParam(params,k,2))));
  const cols=count('columns'), rows=count('rows');
  const i=Math.min(cols*rows,Math.max(1,Math.round(numParam(params,'cell',1))))-1;
  return [(i%cols)/cols, Math.floor(i/cols)/rows, 1/cols, 1/rows];
}

const FS_SPRITE_FRAME = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform float u_margin;
uniform float u_scale;
uniform float u_offsetX;
uniform float u_offsetY;
uniform int u_bgOpaque; // 0=transparent, 1=opaque
uniform vec2 u_texel;
void main() {
  float inner = max(0.001, 1.0 - 2.0 * u_margin);
  vec2 framed = (v_uv - u_margin) / inner;
  vec2 suv = (framed - 0.5 - vec2(u_offsetX, u_offsetY)) / max(0.05, u_scale) + 0.5;
  if (framed.x < 0.0 || framed.x > 1.0 || framed.y < 0.0 || framed.y > 1.0 ||
      suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) {
    outColor = u_bgOpaque == 1 ? vec4(0.0, 0.0, 0.0, 1.0) : vec4(0.0, 0.0, 0.0, 0.0);
    return;
  }
  vec2 clamped = clamp(suv, u_texel * 0.5, 1.0 - u_texel * 0.5);
  outColor = texture(u_in, clamped);
}
`;

const FS_HEIGHT_BLEND = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_a;
uniform sampler2D u_b;
uniform sampler2D u_hA;
uniform sampler2D u_hB;
uniform int u_hasA;
uniform int u_hasB;
uniform int u_hasHA;
uniform int u_hasHB;
uniform float u_offset;
uniform float u_contrast;
void main() {
  if (u_hasA == 0 && u_hasB == 0) {
    outColor = vec4(0.5, 0.5, 0.5, 1.0);
    return;
  }
  if (u_hasA == 1 && u_hasB == 0) {
    outColor = texture(u_a, v_uv);
    return;
  }
  if (u_hasA == 0 && u_hasB == 1) {
    outColor = texture(u_b, v_uv);
    return;
  }
  const vec3 lumW = vec3(0.299, 0.587, 0.114);
  vec4 ca = texture(u_a, v_uv);
  vec4 cb = texture(u_b, v_uv);
  float ha = u_hasHA == 1 ? dot(texture(u_hA, v_uv).rgb, lumW) : dot(ca.rgb, lumW);
  float hb = u_hasHB == 1 ? dot(texture(u_hB, v_uv).rgb, lumW) : dot(cb.rgb, lumW);
  float diff = (hb + u_offset) - ha;
  float c = max(0.001, u_contrast);
  float w = smoothstep(-c, c, diff) * cb.a;
  float outA = clamp(mix(ca.a, max(ca.a, cb.a), w), 0.0, 1.0);
  vec3 outRgb = ca.a < 0.001 && cb.a > 0.001 ? cb.rgb : mix(ca.rgb, cb.rgb, w);
  outColor = vec4(clamp(outRgb, 0.0, 1.0), outA);
}
`;

const FS_RGBA_PACK = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_r;
uniform sampler2D u_g;
uniform sampler2D u_b;
uniform sampler2D u_a;
uniform int u_hasR;
uniform int u_hasG;
uniform int u_hasB;
uniform int u_hasA;
uniform int u_mode; // 0=rgb_alpha, 1=channels
void main() {
  const vec3 lumW = vec3(0.299, 0.587, 0.114);
  if (u_mode == 0) {
    vec4 cr = u_hasR == 1 ? texture(u_r, v_uv) : vec4(0.5, 0.5, 0.5, 1.0);
    float alpha = u_hasA == 1 ? dot(texture(u_a, v_uv).rgb, lumW) : cr.a;
    outColor = vec4(clamp(cr.rgb, 0.0, 1.0), clamp(alpha, 0.0, 1.0));
  } else {
    float r = u_hasR == 1 ? dot(texture(u_r, v_uv).rgb, lumW) : 0.0;
    float g = u_hasG == 1 ? dot(texture(u_g, v_uv).rgb, lumW) : 0.0;
    float b = u_hasB == 1 ? dot(texture(u_b, v_uv).rgb, lumW) : 0.0;
    float a = u_hasA == 1 ? dot(texture(u_a, v_uv).rgb, lumW) : 1.0;
    outColor = vec4(clamp(vec4(r, g, b, a), 0.0, 1.0));
  }
}
`;

const FS_RGBA_SPLIT = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform int u_channel; // 0=r, 1=g, 2=b, 3=a, 4=luma, 5=rgb
void main() {
  vec4 c = texture(u_in, v_uv);
  if (u_channel == 5) {
    outColor = vec4(c.rgb, 1.0);
    return;
  }
  float v = c.a;
  if (u_channel == 0) v = c.r;
  else if (u_channel == 1) v = c.g;
  else if (u_channel == 2) v = c.b;
  else if (u_channel == 4) v = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  outColor = vec4(vec3(clamp(v, 0.0, 1.0)), 1.0);
}
`;

const FS_SLOPE_BLUR = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform sampler2D u_slope;
uniform int u_hasSlope;
uniform vec2 u_texel;
uniform float u_resScale;
uniform float u_intensity;
uniform int u_samples;
uniform int u_mode; // 0=blur, 1=min, 2=max
float sampleSlope(vec2 uv) {
  vec4 c = u_hasSlope == 1 ? texture(u_slope, uv) : texture(u_in, uv);
  return dot(c.rgb, vec3(0.299, 0.587, 0.114));
}
void main() {
  const vec3 lumW = vec3(0.299, 0.587, 0.114);
  float hL = sampleSlope(v_uv - vec2(u_texel.x, 0.0));
  float hR = sampleSlope(v_uv + vec2(u_texel.x, 0.0));
  float hD = sampleSlope(v_uv - vec2(0.0, u_texel.y));
  float hU = sampleSlope(v_uv + vec2(0.0, u_texel.y));
  vec2 grad = vec2(hR - hL, hU - hD);
  vec2 stepVec = grad * (u_intensity * 8.0 * u_resScale);
  int n = clamp(u_samples, 2, 16);
  float denom = max(1.0, float(n - 1));
  vec4 acc = vec4(0.0);
  vec4 best = vec4(0.0);
  float bestLum = u_mode == 1 ? 1e9 : -1e9;
  for (int i = 0; i < 16; i++) {
    if (i >= n) break;
    float t = (float(i) / denom) * 2.0 - 1.0;
    vec4 s = texture(u_in, v_uv + stepVec * t);
    if (u_mode == 0) {
      acc += s;
    } else {
      float lum = dot(s.rgb, lumW);
      if ((u_mode == 1 && lum < bestLum) || (u_mode == 2 && lum > bestLum)) {
        bestLum = lum;
        best = s;
      }
    }
  }
  if (u_mode == 0) {
    outColor = clamp(acc / float(n), 0.0, 1.0);
  } else {
    outColor = clamp(best, 0.0, 1.0);
  }
}
`;

const FS_DIR_BLUR = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform float u_angle;
uniform float u_length;
uniform int u_samples;
void main() {
  float rad = radians(u_angle);
  vec2 dir = vec2(cos(rad), sin(rad));
  int n = clamp(u_samples, 2, 16);
  float denom = max(1.0, float(n - 1));
  vec4 acc = vec4(0.0);
  float wsum = 0.0;
  for (int i = 0; i < 16; i++) {
    if (i >= n) break;
    float t = (float(i) / denom) * 2.0 - 1.0;
    float w = 1.0 - abs(t) * 0.6;
    acc += texture(u_in, v_uv + dir * (t * u_length)) * w;
    wsum += w;
  }
  outColor = clamp(acc / max(wsum, 0.0001), 0.0, 1.0);
}
`;

const FS_COLOR_RAMP = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform highp sampler2D u_ramp;
uniform int u_src; // 0 luminance, 1 red, 2 alpha
uniform int u_alphaMode; // 0 multiply, 1 replace, 2 keep
${GLSL_LUT}
void main() {
  vec4 c = texture(u_in, v_uv);
  float v = u_src == 1 ? c.r : u_src == 2 ? c.a : dot(c.rgb, vec3(0.299, 0.587, 0.114));
  vec4 rc = clamp(lutC4(u_ramp, v), 0.0, 1.0);
  float a = u_alphaMode == 1 ? rc.a : u_alphaMode == 2 ? c.a : c.a * rc.a;
  outColor = vec4(rc.rgb, clamp(a, 0.0, 1.0));
}
`;

const FS_HSL = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform float u_hue;
uniform float u_saturation;
uniform float u_lightness;
uniform float u_contrast;
vec3 rgb2hsl(vec3 c) {
  float maxC = max(max(c.r, c.g), c.b);
  float minC = min(min(c.r, c.g), c.b);
  float l = 0.5 * (maxC + minC);
  float d = maxC - minC;
  if (d < 1e-5) return vec3(0.0, 0.0, l);
  float s = l > 0.5 ? d / max(1e-5, 2.0 - maxC - minC) : d / max(1e-5, maxC + minC);
  float h = 0.0;
  if (maxC == c.r) {
    h = (c.g - c.b) / d + (c.g < c.b ? 6.0 : 0.0);
  } else if (maxC == c.g) {
    h = (c.b - c.r) / d + 2.0;
  } else {
    h = (c.r - c.g) / d + 4.0;
  }
  return vec3(h / 6.0, s, l);
}
float hue2rgb(float p, float q, float t) {
  float tt = fract(t);
  if (tt < 1.0 / 6.0) return p + (q - p) * 6.0 * tt;
  if (tt < 0.5) return q;
  if (tt < 2.0 / 3.0) return p + (q - p) * (2.0 / 3.0 - tt) * 6.0;
  return p;
}
vec3 hsl2rgb(vec3 hsl) {
  if (hsl.y <= 1e-5) return vec3(hsl.z);
  float q = hsl.z < 0.5 ? hsl.z * (1.0 + hsl.y) : hsl.z + hsl.y - hsl.z * hsl.y;
  float p = 2.0 * hsl.z - q;
  return vec3(
    hue2rgb(p, q, hsl.x + 1.0 / 3.0),
    hue2rgb(p, q, hsl.x),
    hue2rgb(p, q, hsl.x - 1.0 / 3.0)
  );
}
void main() {
  vec4 c = texture(u_in, v_uv);
  vec3 hsl = rgb2hsl(clamp(c.rgb, 0.0, 1.0));
  hsl.x = fract(hsl.x + u_hue / 360.0);
  hsl.y = clamp(hsl.y * u_saturation, 0.0, 1.0);
  hsl.z = clamp(hsl.z + u_lightness, 0.0, 1.0);
  vec3 rgb = hsl2rgb(hsl);
  rgb = clamp((rgb - 0.5) * u_contrast + 0.5, 0.0, 1.0);
  outColor = vec4(rgb, c.a);
}
`;

const FS_ALPHA_CUTOUT = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform vec2 u_texel;
uniform float u_step; // texel step scale: size / 256, so radii keep their size relative to the texture
uniform int u_mode; // 0=key, 1=luma, 2=alpha, 3=auto_key
uniform vec3 u_keyColor;
uniform float u_threshold;
uniform float u_softness;
uniform int u_erode;
uniform int u_invert; // 0=no, 1=yes
uniform int u_bleed; // 0=no, 1=yes
float evalRawMask(vec4 c, vec3 keyCol) {
  if (u_mode == 2) return c.a;
  if (u_mode == 1) return dot(c.rgb, vec3(0.299, 0.587, 0.114));
  return length(c.rgb - keyCol) / 1.7320508;
}
void main() {
  vec3 keyCol = u_keyColor;
  if (u_mode == 3) {
    keyCol = 0.25 * (
      texture(u_in, vec2(0.01, 0.01)).rgb +
      texture(u_in, vec2(0.99, 0.01)).rgb +
      texture(u_in, vec2(0.01, 0.99)).rgb +
      texture(u_in, vec2(0.99, 0.99)).rgb
    );
  }
  vec4 center = texture(u_in, v_uv);
  float mask = evalRawMask(center, keyCol);
  int er = clamp(u_erode, -4, 4);
  // Radii are in 1/256ths of the texture and sampled every u_step texels. Every texel within 16 of
  // the pixel (or the whole radius, if smaller) is sampled too, so thin features near the pixel are
  // never stepped over; at 256 and below u_step <= 1 and the strided loop is already dense.
  float fineK = 1.0 / (u_step * u_step);
  int S = u_step > 1.0 ? min(16, int(ceil(u_step * float(abs(er))))) : 0;
  if (er != 0 && S > 0) {
    float r2 = float(er * er);
    for (int fy = -16; fy <= 16; fy++) {
      if (fy < -S || fy > S) continue;
      for (int fx = -16; fx <= 16; fx++) {
        if (fx < -S || fx > S || float(fx * fx + fy * fy) * fineK > r2) continue;
        float m = evalRawMask(texture(u_in, v_uv + vec2(float(fx), float(fy)) * u_texel), keyCol);
        mask = er > 0 ? min(mask, m) : max(mask, m);
      }
    }
  }
  if (er > 0) {
    float r2 = float(er * er);
    for (int iy = -4; iy <= 4; iy++) {
      if (iy < -er || iy > er) continue;
      for (int ix = -4; ix <= 4; ix++) {
        if (ix < -er || ix > er) continue;
        if (float(ix * ix + iy * iy) > r2) continue;
        float m = evalRawMask(texture(u_in, v_uv + vec2(float(ix), float(iy)) * u_texel * u_step), keyCol);
        mask = min(mask, m);
      }
    }
  } else if (er < 0) {
    int r = -er;
    float r2 = float(r * r);
    for (int iy = -4; iy <= 4; iy++) {
      if (iy < -r || iy > r) continue;
      for (int ix = -4; ix <= 4; ix++) {
        if (ix < -r || ix > r) continue;
        if (float(ix * ix + iy * iy) > r2) continue;
        float m = evalRawMask(texture(u_in, v_uv + vec2(float(ix), float(iy)) * u_texel * u_step), keyCol);
        mask = max(mask, m);
      }
    }
  }
  float outA = smoothstep(u_threshold, u_threshold + max(0.001, u_softness), mask);
  if (u_invert == 1) outA = 1.0 - outA;
  vec3 outRgb = center.rgb;
  if (u_bleed == 1 && outA < 0.1) {
    float bestD2 = 1e9;
    int SB = u_step > 1.0 ? min(16, int(ceil(u_step * 4.0))) : 0;
    for (int fy = -16; fy <= 16; fy++) {
      if (fy < -SB || fy > SB) continue;
      for (int fx = -16; fx <= 16; fx++) {
        if (fx < -SB || fx > SB || (fx == 0 && fy == 0)) continue;
        float d2 = float(fx * fx + fy * fy) * fineK;
        if (d2 > 16.0 || d2 >= bestD2) continue;
        vec4 sc = texture(u_in, v_uv + vec2(float(fx), float(fy)) * u_texel);
        float sm = evalRawMask(sc, keyCol);
        if (u_invert == 1 ? (sm <= u_threshold) : (sm > u_threshold)) {
          bestD2 = d2;
          outRgb = sc.rgb;
        }
      }
    }
    for (int iy = -4; iy <= 4; iy++) {
      for (int ix = -4; ix <= 4; ix++) {
        float d2 = float(ix * ix + iy * iy);
        if (d2 < 0.5 || d2 > 16.0 || d2 >= bestD2) continue;
        vec4 sc = texture(u_in, v_uv + vec2(float(ix), float(iy)) * u_texel * u_step);
        float sm = evalRawMask(sc, keyCol);
        if (u_invert == 1 ? (sm <= u_threshold) : (sm > u_threshold)) {
          bestD2 = d2;
          outRgb = sc.rgb;
        }
      }
    }
  }
  outColor = vec4(clamp(outRgb, 0.0, 1.0), clamp(outA, 0.0, 1.0));
}
`;

const FS_HIGH_PASS = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform sampler2D u_blur;
uniform float u_strength;
uniform int u_mode; // 0=delight, 1=neutral
void main() {
  vec4 c = texture(u_in, v_uv);
  vec4 b = texture(u_blur, v_uv);
  vec3 res;
  if (u_mode == 1) {
    res = clamp(vec3(0.5) + (c.rgb - b.rgb) * u_strength, 0.0, 1.0);
  } else {
    const vec3 lumaW = vec3(0.299, 0.587, 0.114);
    float lc = dot(c.rgb, lumaW);
    float lb = dot(b.rgb, lumaW);
    res = clamp(c.rgb + (lc - lb) * (u_strength - 1.0) - (lb - 0.5), 0.0, 1.0);
  }
  outColor = vec4(res, c.a);
}
`;

const FS_EXPOSURE = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform float u_exposure;
uniform float u_gamma;
uniform float u_offset;
uniform float u_desaturate;
void main() {
  vec4 c = texture(u_in, v_uv);
  vec3 rgb = clamp(c.rgb * pow(2.0, u_exposure) + vec3(u_offset), 0.0, 1.0);
  float invG = 1.0 / max(0.05, u_gamma);
  rgb = vec3(
    rgb.r <= 0.0 ? 0.0 : pow(rgb.r, invG),
    rgb.g <= 0.0 ? 0.0 : pow(rgb.g, invG),
    rgb.b <= 0.0 ? 0.0 : pow(rgb.b, invG)
  );
  float luma = dot(rgb, vec3(0.299, 0.587, 0.114));
  rgb = mix(rgb, vec3(luma), clamp(u_desaturate, 0.0, 1.0));
  outColor = vec4(clamp(rgb, 0.0, 1.0), c.a);
}
`;

const FS_DELIGHT = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform sampler2D u_blur;
uniform float u_shadowLift;
uniform float u_highlightRecover;
uniform float u_detailBoost;
void main() {
  vec4 c = texture(u_in, v_uv);
  vec4 b = texture(u_blur, v_uv);
  float lb = dot(b.rgb, vec3(0.299, 0.587, 0.114));
  float lift = lb < 0.5 ? (0.5 - lb) * u_shadowLift : 0.0;
  float recover = lb > 0.5 ? (lb - 0.5) * u_highlightRecover : 0.0;
  vec3 res = c.rgb + vec3(lift - recover) + (c.rgb - b.rgb) * (u_detailBoost - 1.0);
  outColor = vec4(clamp(res, 0.0, 1.0), c.a);
}
`;

const FS_PREMULTIPLY = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform int u_mode; // 0=unpremultiply, 1=premultiply
uniform float u_alphaFloor;
void main() {
  vec4 c = texture(u_in, v_uv);
  vec3 rgb = c.rgb;
  if (u_mode == 1) {
    rgb = clamp(c.rgb * c.a, 0.0, 1.0);
  } else if (c.a > u_alphaFloor) {
    rgb = clamp(c.rgb / c.a, 0.0, 1.0);
  }
  outColor = vec4(rgb, c.a);
}
`;

const FS_EDGE_BLEED = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_in;
uniform vec2 u_texel;
uniform float u_step; // texel step scale: size / 256, so radii keep their size relative to the texture
uniform int u_radius;
uniform float u_threshold;
void main() {
  vec4 c = texture(u_in, v_uv);
  if (c.a >= u_threshold) {
    outColor = c;
    return;
  }
  int rad = clamp(u_radius, 1, 16);
  float r2Max = float(rad * rad);
  float bestD2 = 1e9;
  vec3 bestRgb = c.rgb;
  // Radii are in 1/256ths of the texture and sampled every u_step texels. Every texel within 16 of
  // the pixel (or the whole radius, if smaller) is sampled too, so thin features near the pixel are
  // never stepped over; at 256 and below u_step <= 1 and the strided loop is already dense.
  float fineK = 1.0 / (u_step * u_step);
  int S = u_step > 1.0 ? min(16, int(ceil(u_step * float(rad)))) : 0;
  for (int fy = -16; fy <= 16; fy++) {
    if (fy < -S || fy > S) continue;
    for (int fx = -16; fx <= 16; fx++) {
      if (fx < -S || fx > S || (fx == 0 && fy == 0)) continue;
      float d2 = float(fx * fx + fy * fy) * fineK;
      if (d2 > r2Max || d2 >= bestD2) continue;
      vec4 s = texture(u_in, v_uv + vec2(float(fx), float(fy)) * u_texel);
      if (s.a >= u_threshold) {
        bestD2 = d2;
        bestRgb = s.rgb;
      }
    }
  }
  for (int iy = -16; iy <= 16; iy++) {
    if (iy < -rad || iy > rad) continue;
    for (int ix = -16; ix <= 16; ix++) {
      if (ix < -rad || ix > rad) continue;
      float d2 = float(ix * ix + iy * iy);
      if (d2 < 0.5 || d2 > r2Max || d2 >= bestD2) continue;
      vec4 s = texture(u_in, v_uv + vec2(float(ix), float(iy)) * u_texel * u_step);
      if (s.a >= u_threshold) {
        bestD2 = d2;
        bestRgb = s.rgb;
      }
    }
  }
  outColor = vec4(clamp(bestRgb, 0.0, 1.0), c.a);
}
`;

const FS_CLONE_STAMP = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_prev;
uniform int u_count;
uniform int u_wrap;
uniform int u_isMask;
uniform int u_allowHeal;
uniform int u_initMask;
uniform vec4 u_dabs[32];  // (dstX, dstY, offX, offY)
uniform vec4 u_props[32]; // (radius, hardness, opacity, mode)

vec2 sampleUv(vec2 uv) {
  return u_wrap == 1 ? fract(uv) : clamp(uv, 0.0, 1.0);
}

vec3 ringBlur(vec2 uv, float rad) {
  float d = max(0.002, rad * 0.65);
  vec3 s = texture(u_prev, sampleUv(uv)).rgb * 0.2;
  s += texture(u_prev, sampleUv(uv + vec2(d, 0.0))).rgb * 0.2;
  s += texture(u_prev, sampleUv(uv - vec2(d, 0.0))).rgb * 0.2;
  s += texture(u_prev, sampleUv(uv + vec2(0.0, d))).rgb * 0.2;
  s += texture(u_prev, sampleUv(uv - vec2(0.0, d))).rgb * 0.2;
  return s;
}

void main() {
  vec4 col = u_initMask == 1 ? vec4(0.0, 0.0, 0.0, 1.0) : texture(u_prev, v_uv);
  for (int i = 0; i < 32; i++) {
    if (i >= u_count) break;
    vec4 dab = u_dabs[i];
    vec4 prop = u_props[i];
    vec2 dst = dab.xy;
    vec2 off = dab.zw;
    float r = max(0.002, prop.x);
    float h = clamp(prop.y, 0.0, 0.98);
    float o = clamp(prop.z, 0.0, 1.0);
    float mode = prop.w;
    vec2 delta = u_wrap == 1 ? fract(v_uv - dst + 0.5) - 0.5 : (v_uv - dst);
    float dist = length(delta);
    if (dist >= r) continue;
    float inner = r * h;
    float falloff = 1.0 - smoothstep(inner, r, dist);
    float w = clamp(falloff * o, 0.0, 1.0);
    if (u_isMask == 1) {
      col.rgb = mix(col.rgb, vec3(1.0), w);
      col.a = 1.0;
    } else {
      vec2 suv = sampleUv(v_uv + off);
      vec4 src = texture(u_prev, suv);
      if (mode > 0.5 && u_allowHeal == 1) {
        vec3 srcLow = ringBlur(suv, r);
        vec3 dstLow = ringBlur(v_uv, r);
        vec3 healed = clamp(src.rgb - srcLow + dstLow, 0.0, 1.0);
        col = vec4(mix(col.rgb, healed, w), mix(col.a, src.a, w));
      } else {
        col = mix(col, src, w);
      }
    }
  }
  outColor = clamp(col, 0.0, 1.0);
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
  leaf_blade: FS_LEAF_BLADE,
  veins: FS_VEINS,
  splatter: FS_SPLATTER,
  cellular_fbm: FS_CELLULAR_FBM,
  image: FS_IMAGE,
  quad_grab: FS_QUAD_GRAB,
  levels: FS_LEVELS,
  colorize: FS_COLORIZE,
  blend: FS_BLEND,
  height_blend: FS_HEIGHT_BLEND,
  rgba_pack: FS_RGBA_PACK,
  rgba_split: FS_RGBA_SPLIT,
  warp: FS_WARP,
  simplify: foliageShader,
  smooth_outline: foliageShader,
  sheet_cell: FS_SHEET_CELL,
  blur: FS_BLUR,
  invert: FS_INVERT,
  transform: FS_TRANSFORM,
  slope_blur: FS_SLOPE_BLUR,
  dir_blur: FS_DIR_BLUR,
  color_ramp: FS_COLOR_RAMP,
  hsl: FS_HSL,
  alpha_cutout: FS_ALPHA_CUTOUT,
  high_pass: FS_HIGH_PASS,
  exposure: FS_EXPOSURE,
  delight: FS_DELIGHT,
  premultiply: FS_PREMULTIPLY,
  edge_bleed: FS_EDGE_BLEED,
  clone_stamp: FS_CLONE_STAMP,
  tile_sampler: FS_TILE_SAMPLER,
  make_tileable: FS_MAKE_TILEABLE,
  hex_tile: FS_HEX_TILE,
  mirror_tile: FS_MIRROR_TILE,
  sprite_frame: FS_SPRITE_FRAME,
  normal: FS_NORMAL,
  ao: FS_AO,
  curvature: FS_CURVATURE,
  solid: FS_SOLID,
};
for (const [k, spec] of Object.entries(EXTRA_NODES)) if (spec?.fs) FS_BY_TYPE[k] = spec.fs;

/* ============================================================================
   LAZY WEBGL2 GPU CONTEXT
   ============================================================================ */

interface GLState {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  vao: WebGLVertexArrayObject;
  vbo: WebGLBuffer;
  programs: Map<string, WebGLProgram>;
  floatTargets: boolean;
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

    const floatTargets = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    cachedGL = { canvas, gl, vao, vbo, programs: new Map(), floatTargets };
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
  const source = FS_BY_TYPE[key].replace('#version 300 es', '#version 300 es\nprecision highp sampler2D;');
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, source);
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

function createRenderTarget(state: GLState, size: number) {
  const { gl, floatTargets } = state;
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, floatTargets ? gl.RGBA16F : gl.RGBA8, size, size, 0, gl.RGBA,
    floatTargets ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);

  const fbo = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  if (floatTargets && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
    gl.deleteFramebuffer(fbo);
    gl.deleteTexture(tex);
    state.floatTargets = false;
    return createRenderTarget(state, size);
  }
  return { tex, fbo, floatTargets };
}

/** Raw RGBA (straight alpha, top-down) of a framebuffer. Unlike a 2D canvas this keeps the colour
 *  under fully transparent pixels, which Edge Bleed and alpha cutout bleed rely on. */
function readRows(gl: WebGL2RenderingContext, fbo: WebGLFramebuffer, size: number,
  consume: (pixels: Float32Array | Uint8Array, row: number) => void) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  const floating = gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0,
    gl.FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE) === gl.FLOAT;
  // Bound staging memory even for a 4K float buffer.
  const rows = Math.min(size, 128);
  const block = new (floating ? Float32Array : Uint8Array)(size * rows * 4);
  for (let y = 0; y < size; y += rows) {
    const count = Math.min(rows, size - y);
    const pixels = block.subarray(0, count * size * 4);
    gl.readPixels(0, y, size, count, gl.RGBA, floating ? gl.FLOAT : gl.UNSIGNED_BYTE, pixels);
    consume(pixels, y);
  }
}

function readFBORaw(gl: WebGL2RenderingContext, fbo: WebGLFramebuffer, size: number, height?: Uint16Array) {
  const flipped = new Uint8ClampedArray(size * size * 4);
  const row = size * 4;
  readRows(gl, fbo, size, (pixels, y) => {
    const scale = pixels instanceof Float32Array ? 255 : 1;
    for (let i = 0; i < pixels.length; i += row) {
      const dst = (size - 1 - y++) * row;
      if (scale === 1) flipped.set(pixels.subarray(i, i + row), dst);
      else for (let x = 0; x < row; x++) flipped[dst + x] = pixels[i + x] * scale;
      if (height) for (let x = 0; x < row; x += 4) {
        height[(dst + x) / 4] = Math.round(clamp01(pixels[i + x] * scale / 255) * 65535);
      }
    }
  });
  return flipped;
}

function rawToCanvas(raw: Uint8ClampedArray, size: number): HTMLCanvasElement {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d')!;
  ctx.putImageData(new ImageData(new Uint8ClampedArray(raw), size, size), 0, 0);
  return c;
}

/** Normal, roughness, AO and height are data maps: they must be opaque, or a 2D canvas / PNG
 *  viewer zeroes their values wherever a source image was transparent. */
const DATA_CHANNELS: TextureOutputChannel[] = ['normal', 'roughness', 'ao', 'height'];

function opaqueRaw(raw: Uint8ClampedArray): Uint8ClampedArray {
  const o = new Uint8ClampedArray(raw);
  for (let i = 3; i < o.length; i += 4) o[i] = 255;
  return o;
}

function solidRaw(size: number, r: number, g: number, b: number, a = 255): Uint8ClampedArray {
  const o = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < o.length; i += 4) {
    o[i] = r;
    o[i + 1] = g;
    o[i + 2] = b;
    o[i + 3] = a;
  }
  return o;
}

function bindTex(gl: WebGL2RenderingContext, unit: number, tex: WebGLTexture | null, uniformLoc: WebGLUniformLocation | null) {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  if (uniformLoc) gl.uniform1i(uniformLoc, unit);
}

/* ============================================================================
   WEBGL2 GRAPH EVALUATOR
   ============================================================================ */

// Finish a branch before evaluating its siblings. Breadth-first traversal
// can leave hundreds of full-size source images live at the same time.
function texturePlan(nodes: TextureGraphNode[], edges: TextureGraphEdge[]) {
  const byId = new Map(nodes.map(n => [n.id, n]));
  const incoming = new Map<string, Map<string, string>>();
  for (const e of edges) {
    if (!byId.has(e.source) || !byId.has(e.target)) continue;
    let m = incoming.get(e.target);
    if (!m) incoming.set(e.target, m = new Map());
    m.set(e.targetHandle || 'in', e.source);
  }
  const uses = new Map<string, number>();
  for (const inputs of incoming.values()) {
    for (const id of inputs.values()) uses.set(id, (uses.get(id) ?? 0) + 1);
  }
  // Evaluate the deeper input first even if the user connected it last.
  // Otherwise a long stack of blends retains one side input per level.
  const depth = new Map<string, number>();
  for (const n of topoSortNodes(nodes, edges)) {
    const sources = [...(incoming.get(n.id)?.values() ?? [])];
    depth.set(n.id, 1 + Math.max(0, ...sources.map(id => depth.get(id) ?? 0)));
  }
  const ordered: TextureGraphNode[] = [];
  const seen = new Set<string>();
  const visit = (n: TextureGraphNode) => {
    if (seen.has(n.id)) return;
    seen.add(n.id);
    const sources = [...(incoming.get(n.id)?.values() ?? [])];
    sources.sort((a,b) => depth.get(b)! - depth.get(a)!);
    for (const id of sources) visit(byId.get(id)!);
    ordered.push(n);
  };
  for (const n of nodes) if (!uses.has(n.id)) visit(n);
  for (const n of nodes) visit(n);
  // Output nodes skip this step so their inputs survive until channel readback.
  const consumed = (node: TextureGraphNode, release: (id: string) => void) => {
    for (const id of incoming.get(node.id)?.values() ?? []) {
      const remaining = uses.get(id)! - 1;
      uses.set(id, remaining);
      if (!remaining) release(id);
    }
    if (!uses.get(node.id)) release(node.id);
  };
  return { ordered, incoming, consumed };
}

function evaluateTextureGraphWebGL2(
  st: GLState,
  nodes: TextureGraphNode[],
  edges: TextureGraphEdge[],
  size: number,
  includeThumbs: boolean,
  onImageReady?: () => void,
  targetNodeId?: string,
  wantRaw = false,
  wantHeight16 = false
): TextureEvalResult {
  const { gl } = st;
  if (st.canvas.width !== size || st.canvas.height !== size) {
    st.canvas.width = size;
    st.canvas.height = size;
  }

  const { ordered, incoming, consumed } = texturePlan(nodes, edges);
  const thumbSize = Math.min(size, 128);

  const targets = new Map<string, ReturnType<typeof createRenderTarget>>();
  const pool: ReturnType<typeof createRenderTarget>[] = [];
  const scratchTargets: { tex: WebGLTexture; fbo: WebGLFramebuffer }[] = [];
  const tempTextures: WebGLTexture[] = [];
  // Float tables keep 256-entry curves and row layouts off the fragment
  // uniform budget, including shaders that sample two independent curves.
  const table = (loc: WebGLUniformLocation | null, unit: number, data: number[], rowWidth?: number) => {
    const tex = gl.createTexture()!;
    tempTextures.push(tex);
    bindTex(gl, unit, tex, loc);
    const width = rowWidth ?? LUT_N;
    const channels = rowWidth ? 1 : data.length / width;
    const format = channels === 4 ? gl.RGBA : channels === 3 ? gl.RGB : gl.RED;
    const internal = channels === 4 ? gl.RGBA32F : channels === 3 ? gl.RGB32F : gl.R32F;
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, width, data.length / (width * channels), 0, format, gl.FLOAT, new Float32Array(data));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  };
  const readCanvases = new Map<string, HTMLCanvasElement>();
  const nodeThumbs: Record<string, string> = {};
  const nodeCanvases: Record<string, HTMLCanvasElement> = {};
  const nodeDataUrls: Record<string, string> = {};

  const getScratch = () => {
    const rt = createRenderTarget(st, size);
    scratchTargets.push(rt);
    return rt;
  };

  const heightSource = incoming.get(nodes.find(n => n.data.nodeType === 'output')?.id)?.get('height');
  const height16 = wantHeight16 ? new Uint16Array(size * size).fill(32768) : undefined;
  const readRaws = new Map<string, Uint8ClampedArray>();
  const getNodeRaw = (nodeId: string, fbo: WebGLFramebuffer): Uint8ClampedArray => {
    let r = readRaws.get(nodeId);
    if (!r) {
      r = readFBORaw(gl, fbo, size, nodeId === heightSource ? height16 : undefined);
      readRaws.set(nodeId, r);
    }
    return r;
  };
  const getNodeCanvas = (nodeId: string, fbo: WebGLFramebuffer): HTMLCanvasElement => {
    let c = readCanvases.get(nodeId);
    if (!c) {
      c = rawToCanvas(getNodeRaw(nodeId, fbo), size);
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
    let hpBlurRT: { tex: WebGLTexture; fbo: WebGLFramebuffer } | null = null;
    let outputNode: TextureGraphNode | null = null;

    const preview = includeThumbs && size > thumbSize ? createRenderTarget(st, thumbSize) : null;
    if (preview) scratchTargets.push(preview);
    const release = (id: string) => {
      const t = targets.get(id);
      if (!t) return;
      if (pool.length < 2) pool.push(t);
      else {
        gl.deleteTexture(t.tex);
        gl.deleteFramebuffer(t.fbo);
      }
      targets.delete(id);
      readRaws.delete(id);
    };
    for (const node of ordered) {
      const nt = node.data?.nodeType;
      if (!nt) continue;
      if (nt === 'output') {
        outputNode = node;
        continue;
      }

      const params = withDefaults(nt, node.data?.params);
      const inMap = incoming.get(node.id);
      const getInTex = (portId: string): WebGLTexture | null => {
        const srcId = inMap?.get(portId);
        return srcId ? targets.get(srcId)?.tex ?? null : null;
      };

      let rt = pool.pop() ?? createRenderTarget(st, size);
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
        const mode = Math.max(0, ['f1','f2mf1','edge','cell','x','y','facet'].indexOf(modeStr));
        const count = voronoiCounts(params);
        gl.uniform2f(gl.getUniformLocation(prog, 'u_count'), count.x, count.y);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_tilt'), numParam(params, 'tilt', 0.8));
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
        const mode =
          modeStr === 'radial'
            ? 1
            : modeStr === 'mirror_x'
              ? 2
              : modeStr === 'mirror_y'
                ? 3
                : modeStr === 'angular'
                  ? 4
                  : modeStr === 'diamond'
                    ? 5
                    : modeStr === 'box'
                      ? 6
                      : 0;
        gl.uniform1i(gl.getUniformLocation(prog, 'u_mode'), mode);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_angle'), numParam(params, 'angle', 0));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_repeat'), numParam(params, 'repeat', 1));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_offset'), numParam(params, 'offset', 0));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_smooth'), numParam(params, 'smooth', 0.5));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_steps'), numParam(params, 'steps', 0));
        table(gl.getUniformLocation(prog, 'u_ramp'), 1, rampLutFor(params, DEFAULT_GRADIENT, 'linear'));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'shape') {
        const prog = getProgram(st, 'shape');
        gl.useProgram(prog);
        const shapeStr = strParam(params, 'shape', 'circle');
        const shape =
          shapeStr === 'polygon' ? 1 : shapeStr === 'grid' ? 2 : shapeStr === 'brick' ? 3 : shapeStr === 'stripes' ? 4 : shapeStr === 'rectangle' ? 5 : 0;
        gl.uniform2f(gl.getUniformLocation(prog, 'u_position'), +params.positionX, +params.positionY);
        gl.uniform3f(gl.getUniformLocation(prog, 'u_rect'), +params.height, +params.radius, +params.radiusVar);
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
      } else if (nt === 'simplify' || nt === 'smooth_outline' || (nt === 'sheet_cell' && !needsPieces(params))) {
        const prog = getProgram(st,nt);
        gl.useProgram(prog);
        bindTex(gl,0,getInTex('in') || neutralRT.tex,gl.getUniformLocation(prog,'u_in'));
        if (nt === 'sheet_cell') {
          const [x,y,w,h] = sheetRect(params);
          gl.uniform4f(gl.getUniformLocation(prog,'u_rect'),x,1-y-h,w,h);
        } else {
          gl.uniform1i(gl.getUniformLocation(prog,'u_outline'),nt === 'smooth_outline' ? 1 : 0);
          gl.uniform1i(gl.getUniformLocation(prog,'u_radius'),Math.min(8,Math.max(1,Math.round(numParam(params,'radius',3)))));
        }
        gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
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
          const taps = Math.min(512, Math.max(1, Math.ceil(passRad)));
          const step = passRad > 32 ? 1 : passRad / taps;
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
        gl.uniform1f(gl.getUniformLocation(prog, 'u_rows'), brickRows(params));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_id'), params.output === 'id' ? 1 : 0);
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
        gl.uniform1i(gl.getUniformLocation(prog, 'u_data'), CELL_PORTS.findIndex(c => c.id === params.output) + 1);
        const bmStr = strParam(params, 'blendMode', 'max');
        const bm = bmStr === 'alpha' ? 1 : bmStr === 'add' ? 2 : bmStr === 'height' ? 3 : 0;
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
        gl.uniform1f(gl.getUniformLocation(prog, 'u_flipRand'), numParam(params, 'flipRand', 0));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_lumRand'), numParam(params, 'lumRand', 0.2));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_hueRand'), numParam(params, 'hueRand', 0));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_edgeSoft'), numParam(params, 'edgeSoft', 0.08));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_maskThresh'), numParam(params, 'maskThresh', 0.01));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_maskScale'), numParam(params, 'maskScale', 0));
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
        gl.uniform1f(gl.getUniformLocation(prog, 'u_warp'), numParam(params, 'warp', 0));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_contrast'), numParam(params, 'contrast', 0.5));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'hex_tile') {
        const prog = getProgram(st, 'hex_tile');
        gl.useProgram(prog);
        bindTex(gl, 0, getInTex('in') || neutralRT.tex, gl.getUniformLocation(prog, 'u_in'));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_scale'), numParam(params, 'scale', 2));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_scaleRand'), numParam(params, 'scaleRand', 0));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_rotRand'), numParam(params, 'rotRand', 0.5));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_flipRand'), numParam(params, 'flipRand', 0));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_blend'), numParam(params, 'blend', 0.25));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_contrast'), numParam(params, 'contrast', 0.65));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_normalMap'), strParam(params, 'normalMap', 'no') === 'yes' ? 1 : 0);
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
      } else if (nt === 'image' || nt === 'sheet_cell') {
        const prog = getProgram(st, 'image');
        gl.useProgram(prog);
        const source = inMap?.get('in');
        const cached = nt === 'image' ? getCachedImage(strParam(params, 'src', ''), onImageReady)
          : isolateCell(nodes, source, params, size, () => {
            const raw = getNodeRaw(source, (targets.get(source) || neutralRT).fbo);
            gl.bindFramebuffer(gl.FRAMEBUFFER, rt.fbo);
            return raw;
          }, onImageReady);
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
        gl.uniform1i(gl.getUniformLocation(prog,'u_clampCell'),params.clampCell ? 1 : 0);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_channel'), ch);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_repeat'), numParam(params, 'repeat', 1));
        gl.uniform4f(
          gl.getUniformLocation(prog, 'u_crop'),
          numParam(params, 'cropX', 0),
          numParam(params, 'cropY', 0),
          numParam(params, 'cropW', 1),
          numParam(params, 'cropH', 1)
        );
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'quad_grab') {
        const prog = getProgram(st, 'quad_grab');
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
        const chStr = strParam(params, 'channel', 'rgb');
        const ch = chStr === 'luma' ? 1 : chStr === 'alpha' ? 2 : chStr === 'r' ? 3 : chStr === 'g' ? 4 : chStr === 'b' ? 5 : 0;
        const rotDeg = ((Math.round(numParam(params, 'rotate', 0) / 90) * 90) % 360 + 360) % 360;
        const rot = rotDeg === 90 ? 1 : rotDeg === 180 ? 2 : rotDeg === 270 ? 3 : 0;
        const flipStr = strParam(params, 'flip', 'none');
        const flip = flipStr === 'h' ? 1 : flipStr === 'v' ? 2 : 0;
        const corners = readQuadCorners(params);
        const H = computeQuadHomography(corners);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_hasTex'), hasTex ? 1 : 0);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_channel'), ch);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_rot'), rot);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_flip'), flip);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_useHomog'), H.degenerate ? 0 : 1);
        gl.uniformMatrix3fv(gl.getUniformLocation(prog, 'u_homog'), false, H.mat3ColMajor);
        gl.uniform2f(gl.getUniformLocation(prog, 'u_p0'), corners[0].x, corners[0].y);
        gl.uniform2f(gl.getUniformLocation(prog, 'u_p1'), corners[1].x, corners[1].y);
        gl.uniform2f(gl.getUniformLocation(prog, 'u_p2'), corners[2].x, corners[2].y);
        gl.uniform2f(gl.getUniformLocation(prog, 'u_p3'), corners[3].x, corners[3].y);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'leaf_blade') {
        const prog = getProgram(st, 'leaf_blade');
        gl.useProgram(prog);
        const kindStr = strParam(params, 'kind', 'leaf');
        const kind = kindStr === 'blade' ? 1 : kindStr === 'fern' ? 2 : 0;
        const cA = parseHexRGB(params.colorA ?? '#2e591d');
        const cB = parseHexRGB(params.colorB ?? '#70a83b');
        gl.uniform1i(gl.getUniformLocation(prog, 'u_kind'), kind);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_length'), numParam(params, 'length', 0.8));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_width'), numParam(params, 'width', 0.36));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_taper'), numParam(params, 'taper', 0.65));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_curve'), numParam(params, 'curve', 0.08));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_serration'), numParam(params, 'serration', 0.06));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_veins'), numParam(params, 'veins', 0.5));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_stem'), numParam(params, 'stem', 0.12));
        gl.uniform3f(gl.getUniformLocation(prog, 'u_colorA'), cA[0], cA[1], cA[2]);
        gl.uniform3f(gl.getUniformLocation(prog, 'u_colorB'), cB[0], cB[1], cB[2]);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'veins') {
        const prog = getProgram(st, 'veins');
        gl.useProgram(prog);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_scale'), numParam(params, 'scale', 5));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_jitter'), numParam(params, 'jitter', 0.85));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_thickness'), numParam(params, 'thickness', 0.06));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_warp'), numParam(params, 'warp', 0.12));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_branches'), Math.round(numParam(params, 'branches', 2)));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_seed'), Math.round(numParam(params, 'seed', 1)));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'splatter') {
        const prog = getProgram(st, 'splatter');
        gl.useProgram(prog);
        const shStr = strParam(params, 'shape', 'leaf');
        const sh = shStr === 'circle' ? 0 : shStr === 'needle' ? 1 : shStr === 'diamond' ? 2 : 3;
        gl.uniform1i(gl.getUniformLocation(prog, 'u_shape'), sh);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_count'), numParam(params, 'count', 18));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_size'), numParam(params, 'size', 0.16));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_sizeRand'), numParam(params, 'sizeRand', 0.35));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_rotRand'), numParam(params, 'rotRand', 1));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_opacity'), numParam(params, 'opacity', 0.9));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_alphaOut'), strParam(params, 'alphaOut', 'yes') === 'no' ? 0 : 1);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_idOut'), strParam(params, 'output', 'image') === 'id' ? 1 : 0);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_seed'), Math.round(numParam(params, 'seed', 1)));
        // Connected stamp inputs are packed into slots 1..n so a gap (e.g. only Stamp 3) still works.
        const stampTexes = ['stamp', 'stamp2', 'stamp3', 'stamp4']
          .map((pid) => getInTex(pid))
          .filter((t): t is WebGLTexture => !!t);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_hasStamp'), stampTexes.length ? 1 : 0);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_nStamps'), Math.max(1, stampTexes.length));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_stampLuma'), strParam(params, 'stampMask', 'alpha') === 'luma' ? 1 : 0);
        ['u_stamp', 'u_stamp2', 'u_stamp3', 'u_stamp4'].forEach((un, i) =>
          bindTex(gl, i, stampTexes[i] || stampTexes[0] || neutralRT.tex, gl.getUniformLocation(prog, un))
        );
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'cellular_fbm') {
        const prog = getProgram(st, 'cellular_fbm');
        gl.useProgram(prog);
        const modeStr = strParam(params, 'mode', 'worley_fbm');
        const mode = modeStr === 'curl' ? 1 : modeStr === 'billow' ? 2 : 0;
        gl.uniform1i(gl.getUniformLocation(prog, 'u_mode'), mode);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_scale'), numParam(params, 'scale', 4));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_octaves'), Math.round(numParam(params, 'octaves', 4)));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_gain'), numParam(params, 'gain', 0.5));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_curlAmt'), numParam(params, 'curlAmt', 0.8));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_seed'), Math.round(numParam(params, 'seed', 1)));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_size'), size);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'sprite_frame') {
        const prog = getProgram(st, 'sprite_frame');
        gl.useProgram(prog);
        bindTex(gl, 0, getInTex('in') || neutralRT.tex, gl.getUniformLocation(prog, 'u_in'));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_margin'), numParam(params, 'margin', 0.1));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_scale'), numParam(params, 'scale', 1));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_offsetX'), numParam(params, 'offsetX', 0));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_offsetY'), numParam(params, 'offsetY', 0));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_bgOpaque'), strParam(params, 'bgAlpha', 'transparent') === 'opaque' ? 1 : 0);
        gl.uniform2f(gl.getUniformLocation(prog, 'u_texel'), 1 / size, 1 / size);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'height_blend') {
        const prog = getProgram(st, 'height_blend');
        gl.useProgram(prog);
        const texA = getInTex('a');
        const texB = getInTex('b');
        const texHA = getInTex('hA');
        const texHB = getInTex('hB');
        bindTex(gl, 0, texA || neutralRT.tex, gl.getUniformLocation(prog, 'u_a'));
        bindTex(gl, 1, texB || neutralRT.tex, gl.getUniformLocation(prog, 'u_b'));
        bindTex(gl, 2, texHA || neutralRT.tex, gl.getUniformLocation(prog, 'u_hA'));
        bindTex(gl, 3, texHB || neutralRT.tex, gl.getUniformLocation(prog, 'u_hB'));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_hasA'), texA ? 1 : 0);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_hasB'), texB ? 1 : 0);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_hasHA'), texHA ? 1 : 0);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_hasHB'), texHB ? 1 : 0);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_offset'), numParam(params, 'offset', 0));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_contrast'), numParam(params, 'contrast', 0.12));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'rgba_pack') {
        const prog = getProgram(st, 'rgba_pack');
        gl.useProgram(prog);
        const texR = getInTex('r');
        const texG = getInTex('g');
        const texB = getInTex('b');
        const texA = getInTex('a');
        bindTex(gl, 0, texR || neutralRT.tex, gl.getUniformLocation(prog, 'u_r'));
        bindTex(gl, 1, texG || neutralRT.tex, gl.getUniformLocation(prog, 'u_g'));
        bindTex(gl, 2, texB || neutralRT.tex, gl.getUniformLocation(prog, 'u_b'));
        bindTex(gl, 3, texA || neutralRT.tex, gl.getUniformLocation(prog, 'u_a'));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_hasR'), texR ? 1 : 0);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_hasG'), texG ? 1 : 0);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_hasB'), texB ? 1 : 0);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_hasA'), texA ? 1 : 0);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_mode'), strParam(params, 'mode', 'rgb_alpha') === 'channels' ? 1 : 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'rgba_split') {
        const prog = getProgram(st, 'rgba_split');
        gl.useProgram(prog);
        bindTex(gl, 0, getInTex('in') || neutralRT.tex, gl.getUniformLocation(prog, 'u_in'));
        const chStr = strParam(params, 'channel', 'a');
        const ch = chStr === 'r' ? 0 : chStr === 'g' ? 1 : chStr === 'b' ? 2 : chStr === 'luma' ? 4 : chStr === 'rgb' ? 5 : 3;
        gl.uniform1i(gl.getUniformLocation(prog, 'u_channel'), ch);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'slope_blur') {
        const prog = getProgram(st, 'slope_blur');
        gl.useProgram(prog);
        const texIn = getInTex('in');
        const texSlope = getInTex('slope');
        const modeStr = strParam(params, 'mode', 'blur');
        const mode = modeStr === 'min' ? 1 : modeStr === 'max' ? 2 : 0;
        bindTex(gl, 0, texIn || neutralRT.tex, gl.getUniformLocation(prog, 'u_in'));
        bindTex(gl, 1, texSlope || neutralRT.tex, gl.getUniformLocation(prog, 'u_slope'));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_hasSlope'), texSlope ? 1 : 0);
        gl.uniform2f(gl.getUniformLocation(prog, 'u_texel'), 1 / size, 1 / size);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_resScale'), size / 256);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_intensity'), numParam(params, 'intensity', 0.06));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_samples'), Math.round(numParam(params, 'samples', 8)));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_mode'), mode);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'dir_blur') {
        const prog = getProgram(st, 'dir_blur');
        gl.useProgram(prog);
        bindTex(gl, 0, getInTex('in') || neutralRT.tex, gl.getUniformLocation(prog, 'u_in'));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_angle'), numParam(params, 'angle', 0));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_length'), numParam(params, 'length', 0.06));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_samples'), Math.round(numParam(params, 'samples', 10)));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'bevel' || nt === 'distance_field') {
        const mask = new Uint8Array(size * size);
        const source = targets.get(inMap?.get('in')) || neutralRT;
        readRows(gl, source.fbo, size, (pixels, y) => classifyMask(mask, y * size, pixels, params));
        const values = distanceField(mask, size, params, nt === 'bevel');
        const block = new (rt.floatTargets ? Float32Array : Uint8Array)(size * 128 * 4);
        const max = rt.floatTargets ? 1 : 255;
        gl.bindTexture(gl.TEXTURE_2D, rt.tex);
        for (let y = 0; y < size; y += 128) {
          const count = Math.min(size - y, 128);
          for (let i = 0; i < count * size; ++i) {
            const v = values[y * size + i];
            block[i * 4] = block[i * 4 + 1] = block[i * 4 + 2] = rt.floatTargets ? v : Math.round(v * max);
            block[i * 4 + 3] = max;
          }
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, size, count, gl.RGBA, rt.floatTargets ? gl.FLOAT : gl.UNSIGNED_BYTE, block);
        }
      } else if (nt === 'color_ramp') {
        const prog = getProgram(st, 'color_ramp');
        gl.useProgram(prog);
        bindTex(gl, 0, getInTex('in') || neutralRT.tex, gl.getUniformLocation(prog, 'u_in'));
        table(gl.getUniformLocation(prog, 'u_ramp'), 1, rampLutFor(params));
        const srcStr = strParam(params, 'source', 'luma');
        gl.uniform1i(gl.getUniformLocation(prog, 'u_src'), srcStr === 'r' ? 1 : srcStr === 'alpha' ? 2 : 0);
        const aStr = strParam(params, 'alphaMode', 'multiply');
        gl.uniform1i(gl.getUniformLocation(prog, 'u_alphaMode'), aStr === 'replace' ? 1 : aStr === 'keep' ? 2 : 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'hsl') {
        const prog = getProgram(st, 'hsl');
        gl.useProgram(prog);
        bindTex(gl, 0, getInTex('in') || neutralRT.tex, gl.getUniformLocation(prog, 'u_in'));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_hue'), numParam(params, 'hue', 0));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_saturation'), numParam(params, 'saturation', 1));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_lightness'), numParam(params, 'lightness', 0));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_contrast'), numParam(params, 'contrast', 1));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'alpha_cutout') {
        const prog = getProgram(st, 'alpha_cutout');
        gl.useProgram(prog);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_step'), size / 256);
        bindTex(gl, 0, getInTex('in') || neutralRT.tex, gl.getUniformLocation(prog, 'u_in'));
        const modeStr = strParam(params, 'mode', 'key');
        const mode = modeStr === 'alpha' ? 2 : modeStr === 'luma' ? 1 : modeStr === 'auto_key' ? 3 : 0;
        const kc = parseHexRGB(params.keyColor ?? '#000000');
        gl.uniform2f(gl.getUniformLocation(prog, 'u_texel'), 1 / size, 1 / size);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_mode'), mode);
        gl.uniform3f(gl.getUniformLocation(prog, 'u_keyColor'), kc[0], kc[1], kc[2]);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_threshold'), numParam(params, 'threshold', 0.14));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_softness'), numParam(params, 'softness', 0.06));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_erode'), Math.round(numParam(params, 'erode', 0)));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_invert'), strParam(params, 'invert', 'no') === 'yes' ? 1 : 0);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_bleed'), strParam(params, 'bleed', 'yes') === 'no' ? 0 : 1);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'high_pass') {
        const blurProg = getProgram(st, 'blur');
        gl.useProgram(blurProg);
        const radPx = (numParam(params, 'radius', 8) * size) / 256;
        const inTex = getInTex('in') || neutralRT.tex;
        const uInLoc = gl.getUniformLocation(blurProg, 'u_in');
        const uDirLoc = gl.getUniformLocation(blurProg, 'u_dir');
        if (!blurPing) blurPing = getScratch();
        if (!hpBlurRT) hpBlurRT = getScratch();
        if (radPx <= 0.01) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, hpBlurRT.fbo);
          bindTex(gl, 0, inTex, uInLoc);
          gl.uniform2f(uDirLoc, 1 / size, 0);
          gl.uniform1f(gl.getUniformLocation(blurProg, 'u_step'), 1);
          gl.uniform1i(gl.getUniformLocation(blurProg, 'u_taps'), 0);
          gl.uniform1f(gl.getUniformLocation(blurProg, 'u_sigma'), 1);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        } else {
          const passes = radPx > 64 ? 2 : 1;
          const passRad = passes === 2 ? radPx / Math.SQRT2 : radPx;
          const taps = Math.min(512, Math.max(1, Math.ceil(passRad)));
          const step = passRad > 32 ? 1 : passRad / taps;
          const sigma = Math.max(0.5, passRad * 0.45);
          gl.uniform1f(gl.getUniformLocation(blurProg, 'u_step'), step);
          gl.uniform1i(gl.getUniformLocation(blurProg, 'u_taps'), taps);
          gl.uniform1f(gl.getUniformLocation(blurProg, 'u_sigma'), sigma);
          for (let pass = 0; pass < passes; pass++) {
            gl.bindFramebuffer(gl.FRAMEBUFFER, blurPing.fbo);
            bindTex(gl, 0, pass === 0 ? inTex : hpBlurRT.tex, uInLoc);
            gl.uniform2f(uDirLoc, 1 / size, 0);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            gl.bindFramebuffer(gl.FRAMEBUFFER, hpBlurRT.fbo);
            bindTex(gl, 0, blurPing.tex, uInLoc);
            gl.uniform2f(uDirLoc, 0, 1 / size);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          }
        }
        const hpProg = getProgram(st, 'high_pass');
        gl.useProgram(hpProg);
        gl.bindFramebuffer(gl.FRAMEBUFFER, rt.fbo);
        bindTex(gl, 0, inTex, gl.getUniformLocation(hpProg, 'u_in'));
        bindTex(gl, 1, hpBlurRT.tex, gl.getUniformLocation(hpProg, 'u_blur'));
        gl.uniform1f(gl.getUniformLocation(hpProg, 'u_strength'), numParam(params, 'strength', 1.2));
        gl.uniform1i(gl.getUniformLocation(hpProg, 'u_mode'), strParam(params, 'mode', 'delight') === 'neutral' ? 1 : 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'exposure') {
        const prog = getProgram(st, 'exposure');
        gl.useProgram(prog);
        bindTex(gl, 0, getInTex('in') || neutralRT.tex, gl.getUniformLocation(prog, 'u_in'));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_exposure'), numParam(params, 'exposure', 0));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_gamma'), numParam(params, 'gamma', 1));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_offset'), numParam(params, 'offset', 0));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_desaturate'), numParam(params, 'desaturate', 0));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'delight') {
        const blurProg = getProgram(st, 'blur');
        gl.useProgram(blurProg);
        const radPx = (numParam(params, 'radius', 14) * size) / 256;
        const inTex = getInTex('in') || neutralRT.tex;
        const uInLoc = gl.getUniformLocation(blurProg, 'u_in');
        const uDirLoc = gl.getUniformLocation(blurProg, 'u_dir');
        if (!blurPing) blurPing = getScratch();
        if (!hpBlurRT) hpBlurRT = getScratch();
        if (radPx <= 0.01) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, hpBlurRT.fbo);
          bindTex(gl, 0, inTex, uInLoc);
          gl.uniform2f(uDirLoc, 1 / size, 0);
          gl.uniform1f(gl.getUniformLocation(blurProg, 'u_step'), 1);
          gl.uniform1i(gl.getUniformLocation(blurProg, 'u_taps'), 0);
          gl.uniform1f(gl.getUniformLocation(blurProg, 'u_sigma'), 1);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        } else {
          const passes = radPx > 64 ? 2 : 1;
          const passRad = passes === 2 ? radPx / Math.SQRT2 : radPx;
          const taps = Math.min(512, Math.max(1, Math.ceil(passRad)));
          const step = passRad > 32 ? 1 : passRad / taps;
          const sigma = Math.max(0.5, passRad * 0.45);
          gl.uniform1f(gl.getUniformLocation(blurProg, 'u_step'), step);
          gl.uniform1i(gl.getUniformLocation(blurProg, 'u_taps'), taps);
          gl.uniform1f(gl.getUniformLocation(blurProg, 'u_sigma'), sigma);
          for (let pass = 0; pass < passes; pass++) {
            gl.bindFramebuffer(gl.FRAMEBUFFER, blurPing.fbo);
            bindTex(gl, 0, pass === 0 ? inTex : hpBlurRT.tex, uInLoc);
            gl.uniform2f(uDirLoc, 1 / size, 0);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            gl.bindFramebuffer(gl.FRAMEBUFFER, hpBlurRT.fbo);
            bindTex(gl, 0, blurPing.tex, uInLoc);
            gl.uniform2f(uDirLoc, 0, 1 / size);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          }
        }
        const dlProg = getProgram(st, 'delight');
        gl.useProgram(dlProg);
        gl.bindFramebuffer(gl.FRAMEBUFFER, rt.fbo);
        bindTex(gl, 0, inTex, gl.getUniformLocation(dlProg, 'u_in'));
        bindTex(gl, 1, hpBlurRT.tex, gl.getUniformLocation(dlProg, 'u_blur'));
        gl.uniform1f(gl.getUniformLocation(dlProg, 'u_shadowLift'), numParam(params, 'shadowLift', 0.65));
        gl.uniform1f(gl.getUniformLocation(dlProg, 'u_highlightRecover'), numParam(params, 'highlightRecover', 0.5));
        gl.uniform1f(gl.getUniformLocation(dlProg, 'u_detailBoost'), numParam(params, 'detailBoost', 1));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'premultiply') {
        const prog = getProgram(st, 'premultiply');
        gl.useProgram(prog);
        bindTex(gl, 0, getInTex('in') || neutralRT.tex, gl.getUniformLocation(prog, 'u_in'));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_mode'), strParam(params, 'mode', 'unpremultiply') === 'premultiply' ? 1 : 0);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_alphaFloor'), numParam(params, 'alphaFloor', 0.01));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (EXTRA_NODES[nt]?.fs) {
        const spec = EXTRA_NODES[nt]!;
        const prog = getProgram(st, nt);
        gl.useProgram(prog);
        let unit = 0;
        for (const [uName, port] of spec.samplers || []) {
          const t = getInTex(port);
          bindTex(gl, unit++, t || neutralRT.tex, gl.getUniformLocation(prog, uName));
          gl.uniform1i(gl.getUniformLocation(prog, 'u_has_' + port), t ? 1 : 0);
        }
        gl.uniform1f(gl.getUniformLocation(prog, 'u_size'), size);
        const uv = spec.uniforms ? spec.uniforms(params) : {};
        for (const [name, val] of Object.entries(uv)) {
          const loc = gl.getUniformLocation(prog, name);
          if (!loc) continue;
          if (typeof val === 'number') gl.uniform1f(loc, val);
          else if ('fv' in val) gl.uniform1fv(loc, val.fv);
          else if ('table' in val) table(loc, unit++, val.table, val.width);
          else if ('v4v' in val) gl.uniform4fv(loc, val.v4v);
          else if (Array.isArray(val)) {
            if (val.length === 2) gl.uniform2f(loc, val[0], val[1]);
            else if (val.length === 3) gl.uniform3f(loc, val[0], val[1], val[2]);
            else gl.uniform4f(loc, val[0], val[1], val[2], val[3]);
          } else gl.uniform1i(loc, (val as { i: number }).i);
        }
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'edge_bleed') {
        const prog = getProgram(st, 'edge_bleed');
        gl.useProgram(prog);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_step'), size / 256);
        bindTex(gl, 0, getInTex('in') || neutralRT.tex, gl.getUniformLocation(prog, 'u_in'));
        gl.uniform2f(gl.getUniformLocation(prog, 'u_texel'), 1 / size, 1 / size);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_radius'), Math.min(16, Math.max(1, Math.round(numParam(params, 'radius', 6)))));
        gl.uniform1f(gl.getUniformLocation(prog, 'u_threshold'), numParam(params, 'threshold', 0.1));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (nt === 'clone_stamp') {
        const prog = getProgram(st, 'clone_stamp');
        gl.useProgram(prog);
        const outCh = strParam(params, 'output', 'out');
        const isMask = outCh === 'mask' ? 1 : 0;
        const allowHeal = outCh === 'out' ? 1 : 0;
        const inPort = outCh === 'out' || outCh === 'mask' ? 'in' : outCh;
        const baseTex = getInTex(inPort) || neutralRT.tex;
        const wrap = strParam(params, 'tileWrap', 'yes') === 'yes' ? 1 : 0;
        const dabs = flattenCloneDabs(parseCloneStrokes(params.strokes));
        const uPrevLoc = gl.getUniformLocation(prog, 'u_prev');
        const uCountLoc = gl.getUniformLocation(prog, 'u_count');
        const uWrapLoc = gl.getUniformLocation(prog, 'u_wrap');
        const uIsMaskLoc = gl.getUniformLocation(prog, 'u_isMask');
        const uAllowHealLoc = gl.getUniformLocation(prog, 'u_allowHeal');
        const uInitMaskLoc = gl.getUniformLocation(prog, 'u_initMask');
        const uDabsLoc = gl.getUniformLocation(prog, 'u_dabs');
        const uPropsLoc = gl.getUniformLocation(prog, 'u_props');
        gl.uniform1i(uWrapLoc, wrap);
        gl.uniform1i(uIsMaskLoc, isMask);
        gl.uniform1i(uAllowHealLoc, allowHeal);

        const dabBuf = new Float32Array(32 * 4);
        const propBuf = new Float32Array(32 * 4);
        const batches = Math.max(1, Math.ceil(dabs.length / 32));
        const tmp = batches > 1 ? createRenderTarget(st, size) : null;
        let writeToRt = batches % 2 === 1;
        let curSrcTex: WebGLTexture = baseTex;

        for (let b = 0; b < batches; b++) {
          const start = b * 32;
          const count = Math.min(32, Math.max(0, dabs.length - start));
          for (let i = 0; i < count; i++) {
            const d = dabs[start + i];
            dabBuf[i * 4] = d.dx;
            dabBuf[i * 4 + 1] = d.dy;
            dabBuf[i * 4 + 2] = d.ox;
            dabBuf[i * 4 + 3] = d.oy;
            propBuf[i * 4] = d.r;
            propBuf[i * 4 + 1] = d.h;
            propBuf[i * 4 + 2] = d.o;
            propBuf[i * 4 + 3] = d.m;
          }
          const dstTarget = writeToRt ? rt : tmp!;
          gl.bindFramebuffer(gl.FRAMEBUFFER, dstTarget.fbo);
          bindTex(gl, 0, curSrcTex, uPrevLoc);
          gl.uniform1i(uCountLoc, count);
          gl.uniform1i(uInitMaskLoc, b === 0 && isMask === 1 ? 1 : 0);
          gl.uniform4fv(uDabsLoc, dabBuf);
          gl.uniform4fv(uPropsLoc, propBuf);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          curSrcTex = dstTarget.tex;
          writeToRt = !writeToRt;
        }
        if (tmp) {
          gl.deleteFramebuffer(tmp.fbo);
          gl.deleteTexture(tmp.tex);
        }
      }

      // optional Contrast Curve on generators: one Curves pass over the node's result
      const remap = REMAP_NODES.has(nt) ? params.remap : undefined;
      if (typeof remap === 'string' && !isIdentityCurve(remap)) {
        const rt2 = createRenderTarget(st, size);
        gl.bindFramebuffer(gl.FRAMEBUFFER, rt2.fbo);
        const prog = getProgram(st, 'curves');
        gl.useProgram(prog);
        bindTex(gl, 0, rt.tex, gl.getUniformLocation(prog, 'u_in'));
        table(gl.getUniformLocation(prog, 'u_curve'), 1, curveLut(remap));
        gl.uniform1i(gl.getUniformLocation(prog, 'u_chan'), 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.deleteFramebuffer(rt.fbo);
        gl.deleteTexture(rt.tex);
        rt = rt2;
        targets.set(node.id, rt);
      }

      if ((includeThumbs && !skipThumb(node.id)) || (targetNodeId && node.id === targetNodeId)) {
        let nodeCanvas: HTMLCanvasElement;
        if (preview && node.id !== targetNodeId) {
          gl.bindFramebuffer(gl.READ_FRAMEBUFFER, rt.fbo);
          gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, preview.fbo);
          gl.blitFramebuffer(0, 0, size, size, 0, 0, thumbSize, thumbSize, gl.COLOR_BUFFER_BIT, gl.LINEAR);
          nodeCanvas = rawToCanvas(readFBORaw(gl, preview.fbo, thumbSize), thumbSize);
        } else nodeCanvas = getNodeCanvas(node.id, rt.fbo);
        nodeCanvases[node.id] = nodeCanvas;
        const dataUrl = nodeCanvas.toDataURL('image/png');
        nodeDataUrls[node.id] = dataUrl;
        if (includeThumbs) nodeThumbs[node.id] = dataUrl;
      }
      while (tempTextures.length) gl.deleteTexture(tempTextures.pop()!);
      consumed(node, release);
    }

    // Resolve output node channels
    const outIn = outputNode ? incoming.get(outputNode.id) : undefined;
    const outParams = outputNode?.data?.params || {};
    const defRough = Math.round(clamp01(numParam(outParams, 'roughnessDefault', 0.75)) * 255);
    const defAo = Math.round(clamp01(numParam(outParams, 'aoDefault', 1.0)) * 255);

    const channelRaw = {} as Record<TextureOutputChannel, Uint8ClampedArray>;
    const readChannel = (ch: TextureOutputChannel, defR: number, defG: number, defB: number): HTMLCanvasElement => {
      const srcId = outIn?.get(ch);
      const srcTarget = srcId ? targets.get(srcId) : undefined;
      if (srcId && srcTarget) {
        if (!DATA_CHANNELS.includes(ch)) {
          if (wantRaw) channelRaw[ch] = getNodeRaw(srcId, srcTarget.fbo);
          return getNodeCanvas(srcId, srcTarget.fbo);
        }
        const o = opaqueRaw(getNodeRaw(srcId, srcTarget.fbo));
        if (wantRaw) channelRaw[ch] = o;
        return rawToCanvas(o, size);
      }
      if (wantRaw) channelRaw[ch] = solidRaw(size, defR, defG, defB);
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

    return {
      size,
      nodeThumbs,
      nodeCanvases,
      nodeDataUrls,
      channels,
      channelDataUrls,
      channelRaw: wantRaw ? channelRaw : undefined,
      height16,
      usedFallback: false,
    };
  } finally {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindVertexArray(null);
    for (const rt of [...targets.values(), ...pool]) {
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
  const taps = Math.min(512, Math.max(1, Math.ceil(passRad)));
  const step = passRad > 32 ? 1 : passRad / taps;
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

function bufToRaw(buf: Float32Array, size: number): Uint8ClampedArray {
  const d = new Uint8ClampedArray(size * size * 4);
  for (let j = 0; j < size * size * 4; j++) d[j] = Math.round(clamp01(buf[j]) * 255);
  return d;
}

function bufToCanvas(buf: Float32Array, size: number): HTMLCanvasElement {
  return rawToCanvas(bufToRaw(buf, size), size);
}

function evaluateTextureGraphFallback(
  nodes: TextureGraphNode[],
  edges: TextureGraphEdge[],
  size: number,
  includeThumbs: boolean,
  onImageReady?: () => void,
  targetNodeId?: string,
  wantRaw = false,
  wantHeight16 = false
): TextureEvalResult {
  /** Neighbourhood step for radius-in-pixels nodes, so they scale like the GPU path (size / 256). */
  const cpuStep = size / 256;
  /** Sample offsets for alpha cutout and edge bleed, nearest first: every cpuStep texels out
   *  to the radius, plus every texel within 16 (or the radius, if smaller) as the shaders do, so thin
   *  features near the pixel are never stepped over. d2 is in radius units squared. */
  const offsetCache = new Map<number, { dx: number; dy: number; d2: number }[]>();
  const radialOffsets = (rad: number) => {
    let list = offsetCache.get(rad);
    if (list) return list;
    const seen = new Set<string>();
    list = [];
    const add = (dx: number, dy: number, d2: number) => {
      const key = dx + ',' + dy;
      if (d2 > rad * rad || seen.has(key)) return;
      seen.add(key);
      list!.push({ dx, dy, d2 });
    };
    for (let iy = -rad; iy <= rad; iy++)
      for (let ix = -rad; ix <= rad; ix++) add(Math.round(ix * cpuStep), Math.round(iy * cpuStep), ix * ix + iy * iy);
    const S = cpuStep > 1 ? Math.min(16, Math.ceil(cpuStep * rad)) : 0;
    if (S > 0)
      for (let fy = -S; fy <= S; fy++)
        for (let fx = -S; fx <= S; fx++) add(fx, fy, (fx * fx + fy * fy) / (cpuStep * cpuStep));
    list.sort((a, b) => a.d2 - b.d2);
    offsetCache.set(rad, list);
    return list;
  };
  const { ordered, incoming, consumed } = texturePlan(nodes, edges);
  const thumbSize = Math.min(size, 128);

  const buffers = new Map<string, Float32Array>();
  const pool: Float32Array[] = [];
  const release = (id: string) => {
    const buf = buffers.get(id);
    if (buf && pool.length < 2) pool.push(buf);
    buffers.delete(id);
  };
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

    const params = withDefaults(nt, node.data?.params);
    const rampLut =
      nt === 'color_ramp'
        ? rampLutFor(params)
        : nt === 'gradient'
          ? rampLutFor(params, DEFAULT_GRADIENT, 'linear')
          : null;
    const inMap = incoming.get(node.id);
    const getIn = (port: string) => {
      const id = inMap?.get(port);
      return id ? buffers.get(id) ?? null : null;
    };

    const out = pool.pop() ?? new Float32Array(size * size * 4);
    const cellCounts = voronoiCounts(params);
    if (nt === 'solid_color') {
      const [r, g, b] = parseHexRGB(params.color);
      const alpha = numParam(params, 'alpha', 1);
      for (let i = 0; i < out.length; i += 4) {
        out[i] = r;
        out[i + 1] = g;
        out[i + 2] = b;
        out[i + 3] = alpha;
      }
    } else if (nt === 'math') {
      const a = getIn('a') ?? neutral, b = getIn('b');
      const sign = params.operation === 'subtract' ? -1 : 1;
      for (let i = 0; i < out.length; i++) {
        out[i] = i % 4 === 3 ? a[i] : params.operation === 'abs' ? Math.abs(a[i]) : a[i] + sign * (b?.[i] ?? 0);
      }
    } else if (nt === 'distance_field' || nt === 'bevel') {
      const mask = new Uint8Array(size * size);
      classifyMask(mask, 0, getIn('in') || neutral, params);
      const values = distanceField(mask, size, params, nt === 'bevel');
      for (let i = 0; i < values.length; i++) {
        out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = values[i];
        out[i * 4 + 3] = 1;
      }
    } else if (nt === 'simplify' || nt === 'smooth_outline') {
      const radius = Math.min(8,Math.max(1,Math.round(numParam(params,'radius',3))));
      foliageFilter(getIn('in') || neutral, out, size, radius, nt === 'smooth_outline');
    } else if (nt === 'sheet_cell' && !needsPieces(params)) {
      const [x,y,w,h] = sheetRect(params);
      const src = getIn('in') || neutral;
      const cellUV = (i:number, span:number) => {
        const pad = Math.min(0.5/size,span/2);
        return Math.max(pad,Math.min(span-pad,(i+0.5)*span/size));
      };
      for (let j=0; j<size; j++) for (let i=0; i<size; i++)
        out.set(sampleBuf(src,size,x+cellUV(i,w),1-y-cellUV(j,h)),(j*size+i)*4);
    } else if (nt === 'blur') {
      const src = getIn('in') || neutral;
      const radPx = (numParam(params, 'radius', 2) * size) / 256;
      cpuGaussianBlur(src, out, size, radPx);
    } else if (nt === 'high_pass') {
      const src = getIn('in') || neutral;
      const radPx = (numParam(params, 'radius', 8) * size) / 256;
      const strength = numParam(params, 'strength', 1.2);
      const mode = strParam(params, 'mode', 'delight');
      const blurBuf = new Float32Array(size * size * 4);
      cpuGaussianBlur(src, blurBuf, size, radPx);
      const total = size * size * 4;
      for (let i = 0; i < total; i += 4) {
        const cr = src[i];
        const cg = src[i + 1];
        const cb = src[i + 2];
        const br = blurBuf[i];
        const bg = blurBuf[i + 1];
        const bb = blurBuf[i + 2];
        if (mode === 'neutral') {
          out[i] = clamp01(0.5 + (cr - br) * strength);
          out[i + 1] = clamp01(0.5 + (cg - bg) * strength);
          out[i + 2] = clamp01(0.5 + (cb - bb) * strength);
        } else {
          const lc = cr * 0.299 + cg * 0.587 + cb * 0.114;
          const lb = br * 0.299 + bg * 0.587 + bb * 0.114;
          const delta = (lc - lb) * (strength - 1) - (lb - 0.5);
          out[i] = clamp01(cr + delta);
          out[i + 1] = clamp01(cg + delta);
          out[i + 2] = clamp01(cb + delta);
        }
        out[i + 3] = clamp01(src[i + 3]);
      }
    } else if (nt === 'delight') {
      const src = getIn('in') || neutral;
      const radPx = (numParam(params, 'radius', 14) * size) / 256;
      const shadowLift = numParam(params, 'shadowLift', 0.65);
      const highlightRecover = numParam(params, 'highlightRecover', 0.5);
      const detailBoost = numParam(params, 'detailBoost', 1);
      const blurBuf = new Float32Array(size * size * 4);
      cpuGaussianBlur(src, blurBuf, size, radPx);
      const total = size * size * 4;
      for (let i = 0; i < total; i += 4) {
        const cr = src[i];
        const cg = src[i + 1];
        const cb = src[i + 2];
        const br = blurBuf[i];
        const bg = blurBuf[i + 1];
        const bb = blurBuf[i + 2];
        const lb = br * 0.299 + bg * 0.587 + bb * 0.114;
        const lift = lb < 0.5 ? (0.5 - lb) * shadowLift : 0;
        const recover = lb > 0.5 ? (lb - 0.5) * highlightRecover : 0;
        const shift = lift - recover;
        const dbMul = detailBoost - 1;
        out[i] = clamp01(cr + shift + (cr - br) * dbMul);
        out[i + 1] = clamp01(cg + shift + (cg - bg) * dbMul);
        out[i + 2] = clamp01(cb + shift + (cb - bb) * dbMul);
        out[i + 3] = clamp01(src[i + 3]);
      }
    } else if (nt === 'image' || nt === 'sheet_cell') {
      const cached = nt === 'image' ? getCachedImage(strParam(params, 'src', ''), onImageReady)
        : isolateCell(nodes, inMap?.get('in'), params, size,
          () => Uint8ClampedArray.from(getIn('in') ?? neutral, v => v*255), onImageReady);
      const hasTex = !!(cached && cached.status === 'ready' && cached.width > 0 && cached.height > 0 && cached.rgba);
      const fitStr = strParam(params, 'fit', 'cover');
      const chStr = strParam(params, 'channel', 'rgb');
      const rep = Math.max(1, Math.round(numParam(params, 'repeat', 1)));
      const cx = Math.min(0.998, Math.max(0, numParam(params, 'cropX', 0)));
      const cy = Math.min(0.998, Math.max(0, numParam(params, 'cropY', 0)));
      const cw = Math.min(1 - cx, Math.max(0.002, numParam(params, 'cropW', 1)));
      const ch = Math.min(1 - cy, Math.max(0.002, numParam(params, 'cropH', 1)));
      const imgW = hasTex && cached ? cached.width : 1;
      const imgH = hasTex && cached ? cached.height : 1;
      const rgba = hasTex && cached ? cached.rgba! : null;
      const aspect = (imgW * cw) / Math.max(1, imgH * ch);
      for (let py = 0; py < size; py++) {
        const v = 1 - (py + 0.5) / size;
        for (let px = 0; px < size; px++) {
          const u = (px + 0.5) / size;
          const idx = (py * size + px) * 4;
          if (!rgba) {
            const ckx = Math.floor(u * 8);
            const cky = Math.floor(v * 8);
            const chk = ((ckx + cky) % 2 + 2) % 2;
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
          const tuvX = cx + csuvx * cw;
          const tuvYTop = cy + (1 - csuvy) * ch;
          let gx = tuvX * imgW - 0.5;
          let gy = tuvYTop * imgH - 0.5;
          if (params.clampCell) {
            gx = Math.max(cx*imgW, Math.min((cx+cw)*imgW-1, gx));
            gy = Math.max(cy*imgH, Math.min((cy+ch)*imgH-1, gy));
          }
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
    } else if (nt === 'quad_grab') {
      const src = strParam(params, 'src', '');
      const cached = getCachedImage(src, onImageReady);
      const hasTex = !!(cached && cached.status === 'ready' && cached.width > 0 && cached.height > 0 && cached.rgba);
      const chStr = strParam(params, 'channel', 'rgb');
      const rotDeg = numParam(params, 'rotate', 0);
      const flipStr = strParam(params, 'flip', 'none');
      const corners = readQuadCorners(params);
      const H = computeQuadHomography(corners);
      const imgW = hasTex && cached ? cached.width : 1;
      const imgH = hasTex && cached ? cached.height : 1;
      const rgba = hasTex && cached ? cached.rgba! : null;
      for (let py = 0; py < size; py++) {
        const tRaw = (py + 0.5) / size;
        const v = 1 - tRaw;
        for (let px = 0; px < size; px++) {
          const sRaw = (px + 0.5) / size;
          const idx = (py * size + px) * 4;
          if (!rgba) {
            const ckx = Math.floor(sRaw * 8);
            const cky = Math.floor(v * 8);
            const chk = ((ckx + cky) % 2 + 2) % 2;
            const val = chk === 1 ? 0.18 : 0.13;
            out[idx] = val;
            out[idx + 1] = val;
            out[idx + 2] = val;
            out[idx + 3] = 1;
            continue;
          }
          const st = transformQuadST(sRaw, tRaw, rotDeg, flipStr);
          const imgPos = mapQuadPoint(H, st.s, st.t);
          const gx = clamp01(imgPos.x) * imgW - 0.5;
          const gy = clamp01(imgPos.y) * imgH - 0.5;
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
            const p = cellCounts;
            const jit = numParam(params, 'jitter', 0.85);
            const mode = strParam(params, 'mode', 'f1');
            const seed = Math.round(numParam(params, 'seed', 1));
            const xu = u * p.x;
            const yv = v * p.y;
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
                const rnd = cpuHash(nx + i, ny + j, p.x, p.y, seed);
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
                  const rnd = cpuHash(nx + gx, ny + gy, p.x, p.y, seed);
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
            } else if (mode === 'x' || mode === 'y') {
              val = 0.5 - (mode === 'x' ? mrx : mry) / 3;
            } else if (mode === 'facet') {
              const angle = cpuHash(nx+bestGx, ny+bestGy, p.x, p.y, seed+79)[1] * Math.PI * 2;
              val = 0.4 + cellVal * 0.2 - (mrx*Math.cos(angle)+mry*Math.sin(angle)) * 0.28 * numParam(params,'tilt',0.8);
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
            const offset = numParam(params, 'offset', 0);
            const smoothAmt = numParam(params, 'smooth', 0.5);
            const steps = Math.round(numParam(params, 'steps', 0));
            const fract = (x: number) => x - Math.floor(x);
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
                t = fract(u * kx + v * ky + offset);
              } else {
                const span = Math.max(0.001, Math.abs(dx) + Math.abs(dy));
                t = clamp01(((u - 0.5) * dx + (v - 0.5) * dy) / span + 0.5 + offset);
              }
            } else if (mode === 'radial') {
              const rx = fract(u * rep) - 0.5;
              const ry = fract(v * rep) - 0.5;
              t = 1 - clamp01(Math.hypot(rx, ry) * 2 - offset);
            } else if (mode === 'mirror_x') {
              t = 1 - Math.abs(2 * fract(u * rep + offset) - 1);
            } else if (mode === 'mirror_y') {
              t = 1 - Math.abs(2 * fract(v * rep + offset) - 1);
            } else if (mode === 'angular') {
              const rx = fract(u * rep) - 0.5;
              const ry = fract(v * rep) - 0.5;
              t = fract(Math.atan2(ry, rx) / (Math.PI * 2) + 0.5 + angle / 360 + offset);
            } else if (mode === 'diamond') {
              const rx = Math.abs(fract(u * rep) - 0.5) * 2;
              const ry = Math.abs(fract(v * rep) - 0.5) * 2;
              t = 1 - clamp01((rx + ry) * 0.5 - offset);
            } else {
              const rx = Math.abs(fract(u * rep) - 0.5) * 2;
              const ry = Math.abs(fract(v * rep) - 0.5) * 2;
              t = 1 - clamp01(Math.max(rx, ry) - offset);
            }
            const sm = t * t * (3 - 2 * t);
            t = clamp01(t + (sm - t) * smoothAmt);
            if (steps >= 2) {
              t = Math.floor(Math.min(t, 0.999999) * steps) / Math.max(1, steps - 1);
            }
            const lut = rampLut!;
            const lt = t * (LUT_N - 1);
            const i0 = Math.min(LUT_N - 2, Math.floor(lt));
            const f = lt - i0;
            r = lut[i0 * 4] + (lut[i0 * 4 + 4] - lut[i0 * 4]) * f;
            g = lut[i0 * 4 + 1] + (lut[i0 * 4 + 5] - lut[i0 * 4 + 1]) * f;
            b = lut[i0 * 4 + 2] + (lut[i0 * 4 + 6] - lut[i0 * 4 + 2]) * f;
            alpha = lut[i0 * 4 + 3] + (lut[i0 * 4 + 7] - lut[i0 * 4 + 3]) * f;
          } else if (nt === 'shape') {
            const sx0 = u + 0.5 - Number(params.positionX), sy0 = v + 0.5 - Number(params.positionY);
            const shape = strParam(params, 'shape', 'circle');
            const rep = Math.max(1, Math.round(numParam(params, 'repeat', 2)));
            const sz = numParam(params, 'size', 0.7);
            const softness = numParam(params, 'softness', 0.08);
            const sides = Math.max(3, Math.round(numParam(params, 'sides', 6)));
            const soft = Math.max((1 / size) * rep * 1.5, softness);
            let val = 0;
            if (shape === 'rectangle') {
              const x = sx0 * rep, y = sy0 * rep;
              const rnd = cpuHash(Math.floor(x),Math.floor(y),rep,rep,17)[0];
              const h = Number(params.height);
              const radius = Math.min(sz/2,h/2,Number(params.radius)*(1+(2*rnd-1)*Number(params.radiusVar)));
              const qx = Math.abs(x-Math.floor(x)-0.5)-sz/2+radius;
              const qy = Math.abs(y-Math.floor(y)-0.5)-h/2+radius;
              const sd = Math.hypot(Math.max(qx,0),Math.max(qy,0))+Math.min(Math.max(qx,qy),0)-radius;
              val = 1-cpuSmoothstep(-soft,soft,sd*2);
            } else if (shape === 'circle') {
              const rx = sx0 * rep - Math.floor(sx0 * rep) - 0.5;
              const ry = sy0 * rep - Math.floor(sy0 * rep) - 0.5;
              val = 1 - cpuSmoothstep(sz - soft, sz + soft, Math.hypot(rx, ry) * 2);
            } else if (shape === 'polygon') {
              const rx = (sx0 * rep - Math.floor(sx0 * rep) - 0.5) * 2;
              const ry = (sy0 * rep - Math.floor(sy0 * rep) - 0.5) * 2;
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
                const fx = sx0 * rep - Math.floor(sx0 * rep);
                const fy = sy0 * rep - Math.floor(sy0 * rep);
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
                const sy = sy0 * rows;
                const row = Math.floor(sy);
                const sx = sx0 * rep + (((row % 2) + 2) % 2) * 0.5;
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
              const fx = sx0 * rep - Math.floor(sx0 * rep);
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
            const rows = brickRows(params);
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
            const ratio = rows / c;
            const ex = Math.min(fx, 1 - fx) * 2 * ratio;
            const ey = Math.min(fy, 1 - fy) * 2;
            const edge = Math.min(ex, ey);
            const soft = Math.max(0.002, bevel);
            const brickMask = cpuSmoothstep(mortarSize, mortarSize + soft, edge);
            const rnd = cpuHash(colId, rowId, c, rows, seed)[0];
            const brickH = 1 + (0.35 + 0.65 * rnd - 1) * variation;
            r = g = b = params.output === 'id' ? rnd : clamp01(brickMask * brickH);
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
            const flipRand = numParam(params, 'flipRand', 0);
            const lumRand = numParam(params, 'lumRand', 0.2);
            const hueRand = numParam(params, 'hueRand', 0);
            const edgeSoft = numParam(params, 'edgeSoft', 0.08);
            const maskThresh = Math.max(0.001, numParam(params, 'maskThresh', 0.01));
            const maskScale = numParam(params, 'maskScale', 0);
            const blendMode = strParam(params, 'blendMode', 'max');
            const seed = Math.round(numParam(params, 'seed', 1));
            const pX = (u - Math.floor(u)) * tx;
            const pY = (v - Math.floor(v)) * ty;
            const baseY = Math.floor(pY);
            const rad = scale * (1 + scaleRand) + posRand > 1.35 ? 2 : 1;
            let accR = 0;
            let accG = 0;
            let accB = 0;
            let accA = 0;
            let bestH = -1, score = -1, data = 0;
            for (let j = -rad; j <= rad; j++) {
              const gy = baseY + j;
              const cy = ((gy % ty) + ty) % ty;
              const rowOff = cy % 2 === 1 ? offset : 0;
              const pRowX = pX - rowOff;
              const baseX = Math.floor(pRowX);
              for (let i = -rad; i <= rad; i++) {
                const gx = baseX + i;
                const cx = ((gx % tx) + tx) % tx;
                const rnd1 = cpuHash(cx, cy, tx, ty, seed);
                const rnd2 = cpuHash(cx, cy, tx, ty, seed + 137);
                const rnd3 = cpuHash(cx, cy, tx, ty, seed + 311);
                const rnd4 = cpuHash(cx, cy, tx, ty, seed + 521);
                const cX = gx + 0.5 + rowOff + (rnd1[0] - 0.5) * posRand;
                const cY = gy + 0.5 + (rnd1[1] - 0.5) * posRand;
                const cu = cX / tx - Math.floor(cX / tx);
                const cv = cY / ty - Math.floor(cY / ty);
                const maskVal = maskBuf ? sampleLum(maskBuf, size, cu, cv) : 1;
                if (maskVal <= maskThresh) continue;
                const dx = pX - cX;
                const dy = pY - cY;
                const mScale = maskBuf ? 1 + (maskVal - 1) * maskScale : 1;
                const tileScale = Math.max(0.05, scale * mScale * (1 + (rnd2[0] - 0.5) * 2 * scaleRand));
                const rot = (rnd2[1] - 0.5) * Math.PI * 2 * rotRand;
                const ca = Math.cos(rot);
                const sa = Math.sin(rot);
                let su = (dx * ca + dy * sa) / tileScale + 0.5;
                let sv = (-dx * sa + dy * ca) / tileScale + 0.5;
                if (rnd4[0] < flipRand * 0.5) su = 1 - su;
                if (rnd4[1] < flipRand * 0.5) sv = 1 - sv;
                if (su > 0 && su < 1 && sv > 0 && sv < 1) {
                  const edgeDist = Math.min(Math.min(su, 1 - su), Math.min(sv, 1 - sv));
                  const falloff = edgeSoft <= 0.001 ? 1 : cpuSmoothstep(0, edgeSoft, edgeDist);
                  const lumMul = Math.min(1, Math.max(0.05, 1 - rnd3[0] * lumRand));
                  const samp = sampleBuf(src, size, su, sv);
                  let sr = samp[0] * lumMul;
                  let sg = samp[1] * lumMul;
                  let sb = samp[2] * lumMul;
                  if (hueRand > 0.001) {
                    const sh = (rnd3[1] - 0.5) * Math.PI * 2 * hueRand;
                    const ch = Math.cos(sh);
                    const snh = Math.sin(sh);
                    const k = 0.57735;
                    const dotK = (sr + sg + sb) * k;
                    const nr = clamp01(sr * ch + (k * sb - k * sg) * snh + k * dotK * (1 - ch));
                    const ng = clamp01(sg * ch + (k * sr - k * sb) * snh + k * dotK * (1 - ch));
                    const nb = clamp01(sb * ch + (k * sg - k * sr) * snh + k * dotK * (1 - ch));
                    sr = nr;
                    sg = ng;
                    sb = nb;
                  }
                  const tileAlpha = falloff * maskVal * samp[3];
                  if (params.output) {
                    const h = (sr*0.299+sg*0.587+sb*0.114)*tileAlpha;
                    if (tileAlpha > (blendMode==='height' ? 0.005 : 0) && (blendMode==='alpha' || h>=score)) {
                      score = h;
                      data = params.output==='id' ? rnd1[0] : params.output==='edge' ? 2*edgeDist : params.output==='x' ? su : sv;
                    }
                    continue;
                  }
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
                  } else if (blendMode === 'height') {
                    const h = (sr * 0.299 + sg * 0.587 + sb * 0.114) * tileAlpha;
                    if (tileAlpha > 0.005 && h >= bestH) {
                      bestH = h;
                      accR = sr;
                      accG = sg;
                      accB = sb;
                      accA = tileAlpha;
                    }
                  } else {
                    if (sr * tileAlpha > accR) accR = sr * tileAlpha;
                    if (sg * tileAlpha > accG) accG = sg * tileAlpha;
                    if (sb * tileAlpha > accB) accB = sb * tileAlpha;
                    if (tileAlpha > accA) accA = tileAlpha;
                  }
                }
              }
            }
            if (params.output) {
              r = g = b = data;
            } else if (blendMode === 'alpha') {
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
            const warpAmt = numParam(params, 'warp', 0);
            const contrastAmt = numParam(params, 'contrast', 0.5);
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
              const nw = warpAmt > 0.001 ? (cpuPeriodicNoise(u0, v0, 6, 6, 41) - 0.5) * warpAmt : 0;
              const shifts = [
                [0, 0, 1],
                [0.5, 0, -1],
                [0, 0.5, -1],
                [0.5, 0.5, 1],
              ];
              const ws: number[] = [];
              const cs: [number, number, number, number][] = [];
              let wsum = 0;
              for (let k = 0; k < 4; k++) {
                const uk = u0 + shifts[k][0] - Math.floor(u0 + shifts[k][0]);
                const vk = v0 + shifts[k][1] - Math.floor(v0 + shifts[k][1]);
                const wk = clamp01(ew(uk) * ew(vk) + nw * shifts[k][2]);
                ws.push(wk);
                cs.push(sampleBuf(src, size, uk, vk));
                wsum += wk;
              }
              if (wsum > 1e-4) {
                const nw0 = ws[0] / wsum, nw1 = ws[1] / wsum, nw2 = ws[2] / wsum, nw3 = ws[3] / wsum;
                r = cs[0][0] * nw0 + cs[1][0] * nw1 + cs[2][0] * nw2 + cs[3][0] * nw3;
                g = cs[0][1] * nw0 + cs[1][1] * nw1 + cs[2][1] * nw2 + cs[3][1] * nw3;
                b = cs[0][2] * nw0 + cs[1][2] * nw1 + cs[2][2] * nw2 + cs[3][2] * nw3;
                alpha = cs[0][3] * nw0 + cs[1][3] * nw1 + cs[2][3] * nw2 + cs[3][3] * nw3;
                if (contrastAmt > 0.001) {
                  const mr = 0.25 * (cs[0][0] + cs[1][0] + cs[2][0] + cs[3][0]);
                  const mg = 0.25 * (cs[0][1] + cs[1][1] + cs[2][1] + cs[3][1]);
                  const mb = 0.25 * (cs[0][2] + cs[1][2] + cs[2][2] + cs[3][2]);
                  const denom = Math.max(0.35, Math.sqrt(nw0 * nw0 + nw1 * nw1 + nw2 * nw2 + nw3 * nw3));
                  r = clamp01(r + (mr + (r - mr) / denom - r) * contrastAmt);
                  g = clamp01(g + (mg + (g - mg) / denom - g) * contrastAmt);
                  b = clamp01(b + (mb + (b - mb) / denom - b) * contrastAmt);
                }
              } else {
                r = (cs[0][0] + cs[1][0] + cs[2][0] + cs[3][0]) * 0.25;
                g = (cs[0][1] + cs[1][1] + cs[2][1] + cs[3][1]) * 0.25;
                b = (cs[0][2] + cs[1][2] + cs[2][2] + cs[3][2]) * 0.25;
                alpha = (cs[0][3] + cs[1][3] + cs[2][3] + cs[3][3]) * 0.25;
              }
            }
          } else if (nt === 'hex_tile') {
            const src = getIn('in') || neutral;
            const sc = Math.max(1, Math.round(numParam(params, 'scale', 2)));
            const scaleRand = numParam(params, 'scaleRand', 0);
            const rotRand = numParam(params, 'rotRand', 0.5);
            const flipRand = numParam(params, 'flipRand', 0);
            const blendAmt = numParam(params, 'blend', 0.25);
            const contrastAmt = numParam(params, 'contrast', 0.65);
            const isNormalMap = strParam(params, 'normalMap', 'no') === 'yes';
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
            const sampleVert = (vx: number, vy: number, dx: number, dy: number): [number, number, number, number] => {
              const rnd = cpuHash(vx, vy, cols, rows, seed);
              const rnd2 = cpuHash(vx, vy, cols, rows, seed + 173);
              const rnd3 = cpuHash(vx, vy, cols, rows, seed + 317);
              const ang = (rnd2[0] - 0.5) * Math.PI * 2 * rotRand;
              const tScale = Math.max(0.25, sc * (1 + (rnd2[1] - 0.5) * 2 * scaleRand));
              const fxS = rnd3[0] < flipRand * 0.5 ? -1 : 1;
              const fyS = rnd3[1] < flipRand * 0.5 ? -1 : 1;
              const ca = Math.cos(ang);
              const sa = Math.sin(ang);
              const rdx = (dx * ca - dy * sa) * fxS;
              const rdy = (dx * sa + dy * ca) * fyS;
              const su = rnd[0] + rdx * tScale;
              const sv = rnd[1] + rdy * tScale;
              const s = sampleBuf(src, size, su - Math.floor(su), sv - Math.floor(sv));
              if (isNormalMap) {
                const nx = (s[0] * 2 - 1) * fxS;
                const ny = (s[1] * 2 - 1) * fyS;
                const cn = Math.cos(-ang);
                const sn = Math.sin(-ang);
                return [(nx * cn - ny * sn) * 0.5 + 0.5, (nx * sn + ny * cn) * 0.5 + 0.5, s[2], s[3]];
              }
              return s;
            };
            const c0 = sampleVert(id0x, id0y, d0x / cols, d0y / rows);
            const c1 = sampleVert(id1x, id1y, d1x / cols, d1y / rows);
            const c2 = sampleVert(id2x, id2y, d2x / cols, d2y / rows);
            const expPow = 1 / Math.max(0.05, blendAmt * 2);
            let bw0 = w0 <= 0 ? 0 : Math.pow(w0, expPow);
            let bw1 = w1 <= 0 ? 0 : Math.pow(w1, expPow);
            let bw2 = w2 <= 0 ? 0 : Math.pow(w2, expPow);
            const bsum = Math.max(bw0 + bw1 + bw2, 1e-4);
            bw0 /= bsum; bw1 /= bsum; bw2 /= bsum;
            r = c0[0] * bw0 + c1[0] * bw1 + c2[0] * bw2;
            g = c0[1] * bw0 + c1[1] * bw1 + c2[1] * bw2;
            b = c0[2] * bw0 + c1[2] * bw1 + c2[2] * bw2;
            alpha = c0[3] * bw0 + c1[3] * bw1 + c2[3] * bw2;
            if (contrastAmt > 0.001 && !isNormalMap) {
              const mr = (c0[0] + c1[0] + c2[0]) / 3;
              const mg = (c0[1] + c1[1] + c2[1]) / 3;
              const mb = (c0[2] + c1[2] + c2[2]) / 3;
              const denom = Math.max(0.35, Math.sqrt(bw0 * bw0 + bw1 * bw1 + bw2 * bw2));
              r = clamp01(r + (mr + (r - mr) / denom - r) * contrastAmt);
              g = clamp01(g + (mg + (g - mg) / denom - g) * contrastAmt);
              b = clamp01(b + (mb + (b - mb) / denom - b) * contrastAmt);
            }
            if (isNormalMap) {
              const nx = r * 2 - 1;
              const ny = g * 2 - 1;
              const nz = b * 2 - 1;
              const len = Math.max(1e-4, Math.hypot(nx, ny, nz));
              r = (nx / len) * 0.5 + 0.5;
              g = (ny / len) * 0.5 + 0.5;
              b = (nz / len) * 0.5 + 0.5;
            }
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
          } else if (nt === 'leaf_blade') {
            const kind = strParam(params, 'kind', 'leaf');
            const len = Math.max(0.01, numParam(params, 'length', 0.8));
            const width = numParam(params, 'width', 0.36);
            const taper = numParam(params, 'taper', 0.65);
            const curve = numParam(params, 'curve', 0.08);
            const serration = numParam(params, 'serration', 0.06);
            const veinsAmt = numParam(params, 'veins', 0.5);
            const stem = numParam(params, 'stem', 0.12);
            const cA = parseHexRGB(params.colorA ?? '#2e591d');
            const cB = parseHexRGB(params.colorB ?? '#70a83b');
            const pxCentered = u - 0.5;
            const pyCentered = v - 0.5;
            const tNorm = (pyCentered + len * 0.5) / len;
            const cx = curve * tNorm * tNorm;
            const dx = Math.abs(pxCentered - cx);
            const tn = clamp01(tNorm);
            let profile = 0;
            if (kind === 'blade') {
              const inv = 1 - tn;
              const tipP = inv <= 0.0001 ? 0 : Math.pow(inv, taper);
              profile = tipP * Math.sqrt(clamp01(tn * 6));
            } else if (kind === 'fern') {
              profile = Math.abs(Math.sin(tn * 22)) * (1 - 0.55 * tn);
            } else {
              const s = Math.sin(tn * Math.PI);
              const baseP = s <= 0.0001 ? 0 : Math.pow(s, taper);
              profile = baseP * (1 - serration * Math.abs(Math.sin(tn * 24)));
            }
            const halfW = width * 0.5 * profile;
            const aa = 0.0075;
            const yDist = tNorm * len;
            const yMask = cpuSmoothstep(-0.012, 0.004, yDist) * (1 - cpuSmoothstep(len - 0.004, len + 0.012, yDist));
            const laminaAlpha = halfW > 0.0005 ? (1 - cpuSmoothstep(halfW - aa, halfW + aa, dx)) * yMask : 0;
            const stemW = Math.min(0.016, Math.max(0.004, width * 0.055));
            const stemTop = kind === 'fern' ? len * 0.96 : len * 0.06;
            const stemWLocal = kind === 'fern' ? stemW * (1 - 0.7 * tn) : stemW;
            let stemAlpha = 0;
            if (stem > 0.001 || kind === 'fern') {
              const stemBot = -stem * len;
              const sY = cpuSmoothstep(stemBot - aa, stemBot + aa, yDist) * (1 - cpuSmoothstep(stemTop - aa, stemTop + aa, yDist));
              stemAlpha = (1 - cpuSmoothstep(stemWLocal - aa, stemWLocal + aa, dx)) * sY;
            }
            alpha = clamp01(Math.max(laminaAlpha, stemAlpha));
            if (alpha <= 0.0001) {
              r = g = b = alpha = 0;
            } else {
              const normDx = halfW > 0.001 ? clamp01(dx / halfW) : 0;
              const gradT = clamp01(tn * 0.75 + normDx * 0.25);
              let cr = cA[0] + (cB[0] - cA[0]) * gradT;
              let cg = cA[1] + (cB[1] - cA[1]) * gradT;
              let cb = cA[2] + (cB[2] - cA[2]) * gradT;
              const midrib = (1 - cpuSmoothstep(0.002, 0.012, dx)) * (1 - cpuSmoothstep(0.84, 1, tn)) * yMask;
              const veinCoord = tn * 14 - (dx / Math.max(0.04, width * 0.5)) * 2.2;
              const veinWave = Math.abs(Math.sin(veinCoord * Math.PI));
              const latVein = (1 - cpuSmoothstep(0, 0.14, veinWave)) * cpuSmoothstep(0.004, 0.025, dx) * (1 - cpuSmoothstep(0.65, 1, normDx)) * yMask;
              const veinAmt = clamp01(Math.max(midrib * 0.9, latVein * 0.7) * veinsAmt);
              const vr = cA[0] * 0.68 + (cB[0] * 1.15 - cA[0] * 0.68) * (midrib * 0.45);
              const vg = cA[1] * 0.68 + (cB[1] * 1.15 - cA[1] * 0.68) * (midrib * 0.45);
              const vb = cA[2] * 0.68 + (cB[2] * 1.15 - cA[2] * 0.68) * (midrib * 0.45);
              const mixV = veinAmt * 0.7;
              cr += (vr - cr) * mixV;
              cg += (vg - cg) * mixV;
              cb += (vb - cb) * mixV;
              if (stemAlpha > laminaAlpha && tNorm < 0.02) {
                const stMix = clamp01(laminaAlpha / Math.max(0.001, alpha));
                cr = cA[0] * 0.85 + (cr - cA[0] * 0.85) * stMix;
                cg = cA[1] * 0.85 + (cg - cA[1] * 0.85) * stMix;
                cb = cA[2] * 0.85 + (cb - cA[2] * 0.85) * stMix;
              }
              r = clamp01(cr);
              g = clamp01(cg);
              b = clamp01(cb);
            }
          } else if (nt === 'veins') {
            const baseP = Math.max(2, Math.round(numParam(params, 'scale', 5)));
            const jitter = numParam(params, 'jitter', 0.85);
            const thickness = numParam(params, 'thickness', 0.06);
            const warp = numParam(params, 'warp', 0.12);
            const branches = Math.round(numParam(params, 'branches', 2));
            const seed = Math.round(numParam(params, 'seed', 1));
            const wx = cpuPeriodicNoise(u, v, baseP, baseP, seed + 17) - 0.5;
            const wy = cpuPeriodicNoise(u, v, baseP, baseP, seed + 53) - 0.5;
            const wu = u + wx * warp - Math.floor(u + wx * warp);
            const wv = v + wy * warp - Math.floor(v + wy * warp);
            let acc = 0;
            let amp = 1;
            let p = baseP;
            for (let o = 0; o < branches; o++) {
              const xu = wu * p;
              const yv = wv * p;
              const nx = Math.floor(xu);
              const ny = Math.floor(yv);
              const fx = xu - nx;
              const fy = yv - ny;
              let md1 = 8;
              let mrx = 0;
              let mry = 0;
              let bestGx = 0;
              let bestGy = 0;
              for (let j = -2; j <= 2; j++) {
                for (let i = -2; i <= 2; i++) {
                  const rnd = cpuHash(nx + i, ny + j, p, p, seed + o * 97);
                  const rx = i - fx + 0.5 + (rnd[0] - 0.5) * jitter;
                  const ry = j - fy + 0.5 + (rnd[1] - 0.5) * jitter;
                  const d = rx * rx + ry * ry;
                  if (d < md1) {
                    md1 = d;
                    mrx = rx;
                    mry = ry;
                    bestGx = i;
                    bestGy = j;
                  }
                }
              }
              let md = 8;
              for (let j = -2; j <= 2; j++) {
                for (let i = -2; i <= 2; i++) {
                  const gx = bestGx + i;
                  const gy = bestGy + j;
                  const rnd = cpuHash(nx + gx, ny + gy, p, p, seed + o * 97);
                  const rx = gx - fx + 0.5 + (rnd[0] - 0.5) * jitter;
                  const ry = gy - fy + 0.5 + (rnd[1] - 0.5) * jitter;
                  const dx = rx - mrx;
                  const dy = ry - mry;
                  const d2 = dx * dx + dy * dy;
                  if (d2 > 1e-5) {
                    const dist = (0.5 * ((mrx + rx) * dx + (mry + ry) * dy)) / Math.sqrt(d2);
                    if (dist < md) md = dist;
                  }
                }
              }
              const ed = Math.max(0, md);
              const thick = Math.max(0.002, thickness * (1 + o * 0.35));
              const ridge = 1 - cpuSmoothstep(0, thick, ed);
              acc = Math.max(acc, ridge * amp);
              amp *= 0.65;
              p = Math.min(64, p * 2);
            }
            r = g = b = clamp01(acc);
          } else if (nt === 'splatter') {
            const shape = strParam(params, 'shape', 'leaf');
            const count = numParam(params, 'count', 18);
            const sz = numParam(params, 'size', 0.16);
            const sizeRand = numParam(params, 'sizeRand', 0.35);
            const rotRand = numParam(params, 'rotRand', 1);
            const opacity = numParam(params, 'opacity', 0.9);
            const idOut = strParam(params, 'output', 'image') === 'id';
            const alphaOut = idOut || strParam(params, 'alphaOut', 'yes') !== 'no';
            const seed = Math.round(numParam(params, 'seed', 1));
            const stampBufs = ['stamp', 'stamp2', 'stamp3', 'stamp4']
              .map((pid) => getIn(pid))
              .filter((b): b is Float32Array => !!b);
            const stampBuf = stampBufs.length ? stampBufs[0] : null;
            const stampLuma = strParam(params, 'stampMask', 'alpha') === 'luma';
            const gN = Math.max(2, Math.ceil(Math.sqrt(count)));
            const keepProb = clamp01(count / (gN * gN));
            const pX = (u - Math.floor(u)) * gN;
            const pY = (v - Math.floor(v)) * gN;
            const baseX = Math.floor(pX);
            const baseY = Math.floor(pY);
            let accR = 0;
            let accG = 0;
            let accB = 0;
            let accA = 0;
            let hAcc = 0;
            for (let j = -2; j <= 2; j++) {
              for (let i = -2; i <= 2; i++) {
                const cx = baseX + i;
                const cy = baseY + j;
                const rnd1 = cpuHash(cx, cy, gN, gN, seed);
                const rnd2 = cpuHash(cx, cy, gN, gN, seed + 137);
                const rnd3 = cpuHash(cx, cy, gN, gN, seed + 271);
                if (rnd3[0] > keepProb) continue;
                const centerX = cx + 0.15 + rnd1[0] * 0.7;
                const centerY = cy + 0.15 + rnd1[1] * 0.7;
                const dx = pX - centerX;
                const dy = pY - centerY;
                const rad = Math.max(0.02, sz * 0.5 * gN * (1 + (rnd2[0] - 0.5) * 2 * sizeRand));
                if (dx * dx + dy * dy > rad * rad * (stampBuf ? 2.1 : 1.4)) continue;
                const ang = (rnd2[1] - 0.5) * Math.PI * 2 * rotRand;
                const ca = Math.cos(ang);
                const sa = Math.sin(ang);
                const lpx = (dx * ca + dy * sa) / rad;
                const lpy = (-dx * sa + dy * ca) / rad;
                let sd = 0;
                let mask: number;
                let cr = 0;
                let cg = 0;
                let cb = 0;
                let lum = 0.5 + 0.5 * rnd3[1];
                if (stampBuf) {
                  const su = lpx * 0.5 + 0.5;
                  const sv = lpy * 0.5 + 0.5;
                  if (su < 0 || su > 1 || sv < 0 || sv > 1) continue;
                  const pick = Math.min(stampBufs.length - 1, Math.floor((((rnd2[0] * 5.77 + rnd1[1] * 3.31) % 1) + 1) % 1 * stampBufs.length));
                  const sp = sampleBuf(stampBufs[pick], size, su, sv);
                  const sl = 0.299 * sp[0] + 0.587 * sp[1] + 0.114 * sp[2];
                  mask = stampLuma ? sl : sp[3];
                  const k = 0.7 + 0.3 * rnd3[1];
                  cr = (alphaOut ? sp[0] : sl) * k;
                  cg = (alphaOut ? sp[1] : sl) * k;
                  cb = (alphaOut ? sp[2] : sl) * k;
                  lum = cr;
                } else if (shape === 'circle') {
                  sd = Math.hypot(lpx, lpy) - 1;
                } else if (shape === 'needle') {
                  sd = (Math.hypot(lpx / 0.26, lpy) - 1) * 0.26;
                } else if (shape === 'diamond') {
                  sd = (Math.abs(lpx) / 0.62 + Math.abs(lpy) - 1) * 0.52;
                } else {
                  const a = 0.5;
                  const vr = (a * a + 1) / (2 * a);
                  const vd = vr - a;
                  sd = Math.hypot(Math.abs(lpx) + vd, lpy) - vr;
                }
                if (!stampBuf) {
                  const aa = Math.min(0.08, Math.max(0.005, 0.03 / Math.max(0.05, rad)));
                  mask = 1 - cpuSmoothstep(-aa, aa, sd);
                  cr = cg = cb = lum;
                }
                if (idOut) cr = cg = cb = (rnd1[0] * 13.37 + rnd2[0] * 7.1 + 0.05) % 1;
                if (mask <= 0.001) continue;
                const saAlpha = mask * opacity;
                if (alphaOut) {
                  accR = cr * saAlpha + accR * (1 - saAlpha);
                  accG = cg * saAlpha + accG * (1 - saAlpha);
                  accB = cb * saAlpha + accB * (1 - saAlpha);
                  accA = saAlpha + accA * (1 - saAlpha);
                } else {
                  if (lum * saAlpha > hAcc) hAcc = lum * saAlpha;
                }
              }
            }
            if (alphaOut) {
              if (accA > 1e-4) {
                r = clamp01(accR / accA);
                g = clamp01(accG / accA);
                b = clamp01(accB / accA);
              } else {
                r = g = b = 0;
              }
              alpha = clamp01(accA);
            } else {
              r = g = b = clamp01(hAcc);
              alpha = 1;
            }
          } else if (nt === 'cellular_fbm') {
            const mode = strParam(params, 'mode', 'worley_fbm');
            const baseP = Math.max(1, Math.round(numParam(params, 'scale', 4)));
            const octs = Math.round(numParam(params, 'octaves', 4));
            const gain = numParam(params, 'gain', 0.5);
            const curlAmt = numParam(params, 'curlAmt', 0.8);
            const seed = Math.round(numParam(params, 'seed', 1));
            let su = u;
            let sv = v;
            if (mode === 'curl' && curlAmt > 0.001) {
              const eps = 0.004;
              const pL = cpuPeriodicNoise(u - eps, v, baseP, baseP, seed + 19);
              const pR = cpuPeriodicNoise(u + eps, v, baseP, baseP, seed + 19);
              const pD = cpuPeriodicNoise(u, v - eps, baseP, baseP, seed + 19);
              const pU = cpuPeriodicNoise(u, v + eps, baseP, baseP, seed + 19);
              const cu = ((pU - pD) / (2 * eps)) / baseP;
              const cv = (-(pR - pL) / (2 * eps)) / baseP;
              su = u + cu * curlAmt * 0.12 - Math.floor(u + cu * curlAmt * 0.12);
              sv = v + cv * curlAmt * 0.12 - Math.floor(v + cv * curlAmt * 0.12);
            }
            let sum = 0;
            let amp = 1;
            let norm = 0;
            let p = baseP;
            for (let o = 0; o < octs; o++) {
              const nyq = o === 0 ? 1 : clamp01(1 - (p / (size * 0.5) - 0.5) * 2);
              if (o > 0 && nyq <= 0) break;
              let n = 0;
              if (mode === 'worley_fbm') {
                const xu = (su - Math.floor(su)) * p;
                const yv = (sv - Math.floor(sv)) * p;
                const nx = Math.floor(xu);
                const ny = Math.floor(yv);
                const fx = xu - nx;
                const fy = yv - ny;
                let md1 = 8;
                for (let j = -1; j <= 1; j++) {
                  for (let i = -1; i <= 1; i++) {
                    const rnd = cpuHash(nx + i, ny + j, p, p, seed + o * 97);
                    const rx = i - fx + 0.1 + 0.8 * rnd[0];
                    const ry = j - fy + 0.1 + 0.8 * rnd[1];
                    const d = rx * rx + ry * ry;
                    if (d < md1) md1 = d;
                  }
                }
                n = 1 - clamp01(Math.sqrt(md1));
              } else if (mode === 'billow') {
                n = Math.abs(cpuPeriodicNoise(su, sv, p, p, seed + o * 97) * 2 - 1);
              } else {
                n = cpuPeriodicNoise(su, sv, p, p, seed + o * 97);
              }
              const w = amp * nyq;
              sum += n * w;
              norm += w;
              amp *= gain;
              p = Math.min(1024, p * 2);
            }
            r = g = b = clamp01(sum / Math.max(norm, 1e-4));
          } else if (nt === 'sprite_frame') {
            const src = getIn('in') || neutral;
            const margin = numParam(params, 'margin', 0.1);
            const sc = Math.max(0.05, numParam(params, 'scale', 1));
            const ox = numParam(params, 'offsetX', 0);
            const oy = numParam(params, 'offsetY', 0);
            const bgOpaque = strParam(params, 'bgAlpha', 'transparent') === 'opaque';
            const inner = Math.max(0.001, 1 - 2 * margin);
            const fu = (u - margin) / inner;
            const fv = (v - margin) / inner;
            const su = (fu - 0.5 - ox) / sc + 0.5;
            const sv = (fv - 0.5 - oy) / sc + 0.5;
            if (fu < 0 || fu > 1 || fv < 0 || fv > 1 || su < 0 || su > 1 || sv < 0 || sv > 1) {
              r = g = b = 0;
              alpha = bgOpaque ? 1 : 0;
            } else {
              const halfTexel = 0.5 / size;
              const cu = Math.min(1 - halfTexel, Math.max(halfTexel, su));
              const cv = Math.min(1 - halfTexel, Math.max(halfTexel, sv));
              const s = sampleBuf(src, size, cu, cv);
              r = s[0];
              g = s[1];
              b = s[2];
              alpha = s[3];
            }
          } else if (nt === 'height_blend') {
            const aBuf = getIn('a');
            const bBuf = getIn('b');
            const hABuf = getIn('hA');
            const hBBuf = getIn('hB');
            if (!aBuf && !bBuf) {
              r = g = b = 0.5;
              alpha = 1;
            } else if (aBuf && !bBuf) {
              r = aBuf[idx];
              g = aBuf[idx + 1];
              b = aBuf[idx + 2];
              alpha = aBuf[idx + 3];
            } else if (!aBuf && bBuf) {
              r = bBuf[idx];
              g = bBuf[idx + 1];
              b = bBuf[idx + 2];
              alpha = bBuf[idx + 3];
            } else if (aBuf && bBuf) {
              const ha = hABuf
                ? hABuf[idx] * 0.299 + hABuf[idx + 1] * 0.587 + hABuf[idx + 2] * 0.114
                : aBuf[idx] * 0.299 + aBuf[idx + 1] * 0.587 + aBuf[idx + 2] * 0.114;
              const hb = hBBuf
                ? hBBuf[idx] * 0.299 + hBBuf[idx + 1] * 0.587 + hBBuf[idx + 2] * 0.114
                : bBuf[idx] * 0.299 + bBuf[idx + 1] * 0.587 + bBuf[idx + 2] * 0.114;
              const diff = hb + numParam(params, 'offset', 0) - ha;
              const c = Math.max(0.001, numParam(params, 'contrast', 0.12));
              const aa = aBuf[idx + 3];
              const ba = bBuf[idx + 3];
              const w = cpuSmoothstep(-c, c, diff) * ba;
              alpha = clamp01(aa + (Math.max(aa, ba) - aa) * w);
              if (aa < 0.001 && ba > 0.001) {
                r = bBuf[idx];
                g = bBuf[idx + 1];
                b = bBuf[idx + 2];
              } else {
                r = aBuf[idx] + (bBuf[idx] - aBuf[idx]) * w;
                g = aBuf[idx + 1] + (bBuf[idx + 1] - aBuf[idx + 1]) * w;
                b = aBuf[idx + 2] + (bBuf[idx + 2] - aBuf[idx + 2]) * w;
              }
            }
          } else if (nt === 'rgba_pack') {
            const bufR = getIn('r');
            const bufG = getIn('g');
            const bufB = getIn('b');
            const bufA = getIn('a');
            const mode = strParam(params, 'mode', 'rgb_alpha');
            if (mode === 'channels') {
              r = bufR ? bufR[idx] * 0.299 + bufR[idx + 1] * 0.587 + bufR[idx + 2] * 0.114 : 0;
              g = bufG ? bufG[idx] * 0.299 + bufG[idx + 1] * 0.587 + bufG[idx + 2] * 0.114 : 0;
              b = bufB ? bufB[idx] * 0.299 + bufB[idx + 1] * 0.587 + bufB[idx + 2] * 0.114 : 0;
              alpha = bufA ? bufA[idx] * 0.299 + bufA[idx + 1] * 0.587 + bufA[idx + 2] * 0.114 : 1;
            } else {
              r = bufR ? bufR[idx] : 0.5;
              g = bufR ? bufR[idx + 1] : 0.5;
              b = bufR ? bufR[idx + 2] : 0.5;
              alpha = bufA
                ? bufA[idx] * 0.299 + bufA[idx + 1] * 0.587 + bufA[idx + 2] * 0.114
                : bufR
                ? bufR[idx + 3]
                : 1;
            }
          } else if (nt === 'rgba_split') {
            const src = getIn('in') || neutral;
            const ch = strParam(params, 'channel', 'a');
            if (ch === 'rgb') {
              r = src[idx];
              g = src[idx + 1];
              b = src[idx + 2];
              alpha = 1;
            } else {
              let vOut = src[idx + 3];
              if (ch === 'r') vOut = src[idx];
              else if (ch === 'g') vOut = src[idx + 1];
              else if (ch === 'b') vOut = src[idx + 2];
              else if (ch === 'luma') vOut = src[idx] * 0.299 + src[idx + 1] * 0.587 + src[idx + 2] * 0.114;
              r = g = b = vOut;
              alpha = 1;
            }
          } else if (nt === 'slope_blur') {
            const src = getIn('in') || neutral;
            const slopeBuf = getIn('slope') || src;
            const intensity = numParam(params, 'intensity', 0.06);
            const samples = Math.min(16, Math.max(2, Math.round(numParam(params, 'samples', 8))));
            const mode = strParam(params, 'mode', 'blur');
            const eps = 1 / size;
            const hL = sampleLum(slopeBuf, size, u - eps, v);
            const hR = sampleLum(slopeBuf, size, u + eps, v);
            const hD = sampleLum(slopeBuf, size, u, v - eps);
            const hU = sampleLum(slopeBuf, size, u, v + eps);
            const scale = intensity * 8 * (size / 256);
            const stepU = (hR - hL) * scale;
            const stepV = (hU - hD) * scale;
            const denom = Math.max(1, samples - 1);
            if (mode === 'blur') {
              let ar = 0;
              let ag = 0;
              let ab = 0;
              let aa = 0;
              for (let i = 0; i < samples; i++) {
                const t = (i / denom) * 2 - 1;
                const s = sampleBuf(src, size, u + stepU * t, v + stepV * t);
                ar += s[0];
                ag += s[1];
                ab += s[2];
                aa += s[3];
              }
              r = ar / samples;
              g = ag / samples;
              b = ab / samples;
              alpha = aa / samples;
            } else {
              let bestLum = mode === 'min' ? 1e9 : -1e9;
              let br = 0;
              let bg = 0;
              let bb = 0;
              let ba = 1;
              for (let i = 0; i < samples; i++) {
                const t = (i / denom) * 2 - 1;
                const s = sampleBuf(src, size, u + stepU * t, v + stepV * t);
                const lum = s[0] * 0.299 + s[1] * 0.587 + s[2] * 0.114;
                if ((mode === 'min' && lum < bestLum) || (mode === 'max' && lum > bestLum)) {
                  bestLum = lum;
                  br = s[0];
                  bg = s[1];
                  bb = s[2];
                  ba = s[3];
                }
              }
              r = br;
              g = bg;
              b = bb;
              alpha = ba;
            }
          } else if (nt === 'dir_blur') {
            const src = getIn('in') || neutral;
            const rad = (numParam(params, 'angle', 0) * Math.PI) / 180;
            const dx = Math.cos(rad);
            const dy = Math.sin(rad);
            const len = numParam(params, 'length', 0.06);
            const samples = Math.min(16, Math.max(2, Math.round(numParam(params, 'samples', 10))));
            const denom = Math.max(1, samples - 1);
            let ar = 0;
            let ag = 0;
            let ab = 0;
            let aa = 0;
            let wsum = 0;
            for (let i = 0; i < samples; i++) {
              const t = (i / denom) * 2 - 1;
              const w = 1 - Math.abs(t) * 0.6;
              const s = sampleBuf(src, size, u + dx * t * len, v + dy * t * len);
              ar += s[0] * w;
              ag += s[1] * w;
              ab += s[2] * w;
              aa += s[3] * w;
              wsum += w;
            }
            const invW = 1 / Math.max(wsum, 1e-4);
            r = ar * invW;
            g = ag * invW;
            b = ab * invW;
            alpha = aa * invW;
          } else if (nt === 'color_ramp') {
            const src = getIn('in') || neutral;
            const srcStr = params.source;
            const v = clamp01(
              srcStr === 'r' ? src[idx] : srcStr === 'alpha' ? src[idx + 3] : src[idx] * 0.299 + src[idx + 1] * 0.587 + src[idx + 2] * 0.114
            );
            const lut = rampLut!;
            const t = v * (LUT_N - 1);
            const i0 = Math.min(LUT_N - 2, Math.floor(t));
            const f = t - i0;
            r = lut[i0 * 4] + (lut[i0 * 4 + 4] - lut[i0 * 4]) * f;
            g = lut[i0 * 4 + 1] + (lut[i0 * 4 + 5] - lut[i0 * 4 + 1]) * f;
            b = lut[i0 * 4 + 2] + (lut[i0 * 4 + 6] - lut[i0 * 4 + 2]) * f;
            const ra = lut[i0 * 4 + 3] + (lut[i0 * 4 + 7] - lut[i0 * 4 + 3]) * f;
            const aMode = strParam(params, 'alphaMode', 'multiply');
            alpha = clamp01(aMode === 'replace' ? ra : aMode === 'keep' ? src[idx + 3] : src[idx + 3] * ra);
          } else if (nt === 'hsl') {
            const src = getIn('in') || neutral;
            const cr = clamp01(src[idx]);
            const cg = clamp01(src[idx + 1]);
            const cb = clamp01(src[idx + 2]);
            const maxC = Math.max(cr, cg, cb);
            const minC = Math.min(cr, cg, cb);
            let l = 0.5 * (maxC + minC);
            const d = maxC - minC;
            let h = 0;
            let s = 0;
            if (d >= 1e-5) {
              s = l > 0.5 ? d / Math.max(1e-5, 2 - maxC - minC) : d / Math.max(1e-5, maxC + minC);
              if (maxC === cr) h = (cg - cb) / d + (cg < cb ? 6 : 0);
              else if (maxC === cg) h = (cb - cr) / d + 2;
              else h = (cr - cg) / d + 4;
              h /= 6;
            }
            h = h + numParam(params, 'hue', 0) / 360;
            h = h - Math.floor(h);
            s = clamp01(s * numParam(params, 'saturation', 1));
            l = clamp01(l + numParam(params, 'lightness', 0));
            let rr = l;
            let gg = l;
            let bb = l;
            if (s > 1e-5) {
              const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
              const p = 2 * l - q;
              const hue2rgb = (tIn: number) => {
                const tt = tIn - Math.floor(tIn);
                if (tt < 1 / 6) return p + (q - p) * 6 * tt;
                if (tt < 0.5) return q;
                if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
                return p;
              };
              rr = hue2rgb(h + 1 / 3);
              gg = hue2rgb(h);
              bb = hue2rgb(h - 1 / 3);
            }
            const contrast = numParam(params, 'contrast', 1);
            r = clamp01((rr - 0.5) * contrast + 0.5);
            g = clamp01((gg - 0.5) * contrast + 0.5);
            b = clamp01((bb - 0.5) * contrast + 0.5);
            alpha = src[idx + 3];
          } else if (nt === 'alpha_cutout') {
            const src = getIn('in') || neutral;
            const mode = strParam(params, 'mode', 'key');
            let kc = parseHexRGB(params.keyColor ?? '#000000');
            if (mode === 'auto_key') {
              const cLo = Math.max(0, Math.min(size - 1, Math.floor(0.01 * size)));
              const cHi = Math.max(0, Math.min(size - 1, Math.floor(0.99 * size)));
              const k00 = (cLo * size + cLo) * 4;
              const k10 = (cLo * size + cHi) * 4;
              const k01 = (cHi * size + cLo) * 4;
              const k11 = (cHi * size + cHi) * 4;
              kc = [
                0.25 * (src[k00] + src[k10] + src[k01] + src[k11]),
                0.25 * (src[k00 + 1] + src[k10 + 1] + src[k01 + 1] + src[k11 + 1]),
                0.25 * (src[k00 + 2] + src[k10 + 2] + src[k01 + 2] + src[k11 + 2]),
              ];
            }
            const threshold = numParam(params, 'threshold', 0.14);
            const softness = numParam(params, 'softness', 0.06);
            const er = Math.min(4, Math.max(-4, Math.round(numParam(params, 'erode', 0))));
            const invert = strParam(params, 'invert', 'no') === 'yes';
            const bleed = strParam(params, 'bleed', 'yes') !== 'no';
            const evalMaskAt = (x: number, y: number) => {
              const wx = ((x % size) + size) % size;
              const wy = ((y % size) + size) % size;
              const k = (wy * size + wx) * 4;
              if (mode === 'alpha') return src[k + 3];
              if (mode === 'luma') return src[k] * 0.299 + src[k + 1] * 0.587 + src[k + 2] * 0.114;
              const dr = src[k] - kc[0];
              const dg = src[k + 1] - kc[1];
              const db = src[k + 2] - kc[2];
              return Math.hypot(dr, dg, db) / 1.7320508;
            };
            let mask = evalMaskAt(px, py);
            if (er > 0) {
              for (const o of radialOffsets(er)) {
                const m = evalMaskAt(px + o.dx, py + o.dy);
                if (m < mask) mask = m;
              }
            } else if (er < 0) {
              for (const o of radialOffsets(-er)) {
                const m = evalMaskAt(px + o.dx, py + o.dy);
                if (m > mask) mask = m;
              }
            }
            let outA = cpuSmoothstep(threshold, threshold + Math.max(0.001, softness), mask);
            if (invert) outA = 1 - outA;
            r = src[idx];
            g = src[idx + 1];
            b = src[idx + 2];
            if (bleed && outA < 0.1) {
              for (const o of radialOffsets(4)) {
                if (o.dx === 0 && o.dy === 0) continue;
                const sm = evalMaskAt(px + o.dx, py + o.dy);
                if (invert ? sm <= threshold : sm > threshold) {
                  const wx = (((px + o.dx) % size) + size) % size;
                  const wy = (((py + o.dy) % size) + size) % size;
                  const k = (wy * size + wx) * 4;
                  r = src[k];
                  g = src[k + 1];
                  b = src[k + 2];
                  break;
                }
              }
            }
            alpha = outA;
          } else if (nt === 'exposure') {
            const src = getIn('in') || neutral;
            const mul = Math.pow(2, numParam(params, 'exposure', 0));
            const invG = 1 / Math.max(0.05, numParam(params, 'gamma', 1));
            const offset = numParam(params, 'offset', 0);
            const desat = clamp01(numParam(params, 'desaturate', 0));
            let er = clamp01(src[idx] * mul + offset);
            let eg = clamp01(src[idx + 1] * mul + offset);
            let eb = clamp01(src[idx + 2] * mul + offset);
            er = er <= 0 ? 0 : Math.pow(er, invG);
            eg = eg <= 0 ? 0 : Math.pow(eg, invG);
            eb = eb <= 0 ? 0 : Math.pow(eb, invG);
            const luma = er * 0.299 + eg * 0.587 + eb * 0.114;
            r = er + (luma - er) * desat;
            g = eg + (luma - eg) * desat;
            b = eb + (luma - eb) * desat;
            alpha = src[idx + 3];
          } else if (nt === 'premultiply') {
            const src = getIn('in') || neutral;
            const mode = strParam(params, 'mode', 'unpremultiply');
            const alphaFloor = numParam(params, 'alphaFloor', 0.01);
            const sa = src[idx + 3];
            if (mode === 'premultiply') {
              r = src[idx] * sa;
              g = src[idx + 1] * sa;
              b = src[idx + 2] * sa;
            } else if (sa > alphaFloor) {
              r = clamp01(src[idx] / sa);
              g = clamp01(src[idx + 1] / sa);
              b = clamp01(src[idx + 2] / sa);
            } else {
              r = src[idx];
              g = src[idx + 1];
              b = src[idx + 2];
            }
            alpha = sa;
          } else if (nt === 'edge_bleed') {
            const src = getIn('in') || neutral;
            const rad = Math.min(16, Math.max(1, Math.round(numParam(params, 'radius', 6))));
            const threshold = numParam(params, 'threshold', 0.1);
            const sa = src[idx + 3];
            r = src[idx];
            g = src[idx + 1];
            b = src[idx + 2];
            alpha = sa;
            if (sa < threshold) {
              for (const o of radialOffsets(rad)) {
                if (o.dx === 0 && o.dy === 0) continue;
                const wx = (((px + o.dx) % size) + size) % size;
                const wy = (((py + o.dy) % size) + size) % size;
                const k = (wy * size + wx) * 4;
                if (src[k + 3] >= threshold) {
                  r = src[k];
                  g = src[k + 1];
                  b = src[k + 2];
                  break;
                }
              }
            }
          } else if (nt === 'clone_stamp') {
            const outCh = strParam(params, 'output', 'out');
            const isMask = outCh === 'mask';
            const inPort = outCh === 'out' || isMask ? 'in' : outCh;
            const src = getIn(inPort) || neutral;
            if (isMask) {
              r = g = b = 0;
              alpha = 1;
            } else {
              r = src[idx];
              g = src[idx + 1];
              b = src[idx + 2];
              alpha = src[idx + 3];
            }
          } else if (EXTRA_NODES[nt]?.fs) {
            // New (GPU-only) nodes: the CPU fallback passes the first connected input through.
            const first = (EXTRA_NODES[nt]!.samplers || []).map(([, port]) => getIn(port)).find(Boolean);
            const src = first || neutral;
            r = src[idx];
            g = src[idx + 1];
            b = src[idx + 2];
            alpha = src[idx + 3];
          }

          out[idx] = clamp01(r);
          out[idx + 1] = clamp01(g);
          out[idx + 2] = clamp01(b);
          out[idx + 3] = clamp01(alpha);
        }
      }
    }

    buffers.set(node.id, out);
    if ((includeThumbs && !skipThumb(node.id)) || (targetNodeId && node.id === targetNodeId)) {
      let nodeCanvas: HTMLCanvasElement;
      if (size > thumbSize && node.id !== targetNodeId) {
        const small = new Float32Array(thumbSize * thumbSize * 4);
        for (let y = 0; y < thumbSize; y++) for (let x = 0; x < thumbSize; x++) {
          const i = (Math.floor((y + 0.5) * size / thumbSize) * size + Math.floor((x + 0.5) * size / thumbSize)) * 4;
          for (let c = 0; c < 4; c++) small[(y * thumbSize + x) * 4 + c] = out[i + c];
        }
        nodeCanvas = bufToCanvas(small, thumbSize);
      } else nodeCanvas = bufToCanvas(out, size);
      nodeCanvases[node.id] = nodeCanvas;
      const dataUrl = nodeCanvas.toDataURL('image/png');
      nodeDataUrls[node.id] = dataUrl;
      if (includeThumbs) nodeThumbs[node.id] = dataUrl;
    }
    consumed(node, release);
  }

  const outIn = outputNode ? incoming.get(outputNode.id) : undefined;
  const outParams = outputNode?.data?.params || {};
  const defRough = Math.round(clamp01(numParam(outParams, 'roughnessDefault', 0.75)) * 255);
  const defAo = Math.round(clamp01(numParam(outParams, 'aoDefault', 1.0)) * 255);

  const channelRaw = {} as Record<TextureOutputChannel, Uint8ClampedArray>;
  const height16 = wantHeight16 ? new Uint16Array(size * size).fill(32768) : undefined;
  const heightBuffer = buffers.get(outIn?.get('height'));
  if (height16 && heightBuffer) {
    for (let i = 0; i < height16.length; ++i) height16[i] = Math.round(clamp01(heightBuffer[4 * i]) * 65535);
  }
  const readCh = (ch: TextureOutputChannel, dr: number, dg: number, db: number) => {
    const id = outIn?.get(ch);
    const buf = id ? buffers.get(id) : undefined;
    if (!buf) {
      if (wantRaw) channelRaw[ch] = solidRaw(size, dr, dg, db);
      return makeSolidCanvas(size, dr, dg, db);
    }
    if (DATA_CHANNELS.includes(ch)) {
      const o = opaqueRaw(bufToRaw(buf, size));
      if (wantRaw) channelRaw[ch] = o;
      return rawToCanvas(o, size);
    }
    if (!wantRaw && nodeCanvases[id]?.width === size) return nodeCanvases[id];
    const raw = bufToRaw(buf, size);
    if (wantRaw) channelRaw[ch] = raw;
    return nodeCanvases[id]?.width === size ? nodeCanvases[id] : rawToCanvas(raw, size);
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

  return {
    size,
    nodeThumbs,
    nodeCanvases,
    nodeDataUrls,
    channels,
    channelDataUrls,
    channelRaw: wantRaw ? channelRaw : undefined,
    height16,
    usedFallback: true,
  };
}

/* ============================================================================
   PUBLIC EVALUATOR & EXPORT
   ============================================================================ */

const PORT_SEP = '::';

/**
 * Multi-output support: a node whose def has `portParams` is expanded into one
 * virtual node per used output port (id `<node>::<port>`), each with that
 * port's param overrides and a copy of the node's input edges. Edges leaving
 * the port are rewired to the virtual node, so the evaluators stay
 * single-output. Returns the expanded graph and a map original id -> the
 * virtual id that represents the node (its preview/thumbnail).
 */
export function expandMultiOutputNodes(
  nodes: TextureGraphNode[],
  edges: TextureGraphEdge[]
): { nodes: TextureGraphNode[]; edges: TextureGraphEdge[]; primary: Map<string, string> } {
  const primary = new Map<string, string>();
  const multi = new Map<string, string[]>(); // node id -> ports to instantiate
  for (const n of nodes) {
    const def = n.data?.nodeType ? NODE_DEFS[n.data.nodeType] : undefined;
    if (!def?.portParams && !def?.portTypes) continue;
    const used = new Set<string>();
    for (const e of edges) if (e.source === n.id) used.add(e.sourceHandle || 'out');
    const ports = def.outputs.map((o) => o.id).filter((id) => used.has(id));
    if (ports.length === 0) ports.push(def.outputs[0].id);
    multi.set(n.id, ports);
    primary.set(n.id, n.id + PORT_SEP + ports[0]);
  }
  if (multi.size === 0) return { nodes, edges, primary };

  const outNodes: TextureGraphNode[] = [];
  for (const n of nodes) {
    const ports = multi.get(n.id);
    if (!ports) {
      outNodes.push(n);
      continue;
    }
    const ndef = NODE_DEFS[n.data.nodeType];
    const over = ndef.portParams || {};
    for (const port of ports) {
      const pt = ndef.portTypes?.[port];
      if (pt) {
        const own = withDefaults(n.data.nodeType, n.data.params);
        const mapped: Record<string, number | string> = {};
        for (const [from, to] of Object.entries(pt.map || {})) if (own[from] !== undefined) mapped[to] = own[from];
        outNodes.push({
          ...n,
          id: n.id + PORT_SEP + port,
          data: {
            ...n.data,
            nodeType: pt.type,
            params: { ...getDefaultParams(pt.type), ...(pt.params || {}), ...mapped },
          },
        });
        continue;
      }
      outNodes.push({
        ...n,
        id: n.id + PORT_SEP + port,
        data: { ...n.data, params: { ...(n.data.params || {}), ...(over[port] || {}) } },
      });
    }
  }

  const outEdges: TextureGraphEdge[] = [];
  for (const e of edges) {
    const srcPorts = multi.get(e.source);
    const dstPorts = multi.get(e.target);
    const srcs = srcPorts
      ? [e.source + PORT_SEP + (e.sourceHandle || 'out')]
      : [e.source];
    const dsts = dstPorts ? dstPorts.map((p) => e.target + PORT_SEP + p) : [e.target];
    for (const s of srcs) {
      for (const d of dsts) {
        outEdges.push({ ...e, id: srcPorts || dstPorts ? `${e.id}@${s}>${d}` : e.id, source: s, target: d });
      }
    }
  }
  return { nodes: outNodes, edges: outEdges, primary };
}

function mapMultiOutputResult(res: TextureEvalResult, primary: Map<string, string>): TextureEvalResult {
  if (primary.size === 0) return res;
  for (const [orig, virt] of primary) {
    if (res.nodeThumbs[virt]) res.nodeThumbs[orig] = res.nodeThumbs[virt];
    if (res.nodeCanvases[virt]) res.nodeCanvases[orig] = res.nodeCanvases[virt];
    if (res.nodeDataUrls[virt]) res.nodeDataUrls[orig] = res.nodeDataUrls[virt];
  }
  return res;
}


/* ============================================================================
   SAVED TEXTURE REFERENCES: a 'tex_ref' node stands for another saved texture.
   Before evaluating, it is replaced by that texture's nodes (ids prefixed with
   `<node>^`), and each of its output ports is wired to whatever feeds the same
   channel of the referenced graph's PBR Output. References nest (a clump graph
   can use a leaf graph that uses a bark graph); cycles are cut.
   ============================================================================ */
const REF_SEP = '^';
/** Nodes inlined from a saved texture get no thumbnail (nobody sees them), except the one a Saved Texture node previews. */
let thumbKeep: Set<string> | null = null;
function skipThumb(id: string): boolean {
  return id.includes(REF_SEP) && !thumbKeep?.has(id);
}
let texResolver: (id: string) => TextureGraphRecord | undefined = () => undefined;
/* ---------------------------------------------------------- Bake from Mesh */

export interface MeshBakeSource {
  /** Changes whenever the mesh or its textures change. */
  key: string;
  /** Builds the object, or null when it is not ready yet (onReady fires once it is). */
  build: (lod: number) => THREE.Object3D | null;
  dispose: (obj: THREE.Object3D) => void;
}
export type MeshBakeResolver = (assetId: string, onReady?: () => void) => MeshBakeSource | null;
let meshResolver: MeshBakeResolver | null = null;
/** forgeEngine registers how to build an asset's mesh ('' = the one open in the Studio). */
export function setMeshBakeResolver(fn: MeshBakeResolver) {
  meshResolver = fn;
}
const meshBakeKeys: string[] = [];
const BAKE_OUTS: BakeOutput[] = ['color', 'normal', 'height', 'mask'];
/** Bakes (or reuses) the mesh for a Bake from Mesh node; returns the image-cache key of the wanted output. */
function meshBakeSrc(params: Record<string, number | string>, size: number, onReady?: () => void): string {
  const src = meshResolver?.(String(params.asset || ''), onReady);
  if (!src) return '';
  const lod = Math.max(0, Math.min(2, Number(params.lod) || 0));
  const res = Math.max(64, Math.min(2048, size));
  const view = String(params.view || 'front') as BakeView;
  const margin = Number(params.margin ?? 0.03);
  const base = String(params.align || 'base') !== 'center';
  const output = (BAKE_OUTS.includes(String(params.output) as BakeOutput) ? String(params.output) : 'color') as BakeOutput;
  const bakeKey = `meshbake:${src.key}|${lod}|${view}|${margin}|${base}|${res}`;
  if (!meshBakeKeys.includes(bakeKey)) {
    let obj: THREE.Object3D | null = null;
    try {
      obj = src.build(lod);
    } catch (e) {
      console.warn('Bake from Mesh: could not build the asset', e);
    }
    if (!obj) return '';
    try {
      const r = bakeMesh(obj, view, res, margin, base);
      for (const o of BAKE_OUTS) registerCachedImageData(`${bakeKey}|${o}`, r.width, r.height, r.maps[o]);
    } catch (e) {
      console.warn('Bake from Mesh: render failed', e);
      return '';
    } finally {
      src.dispose(obj);
    }
    meshBakeKeys.push(bakeKey);
    if (meshBakeKeys.length > 24) {
      const old = meshBakeKeys.shift()!;
      for (const o of BAKE_OUTS) imageCache.delete(`${old}|${o}`);
    }
  }
  return `${bakeKey}|${output}`;
}
/** Bake from Mesh nodes become Image nodes reading the baked maps. */
function expandMeshBakes(nodes: TextureGraphNode[], size: number, onReady?: () => void): TextureGraphNode[] {
  if (!nodes.some((n) => n.data?.nodeType === 'mesh_bake')) return nodes;
  return nodes.map((n) => {
    if (n.data?.nodeType !== 'mesh_bake') return n;
    const params = withDefaults('mesh_bake', n.data.params);
    const src = meshBakeSrc(params, size, onReady);
    return { ...n, data: { ...n.data, nodeType: 'image', params: { ...getDefaultParams('image'), src, fit: 'stretch', channel: 'rgb' } } };
  });
}

/** forgeEngine registers its texture library here. */
export function setTextureResolver(fn: (id: string) => TextureGraphRecord | undefined) {
  texResolver = fn;
}
/** Ids of every saved texture this graph pulls in through Saved Texture or Material Mix nodes (recursively). */
export function textureRefDeps(nodes: TextureGraphNode[], seen = new Set<string>()): string[] {
  const visit = (list: TextureGraphNode[], depth: number) => {
    for (const n of list) {
      if (n.data?.group && depth < 5) visit(n.data.group.nodes, depth + 1);
      const nt = n.data?.nodeType;
      const ids: string[] =
        nt === 'tex_ref'
          ? [String(n.data.params?.tex || '')]
          : nt === 'material_mix'
            ? [String(n.data.params?.matA || ''), String(n.data.params?.matB || '')]
            : [];
      for (const id of ids) {
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const rec = texResolver(id);
        if (rec && depth < 8) visit(rec.nodes, depth + 1);
      }
    }
  };
  visit(nodes, 0);
  return [...seen];
}
const MIX_OUT_CHANNELS = ['albedo', 'normal', 'roughness', 'ao', 'height', 'blend_mask'] as const;
export function expandTextureRefs(
  nodes: TextureGraphNode[],
  edges: TextureGraphEdge[],
  stack: string[] = [],
  selfId?: string
): { nodes: TextureGraphNode[]; edges: TextureGraphEdge[]; primary: Map<string, string> } {
  const primary = new Map<string, string>();
  if (!nodes.some((n) => n.data?.nodeType === 'tex_ref' || n.data?.nodeType === 'material_mix')) {
    return { nodes, edges, primary };
  }
  const outNodes: TextureGraphNode[] = [];
  const outEdges: TextureGraphEdge[] = [];
  // ref/mix node id -> output channel -> [source node, source handle]
  const ports = new Map<string, Map<string, [string, string | undefined]>>();
  // material_mix node id -> list of internal per-channel node ids that need incoming mask edges
  const mixTargets = new Map<string, string[]>();

  const inlineRef = (
    pre: string,
    id: string
  ): { map: Map<string, [string, string | undefined]>; innerNodes: TextureGraphNode[] } | null => {
    const rec = id ? texResolver(id) : undefined;
    if (!rec || id === selfId || stack.includes(id) || stack.length > 6) return null;
    const map = new Map<string, [string, string | undefined]>();
    const gIn = expandGroupNodes(rec.nodes, rec.edges);
    const inner = expandTextureRefs(gIn.nodes, gIn.edges, [...stack, id], selfId);
    const outNode = inner.nodes.find((x) => x.data?.nodeType === 'output');
    const outIds = new Set(inner.nodes.filter((x) => x.data?.nodeType === 'output').map((x) => x.id));
    for (const x of inner.nodes) {
      if (outIds.has(x.id)) continue;
      outNodes.push({ ...x, id: pre + x.id, data: { ...x.data, params: { ...(x.data.params || {}) } } });
    }
    for (const e of inner.edges) {
      if (outIds.has(e.target)) {
        map.set(e.targetHandle || 'albedo', [pre + e.source, e.sourceHandle]);
        continue;
      }
      outEdges.push({ ...e, id: pre + e.id, source: pre + e.source, target: pre + e.target });
    }
    const op = outNode?.data?.params || {};
    const gray = (v: number) => {
      const h = Math.round(clamp01(v) * 255).toString(16).padStart(2, '0');
      return '#' + h + h + h;
    };
    const defaults: Record<string, string> = {
      albedo: '#808080',
      normal: '#8080ff',
      roughness: gray(numParam(op, 'roughnessDefault', 0.75)),
      ao: gray(numParam(op, 'aoDefault', 1)),
      height: '#808080',
    };
    for (const [ch, color] of Object.entries(defaults)) {
      if (map.has(ch)) continue;
      const did = pre + 'default_' + ch;
      outNodes.push({ id: did, type: 'textureNode', position: { x: 0, y: 0 }, data: { nodeType: 'solid_color', params: { color, alpha: 1 } } });
      map.set(ch, [did, 'out']);
    }
    return { map, innerNodes: inner.nodes };
  };

  for (const n of nodes) {
    const nt = n.data?.nodeType;
    if (nt !== 'tex_ref' && nt !== 'material_mix') {
      outNodes.push(n);
      continue;
    }
    if (nt === 'tex_ref') {
      const id = String(n.data.params?.tex || '');
      const pre = n.id + REF_SEP;
      const inlined = inlineRef(pre, id);
      const map = inlined ? inlined.map : new Map<string, [string, string | undefined]>();
      ports.set(n.id, map);
      if (inlined) {
        const first = ['albedo', 'height', 'normal', 'roughness', 'ao'].map((c) => map.get(c)).find(Boolean);
        if (first) {
          const def = NODE_DEFS[inlined.innerNodes.find((x) => pre + x.id === first[0])?.data?.nodeType as TextureNodeType];
          const multi = !!(def?.portParams || def?.portTypes) && first[1] && first[1] !== 'out';
          primary.set(n.id, multi ? first[0] + PORT_SEP + first[1] : first[0]);
        }
      }
      continue;
    }
    // material_mix: inline matA and matB and emit one evaluator node per PBR output channel
    const matAId = String(n.data.params?.matA || '');
    const matBId = String(n.data.params?.matB || '');
    const refA = inlineRef(n.id + REF_SEP + 'A' + REF_SEP, matAId);
    const refB = inlineRef(n.id + REF_SEP + 'B' + REF_SEP, matBId);
    const outMap = new Map<string, [string, string | undefined]>();
    const targets: string[] = [];
    const baseParams = { ...(n.data.params || {}) };
    const ha = refA?.map.get('height');
    const hb = refB?.map.get('height');
    for (const ch of MIX_OUT_CHANNELS) {
      // Keep original node id for albedo so the graph node's thumbnail previews the blended Albedo
      const cid = ch === 'albedo' ? n.id : `${n.id}${REF_SEP}out_${ch}`;
      targets.push(cid);
      outNodes.push({
        ...n,
        id: cid,
        data: { ...n.data, nodeType: 'material_mix', params: { ...baseParams, _ch: ch } },
      });
      outMap.set(ch, [cid, 'out']);
      if (ch !== 'blend_mask') {
        const sa = refA?.map.get(ch);
        if (sa) outEdges.push({ id: `${cid}@a`, source: sa[0], sourceHandle: sa[1], target: cid, targetHandle: 'a_ch' });
        const sb = refB?.map.get(ch);
        if (sb) outEdges.push({ id: `${cid}@b`, source: sb[0], sourceHandle: sb[1], target: cid, targetHandle: 'b_ch' });
      }
      if (ha) outEdges.push({ id: `${cid}@ha`, source: ha[0], sourceHandle: ha[1], target: cid, targetHandle: 'a_height' });
      if (hb) outEdges.push({ id: `${cid}@hb`, source: hb[0], sourceHandle: hb[1], target: cid, targetHandle: 'b_height' });
    }
    ports.set(n.id, outMap);
    mixTargets.set(n.id, targets);
  }
  for (const e of edges) {
    let src = e.source;
    let srcH = e.sourceHandle;
    const m = ports.get(e.source);
    if (m) {
      const resolved = m.get(e.sourceHandle || 'albedo');
      if (!resolved) continue;
      src = resolved[0];
      srcH = resolved[1];
    }
    const mt = mixTargets.get(e.target);
    if (mt) {
      for (const tid of mt) {
        outEdges.push({ ...e, id: `${e.id}@mix_${tid}`, source: src, sourceHandle: srcH, target: tid });
      }
      continue;
    }
    outEdges.push(m ? { ...e, id: e.id + '@ref', source: src, sourceHandle: srcH } : e);
  }
  return { nodes: outNodes, edges: outEdges, primary };
}

/* ============================================================================
   NODE GROUPS: reusable subgraphs. A group node carries a copy of its definition in
   `data.group`; before evaluating, every group node is replaced by its inner nodes.
   ============================================================================ */
const GROUP_SEP = '~';
export const groupInId = (i: number) => `in${i}`;
export const groupOutId = (i: number) => `out${i}`;

/** Node def for a group node: ports follow the exposed inputs/outputs of its definition. */
export function groupNodeDef(g?: TextureGroupDef): TextureNodeDef {
  if (!g) return GROUP_NODE_DEF;
  return {
    ...GROUP_NODE_DEF,
    label: g.name,
    inputs: g.inputs.map((p, i) => ({ id: groupInId(i), label: p.label })),
    outputs: g.outputs.length ? g.outputs.map((p, i) => ({ id: groupOutId(i), label: p.label })) : GROUP_NODE_DEF.outputs,
  };
}

/** Replaces group nodes by their inner nodes. `primary` maps a group id to the inner node that previews it. */
export function expandGroupNodes(
  nodes: TextureGraphNode[],
  edges: TextureGraphEdge[],
  depth = 0
): { nodes: TextureGraphNode[]; edges: TextureGraphEdge[]; primary: Map<string, string> } {
  const primary = new Map<string, string>();
  if (!nodes.some((n) => n.data?.nodeType === 'group' && n.data.group) || depth > 4) return { nodes, edges, primary };
  const outNodes: TextureGraphNode[] = [];
  const innerEdgesAll: TextureGraphEdge[] = [];
  const groups = new Map<string, TextureGroupDef>();
  for (const n of nodes) {
    const g = n.data?.nodeType === 'group' ? n.data.group : undefined;
    if (!g) {
      outNodes.push(n);
      continue;
    }
    groups.set(n.id, g);
    const pre = n.id + GROUP_SEP;
    for (const gn of g.nodes) outNodes.push({ ...gn, id: pre + gn.id, data: { ...gn.data, params: { ...(gn.data.params || {}) } } });
    for (const ge of g.edges) {
      innerEdgesAll.push({ ...ge, id: pre + ge.id, source: pre + ge.source, target: pre + ge.target });
    }
    const first = g.outputs[0];
    primary.set(n.id, pre + (first ? first.nodeId : g.nodes[g.nodes.length - 1]?.id));
  }
  const outEdges: TextureGraphEdge[] = [...innerEdgesAll];
  for (const e of edges) {
    let src = e.source;
    let srcH = e.sourceHandle;
    let dst = e.target;
    let dstH = e.targetHandle;
    const sg = groups.get(e.source);
    if (sg) {
      const i = Math.max(0, parseInt(String(e.sourceHandle || 'out0').replace(/^out/, ''), 10) || 0);
      const o = sg.outputs[i] || sg.outputs[0];
      if (!o) continue;
      src = e.source + GROUP_SEP + o.nodeId;
      srcH = o.port;
    }
    const tg = groups.get(e.target);
    if (tg) {
      const i = parseInt(String(e.targetHandle || '').replace(/^in/, ''), 10);
      const inp = tg.inputs[i];
      if (!inp) continue;
      dst = e.target + GROUP_SEP + inp.nodeId;
      dstH = inp.port;
    }
    outEdges.push({ ...e, id: sg || tg ? `${e.id}@g` : e.id, source: src, sourceHandle: srcH, target: dst, targetHandle: dstH });
  }
  const again = expandGroupNodes(outNodes, outEdges, depth + 1);
  for (const [k, v] of primary) primary.set(k, again.primary.get(v) || v);
  for (const [k, v] of again.primary) primary.set(k, v);
  return { nodes: again.nodes, edges: again.edges, primary };
}

/**
 * Turns the selected nodes into a group definition. Returns the definition plus the edges that crossed the
 * selection boundary, so the caller can rewire them to the new group node.
 */
export function buildGroupFromSelection(
  nodes: TextureGraphNode[],
  edges: TextureGraphEdge[],
  selected: Set<string>,
  name: string
): { def: TextureGroupDef; inEdges: (TextureGraphEdge & { slot: number })[]; outEdges: (TextureGraphEdge & { slot: number })[] } | null {
  const inner = nodes.filter((n) => selected.has(n.id) && n.data.nodeType !== 'output');
  if (!inner.length) return null;
  const ids = new Set(inner.map((n) => n.id));
  const innerEdges = edges.filter((e) => ids.has(e.source) && ids.has(e.target));
  const labelOf = (nid: string, port: string, kind: 'inputs' | 'outputs') => {
    const n = inner.find((x) => x.id === nid)!;
    const d = n.data.nodeType === 'group' ? groupNodeDef(n.data.group) : NODE_DEFS[n.data.nodeType];
    const pl = d?.[kind].find((p) => p.id === port)?.label || port;
    return `${n.data.label || d?.label || n.data.nodeType} ${pl}`;
  };
  const inputs: TextureGroupDef['inputs'] = [];
  const outputs: TextureGroupDef['outputs'] = [];
  const inEdges: (TextureGraphEdge & { slot: number })[] = [];
  const outEdges: (TextureGraphEdge & { slot: number })[] = [];
  for (const e of edges) {
    const sIn = ids.has(e.source);
    const tIn = ids.has(e.target);
    if (!sIn && tIn) {
      const port = e.targetHandle || 'in';
      let slot = inputs.findIndex((p) => p.nodeId === e.target && p.port === port);
      if (slot < 0) {
        slot = inputs.length;
        inputs.push({ label: labelOf(e.target, port, 'inputs'), nodeId: e.target, port });
      }
      inEdges.push({ ...e, slot });
    } else if (sIn && !tIn) {
      const port = e.sourceHandle || 'out';
      let slot = outputs.findIndex((p) => p.nodeId === e.source && p.port === port);
      if (slot < 0) {
        slot = outputs.length;
        outputs.push({ label: labelOf(e.source, port, 'outputs'), nodeId: e.source, port });
      }
      outEdges.push({ ...e, slot });
    }
  }
  if (!outputs.length) {
    const sinks = inner.filter((n) => !innerEdges.some((e) => e.source === n.id));
    const last = sinks[sinks.length - 1] || inner[inner.length - 1];
    outputs.push({ label: labelOf(last.id, 'out', 'outputs'), nodeId: last.id, port: 'out' });
  }
  const def: TextureGroupDef = {
    id: 'grp_' + Math.random().toString(36).slice(2, 9),
    name,
    nodes: JSON.parse(JSON.stringify(inner)),
    edges: JSON.parse(JSON.stringify(innerEdges)),
    inputs,
    outputs,
  };
  return { def, inEdges, outEdges };
}

const GROUP_LIB_KEY = 'jforge.texgroups';
export function loadGroupLibrary(): TextureGroupDef[] {
  try {
    const j = JSON.parse(localStorage.getItem(GROUP_LIB_KEY) || '[]');
    return Array.isArray(j) ? j : [];
  } catch {
    return [];
  }
}
export function saveGroupToLibrary(def: TextureGroupDef) {
  const lib = loadGroupLibrary().filter((g) => g.id !== def.id);
  lib.push(JSON.parse(JSON.stringify(def)));
  try {
    localStorage.setItem(GROUP_LIB_KEY, JSON.stringify(lib));
  } catch {}
}
export function removeGroupFromLibrary(id: string) {
  try {
    localStorage.setItem(GROUP_LIB_KEY, JSON.stringify(loadGroupLibrary().filter((g) => g.id !== id)));
  } catch {}
}


/* ---- Which way the normal map's green channel points */
/** 'flat' has no slopes, so fits either convention. 'unknown': loaded, painted or recoloured maps. */
export type NormalTrace = 'opengl' | 'directx' | 'flat' | 'unknown';
/** Nodes that move, blur or composite pixels but leave a normal map's convention as it was. */
const KEEPS_NORMAL = new Set([
  'blur', 'dir_blur', 'slope_blur', 'warp', 'vector_warp', 'transform', 'pixelate', 'edge_bleed', 'premultiply',
  'alpha_cutout', 'offset_wrap', 'make_tileable', 'stochastic_tile', 'tile_transform', 'hex_tile', 'mirror_tile',
  'sprite_frame', 'tile_sampler', 'simplify', 'smooth_outline', 'sheet_cell',
]);
/**
 * Follows the normal channel (or `targetNodeId`) back to whatever made it. Groups and saved textures
 * are opened up first, the same way evaluation does it.
 */
export function traceNormalConvention(
  rawNodes: TextureGraphNode[],
  rawEdges: TextureGraphEdge[],
  opts: { selfId?: string; targetNodeId?: string } = {}
): NormalTrace {
  const g0 = expandGroupNodes(rawNodes, rawEdges);
  const rx = expandTextureRefs(g0.nodes, g0.edges, [], opts.selfId);
  const gx = expandGroupNodes(rx.nodes, rx.edges);
  const ex = expandMultiOutputNodes(gx.nodes, gx.edges);
  const byId = new Map(ex.nodes.map((n) => [n.id, n]));
  const into = (id: string, port: string) => ex.edges.find((e) => e.target === id && (e.targetHandle || 'in') === port)?.source;
  // Flat inputs fit anything; the rest must all agree
  const merge = (list: NormalTrace[]): NormalTrace => {
    const kinds = new Set(list.filter((k) => k !== 'flat'));
    return kinds.size === 0 ? 'flat' : kinds.size === 1 ? [...kinds][0] : 'unknown';
  };
  const seen = new Set<string>();
  const memo = new Map<string, NormalTrace>();
  const trace = (id: string | undefined): NormalTrace => {
    if (!id) return 'flat';
    const hit = memo.get(id);
    if (hit) return hit;
    const n = byId.get(id);
    if (!n || seen.has(id)) return 'unknown';
    seen.add(id);
    const type = n.data.nodeType;
    const p = withDefaults(type, n.data.params);
    const from = (...ports: string[]) => merge(ports.map((port) => trace(into(id, port))));
    let out: NormalTrace = 'unknown';
    if (type === 'normal') out = p.invertY === 'yes' ? 'directx' : 'opengl';
    else if (type === 'planks' && p.output === 'normal') out = p.normalFormat === 'directx' ? 'directx' : 'opengl';
    else if (type === 'tile_grid' || type === 'masonry' || type === 'mesh_bake') out = p.output === 'normal' ? 'opengl' : 'unknown';
    else if (type === 'solid_color') out = /^#(7f|80)(7f|80)ff$/i.test(String(p.color)) ? 'flat' : 'unknown';
    else if (type === 'clone_stamp') out = p.output === 'normal' ? from('normal') : p.output === 'out' || !p.output ? from('in') : 'unknown';
    else if (type === 'material_mix') out = p._ch === 'normal' ? from('a_ch', 'b_ch') : 'unknown';
    else if (type === 'blend' || type === 'height_blend') out = from('a', 'b');
    else if (type === 'atlas_packer') out = from('in1', 'in2', 'in3', 'in4', 'in5', 'in6', 'in7', 'in8', 'in9');
    else if (type === 'smart_seam') out = p.output === 'seam' ? 'unknown' : from('in');
    else if (type === 'emboss_sharpen') out = p.mode === 'sharpen' ? from('in') : 'unknown';
    else if (KEEPS_NORMAL.has(type)) out = from('in');
    seen.delete(id);
    memo.set(id, out);
    return out;
  };
  if (opts.targetNodeId) {
    const g = g0.primary.get(opts.targetNodeId) ?? opts.targetNodeId;
    const ref = rx.primary.get(g) ?? g;
    const inner = gx.primary.get(ref) ?? ref;
    return trace(ex.primary.get(inner) ?? inner);
  }
  const out = ex.nodes.find((n) => n.data.nodeType === 'output');
  return out ? trace(into(out.id, 'normal')) : 'flat';
}

export function evaluateTextureGraph(
  rawNodes: TextureGraphNode[],
  rawEdges: TextureGraphEdge[],
  size = 256,
  /** raw: also return each output channel's straight-alpha bytes (export only; costs a copy per channel). */
  opts: { thumbs?: boolean; onImageReady?: () => void; targetNodeId?: string; selfId?: string; raw?: boolean; height16?: boolean } = {}
): TextureEvalResult {
  // groups first (a group may hold Saved Texture nodes), then saved textures, then any groups those brought in
  const g0 = expandGroupNodes(rawNodes, rawEdges);
  const rx = expandTextureRefs(g0.nodes, g0.edges, [], opts.selfId);
  const gx = expandGroupNodes(rx.nodes, rx.edges);
  const ex = expandMultiOutputNodes(gx.nodes, gx.edges);
  // a group previews as the node behind its first output; that node may itself be multi-output
  const previewOf = (id: string) => {
    const g = g0.primary.get(id) ?? id;
    const ref = rx.primary.get(g) ?? g;
    const inner = gx.primary.get(ref) ?? ref;
    return ex.primary.get(inner) ?? inner;
  };
  const expanded = expandMeshBakes(ex.nodes, size, opts.onImageReady);
  const edges = ex.edges;
  // Crop direct image inputs before resizing the preview. An 80-cell sheet
  // would otherwise lose most of its pixels or be centre-cropped by Image.
  const nodes = expanded.map((node): TextureGraphNode => {
    if (node.data.nodeType !== 'sheet_cell' || needsPieces(node.data.params || {})) return node;
    const source = edges.find(e => e.target === node.id)?.source;
    const img = expanded.find(n => n.id === source);
    if (img?.data.nodeType !== 'image') return node;
    const [x,y,w,h] = sheetRect(node.data.params || {});
    const p = withDefaults('image', img.data.params);
    const cw = numParam(p,'cropW',1), ch = numParam(p,'cropH',1);
    return { ...node, data: { ...node.data, nodeType: 'image', params: {
      ...p, cropX:numParam(p,'cropX',0)+cw*x, cropY:numParam(p,'cropY',0)+ch*y,
      cropW:cw*w, cropH:ch*h, repeat:1, fit:'stretch', clampCell:1,
    } } };
  });
  if (opts.targetNodeId) opts = { ...opts, targetNodeId: previewOf(opts.targetNodeId) };
  thumbKeep = new Set([...rx.primary.keys()].map(previewOf));
  let raw: TextureEvalResult;
  try {
    raw = evaluateExpanded(nodes, edges, size, opts);
  } finally {
    thumbKeep = null;
  }
  const res = mapMultiOutputResult(raw, ex.primary);
  for (const gid of [...g0.primary.keys(), ...rx.primary.keys(), ...gx.primary.keys()]) {
    const v = previewOf(gid);
    if (res.nodeThumbs[v]) res.nodeThumbs[gid] = res.nodeThumbs[v];
    if (res.nodeCanvases[v]) res.nodeCanvases[gid] = res.nodeCanvases[v];
    if (res.nodeDataUrls[v]) res.nodeDataUrls[gid] = res.nodeDataUrls[v];
  }
  return res;
}

function evaluateExpanded(
  nodes: TextureGraphNode[],
  edges: TextureGraphEdge[],
  size: number,
  opts: { thumbs?: boolean; onImageReady?: () => void; targetNodeId?: string; raw?: boolean; height16?: boolean } = {}
): TextureEvalResult {
  const includeThumbs = opts.thumbs !== false;
  const glState = getGLState();
  if (glState && (glState.floatTargets || !nodes.some(n => n.data.nodeType === 'math'))) {
    try {
      return evaluateTextureGraphWebGL2(glState, nodes, edges, size, includeThumbs, opts.onImageReady, opts.targetNodeId, !!opts.raw, opts.height16);
    } catch (err) {
      console.warn('WebGL2 texture evaluation failed, falling back to 2D canvas:', err);
    }
  }
  return evaluateTextureGraphFallback(nodes, edges, size, includeThumbs, opts.onImageReady, opts.targetNodeId, !!opts.raw, opts.height16);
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
  const res = evaluateTextureGraph(rec.nodes, rec.edges, size, { selfId: rec.id, thumbs: false, raw: true });
  const channels: TextureOutputChannel[] = ['albedo', 'normal', 'roughness', 'ao', 'height'];
  // Encode from the raw bytes, not a 2D canvas: canvases drop the colour under transparent pixels.
  const files = await Promise.all(
    channels.map(async (ch) => {
      const raw = res.channelRaw?.[ch];
      return {
        name: `${ch}.png`,
        data: raw
          ? await encodePNG(size, size, new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength))
          : await canvasToPngBytes(res.channels[ch]),
      };
    })
  );
  const blob = makeZip(files);
  void saveBlob(blob, `${safeTexName(rec.name)}_textures.zip`);
  return blob;
}

/** Godot 4 material: the PBR PNGs plus a StandardMaterial3D .tres, laid out for res://jforge/materials/<Name>/. */
export async function exportGodotMaterial(rec: TextureGraphRecord, size = 1024): Promise<Blob> {
  await preloadGraphImages(rec.nodes);
  const res = evaluateTextureGraph(rec.nodes, rec.edges, size, { selfId: rec.id, thumbs: false });
  const channels: TextureOutputChannel[] = ['albedo', 'normal', 'roughness', 'ao', 'height'];
  const base = godotSafe(rec.name);
  const dir = `jforge/materials/${base}`;
  const files = await Promise.all(
    channels.map(async (ch) => ({ name: `${dir}/${ch}.png`, data: await canvasToPngBytes(res.channels[ch]) }))
  );
  files.push({ name: `${dir}/${base}.tres`, data: new TextEncoder().encode(makeStandardMaterialTres(`res://${dir}`, rec.filter === 'nearest')) });
  const blob = makeZip(files);
  void saveBlob(blob, `${safeTexName(rec.name)}_godot_material.zip`);
  return blob;
}

/** Evaluates a single Quad Grab node at the requested resolution and returns a PNG data URL. */
export async function bakeQuadGrabNode(node: TextureGraphNode, size = 1024): Promise<string | null> {
  await preloadGraphImages([node]);
  const res = evaluateTextureGraph([node], [], size, { thumbs: false, targetNodeId: node.id });
  const canvas = res.nodeCanvases[node.id];
  return canvas ? canvas.toDataURL('image/png') : null;
}
