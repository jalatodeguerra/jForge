import { makeCurveFn, parseCurve, parseGradient, sampleGradient } from '../rampCurve';
import {
  addTreeRoots,
  bendTreeSkeleton,
  buildGrassClump,
  buildRockPile,
  deformFoliageWind,
  erodeRockMesh,
  extractTreeBranchPoints,
  fractureRockMesh,
  graftTreeSkeletons,
  makeFlowerHead,
  makeGrassBlade,
  makeShrubFrame,
  pruneTreeSkeleton,
  strataRockMesh,
} from './natureOps';
import {
  alignEulerToVector,
  fbm3D,
  gradient3D,
  hashFloat1,
  hexToRgba,
  makeField,
  rgbaToHex,
  toBoolField,
  toColorField,
  toFloatField,
  toIntField,
  toVec3Field,
  voronoi3D,
  wave3D,
  evalConstantBool,
  evalConstantColor,
  evalConstantFloat,
  evalConstantInt,
  evalConstantVec3,
} from './fields';
import {
  applySeasonClimate,
  arrangeGeometryList,
  computeBoundingBox,
  curveToMesh,
  curveToPoints,
  defaultMaterial,
  deleteGeometry,
  distributePointsOnFaces,
  extrudeGeoSet,
  instanceOnPoints,
  joinGeoSets,
  makeConeMesh,
  makeCubeMesh,
  makeCurveBezier,
  makeCurveCircle,
  makeCurveLine,
  makeCurveSpiral,
  makeCylinderMesh,
  makeGridMesh,
  makeIcosphereMesh,
  makeTerrainMesh,
  mergeByDistance,
  meshToPoints,
  realizeInstances,
  resampleCurve,
  scatterOnSurface,
  setCurveRadius,
  setCurveTilt,
  setMaterialGeoSet,
  setPositionGeoSet,
  setShadeSmooth,
  setWindAttribute,
  storeNamedAttribute,
  subdivideGeoSet,
  surfaceVines,
  transformGeoSet,
  transformInstances,
} from './meshOps';
import {
  arrayDuplicateGeoSet,
  captureAttributeGeoSet,
  computeAttributeStatistic,
  convexHullGeoSet,
  flipFacesGeoSet,
  makeCurveArc,
  makeCurveStar,
  makePointsGrid,
  makeTorusMesh,
  makeUVSphereMesh,
  scaleElementsGeoSet,
  setVertexColorGeoSet,
  simpleDeformGeoSet,
  smoothCurveGeoSet,
  solidifyGeoSet,
  trimCurveGeoSet,
  uvProjectGeoSet,
} from './modelingOps';
import {
  buildImageMaterial,
  buildPbrMaterialNode,
  clearMixedTextureCache,
  composeMixedImage,
  evalMixedImage,
  isGeoImageValue,
  isMixedTexNodeType,
  rawTexTypeOf,
} from './mixedTexture';
import { sampleMaskDataUrl } from './maskCache';
import { getGeoNodeDef, loadGeoGroupLibrary } from './nodes';
import { getGeoResolvers } from './resolvers';
import { kitParamsOf } from './kitNodes';
import { sdfBoolean, voxelRemesh } from './sdfOps';
import { queryGeometryProximity, queryRaycast, sampleNearestSurface } from './spatial';
import {
  defaultMaterialInputValue,
  emptyGeoSet,
  type FieldContext,
  type GeoCanopyHint,
  type GeoEvalOptions,
  type GeoEvalResult,
  type GeoGraphData,
  type GeoGraphEdge,
  type GeoGraphNode,
  type GeoGroupDef,
  type GeoImageValue,
  type GeoMaterialInputValue,
  type GeoMaterialSpec,
  type GeoNodeStats,
  type GeoPbrChannels,
  type GeoSet,
  type GeoSkeletonValue,
  type RGBA,
  type Vec3,
} from './types';

const MAX_CACHE = 480;

interface CacheEntry {
  outputs: Record<string, any>;
  stats: GeoNodeStats;
  thumbUrl?: string;
}

const nodeCache = new Map<string, CacheEntry>();

export function clearGeoEvalCache(): void {
  nodeCache.clear();
  clearMixedTextureCache();
}

function stableHash(v: any): string {
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

function isGeoSet(v: any): v is GeoSet {
  return Boolean(v && typeof v === 'object' && Array.isArray(v.meshes) && Array.isArray(v.instances));
}

function asGeoSet(v: any): GeoSet {
  return isGeoSet(v) ? v : emptyGeoSet();
}

function asMaterial(v: any): GeoMaterialSpec {
  if (v && typeof v === 'object' && typeof v.color === 'string' && typeof v.id === 'string') {
    return v as GeoMaterialSpec;
  }
  return defaultMaterial('Material', '#9aa3ad');
}

function resolveMaterialInput(
  raw: any,
  fallbackName: string,
  resolvers: ReturnType<typeof getGeoResolvers>
): GeoMaterialSpec {
  if (raw && typeof raw === 'object' && typeof raw.color === 'string' && typeof raw.id === 'string') {
    return raw as GeoMaterialSpec;
  }
  const val: GeoMaterialInputValue =
    typeof raw === 'string'
      ? defaultMaterialInputValue({ color: raw })
      : defaultMaterialInputValue(raw && typeof raw === 'object' ? raw : {});
  if (val.mode === 'texture' && val.textureId && resolvers) {
    const resolved = resolvers.resolveTexture(val.textureId);
    if (resolved) {
      const ds = Boolean(val.doubleSide);
      const fs = Boolean(val.flatShading);
      return {
        ...resolved.material,
        id: `${resolved.material.id}_${ds ? 1 : 0}_${fs ? 1 : 0}`,
        doubleSide: ds,
        flatShading: fs,
        overrideThreeProps: Boolean(ds || fs),
      };
    }
  }
  const r = Math.max(0, Math.min(1, Number(val.roughness ?? 0.72)));
  const m = Math.max(0, Math.min(1, Number(val.metalness ?? 0)));
  const ei = Math.max(0, Number(val.emissiveIntensity ?? 0));
  const ds = Boolean(val.doubleSide);
  const fs = Boolean(val.flatShading);
  return defaultMaterial(fallbackName, val.color || '#7a8a78', {
    id: `matin_${fallbackName}_${val.color}_${r}_${m}_${val.emissive || ''}_${ei}_${ds ? 1 : 0}_${fs ? 1 : 0}`,
    roughness: r,
    metalness: m,
    emissive: val.emissive && ei > 0 ? val.emissive : undefined,
    emissiveIntensity: ei,
    doubleSide: ds,
    flatShading: fs,
  });
}

export function computeGeoStats(geo: GeoSet | null | undefined, ms = 0): GeoNodeStats {
  if (!geo) return { verts: 0, tris: 0, curves: 0, points: 0, instances: 0, ms };
  let verts = 0;
  let tris = 0;
  for (const m of geo.meshes) {
    verts += Math.floor(m.positions.length / 3);
    tris += Math.floor(m.indices.length / 3);
  }
  const curves = geo.curves ? geo.curves.splines.length : 0;
  const points = geo.points ? Math.floor(geo.points.positions.length / 3) : 0;
  const instances = geo.instances.length;
  // Include instance estimate in tris/verts if realized preview isn't built
  for (const it of geo.instances) {
    const sub = computeGeoStats(it.geo, 0);
    verts += sub.verts;
    tris += sub.tris;
  }
  return { verts, tris, curves, points, instances, ms };
}

function isGeoSkeletonValue(v: any): v is GeoSkeletonValue {
  return Boolean(v && typeof v === 'object' && v.__skeleton === true && isGeoSet(v.curves));
}

function pickBestOutput(outputs: Record<string, any>): GeoSet | null {
  for (const k of ['geometry', 'full', 'instances', 'mesh', 'curve', 'curves', 'points', 'box', 'output', 'bark', 'leaves']) {
    if (isGeoSet(outputs[k])) return outputs[k];
  }
  if (isGeoSkeletonValue(outputs.skeleton)) return outputs.skeleton.curves;
  for (const v of Object.values(outputs)) {
    if (isGeoSet(v)) return v;
    if (isGeoSkeletonValue(v)) return v.curves;
  }
  return null;
}

function getExternalStamp(node: GeoGraphNode): string {
  const resolvers = getGeoResolvers();
  if (!resolvers) return '';
  const parts: string[] = [];
  if (node.data.nodeType === 'jforge_asset') {
    parts.push(resolvers.getAssetStamp(String(node.data.params?.assetId || '')));
  } else if (node.data.nodeType === 'jforge_texture') {
    parts.push(resolvers.getTextureStamp(String(node.data.params?.textureId || '')));
  }
  const params = node.data.params;
  if (params && typeof params === 'object') {
    for (const [k, v] of Object.entries(params)) {
      if (v && typeof v === 'object' && v.mode === 'texture' && v.textureId) {
        parts.push(`${k}:${resolvers.getTextureStamp(String(v.textureId))}`);
      }
    }
  }
  return parts.join('|');
}

function isCacheableOutput(outputs: Record<string, any>): boolean {
  for (const v of Object.values(outputs)) {
    if (v && typeof v === 'object' && v.__field === true) return false;
  }
  return true;
}

function topoSort(nodes: GeoGraphNode[], edges: GeoGraphEdge[]): GeoGraphNode[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const indeg = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const n of nodes) {
    indeg.set(n.id, 0);
    adj.set(n.id, []);
  }
  for (const e of edges) {
    if (!byId.has(e.source) || !byId.has(e.target) || e.source === e.target) continue;
    adj.get(e.source)!.push(e.target);
    indeg.set(e.target, (indeg.get(e.target) || 0) + 1);
  }
  const queue: GeoGraphNode[] = [];
  for (const n of nodes) {
    if ((indeg.get(n.id) || 0) === 0) queue.push(n);
  }
  const order: GeoGraphNode[] = [];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    order.push(cur);
    for (const nxt of adj.get(cur.id) || []) {
      const d = (indeg.get(nxt) || 0) - 1;
      indeg.set(nxt, d);
      if (d === 0) queue.push(byId.get(nxt)!);
    }
  }
  // If a cycle somehow existed, append remaining deterministically
  if (order.length < nodes.length) {
    const seen = new Set(order.map((n) => n.id));
    for (const n of nodes) {
      if (!seen.has(n.id)) order.push(n);
    }
  }
  return order;
}

/* A Tree Bark node meshes the trunk its canopy needs (facets and hidden twigs differ by style), but the
 * style is a setting of the Tree Canopy. So look up the canopy each skeleton feeds, in and out of groups. */
interface HintScope {
  nodes: GeoGraphNode[];
  edges: GeoGraphEdge[];
  path: string;
  parent?: { scope: HintScope; node: GeoGraphNode };
}

const groupTargets = (gi: GeoGroupDef['inputs'][number]) =>
  gi.targets?.length ? gi.targets : gi.nodeId ? [{ nodeId: gi.nodeId, port: gi.port }] : [];

function canopiesFedBy(
  scope: HintScope,
  nodeId: string,
  port: string,
  out: GeoGraphNode[],
  visited = new Set<string>()
): void {
  const reach = (sc: HintScope, targetId: string, targetPort: string) => {
    const n = sc.nodes.find((x) => x.id === targetId);
    if (!n) return;
    if (n.data.nodeType === 'tree_canopy' && targetPort === 'skeleton') out.push(n);
    else if (n.data.nodeType === 'reroute') {
      if (!visited.has(n.id)) {
        visited.add(n.id);
        canopiesFedBy(sc, n.id, 'out', out, visited);
      }
    } else if (
      (n.data.nodeType === 'tree_prune' || n.data.nodeType === 'tree_bend' || n.data.nodeType === 'tree_roots') &&
      targetPort === 'skeleton'
    ) {
      if (!visited.has(n.id)) {
        visited.add(n.id);
        canopiesFedBy(sc, n.id, 'skeleton', out, visited);
      }
    } else if (n.data.nodeType === 'tree_graft' && (targetPort === 'skeletonA' || targetPort === 'skeletonB')) {
      if (!visited.has(n.id)) {
        visited.add(n.id);
        canopiesFedBy(sc, n.id, 'skeleton', out, visited);
      }
    } else if (n.data.nodeType === 'geo_group' && n.data.group) {
      const g = n.data.group;
      const inner: HintScope = { nodes: g.nodes, edges: g.edges, path: `${sc.path}${n.id}/`, parent: { scope: sc, node: n } };
      for (const gi of g.inputs) {
        if (gi.id === targetPort) for (const tgt of groupTargets(gi)) reach(inner, tgt.nodeId, tgt.port);
      }
    }
  };
  for (const e of scope.edges) {
    if (e.source === nodeId && (e.sourceHandle || port) === port) reach(scope, e.target, e.targetHandle || '');
  }
  const up = scope.parent;
  for (const go of up?.node.data.group?.outputs || []) {
    if (go.nodeId === nodeId && go.port === port) canopiesFedBy(up!.scope, up!.node.id, go.id, out, visited);
  }
}

function collectCanopyHints(scope: HintScope, out = new Map<string, GeoCanopyHint>(), depth = 0): Map<string, GeoCanopyHint> {
  for (const n of scope.nodes) {
    if (n.data.nodeType === 'tree_skeleton' || n.data.nodeType === 'branch_sketch') {
      const fed: GeoGraphNode[] = [];
      canopiesFedBy(scope, n.id, 'skeleton', fed);
      const c = fed.find((x) => !x.data.muted) || fed[0];
      if (!c) continue;
      const cp = c.data.params || {};
      const leafCount = Number(cp.leafCount);
      out.set(scope.path + n.id, {
        style: cp.style || 'lowpoly',
        ...(cp.canopy ? { canopy: String(cp.canopy) } : {}),
        ...(cp.leafCount !== undefined && cp.leafCount !== '' && Number.isFinite(leafCount) ? { leafCount } : {}),
        ...(cp.season ? { season: String(cp.season) } : {}),
      });
    } else if (n.data.nodeType === 'geo_group' && n.data.group && depth < 8) {
      const g = n.data.group;
      collectCanopyHints({ nodes: g.nodes, edges: g.edges, path: `${scope.path}${n.id}/`, parent: { scope, node: n } }, out, depth + 1);
    }
  }
  return out;
}

