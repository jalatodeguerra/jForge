import * as THREE from 'three';
import {
  evaluateTextureGraph,
  getDefaultParams,
  NODE_DEFS,
  withDefaults,
} from '../textureGraph';
import type {
  TextureGraphEdge,
  TextureGraphNode,
  TextureGraphRecord,
  TextureNodeDef,
  TextureNodeType,
} from '../types';
import type {
  GeoGraphData,
  GeoGraphEdge,
  GeoGraphNode,
  GeoImageValue,
  GeoMaterialSpec,
  GeoNodeCategory,
  GeoNodeDef,
  GeoParamDef,
  GeoParamType,
  GeoPbrChannels,
  GeoPinnedParam,
} from './types';

/* ----------------------------------------------------- All Texture Maker Nodes */

const SKIPPED_TEXTURE_TYPES = new Set<TextureNodeType>(['output', 'group']);

const TEX_PREFIX = 'tex_';

function convertTexParam(p: TextureNodeDef['params'][number]): GeoParamDef | null {
  let type: GeoParamType | null = null;
  switch (p.type) {
    case 'range':
      type = 'range';
      break;
    case 'select':
      type = 'select';
      break;
    case 'color':
      type = 'color';
      break;
    case 'curve':
      type = 'curve';
      break;
    case 'gradient':
      type = 'gradient';
      break;
    case 'image':
      type = 'image_file';
      break;
    case 'texture':
      type = 'texture';
      break;
    case 'asset':
      type = 'asset';
      break;
    default:
      return null;
  }
  return {
    key: p.key,
    label: p.label,
    type,
    min: p.min,
    max: p.max,
    step: p.step,
    options: p.options ? p.options.map((o) => ({ value: o.value, label: o.label })) : undefined,
    default: p.default,
    inspectorOnly: p.inspectorOnly,
  };
}

function categoryOfTexDef(texDef: TextureNodeDef): GeoNodeCategory {
  if (texDef.category === 'Filter' || texDef.category === 'Tiling') {
    return 'Tex Filter';
  }
  return 'Texture';
}

const TEX_NOISE_TYPES = new Set<string>([
  'simplex',
  'voronoi',
  'musgrave',
  'cellular_fbm',
  'fibers',
  'veins',
  'scratches',
]);
const TEX_IMAGE_TYPES = new Set<string>(['image', 'quad_grab', 'mesh_bake']);
const TEX_COLOR_FILTERS = new Set<string>([
  'levels',
  'curves',
  'colorize',
  'color_ramp',
  'hsl',
  'exposure',
  'invert',
  'color_variation',
  'delight',
  'threshold_quantize',
]);
const TEX_BLEND_FILTERS = new Set<string>([
  'blend',
  'height_blend',
  'mask_select',
  'rgba_pack',
  'rgba_split',
  'alpha_cutout',
  'premultiply',
  'edge_bleed',
]);
const TEX_WARP_FILTERS = new Set<string>(['warp', 'vector_warp', 'transform', 'clone_stamp']);

function subcategoryOfTexDef(texDef: TextureNodeDef): string {
  const t = texDef.type;
  if (texDef.category === 'Tiling') return 'Tiling & Sprites';
  if (texDef.category === 'Filter') {
    if (TEX_COLOR_FILTERS.has(t)) return 'Color & Tone';
    if (TEX_BLEND_FILTERS.has(t)) return 'Blend & Channels';
    if (TEX_WARP_FILTERS.has(t)) return 'Warp & Transform';
    return 'Blur & Detail';
  }
  if (texDef.category === 'PBR') return 'Materials & Maps';
  if (texDef.category === 'Foliage' || t === 'leaf_blade') return 'Foliage & Bark';
  if (TEX_NOISE_TYPES.has(t)) return 'Noise & Organic';
  if (TEX_IMAGE_TYPES.has(t)) return 'Image & Bake';
  return 'Patterns & Shapes';
}

