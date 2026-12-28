import type * as THREE from 'three';

export type GeoSocketType =
  | 'geometry'
  | 'skeleton'
  | 'image'
  | 'float'
  | 'int'
  | 'bool'
  | 'vector'
  | 'color'
  | 'material'
  | 'texture'
  | 'any';

export const SOCKET_COLORS: Record<GeoSocketType, string> = {
  geometry: '#00D6A3',
  skeleton: '#D4A373',
  image: '#F59E42',
  float: '#A1A1AA',
  int: '#59A978',
  bool: '#E078C8',
  vector: '#7373F5',
  color: '#E8C84A',
  material: '#EB7A70',
  texture: '#F59E42',
  any: '#CBD5E1',
};

export type Vec3 = [number, number, number];
export type RGBA = [number, number, number, number];

export interface FieldContext {
  index: number;
  count: number;
  position: Vec3;
  normal: Vec3;
  uv: [number, number];
  splineFactor?: number;
  splineLength?: number;
  splineIndex?: number;
  instanceIndex?: number;
  id?: number;
  attributes?: Record<string, Float32Array>;
}

export type FieldValueType = 'float' | 'int' | 'bool' | 'vector' | 'color';

export interface GeoField<T = any> {
  readonly __field: true;
  readonly valueType: FieldValueType;
  eval: (ctx: FieldContext) => T;
}

export interface GeoMaterialSpec {
  id: string;
  name: string;
  color: string;
  roughness: number;
  metalness: number;
  emissive?: string;
  emissiveIntensity?: number;
  doubleSide?: boolean;
  alphaTest?: number;
  vertexColors?: boolean;
  flatShading?: boolean;
  threeMaterial?: THREE.Material;
  textureId?: string;
  overrideThreeProps?: boolean;
}

export interface GeoMesh {
  positions: Float32Array;
  normals?: Float32Array;
  uvs?: Float32Array;
  colors?: Float32Array;
  indices: Uint32Array;
  material: GeoMaterialSpec;
  flatShading?: boolean;
  attributes: Record<string, Float32Array>;
  partName?: string;
}

export interface GeoCurveSpline {
  points: Float32Array;
  radii: Float32Array;
  tilts: Float32Array;
  closed: boolean;
}

export interface GeoCurves {
  splines: GeoCurveSpline[];
  attributes: Record<string, Float32Array>;
}

export interface GeoPoints {
  positions: Float32Array;
  normals: Float32Array;
  rotations: Float32Array;
  scales: Float32Array;
  radii: Float32Array;
  ids: Int32Array;
  attributes: Record<string, Float32Array>;
}

export interface GeoInstanceItem {
  geo: GeoSet;
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
  id: number;
}

export interface GeoSet {
  meshes: GeoMesh[];
  curves: GeoCurves | null;
  points: GeoPoints | null;
  instances: GeoInstanceItem[];
  skeleton?: any[];
}

export interface GeoSkeletonValue {
  readonly __skeleton: true;
  treeData: any;
  curves: GeoSet;
  style: 'cards' | 'lowpoly' | 'stylized';
  preset: string;
  seed: number;
  patch: Record<string, any>;
  /** Settings of the Tree Canopy fed by this skeleton, so Tree Bark can mesh the trunk that goes with it */
  canopy?: GeoCanopyHint;
}

export interface GeoCanopyHint {
  style: 'cards' | 'lowpoly' | 'stylized';
  canopy?: string;
  leafCount?: number;
  season?: string;
}

export interface GeoImageValue {
  readonly __image: true;
  hash: string;
  targetId: string;
  sourceHandle: string;
  nodes: any[];
  edges: any[];
}

export type GeoNodeCategory =
  | 'jForge'
  | 'Scene'
  | 'Texture'
  | 'Tex Filter'
  | 'Primitive'
  | 'Geometry'
  | 'Curve'
  | 'Instances'
  | 'Field'
  | 'Math'
  | 'Output';

export interface GeoPortDef {
  id: string;
  label: string;
  type: GeoSocketType;
  field?: boolean;
  multi?: boolean;
  default?: any;
  min?: number;
  max?: number;
  step?: number;
}