/** Cache key part: the canopy hints a skeleton node, or any skeleton inside a group node, depends on. */
function canopyHintKey(node: GeoGraphNode, hints: Map<string, GeoCanopyHint>, prefix = ''): string {
  if (hints.size === 0) return '';
  const path = `${prefix}${node.id}`;
  if (node.data.nodeType !== 'geo_group') return hints.has(path) ? stableHash(hints.get(path)) : '';
  return [...hints].filter(([k]) => k.startsWith(`${path}/`)).map(([k, h]) => k + stableHash(h)).join(',');
}

function withCanopyHint(skeleton: GeoSkeletonValue, nodeId: string, opts: GeoEvalOptions): GeoSkeletonValue {
  const canopy = opts.canopyHints?.get(`${opts.groupPath || ''}${nodeId}`);
  return canopy ? { ...skeleton, canopy } : skeleton;
}

function evaluateNode(
  node: GeoGraphNode,
  getInput: (portId: string) => any,
  getMultiInput: (portId: string) => any[],
  isConnected: (portId: string) => boolean,
  graph: GeoGraphData,
  opts: GeoEvalOptions
): Record<string, any> {
  const p = node.data.params || {};
  const t = node.data.nodeType;
  const globalSeed = Math.floor(opts.seed ?? 0);
  const lod = Math.max(0, Math.min(2, Math.floor(opts.lod ?? 0)));
  const resolvers = getGeoResolvers();

  const numIn = (id: string, fallback: number) =>
    isConnected(id) ? evalConstantFloat(getInput(id), fallback) : evalConstantFloat(p[id], fallback);
  const intIn = (id: string, fallback: number) =>
    isConnected(id) ? evalConstantInt(getInput(id), fallback) : evalConstantInt(p[id], fallback);
  const boolIn = (id: string, fallback: boolean) =>
    isConnected(id) ? evalConstantBool(getInput(id), fallback) : evalConstantBool(p[id], fallback);
  const vecIn = (id: string, fallback: Vec3) =>
    isConnected(id) ? evalConstantVec3(getInput(id), fallback) : evalConstantVec3(p[id], fallback);
  const fieldIn = (id: string, fallback: any) => (isConnected(id) ? getInput(id) : p[id] ?? fallback);

  // Mute passthrough
  if (node.data.muted && t !== 'group_output' && t !== 'group_input' && t !== 'viewer' && !t.startsWith('export_')) {
    const def = getGeoNodeDef(node.data);
    if (def) {
      const firstGeoIn = def.inputs.find((i) => i.type === 'geometry');
      const firstGeoOut = def.outputs.find((o) => o.type === 'geometry');
      if (firstGeoIn && firstGeoOut) {
        return { [firstGeoOut.id]: asGeoSet(getInput(firstGeoIn.id)) };
      }
      if (def.inputs.length > 0 && def.outputs.length > 0) {
        return { [def.outputs[0].id]: getInput(def.inputs[0].id) };
      }
    }
    return {};
  }

  switch (t) {
    case 'reroute': {
      return { out: getInput('in') };
    }
    /* ----------------------------------------------------------- jForge */
    case 'jforge_tree': {
      const seed = intIn('seed', 1) + globalSeed;
      const trunkLen = numIn('trunkLen', 3.4);
      const trunkRad = numIn('trunkRad', 0.16);
      const leafSize = numIn('leafSize', 0.65);
      const age = numIn('age', 1);
      if (!resolvers) {
        const trunk = makeCylinderMesh(trunkRad * 0.4, trunkRad, trunkLen, 10);
        const crown = transformGeoSet(makeIcosphereMesh(leafSize * 2.2, 2), [0, trunkLen * 0.9, 0], [0, 0, 0], [1, 0.85, 1]);
        const bark = setMaterialGeoSet(trunk, defaultMaterial('Bark', '#6b4a32'));
        const leaves = setMaterialGeoSet(crown, defaultMaterial('Leaves', p.leafColor || '#3f7d2e'));
        const sk = makeCurveLine([0, 0, 0], [0, trunkLen, 0], 8);
        return { geometry: joinGeoSets([bark, leaves]), bark, leaves, skeleton: sk };
      }
      const res = resolvers.buildTree({
        preset: p.preset,
        style: p.style,
        seed,
        lod,
        trunkLen: isConnected('trunkLen') || p.trunkLen !== undefined ? trunkLen : undefined,
        trunkRad: isConnected('trunkRad') || p.trunkRad !== undefined ? trunkRad : undefined,
        levels: Number.isFinite(Number(p.levels)) ? Number(p.levels) : undefined,
        leafSize: isConnected('leafSize') || p.leafSize !== undefined ? leafSize : undefined,
        leafColor: p.leafColor || undefined,
        age: Math.max(0.1, Math.min(1, age)),
        kitParams: kitParamsOf(p),
      });
      if (res.branches) {
        res.full.skeleton = res.branches;
      }
      return { geometry: res.full, bark: res.bark, leaves: res.leaves, skeleton: res.skeleton };
    }

    case 'jforge_rock': {
      const size = numIn('size', 1.2);
      const moss = numIn('moss', 0.25);
      const seed = intIn('seed', 1) + globalSeed;
      if (!resolvers) {
        const base = makeIcosphereMesh(size * 0.5, 2);
        const deformed = setPositionGeoSet(base, true, undefined, makeField('vector', (ctx) => {
          const n = (fbm3D(ctx.position[0] * 1.6, ctx.position[1] * 1.6, ctx.position[2] * 1.6, { octaves: 3, seed }) - 0.5) * size * 0.35;
          return [ctx.normal[0] * n, ctx.normal[1] * n * 0.7, ctx.normal[2] * n];
        }));
        return { geometry: setMaterialGeoSet(deformed, defaultMaterial('Rock', p.color || '#7a7d80', { flatShading: true })) };
      }
      return {
        geometry: resolvers.buildRock({
          preset: p.preset,
          style: p.style,
          seed,
          lod,
          size,
          moss,
          color: p.color || undefined,
          kitParams: kitParamsOf(p),
        }),
      };
    }

    case 'jforge_grass': {
      const count = intIn('count', 28);
      const height = numIn('height', 0.45);
      const seed = intIn('seed', 1) + globalSeed;
      if (!resolvers) {
        const blades: GeoSet[] = [];
        const n = Math.max(3, Math.min(20, Math.round(count / 3)));
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const b = makeConeMesh(0.035, height * (0.7 + hashFloat1(i, seed) * 0.6), 4);
          blades.push(transformGeoSet(b, [Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08], [15, (a * 180) / Math.PI, 0], [1, 1, 1]));
        }
        return { geometry: setMaterialGeoSet(joinGeoSets(blades), defaultMaterial('Grass', p.color || '#4f8c35', { doubleSide: true })) };
      }
      const optNum = (k: string) =>
        p[k] !== undefined && p[k] !== '' && Number.isFinite(Number(p[k])) ? Number(p[k]) : undefined;
      const optStr = (k: string) =>
        typeof p[k] === 'string' && p[k] !== '' ? (p[k] as string) : undefined;
      const res = resolvers.buildGrass({
        preset: p.preset,
        style: p.style,
        seed,
        lod,
        count,
        height,
        color: optStr('color'),
        color2: optStr('color2'),
        radius: optNum('radius'),
        width: optNum('width'),
        lean: optNum('lean'),
        bend: optNum('bend'),
        classic: p.classic,
        kitParams: kitParamsOf(p),
        material: isConnected('material') ? resolveMaterialInput(getInput('material'), 'Grass', resolvers) : undefined,
      });
      return { geometry: res };
    }

    case 'jforge_bush': {
      const size = numIn('size', 0.85);
      const density = numIn('density', 1.0);
      const seed = intIn('seed', 1) + globalSeed;
      if (!resolvers) {
        const sph = transformGeoSet(makeIcosphereMesh(size * 0.5, 2), [0, size * 0.4, 0], [0, 0, 0], [1.2, 0.85, 1.1]);
        return { geometry: setMaterialGeoSet(sph, defaultMaterial('Bush', p.color || '#3c6e2f', { flatShading: true })) };
      }
      const optNum = (k: string) =>
        p[k] !== undefined && p[k] !== '' && Number.isFinite(Number(p[k])) ? Number(p[k]) : undefined;
      const optStr = (k: string) =>
        typeof p[k] === 'string' && p[k] !== '' ? (p[k] as string) : undefined;
      return {
        geometry: resolvers.buildBush({
          preset: p.preset,
          style: p.style,
          seed,
          lod,
          size,
          density,
          color: optStr('color'),
          color2: optStr('color2'),
          blobs: optNum('blobs'),
          leafSize: optNum('leafSize'),
          shell: optNum('shell'),
          snow: optNum('snow'),
          fruit: optNum('fruit'),
          classic: p.classic,
          material: isConnected('material') ? resolveMaterialInput(getInput('material'), 'Bush', resolvers) : undefined,
        }),
      };
    }

    case 'tree_skeleton': {
      const seed = intIn('seed', 1) + globalSeed;
      const trunkLen = numIn('trunkLen', 3.4);
      const trunkRad = numIn('trunkRad', 0.18);
      const age = numIn('age', 1);
      if (!resolvers) {
        const curves = makeCurveLine([0, 0, 0], [0, trunkLen, 0], 8);
        const skeleton: GeoSkeletonValue = {
          __skeleton: true,
          treeData: null,
          curves,
          style: 'lowpoly',
          preset: String(p.preset || 'Oak'),
          seed,
          patch: { trunkLen, trunkRad, age, levels: Number(p.levels ?? 2) },
        };
        return { skeleton, curves };
      }
      const optNum = (k: string) =>
        p[k] !== undefined && p[k] !== '' && Number.isFinite(Number(p[k])) ? Number(p[k]) : undefined;
      const optInNum = (k: string, def: number) =>
        isConnected(k) || (p[k] !== undefined && p[k] !== '' && Number.isFinite(Number(p[k]))) ? numIn(k, def) : undefined;
      const optInInt = (k: string, def: number) =>
        isConnected(k) || (p[k] !== undefined && p[k] !== '' && Number.isFinite(Number(p[k]))) ? intIn(k, def) : undefined;
      const optStr = (k: string) =>
        typeof p[k] === 'string' && p[k] !== '' ? (p[k] as string) : undefined;
      const res = resolvers.buildTreeSkeleton({
        preset: p.preset,
        seed,
        lod,
        trunkLen: isConnected('trunkLen') || p.trunkLen !== undefined ? trunkLen : undefined,
        trunkRad: isConnected('trunkRad') || p.trunkRad !== undefined ? trunkRad : undefined,
        levels: Number.isFinite(Number(p.levels)) ? Number(p.levels) : undefined,
        age: Math.max(0.1, Math.min(1, age)),
        shape: optStr('shape') as any,
        phyllo: optStr('phyllo') as any,
        gnarl: optInNum('gnarl', 0.12),
        trunkGnarl: optNum('trunkGnarl'),
        angle: optInNum('angle', 50),
        upPull: optNum('upPull'),
        taper: optNum('taper'),
        flare: optNum('flare'),
        branchCount: optInInt('branchCount', 8),
        lenRatio: optNum('lenRatio'),
        droop: optInNum('droop', 0),
        trunks: optNum('trunks'),
        roots: optNum('roots'),
        classic: p.classic,
        kitParams: kitParamsOf(p),
      });
      return { skeleton: withCanopyHint(res.skeleton, node.id, opts), curves: res.curves };
    }

    case 'tree_bark': {
      const skel = getInput('skeleton');
      const mat = isConnected('material') ? resolveMaterialInput(getInput('material'), 'Bark', resolvers) : undefined;
      if (!isGeoSkeletonValue(skel)) {
        return { geometry: emptyGeoSet() };
      }
      if (!resolvers || !skel.treeData) {
        const swept = curveToMesh(skel.curves, makeCurveCircle(0.12, 8), 0.12, 8, true);
        return { geometry: setMaterialGeoSet(swept, mat || defaultMaterial('Bark', p.barkTint || '#6b4a32')) };
      }
      const optNum = (k: string) =>
        p[k] !== undefined && p[k] !== '' && Number.isFinite(Number(p[k])) ? Number(p[k]) : undefined;
      const optInNum = (k: string, def: number) =>
        isConnected(k) || (p[k] !== undefined && p[k] !== '' && Number.isFinite(Number(p[k]))) ? numIn(k, def) : undefined;
      const optInInt = (k: string, def: number) =>
        isConnected(k) || (p[k] !== undefined && p[k] !== '' && Number.isFinite(Number(p[k]))) ? intIn(k, def) : undefined;
      return {
        geometry: resolvers.buildTreeBark(skel, {
          lod,
          barkStyle: p.barkStyle || undefined,
          barkTint: p.barkTint || undefined,
          material: mat,
          radial: optNum('radial'),
          segs: optNum('segs'),
          barkU: optNum('barkU'),
          barkV: optNum('barkV'),
          flutes: optInInt('flutes', 0),
          fluteDepth: optNum('fluteDepth'),
          buttress: optNum('buttress'),
          twist: optInNum('twist', 0),
        }),
      };
    }

    case 'tree_canopy': {
      const skel = getInput('skeleton');
      const mat = isConnected('material') ? resolveMaterialInput(getInput('material'), 'Leaves', resolvers) : undefined;
      const leafSize = numIn('leafSize', 0.65);
      if (!isGeoSkeletonValue(skel)) {
        return { geometry: emptyGeoSet() };
      }
      if (!resolvers || !skel.treeData) {
        const crown = transformGeoSet(makeIcosphereMesh(leafSize * 2.2, 2), [0, 3.0, 0], [0, 0, 0], [1, 0.85, 1]);
        return { geometry: setMaterialGeoSet(crown, mat || defaultMaterial('Leaves', p.leafColor || '#3f7d2e')) };
      }
      const optNum = (k: string) =>
        p[k] !== undefined && p[k] !== '' && Number.isFinite(Number(p[k])) ? Number(p[k]) : undefined;
      const optInNum = (k: string, def: number) =>
        isConnected(k) || (p[k] !== undefined && p[k] !== '' && Number.isFinite(Number(p[k]))) ? numIn(k, def) : undefined;
      const optStr = (k: string) =>
        typeof p[k] === 'string' && p[k] !== '' ? (p[k] as string) : undefined;
      return {
        geometry: resolvers.buildTreeCanopy(skel, {
          lod,
          style: p.style || skel.style || 'lowpoly',
          leafSize: isConnected('leafSize') || p.leafSize !== undefined ? leafSize : undefined,
          leafColor: optStr('leafColor'),
          leafColor2: optStr('leafColor2'),
          canopy: optStr('canopy') as any,
          blobs: optNum('blobs'),
          blobSize: optNum('blobSize'),
          blobLump: optNum('blobLump'),
          leafDensity: optInNum('leafDensity', 1.6),
          leafCount: optNum('leafCount'),
          leafVar: optNum('leafVar'),
          leafAngle: optNum('leafAngle'),
          snow: optInNum('snow', 0),
          fruit: optInNum('fruit', 0),
          fruitKind: optStr('fruitKind') as any,
          fruitColor: optStr('fruitColor'),
          season: optStr('season') as any,
          material: mat,
        }),
      };
    }

    case 'tree_prune': {
      const skel = getInput('skeleton');
      if (!isGeoSkeletonValue(skel)) return { skeleton: null, curves: emptyGeoSet() };
      const out = pruneTreeSkeleton(skel, {
        chance: numIn('chance', 0.25),
        trim: numIn('trim', 0),
        minHeight: numIn('minHeight', 0),
        maxHeight: numIn('maxHeight', 99),
        minLevel: Number(p.minLevel ?? 1),
        maxLevel: Number(p.maxLevel ?? 3),
        keepStubs: p.keepStubs !== false,
        stubFrac: Number(p.stubFrac ?? 0.25),
        seed: intIn('seed', 1) + globalSeed,
      });
      return { skeleton: out, curves: out.curves };
    }

    case 'tree_bend': {
      const skel = getInput('skeleton');
      if (!isGeoSkeletonValue(skel)) return { skeleton: null, curves: emptyGeoSet() };
      const out = bendTreeSkeleton(skel, {
        wind: numIn('wind', 0.35),
        windAngle: numIn('windAngle', 0),
        gravity: numIn('gravity', 0),
        twist: numIn('twist', 0),
        gnarl: numIn('gnarl', 0),
        minLevel: Number(p.minLevel ?? 0),
        exponent: Number(p.exponent ?? 1.5),
        seed: intIn('seed', 1) + globalSeed,
      });
      return { skeleton: out, curves: out.curves };
    }

    case 'tree_roots': {
      const skel = getInput('skeleton');
      if (!isGeoSkeletonValue(skel)) return { skeleton: null, curves: emptyGeoSet() };
      const surf = isConnected('surface') ? asGeoSet(getInput('surface')) : null;
      const out = addTreeRoots(skel, surf, {
        count: intIn('count', 5),
        length: numIn('length', 1.6),
        thickness: numIn('thickness', 0.55),
        arch: Number(p.arch ?? 0.45),
        gnarl: Number(p.gnarl ?? 0.35),
        bury: Number(p.bury ?? 0.12),
        subRoots: Number(p.subRoots ?? 1),
        replace: Boolean(p.replace),
        seed: intIn('seed', 1) + globalSeed,
      });
      return { skeleton: out, curves: out.curves };
    }

    case 'tree_branch_points': {
      const skel = getInput('skeleton');
      if (!isGeoSkeletonValue(skel)) return { points: emptyGeoSet() };
      const pts = extractTreeBranchPoints(skel, {
        mode: (p.mode || 'tips') as 'tips' | 'along' | 'joints' | 'crown',
        minLevel: Number(p.minLevel ?? 1),
        maxLevel: Number(p.maxLevel ?? 3),
        density: numIn('density', 1),
        offsetAlong: numIn('offsetAlong', 1),
        scaleMul: numIn('scaleMul', 1),
        seed: intIn('seed', 1) + globalSeed,
      });
      return { points: pts };
    }

    case 'tree_graft': {
      const rawA = getInput('skeletonA');
      const rawB = getInput('skeletonB');
      const skelA = isGeoSkeletonValue(rawA) ? rawA : null;
      const skelB = isGeoSkeletonValue(rawB) ? rawB : null;
      const out = graftTreeSkeletons(skelA, skelB, {
        offset: vecIn('offset', [0, 0, 0]),
        scale: numIn('scale', 1),
        rotY: numIn('rotY', 0),
        asBranches: Boolean(p.asBranches),
      });
      return { skeleton: out, curves: out ? out.curves : emptyGeoSet() };
    }

    case 'grass_blade': {
      const mat = isConnected('material') ? resolveMaterialInput(getInput('material'), 'GrassBlade', resolvers) : undefined;
      return makeGrassBlade({
        kind: (p.kind || 'blade') as 'blade' | 'reed' | 'fern' | 'wheat',
        height: numIn('height', 0.55),
        width: numIn('width', 0.06),
        bend: numIn('bend', 28),
        twist: numIn('twist', 8),
        segments: Number(p.segments ?? 4),
        taper: Number(p.taper ?? 0.92),
        fold: Number(p.fold ?? 0.35),
        leaflets: Number(p.leaflets ?? 7),
        colorBase: String(p.colorBase || '#2c5a22'),
        colorTip: String(p.colorTip || '#8ac044'),
        material: mat,
      });
    }

    case 'flower_head': {
      const mat = isConnected('material') ? resolveMaterialInput(getInput('material'), 'FlowerHead', resolvers) : undefined;
      return {
        geometry: makeFlowerHead({
          kind: (p.kind || 'daisy') as 'daisy' | 'bell' | 'clover' | 'wheat' | 'cattail',
          size: numIn('size', 0.1),
          petals: intIn('petals', 7),
          petalColor: String(p.petalColor || '#f5efe0'),
          centerColor: String(p.centerColor || '#e0a928'),
          droop: numIn('droop', 12),
          seed: intIn('seed', 1) + globalSeed,
          material: mat,
        }),
      };
    }

    case 'grass_clump': {
      const blade = isConnected('blade') ? asGeoSet(getInput('blade')) : null;
      const accent = isConnected('accent') ? asGeoSet(getInput('accent')) : null;
      const surface = isConnected('surface') ? asGeoSet(getInput('surface')) : null;
      return buildGrassClump(blade, accent, surface, {
        count: intIn('count', 28),
        radius: numIn('radius', 0.28),
        splay: numIn('splay', 26),
        heightVar: Number(p.heightVar ?? 0.28),
        accentRatio: numIn('accentRatio', 0.2),
        edgeFalloff: Number(p.edgeFalloff ?? 0.25),
        colorJitter: Number(p.colorJitter ?? 0.12),
        realize: p.realize !== false,
        seed: intIn('seed', 1) + globalSeed,
      });
    }

    case 'foliage_wind': {
      const geo = asGeoSet(getInput('geometry'));
      const collider = isConnected('collider') ? asGeoSet(getInput('collider')) : null;
      return {
        geometry: deformFoliageWind(geo, collider, {
          strength: numIn('strength', 0.35),
          windAngle: numIn('windAngle', 25),
          turbulence: Number(p.turbulence ?? 0.25),
          trampleRadius: numIn('trampleRadius', 0.75),
          gustScale: Number(p.gustScale ?? 1.4),
          phase: Number(p.phase ?? 0),
          heightPivot: Number(p.heightPivot ?? 0),
        }),
      };
    }

    case 'shrub_frame': {
      const woodMat = isConnected('woodMat') ? resolveMaterialInput(getInput('woodMat'), 'ShrubWood', resolvers) : undefined;
      const leafMat = isConnected('leafMat') ? resolveMaterialInput(getInput('leafMat'), 'ShrubFoliage', resolvers) : undefined;
      return makeShrubFrame({
        size: numIn('size', 0.85),
        heightRatio: Number(p.heightRatio ?? 0.85),
        stems: intIn('stems', 6),
        clusters: intIn('clusters', 14),
        shape: (p.shape || 'rounded') as 'rounded' | 'sprawling' | 'upright' | 'hedge',
        shellBias: Number(p.shellBias ?? 0.65),
        blobSize: Number(p.blobSize ?? 0.4),
        lump: Number(p.lump ?? 0.3),
        leafColor: String(p.leafColor || '#2f6128'),
        leafColor2: String(p.leafColor2 || '#6fa33c'),
        woodColor: String(p.woodColor || '#4e3824'),
        seed: intIn('seed', 1) + globalSeed,
        woodMat,
        leafMat,
      });
    }

    case 'rock_shape': {
      const size = numIn('size', 1.6);
      const seed = intIn('seed', 1) + globalSeed;
      if (!resolvers) {
        const base = makeIcosphereMesh(size * 0.5, 2);
        const deformed = setPositionGeoSet(base, true, undefined, makeField('vector', (ctx) => {
          const n = (fbm3D(ctx.position[0] * 1.6, ctx.position[1] * 1.6, ctx.position[2] * 1.6, { octaves: 3, seed }) - 0.5) * size * 0.35;
          return [ctx.normal[0] * n, ctx.normal[1] * n * 0.7, ctx.normal[2] * n];
        }));
        return { geometry: setMaterialGeoSet(deformed, defaultMaterial('Rock', p.color || '#7a7d80', { flatShading: true })) };
      }
      const optNum = (k: string) =>
        p[k] !== undefined && p[k] !== '' && Number.isFinite(Number(p[k])) ? Number(p[k]) : undefined;
      const optInNum = (k: string, def: number) =>
        isConnected(k) || (p[k] !== undefined && p[k] !== '' && Number.isFinite(Number(p[k]))) ? numIn(k, def) : undefined;
      const optStr = (k: string) =>
        typeof p[k] === 'string' && p[k] !== '' ? (p[k] as string) : undefined;
      return {
        geometry: resolvers.buildRockShape({
          preset: p.preset,
          style: p.style,
          seed,
          lod,
          size,
          color: optStr('color'),
          kind: optStr('kind') as any,
          riverMoss: optNum('riverMoss'),
          scaleX: optNum('scaleX'),
          scaleY: optNum('scaleY'),
          scaleZ: optNum('scaleZ'),
          planes: optNum('planes'),
          depth: optNum('depth'),
          chips: optNum('chips'),
          bevel: optNum('bevel'),
          cracks: optInNum('cracks', 0),
          strata: optInNum('strata', 0),
          warp: optInNum('warp', 0),
          count: optNum('count'),
          pileR: optNum('pileR'),
          classic: p.classic,
          kitParams: kitParamsOf(p),
        }),
      };
    }

    case 'rock_surface': {
      const geo = asGeoSet(getInput('geometry'));
      const mat = isConnected('material') ? resolveMaterialInput(getInput('material'), 'Rock', resolvers) : undefined;
      const moss = Math.max(0, Math.min(1, numIn('moss', 0.3)));
      const snow = Math.max(0, Math.min(1, numIn('snow', 0)));
      if (!resolvers) {
        return { geometry: mat ? setMaterialGeoSet(geo, mat) : geo };
      }
      const optNum = (k: string) =>
        p[k] !== undefined && p[k] !== '' && Number.isFinite(Number(p[k])) ? Number(p[k]) : undefined;
      const optInNum = (k: string, def: number) =>
        isConnected(k) || (p[k] !== undefined && p[k] !== '' && Number.isFinite(Number(p[k]))) ? numIn(k, def) : undefined;
      const optStr = (k: string) =>
        typeof p[k] === 'string' && p[k] !== '' ? (p[k] as string) : undefined;
      return {
        geometry: resolvers.buildRockSurface(geo, {
          moss,
          mossColor: p.mossColor || '#5c7c32',
          mossHeight: Number(p.mossHeight ?? 0.45),
          snow,
          topColor: optStr('topColor'),
          topAmt: optNum('topAmt'),
          edgeWear: optInNum('edgeWear', 0),
          roughness: optNum('roughness'),
          material: mat,
        }),
      };
    }

    case 'rock_fracture': {
      const geo = asGeoSet(getInput('geometry'));
      return {
        geometry: fractureRockMesh(geo, {
          planes: intIn('planes', 14),
          depth: numIn('depth', 0.22),
          chips: intIn('chips', 4),
          bevel: numIn('bevel', 0.06),
          flatTop: Number(p.flatTop ?? 0.1),
          flatBottom: p.flatBottom !== false,
          seed: intIn('seed', 1) + globalSeed,
        }),
      };
    }

    case 'rock_strata': {
      const geo = asGeoSet(getInput('geometry'));
      return {
        geometry: strataRockMesh(geo, {
          layers: numIn('layers', 3.5),
          strength: numIn('strength', 0.25),
          tilt: numIn('tilt', 8),
          noise: Number(p.noise ?? 0.35),
          sharpness: numIn('sharpness', 0.55),
          bandColor: String(p.bandColor || '#9e6240'),
          bandAmt: Number(p.bandAmt ?? 0.35),
          seed: intIn('seed', 1) + globalSeed,
        }),
      };
    }

    case 'rock_erode': {
      const geo = asGeoSet(getInput('geometry'));
      return {
        geometry: erodeRockMesh(geo, {
          cracks: numIn('cracks', 0.45),
          crackScale: Number(p.crackScale ?? 1.8),
          crackWidth: Number(p.crackWidth ?? 0.18),
          wear: numIn('wear', 0.15),
          darken: numIn('darken', 0.65),
          wetLevel: numIn('wetLevel', -10),
          seed: intIn('seed', 1) + globalSeed,
        }),
      };
    }

    case 'rock_pile': {
      const rock = isConnected('rock') ? asGeoSet(getInput('rock')) : null;
      const pebble = isConnected('pebble') ? asGeoSet(getInput('pebble')) : null;
      const surface = isConnected('surface') ? asGeoSet(getInput('surface')) : null;
      return buildRockPile(rock, pebble, surface, {
        count: intIn('count', 3),
        radius: numIn('radius', 1.15),
        stackHeight: numIn('stackHeight', 0.35),
        pebbles: intIn('pebbles', 12),
        scaleFalloff: Number(p.scaleFalloff ?? 0.42),
        embed: Number(p.embed ?? 0.14),
        realize: p.realize !== false,
        seed: intIn('seed', 1) + globalSeed,
      });
    }

    case 'branch_sketch': {
      const seed = intIn('seed', 1) + globalSeed;
      const trunkRad = numIn('trunkRad', 0.18);
      const age = numIn('age', 1);
      let strokes: number[][] = [];
      try {
        const parsed = JSON.parse(String(p.strokesJson || '[]'));
        if (Array.isArray(parsed)) {
          strokes = parsed.filter((s) => Array.isArray(s) && s.length >= 4);
        }
      } catch {
        strokes = [];
      }
      if (!resolvers) {
        const curves = makeCurveLine([0, 0, 0], [0, 3.4, 0], 8);
        const skeleton: GeoSkeletonValue = {
          __skeleton: true,
          treeData: null,
          curves,
          style: 'lowpoly',
          preset: String(p.preset || 'Oak'),
          seed,
          patch: { trunkRad, age, levels: Number(p.levels ?? 2) },
        };
        return { skeleton, curves };
      }
      const res = resolvers.buildTreeSkeleton({
        preset: p.preset,
        seed,
        lod,
        trunkRad: isConnected('trunkRad') || p.trunkRad !== undefined ? trunkRad : undefined,
        levels: Number.isFinite(Number(p.levels)) ? Number(p.levels) : undefined,
        age: Math.max(0.1, Math.min(1, age)),
        sketch: strokes.length > 0 ? strokes : undefined,
        sketchDepth: Number(p.depthSwing ?? 0.5),
      });
      return { skeleton: withCanopyHint(res.skeleton, node.id, opts), curves: res.curves };
    }

    case 'draw_leaf': {
      const dataUrl = typeof p.imageDataUrl === 'string' ? p.imageDataUrl : '';
      const img: GeoImageValue = dataUrl
        ? composeMixedImage(node.id, 'image', { src: dataUrl, fit: 'contain', channel: 'rgb', repeat: 1 }, {}, 'out')
        : composeMixedImage(node.id, 'leaf', { seed: 1 }, {}, 'out');
      const alphaCut = Number.isFinite(Number(p.alphaCut)) ? Number(p.alphaCut) : 0.45;
      const doubleSide = p.doubleSide !== false;
      const filter: 'linear' | 'nearest' = p.filter === 'nearest' ? 'nearest' : 'linear';
      const matRes = buildImageMaterial(node.id, img, { alphaCut, doubleSide, filter, res: 256 });
      const thumb = evalMixedImage(img, 96);
      return {
        image: img,
        material: matRes.material,
        __thumbUrl: thumb?.dataUrl || matRes.previewUrl || undefined,
      };
    }

    case 'sprite_atlas': {
      const wired = getInput('in');
      const src = typeof p.src === 'string' ? p.src : '';
      const img: GeoImageValue = isGeoImageValue(wired)
        ? wired
        : src
          ? composeMixedImage(node.id, 'image', { src, fit: 'contain', channel: 'rgb', repeat: 1 }, {}, 'out')
          : composeMixedImage(node.id, 'leaf_clump', { seed: 1 }, {}, 'out');
      const alphaCut = Number.isFinite(Number(p.alphaCut)) ? Number(p.alphaCut) : 0.45;
      const doubleSide = p.doubleSide !== false;
      const filter: 'linear' | 'nearest' = p.filter === 'nearest' ? 'nearest' : 'linear';
      const res = Math.max(64, Math.min(512, parseInt(String(p.res ?? '256'), 10) || 256));
      const matRes = buildImageMaterial(node.id, img, { alphaCut, doubleSide, filter, res });
      const thumb = evalMixedImage(img, 96);
      return {
        image: img,
        material: matRes.material,
        __thumbUrl: thumb?.dataUrl || matRes.previewUrl || undefined,
      };
    }

    case 'pbr_material': {
      const albedo = getInput('albedo');
      const normal = getInput('normal');
      const roughness = getInput('roughness');
      const ao = getInput('ao');
      const height = getInput('height');
      const rawColor = isConnected('color') ? evalConstantColor(getInput('color'), [1, 1, 1, 1]) : null;
      const colorHex = rawColor
        ? rgbaToHex(rawColor)
        : typeof p.color === 'string' && /^#[0-9a-f]{6}$/i.test(p.color)
          ? p.color
          : '#ffffff';
      const built = buildPbrMaterialNode(
        node.id,
        {
          albedo: isGeoImageValue(albedo) ? albedo : null,
          normal: isGeoImageValue(normal) ? normal : null,
          roughness: isGeoImageValue(roughness) ? roughness : null,
          ao: isGeoImageValue(ao) ? ao : null,
          height: isGeoImageValue(height) ? height : null,
          color: colorHex,
          roughnessVal: numIn('roughnessVal', 0.78),
          metalness: numIn('metalness', 0),
        },
        p
      );
      const colorField = makeField<RGBA>('color', (ctx) => {
        if (!built.albedoRgba) return hexToRgba(colorHex);
        let u = ctx.uv[0] % 1;
        let w = ctx.uv[1] % 1;
        if (u < 0) u += 1;
        if (w < 0) w += 1;
        const px = Math.min(built.width - 1, Math.floor(u * built.width));
        const py = Math.min(built.height - 1, Math.floor(w * built.height));
        const o = (py * built.width + px) * 4;
        return [
          built.albedoRgba[o] / 255,
          built.albedoRgba[o + 1] / 255,
          built.albedoRgba[o + 2] / 255,
          built.albedoRgba[o + 3] / 255,
        ];
      });
      const heightField = makeField<number>('float', (ctx) => {
        if (!built.heightRgba) return 0.5;
        let u = ctx.uv[0] % 1;
        let w = ctx.uv[1] % 1;
        if (u < 0) u += 1;
        if (w < 0) w += 1;
        const px = Math.min(built.width - 1, Math.floor(u * built.width));
        const py = Math.min(built.height - 1, Math.floor(w * built.height));
        const o = (py * built.width + px) * 4;
        return built.heightRgba[o] / 255;
      });
      return {
        material: built.material,
        color: colorField,
        height: heightField,
        __thumbUrl: built.previewUrl || undefined,
        __pbrChannels: built.channels,
        __pbrSources: built.sources,
      };
    }

    case 'material_preview': {
      const shape = String(p.shape || 'sphere');
      const tiling = Math.max(1, Math.min(8, Number(p.tiling ?? 2)));
      const size = Math.max(0.4, Math.min(5, Number(p.size ?? 1.8)));
      const base =
        shape === 'cube'
          ? makeCubeMesh(size, size, size, 4)
          : shape === 'plane'
            ? makeGridMesh(size * 1.4, size * 1.4, 8, 8)
            : shape === 'cylinder'
              ? makeCylinderMesh(size * 0.45, size * 0.45, size * 1.15, 32)
              : makeUVSphereMesh(size * 0.58, 32, 24);
      if (Math.abs(tiling - 1) > 1e-4) {
        for (const m of base.meshes) {
          if (m.uvs) {
            for (let i = 0; i < m.uvs.length; i++) m.uvs[i] *= tiling;
          }
        }
      }
      const mat = isConnected('material')
        ? resolveMaterialInput(getInput('material'), 'Preview', resolvers)
        : defaultMaterial('Preview', '#9aa3ad', { roughness: 0.72, metalness: 0 });
      const geo = setMaterialGeoSet(base, mat);
      // Elevate sphere/cube/cylinder slightly so they rest cleanly on y=0 ground grid
      if (shape === 'sphere') {
        return { geometry: transformGeoSet(geo, [0, size * 0.58, 0], [0, 0, 0], [1, 1, 1]) };
      }
      if (shape === 'cube') {
        return { geometry: transformGeoSet(geo, [0, size * 0.5, 0], [0, 0, 0], [1, 1, 1]) };
      }
      if (shape === 'cylinder') {
        return { geometry: transformGeoSet(geo, [0, size * 0.575, 0], [0, 0, 0], [1, 1, 1]) };
      }
      return { geometry: transformGeoSet(geo, [0, 0.02, 0], [0, 0, 0], [1, 1, 1]) };
    }

    case 'image_sample': {
      const img = getInput('image');
      const scale = numIn('scale', 1) || 1;
      const res = Math.max(32, Math.min(256, parseInt(String(p.res ?? '128'), 10) || 128));
      const vecF = isConnected('vector') ? toVec3Field(getInput('vector')) : null;
      const ev = isGeoImageValue(img) ? evalMixedImage(img, res) : null;
      const sampleAt = (ctx: FieldContext): [number, number] => {
        const v = vecF ? vecF.eval(ctx) : [ctx.uv[0], ctx.uv[1], 0];
        let u = (v[0] * scale) % 1;
        let w = (v[1] * scale) % 1;
        if (u < 0) u += 1;
        if (w < 0) w += 1;
        return [u, w];
      };
      const colorField = makeField<RGBA>('color', (ctx) => {
        if (!ev) return [0.5, 0.5, 0.5, 1];
        const [u, w] = sampleAt(ctx);
        const px = Math.min(ev.width - 1, Math.floor(u * ev.width));
        const py = Math.min(ev.height - 1, Math.floor(w * ev.height));
        const o = (py * ev.width + px) * 4;
        return [ev.rgba[o] / 255, ev.rgba[o + 1] / 255, ev.rgba[o + 2] / 255, ev.rgba[o + 3] / 255];
      });
      const valField = makeField<number>('float', (ctx) => {
        if (!ev) return 0.5;
        const [u, w] = sampleAt(ctx);
        const px = Math.min(ev.width - 1, Math.floor(u * ev.width));
        const py = Math.min(ev.height - 1, Math.floor(w * ev.height));
        const o = (py * ev.width + px) * 4;
        return (ev.rgba[o] * 0.299 + ev.rgba[o + 1] * 0.587 + ev.rgba[o + 2] * 0.114) / 255;
      });
      return { color: colorField, value: valField, __thumbUrl: ev?.dataUrl };
    }

    case 'jforge_asset': {
      const assetId = String(p.assetId || '');
      if (!assetId || !resolvers) return { geometry: emptyGeoSet() };
      const visited = new Set(opts.visitedAssets || []);
      if (opts.activeAssetId) visited.add(opts.activeAssetId);
      if (visited.has(assetId)) {
        throw new Error('Cyclic library asset reference detected');
      }
      visited.add(assetId);
      const built = resolvers.buildLibraryAsset(assetId, lod, visited, p.overrides?.assetId === assetId ? p.overrides : undefined);
      return { geometry: built || emptyGeoSet() };
    }

    /* ------------------------------------------------------------ Scene */
    case 'scene_terrain': {
      const geo = makeTerrainMesh({
        size: numIn('size', 24),
        height: numIn('height', 2.5),
        rough: numIn('rough', 0.45),
        seed: intIn('seed', 1) + globalSeed,
        res: Number(p.res ?? 44),
        color: String(p.color || '#4b6333'),
        color2: String(p.color2 || '#72613b'),
        variation: Number(p.variation ?? 0.55),
        edgeFalloff: Number(p.edgeFalloff ?? 0.14),
        material: isConnected('material')
          ? resolveMaterialInput(getInput('material'), 'Terrain', resolvers)
          : undefined,
      });
      return { geometry: geo };
    }

    case 'scene_scatter': {
      return scatterOnSurface(
        asGeoSet(getInput('terrain')),
        asGeoSet(getInput('asset')),
        {
          enabled: p.enabled !== false,
          density: numIn('density', 1.2),
          seed: intIn('seed', 1) + globalSeed,
          minScale: Number(p.minScale ?? 0.8),
          maxScale: Number(p.maxScale ?? 1.25),
          spacing: Number(p.spacing ?? 1.6),
          maxSlope: Number(p.maxSlope ?? 35),
          align: Number(p.align ?? 0.2),
          sink: Number(p.sink ?? 0.05),
          clump: Number(p.clump ?? 0.3),
          clumpScale: Number(p.clumpScale ?? 8),
          minHeight: Number(p.minHeight ?? -10),
          maxHeight: Number(p.maxHeight ?? 20),
          maxCount: Number(p.maxCount ?? 40),
        },
        isConnected('selection') ? getInput('selection') : undefined
      );
    }

    case 'scene_mask_paint': {
      const size = Math.max(1, numIn('size', 24));
      const mode = String(p.mode || 'exclude');
      const threshold = Number(p.threshold ?? 0.35);
      const dataUrl = String(p.maskDataUrl || '');
      if (!dataUrl) {
        return {
          selection: makeField<boolean>('bool', () => true),
          density: makeField<number>('float', () => 1),
        };
      }
      const densityField = makeField<number>('float', (ctx) => {
        const u = ctx.position[0] / size + 0.5;
        const v = ctx.position[2] / size + 0.5;
        const raw = sampleMaskDataUrl(dataUrl, u, v);
        return mode === 'exclude' ? 1 - raw : raw;
      });
      const selectionField = makeField<boolean>('bool', (ctx) => {
        const u = ctx.position[0] / size + 0.5;
        const v = ctx.position[2] / size + 0.5;
        const raw = sampleMaskDataUrl(dataUrl, u, v);
        const val = mode === 'exclude' ? 1 - raw : raw;
        return val >= threshold;
      });
      return {
        selection: selectionField,
        density: densityField,
        __thumbUrl: dataUrl,
      };
    }

    case 'scene_season': {
      return {
        geometry: applySeasonClimate(
          asGeoSet(getInput('geometry')),
          numIn('season', 0),
          numIn('snow', 0),
          {
            autumnHue: String(p.autumnHue || '#c86a24'),
            snowColor: String(p.snowColor || '#eef4fa'),
            snowSlope: Number(p.snowSlope ?? 0.55),
          }
        ),
      };
    }

    case 'scene_arrange': {
      const list = getMultiInput('geometry').map(asGeoSet);
      return {
        geometry: arrangeGeometryList(
          list,
          (p.layout || 'row') as 'row' | 'grid' | 'ring',
          numIn('spacing', 3.2)
        ),
      };
    }

    case 'jforge_texture': {
      const texId = String(p.textureId || '');
      const scale = numIn('scale', 1) || 1;
      const resolved = texId && resolvers ? resolvers.resolveTexture(texId) : null;
      const vecF = isConnected('vector') ? toVec3Field(getInput('vector')) : null;
      const mat = resolved?.material || defaultMaterial('TextureMat', '#8a949e');

      const sampleAt = (ctx: FieldContext): [number, number] => {
        const v = vecF ? vecF.eval(ctx) : [ctx.uv[0], ctx.uv[1], 0];
        let u = (v[0] * scale) % 1;
        let w = (v[1] * scale) % 1;
        if (u < 0) u += 1;
        if (w < 0) w += 1;
        return [u, w];
      };

      const colorField = makeField<RGBA>('color', (ctx) => {
        if (!resolved) return [0.55, 0.6, 0.58, 1];
        const [u, w] = sampleAt(ctx);
        const px = Math.min(resolved.width - 1, Math.floor(u * resolved.width));
        const py = Math.min(resolved.height - 1, Math.floor(w * resolved.height));
        const o = (py * resolved.width + px) * 4;
        return [
          resolved.albedo[o] / 255,
          resolved.albedo[o + 1] / 255,
          resolved.albedo[o + 2] / 255,
          resolved.albedo[o + 3] / 255,
        ];
      });

      const heightField = makeField<number>('float', (ctx) => {
        if (!resolved) return 0.5;
        const [u, w] = sampleAt(ctx);
        const px = Math.min(resolved.width - 1, Math.floor(u * resolved.width));
        const py = Math.min(resolved.height - 1, Math.floor(w * resolved.height));
        const o = (py * resolved.width + px) * 4;
        return resolved.heightData[o] / 255;
      });

      return { material: mat, color: colorField, height: heightField };
    }

    case 'surface_vines': {
      return {
        curves: surfaceVines(asGeoSet(getInput('target')), {
          count: intIn('count', 7),
          length: numIn('length', 4.5),
          step: Number(p.step ?? 0.14),
          spiral: numIn('spiral', 0.75),
          upward: numIn('upward', 0.9),
          noise: numIn('noise', 0.28),
          offset: numIn('offset', 0.02),
          seed: intIn('seed', 1) + globalSeed,
        }),
      };
    }

    /* -------------------------------------------------------- Primitive */
    case 'mesh_grid':
      return { geometry: makeGridMesh(numIn('sizeX', 4), numIn('sizeZ', 4), intIn('vertsX', 32), intIn('vertsZ', 32)) };
    case 'mesh_cube': {
      const s = vecIn('size', [1, 1, 1]);
      return { geometry: makeCubeMesh(s[0], s[1], s[2], intIn('segs', 1)) };
    }
    case 'mesh_cylinder':
      return { geometry: makeCylinderMesh(numIn('radiusTop', 0.4), numIn('radiusBottom', 0.5), numIn('height', 1.4), intIn('sides', 12), Number(p.heightSegs ?? 1)) };
    case 'mesh_cone':
      return { geometry: makeConeMesh(numIn('radius', 0.35), numIn('height', 1.2), intIn('sides', 6)) };
    case 'mesh_icosphere':
      return { geometry: makeIcosphereMesh(numIn('radius', 0.75), intIn('subdivisions', 2)) };
    case 'curve_line':
      return { geometry: makeCurveLine(vecIn('start', [0, 0, 0]), vecIn('end', [0, 2, 0]), intIn('count', 12)) };
    case 'curve_bezier':
      return {
        geometry: makeCurveBezier(
          vecIn('p0', [-1.4, 0.25, 0]),
          vecIn('p1', [-0.5, 0.45, 0.35]),
          vecIn('p2', [0.5, 0.25, -0.3]),
          vecIn('p3', [1.5, 0.18, 0.15]),
          intIn('resolution', 24)
        ),
      };
    case 'curve_circle':
      return { geometry: makeCurveCircle(numIn('radius', 0.6), intIn('resolution', 16)) };
    case 'curve_spiral':
      return {
        geometry: makeCurveSpiral(
          numIn('rotations', 2),
          numIn('radiusStart', 0.6),
          numIn('radiusEnd', 0.15),
          numIn('height', 2),
          intIn('resolution', 48)
        ),
      };
    case 'mesh_uv_sphere':
      return { geometry: makeUVSphereMesh(numIn('radius', 0.75), intIn('segs', 24), intIn('rings', 16)) };
    case 'mesh_torus':
      return {
        geometry: makeTorusMesh(
          numIn('majorRadius', 0.85),
          numIn('minorRadius', 0.25),
          intIn('majorSegs', 24),
          intIn('minorSegs', 12)
        ),
      };
    case 'curve_star':
      return {
        geometry: makeCurveStar(
          intIn('points', 6),
          numIn('outerRadius', 0.35),
          numIn('innerRadius', 0.22),
          numIn('twist', 0)
        ),
      };
    case 'curve_arc':
      return {
        geometry: makeCurveArc(
          numIn('radius', 2.0),
          numIn('startDeg', 0),
          numIn('sweepDeg', 180),
          intIn('resolution', 24)
        ),
      };
    case 'points_grid':
      return {
        points: makePointsGrid(
          intIn('countX', 4),
          intIn('countY', 1),
          intIn('countZ', 4),
          numIn('sizeX', 4),
          numIn('sizeY', 2),
          numIn('sizeZ', 4)
        ),
      };

    /* --------------------------------------------------------- Geometry */
    case 'join_geometry': {
      const list = getMultiInput('geometry').map(asGeoSet);
      return { geometry: joinGeoSets(list) };
    }
    case 'transform_geometry':
      return {
        geometry: transformGeoSet(
          asGeoSet(getInput('geometry')),
          vecIn('translation', [0, 0, 0]),
          vecIn('rotation', [0, 0, 0]),
          vecIn('scale', [1, 1, 1])
        ),
      };
    case 'set_position':
      return {
        geometry: setPositionGeoSet(
          asGeoSet(getInput('geometry')),
          isConnected('selection') ? getInput('selection') : undefined,
          isConnected('position') ? getInput('position') : undefined,
          fieldIn('offset', [0, 0, 0])
        ),
      };
    case 'subdivide_mesh':
      return { geometry: subdivideGeoSet(asGeoSet(getInput('geometry')), intIn('level', 1)) };
    case 'extrude_mesh':
      return {
        geometry: extrudeGeoSet(
          asGeoSet(getInput('geometry')),
          isConnected('selection') ? getInput('selection') : undefined,
          isConnected('offset') ? getInput('offset') : undefined,
          numIn('offsetScale', 0.2),
          Boolean(p.individual ?? true)
        ),
      };
    case 'delete_geometry':
      return {
        geometry: deleteGeometry(
          asGeoSet(getInput('geometry')),
          fieldIn('selection', false),
          (p.domain || 'face') as 'face' | 'point' | 'instance'
        ),
      };
    case 'set_shade_smooth':
      return { geometry: setShadeSmooth(asGeoSet(getInput('geometry')), boolIn('smooth', true)) };
    case 'set_material':
      return {
        geometry: setMaterialGeoSet(
          asGeoSet(getInput('geometry')),
          asMaterial(getInput('material')),
          isConnected('selection') ? getInput('selection') : undefined
        ),
      };
    case 'merge_by_distance':
      return { geometry: mergeByDistance(asGeoSet(getInput('geometry')), numIn('distance', 0.005)) };
    case 'bounding_box': {
      const res = computeBoundingBox(asGeoSet(getInput('geometry')));
      return { geometry: res.boxGeo, min: res.min, max: res.max };
    }
    case 'set_wind':
      return {
        geometry: setWindAttribute(
          asGeoSet(getInput('geometry')),
          fieldIn('weight', 0.5),
          fieldIn('flutter', 0.3)
        ),
      };
    case 'geometry_proximity':
      return queryGeometryProximity(
        asGeoSet(getInput('target')),
        isConnected('sourcePosition') ? getInput('sourcePosition') : undefined,
        (p.element || 'faces') as 'faces' | 'points'
      );
    case 'raycast':
      return queryRaycast(
        asGeoSet(getInput('target')),
        isConnected('sourcePosition') ? getInput('sourcePosition') : undefined,
        fieldIn('rayDirection', [0, -1, 0]),
        numIn('rayLength', 10)
      );
    case 'sample_nearest_surface':
      return sampleNearestSurface(
        asGeoSet(getInput('mesh')),
        isConnected('samplePosition') ? getInput('samplePosition') : undefined,
        String(p.attrName || '')
      );
    case 'mesh_boolean':
      return {
        geometry: sdfBoolean(
          asGeoSet(getInput('meshA')),
          asGeoSet(getInput('meshB')),
          (p.op || 'union') as 'union' | 'difference' | 'intersect',
          {
            resolution: Number(p.resolution ?? 26),
            smoothK: Number(p.smoothK ?? 0.08),
            smoothPasses: Number(p.smoothPasses ?? 1),
          }
        ),
      };
    case 'voxel_remesh':
      return {
        geometry: voxelRemesh(asGeoSet(getInput('geometry')), {
          resolution: Number(p.resolution ?? 26),
          pointRadius: Number(p.pointRadius ?? 1.4),
          smoothPasses: Number(p.smoothPasses ?? 2),
          flatShading: Boolean(p.flatShading),
        }),
      };
    case 'simple_deform':
      return {
        geometry: simpleDeformGeoSet(
          asGeoSet(getInput('geometry')),
          (p.mode || 'twist') as 'twist' | 'bend' | 'taper' | 'stretch',
          (p.axis || 'Y') as 'X' | 'Y' | 'Z',
          numIn('factor', 1.2)
        ),
      };
    case 'solidify_mesh':
      return {
        geometry: solidifyGeoSet(
          asGeoSet(getInput('geometry')),
          numIn('thickness', 0.08),
          numIn('offset', -1)
        ),
      };
    case 'scale_elements':
      return {
        geometry: scaleElementsGeoSet(
          asGeoSet(getInput('geometry')),
          isConnected('selection') ? getInput('selection') : undefined,
          fieldIn('scale', 0.85)
        ),
      };
    case 'flip_faces':
      return { geometry: flipFacesGeoSet(asGeoSet(getInput('geometry'))) };
    case 'convex_hull':
      return { geometry: convexHullGeoSet(asGeoSet(getInput('geometry'))) };
    case 'set_vertex_color':
      return {
        geometry: setVertexColorGeoSet(
          asGeoSet(getInput('geometry')),
          isConnected('selection') ? getInput('selection') : undefined,
          fieldIn('color', '#6da84b'),
          (p.blendMode || 'replace') as 'replace' | 'mix' | 'multiply' | 'add',
          fieldIn('factor', 1)
        ),
      };
    case 'uv_project':
      return {
        geometry: uvProjectGeoSet(
          asGeoSet(getInput('geometry')),
          (p.projection || 'box') as 'box' | 'planar_y' | 'planar_z' | 'cylindrical' | 'spherical',
          numIn('scale', 1),
          Number(p.offsetU ?? 0),
          Number(p.offsetV ?? 0)
        ),
      };
    case 'repeat_group': {
      const baseGeo = asGeoSet(getInput('geometry'));
      const iters = Math.max(1, Math.min(16, intIn('iterations', 3)));
      const grpId = String(p.groupId || '');
      const grp: GeoGroupDef | undefined =
        node.data.group || (grpId ? loadGeoGroupLibrary().find((g) => g.id === grpId) : undefined);
      if (!grp) return { geometry: baseGeo };

      const keepAll = Boolean(p.keepAll);
      const firstGeoIn = grp.inputs.find((gi) => gi.type === 'geometry') || grp.inputs[0];
      const firstGeoOut = grp.outputs.find((go) => go.type === 'geometry') || grp.outputs[0];
      if (!firstGeoIn || !firstGeoOut) return { geometry: baseGeo };

      const acc: GeoSet[] = keepAll ? [baseGeo] : [];
      let cur = baseGeo;
      for (let i = 0; i < iters; i++) {
        const subNodes: GeoGraphNode[] = JSON.parse(JSON.stringify(grp.nodes));
        const subEdges: GeoGraphEdge[] = JSON.parse(JSON.stringify(grp.edges));
        const subVals = new Map<string, Record<string, any>>();
        const synthId = `__rep_in_${i}`;
        subVals.set(synthId, { out: cur });
        subEdges.push({
          id: synthId,
          source: synthId,
          sourceHandle: 'out',
          target: firstGeoIn.nodeId,
          targetHandle: firstGeoIn.port,
        });
        const order = topoSort(subNodes, subEdges);
        for (const sn of order) {
          const sInEdges = subEdges.filter((e) => e.target === sn.id);
          const sGetIn = (pid: string) => {
            const e = sInEdges.find((x) => x.targetHandle === pid) || sInEdges[0];
            if (!e) return undefined;
            return subVals.get(e.source)?.[e.sourceHandle || 'geometry'];
          };
          const sGetMulti = (pid: string) =>
            sInEdges
              .filter((x) => x.targetHandle === pid)
              .map((e) => subVals.get(e.source)?.[e.sourceHandle || 'geometry']);
          const sIsConn = (pid: string) => sInEdges.some((x) => x.targetHandle === pid);
          subVals.set(sn.id, evaluateNode(sn, sGetIn, sGetMulti, sIsConn, graph, { ...opts, seed: globalSeed + i }));
        }
        const nextVal = subVals.get(firstGeoOut.nodeId)?.[firstGeoOut.port];
        if (isGeoSet(nextVal)) {
          cur = nextVal;
          if (keepAll) acc.push(cur);
        }
      }
      return { geometry: keepAll ? joinGeoSets(acc) : cur };
    }

    /* ------------------------------------------------------------ Curve */
    case 'resample_curve':
      return {
        curve: resampleCurve(
          asGeoSet(getInput('curve')),
          (p.mode || 'count') as 'count' | 'length',
          intIn('count', 20),
          numIn('length', 0.25)
        ),
      };
    case 'set_curve_radius':
      return {
        curve: setCurveRadius(
          asGeoSet(getInput('curve')),
          isConnected('selection') ? getInput('selection') : undefined,
          fieldIn('radius', 0.2)
        ),
      };
    case 'set_curve_tilt':
      return {
        curve: setCurveTilt(
          asGeoSet(getInput('curve')),
          isConnected('selection') ? getInput('selection') : undefined,
          fieldIn('tilt', 0)
        ),
      };
    case 'curve_to_mesh':
      return {
        geometry: curveToMesh(
          asGeoSet(getInput('curve')),
          isConnected('profile') ? asGeoSet(getInput('profile')) : null,
          intIn('sides', 8),
          numIn('radius', 0.1),
          Boolean(p.fillCaps ?? true)
        ),
      };
    case 'curve_to_points':
      return {
        points: curveToPoints(
          asGeoSet(getInput('curve')),
          (p.mode || 'count') as 'evaluated' | 'count' | 'length',
          intIn('count', 16),
          numIn('length', 0.3)
        ),
      };
    case 'trim_curve':
      return {
        curve: trimCurveGeoSet(asGeoSet(getInput('curve')), numIn('start', 0), numIn('end', 0.75)),
      };
    case 'smooth_curve':
      return {
        curve: smoothCurveGeoSet(asGeoSet(getInput('curve')), intIn('iterations', 2)),
      };

    /* -------------------------------------------------------- Instances */
    case 'distribute_points':
      return {
        points: distributePointsOnFaces(
          asGeoSet(getInput('mesh')),
          {
            mode: (p.mode || 'random') as 'random' | 'poisson',
            density: numIn('density', 14),
            distanceMin: numIn('distanceMin', 0.28),
            seed: intIn('seed', 1) + globalSeed,
          },
          isConnected('selection') ? getInput('selection') : undefined,
          isConnected('densityFactor') ? getInput('densityFactor') : undefined
        ),
      };
    case 'mesh_to_points':
      return {
        points: meshToPoints(
          asGeoSet(getInput('mesh')),
          (p.mode || 'vertices') as 'vertices' | 'faces',
          isConnected('selection') ? getInput('selection') : undefined
        ),
      };
    case 'instance_on_points':
      return {
        instances: instanceOnPoints(
          asGeoSet(getInput('points')),
          asGeoSet(getInput('instance')),
          isConnected('selection') ? getInput('selection') : undefined,
          isConnected('rotation') ? getInput('rotation') : undefined,
          fieldIn('scale', [1, 1, 1]),
          {
            alignToNormal: Boolean(p.alignToNormal ?? true),
            pickRandom: Boolean(p.pickRandom ?? false),
            scaleJitter: Number(p.scaleJitter ?? 0.25),
            yawJitter: Number(p.yawJitter ?? 180),
            seed: globalSeed + 1,
          }
        ),
      };
    case 'transform_instances':
      return {
        instances: transformInstances(
          asGeoSet(getInput('instances')),
          (p.mode || 'rotate') as 'translate' | 'rotate' | 'scale',
          isConnected('selection') ? getInput('selection') : undefined,
          fieldIn('vector', p.mode === 'scale' ? [1, 1, 1] : [0, 0, 0]),
          Boolean(p.localSpace ?? true)
        ),
      };
    case 'realize_instances':
      return { geometry: realizeInstances(asGeoSet(getInput('geometry'))) };
    case 'array_duplicate':
      return {
        instances: arrayDuplicateGeoSet(
          asGeoSet(getInput('geometry')),
          (p.mode || 'linear') as 'linear' | 'radial',
          intIn('count', 5),
          vecIn('offset', [1.5, 0, 0]),
          vecIn('rotDeg', [0, 0, 0]),
          numIn('scale', 1.0),
          numIn('radius', 2.0),
          (p.axis || 'Y') as 'X' | 'Y' | 'Z'
        ),
      };

    /* ------------------------------------------------------------ Field */
    case 'input_position':
      return { position: makeField<Vec3>('vector', (ctx) => [ctx.position[0], ctx.position[1], ctx.position[2]]) };
    case 'input_normal':
      return { normal: makeField<Vec3>('vector', (ctx) => [ctx.normal[0], ctx.normal[1], ctx.normal[2]]) };
    case 'input_index':
      return { index: makeField<number>('int', (ctx) => ctx.index) };
    case 'spline_parameter':
      return {
        factor: makeField<number>('float', (ctx) => ctx.splineFactor ?? 0),
        length: makeField<number>('float', (ctx) => ctx.splineLength ?? 1),
        index: makeField<number>('int', (ctx) => ctx.splineIndex ?? 0),
      };
    case 'noise_3d': {
      const vecF = isConnected('vector') ? toVec3Field(getInput('vector')) : null;
      const scaleF = toFloatField(fieldIn('scale', 2.0), 2.0);
      const oct = intIn('detail', 3);
      const rough = numIn('roughness', 0.5);
      const mode = (p.mode || 'fbm') as 'fbm' | 'ridged' | 'billow';
      const seed = Math.floor(Number(p.seed ?? 0)) + globalSeed;
      return {
        fac: makeField<number>('float', (ctx) => {
          const v = vecF ? vecF.eval(ctx) : ctx.position;
          const s = scaleF.eval(ctx);
          return fbm3D(v[0] * s, v[1] * s, v[2] * s, { octaves: oct, roughness: rough, mode, seed });
        }),
        color: makeField<RGBA>('color', (ctx) => {
          const v = vecF ? vecF.eval(ctx) : ctx.position;
          const s = scaleF.eval(ctx);
          const r = fbm3D(v[0] * s, v[1] * s, v[2] * s, { octaves: oct, roughness: rough, mode, seed });
          const g = fbm3D(v[0] * s + 13.7, v[1] * s, v[2] * s, { octaves: oct, roughness: rough, mode, seed: seed + 11 });
          const b = fbm3D(v[0] * s, v[1] * s + 27.3, v[2] * s, { octaves: oct, roughness: rough, mode, seed: seed + 23 });
          return [r, g, b, 1];
        }),
      };
    }
    case 'voronoi_3d': {
      const vecF = isConnected('vector') ? toVec3Field(getInput('vector')) : null;
      const scaleF = toFloatField(fieldIn('scale', 4), 4);
      const rand = numIn('randomness', 1);
      const seed = Math.floor(Number(p.seed ?? 0)) + globalSeed;
      return {
        distance: makeField<number>('float', (ctx) => {
          const v = vecF ? vecF.eval(ctx) : ctx.position;
          const s = scaleF.eval(ctx);
          return voronoi3D(v[0] * s, v[1] * s, v[2] * s, { randomness: rand, seed }).distance;
        }),
        edge: makeField<number>('float', (ctx) => {
          const v = vecF ? vecF.eval(ctx) : ctx.position;
          const s = scaleF.eval(ctx);
          return voronoi3D(v[0] * s, v[1] * s, v[2] * s, { randomness: rand, seed }).edgeDistance;
        }),
        color: makeField<RGBA>('color', (ctx) => {
          const v = vecF ? vecF.eval(ctx) : ctx.position;
          const s = scaleF.eval(ctx);
          const c = voronoi3D(v[0] * s, v[1] * s, v[2] * s, { randomness: rand, seed }).color;
          return [c[0], c[1], c[2], 1];
        }),
      };
    }
    case 'wave_texture': {
      const vecF = isConnected('vector') ? toVec3Field(getInput('vector')) : null;
      const scaleF = toFloatField(fieldIn('scale', 4), 4);
      const distF = toFloatField(fieldIn('distortion', 1.5), 1.5);
      const detail = intIn('detail', 2);
      const mode = (p.mode || 'bands') as 'bands' | 'rings';
      const axis = (p.axis || 'Y') as 'X' | 'Y' | 'Z' | 'diagonal';
      const seed = Math.floor(Number(p.seed ?? 0)) + globalSeed;
      const evalW = (ctx: FieldContext) => {
        const v = vecF ? vecF.eval(ctx) : ctx.position;
        return wave3D(v[0], v[1], v[2], {
          mode,
          axis,
          scale: scaleF.eval(ctx),
          distortion: distF.eval(ctx),
          detail,
          seed,
        });
      };
      return {
        fac: makeField<number>('float', evalW),
        color: makeField<RGBA>('color', (ctx) => {
          const w = evalW(ctx);
          return [w, w, w, 1];
        }),
      };
    }
    case 'gradient_texture': {
      const vecF = isConnected('vector') ? toVec3Field(getInput('vector')) : null;
      const center = vecIn('center', [0, 0, 0]);
      const radius = numIn('radius', 1.5);
      const mode = (p.mode || 'linear') as 'linear' | 'spherical' | 'quadratic_sphere' | 'radial';
      const evalG = (ctx: FieldContext) => {
        const v = vecF ? vecF.eval(ctx) : ctx.position;
        return gradient3D(v[0], v[1], v[2], { mode, center, radius });
      };
      return {
        fac: makeField<number>('float', evalG),
        color: makeField<RGBA>('color', (ctx) => {
          const g = evalG(ctx);
          return [g, g, g, 1];
        }),
      };
    }
    case 'random_value': {
      const minF = toFloatField(fieldIn('min', 0.5), 0.5);
      const maxF = toFloatField(fieldIn('max', 1.2), 1.2);
      const seed = intIn('seed', 0) + globalSeed;
      const dt = p.dataType || 'float';
      if (dt === 'bool') {
        return {
          value: makeField<boolean>('bool', (ctx) => hashFloat1(ctx.id ?? ctx.index, seed) > 0.5),
        };
      }
      if (dt === 'vector') {
        return {
          value: makeField<Vec3>('vector', (ctx) => {
            const lo = minF.eval(ctx);
            const hi = maxF.eval(ctx);
            const idx = ctx.id ?? ctx.index;
            return [
              lo + (hi - lo) * hashFloat1(idx * 3, seed),
              lo + (hi - lo) * hashFloat1(idx * 3 + 1, seed + 13),
              lo + (hi - lo) * hashFloat1(idx * 3 + 2, seed + 29),
            ];
          }),
        };
      }
      return {
        value: makeField<number>('float', (ctx) => {
          const lo = minF.eval(ctx);
          const hi = maxF.eval(ctx);
          return lo + (hi - lo) * hashFloat1(ctx.id ?? ctx.index, seed);
        }),
      };
    }
    case 'material_pbr': {
      const col = isConnected('color')
        ? evalConstantColor(getInput('color'), hexToRgba('#4d7c3f'))
        : hexToRgba(String(p.color || '#4d7c3f'));
      const colorHex = rgbaToHex(col);
      const roughness = Math.max(0, Math.min(1, numIn('roughness', 0.72)));
      const metalness = Math.max(0, Math.min(1, numIn('metalness', 0)));
      const emCol = isConnected('emissive')
        ? evalConstantColor(getInput('emissive'), hexToRgba('#000000'))
        : hexToRgba(String(p.emissive || '#000000'));
      const emissiveHex = rgbaToHex(emCol);
      const emissiveIntensity = Math.max(0, numIn('emissiveIntensity', 0));
      const doubleSide = Boolean(p.doubleSide);
      const flatShading = Boolean(p.flatShading);

      if (isConnected('baseMaterial')) {
        const base = asMaterial(getInput('baseMaterial'));
        const nextColor = isConnected('color') ? colorHex : base.color;
        return {
          material: {
            ...base,
            id: `pbr_wrap_${node.id}_${base.id}_${nextColor}_${roughness}_${metalness}_${emissiveHex}_${emissiveIntensity}_${doubleSide ? 1 : 0}_${flatShading ? 1 : 0}`,
            color: nextColor,
            roughness,
            metalness,
            emissive: emissiveIntensity > 0 ? emissiveHex : undefined,
            emissiveIntensity,
            doubleSide,
            flatShading,
            overrideThreeProps: Boolean(base.threeMaterial),
          },
        };
      }

      return {
        material: defaultMaterial(String(p.name || 'Material'), colorHex, {
          id: `pbr_${node.id}_${colorHex}_${roughness}_${metalness}_${emissiveHex}_${emissiveIntensity}_${doubleSide ? 1 : 0}_${flatShading ? 1 : 0}`,
          roughness,
          metalness,
          emissive: emissiveIntensity > 0 ? emissiveHex : undefined,
          emissiveIntensity,
          doubleSide,
          flatShading,
        }),
      };
    }
    case 'value_float':
      return { value: Number(p.value ?? 1) };
    case 'value_vector':
      return { vector: evalConstantVec3(p.value, [0, 1, 0]) };
    case 'value_color':
      return { color: hexToRgba(String(p.value || '#5fa34d')) };
    case 'store_named_attribute':
      return { geometry: storeNamedAttribute(asGeoSet(getInput('geometry')), String(p.name || 'mask'), fieldIn('value', 0)) };
    case 'named_attribute': {
      const name = String(p.name || 'mask').trim();
      return {
        value: makeField<number>('float', (ctx) => {
          const arr = ctx.attributes?.[name];
          return arr && ctx.index < arr.length ? arr[ctx.index] : 0;
        }),
      };
    }
    case 'attribute_statistic':
      return computeAttributeStatistic(asGeoSet(getInput('geometry')), fieldIn('attribute', 0));
    case 'capture_attribute': {
      const res = captureAttributeGeoSet(
        asGeoSet(getInput('geometry')),
        fieldIn('value', 0),
        `__cap_${node.id}`
      );
      return { geometry: res.geometry, attribute: res.field };
    }

    /* ------------------------------------------------------------- Math */
    case 'math': {
      const aF = toFloatField(fieldIn('a', 0), 0);
      const bF = toFloatField(fieldIn('b', 1), 1);
      const op = String(p.op || 'mul');
      return {
        value: makeField<number>('float', (ctx) => {
          const a = aF.eval(ctx);
          const b = bF.eval(ctx);
          let r = 0;
          switch (op) {
            case 'add': r = a + b; break;
            case 'sub': r = a - b; break;
            case 'mul': r = a * b; break;
            case 'div': r = Math.abs(b) > 1e-8 ? a / b : 0; break;
            case 'pow': r = Math.pow(Math.max(0, a), b); break;
            case 'min': r = Math.min(a, b); break;
            case 'max': r = Math.max(a, b); break;
            case 'sin': r = Math.sin(a); break;
            case 'cos': r = Math.cos(a); break;
            case 'abs': r = Math.abs(a); break;
            case 'sqrt': r = Math.sqrt(Math.max(0, a)); break;
            case 'smooth_min': r = Math.max(0, Math.min(1, a)); break;
            default: r = a + b;
          }
          return Number.isFinite(r) ? r : 0;
        }),
      };
    }
    case 'vector_math': {
      const aF = toVec3Field(fieldIn('a', [0, 0, 0]));
      const bF = toVec3Field(fieldIn('b', [0, 0, 0]));
      const sF = toFloatField(fieldIn('scale', 1), 1);
      const op = String(p.op || 'scale');
      return {
        vector: makeField<Vec3>('vector', (ctx) => {
          const a = aF.eval(ctx);
          const b = bF.eval(ctx);
          const s = sF.eval(ctx);
          switch (op) {
            case 'add': return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
            case 'sub': return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
            case 'mul': return [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
            case 'scale': return [a[0] * s, a[1] * s, a[2] * s];
            case 'normalize': {
              const l = Math.hypot(a[0], a[1], a[2]) || 1;
              return [a[0] / l, a[1] / l, a[2] / l];
            }
            case 'cross':
              return [
                a[1] * b[2] - a[2] * b[1],
                a[2] * b[0] - a[0] * b[2],
                a[0] * b[1] - a[1] * b[0],
              ];
            default: return a;
          }
        }),
        value: makeField<number>('float', (ctx) => {
          const a = aF.eval(ctx);
          const b = bF.eval(ctx);
          if (op === 'dot') return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
          return Math.hypot(a[0], a[1], a[2]);
        }),
      };
    }
    case 'combine_xyz': {
      const xF = toFloatField(fieldIn('x', 0), 0);
      const yF = toFloatField(fieldIn('y', 0), 0);
      const zF = toFloatField(fieldIn('z', 0), 0);
      return {
        vector: makeField<Vec3>('vector', (ctx) => [xF.eval(ctx), yF.eval(ctx), zF.eval(ctx)]),
      };
    }
    case 'separate_xyz': {
      const vF = toVec3Field(fieldIn('vector', [0, 0, 0]));
      return {
        x: makeField<number>('float', (ctx) => vF.eval(ctx)[0]),
        y: makeField<number>('float', (ctx) => vF.eval(ctx)[1]),
        z: makeField<number>('float', (ctx) => vF.eval(ctx)[2]),
      };
    }
    case 'map_range': {
      const vF = toFloatField(fieldIn('value', 0.5), 0.5);
      const fMin = numIn('fromMin', 0);
      const fMax = numIn('fromMax', 1);
      const tMin = numIn('toMin', 0);
      const tMax = numIn('toMax', 1);
      const clamp = Boolean(p.clamp ?? true);
      const interp = String(p.interpolation || 'linear');
      const steps = Math.max(2, Math.min(32, Math.round(Number(p.steps ?? 4))));
      const span = fMax - fMin || 1e-6;
      return {
        result: makeField<number>('float', (ctx) => {
          let f = (vF.eval(ctx) - fMin) / span;
          if (clamp || interp === 'smoothstep' || interp === 'smootherstep' || interp === 'stepped') {
            f = Math.max(0, Math.min(1, f));
          }
          if (interp === 'smoothstep') {
            f = f * f * (3 - 2 * f);
          } else if (interp === 'smootherstep') {
            f = f * f * f * (f * (f * 6 - 15) + 10);
          } else if (interp === 'stepped') {
            f = Math.floor(f * steps) / steps;
          }
          return tMin + (tMax - tMin) * f;
        }),
      };
    }
    case 'float_curve': {
      const vF = toFloatField(fieldIn('value', 0.5), 0.5);
      const fn = makeCurveFn(parseCurve(p.curve));
      return {
        value: makeField<number>('float', (ctx) => fn(vF.eval(ctx))),
      };
    }
    case 'color_ramp': {
      const facF = toFloatField(fieldIn('fac', 0.5), 0.5);
      const stops = parseGradient(String(p.ramp || '[[0,"#243b21"],[1,"#a5cf59"]]'));
      return {
        color: makeField<RGBA>('color', (ctx) => {
          const [r, g, b] = sampleGradient(stops, Math.max(0, Math.min(1, facF.eval(ctx))));
          return [r, g, b, 1];
        }),
        value: makeField<number>('float', (ctx) => Math.max(0, Math.min(1, facF.eval(ctx)))),
      };
    }
    case 'compare': {
      const aF = toFloatField(fieldIn('a', 0), 0);
      const bF = toFloatField(fieldIn('b', 0.5), 0.5);
      const op = String(p.op || 'gt');
      return {
        result: makeField<boolean>('bool', (ctx) => {
          const a = aF.eval(ctx);
          const b = bF.eval(ctx);
          switch (op) {
            case 'gt': return a > b;
            case 'gte': return a >= b;
            case 'lt': return a < b;
            case 'lte': return a <= b;
            case 'eq': return Math.abs(a - b) < 1e-4;
            case 'neq': return Math.abs(a - b) >= 1e-4;
            default: return a > b;
          }
        }),
      };
    }
    case 'boolean_math': {
      const aF = toBoolField(fieldIn('a', true), true);
      const bF = toBoolField(fieldIn('b', true), true);
      const op = String(p.op || 'and');
      return {
        result: makeField<boolean>('bool', (ctx) => {
          const a = aF.eval(ctx);
          const b = bF.eval(ctx);
          if (op === 'or') return a || b;
          if (op === 'not') return !a;
          if (op === 'xor') return a !== b;
          return a && b;
        }),
      };
    }
    case 'mix': {
      const facF = toFloatField(fieldIn('factor', 0.5), 0.5);
      const dt = String(p.dataType || 'float');
      if (dt === 'vector') {
        const aF = toVec3Field(fieldIn('a', [0, 0, 0]));
        const bF = toVec3Field(fieldIn('b', [1, 1, 1]));
        return {
          result: makeField<Vec3>('vector', (ctx) => {
            const f = Math.max(0, Math.min(1, facF.eval(ctx)));
            const a = aF.eval(ctx);
            const b = bF.eval(ctx);
            return [a[0] * (1 - f) + b[0] * f, a[1] * (1 - f) + b[1] * f, a[2] * (1 - f) + b[2] * f];
          }),
        };
      }
      if (dt === 'color') {
        const aF = toColorField(fieldIn('a', [0, 0, 0, 1]));
        const bF = toColorField(fieldIn('b', [1, 1, 1, 1]));
        return {
          result: makeField<RGBA>('color', (ctx) => {
            const f = Math.max(0, Math.min(1, facF.eval(ctx)));
            const a = aF.eval(ctx);
            const b = bF.eval(ctx);
            return [
              a[0] * (1 - f) + b[0] * f,
              a[1] * (1 - f) + b[1] * f,
              a[2] * (1 - f) + b[2] * f,
              a[3] * (1 - f) + b[3] * f,
            ];
          }),
        };
      }
      const aF = toFloatField(fieldIn('a', 0), 0);
      const bF = toFloatField(fieldIn('b', 1), 1);
      return {
        result: makeField<number>('float', (ctx) => {
          const f = Math.max(0, Math.min(1, facF.eval(ctx)));
          return aF.eval(ctx) * (1 - f) + bF.eval(ctx) * f;
        }),
      };
    }
    case 'switch': {
      const on = boolIn('switch', false);
      return { output: on ? getInput('true') : getInput('false') };
    }
    case 'align_euler': {
      const vF = toVec3Field(fieldIn('vector', [0, 1, 0]));
      const facF = toFloatField(fieldIn('factor', 1), 1);
      const axis = (p.axis || 'Y') as 'X' | 'Y' | 'Z';
      return {
        rotation: makeField<Vec3>('vector', (ctx) => alignEulerToVector(axis, vF.eval(ctx), 'auto', facF.eval(ctx))),
      };
    }

    /* ----------------------------------------------------------- Output */
    case 'group_input': {
      const out: Record<string, any> = {};
      for (const inp of graph.exposedInputs || []) {
        const override = opts.exposedInputs?.[inp.id];
        const raw = override !== undefined ? override : inp.default;
        if (inp.type === 'color' && typeof raw === 'string') out[inp.id] = hexToRgba(raw);
        else if (inp.type === 'material') out[inp.id] = resolveMaterialInput(raw, inp.label || inp.id, resolvers);
        else out[inp.id] = raw;
      }
      return out;
    }
    case 'group_output':
    case 'viewer':
    case 'export_glb':
    case 'export_godot':
    case 'export_sprites':
    case 'export_live_link':
    case 'export_variants':
      return { geometry: asGeoSet(getInput('geometry')) };
    case 'geo_group': {
      const grp = node.data.group;
      if (!grp) return { geometry: asGeoSet(getInput('geometry')) };
      const depth = opts.groupDepth ?? 0;
      if (depth >= 8) return {};
      const subOpts: GeoEvalOptions = { ...opts, groupDepth: depth + 1, groupPath: `${opts.groupPath || ''}${node.id}/` };
      // Build an inline sub-graph injecting outer inputs (connected wires OR fallback defaults) across all targets
      const subNodes: GeoGraphNode[] = JSON.parse(JSON.stringify(grp.nodes));
      const subEdges: GeoGraphEdge[] = JSON.parse(JSON.stringify(grp.edges));
      const subVals = new Map<string, Record<string, any>>();
      const subKeys = new Map<string, string>();
      for (const gi of grp.inputs) {
        const targets = gi.targets?.length
          ? gi.targets
          : gi.nodeId
            ? [{ nodeId: gi.nodeId, port: gi.port }]
            : [];
        if (targets.length === 0) continue;
        const connected = isConnected(gi.id);
        let val: any;
        let portKey: string;
        if (connected) {
          val = getInput(gi.id);
          portKey = opts.outerInPortKeys?.[gi.id] || hashString(stableHash(val));
        } else {
          const raw = node.data.params?.[gi.id] ?? gi.default;
          if (raw === undefined) continue;
          val = gi.type === 'color' && typeof raw === 'string' ? hexToRgba(raw) : raw;
          portKey = hashString(`${gi.id}|${gi.type}|${stableHash(raw)}`);
        }
        const synthId = `__grp_in_${gi.id}`;
        subVals.set(synthId, { out: val });
        subKeys.set(synthId, portKey);
        for (let ti = 0; ti < targets.length; ti++) {
          const tgt = targets[ti];
          if (!tgt.nodeId) continue;
          subEdges.push({
            id: `${synthId}_${ti}`,
            source: synthId,
            sourceHandle: 'out',
            target: tgt.nodeId,
            targetHandle: tgt.port,
          });
        }
      }
      const order = topoSort(subNodes, subEdges);
      let lastThumb: string | undefined;
      let lastPbrChannels: any;
      let lastPbrSources: any;
      const hintMap = subOpts.canopyHints || new Map<string, GeoCanopyHint>();
      const gPrefix = subOpts.groupPath || '';
      for (const sn of order) {
        const sInEdges = subEdges.filter((e) => e.target === sn.id);
        const sInKey = sInEdges
          .map((e) => `${e.targetHandle}:${subKeys.get(e.source) || e.source}:${e.sourceHandle || ''}`)
          .join('|');
        const subCacheKey = `${sn.data.nodeType}|${sn.data.muted ? 1 : 0}|${subOpts.seed ?? 0}|${subOpts.lod ?? 0}|${getExternalStamp(sn)}|${stableHash(sn.data.params || {})}|${sn.data.group ? stableHash(sn.data.group) : ''}|${canopyHintKey(sn, hintMap, gPrefix)}|${sInKey}`;
        subKeys.set(sn.id, `${sn.id}:${subCacheKey.length}:${hashString(subCacheKey)}`);
        const subFullKey = `${gPrefix}${sn.id}::${subCacheKey}`;
        const cached = nodeCache.get(subFullKey);
        if (cached) {
          nodeCache.delete(subFullKey);
          nodeCache.set(subFullKey, cached);
          const res = cached.outputs;
          if (res?.__thumbUrl) lastThumb = res.__thumbUrl;
          else if (cached.thumbUrl) lastThumb = cached.thumbUrl;
          if (res?.__pbrChannels) lastPbrChannels = res.__pbrChannels;
          if (res?.__pbrSources) lastPbrSources = res.__pbrSources;
          subVals.set(sn.id, res);
          if (subOpts.cacheCounters) subOpts.cacheCounters.hits++;
          continue;
        }
        const sGetIn = (pid: string) => {
          const e = sInEdges.find((x) => x.targetHandle === pid);
          if (!e) return undefined;
          const src = subVals.get(e.source);
          if (!src) return undefined;
          return e.sourceHandle && e.sourceHandle in src ? src[e.sourceHandle] : Object.values(src)[0];
        };
        const sGetMulti = (pid: string) =>
          sInEdges
            .filter((x) => x.targetHandle === pid)
            .map((e) => {
              const src = subVals.get(e.source);
              if (!src) return undefined;
              return e.sourceHandle && e.sourceHandle in src ? src[e.sourceHandle] : Object.values(src)[0];
            });
        const sIsConn = (pid: string) => sInEdges.some((x) => x.targetHandle === pid);
        let nestedOuterInPortKeys: Record<string, string> | undefined;
        if (sn.data.nodeType === 'geo_group') {
          nestedOuterInPortKeys = {};
          for (const e of sInEdges) {
            if (e.targetHandle) {
              nestedOuterInPortKeys[e.targetHandle] = subKeys.get(e.source) || e.source;
            }
          }
        }
        const res = evaluateNode(
          sn,
          sGetIn,
          sGetMulti,
          sIsConn,
          graph,
          nestedOuterInPortKeys ? { ...subOpts, outerInPortKeys: nestedOuterInPortKeys } : subOpts
        );
        if (subOpts.cacheCounters) subOpts.cacheCounters.misses++;
        const thumbUrl = typeof res?.__thumbUrl === 'string' && res.__thumbUrl ? res.__thumbUrl : undefined;
        if (isCacheableOutput(res)) {
          if (nodeCache.size >= MAX_CACHE) {
            const firstKey = nodeCache.keys().next().value;
            if (firstKey !== undefined) nodeCache.delete(firstKey);
          }
          nodeCache.set(subFullKey, {
            outputs: res,
            stats: computeGeoStats(pickBestOutput(res), 0),
            thumbUrl,
          });
        }
        if (res?.__thumbUrl) lastThumb = res.__thumbUrl;
        if (res?.__pbrChannels) lastPbrChannels = res.__pbrChannels;
        if (res?.__pbrSources) lastPbrSources = res.__pbrSources;
        subVals.set(sn.id, res);
      }
      const out: Record<string, any> = {};
      for (const go of grp.outputs) {
        if (!go.nodeId) continue;
        const src = subVals.get(go.nodeId);
        out[go.id] = src?.[go.port];
        if (!out.__thumbUrl && src?.__thumbUrl) out.__thumbUrl = src.__thumbUrl;
      }
      if (!out.__thumbUrl && lastThumb) out.__thumbUrl = lastThumb;
      if (lastPbrChannels) out.__pbrChannels = lastPbrChannels;
      if (lastPbrSources) out.__pbrSources = lastPbrSources;
      return out;
    }
    default: {
      if (isMixedTexNodeType(t)) {
        const rawType = rawTexTypeOf(t);
        const def = getGeoNodeDef(node.data);
        if (!rawType || !def) return {};
        const inputMap: Record<string, GeoImageValue | null> = {};
        for (const inp of def.inputs) {
          const val = getInput(inp.id);
          inputMap[inp.id] = isGeoImageValue(val) ? val : null;
        }
        const outObj: Record<string, any> = {};
        let primaryImg: GeoImageValue | null = null;
        for (const outPort of def.outputs) {
          const img = composeMixedImage(node.id, rawType, p, inputMap, outPort.id);
          outObj[outPort.id] = img;
          if (!primaryImg) primaryImg = img;
        }
        if (primaryImg) {
          const thumb = evalMixedImage(primaryImg, 96);
          if (thumb) outObj.__thumbUrl = thumb.dataUrl;
        }
        return outObj;
      }
      return {};
    }
  }
}

