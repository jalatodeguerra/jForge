import { createGeoNode } from './nodes';
import type { GeoGraphData, GeoGraphEdge } from './types';

let _mEdgeSeq = 1;
const medge = (
  source: string,
  sourceHandle: string,
  target: string,
  targetHandle: string
): GeoGraphEdge => ({
  id: `mg_${source}_${sourceHandle}_${target}_${targetHandle}_${_mEdgeSeq++}`,
  source,
  sourceHandle,
  target,
  targetHandle,
});

export interface ModularTreeOpts {
  preset?: string;
  style?: 'cards' | 'lowpoly' | 'stylized';
  seed?: number;
  withProceduralBark?: boolean;
}

export function buildModularTreeGraph(opts: ModularTreeOpts = {}): GeoGraphData {
  const preset = opts.preset || 'Oak';
  const style = opts.style || 'lowpoly';
  const seed = Math.floor(opts.seed ?? 1);
  const withTex = Boolean(opts.withProceduralBark);

  const gi = createGeoNode('group_input', { x: -320, y: 120 }, { id: 'gi' });
  const skel = createGeoNode('tree_skeleton', { x: -20, y: 120 }, {
    id: 'skel',
    params: { preset, levels: 2, trunkLen: 3.4, trunkRad: 0.18, age: 1, seed },
  });
  const bark = createGeoNode('tree_bark', { x: 300, y: 0 }, {
    id: 'bark',
    params: { barkStyle: 'brown', barkTint: '' },
  });
  const canopy = createGeoNode('tree_canopy', { x: 300, y: 240 }, {
    id: 'canopy',
    params: { style, leafSize: 0.65, leafColor: '', leafColor2: '' },
  });
  const join = createGeoNode('join_geometry', { x: 600, y: 120 }, { id: 'join' });
  const out = createGeoNode('group_output', { x: 840, y: 120 }, { id: 'out' });

  const nodes = [gi, skel, bark, canopy, join, out];
  const edges = [
    medge('gi', 'trunk_len', 'skel', 'trunkLen'),
    medge('gi', 'trunk_rad', 'skel', 'trunkRad'),
    medge('gi', 'age', 'skel', 'age'),
    medge('gi', 'leaf_size', 'canopy', 'leafSize'),
    medge('skel', 'skeleton', 'bark', 'skeleton'),
    medge('skel', 'skeleton', 'canopy', 'skeleton'),
    medge('bark', 'geometry', 'join', 'geometry'),
    medge('canopy', 'geometry', 'join', 'geometry'),
    medge('join', 'geometry', 'out', 'geometry'),
  ];

  if (withTex) {
    const texBark = createGeoNode('tex_bark', { x: -340, y: -260 }, {
      id: 'tbark',
      label: 'Bark Texture',
      params: {
        barkType: 'furrowed',
        cols: 6,
        rows: 2,
        depth: 0.6,
        detail: 0.55,
        warp: 0.35,
        colorA: '#241810',
        colorB: '#59402d',
        colorC: '#8b6f54',
        variation: 0.45,
        lichen: 0.12,
        lichenColor: '#6f8a3a',
        seed,
      },
    });
    const ramp = createGeoNode('tex_color_ramp', { x: -40, y: -320 }, {
      id: 'tramp',
      label: 'Bark Ramp',
      params: {
        ramp: '[[0,"#24170f"],[0.45,"#5a3f2a"],[0.8,"#85674b"],[1,"#a58c6c"]]',
        interpolation: 'smooth',
      },
    });
    const norm = createGeoNode('tex_normal', { x: -40, y: -120 }, {
      id: 'tnorm',
      label: 'Bark Normal',
      params: { strength: 5.5, invertY: 'no' },
    });
    const mat = createGeoNode('pbr_material', { x: 240, y: -260 }, {
      id: 'bmat',
      label: 'Bark PBR',
      params: { res: '256', filter: 'linear', roughnessVal: 0.88, metalness: 0 },
    });
    nodes.push(texBark, ramp, norm, mat);
    edges.push(
      medge('tbark', 'height', 'tramp', 'in'),
      medge('tbark', 'height', 'tnorm', 'in'),
      medge('tramp', 'out', 'bmat', 'albedo'),
      medge('tnorm', 'out', 'bmat', 'normal'),
      medge('bmat', 'material', 'bark', 'material')
    );
  }

  return {
    exposedInputs: [
      { id: 'trunk_len', label: 'Trunk Length', type: 'float', default: 3.4, min: 0.8, max: 10, step: 0.1 },
      { id: 'trunk_rad', label: 'Trunk Radius', type: 'float', default: 0.18, min: 0.04, max: 0.8, step: 0.01 },
      { id: 'leaf_size', label: 'Leaf Size', type: 'float', default: 0.65, min: 0.15, max: 2.0, step: 0.05 },
      { id: 'age', label: 'Age', type: 'float', default: 1, min: 0.15, max: 1, step: 0.05 },
    ],
    nodes,
    edges,
  };
}

export interface ModularRockOpts {
  preset?: string;
  style?: 'cards' | 'lowpoly' | 'stylized';
  seed?: number;
  withProceduralTex?: boolean;
}

