import {
  buildBiomeSceneGraph,
  buildCustomLeafTreeGraph,
  buildForestPathSceneGraph,
  buildMaterialTextureGraph,
  buildModularBushGraph,
  buildModularGrassGraph,
  buildModularRockGraph,
  buildModularTreeGraph,
} from './modularGraphs';
import { SURFACE_TEMPLATES, TEXTURE_TEMPLATES } from '../textureGraph';
import { textureRecordToGeoGraph } from './mixedTexture';
import { createGeoNode } from './nodes';
import { defaultMaterialInputValue, type GeoGraphData, type GeoGraphEdge } from './types';

let _edgeSeq = 1;
const edge = (
  source: string,
  sourceHandle: string,
  target: string,
  targetHandle: string
): GeoGraphEdge => ({
  id: `ge_${source}_${sourceHandle}_${target}_${targetHandle}_${_edgeSeq++}`,
  source,
  sourceHandle,
  target,
  targetHandle,
});

/** A Texture Maker template as an editable Studio material graph. */
function textureTemplateGraph(name: string): GeoGraphData {
  const { nodes, edges } = TEXTURE_TEMPLATES[name]();
  const graph = textureRecordToGeoGraph({ id: '', projectId: '', name, nodes, edges, thumb: null, created: 0, updated: 0 });
  const mat = graph.nodes.find((n) => n.data.nodeType === 'pbr_material');
  if (mat) mat.data.params = { ...mat.data.params, res: '512' };
  return graph;
}

const materials = {
  'Oak Bark Material': () => buildMaterialTextureGraph('oak_bark'),
  'Mossy Stone Material': () => buildMaterialTextureGraph('mossy_stone'),
  'Forest Floor Material': () => buildMaterialTextureGraph('forest_floor'),
  ...Object.fromEntries(SURFACE_TEMPLATES.map(name => [name + ' Material', () => textureTemplateGraph(name)])),
  'Wood Floor Material': () => textureTemplateGraph('Wood Floor'),
  'Wood Wall Material': () => textureTemplateGraph('Wood Wall'),
};

const scenes = {
  'Grove Scene': () => buildBiomeSceneGraph('forest', undefined, true),
  'Forest Scene': () => buildBiomeSceneGraph('forest'),
  'Forest Path Scene': () => buildForestPathSceneGraph(),
  'Alpine Scene': () => buildBiomeSceneGraph('alpine'),
  'Autumn Scene': () => buildBiomeSceneGraph('autumn'),
  'Desert Scene': () => buildBiomeSceneGraph('desert'),
  'Meadow Scene': () => buildBiomeSceneGraph('meadow'),
};