function convertTexDefToGeo(texDef: TextureNodeDef): GeoNodeDef {
  const params: GeoParamDef[] = [];
  for (const p of texDef.params) {
    const gp = convertTexParam(p);
    if (gp) params.push(gp);
  }
  return {
    type: `${TEX_PREFIX}${texDef.type}`,
    label: texDef.label,
    category: categoryOfTexDef(texDef),
    subcategory: subcategoryOfTexDef(texDef),
    description: `${texDef.category} 2D texture node (${texDef.label})`,
    inputs: texDef.inputs.map((inp) => ({
      id: inp.id,
      label: inp.label,
      type: 'image',
    })),
    outputs: texDef.outputs.map((out) => ({
      id: out.id,
      label: out.label,
      type: 'image',
    })),
    params,
  };
}

export const MIXED_TEXTURE_NODE_DEFS: Record<string, GeoNodeDef> = {};

for (const texDef of Object.values(NODE_DEFS)) {
  if (!texDef || SKIPPED_TEXTURE_TYPES.has(texDef.type)) continue;
  const geoDef = convertTexDefToGeo(texDef);
  MIXED_TEXTURE_NODE_DEFS[geoDef.type] = geoDef;
}

// Bridge nodes connecting 2D images <-> 3D materials & fields
MIXED_TEXTURE_NODE_DEFS.pbr_material = {
  type: 'pbr_material',
  label: 'PBR Material',
  category: 'Texture',
  subcategory: 'Materials & Maps',
  description: 'Combine inline 2D texture images into a 3D PBR material and sampleable fields',
  inputs: [
    { id: 'albedo', label: 'Albedo', type: 'image' },
    { id: 'normal', label: 'Normal', type: 'image' },
    { id: 'roughness', label: 'Roughness', type: 'image' },
    { id: 'ao', label: 'AO', type: 'image' },
    { id: 'height', label: 'Height', type: 'image' },
    { id: 'color', label: 'Tint', type: 'color', default: '#ffffff' },
    { id: 'roughnessVal', label: 'Rough', type: 'float', default: 0.78, min: 0, max: 1, step: 0.01 },
    { id: 'metalness', label: 'Metal', type: 'float', default: 0, min: 0, max: 1, step: 0.01 },
  ],
  outputs: [
    { id: 'material', label: 'Material', type: 'material' },
    { id: 'color', label: 'Color', type: 'color', field: true },
    { id: 'height', label: 'Height', type: 'float', field: true },
  ],
  params: [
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
    { key: 'alphaCut', label: 'Alpha Cut', type: 'range', min: 0, max: 0.95, step: 0.02, default: 0 },
    { key: 'doubleSide', label: 'Double Side', type: 'bool', default: false },
    { key: 'flatShading', label: 'Flat Shading', type: 'bool', default: false },
  ],
};

MIXED_TEXTURE_NODE_DEFS.image_sample = {
  type: 'image_sample',
  label: 'Sample Image',
  category: 'Texture',
  subcategory: 'Image & Bake',
  description: 'Sample a 2D texture image at UV coordinates into color and float fields',
  inputs: [
    { id: 'image', label: 'Image', type: 'image' },
    { id: 'vector', label: 'UV', type: 'vector', field: true },
    { id: 'scale', label: 'Scale', type: 'float', default: 1, min: 0.05, max: 32, step: 0.05 },
  ],
  outputs: [
    { id: 'color', label: 'Color', type: 'color', field: true },
    { id: 'value', label: 'Value', type: 'float', field: true },
  ],
  params: [
    {
      key: 'res',
      label: 'Resolution',
      type: 'select',
      options: [
        { value: '128', label: '128 px' },
        { value: '256', label: '256 px' },
      ],
      default: '128',
    },
  ],
};

export function isMixedTexNodeType(nodeType: string): boolean {
  return nodeType.startsWith(TEX_PREFIX) && nodeType in MIXED_TEXTURE_NODE_DEFS;
}

export function rawTexTypeOf(nodeType: string): TextureNodeType | null {
  if (!nodeType.startsWith(TEX_PREFIX)) return null;
  const raw = nodeType.slice(TEX_PREFIX.length) as TextureNodeType;
  return raw in NODE_DEFS ? raw : null;
}

