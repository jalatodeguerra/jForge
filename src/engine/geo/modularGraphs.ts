import { BIOMES } from '../biomes';
import {
  BUSH_DEFAULTS,
  BUSH_PRESETS,
  GRASS_DEFAULTS,
  KIT_DEFAULTS,
  SMALL_KIT_DEFAULTS,
  GRASS_PRESETS,
  PRESETS,
  ROCK_DEFAULTS,
  ROCK_PRESETS,
  TREE_DEFAULTS,
} from '../presets';
import { isRiverForm } from '../riverRock';
import type { ForgeParams } from '../types';
import { buildDefaultPathMaskDataUrl } from './maskCache';
import { createGeoNode } from './nodes';
import type { GeoGraphData, GeoGraphEdge, GeoGraphNode, GeoGroupDef, GeoPinnedParam } from './types';

export function buildClimberGraph(kit: string): GeoGraphData {
  return {
    exposedInputs: [],
    nodes: [
      createGeoNode('kit_climber', { x: 40, y: 80 }, { id: 'climber', params: {kit} }),
      createGeoNode('group_output', { x: 380, y: 80 }, { id: 'out' }),
    ],
    edges: [medge('climber', 'geometry', 'out', 'geometry')],
  };
}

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

const pin = (nodeId: string, paramKey: string, section: string, label?: string): GeoPinnedParam => ({
  id: `pin_${nodeId}_${paramKey}`,
  nodeId,
  paramKey,
  section,
  ...(label ? { label } : {}),
});

function pickOverrides(
  overrides: Partial<ForgeParams> | undefined,
  mapping: Record<string, keyof ForgeParams>
): Record<string, any> {
  if (!overrides) return {};
  const out: Record<string, any> = {};
  for (const [nodeKey, forgeKey] of Object.entries(mapping)) {
    const val = overrides[forgeKey];
    if (val !== undefined && val !== '') out[nodeKey] = val;
  }
  return out;
}

export interface ModularTreeOpts {
  preset?: string;
  style?: 'cards' | 'lowpoly' | 'stylized';
  seed?: number;
  withProceduralBark?: boolean;
  overrides?: Partial<ForgeParams>;
}