export function evaluateGeoGraph(graph: GeoGraphData, opts: GeoEvalOptions = {}): GeoEvalResult {
  const tStart = performance.now();
  const nodes = graph?.nodes || [];
  const edges = graph?.edges || [];
  const canopyHints = collectCanopyHints({ nodes, edges, path: '' });
  const cacheCounters = { hits: 0, misses: 0 };
  opts = { ...opts, canopyHints, groupPath: '', cacheCounters };
  const order = topoSort(nodes, edges);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const values = new Map<string, Record<string, any>>();
  const keys = new Map<string, string>();
  const portKeys = new Map<string, string>();
  const nodeStats: Record<string, GeoNodeStats> = {};
  const nodeThumbs: Record<string, string> = {};
  const errors: Record<string, string> = {};

  const incomingByTarget = new Map<string, GeoGraphEdge[]>();
  for (const e of edges) {
    if (!byId.has(e.source) || !byId.has(e.target)) continue;
    let list = incomingByTarget.get(e.target);
    if (!list) {
      list = [];
      incomingByTarget.set(e.target, list);
    }
    list.push(e);
  }
  // Sort multi-edges deterministically by source Y position then id
  for (const list of incomingByTarget.values()) {
    list.sort((a, b) => {
      const ya = byId.get(a.source)?.position.y ?? 0;
      const yb = byId.get(b.source)?.position.y ?? 0;
      return ya !== yb ? ya - yb : a.id.localeCompare(b.id);
    });
  }

  for (const node of order) {
    const inEdges = incomingByTarget.get(node.id) || [];
    const extStamp = getExternalStamp(node);
    const inKey = inEdges
      .map((e) => {
        const srcKey =
          (e.sourceHandle && portKeys.get(`${e.source}::${e.sourceHandle}`)) ||
          keys.get(e.source) ||
          e.source;
        return `${e.targetHandle}:${srcKey}:${e.sourceHandle || ''}`;
      })
      .join('|');
    const resolvers = getGeoResolvers();
    let exposedMatStamps = '';
    if (node.data.nodeType === 'group_input') {
      for (const inp of graph.exposedInputs || []) {
        const raw = opts.exposedInputs?.[inp.id] ?? inp.default;
        const matStamp =
          inp.type === 'material' &&
          resolvers &&
          raw &&
          typeof raw === 'object' &&
          raw.mode === 'texture' &&
          raw.textureId
            ? resolvers.getTextureStamp(String(raw.textureId))
            : '';
        if (matStamp) exposedMatStamps += `|${matStamp}`;
        portKeys.set(
          `${node.id}::${inp.id}`,
          hashString(`${inp.id}|${inp.type}|${stableHash(raw)}|${matStamp}`)
        );
      }
    }
    const exposedSig =
      node.data.nodeType === 'group_input'
        ? stableHash(opts.exposedInputs || {}) + stableHash(graph.exposedInputs || []) + exposedMatStamps
        : '';
    const cacheKey = `${node.data.nodeType}|${node.data.muted ? 1 : 0}|${opts.seed ?? 0}|${opts.lod ?? 0}|${extStamp}|${stableHash(node.data.params || {})}|${exposedSig}|${node.data.group ? stableHash(node.data.group) : ''}|${canopyHintKey(node, canopyHints)}|${inKey}`;
    keys.set(node.id, `${node.id}:${cacheKey.length}:${hashString(cacheKey)}`);

    const fullKey = `${node.id}::${cacheKey}`;
    const cached = nodeCache.get(fullKey);
    if (cached && node.data.nodeType !== 'group_input') {
      // Refresh LRU order
      nodeCache.delete(fullKey);
      nodeCache.set(fullKey, cached);
      values.set(node.id, cached.outputs);
      nodeStats[node.id] = { ...cached.stats, ms: 0, cached: true };
      if (cached.thumbUrl) nodeThumbs[node.id] = cached.thumbUrl;
      cacheCounters.hits++;
      continue;
    }

    cacheCounters.misses++;
    const nt0 = performance.now();
    const getInput = (portId: string) => {
      const edge = inEdges.find((e) => e.targetHandle === portId);
      if (!edge) return undefined;
      const src = values.get(edge.source);
      if (!src) return undefined;
      return edge.sourceHandle && edge.sourceHandle in src
        ? src[edge.sourceHandle]
        : Object.values(src)[0];
    };
    const getMultiInput = (portId: string) =>
      inEdges
        .filter((e) => e.targetHandle === portId)
        .map((edge) => {
          const src = values.get(edge.source);
          if (!src) return undefined;
          return edge.sourceHandle && edge.sourceHandle in src
            ? src[edge.sourceHandle]
            : Object.values(src)[0];
        })
        .filter((v) => v !== undefined);
    const isConnected = (portId: string) => inEdges.some((e) => e.targetHandle === portId);
    let nodeOpts = opts;
    if (node.data.nodeType === 'geo_group') {
      const outerInPortKeys: Record<string, string> = {};
      for (const e of inEdges) {
        if (!e.targetHandle) continue;
        outerInPortKeys[e.targetHandle] =
          (e.sourceHandle && portKeys.get(`${e.source}::${e.sourceHandle}`)) ||
          keys.get(e.source) ||
          e.source;
      }
      nodeOpts = { ...opts, outerInPortKeys };
    }

    try {
      const out = evaluateNode(node, getInput, getMultiInput, isConnected, graph, nodeOpts);
      values.set(node.id, out);
      const ms = Math.round((performance.now() - nt0) * 100) / 100;
      const previewGeo = pickBestOutput(out);
      const stats = computeGeoStats(previewGeo, ms);
      nodeStats[node.id] = { ...stats, cached: false };
      const thumbUrl = typeof out.__thumbUrl === 'string' && out.__thumbUrl ? out.__thumbUrl : undefined;
      if (thumbUrl) nodeThumbs[node.id] = thumbUrl;

      if (isCacheableOutput(out) && node.data.nodeType !== 'group_input') {
        if (nodeCache.size >= MAX_CACHE) {
          const firstKey = nodeCache.keys().next().value;
          if (firstKey !== undefined) nodeCache.delete(firstKey);
        }
        nodeCache.set(fullKey, { outputs: out, stats, thumbUrl });
      }
    } catch (err: any) {
      errors[node.id] = err?.message || String(err);
      values.set(node.id, {});
      nodeStats[node.id] = { verts: 0, tris: 0, curves: 0, points: 0, instances: 0, ms: 0 };
    }
  }

  const outNode = nodes.find((n) => n.data.nodeType === 'group_output');
  const output = outNode ? asGeoSet(values.get(outNode.id)?.geometry) : emptyGeoSet();

  let preview: GeoSet | null = null;
  let previewNodeId: string | null = null;
  let previewImage: string | null = null;
  if (opts.previewNodeId && values.has(opts.previewNodeId)) {
    const pv = values.get(opts.previewNodeId)!;
    preview = pickBestOutput(pv);
    previewNodeId = opts.previewNodeId;
    const imgOut = isGeoImageValue(pv.out)
      ? pv.out
      : Object.values(pv).find((v) => isGeoImageValue(v));
    if (imgOut) {
      const ev = evalMixedImage(imgOut as GeoImageValue, opts.previewImageSize ?? 256);
      previewImage = ev?.dataUrl || nodeThumbs[opts.previewNodeId] || null;
    } else if (typeof pv.__thumbUrl === 'string' && pv.__thumbUrl) {
      previewImage = pv.__thumbUrl;
    }
  } else {
    const viewerNode = nodes.find((n) => n.data.nodeType === 'viewer');
    if (viewerNode && values.has(viewerNode.id)) {
      const vg = pickBestOutput(values.get(viewerNode.id)!);
      if (vg && (vg.meshes.length > 0 || vg.curves || vg.points || vg.instances.length > 0)) {
        preview = vg;
        previewNodeId = viewerNode.id;
      }
    }
  }

  let pbrChannels: GeoPbrChannels | null = null;
  let pbrSources: Record<string, GeoImageValue> | undefined = undefined;
  if (opts.previewNodeId && values.get(opts.previewNodeId)?.__pbrChannels) {
    pbrChannels = values.get(opts.previewNodeId)!.__pbrChannels as GeoPbrChannels;
    pbrSources = values.get(opts.previewNodeId)!.__pbrSources as Record<string, GeoImageValue>;
  } else {
    for (const v of values.values()) {
      if (v && v.__pbrChannels && Object.keys(v.__pbrChannels).length > 0) {
        pbrChannels = v.__pbrChannels as GeoPbrChannels;
        pbrSources = v.__pbrSources as Record<string, GeoImageValue>;
      }
    }
  }

  return {
    previewPbrSources: opts.previewNodeId
      ? (values.get(opts.previewNodeId)?.__pbrSources as Record<string, GeoImageValue> | undefined)
      : undefined,
    output,
    preview,
    previewNodeId,
    previewImage,
    pbrChannels,
    pbrSources,
    nodeThumbs,
    nodeStats,
    errors,
    totalMs: Math.round((performance.now() - tStart) * 100) / 100,
    cacheHits: cacheCounters.hits,
    cacheMisses: cacheCounters.misses,
  };
}