export function buildModularRockGraph(opts: ModularRockOpts = {}): GeoGraphData {
  const preset = opts.preset || 'Boulder';
  const style = opts.style || 'lowpoly';
  const seed = Math.floor(opts.seed ?? 1);
  const withTex = Boolean(opts.withProceduralTex);

  const gi = createGeoNode('group_input', { x: -300, y: 120 }, { id: 'gi' });
  const shape = createGeoNode('rock_shape', { x: -10, y: 120 }, {
    id: 'rshape',
    params: { preset, style, size: 1.6, seed, color: '' },
  });
  const surf = createGeoNode('rock_surface', { x: 300, y: 120 }, {
    id: 'rsurf',
    params: { moss: 0.3, snow: 0, mossColor: '#5c7c32', mossHeight: 0.45 },
  });
  const out = createGeoNode('group_output', { x: 600, y: 120 }, { id: 'out' });

  const nodes = [gi, shape, surf, out];
  const edges = [
    medge('gi', 'rock_size', 'rshape', 'size'),
    medge('gi', 'moss', 'rsurf', 'moss'),
    medge('gi', 'snow', 'rsurf', 'snow'),
    medge('rshape', 'geometry', 'rsurf', 'geometry'),
    medge('rsurf', 'geometry', 'out', 'geometry'),
  ];

  if (withTex) {
    const noise = createGeoNode('tex_simplex', { x: -340, y: -220 }, {
      id: 'tnoise',
      label: 'Rock Noise',
      params: { scale: 6, octaves: 5, persistence: 0.55, lacunarity: 2, mode: 'fbm', seed },
    });
    const ramp = createGeoNode('tex_color_ramp', { x: -40, y: -280 }, {
      id: 'tramp',
      label: 'Stone Ramp',
      params: {
        ramp: '[[0,"#3a3d42"],[0.45,"#676b70"],[0.78,"#8c9094"],[1,"#b2b5b8"]]',
        interpolation: 'smooth',
      },
    });
    const norm = createGeoNode('tex_normal', { x: -40, y: -80 }, {
      id: 'tnorm',
      label: 'Rock Normal',
      params: { strength: 5.0, invertY: 'no' },
    });
    const mat = createGeoNode('pbr_material', { x: 240, y: -220 }, {
      id: 'rmat',
      label: 'Stone PBR',
      params: { res: '256', filter: 'linear', roughnessVal: 0.85, metalness: 0, flatShading: style === 'lowpoly' },
    });
    nodes.push(noise, ramp, norm, mat);
    edges.push(
      medge('tnoise', 'out', 'tramp', 'in'),
      medge('tnoise', 'out', 'tnorm', 'in'),
      medge('tramp', 'out', 'rmat', 'albedo'),
      medge('tnorm', 'out', 'rmat', 'normal'),
      medge('rmat', 'material', 'rsurf', 'material')
    );
  }

  return {
    exposedInputs: [
      { id: 'rock_size', label: 'Size', type: 'float', default: 1.6, min: 0.3, max: 6, step: 0.1 },
      { id: 'moss', label: 'Moss', type: 'float', default: 0.3, min: 0, max: 1, step: 0.05 },
      { id: 'snow', label: 'Snow', type: 'float', default: 0, min: 0, max: 1, step: 0.05 },
    ],
    nodes,
    edges,
  };
}

export interface ModularSimpleOpts {
  preset?: string;
  style?: 'cards' | 'lowpoly' | 'stylized';
  seed?: number;
}

export function buildModularBushGraph(opts: ModularSimpleOpts = {}): GeoGraphData {
  const preset = opts.preset || 'Rounded';
  const style = opts.style || 'lowpoly';
  const seed = Math.floor(opts.seed ?? 1);

  const gi = createGeoNode('group_input', { x: -240, y: 80 }, { id: 'gi' });
  const bush = createGeoNode('jforge_bush', { x: 60, y: 80 }, {
    id: 'bush',
    params: { preset, style, size: 0.9, density: 1.0, seed, color: '' },
  });
  const out = createGeoNode('group_output', { x: 360, y: 80 }, { id: 'out' });

  return {
    exposedInputs: [
      { id: 'size', label: 'Size', type: 'float', default: 0.9, min: 0.25, max: 3, step: 0.05 },
      { id: 'density', label: 'Density', type: 'float', default: 1.0, min: 0.2, max: 3, step: 0.05 },
    ],
    nodes: [gi, bush, out],
    edges: [
      medge('gi', 'size', 'bush', 'size'),
      medge('gi', 'density', 'bush', 'density'),
      medge('bush', 'geometry', 'out', 'geometry'),
    ],
  };
}

export function buildModularGrassGraph(opts: ModularSimpleOpts = {}): GeoGraphData {
  const preset = opts.preset || 'Meadow';
  const style = opts.style || 'lowpoly';
  const seed = Math.floor(opts.seed ?? 1);

  const gi = createGeoNode('group_input', { x: -240, y: 80 }, { id: 'gi' });
  const grass = createGeoNode('jforge_grass', { x: 60, y: 80 }, {
    id: 'grass',
    params: { preset, style, count: 28, height: 0.45, seed, color: '' },
  });
  const out = createGeoNode('group_output', { x: 360, y: 80 }, { id: 'out' });

  return {
    exposedInputs: [
      { id: 'blades', label: 'Blades', type: 'int', default: 28, min: 4, max: 120, step: 1 },
      { id: 'height', label: 'Height', type: 'float', default: 0.45, min: 0.1, max: 2, step: 0.02 },
    ],
    nodes: [gi, grass, out],
    edges: [
      medge('gi', 'blades', 'grass', 'count'),
      medge('gi', 'height', 'grass', 'height'),
      medge('grass', 'geometry', 'out', 'geometry'),
    ],
  };
}

export function buildModularGraphForMode(
  mode: 'tree' | 'rock' | 'bush' | 'grass',
  opts: { preset?: string; style?: 'cards' | 'lowpoly' | 'stylized'; seed?: number } = {}
): GeoGraphData {
  if (mode === 'tree') return buildModularTreeGraph(opts);
  if (mode === 'rock') return buildModularRockGraph(opts);
  if (mode === 'bush') return buildModularBushGraph(opts);
  return buildModularGrassGraph(opts);
}
