import { createGeoNode } from './nodes';
import type { GeoGraphData, GeoGraphEdge } from './types';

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

export const GEO_TEMPLATES: Record<string, () => GeoGraphData> = {
  'Mossy Rock': () => {
    const inp = createGeoNode('group_input', { x: -160, y: 60 }, { id: 'gi' });
    const rock = createGeoNode('jforge_rock', { x: 100, y: -40 }, {
      id: 'rock',
      params: { preset: 'Boulder', style: 'lowpoly', size: 1.8, moss: 0.45, seed: 3 },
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
    const grass = createGeoNode('jforge_grass', { x: 320, y: 460 }, {
      id: 'grass',
      params: { preset: 'Meadow', style: 'lowpoly', count: 24, height: 0.34, seed: 11 },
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
      nodes: [inp, rock, normal, sep, cmp, dist, grass, rScale, inst, join, out],
      edges: [
        edge('gi', 'rock_size', 'rock', 'size'),
        edge('gi', 'grass_density', 'dist', 'density'),
        edge('gi', 'moss_slope', 'cmp', 'b'),
        edge('nrm', 'normal', 'sep', 'vector'),
        edge('sep', 'y', 'cmp', 'a'),
        edge('rock', 'geometry', 'dist', 'mesh'),
        edge('cmp', 'result', 'dist', 'selection'),
        edge('dist', 'points', 'inst', 'points'),
        edge('grass', 'geometry', 'inst', 'instance'),
        edge('rscl', 'value', 'inst', 'scale'),
        edge('rock', 'geometry', 'join', 'geometry'),
        edge('inst', 'instances', 'join', 'geometry'),
        edge('join', 'geometry', 'out', 'geometry'),
      ],
    };
  },

  'Vine-Wrapped Tree': () => {
    const inp = createGeoNode('group_input', { x: -240, y: 80 }, { id: 'gi' });
    const tree = createGeoNode('jforge_tree', { x: 20, y: 0 }, {
      id: 'tree',
      params: { preset: 'Oak', style: 'lowpoly', levels: 2, trunkLen: 3.4, trunkRad: 0.2, leafSize: 0.7, age: 1, seed: 5 },
    });
    const vines = createGeoNode('surface_vines', { x: 300, y: 200 }, {
      id: 'vines',
      params: { count: 7, length: 4.8, spiral: 0.85, upward: 0.9, noise: 0.26, offset: 0.02, step: 0.14, seed: 4 },
    });
    const sp = createGeoNode('spline_parameter', { x: 300, y: 460 }, { id: 'sp' });
    const taper = createGeoNode('float_curve', { x: 520, y: 440 }, {
      id: 'taper',
      params: { curve: '[[0,0.8],[0.5,0.55],[1,0.18]]' },
    });
    const mulRad = createGeoNode('math', { x: 760, y: 440 }, {
      id: 'mulrad',
      params: { op: 'mul', b: 0.045 },
    });
    const setRad = createGeoNode('set_curve_radius', { x: 560, y: 180 }, { id: 'setrad' });
    const toMesh = createGeoNode('curve_to_mesh', { x: 820, y: 180 }, {
      id: 'c2m',
      params: { radius: 1, sides: 6, fillCaps: true },
    });
    const vineMat = createGeoNode('material_pbr', { x: 820, y: 380 }, {
      id: 'vmat',
      params: { name: 'Vine', color: '#2f5d2b', roughness: 0.85, metalness: 0 },
    });
    const setVineMat = createGeoNode('set_material', { x: 1060, y: 180 }, { id: 'svmat' });
    const c2p = createGeoNode('curve_to_points', { x: 820, y: 600 }, {
      id: 'c2p',
      params: { mode: 'length', length: 0.36, count: 14 },
    });
    const bud = createGeoNode('mesh_cone', { x: 820, y: 780 }, {
      id: 'bud',
      params: { radius: 0.075, height: 0.18, sides: 5 },
    });
    const budMat = createGeoNode('material_pbr', { x: 1040, y: 780 }, {
      id: 'bmat',
      params: { name: 'VineLeaf', color: '#589c3b', roughness: 0.72, metalness: 0, flatShading: true },
    });
    const setBudMat = createGeoNode('set_material', { x: 1260, y: 680 }, { id: 'sbmat' });
    const inst = createGeoNode('instance_on_points', { x: 1260, y: 420 }, {
      id: 'inst',
      params: { alignToNormal: true, scaleJitter: 0.35, yawJitter: 180 },
    });
    const join = createGeoNode('join_geometry', { x: 1500, y: 60 }, { id: 'join' });
    const out = createGeoNode('group_output', { x: 1740, y: 60 }, { id: 'out' });

    return {
      exposedInputs: [
        { id: 'vine_count', label: 'Vine Count', type: 'int', default: 7, min: 1, max: 24, step: 1 },
        { id: 'vine_thickness', label: 'Vine Thickness', type: 'float', default: 0.045, min: 0.015, max: 0.15, step: 0.005 },
      ],
      nodes: [inp, tree, vines, sp, taper, mulRad, setRad, toMesh, vineMat, setVineMat, c2p, bud, budMat, setBudMat, inst, join, out],
      edges: [
        edge('gi', 'vine_count', 'vines', 'count'),
        edge('gi', 'vine_thickness', 'mulrad', 'b'),
        edge('tree', 'bark', 'vines', 'target'),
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
        edge('tree', 'geometry', 'join', 'geometry'),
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
    const inp = createGeoNode('group_input', { x: 560, y: 180 }, { id: 'gi' });
    const base = createGeoNode('mesh_icosphere', { x: -100, y: 0 }, {
      id: 'base',
      params: { radius: 0.75, subdivisions: 2 },
    });
    const baseXform = createGeoNode('transform_geometry', { x: 140, y: 0 }, {
      id: 'basex',
      params: { translation: [0, 0.15, 0], rotation: [0, 0, 0], scale: [1.35, 0.45, 1.2] },
    });
    const baseMat = createGeoNode('material_pbr', { x: 140, y: 200 }, {
      id: 'bmat',
      params: { name: 'Stone', color: '#3b3e46', roughness: 0.9, metalness: 0.05, flatShading: true },
    });
    const setBaseMat = createGeoNode('set_material', { x: 380, y: 0 }, { id: 'sbm' });

    const nrm = createGeoNode('input_normal', { x: 140, y: 400 }, { id: 'nrm' });
    const sep = createGeoNode('separate_xyz', { x: 360, y: 400 }, { id: 'sep' });
    const cmp = createGeoNode('compare', { x: 580, y: 400 }, { id: 'cmp', params: { op: 'gt', b: 0.25 } });
    const dist = createGeoNode('distribute_points', { x: 820, y: 180 }, {
      id: 'dist',
      params: { mode: 'poisson', density: 12, distanceMin: 0.28, seed: 12 },
    });

    const crystal = createGeoNode('mesh_cone', { x: 580, y: 600 }, {
      id: 'crys',
      params: { radius: 0.2, height: 1.15, sides: 6 },
    });
    const crysMat = createGeoNode('material_pbr', { x: 580, y: 800 }, {
      id: 'cmat',
      params: { name: 'Amethyst', color: '#9c6ade', roughness: 0.18, metalness: 0.25, emissive: '#5b2ca8', emissiveIntensity: 0.65, flatShading: true },
    });
    const setCrysMat = createGeoNode('set_material', { x: 820, y: 600 }, { id: 'scm' });
    const rScale = createGeoNode('random_value', { x: 820, y: 800 }, {
      id: 'rscl',
      params: { dataType: 'float', min: 0.45, max: 1.4, seed: 8 },
    });
    const inst = createGeoNode('instance_on_points', { x: 1080, y: 260 }, {
      id: 'inst',
      params: { alignToNormal: true, scaleJitter: 0.25, yawJitter: 180 },
    });
    const join = createGeoNode('join_geometry', { x: 1320, y: 60 }, { id: 'join' });
    const out = createGeoNode('group_output', { x: 1560, y: 60 }, { id: 'out' });

    return {
      exposedInputs: [
        { id: 'crystal_density', label: 'Crystal Density', type: 'float', default: 12, min: 2, max: 40, step: 1 },
      ],
      nodes: [inp, base, baseXform, baseMat, setBaseMat, nrm, sep, cmp, dist, crystal, crysMat, setCrysMat, rScale, inst, join, out],
      edges: [
        edge('gi', 'crystal_density', 'dist', 'density'),
        edge('base', 'geometry', 'basex', 'geometry'),
        edge('basex', 'geometry', 'sbm', 'geometry'),
        edge('bmat', 'material', 'sbm', 'material'),
        edge('nrm', 'normal', 'sep', 'vector'),
        edge('sep', 'y', 'cmp', 'a'),
        edge('sbm', 'geometry', 'dist', 'mesh'),
        edge('cmp', 'result', 'dist', 'selection'),
        edge('crys', 'geometry', 'scm', 'geometry'),
        edge('cmat', 'material', 'scm', 'material'),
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
    const mat = createGeoNode('material_pbr', { x: 660, y: 220 }, {
      id: 'gmat',
      params: { name: 'Ground', color: '#4c6638', roughness: 0.94, metalness: 0 },
    });
    const setMat = createGeoNode('set_material', { x: 900, y: 0 }, { id: 'setmat' });

    const distG = createGeoNode('distribute_points', { x: 1120, y: 160 }, {
      id: 'distg',
      params: { mode: 'poisson', density: 1.8, distanceMin: 0.55, seed: 10 },
    });
    const grass = createGeoNode('jforge_grass', { x: 900, y: 380 }, {
      id: 'grass',
      params: { preset: 'Meadow', style: 'lowpoly', count: 22, height: 0.45, seed: 4 },
    });
    const instG = createGeoNode('instance_on_points', { x: 1360, y: 220 }, {
      id: 'instg',
      params: { alignToNormal: false, scaleJitter: 0.35, yawJitter: 180 },
    });

    const distR = createGeoNode('distribute_points', { x: 1120, y: 500 }, {
      id: 'distr',
      params: { mode: 'poisson', density: 0.25, distanceMin: 1.4, seed: 22 },
    });
    const rock = createGeoNode('jforge_rock', { x: 900, y: 680 }, {
      id: 'rock',
      params: { preset: 'Boulder', style: 'lowpoly', size: 0.7, moss: 0.2, seed: 15 },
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
      ],
      nodes: [inp, grid, noise, mul, comb, setPos, mat, setMat, distG, grass, instG, distR, rock, instR, join, out],
      edges: [
        edge('gi', 'noise_scale', 'noise', 'scale'),
        edge('gi', 'height', 'mul', 'b'),
        edge('noise', 'fac', 'mul', 'a'),
        edge('mul', 'value', 'comb', 'y'),
        edge('grid', 'geometry', 'setpos', 'geometry'),
        edge('comb', 'vector', 'setpos', 'offset'),
        edge('setpos', 'geometry', 'setmat', 'geometry'),
        edge('gmat', 'material', 'setmat', 'material'),
        edge('setmat', 'geometry', 'distg', 'mesh'),
        edge('distg', 'points', 'instg', 'points'),
        edge('grass', 'geometry', 'instg', 'instance'),
        edge('setmat', 'geometry', 'distr', 'mesh'),
        edge('distr', 'points', 'instr', 'points'),
        edge('rock', 'geometry', 'instr', 'instance'),
        edge('setmat', 'geometry', 'join', 'geometry'),
        edge('instg', 'instances', 'join', 'geometry'),
        edge('instr', 'instances', 'join', 'geometry'),
        edge('join', 'geometry', 'out', 'geometry'),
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