export const GEO_TEMPLATES: Record<string, () => GeoGraphData> = {
  'Modular Tree': () => buildModularTreeGraph({ preset: 'Oak', style: 'lowpoly', seed: 1 }),
  'Textured Tree': () => buildModularTreeGraph({ preset: 'Oak', style: 'lowpoly', seed: 1, withProceduralBark: true }),
  'Custom Leaf Tree': () => buildCustomLeafTreeGraph({ preset: 'Oak', style: 'cards', seed: 1 }),
  'Wind-Swept Ancient Tree': () => {
    const gi = createGeoNode('group_input', { x: -460, y: 120 }, { id: 'gi' });
    const skel = createGeoNode('tree_skeleton', { x: -200, y: 120 }, {
      id: 'skel',
      params: { preset: 'Oak', levels: 2, trunkLen: 3.6, trunkRad: 0.24, age: 1, seed: 7 },
    });
    const bend = createGeoNode('tree_bend', { x: 80, y: 120 }, {
      id: 'bend',
      params: { wind: 0.55, windAngle: 20, gravity: 0.08, twist: 18, gnarl: 0.14, minLevel: 0, exponent: 1.5, seed: 7 },
    });
    const prune = createGeoNode('tree_prune', { x: 340, y: 120 }, {
      id: 'prune',
      params: { chance: 0.28, trim: 0.08, minHeight: 0, maxHeight: 99, minLevel: 1, maxLevel: 3, keepStubs: true, stubFrac: 0.28, seed: 11 },
    });
    const roots = createGeoNode('tree_roots', { x: 600, y: 120 }, {
      id: 'roots',
      params: { count: 5, length: 1.8, thickness: 0.6, arch: 0.55, gnarl: 0.4, bury: 0.12, subRoots: 1, replace: true, seed: 7 },
    });
    const bark = createGeoNode('tree_bark', { x: 900, y: -120 }, {
      id: 'bark',
      params: { barkStyle: 'dark', barkTint: '', flutes: 4, fluteDepth: 0.16, twist: 25 },
    });
    const canopy = createGeoNode('tree_canopy', { x: 900, y: 120 }, {
      id: 'canopy',
      params: { style: 'lowpoly', leafSize: 0.65, leafColor: '#4e7d34', leafColor2: '#7a9e3e' },
    });
    const bpts = createGeoNode('tree_branch_points', { x: 900, y: 380 }, {
      id: 'bpts',
      params: { mode: 'tips', minLevel: 2, maxLevel: 3, density: 0.45, offsetAlong: 1, scaleMul: 1.4, seed: 13 },
    });
    const berry = createGeoNode('mesh_icosphere', { x: 900, y: 600 }, {
      id: 'berry',
      params: { radius: 0.08, subdivisions: 1 },
    });
    const bmat = createGeoNode('set_material', { x: 1140, y: 600 }, {
      id: 'bmat',
      params: { color: '#d98a3b', roughness: 0.55, metalness: 0 },
    });
    const inst = createGeoNode('instance_on_points', { x: 1180, y: 380 }, {
      id: 'inst',
      params: { alignToNormal: true, scale: 1 },
    });
    const join = createGeoNode('join_geometry', { x: 1460, y: 120 }, { id: 'join' });
    const out = createGeoNode('group_output', { x: 1700, y: 120 }, { id: 'out' });
    return {
      exposedInputs: [
        { id: 'wind', label: 'Wind Bend', type: 'float', default: 0.55, min: 0, max: 1.5, step: 0.05 },
        { id: 'prune', label: 'Prune Chance', type: 'float', default: 0.28, min: 0, max: 0.85, step: 0.02 },
        { id: 'roots', label: 'Root Count', type: 'int', default: 5, min: 0, max: 12, step: 1 },
      ],
      nodes: [gi, skel, bend, prune, roots, bark, canopy, bpts, berry, bmat, inst, join, out],
      edges: [
        edge('gi', 'wind', 'bend', 'wind'),
        edge('gi', 'prune', 'prune', 'chance'),
        edge('gi', 'roots', 'roots', 'count'),
        edge('skel', 'skeleton', 'bend', 'skeleton'),
        edge('bend', 'skeleton', 'prune', 'skeleton'),
        edge('prune', 'skeleton', 'roots', 'skeleton'),
        edge('roots', 'skeleton', 'bark', 'skeleton'),
        edge('roots', 'skeleton', 'canopy', 'skeleton'),
        edge('roots', 'skeleton', 'bpts', 'skeleton'),
        edge('berry', 'geometry', 'bmat', 'geometry'),
        edge('bpts', 'points', 'inst', 'points'),
        edge('bmat', 'geometry', 'inst', 'instance'),
        edge('bark', 'geometry', 'join', 'geometry'),
        edge('canopy', 'geometry', 'join', 'geometry'),
        edge('inst', 'geometry', 'join', 'geometry'),
        edge('join', 'geometry', 'out', 'geometry'),
      ],
    };
  },
  'Modular Rock': () => buildModularRockGraph({ preset: 'Boulder', style: 'lowpoly', seed: 3, withProceduralTex: true }),
  'Stratified Canyon Rock': () => {
    const gi = createGeoNode('group_input', { x: -520, y: 120 }, { id: 'gi' });
    const sphere = createGeoNode('mesh_icosphere', { x: -260, y: 120 }, {
      id: 'base',
      params: { radius: 0.95, subdivisions: 2 },
    });
    const frac = createGeoNode('rock_fracture', { x: -10, y: 120 }, {
      id: 'frac',
      params: { planes: 14, depth: 0.24, chips: 5, bevel: 0.06, flatTop: 0.14, flatBottom: true, seed: 3 },
    });
    const strata = createGeoNode('rock_strata', { x: 250, y: 120 }, {
      id: 'strata',
      params: { layers: 3.8, strength: 0.28, tilt: 10, sharpness: 0.62, noise: 0.32, bandColor: '#b36b43', bandAmt: 0.5, seed: 3 },
    });
    const erode = createGeoNode('rock_erode', { x: 520, y: 120 }, {
      id: 'erode',
      params: { cracks: 0.42, crackScale: 1.9, crackWidth: 0.18, wear: 0.18, darken: 0.62, wetLevel: -10, seed: 5 },
    });
    const pile = createGeoNode('rock_pile', { x: 790, y: 120 }, {
      id: 'pile',
      params: { count: 3, radius: 1.2, stackHeight: 0.4, pebbles: 14, scaleFalloff: 0.42, embed: 0.16, realize: true, seed: 7 },
    });
    const surf = createGeoNode('rock_surface', { x: 1060, y: 120 }, {
      id: 'surf',
      params: { moss: 0.18, snow: 0, edgeWear: 0.28, mossColor: '#6d7a36', mossHeight: 0.55 },
    });
    const out = createGeoNode('group_output', { x: 1320, y: 120 }, { id: 'out' });
    return {
      exposedInputs: [
        { id: 'strata', label: 'Strata Strength', type: 'float', default: 0.28, min: 0, max: 0.8, step: 0.02 },
        { id: 'cracks', label: 'Cracks', type: 'float', default: 0.42, min: 0, max: 1, step: 0.02 },
        { id: 'pebbles', label: 'Scree Pebbles', type: 'int', default: 14, min: 0, max: 40, step: 1 },
        { id: 'moss', label: 'Moss', type: 'float', default: 0.18, min: 0, max: 1, step: 0.05 },
      ],
      nodes: [gi, sphere, frac, strata, erode, pile, surf, out],
      edges: [
        edge('gi', 'strata', 'strata', 'strength'),
        edge('gi', 'cracks', 'erode', 'cracks'),
        edge('gi', 'pebbles', 'pile', 'pebbles'),
        edge('gi', 'moss', 'surf', 'moss'),
        edge('base', 'geometry', 'frac', 'geometry'),
        edge('frac', 'geometry', 'strata', 'geometry'),
        edge('strata', 'geometry', 'erode', 'geometry'),
        edge('erode', 'geometry', 'pile', 'rock'),
        edge('pile', 'geometry', 'surf', 'geometry'),
        edge('surf', 'geometry', 'out', 'geometry'),
      ],
    };
  },
  'Modular Bush': () => buildModularBushGraph({ preset: 'Rounded', style: 'lowpoly', seed: 2 }),
  'Modular Grass': () => buildModularGrassGraph({ preset: 'Meadow', style: 'lowpoly', seed: 5 }),
  'Wildflower Meadow Patch': () => {
    const gi = createGeoNode('group_input', { x: -460, y: 120 }, { id: 'gi' });
    const blade = createGeoNode('grass_blade', { x: -180, y: 0 }, {
      id: 'blade',
      params: { kind: 'blade', height: 0.65, width: 0.06, bend: 32, twist: 10, colorBase: '#285420', colorTip: '#93c84a', segments: 4, taper: 0.92, fold: 0.4 },
    });
    const flw = createGeoNode('flower_head', { x: -180, y: 320 }, {
      id: 'flw',
      params: { kind: 'bell', size: 0.11, petals: 6, petalColor: '#9b7ef2', centerColor: '#f2d45c', droop: 18, seed: 3 },
    });
    const inst = createGeoNode('instance_on_points', { x: 100, y: 220 }, {
      id: 'inst',
      params: { alignToNormal: true, scale: 1.0 },
    });
    const stalk = createGeoNode('join_geometry', { x: 340, y: 160 }, { id: 'stalk' });
    const clump = createGeoNode('grass_clump', { x: 600, y: 80 }, {
      id: 'clump',
      params: { count: 72, radius: 1.15, splay: 22, accentRatio: 0.24, heightVar: 0.34, edgeFalloff: 0.28, colorJitter: 0.16, realize: true, seed: 5 },
    });
    const stone = createGeoNode('rock_shape', { x: 600, y: 420 }, {
      id: 'stone',
      params: { preset: 'Boulder', style: 'lowpoly', size: 0.85, seed: 11 },
    });
    const wind = createGeoNode('foliage_wind', { x: 900, y: 80 }, {
      id: 'wind',
      params: { strength: 0.45, windAngle: 30, turbulence: 0.25, trampleRadius: 0.65 },
    });
    const join = createGeoNode('join_geometry', { x: 1180, y: 140 }, { id: 'join' });
    const out = createGeoNode('group_output', { x: 1420, y: 140 }, { id: 'out' });
    return {
      exposedInputs: [
        { id: 'count', label: 'Blade Count', type: 'int', default: 72, min: 10, max: 160, step: 2 },
        { id: 'wind', label: 'Wind Strength', type: 'float', default: 0.45, min: 0, max: 1.5, step: 0.05 },
        { id: 'trample', label: 'Stone Parting', type: 'float', default: 0.65, min: 0, max: 2, step: 0.05 },
      ],
      nodes: [gi, blade, flw, inst, stalk, clump, stone, wind, join, out],
      edges: [
        edge('gi', 'count', 'clump', 'count'),
        edge('gi', 'wind', 'wind', 'strength'),
        edge('gi', 'trample', 'wind', 'trampleRadius'),
        edge('blade', 'tip', 'inst', 'points'),
        edge('flw', 'geometry', 'inst', 'instance'),
        edge('blade', 'geometry', 'stalk', 'geometry'),
        edge('inst', 'geometry', 'stalk', 'geometry'),
        edge('blade', 'geometry', 'clump', 'blade'),
        edge('stalk', 'geometry', 'clump', 'accent'),
        edge('clump', 'geometry', 'wind', 'geometry'),
        edge('stone', 'geometry', 'wind', 'collider'),
        edge('wind', 'geometry', 'join', 'geometry'),
        edge('stone', 'geometry', 'join', 'geometry'),
        edge('join', 'geometry', 'out', 'geometry'),
      ],
    };
  },
  ...materials,
  ...scenes,
  'Mossy Rock': () => {
    const inp = createGeoNode('group_input', { x: -420, y: 60 }, { id: 'gi' });
    const rshape = createGeoNode('rock_shape', { x: -160, y: -40 }, {
      id: 'rshape',
      params: { preset: 'Boulder', style: 'lowpoly', size: 1.8, seed: 3 },
    });
    const rock = createGeoNode('rock_surface', { x: 100, y: -40 }, {
      id: 'rock',
      params: { moss: 0.45, snow: 0 },
    });
    const normal = createGeoNode('input_normal', { x: -160, y: 260 }, { id: 'nrm' });
    const sep = createGeoNode('separate_xyz', { x: 80, y: 260 }, { id: 'sep' });
    const cmp = createGeoNode('compare', { x: 320, y: 260 }, {
      id: 'cmp',
      params: { op: 'gt', b: 0.62 },
    });
    const dist = createGeoNode('distribute_points', { x: 560, y: 120 }, {
      id: 'dist',
      params: { mode: 'poisson', density: 28, distanceMin: 0.16, seed: 7 },
    });
    const gblade = createGeoNode('grass_blade', { x: 80, y: 460 }, {
      id: 'gblade',
      params: { height: 0.34, width: 0.045, bend: 24 },
    });
    const grass = createGeoNode('grass_clump', { x: 340, y: 460 }, {
      id: 'grass',
      params: { count: 20, radius: 0.16, splay: 28, realize: true, seed: 11 },
    });
    const rScale = createGeoNode('random_value', { x: 560, y: 460 }, {
      id: 'rscl',
      params: { dataType: 'float', min: 0.55, max: 1.25, seed: 2 },
    });
    const inst = createGeoNode('instance_on_points', { x: 820, y: 220 }, {
      id: 'inst',
      params: { alignToNormal: false, scaleJitter: 0.2, yawJitter: 180 },
    });
    const join = createGeoNode('join_geometry', { x: 1080, y: 60 }, { id: 'join' });
    const out = createGeoNode('group_output', { x: 1320, y: 60 }, { id: 'out' });

    return {
      exposedInputs: [
        { id: 'rock_size', label: 'Rock Size', type: 'float', default: 1.8, min: 0.4, max: 5, step: 0.1 },
        { id: 'grass_density', label: 'Grass Density', type: 'float', default: 28, min: 2, max: 80, step: 1 },
        { id: 'moss_slope', label: 'Moss Slope', type: 'float', default: 0.62, min: 0, max: 0.95, step: 0.02 },
      ],
      nodes: [inp, rshape, rock, normal, sep, cmp, dist, gblade, grass, rScale, inst, join, out],
      edges: [
        edge('gi', 'rock_size', 'rshape', 'size'),
        edge('rshape', 'geometry', 'rock', 'geometry'),
        edge('gi', 'grass_density', 'dist', 'density'),
        edge('gi', 'moss_slope', 'cmp', 'b'),
        edge('nrm', 'normal', 'sep', 'vector'),
        edge('sep', 'y', 'cmp', 'a'),
        edge('rock', 'geometry', 'dist', 'mesh'),
        edge('cmp', 'result', 'dist', 'selection'),
        edge('dist', 'points', 'inst', 'points'),
        edge('gblade', 'geometry', 'grass', 'blade'),
        edge('grass', 'geometry', 'inst', 'instance'),
        edge('rscl', 'value', 'inst', 'scale'),
        edge('rock', 'geometry', 'join', 'geometry'),
        edge('inst', 'instances', 'join', 'geometry'),
        edge('join', 'geometry', 'out', 'geometry'),
      ],
    };
  },

  'Vine-Wrapped Tree': () => {
    const inp = createGeoNode('group_input', { x: -560, y: 120 }, { id: 'gi' });
    const skel = createGeoNode('tree_skeleton', { x: -280, y: -20 }, {
      id: 'skel',
      params: { preset: 'Oak', levels: 2, trunkLen: 3.4, trunkRad: 0.2, age: 1, seed: 5 },
    });
    const bark = createGeoNode('tree_bark', { x: 20, y: -120 }, {
      id: 'bark',
      params: { barkStyle: 'brown' },
    });
    const canopy = createGeoNode('tree_canopy', { x: 20, y: 100 }, {
      id: 'canopy',
      params: { style: 'lowpoly', leafSize: 0.7 },
    });
    const vines = createGeoNode('surface_vines', { x: 340, y: 220 }, {
      id: 'vines',
      params: { count: 7, length: 4.8, spiral: 0.85, upward: 0.9, noise: 0.26, offset: 0.02, step: 0.14, seed: 4 },
    });
    const sp = createGeoNode('spline_parameter', { x: 20, y: 580 }, { id: 'sp' });
    const taper = createGeoNode('float_curve', { x: 320, y: 580 }, {
      id: 'taper',
      params: { curve: '[[0,0.8],[0.5,0.55],[1,0.18]]' },
    });
    const mulRad = createGeoNode('math', { x: 640, y: 580 }, {
      id: 'mulrad',
      params: { op: 'mul', b: 0.045 },
    });
    const setRad = createGeoNode('set_curve_radius', { x: 660, y: 220 }, { id: 'setrad' });
    const toMesh = createGeoNode('curve_to_mesh', { x: 960, y: 220 }, {
      id: 'c2m',
      params: { radius: 1, sides: 6, fillCaps: true },
    });
    const vineMat = createGeoNode('material_pbr', { x: 960, y: 520 }, {
      id: 'vmat',
      params: { name: 'Vine', color: '#2f5d2b', roughness: 0.85, metalness: 0 },
    });
    const setVineMat = createGeoNode('set_material', { x: 1280, y: 220 }, { id: 'svmat' });
    const c2p = createGeoNode('curve_to_points', { x: 660, y: 840 }, {
      id: 'c2p',
      params: { mode: 'length', length: 0.36, count: 14 },
    });
    const bud = createGeoNode('mesh_cone', { x: 660, y: 1120 }, {
      id: 'bud',
      params: { radius: 0.075, height: 0.18, sides: 5 },
    });
    const budMat = createGeoNode('material_pbr', { x: 960, y: 1120 }, {
      id: 'bmat',
      params: { name: 'VineLeaf', color: '#589c3b', roughness: 0.72, metalness: 0, flatShading: true },
    });
    const setBudMat = createGeoNode('set_material', { x: 1280, y: 1020 }, { id: 'sbmat' });
    const inst = createGeoNode('instance_on_points', { x: 1580, y: 640 }, {
      id: 'inst',
      params: { alignToNormal: true, scaleJitter: 0.35, yawJitter: 180 },
    });
    const join = createGeoNode('join_geometry', { x: 1880, y: 40 }, { id: 'join' });
    const out = createGeoNode('group_output', { x: 2180, y: 40 }, { id: 'out' });

    return {
      exposedInputs: [
        { id: 'vine_count', label: 'Vine Count', type: 'int', default: 7, min: 1, max: 24, step: 1 },
        { id: 'vine_thickness', label: 'Vine Thickness', type: 'float', default: 0.045, min: 0.015, max: 0.15, step: 0.005 },
      ],
      nodes: [inp, skel, bark, canopy, vines, sp, taper, mulRad, setRad, toMesh, vineMat, setVineMat, c2p, bud, budMat, setBudMat, inst, join, out],
      edges: [
        edge('gi', 'vine_count', 'vines', 'count'),
        edge('gi', 'vine_thickness', 'mulrad', 'b'),
        edge('skel', 'skeleton', 'bark', 'skeleton'),
        edge('skel', 'skeleton', 'canopy', 'skeleton'),
        edge('bark', 'geometry', 'vines', 'target'),
        edge('vines', 'curves', 'setrad', 'curve'),
        edge('sp', 'factor', 'taper', 'value'),
        edge('taper', 'value', 'mulrad', 'a'),
        edge('mulrad', 'value', 'setrad', 'radius'),
        edge('setrad', 'curve', 'c2m', 'curve'),
        edge('c2m', 'geometry', 'svmat', 'geometry'),
        edge('vmat', 'material', 'svmat', 'material'),
        edge('vines', 'curves', 'c2p', 'curve'),
        edge('bud', 'geometry', 'sbmat', 'geometry'),
        edge('bmat', 'material', 'sbmat', 'material'),
        edge('c2p', 'points', 'inst', 'points'),
        edge('sbmat', 'geometry', 'inst', 'instance'),
        edge('bark', 'geometry', 'join', 'geometry'),
        edge('canopy', 'geometry', 'join', 'geometry'),
        edge('svmat', 'geometry', 'join', 'geometry'),
        edge('inst', 'instances', 'join', 'geometry'),
        edge('join', 'geometry', 'out', 'geometry'),
      ],
    };
  },

  'Mushroom Log': () => {
    const curve = createGeoNode('curve_bezier', { x: -160, y: 0 }, {
      id: 'curve',
      params: { p0: [-1.5, 0.25, 0.1], p1: [-0.5, 0.42, 0.35], p2: [0.5, 0.28, -0.3], p3: [1.55, 0.2, 0.1], resolution: 24 },
    });
    const setRad = createGeoNode('set_curve_radius', { x: 80, y: 0 }, {
      id: 'rad',
      params: { radius: 0.24 },
    });
    const toMesh = createGeoNode('curve_to_mesh', { x: 320, y: 0 }, {
      id: 'c2m',
      params: { radius: 1, sides: 12, fillCaps: true },
    });
    const noise = createGeoNode('noise_3d', { x: 80, y: 200 }, {
      id: 'noise',
      params: { scale: 4.5, detail: 3, roughness: 0.55, seed: 2 },
    });
    const remap = createGeoNode('map_range', { x: 300, y: 200 }, {
      id: 'mr',
      params: { fromMin: 0, fromMax: 1, toMin: -0.05, toMax: 0.05 },
    });
    const nrm = createGeoNode('input_normal', { x: 80, y: 390 }, { id: 'nrm' });
    const vscale = createGeoNode('vector_math', { x: 320, y: 370 }, {
      id: 'vscl',
      params: { op: 'scale' },
    });
    const setPos = createGeoNode('set_position', { x: 560, y: 40 }, { id: 'setpos' });
    const barkMat = createGeoNode('material_pbr', { x: 560, y: 260 }, {
      id: 'barkmat',
      params: { name: 'LogBark', color: '#5c4028', roughness: 0.9, metalness: 0 },
    });
    const setBark = createGeoNode('set_material', { x: 800, y: 40 }, { id: 'setbark' });

    const sep = createGeoNode('separate_xyz', { x: 560, y: 450 }, { id: 'sep' });
    const cmp = createGeoNode('compare', { x: 780, y: 450 }, {
      id: 'cmp',
      params: { op: 'gt', b: 0.55 },
    });
    const dist = createGeoNode('distribute_points', { x: 1020, y: 240 }, {
      id: 'dist',
      params: { mode: 'poisson', density: 18, distanceMin: 0.22, seed: 9 },
    });

    // Procedural Mushroom (stem + flattened cap)
    const stem = createGeoNode('mesh_cylinder', { x: 560, y: 660 }, {
      id: 'stem',
      params: { radiusTop: 0.032, radiusBottom: 0.045, height: 0.16, sides: 8 },
    });
    const stemXform = createGeoNode('transform_geometry', { x: 780, y: 660 }, {
      id: 'stemx',
      params: { translation: [0, 0.08, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    });
    const stemMat = createGeoNode('material_pbr', { x: 780, y: 840 }, {
      id: 'stemmat',
      params: { name: 'Stem', color: '#e6dcc8', roughness: 0.8 },
    });
    const setStem = createGeoNode('set_material', { x: 1000, y: 660 }, { id: 'setstem' });

    const cap = createGeoNode('mesh_icosphere', { x: 560, y: 1010 }, {
      id: 'cap',
      params: { radius: 0.11, subdivisions: 2 },
    });
    const capXform = createGeoNode('transform_geometry', { x: 780, y: 1010 }, {
      id: 'capx',
      params: { translation: [0, 0.16, 0], rotation: [0, 0, 0], scale: [1.15, 0.55, 1.15] },
    });
    const capMat = createGeoNode('material_pbr', { x: 780, y: 1190 }, {
      id: 'capmat',
      params: { name: 'Cap', color: '#d46b42', roughness: 0.6 },
    });
    const setCap = createGeoNode('set_material', { x: 1000, y: 1010 }, { id: 'setcap' });
    const mushJoin = createGeoNode('join_geometry', { x: 1220, y: 820 }, { id: 'mush' });

    const rScale = createGeoNode('random_value', { x: 1220, y: 500 }, {
      id: 'rscl',
      params: { dataType: 'float', min: 0.6, max: 1.5, seed: 5 },
    });
    const inst = createGeoNode('instance_on_points', { x: 1440, y: 320 }, {
      id: 'inst',
      params: { alignToNormal: true, scaleJitter: 0.15, yawJitter: 180 },
    });
    const join = createGeoNode('join_geometry', { x: 1680, y: 80 }, { id: 'join' });
    const out = createGeoNode('group_output', { x: 1920, y: 80 }, { id: 'out' });

    const inp = createGeoNode('group_input', { x: 760, y: 240 }, { id: 'gi' });

    return {
      exposedInputs: [
        { id: 'mushroom_density', label: 'Mushroom Density', type: 'float', default: 18, min: 2, max: 60, step: 1 },
      ],
      nodes: [inp, curve, setRad, toMesh, noise, remap, nrm, vscale, setPos, barkMat, setBark, sep, cmp, dist, stem, stemXform, stemMat, setStem, cap, capXform, capMat, setCap, mushJoin, rScale, inst, join, out],
      edges: [
        edge('gi', 'mushroom_density', 'dist', 'density'),
        edge('curve', 'geometry', 'rad', 'curve'),
        edge('rad', 'curve', 'c2m', 'curve'),
        edge('noise', 'fac', 'mr', 'value'),
        edge('nrm', 'normal', 'vscl', 'a'),
        edge('mr', 'result', 'vscl', 'scale'),
        edge('c2m', 'geometry', 'setpos', 'geometry'),
        edge('vscl', 'vector', 'setpos', 'offset'),
        edge('setpos', 'geometry', 'setbark', 'geometry'),
        edge('barkmat', 'material', 'setbark', 'material'),
        edge('nrm', 'normal', 'sep', 'vector'),
        edge('sep', 'y', 'cmp', 'a'),
        edge('setbark', 'geometry', 'dist', 'mesh'),
        edge('cmp', 'result', 'dist', 'selection'),
        edge('stem', 'geometry', 'stemx', 'geometry'),
        edge('stemx', 'geometry', 'setstem', 'geometry'),
        edge('stemmat', 'material', 'setstem', 'material'),
        edge('cap', 'geometry', 'capx', 'geometry'),
        edge('capx', 'geometry', 'setcap', 'geometry'),
        edge('capmat', 'material', 'setcap', 'material'),
        edge('setstem', 'geometry', 'mush', 'geometry'),
        edge('setcap', 'geometry', 'mush', 'geometry'),
        edge('dist', 'points', 'inst', 'points'),
        edge('mush', 'geometry', 'inst', 'instance'),
        edge('rscl', 'value', 'inst', 'scale'),
        edge('setbark', 'geometry', 'join', 'geometry'),
        edge('inst', 'instances', 'join', 'geometry'),
        edge('join', 'geometry', 'out', 'geometry'),
      ],
    };
  },

  'Crystal Cluster': () => {
    const inp = createGeoNode('group_input', { x: -160, y: 200 }, { id: 'gi' });
    const base = createGeoNode('mesh_icosphere', { x: -160, y: -60 }, {
      id: 'base',
      params: { radius: 0.75, subdivisions: 2 },
    });
    const baseXform = createGeoNode('transform_geometry', { x: 160, y: -60 }, {
      id: 'basex',
      params: { translation: [0, 0.15, 0], rotation: [0, 0, 0], scale: [1.35, 0.45, 1.2] },
    });
    const setBaseMat = createGeoNode('set_material', { x: 480, y: -40 }, { id: 'sbm' });

    const nrm = createGeoNode('input_normal', { x: 160, y: 280 }, { id: 'nrm' });
    const sep = createGeoNode('separate_xyz', { x: 440, y: 280 }, { id: 'sep' });
    const cmp = createGeoNode('compare', { x: 740, y: 280 }, { id: 'cmp', params: { op: 'gt', b: 0.25 } });
    const dist = createGeoNode('distribute_points', { x: 1040, y: 120 }, {
      id: 'dist',
      params: { mode: 'poisson', density: 12, distanceMin: 0.28, seed: 12 },
    });

    const crystal = createGeoNode('mesh_cone', { x: 480, y: 560 }, {
      id: 'crys',
      params: { radius: 0.2, height: 1.15, sides: 6 },
    });
    const setCrysMat = createGeoNode('set_material', { x: 780, y: 560 }, { id: 'scm' });
    const rScale = createGeoNode('random_value', { x: 780, y: 800 }, {
      id: 'rscl',
      params: { dataType: 'float', min: 0.45, max: 1.4, seed: 8 },
    });
    const inst = createGeoNode('instance_on_points', { x: 1340, y: 260 }, {
      id: 'inst',
      params: { alignToNormal: true, scaleJitter: 0.25, yawJitter: 180 },
    });
    const join = createGeoNode('join_geometry', { x: 1640, y: 60 }, { id: 'join' });
    const out = createGeoNode('group_output', { x: 1940, y: 60 }, { id: 'out' });

    return {
      exposedInputs: [
        { id: 'crystal_density', label: 'Crystal Density', type: 'float', default: 12, min: 2, max: 40, step: 1 },
        {
          id: 'base_mat',
          label: 'Base Material',
          type: 'material',
          default: defaultMaterialInputValue({ color: '#3b3e46', roughness: 0.9, metalness: 0.05, flatShading: true }),
        },
        {
          id: 'crystal_mat',
          label: 'Crystal Material',
          type: 'material',
          default: defaultMaterialInputValue({
            color: '#9c6ade',
            roughness: 0.18,
            metalness: 0.25,
            emissive: '#5b2ca8',
            emissiveIntensity: 0.65,
            flatShading: true,
          }),
        },
      ],
      nodes: [inp, base, baseXform, setBaseMat, nrm, sep, cmp, dist, crystal, setCrysMat, rScale, inst, join, out],
      edges: [
        edge('gi', 'crystal_density', 'dist', 'density'),
        edge('gi', 'base_mat', 'sbm', 'material'),
        edge('gi', 'crystal_mat', 'scm', 'material'),
        edge('base', 'geometry', 'basex', 'geometry'),
        edge('basex', 'geometry', 'sbm', 'geometry'),
        edge('nrm', 'normal', 'sep', 'vector'),
        edge('sep', 'y', 'cmp', 'a'),
        edge('sbm', 'geometry', 'dist', 'mesh'),
        edge('cmp', 'result', 'dist', 'selection'),
        edge('crys', 'geometry', 'scm', 'geometry'),
        edge('dist', 'points', 'inst', 'points'),
        edge('scm', 'geometry', 'inst', 'instance'),
        edge('rscl', 'value', 'inst', 'scale'),
        edge('sbm', 'geometry', 'join', 'geometry'),
        edge('inst', 'instances', 'join', 'geometry'),
        edge('join', 'geometry', 'out', 'geometry'),
      ],
    };
  },

  'Terrain Patch': () => {
    const inp = createGeoNode('group_input', { x: -240, y: 180 }, { id: 'gi' });
    const grid = createGeoNode('mesh_grid', { x: -20, y: 0 }, {
      id: 'grid',
      params: { sizeX: 8, sizeZ: 8, vertsX: 40, vertsZ: 40 },
    });
    const noise = createGeoNode('noise_3d', { x: -20, y: 200 }, {
      id: 'noise',
      params: { scale: 0.45, detail: 4, roughness: 0.5, seed: 7 },
    });
    const mul = createGeoNode('math', { x: 220, y: 200 }, {
      id: 'mul',
      params: { op: 'mul', b: 1.4 },
    });
    const comb = createGeoNode('combine_xyz', { x: 440, y: 200 }, { id: 'comb' });
    const setPos = createGeoNode('set_position', { x: 660, y: 0 }, { id: 'setpos' });
    const setMat = createGeoNode('set_material', { x: 920, y: 0 }, { id: 'setmat' });

    const distG = createGeoNode('distribute_points', { x: 1120, y: 160 }, {
      id: 'distg',
      params: { mode: 'poisson', density: 1.8, distanceMin: 0.55, seed: 10 },
    });
    const gblade = createGeoNode('grass_blade', { x: 640, y: 380 }, {
      id: 'gblade',
      params: { height: 0.45, width: 0.05, bend: 24 },
    });
    const grass = createGeoNode('grass_clump', { x: 900, y: 380 }, {
      id: 'grass',
      params: { count: 16, radius: 0.2, splay: 26, realize: true, seed: 4 },
    });
    const instG = createGeoNode('instance_on_points', { x: 1360, y: 220 }, {
      id: 'instg',
      params: { alignToNormal: false, scaleJitter: 0.35, yawJitter: 180 },
    });

    const distR = createGeoNode('distribute_points', { x: 1120, y: 500 }, {
      id: 'distr',
      params: { mode: 'poisson', density: 0.25, distanceMin: 1.4, seed: 22 },
    });
    const rshape = createGeoNode('rock_shape', { x: 640, y: 680 }, {
      id: 'rshape',
      params: { preset: 'Boulder', style: 'lowpoly', size: 0.7, seed: 15 },
    });
    const rock = createGeoNode('rock_surface', { x: 900, y: 680 }, {
      id: 'rock',
      params: { moss: 0.2, snow: 0 },
    });
    const instR = createGeoNode('instance_on_points', { x: 1360, y: 520 }, {
      id: 'instr',
      params: { alignToNormal: false, scaleJitter: 0.4, yawJitter: 180 },
    });

    const join = createGeoNode('join_geometry', { x: 1620, y: 100 }, { id: 'join' });
    const out = createGeoNode('group_output', { x: 1860, y: 100 }, { id: 'out' });

    return {
      exposedInputs: [
        { id: 'noise_scale', label: 'Terrain Scale', type: 'float', default: 0.45, min: 0.1, max: 2, step: 0.05 },
        { id: 'height', label: 'Height', type: 'float', default: 1.4, min: 0, max: 4, step: 0.1 },
        {
          id: 'ground_mat',
          label: 'Ground Material',
          type: 'material',
          default: defaultMaterialInputValue({ color: '#4c6638', roughness: 0.94, metalness: 0 }),
        },
      ],
      nodes: [inp, grid, noise, mul, comb, setPos, setMat, distG, gblade, grass, instG, distR, rshape, rock, instR, join, out],
      edges: [
        edge('gi', 'noise_scale', 'noise', 'scale'),
        edge('gi', 'height', 'mul', 'b'),
        edge('gi', 'ground_mat', 'setmat', 'material'),
        edge('noise', 'fac', 'mul', 'a'),
        edge('mul', 'value', 'comb', 'y'),
        edge('grid', 'geometry', 'setpos', 'geometry'),
        edge('comb', 'vector', 'setpos', 'offset'),
        edge('setpos', 'geometry', 'setmat', 'geometry'),
        edge('setmat', 'geometry', 'distg', 'mesh'),
        edge('distg', 'points', 'instg', 'points'),
        edge('gblade', 'geometry', 'grass', 'blade'),
        edge('grass', 'geometry', 'instg', 'instance'),
        edge('setmat', 'geometry', 'distr', 'mesh'),
        edge('distr', 'points', 'instr', 'points'),
        edge('rshape', 'geometry', 'rock', 'geometry'),
        edge('rock', 'geometry', 'instr', 'instance'),
        edge('setmat', 'geometry', 'join', 'geometry'),
        edge('instg', 'instances', 'join', 'geometry'),
        edge('instr', 'instances', 'join', 'geometry'),
        edge('join', 'geometry', 'out', 'geometry'),
      ],
    };
  },

  'Sculpted Archway': () => {
    const inp = createGeoNode('group_input', { x: -280, y: 120 }, { id: 'gi' });
    const arc = createGeoNode('curve_arc', { x: 20, y: -60 }, {
      id: 'arc',
      params: { radius: 2.0, startDeg: 0, sweepDeg: 180, resolution: 28 },
    });
    const star = createGeoNode('curve_star', { x: 20, y: 200 }, {
      id: 'star',
      params: { points: 6, outerRadius: 0.34, innerRadius: 0.24, twist: 0 },
    });
    const c2m = createGeoNode('curve_to_mesh', { x: 340, y: 40 }, {
      id: 'c2m',
      params: { radius: 1, sides: 8, fillCaps: true },
    });
    const arcLift = createGeoNode('transform_geometry', { x: 660, y: 40 }, {
      id: 'arcx',
      params: { translation: [0, 1.8, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    });
    const pillar = createGeoNode('mesh_cylinder', { x: 20, y: 480 }, {
      id: 'pil',
      params: { radiusTop: 0.26, radiusBottom: 0.32, height: 1.8, sides: 8, heightSegs: 2 },
    });
    const pilLeft = createGeoNode('transform_geometry', { x: 340, y: 480 }, {
      id: 'pilx',
      params: { translation: [-2.0, 0.9, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    });
    const pilPair = createGeoNode('array_duplicate', { x: 660, y: 480 }, {
      id: 'pilpair',
      params: { mode: 'linear', count: 2, offset: [4.0, 0, 0], rotDeg: [0, 0, 0], scale: 1, radius: 2 },
    });
    const join = createGeoNode('join_geometry', { x: 980, y: 180 }, { id: 'join' });
    const real = createGeoNode('realize_instances', { x: 1280, y: 180 }, { id: 'real' });
    const uvp = createGeoNode('uv_project', { x: 1580, y: 180 }, {
      id: 'uvp',
      params: { projection: 'box', scale: 1.0, offsetU: 0, offsetV: 0 },
    });
    const wave = createGeoNode('wave_texture', { x: 1280, y: 460 }, {
      id: 'wave',
      params: { mode: 'bands', axis: 'diagonal', scale: 2.6, distortion: 1.4, detail: 2, seed: 3 },
    });
    const ramp = createGeoNode('color_ramp', { x: 1580, y: 460 }, {
      id: 'ramp',
      params: { ramp: '[[0,"#6d5a46"],[0.5,"#b59a78"],[1,"#dfcbb0"]]' },
    });
    const vcol = createGeoNode('set_vertex_color', { x: 1900, y: 200 }, {
      id: 'vcol',
      params: { blendMode: 'replace', factor: 1 },
    });
    const arr = createGeoNode('array_duplicate', { x: 2220, y: 200 }, {
      id: 'arr',
      params: { mode: 'linear', count: 3, offset: [0, 0, 2.3], rotDeg: [0, 0, 0], scale: 1, radius: 2 },
    });
    const out = createGeoNode('group_output', { x: 2540, y: 200 }, { id: 'out' });

    return {
      exposedInputs: [
        { id: 'wave_scale', label: 'Wave Scale', type: 'float', default: 2.6, min: 0.5, max: 8.0, step: 0.1 },
        { id: 'arch_count', label: 'Arch Count', type: 'int', default: 3, min: 1, max: 8, step: 1 },
      ],
      nodes: [inp, arc, star, c2m, arcLift, pillar, pilLeft, pilPair, join, real, uvp, wave, ramp, vcol, arr, out],
      edges: [
        edge('gi', 'wave_scale', 'wave', 'scale'),
        edge('gi', 'arch_count', 'arr', 'count'),
        edge('arc', 'geometry', 'c2m', 'curve'),
        edge('star', 'geometry', 'c2m', 'profile'),
        edge('c2m', 'geometry', 'arcx', 'geometry'),
        edge('pil', 'geometry', 'pilx', 'geometry'),
        edge('pilx', 'geometry', 'pilpair', 'geometry'),
        edge('arcx', 'geometry', 'join', 'geometry'),
        edge('pilpair', 'instances', 'join', 'geometry'),
        edge('join', 'geometry', 'real', 'geometry'),
        edge('real', 'geometry', 'uvp', 'geometry'),
        edge('wave', 'fac', 'ramp', 'fac'),
        edge('uvp', 'geometry', 'vcol', 'geometry'),
        edge('ramp', 'color', 'vcol', 'color'),
        edge('vcol', 'geometry', 'arr', 'geometry'),
        edge('arr', 'instances', 'out', 'geometry'),
      ],
    };
  },

  'Metaball Stylized Tree': () => {
    const inp = createGeoNode('group_input', { x: -320, y: 80 }, { id: 'gi' });
    const skel = createGeoNode('tree_skeleton', { x: -40, y: -40 }, {
      id: 'skel',
      params: { preset: 'Oak', levels: 2, trunkLen: 3.0, trunkRad: 0.24, age: 1, seed: 3 },
    });
    const canopy = createGeoNode('tree_canopy', { x: 260, y: -120 }, {
      id: 'canopy',
      params: { style: 'lowpoly', leafSize: 0.78 },
    });
    const c2p = createGeoNode('curve_to_points', { x: 340, y: 180 }, {
      id: 'c2p',
      params: { mode: 'length', count: 16, length: 0.28 },
    });
    const remesh = createGeoNode('voxel_remesh', { x: 640, y: 180 }, {
      id: 'remesh',
      params: { resolution: 22, pointRadius: 1.65, smoothPasses: 2, flatShading: false },
    });
    const noise = createGeoNode('noise_3d', { x: 340, y: 460 }, {
      id: 'noise',
      params: { scale: 2.2, detail: 2, roughness: 0.5, seed: 5 },
    });
    const mr = createGeoNode('map_range', { x: 640, y: 460 }, {
      id: 'mr',
      params: { fromMin: 0, fromMax: 1, toMin: -0.05, toMax: 0.05, interpolation: 'smoothstep', clamp: true },
    });
    const nrm = createGeoNode('input_normal', { x: 340, y: 740 }, { id: 'nrm' });
    const vscl = createGeoNode('vector_math', { x: 640, y: 720 }, {
      id: 'vscl',
      params: { op: 'scale' },
    });
    const setPos = createGeoNode('set_position', { x: 960, y: 220 }, { id: 'setpos' });
    const ramp = createGeoNode('color_ramp', { x: 960, y: 500 }, {
      id: 'ramp',
      params: { ramp: '[[0,"#3e2b1d"],[0.55,"#634631"],[1,"#8c6b4d"]]' },
    });
    const vcol = createGeoNode('set_vertex_color', { x: 1280, y: 220 }, {
      id: 'vcol',
      params: { blendMode: 'replace', factor: 1 },
    });
    const join = createGeoNode('join_geometry', { x: 1600, y: 60 }, { id: 'join' });
    const out = createGeoNode('group_output', { x: 1900, y: 60 }, { id: 'out' });

    return {
      exposedInputs: [
        { id: 'trunk_len', label: 'Trunk Height', type: 'float', default: 3.0, min: 1.5, max: 5.5, step: 0.1 },
        { id: 'leaf_size', label: 'Leaf Size', type: 'float', default: 0.78, min: 0.35, max: 1.3, step: 0.05 },
        { id: 'bark_bump', label: 'Bark Noise Scale', type: 'float', default: 2.2, min: 0.5, max: 8.0, step: 0.1 },
      ],
      nodes: [inp, skel, canopy, c2p, remesh, noise, mr, nrm, vscl, setPos, ramp, vcol, join, out],
      edges: [
        edge('gi', 'trunk_len', 'skel', 'trunkLen'),
        edge('gi', 'leaf_size', 'canopy', 'leafSize'),
        edge('gi', 'bark_bump', 'noise', 'scale'),
        edge('skel', 'skeleton', 'canopy', 'skeleton'),
        edge('skel', 'curves', 'c2p', 'curve'),
        edge('c2p', 'points', 'remesh', 'geometry'),
        edge('noise', 'fac', 'mr', 'value'),
        edge('nrm', 'normal', 'vscl', 'a'),
        edge('mr', 'result', 'vscl', 'scale'),
        edge('remesh', 'geometry', 'setpos', 'geometry'),
        edge('vscl', 'vector', 'setpos', 'offset'),
        edge('noise', 'fac', 'ramp', 'fac'),
        edge('setpos', 'geometry', 'vcol', 'geometry'),
        edge('ramp', 'color', 'vcol', 'color'),
        edge('vcol', 'geometry', 'join', 'geometry'),
        edge('canopy', 'geometry', 'join', 'geometry'),
        edge('join', 'geometry', 'out', 'geometry'),
      ],
    };
  },

  'Proximity Clearing': () => {
    const inp = createGeoNode('group_input', { x: -280, y: 240 }, { id: 'gi' });
    const grid = createGeoNode('mesh_grid', { x: 20, y: -40 }, {
      id: 'grid',
      params: { sizeX: 8, sizeZ: 8, vertsX: 28, vertsZ: 28 },
    });
    const noise = createGeoNode('noise_3d', { x: 20, y: 220 }, {
      id: 'noise',
      params: { scale: 0.45, detail: 3, roughness: 0.5, seed: 9 },
    });
    const mul = createGeoNode('math', { x: 320, y: 220 }, {
      id: 'mul',
      params: { op: 'mul', b: 0.65 },
    });
    const comb = createGeoNode('combine_xyz', { x: 620, y: 220 }, { id: 'comb' });
    const setPos = createGeoNode('set_position', { x: 920, y: 0 }, { id: 'setpos' });
    const rshape = createGeoNode('rock_shape', { x: -260, y: 540 }, {
      id: 'rshape',
      params: { preset: 'Boulder', style: 'lowpoly', size: 1.6, seed: 4 },
    });
    const rock = createGeoNode('rock_surface', { x: 20, y: 540 }, {
      id: 'rock',
      params: { moss: 0.3, snow: 0 },
    });
    const rockX = createGeoNode('transform_geometry', { x: 340, y: 540 }, {
      id: 'rockx',
      params: { translation: [0, 0.35, 0], rotation: [0, 20, 0], scale: [1, 1, 1] },
    });
    const prox = createGeoNode('geometry_proximity', { x: 640, y: 540 }, {
      id: 'prox',
      params: { element: 'faces' },
    });
    const mr = createGeoNode('map_range', { x: 940, y: 520 }, {
      id: 'mr',
      params: { fromMin: 0.25, fromMax: 1.8, toMin: 0, toMax: 1, interpolation: 'smoothstep', clamp: true },
    });
    const ramp = createGeoNode('color_ramp', { x: 1240, y: 360 }, {
      id: 'ramp',
      params: { ramp: '[[0,"#6e5438"],[0.4,"#8b7248"],[0.72,"#557a33"],[1,"#3d682a"]]' },
    });
    const vcol = createGeoNode('set_vertex_color', { x: 1560, y: 60 }, {
      id: 'vcol',
      params: { blendMode: 'replace', factor: 1 },
    });
    const cmp = createGeoNode('compare', { x: 1240, y: 660 }, {
      id: 'cmp',
      params: { op: 'gt', b: 0.45 },
    });
    const dist = createGeoNode('distribute_points', { x: 1560, y: 460 }, {
      id: 'dist',
      params: { mode: 'poisson', density: 12, distanceMin: 0.45, seed: 6 },
    });
    const gblade = createGeoNode('grass_blade', { x: 1280, y: 820 }, {
      id: 'gblade',
      params: { height: 0.42, width: 0.05, bend: 24 },
    });
    const grass = createGeoNode('grass_clump', { x: 1560, y: 780 }, {
      id: 'grass',
      params: { count: 16, radius: 0.18, splay: 26, realize: true, seed: 8 },
    });
    const inst = createGeoNode('instance_on_points', { x: 1880, y: 500 }, {
      id: 'inst',
      params: { alignToNormal: false, scaleJitter: 0.35, yawJitter: 180 },
    });
    const join = createGeoNode('join_geometry', { x: 2200, y: 120 }, { id: 'join' });
    const out = createGeoNode('group_output', { x: 2500, y: 120 }, { id: 'out' });

    return {
      exposedInputs: [
        { id: 'clearing_radius', label: 'Clearing Radius', type: 'float', default: 1.8, min: 0.6, max: 4.0, step: 0.1 },
        { id: 'grass_density', label: 'Grass Density', type: 'float', default: 12, min: 2, max: 36, step: 1 },
      ],
      nodes: [inp, grid, noise, mul, comb, setPos, rshape, rock, rockX, prox, mr, ramp, vcol, cmp, dist, gblade, grass, inst, join, out],
      edges: [
        edge('gi', 'clearing_radius', 'mr', 'fromMax'),
        edge('gi', 'grass_density', 'dist', 'density'),
        edge('noise', 'fac', 'mul', 'a'),
        edge('mul', 'value', 'comb', 'y'),
        edge('grid', 'geometry', 'setpos', 'geometry'),
        edge('comb', 'vector', 'setpos', 'offset'),
        edge('rshape', 'geometry', 'rock', 'geometry'),
        edge('rock', 'geometry', 'rockx', 'geometry'),
        edge('rockx', 'geometry', 'prox', 'target'),
        edge('prox', 'distance', 'mr', 'value'),
        edge('mr', 'result', 'ramp', 'fac'),
        edge('setpos', 'geometry', 'vcol', 'geometry'),
        edge('ramp', 'color', 'vcol', 'color'),
        edge('mr', 'result', 'cmp', 'a'),
        edge('vcol', 'geometry', 'dist', 'mesh'),
        edge('cmp', 'result', 'dist', 'selection'),
        edge('dist', 'points', 'inst', 'points'),
        edge('gblade', 'geometry', 'grass', 'blade'),
        edge('grass', 'geometry', 'inst', 'instance'),
        edge('vcol', 'geometry', 'join', 'geometry'),
        edge('rockx', 'geometry', 'join', 'geometry'),
        edge('inst', 'instances', 'join', 'geometry'),
        edge('join', 'geometry', 'out', 'geometry'),
      ],
    };
  },

  'Twisted Tower': () => {
    const inp = createGeoNode('group_input', { x: -280, y: 120 }, { id: 'gi' });
    const cube = createGeoNode('mesh_cube', { x: 20, y: -20 }, {
      id: 'cube',
      params: { size: [1.8, 5.5, 1.8], segs: 4 },
    });
    const lift = createGeoNode('transform_geometry', { x: 340, y: -20 }, {
      id: 'lift',
      params: { translation: [0, 2.75, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    });
    const twist = createGeoNode('simple_deform', { x: 660, y: -20 }, {
      id: 'twist',
      params: { mode: 'twist', axis: 'Y', factor: 1.8 },
    });
    const taper = createGeoNode('simple_deform', { x: 980, y: -20 }, {
      id: 'taper',
      params: { mode: 'taper', axis: 'Y', factor: -0.45 },
    });
    const extrude = createGeoNode('extrude_mesh', { x: 1300, y: -20 }, {
      id: 'extrude',
      params: { offsetScale: 0.08, individual: true },
    });
    const scaleEl = createGeoNode('scale_elements', { x: 1620, y: -20 }, {
      id: 'scaleel',
      params: { scale: 0.86 },
    });
    const uvp = createGeoNode('uv_project', { x: 1940, y: -20 }, {
      id: 'uvp',
      params: { projection: 'box', scale: 1.0, offsetU: 0, offsetV: 0 },
    });
    const pos = createGeoNode('input_position', { x: 980, y: 340 }, { id: 'pos' });
    const sep = createGeoNode('separate_xyz', { x: 1280, y: 340 }, { id: 'sep' });
    const mr = createGeoNode('map_range', { x: 1600, y: 340 }, {
      id: 'mr',
      params: { fromMin: 0, fromMax: 5.5, toMin: 0, toMax: 1, interpolation: 'smootherstep', clamp: true },
    });
    const ramp = createGeoNode('color_ramp', { x: 1920, y: 340 }, {
      id: 'ramp',
      params: { ramp: '[[0,"#2a3545"],[0.5,"#4a6c8e"],[1,"#a8d4f0"]]' },
    });
    const vcol = createGeoNode('set_vertex_color', { x: 2260, y: 60 }, {
      id: 'vcol',
      params: { blendMode: 'replace', factor: 1 },
    });
    const out = createGeoNode('group_output', { x: 2580, y: 60 }, { id: 'out' });

    return {
      exposedInputs: [
        { id: 'twist_angle', label: 'Twist Angle', type: 'float', default: 1.8, min: -4.5, max: 4.5, step: 0.1 },
        { id: 'taper_amount', label: 'Taper Amount', type: 'float', default: -0.45, min: -0.85, max: 0.85, step: 0.05 },
      ],
      nodes: [inp, cube, lift, twist, taper, extrude, scaleEl, uvp, pos, sep, mr, ramp, vcol, out],
      edges: [
        edge('gi', 'twist_angle', 'twist', 'factor'),
        edge('gi', 'taper_amount', 'taper', 'factor'),
        edge('cube', 'geometry', 'lift', 'geometry'),
        edge('lift', 'geometry', 'twist', 'geometry'),
        edge('twist', 'geometry', 'taper', 'geometry'),
        edge('taper', 'geometry', 'extrude', 'geometry'),
        edge('extrude', 'geometry', 'scaleel', 'geometry'),
        edge('scaleel', 'geometry', 'uvp', 'geometry'),
        edge('pos', 'position', 'sep', 'vector'),
        edge('sep', 'y', 'mr', 'value'),
        edge('mr', 'result', 'ramp', 'fac'),
        edge('uvp', 'geometry', 'vcol', 'geometry'),
        edge('ramp', 'color', 'vcol', 'color'),
        edge('vcol', 'geometry', 'out', 'geometry'),
      ],
    };
  },

  'Blank Graph': () => {
    const inp = createGeoNode('group_input', { x: -160, y: 60 }, { id: 'gi' });
    const sph = createGeoNode('mesh_icosphere', { x: 100, y: 60 }, { id: 'sph' });
    const out = createGeoNode('group_output', { x: 380, y: 60 }, { id: 'out' });
    return {
      exposedInputs: [],
      nodes: [inp, sph, out],
      edges: [edge('sph', 'geometry', 'out', 'geometry')],
    };
  },
};

export const GEO_TEMPLATE_NAMES = Object.keys(GEO_TEMPLATES);

// Keep the complete, ordered registry available to existing graphs and the CLI.
export const WORKSPACE_TEMPLATES = {
  geometry: GEO_TEMPLATE_NAMES.filter(name => !(name in materials) && !(name in scenes)),
  materials: Object.keys(materials),
  scenes: Object.keys(scenes),
};