export type GeoParamType =
  | 'range'
  | 'int'
  | 'bool'
  | 'select'
  | 'color'
  | 'vec3'
  | 'string'
  | 'curve'
  | 'gradient'
  | 'asset'
  | 'texture'
  | 'image_file'
  | 'group_select';

export interface GeoParamOption {
  value: string;
  label: string;
}

export interface GeoParamDef {
  key: string;
  label: string;
  type: GeoParamType;
  min?: number;
  max?: number;
  step?: number;
  options?: GeoParamOption[];
  default: any;
  inspectorOnly?: boolean;
}

export interface GeoMaterialInputValue {
  mode: 'pbr' | 'texture';
  textureId?: string;
  color: string;
  roughness: number;
  metalness: number;
  emissive?: string;
  emissiveIntensity?: number;
  doubleSide?: boolean;
  flatShading?: boolean;
}

export function defaultMaterialInputValue(
  overrides: Partial<GeoMaterialInputValue> = {}
): GeoMaterialInputValue {
  return {
    mode: 'pbr',
    textureId: '',
    color: '#7a8a78',
    roughness: 0.72,
    metalness: 0,
    emissive: '#000000',
    emissiveIntensity: 0,
    doubleSide: false,
    flatShading: false,
    ...overrides,
  };
}

export interface GeoExposedInput {
  id: string;
  label: string;
  type: 'float' | 'int' | 'bool' | 'color' | 'vector' | 'material';
  default: number | boolean | string | Vec3 | GeoMaterialInputValue;
  min?: number;
  max?: number;
  step?: number;
}

export interface GeoGroupInputPort {
  id: string;
  label: string;
  type: GeoSocketType;
  nodeId: string;
  port: string;
  targets?: { nodeId: string; port: string }[];
  default?: any;
  min?: number;
  max?: number;
  step?: number;
}

export interface GeoGroupOutputPort {
  id: string;
  label: string;
  type: GeoSocketType;
  nodeId: string;
  port: string;
}

export interface GeoGroupDef {
  id: string;
  name: string;
  projectId?: string;
  nodes: GeoGraphNode[];
  edges: GeoGraphEdge[];
  inputs: GeoGroupInputPort[];
  outputs: GeoGroupOutputPort[];
}

export interface GeoNodeDef {
  type: string;
  label: string;
  category: GeoNodeCategory;
  subcategory?: string;
  inputs: GeoPortDef[];
  outputs: GeoPortDef[];
  params: GeoParamDef[];
  description?: string;
}

export interface GeoGraphNodeData extends Record<string, unknown> {
  nodeType: string;
  label?: string;
  params: Record<string, any>;
  muted?: boolean;
  group?: GeoGroupDef;
}

export interface GeoGraphNode {
  id: string;
  type?: string;
  position: { x: number; y: number };
  data: GeoGraphNodeData;
}

export interface GeoGraphEdge {
  id: string;
  source: string;
  sourceHandle?: string | null;
  target: string;
  targetHandle?: string | null;
}

export interface GeoPinnedParam {
  id: string;
  nodeId: string;
  paramKey: string;
  section: string;
  label?: string;
}

export interface GeoGraphData {
  kind?: 'asset' | 'scene' | 'texture';
  /** When editing a saved lib.textures record inside Studio, sync saves back to this texture id. */
  linkedTextureId?: string;
  /** Texture graphs without a saved texture record keep these here (see TextureGraphRecord). */
  tileSize?: number;
  normalConvention?: 'opengl' | 'directx';
  nodes: GeoGraphNode[];
  edges: GeoGraphEdge[];
  exposedInputs?: GeoExposedInput[];
  pinnedParams?: GeoPinnedParam[];
  /** Labelled boxes drawn around a set of nodes. */
  frames?: GeoFrame[];
}

export interface GeoFrame {
  id: string;
  label: string;
  nodeIds: string[];
}

export interface GeoNodeStats {
  budgetNote?: string;
  verts: number;
  tris: number;
  curves: number;
  points: number;
  instances: number;
  ms: number;
  cached?: boolean;
}