export function isGeoImageValue(v: any): v is GeoImageValue {
  return Boolean(v && typeof v === 'object' && v.__image === true && typeof v.targetId === 'string');
}

/* ----------------------------------------------------- Helpers & Async Ready */

let onImageReadyHook: (() => void) | null = null;
let imgReadyTimer = 0;

export function setMixedTextureOnImageReady(cb: (() => void) | null): void {
  onImageReadyHook = cb;
}

function hashStr(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

function sanitizeTexParams(rawType: TextureNodeType, params: Record<string, any>): Record<string, number | string> {
  const def = NODE_DEFS[rawType];
  const out: Record<string, number | string> = {};
  if (def) {
    for (const p of def.params) {
      const val = params[p.key];
      if (val !== undefined && val !== null) {
        out[p.key] = typeof val === 'number' || typeof val === 'string' ? val : String(val);
      } else {
        out[p.key] = p.default;
      }
    }
  } else {
    for (const [k, v] of Object.entries(params || {})) {
      if (typeof v === 'number' || typeof v === 'string') out[k] = v;
    }
  }
  return out;
}

/* ----------------------------------------------------- DAG Composition */

/**
 * Composes a lazy, self-contained TextureGraph DAG for a single inline `tex_*` node
 * and a specific output port (handling both `portParams` and `portTypes` multi-output nodes).
 * Shared upstream nodes are deduplicated by ID so diamond graphs evaluate once.
 */
export function composeMixedImage(
  nodeId: string,
  rawTexType: TextureNodeType,
  params: Record<string, any>,
  inputMap: Record<string, GeoImageValue | null | undefined>,
  outputPort = 'out'
): GeoImageValue {
  const nodeById = new Map<string, TextureGraphNode>();
  const edgeById = new Map<string, TextureGraphEdge>();
  const upstreamSigParts: string[] = [];

  const def = NODE_DEFS[rawTexType];
  let selfNodeType: TextureNodeType = rawTexType;
  let cleanParams = sanitizeTexParams(rawTexType, params);
  let isMultiPort = false;

  const pt = def?.portTypes?.[outputPort];
  if (pt) {
    isMultiPort = true;
    selfNodeType = pt.type;
    const own = withDefaults(rawTexType, cleanParams);
    const mapped: Record<string, number | string> = {};
    for (const [from, to] of Object.entries(pt.map || {})) {
      if (own[from] !== undefined) mapped[to] = own[from];
    }
    cleanParams = { ...getDefaultParams(pt.type), ...(pt.params || {}), ...mapped };
  } else if (def?.portParams && outputPort && def.portParams[outputPort]) {
    isMultiPort = true;
    Object.assign(cleanParams, def.portParams[outputPort]);
  }

  // Merge upstream DAGs
  const sortedInKeys = Object.keys(inputMap).sort();
  for (const targetHandle of sortedInKeys) {
    const img = inputMap[targetHandle];
    if (!img || !isGeoImageValue(img)) continue;
    upstreamSigParts.push(`${targetHandle}=${img.hash}`);
    for (const n of img.nodes as TextureGraphNode[]) {
      if (!nodeById.has(n.id)) nodeById.set(n.id, n);
    }
    for (const e of img.edges as TextureGraphEdge[]) {
      if (!edgeById.has(e.id)) edgeById.set(e.id, e);
    }
    const edgeId = `me_${img.targetId}_to_${nodeId}_${targetHandle}`;
    if (!edgeById.has(edgeId)) {
      edgeById.set(edgeId, {
        id: edgeId,
        source: img.targetId,
        sourceHandle: 'out',
        target: nodeId,
        targetHandle,
      });
    }
  }

  const targetId = isMultiPort ? `${nodeId}__${outputPort}` : nodeId;

  const finalEdges: TextureGraphEdge[] = [];
  for (const e of edgeById.values()) {
    if (isMultiPort && e.target === nodeId) {
      finalEdges.push({ ...e, id: `${e.id}_${outputPort}`, target: targetId });
    } else {
      finalEdges.push(e);
    }
  }

  const selfNode: TextureGraphNode = {
    id: targetId,
    type: 'texNode',
    position: { x: 0, y: 0 },
    data: {
      nodeType: selfNodeType,
      params: cleanParams,
    },
  };
  nodeById.set(targetId, selfNode);

  const hash = hashStr(
    `${selfNodeType}|${rawTexType}|${outputPort}|${JSON.stringify(cleanParams)}|${upstreamSigParts.join(',')}`
  );

  return {
    __image: true,
    hash,
    targetId,
    nodes: [...nodeById.values()],
    edges: finalEdges,
  };
}

/* ----------------------------------------------------- Cached Evaluation */

export interface EvalMixedImageResult {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  canvas: HTMLCanvasElement;
  dataUrl: string;
}

const MAX_IMAGE_CACHE = 64;
const imageCache = new Map<string, EvalMixedImageResult>();

export interface PbrMaterialNodeResult {
  material: GeoMaterialSpec;
  albedoRgba: Uint8ClampedArray | null;
  heightRgba: Uint8ClampedArray | null;
  width: number;
  height: number;
  previewUrl: string | null;
  channels: GeoPbrChannels;
  sources: Record<string, GeoImageValue>;
}

const MAX_MAT_CACHE = 48;
interface CachedPbrMat {
  result: PbrMaterialNodeResult;
  textures: THREE.CanvasTexture[];
  threeMat: THREE.MeshStandardMaterial;
}
const matCache = new Map<string, CachedPbrMat>();

function disposeCachedMat(entry: CachedPbrMat) {
  try {
    for (const tex of entry.textures) tex.dispose();
    entry.threeMat.dispose();
  } catch {
    /* ignore */
  }
}

export function clearMixedTextureCache(): void {
  imageCache.clear();
  for (const entry of matCache.values()) {
    disposeCachedMat(entry);
  }
  matCache.clear();
}

function lruGet<K, V>(map: Map<K, V>, key: K): V | undefined {
  const val = map.get(key);
  if (val !== undefined) {
    map.delete(key);
    map.set(key, val);
  }
  return val;
}

function cloneCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d');
  if (ctx) ctx.drawImage(src, 0, 0);
  return c;
}

