import * as THREE from 'three';
import { evaluateTextureGraph, NODE_DEFS } from '../textureGraph';
import type {
  TextureGraphEdge,
  TextureGraphNode,
  TextureNodeDef,
  TextureNodeType,
} from '../types';
import type {
  GeoImageValue,
  GeoMaterialSpec,
  GeoNodeDef,
  GeoParamDef,
  GeoParamType,
} from './types';

/* ----------------------------------------------------- Curated Texture Nodes */

const CURATED_TEXTURE_TYPES: TextureNodeType[] = [
  // Generators
  'simplex',
  'voronoi',
  'bark',
  'fibers',
  'brick',
  'gradient',
  'solid_color',
  'leaf',
  // Filters
  'color_ramp',
  'levels',
  'blend',
  'blur',
  'warp',
  'hsl',
  'pixelate',
  // PBR maps
  'normal',
  'ao',
  'moss_dirt',
];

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
    default:
      // Skip 'image' | 'texture' | 'asset' params in inline mixed-canvas mode for v1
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

function convertTexDefToGeo(texDef: TextureNodeDef): GeoNodeDef {
  const params: GeoParamDef[] = [];
  for (const p of texDef.params) {
    const gp = convertTexParam(p);
    if (gp) params.push(gp);
  }
  return {
    type: `${TEX_PREFIX}${texDef.type}`,
    label: texDef.label,
    category: 'Texture',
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

for (const rawType of CURATED_TEXTURE_TYPES) {
  const texDef = NODE_DEFS[rawType];
  if (!texDef) continue;
  const geoDef = convertTexDefToGeo(texDef);
  MIXED_TEXTURE_NODE_DEFS[geoDef.type] = geoDef;
}

// Bridge nodes connecting 2D images <-> 3D materials & fields
MIXED_TEXTURE_NODE_DEFS.pbr_material = {
  type: 'pbr_material',
  label: 'PBR Material',
  category: 'Texture',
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
    { key: 'doubleSide', label: 'Double Side', type: 'bool', default: false },
    { key: 'flatShading', label: 'Flat Shading', type: 'bool', default: false },
  ],
};

MIXED_TEXTURE_NODE_DEFS.image_sample = {
  type: 'image_sample',
  label: 'Sample Image',
  category: 'Texture',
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

/* ----------------------------------------------------- Helpers & Hashing */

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
 * and a specific output port (handling multi-output nodes like `tex_bark` via `portParams`).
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
  const cleanParams = sanitizeTexParams(rawTexType, params);
  if (def?.portParams && outputPort && def.portParams[outputPort]) {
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

  // Use a unique node ID per output port for multi-output nodes so upstream ports don't collide
  const isMultiPort = Boolean(def?.portParams && outputPort && def.portParams[outputPort]);
  const targetId = isMultiPort ? `${nodeId}__${outputPort}` : nodeId;

  // Redirect incoming edges to targetId if this is a multi-port clone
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
      nodeType: rawTexType,
      params: cleanParams,
    },
  };
  nodeById.set(targetId, selfNode);

  const hash = hashStr(
    `${rawTexType}|${outputPort}|${JSON.stringify(cleanParams)}|${upstreamSigParts.join(',')}`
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

  try {
    const res = evaluateTextureGraph(
      img.nodes as TextureGraphNode[],
      img.edges as TextureGraphEdge[],
      clampedSize,
      { thumbs: false, targetNodeId: img.targetId }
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
    if (imageCache.size >= MAX_IMAGE_CACHE) {
      const oldest = imageCache.keys().next().value;
      if (oldest !== undefined) imageCache.delete(oldest);
    }
    imageCache.set(key, entry);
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
    doubleSide,
    flatShading,
    threeMaterial: threeMat,
  };

  const result: PbrMaterialNodeResult = {
    material: spec,
    albedoRgba: albedoEval?.rgba || null,
    heightRgba: heightEval?.rgba || null,
    width: albedoEval?.width || heightEval?.width || res,
    height: albedoEval?.height || heightEval?.height || res,
    previewUrl: albedoEval?.dataUrl || normalEval?.dataUrl || heightEval?.dataUrl || null,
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