function hashString(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

/* ----------------------------------------------------- Spreadsheet Inspector */

export type GeoSpreadsheetDomain = 'vertices' | 'points' | 'curves' | 'instances';

export interface GeoSpreadsheetData {
  domain: GeoSpreadsheetDomain;
  columns: string[];
  rows: (string | number)[][];
  totalCount: number;
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function extractGeoSpreadsheet(
  geo: GeoSet | null | undefined,
  domain: GeoSpreadsheetDomain,
  limit = 60
): GeoSpreadsheetData {
  if (!geo) return { domain, columns: [], rows: [], totalCount: 0 };

  if (domain === 'points') {
    const p = geo.points;
    if (!p) return { domain, columns: ['ID', 'Pos X', 'Pos Y', 'Pos Z', 'Norm Y', 'Radius'], rows: [], totalCount: 0 };
    const total = p.positions.length / 3;
    const rows: (string | number)[][] = [];
    for (let i = 0; i < Math.min(total, limit); i++) {
      rows.push([
        p.ids[i],
        r3(p.positions[i * 3]),
        r3(p.positions[i * 3 + 1]),
        r3(p.positions[i * 3 + 2]),
        r3(p.normals[i * 3 + 1]),
        r3(p.radii[i]),
      ]);
    }
    return { domain, columns: ['ID', 'Pos X', 'Pos Y', 'Pos Z', 'Norm Y', 'Radius'], rows, totalCount: total };
  }

  if (domain === 'curves') {
    const c = geo.curves;
    if (!c) return { domain, columns: ['Spline', 'Points', 'Closed', 'Start X', 'Start Y', 'Start Z'], rows: [], totalCount: 0 };
    const rows: (string | number)[][] = [];
    for (let i = 0; i < Math.min(c.splines.length, limit); i++) {
      const sp = c.splines[i];
      rows.push([
        i,
        sp.points.length / 3,
        sp.closed ? 'Yes' : 'No',
        r3(sp.points[0] || 0),
        r3(sp.points[1] || 0),
        r3(sp.points[2] || 0),
      ]);
    }
    return { domain, columns: ['Spline', 'Points', 'Closed', 'Start X', 'Start Y', 'Start Z'], rows, totalCount: c.splines.length };
  }

  if (domain === 'instances') {
    const list = geo.instances;
    const rows: (string | number)[][] = [];
    for (let i = 0; i < Math.min(list.length, limit); i++) {
      const it = list[i];
      rows.push([
        it.id,
        r3(it.position[0]),
        r3(it.position[1]),
        r3(it.position[2]),
        r3(it.scale[0]),
        it.geo.meshes.length,
      ]);
    }
    return { domain, columns: ['ID', 'Pos X', 'Pos Y', 'Pos Z', 'Scale', 'Meshes'], rows, totalCount: list.length };
  }

  // Vertices
  const total = geo.meshes.reduce((s, m) => s + m.positions.length / 3, 0);
  const hasColors = geo.meshes.some((m) => m.colors && m.colors.length === m.positions.length);
  const attrSet = new Set<string>();
  for (const m of geo.meshes) {
    for (const k of Object.keys(m.attributes || {})) {
      if (!k.startsWith('__cap_') && attrSet.size < 3) attrSet.add(k);
    }
  }
  const attrKeys = [...attrSet];
  const columns = ['Index', 'Part', 'Pos X', 'Pos Y', 'Pos Z', 'Norm Y'];
  if (hasColors) columns.push('Col R', 'Col G', 'Col B');
  for (const k of attrKeys) columns.push(k);

  const rows: (string | number)[][] = [];
  let idx = 0;
  for (const m of geo.meshes) {
    const vc = m.positions.length / 3;
    for (let i = 0; i < vc && rows.length < limit; i++, idx++) {
      const row: (string | number)[] = [
        idx,
        m.partName || m.material.name,
        r3(m.positions[i * 3]),
        r3(m.positions[i * 3 + 1]),
        r3(m.positions[i * 3 + 2]),
        m.normals ? r3(m.normals[i * 3 + 1]) : 1,
      ];
      if (hasColors) {
        if (m.colors && m.colors.length === m.positions.length) {
          row.push(r3(m.colors[i * 3]), r3(m.colors[i * 3 + 1]), r3(m.colors[i * 3 + 2]));
        } else {
          row.push('-', '-', '-');
        }
      }
      for (const k of attrKeys) {
        const arr = m.attributes?.[k];
        row.push(arr && i < arr.length ? r3(arr[i]) : '-');
      }
      rows.push(row);
    }
    if (rows.length >= limit) break;
  }
  return { domain, columns, rows, totalCount: total };
}