export function evalMixedImage(img: GeoImageValue, size = 256): EvalMixedImageResult | null {
  if (!img || !isGeoImageValue(img)) return null;
  const clampedSize = Math.max(16, Math.min(1024, Math.round(size)));
  const key = `${img.hash}@${clampedSize}`;
  const hit = lruGet(imageCache, key);
  if (hit) return hit;

  let loadedAsync = false;
  const onReady = () => {
    loadedAsync = true;
    imageCache.delete(key);
    if (onImageReadyHook) {
      window.clearTimeout(imgReadyTimer);
      imgReadyTimer = window.setTimeout(() => {
        onImageReadyHook?.();
      }, 40);
    }
  };

  try {
    const res = evaluateTextureGraph(
      img.nodes as TextureGraphNode[],
      img.edges as TextureGraphEdge[],
      clampedSize,
      { thumbs: false, targetNodeId: img.targetId, onImageReady: onReady }
    );
    const srcCanvas = res.nodeCanvases[img.targetId];
    if (!srcCanvas) return null;
    const canvas = cloneCanvas(srcCanvas);
    const ctx = canvas.getContext('2d');
    const rgba = ctx
      ? ctx.getImageData(0, 0, canvas.width, canvas.height).data
      : new Uint8ClampedArray(canvas.width * canvas.height * 4);
    const dataUrl = canvas.toDataURL('image/png');
    const entry: EvalMixedImageResult = {
      width: canvas.width,
      height: canvas.height,
      rgba,
      canvas,
      dataUrl,
    };
    if (!loadedAsync) {
      if (imageCache.size >= MAX_IMAGE_CACHE) {
        const oldest = imageCache.keys().next().value;
        if (oldest !== undefined) imageCache.delete(oldest);
      }
      imageCache.set(key, entry);
    }
    return entry;
  } catch {
    return null;
  }
}