export function buildModularTreeGraph(opts: ModularTreeOpts = {}): GeoGraphData {
  const preset = opts.preset || 'Oak';
  const style = opts.style || 'lowpoly';
  const seed = Math.floor(opts.seed ?? 1);
  const withTex = Boolean(opts.withProceduralBark);
  const ov = opts.overrides;

  const skelOverrides = pickOverrides(ov, {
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
  });
  const barkOverrides = pickOverrides(ov, {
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
  });
  const canopyOverrides = pickOverrides(ov, {
    canopy: 'tCanopy',
    blobs: 'tBlobs',
    blobSize: 'tBlobSize',
    blobLump: 'tBlobLump',
    leafDensity: 'tLeafDensity',
    leafCount: 'tLeaves',
    leafVar: 'tLeafVar',
    leafAngle: 'tLeafAngle',
    leafColor: 'tLeafColor',
    leafColor2: 'tLeafColor2',
    snow: 'tSnow',
    fruit: 'tFruit',
    fruitKind: 'tFruitKind',
    fruitColor: 'tFruitColor',
    season: 'tSeason',
  });

  const trunkLen = ov?.tTrunkLen ?? 3.4;
  const trunkRad = ov?.tTrunkRad ?? 0.18;
  const leafSize = ov?.tLeafSize ?? 0.65;
  const age = ov?.tAge ?? 1;

  const gi = createGeoNode('group_input', { x: -320, y: 120 }, { id: 'gi' });
  const skel = createGeoNode('tree_skeleton', { x: -20, y: 120 }, {
    id: 'skel',
    params: { preset, levels: 2, trunkLen, trunkRad, age, seed, ...skelOverrides },
  });
  const bark = createGeoNode('tree_bark', { x: 300, y: 0 }, {
    id: 'bark',
    params: { barkStyle: 'brown', barkTint: '', ...barkOverrides },
  });
  const canopy = createGeoNode('tree_canopy', { x: 300, y: 240 }, {
    id: 'canopy',
    params: { style, leafSize, leafColor: '', leafColor2: '', ...canopyOverrides },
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

  const pinnedParams: GeoPinnedParam[] = [
    pin('skel', 'preset', 'Species & Trunk'),
    pin('skel', 'levels', 'Species & Trunk'),
    pin('skel', 'shape', 'Species & Trunk'),
    pin('skel', 'gnarl', 'Species & Trunk'),
    pin('skel', 'angle', 'Species & Trunk'),
    pin('skel', 'roots', 'Species & Trunk'),
    pin('bark', 'barkStyle', 'Bark'),
    pin('bark', 'barkTint', 'Bark'),
    pin('bark', 'radial', 'Bark'),
    pin('bark', 'flutes', 'Bark'),
    pin('canopy', 'style', 'Canopy & Seasons'),
    pin('canopy', 'canopy', 'Canopy & Seasons'),
    pin('canopy', 'leafColor', 'Canopy & Seasons'),
    pin('canopy', 'leafColor2', 'Canopy & Seasons'),
    pin('canopy', 'leafDensity', 'Canopy & Seasons'),
    pin('canopy', 'snow', 'Canopy & Seasons'),
    pin('canopy', 'fruit', 'Canopy & Seasons'),
    pin('canopy', 'season', 'Canopy & Seasons'),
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
    pinnedParams.push(
      pin('tbark', 'barkType', 'Bark', 'Bark Type'),
      pin('tbark', 'cols', 'Bark', 'Furrow Columns'),
      pin('tbark', 'lichen', 'Bark', 'Lichen'),
      pin('tnorm', 'strength', 'Bark', 'Normal Strength')
    );
  }

  return {
    exposedInputs: [
      { id: 'trunk_len', label: 'Trunk Length', type: 'float', default: trunkLen, min: 0.8, max: 10, step: 0.1 },
      { id: 'trunk_rad', label: 'Trunk Radius', type: 'float', default: trunkRad, min: 0.04, max: 0.8, step: 0.01 },
      { id: 'leaf_size', label: 'Leaf Size', type: 'float', default: leafSize, min: 0.15, max: 2.0, step: 0.05 },
      { id: 'age', label: 'Age', type: 'float', default: age, min: 0.15, max: 1, step: 0.05 },
    ],
    pinnedParams,
    nodes,
    edges,
  };
}

export interface ModularRockOpts {
  preset?: string;
  style?: 'cards' | 'lowpoly' | 'stylized';
  seed?: number;
  withProceduralTex?: boolean;
  overrides?: Partial<ForgeParams>;
}

export function buildModularRockGraph(opts: ModularRockOpts = {}): GeoGraphData {
  const preset = opts.preset || 'Boulder';
  const style = opts.style || 'lowpoly';
  const seed = Math.floor(opts.seed ?? 1);
  const withTex = Boolean(opts.withProceduralTex);
  const ov = opts.overrides;

  const shapeOverrides = pickOverrides(ov, {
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
    color: 'rColor',
  });
  const surfOverrides = pickOverrides(ov, {
    mossColor: 'rMossColor',
    mossHeight: 'rMossHeight',
    topColor: 'rTopColor',
    topAmt: 'rTop',
    edgeWear: 'rEdge',
  });

  // River rocks lay their moss as part of the shape, so it is set there
  const river = isRiverForm(ov?.rKind ?? ROCK_PRESETS[preset]?.rKind ?? 'faceted');
  const rockSize = ov?.rSize ?? (river ? (ROCK_PRESETS[preset]?.rSize ?? 1.6) : 1.6);
  const moss = river ? 0 : (ov?.rMoss ?? 0.3);
  const snow = ov?.tSnow ?? 0;

  const gi = createGeoNode('group_input', { x: -300, y: 120 }, { id: 'gi' });
  const shape = createGeoNode('rock_shape', { x: -10, y: 120 }, {
    id: 'rshape',
    params: { preset, style, size: rockSize, seed, color: '', ...shapeOverrides, ...(river ? { riverMoss: ov?.rMoss ?? ROCK_PRESETS[preset]?.rMoss ?? 0.7 } : {}) },
  });
  const surf = createGeoNode('rock_surface', { x: 300, y: 120 }, {
    id: 'rsurf',
    params: { moss, snow, mossColor: '#5c7c32', mossHeight: 0.45, ...surfOverrides },
  });
  const out = createGeoNode('group_output', { x: 600, y: 120 }, { id: 'out' });

  const nodes = [gi, shape, surf, out];
  const edges = [
    medge('gi', 'rock_size', 'rshape', 'size'),
    ...(river ? [] : [medge('gi', 'moss', 'rsurf', 'moss')]),
    medge('gi', 'snow', 'rsurf', 'snow'),
    medge('rshape', 'geometry', 'rsurf', 'geometry'),
    medge('rsurf', 'geometry', 'out', 'geometry'),
  ];

  const pinnedParams: GeoPinnedParam[] = [
    pin('rshape', 'preset', 'Shape'),
    pin('rshape', 'style', 'Shape'),
    pin('rshape', 'kind', 'Shape'),
    pin('rshape', 'planes', 'Shape'),
    pin('rshape', 'cracks', 'Shape'),
    pin('rshape', 'strata', 'Shape'),
    pin('rshape', 'count', 'Shape'),
    pin('rsurf', 'mossColor', 'Surface'),
    pin('rsurf', 'mossHeight', 'Surface'),
    pin('rsurf', 'topColor', 'Surface'),
    pin('rsurf', 'topAmt', 'Surface'),
    pin('rsurf', 'edgeWear', 'Surface'),
    ...(river ? [pin('rshape', 'riverMoss', 'Shape')] : []),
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
    pinnedParams.push(
      pin('tnoise', 'scale', 'Surface', 'Noise Scale'),
      pin('tramp', 'ramp', 'Surface', 'Stone Ramp'),
      pin('tnorm', 'strength', 'Surface', 'Normal Strength')
    );
  }

  return {
    exposedInputs: [
      { id: 'rock_size', label: 'Size', type: 'float', default: rockSize, min: 0.3, max: 6, step: 0.1 },
      ...(river ? [] : [{ id: 'moss', label: 'Moss', type: 'float' as const, default: moss, min: 0, max: 1, step: 0.05 }]),
      { id: 'snow', label: 'Snow', type: 'float', default: snow, min: 0, max: 1, step: 0.05 },
    ],
    pinnedParams,
    nodes,
    edges,
  };
}

export interface ModularSimpleOpts {
  preset?: string;
  style?: 'cards' | 'lowpoly' | 'stylized';
  seed?: number;
  overrides?: Partial<ForgeParams>;
}

export function buildModularBushGraph(opts: ModularSimpleOpts = {}): GeoGraphData {
  const seed = Math.floor(opts.seed ?? 1);
  const ov = opts.overrides;

  const size = ov?.bRxz ? Number((ov.bRxz / 0.72).toFixed(2)) : 0.85;
  const clusters = Math.max(4, Math.min(40, Math.round(ov?.tBlobs ?? 14)));
  const stems = 6;
  const leafColor = ov?.tLeafColor || '#2f6128';
  const leafColor2 = ov?.tLeafColor2 || '#6fa33c';

  const form = ov?.bForm ?? BUSH_PRESETS[opts.preset || '']?.bForm;
  if (!ov?.kit && form === 'fern' && opts.style !== 'cards') {
    return buildModularGrassGraph({ ...opts, preset: 'Fern mound', overrides: {
      gCount: Math.max(4, Math.round((ov?.bCount ?? 90) / 7)), gRadius: (ov?.bRxz ?? 0.85) * 0.12,
      gHMax: (ov?.bRxz ?? 0.85) * 1.28, gWidth: 0.06, gBend: 76,
      gColor: ov?.tLeafColor ?? '#3b7a2a', gColor2: ov?.tLeafColor2 ?? '#99cc55',
    } });
  }
  // Keep the solid hedge profile and precisely aligned ends on conversion.
  if (ov?.kit || (form && form !== 'shrub' && form !== 'fern' && opts.style !== 'cards')) {
    const bush = createGeoNode('jforge_bush', { x: 60, y: 80 }, { id: 'bush', params: { preset: opts.preset || 'Shrub', style: opts.style || 'stylized', seed } });
    const out = createGeoNode('group_output', { x: 360, y: 80 }, { id: 'out' });
    return {
      exposedInputs: [],
      pinnedParams: [pin('bush', 'preset', 'Bush'), pin('bush', 'style', 'Bush'), pin('bush', 'season', 'Bush'), pin('bush', 'scale', 'Bush')],
      nodes: [bush, out],
      edges: [medge('bush', 'geometry', 'out', 'geometry')],
    };
  }

  const gi = createGeoNode('group_input', { x: -340, y: 120 }, { id: 'gi' });
  const shrub = createGeoNode('shrub_frame', { x: -40, y: 80 }, {
    id: 'shrub',
    params: {
      size,
      stems,
      clusters,
      seed,
      shape: 'rounded',
      shellBias: ov?.bShell ?? 0.65,
      blobSize: 0.4,
      lump: 0.3,
      leafColor,
      leafColor2,
      woodColor: '#4e3824',
    },
  });
  const berry = createGeoNode('flower_head', { x: -40, y: 400 }, {
    id: 'berry',
    params: {
      kind: 'clover',
      size: 0.09,
      petals: 6,
      petalColor: (ov?.tFruit ?? 0) > 0 ? '#c83a34' : '#e6a8b8',
      centerColor: '#3f6e2e',
      droop: 0,
      seed,
    },
  });
  const inst = createGeoNode('instance_on_points', { x: 280, y: 260 }, {
    id: 'inst',
    params: { alignToNormal: true, scale: 1.0 },
  });
  const join = createGeoNode('join_geometry', { x: 560, y: 120 }, { id: 'join' });
  const out = createGeoNode('group_output', { x: 800, y: 120 }, { id: 'out' });

  return {
    exposedInputs: [
      { id: 'size', label: 'Size', type: 'float', default: size, min: 0.25, max: 3, step: 0.05 },
      { id: 'clusters', label: 'Clusters', type: 'int', default: clusters, min: 4, max: 40, step: 1 },
      { id: 'stems', label: 'Woody Stems', type: 'int', default: stems, min: 0, max: 18, step: 1 },
    ],
    pinnedParams: [
      pin('shrub', 'shape', 'Shrub'),
      pin('shrub', 'shellBias', 'Shrub'),
      pin('shrub', 'blobSize', 'Shrub'),
      pin('shrub', 'leafColor', 'Colors'),
      pin('shrub', 'leafColor2', 'Colors'),
      pin('shrub', 'woodColor', 'Colors'),
      pin('berry', 'kind', 'Accents'),
      pin('berry', 'petalColor', 'Accents'),
    ],
    nodes: [gi, shrub, berry, inst, join, out],
    edges: [
      medge('gi', 'size', 'shrub', 'size'),
      medge('gi', 'clusters', 'shrub', 'clusters'),
      medge('gi', 'stems', 'shrub', 'stems'),
      medge('shrub', 'shellPoints', 'inst', 'points'),
      medge('berry', 'geometry', 'inst', 'instance'),
      medge('shrub', 'stems', 'join', 'geometry'),
      medge('shrub', 'foliage', 'join', 'geometry'),
      medge('inst', 'geometry', 'join', 'geometry'),
      medge('join', 'geometry', 'out', 'geometry'),
    ],
  };
}

/** Grass that keeps its kit node: it has a kit, or is a patch only a kit can make. */
const isKitGrass = (p: Partial<ForgeParams>) => !!p.kit || (!!p.kitPatch && p.kitPatch !== 'grass');

export function buildModularGrassGraph(opts: ModularSimpleOpts = {}): GeoGraphData {
  const preset = opts.preset || 'Meadow';
  const style = opts.style || 'lowpoly';
  const seed = Math.floor(opts.seed ?? 1);
  const ov = opts.overrides;

  // Keep jforge_grass for plant kits so kit atlases & kit controls continue working seamlessly.
  if (ov && isKitGrass(ov)) {
    // A patch of its own kind is sized by the kit settings, not by blades
    const patch = !!ov.kitPatch && ov.kitPatch !== 'grass';
    const grassOverrides = pickOverrides(ov, {
      color: 'gColor',
      color2: 'gColor2',
      radius: 'gRadius',
      width: 'gWidth',
      lean: 'gLean',
      bend: 'gBend',
    });
    const blades = ov?.gCount ?? 28;
    const height = ov?.gHMax ? Number((ov.gHMax / 1.15).toFixed(2)) : 0.45;
    const gi = createGeoNode('group_input', { x: -240, y: 80 }, { id: 'gi' });
    const grass = createGeoNode('jforge_grass', { x: 60, y: 80 }, {
      id: 'grass',
      params: { preset, style, count: blades, height, seed, color: '', ...grassOverrides },
    });
    const out = createGeoNode('group_output', { x: 360, y: 80 }, { id: 'out' });
    return {
      exposedInputs: [
        ...(patch
          ? []
          : [
              { id: 'blades', label: 'Blades', type: 'int' as const, default: blades, min: 4, max: 120, step: 1 },
              { id: 'height', label: 'Height', type: 'float' as const, default: height, min: 0.1, max: 2, step: 0.02 },
            ]),
      ],
      pinnedParams: patch
        ? [pin('grass', 'preset', 'Patch'), pin('grass', 'style', 'Patch')]
        : [
            pin('grass', 'preset', 'Blades'),
            pin('grass', 'style', 'Blades'),
            pin('grass', 'radius', 'Blades'),
            pin('grass', 'width', 'Blades'),
            pin('grass', 'lean', 'Blades'),
            pin('grass', 'bend', 'Blades'),
            pin('grass', 'color', 'Color'),
            pin('grass', 'color2', 'Color'),
          ],
      nodes: [gi, grass, out],
      edges: [
        ...(patch ? [] : [medge('gi', 'blades', 'grass', 'count'), medge('gi', 'height', 'grass', 'height')]),
        medge('grass', 'geometry', 'out', 'geometry'),
      ],
    };
  }

  const fern = preset === 'Fern mound';
  const reed = (ov?.gForm ?? GRASS_PRESETS[preset]?.gForm) === 'reed' && style !== 'cards';
  const blades = Math.max(4, Math.min(160, Math.round(ov?.gCount ?? 32)));
  const height = ov?.gHMax ? Number((ov.gHMax / 1.15).toFixed(2)) : 0.55;
  const bend = reed ? (ov?.gBend ?? 48) * 0.45 : ov?.gBend ?? 28;
  const radius = ov?.gRadius ?? 0.3;

  const gi = createGeoNode('group_input', { x: -460, y: 120 }, { id: 'gi' });
  const blade = createGeoNode('grass_blade', { x: -180, y: 40 }, {
    id: 'blade',
    params: {
      kind: fern ? 'fern' : reed ? 'reed' : 'blade',
      height,
      width: ov?.gWidth ?? 0.055,
      bend,
      twist: 8,
      colorBase: ov?.gColor || '#2c5a22',
      colorTip: ov?.gColor2 || '#8ac044',
      segments: fern ? 9 : reed ? 6 : 4,
      leaflets: 9,
      taper: reed ? 0.6 : 0.92,
      fold: 0.35,
    },
  });
  const flower = createGeoNode('flower_head', { x: -180, y: 340 }, {
    id: 'flower',
    params: {
      kind: reed ? 'cattail' : 'daisy',
      size: reed ? 0.11 : 0.095,
      petals: 7,
      petalColor: '#f5efe0',
      centerColor: reed ? '#743e23' : '#e0a928',
      droop: 12,
      seed,
    },
  });
  const instFlw = createGeoNode('instance_on_points', { x: 100, y: 240 }, {
    id: 'inst_flw',
    params: { alignToNormal: true, scale: 1.0 },
  });
  const stalk = createGeoNode('join_geometry', { x: 340, y: 200 }, { id: 'stalk' });
  const clump = createGeoNode('grass_clump', { x: 600, y: 100 }, {
    id: 'clump',
    params: {
      count: blades,
      radius,
      splay: fern ? 41 : reed ? 12 : 26,
      accentRatio: fern ? 0 : reed ? 0.32 : 0.18,
      heightVar: 0.28,
      edgeFalloff: 0.25,
      colorJitter: 0.12,
      realize: true,
      seed,
    },
  });
  const wind = createGeoNode('foliage_wind', { x: 880, y: 100 }, {
    id: 'wind',
    params: { strength: 0.28, windAngle: 25, turbulence: 0.22, trampleRadius: 0.75 },
  });
  const out = createGeoNode('group_output', { x: 1140, y: 100 }, { id: 'out' });

  return {
    exposedInputs: [
      { id: 'blades', label: 'Blades', type: 'int', default: blades, min: 4, max: 160, step: 1 },
      { id: 'height', label: 'Height', type: 'float', default: height, min: 0.1, max: 2, step: 0.02 },
      { id: 'bend', label: 'Bend', type: 'float', default: bend, min: -40, max: 90, step: 1 },
    ],
    pinnedParams: [
      pin('blade', 'kind', 'Blade'),
      pin('blade', 'colorBase', 'Blade'),
      pin('blade', 'colorTip', 'Blade'),
      pin('flower', 'kind', 'Flower'),
      pin('flower', 'petalColor', 'Flower'),
      pin('clump', 'radius', 'Clump'),
      pin('clump', 'splay', 'Clump'),
      pin('clump', 'accentRatio', 'Clump'),
      pin('wind', 'strength', 'Wind'),
      pin('wind', 'windAngle', 'Wind'),
    ],
    nodes: [gi, blade, flower, instFlw, stalk, clump, wind, out],
    edges: [
      medge('gi', 'blades', 'clump', 'count'),
      medge('gi', 'height', 'blade', 'height'),
      medge('gi', 'bend', 'blade', 'bend'),
      medge('blade', 'tip', 'inst_flw', 'points'),
      medge('flower', 'geometry', 'inst_flw', 'instance'),
      medge('blade', 'geometry', 'stalk', 'geometry'),
      medge('inst_flw', 'geometry', 'stalk', 'geometry'),
      medge('blade', 'geometry', 'clump', 'blade'),
      medge('stalk', 'geometry', 'clump', 'accent'),
      medge('clump', 'geometry', 'wind', 'geometry'),
      medge('wind', 'geometry', 'out', 'geometry'),
    ],
  };
}

export function buildCustomLeafTreeGraph(opts: ModularTreeOpts = {}): GeoGraphData {
  const preset = opts.preset || 'Oak';
  const style = opts.style || 'cards';
  const seed = Math.floor(opts.seed ?? 1);

  const gi = createGeoNode('group_input', { x: -380, y: 120 }, { id: 'gi' });
  const sketch = createGeoNode('branch_sketch', { x: -80, y: 120 }, {
    id: 'bsketch',
    label: 'Branch Sketch',
    params: { preset, levels: 2, depthSwing: 0.5, strokesJson: '[]', trunkRad: 0.18, age: 1, seed },
  });
  const texBark = createGeoNode('tex_bark', { x: -380, y: -240 }, {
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
      lichen: 0.1,
      lichenColor: '#6f8a3a',
      seed,
    },
  });
  const barkNorm = createGeoNode('tex_normal', { x: -80, y: -140 }, {
    id: 'tnorm',
    label: 'Bark Normal',
    params: { strength: 5.0, invertY: 'no' },
  });
  const barkMat = createGeoNode('pbr_material', { x: 220, y: -220 }, {
    id: 'bmat',
    label: 'Bark PBR',
    params: { res: '256', filter: 'linear', roughnessVal: 0.88, metalness: 0 },
  });
  const bark = createGeoNode('tree_bark', { x: 520, y: -20 }, {
    id: 'bark',
    params: { barkStyle: 'brown', barkTint: '' },
  });
  const clump = createGeoNode('tex_leaf_clump', { x: -80, y: 400 }, {
    id: 'tclump',
    label: 'Leaf Clump',
    params: { seed },
  });
  const atlas = createGeoNode('sprite_atlas', { x: 220, y: 400 }, {
    id: 'atlas',
    label: 'Sprite Atlas',
    params: { src: '', alphaCut: 0.45, doubleSide: true, filter: 'linear', res: '256' },
  });
  const canopy = createGeoNode('tree_canopy', { x: 520, y: 240 }, {
    id: 'canopy',
    params: { style, leafSize: 0.72, leafColor: '', leafColor2: '' },
  });
  const join = createGeoNode('join_geometry', { x: 800, y: 120 }, { id: 'join' });
  const out = createGeoNode('group_output', { x: 1040, y: 120 }, { id: 'out' });

  return {
    exposedInputs: [
      { id: 'trunk_rad', label: 'Trunk Radius', type: 'float', default: 0.18, min: 0.04, max: 0.8, step: 0.01 },
      { id: 'leaf_size', label: 'Leaf Size', type: 'float', default: 0.72, min: 0.15, max: 2.0, step: 0.05 },
      { id: 'age', label: 'Age', type: 'float', default: 1, min: 0.15, max: 1, step: 0.05 },
    ],
    pinnedParams: [
      pin('bsketch', 'preset', 'Sketch & Trunk'),
      pin('bsketch', 'levels', 'Sketch & Trunk'),
      pin('bsketch', 'depthSwing', 'Sketch & Trunk'),
      pin('tbark', 'barkType', 'Bark'),
      pin('tnorm', 'strength', 'Bark', 'Normal Strength'),
      pin('atlas', 'alphaCut', 'Foliage'),
      pin('atlas', 'filter', 'Foliage'),
      pin('canopy', 'style', 'Foliage'),
      pin('canopy', 'snow', 'Foliage'),
      pin('canopy', 'season', 'Foliage'),
    ],
    nodes: [gi, sketch, texBark, barkNorm, barkMat, bark, clump, atlas, canopy, join, out],
    edges: [
      medge('gi', 'trunk_rad', 'bsketch', 'trunkRad'),
      medge('gi', 'age', 'bsketch', 'age'),
      medge('gi', 'leaf_size', 'canopy', 'leafSize'),
      medge('tbark', 'out', 'bmat', 'albedo'),
      medge('tbark', 'height', 'tnorm', 'in'),
      medge('tnorm', 'out', 'bmat', 'normal'),
      medge('bmat', 'material', 'bark', 'material'),
      medge('bsketch', 'skeleton', 'bark', 'skeleton'),
      medge('bsketch', 'skeleton', 'canopy', 'skeleton'),
      medge('tclump', 'out', 'atlas', 'in'),
      medge('atlas', 'material', 'canopy', 'material'),
      medge('bark', 'geometry', 'join', 'geometry'),
      medge('canopy', 'geometry', 'join', 'geometry'),
      medge('join', 'geometry', 'out', 'geometry'),
    ],
  };
}

export function buildModularGraphForMode(
  mode: 'tree' | 'rock' | 'bush' | 'grass',
  opts: { preset?: string; style?: 'cards' | 'lowpoly' | 'stylized'; seed?: number; overrides?: Partial<ForgeParams> } = {}
): GeoGraphData {
  if (mode === 'tree') return buildModularTreeGraph(opts);
  if (mode === 'rock') return buildModularRockGraph(opts);
  if (mode === 'bush') return buildModularBushGraph(opts);
  return buildModularGrassGraph(opts);
}

/** Values of `now` that differ from what the preset gives; these must survive a conversion to nodes. */
function changedFrom(
  stock: Partial<ForgeParams>,
  now: ForgeParams,
  always: (keyof ForgeParams)[] = []
): Record<string, any> {
  const out: Record<string, any> = {};
  for (const k of new Set([...Object.keys(stock), ...always]) as Set<keyof ForgeParams>) {
    if (now[k] === undefined) continue;
    if (always.includes(k) || JSON.stringify(now[k]) !== JSON.stringify(stock[k])) out[k] = JSON.parse(JSON.stringify(now[k]));
  }
  return out;
}

/**
 * The node graph of a classic asset, with all of its settings. The common ones become node params; the
 * rest travel in the main node's `classic` param (see GeoClassicBase).
 */
export function buildModularGraphFromAsset(
  mode: 'tree' | 'rock' | 'bush' | 'grass',
  preset: string,
  params: ForgeParams
): GeoGraphData {
  const graph = buildModularGraphForMode(mode, { preset, style: params.style, seed: params.seed, overrides: params });
  const find = (type: string) => graph.nodes.find((n) => n.data.nodeType === type)?.data.params;
  const [main, defaults, presets, always] = (
    {
      tree: ['tree_skeleton', { ...TREE_DEFAULTS, ...KIT_DEFAULTS }, PRESETS, []],
      rock: ['rock_shape', { ...ROCK_DEFAULTS, ...KIT_DEFAULTS }, ROCK_PRESETS, []],
      bush: [find('jforge_bush') ? 'jforge_bush' : 'shrub_frame', { ...BUSH_DEFAULTS, ...SMALL_KIT_DEFAULTS }, BUSH_PRESETS, ['bRxz', 'bRy', 'bLift']],
      grass: [isKitGrass(params) ? 'jforge_grass' : 'grass_clump', { ...GRASS_DEFAULTS, ...SMALL_KIT_DEFAULTS }, GRASS_PRESETS, ['gHMin', 'gHMax']],
    } as Record<string, [string, Partial<ForgeParams>, Record<string, Partial<ForgeParams>>, (keyof ForgeParams)[]]>
  )[mode];
  const node = find(main);
  if (node) {
    // The evaluator adds the asset's own seed to the node's
    node.seed = 0;
    if (main === 'tree_skeleton' || main === 'rock_shape' || main === 'jforge_grass' || main === 'jforge_bush') {
      const ref = mode === 'grass' ? node.height : undefined;
      node.classic = {
        preset,
        params: changedFrom({ ...defaults, ...(presets[preset] || {}) }, params, always),
        ...(ref !== undefined ? { ref } : {}),
      };
    }
  }
  if (mode === 'tree' && params.style !== 'cards' && !params.tSolidTex) {
    // Plain-coloured trunks have their own segment count and colour
    const bark = find('tree_bark');
    if (bark) {
      bark.radial = params.style === 'lowpoly' ? params.tRadialLow : params.tRadialSty;
      bark.barkTint = '';
    }
  }
  return graph;
}

export interface LinkedSceneItem {
  assetId: string;
  name: string;
  mode: string;
  density?: number;
}

const LAYER_DEFAULTS: Record<string, { density: number; spacing: number; maxCount: number; minScale: number; maxScale: number; maxSlope: number; align: number; sink: number }> = {
  tree: { density: 3.5, spacing: 2.8, maxCount: 24, minScale: 0.78, maxScale: 1.25, maxSlope: 32, align: 0.08, sink: 0.08 },
  bush: { density: 6.5, spacing: 1.5, maxCount: 36, minScale: 0.75, maxScale: 1.3, maxSlope: 38, align: 0.25, sink: 0.06 },
  rock: { density: 4.5, spacing: 1.8, maxCount: 24, minScale: 0.65, maxScale: 1.45, maxSlope: 52, align: 0.45, sink: 0.12 },
  grass: { density: 24, spacing: 0.65, maxCount: 95, minScale: 0.75, maxScale: 1.35, maxSlope: 40, align: 0.55, sink: 0.04 },
};

/** Wrap a modular generator in a single editable source for its scatter layer. */
function biomeGroup(mode: 'tree' | 'rock', id: string, name: string, { preset, style, seed }: GeoGraphNode['data']['params']): GeoGroupDef {
  const overrides = mode === 'tree' ? PRESETS[preset] : ROCK_PRESETS[preset];
  const graph = buildModularGraphForMode(mode, { preset, style, seed, overrides });
  const output = graph.edges.find(e => e.target === 'out')!;
  return {
    id: 'biome_' + id, name,
    nodes: graph.nodes.filter(n => n.id !== 'gi' && n.id !== 'out'),
    edges: graph.edges.filter(e => e.source !== 'gi' && e.target !== 'out'),
    inputs: [],
    outputs: [{ id: 'geometry', label: 'Geometry', type: 'geometry', nodeId: output.source, port: output.sourceHandle }],
  };
}

/** Repair only the obsolete placeholders emitted by the biome templates.
 * Preserve existing connections, position and mute state. */
export function upgradeBiomeSource(node: GeoGraphNode): GeoGraphNode {
  const { nodeType, params, label } = node.data;
  if (nodeType !== 'jforge_tree' && nodeType !== 'jforge_rock') return node;
  if (!/^src_\d+$/.test(node.id) || !params?.preset || Object.keys(params).some(k => !['preset', 'style', 'seed'].includes(k))) return node;
  const group = biomeGroup(nodeType === 'jforge_tree' ? 'tree' : 'rock', node.id, label || params.preset, params);
  return { ...node, data: { ...node.data, nodeType: 'geo_group', params: {}, group } };
}

export function buildBiomeSceneGraph(
  biomeKey: string,
  linkedItems?: LinkedSceneItem[],
  compact = false
): GeoGraphData {
  const biome = BIOMES.find((b) => b.key === biomeKey) || BIOMES[0];
  const terrainHeight = biome.terrain?.height ?? 2.4;
  const terrainRough = biome.terrain?.rough ?? 0.45;
  const terrainColor = biome.terrain?.color || '#4b6333';
  const terrainColor2 = biome.terrain?.color2 || '#72613b';
  const terrainVariation = biome.terrain?.variation ?? 0.55;
  const defaultSeason = biome.season ?? 0;
  const defaultSnow = biome.key.includes('winter') ? 0.65 : 0;

  const gi = createGeoNode('group_input', { x: -420, y: 120 }, { id: 'gi' });
  const terrain = createGeoNode('scene_terrain', { x: -120, y: -120 }, {
    id: 'terrain',
    label: `${biome.label} Terrain`,
    params: {
      res: 44,
      color: terrainColor,
      color2: terrainColor2,
      variation: terrainVariation,
      rough: terrainRough,
      edgeFalloff: 0.14,
      seed: 1,
    },
  });

  const nodes = [gi, terrain];
  const edges: GeoGraphEdge[] = [
    medge('gi', 'terrain_size', 'terrain', 'size'),
    medge('gi', 'terrain_height', 'terrain', 'height'),
  ];
  const pinnedParams: GeoPinnedParam[] = [
    pin('terrain', 'color', 'Terrain', 'Primary Color'),
    pin('terrain', 'color2', 'Terrain', 'Secondary Color'),
    pin('terrain', 'variation', 'Terrain', 'Variation'),
    pin('terrain', 'res', 'Terrain', 'Resolution'),
  ];

  const sourceList = linkedItems && linkedItems.length > 0
    ? linkedItems.slice(0, 6).map((it, idx) => ({
        isLinked: true as const,
        assetId: it.assetId,
        name: it.name,
        mode: it.mode,
        preset: '',
        seed: idx + 1,
        density: it.density,
      }))
    : biome.items.slice(0, compact ? 2 : 6).map((it, idx) => ({
        isLinked: false as const,
        assetId: '',
        name: it.name,
        mode: it.mode,
        preset: it.preset,
        seed: it.seed ?? idx + 1,
        density: undefined,
      }));

  const join = createGeoNode('join_geometry', { x: 640, y: 120 }, { id: 'join' });
  const climate = createGeoNode('scene_season', { x: 900, y: 120 }, {
    id: 'climate',
    label: 'Season / Climate',
    params: {
      season: defaultSeason,
      snow: defaultSnow,
      autumnHue: '#c86a24',
      snowColor: '#eef4fa',
      snowSlope: 0.55,
    },
  });
  const out = createGeoNode('group_output', { x: 1160, y: 120 }, { id: 'out' });

  edges.push(medge('terrain', 'geometry', 'join', 'geometry'));

  sourceList.forEach((item, idx) => {
    const y = compact ? 360 + idx * 540 : 80 + idx * 175;
    const srcId = `src_${idx}`;
    const scId = `sc_${idx}`;
    const modeKey = item.mode === 'rock' || item.mode === 'bush' || item.mode === 'grass' ? item.mode : 'tree';
    const d = LAYER_DEFAULTS[modeKey];

    const source = { id: srcId, label: item.name };
    const params = { preset: item.preset, style: 'lowpoly', seed: item.seed };
    const position = { x: -120, y };
    const srcNode = item.isLinked
      ? createGeoNode('jforge_asset', position, { ...source, params: { assetId: item.assetId } })
      : modeKey === 'tree' || modeKey === 'rock'
        ? createGeoNode('geo_group', position, { ...source, group: biomeGroup(modeKey, srcId, item.name, params) })
        : createGeoNode(`jforge_${modeKey}`, position, { ...source, params });

    const scatter = createGeoNode('scene_scatter', { x: 260, y }, {
      id: scId,
      label: `${item.name} Layer`,
      params: {
        enabled: true,
        density: item.density ?? d.density,
        minScale: d.minScale,
        maxScale: d.maxScale,
        spacing: d.spacing,
        maxSlope: d.maxSlope,
        align: d.align,
        sink: d.sink,
        clump: 0.3,
        clumpScale: 8,
        minHeight: -10,
        maxHeight: 20,
        maxCount: compact ? 4 : d.maxCount,
        seed: item.seed + idx * 13,
      },
    });

    nodes.push(srcNode, scatter);
    edges.push(
      medge('terrain', 'geometry', scId, 'terrain'),
      medge(srcId, 'geometry', scId, 'asset'),
      medge(scId, 'geometry', 'join', 'geometry')
    );

    pinnedParams.push(
      pin(scId, 'enabled', 'Layers', item.name),
      pin(scId, 'maxCount', 'Layers', `${item.name} Count`)
    );
  });

  nodes.push(join, climate, out);
  edges.push(
    medge('join', 'geometry', 'climate', 'geometry'),
    medge('gi', 'season', 'climate', 'season'),
    medge('gi', 'snow', 'climate', 'snow'),
    medge('climate', 'geometry', 'out', 'geometry')
  );

  pinnedParams.push(
    pin('climate', 'snowSlope', 'Climate', 'Snow Slope'),
    pin('climate', 'autumnHue', 'Climate', 'Autumn Tint')
  );

  return {
    kind: 'scene',
    exposedInputs: [
      { id: 'terrain_size', label: 'Terrain Size', type: 'float', default: compact ? 14 : 22, min: 8, max: 64, step: 2 },
      { id: 'terrain_height', label: 'Terrain Height', type: 'float', default: terrainHeight, min: 0, max: 12, step: 0.25 },
      { id: 'season', label: 'Season', type: 'float', default: defaultSeason, min: 0, max: 1, step: 0.05 },
      { id: 'snow', label: 'Snow', type: 'float', default: defaultSnow, min: 0, max: 1, step: 0.05 },
    ],
    pinnedParams,
    nodes,
    edges,
  };
}

export function buildForestPathSceneGraph(): GeoGraphData {
  const base = buildBiomeSceneGraph('forest');
  const maskUrl = buildDefaultPathMaskDataUrl(128);
  const pathMask = createGeoNode('scene_mask_paint', { x: -120, y: -380 }, {
    id: 'pathmask',
    label: 'Forest Trail Mask',
    params: {
      mode: 'exclude',
      threshold: 0.35,
      maskDataUrl: maskUrl,
    },
  });

  const nodes = [...base.nodes, pathMask];
  const edges = [...base.edges, medge('gi', 'terrain_size', 'pathmask', 'size')];
  for (const scId of ['sc_0', 'sc_1', 'sc_2', 'sc_3']) {
    if (base.nodes.some((n) => n.id === scId)) {
      edges.push(medge('pathmask', 'selection', scId, 'selection'));
    }
  }
  const pinnedParams = [
    pin('pathmask', 'mode', 'Trail Mask', 'Mask Mode'),
    pin('pathmask', 'threshold', 'Trail Mask', 'Trail Threshold'),
    ...(base.pinnedParams || []),
  ];

  return {
    ...base,
    kind: 'scene',
    nodes,
    edges,
    pinnedParams,
  };
}

export function buildGroupSceneGraph(
  _groupName: string,
  members: LinkedSceneItem[],
  scatter = false
): GeoGraphData {
  if (scatter) {
    return buildBiomeSceneGraph('forest', members);
  }
  const nodes = [];
  const edges: GeoGraphEdge[] = [];
  const arrange = createGeoNode('scene_arrange', { x: 260, y: 120 }, {
    id: 'arrange',
    label: 'Arrange Group',
    params: { layout: 'row', spacing: 3.0, seed: 1 },
  });
  const out = createGeoNode('group_output', { x: 560, y: 120 }, { id: 'out' });

  members.forEach((m, idx) => {
    const srcId = `src_${idx}`;
    const node = createGeoNode('jforge_asset', { x: -120, y: idx * 140 }, {
      id: srcId,
      label: m.name,
      params: { assetId: m.assetId },
    });
    nodes.push(node);
    edges.push(medge(srcId, 'geometry', 'arrange', 'geometry'));
  });

  nodes.push(arrange, out);
  edges.push(medge('arrange', 'geometry', 'out', 'geometry'));

  return {
    kind: 'scene',
    exposedInputs: [],
    pinnedParams: [
      pin('arrange', 'layout', 'Group Layout', 'Layout'),
      pin('arrange', 'spacing', 'Group Layout', 'Spacing'),
    ],
    nodes,
    edges,
  };
}

export type MaterialTexturePreset = 'oak_bark' | 'mossy_stone' | 'forest_floor';

export function buildMaterialTextureGraph(preset: MaterialTexturePreset = 'oak_bark'): GeoGraphData {
  const isBark = preset === 'oak_bark';
  const isStone = preset === 'mossy_stone';

  const genNode = isBark
    ? createGeoNode('tex_bark', { x: -320, y: 120 }, {
        id: 'gen',
        label: 'Bark Generator',
        params: {
          barkType: 'furrowed',
          cols: 6,
          rows: 2,
          depth: 0.65,
          detail: 0.55,
          warp: 0.35,
          colorA: '#241810',
          colorB: '#59402d',
          colorC: '#8b6f54',
          variation: 0.45,
          lichen: 0.14,
          lichenColor: '#6f8a3a',
          seed: 1,
        },
      })
    : isStone
      ? createGeoNode('tex_voronoi', { x: -320, y: 120 }, {
          id: 'gen',
          label: 'Stone Cells',
          params: { scale: 6, jitter: 0.85, mode: 'f1', seed: 3 },
        })
      : createGeoNode('tex_simplex', { x: -320, y: 120 }, {
          id: 'gen',
          label: 'Floor Noise',
          params: { scale: 5, octaves: 5, persistence: 0.55, lacunarity: 2, seed: 7 },
        });

  const genOutPort = isBark ? 'height' : 'out';

  const rampStops = isBark
    ? '[[0,"#24170f"],[0.4,"#563b26"],[0.75,"#836447"],[1,"#a58c6c"]]'
    : isStone
      ? '[[0,"#353a3d"],[0.45,"#646c6f"],[0.75,"#838982"],[1,"#5f7f3e"]]'
      : '[[0,"#2d2116"],[0.4,"#4f3b24"],[0.75,"#596e35"],[1,"#789143"]]';

  const ramp = createGeoNode('tex_color_ramp', { x: -10, y: -120 }, {
    id: 'ramp',
    label: 'Albedo Ramp',
    params: { ramp: rampStops, interpolation: 'smooth' },
  });
  const norm = createGeoNode('tex_normal', { x: -10, y: 120 }, {
    id: 'norm',
    label: 'Normal Map',
    params: { strength: isStone ? 6.0 : 5.5, invertY: 'no' },
  });
  const ao = createGeoNode('tex_ao', { x: -10, y: 340 }, {
    id: 'ao',
    label: 'Ambient Occlusion',
    params: { radius: 8, strength: isStone ? 1.4 : 1.1 },
  });
  const pmat = createGeoNode('pbr_material', { x: 310, y: 100 }, {
    id: 'pmat',
    label: 'PBR Material',
    params: {
      res: '256',
      filter: 'linear',
      roughnessVal: isStone ? 0.82 : 0.9,
      metalness: 0,
    },
  });
  const preview = createGeoNode('material_preview', { x: 610, y: 120 }, {
    id: 'preview',
    label: 'Material Preview',
    params: { shape: 'sphere', tiling: 2, size: 1.8 },
  });
  const out = createGeoNode('group_output', { x: 900, y: 120 }, { id: 'out' });

  const surfacePins: GeoPinnedParam[] = isBark
    ? [
        pin('gen', 'barkType', 'Surface', 'Bark Type'),
        pin('gen', 'cols', 'Surface', 'Furrow Columns'),
        pin('gen', 'lichen', 'Surface', 'Lichen'),
        pin('norm', 'strength', 'Surface', 'Normal Strength'),
      ]
    : isStone
      ? [
          pin('gen', 'scale', 'Surface', 'Cell Scale'),
          pin('gen', 'jitter', 'Surface', 'Jitter'),
          pin('norm', 'strength', 'Surface', 'Normal Strength'),
        ]
      : [
          pin('gen', 'scale', 'Surface', 'Noise Scale'),
          pin('gen', 'octaves', 'Surface', 'Octaves'),
          pin('norm', 'strength', 'Surface', 'Normal Strength'),
        ];

  return {
    kind: 'texture',
    exposedInputs: [],
    pinnedParams: [
      pin('preview', 'shape', 'Preview', 'Preview Shape'),
      pin('preview', 'tiling', 'Preview', 'UV Tiling'),
      pin('pmat', 'res', 'Material', 'Resolution'),
      pin('pmat', 'filter', 'Material', 'Filter'),
      pin('pmat', 'roughnessVal', 'Material', 'Roughness'),
      pin('pmat', 'metalness', 'Material', 'Metalness'),
      ...surfacePins,
    ],
    nodes: [genNode, ramp, norm, ao, pmat, preview, out],
    edges: [
      medge('gen', genOutPort, 'ramp', 'in'),
      medge('gen', genOutPort, 'norm', 'in'),
      medge('gen', genOutPort, 'ao', 'in'),
      medge('ramp', 'out', 'pmat', 'albedo'),
      medge('norm', 'out', 'pmat', 'normal'),
      medge('ao', 'out', 'pmat', 'ao'),
      medge('gen', genOutPort, 'pmat', 'height'),
      medge('pmat', 'material', 'preview', 'material'),
      medge('preview', 'geometry', 'out', 'geometry'),
    ],
  };
}