export interface GeoEvalOptions {
  seed?: number;
  lod?: number;
  exposedInputs?: Record<string, any>;
  previewNodeId?: string | null;
  /** Resolution used when rasterizing previewImage for mixed texture nodes (default 256). */
  previewImageSize?: number;
  activeAssetId?: string;
  visitedAssets?: Set<string>;
  groupDepth?: number;
  /** Ids of the open groups, each followed by '/' (set while a group is evaluated) */
  groupPath?: string;
  /** Canopy settings per skeleton node path (set by evaluateGeoGraph) */
  canopyHints?: Map<string, GeoCanopyHint>;
  /** Shared cache hit/miss counters across nested subgraph evaluation */
  cacheCounters?: { hits: number; misses: number };
  /** Per-port upstream cache keys injected into a geo_group evaluation */
  outerInPortKeys?: Record<string, string>;
}

export interface GeoPbrChannels {
  albedo?: string;
  normal?: string;
  roughness?: string;
  ao?: string;
  height?: string;
}

export interface GeoPbrValues {
  color: string;
  roughness: number;
  metalness: number;
}

export interface GeoEvalResult {
  output: GeoSet;
  preview: GeoSet | null;
  previewNodeId: string | null;
  previewImage?: string | null;
  pbrChannels?: GeoPbrChannels | null;
  pbrSources?: Record<string, GeoImageValue>;
  /** Maps of the preview node itself only, with no fallback to other materials. */
  previewPbrSources?: Record<string, GeoImageValue>;
  /** Tint, roughness and metalness of the material `pbrSources` came from. */
  pbrValues?: GeoPbrValues;
  previewPbrValues?: GeoPbrValues;
  nodeThumbs?: Record<string, string>;
  nodeStats: Record<string, GeoNodeStats>;
  errors: Record<string, string>;
  totalMs: number;
  cacheHits: number;
  cacheMisses: number;
}

export function emptyGeoSet(): GeoSet {
  return {
    meshes: [],
    curves: null,
    points: null,
    instances: [],
  };
}

export function cloneAttributes(attrs: Record<string, Float32Array>): Record<string, Float32Array> {
  const out: Record<string, Float32Array> = {};
  for (const k of Object.keys(attrs)) {
    out[k] = new Float32Array(attrs[k]);
  }
  return out;
}

export function cloneGeoMesh(m: GeoMesh): GeoMesh {
  return {
    positions: new Float32Array(m.positions),
    normals: m.normals ? new Float32Array(m.normals) : undefined,
    uvs: m.uvs ? new Float32Array(m.uvs) : undefined,
    colors: m.colors ? new Float32Array(m.colors) : undefined,
    indices: new Uint32Array(m.indices),
    material: { ...m.material },
    flatShading: m.flatShading,
    attributes: cloneAttributes(m.attributes),
    partName: m.partName,
  };
}

export function cloneGeoCurves(c: GeoCurves | null): GeoCurves | null {
  if (!c) return null;
  return {
    splines: c.splines.map((s) => ({
      points: new Float32Array(s.points),
      radii: new Float32Array(s.radii),
      tilts: new Float32Array(s.tilts),
      closed: s.closed,
    })),
    attributes: cloneAttributes(c.attributes),
  };
}

export function cloneGeoPoints(p: GeoPoints | null): GeoPoints | null {
  if (!p) return null;
  return {
    positions: new Float32Array(p.positions),
    normals: new Float32Array(p.normals),
    rotations: new Float32Array(p.rotations),
    scales: new Float32Array(p.scales),
    radii: new Float32Array(p.radii),
    ids: new Int32Array(p.ids),
    attributes: cloneAttributes(p.attributes),
  };
}

export function cloneGeoSet(geo: GeoSet): GeoSet {
  return {
    meshes: geo.meshes.map(cloneGeoMesh),
    curves: cloneGeoCurves(geo.curves),
    points: cloneGeoPoints(geo.points),
    instances: geo.instances.map((it) => ({
      geo: it.geo,
      position: [it.position[0], it.position[1], it.position[2]],
      rotation: [it.rotation[0], it.rotation[1], it.rotation[2]],
      scale: [it.scale[0], it.scale[1], it.scale[2]],
      id: it.id,
    })),
    skeleton: geo.skeleton,
  };
}