export interface PbrMaterialInputs {
  albedo?: GeoImageValue | null;
  normal?: GeoImageValue | null;
  roughness?: GeoImageValue | null;
  ao?: GeoImageValue | null;
  height?: GeoImageValue | null;
  color?: string;
  roughnessVal?: number;
  metalness?: number;
}

export function buildPbrMaterialNode(
  nodeId: string,
  inputs: PbrMaterialInputs,
  params: Record<string, any>
): PbrMaterialNodeResult {
  const res = Math.max(32, Math.min(512, parseInt(String(params.res ?? '256'), 10) || 256));
  const filter: 'linear' | 'nearest' = params.filter === 'nearest' ? 'nearest' : 'linear';
  const doubleSide = Boolean(params.doubleSide);
  const flatShading = Boolean(params.flatShading);
  const alphaCut = Number.isFinite(Number(params.alphaCut))
    ? Math.max(0, Math.min(0.95, Number(params.alphaCut)))
    : 0;
  const tint = typeof inputs.color === 'string' && /^#[0-9a-f]{6}$/i.test(inputs.color)
    ? inputs.color
    : '#ffffff';
  const roughVal = Number.isFinite(inputs.roughnessVal)
    ? Math.max(0, Math.min(1, Number(inputs.roughnessVal)))
    : 0.78;
  const metalVal = Number.isFinite(inputs.metalness)
    ? Math.max(0, Math.min(1, Number(inputs.metalness)))
    : 0;

  const key = hashStr(
    JSON.stringify({
      a: inputs.albedo?.hash || '',
      n: inputs.normal?.hash || '',
      r: inputs.roughness?.hash || '',
      ao: inputs.ao?.hash || '',
      h: inputs.height?.hash || '',
      tint,
      roughVal,
      metalVal,
      res,
      filter,
      alphaCut,
      doubleSide,
      flatShading,
    })
  );

  const cached = lruGet(matCache, key);
  if (cached) return cached.result;

  const albedoEval = inputs.albedo ? evalMixedImage(inputs.albedo, res) : null;
  const normalEval = inputs.normal ? evalMixedImage(inputs.normal, res) : null;
  const roughEval = inputs.roughness ? evalMixedImage(inputs.roughness, res) : null;
  const aoEval = inputs.ao ? evalMixedImage(inputs.ao, res) : null;
  const heightEval = inputs.height ? evalMixedImage(inputs.height, res) : null;

  const textures: THREE.CanvasTexture[] = [];
  const makeTex = (ev: EvalMixedImageResult | null, srgb: boolean): THREE.CanvasTexture | null => {
    if (!ev) return null;
    const tex = new THREE.CanvasTexture(ev.canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    if (filter === 'nearest') {
      tex.minFilter = THREE.NearestFilter;
      tex.magFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
    }
    tex.needsUpdate = true;
    textures.push(tex);
    return tex;
  };

  const mapTex = makeTex(albedoEval, true);
  const normalTex = makeTex(normalEval, false);
  const roughTex = makeTex(roughEval, false);
  const aoTex = makeTex(aoEval, false);

  const threeMat = new THREE.MeshStandardMaterial({
    name: `PBR_${nodeId}`,
    color: new THREE.Color(tint),
    map: mapTex,
    normalMap: normalTex,
    roughnessMap: roughTex,
    aoMap: aoTex,
    roughness: roughTex ? 1 : roughVal,
    metalness: metalVal,
    alphaTest: alphaCut > 0 ? alphaCut : 0,
    transparent: false,
    side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    flatShading,
  });
  threeMat.userData = { own: true, sharedMixedCache: true };

  const spec: GeoMaterialSpec = {
    id: `mixed_pbr_${key}`,
    name: 'PBR Material',
    color: tint,
    roughness: roughTex ? 1 : roughVal,
    metalness: metalVal,
    alphaTest: alphaCut > 0 ? alphaCut : undefined,
    doubleSide,
    flatShading,
    threeMaterial: threeMat,
  };

  const channels: GeoPbrChannels = {};
  if (albedoEval?.dataUrl) channels.albedo = albedoEval.dataUrl;
  if (normalEval?.dataUrl) channels.normal = normalEval.dataUrl;
  if (roughEval?.dataUrl) channels.roughness = roughEval.dataUrl;
  if (aoEval?.dataUrl) channels.ao = aoEval.dataUrl;
  if (heightEval?.dataUrl) channels.height = heightEval.dataUrl;

  const sources: Record<string, GeoImageValue> = {};
  if (inputs.albedo && isGeoImageValue(inputs.albedo)) sources.albedo = inputs.albedo;
  if (inputs.normal && isGeoImageValue(inputs.normal)) sources.normal = inputs.normal;
  if (inputs.roughness && isGeoImageValue(inputs.roughness)) sources.roughness = inputs.roughness;
  if (inputs.ao && isGeoImageValue(inputs.ao)) sources.ao = inputs.ao;
  if (inputs.height && isGeoImageValue(inputs.height)) sources.height = inputs.height;

  const result: PbrMaterialNodeResult = {
    material: spec,
    albedoRgba: albedoEval?.rgba || null,
    heightRgba: heightEval?.rgba || null,
    width: albedoEval?.width || heightEval?.width || res,
    height: albedoEval?.height || heightEval?.height || res,
    previewUrl: albedoEval?.dataUrl || normalEval?.dataUrl || heightEval?.dataUrl || null,
    channels,
    sources,
  };

  if (matCache.size >= MAX_MAT_CACHE) {
    const oldestKey = matCache.keys().next().value;
    if (oldestKey !== undefined) {
      const oldest = matCache.get(oldestKey);
      matCache.delete(oldestKey);
      if (oldest) disposeCachedMat(oldest);
    }
  }
  matCache.set(key, { result, textures, threeMat });

  return result;
}

export function buildImageMaterial(
  nodeId: string,
  img: GeoImageValue | null | undefined,
  opts: {
    alphaCut?: number;
    doubleSide?: boolean;
    filter?: 'linear' | 'nearest';
    res?: number;
  } = {}
): PbrMaterialNodeResult {
  return buildPbrMaterialNode(
    nodeId,
    { albedo: img || null, color: '#ffffff', roughnessVal: 0.72, metalness: 0 },
    {
      res: String(opts.res ?? 256),
      filter: opts.filter || 'linear',
      alphaCut: opts.alphaCut ?? 0.45,
      doubleSide: opts.doubleSide ?? true,
      flatShading: false,
    }
  );
}

const PBR_OUT_HANDLES = new Set(['albedo', 'normal', 'roughness', 'ao', 'height']);

/** Convert a saved lib.textures record into an editable Studio node graph. */
export function textureRecordToGeoGraph(rec: TextureGraphRecord): GeoGraphData {
  const nodes: GeoGraphNode[] = [];
  let outNode: TextureGraphNode | undefined;
  for (const n of rec.nodes || []) {
    if (n.data.nodeType === 'output') {
      outNode = n;
      continue;
    }
    if (n.data.nodeType === 'group') continue;
    nodes.push({
      id: n.id,
      type: 'geoNode',
      position: { x: n.position.x, y: n.position.y },
      data: {
        nodeType: `${TEX_PREFIX}${n.data.nodeType}`,
        ...(n.data.label ? { label: n.data.label } : {}),
        params: JSON.parse(JSON.stringify(n.data.params || {})),
      },
    });
  }
  const pbrId = outNode?.id || 'pmat';
  const pbrPos = outNode?.position ? { x: outNode.position.x, y: outNode.position.y } : { x: 640, y: 200 };
  nodes.push({
    id: pbrId,
    type: 'geoNode',
    position: pbrPos,
    data: {
      nodeType: 'pbr_material',
      label: 'PBR Material',
      params: { res: '256', filter: 'linear', roughnessVal: 0.72, metalness: 0 },
    },
  });
  const previewId = '__mat_preview';
  const groupOutId = '__mat_out';
  nodes.push({
    id: previewId,
    type: 'geoNode',
    position: { x: pbrPos.x + 290, y: pbrPos.y },
    data: {
      nodeType: 'material_preview',
      label: 'Material Preview',
      params: { shape: 'sphere', tiling: 2, size: 1.8 },
    },
  });
  nodes.push({
    id: groupOutId,
    type: 'geoNode',
    position: { x: pbrPos.x + 580, y: pbrPos.y },
    data: {
      nodeType: 'group_output',
      label: 'Group Output',
      params: {},
    },
  });
  const validIds = new Set(nodes.map((n) => n.id));
  const edges: GeoGraphEdge[] = (rec.edges || [])
    .filter((e) => validIds.has(e.source) && validIds.has(e.target))
    .map((e) => ({
      id: e.id,
      source: e.source,
      sourceHandle: e.sourceHandle ?? null,
      target: e.target,
      targetHandle: e.targetHandle ?? null,
    }));
  edges.push(
    {
      id: `${pbrId}_to_preview`,
      source: pbrId,
      sourceHandle: 'material',
      target: previewId,
      targetHandle: 'material',
    },
    {
      id: `${previewId}_to_out`,
      source: previewId,
      sourceHandle: 'geometry',
      target: groupOutId,
      targetHandle: 'geometry',
    }
  );
  const pinnedParams: GeoPinnedParam[] = [
    { id: `pin_${previewId}_shape`, nodeId: previewId, paramKey: 'shape', section: 'Preview', label: 'Preview Shape' },
    { id: `pin_${previewId}_tiling`, nodeId: previewId, paramKey: 'tiling', section: 'Preview', label: 'UV Tiling' },
    { id: `pin_${pbrId}_res`, nodeId: pbrId, paramKey: 'res', section: 'Material', label: 'Resolution' },
    { id: `pin_${pbrId}_filter`, nodeId: pbrId, paramKey: 'filter', section: 'Material', label: 'Filter' },
    { id: `pin_${pbrId}_roughnessVal`, nodeId: pbrId, paramKey: 'roughnessVal', section: 'Material', label: 'Roughness' },
    { id: `pin_${pbrId}_metalness`, nodeId: pbrId, paramKey: 'metalness', section: 'Material', label: 'Metalness' },
  ];
  return {
    kind: 'texture',
    linkedTextureId: rec.id,
    ...(rec.tileSize !== undefined ? { tileSize: rec.tileSize } : {}),
    ...(rec.normalConvention ? { normalConvention: rec.normalConvention } : {}),
    exposedInputs: [],
    pinnedParams,
    nodes,
    edges,
  };
}

/** Convert an edited Studio texture graph back into TextureGraphRecord nodes/edges. */
export function geoGraphToTextureRecordPatch(graph: GeoGraphData): {
  nodes: TextureGraphNode[];
  edges: TextureGraphEdge[];
} {
  const nodes: TextureGraphNode[] = [];
  for (const n of graph.nodes || []) {
    const rawType = rawTexTypeOf(n.data.nodeType);
    if (!rawType) continue;
    nodes.push({
      id: n.id,
      type: 'textureNode',
      position: { x: n.position.x, y: n.position.y },
      data: {
        nodeType: rawType,
        ...(n.data.label ? { label: n.data.label } : {}),
        params: sanitizeTexParams(rawType, n.data.params || {}),
      },
    });
  }
  const pmat = (graph.nodes || []).find((n) => n.data.nodeType === 'pbr_material');
  const outId = pmat?.id || 'n_out';
  nodes.push({
    id: outId,
    type: 'textureNode',
    position: pmat ? { x: pmat.position.x, y: pmat.position.y } : { x: 640, y: 200 },
    data: {
      nodeType: 'output',
      label: 'PBR Output',
      params: {},
    },
  });
  const validIds = new Set(nodes.map((n) => n.id));
  const edges: TextureGraphEdge[] = (graph.edges || [])
    .filter((e) => {
      if (!validIds.has(e.source) || !validIds.has(e.target)) return false;
      if (e.target === outId && e.targetHandle && !PBR_OUT_HANDLES.has(e.targetHandle)) return false;
      return true;
    })
    .map((e) => ({
      id: e.id,
      source: e.source,
      sourceHandle: e.sourceHandle ?? null,
      target: e.target,
      targetHandle: e.targetHandle ?? null,
    }));
  return { nodes, edges };
}

