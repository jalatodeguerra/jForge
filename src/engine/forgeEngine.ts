import { saveBlob } from '../platform/saveFile';
import { BIOMES } from './biomes';
import { bakeImpostor, makeImpostorMaterial, IMPOSTOR_PRESETS, impostorAtlasInfo, type ImpostorBake } from './impostor';
import { godotSafe, makeScatterTscn, type ScatterLayerOut } from './godotExport';
import { historyRecord, historyReset, initHistory } from './history';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  getGeoGizmoState,
  initGeoGizmo,
  setGeoGizmoCamera,
  setGeoGizmoEnabled,
  setGeoGizmoMode,
  setGeoGizmoPoint,
  subscribeGeoGizmo,
  syncGeoGizmo,
  type GizmoMode,
  type GizmoTargetInfo,
} from './geoGizmo';
export {
  getGeoGizmoState,
  setGeoGizmoEnabled,
  setGeoGizmoMode,
  setGeoGizmoPoint,
  subscribeGeoGizmo,
  syncGeoGizmo,
  type GizmoMode,
  type GizmoTargetInfo,
};
import {
  BUSH_DEFAULTS,
  CANOPY_DEFAULTS,
  CARD_DEFAULTS,
  BUSH_PRESETS,
  BUDGET_KEYS,
  CLUMP_KEYS,
  CLUMP_LAYOUTS,
  CLUMP_PRESETS,
  ENVS,
  GRASS_DEFAULTS,
  KIT_DEFAULTS,
  kitDefaults,
  KIT_PRESETS,
  GRASS_PRESETS,
  getPresetMeta,
  MODES,
  NAMES,
  P0,
  PRESET_CATEGORY_ORDER,
  PRESETS,
  ROCK_DEFAULTS,
  ROCK_PRESETS,
  SC_DENSITY,
  SC_ENV,
  SC_LAYER0,
  SC_MAX_LAYER,
  SC_SCENE0,
  SC_TERRAIN0,
  SHEETS,
  STYLES,
  STYLE_LABEL,
  TREE_DEFAULTS,
  UIS0,
  VIEWS,
  VIEW_MODES,
  type PresetMeta,
  type PresetPack,
} from './presets';
import {
  createTextureNode,
  evaluateTextureGraph,
  preloadGraphImages,
  setTextureResolver,
  TEXTURE_TEMPLATES,
  textureRefDeps,
  setMeshBakeResolver,
} from './textureGraph';
import {
  buildBiomeSceneGraph,
  upgradeBiomeSource,
  buildGroupSceneGraph,
  buildModularGraphForMode,
  buildClimberGraph,
  buildModularGraphFromAsset,
  clearGeoEvalCache,
  cloneGeoSet,
  defaultMaterial as geoDefaultMaterial,
  emptyGeoSet,
  evalMixedImage,
  evaluateGeoGraph,
  geoGraphToTextureRecordPatch,
  geoSetToThreeGroup,
  GEO_TEMPLATES,
  setGeoResolvers,
  setMaskOnReady,
  setMaterialGeoSet,
  setMixedTextureOnImageReady,
  textureRecordToGeoGraph,
  threeObjectToGeoSet,
  type GeoEvalResult,
  type GeoGraphData,
  type GeoGraphEdge,
  type GeoGraphNode,
  type GeoClassicBase,
  type GeoResolvedTexture,
  type GeoSet,
  type GeoSkeletonValue,
} from './geo';
import {
  changeNodePreset,
  KIT_SLIDERS,
  kitNodeKind,
  kitUseOf,
  LEAF_SLIDERS,
  nodeKitUse,
  nodeSetting,
  SEASON_OPTIONS,
  type KitShape,
  type KitUse,
} from './geo/kitNodes';
import { dressKit, type LeafLook } from './kitColour';
import { crownLeaves, hedge, palmFruit, solidPatch } from './solidPlants';
import { fitUnrealCollision, unrealKind, unrealLayers, unrealOptions, unrealSetup, unrealTransform, type UnrealOptions, type UnrealSetup } from './unrealLink';
import { climb } from './geo/climber';
import { labelPieces } from './sheetPieces';
import { modelledTrunk } from './modelledTrunk';
import { buildKitBush, buildKitConifer, buildKitPalm, buildKitPatch, kitTrunks, palmTrunk } from './kitPlants';
import type {
  ArrangeMode,
  AssetImages,
  AssetRecord,
  Atlas,
  CamAngle,
  CamProj,
  ControlDef,
  CurvePoint,
  EditorState,
  EnvName,
  ForgeMode,
  ForgeParams,
  ForgeStyle,
  GroupModeState,
  GroupRecord,
  InfoMessage,
  LibraryState,
  Piece,
  PiecesSnapshot,
  PieceSnap,
  ProjectRecord,
  RuntimeResources,
  SaveState,
  ScatterCam,
  ScatterConfig,
  ScatterKit,
  ScatterLayerCfg,
  ScatterLayerRuntime,
  ScatterModeState,
  ScatterPlacement,
  ScatterTerrain,
  ScatterTerrainRuntime,
  SectionDef,
  StatsSnapshot,
  StripView,
  StudioImageItem,
  TextureApplyTarget,
  TextureGraphEdge,
  TextureGraphNode,
  TextureGraphRecord,
  TexLink,
  UIState,
  ViewMode,
} from './types';
import { crc32, encodePNG, makeZip } from './zip';
import { foliageMips } from './foliageMips';
import { addWindData, components } from './windData';
import { type LeafMesh, type LeafTemplate, leafTemplate, parseLeafGLB, dataURLToBuffer, disposeLeafMesh, meshToGLB } from './leafMesh';
import {
  buildKitCanopy,
  emit as emitKit,
  patchLodShare,
  buildKitGrass,
  clumpHalfWidth,
  disposeKit,
  KIT_MAT,
  KIT_ROLES,
  KIT_TRUNK,
  trunkSlot,
  type KitRecord,
  type KitRole,
  type KitWood,
  kitIdOf,
  paintTrunk,
  parseKit,
  ROLE_VERSION,
  piecesOf,
  plantKits,
  rockSkin,
  type PlantKit,
  roleOf,
} from './plantKit';
import { buildRiverGeometry, isRiverForm } from './riverRock';
import { orchardSkeleton, orchardWood } from './orchardTree';
import { rigTree } from './rigExport';
import { bakeSprites, type SpriteSheet } from './sprites';
import { treeCapsules, hullPoints, type CollisionMode } from './colliders';
import { GODOT_DIR, godotZipFiles, sendToGodot, loadGodotSettings, pingGodot, type GodotAssetInput } from './godotExport';
import {
  BRIDGES,
  liveBridges,
  loadBridgeSettings,
  pingBridge,
  postToBridge,
  sendToBridge,
  UNREAL_TEXTURE_VERSION,
  UNREAL_PLANT_VERSION,
  type BridgeAsset,
  type BridgeId,
  type BridgeSettings,
} from './bridges';
import { loadTexExportSettings, texturePackFiles, tileSizeOf, unrealTextureFiles, type NormalConvention, type TextureSource } from './texturePack';

export * from './types';
export * from './presets';
export * from './textureGraph';
export * from './texturePack';
export { encodePNG, makeZip };

/* --------------------------------------------------------- subscriptions */
const listeners = new Set<() => void>();
const toastListeners = new Set<(msg: string) => void>();
let infoState: InfoMessage | null = null;
let infoCounter = 0;
let infoTimer: any = 0;

export function notify() {
  for (const fn of listeners) {
    try {
      fn();
    } catch (err) {
      console.error('Engine subscriber error', err);
    }
  }
}

export function subscribeEngine(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function onToast(cb: (msg: string) => void): () => void {
  toastListeners.add(cb);
  return () => {
    toastListeners.delete(cb);
  };
}

export function getInfoMessage(): InfoMessage | null {
  return infoState;
}

export function dismissInfo() {
  clearTimeout(infoTimer);
  infoTimer = 0;
  if (infoState !== null) {
    infoState = null;
    notify();
  }
}

export function showInfo(html: string, ms = 0) {
  clearTimeout(infoTimer);
  infoTimer = 0;
  infoState = { html, id: ++infoCounter };
  notify();
  if (ms > 0) {
    infoTimer = setTimeout(() => {
      infoState = null;
      notify();
    }, ms);
  }
}

export function note(msg: string) {
  const s = String(msg);
  for (const cb of toastListeners) {
    try {
      cb(s);
    } catch (err) {
      console.error('Toast callback error', err);
    }
  }
  showInfo(`<b class="err">${s.replace(/</g, '&lt;')}</b>`, 9000);
}

/* ------------------------------------------------------------------ utils */
export function mulberry32(a: number) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class RNG {
  r: () => number;
  constructor(s: number) {
    this.r = mulberry32((s | 0) ^ 0x9e3779b9);
  }
  next() {
    return this.r();
  }
  range(a: number, b: number) {
    return a + (b - a) * this.r();
  }
  sym() {
    return this.r() * 2 - 1;
  }
  jitter(v: number, amt: number) {
    return v * (1 + this.sym() * amt);
  }
}

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const UP = V(0, 1, 0);
export const DEG = Math.PI / 180;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function randUnit(rng: RNG) {
  const u = rng.sym();
  const th = rng.next() * Math.PI * 2;
  const s = Math.sqrt(1 - u * u);
  return V(s * Math.cos(th), u, s * Math.sin(th));
}

export function anyPerp(t: THREE.Vector3) {
  const a = Math.abs(t.y) < 0.9 ? UP : V(1, 0, 0);
  return V().crossVectors(t, a).normalize();
}

export function perpAt(T: THREE.Vector3, phi: number) {
  const a = anyPerp(T);
  const b = V().crossVectors(T, a);
  return a.multiplyScalar(Math.cos(phi)).addScaledVector(b, Math.sin(phi));
}

/* ---- curves: [[x,y],...] control points, x rising from 0 to 1, evaluated with a monotone cubic */
const crvCache = new WeakMap<CurvePoint[], number[]>();
function crvSlopes(c: CurvePoint[]) {
  let m = crvCache.get(c);
  if (m) return m;
  const n = c.length;
  const d: number[] = [];
  const t = new Array<number>(n).fill(0);
  for (let i = 0; i < n - 1; i++) {
    d.push((c[i + 1][1] - c[i][1]) / Math.max(1e-6, c[i + 1][0] - c[i][0]));
  }
  t[0] = d[0];
  t[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    t[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  }
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      t[i] = t[i + 1] = 0;
      continue;
    }
    const a = t[i] / d[i];
    const b = t[i + 1] / d[i];
    const s2 = a * a + b * b;
    if (s2 > 9) {
      const k = 3 / Math.sqrt(s2);
      t[i] = k * a * d[i];
      t[i + 1] = k * b * d[i];
    }
  }
  crvCache.set(c, t);
  return t;
}

export function crv(c: CurvePoint[], x: number) {
  const n = c.length;
  if (x <= c[0][0]) return c[0][1];
  if (x >= c[n - 1][0]) return c[n - 1][1];
  let i = 0;
  while (i < n - 2 && x > c[i + 1][0]) i++;
  const t = crvSlopes(c);
  const h = Math.max(1e-6, c[i + 1][0] - c[i][0]);
  const u = (x - c[i][0]) / h;
  const u2 = u * u;
  const u3 = u2 * u;
  return (
    (2 * u3 - 3 * u2 + 1) * c[i][1] +
    (u3 - 2 * u2 + u) * h * t[i] +
    (-2 * u3 + 3 * u2) * c[i + 1][1] +
    (u3 - u2) * h * t[i + 1]
  );
}

export const crvConst = (c: CurvePoint[], v: number) => c.every((p) => Math.abs(p[1] - v) < 1e-9);
export const crvSame = (a: CurvePoint[], b: CurvePoint[]) =>
  a.length === b.length && a.every((p, i) => p[0] === b[i][0] && p[1] === b[i][1]);

const hashV = (v: THREE.Vector3, k: number) => {
  const s = Math.sin(v.x * 12.9898 + v.y * 78.233 + v.z * 37.719 + k * 4.1414) * 43758.5453;
  return s - Math.floor(s);
};

export class MeshBuilder {
  p: number[] = [];
  n: number[] = [];
  uv: number[] = [];
  c: number[] | null;
  i: number[] = [];

  constructor(color = true) {
    this.c = color ? [] : null;
  }
  get count() {
    return this.p.length / 3;
  }
  vert(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, c?: THREE.Color) {
    this.p.push(p.x, p.y, p.z);
    this.n.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    if (this.c && c) {
      this.c.push(clamp(c.r, 0, 1), clamp(c.g, 0, 1), clamp(c.b, 0, 1));
    }
    return this.count - 1;
  }
  tri(a: number, b: number, c: number) {
    this.i.push(a, b, c);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.c) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

/* --------------------------------------------------- default textures */
function finishTex<T extends THREE.Texture>(tex: T, repeat = false, srgb = true): T {
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

function drawBlade(x: CanvasRenderingContext2D, ox: number, w: number, h: number, rng: RNG) {
  const g = x.createLinearGradient(0, h, 0, 0);
  const hue = lerp(80, 100, rng.next());
  g.addColorStop(0, `hsl(${hue + 10},55%,16%)`);
  g.addColorStop(0.5, `hsl(${hue},50%,32%)`);
  g.addColorStop(1, `hsl(${hue - 20},55%,55%)`);
  const lean = rng.sym() * w * 0.25;
  x.fillStyle = g;
  x.beginPath();
  x.moveTo(ox + w * 0.08, h);
  x.quadraticCurveTo(ox + w * 0.12, h * 0.35, ox + w / 2 + lean, 2);
  x.quadraticCurveTo(ox + w * 0.88, h * 0.35, ox + w * 0.92, h);
  x.closePath();
  x.fill();
  x.strokeStyle = 'rgba(220,255,160,.25)';
  x.lineWidth = 2;
  x.beginPath();
  x.moveTo(ox + w / 2, h);
  x.quadraticCurveTo(ox + w / 2, h * 0.4, ox + w / 2 + lean, 8);
  x.stroke();
}

export function makeGrassAtlas(): Atlas {
  const n = 4;
  const w = 64;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w * n;
  c.height = h;
  const x = c.getContext('2d')!;
  const rng = new RNG(7);
  for (let i = 0; i < n; i++) drawBlade(x, i * w, w, h, rng);
  const pieces: Piece[] = [];
  for (let i = 0; i < n; i++) pieces.push(rectPiece(i * w, 0, (i + 1) * w, h, c.width, c.height));
  return atlasFromCanvas('default grass', c, pieces);
}

function drawLeafCluster(
  x: CanvasRenderingContext2D,
  ox: number,
  W: number,
  H: number,
  rng: RNG,
  o: { count?: number; size?: number; hue?: number; round?: number; light?: number } = {}
) {
  const N = o.count || 11;
  const size = o.size || 1;
  const hue0 = o.hue || 95;
  const cx = ox + W / 2;
  x.strokeStyle = '#4a3520';
  x.lineWidth = 7 * Math.sqrt(size);
  x.lineCap = 'round';
  const tipX = cx + rng.sym() * 30;
  x.beginPath();
  x.moveTo(cx, H);
  x.quadraticCurveTo(cx + rng.sym() * 30, H * 0.55, tipX, H * 0.14);
  x.stroke();
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const y = lerp(H - 40, H * 0.14, t);
    const px = lerp(cx, tipX, t);
    const side = i === N ? 0 : i % 2 ? 1 : -1;
    const L = lerp(150, 95, t) * size * rng.jitter(1, 0.15);
    const w = L * (o.round || 0.38);
    const ang = side * lerp(1.05, 0.55, t) + rng.sym() * 0.15;
    x.save();
    x.translate(px, y);
    x.rotate(ang);
    const hue = lerp(hue0, hue0 + 25, rng.next());
    const lt = lerp(24, 40, rng.next()) + (o.light || 0);
    const g = x.createLinearGradient(0, 0, 0, -L);
    g.addColorStop(0, `hsl(${hue},45%,${lt - 6}%)`);
    g.addColorStop(1, `hsl(${hue - 12},50%,${lt + 12}%)`);
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(0, 0);
    x.bezierCurveTo(w, -L * 0.2, w * 0.8, -L * 0.8, 0, -L);
    x.bezierCurveTo(-w * 0.8, -L * 0.8, -w, -L * 0.2, 0, 0);
    x.fill();
    x.strokeStyle = 'rgba(210,240,170,.35)';
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(0, 0);
    x.lineTo(0, -L * 0.92);
    x.stroke();
    x.restore();
  }
}

function drawNeedles(x: CanvasRenderingContext2D, ox: number, W: number, H: number, rng: RNG) {
  const cx = ox + W / 2;
  const tipX = cx + rng.sym() * 12;
  x.lineCap = 'round';
  x.strokeStyle = '#4b3a26';
  x.lineWidth = 6;
  x.beginPath();
  x.moveTo(cx, H);
  x.quadraticCurveTo(cx + rng.sym() * 15, H * 0.5, tipX, H * 0.05);
  x.stroke();
  const N = 140;
  for (let i = 0; i < N; i++) {
    const t = i / N;
    const y = lerp(H - 10, H * 0.06, t);
    const px = lerp(cx, tipX, t);
    const side = i % 2 ? 1 : -1;
    const L = lerp(W * 0.42, W * 0.18, t) * rng.jitter(1, 0.2);
    const a = side * rng.range(0.55, 1.0);
    x.strokeStyle = `hsl(${rng.range(110, 140)},${rng.range(30, 45)}%,${rng.range(16, 32)}%)`;
    x.lineWidth = rng.range(4, 6.5);
    x.beginPath();
    x.moveTo(px, y);
    x.lineTo(px + Math.sin(a) * L, y - Math.cos(a) * L);
    x.stroke();
  }
}

function drawFrond(x: CanvasRenderingContext2D, ox: number, W: number, H: number, rng: RNG) {
  const cx = ox + W / 2;
  x.lineCap = 'round';
  x.strokeStyle = '#6b6a2e';
  x.lineWidth = 7;
  x.beginPath();
  x.moveTo(cx, H);
  x.quadraticCurveTo(cx + rng.sym() * 10, H * 0.5, cx + rng.sym() * 8, 4);
  x.stroke();
  const N = 56;
  for (let i = 0; i < N; i++) {
    const t = i / N;
    if (t < 0.08) continue;
    const y = lerp(H * 0.92, H * 0.02, t);
    const side = i % 2 ? 1 : -1;
    const L = W * 0.48 * Math.sin(Math.PI * clamp(t * 1.1, 0, 1)) * rng.jitter(1, 0.1) + 8;
    const a = side * lerp(0.9, 0.5, t);
    const hue = rng.range(85, 110);
    const lt = rng.range(24, 38);
    const wd = lerp(16, 8, t);
    x.fillStyle = `hsl(${hue},45%,${lt}%)`;
    x.save();
    x.translate(cx, y);
    x.rotate(a);
    x.beginPath();
    x.moveTo(-wd * 0.3, 0);
    x.quadraticCurveTo(-wd, -L * 0.5, 0, -L);
    x.quadraticCurveTo(wd, -L * 0.5, wd * 0.3, 0);
    x.closePath();
    x.fill();
    x.restore();
  }
}

/** Share of a fan leaf piece taken by the stalk below the fan's hub (drawFan and the solid fan agree on it) */
const FAN_STEM = 0.43;
/** Fan palm leaf: a stalk, then pleated leaflets radiating from the hub, tips split. */
function drawFan(x: CanvasRenderingContext2D, ox: number, W: number, H: number, rng: RNG) {
  const cx = ox + W / 2;
  const hy = H * (1 - FAN_STEM);
  const R = Math.min(W / 2 - 8, hy - 8);
  x.lineCap = 'round';
  x.strokeStyle = '#6b6a2e';
  x.lineWidth = 9;
  x.beginPath();
  x.moveTo(cx, H);
  x.lineTo(cx + rng.sym() * 4, hy);
  x.stroke();
  const N = 26;
  for (let k = 0; k < N; k++) {
    const th = lerp(-1.75, 1.75, k / (N - 1)) + rng.sym() * 0.03;
    const L = R * rng.range(0.82, 1);
    const half = ((3.5 / N) * 0.5) * 0.95;
    const hue = rng.range(85, 105);
    const lt = (k % 2 ? 30 : 38) + rng.range(-3, 3);
    x.save();
    x.translate(cx, hy);
    x.rotate(th);
    const g = x.createLinearGradient(0, 0, 0, -L);
    g.addColorStop(0, `hsl(${hue},40%,${lt - 6}%)`);
    g.addColorStop(1, `hsl(${hue - 8},48%,${lt + 6}%)`);
    x.fillStyle = g;
    const r0 = R * 0.1;
    const wB = Math.tan(half) * R * 0.75;
    x.beginPath();
    x.moveTo(0, -r0);
    x.lineTo(-wB, -L * 0.75);
    x.lineTo(-wB * 0.25, -L);
    x.lineTo(0, -L * 0.86);
    x.lineTo(wB * 0.25, -L * 1.02);
    x.lineTo(wB, -L * 0.75);
    x.closePath();
    x.fill();
    x.strokeStyle = 'rgba(220,240,170,.3)';
    x.lineWidth = 1.5;
    x.beginPath();
    x.moveTo(0, -r0);
    x.lineTo(0, -L * 0.85);
    x.stroke();
    x.restore();
  }
  x.fillStyle = '#5d6a2c';
  x.beginPath();
  x.ellipse(cx, hy, R * 0.09, R * 0.07, 0, 0, Math.PI * 2);
  x.fill();
}

const LEAF_SHEETS: Record<
  string,
  { n: number; W: number; H: number; draw: (x: CanvasRenderingContext2D, ox: number, W: number, H: number, r: RNG) => void }
> = {
  broad: { n: 3, W: 512, H: 512, draw: (x, ox, W, H, r) => drawLeafCluster(x, ox, W, H, r) },
  small: {
    n: 3,
    W: 512,
    H: 512,
    draw: (x, ox, W, H, r) => drawLeafCluster(x, ox, W, H, r, { count: 19, size: 0.55, hue: 75, round: 0.6, light: 6 }),
  },
  needles: { n: 3, W: 256, H: 512, draw: drawNeedles },
  frond: { n: 2, W: 320, H: 1024, draw: drawFrond },
  fan: { n: 2, W: 512, H: 600, draw: drawFan },
  // Bamboo: sprays of long, narrow blades
  bamboo: {
    n: 3,
    W: 512,
    H: 512,
    draw: (x, ox, W, H, r) => drawLeafCluster(x, ox, W, H, r, { count: 9, size: 1.2, hue: 82, round: 0.15, light: 4 }),
  },
};

export function makeLeafAtlas(kind = 'broad'): Atlas {
  const S = LEAF_SHEETS[kind] || LEAF_SHEETS.broad;
  const c = document.createElement('canvas');
  c.width = S.W * S.n;
  c.height = S.H;
  const x = c.getContext('2d')!;
  const rng = new RNG(11);
  for (let i = 0; i < S.n; i++) S.draw(x, i * S.W, S.W, S.H, rng);
  const pieces: Piece[] = [];
  for (let i = 0; i < S.n; i++) pieces.push(rectPiece(i * S.W, 0, (i + 1) * S.W, S.H, c.width, c.height));
  const a = atlasFromCanvas('built-in ' + kind, c, pieces);
  a.builtin = kind;
  return a;
}

export function makeBarkTex(style = 'brown', snow = 0, snowColor = '#f4f8ff') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const x = c.getContext('2d')!;
  const rng = new RNG(3);
  const wrapLine = (px: number, py: number, dx: number, dy: number) => {
    for (const ox of [-256, 0, 256]) {
      for (const o of [-512, 0, 512]) {
        x.beginPath();
        x.moveTo(px + ox, py + o);
        x.lineTo(px + dx + ox, py + dy + o);
        x.stroke();
      }
    }
  };
  if (style === 'birch') {
    x.fillStyle = '#e6e2d8';
    x.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 260; i++) {
      x.strokeStyle = `rgba(40,35,30,${rng.range(0.3, 0.85)})`;
      x.lineWidth = rng.range(1.5, 4);
      const px = rng.next() * 256;
      const py = rng.next() * 512;
      wrapLine(px, py, rng.range(8, 40), rng.sym() * 2);
    }
    for (let i = 0; i < 14; i++) {
      x.fillStyle = `rgba(30,26,22,${rng.range(0.6, 0.95)})`;
      const px = rng.next() * 256;
      const py = rng.next() * 512;
      const ea = rng.range(10, 40);
      const eb = rng.range(4, 14);
      for (const ox of [-256, 0, 256]) {
        for (const oy of [-512, 0, 512]) {
          x.beginPath();
          x.ellipse(px + ox, py + oy, ea, eb, 0, 0, Math.PI * 2);
          x.fill();
        }
      }
    }
  } else if (style === 'pine') {
    x.fillStyle = '#5a3424';
    x.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 120; i++) {
      const px = rng.next() * 256;
      const py = rng.next() * 512;
      const w = rng.range(25, 60);
      const h = rng.range(30, 90);
      x.fillStyle = `hsl(${rng.range(12, 25)},${rng.range(35, 50)}%,${rng.range(28, 46)}%)`;
      x.strokeStyle = 'rgba(20,10,5,.7)';
      x.lineWidth = 3;
      for (const ox of [-256, 0, 256]) {
        for (const oy of [-512, 0, 512]) {
          x.fillRect(px + ox, py + oy, w, h);
          x.strokeRect(px + ox, py + oy, w, h);
        }
      }
    }
  } else if (style === 'bamboo') {
    // One internode per tile: the node ring sits on the tile edge (v = 0), so jointed trunks
    // (tNodes) line the rings up with the geometry
    x.fillStyle = '#7f9b3c';
    x.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 70; i++) {
      x.strokeStyle = `hsla(${rng.range(70, 90)},${rng.range(30, 45)}%,${rng.range(30, 52)}%,${rng.range(0.15, 0.4)})`;
      x.lineWidth = rng.range(1, 4);
      wrapLine(rng.next() * 256, rng.next() * 512, rng.sym() * 1.5, rng.range(120, 400));
    }
    const bloom = x.createLinearGradient(0, 0, 0, 60);
    bloom.addColorStop(0, 'rgba(225,232,205,.55)');
    bloom.addColorStop(1, 'rgba(225,232,205,0)');
    x.fillStyle = bloom;
    x.fillRect(0, 6, 256, 60);
    x.fillStyle = '#a9b766';
    x.fillRect(0, 0, 256, 6);
    x.fillRect(0, 504, 256, 8);
    x.fillStyle = '#4c5e22';
    x.fillRect(0, 0, 256, 2);
    x.fillRect(0, 510, 256, 2);
  } else if (style === 'palm') {
    x.fillStyle = '#7a6a52';
    x.fillRect(0, 0, 256, 512);
    for (let y = 0; y < 512; y += 32) {
      x.fillStyle = `hsl(32,${rng.range(18, 28)}%,${rng.range(26, 36)}%)`;
      x.fillRect(0, y, 256, 8 + rng.next() * 4);
      for (let i = 0; i < 40; i++) {
        x.strokeStyle = `hsla(35,25%,${rng.range(30, 55)}%,.5)`;
        x.lineWidth = 2;
        const px = rng.next() * 256;
        x.beginPath();
        x.moveTo(px, y + 10);
        x.lineTo(px + rng.sym() * 5, y + 32);
        x.stroke();
      }
    }
  } else {
    const dark = style === 'dark';
    x.fillStyle = dark ? '#3a2e26' : '#5b4532';
    x.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 900; i++) {
      const px = rng.next() * 256;
      const py = rng.next() * 512;
      const len = rng.range(20, 140);
      const l = rng.range(dark ? 6 : 12, dark ? 30 : 45);
      x.strokeStyle = `hsla(28,${dark ? 15 : 30}%,${l}%,${rng.range(0.15, 0.5)})`;
      x.lineWidth = rng.range(1, 5);
      wrapLine(px, py, rng.sym() * 6, len);
    }
  }
  if (snow > 0) {
    const s = clamp(snow, 0, 1);
    const sc = new THREE.Color(snowColor);
    const sr = Math.round(sc.r * 255);
    const sg = Math.round(sc.g * 255);
    const sb = Math.round(sc.b * 255);
    const frostR = Math.round(lerp(sr, 165, 0.35));
    const frostG = Math.round(lerp(sg, 185, 0.35));
    const frostB = Math.round(lerp(sb, 208, 0.35));
    const sRng = new RNG(97);
    const birch = style === 'birch';
    if (!birch) {
      x.fillStyle = `rgba(${frostR},${frostG},${frostB},${0.1 * s})`;
      x.fillRect(0, 0, 256, 512);
    }
    const nStreaks = Math.round((birch ? 55 : 100) + (birch ? 90 : 190) * s);
    for (let i = 0; i < nStreaks; i++) {
      const px = sRng.next() * 256;
      const py = sRng.next() * 512;
      const len = sRng.range(18, birch ? 65 : 95);
      const a = sRng.range(0.14, birch ? 0.32 : 0.48) * s;
      x.strokeStyle = i % 3 === 0 ? `rgba(${sr},${sg},${sb},${a})` : `rgba(${frostR},${frostG},${frostB},${a * 0.85})`;
      x.lineWidth = sRng.range(2, birch ? 6 : 10);
      wrapLine(px, py, sRng.sym() * 4, len);
    }
    const nPatch = Math.round((birch ? 18 : 40) + (birch ? 35 : 115) * s);
    for (let i = 0; i < nPatch; i++) {
      const px = sRng.next() * 256;
      const py = sRng.next() * 512;
      const rx = sRng.range(4, birch ? 11 : 18);
      const ry = sRng.range(6, birch ? 16 : 28);
      const a = sRng.range(0.22, birch ? 0.42 : 0.65) * s;
      x.fillStyle = i % 2 === 0 ? `rgba(${sr},${sg},${sb},${a})` : `rgba(${frostR},${frostG},${frostB},${a * 0.9})`;
      for (const ox of [-256, 0, 256]) {
        for (const oy of [-512, 0, 512]) {
          x.beginPath();
          x.ellipse(px + ox, py + oy, rx, ry, 0, 0, Math.PI * 2);
          x.fill();
        }
      }
    }
  }
  return finishTex(new THREE.CanvasTexture(c), true);
}

/**
 * Procedural seamless conifer bough skirt / pad texture (`v = 1` apex/snow, `v = 0` jagged needle fringe).
 * Wraps horizontally so cones, skirts, and pads tile seamlessly with alpha-cutout hanging tips.
 */
function makeSkirtTex(
  leafColor: string,
  leafColor2: string,
  snow: number,
  snowColor: string,
  season: ForgeParams['tSeason'],
  sheet: ForgeParams['tLeafSheet'] = 'needles',
  weeping = false
) {
  const W = 256;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  const rng = new RNG(211);
  const c1 = new THREE.Color(leafColor);
  const c2 = new THREE.Color(leafColor2);
  if (season !== 'summer' && season !== 'winter') {
    const [r1, g1, b1] = seasonPx(c1.r, c1.g, c1.b, season);
    const [r2, g2, b2] = seasonPx(c2.r, c2.g, c2.b, season);
    c1.setRGB(r1, g1, b1);
    c2.setRGB(r2, g2, b2);
  }
  const colToArr = (col: THREE.Color, mul = 1) => [
    Math.round(clamp(col.r * mul, 0, 1) * 255),
    Math.round(clamp(col.g * mul, 0, 1) * 255),
    Math.round(clamp(col.b * mul, 0, 1) * 255),
  ];
  const rgb = (a: number[], alpha = 1) =>
    alpha >= 1 ? `rgb(${a[0]},${a[1]},${a[2]})` : `rgba(${a[0]},${a[1]},${a[2]},${alpha})`;
  const darkBase = colToArr(c1, 0.72);
  const midLeaf = colToArr(c1, 1.05);
  const lightLeaf = colToArr(c2, 1.15);
  const deepCrevice = colToArr(c1, 0.44);
  const s = clamp(snow, 0, 1);

  x.clearRect(0, 0, W, H);

  // --- PS1 Feather Palm Frond (`v = 0` base at y=H-1, `v = 1` tip at y=0) ---
  if (sheet === 'frond') {
    const cx = W * 0.5;
    // Woody-green central rachis
    x.strokeStyle = rgb(colToArr(c1, 0.72));
    x.lineWidth = 10;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(cx, H - 2);
    x.lineTo(cx, 12);
    x.stroke();
    const pairs = 20;
    for (let i = 0; i < pairs; i++) {
      const f = i / (pairs - 1);
      const yBase = lerp(H - 12, 22, f);
      const env = Math.sin(Math.PI * clamp(f * 0.88 + 0.1, 0, 1));
      const len = W * (0.24 + 0.26 * env) * rng.range(0.94, 1.04);
      const lift = lerp(34, 16, f);
      const wd = lerp(11.5, 6.2, f);
      for (const side of [-1, 1]) {
        const tx = cx + side * len;
        const ty = Math.max(4, yBase - lift);
        const mx = cx + side * len * 0.55;
        const my = yBase - lift * 0.68;
        const shade = i % 2 === 0 ? midLeaf : darkBase;
        x.fillStyle = rgb(shade);
        x.beginPath();
        x.moveTo(cx, yBase + wd * 0.45);
        x.quadraticCurveTo(mx, my - wd * 0.9, tx, ty);
        x.quadraticCurveTo(mx, my + wd * 0.75, cx, yBase - wd * 0.35);
        x.closePath();
        x.fill();
        // Highlight central rib along each leaflet
        x.strokeStyle = rgb(lightLeaf, 0.9);
        x.lineWidth = 2.2;
        x.beginPath();
        x.moveTo(cx + side * 2, yBase);
        x.quadraticCurveTo(mx, my - 1, tx - side * 4, ty + 1);
        x.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.flipY = true;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  // --- PS1 Fan Palm Leaf (`v = 0` hub at y=H-1, `v = 1` outer notched tips at y=0) ---
  if (sheet === 'fan') {
    const segs = 18;
    const segW = W / segs;
    for (let i = 0; i < segs; i++) {
      const u = (i + 0.5) / segs;
      const arch = Math.sin(u * Math.PI);
      const tipY = lerp(84, 8, arch) + rng.range(-6, 6);
      const notchY = tipY + lerp(36, 56, arch);
      const x0 = i * segW;
      const xm = x0 + segW * 0.5;
      const x1 = (i + 1) * segW;
      const col = i % 2 === 0 ? lightLeaf : midLeaf;
      x.fillStyle = rgb(col);
      x.beginPath();
      x.moveTo(x0 - 0.5, H);
      x.lineTo(x0 - 0.5, notchY);
      x.lineTo(xm, tipY);
      x.lineTo(x1 + 0.5, notchY);
      x.lineTo(x1 + 0.5, H);
      x.closePath();
      x.fill();
      // Pleat crease line
      x.strokeStyle = rgb(i % 2 === 0 ? midLeaf : darkBase, 0.85);
      x.lineWidth = 2;
      x.beginPath();
      x.moveTo(xm, H);
      x.lineTo(xm, tipY + 6);
      x.stroke();
      if (i > 0) {
        x.strokeStyle = rgb(deepCrevice, 0.75);
        x.lineWidth = 2;
        x.beginPath();
        x.moveTo(x0, H);
        x.lineTo(x0, notchY);
        x.stroke();
      }
    }
    // Darker fan hub base gradient
    const hGrad = x.createLinearGradient(0, H, 0, H - 56);
    hGrad.addColorStop(0, rgb(deepCrevice, 0.85));
    hGrad.addColorStop(1, rgb(deepCrevice, 0));
    x.fillStyle = hGrad;
    x.fillRect(0, H - 56, W, 56);

    const tex = new THREE.CanvasTexture(c);
    tex.flipY = true;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  // --- Shared seamless edge functions for skirt / pad sheets ---
  const edgeY = (u: number): number => {
    if (sheet === 'broad') {
      const lobe = Math.pow(0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 5 + 0.3), 0.55);
      const sub = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 10 + 1.9);
      return H * (0.64 + 0.2 * lobe + 0.06 * sub);
    }
    if (sheet === 'small' && weeping) {
      const wave = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 7 + 0.2);
      return H * (0.48 + 0.14 * wave);
    }
    if (sheet === 'small') {
      const lobe = Math.pow(0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 6 + 0.7), 0.62);
      const sub = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 14 + 2.1);
      return H * (0.65 + 0.18 * lobe + 0.06 * sub);
    }
    if (sheet === 'bamboo') {
      const lobe = Math.pow(0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 7 + 0.5), 0.8);
      const sub = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 21 + 1.3);
      return H * (0.6 + 0.22 * lobe + 0.07 * sub);
    }
    // needles (default)
    const lobe = Math.pow(0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 6 + 0.4), 0.72);
    const sub = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 18 + 1.7);
    const jag = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 30 + 2.9);
    return H * (0.62 + 0.24 * lobe + 0.065 * sub + 0.025 * jag);
  };
  const snowY = (u: number) => {
    const base = H * lerp(0.14, 0.7, s);
    const lobeS = Math.sin(u * Math.PI * 2 * 6 + 0.4);
    const bump = Math.sin(u * Math.PI * 2 * 12 + 2.1);
    const fine = Math.sin(u * Math.PI * 2 * 24 + 0.9);
    return clamp(base + H * (0.095 * lobeS + 0.045 * bump + 0.02 * fine) * Math.min(1, s * 1.45), 0, H * 0.87);
  };

  // Base interior silhouette
  x.beginPath();
  x.moveTo(0, 0);
  x.lineTo(W, 0);
  for (let px = W; px >= 0; px -= 2) x.lineTo(px, edgeY(px / W));
  x.closePath();
  const baseGrad = x.createLinearGradient(0, 0, 0, H);
  baseGrad.addColorStop(0, rgb(colToArr(c1, sheet === 'broad' || sheet === 'small' ? 0.65 : 0.45)));
  baseGrad.addColorStop(0.55, rgb(darkBase));
  baseGrad.addColorStop(1, rgb(midLeaf));
  x.fillStyle = baseGrad;
  x.fill();

  if (sheet === 'broad') {
    const autumnAccents = [
      [212, 42, 24],
      [232, 92, 22],
      [246, 178, 38],
      [154, 24, 18],
    ];
    // Dark crevice dots for crisp PS1 leaf-cluster depth
    for (let i = 0; i < 85; i++) {
      const px = rng.next() * W;
      const ey = edgeY(px / W);
      const py = rng.next() * (ey - 12);
      const rx = rng.range(6, 14);
      const ry = rng.range(5, 11);
      x.fillStyle = rgb(deepCrevice, 0.72);
      for (const ox of [-W, 0, W]) {
        x.beginPath();
        x.ellipse(px + ox, py, rx, ry, rng.sym() * 0.6, 0, Math.PI * 2);
        x.fill();
      }
    }
    // Overlapping painterly oval/lobed leaf clusters
    for (let i = 0; i < 380; i++) {
      const px = rng.next() * W;
      const ey = edgeY(px / W);
      const frac = rng.next();
      const py = lerp(4, ey + 6, frac);
      const rx = rng.range(7, 17) * lerp(1.1, 0.8, frac);
      const ry = rng.range(5, 13) * lerp(1.1, 0.8, frac);
      let col: number[];
      if (season === 'autumn' && rng.next() < 0.42) {
        const a = autumnAccents[Math.floor(rng.next() * autumnAccents.length)];
        col = a.map((v) => clamp(Math.round(v * rng.range(0.85, 1.1)), 0, 255));
      } else {
        const mix = clamp((1 - frac) * 0.35 + rng.next() * 0.7, 0, 1);
        col = [
          clamp(Math.round(lerp(darkBase[0], lightLeaf[0], mix) * rng.range(0.85, 1.12)), 0, 255),
          clamp(Math.round(lerp(darkBase[1], lightLeaf[1], mix) * rng.range(0.85, 1.12)), 0, 255),
          clamp(Math.round(lerp(darkBase[2], lightLeaf[2], mix) * rng.range(0.85, 1.12)), 0, 255),
        ];
      }
      x.fillStyle = rgb(col);
      const rot = rng.sym() * 1.1;
      for (const ox of [-W, 0, W]) {
        x.beginPath();
        x.ellipse(px + ox, Math.min(H - 2, py), rx, ry, rot, 0, Math.PI * 2);
        x.fill();
      }
    }
  } else if (sheet === 'small' && weeping) {
    // Long vertical dripping curtain strands with crisp alpha gaps
    const nStrands = 160;
    x.lineCap = 'round';
    for (let i = 0; i < nStrands; i++) {
      const px = (i / nStrands) * W + rng.sym() * 1.6;
      const tipY = H * lerp(0.5, 0.98, Math.pow(rng.next(), 0.72));
      const y0 = rng.range(0, H * 0.2);
      const sway = rng.sym() * 6;
      const mix = rng.next();
      const col = [
        clamp(Math.round(lerp(darkBase[0], lightLeaf[0], mix) * rng.range(0.85, 1.1)), 0, 255),
        clamp(Math.round(lerp(darkBase[1], lightLeaf[1], mix) * rng.range(0.85, 1.1)), 0, 255),
        clamp(Math.round(lerp(darkBase[2], lightLeaf[2], mix) * rng.range(0.85, 1.1)), 0, 255),
      ];
      x.strokeStyle = rgb(col);
      x.lineWidth = rng.range(2.4, 4.6);
      for (const ox of [-W, 0, W]) {
        x.beginPath();
        x.moveTo(px + ox, y0);
        x.quadraticCurveTo(px + ox + sway * 0.5, (y0 + tipY) * 0.5, px + ox + sway, tipY);
        x.stroke();
      }
      // Tiny dithered leaf daubs clinging along each hanging strand
      const daubs = Math.round(lerp(5, 11, tipY / H));
      for (let d = 0; d < daubs; d++) {
        const dt = d / Math.max(1, daubs - 1);
        const dx = px + sway * dt + rng.sym() * 3.2;
        const dy = lerp(y0 + 6, tipY - 2, dt);
        x.fillStyle = rgb(d % 3 === 0 ? lightLeaf : d % 2 === 0 ? midLeaf : darkBase);
        for (const ox of [-W, 0, W]) {
          x.beginPath();
          x.ellipse(dx + ox, dy, rng.range(2.5, 4.8), rng.range(3.5, 6.8), rng.sym() * 0.4, 0, Math.PI * 2);
          x.fill();
        }
      }
    }
  } else if (sheet === 'small') {
    const blush = [255, 232, 242];
    const rose = [208, 108, 148];
    for (let i = 0; i < 520; i++) {
      const px = rng.next() * W;
      const ey = edgeY(px / W);
      const frac = rng.next();
      const py = lerp(2, ey + 7, frac);
      const rx = rng.range(4, 9.5);
      const ry = rng.range(3.5, 8.5);
      let col: number[];
      if (season === 'blossom' && rng.next() < 0.36) {
        col = rng.next() < 0.55 ? blush : rose;
      } else {
        const mix = clamp((1 - frac) * 0.25 + rng.next() * 0.8, 0, 1);
        col = [
          clamp(Math.round(lerp(darkBase[0], lightLeaf[0], mix) * rng.range(0.84, 1.12)), 0, 255),
          clamp(Math.round(lerp(darkBase[1], lightLeaf[1], mix) * rng.range(0.84, 1.12)), 0, 255),
          clamp(Math.round(lerp(darkBase[2], lightLeaf[2], mix) * rng.range(0.84, 1.12)), 0, 255),
        ];
      }
      x.fillStyle = rgb(col);
      for (const ox of [-W, 0, W]) {
        x.beginPath();
        x.ellipse(px + ox, Math.min(H - 2, py), rx, ry, rng.sym() * 1.4, 0, Math.PI * 2);
        x.fill();
      }
    }
  } else if (sheet === 'bamboo') {
    // Radiating pairs of narrow pointed bamboo leaf blades
    for (let i = 0; i < 320; i++) {
      const px = rng.next() * W;
      const ey = edgeY(px / W);
      const frac = rng.next();
      const py = lerp(0, ey - 2, frac);
      const len = rng.range(18, 36);
      const wd = rng.range(3.0, 5.8);
      const ang = rng.sym() * 0.9;
      const mix = clamp(frac * 0.4 + rng.next() * 0.65, 0, 1);
      const col = [
        clamp(Math.round(lerp(darkBase[0], lightLeaf[0], mix) * rng.range(0.84, 1.14)), 0, 255),
        clamp(Math.round(lerp(darkBase[1], lightLeaf[1], mix) * rng.range(0.84, 1.14)), 0, 255),
        clamp(Math.round(lerp(darkBase[2], lightLeaf[2], mix) * rng.range(0.84, 1.14)), 0, 255),
      ];
      x.fillStyle = rgb(col);
      for (const ox of [-W, 0, W]) {
        const tx = px + ox + Math.sin(ang) * len;
        const ty = Math.min(H - 1, py + Math.cos(ang) * len);
        const nx = Math.cos(ang) * wd * 0.5;
        const ny = -Math.sin(ang) * wd * 0.5;
        const mx = lerp(px + ox, tx, 0.35);
        const my = lerp(py, ty, 0.35);
        x.beginPath();
        x.moveTo(px + ox, py);
        x.lineTo(mx + nx, my + ny);
        x.lineTo(tx, ty);
        x.lineTo(mx - nx, my - ny);
        x.closePath();
        x.fill();
      }
    }
  } else {
    // Dense downward-fanning needle sprays across opaque body and protruding fringe tips
    x.lineCap = 'round';
    for (let i = 0; i < 460; i++) {
      const px = rng.next() * W;
      const ey = edgeY(px / W);
      const frac = rng.next();
      const py = lerp(0, ey - 8, frac);
      const len = lerp(16, 30, frac) * rng.range(0.75, 1.28);
      const fan = rng.sym() * 0.65;
      const mix = clamp(frac * 0.7 + rng.next() * 0.45, 0, 1);
      const rr = Math.round(lerp(darkBase[0], lightLeaf[0], mix) * rng.range(0.82, 1.12));
      const gg = Math.round(lerp(darkBase[1], lightLeaf[1], mix) * rng.range(0.82, 1.12));
      const bb = Math.round(lerp(darkBase[2], lightLeaf[2], mix) * rng.range(0.82, 1.12));
      x.strokeStyle = `rgb(${clamp(rr, 0, 255)},${clamp(gg, 0, 255)},${clamp(bb, 0, 255)})`;
      x.lineWidth = rng.range(2.2, 5.4);
      for (const ox of [-W, 0, W]) {
        x.beginPath();
        x.moveTo(px + ox, py);
        x.lineTo(px + ox + Math.sin(fan) * len * 0.72, Math.min(H - 1, py + Math.cos(fan) * len));
        x.stroke();
      }
    }
    // Sharp hanging needle spikes along the lobe fringe
    for (let i = 0; i < 120; i++) {
      const px = (i / 120) * W + rng.sym() * 1.5;
      const ey = edgeY(px / W);
      const len = rng.range(6, 19);
      const fan = rng.sym() * 0.32;
      const bright = i % 3 === 0 ? lightLeaf : midLeaf;
      x.strokeStyle = rgb(bright);
      x.lineWidth = rng.range(2.0, 4.2);
      for (const ox of [-W, 0, W]) {
        x.beginPath();
        x.moveTo(px + ox, ey - 10);
        x.lineTo(px + ox + Math.sin(fan) * len * 0.6, Math.min(H - 1, ey + len * 0.72));
        x.stroke();
      }
    }
  }

  if (s > 0) {
    const sc = new THREE.Color(snowColor);
    const snowTop = colToArr(sc, 1.0);
    const snowMid = [
      Math.round(lerp(snowTop[0], 195, 0.25)),
      Math.round(lerp(snowTop[1], 210, 0.25)),
      Math.round(lerp(snowTop[2], 228, 0.25)),
    ];
    const snowShad = [
      Math.round(lerp(snowTop[0], 122, 0.5)),
      Math.round(lerp(snowTop[1], 144, 0.5)),
      Math.round(lerp(snowTop[2], 168, 0.5)),
    ];

    // Cool blue-gray shadow lip right underneath snow blanket
    x.beginPath();
    x.moveTo(0, 0);
    x.lineTo(W, 0);
    for (let px = W; px >= 0; px -= 2) {
      const u = px / W;
      x.lineTo(px, Math.min(edgeY(u) - 4, snowY(u) + 12));
    }
    x.closePath();
    x.fillStyle = rgb(snowShad, 0.85);
    x.fill();

    // Thick clumpy snow blanket down to snowY(u)
    x.beginPath();
    x.moveTo(0, 0);
    x.lineTo(W, 0);
    for (let px = W; px >= 0; px -= 2) {
      const u = px / W;
      x.lineTo(px, Math.min(edgeY(u) - 7, snowY(u)));
    }
    x.closePath();
    const sGrad = x.createLinearGradient(0, 0, 0, H * 0.85);
    sGrad.addColorStop(0, rgb(snowTop));
    sGrad.addColorStop(0.65, rgb(snowTop));
    sGrad.addColorStop(1, rgb(snowMid));
    x.fillStyle = sGrad;
    x.fill();

    // Subtle chunky texture mottling inside snow cap
    for (let i = 0; i < 140; i++) {
      const px = rng.next() * W;
      const sy = snowY(px / W);
      const py = rng.next() * sy;
      x.fillStyle = i % 2 === 0 ? rgb(snowTop, 0.55) : rgb(snowMid, 0.45);
      const rx = rng.range(5, 16);
      const ry = rng.range(4, 12);
      for (const ox of [-W, 0, W]) {
        x.beginPath();
        x.ellipse(px + ox, py, rx, ry, 0, 0, Math.PI * 2);
        x.fill();
      }
    }

    // Small dark pine needle tufts poking up through lighter snow
    if (s < 0.88) {
      const nPoke = Math.round(lerp(65, 12, s));
      for (let i = 0; i < nPoke; i++) {
        const px = rng.next() * W;
        const sy = snowY(px / W);
        const py = sy - rng.range(4, 34 * (1 - s * 0.5));
        if (py < 18) continue;
        x.strokeStyle = i % 2 === 0 ? rgb(darkBase) : rgb(midLeaf);
        x.lineWidth = rng.range(2.2, 4.8);
        const len = rng.range(7, 17);
        const fan = rng.sym() * 0.55;
        for (const ox of [-W, 0, W]) {
          x.beginPath();
          x.moveTo(px + ox, py);
          x.lineTo(px + ox + Math.sin(fan) * len, py + Math.cos(fan) * len);
          x.stroke();
        }
      }
    }

    // Scattered frost specks along hanging needle tips beneath snow edge
    const nFrost = Math.round(55 + 95 * s);
    for (let i = 0; i < nFrost; i++) {
      const px = rng.next() * W;
      const u = px / W;
      const sy = snowY(u);
      const ey = edgeY(u);
      if (ey <= sy + 4) continue;
      const py = lerp(sy - 4, ey - 2, Math.pow(rng.next(), 1.35));
      x.fillStyle = i % 3 === 0 ? rgb(snowTop, 0.9) : rgb(snowMid, 0.72);
      const r = rng.range(1.8, 4.4);
      for (const ox of [-W, 0, W]) {
        x.fillRect(px + ox - r * 0.6, py - r * 0.5, r * 1.2, r * 1.6);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.flipY = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural grass blade texture for low-poly / stylized grass (`v = 0` root, `v = 1` tip).
 * Wraps horizontally with longitudinal veins and subtle fiber speckles.
 */
export function makeSolidGrassTex(c1 = '#37702a', c2 = '#b5d65e') {
  const W = 256;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  const rng = new RNG(19);
  const base = new THREE.Color(c1);
  const tip = new THREE.Color(c2);
  const rgb = (col: THREE.Color, mul = 1, a = 1) =>
    `rgba(${clamp(Math.round(col.r * 255 * mul), 0, 255)},${clamp(Math.round(col.g * 255 * mul), 0, 255)},${clamp(Math.round(col.b * 255 * mul), 0, 255)},${a})`;

  const grad = x.createLinearGradient(0, H, 0, 0);
  grad.addColorStop(0, rgb(base, 0.72));
  grad.addColorStop(0.28, rgb(base, 1.0));
  grad.addColorStop(0.75, rgb(tip, 0.96));
  grad.addColorStop(1, rgb(tip, 1.12));
  x.fillStyle = grad;
  x.fillRect(0, 0, W, H);

  // Subtle side darkening for blade cross-section volume
  const edgeG = x.createLinearGradient(0, 0, W, 0);
  edgeG.addColorStop(0, 'rgba(0,0,0,0.22)');
  edgeG.addColorStop(0.18, 'rgba(0,0,0,0)');
  edgeG.addColorStop(0.5, 'rgba(255,255,255,0.1)');
  edgeG.addColorStop(0.82, 'rgba(0,0,0,0)');
  edgeG.addColorStop(1, 'rgba(0,0,0,0.22)');
  x.fillStyle = edgeG;
  x.fillRect(0, 0, W, H);

  // Longitudinal veins
  for (let i = 0; i < 22; i++) {
    const px = ((i + 0.5) / 22) * W + rng.sym() * 3;
    const isMid = Math.abs(px - W * 0.5) < 12;
    x.strokeStyle = isMid ? 'rgba(255,255,220,0.28)' : rng.next() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,230,0.12)';
    x.lineWidth = isMid ? 3.5 : rng.range(1.2, 2.6);
    x.beginPath();
    x.moveTo(px, H);
    x.lineTo(px + rng.sym() * 2, 0);
    x.stroke();
  }

  // Fine organic speckles
  for (let i = 0; i < 420; i++) {
    const px = rng.next() * W;
    const py = rng.next() * H;
    const bright = rng.next() < 0.5;
    x.fillStyle = bright ? 'rgba(245,255,210,0.14)' : 'rgba(18,28,12,0.14)';
    x.fillRect(px, py, rng.range(2, 4), rng.range(3, 10));
  }

  const tex = new THREE.CanvasTexture(c);
  tex.flipY = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function rectPiece(x0: number, y0: number, x1: number, y1: number, W: number, H: number): Piece {
  return {
    x0,
    y0,
    x1,
    y1,
    u0: x0 / W,
    u1: x1 / W,
    v0: 1 - y1 / H,
    v1: 1 - y0 / H,
    aspect: (x1 - x0) / (y1 - y0),
    on: true,
    weight: 1,
    count: 0,
    size: 1,
    width: 1,
    lean: 1,
    place: 'any',
  };
}

/* --------------------------------------------- sprite sheet splitting */
export function bleed(d: Uint8ClampedArray, W: number, H: number, passes = 16) {
  const N = W * H;
  const filled = new Uint8Array(N);
  const stamp = new Int32Array(N);
  const q = new Int32Array(N);
  const newly = new Int32Array(N);
  let fr = 0;
  let fg = 0;
  let fb = 0;
  let fc = 0;
  let qn = 0;
  for (let i = 0; i < N; i++) {
    if (d[i * 4 + 3] > 8) {
      filled[i] = 1;
      fr += d[i * 4];
      fg += d[i * 4 + 1];
      fb += d[i * 4 + 2];
      fc++;
    }
  }
  for (let i = 0; i < N; i++) {
    if (filled[i]) continue;
    const x = i % W;
    const y = (i / W) | 0;
    if (
      (x > 0 && filled[i - 1]) ||
      (x < W - 1 && filled[i + 1]) ||
      (y > 0 && filled[i - W]) ||
      (y < H - 1 && filled[i + W])
    ) {
      q[qn++] = i;
    }
  }
  let pass = 1;
  while (qn && pass <= passes) {
    let nn = 0;
    for (let k = 0; k < qn; k++) {
      const i = q[k];
      const x = i % W;
      const y = (i / W) | 0;
      let r = 0;
      let g = 0;
      let b = 0;
      let c = 0;
      for (let oy = -1; oy <= 1; oy++) {
        const ny = y + oy;
        if (ny < 0 || ny >= H) continue;
        for (let ox = -1; ox <= 1; ox++) {
          const nx = x + ox;
          if (nx < 0 || nx >= W) continue;
          const j = ny * W + nx;
          if (filled[j]) {
            r += d[j * 4];
            g += d[j * 4 + 1];
            b += d[j * 4 + 2];
            c++;
          }
        }
      }
      if (c) {
        d[i * 4] = r / c;
        d[i * 4 + 1] = g / c;
        d[i * 4 + 2] = b / c;
        newly[nn++] = i;
      }
    }
    for (let k = 0; k < nn; k++) filled[newly[k]] = 1;
    qn = 0;
    pass++;
    const push = (j: number) => {
      if (!filled[j] && stamp[j] !== pass) {
        stamp[j] = pass;
        q[qn++] = j;
      }
    };
    for (let k = 0; k < nn; k++) {
      const i = newly[k];
      const x = i % W;
      const y = (i / W) | 0;
      if (x > 0) push(i - 1);
      if (x < W - 1) push(i + 1);
      if (y > 0) push(i - W);
      if (y < H - 1) push(i + W);
    }
  }
  if (fc) {
    fr /= fc;
    fg /= fc;
    fb /= fc;
  }
  for (let i = 0; i < N; i++) {
    if (!filled[i]) {
      d[i * 4] = fr;
      d[i * 4 + 1] = fg;
      d[i * 4 + 2] = fb;
    }
  }
}

export function flippedRows(W: number, H: number, d: Uint8ClampedArray) {
  const f = new Uint8Array(W * H * 4);
  const row = W * 4;
  for (let y = 0; y < H; y++) f.set(d.subarray((H - 1 - y) * row, (H - y) * row), y * row);
  return f;
}

export function makeAtlas(
  name: string,
  W: number,
  H: number,
  data: Uint8ClampedArray,
  pieces: Piece[],
  source: HTMLImageElement | null = null,
  hasCutout = false
): Atlas {
  const f = flippedRows(W, H, data);
  const t = new THREE.DataTexture(f, W, H, THREE.RGBAFormat);
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const imgData = new ImageData(W, H);
  imgData.data.set(data);
  canvas.getContext('2d')!.putImageData(imgData, 0, 0);
  const a: Atlas = { name, W, H, data, flipped: f, pieces, source, hasCutout, tex: t, canvas, sel: 0 };
  applyFoliageMips(a, P.alphaCut);
  return a;
}

/** Coverage-keeping mipmaps on an atlas texture for this alpha cutoff (redone only when the cutoff changes). */
export function applyFoliageMips(a: Atlas, cutoff: number) {
  const t = a.tex as any;
  if (!t || a.W * a.H > 4096 * 4096) return;
  const key = cutoff + ':' + a.pieces.map((p) => (p.on !== false ? 1 : 0)).join('');
  if (t.userData.mipKey === key) return;
  t.userData.mipKey = key;
  if (cutoff <= 0) {
    // No alpha test: ordinary GPU mipmaps are right.
    t.mipmaps = [];
    t.generateMipmaps = true;
  } else {
    t.mipmaps = foliageMips(a.flipped, a.W, a.H, cutoff, a.pieces.filter((p) => p.on !== false));
    t.generateMipmaps = false;
  }
  t.needsUpdate = true;
}

export function atlasFromCanvas(name: string, c: HTMLCanvasElement, pieces: Piece[]): Atlas {
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
  bleed(d, c.width, c.height);
  return makeAtlas(name, c.width, c.height, d, pieces);
}

export function cropAtlas(a: Atlas, p: Piece): Atlas {
  const w = p.x1 - p.x0;
  const h = p.y1 - p.y0;
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    out.set(a.data.subarray(((p.y0 + y) * a.W + p.x0) * 4, ((p.y0 + y) * a.W + p.x1) * 4), y * w * 4);
  }
  return makeAtlas(a.name, w, h, out, [rectPiece(0, 0, w, h, w, h)]);
}

const MAX_PIECES = 64;
export function splitImage(
  img: HTMLImageElement,
  opt: Pick<ForgeParams, 'forceKey' | 'tolerance' | 'softness' | 'split' | 'merge' | 'minSize'> & Partial<Pick<ForgeParams, 'texPOT' | 'mode' | 'style'>>
) {
  const maxDim = 4096;
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) throw new Error('Image has no size');
  const sc = Math.min(1, maxDim / Math.max(iw, ih));
  const W = Math.max(1, Math.round(iw * sc));
  const H = Math.max(1, Math.round(ih * sc));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(img, 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H).data;
  const N = W * H;

  let translucent = 0;
  for (let i = 3; i < d.length; i += 16) if (d[i] < 250) translucent++;
  const hasAlpha = translucent > (N / 4) * 0.01;
  if (!hasAlpha || opt.forceKey) {
    const s = Math.max(2, Math.round(Math.min(W, H) * 0.02));
    let r = 0;
    let g = 0;
    let b = 0;
    let k = 0;
    for (const [cx, cy] of [
      [0, 0],
      [W - s, 0],
      [0, H - s],
      [W - s, H - s],
    ]) {
      for (let yy = Math.max(0, cy); yy < Math.min(H, cy + s); yy++) {
        for (let xx = Math.max(0, cx); xx < Math.min(W, cx + s); xx++) {
          const o = (yy * W + xx) * 4;
          r += d[o];
          g += d[o + 1];
          b += d[o + 2];
          k++;
        }
      }
    }
    r /= k;
    g /= k;
    b /= k;
    const t0 = opt.tolerance;
    const t1 = opt.tolerance + opt.softness;
    for (let i = 0; i < N; i++) {
      const o = i * 4;
      const dr = d[o] - r;
      const dg = d[o + 1] - g;
      const db = d[o + 2] - b;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db) / 441.7;
      const a = clamp((dist - t0) / Math.max(1e-4, t1 - t0), 0, 1);
      d[o + 3] = Math.min(d[o + 3], Math.round(a * a * (3 - 2 * a) * 255));
    }
  }
  if (!opt.split) {
    bleed(d, W, H);
    return { W, H, data: d, pieces: [rectPiece(0, 0, W, H, W, H)], hasAlpha };
  }

  const ms = Math.min(1, 600 / Math.max(W, H));
  const mw = Math.max(1, Math.ceil(W * ms));
  const mh = Math.max(1, Math.ceil(H * ms));
  const cellOf = new Int32Array(W);
  for (let xx = 0; xx < W; xx++) cellOf[xx] = Math.min(mw - 1, Math.floor(xx * ms));
  const mask = new Uint8Array(mw * mh);
  for (let yy = 0; yy < H; yy++) {
    const row = Math.min(mh - 1, Math.floor(yy * ms)) * mw;
    for (let xx = 0; xx < W; xx++) {
      const a = d[(yy * W + xx) * 4 + 3];
      const m = row + cellOf[xx];
      if (a > mask[m]) mask[m] = a;
    }
  }
  const solid = new Uint8Array(mw * mh);
  for (let i = 0; i < mw * mh; i++) solid[i] = mask[i] > 40 ? 1 : 0;
  const R = Math.max(0, Math.round(opt.merge * ms));
  const { lab, comps } = labelPieces(solid, mw, mh, R);
  let maxA = 1;
  for (const cp of comps) if (cp.area > maxA) maxA = cp.area;
  let keep = comps.filter((cp) => cp.area > 0 && cp.area >= (maxA * opt.minSize) / 100);
  if (keep.length > MAX_PIECES) {
    keep.sort((a, b) => b.area - a.area);
    keep = keep.slice(0, MAX_PIECES);
  }
  if (!keep.length) {
    bleed(d, W, H);
    return { W, H, data: d, pieces: [rectPiece(0, 0, W, H, W, H)], hasAlpha };
  }
  const pad = 2;
  const rects = keep.map((cp) => ({
    id: cp.id,
    x0: clamp(Math.floor(cp.x0 / ms) - pad, 0, W),
    y0: clamp(Math.floor(cp.y0 / ms) - pad, 0, H),
    x1: clamp(Math.ceil((cp.x1 + 1) / ms) + pad, 0, W),
    y1: clamp(Math.ceil((cp.y1 + 1) / ms) + pad, 0, H),
  }));
  let rowH = 1;
  for (const r of rects) rowH = Math.max(rowH, (r.y1 - r.y0) * 0.5);
  rects.sort((a, b) => (Math.abs(a.y0 - b.y0) < rowH ? a.x0 - b.x0 : a.y0 - b.y0));

  const gap = 8;
  let area = 0;
  let maxW = 0;
  for (const r of rects) {
    area += (r.x1 - r.x0 + gap) * (r.y1 - r.y0 + gap);
    maxW = Math.max(maxW, r.x1 - r.x0 + gap * 2);
  }
  const width = Math.max(maxW, Math.ceil(Math.sqrt(area * 1.2)));
  const order = rects.map((_, i) => i).sort((a, b) => rects[b].y1 - rects[b].y0 - (rects[a].y1 - rects[a].y0));
  function pack(AW: number) {
    let cx = gap, cy = gap, shelf = 0;
    const place: [number, number][] = [];
    for (const i of order) {
      const r = rects[i];
      const w = r.x1 - r.x0;
      const h = r.y1 - r.y0;
      if (cx + w + gap > AW) {
        cx = gap;
        cy += shelf + gap;
        shelf = 0;
      }
      place[i] = [cx, cy];
      cx += w + gap;
      shelf = Math.max(shelf, h);
    }
    return { AW, AH: cy + shelf + gap, place };
  }
  let layout = pack(width);
  if (opt.texPOT && opt.mode === 'grass' && opt.style === 'cards') {
    // Pack at native resolution. Prefer the least padding, then the
    // shortest long edge so Max resolution doesn't shrink a narrow strip.
    let best = Infinity;
    for (let w = 2 ** Math.ceil(Math.log2(maxW)); w <= maxDim; w *= 2) {
      const candidate = pack(w);
      const h = 2 ** Math.ceil(Math.log2(candidate.AH));
      if (h > maxDim) continue;
      const score = w*h + Math.max(w,h)/maxDim;
      if (score < best) {
        best = score;
        layout = { ...candidate, AH: h };
      }
    }
  }
  const { AW, AH, place } = layout;
  const out = new Uint8ClampedArray(AW * AH * 4);
  const pieces = rects.map((r, i) => {
    const [px, py] = place[i];
    const w = r.x1 - r.x0;
    const h = r.y1 - r.y0;
    for (let y = 0; y < h; y++) {
      const sy = r.y0 + y;
      const mrow = Math.min(mh - 1, Math.floor(sy * ms)) * mw;
      for (let xx = 0; xx < w; xx++) {
        const sx = r.x0 + xx;
        const l = lab[mrow + cellOf[sx]];
        if (l >= 0 && l !== r.id) continue;
        const so = (sy * W + sx) * 4;
        const o = ((py + y) * AW + px + xx) * 4;
        out[o] = d[so];
        out[o + 1] = d[so + 1];
        out[o + 2] = d[so + 2];
        out[o + 3] = d[so + 3];
      }
    }
    return rectPiece(px, py, px + w, py + h, AW, AH);
  });
  bleed(out, AW, AH);
  return { W: AW, H: AH, data: out, pieces, hasAlpha };
}

/* ------------------------------------------------- PNG / GLB / ZIP */

function texTarget(W: number, H: number, lod: number): [number, number] {
  let s = Math.min(1, P.texMax / Math.max(W, H));
  if (P.texLodScale) s /= 2 ** lod;
  let w = Math.max(16, Math.round(W * s));
  let h = Math.max(16, Math.round(H * s));
  if (P.texPOT) {
    const pw = (v: number) => {
      const q = 2 ** Math.round(Math.log2(v));
      return Math.min(P.texMax, Math.max(16, q));
    };
    w = pw(w);
    h = pw(h);
  }
  return [w, h];
}

export function grassAtlasSize() {
  if (P.mode !== 'grass' || P.style !== 'cards' || activeKit()) return '';
  const atlas = state.atlas.grass;
  if (!atlas) return '';
  const size = (lod: number) => texTarget(atlas.W, atlas.H, lod).join(' × ');
  const count = P.texLodScale ? clamp(P.lodCount, 1, 3) : 1;
  return Array.from({ length: count }, (_, lod) => count === 1 ? size(lod) : `LOD${lod} ${size(lod)}`).join(' · ');
}

/* ---- texture filtering + low-res preview ---- */
const MAP_KEYS = ['map', 'normalMap', 'roughnessMap', 'aoMap', 'alphaMap', 'emissiveMap', 'metalnessMap', 'bumpMap'] as const;
const nearestOn = () => P.texFilter === 'nearest';

/** Sets mag/min filters for the asset's Texture filtering setting (mipmapped textures keep mipmaps). */
export function setTexFilter(t: THREE.Texture | null | undefined, nearest = nearestOn()) {
  if (!t) return;
  const mag = nearest ? THREE.NearestFilter : THREE.LinearFilter;
  const min = t.generateMipmaps === false && !(t as any).mipmaps?.length
    ? (nearest ? THREE.NearestFilter : THREE.LinearFilter)
    : nearest ? THREE.NearestMipmapNearestFilter : THREE.LinearMipmapLinearFilter;
  if (t.magFilter !== mag || t.minFilter !== min) {
    t.magFilter = mag;
    t.minFilter = min;
    t.needsUpdate = true;
  }
}

/** The full-size texture behind each export-size preview copy. */
const lowResSource = new WeakMap<THREE.Texture, THREE.Texture>();
const lowResCache = new WeakMap<THREE.Texture, { key: string; tex: THREE.Texture }>();
/** A copy of `src` scaled to the export size of the previewed LOD (the source itself when no scaling is needed). */
function lowResOf(src: THREE.Texture): THREE.Texture {
  const img: any = src.image;
  const W = img && (img.width || img.videoWidth);
  const H = img && (img.height || img.videoHeight);
  if (!W || !H) return src;
  const [w, h] = texTarget(W, H, P.previewLod | 0);
  if (w >= W && h >= H) return src;
  const key = `${w}x${h}|${src.version}|${P.texAlphaBinary ? P.alphaCut : ''}`;
  const hit = lowResCache.get(src);
  if (hit && hit.key === key) return hit.tex;
  let t: THREE.Texture;
  if ((src as any).isDataTexture && img.data) {
    t = new THREE.DataTexture(resizeRGBA(img.data, W, H, w, h) as Uint8Array<ArrayBuffer>, w, h, THREE.RGBAFormat);
  } else {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext('2d')!;
    x.imageSmoothingQuality = 'high';
    try {
      x.drawImage(img, 0, 0, w, h);
    } catch {
      return src;
    }
    if (P.texAlphaBinary) {
      try {
        const id = x.getImageData(0, 0, w, h);
        const d = id.data;
        let hasAlpha = false;
        for (let i = 3; i < d.length; i += 4) {
          if (d[i] < 250) {
            hasAlpha = true;
            break;
          }
        }
        if (hasAlpha) {
          const cut = P.alphaCut * 255;
          for (let i = 3; i < d.length; i += 4) d[i] = d[i] >= cut ? 255 : 0;
          x.putImageData(id, 0, 0);
        }
      } catch {
        // tainted canvas — leave untouched
      }
    }
    t = new THREE.CanvasTexture(c);
  }
  t.flipY = src.flipY;
  t.colorSpace = src.colorSpace;
  t.wrapS = src.wrapS;
  t.wrapT = src.wrapT;
  t.repeat.copy(src.repeat);
  t.offset.copy(src.offset);
  t.channel = src.channel;
  t.anisotropy = src.anisotropy;
  t.generateMipmaps = src.generateMipmaps || !!(src as any).mipmaps?.length;
  t.userData.lowResOf = src.uuid;
  lowResSource.set(t, src);
  t.needsUpdate = true;
  if (hit) hit.tex.dispose();
  lowResCache.set(src, { key, tex: t });
  return t;
}

/** Applies Texture filtering, and when "Preview export resolution" is on, swaps maps for export-sized copies. */
function applyTexLook(preview: boolean) {
  const nearest = nearestOn();
  for (const m of [...Object.values(mats), ...[...plantKits.values()].flatMap((k) => k.skins.map((s) => s.material))] as any[]) {
    if (!m) continue;
    let dirty = false;
    for (const k of MAP_KEYS) {
      let t: THREE.Texture | null = m[k];
      if (!t) continue;
      setTexFilter(t, nearest);
      if (preview && P.texPreview) {
        const lo = lowResOf(t);
        if (lo !== t) {
          setTexFilter(lo, nearest);
          m[k] = lo;
          dirty = true;
        }
      }
    }
    if (dirty) m.needsUpdate = true;
  }
}

function resizeRGBA(src: Uint8Array, W: number, H: number, w: number, h: number) {
  if (w === W && h === H) return src;
  const out = new Uint8Array(w * h * 4);
  const sx = W / w;
  const sy = H / h;
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor(y * sy);
    const y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(x * sx);
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx));
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let n = 0;
      for (let yy = y0; yy < y1 && yy < H; yy++) {
        for (let xx = x0; xx < x1 && xx < W; xx++) {
          const o = (yy * W + xx) * 4;
          r += src[o];
          g += src[o + 1];
          b += src[o + 2];
          a += src[o + 3];
          n++;
        }
      }
      const o = (y * w + x) * 4;
      out[o] = r / n;
      out[o + 1] = g / n;
      out[o + 2] = b / n;
      out[o + 3] = a / n;
    }
  }
  return out;
}

export const texReport: string[] = [];

const CARD_MATERIALS = new Set(['LeafCard', 'SnowCard', 'GrassCard']);
/** Card textures of the GLB being exported, by the id the exporter put in the material's extras. */
const cardSources = new Map<number, THREE.Texture>();
let cardSourceSeq = 0;

export async function patchGLB(buf: ArrayBuffer, lod = 0) {
  const dv = new DataView(buf);
  const jl = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl)));
  const binLen = dv.getUint32(20 + jl, true);
  const bin = new Uint8Array(buf, 28 + jl, binLen);
  const repl = new Map<number, { bytes: Uint8Array<ArrayBuffer>; mime: string }>();
  for (const m of json.materials || []) {
    // Importers may use the material name to match slots between LODs.
    const kitMaterial = m.name === KIT_MAT;
    if (kitMaterial && m.extras?.kitSlot) {
      m.name += '_' + m.extras.kitSlot;
      delete m.extras.kitSlot;
      if (!Object.keys(m.extras).length) delete m.extras;
    }
    const own = m.extras?.jforgeCard;
    const ownImg = own ? (cardSources.get(own)?.image as { data?: Uint8Array; width: number; height: number }) : null;
    if (own) {
      cardSources.delete(own);
      delete m.extras.jforgeCard;
      if (!Object.keys(m.extras).length) delete m.extras;
    }
    const snow = m.name === 'SnowCard';
    const key = m.name === 'GrassCard' ? 'grass' : m.name === 'LeafCard' || snow ? 'leaf' : null;
    const ti =
      m.pbrMetallicRoughness && m.pbrMetallicRoughness.baseColorTexture && m.pbrMetallicRoughness.baseColorTexture.index;
    if (ti == null) continue;
    const src = json.textures[ti].source;
    if (repl.has(src)) continue;
    if (key) {
      const a = state.atlas[key];
      json.samplers[json.textures[ti].sampler] = nearestOn()
        ? { magFilter: 9728, minFilter: 9984, wrapS: 33071, wrapT: 33071 }
        : { magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 };
      // A node material's own texture already has its season and snow in it
      const srcPx = ownImg?.data || a.flipped;
      const W = ownImg?.data ? ownImg.width : a.W;
      const H = ownImg?.data ? ownImg.height : a.H;
      const [w, h] = texTarget(W, H, lod);
      let px = resizeRGBA(srcPx, W, H, w, h);
      // Snow on cards: custom snow texture when set, otherwise white, with the leaf alpha
      if (snow && !ownImg?.data) {
        if (state.snowTex) {
          const st = snowAtlasTex(a);
          px = resizeRGBA(st.image.data as Uint8Array, a.W, a.H, w, h);
        } else {
          if (px === a.flipped) px = px.slice();
          for (let i = 0; i < px.length; i += 4) px[i] = px[i + 1] = px[i + 2] = 255;
        }
      }
      if (m.name === 'LeafCard' && seasonOn() && !ownImg?.data) px = seasonPixels(px);
      if (P.texAlphaBinary) {
        if (px === srcPx) px = px.slice();
        const cut = P.alphaCut * 255;
        for (let i = 3; i < px.length; i += 4) px[i] = px[i] >= cut ? 255 : 0;
      }
      const bytes = (await encodePNG(w, h, px)) as Uint8Array<ArrayBuffer>;
      repl.set(src, { bytes, mime: 'image/png' });
      texReport.push(`${m.name} ${w}×${h} PNG ${(bytes.length / 1024).toFixed(0)} KB`);
    } else {
      const im = json.images[src];
      if (im.bufferView == null) continue;
      if (nearestOn()) {
        const si = json.textures[ti].sampler;
        const smp = json.samplers?.[si] || {};
        json.samplers[si] = { ...smp, magFilter: 9728, minFilter: 9984 };
      }
      const bv = json.bufferViews[im.bufferView];
      const raw = bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
      const bmp = await createImageBitmap(new Blob([raw], { type: im.mimeType || 'image/png' }));
      const [w, h] = texTarget(bmp.width, bmp.height, lod);
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const x = c.getContext('2d')!;
      x.imageSmoothingQuality = 'high';
      x.drawImage(bmp, 0, 0, w, h);
      if (P.texAlphaBinary && m.alphaMode === 'MASK') {
        const id = x.getImageData(0, 0, w, h);
        const cut = (m.alphaCutoff ?? 0.5) * 255;
        for (let i = 3; i < id.data.length; i += 4) id.data[i] = id.data[i] >= cut ? 255 : 0;
        x.putImageData(id, 0, 0);
      }
      // A kit atlas is a small colour palette: JPEG would bleed its colour blocks into each other
      const jpg = P.texOpaqueFmt === 'jpeg' && (!m.alphaMode || m.alphaMode === 'OPAQUE') && !kitMaterial;
      const blob = await new Promise<Blob>((r) => c.toBlob((bl) => r(bl!), jpg ? 'image/jpeg' : 'image/png', P.texJpegQ));
      const bytes = new Uint8Array(await blob.arrayBuffer());
      repl.set(src, { bytes, mime: jpg ? 'image/jpeg' : 'image/png' });
      texReport.push(`${m.name} ${w}×${h} ${jpg ? 'JPEG' : 'PNG'} ${(bytes.length / 1024).toFixed(0)} KB`);
    }
  }
  if (!repl.size) return buf;
  const parts: Uint8Array[] = [];
  let off = 0;
  (json.bufferViews || []).forEach((bv: any, i: number) => {
    let bytes: Uint8Array = bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
    const ii = (json.images || []).findIndex((im: any) => im.bufferView === i);
    if (ii >= 0 && repl.has(ii)) {
      const r = repl.get(ii)!;
      bytes = r.bytes;
      json.images[ii].mimeType = r.mime;
    }
    const p = (4 - (off % 4)) % 4;
    if (p) {
      parts.push(new Uint8Array(p));
      off += p;
    }
    bv.byteOffset = off;
    bv.byteLength = bytes.length;
    parts.push(bytes);
    off += bytes.length;
  });
  const tail = (4 - (off % 4)) % 4;
  if (tail) {
    parts.push(new Uint8Array(tail));
    off += tail;
  }
  json.buffers[0].byteLength = off;
  const js = new TextEncoder().encode(JSON.stringify(json));
  const jsb = new Uint8Array(js.length + ((4 - (js.length % 4)) % 4)).fill(0x20);
  jsb.set(js);
  const total = 12 + 8 + jsb.length + 8 + off;
  const out = new Uint8Array(total);
  const o = new DataView(out.buffer);
  o.setUint32(0, 0x46546c67, true);
  o.setUint32(4, 2, true);
  o.setUint32(8, total, true);
  o.setUint32(12, jsb.length, true);
  o.setUint32(16, 0x4e4f534a, true);
  out.set(jsb, 20);
  let p = 20 + jsb.length;
  o.setUint32(p, off, true);
  o.setUint32(p + 4, 0x004e4942, true);
  p += 8;
  for (const part of parts) {
    out.set(part, p);
    p += part.length;
  }
  return out.buffer;
}

/* --------------------------------------------------------- parameters & state */
export const P: ForgeParams = JSON.parse(JSON.stringify(P0));

export const state: {
  atlas: { grass: Atlas; leaf: Atlas };
  base: { grass: Atlas; leaf: Atlas };
  bark: THREE.Texture | null;
  barkNormalTex: THREE.Texture | null;
  barkRoughnessTex: THREE.Texture | null;
  barkAoTex: THREE.Texture | null;
  barkCustom: boolean;
  barkBuilt: string | null;
  rockTex?: THREE.Texture;
  rockNormalTex: THREE.Texture | null;
  rockRoughnessTex: THREE.Texture | null;
  rockAoTex: THREE.Texture | null;
  solidLeafTex: THREE.Texture | null;
  leafNormalTex: THREE.Texture | null;
  leafRoughnessTex: THREE.Texture | null;
  leafAoTex: THREE.Texture | null;
  solidGrassTex: THREE.Texture | null;
  solidGrassBuilt: string | null;
  grassCustom: boolean;
  grassNormalTex: THREE.Texture | null;
  grassRoughnessTex: THREE.Texture | null;
  grassAoTex: THREE.Texture | null;
  coreTex: THREE.Texture | null;
  coreNormalTex: THREE.Texture | null;
  coreRoughnessTex: THREE.Texture | null;
  coreAoTex: THREE.Texture | null;
  snowTex: THREE.Texture | null;
  snowNormalTex: THREE.Texture | null;
  snowRoughnessTex: THREE.Texture | null;
  snowAoTex: THREE.Texture | null;
  fruitTex: THREE.Texture | null;
  fruitNormalTex: THREE.Texture | null;
  fruitRoughnessTex: THREE.Texture | null;
  fruitAoTex: THREE.Texture | null;
  mossTex: THREE.Texture | null;
  mossNormalTex: THREE.Texture | null;
  mossRoughnessTex: THREE.Texture | null;
  mossAoTex: THREE.Texture | null;
  skirtTex: THREE.Texture | null;
  skirtBuilt: string | null;
  /** Custom leaf model (cShape 'mesh') */
  leafMesh: LeafMesh | null;
} = (() => {
  const g = makeGrassAtlas();
  const l = makeLeafAtlas(P.tLeafSheet);
  return {
    atlas: { grass: g, leaf: l },
    base: { grass: g, leaf: l },
    bark: null,
    barkNormalTex: null,
    barkRoughnessTex: null,
    barkAoTex: null,
    barkCustom: false,
    barkBuilt: null,
    rockNormalTex: null,
    rockRoughnessTex: null,
    rockAoTex: null,
    solidLeafTex: null,
    leafNormalTex: null,
    leafRoughnessTex: null,
    leafAoTex: null,
    solidGrassTex: null,
    solidGrassBuilt: null,
    grassCustom: false,
    grassNormalTex: null,
    grassRoughnessTex: null,
    grassAoTex: null,
    coreTex: null,
    coreNormalTex: null,
    coreRoughnessTex: null,
    coreAoTex: null,
    snowTex: null,
    snowNormalTex: null,
    snowRoughnessTex: null,
    snowAoTex: null,
    fruitTex: null,
    fruitNormalTex: null,
    fruitRoughnessTex: null,
    fruitAoTex: null,
    mossTex: null,
    mossNormalTex: null,
    mossRoughnessTex: null,
    mossAoTex: null,
    skirtTex: null,
    skirtBuilt: null,
    leafMesh: null,
  };
})();

export const atlasKey = (): 'grass' | 'leaf' => (P.mode === 'grass' ? 'grass' : 'leaf');
export const curAtlas = (): Atlas => state.atlas[atlasKey()];

export const mats = {
  grass: new THREE.MeshStandardMaterial({ name: 'GrassCard', vertexColors: true, roughness: 0.85, metalness: 0 }),
  leaf: new THREE.MeshStandardMaterial({ name: 'LeafCard', vertexColors: true, roughness: 0.8, metalness: 0 }),
  bark: new THREE.MeshStandardMaterial({ name: 'Bark', roughness: 0.95, metalness: 0 }),
  solid: new THREE.MeshStandardMaterial({ name: 'Foliage', vertexColors: true, roughness: 0.85, metalness: 0 }),
  solidTex: new THREE.MeshStandardMaterial({ name: 'SolidFoliage', vertexColors: true, roughness: 0.88, metalness: 0, side: THREE.DoubleSide }),
  solidGrass: new THREE.MeshStandardMaterial({ name: 'SolidGrass', vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide }),
  core: new THREE.MeshStandardMaterial({ name: 'CanopyCore', vertexColors: true, roughness: 0.9, metalness: 0 }),
  palmTrunk: new THREE.MeshStandardMaterial({ name: 'Trunk', vertexColors: true, roughness: 0.9, metalness: 0 }),
  trunk: new THREE.MeshStandardMaterial({ name: 'Trunk', roughness: 0.9, metalness: 0 }),
  rock: new THREE.MeshStandardMaterial({ name: 'Rock', vertexColors: true, roughness: 0.92, metalness: 0 }),
  moss: new THREE.MeshStandardMaterial({ name: 'RockMoss', vertexColors: true, roughness: 0.92, metalness: 0 }),
  snow: new THREE.MeshStandardMaterial({ name: 'Snow', color: '#f4f8ff', roughness: 0.85, metalness: 0 }),
  snowCard: new THREE.MeshStandardMaterial({ name: 'SnowCard', color: '#f4f8ff', roughness: 0.85, metalness: 0, side: THREE.DoubleSide }),
  fruit: new THREE.MeshStandardMaterial({ name: 'Fruit', vertexColors: true, roughness: 0.55, metalness: 0, side: THREE.DoubleSide }),
};

export function syncMaterials(preview = true) {
  let changed = false;
  const la = state.base.leaf;
  if (la.builtin && la.builtin !== P.tLeafSheet) {
    setLeafBase(makeLeafAtlas(P.tLeafSheet));
    changed = true;
  }
  const procSnow = state.snowTex ? 0 : clamp(P.tSnow, 0, 1);
  const barkKey = `${P.tBarkStyle}|${Math.round(procSnow * 10)}|${P.tSnowColor}`;
  if (!state.barkCustom && state.barkBuilt !== barkKey) {
    if (state.bark) state.bark.dispose();
    state.bark = makeBarkTex(P.tBarkStyle, procSnow, P.tSnowColor);
    state.barkBuilt = barkKey;
  }
  if (P.tSolidTex && (P.mode === 'tree' || P.mode === 'bush')) {
    const sm = mats.solidTex;
    if (state.solidLeafTex) {
      sm.map = state.solidLeafTex;
      sm.normalMap = state.leafNormalTex;
      sm.roughnessMap = state.leafRoughnessTex;
      sm.aoMap = state.leafAoTex;
      sm.roughness = state.leafRoughnessTex ? 1 : 0.88;
    } else {
      const weeping = P.tTwigDroop >= 0.35 && P.tLeafSheet === 'small';
      const skirtKey = `${P.tLeafSheet}|${weeping ? 1 : 0}|${P.tLeafColor}|${P.tLeafColor2}|${Math.round(procSnow * 20)}|${P.tSnowColor}|${P.tSeason}`;
      if (!state.skirtTex || state.skirtBuilt !== skirtKey) {
        if (state.skirtTex) state.skirtTex.dispose();
        state.skirtTex = makeSkirtTex(
          P.tLeafColor,
          P.tLeafColor2,
          procSnow,
          P.tSnowColor,
          P.tSeason,
          P.tLeafSheet,
          weeping
        );
        state.skirtBuilt = skirtKey;
      }
      sm.map = state.skirtTex;
      sm.normalMap = null;
      sm.roughnessMap = null;
      sm.aoMap = null;
      sm.roughness = 0.88;
    }
    sm.color.set(P.tint);
    sm.alphaTest = P.alphaCut;
    sm.alphaToCoverage = !!P.alphaCov && !P.texAlphaBinary;
    sm.needsUpdate = true;
  }
  if (P.tSolidTex && P.mode === 'grass') {
    const gm = mats.solidGrass;
    if (state.grassCustom && state.solidGrassTex) {
      gm.map = state.solidGrassTex;
      gm.normalMap = state.grassNormalTex;
      gm.roughnessMap = state.grassRoughnessTex;
      gm.aoMap = state.grassAoTex;
      gm.roughness = state.grassRoughnessTex ? 1 : 0.85;
      gm.alphaTest = P.alphaCut;
      gm.alphaToCoverage = !!P.alphaCov && !P.texAlphaBinary;
    } else {
      const grassKey = `${P.gColor}|${P.gColor2}`;
      if (!state.solidGrassTex || state.solidGrassBuilt !== grassKey) {
        if (state.solidGrassTex) state.solidGrassTex.dispose();
        state.solidGrassTex = makeSolidGrassTex(P.gColor, P.gColor2);
        state.solidGrassBuilt = grassKey;
      }
      gm.map = state.solidGrassTex;
      gm.normalMap = null;
      gm.roughnessMap = null;
      gm.aoMap = null;
      gm.roughness = 0.85;
      gm.alphaTest = 0;
      gm.alphaToCoverage = false;
    }
    gm.needsUpdate = true;
  }
  for (const k of ['grass', 'leaf'] as const) {
    const m = mats[k];
    applyFoliageMips(state.atlas[k], P.alphaCut);
    m.map = k === 'leaf' && seasonOn() ? seasonAtlasTex(state.atlas.leaf) : state.atlas[k].tex;
    const nMap = k === 'leaf' ? state.leafNormalTex : state.grassNormalTex;
    const rMap = k === 'leaf' ? state.leafRoughnessTex : state.grassRoughnessTex;
    const aMap = k === 'leaf' ? state.leafAoTex : state.grassAoTex;
    m.normalMap = nMap;
    m.roughnessMap = rMap;
    m.aoMap = aMap;
    m.roughness = rMap ? 1 : k === 'grass' ? 0.85 : 0.8;
    m.alphaTest = P.alphaCut;
    m.alphaToCoverage = !!P.alphaCov;
    m.side = P.backfaces ? THREE.FrontSide : THREE.DoubleSide;
    m.needsUpdate = true;
  }
  mats.bark.map = state.bark;
  const coreMap = P.cCoreTex === 'flat' ? null : state.coreTex || autoCoreTex(curAtlas());
  const coreR = state.coreRoughnessTex ? 1 : 0.9;
  const coreCut = P.cCoreCut ? P.alphaCut : 0;
  if (
    mats.core.map !== coreMap ||
    mats.core.normalMap !== state.coreNormalTex ||
    mats.core.roughnessMap !== state.coreRoughnessTex ||
    mats.core.aoMap !== state.coreAoTex ||
    mats.core.roughness !== coreR ||
    mats.core.alphaTest !== coreCut
  ) {
    mats.core.map = coreMap;
    mats.core.normalMap = state.coreNormalTex;
    mats.core.roughnessMap = state.coreRoughnessTex;
    mats.core.aoMap = state.coreAoTex;
    mats.core.roughness = coreR;
    mats.core.alphaTest = coreCut;
    mats.core.alphaToCoverage = !!P.alphaCov && P.cCoreCut;
    mats.core.needsUpdate = true;
  }
  mats.bark.normalMap = state.barkNormalTex;
  mats.bark.roughnessMap = state.barkRoughnessTex;
  mats.bark.aoMap = state.barkAoTex;
  mats.bark.roughness = state.barkRoughnessTex ? 1 : 0.95;
  mats.bark.color.set(P.tBarkTint);

  mats.snow.map = state.snowTex;
  mats.snow.normalMap = state.snowNormalTex;
  mats.snow.roughnessMap = state.snowRoughnessTex;
  mats.snow.aoMap = state.snowAoTex;
  mats.snow.roughness = state.snowRoughnessTex ? 1 : 0.85;
  mats.snow.color.set(P.tSnowColor);
  mats.snow.needsUpdate = true;

  mats.snowCard.color.set(P.tSnowColor);
  syncSnowCard();
  mats.bark.needsUpdate = true;

  mats.fruit.map = state.fruitTex;
  mats.fruit.normalMap = state.fruitNormalTex;
  mats.fruit.roughnessMap = state.fruitRoughnessTex;
  mats.fruit.aoMap = state.fruitAoTex;
  mats.fruit.roughness = state.fruitRoughnessTex ? 1 : 0.55;
  mats.fruit.alphaTest = state.fruitTex ? P.alphaCut : 0;
  mats.fruit.alphaToCoverage = !!P.alphaCov && !!state.fruitTex && !P.texAlphaBinary;
  mats.fruit.needsUpdate = true;

  const trunkMapsChanged =
    mats.trunk.normalMap !== state.barkNormalTex ||
    mats.trunk.roughnessMap !== state.barkRoughnessTex ||
    mats.trunk.aoMap !== state.barkAoTex;
  mats.trunk.normalMap = state.barkNormalTex;
  mats.trunk.roughnessMap = state.barkRoughnessTex;
  mats.trunk.aoMap = state.barkAoTex;
  mats.trunk.roughness = state.barkRoughnessTex ? 1 : 0.95;
  mats.trunk.color.set(P.tTrunkColor);
  if (trunkMapsChanged) mats.trunk.needsUpdate = true;

  if (!state.rockTex) state.rockTex = makeRockTex();
  mats.rock.map = P.rUseTex ? state.rockTex : null;
  mats.rock.normalMap = P.rUseTex ? state.rockNormalTex : null;
  mats.rock.roughnessMap = P.rUseTex ? state.rockRoughnessTex : null;
  mats.rock.aoMap = P.rUseTex ? state.rockAoTex : null;
  mats.rock.roughness = P.rUseTex && state.rockRoughnessTex ? 1 : 0.92;
  mats.rock.flatShading = rockStyle() === 'lowpoly';
  mats.rock.needsUpdate = true;

  mats.moss.map = state.mossTex;
  mats.moss.normalMap = state.mossNormalTex;
  mats.moss.roughnessMap = state.mossRoughnessTex;
  mats.moss.aoMap = state.mossAoTex;
  mats.moss.roughness = state.mossRoughnessTex ? 1 : 0.92;
  mats.moss.flatShading = rockStyle() === 'lowpoly';
  mats.moss.needsUpdate = true;

  // Plant kit atlases start from their own image again, so an export-size preview copy never sticks
  for (const k of plantKits.values()) {
    for (const skin of k.skins) {
      if (skin.material.map !== skin.atlas) {
        skin.material.map = skin.atlas;
        skin.material.needsUpdate = true;
      }
    }
  }

  applyTexLook(preview);
  if (changed && !swapLock) notify();
}

/* ------------------------------------------------- clump card composer */
export const clumpLayoutOf = () => {
  const l = P.clumpLayout;
  if (l && l !== 'auto' && CLUMP_LAYOUTS[l]) return l;
  return P.mode === 'grass' ? 'tuft' : P.mode === 'bush' ? 'cluster' : 'twig';
};

export function applyClumpPreset(name: string) {
  const pr = CLUMP_PRESETS[name];
  if (!pr) return;
  const keep = {
    clumpOn: P.clumpOn,
    clumpSeed: P.clumpSeed,
    clumpRes: P.clumpRes,
    clumpPad: P.clumpPad,
    clumpMix: P.clumpMix,
  };
  for (const k of CLUMP_KEYS) (P as any)[k] = (P0 as any)[k];
  Object.assign(P, keep);
  for (const [k, v] of Object.entries(pr)) if (k[0] !== '_') (P as any)[k] = v;
  if (pr._grass && P.mode === 'grass') Object.assign(P, pr._grass);
  notify();
}

function colMat(hue: number, sat: number, val: number) {
  if (!hue && sat === 1 && val === 1) return null;
  const c = Math.cos(hue * DEG);
  const s = Math.sin(hue * DEG);
  const H = [
    0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928,
    0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.140, 0.072 - c * 0.072 - s * 0.283,
    0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072,
  ];
  const lr = 0.213;
  const lg = 0.715;
  const lb = 0.072;
  const S = [
    lr * (1 - sat) + sat, lg * (1 - sat), lb * (1 - sat),
    lr * (1 - sat), lg * (1 - sat) + sat, lb * (1 - sat),
    lr * (1 - sat), lg * (1 - sat), lb * (1 - sat) + sat,
  ];
  const M = new Array<number>(9);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      let t = 0;
      for (let k = 0; k < 3; k++) t += S[i * 3 + k] * H[k * 3 + j];
      M[i * 3 + j] = t * val;
    }
  }
  return M;
}

const mulMat = (A: number[] | null, B: number[] | null) => {
  if (!A) return B;
  if (!B) return A;
  const M = new Array<number>(9);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      let t = 0;
      for (let k = 0; k < 3; k++) t += A[i * 3 + k] * B[k * 3 + j];
      M[i * 3 + j] = t;
    }
  }
  return M;
};

interface ClumpEl {
  pc: Piece;
  L: number;
  w: number;
  ax: number;
  ay: number;
  ang: number;
  depth: number;
  flip: boolean;
  cm: number[] | null;
  dir?: [number, number];
  perp?: [number, number];
}

function layoutClump(v: number, ctx: { rng: RNG; rng2: RNG; pcs: Piece[]; lay: string }) {
  const { rng, rng2, pcs, lay } = ctx;
  const nL0 = Math.max(1, Math.round(P.clumpLeaves));
  const nL = Math.max(1, Math.round(nL0 * (1 + rng2.sym() * P.clumpCountVar)));
  const tw = P.clumpTwigLen;
  const els: ClumpEl[] = [];
  let stem: [number, number, number][] | null = null;
  const cT = P.clumpTint;
  const cMat = colMat(rng2.sym() * cT * 40, 1 + rng2.sym() * cT * 0.4, 1 + rng2.sym() * cT * 0.5);
  const rotJ = P.clumpRotJit;
  const sJit = P.clumpSizeJit;
  const fall = P.clumpSizeFall;
  const flipP = P.clumpFlip;
  const drp = P.clumpDroop;
  const onePc = P.clumpPick === 'single' ? pcs[v % pcs.length] : null;
  let ei = 0;
  const choose = (r: number) => {
    const k = ei++;
    return onePc || (P.clumpPick === 'cycle' ? pcs[(k + v) % pcs.length] : pickPiece(pcs, r));
  };
  const jitterCol = () => {
    const h = rng2.sym() * P.clumpHue;
    const s = 1 + rng2.sym() * P.clumpSat;
    const b = 1 + rng2.sym() * P.clumpVal;
    return mulMat(cMat, colMat(h, s, b));
  };
  const add = (pc: Piece, L: number, ax: number, ay: number, ang: number, depth: number, flip: boolean) => {
    els.push({ pc, L, w: L * pc.aspect * (pc.width ?? 1), ax, ay, ang, depth, flip, cm: jitterCol() });
  };
  let tipX = 0;
  let bow = 0;
  const stemPt = (t: number): [number, number] => [tipX * t + bow * 4 * t * (1 - t), tw * t];
  const stemAng = (t: number) => Math.atan2(bow * 4 * (1 - 2 * t), tw);
  if (lay === 'twig' || lay === 'frond') {
    tipX = rng.sym() * (lay === 'twig' ? 0.08 : 0.05) * tw;
    bow = P.clumpBend * tw * 0.35;
    const N = lay === 'twig' && !P.clumpBend ? 1 : 16;
    stem = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const p = stemPt(t);
      stem.push([p[0], p[1], t]);
    }
  }
  if (lay === 'twig') {
    for (let i = 0; i < nL; i++) {
      const last = i === nL - 1 && nL > 1;
      const t = nL === 1 ? 1 : last ? 1 : lerp(0.12, 0.95, (i + rng.next()) / (nL - 1));
      const side = last ? 0 : (i % 2 ? 1 : -1) * (rng.next() < 0.15 ? -1 : 1);
      let ang = (side * lerp(P.clumpSpread, P.clumpSpread * 0.3, t) + rng.sym() * rotJ) * DEG;
      const pc = choose(rng.next());
      const L = P.clumpLeafSize * rng.jitter(1, sJit) * lerp(1, 1 - fall, t) * (pc.size ?? 1);
      const a = stemPt(t);
      ang += stemAng(t) + (ang >= 0 ? 1 : -1) * drp * t * 60 * DEG;
      add(pc, L, a[0], a[1], ang, rng.next(), rng.next() < flipP);
    }
  } else if (lay === 'tuft') {
    const spread = P.clumpSpread * DEG;
    const bw = P.clumpBaseW * P.clumpLeafSize;
    for (let i = 0; i < nL; i++) {
      const s = nL === 1 ? rng.sym() * 0.3 : lerp(-1, 1, (i + 0.1 + rng.next() * 0.8) / nL);
      const as = Math.abs(s);
      const sg = s < 0 ? -1 : 1;
      const ang = sg * Math.pow(as, P.clumpLean) * spread + rng.sym() * rotJ * DEG + sg * drp * as * 50 * DEG;
      const pc = choose(rng.next());
      const L = P.clumpLeafSize * rng.jitter(1, sJit) * lerp(1, 1 - fall, as) * (pc.size ?? 1);
      add(pc, L, s * bw, 0, ang, rng.next(), rng.next() < flipP);
    }
  } else if (lay === 'cluster') {
    const R = P.clumpRadius;
    const ob = P.clumpOutward;
    const cy = R * 1.0;
    for (let i = 0; i < nL; i++) {
      const r = Math.sqrt(rng.next());
      const a = rng.next() * Math.PI * 2;
      const bx = Math.cos(a) * r * R * P.clumpBlob;
      const by = cy + Math.sin(a) * r * R;
      const ox0 = bx;
      const oy0 = by - cy;
      const ol = Math.hypot(ox0, oy0) || 1;
      const ox = ox0 / ol;
      const oy = oy0 / ol;
      const ra = rng.next() * Math.PI * 2;
      const dx = Math.sin(ra) * (1 - ob) + ox * ob;
      const dy = Math.cos(ra) * (1 - ob) + oy * ob;
      const ang = Math.atan2(dx, dy) + rng.sym() * rotJ * DEG + drp * r * 0.5 * (dx >= 0 ? 1 : -1) * DEG * 60;
      const pc = choose(rng.next());
      const L = P.clumpLeafSize * rng.jitter(1, sJit) * lerp(1, 1 - fall, r) * (pc.size ?? 1);
      add(pc, L, bx - Math.sin(ang) * L * 0.35, by - Math.cos(ang) * L * 0.35, ang, clamp(r * 0.7 + rng.next() * 0.3, 0, 1), rng.next() < flipP);
    }
  } else if (lay === 'frond') {
    const pairs = Math.max(0, Math.floor((nL - 1) / 2));
    const sp = P.clumpSpread * DEG;
    for (let k = 0; k < pairs; k++) {
      const t = lerp(0.1, 0.93, (k + rng.next() * 0.3) / Math.max(1, pairs));
      const sz = lerp(1, 1 - fall, t);
      const tg = stemAng(t);
      const a = stemPt(t);
      for (const sd of [-1, 1]) {
        const ang = tg + sd * (sp * lerp(1, 0.7, t) + drp * t * 35 * DEG) + rng.sym() * rotJ * DEG;
        const pc = choose(rng.next());
        const L = P.clumpLeafSize * rng.jitter(1, sJit) * sz * (pc.size ?? 1);
        add(pc, L, a[0], a[1], ang, rng.next() * 0.5 + (sd > 0 ? 0.5 : 0), rng.next() < flipP);
      }
    }
    const pc = choose(rng.next());
    const a = stemPt(1);
    const L = P.clumpLeafSize * rng.jitter(1, sJit) * (1 - fall) * (pc.size ?? 1);
    add(pc, L, a[0], a[1], stemAng(1) + rng.sym() * rotJ * DEG, rng.next(), rng.next() < flipP);
  } else {
    const rings = Math.max(1, Math.round(P.clumpRings));
    const arc = P.clumpSpread * DEG;
    const full = arc >= Math.PI - 0.02;
    const R0 = P.clumpRadius * 0.3;
    let left = nL;
    for (let j = 0; j < rings; j++) {
      const nj = j === rings - 1 ? left : Math.max(1, Math.round((nL / rings) * (1 + (rings - 1 - j) * 0.15)));
      left -= nj;
      if (nj <= 0) continue;
      const rs = rings === 1 ? 1 : lerp(1, 1 - fall, j / (rings - 1));
      for (let k = 0; k < nj; k++) {
        const fr = (k + 0.5 + rng.sym() * 0.2) / nj;
        const ang = (full ? Math.PI * 2 * fr + ((j % 2) * Math.PI) / nj : lerp(-arc, arc, fr)) + rng.sym() * rotJ * DEG;
        const pc = choose(rng.next());
        const L = P.clumpLeafSize * rng.jitter(1, sJit) * rs * (pc.size ?? 1);
        add(
          pc,
          L,
          Math.sin(ang) * R0 * rs,
          Math.cos(ang) * R0 * rs,
          ang,
          clamp(1 - (j / rings) * 0.7 + rng.next() * 0.3, 0, 1) * 0.999,
          rng.next() < flipP
        );
      }
    }
  }
  return { els, stem, tw, lay, xm: 0, ymax: 0, ymin: 0, aspect: 1 };
}

const cornersOf = (l: ClumpEl) => {
  const dx = Math.sin(l.ang);
  const dy = Math.cos(l.ang);
  const px = Math.cos(l.ang);
  const py = -Math.sin(l.ang);
  l.dir = [dx, dy];
  l.perp = [px, py];
  return [
    [-l.w / 2, 0],
    [l.w / 2, 0],
    [-l.w / 2, l.L],
    [l.w / 2, l.L],
  ].map(([lx, ly]) => [l.ax + px * lx + dx * ly, l.ay + py * lx + dy * ly] as [number, number]);
};

const _S = [0, 0, 0, 0];

export function makeClumpAtlas(src: Atlas): Atlas {
  const T0 = performance.now();
  const rng = new RNG(P.clumpSeed * 977 + 13);
  const rng2 = new RNG(P.clumpSeed * 31337 + 7);
  const on = src.pieces.filter((p) => p.on);
  const pcs = on.length ? on : [src.pieces[0]];
  const lay = clumpLayoutOf();
  const nV = Math.max(1, Math.round(P.clumpVars));
  const gap = Math.max(0, Math.round(P.clumpPad));
  const sd = src.data;
  const SW = src.W;
  const SH = src.H;
  const ctx = { rng, rng2, pcs, lay };
  const sample = (x: number, y: number) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const mx = SW - 1;
    const my = SH - 1;
    const xa = x0 < 0 ? 0 : x0 > mx ? mx : x0;
    const xb = x0 + 1 < 0 ? 0 : x0 + 1 > mx ? mx : x0 + 1;
    const ya = y0 < 0 ? 0 : y0 > my ? my : y0;
    const yb = y0 + 1 < 0 ? 0 : y0 + 1 > my ? my : y0 + 1;
    const o0 = (ya * SW + xa) * 4;
    const o1 = (ya * SW + xb) * 4;
    const o2 = (yb * SW + xa) * 4;
    const o3 = (yb * SW + xb) * 4;
    const a0 = (sd[o0 + 3] / 255) * ((1 - fx) * (1 - fy));
    const a1 = (sd[o1 + 3] / 255) * (fx * (1 - fy));
    const a2 = (sd[o2 + 3] / 255) * ((1 - fx) * fy);
    const a3 = (sd[o3 + 3] / 255) * (fx * fy);
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 0;
    r += sd[o0] * a0; g += sd[o0 + 1] * a0; b += sd[o0 + 2] * a0; a += a0;
    r += sd[o1] * a1; g += sd[o1 + 1] * a1; b += sd[o1 + 2] * a1; a += a1;
    r += sd[o2] * a2; g += sd[o2 + 1] * a2; b += sd[o2 + 2] * a2; a += a2;
    r += sd[o3] * a3; g += sd[o3 + 1] * a3; b += sd[o3 + 2] * a3; a += a3;
    _S[0] = r;
    _S[1] = g;
    _S[2] = b;
    _S[3] = a;
  };

  const specs: ReturnType<typeof layoutClump>[] = [];
  for (let v = 0; v < nV; v++) {
    const L = layoutClump(v, ctx);
    const tw = L.tw;
    let xm = 0.03;
    let ymax = lay === 'twig' || lay === 'frond' ? Math.max(tw, 0.05) : -1e9;
    let ymin = 1e9;
    for (const l of L.els) {
      for (const [x, y] of cornersOf(l)) {
        xm = Math.max(xm, Math.abs(x));
        ymax = Math.max(ymax, y);
        ymin = Math.min(ymin, y);
      }
    }
    if (lay === 'twig' && P.clumpDroop <= 0) ymin = 0;
    else if (lay !== 'cluster' && lay !== 'rosette') ymin = Math.min(0, ymin);
    if (ymax - ymin < 0.05) ymax = ymin + 0.05;
    L.xm = xm;
    L.ymax = ymax;
    L.ymin = ymin;
    L.aspect = (2 * xm) / (ymax - ymin);
    specs.push(L);
  }

  let H = +P.clumpRes;
  const asp = specs.reduce((t, s) => t + s.aspect, 0);
  const budget = 4096 * 4096;
  if (asp * H * H > budget) H = Math.max(128, Math.floor(Math.sqrt(budget / asp)));
  const capped = H < +P.clumpRes ? H : 0;

  const T1 = performance.now();
  const clumps: { W: number; px: Uint8ClampedArray; cov: number }[] = [];
  for (const L of specs) {
    const { xm, ymax, ymin } = L;
    const s = H / (ymax - ymin);
    const W = Math.max(8, Math.ceil(2 * xm * s));
    const acc = new Float32Array(W * H * 4);
    const over = (o: number, r: number, g: number, b: number, a: number) => {
      const k = 1 - a;
      acc[o] = r + acc[o] * k;
      acc[o + 1] = g + acc[o + 1] * k;
      acc[o + 2] = b + acc[o + 2] * k;
      acc[o + 3] = a + acc[o + 3] * k;
    };
    const toPx = (x: number, y: number): [number, number] => [(x + xm) * s, (ymax - y) * s];
    if (P.clumpTwig && L.stem && L.tw > 0) {
      const rad0 = Math.max(1.2, H * 0.008) * P.clumpStemW;
      const hx = parseInt(String(P.clumpTwigColor).replace('#', ''), 16) || 0;
      const cr = (hx >> 16) & 255;
      const cg = (hx >> 8) & 255;
      const cb = hx & 255;
      for (let q = 0; q < L.stem.length - 1; q++) {
        const A = L.stem[q];
        const B = L.stem[q + 1];
        const [ax, ay] = toPx(A[0], A[1]);
        const [bx, by] = toPx(B[0], B[1]);
        const dx = bx - ax;
        const dy = by - ay;
        const ll = dx * dx + dy * dy || 1;
        const rad = rad0;
        const t0 = A[2];
        const t1 = B[2];
        for (let y = Math.max(0, Math.floor(Math.min(ay, by) - rad - 1)); y < Math.min(H, Math.ceil(Math.max(ay, by) + rad + 1)); y++) {
          for (let x = Math.max(0, Math.floor(Math.min(ax, bx) - rad - 1)); x < Math.min(W, Math.ceil(Math.max(ax, bx) + rad + 1)); x++) {
            const t = clamp(((x + 0.5 - ax) * dx + (y + 0.5 - ay) * dy) / ll, 0, 1);
            const ex = ax + dx * t - x - 0.5;
            const ey = ay + dy * t - y - 0.5;
            const tt = lerp(t0, t1, t);
            const rr = rad * lerp(1, 0.45, tt);
            const a = clamp(rr + 0.5 - Math.sqrt(ex * ex + ey * ey), 0, 1);
            if (a > 0) over((y * W + x) * 4, cr * a, cg * a, cb * a, a);
          }
        }
      }
    }
    let els = L.els.slice().sort((a, b) => a.depth - b.depth);
    // back fill: a larger, darker copy of every leaf behind the clump closes the gaps
    const bf = clamp(P.clumpBackFill || 0, 0, 1);
    if (bf > 0) {
      const g = 1 + 0.45 * bf;
      const back = els.map((l) => {
        const cx = l.ax + l.dir![0] * l.L * 0.5;
        const cy = l.ay + l.dir![1] * l.L * 0.5;
        return { ...l, w: l.w * g, L: l.L * g, ax: cx - l.dir![0] * l.L * g * 0.5, ay: cy - l.dir![1] * l.L * g * 0.5, depth: 0, back: 1 - 0.55 * bf };
      });
      els = [...back, ...els];
    }
    const ao = P.clumpAO;
    const radial = lay === 'cluster' || lay === 'rosette';
    const cy0 = lay === 'cluster' ? P.clumpRadius : 0;
    const Rmax = Math.max(1e-3, Math.max(xm, (ymax - ymin) / 2));
    for (const l of els) {
      const pc = l.pc;
      const pw = pc.x1 - pc.x0;
      const ph = pc.y1 - pc.y0;
      const shade = (1 - P.clumpDepth * (1 - l.depth)) * ((l as any).back ?? 1);
      const cm = l.cm;
      let x0 = 1e9;
      let y0 = 1e9;
      let x1 = -1e9;
      let y1 = -1e9;
      for (const [qx, qy] of cornersOf(l)) {
        const [px, py] = toPx(qx, qy);
        x0 = Math.min(x0, px);
        x1 = Math.max(x1, px);
        y0 = Math.min(y0, py);
        y1 = Math.max(y1, py);
      }
      const dx = l.dir![0];
      const dy = l.dir![1];
      const px_ = l.perp![0];
      const py_ = l.perp![1];
      for (let y = Math.max(0, Math.floor(y0)); y < Math.min(H, Math.ceil(y1)); y++) {
        for (let x = Math.max(0, Math.floor(x0)); x < Math.min(W, Math.ceil(x1)); x++) {
          const ux = (x + 0.5) / s - xm - l.ax;
          const uy = ymax - (y + 0.5) / s - l.ay;
          let u = (ux * px_ + uy * py_) / l.w + 0.5;
          const vv = (ux * dx + uy * dy) / l.L;
          if (u < 0 || u > 1 || vv < 0 || vv > 1) continue;
          if (l.flip) u = 1 - u;
          sample(pc.x0 + u * pw - 0.5, pc.y1 - vv * ph - 0.5);
          let r = _S[0];
          let g = _S[1];
          let b = _S[2];
          const a = _S[3];
          if (a <= 0.002) continue;
          let k = shade;
          if (ao > 0) {
            const gx = (x + 0.5) / s - xm;
            const gy = ymax - (y + 0.5) / s;
            const d = radial ? clamp(Math.hypot(gx, gy - cy0) / Rmax, 0, 1) : clamp(((gy - ymin) / (ymax - ymin)) * 1.8, 0, 1);
            k *= 1 - ao * (1 - d * d * (3 - 2 * d)) * 0.75;
          }
          if (cm) {
            const r2 = cm[0] * r + cm[1] * g + cm[2] * b;
            const g2 = cm[3] * r + cm[4] * g + cm[5] * b;
            const b2 = cm[6] * r + cm[7] * g + cm[8] * b;
            r = Math.min(r2, 255 * a);
            g = Math.min(g2, 255 * a);
            b = Math.min(b2, 255 * a);
          }
          over((y * W + x) * 4, r * k, g * k, b * k, a);
        }
      }
    }
    const px8 = new Uint8ClampedArray(W * H * 4);
    let cov = 0;
    for (let i = 0; i < W * H; i++) {
      const a = acc[i * 4 + 3];
      if (a > 1e-4) {
        px8[i * 4] = acc[i * 4] / a;
        px8[i * 4 + 1] = acc[i * 4 + 1] / a;
        px8[i * 4 + 2] = acc[i * 4 + 2] / a;
        px8[i * 4 + 3] = a * 255;
        if (a > 0.5) cov++;
      }
    }
    clumps.push({ W, px: px8, cov: cov / (W * H) });
  }
  const T2 = performance.now();

  const mix = clamp(P.clumpMix / 100, 0, 0.95);
  const singles: { p: Piece; w: number; h: number; wt: number; x?: number; y?: number }[] = [];
  const avgExt = specs.reduce((t, s) => t + s.ymax - s.ymin, 0) / specs.length;
  if (mix > 0) {
    const t0 = pcs.reduce((t, p) => t + Math.max(0, p.weight ?? 1), 0);
    const eq = t0 <= 0;
    const tot = eq ? pcs.length : t0;
    for (const p of pcs) {
      const pw = p.x1 - p.x0;
      const ph = p.y1 - p.y0;
      const sc = Math.min(1, H / Math.max(pw, ph));
      const w = Math.max(2, Math.round(pw * sc));
      const h = Math.max(2, Math.round(ph * sc));
      singles.push({ p, w, h, wt: (eq ? 1 : Math.max(0, p.weight ?? 1)) / tot });
    }
  }

  const place = (items: { w: number; h: number; x?: number; y?: number }[], maxW: number) => {
    let x = gap;
    let y = gap;
    let rowH = 0;
    let right = gap;
    for (const it of items) {
      if (x > gap && x + it.w + gap > maxW) {
        x = gap;
        y += rowH + gap;
        rowH = 0;
      }
      it.x = x;
      it.y = y;
      x += it.w + gap;
      rowH = Math.max(rowH, it.h);
      right = Math.max(right, x);
    }
    return { w: right, h: y + rowH + gap };
  };

  const cItems: { c: { W: number; px: Uint8ClampedArray; cov: number }; w: number; h: number; x?: number; y?: number }[] =
    clumps.map((c) => ({ c, w: c.W, h: H }));
  const totW = cItems.reduce((t, i) => t + i.w + gap, gap);
  const maxW =
    totW > (P.clumpLodBest ? 8192 : 16384)
      ? Math.max(Math.max(...cItems.map((i) => i.w)) + 2 * gap, Math.ceil(Math.sqrt(totW * H) * 1.1))
      : 1e9;
  const pc1 = place(cItems, maxW);
  let AW = pc1.w;
  let AH = pc1.h;
  if (singles.length) {
    const y0 = AH;
    const rowW = Math.max(
      AW,
      Math.min(4096, Math.ceil(Math.sqrt(singles.reduce((t, s) => t + s.w * s.h, 0)) * 1.6) + 2 * gap)
    );
    const ps = place(singles, rowW);
    for (const s of singles) s.y = (s.y || 0) + y0 - gap;
    AW = Math.max(AW, ps.w);
    AH = y0 + ps.h - gap;
  }
  const out = new Uint8ClampedArray(AW * AH * 4);
  const pieces: Piece[] = [];
  for (const it of cItems) {
    const c = it.c;
    for (let y = 0; y < H; y++) out.set(c.px.subarray(y * c.W * 4, (y + 1) * c.W * 4), ((y + (it.y || 0)) * AW + (it.x || 0)) * 4);
    pieces.push(rectPiece(it.x || 0, it.y || 0, (it.x || 0) + c.W, (it.y || 0) + H, AW, AH));
  }
  const maxCov = Math.max(1e-6, ...clumps.map((c) => c.cov));
  pieces.forEach((p, i) => {
    p.q = clumps[i].cov / maxCov;
    p.clump = true;
  });
  if (singles.length) {
    const sw = singles.reduce((t, s) => t + s.wt, 0) || 1;
    const csum = pieces.length;
    for (const s of singles) {
      const p = s.p;
      const pw = p.x1 - p.x0;
      const ph = p.y1 - p.y0;
      for (let y = 0; y < s.h; y++) {
        for (let x = 0; x < s.w; x++) {
          sample(p.x0 + ((x + 0.5) / s.w) * pw - 0.5, p.y0 + ((y + 0.5) / s.h) * ph - 0.5);
          const a = _S[3];
          if (a <= 0.002) continue;
          const o = (((s.y || 0) + y) * AW + (s.x || 0) + x) * 4;
          out[o] = _S[0] / a;
          out[o + 1] = _S[1] / a;
          out[o + 2] = _S[2] / a;
          out[o + 3] = Math.min(1, a) * 255;
        }
      }
      const np = rectPiece(s.x || 0, s.y || 0, (s.x || 0) + s.w, (s.y || 0) + s.h, AW, AH);
      Object.assign(np, {
        size: clamp((P.clumpLeafSize * (p.size ?? 1)) / avgExt, 0.1, 4),
        width: p.width,
        lean: p.lean,
        place: p.place,
        count: p.count,
        weight: ((mix / (1 - mix)) * csum * s.wt) / sw,
        single: true,
        q: 0,
      });
      pieces.push(np);
    }
  }
  const T3 = performance.now();
  bleed(out, AW, AH);
  const T4 = performance.now();
  const a = makeAtlas(
    `${src.name} → ${nV} clump${nV > 1 ? 's' : ''}${singles.length ? ' + ' + singles.length + ' singles' : ''}`,
    AW,
    AH,
    out,
    pieces
  );
  a.clumpOf = src;
  a.capped = capped;
  a.sig = clumpSig(src);
  a.ms = {
    layout: Math.round(T1 - T0),
    render: Math.round(T2 - T1),
    pack: Math.round(T3 - T2),
    bleed: Math.round(T4 - T3),
    total: Math.round(performance.now() - T0),
  };
  return a;
}

function clumpSig(src: Atlas) {
  const o: Record<string, any> = { l: clumpLayoutOf() };
  for (const k of CLUMP_KEYS) o[k] = (P as any)[k];
  o.p = src.pieces.map((p) => [p.on, p.weight, p.size, p.width].join(','));
  return JSON.stringify(o);
}

export function applyClumps() {
  if (P.mode === 'rock' || P.mode === 'nodes') return;
  const act = atlasKey();
  for (const k of ['grass', 'leaf'] as const) {
    const b = state.base[k];
    const cur = state.atlas[k];
    const want = P.clumpOn && k === act;
    if (want && cur !== b && cur.clumpOf === b && cur.sig === clumpSig(b)) continue;
    if (!want && cur === b) continue;
    if (cur && cur !== b && cur.clumpOf && cur.tex) cur.tex.dispose();
    state.atlas[k] = want ? makeClumpAtlas(b) : b;
  }
  // A nested generator can temporarily swap in classic parameters while rendering a scene.
  if (!swapLock) notify();
}

export function setBase(key: 'grass' | 'leaf', a: Atlas) {
  const old = state.base[key];
  if (old && old !== a && old.tex) old.tex.dispose();
  state.base[key] = a;
  const cur = state.atlas[key];
  if (cur && cur !== old && cur.clumpOf && cur.tex) cur.tex.dispose();
  state.atlas[key] = a;
  applyClumps();
}

export const setLeafBase = (a: Atlas) => setBase('leaf', a);
export const clumped = (k: 'grass' | 'leaf' = atlasKey()) => state.atlas[k] !== state.base[k];
let stripView: StripView = 'clumps';
export const getStripView = (): StripView => stripView;
export function setStripView(v: StripView) {
  stripView = v;
  notify();
}
export const stripAtlas = (): Atlas => {
  const k = atlasKey();
  return clumped(k) && stripView === 'source' ? state.base[k] : state.atlas[k];
};

/* ------------------------------------------------------- generators */
function pieceList(override: number | null) {
  const a = curAtlas();
  if (override != null) return [a.pieces[override]];
  if (P.pieceMode === 'single') return [a.pieces[clamp(curAtlas().sel, 0, a.pieces.length - 1)]];
  const on = a.pieces.filter((p) => p.on);
  return on.length ? on : [a.pieces[0]];
}

function pickPiece(pieces: Piece[], r: number) {
  let tot = 0;
  for (const p of pieces) tot += Math.max(0, p.weight ?? 1);
  if (tot <= 0) return pieces[Math.floor(r * pieces.length) % pieces.length];
  let x = r * tot;
  for (const p of pieces) {
    x -= Math.max(0, p.weight ?? 1);
    if (x < 0) return p;
  }
  return pieces[pieces.length - 1];
}

function cardTint(rng: RNG) {
  const b = 1 - rng.next() * P.colorVar * 0.6;
  const y = rng.sym() * P.colorVar * 0.25;
  return new THREE.Color(clamp(b * (1 + y), 0, 1), clamp(b, 0, 1), clamp(b * (1 - y * 1.5), 0, 1));
}

export function genGrass(rng: RNG, pieces: Piece[]) {
  const blades: {
    pos: THREE.Vector3;
    f: THREE.Vector3;
    pc: Piece;
    h: number;
    lean: number;
    bend: number;
    w: number;
    tint: THREE.Color;
    pr: number;
    rnd: number;
  }[] = [];
  const fixed: Piece[] = [];
  for (const p of pieces) for (let k = 0; k < (p.count | 0); k++) fixed.push(p);
  const pool = pieces.filter((p) => !(p.count > 0));
  const usePool = pool.length ? pool : pieces;
  const N = P.gCount + fixed.length;
  const cards = P.style === 'cards';
  const even = cards && P.gEven;
  const ground = cards && P.gGround;
  const variation = cards ? clamp(P.gLeanVar ?? 1, 0, 1) : 1;
  let phase = 0;
  for (let i = 0; i < N; i++) {
    const u = rng.next();
    const angle = rng.next() * Math.PI * 2;
    if (!i) phase = angle;
    const a = even ? phase + i * Math.PI * 2 / N : angle;
    const pr = rng.next();
    const pc = i < fixed.length ? fixed[i] : pickPiece(usePool, pr);
    const r =
      pc.place === 'center'
        ? Math.sqrt(u) * P.gRadius * 0.45
        : pc.place === 'edge'
          ? P.gRadius * (0.65 + 0.35 * Math.sqrt(u))
          : Math.sqrt(u) * P.gRadius;
    const pos = V(Math.cos(a) * r, 0, Math.sin(a) * r);
    const out = r > 1e-4 ? V(pos.x, 0, pos.z).normalize() : V(1, 0, 0);
    const yaw = rng.sym() * (ground ? Math.PI : 1.2);
    const f = even ? V(Math.cos(a), 0, Math.sin(a)) : out.applyAxisAngle(UP, yaw);
    // Keep the original random stream for saved tufts, even when variation is off.
    const h = rng.range(P.gHMin, P.gHMax);
    const lean = rng.range(0.2, 1);
    const bend = rng.range(0.5, 1.2);
    const radial = (r / Math.max(P.gRadius, 1e-4)) * 0.7 + 0.3;
    if (ground) {
      // Scatter card centres inside the patch, with the low edge just above the ground.
      pos.addScaledVector(f, -h * (pc.size ?? 1) * 0.5);
      pos.y = P.gGroundLift * (1 + u * 0.25);
    }
    blades.push({
      pos,
      f,
      pc,
      h,
      lean: ground ? (90 - P.gGroundTilt * lean) * DEG :
        variation === 1 ? lean * P.gLean * DEG * radial : P.gLean * DEG * lerp(1, lean * radial, variation),
      bend: ground ? 0 : bend * P.gBend * DEG,
      w: rng.jitter(1, 0.25),
      tint: cardTint(rng),
      pr,
      rnd: i < fixed.length ? 0 : rng.next() * (P.clumpOn && P.clumpLodBest ? 1 - 0.5 * (pc.q || 0) : 1),
    });
  }
  return blades;
}

function buildGrass(blades: ReturnType<typeof genGrass>, lod: number, pieces: Piece[]) {
  const d = realDetail();
  const keep = [1, 0.55, 0.3][lod] * (d < 1 ? lerp(0.22, 1, d) : 1);
  const gs = Math.max(1, Math.round(P.gSegs * detailK));
  const rawSegs = Math.max(1, gs - lod * Math.ceil(gs / 3));
  const segs = d < 1 ? Math.max(1, Math.round(rawSegs * lerp(0.25, 1, d))) : rawSegs;
  const refSegs = Math.max(1, Math.round(P.gSegs));
  const wsc = 1 / Math.sqrt(keep);
  const mb = new MeshBuilder(true);
  const col = new THREE.Color();
  const tint = new THREE.Color(P.tint);
  const bendC = !crvSame(P.gCrvBend, [
    [0, 0],
    [0.5, 0.5],
    [1, 1],
  ]);
  const widC = !crvConst(P.gCrvWidth, 1);
  // Sample the ring at regular intervals on lower LODs. Honour fixed piece
  // counts, and never let a small card patch disappear by chance.
  const ring = P.style === 'cards' && P.gEven && !blades.some(b => b.pc.count > 0);
  const count = Math.max(1, Math.round(blades.length * keep));
  const kept = ring && blades.length
    ? Array.from({ length: count }, (_, i) => blades[Math.floor(i * blades.length / count)])
    : blades.filter(b => b.rnd <= keep);
  if (!kept.length && blades.length && P.style === 'cards')
    kept.push(blades.reduce((a,b) => a.rnd < b.rnd ? a : b));
  for (const b of kept) {
    const pc = b.pc || pickPiece(pieces, b.pr);
    const bh = b.h * (pc.size ?? 1);
    const ground = P.style === 'cards' && P.gGround;
    const bl = ground ? 1 : pc.lean ?? 1;
    const width = (P.gUseAspect ? bh * pc.aspect : P.gWidth) * b.w * P.gWidthScale * Math.sqrt(wsc) * (pc.width ?? 1);
    const s = V().crossVectors(UP, b.f).normalize();
    // Horizontal cards should show their front faces when viewed from above.
    if (ground || (P.style === 'cards' && (P.gEven || P.gLeanVar < 1) && b.lean * bl > Math.PI / 4)) s.negate();
    const solid = solidStyle();
    const solidTex = solid && !!P.tSolidTex;
    const useCutoutQuad = solidTex && state.grassCustom;
    const hw = (width / 2) * (solid && !useCutoutQuad ? 1.6 : 1);
    const pt = b.pos.clone();
    const base = mb.count;
    const back: [THREE.Vector3, THREE.Vector3, THREE.Vector3, number, THREE.Color][] = [];
    const u0 = solidTex && !state.grassCustom ? 0 : pc.u0;
    const u1 = solidTex && !state.grassCustom ? 1 : pc.u1;
    const thAt = (t: number) => (b.lean + b.bend * (bendC ? crv(P.gCrvBend, t) : t)) * bl;
    const dirAt = (th: number) => V().addScaledVector(b.f, Math.sin(th)).addScaledVector(UP, Math.cos(th)).normalize();
    // The centreline is always walked at the user's own segment count, and the vertices of lower LODs
    // or a triangle target are placed on that polyline, so fewer segments never straighten the blade.
    const ref = [b.pos.clone()];
    for (let j = 0; j < refSegs; j++) ref.push(ref[j].clone().addScaledVector(dirAt(thAt(j / refSegs)), bh / refSegs));
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const T = dirAt(thAt(t));
      const u = t * refSegs;
      const j = Math.min(refSegs - 1, Math.floor(u));
      pt.copy(ref[j]).lerp(ref[j + 1], u - j);
      const gn = V().crossVectors(s, T).normalize();
      const n = gn.clone().lerp(UP, P.gNormalUp).normalize();
      col.copy(b.tint).multiply(tint).multiplyScalar(lerp(P.gBaseAO, 1, Math.pow(t, 0.7)));
      const v = solidTex && !state.grassCustom ? t : lerp(pc.v0, pc.v1, t);
      if (solidTex) {
        if (!state.grassCustom) {
          col.copy(b.tint).multiply(tint).multiplyScalar(lerp(0.84, 1.04, t));
        }
      } else if (solid) {
        col.copy(new THREE.Color(P.gColor)).lerp(new THREE.Color(P.gColor2), t).multiply(b.tint).multiply(tint);
      }
      let tw = solid && !useCutoutQuad ? Math.max(0.002, 1 - t) : 1;
      if (widC) tw = Math.max(0.002, tw * crv(P.gCrvWidth, t));
      if (P.gTaper > 0) tw = Math.max(0.002, tw * (1 - P.gTaper * Math.pow(t, 1.5)));
      const L = pt.clone().addScaledVector(s, -hw * tw);
      const R = pt.clone().addScaledVector(s, hw * tw);
      mb.vert(L, n, u0, v, col);
      mb.vert(R, n, u1, v, col);
      back.push([L, R, gn.clone().negate().lerp(UP, P.gNormalUp).normalize(), v, col.clone()]);
    }
    for (let i = 0; i < segs; i++) {
      const a = base + i * 2;
      mb.tri(a, a + 1, a + 3);
      mb.tri(a, a + 3, a + 2);
    }
    if (P.backfaces || solid) {
      const bb = mb.count;
      for (const [L, R, n, v, c] of back) {
        mb.vert(L, n, u0, v, c);
        mb.vert(R, n, u1, v, c);
      }
      for (let i = 0; i < segs; i++) {
        const a = bb + i * 2;
        mb.tri(a, a + 3, a + 1);
        mb.tri(a, a + 2, a + 3);
      }
    }
  }
  if (!mb.count) return [];
  const solidTex = solidStyle() && !!P.tSolidTex;
  const m = new THREE.Mesh(mb.build(), solidTex ? mats.solidGrass : solidStyle() ? mats.solid : mats.grass);
  m.name = solidTex ? 'SolidGrass' : 'Grass';
  return [m];
}

interface CardSpec {
  base: THREE.Vector3;
  dir: THREE.Vector3;
  roll?: number;
  side?: THREE.Vector3;
  bend?: number;
  segs?: number;
  h: number;
  w?: number;
  tint: THREE.Color;
  pr: number;
  rnd: number;
  fill?: boolean;
  /** Canopy shell card: lies on the canopy surface, never crossed. */
  shell?: boolean;
  /** The branch the card grows on (dead stubs drop the cards of what they cut off), and where along it. */
  br?: BranchSpec;
  bt?: number;
}

export function cutoutBushWarning() {
  return P.mode === 'bush' && solidStyle() && P.tSolidTex && !activeKit() && state.base.leaf?.hasCutout
    ? 'This image has transparent areas. Solid foliage stretches the image over each leaf.' : '';
}

export function switchBushToCards() {
  if (!cutoutBushWarning()) return;
  P.bCardShape = 'dome';
  P.clumpOn = false;
  applyClumps();
  setStyle('cards');
}

export function genBush(rng: RNG) {
  const cards: CardSpec[] = [];
  const center = V(0, P.bLift, 0);
  const radii = V(P.bRxz, P.bRy, P.bRxz);
  const d = realDetail();
  const effDens = d < 1 ? Math.max(0.05, P.bDensity * lerp(0.14, 1, d * d)) : P.bDensity;
  const bn = d < 1 ? Math.max(4, Math.round(P.bCount * effDens)) : Math.round(P.bCount * P.bDensity);
  const sizeScale = d < 1 ? Math.min(2.4, Math.sqrt(P.bDensity / effDens)) : 1;
  if (P.style === 'cards' && (P.bCardShape === 'dome' ||
      (P.bCardShape !== 'ball' && state.base.leaf?.hasCutout))) {
    // Spiral from the rim to the cap, with upright lower cards meeting the
    // ground and upper cards tilted inward so their front faces point out.
    const count = Math.max(1, Math.round(bn * 0.32));
    const height = Math.max(0.05, P.bRy + P.bLift);
    const phase = rng.next() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const t = (i+0.5)/count;
      const a = phase + i*2.39996323 + rng.sym()*0.10;
      const radial = V(Math.cos(a),0,Math.sin(a));
      const side = V(radial.z,0,-radial.x);
      const tilt = clamp(t*1.35 + rng.sym()*(1-P.bOutward)*0.45,0,1.48);
      const dir = UP.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(radial,-Math.sin(tilt));
      const h = Math.min(height*1.1, P.bSize*1.55*sizeScale*rng.jitter(1,P.bSizeVar*0.65)/Math.sqrt(P.bDensity));
      const y = Math.max(0, height*t - dir.y*h*0.55);
      const radius = P.bRxz * Math.sqrt(1-t*t) * lerp(0.62+0.38*rng.next(),1,P.bShell);
      const base = radial.multiplyScalar(radius + Math.sin(tilt)*h*0.45).setY(y);
      cards.push({base,dir,side,h,tint:cardTint(rng),pr:rng.next(),rnd:rng.next()});
    }
    return {cards,center,radii};
  }
  for (let i = 0; i < bn; i++) {
    const u = randUnit(rng);
    const r = lerp(Math.cbrt(rng.next()), 1, P.bShell);
    const pos = V(u.x * radii.x * r, u.y * radii.y * r, u.z * radii.z * r).add(center);
    if (pos.y < 0.03) pos.y = 0.03 + rng.next() * 0.05;
    const out = pos.clone().sub(center).divide(radii);
    if (out.lengthSq() < 1e-6) out.copy(UP);
    out.normalize();
    const dir = randUnit(rng).lerp(out, P.bOutward).normalize();
    const h = (P.bSize / Math.sqrt(P.bDensity)) * sizeScale * rng.jitter(1, P.bSizeVar);
    const base = pos.clone().addScaledVector(dir, -h * 0.35);
    cards.push({ base, dir, roll: rng.next() * Math.PI * 2, h, tint: cardTint(rng), pr: rng.next(), rnd: rng.next() });
  }
  return { cards, center, radii };
}

/** Topology multiplier (1 = as set). Lowered by fitTriTarget() when a plant triangle target is set.
 *  Every segment, radial and subdivision count goes through it; shapes and counts of cards don't. */
let detailK = 1;
const detailSub = () => (detailK >= 1 ? 0 : Math.round(Math.log2(detailK)));

interface BranchSpec {
  /** Rendered points and radii, at the branch's segment count. */
  pts: THREE.Vector3[];
  rad: number[];
  level: number;
  length: number;
  root?: boolean;
  /** Wind data: path distance from the ground to this branch's base (m). */
  d0?: number;
  /** Wind data: index of the main limb (level 1 branch) this branch grows from, -1 on the trunk. */
  lim?: number;
  /** Wind data: path distance from the main limb's base to this branch's base (m). */
  ld0?: number;
  /** The branch this one grows from, and where along it (0..1), for the bark collar. */
  par?: BranchSpec;
  pt?: number;
  /** Broken off: kept as a short stub, everything growing from it is dropped. */
  stub?: boolean;
  /** Drawn with the pen: always built, never broken off */
  drawn?: boolean;
  /** Forked dome habit: a leaf clump sits on the end of this branch */
  crown?: boolean;
  /** Forked dome habit: how far back from the end that clump hangs, and how the branch leaves its parent */
  tuck?: number;
  joint?: { at: number; split?: boolean };
  /** Bare/dead lower branch: kept visible without foliage */
  bare?: boolean;
  /** Main trunk snapped at the top into a jagged snag */
  snapped?: boolean;
  /** Shape (control) path at tPathSteps resolution. Children take their direction from it, so
   *  segment-count changes only re-tessellate the branch and never turn what grows on it. */
  cpts?: THREE.Vector3[];
  crad?: number[];
}

/** Point, radius and direction at t along a branch. Position and radius come from the rendered
 *  path so children sit on the bark at any segment count; the direction comes from the control
 *  path so children keep the same angles when the segment count changes. */
function sampleBranch(br: BranchSpec, t: number) {
  const seg = (n: number) => {
    const f = clamp(t, 0, 1) * (n - 1);
    const i = Math.min(Math.floor(f), n - 2);
    return [i, f - i];
  };
  const [i, a] = seg(br.pts.length);
  const c = br.cpts || br.pts;
  const [ci] = seg(c.length);
  return {
    p: br.pts[i].clone().lerp(br.pts[i + 1], a),
    T: c[ci + 1].clone().sub(c[ci]).normalize(),
    r: lerp(br.rad[i], br.rad[i + 1], a),
  };
}

/** Resample a polyline to `segs` segments with a uniform Catmull-Rom spline through its points.
 *  When segs equals the input segment count the input points come back unchanged. */
function resamplePath(c: THREE.Vector3[], segs: number) {
  const n = c.length - 1;
  if (n < 1 || segs === n) return c.map((p) => p.clone());
  const out: THREE.Vector3[] = [];
  const tmp0 = V();
  const tmp3 = V();
  for (let i = 0; i <= segs; i++) {
    const u = (i / segs) * n;
    const ru = Math.round(u);
    if (Math.abs(u - ru) < 1e-9) {
      out.push(c[ru].clone());
      continue;
    }
    const k = Math.min(Math.floor(u), n - 1);
    const f = u - k;
    const p1 = c[k];
    const p2 = c[k + 1];
    const p0 = k > 0 ? c[k - 1] : tmp0.copy(p1).multiplyScalar(2).sub(p2);
    const p3 = k + 2 <= n ? c[k + 2] : tmp3.copy(p2).multiplyScalar(2).sub(p1);
    const f2 = f * f;
    const f3 = f2 * f;
    out.push(
      V()
        .addScaledVector(p0, -0.5 * f3 + f2 - 0.5 * f)
        .addScaledVector(p1, 1.5 * f3 - 2.5 * f2 + 1)
        .addScaledVector(p2, -1.5 * f3 + 2 * f2 + 0.5 * f)
        .addScaledVector(p3, 0.5 * f3 - 0.5 * f2)
    );
  }
  return out;
}

function shapeFactor(t: number) {
  switch (P.tShape) {
    case 'conical':
      return 1 - t * 0.85;
    case 'spherical':
      return 0.25 + 0.75 * Math.sin(Math.PI * clamp(t * 0.9 + 0.1, 0, 1));
    case 'flame':
      return t < 0.7 ? 0.2 + (0.8 * t) / 0.7 : 0.2 + (0.8 * (1 - t)) / 0.3;
    case 'inverse':
      return 0.35 + 0.65 * t;
    case 'custom':
      return crv(P.tCrvLength, t);
    default:
      return 1;
  }
}

const lightDir = () => {
  const az = P.tPhotoAz * DEG;
  const el = P.tPhotoEl * DEG;
  return V(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
};

/*
 * Tree extras, after ProcThreeTree / TreeGen Studio's dead stubs, snow and crown blooms
 * (MIT, SamG-Coder). All of them are off at 0 and use their own random streams, so the
 * tree itself does not change when they are turned on.
 */

/** Cuts stub branches short and drops everything that grew from them (branches and leaves). */
function applyStubs(branches: BranchSpec[], cards: CardSpec[], srng: RNG) {
  const dead = (b: BranchSpec | undefined): boolean => {
    for (let a = b?.par; a; a = a.par) if (a.stub) return true;
    return false;
  };
  const keep = branches.filter((b) => !dead(b));
  for (const b of keep) {
    // Too short to cut: it stays a whole (dead-looking) twig
    if (!b.stub || b.pts.length < 4) continue;
    const cut = 0.18 + srng.next() * 0.22;
    const n = Math.max(2, Math.round((b.pts.length - 1) * cut) + 1);
    b.pts = b.pts.slice(0, n);
    b.rad = b.rad.slice(0, n);
    // A broken end: barely tapered, then a short ragged point
    b.rad[n - 1] = b.rad[Math.max(0, n - 2)] * 0.85;
    const tip = b.pts[n - 1].clone().lerp(b.pts[n - 2], -0.25);
    b.pts.push(tip);
    b.rad.push(b.rad[n - 1] * 0.35);
    b.length *= cut;
  }
  branches.length = 0;
  branches.push(...keep);
  const left = cards.filter((c) => !c.br || (!c.br.stub && !dead(c.br)));
  cards.length = 0;
  cards.push(...left);
}

/** Copy of an atlas that keeps its alpha, filled with white or the custom snow texture, for snow on leaf cards. */
let snowTex: { a: Atlas; key: string; tex: THREE.DataTexture } | null = null;
function snowAtlasTex(a: Atlas) {
  const on = a.pieces.filter((p) => p.on !== false);
  const srcImg = state.snowTex?.image as { width?: number; height?: number } | undefined;
  const hasSnowImg = !!(state.snowTex && srcImg && srcImg.width && srcImg.height);
  const key = P.alphaCut + ':' + on.length + ':' + (hasSnowImg ? state.snowTex!.uuid : 'flat');
  if (snowTex && snowTex.a === a && snowTex.key === key) return snowTex.tex;
  if (snowTex && snowTex.a !== a) snowTex.tex.dispose();
  const d = snowTex && snowTex.a === a ? (snowTex.tex.image.data as Uint8Array) : new Uint8Array(a.flipped.length);
  if (hasSnowImg) {
    const c = document.createElement('canvas');
    c.width = a.W;
    c.height = a.H;
    const x = c.getContext('2d')!;
    if ((srcImg!.width || 0) < a.W || (srcImg!.height || 0) < a.H) {
      const pat = x.createPattern(srcImg as CanvasImageSource, 'repeat');
      if (pat) {
        x.fillStyle = pat;
        x.fillRect(0, 0, a.W, a.H);
      } else {
        x.drawImage(srcImg as CanvasImageSource, 0, 0, a.W, a.H);
      }
    } else {
      x.drawImage(srcImg as CanvasImageSource, 0, 0, a.W, a.H);
    }
    const sd = x.getImageData(0, 0, a.W, a.H).data;
    for (let y = 0; y < a.H; y++) {
      const sy = a.H - 1 - y;
      for (let col = 0; col < a.W; col++) {
        const di = (y * a.W + col) * 4;
        const si = (sy * a.W + col) * 4;
        d[di] = sd[si];
        d[di + 1] = sd[si + 1];
        d[di + 2] = sd[si + 2];
        d[di + 3] = a.flipped[di + 3];
      }
    }
  } else {
    for (let i = 0; i < d.length; i += 4) {
      d[i] = d[i + 1] = d[i + 2] = 255;
      d[i + 3] = a.flipped[i + 3];
    }
  }
  const t = snowTex && snowTex.a === a ? snowTex.tex : new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, a.W, a.H, THREE.RGBAFormat);
  t.name = 'SnowCard';
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  // Same coverage-keeping mipmaps as the leaves, so the snow thins out with them at distance
  if (P.alphaCut > 0 && a.W * a.H <= 4096 * 4096) {
    (t as any).mipmaps = foliageMips(d, a.W, a.H, P.alphaCut, on);
    t.generateMipmaps = false;
  } else {
    (t as any).mipmaps = [];
    t.generateMipmaps = true;
  }
  t.needsUpdate = true;
  snowTex = { a, key, tex: t };
  return t;
}

/** Snow-card material state for the current asset (called from syncMaterials and before builds). */
function syncSnowCard() {
  const map = P.tSnow > 0 && (P.mode === 'tree' || P.mode === 'bush') && state.atlas.leaf ? snowAtlasTex(state.atlas.leaf) : null;
  const cut = map ? P.alphaCut : 0;
  const side = P.backfaces ? THREE.FrontSide : THREE.DoubleSide;
  const r = state.snowRoughnessTex ? 1 : 0.85;
  const m = mats.snowCard;
  if (
    m.map !== map ||
    m.normalMap !== state.snowNormalTex ||
    m.roughnessMap !== state.snowRoughnessTex ||
    m.aoMap !== state.snowAoTex ||
    m.roughness !== r ||
    m.alphaTest !== cut ||
    m.side !== side ||
    m.alphaToCoverage !== !!P.alphaCov
  ) {
    m.map = map;
    m.normalMap = state.snowNormalTex;
    m.roughnessMap = state.snowRoughnessTex;
    m.aoMap = state.snowAoTex;
    m.roughness = r;
    m.alphaTest = cut;
    m.side = side;
    m.alphaToCoverage = !!P.alphaCov;
    m.needsUpdate = true;
  }
}

/**
 * Snow on the upward-facing parts of a mesh: a separate shell lifted along the normals,
 * thickest where the surface faces straight up and sinking just under it at the edges.
 * mode 'shell' builds the lifted copy (bark, leaf cards, textured solids, rocks); 'tint' blends vertex colours.
 */
function snowOn(m: THREE.Mesh, mode: 'shell' | 'tint', mat?: THREE.Material): THREE.Mesh | null {
  const amt = clamp(P.tSnow, 0, 1);
  if (amt <= 0) return null;
  const thr = 1 - amt * 0.85;
  const g = m.geometry;
  const pos = g.attributes.position;
  let nor = g.attributes.normal;
  if (!nor) {
    g.computeVertexNormals();
    nor = g.attributes.normal;
  }
  if (mode === 'tint') {
    // Colours are per vertex, so the indexed mesh is tinted in place.
    if (!g.attributes.color) return null;
    // A copy, so a cached or shared geometry is never tinted twice
    const tg = g.clone();
    m.geometry = tg;
    const col = tg.attributes.color;
    const sc = new THREE.Color(P.tSnowColor);
    for (let i = 0; i < pos.count; i++) {
      const k = smooth01(thr, Math.min(1, thr + 0.25), nor.getY(i));
      col.setXYZ(i, lerp(col.getX(i), sc.r, k), lerp(col.getY(i), sc.g, k), lerp(col.getZ(i), sc.b, k));
    }
    col.needsUpdate = true;
    return null;
  }
  const idx = g.index;
  const triN = (idx ? idx.count : pos.count) / 3;
  const vi = (t: number) => (idx ? idx.getX(t) : t);
  const cards = !!mat && mat !== mats.snow;
  const isRockMesh = m.name === 'Rock';
  // Leaf cards: some of them hold snow (fewer when it is light), decided once per card so folded
  // and bent cards are never half white.
  let comp: Int32Array | null = null;
  if (cards) comp = components(g, pos.array as Float32Array);
  const holds = (v: number) => {
    const r = comp![v];
    const h = Math.abs(Math.sin(pos.getX(r) * 12.9898 + pos.getZ(r) * 78.233 + pos.getY(r) * 37.719) * 43758.5453) % 1;
    return h <= amt;
  };
  const thick = 0.004 + 0.014 * amt;
  const barkThr = 1 - amt * 0.58;
  const uv = g.attributes.uv;
  const P3 = new Float32Array(triN * 9);
  const N3 = new Float32Array(triN * 9);
  const U2 = new Float32Array(triN * 6);
  let o = 0;
  const isSkirtFoliage = !cards && m.material === mats.solidTex && !state.solidLeafTex && P.tCanopy === 'skirts';
  for (let t = 0; t < triN; t++) {
    const a = vi(t * 3), b = vi(t * 3 + 1), c = vi(t * 3 + 2);
    if ((nor.getY(a) + nor.getY(b) + nor.getY(c)) / 3 <= (cards ? thr : barkThr)) continue;
    // Skip triangles strictly underground while letting roots, buttress flares, and low rocks hold snow cleanly.
    const minCutY = isRockMesh ? -0.5 : 0.01;
    if (!cards && Math.max(pos.getY(a), pos.getY(b), pos.getY(c)) <= minCutY) continue;
    if (isSkirtFoliage && uv && Math.min(uv.getY(a), uv.getY(b), uv.getY(c)) < 0.15) continue;
    if (cards && !holds(a)) continue;
    const tUse = cards ? thr : barkThr;
    let ax = 1;
    if (!cards) {
      const fx = Math.abs(nor.getX(a) + nor.getX(b) + nor.getX(c));
      const fy = Math.abs(nor.getY(a) + nor.getY(b) + nor.getY(c));
      const fz = Math.abs(nor.getZ(a) + nor.getZ(b) + nor.getZ(c));
      ax = fx > fy && fx > fz ? 0 : fy > fz ? 1 : 2;
    }
    const uvScale = 0.75;
    for (const i of [a, b, c]) {
      const w = smooth01(tUse, Math.min(1, tUse + 0.3), nor.getY(i));
      let px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
      if (cards) {
        const off = 0.006 + 0.01 * w;
        px += nor.getX(i) * off;
        py += nor.getY(i) * off + 0.004;
        pz += nor.getZ(i) * off;
      } else {
        const yScale = isRockMesh ? 1 : clamp(py / 0.18, 0.3, 1);
        const off = (0.002 + thick * w) * yScale;
        const lx = nor.getX(i) * 0.35;
        const ly = nor.getY(i) * 0.35 + 0.65;
        const lz = nor.getZ(i) * 0.35;
        const ll = Math.hypot(lx, ly, lz) || 1;
        px += (lx / ll) * off;
        py = isRockMesh ? py + (ly / ll) * off : Math.max(0.004, py + (ly / ll) * off);
        pz += (lz / ll) * off;
      }
      P3[o * 3] = px;
      P3[o * 3 + 1] = py;
      P3[o * 3 + 2] = pz;
      N3[o * 3] = nor.getX(i);
      N3[o * 3 + 1] = nor.getY(i);
      N3[o * 3 + 2] = nor.getZ(i);
      if (cards) {
        if (uv) (U2[o * 2] = uv.getX(i)), (U2[o * 2 + 1] = uv.getY(i));
      } else {
        U2[o * 2] = (ax === 0 ? pz : px) * uvScale;
        U2[o * 2 + 1] = (ax === 1 ? pz : py) * uvScale;
      }
      o++;
    }
  }
  if (!o) return null;
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(P3.slice(0, o * 3), 3));
  sg.setAttribute('normal', new THREE.BufferAttribute(N3.slice(0, o * 3), 3));
  sg.setAttribute('uv', new THREE.BufferAttribute(U2.slice(0, o * 2), 2));
  const sm = new THREE.Mesh(sg, mat || mats.snow);
  sm.name = cards ? 'SnowCards' : 'Snow';
  sm.position.copy(m.position);
  sm.quaternion.copy(m.quaternion);
  sm.scale.copy(m.scale);
  return sm;
}

/** Fruit (hanging spheres) or blossoms (five-petal stars) at the leaf tips. */
function buildBlooms(
  cards: CardSpec[],
  lod: number,
  crown?: { center: THREE.Vector3; radii: THREE.Vector3 },
  snapMesh?: THREE.Mesh | null
): THREE.Mesh | null {
  const dens = clamp(P.tFruit, 0, 1);
  if (dens <= 0 || lod >= 2 || !cards.length) return null;
  const rng = new RNG(P.seed * 83 + 11);
  const mb = new MeshBuilder(true);
  const base = new THREE.Color(P.tFruitColor);
  const size = Math.max(0.01, P.tFruitSize);
  // 20 triangles a fruit; normals from the sphere keep it round
  const ico = new THREE.IcosahedronGeometry(1, 0).toNonIndexed();
  const ip = ico.attributes.position;
  const blossom = P.tFruitKind === 'blossom';
  const hasTex = !!state.fruitTex;
  const snapPts: { p: THREE.Vector3; n: THREE.Vector3 }[] = [];
  if (snapMesh?.geometry) {
    const pos = snapMesh.geometry.attributes.position;
    const norm = snapMesh.geometry.attributes.normal;
    if (pos) {
      const allPts: { p: THREE.Vector3; n: THREE.Vector3 }[] = [];
      for (let i = 0; i < pos.count; i++) {
        const p = V(pos.getX(i), pos.getY(i), pos.getZ(i));
        const n = norm ? V(norm.getX(i), norm.getY(i), norm.getZ(i)).normalize() : UP.clone();
        allPts.push({ p, n });
        if (p.y >= 0.06 && n.y >= -0.15) snapPts.push({ p, n });
      }
      if (!snapPts.length) snapPts.push(...allPts);
    }
  }
  const hasSnap = snapPts.length > 0;
  // Card trees: only cards that the LOD keeps carry blooms (they are drawn larger there).
  // Solid canopies have no cards to follow, so they just thin out.
  const keep = [1, 0.5, 0.25][lod];
  const grow = Math.pow(1 / keep, 0.5);
  for (const c of cards) {
    const roll = rng.next();
    const jit = rng.next();
    const sz = size * (0.8 + 0.4 * rng.next()) * (hasSnap ? 1.15 : crown ? 1.5 : 1);
    if (c.fill || roll > dens * (blossom ? 0.3 : 0.08) * (crown ? keep : 1)) continue;
    if (!crown && lod > 0 && (c.rnd ?? 0) > keep) continue;
    // Solid canopies hide the leaf cards: put the bloom on the canopy's surface instead.
    let at = c.base;
    if (hasSnap) {
      let best = snapPts[0];
      let bestD = Infinity;
      for (const s of snapPts) {
        const d2 = s.p.distanceToSquared(c.base);
        if (d2 < bestD) {
          bestD = d2;
          best = s;
        }
      }
      at = best.p.clone().addScaledVector(best.n, sz * 0.35);
    } else if (crown) {
      const d = c.base.clone().sub(crown.center).divide(crown.radii);
      const l = d.length();
      if (l > 1e-4) at = crown.center.clone().add(d.multiplyScalar(1.12 / l).multiply(crown.radii));
    }
    const col = hasTex ? new THREE.Color(1, 1, 1).multiplyScalar(0.88 + 0.22 * jit) : base.clone().multiplyScalar(0.85 + 0.3 * jit);
    if (!blossom) {
      // Hangs a little below the leaf base (or sits snug on a solid bush facet)
      const ctr = hasSnap ? at : at.clone().add(V(0, crown ? -sz * 0.4 : -sz * 1.3, 0));
      for (let i = 0; i < ip.count; i += 3) {
        const ids: number[] = [];
        let u0 = 0;
        for (let k = 0; k < 3; k++) {
          const q = V(ip.getX(i + k), ip.getY(i + k) * 1.08, ip.getZ(i + k));
          const n = q.clone().normalize();
          let u = Math.atan2(n.z, n.x) / (Math.PI * 2) + 0.5;
          const v = Math.asin(clamp(n.y, -1, 1)) / Math.PI + 0.5;
          if (k === 0) u0 = u;
          else {
            if (u - u0 > 0.5) u -= 1;
            else if (u0 - u > 0.5) u += 1;
          }
          ids.push(mb.vert(ctr.clone().addScaledVector(q, sz), n, u, v, col));
        }
        mb.tri(ids[0], ids[1], ids[2]);
      }
    } else {
      // A flat star facing out along the leaf, with a darker centre
      const f = c.dir.clone().lerp(UP, 0.5).normalize();
      const a = anyPerp(f);
      const b = V().crossVectors(f, a);
      const ctr = crown ? at : c.base.clone().addScaledVector(c.dir, c.h * 0.6 * (c.bend ? 1 : grow));
      const mid = mb.vert(ctr.clone().addScaledVector(f, sz * 0.15), f, 0.5, 0.5, col.clone().multiplyScalar(hasTex ? 0.8 : 0.6));
      const rim: number[] = [];
      const N = 10;
      for (let k = 0; k <= N; k++) {
        const ang = (k / N) * Math.PI * 2 + jit * 6.28;
        const radFrac = k % 2 === 0 ? 0.5 : 0.24;
        const r = sz * (k % 2 === 0 ? 1.8 : 0.8);
        rim.push(
          mb.vert(
            ctr.clone().addScaledVector(a, Math.cos(ang) * r).addScaledVector(b, Math.sin(ang) * r),
            f,
            0.5 + Math.cos(ang) * radFrac,
            0.5 + Math.sin(ang) * radFrac,
            col
          )
        );
      }
      for (let k = 0; k < N; k++) mb.tri(mid, rim[k], rim[k + 1]);
    }
  }
  ico.dispose();
  if (!mb.count) return null;
  const m = new THREE.Mesh(mb.build(), mats.fruit);
  m.name = blossom ? 'Blossoms' : 'Fruit';
  return m;
}

/** Solid canopies (low poly / stylized) in the season: vertex colours, or gone in winter. */
function seasonSolid(meshes: (THREE.Mesh | null)[]) {
  for (let i = 0; i < meshes.length; i++) {
    const m = meshes[i];
    const nm = m && (m.material as THREE.Material).name;
    if (!m || (nm !== 'Foliage' && nm !== 'CanopyCore')) continue;
    // A textured core already shows the season through its (recoloured) texture
    if (nm === 'CanopyCore' && (m.material as THREE.MeshStandardMaterial).map) continue;
    if (P.tSeason === 'winter' && P.tWinterKeep < 0.5) {
      meshes[i] = null;
      continue;
    }
    if (!m.geometry.attributes.color) continue;
    m.geometry = m.geometry.clone();
    const col = m.geometry.attributes.color;
    const r = new RNG(P.seed * 89 + 17);
    const red = new THREE.Color();
    for (let v = 0; v < col.count; v++) {
      // seasonPx works on sRGB values; vertex colours are linear
      red.setRGB(col.getX(v), col.getY(v), col.getZ(v)).convertLinearToSRGB();
      const [cr, cg, cb] = seasonPx(red.r, red.g, red.b);
      red.setRGB(cr, cg, cb).convertSRGBToLinear();
      if (P.tSeason === 'autumn') {
        // Patches of red, by position, so a blob turns as a whole
        const h = Math.abs(Math.sin(Math.floor(m.geometry.attributes.position.getX(v) * 1.5) * 12.9898 + Math.floor(m.geometry.attributes.position.getY(v) * 1.5) * 78.233) * 43758.5453) % 1;
        if (h < P.tAutumnRed) red.multiply(new THREE.Color(1, 0.45, 0.6));
      }
      col.setXYZ(v, red.r, red.g, red.b);
    }
    void r;
    col.needsUpdate = true;
  }
}

/** Snow shells and blooms for a built tree. */
function treeExtras(t: ReturnType<typeof genTree>, meshes: (THREE.Mesh | null)[], lod: number): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  if (seasonOn()) seasonSolid(meshes);
  if (P.tSnow > 0) {
    for (const m of meshes) {
      if (!m) continue;
      const nm = (m.material as THREE.Material).name;
      if (nm === 'Bark' || nm === 'Trunk') {
        const s2 = snowOn(m, 'shell');
        if (s2) out.push(s2);
      } else if (nm === 'LeafCard') {
        syncSnowCard();
        const s2 = snowOn(m, 'shell', mats.snowCard);
        if (s2) out.push(s2);
      } else if (nm === 'SolidFoliage') {
        if (state.snowTex || state.solidLeafTex) {
          const s2 = snowOn(m, 'shell', mats.snow);
          if (s2) out.push(s2);
        } else snowOn(m, 'tint');
      } else if (nm === 'Foliage') {
        if (state.snowTex) {
          const s2 = snowOn(m, 'shell', mats.snow);
          if (s2) out.push(s2);
        } else snowOn(m, 'tint');
      } else if (nm === 'CanopyCore' || nm === 'LeafMesh') snowOn(m, 'tint');
      else if (nm === KIT_MAT) {
        if (m.name !== KIT_TRUNK) snowOn(m, 'tint');
        else {
          const s2 = snowOn(m, 'shell');
          if (s2) out.push(s2);
        }
      }
    }
  }
  // A plant kit brings its own fruit and blossoms
  const bl = P.tKind !== 'palm' && !activeKit() ? buildBlooms(t.cards, lod, solidStyle() ? { center: t.center, radii: t.radii } : undefined) : null;
  if (bl) out.push(bl);
  return out;
}

/** Snow shells and blooms for a built bush. */
function bushExtras(b: ReturnType<typeof genBush>, meshes: (THREE.Mesh | null)[], lod: number): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  if (P.tSnow > 0) {
    for (const m of meshes) {
      if (!m) continue;
      const nm = (m.material as THREE.Material).name;
      if (nm === 'LeafCard') {
        syncSnowCard();
        const s2 = snowOn(m, 'shell', mats.snowCard);
        if (s2) out.push(s2);
      } else if (nm === 'SolidFoliage') {
        if (state.snowTex || state.solidLeafTex) {
          const s2 = snowOn(m, 'shell', mats.snow);
          if (s2) out.push(s2);
        } else snowOn(m, 'tint');
      } else if (nm === 'Foliage') {
        if (state.snowTex) {
          const s2 = snowOn(m, 'shell', mats.snow);
          if (s2) out.push(s2);
        } else snowOn(m, 'tint');
      } else if (nm === 'CanopyCore' || nm === 'LeafMesh' || nm === KIT_MAT) snowOn(m, 'tint');
    }
  }
  // A plant kit brings its own fruit and blossoms
  if (activeKit()) return out;
  const bl = buildBlooms(
    b.cards,
    lod,
    solidStyle() ? { center: b.center, radii: b.radii } : undefined,
    solidStyle() ? meshes[0] : null
  );
  if (bl) out.push(bl);
  return out;
}

/*
 * Growth, after ProcThreeTree / TreeGen Studio's age slider (MIT, SamG-Coder). The grown tree is
 * replayed at an earlier age: each branch is born when its parent has grown past the point it
 * sprouts from, then grows until the tree is full grown at age 1. A young branch keeps the first
 * part of its grown path (so the tree keeps its character) with the whole taper squeezed in.
 * Leaves of branches not grown yet move to the nearest branch that is.
 */
function applyAge(branches: BranchSpec[], cards: CardSpec[], roots: BranchSpec[], a: number) {
  const arng = new RNG(P.seed * 97 + 13);
  const info = new Map<BranchSpec, { birth: number; f: number; pts: THREE.Vector3[]; rad: number[]; n1: number }>();
  const radAt = (rad: number[], t: number) => {
    const x = clamp(t, 0, 1) * (rad.length - 1);
    const i = Math.min(Math.floor(x), rad.length - 2);
    return lerp(rad[i], rad[i + 1], x - i);
  };
  const at = (pts: THREE.Vector3[], t: number) => {
    const x = clamp(t, 0, 1) * (pts.length - 1);
    const i = Math.min(Math.floor(x), pts.length - 2);
    return pts[i].clone().lerp(pts[i + 1], x - i);
  };
  const keep: BranchSpec[] = [];
  for (const b of branches) {
    const pi = b.par ? info.get(b.par) : undefined;
    if (b.par && !pi) continue; // its parent is not grown yet
    const pt = b.pt ?? 0;
    // Born when the parent has grown out to where it sprouts (growth is pow(x, 0.65): fast at
    // first, slowing down as it matures), so nothing pops in ahead of its parent's tip
    const birth = pi ? pi.birth + (1 - pi.birth) * Math.pow(pt, 1 / 0.65) : 0;
    const f = Math.pow(clamp((a - birth) / Math.max(1e-3, 1 - birth), 0, 1), 0.65);
    if (pi && pi.f < pt - 1e-6) continue;
    if (f < 0.06) continue;
    const pts = b.pts;
    const rad = b.rad;
    info.set(b, { birth, f, pts, rad, n1: pts.length - 1 });
    const n = pts.length;
    const m = f * (n - 1);
    const np: THREE.Vector3[] = pts.slice(0, Math.floor(m) + 1).map((p) => p.clone());
    if (m - Math.floor(m) > 1e-3) np.push(at(pts, f));
    if (np.length < 2) np.push(at(pts, f));
    // Saplings are slender: girth lags behind length, most of all on the trunk
    const g = b.level === 0 ? 0.1 + 0.9 * Math.pow(f, 1.4) : 0.2 + 0.8 * Math.pow(f, 0.8);
    let nr = np.map((_, j) => radAt(rad, j / (np.length - 1)) * g);
    // Never thicker than the parent where it sprouts
    if (pi) {
      const cap = radAt(b.par!.rad, (pt * pi.n1) / Math.max(1, b.par!.pts.length - 1));
      nr = nr.map((r) => Math.min(r, cap));
    }
    b.pts = np;
    b.rad = nr.map((r) => Math.max(r, 0.002));
    b.length *= f;
    keep.push(b);
  }
  // Leaves: on a young branch they spread along what has grown; on a missing one they move to
  // the nearest grown ancestor, where its twig would sprout. A young tree carries fewer of them.
  const kept: CardSpec[] = [];
  const s = lerp(0.5, 1, a);
  for (const c of cards) {
    const roll = arng.next();
    if (!c.br) {
      if (!c.fill) kept.push(c);
      continue;
    }
    let b: BranchSpec | undefined = c.br;
    let t = c.bt ?? 1;
    let moved = false;
    while (b && !info.has(b)) {
      t = b.pt ?? 0;
      b = b.par;
      moved = true;
    }
    if (!b) continue;
    if (roll > Math.pow(a, 0.8) * (moved ? 0.35 : 1)) continue;
    const bi = info.get(b)!;
    const tt = moved ? Math.min(t, bi.f) : t * bi.f;
    c.base = at(bi.pts, tt).addScaledVector(randUnit(arng), moved ? 0.4 * c.h : 0);
    c.h *= s;
    c.br = b;
    c.bt = tt / bi.f;
    kept.push(c);
  }
  // Palm fronds and other branch-less cards: they ride on the top of the (shorter) trunk
  for (const c of kept) {
    if (c.br || c.fill) continue;
    let best: BranchSpec | null = null;
    let bd = Infinity;
    for (const b of keep) {
      if (b.level !== 0) continue;
      const d = info.get(b)!.pts[info.get(b)!.pts.length - 1].distanceToSquared(c.base);
      if (d < bd) (bd = d), (best = b);
    }
    if (!best) continue;
    const old = info.get(best)!.pts;
    c.base.add(best.pts[best.pts.length - 1].clone().sub(old[old.length - 1]));
    c.h *= lerp(0.35, 1, a);
  }
  // Attach points measured on the shorter parents (bark collars, skinned export joints)
  for (const b of keep) if (b.par && b.pt != null) b.pt = clamp((b.pt * info.get(b.par)!.n1) / Math.max(1, b.par.pts.length - 1), 0, 1);
  branches.length = 0;
  branches.push(...keep);
  cards.length = 0;
  cards.push(...kept);
  const rs = Math.pow(a, 1.2);
  const bases = keep.filter((b) => b.level === 0).map((b) => b.pts[0]);
  for (const r of roots) {
    // Shrink towards the base of the trunk it grows from, so the tips stay on the ground
    let o = bases[0] || V();
    for (const q of bases) if (q.distanceToSquared(r.pts[0]) < o.distanceToSquared(r.pts[0])) o = q;
    r.pts = r.pts.map((p) => o.clone().add(p.clone().sub(o).multiplyScalar(rs)));
    r.rad = r.rad.map((x) => x * rs);
    r.length *= rs;
  }
}

/*
 * Seasons baked into the asset (exports keep them): spring is fresher and lighter, blossom turns
 * the green pink (cherry trees), autumn turns
 * the leaves yellow to red (tAutumnRed), winter drops them (tWinterKeep keeps a few, dry and brown).
 * The leaf texture itself is recoloured by seasonPx; the cards only vary it.
 */
function seasonCards(cards: CardSpec[]) {
  const r = new RNG(P.seed * 89 + 17);
  const out: CardSpec[] = [];
  for (const c of cards) {
    const h = r.next();
    const k = r.next();
    if (P.tSeason === 'winter') {
      if (k >= P.tWinterKeep) continue;
      c.tint.multiply(new THREE.Color(0.75, 0.55, 0.45));
    } else if (P.tSeason === 'autumn') {
      const red = h < P.tAutumnRed ? 1 : 0;
      c.tint.multiply(new THREE.Color(1, lerp(1, 0.42, red * (0.7 + 0.3 * k)), lerp(1, 0.6, red)));
    }
    out.push(c);
  }
  cards.length = 0;
  cards.push(...out);
}

/** Leaf texel in the season: only leaf-green texels change (stems and blossoms keep their colour). */
export function seasonPx(r: number, g: number, b: number, season = P.tSeason): [number, number, number] {
  if (season === 'summer') return [r, g, b];
  const leaf = smooth01(0, 0.06, g - Math.max(r, b));
  if (leaf <= 0) return [r, g, b];
  const lum = 0.3 * r + 0.55 * g + 0.15 * b;
  let t: [number, number, number];
  if (season === 'spring') t = [lum * 1.9 * 0.72, lum * 1.9, lum * 1.9 * 0.38];
  else if (season === 'autumn') t = [lum * 3, lum * 3 * 0.72, lum * 3 * 0.12];
  else if (season === 'blossom') t = [0.5 + lum * 1.5, 0.26 + lum * 0.9, 0.38 + lum * 1.1];
  else t = [lum * 2.2 * 0.8, lum * 2.2 * 0.6, lum * 2.2 * 0.38];
  return [lerp(r, Math.min(1, t[0]), leaf), lerp(g, Math.min(1, t[1]), leaf), lerp(b, Math.min(1, t[2]), leaf)];
}

/** The leaf atlas in the season (cached per atlas, the old one is freed). */
const seasonTexCache = new WeakMap<Atlas, { key: string; tex: THREE.DataTexture }>();
function seasonAtlasTex(a: Atlas): THREE.Texture {
  const on = a.pieces.filter((p) => p.on !== false);
  const key = P.tSeason + ':' + P.alphaCut + ':' + a.pieces.map((p) => (p.on !== false ? 1 : 0)).join('');
  const hit = seasonTexCache.get(a);
  if (hit && hit.key === key) return hit.tex;
  if (hit) hit.tex.dispose();
  const d = seasonPixels(a.flipped);
  const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, a.W, a.H, THREE.RGBAFormat);
  t.name = 'LeafSeason';
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = (a.tex as THREE.Texture).magFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  if (P.alphaCut > 0 && a.W * a.H <= 4096 * 4096) {
    (t as any).mipmaps = foliageMips(d, a.W, a.H, P.alphaCut, on);
    t.generateMipmaps = false;
  } else t.generateMipmaps = true;
  t.needsUpdate = true;
  seasonTexCache.set(a, { key, tex: t });
  return t;
}

/** RGBA pixels (sRGB bytes) recoloured into the current season. */
export function seasonPixels(px: Uint8Array | Uint8ClampedArray): Uint8Array {
  const d = new Uint8Array(px.length);
  for (let i = 0; i < px.length; i += 4) {
    const [r, g, b] = seasonPx(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255);
    d[i] = Math.round(r * 255);
    d[i + 1] = Math.round(g * 255);
    d[i + 2] = Math.round(b * 255);
    d[i + 3] = px[i + 3];
  }
  return d;
}

/** Seasonal leaves apply to trees with cards (bushes and grass stay as they are). */
const seasonOn = () => P.mode === 'tree' && P.tSeason !== 'summer' && P.tKind !== 'palm';

/*
 * Drawn branches, after ProcThreeTree / TreeGen Studio's sketch mode (MIT, SamG-Coder). P.tSketch
 * holds pen strokes drawn on the front view, in metres ([x0, y0, x1, y1, ...], y up from the ground).
 * A stroke starting near the ground is a trunk; any other hangs from the nearest earlier stroke.
 * Depth comes from tSketchDepth: each branch swings towards or away from the viewer as it reaches out.
 */
interface SketchBranch {
  path: THREE.Vector3[];
  parent: number;
  t: number;
  level: number;
  kids: boolean;
}
export function sketchBranches(levels = P.tLevels): SketchBranch[] {
  const S = (P.tSketch || []).filter((f) => f && f.length >= 4);
  if (!S.length) return [];
  const zr = new RNG(P.seed * 101 + 3);
  let top = 0;
  for (const f of S) for (let j = 1; j < f.length; j += 2) top = Math.max(top, f[j]);
  const tol = Math.max(0.35, top * 0.08);
  const out: SketchBranch[] = [];
  for (const f of S) {
    const raw: THREE.Vector2[] = [];
    for (let j = 0; j + 1 < f.length; j += 2) raw.push(new THREE.Vector2(f[j], f[j + 1]));
    const acc = [0];
    for (let j = 1; j < raw.length; j++) acc.push(acc[j - 1] + raw[j].distanceTo(raw[j - 1]));
    const L = acc[acc.length - 1];
    if (L < 0.05) continue;
    const n = Math.max(3, Math.round(L / clamp(L / 24, 0.08, 0.5)));
    const p2: THREE.Vector2[] = [];
    let k = 0;
    for (let i = 0; i <= n; i++) {
      const d = (i / n) * L;
      while (k < raw.length - 2 && acc[k + 1] < d) k++;
      const u = acc[k + 1] > acc[k] ? clamp((d - acc[k]) / (acc[k + 1] - acc[k]), 0, 1) : 0;
      p2.push(raw[k].clone().lerp(raw[k + 1], u));
    }
    const sw = zr.sym();
    // Nearest point on an earlier branch that can carry one more level (drawn on the same front
    // view, so compare x/y only)
    const nearest = (q0: THREE.Vector2) => {
      let pi = -1;
      let bd = Infinity;
      let t = 0;
      let y = 0;
      out.forEach((o, oi) => {
        if (o.level >= levels) return;
        o.path.forEach((q, m) => {
          const dd = Math.hypot(q.x - q0.x, q.y - q0.y);
          if (dd < bd) (bd = dd), (pi = oi), (t = m / (o.path.length - 1)), (y = q.y);
        });
      });
      return { pi, bd, t, y };
    };
    let nb = nearest(p2[0]);
    // Drawn tip first: a branch grows from the end that touches the tree
    if (p2[0].y >= tol && out.length) {
      const ne = nearest(p2[p2.length - 1]);
      if (ne.bd < nb.bd * 0.5) {
        p2.reverse();
        nb = ne;
      }
    }
    // A trunk drawn from the top down still stands on the ground
    if (p2[0].y >= tol && p2[p2.length - 1].y < tol && nb.bd > tol) p2.reverse();
    let parent = nb.pi;
    const bt = nb.t;
    const ground = p2[0].y < tol;
    // From the ground, it is a trunk unless it clearly starts on a branch above the ground
    if (ground && (nb.bd > tol || nb.y < tol)) parent = -1;
    // Palms and single-level trees: off-ground strokes have nothing to grow from
    if (!ground && parent < 0 && levels === 0) continue;
    let path: THREE.Vector3[];
    let level = 0;
    if (parent < 0) {
      // A trunk: stands on the ground, leans only as drawn
      const dy = p2[0].y;
      path = p2.map((q) => V(q.x, q.y - dy, 0));
    } else {
      const o = out[parent];
      level = Math.min(levels, o.level + 1);
      const at = (() => {
        const x = bt * (o.path.length - 1);
        const i = Math.min(Math.floor(x), o.path.length - 2);
        return o.path[i].clone().lerp(o.path[i + 1], x - i);
      })();
      const dz = P.tSketchDepth * (Math.sign(sw) || 1) * (0.35 + 0.65 * Math.abs(sw));
      const sh = V(at.x - p2[0].x, at.y - p2[0].y, 0);
      path = p2.map((q) => V(q.x + sh.x, q.y + sh.y, at.z + Math.abs(q.x - p2[0].x) * dz));
      path[0].copy(at);
    }
    out.push({ path, parent, t: bt, level, kids: false });
  }
  for (const o of out) if (o.parent >= 0) out[o.parent].kids = true;
  return out;
}

/** The forked dome skeleton for the current settings, its crown spaced by the size of a clump. */
function orchardOf() {
  const kit = activeKit();
  // A young one is the same shape, smaller and thinner (applyAge would leave a trunk without its crown)
  const age = clamp(P.tAge ?? 1, 0.05, 1);
  const k = lerp(0.35, 1, age);
  return orchardSkeleton({
    seed: P.seed,
    forkY: P.tTrunkLen * k,
    trunkRad: P.tTrunkRad * k * Math.sqrt(k),
    flare: P.tFlare,
    clumps: P.tC1,
    clumpR: (kit ? clumpHalfWidth(kit) * P.kitClumpSize : P.tBlobSize * 1.45) * k,
    gnarl: P.tGnarl,
    roots: P.tRoots,
    rootLen: P.tRootLen,
    rootThick: P.tRootThick,
    rootSpread: P.tRootSpread,
  });
}

export function genTree(rng: RNG) {
  const branches: BranchSpec[] = [];
  const cards: CardSpec[] = [];
  const roots: BranchSpec[] = [];
  if (P.kitTrunk === 'modelled') {
    const kit = activeKit();
    const model = kit && modelledTrunk(kit, P.seed, P.tTrunkLen * lerp(0.35, 1, clamp(P.tAge ?? 1, 0.05, 1)),
      kitShape() === 'tree' ? P.kitBranchClumps : 0);
    if (model) {
      // Skeleton paths are for crown placement, wind and graph outputs only.
      // The bark mesh itself is the original model and never follows these lines.
      for (const tip of model.tips) {
        branches.push({ pts: [V(), tip], rad: [P.tTrunkRad, P.tTrunkRad * 0.2],
          length: tip.length(), level: 0, crown: true, lim: -1, d0: 0, ld0: 0 });
      }
      const bounds = new THREE.Box3().setFromPoints(model.tips);
      return { branches, cards, roots, center: bounds.getCenter(V()), radii: bounds.getSize(V()).multiplyScalar(0.5).max(V(0.2,0.2,0.2)),
        orchard: false, modelled: model.trunk };
    }
  }
  const kids = [P.tC1, P.tC2, P.tC3];
  const palm = P.tKind === 'palm';
  const levels = palm ? 0 : P.tLevels;
  const radCrv = !crvConst(P.tCrvRadius, 1);
  const angCrv = !crvConst(P.tCrvAngle, 1);
  const krng = new RNG(P.seed * 53 + 3);
  const light = P.tPhoto > 0 ? lightDir() : null;
  const phase = ((P.seed * 0.6180339) % 1) * Math.PI * 2;
  const bendH = V(Math.cos(P.tBendDir * DEG), 0, Math.sin(P.tBendDir * DEG));
  const wobH = V(Math.cos(phase), 0, Math.sin(phase));

  let limbs = 0;
  // Dead stubs: their own stream, so the rest of the tree does not change with the slider.
  const srng = new RNG(P.seed * 71 + 5);
  // `from` carries the wind path data from the parent. It never touches the RNG streams.
  function grow(
    start: THREE.Vector3,
    dir: THREE.Vector3,
    length: number,
    radius: number,
    level: number,
    weldR = 0,
    from: { d: number; lim: number; ld: number; par?: BranchSpec; pt?: number } | null = null,
    /** A drawn branch: its path, and whether drawn branches grow from it (then it sprouts no generated ones) */
    drawn: { path: THREE.Vector3[]; kids: boolean; rad?: number[]; crown?: boolean } | null = null
  ) {
    const dSeg = realDetail();
    const minSeg = level === 0 ? 3 : 2;
    // Mesh resolution: only re-tessellates the path below, so it never changes the tree's shape.
    const segsRaw = drawn
      ? drawn.path.length - 1
      : P.tSegPerM > 0
        ? length * P.tSegPerM * Math.pow(P.tSegPerMDecay, level)
        : P.tSegs * Math.pow(0.7, level);
    const rawSegs = drawn ? segsRaw : Math.max(minSeg, Math.round(segsRaw * detailK));
    const segs = !drawn && dSeg < 1 ? Math.max(minSeg, Math.round(rawSegs * lerp(0.25, 1, dSeg))) : rawSegs;
    // Shape resolution: the random walk always takes the same number of steps (and RNG draws),
    // whatever the segment settings are.
    // (Older saves that used segments per metre keep their walk: one step per segment.)
    const steps = drawn
      ? drawn.path.length - 1
      : P.tPathLegacy
        ? Math.max(3, Math.round(segsRaw))
        : Math.max(3, Math.round(Math.max(3, P.tPathSteps) * Math.pow(0.7, level)));
    const pts = [start.clone()];
    const d = dir.clone().normalize();
    const p = start.clone();
    const step = length / steps;
    const droop = level > 0 && level === levels ? P.tTwigDroop : 0;
    const grav = (P as any)['tGrav' + Math.min(level, 3)] as number;
    let bw: number[] | null = null;
    let bsum = 0;
    let bcum = 0;
    let boff = 0;
    if (level === 0 && P.tBend !== 0) {
      bw = [];
      for (let i = 1; i <= steps; i++) {
        const w = Math.exp(-Math.pow(((i - 0.5) / steps - P.tBendAt) / 0.25, 2));
        bw.push(w);
        bsum += w;
      }
    }
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (drawn) {
        pts.push(drawn.path[i].clone());
        continue;
      }
      if (level === 0) d.addScaledVector(randUnit(rng), P.tTrunkGnarl).lerp(UP, palm ? 0.05 : 0.08);
      else d.addScaledVector(randUnit(rng), P.tGnarl).addScaledVector(UP, P.tUpPull - droop);
      if (grav) level === 0 ? d.lerp(UP, grav) : d.addScaledVector(UP, grav);
      if (light) d.lerp(light, P.tPhoto * 0.06 * (level > 0 ? 1 : 0.35));
      if (level > 0 && P.tKinks > 0 && P.tKinkAmt > 0) {
        for (let kk = 0; kk < P.tKinks; kk++) {
          if (i === Math.round((steps * (kk + 1)) / (P.tKinks + 1))) {
            d.addScaledVector(randUnit(krng), P.tKinkAmt * 0.9);
            break;
          }
        }
      }
      d.normalize();
      p.addScaledVector(d, step);
      if (bw || P.tWobbleAmt > 0) {
        const q = p.clone();
        if (bw) {
          bcum += bw[i - 1] / bsum;
          boff += step * Math.sin(P.tBend * DEG * bcum);
          q.addScaledVector(bendH, boff);
        }
        if (P.tWobbleAmt > 0 && level === 0) {
          q.addScaledVector(wobH, P.tWobbleAmt * length * 0.5 * Math.sin(Math.PI * 2 * P.tWobbleFreq * t) * Math.min(1, t * 4));
        }
        pts.push(q);
      } else {
        pts.push(p.clone());
      }
    }
    // Radius is a function of position along the branch, so it can be evaluated at any resolution.
    const weld = weldR > 0 && level > 0;
    const weldK = weld ? Math.min(3, (weldR * 0.95) / Math.max(radius, 1e-4)) : 1;
    const radAt = (t: number) => {
      let r = radius * lerp(1, P.tTaper, t);
      if (level === 0) {
        if (P.tTaperPow !== 1) r = radius * lerp(1, P.tTaper, Math.pow(t, P.tTaperPow));
      } else if (P.tBrTaperPow !== 1 || P.tBrTipMul !== 1) {
        r = radius * lerp(1, P.tTaper * P.tBrTipMul, Math.pow(t, P.tBrTaperPow));
      }
      if (!drawn && level === 0 && P.tSnapTop > 0 && t > 0.65) {
        r = lerp(r, Math.max(r, radius * 0.42), P.tSnapTop * smooth01(0.65, 1, t));
      }
      if (level === 0 && P.tFlare > 0) r *= 1 + P.tFlare * Math.pow(Math.max(0, 1 - t * 4), 3);
      if (level === 0 && radCrv) r *= crv(P.tCrvRadius, t);
      if (weld) r *= 1 + P.tWeld * (weldK - 1) * Math.pow(Math.max(0, 1 - t * 5), 2);
      return r;
    };
    const crad = drawn?.rad?.slice() ?? pts.map((_, i) => radAt(i / steps));
    let rpts = pts;
    let rad = crad;
    if (segs !== steps) {
      rpts = resamplePath(pts, segs);
      rad = rpts.map((_, i) => radAt(i / segs));
    }
    const br: BranchSpec = {
      pts: rpts,
      rad,
      level,
      length,
      cpts: pts,
      crad,
      d0: from ? from.d : 0,
      lim: level === 0 ? -1 : level === 1 ? limbs++ : from ? from.lim : -1,
      ld0: level <= 1 || !from ? 0 : from.ld,
      par: from?.par,
      pt: from?.pt,
    };
    if (level === 0 && P.tSnapTop > 0) br.snapped = true;
    if (!drawn && level >= 1 && P.tDeadLow > 0) {
      if (level === 1 ? (from?.pt ?? 1) < P.tDeadLow : !!from?.par?.bare) br.bare = true;
    }
    if (drawn) br.drawn = true;
    if (drawn?.crown) br.crown = true;
    if (drawn) br.stub = false;
    else if (br.bare && P.tStubs > 0 && srng.next() < Math.min(0.95, P.tStubs * 0.95)) br.stub = true;
    else if (!br.bare && level >= 1 && level <= 2 && srng.next() < P.tStubs * 0.45) br.stub = true;
    branches.push(br);
    if (level < levels && !drawn?.kids) {
      const n = kids[level] || 0;
      const cl = level + 1;
      const st = P.tChildStart + (cl === 2 ? P.tStart2 : cl === 3 ? P.tStart3 : 0);
      let en = (P as any)['tEnd' + cl] as number;
      if (level === 0 && P.tSnapTop > 0) en = Math.min(en, 1 - P.tSnapTop * 0.22);
      const lenMul = cl === 2 ? P.tLenRatio2 : cl === 3 ? P.tLenRatio3 : 1;
      const radMul = cl === 2 ? P.tRadRatio2 : cl === 3 ? P.tRadRatio3 : 1;
      const angAdd = cl === 2 ? P.tAngle2 : cl === 3 ? P.tAngle3 : 0;
      const W = Math.max(2, Math.round(P.tWhorl));
      const ng = Math.ceil(n / W);
      for (let k = 0; k < n; k++) {
        let t = clamp(st + (en - st) * ((k + 0.2 + rng.next() * 0.6) / n), 0, 0.97);
        if (P.tPhyllo === 'whorled') t = clamp(st + (en - st) * ((Math.floor(k / W) + 0.5) / ng), 0, 0.97);
        const s = sampleBranch(br, t);
        const jit = rng.sym() * 0.4;
        const phi =
          P.tPhyllo === 'spiral'
            ? k * 2.39996 + jit
            : P.tPhyllo === 'alternate'
              ? k * Math.PI + jit * 0.3
              : P.tPhyllo === 'opposite'
                ? (Math.floor(k / 2) * Math.PI) / 2 + (k % 2) * Math.PI + jit * 0.2
                : Math.floor(k / W) * 0.9 + ((k % W) * Math.PI * 2) / W + jit * 0.15;
        const perp = perpAt(s.T, phi);
        const lt = (t - st) / Math.max(1e-3, 1 - st);
        let a = (P.tAngle + angAdd + rng.sym() * P.tAngleVar) * DEG;
        if (angCrv) a *= crv(P.tCrvAngle, lt);
        const cd = s.T.clone().multiplyScalar(Math.cos(a)).addScaledVector(perp, Math.sin(a)).normalize();
        const lf = level === 0 ? Math.max(0.1, shapeFactor(lt)) : 1 - 0.5 * t;
        let cl2 = length * P.tLenRatio * lf * rng.jitter(1, 0.2);
        if (lenMul !== 1) cl2 *= lenMul;
        let cr = Math.min(s.r * 0.85, radius * P.tRadRatio * (0.5 + 0.5 * lf));
        if (radMul !== 1) cr = Math.min(s.r * 0.85, radius * P.tRadRatio * (0.5 + 0.5 * lf) * radMul);
        let sp = s.p;
        if (P.tWeld > 0) sp = s.p.clone().addScaledVector(cd, -s.r * P.tWeld * 0.6);
        grow(sp, cd, cl2, Math.max(cr, 0.004), level + 1, P.tWeld > 0 ? s.r : 0, {
          d: br.d0! + t * length,
          lim: br.lim!,
          ld: br.ld0! + t * length,
          par: br,
          pt: t,
        });
      }
    }
    const isTip = level === levels || !!drawn?.crown;
    const isParent = P.tLeavesOnParent && level === levels - 1 && level > 0;
    if (!palm && P.tLeaves > 0 && !br.bare && (isTip || isParent)) {
      const d = realDetail();
      const effDens = d < 1 ? Math.max(0.05, P.tLeafDensity * lerp(0.12, 1, d * d)) : P.tLeafDensity;
      const n =
        d < 1
          ? Math.max(isTip ? 1 : 0, Math.round(P.tLeaves * (isTip ? 1 : 0.5) * effDens))
          : Math.round(P.tLeaves * (isTip ? 1 : 0.5) * P.tLeafDensity);
      const sizeScale = d < 1 ? Math.min(2.6, Math.sqrt(P.tLeafDensity / effDens)) : 1;
      for (let k = 0; k < n; k++) {
        const tip = k === 0 && isTip;
        const t = tip ? 1 : lerp(P.tLeafStart, 1, rng.next());
        const s = sampleBranch(br, t);
        const a = tip ? rng.range(0, 15) * DEG : (P.tLeafAngle + rng.sym() * 20) * DEG;
        const ld = s.T.clone().multiplyScalar(Math.cos(a)).addScaledVector(perpAt(s.T, rng.next() * Math.PI * 2), Math.sin(a)).normalize();
        if (P.tLeafHang > 0) ld.lerp(V(0, -1, 0), P.tLeafHang * rng.range(0.7, 1)).normalize();
        cards.push({
          br,
          bt: t,
          base: s.p,
          dir: ld,
          roll: rng.next() * Math.PI * 2,
          h: (P.tLeafSize / Math.sqrt(P.tLeafDensity)) * sizeScale * rng.jitter(1, P.tLeafVar),
          w: P.tLeafWidth,
          tint: cardTint(rng),
          pr: rng.next(),
          rnd: rng.next(),
        });
      }
    }
    return br;
  }

  const sketch = sketchBranches(levels);
  const orchard = !palm && !sketch.length && P.tHabit === 'orchard' ? orchardOf() : null;
  const nT = sketch.length || orchard ? 0 : Math.max(1, Math.round(P.tTrunks));
  const az0 = sketch.length || orchard ? 0 : rng.next() * Math.PI * 2;
  const crng = new RNG(P.seed * 97 + 13);
  const tops: BranchSpec[] = [];
  // Drawn branches (pen): each grows as drawn; generated branches grow from the ones nothing was drawn on
  const made: BranchSpec[] = [];
  for (const sb of sketch) {
    const par = sb.parent >= 0 ? made[sb.parent] : null;
    let len = 0;
    for (let i = 1; i < sb.path.length; i++) len += sb.path[i].distanceTo(sb.path[i - 1]);
    let radius = P.tTrunkRad;
    if (par) {
      const at = sampleBranch(par, sb.t);
      // The parent's base radius without the trunk flare, as generated limbs use
      const r0 = par.level === 0 ? par.rad[0] / (1 + Math.max(0, P.tFlare)) : par.rad[0];
      radius = Math.max(0.004, Math.min(at.r * 0.85, r0 * P.tRadRatio * (1 - 0.5 * sb.t)));
    }
    const dir = sb.path[1].clone().sub(sb.path[0]).normalize();
    const from = par ? { d: par.d0! + sb.t * par.length, lim: par.lim!, ld: par.ld0! + sb.t * par.length, par, pt: sb.t } : null;
    const br = grow(sb.path[0], dir, len, radius, sb.level, 0, from, { path: sb.path, kids: sb.kids });
    made.push(br);
    if (!par) tops.push(br);
  }
  // Forked dome habit: its limbs are grown like drawn ones
  for (const L of orchard?.limbs ?? []) {
    const par = L.parent >= 0 ? made[L.parent] : null;
    let len = 0;
    for (let i = 1; i < L.path.length; i++) len += L.path[i].distanceTo(L.path[i - 1]);
    const from = par ? { d: par.d0! + L.t * par.length, lim: par.lim!, ld: par.ld0! + L.t * par.length, par, pt: L.t } : null;
    const dir = L.path[1].clone().sub(L.path[0]).normalize();
    const br = grow(L.path[0], dir, len, L.rad[0], L.level, 0, from, { path: L.path, rad: L.rad, kids: true, crown: L.crown });
    br.joint = { at: L.at, split: L.split };
    br.tuck = L.tuck;
    made.push(br);
    if (!par) tops.push(br);
  }
  for (let i = 0; i < nT; i++) {
    const az = az0 + (i * Math.PI * 2) / nT + (nT > 1 ? rng.sym() * 0.4 : 0);
    const tilt = P.tTrunkSpread * DEG * (nT > 1 ? rng.range(0.6, 1) : 1);
    const horiz = V(Math.cos(az), 0, Math.sin(az));
    const dir = UP.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(horiz, Math.sin(tilt));
    let start = nT > 1 ? horiz.clone().multiplyScalar(P.tTrunkRad * 0.9) : V();
    let hMul = 1;
    if (nT > 1 && P.tClumpR > 0) {
      // A clump (bamboo): trunks spread over a disc, younger ones shorter. Own stream, so the
      // rest of the tree keeps its shape.
      const ca = crng.next() * Math.PI * 2;
      start = V(Math.cos(ca), 0, Math.sin(ca)).multiplyScalar(Math.max(P.tTrunkRad * 0.9, P.tClumpR * Math.sqrt(crng.next())));
      hMul = lerp(0.6, 1, Math.sqrt(crng.next()));
    }
    const br = grow(
      start,
      dir,
      P.tTrunkLen * (nT > 1 ? rng.range(0.8, 1) : 1) * hMul,
      P.tTrunkRad * (nT > 1 ? rng.range(0.8, 1) : 1),
      0
    );
    tops.push(br);
  }
  for (const r of orchard?.roots ?? []) roots.push({ pts: r.path, rad: r.rad, level: 1, length: r.path[0].distanceTo(r.path[r.path.length - 1]), root: true });
  if (P.tRoots > 0 && !orchard) {
    const rr = new RNG(P.seed * 61 + 9);
    const nR = Math.round(P.tRoots);
    for (const tb of tops) {
      const cr = tb.crad || tb.rad;
      const Rb = cr[0];
      const R0 = cr[Math.min(3, cr.length - 1)];
      const base = tb.pts[0];
      const az0r = rr.next() * Math.PI * 2;
      for (let k = 0; k < nR; k++) {
        const az = az0r + (k * Math.PI * 2) / nR + rr.sym() * 0.35 * P.tRootSpread;
        const len = R0 * P.tRootLen * rr.range(0.7, 1.2);
        const th = R0 * P.tRootThick * rr.range(0.75, 1.15);
        const dir = V(Math.cos(az), 0, Math.sin(az));
        const side = V(-dir.z, 0, dir.x);
        const sw = rr.sym() * P.tRootSpread * 0.6;
        const y0 = Math.max(th * 1.2, R0 * 0.35);
        const S = 8;
        const pts: THREE.Vector3[] = [];
        const rad: number[] = [];
        for (let i = 0; i <= S; i++) {
          const t = i / S;
          const out = Rb * 0.55 + len * t;
          const y = base.y + y0 * Math.pow(1 - t, 2) - th * 0.9 * t * t * t;
          pts.push(
            base
              .clone()
              .addScaledVector(dir, out)
              .addScaledVector(side, sw * len * t * t * 0.5 + Math.sin(t * 5 + k) * 0.08 * len * P.tRootSpread * t)
          );
          pts[i].y = y;
          rad.push(Math.max(0.004, th * (1.25 - 1.1 * Math.pow(t, 0.8))));
        }
        roots.push({ pts, rad, level: 1, length: len, root: true });
      }
    }
  }
  if (palm) {
    for (const br of tops) {
      const top = br.pts[br.pts.length - 1];
      const n = Math.max(1, Math.round(P.tFronds));
      for (let k = 0; k < n; k++) {
        const phi = k * 2.39996 + rng.sym() * 0.3;
        const horiz = V(Math.cos(phi), 0, Math.sin(phi));
        const rise = clamp(P.tFrondRise + lerp(-25, 25, k / n) + rng.sym() * 10, -80, 80) * DEG;
        const dir = horiz.clone().multiplyScalar(Math.cos(rise)).addScaledVector(UP, Math.sin(rise)).normalize();
        const side = V().crossVectors(horiz, UP).normalize();
        const len = P.tFrondLen * rng.jitter(1, 0.15) * lerp(1, 0.7, k / n);
        cards.push({
          base: top.clone().addScaledVector(horiz, br.rad[br.rad.length - 1] * 0.5),
          dir,
          side,
          bend: P.tFrondDroop * DEG * rng.jitter(1, 0.25) * lerp(1.1, 0.7, k / n),
          segs: realDetail() < 1 ? Math.max(2, Math.round(P.tFrondSegs * lerp(0.3, 1, realDetail()))) : P.tFrondSegs,
          h: len,
          w: P.tLeafWidth,
          tint: cardTint(rng),
          pr: rng.next(),
          rnd: k < n * 0.35 ? 0 : rng.next(),
        });
      }
    }
  }
  if (P.tStubs > 0) applyStubs(branches, cards, srng);
  const age = clamp(P.tAge ?? 1, 0.05, 1);
  if (age < 1 && !orchard) applyAge(branches, cards, roots, age);
  const box = new THREE.Box3();
  for (const c of cards) box.expandByPoint(c.base.clone().addScaledVector(c.dir, c.h * 0.5));
  let center = V(0, P.tTrunkLen * 0.7, 0);
  let radii = V(1, 1, 1);
  if (cards.length) {
    center = box.getCenter(V());
    radii = box.getSize(V()).multiplyScalar(0.5).max(V(0.2, 0.2, 0.2));
  }
  if (!palm && P.tLeaves > 0 && P.tFill > 0 && cards.length) {
    const frng = new RNG(P.seed * 3 + 7);
    const nFillBase = age < 1 ? Math.round(P.tFill * age) : P.tFill;
    const nFill = realDetail() < 1 ? Math.round(nFillBase * realDetail()) : nFillBase;
    for (let i = 0; i < nFill; i++) {
      const u = randUnit(frng);
      const pos = center.clone().add(u.clone().multiply(radii).multiplyScalar(frng.range(0.15, 0.65)));
      const dir = randUnit(frng).lerp(u, 0.6).normalize();
      cards.push({
        base: pos.addScaledVector(dir, -P.tLeafSize * 0.6),
        dir,
        roll: frng.next() * Math.PI * 2,
        h: P.tLeafSize * frng.range(1.4, 1.9) * (age < 1 ? lerp(0.5, 1, age) : 1),
        w: P.tLeafWidth,
        tint: cardTint(frng),
        pr: frng.next(),
        rnd: 0,
        fill: true,
      });
    }
  }
  if (P.tSeason !== 'summer' && !palm) seasonCards(cards);
  return { branches, cards, roots, center, radii, orchard: !!orchard, modelled: null };
}

const alphaTabs = new WeakMap<Piece, { cut: number; a: Atlas; B: number; mn: number[]; mx: number[] }>();
function alphaBands(atlas: Atlas, pc: Piece) {
  const cut = Math.round(P.alphaCut * 255);
  let e = alphaTabs.get(pc);
  if (e && e.cut === cut && e.a === atlas) return e;
  const B = 48;
  const mn = new Array<number>(B).fill(Infinity);
  const mx = new Array<number>(B).fill(-Infinity);
  const { x0, x1, y0, y1 } = pc;
  const W = atlas.W;
  const d = atlas.data;
  const wpx = Math.max(1, x1 - x0);
  const hpx = Math.max(1, y1 - y0);
  for (let y = y0; y < y1; y++) {
    const b = Math.min(B - 1, Math.floor(((y1 - 1 - y) / hpx) * B));
    for (let x = x0; x < x1; x++) {
      if (d[(y * W + x) * 4 + 3] >= cut) {
        const u = ((x + 0.5 - x0) / wpx) * 2 - 1;
        if (u < mn[b]) mn[b] = u;
        if (u > mx[b]) mx[b] = u;
      }
    }
  }
  e = { cut, a: atlas, B, mn, mx };
  alphaTabs.set(pc, e);
  return e;
}

function alphaExt(atlas: Atlas, pc: Piece, R: number): [number, number][] {
  const e = alphaBands(atlas, pc);
  const B = e.B;
  const out: [number, number][] = [];
  for (let i = 0; i < R; i++) {
    const t = i / (R - 1);
    const lo = Math.max(0, t - 0.5 / (R - 1) - 0.5 / B);
    const hi = Math.min(1, t + 0.5 / (R - 1) + 0.5 / B);
    let L = Infinity;
    let Rr = -Infinity;
    for (let b = Math.floor(lo * B); b <= Math.min(B - 1, Math.ceil(hi * B) - 1); b++) {
      if (e.mn[b] <= e.mx[b]) {
        L = Math.min(L, e.mn[b]);
        Rr = Math.max(Rr, e.mx[b]);
      }
    }
    out.push(L > Rr ? [0, 0] : [Math.max(-1, L - 0.03), Math.min(1, Rr + 0.03)]);
  }
  return out;
}

const cardsCustom = () =>
  (P.cShape !== 'quad' && !(P.cShape === 'mesh' && !state.leafMesh)) ||
  P.cSegsL > 1 ||
  P.cSegsW > 1 ||
  P.cCurl !== 0 ||
  P.cCurlW !== 0 ||
  P.cTwist !== 0 ||
  P.cSag !== 0 ||
  P.cPivot !== 0 ||
  P.cOrient !== 'outward' ||
  P.cNormals !== 'blend';

function addCardX(
  mb: MeshBuilder,
  c: CardSpec,
  base0: THREE.Vector3,
  pc: Piece,
  h: number,
  w: number,
  lod: number,
  col: THREE.Color,
  ctx: {
    center: THREE.Vector3;
    fold: number;
    cross: boolean;
    atlas: Atlas;
    enAt: (q: THREE.Vector3) => THREE.Vector3;
    vc: (q: THREE.Vector3, c: THREE.Color) => THREE.Color;
  }
) {
  const { center, fold, cross, atlas, enAt, vc } = ctx;
  const jf = (k: number) => 1 + P.cVar * (hashV(c.base, k) * 2 - 1);
  const d = realDetail();
  const lk = [1, 0.6, 0.35][lod] * (d < 1 ? lerp(0.25, 1, d) : 1);
  const segsL = Math.max(1, Math.round(P.cSegsL * lk * detailK));
  const segsW = Math.max(1, Math.round(P.cSegsW * lk * detailK));
  let R = segsL + 1;
  let ext: ((i: number) => [number, number]) | null = null;
  if (P.cShape === 'alpha') {
    R = Math.max(R, Math.round((P.cShapeN * [1, 0.7, 0.5][lod] * detailK) / 2));
    const tab = alphaExt(atlas, pc, R);
    ext = (i) => tab[i];
  } else if (P.cShape === 'diamond') {
    R = Math.max(3, R);
    if (R % 2 === 0) R++;
    ext = (i) => {
      const hw = 1 - Math.abs((2 * i) / (R - 1) - 1);
      return [-hw, hw];
    };
  }
  const curl = P.cCurl * DEG * jf(1);
  const curlW = P.cCurlW * jf(3);
  const twist = P.cTwist * DEG * jf(4);
  const sagA = P.cSag * DEG * jf(2) * (1 - 0.7 * Math.abs(c.dir.y));
  const th = (t: number) => curl * t + sagA * Math.pow(t, 2.5);
  // A folded card needs a centre column, so width segments count per side when folded.
  const cols = fold > 0 ? 2 * segsW + 1 : segsW + 1;
  const planes = [c.side ? c.side.clone() : perpAt(c.dir, c.roll || 0)];
  if ((cross || P.cOrient === 'cross') && lod < 2 && !c.shell) planes.push(V().crossVectors(planes[0], c.dir).normalize());
  const mid = base0.clone().addScaledVector(c.dir, h / 2);
  for (let side of planes) {
    side = side.clone();
    const gn = V().crossVectors(side, c.dir).normalize();
    let flip: boolean;
    if (P.cOrient === 'up') flip = Math.abs(gn.y) > 1e-3 ? gn.y < 0 : gn.dot(mid.clone().sub(center)) < 0;
    else if (P.cOrient === 'random') flip = hashV(c.base, 6) > 0.5;
    else flip = gn.dot(mid.clone().sub(center)) < 0;
    if (flip) {
      side.negate();
      gn.negate();
    }
    const tst = c.dir.clone().applyAxisAngle(side, 0.1);
    const sgn = tst.y < c.dir.y ? 1 : -1;
    const rows: [THREE.Vector3, THREE.Vector3, number][] = [];
    const p = base0.clone();
    const d = c.dir.clone();
    for (let i = 0; i < R; i++) {
      const t = i / (R - 1);
      rows.push([p.clone(), d.clone(), t]);
      if (i < R - 1) {
        const a = sgn * (th((i + 1) / (R - 1)) - th(t));
        d.applyAxisAngle(side, a / 2);
        const seg = h / (R - 1);
        const chord = Math.abs(a) > 1e-4 ? (seg * Math.sin(a / 2)) / (a / 2) : seg;
        p.addScaledVector(d, chord);
        d.applyAxisAngle(side, a / 2);
      }
    }
    const wd = rows.map((_, i) => (ext ? ext(i)[1] - ext(i)[0] : 2));
    for (const back of P.backfaces ? [false, true] : [false]) {
      const b0 = mb.count;
      rows.forEach(([rp, rd, t], i) => {
        const sd = twist ? side.clone().applyAxisAngle(rd, twist * t) : side;
        const fn = V().crossVectors(sd, rd).normalize();
        const n0 = back ? fn.clone().negate() : fn;
        const v = lerp(pc.v0, pc.v1, t);
        const [L, Rr] = ext ? ext(i) : [-1, 1];
        for (let j = 0; j < cols; j++) {
          const x = lerp(L, Rr, j / (cols - 1));
          const q = rp.clone().addScaledVector(sd, (x * w) / 2);
          if (fold > 0) q.addScaledVector(fn, w * fold * Math.max(0, 1 - Math.abs(x)));
          if (curlW) q.addScaledVector(fn, w * curlW * 0.5 * (x * x - 0.33));
          const en = enAt(q);
          const nrm =
            P.cNormals === 'flat'
              ? n0
              : P.cNormals === 'sphere'
                ? en
                : P.cNormals === 'up'
                  ? n0.clone().lerp(UP, P.roundness).normalize()
                  : n0.clone().lerp(en, P.roundness).normalize();
          mb.vert(q, nrm, lerp(pc.u0, pc.u1, (x + 1) / 2), v, vc(q, col));
        }
      });
      for (let i = 0; i < R - 1; i++) {
        const w0 = wd[i] > 1e-4;
        const w1 = wd[i + 1] > 1e-4;
        if (!w0 && !w1) continue;
        for (let j = 0; j < cols - 1; j++) {
          const a = b0 + i * cols + j;
          const b = a + 1;
          const cc = b0 + (i + 1) * cols + j + 1;
          const d2 = b0 + (i + 1) * cols + j;
          if (back) {
            if (w0) mb.tri(a, cc, b);
            if (w1) mb.tri(a, d2, cc);
          } else {
            if (w0) mb.tri(a, b, cc);
            if (w1) mb.tri(a, cc, d2);
          }
        }
      }
    }
  }
}

function buildCards(
  cards: CardSpec[],
  center: THREE.Vector3,
  radii: THREE.Vector3,
  lod: number,
  pieces: Piece[],
  mat: THREE.Material,
  name: string,
  hull: CanopyHull | null = null,
  sink?: (THREE.Mesh | null)[]
) {
  const keep = [1, 0.5, 0.25][lod];
  // Custom leaf model on the ordinary leaf cards (fill, shell and bent strip cards stay cards)
  let lt = sink && P.cShape === 'mesh' && state.leafMesh ? leafTemplateFor(state.leafMesh) : null;
  // A heavy model on thousands of cards would build millions of triangles: stay with cards then
  if (lt && (lt.idx.length / 3) * cards.length * keep > LEAF_MESH_BUDGET) {
    if (lod === 0) note(`Leaf model too heavy for ${cards.length} leaves (over ${LEAF_MESH_BUDGET / 1e6}M triangles): showing cards`);
    lt = null;
  }
  const lm = lt ? new MeshBuilder(true) : null;
  const enAt = canopyNormalFn(center, radii, hull);
  const aoAt = canopyAOFn(center, radii, hull);
  const perV = !!P.cAOVert;
  const vcol = new THREE.Color();
  const vc = (q: THREE.Vector3, c: THREE.Color) => (perV ? vcol.copy(c).multiplyScalar(aoAt(q)) : c);
  const grow = Math.pow(1 / keep, 0.5);
  const mb = new MeshBuilder(true);
  const tint = new THREE.Color(P.tint);
  const col = new THREE.Color();
  const d = realDetail();
  const fold = d <= 0.35 ? 0 : P.mode === 'bush' ? P.bFold : P.tFold;
  const cross = P.mode === 'bush' ? P.bCross : P.tCross;
  const custom = cardsCustom();
  const atlas = curAtlas();
  for (const c of cards) {
    const pc = pickPiece(pieces, c.pr);
    if (c.rnd * (P.clumpOn && P.clumpLodBest ? 1 - 0.5 * (pc.q || 0) : 1) > keep) continue;
    const strip = !!c.bend;
    const segs = strip ? Math.max(1, Math.round((c.segs || 1) * detailK) >> lod) : 1;
    const h = c.h * (strip ? 1 : grow) * (pc.size ?? 1);
    const w = h * pc.aspect * (c.w || 1) * (strip ? Math.sqrt(grow) : 1) * (pc.width ?? 1);
    const side0 = c.side ? c.side.clone() : perpAt(c.dir, c.roll || 0);
    const planes = [side0];
    if (cross && !strip && !c.shell && lod < 2) planes.push(V().crossVectors(side0, c.dir).normalize());
    const base0 = custom && !strip && P.cPivot !== 0 ? c.base.clone().addScaledVector(c.dir, -h * P.cPivot) : c.base;
    const mid = base0.clone().addScaledVector(c.dir, h / 2);
    col.copy(c.tint).multiply(tint).multiplyScalar((perV ? 1 : aoAt(mid)) * (c.fill ? 0.8 : 1));
    if (lt && !strip && !c.fill && !c.shell) {
      placeLeaf(lm!, lt, c, base0, h, col, center, vc);
      continue;
    }
    if (custom && !strip) {
      addCardX(mb, c, base0, pc, h, w, lod, col, { center, fold, cross, atlas, enAt, vc });
      continue;
    }
    const cols: [number, number][] =
      fold > 0 && !strip
        ? [
            [-1, pc.u0],
            [0, (pc.u0 + pc.u1) / 2],
            [1, pc.u1],
          ]
        : [
            [-1, pc.u0],
            [1, pc.u1],
          ];
    const nc = cols.length;
    for (let side of planes) {
      side = side.clone();
      let gn = V().crossVectors(side, c.dir).normalize();
      if (!strip && gn.dot(mid.clone().sub(center)) < 0) {
        side.negate();
        gn.negate();
      }
      let sgn = 1;
      if (strip) {
        const tst = c.dir.clone().applyAxisAngle(side, 0.1);
        sgn = tst.y < c.dir.y ? 1 : -1;
      }
      const rows: [THREE.Vector3, THREE.Vector3][] = [];
      const p = c.base.clone();
      const d = c.dir.clone();
      const bendVal = c.bend || 0;
      const dA = strip ? bendVal / segs : 0;
      const chord = strip && bendVal > 1e-4 ? 2 * (h / bendVal) * Math.sin(dA / 2) : h / segs;
      for (let i = 0; i <= segs; i++) {
        rows.push([p.clone(), d.clone()]);
        if (i < segs) {
          if (strip) d.applyAxisAngle(side, (sgn * dA) / 2);
          p.addScaledVector(d, chord);
          if (strip) d.applyAxisAngle(side, (sgn * dA) / 2);
        }
      }
      for (const back of P.backfaces ? [false, true] : [false]) {
        const b0 = mb.count;
        rows.forEach(([rp, rd], i) => {
          const fn = V().crossVectors(side, rd).normalize();
          const n = back ? fn.clone().negate() : fn;
          const v = lerp(pc.v0, pc.v1, i / segs);
          for (const [x, u] of cols) {
            const q = rp.clone().addScaledVector(side, (x * w) / 2);
            if (x === 0) q.addScaledVector(fn, w * fold);
            const en = enAt(q);
            mb.vert(q, n.clone().lerp(en, P.roundness).normalize(), u, v, vc(q, col));
          }
        });
        for (let i = 0; i < segs; i++) {
          for (let j = 0; j < nc - 1; j++) {
            const a = b0 + i * nc + j;
            const b = a + 1;
            const cc = b0 + (i + 1) * nc + j + 1;
            const d2 = b0 + (i + 1) * nc + j;
            if (back) {
              mb.tri(a, cc, b);
              mb.tri(a, d2, cc);
            } else {
              mb.tri(a, b, cc);
              mb.tri(a, cc, d2);
            }
          }
        }
      }
    }
  }
  if (lm && lm.count) {
    const lmesh = new THREE.Mesh(lm.build(), state.leafMesh!.mat);
    lmesh.name = 'LeafMeshes';
    sink!.push(lmesh);
  }
  if (!mb.count) return null;
  const m = new THREE.Mesh(mb.build(), mat);
  m.name = name;
  return m;
}

const LEAF_MESH_BUDGET = 1.5e6;
let leafTplCache: { m: LeafMesh; key: string; t: LeafTemplate } | null = null;
function leafTemplateFor(m: LeafMesh) {
  const key = P.cMeshAxis + ':' + P.cMeshFlip;
  if (!leafTplCache || leafTplCache.m !== m || leafTplCache.key !== key) leafTplCache = { m, key, t: leafTemplate(m, P.cMeshAxis, !!P.cMeshFlip) };
  return leafTplCache.t;
}

/** One copy of the leaf model on a card: +Y along the card, X across it, Z out of its face. */
function placeLeaf(
  mb: MeshBuilder,
  t: LeafTemplate,
  c: CardSpec,
  base0: THREE.Vector3,
  h: number,
  col: THREE.Color,
  center: THREE.Vector3,
  vc: (q: THREE.Vector3, c: THREE.Color) => THREE.Color
) {
  const side = (c.side ? c.side.clone() : perpAt(c.dir, c.roll || 0)).normalize();
  const fn = V().crossVectors(side, c.dir).normalize();
  // Faces outward like the cards, so the light side points away from the trunk
  if (fn.dot(base0.clone().addScaledVector(c.dir, h / 2).sub(center)) < 0) {
    side.negate();
    fn.negate();
  }
  const s = h * P.cMeshScale;
  const sw = s * P.cMeshWidth;
  const b0 = mb.count;
  const q = V();
  const n = V();
  for (let i = 0; i < t.pos.length / 3; i++) {
    const x = t.pos[i * 3];
    const y = t.pos[i * 3 + 1];
    const z = t.pos[i * 3 + 2];
    q.copy(base0).addScaledVector(side, x * sw).addScaledVector(c.dir, y * s).addScaledVector(fn, z * s);
    n.set(0, 0, 0)
      .addScaledVector(side, t.nor[i * 3] / Math.max(1e-3, P.cMeshWidth))
      .addScaledVector(c.dir, t.nor[i * 3 + 1])
      .addScaledVector(fn, t.nor[i * 3 + 2])
      .normalize();
    mb.vert(q.clone(), n.clone(), t.uv[i * 2], t.uv[i * 2 + 1], vc(q, col));
  }
  for (let i = 0; i < t.idx.length; i += 3) mb.tri(b0 + t.idx[i], b0 + t.idx[i + 1], b0 + t.idx[i + 2]);
}

/* ---------------------------------------------- dense canopy helpers */
// A convex hull around the leaf cloud. It drives hull normals, the solid
// canopy core and where shell cards sit, so all three agree on one shape.
interface CanopyHull {
  pts: THREE.Vector3[];
  faces: [number, number, number][];
  planes: { n: THREE.Vector3; d: number }[];
  cen: THREE.Vector3;
  size: number;
}

function canopyHull(cards: CardSpec[]): CanopyHull | null {
  const cand = cards.filter((c) => !c.fill && !c.shell).map((c) => c.base.clone().addScaledVector(c.dir, c.h * 0.5));
  if (cand.length < 4) return null;
  const pts = fps(cand, clamp(Math.round(P.cCorePts), 6, 96));
  const faces = convexHull(pts);
  if (!faces.length) return null;
  const planes: { n: THREE.Vector3; d: number }[] = [];
  for (const [a, b, c] of faces) {
    const n = V().crossVectors(pts[b].clone().sub(pts[a]), pts[c].clone().sub(pts[a]));
    if (n.lengthSq() < 1e-16) continue;
    n.normalize();
    planes.push({ n, d: n.dot(pts[a]) });
  }
  const cen = V();
  for (const p of pts) cen.add(p);
  cen.multiplyScalar(1 / pts.length);
  const box = new THREE.Box3().setFromPoints(pts);
  const size = Math.max(1e-3, box.getSize(V()).length() / 2);
  return { pts, faces, planes, cen, size };
}

// Smooth hull normal: a soft-max over the hull planes, so normals follow the
// canopy's real silhouette (lobes, flat tops) instead of a fitted ellipsoid.
function hullNormalFn(h: CanopyHull) {
  const s = Math.max(1e-3, P.cNormalSoft * h.size);
  const w = new Array<number>(h.planes.length);
  return (q: THREE.Vector3) => {
    let mx = -Infinity;
    for (let i = 0; i < h.planes.length; i++) {
      w[i] = (h.planes[i].n.dot(q) - h.planes[i].d) / s;
      if (w[i] > mx) mx = w[i];
    }
    const n = V();
    for (let i = 0; i < h.planes.length; i++) n.addScaledVector(h.planes[i].n, Math.exp(w[i] - mx));
    if (n.lengthSq() < 1e-12) n.copy(q).sub(h.cen);
    return n.lengthSq() < 1e-12 ? UP.clone() : n.normalize();
  };
}

// Smoothed hull surface scaled about the hull centre.
function hullSurface(h: CanopyHull, scale: number, detail: number) {
  const pts = h.pts.map((p) => h.cen.clone().lerp(p, scale));
  const m = projectToHull(pts, h.faces, detail);
  taubin(m.pts, neighbours(m.pts.length, m.faces), 3);
  const vn = vertexNormals(m.pts.length, m.faces, faceNormalsRaw(m.pts, m.faces));
  return { pts: m.pts, faces: m.faces, vn };
}

const leafAvg = new WeakMap<Atlas, { cut: number; c: THREE.Color }>();
function atlasAverage(atlas: Atlas) {
  const cut = Math.round(P.alphaCut * 255);
  const e = leafAvg.get(atlas);
  if (e && e.cut === cut) return e.c;
  const d = atlas.data;
  const n = atlas.W * atlas.H;
  const step = Math.max(1, Math.floor(n / 40000));
  let r = 0;
  let g = 0;
  let b = 0;
  let k = 0;
  for (let i = 0; i < n; i += step) {
    if (d[i * 4 + 3] < cut) continue;
    // average in linear light
    const c = new THREE.Color().setRGB(d[i * 4] / 255, d[i * 4 + 1] / 255, d[i * 4 + 2] / 255, THREE.SRGBColorSpace);
    r += c.r;
    g += c.g;
    b += c.b;
    k++;
  }
  const c = k ? new THREE.Color(r / k, g / k, b / k) : new THREE.Color(0.12, 0.25, 0.06);
  leafAvg.set(atlas, { cut, c });
  return c;
}

/**
 * Inner darkening factor (0..1 multiplier) at a point. Depth comes from the
 * ellipsoid, or from how far below the canopy hull surface the point is, and
 * can also fall off toward the trunk axis.
 */
function canopyAOFn(center: THREE.Vector3, radii: THREE.Vector3, hull: CanopyHull | null) {
  const useHull = !!hull && P.cAODepth === 'hull' && hull.planes.length > 0;
  const rT = Math.max(1e-3, Math.max(radii.x, radii.z));
  return (q: THREE.Vector3) => {
    let d: number;
    if (useHull) {
      let mx = -Infinity;
      for (const pl of hull!.planes) mx = Math.max(mx, pl.n.dot(q) - pl.d);
      d = clamp(1 + mx / (hull!.size * 0.5), 0, 1);
    } else d = clamp(q.clone().sub(center).divide(radii).length(), 0, 1);
    if (P.cAOTrunk > 0) d *= lerp(1, clamp(Math.hypot(q.x - center.x, q.z - center.z) / rT, 0, 1), P.cAOTrunk);
    return lerp(P.innerAO, 1, d);
  };
}

// Pushes interior tree leaf cards out toward the canopy shell, where they are
// seen, instead of spending them deep inside the crown.
function shellBias(cards: CardSpec[], center: THREE.Vector3, radii: THREE.Vector3) {
  const b = clamp(P.tShellBias, 0, 1);
  if (b <= 0) return;
  for (const c of cards) {
    if (c.fill || c.shell || c.bend) continue;
    const mid = c.base.clone().addScaledVector(c.dir, c.h * 0.5);
    const rel = mid.clone().sub(center).divide(radii);
    const d = rel.length();
    if (d < 1e-3 || d >= 0.95) continue;
    const target = lerp(d, Math.max(d, 0.72 + 0.22 * hashV(c.base, 11)), b);
    const out = rel.clone().multiplyScalar(target / d).multiply(radii).add(center);
    c.base.add(out.sub(mid));
    const n = rel.normalize();
    c.dir.lerp(n, b * 0.35).normalize();
  }
}

/** Direction canopy normals bend toward: the ellipsoid, or the soft hull when "Normals follow" is hull. */
function canopyNormalFn(center: THREE.Vector3, radii: THREE.Vector3, hull: CanopyHull | null) {
  return hull && P.cNormalSrc === 'hull' ? hullNormalFn(hull) : (q: THREE.Vector3) => q.clone().sub(center).divide(radii).normalize();
}

// Tileable leaf mosaic stamped from the leaf sheet's own pieces. Used on the
// canopy core when no Texture Maker texture is linked, so the core shows the
// same leaves as the cards instead of a flat colour.
const coreTexCache = new WeakMap<Atlas, { key: string; tex: THREE.DataTexture }>();
function autoCoreTex(atlas: Atlas) {
  const pcs = atlas.pieces.filter((p) => p.on !== false);
  const sea = seasonOn() ? P.tSeason : 'summer';
  const key = pcs.map((p) => [p.x0, p.y0, p.x1, p.y1].join(',')).join('|') + '/' + Math.round(P.alphaCut * 255) + '/' + sea;
  const hit = coreTexCache.get(atlas);
  if (hit && hit.key === key) return hit.tex;
  const S = 256;
  const out = new Uint8Array(S * S * 4);
  const avg = atlasAverage(atlas).clone().convertLinearToSRGB();
  // gaps: darker leaf colour, low alpha so "Cut out" can remove them
  for (let i = 0; i < S * S; i++) {
    out[i * 4] = avg.r * 255 * 0.45;
    out[i * 4 + 1] = avg.g * 255 * 0.45;
    out[i * 4 + 2] = avg.b * 255 * 0.45;
    out[i * 4 + 3] = 64;
  }
  const d = atlas.data;
  const W = atlas.W;
  const cut = Math.round(P.alphaCut * 255);
  const rng = new RNG(4242);
  const list = pcs.length ? pcs : atlas.pieces;
  for (let k = 0; k < 90 && list.length; k++) {
    const pc = list[Math.floor(rng.next() * list.length)];
    const pw = Math.max(1, pc.x1 - pc.x0);
    const ph = Math.max(1, pc.y1 - pc.y0);
    const size = S * rng.range(0.22, 0.38);
    const sx = size * Math.min(1, pw / ph);
    const sy = size * Math.min(1, ph / pw);
    const cx = rng.next() * S;
    const cy = rng.next() * S;
    const a = rng.next() * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const shade = rng.range(0.75, 1.1);
    const R = Math.ceil(Math.hypot(sx, sy) / 2);
    for (let y = -R; y <= R; y++) {
      for (let x = -R; x <= R; x++) {
        const lx = (x * ca + y * sa) / sx + 0.5;
        const ly = (-x * sa + y * ca) / sy + 0.5;
        if (lx < 0 || lx >= 1 || ly < 0 || ly >= 1) continue;
        const px = pc.x0 + Math.floor(lx * pw);
        const py = pc.y0 + Math.floor(ly * ph);
        const si = (py * W + px) * 4;
        if (d[si + 3] < cut) continue;
        const ox = (((Math.round(cx + x) % S) + S) % S) | 0;
        const oy = (((Math.round(cy + y) % S) + S) % S) | 0;
        const oi = (oy * S + ox) * 4;
        out[oi] = Math.min(255, d[si] * shade);
        out[oi + 1] = Math.min(255, d[si + 1] * shade);
        out[oi + 2] = Math.min(255, d[si + 2] * shade);
        out[oi + 3] = 255;
      }
    }
  }
  if (hit) hit.tex.dispose();
  if (sea !== 'summer') out.set(seasonPixels(out));
  const tex = new THREE.DataTexture(out, S, S, THREE.RGBAFormat);
  tex.name = 'CanopyCoreAuto';
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  coreTexCache.set(atlas, { key, tex });
  return tex;
}

// Solid core under the cards. Gaps between cards then show leaves instead of
// sky. Colour, darkening and normals follow the same rules as the cards around
// it, so the core reads as more leaves rather than a separate blob.
function buildCanopyCore(h: CanopyHull, lod: number, center: THREE.Vector3, radii: THREE.Vector3) {
  const d = realDetail();
  const coreSub = d < 0.35 ? 0 : d < 0.7 ? 1 : [2, 2, 1][lod];
  const m = hullSurface(h, P.cCoreSize, coreSub);
  const enAt = canopyNormalFn(center, radii, h);
  const aoAt = canopyAOFn(center, radii, h);
  const textured = P.cCoreTex !== 'flat';
  // average card tint (cardTint darkens by up to colorVar * 0.6)
  const base = (textured ? new THREE.Color(1, 1, 1) : atlasAverage(curAtlas()).clone())
    .multiply(new THREE.Color(P.tint))
    .multiplyScalar(P.cCoreDark * (1 - P.colorVar * 0.3));
  const ext = new THREE.Box3().setFromPoints(m.pts).getSize(V()).multiplyScalar(0.5).max(V(1e-3, 1e-3, 1e-3));
  const tile = Math.max(0.25, P.cCoreTile);
  const mb = new MeshBuilder(true);
  const col = new THREE.Color();
  const vert = (p: THREE.Vector3, u: number, v: number) => {
    const nz = 1 + P.colorVar * 0.35 * (hashV(p, 9) * 2 - 1);
    col.copy(base).multiplyScalar(aoAt(p) * nz);
    // same bend toward the canopy shape as the cards' normals
    const n = enAt(p);
    mb.vert(p, n, u, v, col);
  };
  for (const [a, b, c] of m.faces) {
    const uv = [a, b, c].map((i) => {
      const d = m.pts[i].clone().sub(h.cen).divide(ext).normalize();
      return [Math.atan2(d.z, d.x) / (Math.PI * 2) + 0.5, Math.acos(clamp(d.y, -1, 1)) / Math.PI];
    });
    // keep a triangle on one side of the atan seam
    const us = uv.map((q) => q[0]);
    if (Math.max(...us) - Math.min(...us) > 0.5) for (const q of uv) if (q[0] < 0.5) q[0] += 1;
    const o = mb.count;
    [a, b, c].forEach((i, k) => vert(m.pts[i], uv[k][0] * tile * 2, uv[k][1] * tile));
    mb.tri(o, o + 1, o + 2);
  }
  const mesh = new THREE.Mesh(mb.build(), mats.core);
  mesh.name = 'CanopyCore';
  partsOf.set(mesh, { core: m.faces.length });
  return mesh;
}

// Big cards laid on the canopy surface like shingles, facing out. A few of
// these cover the silhouette that would otherwise need many small cards.
function shellCards(h: CanopyHull, leafH: number): CardSpec[] {
  const n = Math.round(P.cShell);
  if (n <= 0) return [];
  const rng = new RNG(P.seed * 7 + 31);
  const scale = P.cCore ? lerp(P.cCoreSize, 1, 0.75) : 0.92;
  const m = hullSurface(h, scale, 3);
  const out: CardSpec[] = [];
  const tilt = P.cShellTilt * DEG;
  for (let i = 0; i < n; i++) {
    const [a, b, c] = m.faces[Math.floor(rng.next() * m.faces.length)];
    let u = rng.next();
    let v = rng.next();
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    const p = m.pts[a].clone().multiplyScalar(1 - u - v).addScaledVector(m.pts[b], u).addScaledVector(m.pts[c], v);
    const nrm = m.vn[a].clone().multiplyScalar(1 - u - v).addScaledVector(m.vn[b], u).addScaledVector(m.vn[c], v).normalize();
    // tangent pointing "up the surface", randomly turned about the normal
    let t = UP.clone().addScaledVector(nrm, -nrm.dot(UP));
    if (t.lengthSq() < 0.04) t = perpAt(nrm, rng.next() * Math.PI * 2);
    t.normalize().applyAxisAngle(nrm, rng.sym() * 0.9);
    const dir = t.multiplyScalar(Math.cos(tilt)).addScaledVector(nrm, Math.sin(tilt)).normalize();
    const side = V().crossVectors(dir, nrm).normalize();
    const hh = leafH * P.cShellSize * rng.jitter(1, P.cShellVar);
    out.push({
      base: p.addScaledVector(dir, -hh * 0.5),
      dir,
      side,
      h: hh,
      tint: cardTint(rng),
      pr: rng.next(),
      rnd: rng.next(),
      shell: true,
    });
  }
  return out;
}

// Leaf cards plus optional shell cards and solid core, all sharing one hull.
function buildDenseCards(
  cards: CardSpec[],
  center: THREE.Vector3,
  radii: THREE.Vector3,
  lod: number,
  pieces: Piece[],
  leafH: number
): (THREE.Mesh | null)[] {
  const palm = P.mode !== 'bush' && P.tKind === 'palm';
  const want = !palm && !(seasonOn() && P.tSeason === 'winter') && (P.cCore || P.cShell > 0 || P.cNormalSrc === 'hull' || P.cAODepth === 'hull');
  const hull = want ? canopyHull(cards) : null;
  const all = hull && P.cShell > 0 ? cards.concat(shellCards(hull, leafH)) : cards;
  const out: (THREE.Mesh | null)[] = [];
  out.unshift(buildCards(all, center, radii, lod, pieces, mats.leaf, 'Leaves', hull, out));
  if (hull && P.cCore) out.push(buildCanopyCore(hull, lod, center, radii));
  return out;
}

export const partsOf = new WeakMap<THREE.Object3D, Record<string, number>>();

/*
 * Branch collars, after ProcThreeTree's junctions (MIT, SamG-Coder): the first rings of a branch
 * swell and drape onto the parent's bark, so the joint reads as a socket instead of a tube poking
 * out of a tube. Every ring vertex within the collar is blended towards the parent's surface: fully
 * at the branch base, fading out over a length that grows with tCollar and the parent's radius.
 */
interface Collar {
  L: number;
  swell: number;
  /** Parent axis points and radii around the attachment */
  ax: THREE.Vector3[];
  ar: number[];
  /** Branch direction, for a stable footprint where a ring point sits on the parent's axis */
  dir: THREE.Vector3;
}
function collarFor(br: BranchSpec): Collar | null {
  const par = br.par!;
  const n = par.pts.length;
  if (n < 2 || br.pts.length < 2) return null;
  const ia = Math.round(clamp(br.pt ?? 0, 0, 1) * (n - 1));
  const i0 = Math.max(0, ia - 4);
  const i1 = Math.min(n - 1, ia + 4);
  const ax = par.pts.slice(i0, i1 + 1);
  const ar = par.rad.slice(i0, i1 + 1);
  const rp = ar[ia - i0];
  if (!(rp > 0) || br.rad[0] > rp * 1.2) return null;
  // Fluted, oval or buttressed trunks are not round: drape less onto them.
  const shaped = par.level === 0 && (P.tOval > 0 || (P.tFlutes > 0 && P.tFluteDepth > 0) || (P.tButtress > 0 && P.tButtressAmt > 0));
  const amt = P.tCollar * (shaped ? 0.4 : 1);
  return { L: rp * (1 + 1.8 * amt), swell: 0.6 * amt, ax, ar, dir: br.pts[1].clone().sub(br.pts[0]).normalize() };
}
const _cq = new THREE.Vector3();
const _ca = new THREE.Vector3();
const _cd = new THREE.Vector3();
const _cT = new THREE.Vector3();
function collarRing(mb: MeshBuilder, start: number, radial: number, centre: THREE.Vector3, len: number, c: Collar) {
  const u = len / c.L;
  const w = (1 - u) * (1 - u);
  for (let j = 0; j <= radial; j++) {
    const o = (start + j) * 3;
    // Swell the ring around its own centre first
    _cq.set(mb.p[o], mb.p[o + 1], mb.p[o + 2]).sub(centre).multiplyScalar(1 + c.swell * w).add(centre);
    // Nearest point on the parent's axis
    let best = Infinity;
    let bi = 0;
    let bt = 0;
    for (let i = 0; i < c.ax.length - 1; i++) {
      _cd.subVectors(c.ax[i + 1], c.ax[i]);
      const ll = _cd.lengthSq();
      const t = ll > 0 ? clamp(_ca.subVectors(_cq, c.ax[i]).dot(_cd) / ll, 0, 1) : 0;
      const d = _ca.copy(c.ax[i]).addScaledVector(_cd, t).distanceToSquared(_cq);
      if (d < best) {
        best = d;
        bi = i;
        bt = t;
      }
    }
    _cT.subVectors(c.ax[bi + 1], c.ax[bi]).normalize();
    _ca.copy(c.ax[bi]).lerp(c.ax[bi + 1], bt);
    const rp = lerp(c.ar[bi], c.ar[bi + 1], bt);
    // Project onto the parent's bark: out from its axis, leaning towards the branch side
    _cd.subVectors(_cq, _ca);
    _cd.addScaledVector(_cT, -_cd.dot(_cT));
    const side = c.dir.clone().addScaledVector(_cT, -c.dir.dot(_cT));
    _cd.addScaledVector(side, rp * 0.35);
    if (_cd.lengthSq() < 1e-12) continue;
    _cd.normalize();
    const onBark = _ca.clone().addScaledVector(_cT, _cq.clone().sub(_ca).dot(_cT)).addScaledVector(_cd, rp * 1.01);
    // Never pull a vertex that is already outside the bark further in
    const out = Math.max(0, _cq.clone().sub(_ca).addScaledVector(_cT, -_cq.clone().sub(_ca).dot(_cT)).length() - rp);
    const k = out > 0 ? w * Math.max(0, 1 - out / (c.L * 0.6)) : w;
    _cq.lerp(onBark, k);
    mb.p[o] = _cq.x;
    mb.p[o + 1] = _cq.y;
    mb.p[o + 2] = _cq.z;
    const nx = lerp(mb.n[o], _cd.x, k * 0.7);
    const ny = lerp(mb.n[o + 1], _cd.y, k * 0.7);
    const nz = lerp(mb.n[o + 2], _cd.z, k * 0.7);
    const nl = Math.hypot(nx, ny, nz) || 1;
    mb.n[o] = nx / nl;
    mb.n[o + 1] = ny / nl;
    mb.n[o + 2] = nz / nl;
  }
}

type RingSample = { p: THREE.Vector3; r: number; T: THREE.Vector3 };
/**
 * Bamboo joints: resamples a trunk so every node (each `sp` metres along it) gets a ring just
 * below, on and just above it, and swells the radius there. The bark's v runs one tile per
 * internode (len / sp), so the bamboo bark's ring lands on the bulge.
 */
function nodeRings(S: RingSample[], sp: number, bulge: number): RingSample[] {
  const acc = [0];
  for (let k = 1; k < S.length; k++) acc.push(acc[k - 1] + S[k].p.distanceTo(S[k - 1].p));
  const total = acc[acc.length - 1];
  if (total < sp * 0.6) return S;
  const hw = Math.min(sp * 0.07, 0.06);
  const at = new Set<number>(acc);
  for (let s = sp; s < total - hw; s += sp) for (const o of [-hw, 0, hw]) at.add(s + o);
  const pos = [...at].sort((a, b) => a - b);
  const out: RingSample[] = [];
  let k = 0;
  for (const s of pos) {
    while (k < S.length - 2 && acc[k + 1] < s) k++;
    const u = clamp((s - acc[k]) / Math.max(acc[k + 1] - acc[k], 1e-9), 0, 1);
    const A = S[k];
    const B = S[k + 1];
    const n = Math.round(s / sp);
    const d = n > 0 ? s - n * sp : Infinity;
    const m = Math.abs(d) < hw ? (d < 0 ? 1 + bulge * (1 + d / hw) : 1 + bulge * (1 - 0.7 * (d / hw))) : Math.abs(d - hw) < 1e-9 ? 1 + bulge * 0.3 : 1;
    out.push({ p: A.p.clone().lerp(B.p, u), r: lerp(A.r, B.r, u) * m, T: A.T.clone().lerp(B.T, u).normalize() });
  }
  return out;
}

function buildBark(branches: BranchSpec[], lod: number, o: { radial?: number; skipTwigs?: boolean; flat?: boolean; useBarkMat?: boolean } = {}) {
  const mb = new MeshBuilder(false);
  const parts: Record<string, number> = { trunk: 0, branches: 0, roots: 0 };
  const d = realDetail();
  const rawRadial = o.radial ? o.radial : d < 1 ? Math.max(3, Math.round(P.tRadial * lerp(0.35, 1, d))) : P.tRadial;
  const radialBase = Math.max(3, Math.round(rawRadial * (o.radial ? [1, 0.75, 0.6] : [1, 0.6, 0.4])[lod] * detailK));
  const step = lod + 1;
  const butt = P.tButtress > 0 && P.tButtressAmt > 0;
  const flut = P.tFlutes > 0 && P.tFluteDepth > 0;
  const hh = Math.max(0.02, P.tButtressH);
  const nB = Math.max(1, Math.round(P.tButtress));
  const nF = Math.round(P.tFlutes);
  const secM = (a: number, frac: number) => {
    let m = 1;
    if (flut) m *= 1 - P.tFluteDepth * (0.5 - 0.5 * Math.cos(nF * a));
    if (butt && frac < hh) {
      m *= 1 + P.tButtressAmt * Math.pow(0.5 + 0.5 * Math.cos(nB * a + 0.7), 2.5) * Math.pow(1 - frac / hh, 2);
    }
    return m;
  };
  // Forked dome habit: every side of a branch sits a little in or out, for big uneven facets
  const facet = P.tHabit === 'orchard';
  const hash = (x: number) => Math.abs(Math.sin(x * 91.7 + P.seed * 13.3) * 43758.5453) % 1;
  for (const [bi, br] of branches.entries()) {
    if (!br.root && !br.drawn && lod === 2 && br.level === P.tLevels && P.tLevels >= 2) continue;
    if (!br.root && !br.drawn && (o.skipTwigs || (d <= 0.35 && P.tLevels >= 2 && P.tLeaves > 0)) && br.level === P.tLevels) continue;
    let radial = Math.max(3, Math.round(radialBase * Math.pow(P.tRadialFall, br.level)));
    if (br.root) radial = Math.max(4, Math.round(radialBase * 0.8));
    const n = br.pts.length;
    const idx: number[] = [];
    // A forked dome's paths are a few elbows only: LOD1 keeps them all
    for (let i = 0; i < n; i += facet ? Math.max(1, lod) : step) idx.push(i);
    if (idx[idx.length - 1] !== n - 1) idx.push(n - 1);
    const isTrunk = !br.root && br.level === 0;
    const feat = isTrunk && (P.tOval > 0 || flut || butt || P.tTwist !== 0);
    if (feat && (flut || butt) && d >= 0.85) {
      radial = Math.max(radial, Math.round(Math.max(flut ? nF * 3 : 0, butt ? nB * 4 : 0) * [1, 0.75, 0.6][lod]));
    }
    let S = idx.map((i) => ({
      p: br.pts[i],
      r: br.rad[i],
      T: br.pts[Math.min(i + 1, n - 1)].clone().sub(br.pts[Math.max(i - 1, 0)]).normalize(),
    }));
    let total = 0;
    for (let k = 1; k < S.length; k++) total += S[k].p.distanceTo(S[k - 1].p);
    if (feat && butt) {
      const R: typeof S = [];
      let acc = 0;
      for (let k = 0; k < S.length; k++) {
        if (k > 0) {
          const A = S[k - 1];
          const B2 = S[k];
          const seg = A.p.distanceTo(B2.p);
          if (acc / Math.max(total, 1e-6) < hh * 1.2) {
            const m = Math.min(6, Math.max(1, Math.ceil(seg / ((hh * total) / 6))));
            for (let q = 1; q < m; q++) {
              const u = q / m;
              R.push({
                p: A.p.clone().lerp(B2.p, u),
                r: lerp(A.r, B2.r, u),
                T: A.T.clone().lerp(B2.T, u).normalize(),
              });
            }
          }
          acc += seg;
        }
        R.push(S[k]);
      }
      S = R;
    }
    // Jointed trunks (bamboo): a ring of three samples at every node, bulging at the node
    const nodeSp = isTrunk && P.tNodes > 0.05 ? P.tNodes : 0;
    if (nodeSp && P.tNodeBulge > 0 && lod < 2 && S.length > 1) S = nodeRings(S, nodeSp, P.tNodeBulge);
    const tri0 = mb.i.length;
    const collar = !br.root && br.level > 0 && br.par && P.tCollar > 0 ? collarFor(br) : null;
    let N: THREE.Vector3 | null = null;
    let len = 0;
    let prev: THREE.Vector3 | null = null;
    const base = mb.count;
    for (let k = 0; k < S.length; k++) {
      const { p, r, T } = S[k];
      if (!N) N = anyPerp(T);
      else N.addScaledVector(T, -N.dot(T)).normalize();
      const B = V().crossVectors(T, N);
      if (prev) len += p.distanceTo(prev);
      prev = p;
      const frac = total > 0 ? len / total : 0;
      for (let j = 0; j <= radial; j++) {
        const ang = (j / radial) * Math.PI * 2;
        const side = bi * 17 + (j % radial);
        const rk = facet ? (0.85 + 0.3 * hash(side)) * (0.93 + 0.14 * hash(side + k * 101)) : 1;
        if (!feat) {
          const dir = N.clone().multiplyScalar(Math.cos(ang)).addScaledVector(B, Math.sin(ang));
          mb.vert(p.clone().addScaledVector(dir, r * rk), dir, (j / radial) * P.tBarkU, nodeSp ? len / nodeSp : len * P.tBarkV);
          continue;
        }
        const tw = P.tTwist * DEG * frac;
        const a = ang + tw;
        const ov = 1 - P.tOval;
        const q = (aa: number): [number, number] => {
          const m = secM(aa, frac);
          return [m * Math.cos(aa), m * Math.sin(aa) * ov];
        };
        const [qx, qy] = q(a);
        const [x1, y1] = q(a + 0.01);
        const [x0, y0] = q(a - 0.01);
        const tx = x1 - x0;
        const ty = y1 - y0;
        const l = Math.hypot(tx, ty) || 1;
        const nrm = N.clone().multiplyScalar(ty / l).addScaledVector(B, -tx / l);
        mb.vert(
          p.clone().addScaledVector(N, qx * r * rk).addScaledVector(B, qy * r * rk),
          nrm,
          (j / radial) * P.tBarkU + (tw / (Math.PI * 2)) * P.tBarkU,
          nodeSp ? len / nodeSp : len * P.tBarkV
        );
      }
      if (collar && len < collar.L) collarRing(mb, mb.count - (radial + 1), radial, p, len, collar);
      if (k > 0) {
        const r0 = base + (k - 1) * (radial + 1);
        const r1 = base + k * (radial + 1);
        for (let j = 0; j < radial; j++) {
          const a = r0 + j;
          const b = a + 1;
          const c = r1 + j;
          const d = c + 1;
          mb.tri(a, b, c);
          mb.tri(b, d, c);
        }
      }
    }
    if (isTrunk && P.tSnapTop > 0 && S.length >= 2) {
      const { p, r, T } = S[S.length - 1];
      const B = V().crossVectors(T, N!);
      const splRng = new RNG(P.seed * 131 + 17);
      const heights: number[] = [];
      const rScales: number[] = [];
      for (let j = 0; j < radial; j++) {
        heights.push(r * (0.5 + 2.6 * P.tSnapTop) * ((j % 2 === 0 ? 0.78 : 0.08) + splRng.next() * 0.62));
        rScales.push(j % 2 === 0 ? 0.62 + splRng.next() * 0.24 : 0.85 + splRng.next() * 0.14);
      }
      const lastRing = base + (S.length - 1) * (radial + 1);
      const splRing = mb.count;
      for (let j = 0; j <= radial; j++) {
        const jj = j % radial;
        const ang = (j / radial) * Math.PI * 2;
        const dir = N!.clone().multiplyScalar(Math.cos(ang)).addScaledVector(B, Math.sin(ang));
        const sp = p.clone().addScaledVector(dir, r * rScales[jj]).addScaledVector(T, heights[jj]);
        mb.vert(sp, dir.clone().lerp(T, 0.35).normalize(), (j / radial) * P.tBarkU, (len + heights[jj]) * P.tBarkV);
      }
      for (let j = 0; j < radial; j++) {
        const a = lastRing + j;
        const b = a + 1;
        const c = splRing + j;
        const d = c + 1;
        mb.tri(a, b, c);
        mb.tri(b, d, c);
      }
      const capPt = p.clone().addScaledVector(T, -r * 0.15);
      const capId = mb.vert(capPt, T.clone().negate(), 0.5 * P.tBarkU, len * P.tBarkV);
      for (let j = 0; j < radial; j++) {
        mb.tri(splRing + j, splRing + j + 1, capId);
      }
    }
    parts[br.root ? 'roots' : isTrunk ? 'trunk' : 'branches'] += (mb.i.length - tri0) / 3;
  }
  let g = mb.build();
  if (o.flat) {
    g = g.toNonIndexed();
    g.computeVertexNormals();
  }
  const useBark = !!o.useBarkMat || !o.radial;
  const m = new THREE.Mesh(g, useBark ? mats.bark : mats.trunk);
  m.name = useBark ? 'Bark' : 'Trunk';
  partsOf.set(m, parts);
  return m;
}

/**
 * The wood of a tree: a tube for every branch and root, or for the forked dome habit its own mesh,
 * one piece of trunk, limbs and buttress roots.
 */
function buildWood(t: ReturnType<typeof genTree>, branches: BranchSpec[], lod: number, o: Parameters<typeof buildBark>[2] = {}) {
  if (!t.orchard) return buildBark([...branches, ...t.roots], lod, o);
  const d = realDetail();
  const raw = o.radial ? o.radial : d < 1 ? Math.max(3, Math.round(P.tRadial * lerp(0.35, 1, d))) : P.tRadial;
  const flutes = P.tFlutes > 0 && P.tFluteDepth > 0 ? Math.round(P.tFlutes) : 0;
  const butt = P.tButtress > 0 && P.tButtressAmt > 0 ? Math.max(1, Math.round(P.tButtress)) : 0;
  const hh = Math.max(0.02, P.tButtressH);
  const section = (a: number, frac: number) => {
    let m = Math.hypot(Math.cos(a), Math.sin(a) * (1 - P.tOval));
    if (flutes) m *= 1 - P.tFluteDepth * (0.5 - 0.5 * Math.cos(flutes * a));
    if (butt && frac < hh) m *= 1 + P.tButtressAmt * Math.pow(0.5 + 0.5 * Math.cos(butt * a + 0.7), 2.5) * Math.pow(1 - frac / hh, 2);
    return m;
  };
  const wood = orchardWood(branches, t.roots, {
    seed: P.seed,
    lod,
    radial: Math.max(3, Math.round(raw * detailK)),
    twist: P.tTwist * DEG,
    section: P.tOval > 0 || flutes || butt ? section : undefined,
    barkU: P.tBarkU,
    barkV: P.tBarkV,
  });
  if (o.flat) wood.geometry.computeVertexNormals();
  const useBark = !!o.useBarkMat || !o.radial;
  const m = new THREE.Mesh(wood.geometry, useBark ? mats.bark : mats.trunk);
  m.name = useBark ? 'Bark' : 'Trunk';
  partsOf.set(m, wood.parts);
  return m;
}

/* ------------------------------------------------------------- rocks */
export function makeNoise(seed: number) {
  const rng = new RNG(seed);
  const perm = new Uint8Array(512);
  const p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const G = [
    [1, 1, 0],
    [-1, 1, 0],
    [1, -1, 0],
    [-1, -1, 0],
    [1, 0, 1],
    [-1, 0, 1],
    [1, 0, -1],
    [-1, 0, -1],
    [0, 1, 1],
    [0, -1, 1],
    [0, 1, -1],
    [0, -1, -1],
  ];
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const gr = (h: number, x: number, y: number, z: number) => {
    const g = G[h % 12];
    return g[0] * x + g[1] * y + g[2] * z;
  };
  return (x: number, y: number, z: number) => {
    const fx = Math.floor(x);
    const fy = Math.floor(y);
    const fz = Math.floor(z);
    const X = fx & 255;
    const Y = fy & 255;
    const Z = fz & 255;
    x -= fx;
    y -= fy;
    z -= fz;
    const u = fade(x);
    const v = fade(y);
    const w = fade(z);
    const A = perm[X] + Y;
    const AA = perm[A] + Z;
    const AB = perm[A + 1] + Z;
    const B = perm[X + 1] + Y;
    const BA = perm[B] + Z;
    const BB = perm[B + 1] + Z;
    return lerp(
      lerp(
        lerp(gr(perm[AA], x, y, z), gr(perm[BA], x - 1, y, z), u),
        lerp(gr(perm[AB], x, y - 1, z), gr(perm[BB], x - 1, y - 1, z), u),
        v
      ),
      lerp(
        lerp(gr(perm[AA + 1], x, y, z - 1), gr(perm[BA + 1], x - 1, y, z - 1), u),
        lerp(gr(perm[AB + 1], x, y - 1, z - 1), gr(perm[BB + 1], x - 1, y - 1, z - 1), u),
        v
      ),
      w
    );
  };
}

const icoCache: Record<number, { pos: THREE.Vector3[]; faces: [number, number, number][] }> = {};
function icosphere(detail: number) {
  if (icoCache[detail]) return icoCache[detail];
  const t = (1 + Math.sqrt(5)) / 2;
  const pos = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ].map((a) => V(a[0], a[1], a[2]).normalize());
  let faces: [number, number, number][] = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  for (let d = 0; d < detail; d++) {
    const cache = new Map<string, number>();
    const nf: [number, number, number][] = [];
    const mid = (a: number, b: number) => {
      const k = a < b ? a + '_' + b : b + '_' + a;
      let i = cache.get(k);
      if (i === undefined) {
        i = pos.length;
        pos.push(pos[a].clone().add(pos[b]).normalize());
        cache.set(k, i);
      }
      return i;
    };
    for (const [a, b, c] of faces) {
      const ab = mid(a, b);
      const bc = mid(b, c);
      const ca = mid(c, a);
      nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    faces = nf;
  }
  return (icoCache[detail] = { pos, faces });
}

function projectToHull(
  hp: THREE.Vector3[],
  hf: [number, number, number][],
  detail: number,
  out: { pts: THREE.Vector3[]; faces: [number, number, number][]; parent: number[] } = { pts: [], faces: [], parent: [] },
  faceOffset = 0
) {
  const pl = hf.map(([a, b, c]) => {
    const n = V().crossVectors(hp[b].clone().sub(hp[a]), hp[c].clone().sub(hp[a]));
    if (n.lengthSq() < 1e-16) return null;
    n.normalize();
    return { n, d: n.dot(hp[a]) };
  });
  const used = new Set<number>();
  for (const f of hf) for (const i of f) used.add(i);
  const c = V();
  const bb = new THREE.Box3();
  for (const i of used) {
    c.add(hp[i]);
    bb.expandByPoint(hp[i]);
  }
  c.multiplyScalar(1 / Math.max(1, used.size));
  const ext = bb.getSize(V()).multiplyScalar(0.5).max(V(1e-3, 1e-3, 1e-3));
  const { pos, faces } = icosphere(detail);
  const o = out.pts.length;
  const hit: number[] = [];
  for (const u0 of pos) {
    const u = u0.clone().multiply(ext).normalize();
    let best = Infinity;
    let bi = 0;
    pl.forEach((q, i) => {
      if (!q) return;
      const nu = q.n.dot(u);
      if (nu > 1e-6) {
        const t = (q.d - q.n.dot(c)) / nu;
        if (t < best) {
          best = t;
          bi = i;
        }
      }
    });
    if (!isFinite(best)) best = 0;
    out.pts.push(c.clone().addScaledVector(u, best));
    hit.push(bi + faceOffset);
  }
  for (const [a, b, cc] of faces) {
    out.faces.push([a + o, b + o, cc + o]);
    out.parent.push(hit[b] === hit[cc] ? hit[b] : hit[a]);
  }
  return out;
}

const faceNormalsRaw = (pts: THREE.Vector3[], faces: [number, number, number][]) =>
  faces.map(([a, b, c]) => V().crossVectors(pts[b].clone().sub(pts[a]), pts[c].clone().sub(pts[a])));

function vertexNormals(n: number, faces: [number, number, number][], fnu: THREE.Vector3[]) {
  const vn = Array.from({ length: n }, () => V());
  faces.forEach((f, i) => {
    for (const v of f) vn[v].add(fnu[i]);
  });
  for (const v of vn) if (v.lengthSq() > 0) v.normalize();
  return vn;
}

function neighbours(n: number, faces: [number, number, number][]) {
  const nb = Array.from({ length: n }, () => new Set<number>());
  for (const [a, b, c] of faces) {
    nb[a].add(b).add(c);
    nb[b].add(a).add(c);
    nb[c].add(a).add(b);
  }
  return nb.map((s) => [...s]);
}

function taubin(pts: THREE.Vector3[], nb: number[][], iters: number) {
  for (let it = 0; it < iters * 2; it++) {
    const f = it % 2 ? -0.53 : 0.5;
    const d = pts.map((p, i) => {
      const n = nb[i];
      if (!n.length) return null;
      const a = V();
      for (const j of n) a.add(pts[j]);
      return a.multiplyScalar(1 / n.length).sub(p).multiplyScalar(f);
    });
    d.forEach((v, i) => {
      if (v) pts[i].add(v);
    });
  }
}

function convexHull(pts: THREE.Vector3[]): [number, number, number][] {
  const n = pts.length;
  if (n < 4) return [];
  let size = 0;
  for (const p of pts) size = Math.max(size, p.length());
  const eps = 1e-7 * Math.max(size, 1e-3);
  const i0 = 0;
  let i1 = -1;
  let i2 = -1;
  let i3 = -1;
  let best = -1;
  for (let i = 0; i < n; i++) {
    const d = pts[i].distanceToSquared(pts[i0]);
    if (d > best) {
      best = d;
      i1 = i;
    }
  }
  best = -1;
  const l = pts[i1].clone().sub(pts[i0]).normalize();
  for (let i = 0; i < n; i++) {
    const v = pts[i].clone().sub(pts[i0]);
    const d = v.sub(l.clone().multiplyScalar(v.dot(l))).lengthSq();
    if (d > best) {
      best = d;
      i2 = i;
    }
  }
  const pn = V().crossVectors(pts[i1].clone().sub(pts[i0]), pts[i2].clone().sub(pts[i0])).normalize();
  best = -1;
  for (let i = 0; i < n; i++) {
    const d = Math.abs(pts[i].clone().sub(pts[i0]).dot(pn));
    if (d > best) {
      best = d;
      i3 = i;
    }
  }
  if (best < eps * 10) return [];
  const cen = pts[i0].clone().add(pts[i1]).add(pts[i2]).add(pts[i3]).multiplyScalar(0.25);
  type HullFace = { a: number; b: number; c: number; n: THREE.Vector3; d: number };
  let faces: HullFace[] = [];
  const mk = (a: number, b: number, c: number): HullFace => {
    const nn = V().crossVectors(pts[b].clone().sub(pts[a]), pts[c].clone().sub(pts[a]));
    if (nn.dot(pts[a].clone().sub(cen)) < 0) {
      [b, c] = [c, b];
      nn.negate();
    }
    nn.normalize();
    return { a, b, c, n: nn, d: nn.dot(pts[a]) };
  };
  const mkOriented = (a: number, b: number, c: number): HullFace => {
    const nn = V().crossVectors(pts[b].clone().sub(pts[a]), pts[c].clone().sub(pts[a])).normalize();
    return { a, b, c, n: nn, d: nn.dot(pts[a]) };
  };
  faces.push(mk(i0, i1, i2), mk(i0, i1, i3), mk(i0, i2, i3), mk(i1, i2, i3));
  const used = new Set([i0, i1, i2, i3]);
  for (let i = 0; i < n; i++) {
    if (used.has(i)) continue;
    const p = pts[i];
    const vis = faces.filter((f) => f.n.dot(p) - f.d > eps);
    if (!vis.length) continue;
    const edges = new Set<string>();
    for (const f of vis) {
      edges.add(f.a + '_' + f.b);
      edges.add(f.b + '_' + f.c);
      edges.add(f.c + '_' + f.a);
    }
    const horizon: [number, number][] = [];
    for (const f of vis) {
      for (const [u, v] of [
        [f.a, f.b],
        [f.b, f.c],
        [f.c, f.a],
      ]) {
        if (!edges.has(v + '_' + u)) horizon.push([u, v]);
      }
    }
    const visSet = new Set(vis);
    faces = faces.filter((f) => !visSet.has(f));
    for (const [u, v] of horizon) faces.push(mkOriented(u, v, i));
  }
  return faces.map((f) => [f.a, f.b, f.c]);
}

const rockStyle = () => (P.style === 'cards' ? 'real' : P.style);
const sstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const hash3 = (x: number, y: number, z: number) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function worley3(x: number, y: number, z: number, seed: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  let f1 = 9;
  let f2 = 9;
  for (let a = -1; a <= 1; a++) {
    for (let b = -1; b <= 1; b++) {
      for (let c = -1; c <= 1; c++) {
        const cx = ix + a;
        const cy = iy + b;
        const cz = iz + c;
        const d = Math.hypot(
          cx + hash3(cx, cy, cz + seed) - x,
          cy + hash3(cx + seed, cy, cz + 17) - y,
          cz + hash3(cx, cy + seed, cz + 31) - z
        );
        if (d < f1) {
          f2 = f1;
          f1 = d;
        } else if (d < f2) {
          f2 = d;
        }
      }
    }
  }
  return f2 - f1;
}

const ellSupport = (n: THREE.Vector3, S: THREE.Vector3) =>
  Math.sqrt((n.x * S.x) ** 2 + (n.y * S.y) ** 2 + (n.z * S.z) ** 2);

interface PlaneSpec {
  n: THREE.Vector3;
  d: number;
  keep?: boolean;
  bevel?: number;
}

function polytope(planes: PlaneSpec[]) {
  let B = 0;
  for (const p of planes) B = Math.max(B, Math.abs(p.d));
  B = B * 4 + 1;
  const eps = 1e-7 * B;
  const cube = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ].map(([x, y, z]) => {
    const n = V(x, y, z);
    const a = Math.abs(y) > 0.5 ? V(1, 0, 0) : V(0, 1, 0);
    const b = V().crossVectors(n, a);
    return {
      pi: -1,
      n,
      poly: [
        [1, 1],
        [-1, 1],
        [-1, -1],
        [1, -1],
      ].map(([s, t]) => n.clone().add(a.clone().multiplyScalar(s)).add(b.clone().multiplyScalar(t)).multiplyScalar(B)),
    };
  });
  cube.forEach((f) => {
    const c = V().crossVectors(f.poly[1].clone().sub(f.poly[0]), f.poly[2].clone().sub(f.poly[0]));
    if (c.dot(f.n) < 0) f.poly.reverse();
  });
  let faces = cube;
  planes.forEach((p, pi) => {
    const out: typeof faces = [];
    const cap: THREE.Vector3[] = [];
    for (const f of faces) {
      const poly = f.poly;
      const res: THREE.Vector3[] = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        const da = p.n.dot(a) - p.d;
        const db = p.n.dot(b) - p.d;
        if (da <= eps) {
          res.push(a);
          if (da >= -eps) cap.push(a);
        }
        if ((da < -eps && db > eps) || (da > eps && db < -eps)) {
          const x = a.clone().lerp(b, da / (da - db));
          res.push(x);
          cap.push(x);
        }
      }
      const clean = res.filter((v, i) => v.distanceToSquared(res[(i + 1) % res.length]) > eps * eps);
      if (clean.length >= 3) out.push({ pi: f.pi, n: f.n, poly: clean });
    }
    const u: THREE.Vector3[] = [];
    for (const v of cap) if (!u.some((w) => w.distanceToSquared(v) < eps * eps * 100)) u.push(v);
    if (u.length >= 3) {
      const c = u.reduce((s, v) => s.add(v), V()).divideScalar(u.length);
      const t = Math.abs(p.n.y) < 0.9 ? V().crossVectors(p.n, UP).normalize() : V(1, 0, 0);
      const b = V().crossVectors(p.n, t);
      const ang = (v: THREE.Vector3) => {
        const d = v.clone().sub(c);
        return Math.atan2(d.dot(b), d.dot(t));
      };
      u.sort((x, y) => ang(x) - ang(y));
      const cc = V().crossVectors(u[1].clone().sub(u[0]), u[2].clone().sub(u[0]));
      if (cc.dot(p.n) < 0) u.reverse();
      out.push({ pi, n: p.n, poly: u });
    }
    faces = out;
  });
  return faces;
}

function chamferPlanes(planes: PlaneSpec[], width: number, minDot = 0.55) {
  if (width <= 0) return planes;
  const faces = polytope(planes).filter((f) => f.pi >= 0);
  const out = planes.slice();
  const tol = 1e-10 * (1 + width * width) * 1e4;
  for (let i = 0; i < faces.length; i++) {
    for (let j = i + 1; j < faces.length; j++) {
      const A = faces[i];
      const B = faces[j];
      if (A.n.dot(B.n) > minDot) continue;
      let sh: THREE.Vector3 | null = null;
      for (const a of A.poly) {
        for (const b of B.poly) {
          if (a.distanceToSquared(b) < tol) {
            sh = a;
            break;
          }
        }
        if (sh) break;
      }
      if (!sh) continue;
      let cnt = 0;
      for (const a of A.poly) for (const b of B.poly) if (a.distanceToSquared(b) < tol) cnt++;
      if (cnt < 2) continue;
      const n = A.n.clone().add(B.n).normalize();
      out.push({ n, d: n.dot(sh) - width, bevel: Math.max(planes[A.pi].bevel || 0, planes[B.pi].bevel || 0) + 1 });
    }
  }
  return out;
}

function rockPlaneSet(rng: RNG, S: THREE.Vector3): PlaneSpec[] {
  const pl: PlaneSpec[] = [];
  const count = Math.max(4, Math.round(P.rPlanes));
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const y = 1 - 2 * t;
    const r = Math.sqrt(1 - y * y);
    const ph = i * 2.39996 + rng.sym() * 0.8;
    const n = V(Math.cos(ph) * r, y, Math.sin(ph) * r).add(randUnit(rng).multiplyScalar(P.rJitter * 0.9)).normalize();
    if (n.y < -0.55) continue;
    pl.push({ n, d: ellSupport(n, S) * rng.range(1 - P.rDepth, 1) });
  }
  for (let i = 0; i < Math.round(P.rChips); i++) {
    const n = V(rng.sym() > 0 ? 1 : -1, rng.range(-0.1, 1), rng.sym() > 0 ? 1 : -1)
      .add(randUnit(rng).multiplyScalar(0.6))
      .normalize();
    pl.push({ n, d: ellSupport(n, S) * rng.range(1 - P.rChipDepth, 1 - P.rChipDepth * 0.5) });
  }
  pl.push({ n: V(0, -1, 0), d: S.y * P.rBottom, keep: true });
  for (const [x, y, z] of [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ]) {
    const n = V(x, y, z);
    pl.push({ n, d: ellSupport(n, S) * 1.02, keep: true });
  }
  return pl;
}

interface RockChunk {
  planes: PlaneSpec[];
  off: THREE.Vector3;
  yaw: number;
  size: number;
  lim: number;
}

export function rockChunks(rng: RNG, sizeMul: number) {
  const S = V(P.rSX, P.rSY, P.rSZ).multiplyScalar((P.rSize * sizeMul) / 2);
  const out: RockChunk[] = [];
  const layers = Math.max(1, Math.round(P.rStack));
  if (P.rKind === 'columns') {
    const maxCols = rockStyle() === 'real' ? 60 : 160;
    const R = Math.max(0.01, P.rColR * P.rSize * sizeMul, Math.sqrt((Math.PI * S.x * S.z) / (2.66 * maxCols)));
    const rad = Math.max(S.x, S.z);
    const ap = R * 0.866;
    const rM = Math.ceil(S.z / (1.52 * R)) + 1;
    const qM = Math.ceil(S.x / (1.75 * R) + rM / 2) + 1;
    for (let q = -qM; q <= qM; q++) {
      for (let r = -rM; r <= rM; r++) {
        const x = R * 1.75 * (q + r / 2);
        const z = R * 1.52 * r;
        const dd = Math.hypot((x / S.x) * rad, (z / S.z) * rad) / rad;
        if (dd > 1) continue;
        const h = Math.max(R, S.y * 2 * lerp(1, 0.35, dd) * rng.range(1 - P.rDepth, 1));
        const pl: PlaneSpec[] = [];
        const rot = rng.sym() * P.rJitter * 0.3;
        for (let k = 0; k < 6; k++) {
          const a = rot + (k * Math.PI) / 3;
          pl.push({ n: V(Math.cos(a), 0, Math.sin(a)), d: ap * rng.range(0.9, 0.97) });
        }
        pl.push(
          { n: V(rng.sym() * P.rJitter * 0.4, 1, rng.sym() * P.rJitter * 0.4).normalize(), d: h / 2 },
          { n: V(0, -1, 0), d: h / 2 }
        );
        out.push({ planes: pl, off: V(x, h / 2, z), yaw: 0, size: R, lim: ap });
      }
    }
    return { chunks: out, S, s: Math.max(S.x, S.y, S.z) };
  }
  if (layers === 1) {
    out.push({ planes: rockPlaneSet(rng, S), off: V(), yaw: 0, size: Math.min(S.x, S.y, S.z), lim: Math.min(S.x, S.y, S.z) });
    return { chunks: out, S, s: Math.max(S.x, S.y, S.z) };
  }
  let y = -S.y;
  const k = Math.max(5, Math.round(P.rPlanes / 2));
  for (let L = 0; L < layers; L++) {
    const h = ((S.y * 2) / layers) * rng.range(0.85, 1.15);
    const f = lerp(1, 0.75, L / Math.max(1, layers - 1));
    const LS = V(S.x * f * rng.range(0.9, 1.08), h / 2, S.z * f * rng.range(0.9, 1.08));
    const pl: PlaneSpec[] = [];
    for (let i = 0; i < k; i++) {
      const a = (i / k) * Math.PI * 2 + rng.sym() * 0.35;
      const n = V(Math.cos(a), rng.range(-0.15, 0.22) * (0.5 + P.rJitter), Math.sin(a)).normalize();
      pl.push({ n, d: Math.hypot(n.x * LS.x, n.z * LS.z) * rng.range(1 - P.rDepth, 1) });
    }
    pl.push({ n: V(rng.sym() * 0.09, 1, rng.sym() * 0.09).normalize(), d: LS.y }, { n: V(0, -1, 0), d: LS.y });
    out.push({
      planes: pl,
      off: V(rng.sym() * S.x * 0.12, y + LS.y, rng.sym() * S.z * 0.12),
      yaw: rng.sym() * 0.6,
      size: LS.y * 2,
      lim: Math.min(LS.x, LS.y, LS.z),
    });
    y += h * 0.96;
  }
  return { chunks: out, S, s: Math.max(S.x, S.y, S.z) };
}
export const genRock = rockChunks;

function rockUV(n: THREE.Vector3) {
  const t = Math.abs(n.y) < 0.95 ? V().crossVectors(UP, n).normalize() : V(1, 0, 0);
  return [t, V().crossVectors(n, t)];
}

function sdPlaneSet(planes: PlaneSpec[], k: number) {
  const m = planes.length;
  const a = new Float64Array(m * 4);
  const t = new Float64Array(m);
  planes.forEach((p, i) => {
    a[i * 4] = p.n.x;
    a[i * 4 + 1] = p.n.y;
    a[i * 4 + 2] = p.n.z;
    a[i * 4 + 3] = p.d;
  });
  return (x: number, y: number, z: number) => {
    let mx = -1e9;
    for (let i = 0; i < m; i++) {
      const v = a[i * 4] * x + a[i * 4 + 1] * y + a[i * 4 + 2] * z - a[i * 4 + 3];
      t[i] = v;
      if (v > mx) mx = v;
    }
    let s = 0;
    for (let i = 0; i < m; i++) s += Math.exp((t[i] - mx) / k);
    return mx + k * Math.log(s);
  };
}

const sminR = (a: number, b: number, k: number) => {
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
  return lerp(b, a, h) - k * h * (1 - h);
};

function surfaceNets(f: (x: number, y: number, z: number) => number, bmin: THREE.Vector3, bmax: THREE.Vector3, cell: number) {
  const nx = Math.ceil((bmax.x - bmin.x) / cell) + 1;
  const ny = Math.ceil((bmax.y - bmin.y) / cell) + 1;
  const nz = Math.ceil((bmax.z - bmin.z) / cell) + 1;
  const val = new Float32Array(nx * ny * nz);
  const I = (x: number, y: number, z: number) => (z * ny + y) * nx + x;
  for (let z = 0; z < nz; z++) {
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) val[I(x, y, z)] = f(bmin.x + x * cell, bmin.y + y * cell, bmin.z + z * cell);
    }
  }
  const cid = new Int32Array(nx * ny * nz).fill(-1);
  const pos: number[] = [];
  const c = new Float32Array(8);
  const E = [
    [0, 1], [2, 3], [4, 5], [6, 7],
    [0, 2], [1, 3], [4, 6], [5, 7],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  for (let z = 0; z < nz - 1; z++) {
    for (let y = 0; y < ny - 1; y++) {
      for (let x = 0; x < nx - 1; x++) {
        let inside = 0;
        for (let k = 0; k < 8; k++) {
          c[k] = val[I(x + (k & 1), y + ((k >> 1) & 1), z + ((k >> 2) & 1))];
          if (c[k] < 0) inside++;
        }
        if (inside === 0 || inside === 8) continue;
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let n = 0;
        for (const [a, b] of E) {
          if (c[a] < 0 === c[b] < 0) continue;
          const t = c[a] / (c[a] - c[b]);
          sx += lerp(a & 1, b & 1, t);
          sy += lerp((a >> 1) & 1, (b >> 1) & 1, t);
          sz += lerp((a >> 2) & 1, (b >> 2) & 1, t);
          n++;
        }
        cid[I(x, y, z)] = pos.length / 3;
        pos.push(bmin.x + (x + sx / n) * cell, bmin.y + (y + sy / n) * cell, bmin.z + (z + sz / n) * cell);
      }
    }
  }
  const idx: number[] = [];
  const quad = (a: number, b: number, cc: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || cc < 0 || d < 0) return;
    if (flip) idx.push(a, b, cc, a, cc, d);
    else idx.push(a, cc, b, a, d, cc);
  };
  for (let z = 0; z < nz - 1; z++) {
    for (let y = 0; y < ny - 1; y++) {
      for (let x = 0; x < nx - 1; x++) {
        const v0 = val[I(x, y, z)] < 0;
        if (y > 0 && z > 0 && v0 !== val[I(x + 1, y, z)] < 0)
          quad(cid[I(x, y - 1, z - 1)], cid[I(x, y, z - 1)], cid[I(x, y, z)], cid[I(x, y - 1, z)], v0);
        if (x > 0 && z > 0 && v0 !== val[I(x, y + 1, z)] < 0)
          quad(cid[I(x - 1, y, z - 1)], cid[I(x - 1, y, z)], cid[I(x, y, z)], cid[I(x, y, z - 1)], v0);
        if (x > 0 && y > 0 && v0 !== val[I(x, y, z + 1)] < 0)
          quad(cid[I(x - 1, y - 1, z)], cid[I(x, y - 1, z)], cid[I(x, y, z)], cid[I(x - 1, y, z)], v0);
      }
    }
  }
  return { pos, idx };
}

const sdfGrad = (f: (x: number, y: number, z: number) => number, x: number, y: number, z: number, h: number) =>
  V(f(x + h, y, z) - f(x - h, y, z), f(x, y + h, z) - f(x, y - h, z), f(x, y, z + h) - f(x, y, z - h)).normalize();

export function rockSDF(chunks: RockChunk[], s: number, seed: number) {
  const parts = chunks.map((ch) => {
    const sd = sdPlaneSet(ch.planes, Math.max(0.004, P.rBevel * 0.25) * s);
    const cy = Math.cos(ch.yaw);
    const sy = Math.sin(ch.yaw);
    const o = ch.off;
    let r = 0;
    for (const f of polytope(ch.planes)) for (const v of f.poly) r = Math.max(r, v.length());
    return {
      r,
      o,
      f: (x: number, y: number, z: number) => {
        x -= o.x;
        y -= o.y;
        z -= o.z;
        return sd(x * cy - z * sy, y, x * sy + z * cy);
      },
    };
  });
  const nz = makeNoise(seed);
  const nz2 = makeNoise(seed + 9);
  const tilt = P.rStrataTilt * DEG;
  const up = V(Math.sin(tilt), Math.cos(tilt), 0.4 * Math.sin(tilt)).normalize();
  const band = 0.15 * s;
  const kU = 0.012 * s;
  const wa = P.rWarp * s;
  const fr = P.rFreq / s;
  const cf = P.rCrackScale / s;
  const th = Math.max(0.01, P.rStrataThick) * s;
  const ridged = (x: number, y: number, z: number) => {
    let a = 1;
    let f = 1;
    let sum = 0;
    let nn = 0;
    for (let o = 0; o < 5; o++) {
      const v = 1 - Math.abs(nz(x * f, y * f, z * f) * 1.6);
      sum += a * v * v;
      nn += a;
      a *= 0.5;
      f *= 2.07;
    }
    return sum / nn - 0.5;
  };
  const base = (x: number, y: number, z: number) => {
    let d = 1e9;
    for (const p of parts) {
      const e = Math.hypot(x - p.o.x, y - p.o.y, z - p.o.z) - p.r;
      if (e > d + kU && e > band) continue;
      d = parts.length > 1 ? sminR(d, p.f(x, y, z), kU) : p.f(x, y, z);
    }
    return d;
  };
  return (x: number, y: number, z: number) => {
    const w = wa * nz2((x / s) * 1.2, (y / s) * 1.2, (z / s) * 1.2);
    const qx = x + w;
    const qy = y + w * 0.6;
    const qz = z - w;
    let d = base(qx, qy, qz);
    if (d > band || d < -band * 1.4) return d;
    if (P.rStrata > 0) {
      const h = (qx * up.x + qy * up.y + qz * up.z) / th;
      const L = Math.floor(h);
      const t = h - L;
      d +=
        P.rStrata *
        s *
        (0.08 * hash3(L, seed, 3) +
          0.02 * nz((x / s) * 6, L * 3.1, (z / s) * 6) +
          0.03 * (1 - sstep(0, 0.18, Math.min(t, 1 - t))));
    }
    if (P.rAmp > 0) d -= P.rAmp * s * ridged(qx * fr, qy * fr, qz * fr);
    if (P.rCracks > 0) {
      const e = worley3(qx * cf, qy * cf * 0.85, qz * cf, seed);
      if (e < 0.05) {
        d +=
          P.rCracks *
          s *
          (1 - sstep(0, 0.035, e)) *
          sstep(0.1, 0.35, nz2((x / s) * 1.1 + 4, (y / s) * 1.1, (z / s) * 1.1));
      }
    }
    if (P.rFine > 0) d -= P.rFine * s * nz((x / s) * 18, (y / s) * 18, (z / s) * 18);
    return d;
  };
}

function simplifyPlanes(planes: PlaneSpec[], keep: number) {
  const area = new Map<number, number>();
  for (const f of polytope(planes)) {
    if (f.pi < 0) continue;
    let a = 0;
    for (let i = 1; i < f.poly.length - 1; i++) {
      a += V().crossVectors(f.poly[i].clone().sub(f.poly[0]), f.poly[i + 1].clone().sub(f.poly[0])).length();
    }
    area.set(f.pi, a);
  }
  const cand = planes
    .map((_, i) => i)
    .filter((i) => !planes[i].keep && area.has(i))
    .sort((a, b) => area.get(b)! - area.get(a)!);
  if (cand.length < 6) return planes;
  const drop = new Set(cand.slice(Math.max(4, Math.round(cand.length * keep))));
  return planes.filter((_, i) => !drop.has(i));
}

const ROCK_TRI_BUDGET = 250000;
const ROCK_BEVEL = [
  [0.55, 1],
  [0.9, 0.35],
  [0.97, 0.13],
  [0.99, 0.05],
];
let rockDraft = false;
let rockPreview = false;

export function buildRocks(lod: number): THREE.Mesh {
  return buildRockMeshes(lod)[0];
}

/** River boulders, stones, clusters and ledges: one mesh, moss included, coloured by a kit atlas if one is chosen. */
function buildRiverMeshes(lod: number): THREE.Mesh[] {
  const kit = activeKit();
  const skin = kit ? rockSkin(kit) : null;
  const geo = buildRiverGeometry(P, { lod, smooth: rockStyle() === 'stylized', paint: skin?.paint });
  const m = new THREE.Mesh(geo, skin ? skin.material : mats.rock);
  m.name = 'Rock';
  return [m];
}

export function buildRockMeshes(lod: number): THREE.Mesh[] {
  if (isRiverForm(P.rKind)) return buildRiverMeshes(lod);
  const st = rockStyle();
  const mb = new MeshBuilder(true);
  const useMossShell = P.rMoss > 0 && !!state.mossTex;
  const mossMb = useMossShell ? new MeshBuilder(true) : null;
  const rng = new RNG(P.seed);
  const n = Math.max(1, Math.round(P.rCount));
  const ts = P.rTexScale;
  const white = new THREE.Color(1, 1, 1);
  const base = new THREE.Color(P.rColor);
  const moss = new THREE.Color(P.rMossColor);
  const top = new THREE.Color(P.rTopColor);
  const shadow = new THREE.Color(P.rShadowColor);
  const light = top.clone().lerp(white, 0.45);
  const dirt = new THREE.Color('#4e4232');
  const alt = base.clone().offsetHSL(0.01, 0.02, 0.06);

  for (let r = 0; r < n; r++) {
    const sizeMul = n > 1 ? lerp(1, 0.35, rng.next() * P.rPileVar) : 1;
    const ang = rng.next() * Math.PI * 2;
    const rad = n > 1 ? Math.sqrt(rng.next()) * P.rPileR : 0;
    const off = V(Math.cos(ang) * rad, 0, Math.sin(ang) * rad);
    const rot = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(n > 1 ? rng.sym() * 0.3 : 0, rng.next() * Math.PI * 2, n > 1 ? rng.sym() * 0.3 : 0)
    );
    const seed = P.seed * 31 + r * 101 + 1;
    const crng = new RNG(seed);
    const noise = makeNoise(seed);
    const { chunks, s } = rockChunks(crng, sizeMul);
    const verts: { p: THREE.Vector3; n: THREE.Vector3; c: THREE.Color; u: number; v: number; mw: number }[] = [];
    const tris: number[] = [];

    if (st !== 'real') {
      const passes = Math.max(0, Math.round(st === 'stylized' ? P.rBevelSeg : P.rBevelSegLow) - lod);
      const polys: { n: THREE.Vector3; bevel: number; pi: number; ch: RockChunk; poly: THREE.Vector3[] }[] = [];
      for (const ch of chunks) {
        let pl = lod >= 2 && P.rLodCuts < 1 ? simplifyPlanes(ch.planes, P.rLodCuts) : ch.planes;
        let w = Math.min(P.rBevel * ch.size * (st === 'stylized' ? 1 : 0.8), 0.35 * ch.lim);
        if (w < 1e-3 * ch.lim) w = 0;
        for (let k = 0; k < passes && w > 0; k++) {
          pl = chamferPlanes(pl, w * ROCK_BEVEL[k][1], k ? ROCK_BEVEL[k][0] : P.rKind === 'columns' ? 0.45 : 0.55);
        }
        for (const f of polytope(pl)) {
          const pr: Partial<PlaneSpec> = f.pi >= 0 ? pl[f.pi] : {};
          polys.push({
            n: f.n.clone().applyAxisAngle(UP, ch.yaw),
            bevel: pr.bevel || 0,
            pi: f.pi,
            ch,
            poly: f.poly.map((v) => v.clone().applyAxisAngle(UP, ch.yaw).add(ch.off)),
          });
        }
      }
      let y0 = Infinity;
      let y1 = -Infinity;
      for (const q of polys) {
        for (const v of q.poly) {
          y0 = Math.min(y0, v.y);
          y1 = Math.max(y1, v.y);
        }
      }
      const H = Math.max(1e-4, y1 - y0);
      const cos = Math.cos(35 * DEG);
      const key = (v: THREE.Vector3) => Math.round(v.x * 1e4) + ',' + Math.round(v.y * 1e4) + ',' + Math.round(v.z * 1e4);
      const at = new Map<string, THREE.Vector3[]>();
      if (st === 'stylized') {
        for (const q of polys) {
          for (const v of q.poly) {
            const k = key(v);
            if (!at.has(k)) at.set(k, []);
            at.get(k)!.push(q.n);
          }
        }
      }
      const mossAt = (p: THREE.Vector3, nn: THREE.Vector3) =>
        P.rMoss > 0
          ? sstep(0, 0.12, nn.y + 0.3 * noise((p.x / s) * 3, (p.y / s) * 3 + 11, (p.z / s) * 3) - (1 - P.rMossHeight)) * P.rMoss
          : 0;
      for (const q of polys) {
        const fn = q.n;
        const [tu, tv] = rockUV(fn);
        const fh = hash3(q.pi * 7 + 3, chunks.indexOf(q.ch), r);
        const cen = q.poly.reduce((a, v) => a.add(v), V()).divideScalar(q.poly.length);
        let fc: THREE.Color | null = null;
        if (st === 'lowpoly') {
          const ht = (cen.y - y0) / H;
          fc = base
            .clone()
            .multiplyScalar(
              clamp(
                (1 + P.rFaceVar * (fh * 2 - 1)) *
                  (1 + P.rColorVar * 0.5 * noise((cen.x / s) * 2.3 + 7, (cen.y / s) * 2.3, (cen.z / s) * 2.3)) *
                  lerp(1 - 0.35 * clamp(P.rCavity, 0, 1.5), 1, sstep(0, 0.3, ht)) *
                  (fn.y < -0.2 ? 1 - 0.3 * clamp(P.rCavity, 0, 1.5) : 1),
                0,
                1.3
              )
            );
          fc.lerp(top, sstep(0.35, 0.9, fn.y) * P.rTop);
          if (q.bevel) fc.lerp(light, P.rEdge * 0.6);
          if (!useMossShell) fc.lerp(moss.clone().multiplyScalar(1 + P.rFaceVar * (fh - 0.5)), mossAt(cen, fn));
        }
        const ids = q.poly.map((p) => {
          let nn = fn;
          if (st === 'stylized') {
            const sum = V();
            for (const m of at.get(key(p)) || []) if (m.dot(fn) >= cos) sum.add(m);
            nn = sum.normalize();
          }
          const mw = st === 'lowpoly' ? mossAt(cen, fn) : mossAt(p, nn);
          let c = fc;
          if (!c) {
            const ht = (p.y - y0) / H;
            c = shadow
              .clone()
              .lerp(base, lerp(1, sstep(0, 0.42, ht), clamp(P.rCavity, 0, 1)))
              .multiplyScalar(
                clamp(
                  (1 + 0.12 * P.rFaceVar * (fh * 2 - 1)) *
                    (1 + P.rColorVar * 0.4 * noise((p.x / s) * 2.3 + 7, (p.y / s) * 2.3, (p.z / s) * 2.3)),
                  0,
                  1.3
                )
              );
            c.lerp(top, sstep(0.35, 0.75, nn.y) * P.rTop);
            if (q.bevel) c.lerp(light, P.rEdge * (q.bevel > 1 ? 0.7 : 0.45));
            if (!useMossShell) c.lerp(moss, mw);
          }
          verts.push({ p, n: nn, c, u: p.dot(tu) * ts + r * 0.37, v: p.dot(tv) * ts + r * 0.61, mw });
          return verts.length - 1;
        });
        for (let k = 1; k < ids.length - 1; k++) tris.push(ids[0], ids[k], ids[k + 1]);
      }
    } else {
      const f = rockSDF(chunks, s, seed);
      const bmin = V(Infinity, Infinity, Infinity);
      const bmax = V(-Infinity, -Infinity, -Infinity);
      for (const ch of chunks) {
        for (const fc of polytope(ch.planes)) {
          for (const v of fc.poly) {
            const w = v.clone().applyAxisAngle(UP, ch.yaw).add(ch.off);
            bmin.min(w);
            bmax.max(w);
          }
        }
      }
      const pad = 0.12 * s + P.rWarp * s;
      bmin.addScalar(-pad);
      bmax.addScalar(pad);
      const ext = bmax.clone().sub(bmin);
      const lodK = Math.sqrt(1 / Math.max(0.01, [1, P.rLod1, Math.min(P.rLod2, P.rLod1)][lod]));
      const draftK = rockDraft && rockPreview ? 2 : 1;
      let cell: number;
      const d = realDetail();
      if (P.rTris > 0) {
        let area = 0;
        for (const ch of chunks) {
          for (const fc of polytope(ch.planes)) {
            if (fc.pi < 0) continue;
            for (let i = 1; i < fc.poly.length - 1; i++) {
              area += V().crossVectors(fc.poly[i].clone().sub(fc.poly[0]), fc.poly[i + 1].clone().sub(fc.poly[0])).length() / 2;
            }
          }
        }
        const targetTris = d < 1 ? Math.max(40, Math.round(P.rTris * d * d)) : P.rTris;
        cell = Math.sqrt((2.7 * area) / (targetTris / n));
      } else {
        const effRes = d < 1 ? Math.max(6, Math.round(lerp(8, Math.max(10, P.rRes), d * d))) : Math.max(6, P.rRes);
        cell =
          Math.max(ext.x, ext.y, ext.z) /
          (effRes * Math.max(0.35, 1 / Math.cbrt(n)) * (P.rKind === 'columns' ? 0.75 : 1));
      }
      cell *= lodK * draftK;
      cell = Math.max(cell, Math.max(ext.x, ext.y, ext.z) / 240);
      while ((ext.x / cell) * (ext.z / cell) * 4 * n > ROCK_TRI_BUDGET * (lod ? 0.4 : 1)) cell *= 1.15;
      let { pos, idx } = surfaceNets(f, bmin, bmax, cell);
      if (idx.length === 0) {
        cell *= 0.7;
        ({ pos, idx } = surfaceNets(f, bmin, bmax, cell));
      }
      const h = cell * 0.5;
      let y0 = Infinity;
      let y1 = -Infinity;
      for (let i = 1; i < pos.length; i += 3) {
        y0 = Math.min(y0, pos[i]);
        y1 = Math.max(y1, pos[i]);
      }
      const H = Math.max(1e-4, y1 - y0);
      const ao = (p: THREE.Vector3, nn: THREE.Vector3) => {
        let o = 0;
        let wt = 1;
        for (let i = 1; i <= 5; i++) {
          const hh = 0.035 * s * i;
          o += (wt * (hh - f(p.x + nn.x * hh, p.y + nn.y * hh, p.z + nn.z * hh))) / hh;
          wt *= 0.6;
        }
        return clamp(1 - o * 0.55, 0, 1);
      };
      const curv = (p: THREE.Vector3) => {
        const hh = 0.03 * s;
        const c0 = f(p.x, p.y, p.z);
        return (
          ((f(p.x + hh, p.y, p.z) +
            f(p.x - hh, p.y, p.z) +
            f(p.x, p.y + hh, p.z) +
            f(p.x, p.y - hh, p.z) +
            f(p.x, p.y, p.z + hh) +
            f(p.x, p.y, p.z - hh) -
            6 * c0) /
            hh) *
          s
        );
      };
      const nzc = makeNoise(seed + 21);
      const cols: THREE.Color[] = [];
      const nors: THREE.Vector3[] = [];
      const ps: THREE.Vector3[] = [];
      const mws: number[] = [];
      for (let i = 0; i < pos.length; i += 3) {
        let x = pos[i];
        let y = pos[i + 1];
        let z = pos[i + 2];
        {
          const g = sdfGrad(f, x, y, z, h);
          const d = clamp(f(x, y, z), -h, h);
          x -= g.x * d;
          y -= g.y * d;
          z -= g.z * d;
        }
        const p = V(x, y, z);
        const nn = sdfGrad(f, x, y, z, h);
        const a = ao(p, nn);
        const cu = curv(p);
        const q = p.clone().divideScalar(s);
        const ht = (y - y0) / H;
        const c = base.clone().lerp(alt, sstep(-0.3, 0.3, nzc(q.x * 1.5, q.y * 1.5, q.z * 1.5)) * clamp(P.rColorVar * 2, 0, 1));
        let k = 1 + P.rColorVar * 0.3 * nzc(q.x * 4, q.y * 4, q.z * 4);
        if (P.rBands > 0) k *= 1 + P.rBands * (hash3(Math.floor(q.y / Math.max(0.02, P.rStrataThick) + 0.5 * q.x), 2, 9) - 0.5);
        k *= 1 + P.rSpeckle * (hash3(Math.round(q.x * 90), Math.round(q.y * 90), Math.round(q.z * 90)) - 0.5);
        k *= 1 + clamp(cu * 0.04, 0, 0.35) * P.rEdge * 2;
        k *= lerp(1 - clamp(0.65 * P.rCavity, 0, 0.9), 1, a);
        c.multiplyScalar(clamp(k, 0, 1.4));
        c.lerp(dirt, P.rDirt * (1 - sstep(0, 0.22, ht)));
        c.lerp(top, P.rTop * 0.5 * sstep(0.6, 0.95, nn.y));
        let mw = 0;
        if (P.rMoss > 0) {
          const l = nzc(q.x * 7, q.y * 7, q.z * 7) + 0.5 * nzc(q.x * 19, q.y * 19, q.z * 19);
          mw = P.rMoss * sstep(1 - P.rMossHeight - 0.25, 1 - P.rMossHeight + 0.25, nn.y) * sstep(-0.1, 0.2, l);
          if (!useMossShell) {
            c.lerp(
              moss.clone().multiplyScalar(lerp(0.8, 1.15, hash3(Math.round(q.x * 9), Math.round(q.z * 9), 1))),
              mw
            );
          }
        }
        ps.push(p);
        nors.push(nn);
        cols.push(c);
        mws.push(mw);
      }
      const vid = new Map<number, number>();
      for (let t = 0; t < idx.length; t += 3) {
        const a = ps[idx[t]];
        const b = ps[idx[t + 1]];
        const c = ps[idx[t + 2]];
        const fn = V().crossVectors(b.clone().sub(a), c.clone().sub(a));
        const ax = Math.abs(fn.x) > Math.abs(fn.y) && Math.abs(fn.x) > Math.abs(fn.z) ? 0 : Math.abs(fn.y) > Math.abs(fn.z) ? 1 : 2;
        for (let k = 0; k < 3; k++) {
          const i = idx[t + k];
          const kk = i * 3 + ax;
          let id = vid.get(kk);
          if (id === undefined) {
            const p = ps[i];
            const uv = ax === 0 ? [p.z, p.y] : ax === 1 ? [p.x, p.z] : [p.x, p.y];
            verts.push({ p, n: nors[i], c: cols[i], u: uv[0] * ts + r * 0.37, v: uv[1] * ts + r * 0.61, mw: mws[i] });
            id = verts.length - 1;
            vid.set(kk, id);
          }
          tris.push(id);
        }
      }
    }

    let minY = Infinity;
    let maxY = -Infinity;
    const wp = verts.map((v) => {
      const p = v.p.clone().applyQuaternion(rot);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
      return p;
    });
    const lift = -minY - P.rSink * (maxY - minY);
    const wpos = wp.map((p) => p.clone().add(off).setY(p.y + lift));
    const wnors = verts.map((v) => v.n.clone().applyQuaternion(rot));
    const base0 = mb.count;
    verts.forEach((v, i) => mb.vert(wpos[i], wnors[i], v.u, v.v, v.c));
    for (let t = 0; t < tris.length; t += 3) mb.tri(base0 + tris[t], base0 + tris[t + 1], base0 + tris[t + 2]);
    if (mossMb) {
      const mCol = new THREE.Color();
      for (let t = 0; t < tris.length; t += 3) {
        const i0 = tris[t], i1 = tris[t + 1], i2 = tris[t + 2];
        const mw0 = verts[i0].mw, mw1 = verts[i1].mw, mw2 = verts[i2].mw;
        if (Math.max(mw0, mw1, mw2) <= 0.15 || (mw0 + mw1 + mw2) / 3 <= 0.08) continue;
        const mBase = mossMb.count;
        for (const i of [i0, i1, i2]) {
          const v = verts[i];
          const wn = wnors[i];
          const dOff = v.mw > 0.12 ? 0.002 + 0.012 * clamp(v.mw, 0, 1) : -0.004;
          const p = wpos[i].clone().addScaledVector(wn, dOff);
          const br = clamp(0.84 + 0.18 * wn.y, 0.72, 1.05);
          mCol.setRGB(br, br, br);
          mossMb.vert(p, wn, v.u, v.v, mCol);
        }
        mossMb.tri(mBase, mBase + 1, mBase + 2);
      }
    }
  }
  const m = new THREE.Mesh(mb.build(), mats.rock);
  m.name = 'Rock';
  const out: THREE.Mesh[] = [m];
  if (mossMb && mossMb.count) {
    const mm = new THREE.Mesh(mossMb.build(), mats.moss);
    mm.name = 'RockMoss';
    out.push(mm);
  }
  return out;
}

export function makeRockTex() {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d')!;
  const rng = new RNG(21);
  x.fillStyle = '#b5b1aa';
  x.fillRect(0, 0, S, S);
  const wrap = (f: () => void) => {
    for (const ox of [-S, 0, S]) {
      for (const oy of [-S, 0, S]) {
        x.save();
        x.translate(ox, oy);
        f();
        x.restore();
      }
    }
  };
  for (let i = 0; i < 260; i++) {
    const px = rng.next() * S;
    const py = rng.next() * S;
    const r = rng.range(8, 70);
    const l = rng.range(55, 85);
    const a = rng.range(0.05, 0.18);
    const hu = rng.range(25, 45);
    const sa = rng.range(3, 10);
    const rr = r * rng.range(0.5, 1);
    const rot = rng.next() * 3;
    wrap(() => {
      x.fillStyle = `hsla(${hu},${sa}%,${l}%,${a})`;
      x.beginPath();
      x.ellipse(px, py, r, rr, rot, 0, Math.PI * 2);
      x.fill();
    });
  }
  for (let i = 0; i < 4000; i++) {
    const px = rng.next() * S;
    const py = rng.next() * S;
    x.fillStyle = `rgba(${rng.next() < 0.5 ? '30,28,26' : '235,232,225'},${rng.range(0.15, 0.45)})`;
    x.fillRect(px, py, rng.range(1, 3), rng.range(1, 3));
  }
  for (let i = 0; i < 26; i++) {
    let px = rng.next() * S;
    let py = rng.next() * S;
    const pts: [number, number][] = [[px, py]];
    let a = rng.next() * 6.28;
    for (let k = 0; k < 12; k++) {
      a += rng.sym() * 0.7;
      px += Math.cos(a) * rng.range(6, 18);
      py += Math.sin(a) * rng.range(6, 18);
      pts.push([px, py]);
    }
    const w = rng.range(0.8, 2.2);
    wrap(() => {
      x.strokeStyle = 'rgba(40,36,32,.55)';
      x.lineWidth = w;
      x.beginPath();
      pts.forEach(([a2, b], k) => (k ? x.lineTo(a2, b) : x.moveTo(a2, b)));
      x.stroke();
    });
  }
  return finishTex(new THREE.CanvasTexture(c), true);
}

/* ------------------------------------------------- low-poly / stylized */
const solidStyle = () => P.style !== 'cards';
const shadeFlat = (key: 'tFoliageShade' | 'tTrunkShade', auto: boolean) => (P[key] === 'auto' ? auto : P[key] === 'flat');

function fps(cand: THREE.Vector3[], k: number) {
  if (cand.length <= k) return cand.slice();
  let first = 0;
  for (let i = 1; i < cand.length; i++) if (cand[i].y > cand[first].y) first = i;
  const out = [cand[first]];
  const dmin = cand.map((p) => p.distanceToSquared(cand[first]));
  while (out.length < k) {
    let bi = 0;
    for (let i = 1; i < cand.length; i++) if (dmin[i] > dmin[bi]) bi = i;
    out.push(cand[bi]);
    for (let i = 0; i < cand.length; i++) dmin[i] = Math.min(dmin[i], cand[i].distanceToSquared(cand[bi]));
  }
  return out;
}

function canopyColor(out: THREE.Color, y: number, localT: number, shade: number, box: THREE.Box3) {
  const g = clamp((y - box.min.y) / Math.max(1e-3, box.max.y - box.min.y), 0, 1);
  const t = clamp(0.45 * g + 0.55 * localT, 0, 1);
  return out.copy(new THREE.Color(P.tLeafColor)).lerp(new THREE.Color(P.tLeafColor2), t * t * (3 - 2 * t)).multiplyScalar(shade);
}

function wrapTriU(u0: number, u: number, period: number) {
  let d = u - u0;
  while (d > period * 0.5) d -= period;
  while (d < -period * 0.5) d += period;
  return u0 + d;
}

function sphereUV(p: THREE.Vector3, c: THREE.Vector3, n?: THREE.Vector3): [number, number] {
  const dx = p.x - c.x;
  const dz = p.z - c.z;
  const u = (Math.atan2(dz, dx) / (Math.PI * 2) + 0.5) * 2;
  const ny = n ? n.y : (p.y - c.y) / Math.max(1e-4, Math.hypot(dx, p.y - c.y, dz));
  return [u, lerp(0.42, 0.98, clamp(ny * 0.5 + 0.5, 0, 1))];
}

function addBlobs(mb: MeshBuilder, blobs: { c: THREE.Vector3; r: number; seed: number }[], lod: number) {
  const leafy = P.mode === 'tree' && P.tCanopy === 'leafy';
  const flat = leafy || shadeFlat('tFoliageShade', P.style === 'lowpoly');
  const tex = !!P.tSolidTex;
  const base = P.tBlobAuto ? (flat ? [1, 1, 0][lod] : [2, 1, 1][lod]) : Math.max(0, Math.round(P.tBlobSub) - lod);
  const detail = Math.max(0, base + detailSub());
  const box = new THREE.Box3();
  for (const b of blobs) box.expandByPoint(b.c.clone().addScalar(b.r)).expandByPoint(b.c.clone().addScalar(-b.r));
  const col = new THREE.Color();
  const keepN = Math.max(1, Math.ceil(blobs.length * [1, 0.65, 0.4][lod]));
  const grow = Math.pow(blobs.length / keepN, 0.3);
  for (const b0 of blobs.slice(0, keepN)) {
    const b = { ...b0, r: b0.r * grow };
    if (leafy) crownLeaves(mb, P, b.c, b.r, b.seed, lod);
    const { pos, faces } = icosphere(detail);
    const noise = makeNoise(b.seed);
    const rng = new RNG(b.seed);
    const shade = rng.range(0.9, 1.06);
    const jr = P.tFacetJit > 0 ? new RNG(b.seed + 777) : null;
    const pts = pos.map((u) => {
      let k = Math.max(0.3, 1 + P.tBlobLump * noise(u.x * 1.6 + 3, u.y * 1.6, u.z * 1.6) + (flat ? rng.sym() * P.tBlobLump * 0.35 : 0));
      if (jr) k = Math.max(0.3, k * (1 + jr.sym() * P.tFacetJit));
      return V(u.x * k, u.y * k * 0.82, u.z * k).multiplyScalar(b.r).add(b.c);
    });
    if (flat) {
      for (const [a, c2, d] of faces) {
        const fn = V().crossVectors(pts[c2].clone().sub(pts[a]), pts[d].clone().sub(pts[a])).normalize();
        const cy = (pts[a].y + pts[c2].y + pts[d].y) / 3;
        if (tex) {
          const s = shade * lerp(0.76, 1.02, clamp(fn.y * 0.5 + 0.5, 0, 1));
          col.setRGB(s, s * 1.01, Math.min(1, s * 1.03));
        } else if (leafy) {
          const tone = fn.y > 0.55 ? 1 : fn.y > -0.3 ? 0.43 : 0;
          col.set(P.tLeafColor).lerp(new THREE.Color(P.tLeafColor2), tone);
        } else canopyColor(col, cy, (cy - b.c.y) / (b.r * 1.64) + 0.5, shade, box);
        const uv0 = tex ? sphereUV(pts[a], b.c, fn) : [0, 0];
        for (const [idx, i] of [a, c2, d].entries()) {
          if (tex) {
            const uv = sphereUV(pts[i], b.c, fn);
            mb.vert(pts[i], fn, idx === 0 ? uv0[0] : wrapTriU(uv0[0], uv[0], 2), uv[1], col);
          } else mb.vert(pts[i], fn, 0, 0, col);
        }
        const k = mb.count;
        mb.tri(k - 3, k - 2, k - 1);
      }
    } else {
      const vn = pts.map(() => V());
      for (const [a, c2, d] of faces) {
        const fn = V().crossVectors(pts[c2].clone().sub(pts[a]), pts[d].clone().sub(pts[a]));
        vn[a].add(fn);
        vn[c2].add(fn);
        vn[d].add(fn);
      }
      if (tex) {
        for (const [a, c2, d] of faces) {
          const na = vn[a].clone().normalize();
          const uv0 = sphereUV(pts[a], b.c, na);
          for (const [idx, i] of [a, c2, d].entries()) {
            const n = vn[i].clone().normalize();
            const s = shade * lerp(0.76, 1.02, clamp(n.y * 0.5 + 0.5, 0, 1));
            col.setRGB(s, s * 1.01, Math.min(1, s * 1.03));
            const uv = sphereUV(pts[i], b.c, n);
            mb.vert(pts[i], n, idx === 0 ? uv0[0] : wrapTriU(uv0[0], uv[0], 2), uv[1], col);
          }
          const k = mb.count;
          mb.tri(k - 3, k - 2, k - 1);
        }
      } else {
        const o = mb.count;
        pts.forEach((p, i) => {
          canopyColor(col, p.y, (p.y - b.c.y) / (b.r * 1.64) + 0.5, shade, box);
          mb.vert(p, vn[i].normalize(), 0, 0, col);
        });
        for (const [a, c2, d] of faces) mb.tri(o + a, o + c2, o + d);
      }
    }
  }
}

function addCones(mb: MeshBuilder, tiers: { c: THREE.Vector3; r: number; h: number; seed: number }[], lod: number) {
  const flat = shadeFlat('tFoliageShade', P.style === 'lowpoly');
  const tex = !!P.tSolidTex;
  const segs = Math.max(3, Math.round((flat ? [7, 6, 5][lod] : [14, 10, 8][lod]) * detailK));
  const box = new THREE.Box3();
  for (const t of tiers) {
    box.expandByPoint(t.c);
    box.expandByPoint(t.c.clone().add(V(0, t.h, 0)));
  }
  const col = new THREE.Color();
  for (const t of tiers) {
    const rng = new RNG(t.seed);
    const ring: THREE.Vector3[] = [];
    const ph = rng.next() * 6.28;
    const shade = rng.range(0.9, 1.05);
    const ax = rng.sym();
    const az = rng.sym();
    const uReps = Math.max(2, Math.round(t.r * 1.7));
    for (let i = 0; i < segs; i++) {
      const a = ph + (i / segs) * Math.PI * 2;
      const rr = t.r * (1 + (flat ? rng.sym() * 0.12 : 0));
      ring.push(V(Math.cos(a) * rr, -t.h * (0.08 + P.tConeDroop * 0.4) * rng.range(0.5, 1.5), Math.sin(a) * rr).add(t.c));
    }
    const apex = t.c.clone().add(V(ax * t.r * 0.05, t.h, az * t.r * 0.05));
    const under = t.c.clone().add(V(0, t.h * 0.18, 0));
    for (let i = 0; i < segs; i++) {
      const r0 = ring[i];
      const r1 = ring[(i + 1) % segs];
      const u0 = (i / segs) * uReps;
      const u1 = ((i + 1) / segs) * uReps;
      const uA = (u0 + u1) * 0.5;
      const fn = V().crossVectors(apex.clone().sub(r0), r1.clone().sub(r0)).normalize();
      if (flat) {
        if (tex) col.setRGB(shade * 0.96, shade * 0.98, Math.min(1, shade * 1.02));
        else canopyColor(col, (r0.y + r1.y + apex.y) / 3, 0.45, shade, box);
        mb.vert(r0, fn, u0, tex ? 0.02 : 0, col);
        mb.vert(apex, fn, uA, tex ? 0.98 : 0, col);
        mb.vert(r1, fn, u1, tex ? 0.02 : 0, col);
      } else {
        const sn = (p: THREE.Vector3) => {
          const rad = V(p.x - t.c.x, 0, p.z - t.c.z).normalize();
          return rad.multiplyScalar(t.h).add(V(0, t.r, 0)).normalize();
        };
        if (tex) col.setRGB(shade * 0.85, shade * 0.88, Math.min(1, shade * 0.92));
        else canopyColor(col, r0.y, 0.1, shade, box);
        mb.vert(r0, sn(r0), u0, tex ? 0.02 : 0, col);
        if (tex) col.setRGB(shade, shade * 1.01, Math.min(1, shade * 1.03));
        else canopyColor(col, apex.y, 1, shade, box);
        mb.vert(apex, sn(r0).lerp(sn(r1), 0.5).normalize(), uA, tex ? 0.98 : 0, col);
        if (tex) col.setRGB(shade * 0.85, shade * 0.88, Math.min(1, shade * 0.92));
        else canopyColor(col, r1.y, 0.1, shade, box);
        mb.vert(r1, sn(r1), u1, tex ? 0.02 : 0, col);
      }
      let k = mb.count;
      mb.tri(k - 3, k - 2, k - 1);
      const bn = V().crossVectors(r0.clone().sub(under), r1.clone().sub(under)).normalize();
      if (tex) col.setRGB(0.45 * shade, 0.48 * shade, 0.5 * shade);
      else canopyColor(col, r0.y, 0, shade * 0.7, box);
      for (const p of [under, r0, r1]) mb.vert(p, bn, tex ? 0.5 : 0, tex ? 0.5 : 0, col);
      k = mb.count;
      mb.tri(k - 3, k - 2, k - 1);
    }
  }
}

function buildJaggedUmbrella(
  mb: MeshBuilder,
  o: {
    center: THREE.Vector3;
    axis: THREE.Vector3;
    r: number;
    h: number;
    lobes: number;
    shoulderR: number;
    shoulderH: number;
    shoulderV: number;
    apexH: number;
    droopLobe: number;
    droopNotch: number;
    jagged: number;
    uReps: number;
    flat: boolean;
    tex: boolean;
    box: THREE.Box3;
    seed: number;
  }
) {
  const rng = new RNG(o.seed);
  const axis = o.axis.clone().normalize();
  const right = anyPerp(axis);
  const fwd = V().crossVectors(axis, right).normalize();
  const N = o.lobes * 2;
  const ph = rng.next() * Math.PI * 2;
  const jag = clamp(o.jagged, 0, 1);
  const shade = rng.range(0.93, 1.05);
  const rim: THREE.Vector3[] = [];
  const mid: THREE.Vector3[] = [];
  for (let i = 0; i < N; i++) {
    const a = ph + (i / N) * Math.PI * 2 + rng.sym() * (Math.PI / N) * 0.25 * jag;
    const lobe = i % 2 === 0;
    const rad = V().addScaledVector(right, Math.cos(a)).addScaledVector(fwd, Math.sin(a));
    const rr = o.r * (lobe ? 1 + jag * 0.3 : 1 - jag * 0.28) * rng.range(0.9, 1.12);
    const dy = (lobe ? -o.droopLobe : -o.droopNotch) * rng.range(0.82, 1.2);
    rim.push(o.center.clone().addScaledVector(rad, rr).addScaledVector(axis, dy));
    const mr = o.r * o.shoulderR * (lobe ? 1 + jag * 0.14 : 1 - jag * 0.1) * rng.range(0.92, 1.08);
    const my = o.h * o.shoulderH + (lobe ? -o.h * 0.03 : o.h * 0.03) * jag + rng.sym() * o.h * 0.04;
    mid.push(o.center.clone().addScaledVector(rad, mr).addScaledVector(axis, my));
  }
  const apex = o.center.clone().addScaledVector(axis, o.h * o.apexH).addScaledVector(right, rng.sym() * o.r * 0.05).addScaledVector(fwd, rng.sym() * o.r * 0.05);
  const under = o.center.clone().addScaledVector(axis, o.h * 0.12);
  const col = new THREE.Color();
  const cApex = new THREE.Color(Math.min(1, shade), Math.min(1, shade * 1.01), Math.min(1, shade * 1.03));
  const cMid = new THREE.Color(0.92 * shade, 0.94 * shade, Math.min(1, 0.98 * shade));
  const cRim = new THREE.Color(0.76 * shade, 0.8 * shade, 0.86 * shade);

  const smoothN = (p: THREE.Vector3) => {
    const d = p.clone().sub(o.center);
    const hProj = d.dot(axis);
    const radial = d.addScaledVector(axis, -hProj);
    const l = radial.length();
    if (l > 1e-4) radial.multiplyScalar(o.h / l);
    return radial.addScaledVector(axis, Math.max(0.2, o.r * 0.85)).normalize();
  };

  const emitTri = (
    p0: THREE.Vector3, u0: number, v0: number, c0: THREE.Color,
    p1: THREE.Vector3, u1: number, v1: number, c1: THREE.Color,
    p2: THREE.Vector3, u2: number, v2: number, c2: THREE.Color,
    colAvgY: number, localT: number
  ) => {
    const fn = V().crossVectors(p1.clone().sub(p0), p2.clone().sub(p0));
    if (fn.lengthSq() < 1e-12) return;
    fn.normalize();
    if (o.flat) {
      if (o.tex) {
        col.copy(c0).lerp(c1, 0.33).lerp(c2, 0.33);
      } else {
        canopyColor(col, colAvgY, localT, shade, o.box);
      }
      mb.vert(p0, fn, u0, v0, col);
      mb.vert(p1, fn, u1, v1, col);
      mb.vert(p2, fn, u2, v2, col);
    } else {
      if (o.tex) {
        mb.vert(p0, smoothN(p0), u0, v0, c0);
        mb.vert(p1, smoothN(p1), u1, v1, c1);
        mb.vert(p2, smoothN(p2), u2, v2, c2);
      } else {
        canopyColor(col, p0.y, localT, shade, o.box);
        mb.vert(p0, smoothN(p0), u0, v0, col);
        canopyColor(col, p1.y, localT, shade, o.box);
        mb.vert(p1, smoothN(p1), u1, v1, col);
        canopyColor(col, p2.y, localT, shade, o.box);
        mb.vert(p2, smoothN(p2), u2, v2, col);
      }
    }
    const k = mb.count;
    mb.tri(k - 3, k - 2, k - 1);
  };

  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    const u0 = (i / N) * o.uReps;
    const u1 = ((i + 1) / N) * o.uReps;
    const uA = (u0 + u1) * 0.5;
    // Upper cap: mid[i] -> mid[j] -> apex (CCW outward)
    emitTri(
      mid[i], u0, o.shoulderV, cMid,
      mid[j], u1, o.shoulderV, cMid,
      apex, uA, 0.98, cApex,
      (mid[i].y + mid[j].y + apex.y) / 3, 0.8
    );
    // Lower skirt: rim[i] -> rim[j] -> mid[j] and rim[i] -> mid[j] -> mid[i]
    emitTri(
      rim[i], u0, 0.0, cRim,
      rim[j], u1, 0.0, cRim,
      mid[j], u1, o.shoulderV, cMid,
      (rim[i].y + rim[j].y + mid[j].y) / 3, 0.35
    );
    emitTri(
      rim[i], u0, 0.0, cRim,
      mid[j], u1, o.shoulderV, cMid,
      mid[i], u0, o.shoulderV, cMid,
      (rim[i].y + mid[j].y + mid[i].y) / 3, 0.42
    );
    // Underside cap only for untextured solid mode (textured mode uses DoubleSide alpha fringe)
    if (!o.tex) {
      const bn = V().crossVectors(rim[j].clone().sub(under), rim[i].clone().sub(under)).normalize();
      canopyColor(col, rim[i].y, 0, shade * 0.65, o.box);
      for (const p of [under, rim[j], rim[i]]) mb.vert(p, bn, 0, 0, col);
      const k = mb.count;
      mb.tri(k - 3, k - 2, k - 1);
    }
  }
}

function addSkirts(mb: MeshBuilder, t: ReturnType<typeof genTree>, lod: number, _ageK: number) {
  const flat = shadeFlat('tFoliageShade', P.style === 'lowpoly');
  const tex = !!P.tSolidTex;
  const lobes = flat ? [6, 5, 4][lod] : [9, 7, 5][lod];
  const trunks = t.branches.filter((b) => b.level === 0);
  const n = Math.max(1, Math.round(P.tTiers));
  const frac0 = clamp(Math.max(P.tChildStart, P.tDeadLow), 0.08, 0.86);
  const specs: {
    center: THREE.Vector3;
    axis: THREE.Vector3;
    r: number;
    h: number;
    apexH: number;
    seed: number;
  }[] = [];
  const box = new THREE.Box3();
  trunks.forEach((trunk, ti) => {
    const rng = new RNG(P.seed * 31 + ti * 13 + 7);
    const rScale = clamp(trunk.length / Math.max(0.5, P.tTrunkLen), 0.35, 1.35);
    const span = Math.max(0.4, (1 - frac0) * trunk.length);
    const tierStep = span / n;
    for (let i = 0; i < n; i++) {
      const f = n > 1 ? i / (n - 1) : 0;
      const frac = lerp(frac0, 0.93, f);
      const s = sampleBranch(trunk, frac);
      const axis = s.T.clone().lerp(UP, 0.45).normalize();
      const r = Math.max(0.22, P.tConeR * rScale * lerp(1.0, 0.28, f) * rng.jitter(1, 0.09));
      const h = Math.max(0.24, tierStep * (0.95 + 0.55 * P.tConeOverlap) * lerp(1.08, 0.84, f));
      const apexH = i === n - 1 ? 1.05 : 0.92;
      const center = s.p.clone().addScaledVector(axis, -h * 0.16);
      specs.push({ center, axis, r, h, apexH, seed: P.seed * 23 + ti * 101 + i });
      box.expandByPoint(center.clone().addScalar(r)).expandByPoint(center.clone().addScaledVector(axis, h * apexH));
    }
  });
  for (const sp of specs) {
    buildJaggedUmbrella(mb, {
      center: sp.center,
      axis: sp.axis,
      r: sp.r,
      h: sp.h,
      lobes,
      shoulderR: 0.62,
      shoulderH: 0.44,
      shoulderV: 0.58,
      apexH: sp.apexH,
      droopLobe: sp.h * (0.12 + P.tConeDroop * 0.34),
      droopNotch: sp.h * (0.02 + P.tConeDroop * 0.14),
      jagged: P.tSkirtJagged,
      uReps: Math.max(2, Math.round(sp.r * 1.7)),
      flat,
      tex,
      box,
      seed: sp.seed,
    });
  }
}

function addPads(mb: MeshBuilder, t: ReturnType<typeof genTree>, lod: number, ageK: number) {
  const flat = shadeFlat('tFoliageShade', P.style === 'lowpoly');
  const tex = !!P.tSolidTex;
  const lobes = flat ? [6, 5, 4][lod] : [8, 6, 5][lod];
  const isDead = (br: BranchSpec): boolean => {
    for (let a: BranchSpec | undefined = br; a; a = a.par) if (a.bare || a.stub) return true;
    return false;
  };
  const live = t.branches.filter((br) => br.level > 0 && !isDead(br));
  const cand: THREE.Vector3[] = [];
  if (live.length) {
    let deep = 0;
    for (const br of live) deep = Math.max(deep, br.level);
    const hidden = P.tLevels >= 2 && deep === P.tLevels;
    for (const br of live) {
      if (hidden) {
        if (br.level === deep - 1) {
          cand.push(sampleBranch(br, 1).p);
          cand.push(sampleBranch(br, 0.72).p);
        } else if (br.level === deep) {
          cand.push(sampleBranch(br, 0.15).p);
        }
      } else if (br.level === deep) {
        cand.push(sampleBranch(br, 1).p);
        cand.push(sampleBranch(br, 0.68).p);
      } else if (deep >= 2 && br.level === deep - 1) {
        cand.push(sampleBranch(br, 1).p);
      }
    }
  } else {
    for (const tr of t.branches.filter((b) => b.level === 0 && !b.snapped)) {
      cand.push(tr.pts[tr.pts.length - 1]);
    }
  }
  if (!cand.length) return;
  const k = Math.max(1, Math.round(P.tBlobs * [1, 0.7, 0.45][lod]));
  const pts = fps(cand, k);
  const rng = new RNG(P.seed * 41 + 19);
  const trunkCenter = V();
  const trunks = t.branches.filter((b) => b.level === 0);
  for (const tr of trunks) trunkCenter.add(tr.pts[0]);
  if (trunks.length) trunkCenter.multiplyScalar(1 / trunks.length);
  const box = new THREE.Box3();
  const items = pts.map((p, i) => {
    const r = Math.max(0.24, P.tBlobSize * ageK * rng.jitter(1, P.tBlobVar));
    const h = r * lerp(0.3, 0.52, 1 - P.tConeDroop * 0.35);
    const out = V(p.x - trunkCenter.x, 0, p.z - trunkCenter.z);
    if (out.lengthSq() > 1e-4) out.normalize();
    const axis = UP.clone().lerp(out, 0.14).normalize();
    const center = p.clone().addScaledVector(axis, -h * 0.12);
    box.expandByPoint(center.clone().addScalar(r)).expandByPoint(center.clone().addScaledVector(axis, h));
    return { center, axis, r, h, seed: P.seed * 29 + i };
  });
  const weep = P.tTwigDroop >= 0.35 ? clamp((P.tTwigDroop - 0.3) / 0.4, 0, 1) : 0;
  for (const sp of items) {
    buildJaggedUmbrella(mb, {
      center: sp.center,
      axis: sp.axis,
      r: sp.r,
      h: sp.h,
      lobes,
      shoulderR: 0.68,
      shoulderH: 0.56,
      shoulderV: 0.55,
      apexH: 1.0,
      droopLobe: sp.h * (0.14 + P.tConeDroop * 0.38) + sp.r * weep * 1.1,
      droopNotch: sp.h * (0.04 + P.tConeDroop * 0.18) + sp.r * weep * 0.62,
      jagged: P.tSkirtJagged,
      uReps: Math.max(2, Math.round(sp.r * 2.0)),
      flat,
      tex,
      box,
      seed: sp.seed,
    });
  }
}

/**
 * Solid fan palm leaf: a thin stalk bending like a frond, then a pleated fan of ribs around the
 * hub (alternate ribs up and down, so it reads folded), tips sagging a little.
 */
function addSolidFan(mb: MeshBuilder, c: CardSpec, lod: number, c1: THREE.Color, c2: THREE.Color, col: THREE.Color) {
  const tex = !!P.tSolidTex;
  const side = c.side!.clone();
  let sgn = 1;
  {
    const tst = c.dir.clone().applyAxisAngle(side, 0.1);
    sgn = tst.y < c.dir.y ? 1 : -1;
  }
  const stemL = c.h * FAN_STEM;
  const R = c.h * (1 - FAN_STEM) * 0.95 * Math.min(1.6, c.w || 1);
  const segs = [3, 2, 1][lod];
  // The stalk carries the bend; the fan keeps the direction it ends with
  const bendVal = (c.bend || 0) * 0.6;
  const dA = bendVal / segs;
  const p = c.base.clone();
  const d = c.dir.clone();
  const sw = Math.max(0.01, c.h * 0.012);
  const emitTri = (
    a: THREE.Vector3, ua: number, va: number,
    b: THREE.Vector3, ub: number, vb: number,
    e: THREE.Vector3, ue: number, ve: number,
    k: number
  ) => {
    const fn = V().crossVectors(b.clone().sub(a), e.clone().sub(a));
    if (fn.lengthSq() < 1e-14) return;
    fn.normalize();
    if (tex) {
      const s = Math.min(1, lerp(0.84, 1.0, k) * c.tint.g);
      col.setRGB(s, s, s);
    } else {
      col.copy(c1).lerp(c2, k).multiplyScalar(c.tint.g);
    }
    mb.vert(a, fn, ua, va, col);
    mb.vert(b, fn, ub, vb, col);
    mb.vert(e, fn, ue, ve, col);
    let n = mb.count;
    mb.tri(n - 3, n - 2, n - 1);
    if (!tex) {
      const bn = fn.clone().negate();
      for (const q of [a, e, b]) mb.vert(q, bn, 0, 0, col);
      n = mb.count;
      mb.tri(n - 3, n - 2, n - 1);
    }
  };
  for (let i = 0; i < segs; i++) {
    d.applyAxisAngle(side, (sgn * dA) / 2);
    const q = p.clone().addScaledVector(d, stemL / segs);
    d.applyAxisAngle(side, (sgn * dA) / 2);
    const up = V().crossVectors(side, d).normalize();
    emitTri(
      p.clone().addScaledVector(side, -sw), tex ? 0.5 : 0, tex ? 0.04 : 0,
      p.clone().addScaledVector(side, sw), tex ? 0.5 : 0, tex ? 0.04 : 0,
      q.clone().addScaledVector(up, sw), tex ? 0.5 : 0, tex ? 0.04 : 0,
      0.1
    );
    p.copy(q);
  }
  const fwd = d.clone().normalize();
  const nrm = V().crossVectors(side, fwd).normalize();
  if (nrm.y < 0) nrm.negate();
  const N = [14, 10, 7][lod];
  const pleat = R * 0.07;
  const tips: THREE.Vector3[] = [];
  for (let k = 0; k < N; k++) {
    const th = lerp(-1.75, 1.75, k / (N - 1));
    const dir = fwd.clone().multiplyScalar(Math.cos(th)).addScaledVector(side, Math.sin(th));
    const L = R * lerp(0.85, 1, Math.abs(Math.cos(th * 0.5)));
    tips.push(
      p
        .clone()
        .addScaledVector(dir, L)
        .addScaledVector(nrm, (k % 2 ? -1 : 1) * pleat - R * 0.18 * Math.abs(Math.sin(th)))
    );
  }
  const hub = p.clone().addScaledVector(nrm, pleat * 0.3);
  for (let k = 0; k < N - 1; k++) {
    emitTri(
      hub, tex ? 0.5 : 0, tex ? 0.08 : 0,
      tips[k], tex ? k / (N - 1) : 0, tex ? 0.96 : 0,
      tips[k + 1], tex ? (k + 1) / (N - 1) : 0, tex ? 0.96 : 0,
      k % 2 ? 0.35 : 0.85
    );
  }
}

function addSolidFronds(mb: MeshBuilder, cards: CardSpec[], lod: number) {
  const tex = !!P.tSolidTex;
  const col = new THREE.Color();
  const c1 = new THREE.Color(P.tLeafColor);
  const c2 = new THREE.Color(P.tLeafColor2);
  for (const c of cards) {
    if (P.tFrondForm === 'fan') {
      addSolidFan(mb, c, lod, c1, c2, col);
      continue;
    }
    const segs = Math.max(2, Math.round(P.tFrondSegs * [1, 0.67, 0.5][lod] * detailK));
    const side = c.side!.clone();
    const W = c.h * (tex ? 0.38 : 0.32) * (c.w || 1);
    let sgn = 1;
    {
      const tst = c.dir.clone().applyAxisAngle(side, 0.1);
      sgn = tst.y < c.dir.y ? 1 : -1;
    }
    const bendVal = c.bend || 0;
    const dA = bendVal / segs;
    const chord = bendVal > 1e-4 ? 2 * (c.h / bendVal) * Math.sin(dA / 2) : c.h / segs;
    const rows: [THREE.Vector3, THREE.Vector3, THREE.Vector3, number][] = [];
    const p = c.base.clone();
    const d = c.dir.clone();
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const up = V().crossVectors(side, d).normalize();
      const w = tex
        ? i === segs
          ? W * 0.14
          : W * (0.55 + 0.45 * Math.sin(Math.PI * clamp(t * 0.9 + 0.1, 0, 1)))
        : i === segs
          ? 0.001
          : W * (0.35 + 0.65 * Math.sin(Math.PI * clamp(t * 0.9 + 0.1, 0, 1)));
      rows.push([
        p.clone().addScaledVector(side, -w),
        p.clone().addScaledVector(up, w * 0.25),
        p.clone().addScaledVector(side, w),
        t,
      ]);
      if (i < segs) {
        d.applyAxisAngle(side, (sgn * dA) / 2);
        p.addScaledVector(d, chord);
        d.applyAxisAngle(side, (sgn * dA) / 2);
      }
    }
    const tri = (
      a: THREE.Vector3, ua: number, va: number,
      b: THREE.Vector3, ub: number, vb: number,
      e: THREE.Vector3, ue: number, ve: number,
      t: number
    ) => {
      const fn = V().crossVectors(b.clone().sub(a), e.clone().sub(a));
      if (fn.lengthSq() < 1e-12) return;
      fn.normalize();
      if (tex) {
        const s = Math.min(1, lerp(0.86, 1.02, t) * c.tint.g);
        col.setRGB(s, s, s);
      } else {
        col.copy(c1).lerp(c2, t * 0.8).multiplyScalar(c.tint.g);
      }
      mb.vert(a, fn, ua, va, col);
      mb.vert(b, fn, ub, vb, col);
      mb.vert(e, fn, ue, ve, col);
      let k = mb.count;
      mb.tri(k - 3, k - 2, k - 1);
      if (!tex) {
        const bn = fn.clone().negate();
        for (const q of [a, e, b]) mb.vert(q, bn, 0, 0, col);
        k = mb.count;
        mb.tri(k - 3, k - 2, k - 1);
      }
    };
    for (let i = 0; i < segs; i++) {
      const [l0, m0, r0, t0] = rows[i];
      const [l1, m1, r1, t1] = rows[i + 1];
      if (!tex && lod < 2) {
        // Leave the central rib joined. Separate the outer leaflets with real cuts.
        for (const [a, b, u] of [[l0, l1, 0], [r0, r1, 1]] as const) {
          const root = m0.clone().lerp(a, 0.09);
          const next = m1.clone().lerp(b, 0.09);
          const tip = b.clone().lerp(a, 0.15);
          const edge = a.clone().lerp(b, 0.48);
          tri(m0,.5,t0,root,u,t0,m1,.5,t1,t0);
          tri(root,u,t0,next,u,t1,m1,.5,t1,t0);
          tri(root,u,t0,edge,u,t0,tip,u,t1,t0);
          tri(root,u,t0,tip,u,t1,next,u,t1,t0);
        }
        continue;
      }
      tri(l0, 0, t0, m0, 0.5, t0, m1, 0.5, t1, t0);
      tri(l0, 0, t0, m1, 0.5, t1, l1, 0, t1, t0);
      tri(m0, 0.5, t0, r0, 1, t0, r1, 1, t1, t0);
      tri(m0, 0.5, t0, r1, 1, t1, m1, 0.5, t1, t0);
    }
  }
}

function addHullCanopy(mb: MeshBuilder, t: ReturnType<typeof genTree>, lod: number) {
  const flat = shadeFlat('tFoliageShade', P.style === 'lowpoly');
  const tex = !!P.tSolidTex;
  const rng = new RNG(P.seed + 9);
  const cand = t.cards.filter((c) => !c.fill).map((c) => c.base.clone().addScaledVector(c.dir, c.h * 0.5));
  if (cand.length < 4) for (const br of t.branches) cand.push(br.pts[br.pts.length - 1]);
  if (cand.length < 4) return;
  const cen = V();
  for (const p of cand) cen.add(p);
  cen.multiplyScalar(1 / cand.length);
  const k = Math.max(8, Math.round(P.tBlobs * [3, 2, 1.3][lod]));
  const pts = fps(cand, k).map((p) => {
    const d = p.clone().sub(cen);
    const l = d.length();
    if (l > 1e-4) d.multiplyScalar(1 / l);
    return p
      .clone()
      .addScaledVector(d, P.tLeafSize * 0.35 + P.tBlobLump * P.tBlobSize * 0.6 * rng.next())
      .addScaledVector(randUnit(rng), P.tBlobLump * P.tBlobSize * 0.25);
  });
  const hf = convexHull(pts);
  if (!hf.length) return;
  const box = new THREE.Box3();
  for (const p of pts) box.expandByPoint(p);
  const col = new THREE.Color();
  const lt = (y: number) => clamp((y - box.min.y) / Math.max(1e-3, box.max.y - box.min.y), 0, 1);
  if (flat) {
    for (const [a, b, c] of hf) {
      const fn = V().crossVectors(pts[b].clone().sub(pts[a]), pts[c].clone().sub(pts[a]));
      if (fn.lengthSq() < 1e-12) continue;
      fn.normalize();
      const cy = (pts[a].y + pts[b].y + pts[c].y) / 3;
      const sh = rng.range(0.93, 1.05);
      if (tex) {
        const s = sh * lerp(0.76, 1.02, clamp(fn.y * 0.5 + 0.5, 0, 1));
        col.setRGB(s, s * 1.01, Math.min(1, s * 1.03));
      } else canopyColor(col, cy, lt(cy) * 0.6 + 0.4 * clamp(fn.y * 0.5 + 0.5, 0, 1), sh, box);
      const uv0 = tex ? sphereUV(pts[a], cen, fn) : [0, 0];
      for (const [idx, i] of [a, b, c].entries()) {
        if (tex) {
          const uv = sphereUV(pts[i], cen, fn);
          mb.vert(pts[i], fn, idx === 0 ? uv0[0] : wrapTriU(uv0[0], uv[0], 2), uv[1], col);
        } else mb.vert(pts[i], fn, 0, 0, col);
      }
      const kk = mb.count;
      mb.tri(kk - 3, kk - 2, kk - 1);
    }
    return;
  }
  const m = projectToHull(pts, hf, Math.max(0, [3, 2, 2][lod] + detailSub()));
  const nb = neighbours(m.pts.length, m.faces);
  taubin(m.pts, nb, 3);
  const vn = vertexNormals(m.pts.length, m.faces, faceNormalsRaw(m.pts, m.faces));
  if (tex) {
    for (const [a, b, c] of m.faces) {
      const uv0 = sphereUV(m.pts[a], cen, vn[a]);
      for (const [idx, i] of [a, b, c].entries()) {
        const s = lerp(0.76, 1.02, clamp(vn[i].y * 0.5 + 0.5, 0, 1));
        col.setRGB(s, s * 1.01, Math.min(1, s * 1.03));
        const uv = sphereUV(m.pts[i], cen, vn[i]);
        mb.vert(m.pts[i], vn[i], idx === 0 ? uv0[0] : wrapTriU(uv0[0], uv[0], 2), uv[1], col);
      }
      const kk = mb.count;
      mb.tri(kk - 3, kk - 2, kk - 1);
    }
    return;
  }
  const o = mb.count;
  m.pts.forEach((p, i) => {
    canopyColor(col, p.y, lt(p.y) * 0.6 + 0.4 * clamp(vn[i].y * 0.5 + 0.5, 0, 1), 1, box);
    mb.vert(p, vn[i], 0, 0, col);
  });
  for (const [a, b, c] of m.faces) mb.tri(o + a, o + b, o + c);
}

/** What the canopy of a low poly or stylized tree leaves visible of its branches. */
function solidCanopy() {
  const conifer = kitShape() === 'conifer';
  // Bare in winter: the whole branch structure shows, and no canopy is built. A kit's conifer stays green.
  const bare = seasonOn() && P.tSeason === 'winter' && P.tWinterKeep < 0.5 && !conifer;
  const canopy = P.tCanopy === 'auto' ? (P.tShape === 'conical' ? 'cones' : 'blobs') : P.tCanopy;
  const trunkOnlyCanopy = !bare && P.tKind !== 'palm' && P.tLeaves > 0 && (conifer || ((canopy === 'cones' || canopy === 'skirts') && !activeKit()));
  return { bare, canopy, trunkOnlyCanopy };
}

/** Trunk and branches of a low poly or stylized tree. */
function buildTrunkSolid(t: ReturnType<typeof genTree>, lod: number) {
  const levels = P.tKind === 'palm' ? 0 : P.tLevels;
  const { bare, trunkOnlyCanopy } = solidCanopy();
  const isDeadOrBare = (b: BranchSpec) => !!(b.bare || b.stub || (b.par && (b.par.bare || b.par.stub)));
  const barkBranches = trunkOnlyCanopy
    ? t.branches.filter((b) => b.level === 0 || isDeadOrBare(b))
    : t.branches;
  const kit = activeKit();
  if (kit && t.modelled) {
    // Keep LOD0's pivot, scale and crown anchors even if the authored
    // lower-detail trunk has different bounds or no Crown_* markers.
    const original = t.modelled.piece;
    const piece = lod >= 2 ? original.lods?.[2] ?? original.lods?.[1] : lod === 1 ? original.lods?.[1] : undefined;
    const trunks = emitKit(kit, 'trunk', [{ ...t.modelled, piece: piece ?? original }], KIT_TRUNK);
    for (const mesh of trunks) partsOf.set(mesh, { trunk: stats(mesh).tris, branches: 0, roots: 0 });
    dressKit(kit, trunks, kitLook());
    return trunks;
  }
  const models = kit && P.kitTrunk !== 'modelled' ? kitTrunks(kit, barkBranches.filter(b => b.level === 0), P.kitTrunk, P.seed, lod, patchTarget(lod), P.kitTrunkThickness) : null;
  if (models?.length) {
    const model = models.find(m => m.material === kit.skins[trunkSlot(kit)].material) ?? models[0];
    const limbs = [...barkBranches.filter(b => b.level > 0), ...t.roots];
    const parts = { trunk: stats(model).tris, branches: 0, roots: 0 };
    if (limbs.length) {
      const wood = buildBark(limbs, lod, { skipTwigs: !bare && P.tLeaves > 0 && levels >= 2 });
      const painted = paintTrunk(kit, wood.geometry, P.seed);
      if (painted?.attributes.position.count) {
        const stem = model.geometry.toNonIndexed();
        const merged = mergeGeometries([stem, painted]);
        if (merged) {
          model.geometry.dispose();
          model.geometry = merged;
          Object.assign(parts, partsOf.get(wood), { trunk: parts.trunk });
        }
        stem.dispose();
      }
      painted?.dispose();
      wood.geometry.dispose();
    }
    partsOf.set(model, parts);
    dressKit(kit, models, kitLook());
    return models;
  }
  const fromAtlas = !!kit && P.kitBark && piecesOf(kit, 'trunk').length > 0;
  const bark = buildWood(
    t,
    barkBranches,
    lod,
    {
      radial: P.tSolidTex ? Math.max(3, Math.min(P.tRadial, 8)) : P.style === 'lowpoly' ? P.tRadialLow : P.tRadialSty,
      useBarkMat: !!P.tSolidTex && !fromAtlas,
      skipTwigs: !bare && P.tLeaves > 0 && levels >= 2 && !trunkOnlyCanopy,
      flat: shadeFlat('tTrunkShade', P.style === 'lowpoly'),
    }
  );
  if (!kit && P.tKind === 'palm' && !P.tSolidTex) {
    const rings = palmTrunk(t.branches.filter(b => b.level === 0), P.style === 'lowpoly' ? P.tRadialLow : P.tRadialSty, lod);
    const colors = new Float32Array(rings.attributes.position.count * 3);
    const base = new THREE.Color(P.tTrunkColor);
    rings.userData.stripe.forEach((v: number, i: number) => {
      const col = base.clone().multiplyScalar(0.7 + 0.48 * v);
      for (let j = 0; j < 3; j++) col.toArray(colors, 9*i + j*3);
    });
    rings.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    delete rings.userData.stripe;
    bark.geometry.dispose();
    bark.geometry = rings;
    bark.material = mats.palmTrunk;
    partsOf.set(bark, { trunk: colors.length / 9 });
  }
  // A plant kit colours the trunk from its own atlas, so the whole tree is one material
  if (fromAtlas) {
    // A kit palm's stem is built of rings
    if (kitShape() === 'palm') {
      const stems = t.branches.filter((b) => b.level === 0);
      const rings = palmTrunk(stems, P.style === 'lowpoly' ? P.tRadialLow : P.tRadialSty, lod);
      bark.geometry.dispose();
      bark.geometry = rings;
    }
    const painted = paintTrunk(kit!, bark.geometry, P.seed);
    if (painted) {
      bark.geometry.dispose();
      bark.geometry = painted;
      bark.material = kit!.skins[trunkSlot(kit!)].material;
      bark.name = KIT_TRUNK;
    }
    dressKit(kit!, [bark], kitLook());
  }
  return [bark];
}

/** The point `d` metres back along a branch from its end. */
function backFromEnd(b: BranchSpec, d: number) {
  for (let i = b.pts.length - 1; i > 0; i--) {
    const len = b.pts[i].distanceTo(b.pts[i - 1]);
    if (d <= len) return b.pts[i].clone().lerp(b.pts[i - 1], len > 0 ? d / len : 0);
    d -= len;
  }
  return b.pts[0].clone();
}

/** Trunk, clumps, fruit and blossoms of a tree dressed with a plant kit. */
function buildTreeKit(kit: PlantKit, t: ReturnType<typeof genTree>, lod: number, ageK: number, triangleTarget: number) {
  const levels = P.tLevels;
  // The branches that are drawn: clumps hide the ends of all of them
  const shown = t.branches.filter((b) => !b.bare && !b.stub && (b.drawn || !(P.tLeaves > 0 && levels >= 2) || b.level < levels));
  const size = P.tBlobSize * ageK;
  const tips = shown.map((b) => b.pts[b.pts.length - 1]);
  const anchors: THREE.Vector3[] = [];
  // A clump reaches around its branch end and above it, hardly below
  const inside = (p: THREE.Vector3, a: THREE.Vector3) => (Math.hypot(p.x - a.x, p.z - a.z) / (size * 0.7)) ** 2 + ((p.y - a.y - size * 0.25) / (size * 0.45)) ** 2 < 1;
  // A forked dome has its crown laid out already: one clump on each limb, at the size it was modelled
  const crown = shown.filter((b) => b.crown).map((b) => backFromEnd(b, (b.tuck ?? 0) * ageK));
  anchors.push(...crown);
  // Otherwise every branch end gets a clump of its own or lies inside one, then the crown is filled like the blob one
  if (!crown.length) for (const p of tips.length ? fps(tips, tips.length) : []) if (!anchors.some((a) => inside(p, a))) anchors.push(p);
  const fill = [...tips];
  for (const b of shown) if (b.level > 0 || levels === 0) fill.push(sampleBranch(b, 0.65).p);
  while (!crown.length && anchors.length < Math.round(P.tBlobs) && fill.length) {
    let best = -1;
    let bd = size * 0.3;
    for (let i = 0; i < fill.length; i++) {
      let d = Infinity;
      for (const a of anchors) d = Math.min(d, a.distanceTo(fill[i]));
      if (d > bd) (bd = d), (best = i);
    }
    if (best < 0) break;
    anchors.push(fill.splice(best, 1)[0]);
  }
  if (!anchors.length) anchors.push(t.branches[0].pts[t.branches[0].pts.length - 1]);
  const wood: KitWood[] = [];
  for (const b of shown) for (let i = 1; i < b.pts.length; i++) wood.push({ a: b.pts[i - 1], b: b.pts[i], ra: b.rad[i - 1], rb: b.rad[i] });
  const canopy = buildKitCanopy(kit, {
    seed: P.seed,
    lod,
    anchors,
    crownNormals: P.kitCrownNormals,
    triangleTarget,
    wood,
    radius: size,
    native: crown.length ? ageK : 0,
    vary: P.tBlobVar,
    clumpSize: P.kitClumpSize,
    ...seasonBearing(),
    fruitSize: P.kitFruitSize,
    blossomSize: P.kitBlossomSize,
    tint: P.kitTint,
  });
  return [...canopy.clumps, ...canopy.fruit, ...canopy.blossoms];
}

/** Less fruit in autumn and none in winter; no blossoms in either. */
function seasonBearing() {
  const season = P.tSeason;
  return {
    fruit: P.kitFruit * (season === 'autumn' ? 0.4 : season === 'winter' ? 0 : 1),
    blossom: season === 'autumn' || season === 'winter' ? 0 : P.kitBlossom,
  };
}

/** The season and leaf colour kit leaves are drawn in. Palms have no seasons. */
function kitLook(): LeafLook {
  const shape = kitShape();
  return {
    season: shape === 'palm' ? 'summer' : P.tSeason,
    family: shape === 'conifer' ? 'evergreen' : shape === 'grass' || shape === 'fern' || shape === 'reed' || shape === 'pads' ? 'herb' : 'leaf',
    hue: P.kitHue,
    sat: P.kitSat,
    light: P.kitLight,
    vary: P.kitVary,
    red: P.tAutumnRed,
  };
}

/** A kit palm: a crown of fronds on every trunk, with fruit bunches under it. */
function buildTreePalm(kit: PlantKit, t: ReturnType<typeof genTree>, lod: number, ageK: number, triangleTarget: number) {
  const crowns = t.branches.filter((b) => b.level === 0).map((b) => ({ top: b.pts[b.pts.length - 1], rad: b.rad[b.rad.length - 1] }));
  const season = seasonBearing();
  return buildKitPalm(kit, {
    target: triangleTarget,
    seed: P.seed,
    lod,
    crowns,
    count: P.tFronds,
    length: P.tFrondLen * P.kitClumpSize * ageK,
    upper: P.kitPitchUpper,
    lower: P.kitPitchLower,
    roll: P.kitFrondRoll,
    droop: P.tFrondDroop,
    around: P.kitBunchAround,
    bunch: season.fruit,
    bunchSize: P.kitFruitSize * ageK,
    tint: P.kitTint,
  });
}

/** A kit conifer: tiers or whorls of branches shrinking up every trunk. */
function buildTreeConifer(kit: PlantKit, t: ReturnType<typeof genTree>, lod: number, ageK: number, triangleTarget: number, wood: { full: number; current: number }) {
  return t.branches
    .filter((b) => b.level === 0 && !b.stub)
    .flatMap((b, i, stems) => {
      const top = b.pts[b.pts.length - 1].y;
      return buildKitConifer(kit, {
        triangleTarget: triangleTarget / stems.length,
        wood: { full: wood.full / stems.length, current: wood.current / stems.length },
        seed: P.seed + i * 17,
        lod,
        path: b.pts,
        rad: b.rad,
        from: Math.min(P.tTrunkLen * Math.max(0.12, P.tChildStart, P.tDeadLow), top * 0.6),
        top,
        radius: P.tConeR * ageK,
        tiers: P.tTiers,
        size: P.kitClumpSize,
        density: P.kitDensity,
        tint: P.kitTint,
      });
    });
}

/** Low poly / stylized tree meshes: the trunk first, then the canopy unless the tree is bare. */
function buildTreeSolid(t: ReturnType<typeof genTree>, lod: number) {
  const levels = P.tKind === 'palm' ? 0 : P.tLevels;
  const { bare, canopy } = solidCanopy();
  const kit = activeKit();
  // Reserve the same amount of wood at each LOD. Distant trees must not
  // grow extra clumps just because their trunk has fewer radial segments.
  let woodTris = 0;
  if (kit && !bare && lod > 0) {
    const full = buildTrunkSolid(t, 0);
    woodTris = full.reduce((sum,m) => sum + stats(m).tris, 0);
    full.forEach(m => disposeObj(m));
  }
  const bark = buildTrunkSolid(t, lod);
  if (bare) return bark;
  // A young tree has a smaller canopy
  const ageK = (P.tAge ?? 1) < 1 ? lerp(0.35, 1, clamp(P.tAge, 0.05, 1)) : 1;
  if (kit && (P.tLeaves > 0 || P.tKind === 'palm')) {
    const shape = kitShape();
    const make = shape === 'palm' ? buildTreePalm : shape === 'conifer' ? buildTreeConifer : buildTreeKit;
    const current = bark.reduce((sum,m) => sum + stats(m).tris, 0);
    const full = woodTris || current;
    const target = Math.max(1, (P.kitTriangleTarget || 12000) - full);
    const crown = make(P.kitSingleLayer ? { ...kit, twoSided: false } : kit, t, lod, ageK, target, { full, current });
    finishKitPlant(kit, crown);
    return [...bark, ...crown];
  }
  const mb = new MeshBuilder(true);
  const rng = new RNG(P.seed + 5);
  if (P.tKind === 'palm') {
    addSolidFronds(mb, t.cards, lod);
    if (!P.tSolidTex && P.tFruit > 0) {
      for (const b of t.branches) if (b.level === 0) palmFruit(mb, P, b.pts[b.pts.length - 1], lod);
    }
  } else if (P.tLeaves > 0) {
    if (canopy === 'skirts') {
      addSkirts(mb, t, lod, ageK);
    } else if (canopy === 'pads') {
      addPads(mb, t, lod, ageK);
    } else if (canopy === 'cones') {
      const trunk = t.branches[0];
      const top = trunk.pts[trunk.pts.length - 1].y;
      const n = Math.max(1, Math.round(P.tTiers));
      const y0 = Math.min(P.tTrunkLen * Math.max(0.12, P.tChildStart, P.tDeadLow), top * 0.85);
      const tiers: { c: THREE.Vector3; r: number; h: number; seed: number }[] = [];
      for (let i = 0; i < n; i++) {
        const f = n > 1 ? i / (n - 1) : 0;
        const y = lerp(y0, top - ((top - y0) / n) * 0.6, f);
        const s = sampleBranch(trunk, clamp(y / Math.max(top, 1e-3), 0, 1));
        tiers.push({
          c: V(s.p.x, y, s.p.z),
          r: P.tConeR * ageK * lerp(1, 0.28, f) * rng.jitter(1, 0.08),
          h: Math.max(0.2, ((top - y0) / n) * 2.1 * P.tConeOverlap * lerp(1, 0.85, f) + 0.2),
          seed: P.seed * 17 + i,
        });
      }
      addCones(mb, tiers, lod);
    } else if (canopy === 'hull') {
      addHullCanopy(mb, t, lod);
    } else {
      const cand: THREE.Vector3[] = [];
      let deep = 0;
      for (const br of t.branches) deep = Math.max(deep, br.level);
      const hidden = levels >= 2 && deep === levels;
      for (const br of t.branches) {
        if (br.bare || br.stub) continue;
        if (br.level === deep) {
          if (hidden) {
            cand.push(sampleBranch(br, 0.25).p);
            cand.push(sampleBranch(br, 0.6).p);
          } else {
            cand.push(br.pts[br.pts.length - 1]);
            cand.push(sampleBranch(br, 0.55).p);
          }
        } else if (hidden && br.level === deep - 1 && br.level > 0) {
          cand.push(br.pts[br.pts.length - 1]);
        }
      }
      if (!cand.length) cand.push(t.branches[0].pts[t.branches[0].pts.length - 1]);
      const pts = fps(cand, Math.max(1, Math.round(P.tBlobs)));
      addBlobs(
        mb,
        pts.map((c, i) => ({ c, r: P.tBlobSize * ageK * rng.jitter(1, P.tBlobVar), seed: P.seed * 19 + i })),
        lod
      );
    }
  }
  const out: THREE.Mesh[] = [...bark];
  if (mb.count) {
    const fMat = P.tSolidTex ? mats.solidTex : mats.solid;
    const m = new THREE.Mesh(mb.build(), fMat);
    m.name = fMat === mats.solidTex ? 'SolidFoliage' : 'Foliage';
    out.push(m);
  }
  return out;
}

function buildBushSolid(b: ReturnType<typeof genBush>, lod: number) {
  if (P.bForm === 'fern') return solidPatch(P, lod, true);
  if (P.bForm && P.bForm !== 'shrub') {
    const mb = new MeshBuilder(true);
    hedge(mb, P, lod);
    const mesh = new THREE.Mesh(mb.build(), mats.solid);
    mesh.name = 'Boxwood';
    return [mesh];
  }
  const rng = new RNG(P.seed + 5);
  const mb = new MeshBuilder(true);
  const k = clamp(Math.round(P.bCount / 12), 3, 30);
  const pts = fps(
    b.cards.map((c) => c.base),
    k
  );
  const r = Math.min(b.radii.x, b.radii.y) * 0.55 * (P.tBlobSize / 0.9);
  addBlobs(
    mb,
    pts.map((c, i) => ({ c: c.clone().lerp(b.center, 0.25), r: r * rng.jitter(1, P.tBlobVar), seed: P.seed * 19 + i })),
    lod
  );
  const fMat = P.tSolidTex ? mats.solidTex : mats.solid;
  const m = new THREE.Mesh(mb.build(), fMat);
  m.name = fMat === mats.solidTex ? 'SolidFoliage' : 'Foliage';
  return [m];
}

export function smoothNormals(g: THREE.BufferGeometry, deg: number, hard: boolean) {
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  const col = g.attributes.color;
  const ia = g.index ? g.index.array : null;
  const tn = (ia ? ia.length : pos.count) / 3;
  const P3 = new Float32Array(pos.array);
  const tri = (t: number): [number, number, number] => (ia ? [ia[t * 3], ia[t * 3 + 1], ia[t * 3 + 2]] : [t * 3, t * 3 + 1, t * 3 + 2]);
  g.computeBoundingBox();
  const sz = g.boundingBox!.getSize(V());
  const q = 1e-4 * Math.max(sz.length(), 1e-3);
  const fnv: THREE.Vector3[] = [];
  const groups = new Map<string, number[]>();
  const keyOf = new Array<string>(pos.count);
  for (let t = 0; t < tn; t++) {
    const [a, b, c] = tri(t);
    const A = V(P3[a * 3], P3[a * 3 + 1], P3[a * 3 + 2]);
    const B = V(P3[b * 3], P3[b * 3 + 1], P3[b * 3 + 2]);
    const C = V(P3[c * 3], P3[c * 3 + 1], P3[c * 3 + 2]);
    fnv.push(V().crossVectors(B.sub(A), C.sub(A)));
    for (const i of [a, b, c]) {
      if (!keyOf[i]) keyOf[i] = Math.round(P3[i * 3] / q) + ',' + Math.round(P3[i * 3 + 1] / q) + ',' + Math.round(P3[i * 3 + 2] / q);
      let l = groups.get(keyOf[i]);
      if (!l) groups.set(keyOf[i], (l = []));
      if (l[l.length - 1] !== t) l.push(t);
    }
  }
  const cos = hard ? 2 : Math.cos(deg * DEG);
  const fu = fnv.map((v) => (v.lengthSq() > 0 ? v.clone().normalize() : V(0, 1, 0)));
  const outP: number[] = [];
  const outN: number[] = [];
  const outU: number[] = [];
  const outC: number[] = [];
  const outI: number[] = [];
  const map = new Map<string, number>();
  for (let t = 0; t < tn; t++) {
    for (const i of tri(t)) {
      const n = V();
      for (const u of groups.get(keyOf[i])!) if (hard ? u === t : fu[u].dot(fu[t]) >= cos) n.add(fnv[u]);
      if (n.lengthSq() < 1e-20) n.copy(fu[t]);
      else n.normalize();
      const k = i + '|' + Math.round(n.x * 100) + ',' + Math.round(n.y * 100) + ',' + Math.round(n.z * 100);
      let id = map.get(k);
      if (id === undefined) {
        id = outP.length / 3;
        map.set(k, id);
        outP.push(P3[i * 3], P3[i * 3 + 1], P3[i * 3 + 2]);
        outN.push(n.x, n.y, n.z);
        if (uv) outU.push(uv.getX(i), uv.getY(i));
        if (col) outC.push(col.getX(i), col.getY(i), col.getZ(i));
      }
      outI.push(id);
    }
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(outP, 3));
  o.setAttribute('normal', new THREE.Float32BufferAttribute(outN, 3));
  if (uv) o.setAttribute('uv', new THREE.Float32BufferAttribute(outU, 2));
  if (col) o.setAttribute('color', new THREE.Float32BufferAttribute(outC, 3));
  o.setIndex(outI);
  o.computeBoundingBox();
  o.computeBoundingSphere();
  return o;
}

export function applyNormals(m: THREE.Mesh) {
  // By name, since meshes from node graphs carry copies of the shared materials
  const matName = (m.material as THREE.Material).name;
  if (P.nMode !== 'default' && !CARD_MATERIALS.has(matName) && matName !== 'LeafMesh' && matName !== KIT_MAT) {
    const parts = partsOf.get(m);
    const old = m.geometry;
    m.geometry = smoothNormals(old, P.nAngle, P.nMode === 'hard');
    old.dispose();
    if (parts) partsOf.set(m, parts);
  }
}

const trisOf = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;

/** The grown branches behind a built tree object, used for export wind data and colliders (roots excluded). */
export const skeletonOf = new WeakMap<THREE.Object3D, BranchSpec[]>();

let lastGeoEval: GeoEvalResult | null = null;
export function getLastGeoEval(): GeoEvalResult | null {
  return lastGeoEval;
}

let geoPreviewNodeId: string | null = null;
let geoIgnorePreview = 0;
let geoGraphRev = 0;

export function getGeoPreviewNodeId(): string | null {
  return geoPreviewNodeId;
}

export function setGeoPreviewNodeId(id: string | null): void {
  if (geoPreviewNodeId === id) return;
  geoPreviewNodeId = id;
  notify();
  schedule();
}

export function getGeoGraphRev(): number {
  return geoGraphRev;
}

export interface TriFit {
  target: number;
  /** Topology multiplier that fits the target (1 = untouched). */
  k: number;
  /** LOD0 triangles at that multiplier. */
  tris: number;
  /** False when even the lowest topology is over the target. */
  reached: boolean;
  /** Step on the multiplier ladder (-1 when unreached); the next fit starts its search here. */
  step?: number;
}
const NO_FIT: TriFit = { target: 0, k: 1, tris: 0, reached: true };
const FIT_MIN_K = 0.05;
const FIT_STEPS = 64;
/** Multiplier ladder from FIT_MIN_K (step 0) to 1 (step FIT_STEPS), about 5% apart. */
const fitK = (j: number) => (j >= FIT_STEPS ? 1 : FIT_MIN_K * Math.pow(1 / FIT_MIN_K, j / FIT_STEPS));
const fitCache = new Map<string, TriFit>();
let lastFit: TriFit = NO_FIT;

// Atlases are replaced, not edited, when the image changes, so object identity stands in for pixels.
const atlasIds = new WeakMap<Atlas, number>();
let atlasIdSeq = 0;
function atlasId(a: Atlas) {
  let id = atlasIds.get(a);
  if (id == null) atlasIds.set(a, (id = ++atlasIdSeq));
  return id;
}

function fitKey(pieceOverride: number | null) {
  const a = curAtlas();
  const at = a ? [atlasId(a), a.W, a.H, a.sel, a.pieces] : 0;
  const kit = activeKit();
  return JSON.stringify([pieceOverride, at, P, kit ? [kit.id, kit.rev] : 0], (k, v) => (VIEW_KEYS.includes(k) ? undefined : v));
}

/** Find the topology multiplier that keeps LOD0 at or under P.triTarget (trees, bushes, grass).
 *  Card, leaf and blade counts are never changed, so the silhouette and density stay the same. */
export function fitTriTarget(pieceOverride: number | null = null): TriFit {
  const target = Math.round(P.triTarget || 0);
  if (P.mode === 'rock' || P.mode === 'nodes' || target <= 0) return NO_FIT;
  const key = fitKey(pieceOverride);
  const hit = fitCache.get(key);
  if (hit) return hit;
  const prevK = detailK;
  const trisAt = (k: number) => {
    detailK = k;
    const o = buildObjectRaw(0, pieceOverride);
    const t = stats(o).tris;
    o.traverse((x: any) => x.geometry && x.geometry.dispose());
    return t;
  };
  const tris = new Map<number, number>();
  const over = (j: number) => {
    let t = tris.get(j);
    if (t == null) tris.set(j, (t = trisAt(fitK(j))));
    return t > target;
  };
  // The answer is the highest ladder step whose LOD0 is at or under the target. Triangles never drop
  // as the multiplier rises, so that step is the same however it is found: starting from the last
  // answer only makes slider drags cheap (usually 1-2 builds instead of ~8), not history-dependent.
  let lo = -1; // fits (-1: even step 0 is over)
  let hi = FIT_STEPS + 1; // over (FIT_STEPS + 1: nothing above a multiplier of 1)
  try {
    const w = lastFit.step;
    if (w != null && w >= 0 && w <= FIT_STEPS) {
      if (!over(w)) {
        lo = w;
        for (let d = 1; lo < FIT_STEPS; d *= 2) {
          const j = Math.min(FIT_STEPS, w + d);
          if (over(j)) {
            hi = j;
            break;
          }
          lo = j;
        }
      } else {
        hi = w;
        for (let d = 1; hi > 0; d *= 2) {
          const j = Math.max(0, w - d);
          if (!over(j)) {
            lo = j;
            break;
          }
          hi = j;
        }
      }
    } else if (!over(FIT_STEPS)) lo = FIT_STEPS;
    else if (over(0)) hi = 0;
    else {
      lo = 0;
      hi = FIT_STEPS;
    }
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (over(m)) hi = m;
      else lo = m;
    }
  } finally {
    detailK = prevK;
  }
  const res: TriFit =
    lo < 0
      ? { target, k: fitK(0), tris: tris.get(0)!, reached: false, step: -1 }
      : { target, k: fitK(lo), tris: tris.get(lo)!, reached: true, step: lo };
  if (fitCache.size > 48) fitCache.delete(fitCache.keys().next().value as string);
  fitCache.set(key, res);
  lastFit = res;
  return res;
}

/** Apply the seasonal atlas before changing sidedness. Never mutate the library material. */
function finishKitPlant(kit: PlantKit, meshes: THREE.Mesh[]) {
  dressKit(kit, meshes, kitLook());
  if (!P.kitSingleLayer || !meshes.length) return;
  const clones = new Map<THREE.Material,THREE.Material>();
  for (const mesh of meshes) {
    const source = mesh.material as THREE.Material;
    let mat = clones.get(source);
    if (!mat) {
      mat = source.clone();
      mat.side = THREE.DoubleSide;
      mat.userData.own = true;
      clones.set(source, mat);
    }
    mesh.material = mat;
  }
}

const plantBudgetNotes = new WeakMap<THREE.Object3D, string>();

function patchTarget(lod: number) {
  return Math.max(1, Math.floor(P.kitTriangleTarget * patchLodShare(lod)));
}

/** Grass of the current asset: a patch of kit pieces, or generated blades. */
function buildGrassOrKit(rng: RNG, lod: number, pieces: Parameters<typeof genGrass>[1], report?: (message: string) => void): (THREE.Mesh | null)[] {
  const kit = activeKit();
  if (!kit && solidStyle() && P.gForm === 'reed') return solidPatch(P, lod, false);
  if (!kit) return buildGrass(genGrass(rng, pieces), lod, pieces);
  const source = P.kitSingleLayer ? { ...kit, twoSided: false } : kit;
  const at = {
    seed: P.seed,
    target: patchTarget(lod),
    lod: Math.max(0, Math.min(2, lod)),
    wind: P.kitWindDirection,
    petals: P.kitPetals,
    arch: P.kitArch,
    topLeaves: P.kitTopLeaves,
    report,
    count: P.kitTufts,
    radius: P.kitRadius,
    flowers: P.kitFlowers,
    size: P.kitTuftSize,
    tint: P.kitTint,
  };
  const patch = P.kitPatch;
  const meshes =
    patch && patch !== 'grass'
      ? buildKitPatch(source, patch, { ...at, width: P.kitWidth, height: P.kitHeight, drop: P.kitDrop, density: P.kitDensity, size: patch === 'vines' ? P.kitClumpSize : P.kitTuftSize })
      : buildKitGrass(source, at);
  finishKitPlant(kit, meshes);
  return meshes;
}

/** A bush or hedge of the kit's leaf clumps. */
function buildBushKit(kit: PlantKit, lod: number, report?: (message: string) => void): THREE.Mesh[] {
  const meshes = buildKitBush(P.kitSingleLayer ? { ...kit, twoSided: false } : kit, {
    seed: P.seed,
    target: patchTarget(lod),
    lod: Math.max(0, Math.min(2, lod)),
    rx: P.bRxz,
    ry: P.bRy,
    lift: P.bLift,
    hedge: P.kitHedge,
    length: P.kitLength,
    size: P.kitClumpSize,
    density: P.kitDensity,
    ...seasonBearing(),
    fruitSize: P.kitFruitSize,
    blossomSize: P.kitBlossomSize,
    flowers: P.tSeason === 'winter' ? 0 : P.kitBushFlower,
    flowerDepth: P.kitFlowerDepth,
    flowerSides: P.kitFlowerSides,
    report,
    tint: P.kitTint,
  });
  finishKitPlant(kit, meshes);
  return meshes;
}

/** fromNode: build what is wired into that export node instead of the group output. */
export function buildObject(lod: number, pieceOverride: number | null = null, fromNode: string | null = null) {
  const prevK = detailK;
  detailK = fitTriTarget(pieceOverride).k;
  try {
    return buildObjectRaw(lod, pieceOverride, fromNode);
  } finally {
    detailK = prevK;
  }
}

function buildObjectRaw(lod: number, pieceOverride: number | null = null, fromNode: string | null = null) {
  const rng = new RNG(P.seed);
  const pieces = pieceList(pieceOverride);
  const g = new THREE.Group();
  g.name = P.name;
  let meshes: (THREE.Mesh | null)[] = [];
  if (P.mode === 'nodes') {
    if (!P.geoGraph) {
      P.geoGraph = GEO_TEMPLATES[uiState.geoPreset || 'Modular Tree']?.() || GEO_TEMPLATES['Mossy Rock']();
    }
    const res = evaluateGeoGraph(P.geoGraph, {
      seed: P.seed,
      lod,
      exposedInputs: P.geoInputs || {},
      previewNodeId: fromNode ?? (geoIgnorePreview > 0 ? null : geoPreviewNodeId),
      activeAssetId: ed.id || undefined,
    });
    if (geoIgnorePreview === 0 && !fromNode) lastGeoEval = res;
    if (fromNode && !res.preview) throw new Error('Nothing to export from this node.');
    const displaySet = (fromNode || geoIgnorePreview === 0) && res.preview ? res.preview : res.output;
    if (displaySet.skeleton && Array.isArray(displaySet.skeleton)) {
      skeletonOf.set(g, displaySet.skeleton);
    } else if (!fromNode && res.output.skeleton && Array.isArray(res.output.skeleton)) {
      skeletonOf.set(g, res.output.skeleton);
    }
    const built = geoSetToThreeGroup(displaySet, { gpuInstancing: geoIgnorePreview === 0 });
    const children = [...built.children];
    for (const ch of children) {
      if ((ch as any).isMesh) {
        const m = ch as THREE.Mesh;
        applyNormals(m);
        const instMul = (m as any).isInstancedMesh ? Math.max(0, (m as any).count || 0) : 1;
        if (!partsOf.has(m)) partsOf.set(m, { leaves: trisOf(m.geometry) * instMul });
        m.geometry.name = P.name + '_' + (m.name || 'GeoMesh');
        m.castShadow = m.receiveShadow = true;
        g.add(m);
      } else if ((ch as any).isLine || (ch as any).isLineSegments || (ch as any).isPoints) {
        g.add(ch);
      }
    }
    return g;
  }
  if (P.mode === 'grass') {
    meshes = buildGrassOrKit(rng, lod, pieces, message => plantBudgetNotes.set(g, message));
  } else if (P.mode === 'bush' && activeKit()) {
    meshes = buildBushKit(activeKit()!, lod, message => plantBudgetNotes.set(g, message));
    meshes.push(...bushExtras(genBush(rng), meshes, lod));
  } else if (P.mode === 'bush' && solidStyle()) {
    const b = genBush(rng);
    meshes = buildBushSolid(b, lod);
    meshes.push(...bushExtras(b, meshes, lod));
  } else if (P.mode === 'bush') {
    const b = genBush(rng);
    meshes = buildDenseCards(b.cards, b.center, b.radii, lod, pieces, P.bSize);
    meshes.push(...bushExtras(b, meshes, lod));
  } else if (P.mode === 'rock') {
    meshes = buildRockMeshes(lod);
    if (P.tSnow > 0 && meshes[0]) {
      const s2 = snowOn(meshes[0], 'shell', mats.snow);
      if (s2) meshes.push(s2);
    }
  } else if (solidStyle() || activeKit()) {
    const t = genTree(rng);
    skeletonOf.set(g, t.branches);
    meshes = buildTreeSolid(t, lod);
    meshes.push(...treeExtras(t, meshes, lod));
  } else {
    const t = genTree(rng);
    skeletonOf.set(g, t.branches);
    if (P.tKind !== 'palm') shellBias(t.cards, t.center, t.radii);
    meshes = [buildWood(t, t.branches, lod), ...buildDenseCards(t.cards, t.center, t.radii, lod, pieces, P.tLeafSize)];
    meshes.push(...treeExtras(t, meshes, lod));
  }
  for (const m of meshes) {
    if (!m) continue;
    applyNormals(m);
    if (!partsOf.has(m)) partsOf.set(m, P.mode === 'rock' || m.name === 'Rock' || m.name === 'RockMoss' ? { rock: trisOf(m.geometry) } : { leaves: trisOf(m.geometry) });
    m.geometry.name = P.name + '_' + m.name;
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

/* ------------------------------------------------------------ scene */
export const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

export const scene = new THREE.Scene();
export const perspCam = new THREE.PerspectiveCamera(45, 1, 0.01, 500);
export const orthoCam = new THREE.OrthographicCamera(-2, 2, 2, -2, -500, 1000);
orthoCam.userData.hh = 2;

export let camera: THREE.PerspectiveCamera | THREE.OrthographicCamera = perspCam;
let camProj: CamProj = 'persp';
let camAngle: CamAngle = '3/4';
export const getCamProj = (): CamProj => camProj;
export const getCamAngle = (): CamAngle => camAngle;

export const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

const hemi = new THREE.HemisphereLight('#dfefff', '#4a5a3a', 1.3);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff4e0', 2.4);
sun.position.set(6, 10, 4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 12, bottom: -4, near: 0.5, far: 40 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
scene.add(sun);

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(40, 64),
  new THREE.MeshStandardMaterial({ color: '#5d6b49', roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

let grid: THREE.GridHelper | null = null;
let envName: EnvName = 'studio';
let gridSize = 10;
export const getEnvName = (): EnvName => envName;
export let scatterMode: ScatterModeState | null = null;

let mountedViewEl: HTMLElement | null = null;
let mountedBottomEl: HTMLElement | null = null;

export function setEnv(n: EnvName, size = gridSize) {
  envName = n;
  gridSize = size;
  const e = ENVS[n];
  scene.background = new THREE.Color(e.bg);
  scene.fog = new THREE.Fog(e.bg, e.fog[0], e.fog[1]);
  (ground.material as THREE.MeshStandardMaterial).color.set(e.ground);
  hemi.color.set(e.hemi[0]);
  hemi.groundColor.set(e.hemi[1]);
  hemi.intensity = e.hemi[2];
  if (grid) {
    scene.remove(grid);
    grid.geometry.dispose();
    (grid.material as THREE.Material).dispose();
  }
  grid = new THREE.GridHelper(size, Math.round(size), e.grid[0], e.grid[1]);
  grid.position.y = 0.002;
  scene.add(grid);
  if (scatterMode) {
    grid.visible = false;
    scApplyEnv();
  }
  notify();
}

export let current: THREE.Object3D | null = null;
export let groupMode: GroupModeState | null = null;
export const groupRoot = new THREE.Group();
groupRoot.name = 'group';
export const selBox = new THREE.Box3Helper(new THREE.Box3(), '#B6F36B');
selBox.visible = false;
scene.add(selBox);

initGeoGizmo({
  scene,
  getCamera: () => camera,
  renderer,
  orbitControls: controls,
  updateNodeParams(nodeId, patch, record) {
    if (P.mode !== 'nodes' || !P.geoGraph) return;
    const nextGraph = JSON.parse(JSON.stringify(P.geoGraph));
    const target = nextGraph.nodes.find((n: any) => n.id === nodeId);
    if (!target) return;
    target.data.params = { ...(target.data.params || {}), ...patch };
    setGeoGraph(nextGraph, { record, rebuild: true, external: true });
  },
});

let swapLock = false;
let deferredRebuild = false;

export function stats(obj: THREE.Object3D) {
  let tris = 0;
  let verts = 0;
  obj.traverse((o: any) => {
    if (o.isMesh) {
      const mul = o.isInstancedMesh ? (o.count || 0) : 1;
      tris += ((o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3) * mul;
      verts += o.geometry.attributes.position.count * mul;
    }
  });
  return { tris, verts };
}

export function disposeObj(o: THREE.Object3D | null) {
  if (!o) return;
  o.traverse((x: any) => {
    if (x.geometry) x.geometry.dispose();
    if (x.isInstancedMesh) x.dispose();
    if (x.isMesh) {
      for (const m of [x.material, x.userData.origMat]) {
        if (m && m.userData && (m.userData.own || m.userData.preview)) m.dispose();
      }
    }
  });
}

export function setCamProj(mode: CamProj) {
  if (mode === camProj) return;
  if (scatterMode && mode === 'ortho' && scatterMode.cfg.scene.cam === 'walk') return;
  const t = controls.target;
  const d = Math.max(0.05, camera.position.distanceTo(t));
  if (mode === 'ortho') {
    orthoCam.userData.hh = d * Math.tan(THREE.MathUtils.degToRad(perspCam.fov / 2));
    orthoCam.zoom = 1;
    orthoCam.position.copy(perspCam.position);
    orthoCam.quaternion.copy(perspCam.quaternion);
    orthoCam.near = scatterMode ? -scatterMode.terr!.size * 3 : -500;
    orthoCam.far = scatterMode ? scatterMode.terr!.size * 3 : 1000;
    camera = orthoCam;
    camProj = 'ortho';
  } else {
    const hh = (orthoCam.userData.hh || 2) / Math.max(0.05, orthoCam.zoom);
    const nd = hh / Math.tan(THREE.MathUtils.degToRad(perspCam.fov / 2));
    const dir = orthoCam.position.clone().sub(t);
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
    dir.normalize();
    perspCam.position.copy(t).addScaledVector(dir, nd);
    perspCam.quaternion.copy(orthoCam.quaternion);
    camera = perspCam;
    camProj = 'persp';
  }
  controls.object = camera;
  setGeoGizmoCamera(camera);
  if (scatterMode) {
    perspCam.near = 0.1;
    perspCam.far = 2500;
    scApplyEnv();
    scLast.dirty = true;
  }
  resize();
  controls.update();
  notify();
}

export function setCamAngle(angle: CamAngle, reframe = true) {
  if (scatterMode) return;
  camAngle = angle;
  const t = groupMode && groupMode.items.size ? groupRoot : current;
  const box = t ? new THREE.Box3().setFromObject(t) : new THREE.Box3();
  // A/B compare: frame both
  if (cmp?.obj && cmp.obj.parent === scene) box.union(new THREE.Box3().setFromObject(cmp.obj));
  const empty = box.isEmpty();
  const c = empty ? V(0, 1, 0) : box.getCenter(V());
  const sz = empty ? V(2, 2, 2) : box.getSize(V());
  const s = Math.max(0.5, sz.length());
  const dist = reframe ? s * 1.25 + 0.3 : Math.max(0.2, camera.position.distanceTo(controls.target));
  const dir =
    angle === 'front'
      ? V(0, 0, 1)
      : angle === 'side'
        ? V(1, 0, 0)
        : angle === 'top'
          ? V(0, 1, 0.001).normalize()
          : V(0.9, 0.45, 1.3).normalize();
  controls.target.copy(c);
  camera.position.copy(c).addScaledVector(dir, dist);
  perspCam.near = s / 500;
  perspCam.far = s * 50 + 50;
  if (reframe) {
    orthoCam.userData.hh = Math.max(0.35, Math.max(sz.x, sz.y, sz.z) * 0.68);
    orthoCam.zoom = 1;
  }
  orthoCam.near = -s * 20 - 50;
  orthoCam.far = s * 20 + 50;
  resize();
  controls.update();
  notify();
}

export function frame() {
  if (scatterMode) return scFrame();
  const t = groupMode && groupMode.items.size ? groupRoot : current;
  if (!t) return;
  const box = new THREE.Box3().setFromObject(t);
  if (cmp?.obj && cmp.obj.parent === scene) box.union(new THREE.Box3().setFromObject(cmp.obj));
  if (box.isEmpty()) return;
  const c = box.getCenter(V());
  const s = box.getSize(V()).length();
  setCamAngle(camAngle, true);
  sun.position.copy(c).add(V(6, 10, 4).normalize().multiplyScalar(Math.max(10, s * 2)));
  sun.target.position.copy(c);
  sun.target.updateMatrixWorld();
  const e = Math.max(2, s);
  Object.assign(sun.shadow.camera, { left: -e, right: e, top: e, bottom: -e, far: e * 6 + 20 });
  sun.shadow.camera.updateProjectionMatrix();
  const gs = Math.max(10, Math.ceil((s * 0.9) / 2) * 2);
  if (gs !== gridSize) setEnv(envName, gs);
}

/* ------------------------------------------------ preview view modes */
export const viewState: { mode: ViewMode } = { mode: 'shaded' };
let checkerTex: THREE.CanvasTexture | null = null;
function getChecker() {
  if (checkerTex) return checkerTex;
  const S = 512;
  const n = 8;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d')!;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = (i + j) & 1;
      x.fillStyle = k ? '#d9dde2' : '#6c7480';
      x.fillRect((i * S) / n, (j * S) / n, S / n, S / n);
    }
  }
  x.strokeStyle = '#B6F36B';
  x.lineWidth = 3;
  x.strokeRect(1.5, 1.5, (S / n) * 2 - 3, (S / n) * 2 - 3);
  checkerTex = new THREE.CanvasTexture(c);
  checkerTex.colorSpace = THREE.SRGBColorSpace;
  checkerTex.wrapS = checkerTex.wrapT = THREE.RepeatWrapping;
  checkerTex.anisotropy = 8;
  return checkerTex;
}

const wireLineMat = new THREE.LineBasicMaterial({ color: '#B6F36B', transparent: true, opacity: 0.75, depthTest: true });

function makePreviewMat(o: any, mode: ViewMode) {
  let m: any;
  if (mode === 'wireframe') {
    m = o.clone();
    m.color.multiplyScalar(0.38);
    m.polygonOffset = true;
    m.polygonOffsetFactor = 1;
    m.polygonOffsetUnits = 1;
  } else if (mode === 'overdraw') {
    m = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ff8a3d').multiplyScalar(0.075),
      map: o.map || null,
      alphaTest: o.alphaTest || 0,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
    });
    m.onBeforeCompile = (sh: any) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = diffuse;');
    };
    m.customProgramCacheKey = () => 'ff-overdraw';
  } else {
    m = o.clone();
    m.vertexColors = false;
    m.color.set('#ffffff');
    if (o.map && o.alphaTest > 0) {
      m.onBeforeCompile = (sh: any) => {
        sh.uniforms.uChecker = { value: getChecker() };
        sh.fragmentShader =
          'uniform sampler2D uChecker;\n' +
          sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = texture2D(uChecker, vMapUv*6.0).rgb;');
      };
      m.customProgramCacheKey = () => 'ff-uvchecker';
    } else {
      m.map = getChecker();
    }
  }
  m.userData.preview = true;
  return m;
}

export function restoreView(root: THREE.Object3D | null) {
  if (!root) return;
  const lines: THREE.Object3D[] = [];
  const meshes: THREE.Mesh[] = [];
  root.traverse((o: any) => {
    if (o.userData.previewLine) lines.push(o);
    else if (o.isMesh && o.userData.origMat) meshes.push(o);
  });
  for (const l of lines) {
    if (l.parent) l.parent.remove(l);
    (l as any).geometry?.dispose();
  }
  for (const m of meshes) {
    const mat = m.material as THREE.Material;
    if (mat.userData?.preview) mat.dispose();
    m.material = m.userData.origMat;
    delete m.userData.origMat;
  }
}

export function applyViewMode(root: THREE.Object3D | null, mode: ViewMode = viewState.mode) {
  if (!root) return;
  restoreView(root);
  if (mode === 'shaded') return;
  const meshes: THREE.Mesh[] = [];
  root.traverse((o: any) => {
    if (o.isMesh) meshes.push(o);
  });
  const cache = new Map<string, any>();
  for (const m of meshes) {
    const o = m.material;
    const isInst = Boolean((m as any).isInstancedMesh);
    const cacheKey = `${(o as any)?.uuid || 'mat'}_${isInst ? 'inst' : 'mesh'}`;
    m.userData.origMat = o;
    let pm = cache.get(cacheKey);
    if (!pm) {
      pm = makePreviewMat(o, mode);
      if (mode === 'wireframe' && isInst) {
        (pm as any).wireframe = true;
      }
      cache.set(cacheKey, pm);
    }
    m.material = pm;
    if (mode === 'wireframe' && !isInst) {
      const w = new THREE.LineSegments(new THREE.WireframeGeometry(m.geometry), wireLineMat);
      w.userData.previewLine = true;
      w.raycast = () => {};
      w.frustumCulled = false;
      m.add(w);
    }
  }
}

export function setViewMode(mode: ViewMode) {
  if (!VIEW_MODES.includes(mode) || scatterMode) return;
  viewState.mode = mode;
  applyViewMode(groupMode && groupMode.items.size ? groupRoot : current);
  if (cmp?.obj) applyViewMode(cmp.obj);
  notify();
}

/* ------------------------------------------------------------ rebuild */
let pending = false;
let needFrame = true;
let lodTimer: any = 0;
let loading = false;

let engineStats: StatsSnapshot = {
  tris: 0,
  verts: 0,
  mats: 0,
  tex: 'none',
  lods: null,
  parts: {},
  groupCount: 0,
  groupTris: 0,
  piecesCount: 0,
};

export function getStatsSnapshot(): StatsSnapshot {
  return engineStats;
}

export function partsTotal(obj: THREE.Object3D | null) {
  const t: Record<string, number> = {};
  if (!obj) return t;
  obj.traverse((o: any) => {
    if (o.isMesh) {
      const p = partsOf.get(o);
      if (p) for (const k in p) t[k] = (t[k] || 0) + p[k];
    }
  });
  return t;
}

export const fmtK = (n: number) => (n >= 10000 ? (n / 1000).toFixed(1) + 'k' : Math.round(n).toLocaleString());
export const fmtTris = (n: number) => (n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(Math.round(n)));

function lodStats(previewTris: number): number[] | null {
  if (swapLock) {
    lodTimer = setTimeout(() => lodStats(previewTris), 350);
    return null;
  }
  const lods: number[] = [];
  for (let l = 0; l < P.lodCount; l++) {
    if (l === P.previewLod) lods.push(previewTris);
    else {
      const o = buildObject(l);
      lods.push(stats(o).tris);
      o.traverse((x: any) => x.geometry && x.geometry.dispose());
    }
  }
  engineStats = { ...engineStats, lods };
  if ((window as any).__stats) (window as any).__stats.lods = lods;
  notify();
  return lods;
}

function updateStats(s: { tris: number; verts: number }) {
  if (scatterMode) return;
  const a = curAtlas();
  const cards = P.mode !== 'rock' && P.mode !== 'nodes' && P.style === 'cards';
  const mset = new Set();
  if (current) current.traverse((o: any) => { if (o.isMesh) mset.add(o.userData.origMat || o.material); });
  let tex = 'none';
  const kitImg = activeKit()?.atlas?.image as { width?: number; height?: number } | undefined;
  if (kitImg?.width && kitImg.height) tex = `${kitImg.width}×${kitImg.height}`;
  else if (cards) tex = `${a.W}×${a.H}`;
  else if (P.mode === 'rock' && P.rUseTex && mats.rock.map?.image) {
    const im = mats.rock.map.image as { width?: number; height?: number };
    tex = im.width && im.height ? `${im.width}×${im.height}` : '512²';
  } else if (P.mode === 'rock' && P.rUseTex) tex = '512²';
  else if (solidStyle() && P.tSolidTex) {
    const activeMap =
      P.mode === 'grass'
        ? mats.solidGrass.map
        : P.mode === 'bush'
          ? mats.solidTex.map
          : P.mode === 'tree'
            ? mats.solidTex.map || mats.bark.map
            : null;
    const im = activeMap?.image as { width?: number; height?: number } | undefined;
    if (im?.width && im?.height) tex = `${im.width}×${im.height}`;
    else if (activeMap) tex = P.texPreview ? `${P.texMax}²` : 'tex';
  }
  if (tex === 'none') {
    for (const mat of mset) {
      const im = (mat as THREE.MeshStandardMaterial | null)?.map?.image as { width?: number; height?: number } | undefined;
      if (im?.width && im?.height) {
        tex = `${im.width}×${im.height}`;
        break;
      }
    }
  }
  let groupCount = 0;
  let groupTris = 0;
  if (groupMode && groupMode.items.size) {
    groupCount = groupMode.items.size;
    groupMode.items.forEach((it) => (groupTris += it.tris || 0));
  }
  engineStats = {
    tris: s.tris,
    verts: s.verts,
    mats: mset.size,
    tex,
    lods: null,
    parts: partsTotal(current),
    groupCount,
    groupTris,
    piecesCount: a.pieces.length,
  };
  notify();
}

/** Removes and disposes the edited object when it sits directly in the scene (not inside a group wrap). */
function dropSceneCurrent() {
  if (current && current.parent === scene) {
    scene.remove(current);
    disposeObj(current);
  }
}

export function rebuild(sync?: boolean) {
  pending = false;
  clearTimeout(lodTimer);
  if (swapLock) {
    deferredRebuild = true;
    return;
  }
  syncMaterials();
  const tb0 = performance.now();
  let next: THREE.Group;
  rockPreview = true;
  try {
    next = buildObject(P.previewLod);
  } finally {
    rockPreview = false;
  }
  (window as any).__lastBuildMs = performance.now() - tb0;
  warnKit();
  const it = groupMode && ed.id ? groupMode.items.get(ed.id) : undefined;
  if (it) {
    it.wrap.remove(it.obj);
    disposeObj(it.obj);
    it.wrap.add(next);
    it.obj = next;
    if (current && current.parent === scene) scene.remove(current);
  } else {
    // Only the editor's own scene-level object is ours to drop; one inside a group wrap belongs to that member.
    dropSceneCurrent();
    scene.add(next);
  }
  current = next;
  fxApply(next);
  applyViewMode(next);
  layoutCompare(next, !it);
  if (needFrame) {
    frame();
    needFrame = false;
  }
  const s = stats(next);
  if (it) {
    it.tris = s.tris;
    updateMemberBox(it);
  }
  updateStats(s);
  (window as any).__stats = { tris: s.tris, lods: null, pieces: curAtlas().pieces.length };
  if (sync === true) lodStats(s.tris);
  else lodTimer = setTimeout(() => lodStats(s.tris), 350);
  notify();
}

/*
 * A/B compare, after ProcThreeTree / TreeGen Studio's compare view (MIT, SamG-Coder): "Set A" keeps
 * the current settings; A then stands left of the asset being edited (B) with its own materials,
 * and the stats list both triangle counts and every setting that differs. Swap trades them.
 * Only for a single asset (not in a group or scatter).
 */
let cmp: {
  snap: Record<string, any>;
  obj: THREE.Group | null;
  key: string;
  tris: number;
  own?: Set<THREE.Texture>;
  info?: ReturnType<typeof computeCompareInfo>;
} | null = null;

/** Takes A out of the scene and frees what only it used. */
function freeCompareA() {
  if (!cmp) return;
  if (cmp.obj) {
    cmp.obj.parent?.remove(cmp.obj);
    disposeObj(cmp.obj);
  }
  for (const t of cmp.own || []) t.dispose();
  cmp.obj = null;
  cmp.own = undefined;
  cmp.key = '';
}

/** A out of view (group or scatter); it comes back on the next single-asset rebuild. */
export function hideCompare() {
  if (cmp?.obj?.parent) cmp.obj.parent.remove(cmp.obj);
  if (cmp) cmp.info = computeCompareInfo();
}

const cmpSnap = () => JSON.parse(JSON.stringify(snapshotParams())) as Record<string, any>;

const matTextures = (m: any, out: Set<THREE.Texture>) => {
  for (const k in m) if (m[k] && m[k].isTexture) out.add(m[k]);
};

/**
 * Builds A with its own settings and its own copies of the materials, then puts the editor back:
 * the editor's atlases and bark are restored by reference (so piece toggles and clumps survive),
 * and textures made only for A are kept on `cmp` to be freed with it.
 */
function buildCompareA(): { obj: THREE.Group; tris: number; own: Set<THREE.Texture> } {
  const back = cmpSnap();
  const keep = { previewLod: P.previewLod, turntable: P.turntable };
  const saved = {
    atlas: { ...state.atlas },
    base: { ...state.base },
    bark: state.bark,
    barkBuilt: state.barkBuilt,
  };
  let obj: THREE.Group;
  const aTex = new Set<THREE.Texture>();
  try {
    Object.assign(P, P0, JSON.parse(JSON.stringify(cmp!.snap)), keep);
    if (P.previewLod >= P.lodCount) P.previewLod = P.lodCount - 1;
    syncMaterials();
    rockPreview = true;
    try {
      obj = buildObject(P.previewLod);
    } finally {
      rockPreview = false;
    }
    const clones = new Map<THREE.Material, THREE.Material>();
    obj.traverse((x: any) => {
      if (!x.isMesh) return;
      const one = (m: THREE.Material) => {
        let c = clones.get(m);
        if (!c) {
          c = m.clone();
          c.userData.own = true;
          matTextures(c, aTex);
          clones.set(m, c);
        }
        return c;
      };
      x.material = Array.isArray(x.material) ? x.material.map(one) : one(x.material);
    });
    // Materials the build made just for this object were cloned above: free the originals
    for (const m of clones.keys()) if (m.userData.own) m.dispose();
  } finally {
    Object.assign(P, P0, back, keep);
    state.atlas.leaf = saved.atlas.leaf;
    state.atlas.grass = saved.atlas.grass;
    state.base.leaf = saved.base.leaf;
    state.base.grass = saved.base.grass;
    state.bark = saved.bark;
    state.barkBuilt = saved.barkBuilt;
    syncMaterials();
  }
  // Textures still used by the editor's materials are shared; the rest belong to A
  const shared = new Set<THREE.Texture>();
  for (const m of Object.values(mats)) matTextures(m, shared);
  for (const a of [saved.atlas.leaf, saved.atlas.grass, saved.base.leaf, saved.base.grass]) if (a?.tex) shared.add(a.tex as THREE.Texture);
  if (saved.bark) shared.add(saved.bark);
  const own = new Set([...aTex].filter((t) => !shared.has(t)));
  return { obj, tris: stats(obj).tris, own };
}

/** Puts A beside the freshly built B (or takes it away). */
function layoutCompare(b: THREE.Object3D, single: boolean) {
  if (!cmp || !single || scatterMode) {
    hideCompare();
    return;
  }
  const key = JSON.stringify(cmp.snap) + '|' + P.previewLod;
  if (!cmp.obj || cmp.key !== key) {
    freeCompareA();
    try {
      const a = buildCompareA();
      cmp.obj = a.obj;
      cmp.tris = a.tris;
      cmp.own = a.own;
      cmp.key = key;
      cmp.obj.name = 'Compare A';
      fxApply(cmp.obj);
    } catch (err: any) {
      dropCompare();
      note('Compare: could not build A (' + (err?.message || err) + ')');
      return;
    }
  }
  applyViewMode(cmp.obj);
  if (cmp.obj.parent !== scene) scene.add(cmp.obj);
  // Side by side on X: A's right edge and B's left edge sit half a gap either side of x = 0
  cmp.obj.position.set(0, 0, 0);
  b.position.set(0, 0, 0);
  const ba = new THREE.Box3().setFromObject(cmp.obj);
  const bb = new THREE.Box3().setFromObject(b);
  const gap = Math.max(0.3, 0.15 * Math.max(ba.max.x - ba.min.x, bb.max.x - bb.min.x));
  cmp.obj.position.x = -gap / 2 - ba.max.x;
  b.position.x = gap / 2 - bb.min.x;
  cmp.info = computeCompareInfo();
}

/** For the panel: cached at each rebuild, so React renders don't redo it. */
export const compareInfo = () => (cmp ? cmp.info || (cmp.info = computeCompareInfo()) : null);

function computeCompareInfo() {
  if (!cmp) return null;
  const now = cmpSnap();
  const diffs: { key: string; label: string; a: string; b: string }[] = [];
  const show = (v: any) => (typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : typeof v === 'string' || typeof v === 'boolean' ? String(v) : 'changed');
  for (const k of new Set([...Object.keys(cmp.snap), ...Object.keys(now)])) {
    if (k === 'name' || VIEW_KEYS.includes(k)) continue;
    const a = JSON.stringify(cmp.snap[k]);
    const b = JSON.stringify(now[k]);
    if (a !== b) diffs.push({ key: k, label: controlLabel(k), a: show(cmp.snap[k]), b: show(now[k]) });
  }
  return { trisA: cmp.tris, trisB: current ? stats(current).tris : 0, diffs, active: !!cmp.obj?.parent };
}

/** Keeps the current settings as A. */
export function setCompareA() {
  if (groupMode || scatterMode) return;
  freeCompareA();
  cmp = { snap: cmpSnap(), obj: null, key: '', tris: 0 };
  needFrame = true;
  rebuild();
}

/** Trades A and B: the editor takes A's settings (an undoable edit), A keeps the ones you had. */
export function swapCompare() {
  if (!cmp) return;
  const b = cmpSnap();
  const keep = { previewLod: P.previewLod, turntable: P.turntable, name: P.name };
  Object.assign(P, P0, JSON.parse(JSON.stringify(cmp.snap)), keep);
  if (P.previewLod >= P.lodCount) P.previewLod = P.lodCount - 1;
  cmp.snap = b;
  onEdited();
  rebuild();
}

export function clearCompare() {
  if (!cmp) return;
  freeCompareA();
  cmp = null;
  if (current) current.position.x = 0;
  needFrame = true;
  rebuild();
}

export function schedule(quiet?: boolean) {
  if (!pending) {
    pending = true;
    requestAnimationFrame(() => {
      if (pending) rebuild();
    });
  }
  if (quiet !== true) onEdited();
}

export function flushPendingRebuild() {
  if (pending) rebuild();
}

export function resize() {
  if (!mountedViewEl) return;
  const w = Math.max(1, mountedViewEl.clientWidth);
  const h = Math.max(1, mountedViewEl.clientHeight);
  const asp = w / h;
  const inset = Math.min(h * 0.4, mountedBottomEl ? mountedBottomEl.offsetHeight + 14 : 0);
  const offY = Math.round(inset / 2);
  perspCam.aspect = asp;
  perspCam.setViewOffset(w, h, 0, offY, w, h);
  perspCam.updateProjectionMatrix();
  const hh = orthoCam.userData.hh || 2;
  orthoCam.left = -hh * asp;
  orthoCam.right = hh * asp;
  orthoCam.top = hh;
  orthoCam.bottom = -hh;
  orthoCam.setViewOffset(w, h, 0, offY, w, h);
  orthoCam.updateProjectionMatrix();
  renderer.setSize(w, h);
}

/* ---- Viewport mount / unmount ---- */
let pickMemberAtFn: ((cx: number, cy: number) => string | null) = () => null;

export function mountViewport(viewEl: HTMLElement, bottomEl: HTMLElement | null = null): () => void {
  mountedViewEl = viewEl;
  mountedBottomEl = bottomEl || null;
  if (renderer.domElement.parentElement !== viewEl) {
    viewEl.appendChild(renderer.domElement);
  }

  const ro = new ResizeObserver(resize);
  ro.observe(viewEl);
  if (bottomEl) ro.observe(bottomEl);
  resize();

  renderer.setAnimationLoop(() => {
    if (swapLock) return;
    controls.autoRotate = P.turntable && !scatterMode;
    if (scatterMode) scTick();
    else {
      scWindU.uTime.value = performance.now() / 1000;
      scWindU.uWind.value = fxSettings.windOn ? fxSettings.wind : 0;
      scWindU.uSeason.value = seasonOf(groupMode?.group);
    }
    controls.update();
    renderer.render(scene, camera);
    if (scatterMode) scAfterRender();
  });

  const dom = renderer.domElement;
  const ray = new THREE.Raycaster();
  let down: { x: number; y: number; t: number } | null = null;
  const onPtrDown = (e: PointerEvent) => {
    down = e.button === 0 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
  };
  const pickMemberAt = (cx: number, cy: number) => {
    const r = dom.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera);
    const meshes: THREE.Object3D[] = [];
    groupRoot.traverse((o: any) => {
      if (o.isMesh) meshes.push(o);
    });
    const hit = ray.intersectObjects(meshes, false)[0];
    if (!hit) return null;
    let o: THREE.Object3D | null = hit.object;
    while (o && !o.userData.assetId) o = o.parent;
    return o ? (o.userData.assetId as string) : null;
  };
  pickMemberAtFn = pickMemberAt;
  (window as any).__pickAt = pickMemberAt;

  const onPtrUp = (e: PointerEvent) => {
    if (!down || !groupMode) return;
    const d = down;
    down = null;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4 || performance.now() - d.t > 600) return;
    const id = pickMemberAt(e.clientX, e.clientY);
    if (id) selectMember(id);
  };
  dom.addEventListener('pointerdown', onPtrDown);
  dom.addEventListener('pointerup', onPtrUp);
  dom.addEventListener('pointerdown', paintDown);
  dom.addEventListener('pointermove', paintMove);
  window.addEventListener('pointerup', paintUp);

  const onKeyBlock = (e: KeyboardEvent) => {
    if (busyN > 0 || swapLock) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (scatterMode && e.key === 'Shift') scatterMode.keys.add('shift');
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    const k = e.key.toLowerCase();
    if (
      scatterMode &&
      ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k) &&
      scatterMode.cfg.scene.cam === 'walk'
    ) {
      scatterMode.keys.add(k);
      e.preventDefault();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (scatterMode) {
      if (k === 'f') frame();
      else if (k === 'escape') exitScatter();
      else if (k === '1') scApplyCam('orbit');
      else if (k === '2') scApplyCam('walk');
      else if (k === '3') scApplyCam('top');
      else return;
      e.preventDefault();
      return;
    }
    if (k === 'f') frame();
    else if (k === 'w') setViewMode(VIEW_MODES[(VIEW_MODES.indexOf(viewState.mode) + 1) % VIEW_MODES.length]);
    else if (k === '1' || k === '2' || k === '3') setPreviewLod(+k - 1);
    else if (k === 'r') actions.randomize();
    else return;
    e.preventDefault();
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (scatterMode) scatterMode.keys.delete(e.key.toLowerCase());
  };
  const onBlur = () => {
    if (scatterMode) scatterMode.keys.clear();
  };

  window.addEventListener('keydown', onKeyBlock, true);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  return () => {
    renderer.setAnimationLoop(null);
    ro.disconnect();
    dom.removeEventListener('pointerdown', onPtrDown);
    dom.removeEventListener('pointerup', onPtrUp);
    dom.removeEventListener('pointerdown', paintDown);
    dom.removeEventListener('pointermove', paintMove);
    window.removeEventListener('pointerup', paintUp);
    window.removeEventListener('keydown', onKeyBlock, true);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    if (renderer.domElement.parentElement === viewEl) {
      viewEl.removeChild(renderer.domElement);
    }
    mountedViewEl = null;
    mountedBottomEl = null;
  };
}

/* ------------------------------------------------------ pieces helpers */
export function pieceChanged() {
  if (clumped() && stripView === 'source') clumpRe();
  else {
    notify();
    schedule();
  }
}

export function selectPiece(index: number, solo = false) {
  const a = stripAtlas();
  if (index < 0 || index >= a.pieces.length) return;
  a.sel = index;
  if (solo) {
    a.pieces.forEach((q, j) => (q.on = j === index));
    pieceChanged();
  } else {
    notify();
    schedule();
  }
}

export function togglePiece(index: number) {
  const a = stripAtlas();
  if (!a.pieces[index]) return;
  a.pieces[index].on = !a.pieces[index].on;
  pieceChanged();
}

/* ---------------------------------------------------------- loading / busy */
let busyN = 0;
export const isBusy = () => busyN > 0;
export function busy(v: boolean) {
  busyN = Math.max(0, busyN + (v ? 1 : -1));
  notify();
}

export function loadImageFile(file: File): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      res(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      rej(new Error('Could not read ' + file.name + ' as an image'));
    };
    img.src = url;
  });
}

export const isImageFile = (f: File) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|avif|gif|bmp|tga)$/i.test(f.name);

export async function setSheet(img: HTMLImageElement, name: string, key: 'grass' | 'leaf' = atlasKey()) {
  busy(true);
  await new Promise((r) => setTimeout(r, 20));
  try {
    const r = splitImage(img, P);
    const na = makeAtlas(name, r.W, r.H, r.data, r.pieces, img, r.hasAlpha);
    setBase(key, na);
    if (key === 'leaf') {
      if (state.solidLeafTex) state.solidLeafTex.dispose();
      clearLeafPBR();
      state.solidLeafTex = finishTex(new THREE.Texture(img), true, true);
    } else if (key === 'grass') {
      if (state.solidGrassTex) state.solidGrassTex.dispose();
      clearGrassPBR();
      const t = finishTex(new THREE.Texture(img), false, true);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      state.solidGrassTex = t;
      state.grassCustom = true;
      state.solidGrassBuilt = null;
    }
    if (solidStyle() && P.mode !== 'rock' && P.mode !== 'nodes') P.tSolidTex = true;
    if (key === 'grass' && r.pieces.length > 1) P.gUseAspect = true;
    needFrame = true;
    notify();
    schedule();
  } finally {
    busy(false);
  }
}

export async function resplit() {
  const a = state.base[atlasKey()];
  if (a.source) {
    try {
      await setSheet(a.source, a.name);
    } catch (err: any) {
      note(err.message);
    }
  }
}

function clearLeafPBR() {
  if (state.leafNormalTex) {
    state.leafNormalTex.dispose();
    state.leafNormalTex = null;
  }
  if (state.leafRoughnessTex) {
    state.leafRoughnessTex.dispose();
    state.leafRoughnessTex = null;
  }
  if (state.leafAoTex) {
    state.leafAoTex.dispose();
    state.leafAoTex = null;
  }
  delete ed.images.leafNormal;
  delete ed.images.leafRoughness;
  delete ed.images.leafAo;
}

function clearGrassPBR() {
  if (state.grassNormalTex) {
    state.grassNormalTex.dispose();
    state.grassNormalTex = null;
  }
  if (state.grassRoughnessTex) {
    state.grassRoughnessTex.dispose();
    state.grassRoughnessTex = null;
  }
  if (state.grassAoTex) {
    state.grassAoTex.dispose();
    state.grassAoTex = null;
  }
  delete ed.images.grassNormal;
  delete ed.images.grassRoughness;
  delete ed.images.grassAo;
}

function clearBarkPBR() {
  if (state.barkNormalTex) {
    state.barkNormalTex.dispose();
    state.barkNormalTex = null;
  }
  if (state.barkRoughnessTex) {
    state.barkRoughnessTex.dispose();
    state.barkRoughnessTex = null;
  }
  if (state.barkAoTex) {
    state.barkAoTex.dispose();
    state.barkAoTex = null;
  }
  delete ed.images.barkNormal;
  delete ed.images.barkRoughness;
  delete ed.images.barkAo;
}

function clearRockPBR() {
  if (state.rockNormalTex) {
    state.rockNormalTex.dispose();
    state.rockNormalTex = null;
  }
  if (state.rockRoughnessTex) {
    state.rockRoughnessTex.dispose();
    state.rockRoughnessTex = null;
  }
  if (state.rockAoTex) {
    state.rockAoTex.dispose();
    state.rockAoTex = null;
  }
  delete ed.images.rockNormal;
  delete ed.images.rockRoughness;
  delete ed.images.rockAo;
}

export async function setBark(img: HTMLImageElement) {
  const t = new THREE.Texture(img);
  finishTex(t, true);
  if (state.bark) state.bark.dispose();
  clearBarkPBR();
  state.bark = t;
  state.barkCustom = true;
  if (solidStyle() && P.mode === 'tree') P.tSolidTex = true;
  schedule();
  notify();
}

export function setRockImage(img: HTMLImageElement) {
  P.rUseTex = true;
  if (state.rockTex) state.rockTex.dispose();
  clearRockPBR();
  state.rockTex = finishTex(new THREE.Texture(img), true);
  notify();
  schedule();
}

function clearCorePBR() {
  if (state.coreNormalTex) { state.coreNormalTex.dispose(); state.coreNormalTex = null; }
  if (state.coreRoughnessTex) { state.coreRoughnessTex.dispose(); state.coreRoughnessTex = null; }
  if (state.coreAoTex) { state.coreAoTex.dispose(); state.coreAoTex = null; }
  delete ed.images.coreNormal;
  delete ed.images.coreRoughness;
  delete ed.images.coreAo;
}

function clearSnowPBR() {
  if (state.snowNormalTex) { state.snowNormalTex.dispose(); state.snowNormalTex = null; }
  if (state.snowRoughnessTex) { state.snowRoughnessTex.dispose(); state.snowRoughnessTex = null; }
  if (state.snowAoTex) { state.snowAoTex.dispose(); state.snowAoTex = null; }
  delete ed.images.snowNormal;
  delete ed.images.snowRoughness;
  delete ed.images.snowAo;
}

function clearFruitPBR() {
  if (state.fruitNormalTex) { state.fruitNormalTex.dispose(); state.fruitNormalTex = null; }
  if (state.fruitRoughnessTex) { state.fruitRoughnessTex.dispose(); state.fruitRoughnessTex = null; }
  if (state.fruitAoTex) { state.fruitAoTex.dispose(); state.fruitAoTex = null; }
  delete ed.images.fruitNormal;
  delete ed.images.fruitRoughness;
  delete ed.images.fruitAo;
}

function clearMossPBR() {
  if (state.mossNormalTex) { state.mossNormalTex.dispose(); state.mossNormalTex = null; }
  if (state.mossRoughnessTex) { state.mossRoughnessTex.dispose(); state.mossRoughnessTex = null; }
  if (state.mossAoTex) { state.mossAoTex.dispose(); state.mossAoTex = null; }
  delete ed.images.mossNormal;
  delete ed.images.mossRoughness;
  delete ed.images.mossAo;
}

export function setCoreImage(img: HTMLImageElement) {
  P.cCore = true;
  P.cCoreTex = 'leaves';
  if (state.coreTex) state.coreTex.dispose();
  clearCorePBR();
  state.coreTex = finishTex(new THREE.Texture(img), true, true);
  notify();
  schedule();
}

export function setSnowImage(img: HTMLImageElement) {
  if (P.tSnow <= 0) P.tSnow = 0.65;
  if (state.snowTex) state.snowTex.dispose();
  clearSnowPBR();
  state.snowTex = finishTex(new THREE.Texture(img), true, true);
  state.barkBuilt = null;
  state.skirtBuilt = null;
  notify();
  schedule();
}

export function setFruitImage(img: HTMLImageElement) {
  if (P.tFruit <= 0) P.tFruit = 0.5;
  if (state.fruitTex) state.fruitTex.dispose();
  clearFruitPBR();
  state.fruitTex = finishTex(new THREE.Texture(img), true, true);
  notify();
  schedule();
}

export function setMossImage(img: HTMLImageElement) {
  if (P.rMoss <= 0) P.rMoss = 0.75;
  if (state.mossTex) state.mossTex.dispose();
  clearMossPBR();
  state.mossTex = finishTex(new THREE.Texture(img), true, true);
  notify();
  schedule();
}

const readDataURL = (f: File): Promise<string> =>
  new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(f);
  });

export async function handleFile(f: File | undefined | null, bark = false) {
  if (!f) return;
  try {
    const img = await loadImageFile(f);
    const url = await readDataURL(f);
    if (bark) {
      await setBark(img);
      ed.images.bark = url;
      dropTexLink('bark');
    } else if (P.mode === 'rock') {
      setRockImage(img);
      ed.images.rock = url;
      dropTexLink('rock');
    } else {
      const k = atlasKey();
      await setSheet(img, f.name);
      ed.images[k] = url;
      dropTexLink(k);
    }
    onEdited();
  } catch (err: any) {
    note(err.message || String(err));
  }
}

function pickImageFile(onPicked: (f: File) => void) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'image/*';
  inp.onchange = () => {
    const f = inp.files?.[0];
    if (f) onPicked(f);
  };
  inp.click();
}

/* ----------------------------------------------------------- export */
export const exporter = new GLTFExporter();
/* A node asset can hold several trees, each with its own leaf atlas, while patchGLB only knows the editor's
 * current one. So note the texture of every card material that isn't the editor's own; patchGLB picks it up. */
exporter.register(
  () =>
    ({
      writeMaterialAsync: async (material: THREE.Material, def: any) => {
        const map = (material as THREE.MeshStandardMaterial).map;
        if (!map || !CARD_MATERIALS.has(material.name) || (Object.values(mats) as THREE.Material[]).includes(material)) return;
        const id = ++cardSourceSeq;
        cardSources.set(id, lowResSource.get(map) || map);
        def.extras = { ...(def.extras || {}), jforgeCard: id };
      },
    }) as any
);
export const safeName = (n: string) =>
  String(n)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/[^A-Za-z0-9 _.-]+/g, '_') || 'Asset';

function download(blob: Blob, name: string) {
  void saveBlob(blob, name);
}

/**
 * One mesh per LOD for engines that make an asset per glTF mesh (Unreal): every part's geometry
 * baked into the root's space and merged, one material slot (glTF primitive) per part. Returns the
 * object unchanged when it holds instanced, skinned or multi-material meshes.
 */
export function mergeForExport(o: THREE.Object3D): THREE.Object3D {
  o.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(o.matrixWorld).invert();
  const parts: { geo: THREE.BufferGeometry; mat: THREE.Material }[] = [];
  let ok = true;
  o.traverse((x: any) => {
    if (!x.isMesh || !ok) return;
    if (x.isInstancedMesh || x.isSkinnedMesh || Array.isArray(x.material)) ok = false;
    else if (x.visible !== false) parts.push({ geo: x.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, x.matrixWorld)), mat: x.material });
  });
  // Without normals or UVs on every part the merged mesh would lose them: keep the parts then.
  if (ok && parts.some((p) => !p.geo.getAttribute('normal') || !p.geo.getAttribute('uv'))) ok = false;
  if (!ok || parts.length < 2) {
    parts.forEach((p) => p.geo.dispose());
    return o;
  }
  // Same attribute set, all indexed or none, plain Float32 (mergeGeometries needs matching arrays).
  const names = new Set<string>();
  parts.forEach((p) => Object.keys(p.geo.attributes).forEach((n) => names.add(n)));
  const indexed = parts.every((p) => !!p.geo.index);
  const geos = parts.map((p) => {
    let g = indexed ? p.geo : p.geo.toNonIndexed();
    if (g !== p.geo) p.geo.dispose();
    g.morphAttributes = {};
    g.clearGroups();
    const n = g.attributes.position.count;
    for (const name of names) {
      const a = g.getAttribute(name) as THREE.BufferAttribute | undefined;
      if (!a) {
        const other = parts.map((q) => q.geo.getAttribute(name)).find(Boolean) as THREE.BufferAttribute;
        // a part without vertex colour draws as if they were white
        if (name === 'color') g.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array(n * other.itemSize).fill(1), other.itemSize));
        continue;
      }
      if (!(a.array instanceof Float32Array) || a.normalized || (a as any).isInterleavedBufferAttribute) {
        const f = new Float32Array(n * a.itemSize);
        for (let i = 0; i < n; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c);
        g.setAttribute(name, new THREE.Float32BufferAttribute(f, a.itemSize));
      }
    }
    return g;
  });
  // keep only attributes every part has (colour was filled in above)
  for (const name of names) if (!geos.every((g) => g.getAttribute(name))) geos.forEach((g) => g.deleteAttribute(name));
  // One material slot per material, not per part (parts can share one).
  const mats: THREE.Material[] = [];
  const byMat: THREE.BufferGeometry[][] = [];
  geos.forEach((g, i) => {
    let k = mats.indexOf(parts[i].mat);
    if (k < 0) {
      k = mats.push(parts[i].mat) - 1;
      byMat.push([]);
    }
    byMat[k].push(g);
  });
  const perMat = byMat.map((gs) => (gs.length === 1 ? gs[0] : mergeGeometries(gs, false)));
  const merged = perMat.every(Boolean) ? mergeGeometries(perMat as THREE.BufferGeometry[], true) : null;
  geos.forEach((g) => g.dispose());
  perMat.forEach((g) => g && !geos.includes(g) && g.dispose());
  if (!merged) return o;
  const mesh = new THREE.Mesh(merged, mats);
  mesh.name = o.name;
  mesh.position.copy(o.position);
  mesh.quaternion.copy(o.quaternion);
  mesh.scale.copy(o.scale);
  o.traverse((x: any) => x.isMesh && x.geometry && x.geometry.dispose());
  return mesh;
}

/** One placed LOD0 mesh per group member, with the same transforms as the viewport. */
export async function exportGroupGLB() {
  const gm = groupMode;
  if (!gm) throw new Error('Open a group before exporting it.');
  flushSave();
  const root = new THREE.Group();
  root.name = safeName(gm.group.name);
  geoIgnorePreview++;
  try {
    for (const member of gm.group.members) {
      const asset = lib.assets.get(member.assetId);
      if (!asset) continue;
      await ensureRuntime(asset);
      const obj = buildAssetObject(asset, 0);
      if (!obj) throw new Error(`Could not build ${asset.name}.`);
      obj.position.set(member.x || 0, 0, member.z || 0);
      obj.rotation.y = member.rotY || 0;
      root.add(obj);
    }
    if (!root.children.length) throw new Error('No geometry files to export.');
    const buf = await exporter.parseAsync(root, { binary: true }) as ArrayBuffer;
    return { name: root.name + '.glb', data: new Uint8Array(await patchGLB(buf)) };
  } finally {
    disposeObj(root);
    geoIgnorePreview--;
  }
}

export async function exportFiles(
  pieceOverride: number | null = null,
  suffix = '',
  meta?: { height: number; tris: number[]; width?: number; unreal?: UnrealSetup },
  wind = false,
  merge = false,
  fromNode: string | null = null,
  lodCount = P.lodCount
) {
  geoIgnorePreview++;
  try {
    syncMaterials(false);
    const files: { name: string; data: Uint8Array }[] = [];
    for (let l = 0; l < lodCount; l++) {
      const seed = meta?.unreal?.seed ?? P.seed;
      let o: THREE.Object3D = seed === P.seed ? buildObject(l,pieceOverride,fromNode) :
        withTempForgeParams({seed}, () => buildObject(l,pieceOverride,fromNode));
      if (!l && meta?.unreal) fitUnrealCollision(meta.unreal, skeletonOf.get(o));
      if (wind && P.mode !== 'rock') addWindData(o, skeletonOf.get(o));
      o.name = safeName(P.name) + suffix + (lodCount > 1 ? '_LOD' + l : '');
      if (merge) o = mergeForExport(o);
      if (meta) {
        if (l === 0) {
          const bb = new THREE.Box3().setFromObject(o);
          meta.height = Math.max(0.1, bb.max.y);
          meta.width = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z);
        }
        meta.tris.push(stats(o).tris);
      }
      const buf = (await exporter.parseAsync(o, { binary: true })) as ArrayBuffer;
      const patched = await patchGLB(buf, l);
      files.push({ name: o.name + '.glb', data: new Uint8Array(patched) });
      o.traverse((x: any) => x.geometry && x.geometry.dispose());
    }
    // put the viewport's export-size preview maps back
    if (P.texPreview) syncMaterials();
    return files;
  } finally {
    geoIgnorePreview--;
  }
}

function deliver(files: { name: string; data: Uint8Array }[], zipName: string) {
  if (files.length === 1) download(new Blob([files[0].data as BlobPart], { type: 'model/gltf-binary' }), files[0].name);
  else download(makeZip(files), zipName);
}

/* ---- Godot ---- */
export async function godotInputForCurrent(collisionOverride?: CollisionMode, fromNode: string | null = null): Promise<GodotAssetInput> {
  const meta = { height: 1, tris: [] as number[], width: 0 };
  const files = await exportFiles(null, '', meta, true, false, fromNode);
  const out: GodotAssetInput = { name: P.name, lods: files, height: meta.height, wind: P.mode !== 'rock', tris: meta.tris, nearest: nearestOn() };
  if (P.impOn && exportsWholeAsset(fromNode)) {
    if (!swappedAsset && ed.id) flushSave();
    const a = swappedAsset || (ed.id ? lib.assets.get(ed.id) : undefined);
    const bake = a ? impostorBakeFor(a, { ...P } as ForgeParams) : null;
    if (bake) {
      const blob: Blob = await new Promise((res) => bake.canvas.toBlob((b) => res(b!), 'image/png'));
      out.impostor = {
        png: new Uint8Array(await blob.arrayBuffer()),
        frames: bake.frames,
        radius: bake.radius,
        cy: bake.cy,
        begin: Math.max(100, Math.round(bake.radius * 90)),
      };
    }
  }
  // Godot's Camera3D defaults to a 75° vertical field of view. Size by the larger of height and width,
  // so low, wide assets (grass patches, rocks) do not switch at arm's length.
  if (meta.tris.length > 1) out.lodDistances = lodSwitches(Math.max(meta.height, meta.width || 0), meta.tris, 75, out.impostor?.begin ?? Infinity).metres;
  out.colliders = collidersForCurrent(collisionOverride ?? loadGodotSettings().collision, fromNode);
  return out;
}

export async function godotInputsForGroup(collisionOverride?: CollisionMode): Promise<GodotAssetInput[]> {
  if (!groupMode) return [];
  flushSave();
  const out: GodotAssetInput[] = [];
  for (const m of groupMode.group.members) {
    const a = lib.assets.get(m.assetId);
    if (a) out.push(await withAsset(a, () => godotInputForCurrent(collisionOverride)));
  }
  return out;
}

/* ---- Blender / Unity / Unreal live links ---- */
export async function bridgeInputForCurrent(merged: boolean, fromNode: string | null = null, options?: UnrealOptions, seed = P.seed): Promise<BridgeAsset> {
  const unreal = options && unrealSetup(options,unrealKind(P),seed);
  const meta = { height: 1, tris: [] as number[], width: 0, unreal };
  const suffix = options?.variants > 1 ? '_S' + seed : '';
  const name = P.name + suffix;
  const lods = await exportFiles(null, suffix, meta, !!unreal?.wind, merged, fromNode);
  const screen = options?.screen.length ? options.screen.slice(0,lods.length-1) : lodSwitches(meta.height,meta.tris).screen;
  if (screen.length !== lods.length-1) throw new Error('Provide one screen size for each LOD after LOD0.');
  return { name, lods, height: meta.height, tris: meta.tris, screen, mode: P.mode, unreal };
}

export async function bridgeInputsForGroup(merged: boolean, unreal?: Partial<UnrealOptions>): Promise<BridgeAsset[]> {
  if (!groupMode) return [];
  flushSave();
  const out: BridgeAsset[] = [];
  for (const m of groupMode.group.members) {
    const a = lib.assets.get(m.assetId);
    if (a) out.push(await withAsset(a, () => bridgeInputForCurrent(merged,null,
      unreal && unrealOptions({...P.unreal,...unreal,variants:1}))));
  }
  return out;
}

async function scenePrototype(obj: THREE.Object3D, name: string, setup: UnrealSetup): Promise<BridgeAsset> {
  const height = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3()).y;
  obj.name = name;
  obj = mergeForExport(obj);
  const tris = [stats(obj).tris];
  try {
    const data = new Uint8Array(await exporter.parseAsync(obj,{binary:true}) as ArrayBuffer);
    return {name, lods:[{name:name+'.glb',data}], height, tris, screen:[], mode:setup.kind, unreal:setup};
  } finally { obj.traverse((m:any)=>m.geometry?.dispose()); }
}

async function unrealBiome(options: UnrealOptions) {
  const scene = godotSafe(P.name);
  const geo = evaluateGeoGraph(P.geoGraph,{seed:P.seed,lod:0,exposedInputs:P.geoInputs || {},activeAssetId:ed.id}).output;
  const inputs: BridgeAsset[] = [];
  for (const [layer,transforms] of unrealLayers(geo)) {
    const obj = geoSetToThreeGroup({...layer,instances:[],points:null,curves:null});
    const names = layer.meshes.map(m=>m.partName+' '+m.material.name).join(' ');
    const kind = layer === geo ? 'other' : /rock|stone/i.test(names) ? 'rock' :
      layer.skeleton?.length || /trunk|bark/i.test(names) ? 'tree' : 'grass';
    const setup = unrealSetup(options,kind,P.seed);
    if (setup.wind) addWindData(obj,layer.skeleton);
    if (kind === 'tree') fitUnrealCollision(setup, layer.skeleton);
    inputs.push(await scenePrototype(obj,scene+'_Layer'+inputs.length,{...setup,scene,transforms}));
  }
  return inputs;
}

export async function unrealInputs(wholeGroup = false, fromNode: string | null = null, over: Partial<UnrealOptions> = {}) {
  if (wholeGroup) return bridgeInputsForGroup(true,over);
  const o = unrealOptions({...P.unreal,...over});
  if (!fromNode && P.mode === 'nodes' && P.geoGraph?.kind === 'scene') return unrealBiome(o);
  const inputs: BridgeAsset[] = [];
  const seed = P.seed;
  for (let i=0; i<o.variants; i++) inputs.push(await bridgeInputForCurrent(true,fromNode,o,seed+i));
  return inputs;
}

export async function unrealScatterInputs(over: Partial<UnrealOptions> = {}) {
  const S = scatterMode;
  if (!S?.terr) throw new Error('Open a scatter scene before sending it.');
  flushSave();
  const scene = godotSafe(S.group.name)+'_scatter';
  const inputs: BridgeAsset[] = [];
  for (const m of S.group.members) {
    const a = lib.assets.get(m.assetId);
    const ly = S.layers.get(m.assetId);
    if (!a || !ly?.pl) continue;
    const input = await withAsset(a, () => bridgeInputForCurrent(true,null,unrealOptions({...P.unreal,...over,variants:1})));
    const transforms = [];
    const mat = new THREE.Matrix4();
    for (let i=0; ly.L.on && i<ly.pl.n; i++) transforms.push(unrealTransform(mat.fromArray(ly.pl.m,i*16)));
    input.unreal.scene = scene;
    input.unreal.transforms = transforms;
    inputs.push(input);
  }
  const terrain = new THREE.Mesh(S.terr.geo.clone(),new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,name:'Terrain'}));
  inputs.push(await scenePrototype(terrain,scene+'_Terrain',{
    ...unrealSetup(unrealOptions(),'other',0),scene,transforms:[unrealTransform(new THREE.Matrix4())],
  }));
  (terrain.material as THREE.Material).dispose();
  return inputs;
}

export async function requireUnrealLink() {
  const ping = await pingBridge('unreal');
  if (!ping.auth || !ping.reachable) throw new Error('Connect and pair the Unreal link in Export first.');
  if (ping.version < UNREAL_PLANT_VERSION) throw new Error('Update the Unreal plugin to version 3 to send plants and instances.');
}

/** Sends the open asset (or the whole group) to the Blender, Unity or Unreal plugin. */
export async function exportBridge(id: BridgeId, wholeGroup = false, fromNode: string | null = null, scatter = false) {
  busy(true);
  try {
    const merged = BRIDGES[id].merged;
    if (id === 'unreal') await requireUnrealLink();
    const inputs = id === 'unreal' ? (scatter ? await unrealScatterInputs() : await unrealInputs(wholeGroup,fromNode))
      : wholeGroup ? await bridgeInputsForGroup(merged) : [await bridgeInputForCurrent(merged, fromNode)];
    if (!inputs.length) return;
    const names = await sendToBridge(id, inputs);
    note(`Sent to ${BRIDGES[id].label}: ${names.join(', ')}. It imports in the editor now.`);
  } catch (err: any) {
    note(`${BRIDGES[id].label} send failed: ` + (err?.message || err));
  } finally {
    busy(false);
  }
}

/** target: 'zip' downloads a zip, 'plugin' sends to the Godot editor plugin. */
export async function exportGodot(target: 'zip' | 'plugin', wholeGroup = false, fromNode: string | null = null) {
  busy(true);
  try {
    const inputs = wholeGroup ? await godotInputsForGroup() : [await godotInputForCurrent(undefined, fromNode)];
    if (!inputs.length) return;
    if (target === 'zip') {
      const label = wholeGroup && groupMode ? groupMode.group.name : P.name;
      download(makeZip(godotZipFiles(inputs)), safeName(label) + '_godot.zip');
      note('Godot zip exported. Extract it into your project root.');
    } else {
      const scene = await sendToGodot(inputs);
      note('Sent to Godot: ' + scene);
    }
  } catch (err: any) {
    note('Godot export failed: ' + (err?.message || err));
  } finally {
    busy(false);
  }
}

/**
 * Screen-size LOD switches, after ProcThreeTree's "Auto balance": level i is drawn while the
 * asset's projected height is at least screen[i] of the viewport height. Keeps triangles per
 * screen area roughly even: screen[i] = 0.25 * sqrt(tris[i+1] / tris[0]).
 * metres: the same switches as camera distances for a vertical field of view of fovDeg.
 */
export function lodSwitches(height: number, tris: number[], fovDeg = 60, maxMetres = Infinity) {
  const screen: number[] = [];
  let prev = 1;
  for (let i = 0; i < tris.length - 1; i++) {
    let s = 0.25 * Math.sqrt(Math.max(1, tris[i + 1]) / Math.max(1, tris[0]));
    s = Math.min(prev * 0.85, Math.max(0.02, s));
    screen.push(Math.round(s * 1000) / 1000);
    prev = s;
  }
  const k = 2 * Math.tan(((fovDeg / 2) * Math.PI) / 180);
  // Keep the last switch short of maxMetres (an impostor or cull distance).
  const metres = screen.map((s, i) => Math.round(Math.min(height / (k * s), maxMetres * (0.6 + (0.3 * (i + 1)) / screen.length)) * 10) / 10);
  return { screen, metres };
}

/** Current asset's collision shapes, or null. Trees: capsules. Rocks: a convex hull from the lowest LOD. */
export function collidersForCurrent(mode: CollisionMode, fromNode: string | null = null) {
  if (mode === 'none') return null;
  if (P.mode === 'rock' || P.mode === 'nodes') {
    const o = buildObject(Math.max(0, P.lodCount - 1), null, fromNode);
    const hull = hullPoints(o, 64);
    o.traverse((x: any) => x.geometry && x.geometry.dispose());
    return hull.length ? { version: 1 as const, units: 'metres' as const, up: 'Y' as const, hull } : null;
  }
  if (P.mode !== 'tree') return null;
  // The same grown tree buildObject makes (genTree is its first use of the seeded RNG), without the meshes.
  const capsules = treeCapsules(genTree(new RNG(P.seed)).branches, mode);
  return capsules.length ? { version: 1 as const, units: 'metres' as const, up: 'Y' as const, capsules } : null;
}

/**
 * Builds one GLB with one glTF scene per LOD level (scene 0 = LOD0), plus lod.json and
 * optional collision.json, returned as raw zip bytes.
 */
export async function buildLODBundleZip(): Promise<{ name: string; data: Uint8Array; tris: number[] }> {
  syncMaterials(false);
  const base = safeName(P.name);
  const scenes: THREE.Scene[] = [];
  const tris: number[] = [];
  let height = 1;
  let size = 1;
  try {
    for (let l = 0; l < P.lodCount; l++) {
      const o = buildObject(l);
      if (P.mode !== 'rock') addWindData(o, skeletonOf.get(o));
      o.name = base + '_LOD' + l;
      if (l === 0) {
        const bb = new THREE.Box3().setFromObject(o);
        height = Math.max(0.1, bb.max.y);
        size = Math.max(height, bb.max.x - bb.min.x, bb.max.z - bb.min.z);
      }
      tris.push(stats(o).tris);
      const sc = new THREE.Scene();
      sc.name = 'LOD' + l;
      sc.add(o);
      scenes.push(sc);
    }
    const buf = (await exporter.parseAsync(scenes as any, { binary: true })) as ArrayBuffer;
    const glb = new Uint8Array(await patchGLB(buf, 0));
    const sw = lodSwitches(size, tris);
    const plan = {
      version: 1,
      name: P.name,
      file: base + '.glb',
      height: Math.round(height * 1000) / 1000,
      hysteresis: 0.08,
      fov: 60,
      levels: tris.map((t, i) => ({
        scene: i,
        tris: t,
        // Draw this level while the projected height is at least `screen` of the viewport height.
        screen: i < sw.screen.length ? sw.screen[i] : 0,
        // The same switch as a camera distance at a 60° vertical field of view (sized by the larger of height and width).
        metres: i < sw.metres.length ? sw.metres[i] : null,
      })),
      wind: P.mode !== 'rock' ? { attributes: 'TEXCOORD_2 = (weight, phase), TEXCOORD_3 = (bend, flutter)' } : null,
    };
    const files = [
      { name: base + '.glb', data: glb },
      { name: 'lod.json', data: new TextEncoder().encode(JSON.stringify(plan, null, 1)) },
    ];
    const col = collidersForCurrent('limbs');
    if (col) files.push({ name: 'collision.json', data: new TextEncoder().encode(JSON.stringify(col, null, 1)) });
    const zip = makeZip(files);
    return { name: base + '_LOD_bundle.zip', data: new Uint8Array(await zip.arrayBuffer()), tris };
  } finally {
    for (const sc of scenes) sc.traverse((x: any) => x.geometry && x.geometry.dispose());
    if (P.texPreview) syncMaterials();
  }
}

/**
 * Every LOD in one GLB, one glTF scene per level (scene 0 = LOD0, the default scene), with
 * shared materials and textures, plus lod.json with switch points and triangle counts.
 * After ProcThreeTree's "One GLB · shared textures" bundle.
 */
export async function exportLODBundle() {
  busy(true);
  try {
    const bundle = await buildLODBundleZip();
    download(new Blob([bundle.data as BlobPart], { type: 'application/zip' }), bundle.name);
    note(`One GLB with ${bundle.tris.length} LOD scene${bundle.tris.length > 1 ? 's' : ''}, plus lod.json.`);
  } catch (err: any) {
    note('Export failed: ' + (err?.message || err));
  } finally {
    busy(false);
  }
}

/** Builds one skinned GLB (LOD 0) with bones along the branches and a looping `Wind` animation. */
export async function buildSkinnedGLB(): Promise<{ name: string; data: Uint8Array; bones: number }> {
  if (P.mode !== 'tree') {
    throw new Error('Skinned export works on trees.');
  }
  let keep: THREE.Object3D | null = null;
  geoIgnorePreview++;
  try {
    syncMaterials(false);
    const o = buildObject(0);
    keep = o;
    const sk = skeletonOf.get(o);
    if (!sk) throw new Error('no branch graph for this tree');
    const { root, clip, bones } = rigTree(o, sk as any, {
      maxBones: P.rigBones,
      loop: P.rigLoop,
      strength: fxSettings.wind ?? 0.5,
      dirDeg: 0,
    });
    keep = root;
    root.name = safeName(P.name);
    const buf = (await exporter.parseAsync(root, { binary: true, animations: [clip] } as any)) as ArrayBuffer;
    const glb = new Uint8Array(await patchGLB(buf, 0));
    return { name: safeName(P.name) + '_skinned.glb', data: glb, bones };
  } finally {
    geoIgnorePreview--;
    keep?.traverse((x: any) => x.geometry && x.geometry.dispose());
    if (P.texPreview) syncMaterials();
  }
}

/** One skinned GLB (LOD 0) with bones along the branches and a looping `Wind` animation. */
export async function exportSkinned() {
  if (P.mode !== 'tree') {
    note('Skinned export works on trees.');
    return;
  }
  busy(true);
  try {
    const out = await buildSkinnedGLB();
    download(new Blob([out.data as BlobPart], { type: 'model/gltf-binary' }), out.name);
    note(`Skinned GLB: ${out.bones} bones and a ${P.rigLoop} s Wind loop.`);
  } catch (err: any) {
    note('Skinned export failed: ' + (err?.message || err));
  } finally {
    busy(false);
  }
}

/**
 * 2D sprite sheet of the current asset (PNG, plus JSON when it has several frames or views).
 * Trees can animate: the wind loop comes from the same rig as the skinned export.
 */
export function spriteSheetForCurrent(over: Partial<ForgeParams> = {}, fromNode: string | null = null): SpriteSheet {
  const o = { ...P, ...over } as ForgeParams;
  syncMaterials(false);
  const fx = [scWindU.uWind.value, scWindU.uSeason.value];
  scWindU.uWind.value = scWindU.uSeason.value = 0;
  const made: THREE.Object3D[] = [];
  let mixer: THREE.AnimationMixer | null = null;
  geoIgnorePreview++;
  try {
    let obj: THREE.Object3D = buildObject(0, null, fromNode);
    made.push(obj);
    let pose: ((t: number) => void) | undefined;
    if (o.spFrames > 1 && P.mode === 'tree') {
      const sk = skeletonOf.get(obj);
      if (sk) {
        const { root, clip } = rigTree(obj, sk as any, { maxBones: P.rigBones, loop: P.rigLoop, strength: fxSettings.wind ?? 0.5, dirDeg: 0 });
        obj = root;
        made.push(root);
        const mx = new THREE.AnimationMixer(root);
        mixer = mx;
        mx.clipAction(clip).play();
        pose = (t) => mx.setTime(t);
      }
    }
    return bakeSprites(
      obj,
      { views: o.spViews, elev: o.spElev, frames: pose ? o.spFrames : 1, size: o.spSize, ss: o.spSS, pixel: !!o.spPixel },
      pose,
      P.rigLoop
    );
  } finally {
    [scWindU.uWind.value, scWindU.uSeason.value] = fx;
    if (mixer) {
      mixer.stopAllAction();
      mixer.uncacheRoot(mixer.getRoot());
    }
    const skel = new Set<THREE.Skeleton>();
    for (const o of made)
      o.traverse((x: any) => {
        x.geometry?.dispose();
        if (x.isSkinnedMesh && x.skeleton) skel.add(x.skeleton);
      });
    for (const k of skel) k.dispose();
    if (P.texPreview) syncMaterials();
  }
}

export async function exportSprites(over: Partial<ForgeParams> = {}, fromNode: string | null = null) {
  busy(true);
  try {
    await new Promise((r) => setTimeout(r, 20));
    const sh = spriteSheetForCurrent(over, fromNode);
    const W = sh.canvas.width;
    const H = sh.canvas.height;
    // Spread edge colours into the transparent pixels, so engines that filter the sheet get no dark halos
    const img = sh.canvas.getContext('2d')!.getImageData(0, 0, W, H);
    if (!(over.spPixel ?? P.spPixel)) bleed(img.data, W, H, 4);
    const png = (await encodePNG(W, H, new Uint8Array(img.data.buffer))) as Uint8Array<ArrayBuffer>;
    const base = safeName(P.name) + '_sprites';
    if (sh.meta.views === 1 && sh.meta.frames === 1) download(new Blob([png as BlobPart], { type: 'image/png' }), safeName(P.name) + '.png');
    else {
      const { frameList, frameTags, ...rest } = sh.meta;
      const json = {
        frames: frameList,
        meta: { app: 'jForge', image: base + '.png', size: { w: W, h: H }, format: 'RGBA8888', frameTags },
        ...rest,
      };
      download(makeZip([{ name: base + '.png', data: png }, { name: base + '.json', data: new TextEncoder().encode(JSON.stringify(json, null, 2)) }]), base + '.zip');
    }
    note(
      `Sprite sheet: ${sh.meta.columns}×${sh.meta.rows} frames of ${sh.meta.frameWidth}×${sh.meta.frameHeight} px` +
        (sh.shrunk ? ' (frames made smaller to fit the browser\'s image size limit)' : '')
    );
  } catch (err: any) {
    note('Sprite export failed: ' + (err?.message || err));
  } finally {
    busy(false);
  }
}

export async function exportGLB(fromNode: string | null = null) {
  busy(true);
  try {
    deliver(await exportFiles(null, '', undefined, false, false, fromNode), safeName(P.name) + '_LODs.zip');
  } catch (err: any) {
    note('Export failed: ' + err.message);
  } finally {
    busy(false);
  }
}

export async function exportEachPiece() {
  busy(true);
  const key = atlasKey();
  const orig = state.atlas[key];
  const full = stripAtlas();
  const all: { name: string; data: Uint8Array }[] = [];
  try {
    for (let i = 0; i < full.pieces.length; i++) {
      if (!full.pieces[i].on) continue;
      const crop = cropAtlas(full, full.pieces[i]);
      const sp = full.pieces[i];
      Object.assign(crop.pieces[0], { size: sp.size, width: sp.width, lean: sp.lean, place: 'any', weight: 1, count: 0 });
      state.atlas[key] = crop;
      all.push(...(await exportFiles(0, '_piece' + (i + 1))));
      crop.tex.dispose();
    }
  } catch (err: any) {
    note('Export failed: ' + err.message);
  } finally {
    state.atlas[key] = orig;
    syncMaterials();
    busy(false);
  }
  if (all.length) deliver(all, safeName(P.name) + '_pieces.zip');
}

export async function exportPiecesSafe() {
  if (swapLock) return;
  flushSave();
  swapLock = true;
  try {
    await exportEachPiece();
  } finally {
    swapLock = false;
    if (deferredRebuild) {
      deferredRebuild = false;
      schedule(true);
    }
  }
}

/* ====================================================================
   LIBRARY CORE: asset records, runtime resources, IndexedDB, thumbnails
   ==================================================================== */
const VIEW_KEYS = ['previewLod', 'turntable'];
const uid = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : 'id' + Math.random().toString(36).slice(2) + Date.now().toString(36);

export const uiState: UIState = { ...UIS0 };
export let ed: EditorState = { id: null, images: {}, created: 0, draft: false };
export const lib: LibraryState = {
  projects: new Map(),
  projectId: 'default',
  assets: new Map(),
  groups: new Map(),
  textures: new Map(),
  ready: false,
  pending: Promise.resolve(),
};
setTextureResolver((id) => lib.textures.get(id));
setMixedTextureOnImageReady(() => {
  clearGeoEvalCache();
  schedule();
  notify();
});
setMaskOnReady(() => {
  clearGeoEvalCache();
  schedule();
  notify();
});
// Texture Maker "Bake from Mesh": '' = the object open in the Studio, else a library asset
const strHash = (t: string) => {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
};
setMeshBakeResolver((id, onReady) => {
  if (!id) {
    // the Studio object also depends on the atlas piece toggles and the live material textures
    const pieces = JSON.stringify(curAtlas()?.pieces?.map((p: any) => [p.on, p.weight, p.sel]) ?? []);
    const texs = Object.values(mats as Record<string, any>)
      .map((m) => (m?.map ? m.map.uuid + ':' + m.map.version : '-'))
      .join(',');
    return {
      key: 'studio:' + strHash(JSON.stringify(P) + pieces + texs),
      build: (lod) => buildObject(Math.min(lod, Math.max(0, P.lodCount - 1))),
      dispose: (o) => disposeObj(o),
    };
  }
  const a = lib.assets.get(id);
  if (!a) return null;
  const ready = runtimes.has(id);
  if (!ready) void ensureRuntime(a).then(() => onReady?.());
  return { key: `asset:${id}:${a.updated}`, build: (lod) => (ready ? buildAssetObject(a, lod) : null), dispose: (o) => disposeObj(o) };
});

/* ---- Geometry Nodes resolvers (keeps src/engine/geo decoupled from forgeEngine) ---- */
const geoTexCache = new Map<string, { stamp: number; resolved: GeoResolvedTexture }>();

function withTempForgeParams<T>(patch: Partial<ForgeParams>, fn: () => T): T {
  const sp = { ...P };
  const wasRockDraft = rockDraft;
  const wasRockPreview = rockPreview;
  const wasSwap = swapLock;
  swapLock = true;
  try {
    Object.assign(P, patch);
    rockDraft = P.mode === 'rock' && realRock();
    rockPreview = rockDraft;
    syncMaterials();
    return fn();
  } finally {
    Object.assign(P, sp);
    rockDraft = wasRockDraft;
    rockPreview = wasRockPreview;
    swapLock = wasSwap;
    syncMaterials();
  }
}

/** Settings a node inherits from the classic asset it was converted from, until its preset is changed. */
const classicPatch = (opts: { preset?: string; classic?: GeoClassicBase }): Partial<ForgeParams> =>
  opts.classic && opts.classic.preset === (opts.preset || '') ? opts.classic.params : {};

setGeoResolvers({
  buildTree(opts) {
    const presetPatch = (opts.preset && PRESETS[opts.preset]) || {};
    const patch: Partial<ForgeParams> = {
      mode: 'tree',
      style: opts.style || 'lowpoly',
      ...TREE_DEFAULTS,
      ...KIT_DEFAULTS,
      ...presetPatch,
      ...opts.kitParams,
      seed: opts.seed ?? 1,
    };
    if (opts.trunkLen !== undefined) patch.tTrunkLen = opts.trunkLen;
    if (opts.trunkRad !== undefined) patch.tTrunkRad = opts.trunkRad;
    if (opts.levels !== undefined) patch.tLevels = Math.max(1, Math.min(3, Math.round(opts.levels)));
    if (opts.leafSize !== undefined) patch.tLeafSize = opts.leafSize;
    if (opts.leafColor) {
      patch.tLeafColor = opts.leafColor;
      patch.tLeafColor2 = opts.leafColor;
    }
    if (opts.age !== undefined) patch.tAge = opts.age;

    return withTempForgeParams(patch, () => {
      const lod = Math.max(0, Math.min(2, opts.lod ?? 0));
      const rng = new RNG(P.seed);
      const t = genTree(rng);
      const pieces = pieceList(null);
      let meshes: (THREE.Mesh | null)[];
      if (solidStyle() || activeKit()) {
        meshes = buildTreeSolid(t, lod);
        meshes.push(...treeExtras(t, meshes, lod));
      } else {
        if (P.tKind !== 'palm') shellBias(t.cards, t.center, t.radii);
        meshes = [
          buildWood(t, t.branches, lod),
          ...buildDenseCards(t.cards, t.center, t.radii, lod, pieces, P.tLeafSize),
        ];
        meshes.push(...treeExtras(t, meshes, lod));
      }
      const fullGrp = new THREE.Group();
      const barkGrp = new THREE.Group();
      const leafGrp = new THREE.Group();
      for (const m of meshes) {
        if (!m) continue;
        applyNormals(m);
        const clone = m.clone();
        fullGrp.add(clone);
        if (m.name === 'Bark' || m.name === 'Trunk' || m.name === KIT_TRUNK) barkGrp.add(m.clone());
        else leafGrp.add(m.clone());
      }
      const full = threeObjectToGeoSet(fullGrp);
      const bark = threeObjectToGeoSet(barkGrp);
      const leaves = threeObjectToGeoSet(leafGrp);
      // Dispose temporary generated geometries (materials were cloned inside threeObjectToGeoSet)
      for (const m of meshes) {
        if (m) m.geometry.dispose();
      }
      const splines = t.branches.map((br) => {
        const pts = new Float32Array(br.pts.length * 3);
        const radii = new Float32Array(br.pts.length);
        const tilts = new Float32Array(br.pts.length);
        for (let i = 0; i < br.pts.length; i++) {
          pts[i * 3] = br.pts[i].x;
          pts[i * 3 + 1] = br.pts[i].y;
          pts[i * 3 + 2] = br.pts[i].z;
          radii[i] = Math.max(0.005, br.rad[i] ?? 0.04);
        }
        return { points: pts, radii, tilts, closed: false };
      });
      const skeleton: GeoSet = {
        ...emptyGeoSet(),
        curves: splines.length > 0 ? { splines, attributes: {} } : null,
      };
      full.skeleton = t.branches;
      return { full, bark, leaves, skeleton, branches: t.branches };
    });
  },

  buildTreeSkeleton(opts) {
    const presetName = opts.preset || 'Oak';
    const presetPatch = (opts.preset && PRESETS[opts.preset]) || {};
    const style = opts.style || 'lowpoly';
    const seed = opts.seed ?? 1;
    const patch: Partial<ForgeParams> = {
      mode: 'tree',
      style,
      ...TREE_DEFAULTS,
      ...KIT_DEFAULTS,
      ...presetPatch,
      ...classicPatch(opts),
      ...opts.kitParams,
      seed,
    };
    if (opts.trunkLen !== undefined) patch.tTrunkLen = opts.trunkLen;
    if (opts.trunkRad !== undefined) patch.tTrunkRad = opts.trunkRad;
    if (opts.levels !== undefined) patch.tLevels = Math.max(1, Math.min(3, Math.round(opts.levels)));
    if (opts.age !== undefined) patch.tAge = opts.age;
    if (opts.shape !== undefined) patch.tShape = opts.shape;
    if (opts.phyllo !== undefined) patch.tPhyllo = opts.phyllo;
    if (opts.gnarl !== undefined) patch.tGnarl = opts.gnarl;
    if (opts.trunkGnarl !== undefined) patch.tTrunkGnarl = opts.trunkGnarl;
    if (opts.angle !== undefined) patch.tAngle = opts.angle;
    if (opts.upPull !== undefined) patch.tUpPull = opts.upPull;
    if (opts.taper !== undefined) patch.tTaper = opts.taper;
    if (opts.flare !== undefined) patch.tFlare = opts.flare;
    if (opts.branchCount !== undefined) patch.tC1 = Math.max(1, Math.round(opts.branchCount));
    if (opts.lenRatio !== undefined) patch.tLenRatio = opts.lenRatio;
    if (opts.droop !== undefined) patch.tTwigDroop = opts.droop;
    if (opts.trunks !== undefined) patch.tTrunks = Math.max(1, Math.round(opts.trunks));
    if (opts.roots !== undefined) patch.tRoots = Math.max(0, Math.round(opts.roots));
    if (opts.sketch && opts.sketch.length > 0) {
      patch.tSketch = opts.sketch;
      patch.tSketchDepth = opts.sketchDepth ?? 0.5;
    }

    return withTempForgeParams(patch, () => {
      const rng = new RNG(P.seed);
      const t = genTree(rng);
      const splines = t.branches.map((br) => {
        const pts = new Float32Array(br.pts.length * 3);
        const radii = new Float32Array(br.pts.length);
        const tilts = new Float32Array(br.pts.length);
        for (let i = 0; i < br.pts.length; i++) {
          pts[i * 3] = br.pts[i].x;
          pts[i * 3 + 1] = br.pts[i].y;
          pts[i * 3 + 2] = br.pts[i].z;
          radii[i] = Math.max(0.005, br.rad[i] ?? 0.04);
        }
        return { points: pts, radii, tilts, closed: false };
      });
      const curves: GeoSet = {
        ...emptyGeoSet(),
        curves: splines.length > 0 ? { splines, attributes: {} } : null,
      };
      const skeleton: GeoSkeletonValue = {
        __skeleton: true,
        treeData: t,
        curves,
        style,
        preset: presetName,
        seed,
        patch: { ...patch },
      };
      return { skeleton, curves };
    });
  },

  buildTreeBark(skeleton, opts) {
    const t = skeleton.treeData;
    if (!t) return emptyGeoSet();
    // The trunk follows the canopy it carries: a low poly or stylized one hides the twigs and has few sides
    const hint = skeleton.canopy;
    const patch: Partial<ForgeParams> = {
      ...(skeleton.patch || {}),
      mode: 'tree',
      style: hint?.style || 'cards',
    };
    if (hint?.canopy) patch.tCanopy = hint.canopy as ForgeParams['tCanopy'];
    if (hint?.leafCount !== undefined) patch.tLeaves = Math.max(0, Math.round(hint.leafCount));
    if (hint?.season) patch.tSeason = hint.season as ForgeParams['tSeason'];
    const plain = patch.style !== 'cards' && !patch.tSolidTex;
    if (opts.barkStyle) patch.tBarkStyle = opts.barkStyle as ForgeParams['tBarkStyle'];
    if (opts.barkTint) {
      patch.tBarkTint = opts.barkTint;
      // White is "no tint" on the bark texture, so it does not whiten a plain-coloured trunk either
      if (plain && !/^#f{3}(f{3})?$/i.test(opts.barkTint)) patch.tTrunkColor = opts.barkTint;
    }
    if (opts.radial !== undefined) {
      const radial = Math.max(3, Math.round(opts.radial));
      if (!plain) patch.tRadial = radial;
      else if (patch.style === 'lowpoly') patch.tRadialLow = radial;
      else patch.tRadialSty = radial;
    }
    if (opts.segs !== undefined) patch.tSegs = Math.max(3, Math.round(opts.segs));
    if (opts.barkU !== undefined) patch.tBarkU = opts.barkU;
    if (opts.barkV !== undefined) patch.tBarkV = opts.barkV;
    if (opts.flutes !== undefined) patch.tFlutes = Math.max(0, Math.round(opts.flutes));
    if (opts.fluteDepth !== undefined) patch.tFluteDepth = opts.fluteDepth;
    if (opts.buttress !== undefined) patch.tButtress = Math.max(0, Math.round(opts.buttress));
    if (opts.twist !== undefined) patch.tTwist = opts.twist;

    return withTempForgeParams(patch, () => {
      const lod = Math.max(0, Math.min(2, opts.lod ?? 0));
      const barkMeshes = solidStyle() || activeKit() ? buildTrunkSolid(t, lod) : [buildWood(t, t.branches, lod)];
      const grp = new THREE.Group();
      for (const mesh of barkMeshes) {
        applyNormals(mesh);
        grp.add(mesh);
      }
      const set = threeObjectToGeoSet(grp);
      for (const mesh of barkMeshes) mesh.geometry.dispose();
      return opts.material ? setMaterialGeoSet(set, opts.material) : set;
    });
  },

  buildTreeCanopy(skeleton, opts) {
    const t = skeleton.treeData;
    if (!t) return emptyGeoSet();
    const style = opts.style || skeleton.style || 'lowpoly';
    const patch: Partial<ForgeParams> = {
      ...(skeleton.patch || {}),
      mode: 'tree',
      style,
    };
    if (opts.leafSize !== undefined) patch.tLeafSize = opts.leafSize;
    if (opts.leafColor) {
      patch.tLeafColor = opts.leafColor;
      if (!opts.leafColor2) patch.tLeafColor2 = opts.leafColor;
    }
    if (opts.leafColor2) patch.tLeafColor2 = opts.leafColor2;
    if (opts.canopy !== undefined) patch.tCanopy = opts.canopy;
    if (opts.blobs !== undefined) patch.tBlobs = Math.max(1, Math.round(opts.blobs));
    if (opts.blobSize !== undefined) patch.tBlobSize = opts.blobSize;
    if (opts.blobLump !== undefined) patch.tBlobLump = opts.blobLump;
    if (opts.leafDensity !== undefined) patch.tLeafDensity = opts.leafDensity;
    if (opts.leafCount !== undefined) patch.tLeaves = Math.max(0, Math.round(opts.leafCount));
    if (opts.leafVar !== undefined) patch.tLeafVar = opts.leafVar;
    if (opts.leafAngle !== undefined) patch.tLeafAngle = opts.leafAngle;
    if (opts.snow !== undefined) patch.tSnow = opts.snow;
    if (opts.fruit !== undefined) patch.tFruit = opts.fruit;
    if (opts.fruitKind !== undefined) patch.tFruitKind = opts.fruitKind;
    if (opts.fruitColor !== undefined) patch.tFruitColor = opts.fruitColor;
    if (opts.season !== undefined) patch.tSeason = opts.season;

    return withTempForgeParams(patch, () => {
      const lod = Math.max(0, Math.min(2, opts.lod ?? 0));
      const pieces = pieceList(null);
      let meshes: (THREE.Mesh | null)[];
      if (solidStyle() || activeKit()) {
        // The trunk is only needed for the snow lying on it: Tree Bark outputs the trunk itself
        const all = buildTreeSolid(t, lod);
        all.push(...treeExtras(t, all, lod));
        meshes = all.filter((m, i) => {
          if (i && m.name !== KIT_TRUNK) return true;
          m.geometry.dispose();
          return false;
        });
      } else {
        if (P.tKind !== 'palm') shellBias(t.cards, t.center, t.radii);
        meshes = [
          ...buildDenseCards(t.cards, t.center, t.radii, lod, pieces, P.tLeafSize),
        ];
        meshes.push(...treeExtras(t, meshes, lod));
        if (P.tSnow > 0) {
          const bark = buildWood(t, t.branches, lod);
          if (bark) {
            meshes.push(snowOn(bark, 'shell'));
            bark.geometry.dispose();
          }
        }
      }
      const grp = new THREE.Group();
      for (const m of meshes) {
        if (!m) continue;
        applyNormals(m);
        grp.add(m);
      }
      const set = threeObjectToGeoSet(grp);
      for (const m of meshes) {
        if (m) m.geometry.dispose();
      }
      const finalSet = opts.material ? setMaterialGeoSet(set, opts.material) : set;
      finalSet.skeleton = t.branches;
      return finalSet;
    });
  },

  buildRock(opts) {
    const presetPatch = (opts.preset && ROCK_PRESETS[opts.preset]) || {};
    const patch: Partial<ForgeParams> = {
      mode: 'rock',
      style: opts.style || 'lowpoly',
      ...ROCK_DEFAULTS,
      ...KIT_DEFAULTS,
      ...presetPatch,
      ...opts.kitParams,
      seed: opts.seed ?? 1,
    };
    if (opts.size !== undefined) patch.rSize = opts.size;
    if (opts.moss !== undefined) patch.rMoss = opts.moss;
    if (opts.color) patch.rColor = opts.color;
    return withTempForgeParams(patch, () => {
      const m = buildRocks(Math.max(0, Math.min(2, opts.lod ?? 0)));
      applyNormals(m);
      const grp = new THREE.Group();
      grp.add(m);
      const set = threeObjectToGeoSet(grp);
      m.geometry.dispose();
      return set;
    });
  },

  buildRockShape(opts) {
    const presetPatch = (opts.preset && ROCK_PRESETS[opts.preset]) || {};
    const patch: Partial<ForgeParams> = {
      mode: 'rock',
      style: opts.style || 'lowpoly',
      ...ROCK_DEFAULTS,
      ...KIT_DEFAULTS,
      ...presetPatch,
      ...classicPatch(opts),
      ...opts.kitParams,
      seed: opts.seed ?? 1,
    };
    if (opts.size !== undefined) patch.rSize = opts.size;
    if (opts.color) patch.rColor = opts.color;
    if (opts.kind !== undefined) patch.rKind = opts.kind;
    if (opts.scaleX !== undefined) patch.rSX = opts.scaleX;
    if (opts.scaleY !== undefined) patch.rSY = opts.scaleY;
    if (opts.scaleZ !== undefined) patch.rSZ = opts.scaleZ;
    if (opts.planes !== undefined) patch.rPlanes = Math.max(4, Math.round(opts.planes));
    if (opts.depth !== undefined) patch.rDepth = opts.depth;
    if (opts.chips !== undefined) patch.rChips = Math.max(0, Math.round(opts.chips));
    if (opts.bevel !== undefined) patch.rBevel = opts.bevel;
    if (opts.cracks !== undefined) patch.rCracks = opts.cracks;
    if (opts.strata !== undefined) patch.rStrata = opts.strata;
    if (opts.warp !== undefined) patch.rWarp = opts.warp;
    if (opts.count !== undefined) patch.rCount = Math.max(1, Math.round(opts.count));
    if (opts.pileR !== undefined) patch.rPileR = opts.pileR;
    // River rocks lay their moss as part of the shape; other rocks get theirs from Rock Surface
    const river = isRiverForm(patch.rKind ?? 'faceted');
    if (!river) patch.rMoss = 0;
    else if (opts.riverMoss !== undefined) patch.rMoss = opts.riverMoss;
    return withTempForgeParams(patch, () => {
      const m = buildRocks(Math.max(0, Math.min(2, opts.lod ?? 0)));
      // Rock Surface must not paint over moss and colours that are already final
      if (river) m.name = 'RiverRock';
      applyNormals(m);
      const grp = new THREE.Group();
      grp.add(m);
      const set = threeObjectToGeoSet(grp);
      m.geometry.dispose();
      return set;
    });
  },

  buildRockSurface(geo, opts) {
    let out = cloneGeoSet(geo);
    if (opts.material) {
      out = setMaterialGeoSet(out, opts.material);
      // River rocks coloured by a kit keep its atlas: a wired material would leave nothing of the kit
      out.meshes.forEach((m, i) => {
        if (m.partName === 'RiverRock' && geo.meshes[i]?.material.threeMaterial?.name === KIT_MAT) m.material = geo.meshes[i].material;
      });
    }
    if (opts.roughness !== undefined) {
      for (const m of out.meshes) {
        if (!m.material.threeMaterial) {
          m.material = { ...m.material, roughness: Math.max(0, Math.min(1, opts.roughness)) };
        }
      }
    }
    const moss = Math.max(0, Math.min(1, opts.moss ?? 0));
    const mossHeight = Math.max(0, Math.min(1, opts.mossHeight ?? 0.45));
    const mossCol = new THREE.Color(opts.mossColor || '#5c7c32');
    const topAmt = Math.max(0, Math.min(1, opts.topAmt ?? 0));
    const topCol = opts.topColor ? new THREE.Color(opts.topColor) : null;
    const edgeWear = Math.max(0, Math.min(1, opts.edgeWear ?? 0));
    if (moss > 0.005 || (topAmt > 0.005 && topCol) || edgeWear > 0.005) {
      for (const m of out.meshes) {
        if (m.partName === 'RiverRock') continue;
        const vc = m.positions.length / 3;
        if (!m.colors || m.colors.length !== vc * 3) {
          m.colors = new Float32Array(vc * 3);
          const base = new THREE.Color(m.material.color || '#80848a');
          for (let i = 0; i < vc; i++) {
            m.colors[i * 3] = base.r;
            m.colors[i * 3 + 1] = base.g;
            m.colors[i * 3 + 2] = base.b;
          }
        }
        let maxY = -Infinity;
        let minY = Infinity;
        for (let i = 0; i < vc; i++) {
          const y = m.positions[i * 3 + 1];
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
        const span = Math.max(1e-4, maxY - minY);
        const hThresh = 1 - mossHeight;
        for (let i = 0; i < vc; i++) {
          const ny = m.normals ? m.normals[i * 3 + 1] : 0;
          const hNorm = (m.positions[i * 3 + 1] - minY) / span;
          if (topAmt > 0.005 && topCol) {
            const tw = Math.max(0, Math.min(1, (ny - 0.15) * 1.4)) * topAmt;
            m.colors[i * 3] = m.colors[i * 3] * (1 - tw) + topCol.r * tw;
            m.colors[i * 3 + 1] = m.colors[i * 3 + 1] * (1 - tw) + topCol.g * tw;
            m.colors[i * 3 + 2] = m.colors[i * 3 + 2] * (1 - tw) + topCol.b * tw;
          }
          if (edgeWear > 0.005) {
            const ew = Math.max(0, Math.min(1, (hNorm - 0.55) * 1.6)) * edgeWear * 0.35;
            m.colors[i * 3] = Math.min(1, m.colors[i * 3] + ew);
            m.colors[i * 3 + 1] = Math.min(1, m.colors[i * 3 + 1] + ew);
            m.colors[i * 3 + 2] = Math.min(1, m.colors[i * 3 + 2] + ew);
          }
          if (moss > 0.005) {
            const slopeMask = Math.max(0, Math.min(1, (ny - 0.35) / 0.45));
            const heightMask = Math.max(0, Math.min(1, (hNorm - hThresh * 0.6) / 0.35));
            const w = Math.max(0, Math.min(1, slopeMask * heightMask * moss * 1.4));
            if (w > 0) {
              m.colors[i * 3] = m.colors[i * 3] * (1 - w) + mossCol.r * w;
              m.colors[i * 3 + 1] = m.colors[i * 3 + 1] * (1 - w) + mossCol.g * w;
              m.colors[i * 3 + 2] = m.colors[i * 3 + 2] * (1 - w) + mossCol.b * w;
            }
          }
        }
        m.material = { ...m.material, vertexColors: true };
      }
    }
    const snow = Math.max(0, Math.min(1, opts.snow ?? 0));
    if (snow > 0.01 && out.meshes.length > 0) {
      withTempForgeParams({ tSnow: snow }, () => {
        const tmpGrp = geoSetToThreeGroup(out);
        const snowMeshes: THREE.Mesh[] = [];
        tmpGrp.traverse((ch: any) => {
          if (ch.isMesh) {
            const s = snowOn(ch as THREE.Mesh, 'shell', mats.snow);
            if (s) snowMeshes.push(s);
          }
        });
        if (snowMeshes.length > 0) {
          const sGrp = new THREE.Group();
          for (const sm of snowMeshes) sGrp.add(sm);
          const sSet = threeObjectToGeoSet(sGrp);
          out.meshes.push(...sSet.meshes);
          for (const sm of snowMeshes) sm.geometry.dispose();
        }
        disposeObj(tmpGrp);
      });
    }
    return out;
  },

  buildClimber(opts) {
    const kit = plantKits.get(opts.kitParams.kit);
    if (!kit) return emptyGeoSet();
    return withTempForgeParams({ mode: 'grass', ...kitDefaults('grass'), ...opts.kitParams }, () => {
      const meshes = climb(P.kitSingleLayer ? { ...kit, twoSided: false } : kit, opts, patchTarget(opts.lod));
      if (!meshes.length) return emptyGeoSet();
      finishKitPlant(kit, meshes);
      const grp = new THREE.Group();
      grp.add(...meshes);
      const result = threeObjectToGeoSet(grp);
      for (const mesh of meshes) mesh.geometry.dispose();
      return result;
    });
  },

  buildGrass(opts) {
    const presetPatch = (opts.preset && GRASS_PRESETS[opts.preset]) || {};
    const patch: Partial<ForgeParams> = {
      mode: 'grass',
      style: opts.style || 'lowpoly',
      ...GRASS_DEFAULTS,
      ...kitDefaults('grass'),
      ...presetPatch,
      ...classicPatch(opts),
      ...opts.kitParams,
      seed: opts.seed ?? 1,
    };
    if (opts.count !== undefined) patch.gCount = opts.count;
    const base = classicPatch(opts);
    if (opts.height !== undefined && opts.classic?.ref && base.gHMin !== undefined && base.gHMax !== undefined) {
      const k = opts.height / opts.classic.ref;
      patch.gHMin = base.gHMin * k;
      patch.gHMax = base.gHMax * k;
    } else if (opts.height !== undefined) {
      patch.gHMin = Math.max(0.05, opts.height * 0.65);
      patch.gHMax = Math.max(0.08, opts.height * 1.15);
    }
    if (opts.color) {
      patch.gColor = opts.color;
      if (!opts.color2) patch.gColor2 = opts.color;
    }
    if (opts.color2) patch.gColor2 = opts.color2;
    if (opts.radius !== undefined) patch.gRadius = opts.radius;
    if (opts.width !== undefined) patch.gWidth = opts.width;
    if (opts.lean !== undefined) patch.gLean = opts.lean;
    if (opts.bend !== undefined) patch.gBend = opts.bend;
    if (opts.season) patch.tSeason = opts.season;
    return withTempForgeParams(patch, () => {
      const rng = new RNG(P.seed);
      const pieces = pieceList(null);
      const meshes = buildGrassOrKit(rng, Math.max(0, Math.min(2, opts.lod ?? 0)), pieces, opts.report);
      const grp = new THREE.Group();
      for (const m of meshes) {
        if (!m) continue;
        applyNormals(m);
        grp.add(m);
      }
      const set = threeObjectToGeoSet(grp);
      for (const m of meshes) {
        if (m) m.geometry.dispose();
      }
      return opts.material ? setMaterialGeoSet(set, opts.material) : set;
    });
  },

  buildBush(opts) {
    const presetPatch = (opts.preset && BUSH_PRESETS[opts.preset]) || {};
    const patch: Partial<ForgeParams> = {
      mode: 'bush',
      style: opts.style || 'lowpoly',
      ...BUSH_DEFAULTS,
      ...kitDefaults('bush'),
      ...presetPatch,
      ...classicPatch(opts),
      ...opts.kitParams,
      seed: opts.seed ?? 1,
    };
    const base = classicPatch(opts);
    if (opts.size !== undefined && opts.classic?.ref && base.bRxz !== undefined) {
      const k = opts.size / opts.classic.ref;
      patch.bRxz = base.bRxz * k;
      patch.bRy = (base.bRy ?? 0) * k;
      patch.bLift = (base.bLift ?? 0) * k;
    } else if (opts.size !== undefined) {
      patch.bRxz = opts.size * 0.72;
      patch.bRy = opts.size * 0.56;
      patch.bLift = opts.size * 0.44;
    }
    if (opts.scale !== undefined && opts.scale > 0 && opts.scale !== 1) {
      const from = { ...P0, ...presetPatch, ...base };
      patch.bRxz = from.bRxz * opts.scale;
      patch.bRy = from.bRy * opts.scale;
      patch.bLift = from.bLift * opts.scale;
    }
    if (opts.density !== undefined) patch.bDensity = opts.density;
    if (opts.color) {
      patch.tLeafColor = opts.color;
      if (!opts.color2) patch.tLeafColor2 = opts.color;
    }
    if (opts.color2) patch.tLeafColor2 = opts.color2;
    if (opts.blobs !== undefined) patch.tBlobs = Math.max(1, Math.round(opts.blobs));
    if (opts.leafSize !== undefined) patch.bSize = opts.leafSize;
    if (opts.shell !== undefined) patch.bShell = opts.shell;
    if (opts.snow !== undefined) patch.tSnow = opts.snow;
    if (opts.fruit !== undefined) patch.tFruit = opts.fruit;
    if (opts.season) patch.tSeason = opts.season;
    return withTempForgeParams(patch, () => {
      const rng = new RNG(P.seed);
      const lod = Math.max(0, Math.min(2, opts.lod ?? 0));
      const b = genBush(rng);
      const kit = activeKit();
      const meshes = kit
        ? buildBushKit(kit, lod, opts.report)
        : solidStyle()
          ? buildBushSolid(b, lod)
          : buildDenseCards(b.cards, b.center, b.radii, lod, pieceList(null), P.bSize);
      if (P.tSnow > 0 || P.tFruit > 0) meshes.push(...bushExtras(b, meshes, lod));
      const grp = new THREE.Group();
      for (const m of meshes) {
        if (!m) continue;
        applyNormals(m);
        grp.add(m);
      }
      const set = threeObjectToGeoSet(grp);
      for (const m of meshes) {
        if (m) m.geometry.dispose();
      }
      return opts.material ? setMaterialGeoSet(set, opts.material) : set;
    });
  },

  buildLibraryAsset(assetId, lod, visitedIds, overrides) {
    const a = lib.assets.get(assetId);
    if (!a) return null;
    if (a.mode === 'nodes' && a.params?.geoGraph) {
      const res = evaluateGeoGraph(a.params.geoGraph, {
        seed: Number(overrides?.seed ?? a.params.seed ?? 1),
        lod,
        exposedInputs: { ...(a.params.geoInputs || {}), ...(overrides?.inputs || {}) },
        activeAssetId: a.id,
        visitedAssets: visitedIds,
      });
      return res.output;
    }
    if (!runtimes.has(assetId)) {
      void ensureRuntime(a).then(() => {
        clearGeoEvalCache();
        schedule();
        notify();
      });
      return null;
    }
    const obj = buildAssetObject(a, lod);
    if (!obj) return null;
    const set = threeObjectToGeoSet(obj);
    if (a.mode === 'tree') set.skeleton = skeletonOf.get(obj);
    disposeObj(obj);
    return set;
  },

  resolveTexture(textureId) {
    const rec = lib.textures.get(textureId);
    if (!rec) return null;
    const prev = geoTexCache.get(textureId);
    if (prev && prev.stamp === rec.updated) return prev.resolved;
    try {
      const res = evaluateTextureGraph(rec.nodes, rec.edges, 256, { thumbs: false });
      const getPx = (cv: HTMLCanvasElement) => {
        const ctx = cv.getContext('2d');
        if (!ctx) return new Uint8ClampedArray(256 * 256 * 4);
        return ctx.getImageData(0, 0, cv.width, cv.height).data;
      };
      const albedo = getPx(res.channels.albedo);
      const heightData = getPx(res.channels.height);
      const makeMap = (cv: HTMLCanvasElement, srgb: boolean) => {
        const tex = new THREE.CanvasTexture(cv);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        return tex;
      };
      const threeMat = new THREE.MeshStandardMaterial({
        name: rec.name,
        map: makeMap(res.channels.albedo, true),
        normalMap: makeMap(res.channels.normal, false),
        roughnessMap: makeMap(res.channels.roughness, false),
        aoMap: makeMap(res.channels.ao, false),
        roughness: 1,
        metalness: 0,
      });
      threeMat.userData = { own: true };
      const resolved: GeoResolvedTexture = {
        material: geoDefaultMaterial(rec.name, '#ffffff', {
          id: `tex_${rec.id}_${rec.updated}`,
          threeMaterial: threeMat,
          textureId: rec.id,
          roughness: 1,
          metalness: 0,
        }),
        width: res.channels.albedo.width,
        height: res.channels.albedo.height,
        albedo,
        heightData,
        stamp: rec.updated,
      };
      geoTexCache.set(textureId, { stamp: rec.updated, resolved });
      return resolved;
    } catch {
      return null;
    }
  },

  getAssetStamp(assetId) {
    const a = lib.assets.get(assetId);
    return a ? `${a.id}:${a.updated}:${runtimes.has(assetId) ? 1 : 0}` : '';
  },

  getTextureStamp(textureId) {
    const t = lib.textures.get(textureId);
    return t ? `${t.id}:${t.updated}` : '';
  },
});

export const runtimes = new Map<string, RuntimeResources>();
const rtPromises = new Map<string, Promise<RuntimeResources>>();
let loadTok = 0;
let saveTimer: any = 0;
let saveState: SaveState = 'none';
export const getSaveState = (): SaveState => saveState;

export const IDB = {
  db: null as IDBDatabase | null,
  open(): Promise<boolean> {
    return new Promise((res) => {
      try {
        const r = indexedDB.open('foliage-forge', 4);
        r.onupgradeneeded = () => {
          const d = r.result;
          if (!d.objectStoreNames.contains('assets')) d.createObjectStore('assets', { keyPath: 'id' });
          if (!d.objectStoreNames.contains('groups')) d.createObjectStore('groups', { keyPath: 'id' });
          if (!d.objectStoreNames.contains('projects')) d.createObjectStore('projects', { keyPath: 'id' });
          if (!d.objectStoreNames.contains('textures')) d.createObjectStore('textures', { keyPath: 'id' });
          if (!d.objectStoreNames.contains('kits')) d.createObjectStore('kits', { keyPath: 'id' });
        };
        r.onsuccess = () => {
          this.db = r.result;
          // Let a newer build in another tab upgrade the library
          this.db.onversionchange = () => {
            this.db?.close();
            note('jForge was updated in another tab. Reload this one to keep saving.');
          };
          res(true);
        };
        r.onerror = () => res(false);
        // An older jForge tab holds the library open: wait for it, do not start with an empty library
        r.onblocked = () => note('Close other jForge tabs to finish updating your library.');
      } catch {
        res(false);
      }
    });
  },
  tx(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<any> {
    return new Promise((res) => {
      if (!this.db) return res(null);
      try {
        const t = this.db.transaction(store, mode);
        const rq = fn(t.objectStore(store));
        t.oncomplete = () => res(rq && rq.result !== undefined ? rq.result : true);
        t.onerror = t.onabort = () => res(null);
      } catch (e) {
        console.warn('IndexedDB', e);
        res(null);
      }
    });
  },
  all(store: string): Promise<any[]> {
    return this.tx(store, 'readonly', (s) => s.getAll()).then((r) => (Array.isArray(r) ? r : []));
  },
  put(store: string, o: any) {
    return this.tx(store, 'readwrite', (s) => s.put(o));
  },
  del(store: string, id: string) {
    return this.tx(store, 'readwrite', (s) => s.delete(id));
  },
};

const persist = (store: string, rec: any) => {
  lib.pending = lib.pending.then(() => IDB.put(store, rec));
  return lib.pending;
};
const unpersist = (store: string, id: string) => {
  lib.pending = lib.pending.then(() => IDB.del(store, id));
  return lib.pending;
};

/* ------------------------------------------------------------ plant kits */

/** Last used kit, remembered apart for plants and for rocks so one never takes over the other. */
const KIT_KEY = 'ff-kit';
const ROCK_KIT_KEY = 'ff-kit-rock';

/** How a kit applies to the current asset, or null when it does not. */
const kitNeed = () => kitUseOf(P);

/** Whether a kit has a piece for this use. */
const fits = (kit: PlantKit, use: KitUse) => use.roles.some((role) => piecesOf(kit, role).length);

/** The kit the current plant or river rock is made with, when the library has it and it has the pieces. */
function activeKit(): PlantKit | null {
  const need = P.kit ? kitNeed() : null;
  if (!need) return null;
  const kit = plantKits.get(P.kit);
  return kit && fits(kit, need) ? kit : null;
}

/** What the current asset is built as from its kit (null: not from a kit). */
function kitShape(): KitShape | null {
  const kit = activeKit();
  if (!kit) return null;
  const shape = kitNeed()!.shape;
  // A conifer whose kit has only clumps is dressed like any tree
  return shape === 'conifer' && !piecesOf(kit, 'conifer').length ? 'tree' : shape;
}

/** Patches that only a kit can make say so even before one is chosen. */
const needsKit = (use: KitUse) =>
  ['fern', 'reed', 'pads', 'mushroom', 'vines', 'climber'].includes(use.shape) ? `This patch is made from a kit with a ${use.piece} piece; without one ${use.instead}.` : '';

/** Missing kit, missing roles, or omitted pieces for the current asset. */
export function kitNotice(includeBudget = true): string {
  if (P.mode === 'nodes') return (P.geoGraph?.nodes || []).map((n: any) => nodeKitNotice(n.data)).find(Boolean) || '';
  const need = kitNeed();
  if (!need) return '';
  if (!P.kit) return needsKit(need);
  const kit = plantKits.get(P.kit);
  if (!kit) return `This asset uses a kit that is not in the library, so ${need.instead}. Load the same GLB again to bring it back.`;
  if (!activeKit()) return `"${kit.name}" has no ${need.piece} piece, so ${need.instead}. Piece roles are set under the kit's Pieces.`;
  const skin = P.mode === 'rock' ? rockSkin(kit) : null;
  if (skin && !skin.paint.moss && P.rMoss > 0 && P.rMossPatches > 0) return `"${kit.name}" has no moss (piece or green faces), so no moss is laid. Set Moss / lichen to 0 to silence this.`;
  return (includeBudget && current && plantBudgetNotes.get(current)) || '';
}

/** Why a graph node is built without the kit it asks for ('' when nothing is wrong). */
export function nodeKitNotice(data: GeoGraphNode['data']): string {
  const use = nodeKitUse(data);
  if (!use) return '';
  const id = String(nodeSetting(data, 'kit') || '');
  if (!id) return needsKit(use);
  const kit = plantKits.get(id);
  if (!kit) return 'This graph uses a kit that is not in the library, so it is built without it. Load the same GLB again to bring it back.';
  if (!fits(kit, use)) return `"${kit.name}" has no ${use.piece} piece, so ${use.instead}. Piece roles are set under the kit's Pieces.`;
  return '';
}

/** Kits that have the pieces for a use. */
export const kitsFor = (use: KitUse) => kitList().filter((k) => fits(k, use));
export const kitHas = (kit: PlantKit, role: KitRole) => piecesOf(kit, role).length > 0;

/** What a kit can make: one new asset per entry whose piece role the kit has. */
export const KIT_MAKES = [
  { id: 'tree', label: 'Tree', mode: 'tree', preset: 'Apricot', role: 'clump' },
  { id: 'bush', label: 'Bush', mode: 'bush', preset: 'Shrub', role: 'clump' },
  { id: 'hedge', label: 'Hedge', mode: 'bush', preset: 'Boxwood hedge', role: 'clump' },
  { id: 'palm', label: 'Palm', mode: 'tree', preset: 'Palm', role: 'frond' },
  { id: 'conifer', label: 'Conifer', mode: 'tree', preset: 'Spruce / Fir', role: 'conifer' },
  { id: 'grass', label: 'Grass patch', mode: 'grass', preset: 'Orchard grass', role: 'grass' },
  { id: 'fern', label: 'Fern patch', mode: 'grass', preset: 'Fern patch', role: 'fern' },
  { id: 'reed', label: 'Reed bed', mode: 'grass', preset: 'Reed bed', role: 'reed' },
  { id: 'pads', label: 'Lily pads', mode: 'grass', preset: 'Lily pads', role: 'pad' },
  { id: 'mushroom', label: 'Mushrooms', mode: 'grass', preset: 'Mushroom group', role: 'mushroom' },
  { id: 'vines', label: 'Hanging vines', mode: 'grass', preset: 'Hanging vines', role: 'vine' },
  { id: 'climber', label: 'Climbing plants', mode: 'grass', preset: 'Hanging vines', role: 'vine' },
  { id: 'boulder', label: 'Boulder', mode: 'rock', preset: 'River boulder', role: 'rock' },
  { id: 'stones', label: 'Stones', mode: 'rock', preset: 'River stones', role: 'rock' },
  { id: 'cluster', label: 'Rock cluster', mode: 'rock', preset: 'River rock cluster', role: 'rock' },
  { id: 'ledge', label: 'Ledge', mode: 'rock', preset: 'River ledge', role: 'rock' },
] as const;
export type KitMakeId = (typeof KIT_MAKES)[number]['id'];
export const kitMakes = (kit: PlantKit) => KIT_MAKES.filter(m => m.id === 'climber'
  ? fits(kit, nodeKitUse({nodeType:'kit_climber', params:{}})!)
  : kitHas(kit, m.role));

/** A new node-graph asset in the current project, built from a kit preset with this kit. */
export function newKitAsset(kitId: string, makeId: KitMakeId): boolean {
  const kit = plantKits.get(kitId);
  const make = KIT_MAKES.find((m) => m.id === makeId);
  if (!kit || !make || !kitMakes(kit).includes(make)) return false;
  newAsset();
  const [defaults, presets] = (
    { tree: [TREE_DEFAULTS, PRESETS], bush: [BUSH_DEFAULTS, BUSH_PRESETS], grass: [GRASS_DEFAULTS, GRASS_PRESETS], rock: [ROCK_DEFAULTS, ROCK_PRESETS] } as const
  )[make.mode];
  const params = { ...P, ...defaults, ...kitDefaults(make.mode), ...presets[make.preset], mode: make.mode, kit: kitId } as ForgeParams;
  const graph = make.id === 'climber' ? buildClimberGraph(kitId) : buildModularGraphFromAsset(make.mode, make.preset, params);
  // The kit is a setting of the main node, so it can be changed there and outlives a preset change
  for (const n of graph.nodes) {
    if (n.data.params.classic) {
      delete n.data.params.classic.params.kit;
      n.data.params.kit = kitId;
    }
  }
  rememberKit(kitId);
  P.mode = 'nodes';
  P.name = make.label;
  P.geoGraph = graph;
  P.geoInputs = {};
  uiState.geoPreset = { tree: 'Modular Tree', bush: 'Modular Bush', grass: 'Modular Grass', rock: 'Modular Rock' }[make.mode];
  geoPreviewNodeId = null;
  geoGraphRev++;
  clearGeoEvalCache();
  needFrame = true;
  // Undo starts here, not at the empty asset this replaced
  historyReset();
  onEdited();
  notify();
  schedule();
  return true;
}

/** The params a node gets when its preset changes; sizes fed by a Group Input are set there. */
export function nodePresetParams(node: GeoGraphNode, preset: string, edges: GeoGraphEdge[]): Record<string, any> {
  const change = changeNodePreset(
    node.data,
    preset,
    (id, use) => kitsFor(use).some((k) => k.id === id),
    (use) => defaultKit(use.roles)
  );
  const inputs: Record<string, any> = { ...(P.geoInputs || {}) };
  for (const [port, value] of Object.entries(change.sizes)) {
    const edge = edges.find((e) => e.target === node.id && e.targetHandle === port);
    if (!edge) change.params[port] = value;
    else if (P.geoGraph?.nodes.find((n) => n.id === edge.source)?.data.nodeType === 'group_input' && edge.sourceHandle) {
      inputs[edge.sourceHandle] = value;
    }
  }
  P.geoInputs = inputs;
  return change.params;
}

const kitWarned = new Set<string>();
function warnKit() {
  const msg = kitNotice(false);
  if (!msg || !lib.ready || kitWarned.has(P.kit + msg)) return;
  kitWarned.add(P.kit + msg);
  note(msg);
}

export const kitList = (): PlantKit[] => [...plantKits.values()].sort((a, b) => a.record.created - b.record.created);

export function rememberKit(id: string) {
  const kit = plantKits.get(id);
  if (!kit) return;
  try {
    if (kit.pieces.some((p) => !['rock', 'moss', 'none'].includes(roleOf(kit, p)))) localStorage.setItem(KIT_KEY, id);
    if (piecesOf(kit, 'rock').length) localStorage.setItem(ROCK_KIT_KEY, id);
  } catch {}
}

/** The kit a kit preset starts with: the last one used, else the only one there is. */
function defaultKit(roles: KitRole | KitRole[]): string {
  const want = Array.isArray(roles) ? roles : [roles];
  const fit = kitList().filter((k) => want.some((role) => piecesOf(k, role).length));
  let last: string | null = null;
  try {
    last = localStorage.getItem(want.includes('rock') ? ROCK_KIT_KEY : KIT_KEY);
  } catch {}
  return fit.find((k) => k.id === last)?.id ?? (fit.length === 1 ? fit[0].id : '');
}

/** Rebuilds whatever shows a kit after one was added, removed or changed. */
async function kitsChanged() {
  kitWarned.clear();
  clearGeoEvalCache();
  fitCache.clear();
  for (const k of scKits.values()) k.stamp = -1;
  if (scatterMode) for (const id of [...scatterMode.layers.keys()]) await scRebuildLayer(id);
  else if (groupMode) await composeGroup();
  else schedule(true);
  notify();
}

/** Match names the same way in the loader and in the agent API, newest first for old duplicates. */
export function kitByName(name: string) {
  return kitList().reverse().find(k => k.name.toLowerCase() === name.trim().toLowerCase());
}

/** Parse first so a malformed edit cannot replace the last usable kit. */
export async function addPlantKit(data: ArrayBuffer, fileName: string, roles?: Record<string, KitRole>): Promise<PlantKit> {
  await ready;
  const contentId = kitIdOf(data);
  const name = fileName.replace(/\.glb$/i, '').trim() || 'Kit';
  const previous = kitByName(name);
  const have = previous ?? kitList().find(k => (k.record.contentId ?? k.id) === contentId);
  if (have && (have.record.contentId ?? have.id) === contentId) {
    if (roles) for (const [piece, role] of Object.entries(roles)) setKitRole(have.id, piece, role);
    rememberKit(have.id);
    return have;
  }
  let id = previous?.id ?? contentId;
  if (!previous) {
    // Re-adding a removed, previously edited kit reconnects its assets.
    try { id = localStorage.getItem('jforge.removedKit.' + contentId) || id; } catch {}
    if (plantKits.has(id)) id = crypto.randomUUID();
  }
  const record: KitRecord = { id, contentId, name: previous?.name ?? name, data, roles: {}, created: Date.now(), v: ROLE_VERSION };
  const kit = await parseKit(record);
  const retained = new Map(previous?.pieces.map(p => [p.name, roleOf(previous, p)]));
  for (const p of kit.pieces) {
    const role = roles && Object.hasOwn(roles, p.name) ? roles[p.name] : retained.get(p.name);
    if (role && role !== p.guess) record.roles[p.name] = role;
  }
  if (previous) {
    kit.rev = previous.rev + 1;
    kit.warnings.push(`Replaced "${previous.name}" and kept the roles of matching pieces.`);
  }
  plantKits.set(id, kit);
  rememberKit(id);
  persist('kits', record);
  await kitsChanged();
  if (previous) {
    if (!groupMode && !scatterMode) rebuild(true);
    disposeKit(previous);
  }
  return kit;
}

export async function removePlantKit(id: string) {
  const kit = plantKits.get(id);
  if (!kit) return;
  if (kit.record.contentId && kit.record.contentId !== id) {
    try { localStorage.setItem('jforge.removedKit.' + kit.record.contentId, id); } catch {}
  }
  plantKits.delete(id);
  unpersist('kits', id);
  await kitsChanged();
  if (!groupMode && !scatterMode) rebuild(true);
  disposeKit(kit);
}

export function setKitRole(id: string, piece: string, role: KitRole) {
  const kit = plantKits.get(id);
  const p = kit?.pieces.find((x) => x.name === piece);
  if (!kit || !p || roleOf(kit, p) === role) return;
  const roles = { ...kit.record.roles };
  if (role === p.guess) delete roles[piece];
  else roles[piece] = role;
  kit.record.roles = roles;
  kit.rev++;
  persist('kits', kit.record);
  void kitsChanged();
}

/** Picks the kit of the current asset ('' for none). */
export function chooseKit(id: string) {
  P.kit = id;
  if (id) rememberKit(id);
  schedule();
  notify();
}

/** Loads kit files into the library only, from the Kits sections. Returns the ids that loaded. */
export async function loadKitFiles(files: File[]): Promise<string[]> {
  const ids: string[] = [];
  const lines: string[] = [];
  busy(true);
  try {
    for (const f of files) {
      try {
        if (!/\.glb$/i.test(f.name)) throw new Error('a kit is a .glb file');
        const kit = await addPlantKit(await f.arrayBuffer(), f.name);
        ids.push(kit.id);
        lines.push(
          [`Kit "${kit.name}" loaded.`, kitMakes(kit).length ? 'Pick what to make under Kits.' : 'No piece it can use yet: set roles under its Pieces.', ...kit.warnings].join(' ')
        );
      } catch (err: any) {
        lines.push(`Could not load ${f.name}: ${err?.message || err}`);
      }
    }
  } finally {
    busy(false);
  }
  if (lines.length) note(lines.join(' '));
  return ids;
}

/** Loads a kit file and dresses the current tree or grass with it. */
export async function importPlantKit(data: ArrayBuffer, fileName: string) {
  try {
    busy(true);
    const kit = await addPlantKit(data, fileName);
    if (P.mode === 'tree' || P.mode === 'grass' || (P.mode === 'rock' && isRiverForm(P.rKind))) chooseKit(kit.id);
    note([`Kit "${kit.name}": ${kit.pieces.length} pieces.`, ...kit.warnings].join(' '));
  } catch (err: any) {
    note('Could not load the kit: ' + (err?.message || err));
  } finally {
    busy(false);
  }
}

export function migrateParams(p: any) {
  if (p?.geoGraph?.kind === 'scene' && Array.isArray(p.geoGraph.nodes)) {
    p.geoGraph.nodes = p.geoGraph.nodes.map(upgradeBiomeSource);
  }
  if (p && p.impFrames !== undefined && p.impPreset === undefined) {
    const b = IMPOSTOR_PRESETS.balanced;
    p.impPreset = p.impFrames === b.frames && p.impRes === b.res ? 'balanced' : 'custom';
  }
  // Saves from before path detail and segments were split.
  if (p && p.tSegs !== undefined && p.tPathSteps === undefined) {
    // The branch walk took one step per segment; keep their exact shape.
    p.tPathSteps = p.tSegs;
    if (p.tSegPerM > 0) p.tPathLegacy = true;
    // Folded cards had cSegsW + 1 columns rounded up to odd; cSegsW now counts each side.
    const fold = p.mode === 'bush' ? p.bFold : p.tFold;
    if (fold > 0 && p.cSegsW > 1) p.cSegsW = Math.ceil(p.cSegsW / 2);
  }
  // Clump subdivision used 0 to mean auto.
  if (p && p.tBlobSub !== undefined && p.tBlobAuto === undefined) {
    p.tBlobAuto = !(p.tBlobSub > 0);
    if (!(p.tBlobSub > 0)) p.tBlobSub = 1;
  }
  if (p && p.clumpOn && p.clumpLayout === undefined) {
    p.clumpLayout = 'twig';
    p.clumpLodBest = false;
  }
  if (p && (p.rPoints !== undefined || p.rCuts !== undefined)) {
    for (const k of ['rPoints', 'rBox', 'rCuts', 'rCutDepth', 'rCutHard', 'rFlatten', 'rOct', 'rRidged', 'rFineFreq']) {
      delete p[k];
    }
    Object.assign(p, { rAmp: P0.rAmp, rFine: P0.rFine, rFreq: P0.rFreq, rSink: Math.min(p.rSink ?? P0.rSink, 0.2) });
  }
  return p;
}

const snapPiece = (p: Piece): PieceSnap => ({
  on: p.on,
  weight: p.weight,
  count: p.count,
  size: p.size,
  width: p.width,
  lean: p.lean,
  place: p.place,
});

function snapshotParams(): Partial<ForgeParams> {
  const o: Record<string, any> = {};
  for (const k in P) {
    if (VIEW_KEYS.includes(k)) continue;
    if ((k === 'geoGraph' || k === 'geoInputs') && (P as any)[k]) {
      o[k] = JSON.parse(JSON.stringify((P as any)[k]));
    } else {
      o[k] = (P as any)[k];
    }
  }
  return o;
}

let labelMap: Map<string, string> | null = null;
function controlLabel(key: string): string {
  if (!labelMap) {
    labelMap = new Map();
    for (const sec of SECTIONS) {
      let ctl: ControlDef[] = sec.controls || [];
      if (!ctl.length && sec.build) {
        try {
          ctl = sec.build();
        } catch {
          ctl = [];
        }
      }
      for (const c of ctl) if (c.key && !labelMap.has(c.key)) labelMap.set(c.key, c.label);
    }
  }
  const l = labelMap.get(key);
  if (l) return l;
  if (key === 'name') return 'Rename';
  return key.replace(/^t(?=[A-Z])/, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
}

/** Puts a history snapshot back into the editor and rebuilds. */
function restoreParams(snap: Record<string, any>) {
  // Undoing a Swap: A takes back what the editor had, so the pair stays a pair
  if (cmp && JSON.stringify(snap) === JSON.stringify(cmp.snap)) cmp.snap = cmpSnap();
  const keep = { previewLod: P.previewLod, turntable: P.turntable };
  Object.assign(P, P0, JSON.parse(JSON.stringify(snap)), keep);
  if (P.previewLod >= P.lodCount) P.previewLod = P.lodCount - 1;
  if (ed.id) {
    const a = lib.assets.get(ed.id);
    if (a) a.name = P.name;
  }
  geoPreviewNodeId = null;
  geoGraphRev++;
  rebuild(true);
  onEdited();
}

initHistory({ snap: snapshotParams as any, apply: restoreParams, labelOf: controlLabel, notify: () => notify() });

function snapshotPieces(): PiecesSnapshot {
  const L = state.atlas.leaf;
  const B = state.base.leaf;
  const G = state.atlas.grass;
  const GB = state.base.grass;
  return {
    grass: GB.pieces.map(snapPiece),
    grassClump: G === GB ? null : G.pieces.map(snapPiece),
    leafBase: B.pieces.map(snapPiece),
    leaf: L === B ? null : L.pieces.map(snapPiece),
    sel: { grass: G.sel, grassBase: GB.sel, leaf: L.sel, leafBase: B.sel },
  };
}

function applyPieceSettings(a: Atlas, arr: PieceSnap[] | null | undefined) {
  if (!arr || !a) return;
  arr.forEach((s, i) => {
    if (a.pieces[i]) Object.assign(a.pieces[i], s);
  });
}

const rtFromState = (): RuntimeResources => ({
  grass: state.atlas.grass,
  leaf: state.atlas.leaf,
  baseGrass: state.base.grass,
  baseLeaf: state.base.leaf,
  bark: state.bark,
  barkNormalTex: state.barkNormalTex,
  barkRoughnessTex: state.barkRoughnessTex,
  barkAoTex: state.barkAoTex,
  barkCustom: state.barkCustom,
  barkBuilt: state.barkBuilt,
  rockTex: state.rockTex,
  rockNormalTex: state.rockNormalTex,
  rockRoughnessTex: state.rockRoughnessTex,
  rockAoTex: state.rockAoTex,
  solidLeafTex: state.solidLeafTex,
  leafNormalTex: state.leafNormalTex,
  leafRoughnessTex: state.leafRoughnessTex,
  leafAoTex: state.leafAoTex,
  solidGrassTex: state.solidGrassTex,
  solidGrassBuilt: state.solidGrassBuilt,
  grassCustom: state.grassCustom,
  grassNormalTex: state.grassNormalTex,
  grassRoughnessTex: state.grassRoughnessTex,
  grassAoTex: state.grassAoTex,
  coreTex: state.coreTex,
  coreNormalTex: state.coreNormalTex,
  coreRoughnessTex: state.coreRoughnessTex,
  coreAoTex: state.coreAoTex,
  snowTex: state.snowTex,
  snowNormalTex: state.snowNormalTex,
  snowRoughnessTex: state.snowRoughnessTex,
  snowAoTex: state.snowAoTex,
  fruitTex: state.fruitTex,
  fruitNormalTex: state.fruitNormalTex,
  fruitRoughnessTex: state.fruitRoughnessTex,
  fruitAoTex: state.fruitAoTex,
  mossTex: state.mossTex,
  mossNormalTex: state.mossNormalTex,
  mossRoughnessTex: state.mossRoughnessTex,
  mossAoTex: state.mossAoTex,
  leafMesh: state.leafMesh,
});

function applyRT(rt: RuntimeResources) {
  state.atlas.grass = rt.grass;
  state.atlas.leaf = rt.leaf;
  state.base.grass = rt.baseGrass || rt.grass;
  state.base.leaf = rt.baseLeaf;
  state.bark = rt.bark || null;
  state.barkNormalTex = rt.barkNormalTex || null;
  state.barkRoughnessTex = rt.barkRoughnessTex || null;
  state.barkAoTex = rt.barkAoTex || null;
  state.barkCustom = !!rt.barkCustom;
  state.barkBuilt = rt.barkBuilt || null;
  state.rockTex = rt.rockTex;
  state.rockNormalTex = rt.rockNormalTex || null;
  state.rockRoughnessTex = rt.rockRoughnessTex || null;
  state.rockAoTex = rt.rockAoTex || null;
  state.solidLeafTex = rt.solidLeafTex || null;
  state.leafNormalTex = rt.leafNormalTex || null;
  state.leafRoughnessTex = rt.leafRoughnessTex || null;
  state.leafAoTex = rt.leafAoTex || null;
  state.solidGrassTex = rt.solidGrassTex || null;
  state.solidGrassBuilt = rt.solidGrassBuilt || null;
  state.grassCustom = !!rt.grassCustom;
  state.grassNormalTex = rt.grassNormalTex || null;
  state.grassRoughnessTex = rt.grassRoughnessTex || null;
  state.grassAoTex = rt.grassAoTex || null;
  state.coreTex = rt.coreTex || null;
  state.coreNormalTex = rt.coreNormalTex || null;
  state.coreRoughnessTex = rt.coreRoughnessTex || null;
  state.coreAoTex = rt.coreAoTex || null;
  state.snowTex = rt.snowTex || null;
  state.snowNormalTex = rt.snowNormalTex || null;
  state.snowRoughnessTex = rt.snowRoughnessTex || null;
  state.snowAoTex = rt.snowAoTex || null;
  state.fruitTex = rt.fruitTex || null;
  state.fruitNormalTex = rt.fruitNormalTex || null;
  state.fruitRoughnessTex = rt.fruitRoughnessTex || null;
  state.fruitAoTex = rt.fruitAoTex || null;
  state.mossTex = rt.mossTex || null;
  state.mossNormalTex = rt.mossNormalTex || null;
  state.mossRoughnessTex = rt.mossRoughnessTex || null;
  state.mossAoTex = rt.mossAoTex || null;
  state.leafMesh = rt.leafMesh || null;
}

const captureRT = (id: string | null) => {
  if (id) {
    runtimes.delete(id);
    runtimes.set(id, rtFromState());
  }
};

const RT_KEEP = 8;
function trimRuntimes() {
  if (runtimes.size <= RT_KEEP || swapLock) return;
  const keep = new Set<string | null>([ed.id]);
  if (groupMode) for (const m of groupMode.group.members) keep.add(m.assetId);
  for (const id of [...runtimes.keys()]) {
    if (runtimes.size <= RT_KEEP) break;
    if (keep.has(id)) continue;
    disposeRT(runtimes.get(id));
    runtimes.delete(id);
  }
}

const loadDataImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('Could not decode a saved image'));
    i.src = url;
  });

export function ensureRuntime(a: AssetRecord): Promise<RuntimeResources> {
  const have = runtimes.get(a.id);
  if (have) {
    runtimes.delete(a.id);
    runtimes.set(a.id, have);
    return Promise.resolve(have);
  }
  const existingPromise = rtPromises.get(a.id);
  if (existingPromise) return existingPromise;
  const p = (async () => {
    const prm = { ...P0, ...a.params } as ForgeParams;
    const im = a.images || {};
    const pc = a.pieces || ({} as PiecesSnapshot);
    const rt: any = {
      grass: null,
      leaf: null,
      baseGrass: null,
      baseLeaf: null,
      bark: null,
      barkNormalTex: null,
      barkRoughnessTex: null,
      barkAoTex: null,
      barkCustom: false,
      barkBuilt: null,
      rockTex: undefined,
      rockNormalTex: null,
      rockRoughnessTex: null,
      rockAoTex: null,
      solidLeafTex: null,
      leafNormalTex: null,
      leafRoughnessTex: null,
      leafAoTex: null,
      solidGrassTex: null,
      solidGrassBuilt: null,
      grassCustom: false,
      grassNormalTex: null,
      grassRoughnessTex: null,
      grassAoTex: null,
      coreTex: null,
      coreNormalTex: null,
      coreRoughnessTex: null,
      coreAoTex: null,
      snowTex: null,
      snowNormalTex: null,
      snowRoughnessTex: null,
      snowAoTex: null,
      fruitTex: null,
      fruitNormalTex: null,
      fruitRoughnessTex: null,
      fruitAoTex: null,
      mossTex: null,
      mossNormalTex: null,
      mossRoughnessTex: null,
      mossAoTex: null,
      leafMesh: null,
    };
    const mk = (img: HTMLImageElement, name: string) => {
      const r = splitImage(img, prm);
      return makeAtlas(name, r.W, r.H, r.data, r.pieces, img, r.hasAlpha);
    };
    if (im.grass) {
      const grassImg = await loadDataImage(im.grass);
      rt.baseGrass = mk(grassImg, 'saved image');
      const gt = finishTex(new THREE.Texture(grassImg), false, true);
      gt.wrapS = THREE.RepeatWrapping;
      gt.wrapT = THREE.ClampToEdgeWrapping;
      rt.solidGrassTex = gt;
      rt.grassCustom = true;
    } else {
      rt.baseGrass = makeGrassAtlas();
    }
    if (im.leaf) {
      const leafImg = await loadDataImage(im.leaf);
      rt.baseLeaf = mk(leafImg, 'saved image');
      rt.solidLeafTex = finishTex(new THREE.Texture(leafImg), true, true);
    } else {
      rt.baseLeaf = makeLeafAtlas(prm.tLeafSheet);
    }
    if (im.leafNormal) {
      rt.leafNormalTex = finishTex(new THREE.Texture(await loadDataImage(im.leafNormal)), true, false);
    }
    if (im.leafRoughness) {
      rt.leafRoughnessTex = finishTex(new THREE.Texture(await loadDataImage(im.leafRoughness)), true, false);
    }
    if (im.leafAo) {
      const t = finishTex(new THREE.Texture(await loadDataImage(im.leafAo)), true, false);
      t.channel = 0;
      rt.leafAoTex = t;
    }
    if (im.grassNormal) {
      const t = finishTex(new THREE.Texture(await loadDataImage(im.grassNormal)), false, false);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      rt.grassNormalTex = t;
    }
    if (im.grassRoughness) {
      const t = finishTex(new THREE.Texture(await loadDataImage(im.grassRoughness)), false, false);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      rt.grassRoughnessTex = t;
    }
    if (im.grassAo) {
      const t = finishTex(new THREE.Texture(await loadDataImage(im.grassAo)), false, false);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      t.channel = 0;
      rt.grassAoTex = t;
    }
    if (im.bark) {
      const t = new THREE.Texture(await loadDataImage(im.bark));
      finishTex(t, true);
      rt.bark = t;
      rt.barkCustom = true;
    }
    if (im.barkNormal) {
      rt.barkNormalTex = finishTex(new THREE.Texture(await loadDataImage(im.barkNormal)), true, false);
    }
    if (im.barkRoughness) {
      rt.barkRoughnessTex = finishTex(new THREE.Texture(await loadDataImage(im.barkRoughness)), true, false);
    }
    if (im.barkAo) {
      const t = finishTex(new THREE.Texture(await loadDataImage(im.barkAo)), true, false);
      t.channel = 0;
      rt.barkAoTex = t;
    }
    if (im.rock) {
      rt.rockTex = finishTex(new THREE.Texture(await loadDataImage(im.rock)), true);
    }
    if (im.rockNormal) {
      rt.rockNormalTex = finishTex(new THREE.Texture(await loadDataImage(im.rockNormal)), true, false);
    }
    if (im.rockRoughness) {
      rt.rockRoughnessTex = finishTex(new THREE.Texture(await loadDataImage(im.rockRoughness)), true, false);
    }
    if (im.rockAo) {
      const t = finishTex(new THREE.Texture(await loadDataImage(im.rockAo)), true, false);
      t.channel = 0;
      rt.rockAoTex = t;
    }
    const loadAo = async (url: string) => {
      const t = finishTex(new THREE.Texture(await loadDataImage(url)), true, false);
      t.channel = 0;
      return t;
    };
    if (im.core) rt.coreTex = finishTex(new THREE.Texture(await loadDataImage(im.core)), true);
    if (im.coreNormal) rt.coreNormalTex = finishTex(new THREE.Texture(await loadDataImage(im.coreNormal)), true, false);
    if (im.coreRoughness) rt.coreRoughnessTex = finishTex(new THREE.Texture(await loadDataImage(im.coreRoughness)), true, false);
    if (im.coreAo) rt.coreAoTex = await loadAo(im.coreAo);
    if (im.snow) rt.snowTex = finishTex(new THREE.Texture(await loadDataImage(im.snow)), true, true);
    if (im.snowNormal) rt.snowNormalTex = finishTex(new THREE.Texture(await loadDataImage(im.snowNormal)), true, false);
    if (im.snowRoughness) rt.snowRoughnessTex = finishTex(new THREE.Texture(await loadDataImage(im.snowRoughness)), true, false);
    if (im.snowAo) rt.snowAoTex = await loadAo(im.snowAo);
    if (im.fruit) rt.fruitTex = finishTex(new THREE.Texture(await loadDataImage(im.fruit)), true, true);
    if (im.fruitNormal) rt.fruitNormalTex = finishTex(new THREE.Texture(await loadDataImage(im.fruitNormal)), true, false);
    if (im.fruitRoughness) rt.fruitRoughnessTex = finishTex(new THREE.Texture(await loadDataImage(im.fruitRoughness)), true, false);
    if (im.fruitAo) rt.fruitAoTex = await loadAo(im.fruitAo);
    if (im.moss) rt.mossTex = finishTex(new THREE.Texture(await loadDataImage(im.moss)), true, true);
    if (im.mossNormal) rt.mossNormalTex = finishTex(new THREE.Texture(await loadDataImage(im.mossNormal)), true, false);
    if (im.mossRoughness) rt.mossRoughnessTex = finishTex(new THREE.Texture(await loadDataImage(im.mossRoughness)), true, false);
    if (im.mossAo) rt.mossAoTex = await loadAo(im.mossAo);
    if (im.leafMesh) {
      try {
        rt.leafMesh = await parseLeafGLB(await dataURLToBuffer(im.leafMesh), im.leafMesh);
      } catch (err) {
        console.warn('Could not load the saved leaf mesh', err);
      }
    }
    applyPieceSettings(rt.baseGrass, pc.grass);
    applyPieceSettings(rt.baseLeaf, pc.leafBase);
    rt.grass = rt.baseGrass;
    rt.leaf = rt.baseLeaf;
    if (prm.clumpOn && prm.mode !== 'rock') {
      const sp = { ...P };
      Object.assign(P, prm);
      try {
        if (prm.mode === 'grass') {
          rt.grass = makeClumpAtlas(rt.baseGrass);
          applyPieceSettings(rt.grass, pc.grassClump);
        } else {
          rt.leaf = makeClumpAtlas(rt.baseLeaf);
          applyPieceSettings(rt.leaf, pc.leaf);
        }
      } finally {
        Object.assign(P, sp);
      }
    }
    if (pc.sel) {
      const sl = (at: Atlas, v: number | undefined) => {
        if (v != null) at.sel = clamp(v | 0, 0, at.pieces.length - 1);
      };
      sl(rt.baseGrass, pc.sel.grassBase ?? (rt.grass === rt.baseGrass ? pc.sel.grass : 0));
      sl(rt.baseLeaf, pc.sel.leafBase);
      if (rt.grass !== rt.baseGrass) sl(rt.grass, pc.sel.grass);
      if (rt.leaf !== rt.baseLeaf) sl(rt.leaf, pc.sel.leaf);
      else if (pc.sel.leafBase == null) sl(rt.leaf, pc.sel.leaf);
    }
    runtimes.set(a.id, rt);
    return rt as RuntimeResources;
  })().finally(() => rtPromises.delete(a.id));
  rtPromises.set(a.id, p);
  return p;
}

function disposeRT(rt: RuntimeResources | undefined) {
  if (!rt) return;
  const seen = new Set<THREE.Texture>();
  for (const t of [
    rt.grass?.tex,
    rt.leaf?.tex,
    rt.baseGrass?.tex,
    rt.baseLeaf?.tex,
    rt.bark,
    rt.barkNormalTex,
    rt.barkRoughnessTex,
    rt.barkAoTex,
    rt.rockTex,
    rt.rockNormalTex,
    rt.rockRoughnessTex,
    rt.rockAoTex,
    rt.solidLeafTex,
    rt.leafNormalTex,
    rt.leafRoughnessTex,
    rt.leafAoTex,
    rt.solidGrassTex,
    rt.grassNormalTex,
    rt.grassRoughnessTex,
    rt.grassAoTex,
    rt.coreTex,
    rt.coreNormalTex,
    rt.coreRoughnessTex,
    rt.coreAoTex,
    rt.snowTex,
    rt.snowNormalTex,
    rt.snowRoughnessTex,
    rt.snowAoTex,
    rt.fruitTex,
    rt.fruitNormalTex,
    rt.fruitRoughnessTex,
    rt.fruitAoTex,
    rt.mossTex,
    rt.mossNormalTex,
    rt.mossRoughnessTex,
    rt.mossAoTex,
  ]) {
    if (t && !seen.has(t)) {
      seen.add(t);
      t.dispose();
    }
  }
  if (rt.leafMesh && rt.leafMesh !== state.leafMesh) disposeLeafMesh(rt.leafMesh);
}

function dropRuntime(id: string) {
  const rt = runtimes.get(id);
  runtimes.delete(id);
  if (id !== ed.id) disposeRT(rt);
}

export function buildAssetObject(asset: AssetRecord, lod: number) {
  const rt = runtimes.get(asset.id);
  if (!rt) return null;
  const sp = { ...P };
  const ss = rtFromState();
  let obj: THREE.Group;
  try {
    Object.assign(P, P0, asset.params);
    P.previewLod = sp.previewLod;
    P.turntable = sp.turntable;
    applyRT(rt);
    syncMaterials();
    obj = buildObject(Math.min(lod, Math.max(0, P.lodCount - 1)));
    const cache = new Map();
    obj.traverse((o: any) => {
      if (o.isMesh) {
        let c = cache.get(o.material);
        if (!c) {
          c = o.material.clone();
          c.userData.own = true;
          cache.set(o.material, c);
        }
        o.material = c;
      }
    });
    obj.userData.assetId = asset.id;
    Object.assign(rt, rtFromState());
  } finally {
    Object.assign(P, sp);
    applyRT(ss);
    syncMaterials();
  }
  return obj;
}

let swappedAsset: AssetRecord | null = null;
async function withAsset<T>(asset: AssetRecord, fn: () => Promise<T>): Promise<T> {
  if (asset.id === ed.id) return fn();
  const rt = await ensureRuntime(asset);
  const sp = { ...P };
  const ss = rtFromState();
  swapLock = true;
  busy(true);
  try {
    Object.assign(P, P0, asset.params);
    P.previewLod = sp.previewLod;
    P.turntable = sp.turntable;
    applyRT(rt);
    swappedAsset = asset;
    return await fn();
  } finally {
    swappedAsset = null;
    Object.assign(rt, rtFromState());
    Object.assign(P, sp);
    applyRT(ss);
    syncMaterials();
    swapLock = false;
    busy(false);
    if (deferredRebuild) {
      deferredRebuild = false;
      schedule(true);
    }
  }
}

/* ---- thumbnails */
let thumbCtx: {
  r: THREE.WebGLRenderer;
  sc: THREE.Scene;
  cam: THREE.PerspectiveCamera;
  d: THREE.DirectionalLight;
  gm: THREE.Mesh;
} | null = null;

function getThumb() {
  if (thumbCtx) return thumbCtx;
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1);
  r.setSize(256, 256);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  const sc = new THREE.Scene();
  sc.background = new THREE.Color('#1A1D21');
  sc.add(new THREE.HemisphereLight('#e6ecf3', '#3a4048', 1.25));
  const d = new THREE.DirectionalLight('#fff4e0', 2.4);
  sc.add(d, d.target);
  const cam = new THREE.PerspectiveCamera(38, 1, 0.01, 500);
  const gm = new THREE.Mesh(
    new THREE.CircleGeometry(1, 48),
    new THREE.MeshStandardMaterial({ color: '#252a31', roughness: 1 })
  );
  gm.rotation.x = -Math.PI / 2;
  sc.add(gm);
  return (thumbCtx = { r, sc, cam, d, gm });
}

function renderThumb(obj: THREE.Object3D) {
  const T = getThumb();
  const box = new THREE.Box3().setFromObject(obj);
  if (box.isEmpty()) return null;
  T.sc.add(obj);
  const c = box.getCenter(V());
  const sz = box.getSize(V());
  const rad = Math.max(0.15, sz.length() / 2);
  T.gm.position.set(c.x, 0, c.z);
  T.gm.scale.setScalar(Math.max(sz.x, sz.z) * 0.8 + 0.1);
  const dir = V(0.8, 0.38, 1.1).normalize();
  const dist = (rad / Math.sin(THREE.MathUtils.degToRad(T.cam.fov / 2))) * 1.04;
  T.cam.position.copy(c).addScaledVector(dir, dist);
  T.cam.near = dist / 100;
  T.cam.far = dist * 10;
  T.cam.lookAt(c);
  T.cam.updateProjectionMatrix();
  T.d.position.copy(c).add(V(6, 10, 4).normalize().multiplyScalar(rad * 4));
  T.d.target.position.copy(c);
  T.r.render(T.sc, T.cam);
  const url = T.r.domElement.toDataURL('image/png');
  T.sc.remove(obj);
  return url;
}

export function makeThumb() {
  const fx = [scWindU.uWind.value, scWindU.uSeason.value];
  scWindU.uWind.value = scWindU.uSeason.value = 0;
  try {
    return makeThumbInner();
  } finally {
    [scWindU.uWind.value, scWindU.uSeason.value] = fx;
  }
}
function makeThumbInner() {
  syncMaterials();
  let o: THREE.Group;
  const was = [rockDraft, rockPreview];
  rockDraft = rockPreview = isRock() && realRock();
  geoIgnorePreview++;
  try {
    o = buildObject(0);
    if (stats(o).tris > 60000 && P.lodCount > 1) {
      disposeObj(o);
      o = buildObject(1);
    }
  } finally {
    geoIgnorePreview--;
    [rockDraft, rockPreview] = was;
  }
  const url = renderThumb(o);
  disposeObj(o);
  return url;
}

let previewCtx: {
  r: THREE.WebGLRenderer;
  sc: THREE.Scene;
  cam: THREE.PerspectiveCamera;
  d: THREE.DirectionalLight;
  gm: THREE.Mesh;
} | null = null;

function getPreviewCtx(size: number) {
  if (!previewCtx) {
    const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    r.setPixelRatio(1);
    r.setSize(size, size);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    const sc = new THREE.Scene();
    sc.background = new THREE.Color('#1A1D21');
    sc.add(new THREE.HemisphereLight('#e6ecf3', '#3a4048', 1.25));
    const d = new THREE.DirectionalLight('#fff4e0', 2.4);
    sc.add(d, d.target);
    const cam = new THREE.PerspectiveCamera(38, 1, 0.01, 500);
    const gm = new THREE.Mesh(
      new THREE.CircleGeometry(1, 48),
      new THREE.MeshStandardMaterial({ color: '#252a31', roughness: 1 })
    );
    gm.rotation.x = -Math.PI / 2;
    sc.add(gm);
    previewCtx = { r, sc, cam, d, gm };
  }
  previewCtx.r.setSize(size, size);
  return previewCtx;
}

export interface PreviewOptions {
  angle?: '3/4' | 'front' | 'side' | 'top' | 'back';
  viewMode?: ViewMode;
  lod?: number;
  size?: number;
  background?: string;
}

export function renderAssetPreview(opts: PreviewOptions = {}) {
  const size = Math.max(128, Math.min(1024, Math.round(Number(opts.size) || 512)));
  const lod = Math.max(0, Math.min(Math.max(0, P.lodCount - 1), Math.round(Number(opts.lod) || 0)));
  const angle = opts.angle || '3/4';
  const viewMode: ViewMode = opts.viewMode && VIEW_MODES.includes(opts.viewMode) ? opts.viewMode : 'shaded';
  const bg = opts.background || '#1A1D21';

  const fx = [scWindU.uWind.value, scWindU.uSeason.value];
  const was = [rockDraft, rockPreview];
  scWindU.uWind.value = scWindU.uSeason.value = 0;
  rockDraft = rockPreview = isRock() && realRock();

  let o: THREE.Object3D | null = null;
  let C: ReturnType<typeof getPreviewCtx> | null = null;
  geoIgnorePreview++;
  try {
    syncMaterials(true);
    o = buildObject(lod);
    const s = stats(o);
    const box = new THREE.Box3().setFromObject(o);
    const bounds = box.isEmpty()
      ? { min: [0, 0, 0], max: [0, 0, 0], size: [0, 0, 0] }
      : {
          min: [round3(box.min.x), round3(box.min.y), round3(box.min.z)],
          max: [round3(box.max.x), round3(box.max.y), round3(box.max.z)],
          size: [round3(box.max.x - box.min.x), round3(box.max.y - box.min.y), round3(box.max.z - box.min.z)],
        };

    C = getPreviewCtx(size);
    C.sc.background = new THREE.Color(bg);
    if (viewMode !== 'shaded') applyViewMode(o, viewMode);
    C.sc.add(o);

    if (!box.isEmpty()) {
      const c = box.getCenter(V());
      const sz = box.getSize(V());
      const rad = Math.max(0.15, sz.length() / 2);
      C.gm.visible = true;
      C.gm.position.set(c.x, Math.min(0, box.min.y), c.z);
      C.gm.scale.setScalar(Math.max(sz.x, sz.z) * 0.8 + 0.1);
      const dirs: Record<NonNullable<PreviewOptions['angle']>, [number, number, number]> = {
        '3/4': [0.8, 0.38, 1.1],
        front: [0, 0.15, 1],
        back: [0, 0.15, -1],
        side: [1, 0.15, 0],
        top: [0, 1, 0.01],
      };
      const dv = dirs[angle] || dirs['3/4'];
      const dir = V(dv[0], dv[1], dv[2]).normalize();
      const dist = (rad / Math.sin(THREE.MathUtils.degToRad(C.cam.fov / 2))) * 1.08;
      C.cam.position.copy(c).addScaledVector(dir, dist);
      C.cam.near = Math.max(0.001, dist / 100);
      C.cam.far = Math.max(10, dist * 10);
      C.cam.lookAt(c);
      C.cam.updateProjectionMatrix();
      C.d.position.copy(c).add(V(6, 10, 4).normalize().multiplyScalar(rad * 4));
      C.d.target.position.copy(c);
    } else {
      C.gm.visible = false;
      C.cam.position.set(2, 1.5, 2.5);
      C.cam.lookAt(0, 0.5, 0);
      C.cam.updateProjectionMatrix();
    }

    C.r.render(C.sc, C.cam);
    const dataUrl = C.r.domElement.toDataURL('image/png');
    return {
      dataUrl,
      width: size,
      height: size,
      stats: { tris: s.tris, verts: s.verts },
      bounds,
    };
  } finally {
    geoIgnorePreview--;
    if (o) {
      if (C) C.sc.remove(o);
      if (viewMode !== 'shaded') restoreView(o);
      disposeObj(o);
    }
    [scWindU.uWind.value, scWindU.uSeason.value] = fx;
    [rockDraft, rockPreview] = was;
  }
}

function round3(n: number) {
  return Math.round(n * 1000) / 1000;
}

/* ---- save / load / duplicate / delete assets */
function setSaveState(s: SaveState) {
  saveState = s;
  notify();
}

const LAST_KEY = 'ff-last';
const rememberLast = (id: string | null) => {
  try {
    if (id) localStorage.setItem(LAST_KEY, id);
    else localStorage.removeItem(LAST_KEY);
  } catch {}
};

export function openTextureInStudio(textureId: string, session?: { updated: number; graph: GeoGraphData }): boolean {
  const rec = lib.textures.get(textureId);
  if (!rec) return false;
  flushSave();
  ed.id = null;
  ed.draft = false;
  ed.created = rec.created;
  ed.texLinks = undefined;
  P.mode = 'nodes';
  P.name = rec.name;
  P.geoGraph = session?.updated === rec.updated && session.graph.linkedTextureId === textureId
    ? structuredClone(session.graph) : textureRecordToGeoGraph(rec);
  P.geoInputs = {};
  uiState.geoPreset = rec.name;
  geoPreviewNodeId = null;
  geoGraphRev++;
  clearGeoEvalCache();
  needFrame = true;
  historyReset();
  setSaveState('saved');
  notify();
  schedule();
  return true;
}

export function saveCurrent(explicit = false): AssetRecord | null {
  if (P.mode === 'nodes' && P.geoGraph?.linkedTextureId) {
    const existing = lib.textures.get(P.geoGraph.linkedTextureId);
    if (existing) {
      const patch = geoGraphToTextureRecordPatch(P.geoGraph);
      const thumb = lastGeoEval?.pbrChannels?.albedo || existing.thumb || makeThumb();
      geoTexCache.delete(existing.id);
      saveTexture({
        ...existing,
        name: P.name.trim() || existing.name,
        nodes: patch.nodes,
        edges: patch.edges,
        thumb,
      });
      setSaveState('saved');
      return null;
    }
  }
  const now = Date.now();
  if (!ed.id) {
    ed.id = uid();
    ed.created = now;
    ed.draft = !explicit;
  }
  if (explicit) ed.draft = false;
  const prev = ed.id ? lib.assets.get(ed.id) : null;
  const rec: AssetRecord = {
    id: ed.id,
    projectId: (prev && prev.projectId) || lib.projectId,
    name: P.name,
    mode: P.mode,
    style: P.style,
    params: snapshotParams(),
    images: { ...ed.images },
    texLinks: ed.texLinks ? JSON.parse(JSON.stringify(ed.texLinks)) : undefined,
    pieces: snapshotPieces(),
    preset: { ...uiState },
    thumb: makeThumb(),
    created: ed.created || now,
    updated: now,
  };
  if (ed.draft) rec.draft = true;
  rememberLast(ed.id);
  captureRT(ed.id);
  lib.assets.set(rec.id, rec);
  persist('assets', rec);
  setSaveState('saved');
  liveSyncSoon();
  return rec;
}

function autoSyncLiveLinkNodes() {
  if (P.mode !== 'nodes' || !P.geoGraph) return [];
  return P.geoGraph.nodes.filter(
    (n) =>
      n.data.nodeType === 'export_live_link' &&
      Boolean(n.data.params?.autoSync) &&
      P.geoGraph!.edges.some((e) => e.target === n.id && e.targetHandle === 'geometry')
  );
}

/* Live sync to the engine plugins: resend the current asset shortly after each autosave. */
let liveTimer = 0;
let liveBusy = false;
function liveSyncSoon() {
  if (typeof window === 'undefined' || groupMode || scatterMode) return;
  if (!loadGodotSettings().live && !liveBridges().length && !autoSyncLiveLinkNodes().length) return;
  clearTimeout(liveTimer);
  liveTimer = window.setTimeout(async () => {
    if (liveBusy || swapLock) return liveSyncSoon();
    liveBusy = true;
    try {
      // Each target fails on its own (editor closed, token wrong): stay quiet, the dialogs show the status.
      if (loadGodotSettings().live) await sendToGodot([await godotInputForCurrent()]).catch(() => {});
      // Skip editors that are closed or not paired, so a forgotten checkbox costs no export.
      const ids: BridgeId[] = [];
      for (const id of liveBridges()) {
        const pg = await pingBridge(id);
        if (pg.reachable && pg.auth && (id !== 'unreal' || pg.version >= UNREAL_PLANT_VERSION)) ids.push(id);
      }
      // Build once per mesh layout: Unreal wants merged meshes, Blender and Unity the parts.
      const built = new Map<boolean, BridgeAsset>();
      for (const id of ids) {
        if (id === 'unreal') {
          if (P.geoGraph?.kind !== 'scene' || P.mode !== 'nodes') await sendToBridge(id,await unrealInputs()).catch(() => {});
          continue;
        }
        const m = BRIDGES[id].merged;
        if (!built.has(m)) built.set(m, await bridgeInputForCurrent(m));
        await sendToBridge(id, [built.get(m)!]).catch(() => {});
      }
      // Push any graph Send to Engine nodes with Auto-sync on save enabled.
      for (const node of autoSyncLiveLinkNodes()) {
        const eng = String(node.data.params?.engine || 'godot');
        if (eng === 'godot') {
          const pg = await pingGodot();
          if (pg.reachable && pg.auth) {
            await sendToGodot([await godotInputForCurrent(undefined, node.id)]).catch(() => {});
          }
        } else if (eng === 'blender' || eng === 'unity' || eng === 'unreal') {
          const pg = await pingBridge(eng);
          if (pg.reachable && pg.auth) {
            if (eng === 'unreal' && pg.version < UNREAL_PLANT_VERSION) continue;
            const inputs = eng === 'unreal' ? await unrealInputs(false,node.id) : [await bridgeInputForCurrent(false,node.id)];
            await sendToBridge(eng, inputs).catch(() => {});
          }
        }
      }
    } catch {
      /* a build failure shows up again on the next explicit export */
    } finally {
      liveBusy = false;
    }
  }, 1500);
}

export function saveExplicit() {
  clearTimeout(saveTimer);
  saveTimer = 0;
  return saveCurrent(true);
}

export function onEdited() {
  if (loading || swapLock) return;
  historyRecord();
  setSaveState('dirty');
  clearTimeout(saveTimer);
  const tick = () => {
    if (swapLock) {
      saveTimer = setTimeout(tick, 300);
      return;
    }
    saveTimer = 0;
    saveCurrent();
  };
  saveTimer = setTimeout(tick, 800);
}

export function flushSave() {
  if (saveTimer && !swapLock) {
    clearTimeout(saveTimer);
    saveTimer = 0;
    return saveCurrent();
  }
  return null;
}

export async function loadAsset(id: string, o: { keepView?: boolean } = {}) {
  const a = lib.assets.get(id);
  if (!a) return false;
  const tok = ++loadTok;
  flushSave();
  if (ed.id) captureRT(ed.id);
  let rt: RuntimeResources;
  try {
    rt = await ensureRuntime(a);
  } catch (err: any) {
    if (tok === loadTok) note(err.message || String(err));
    return false;
  }
  if (tok !== loadTok || !lib.assets.has(id) || swapLock) return false;
  dropCompare();
  flushSave();
  const orphan = ed.id ? null : rtFromState();
  if (ed.id) captureRT(ed.id);
  loading = true;
  try {
    const keep = { previewLod: P.previewLod, turntable: P.turntable };
    Object.assign(P, P0, a.params, keep);
    if (P.previewLod >= P.lodCount) P.previewLod = P.lodCount - 1;
    applyRT(rt);
    ed = { id: a.id, images: { ...(a.images || {}) }, texLinks: a.texLinks ? JSON.parse(JSON.stringify(a.texLinks)) : undefined, created: a.created, draft: !!a.draft };
    rememberLast(a.id);
    Object.assign(uiState, UIS0, a.preset || {});
    geoPreviewNodeId = null;
    geoGraphRev++;
    if (!o.keepView) needFrame = true;
    rebuild(true);
    historyReset();
  } finally {
    loading = false;
  }
  if (orphan && !groupMode) disposeRT(orphan);
  trimRuntimes();
  setSaveState('saved');
  void refreshTexLinks();
  return true;
}

/** Forgets A without rebuilding (another asset is being opened). */
function dropCompare() {
  freeCompareA();
  cmp = null;
  if (current) current.position.x = 0;
}

export function newAsset() {
  dropCompare();
  if (groupMode) closeGroup(true);
  loadTok++;
  flushSave();
  if (ed.id) captureRT(ed.id);
  const orphan = ed.id ? null : rtFromState();
  loading = true;
  try {
    const keep = { previewLod: P.previewLod, turntable: P.turntable };
    Object.assign(P, P0, keep);
    const base = makeLeafAtlas(P.tLeafSheet);
    const gb = makeGrassAtlas();
    applyRT({
      grass: gb,
      baseGrass: gb,
      leaf: base,
      baseLeaf: base,
      bark: null,
      barkNormalTex: null,
      barkRoughnessTex: null,
      barkAoTex: null,
      barkCustom: false,
      barkBuilt: null,
      rockTex: undefined,
      rockNormalTex: null,
      rockRoughnessTex: null,
      rockAoTex: null,
      solidLeafTex: null,
      leafNormalTex: null,
      leafRoughnessTex: null,
      leafAoTex: null,
      solidGrassTex: null,
      solidGrassBuilt: null,
      grassCustom: false,
      grassNormalTex: null,
      grassRoughnessTex: null,
      grassAoTex: null,
      coreTex: null,
      coreNormalTex: null,
      coreRoughnessTex: null,
      coreAoTex: null,
      snowTex: null,
      snowNormalTex: null,
      snowRoughnessTex: null,
      snowAoTex: null,
      fruitTex: null,
      fruitNormalTex: null,
      fruitRoughnessTex: null,
      fruitAoTex: null,
      mossTex: null,
      mossNormalTex: null,
      mossRoughnessTex: null,
      mossAoTex: null,
    });
    ed = { id: null, images: {}, created: 0, draft: false };
    Object.assign(uiState, UIS0);
    geoPreviewNodeId = null;
    geoGraphRev++;
    needFrame = true;
    rebuild(true);
    historyReset();
  } finally {
    loading = false;
  }
  if (orphan) disposeRT(orphan);
  setSaveState('none');
  trimRuntimes();
}

export function duplicateAsset(id: string) {
  if (id === ed.id) flushSave();
  const a = lib.assets.get(id);
  if (!a) return null;
  const now = Date.now();
  const c: AssetRecord = JSON.parse(JSON.stringify(a));
  c.id = uid();
  c.name = a.name + ' copy';
  c.params.name = c.name;
  c.created = c.updated = now;
  lib.assets.set(c.id, c);
  persist('assets', c);
  notify();
  return c.id;
}

export function keepDraft(id: string) {
  if (id === ed.id) {
    saveExplicit();
    return;
  }
  const a = lib.assets.get(id);
  if (!a || !a.draft) return;
  delete a.draft;
  a.updated = Date.now();
  persist('assets', a);
  notify();
}

export function renameAsset(id: string, name: string) {
  name = String(name).trim();
  const a = lib.assets.get(id);
  if (!a || !name) return;
  a.name = name;
  a.params.name = name;
  a.updated = Date.now();
  persist('assets', a);
  if (id === ed.id) {
    P.name = name;
    schedule();
  }
  notify();
}

export async function deleteAsset(id: string) {
  const a = lib.assets.get(id);
  if (!a) return;
  if (scatterMode && scatterMode.layers.has(id)) exitScatter();
  if (saveTimer && id === ed.id) {
    clearTimeout(saveTimer);
    saveTimer = 0;
  }
  lib.assets.delete(id);
  unpersist('assets', id);
  for (const g of lib.groups.values()) {
    const n = g.members.length;
    g.members = g.members.filter((m) => m.assetId !== id);
    if (g.members.length !== n) persist('groups', g);
  }
  const wasEd = ed.id === id;
  dropRuntime(id);
  if (wasEd) {
    ed = { id: null, images: ed.images, created: 0, draft: false };
    setSaveState('none');
  }
  try {
    if (localStorage.getItem(LAST_KEY) === id) localStorage.removeItem(LAST_KEY);
  } catch {}
  if (groupMode) await composeGroup({});
  notify();
}

/* ---- projects & groups */
const PROJ_KEY = 'ff-project';

export function createProject(name = 'New project') {
  const p: ProjectRecord = { id: uid(), name: String(name).trim() || 'New project', created: Date.now() };
  lib.projects.set(p.id, p);
  persist('projects', p);
  selectProject(p.id);
  return p.id;
}

export function renameProject(id: string, name: string) {
  const p = lib.projects.get(id);
  name = String(name).trim();
  if (!p || !name) return;
  p.name = name;
  persist('projects', p);
  notify();
}

export function selectProject(id: string) {
  if (!lib.projects.has(id)) return false;
  flushSave();
  const changed = id !== lib.projectId;
  if (groupMode && groupMode.group.projectId !== id) closeGroup(true);
  lib.projectId = id;
  try {
    localStorage.setItem(PROJ_KEY, id);
  } catch {}
  if (changed) {
    const cur = ed.id ? lib.assets.get(ed.id) : null;
    if (!cur || (cur.projectId || 'default') !== id) newAsset();
  }
  notify();
  return true;
}

export async function deleteProject(id: string) {
  if (!lib.projects.has(id) || lib.projects.size <= 1) return false;
  if (groupMode && groupMode.group.projectId === id) closeGroup();
  for (const g of [...lib.groups.values()]) {
    if (g.projectId === id) {
      lib.groups.delete(g.id);
      unpersist('groups', g.id);
    }
  }
  for (const a of [...lib.assets.values()]) {
    if (a.projectId === id) await deleteAsset(a.id);
  }
  for (const t of [...lib.textures.values()]) {
    if (t.projectId === id) await deleteTexture(t.id);
  }
  lib.projects.delete(id);
  unpersist('projects', id);
  if (lib.projectId === id) {
    const next = [...lib.projects.keys()][0];
    selectProject(next);
  } else {
    notify();
  }
  return true;
}

/* ---- procedural textures */
export function createTexture(templateKey = 'Oak Bark', name?: string): TextureGraphRecord {
  const tpl = TEXTURE_TEMPLATES[templateKey] || TEXTURE_TEMPLATES['Blank Graph'];
  const { nodes, edges } = tpl();
  const now = Date.now();
  let thumb: string | null = null;
  try {
    const res = evaluateTextureGraph(nodes, edges, 128, { thumbs: false });
    thumb = res.channelDataUrls.albedo;
  } catch {}
  const rec: TextureGraphRecord = {
    id: uid(),
    projectId: lib.projectId,
    name: (name && String(name).trim()) || (templateKey !== 'Blank Graph' ? templateKey : 'New texture'),
    nodes,
    edges,
    thumb,
    created: now,
    updated: now,
  };
  lib.textures.set(rec.id, rec);
  persist('textures', rec);
  notify();
  return rec;
}

export function saveTexture(rec: TextureGraphRecord): TextureGraphRecord {
  const next: TextureGraphRecord = {
    ...rec,
    projectId: rec.projectId || lib.projectId,
    updated: Date.now(),
  };
  lib.textures.set(next.id, next);
  persist('textures', next);
  texLinkChanged(next.id);
  notify();
  return next;
}

export function renameTexture(id: string, name: string) {
  name = String(name).trim();
  const t = lib.textures.get(id);
  if (!t || !name) return;
  t.name = name;
  t.updated = Date.now();
  persist('textures', t);
  notify();
}

export function duplicateTexture(id: string) {
  const t = lib.textures.get(id);
  if (!t) return null;
  const now = Date.now();
  const c: TextureGraphRecord = JSON.parse(JSON.stringify(t));
  c.id = uid();
  c.name = t.name + ' copy';
  c.created = c.updated = now;
  lib.textures.set(c.id, c);
  persist('textures', c);
  notify();
  return c.id;
}

export async function deleteTexture(id: string) {
  if (!lib.textures.has(id)) return;
  const dependents = Object.values(ed.texLinks || {}).some((l) => {
    const rec = lib.textures.get(l.texId);
    return l.texId !== id && !!rec && textureRefDeps(rec.nodes, new Set([rec.id])).includes(id);
  });
  lib.textures.delete(id);
  unpersist('textures', id);
  if (dependents) setTimeout(() => void refreshTexLinks(true), 0);
  notify();
}

/* ---- live texture links: a slot keeps following its Texture Maker texture */
function noteTexLink(slot: string, rec: TextureGraphRecord, opts?: { nodeId?: string; refresh?: boolean; link?: boolean }) {
  if (opts?.refresh) {
    if (ed.texLinks?.[slot]) ed.texLinks[slot].applied = texStamp(rec) || Date.now();
  } else if (opts?.link) recordTexLink(slot, rec, opts.nodeId);
  else dropTexLink(slot);
}
function recordTexLink(slot: string, rec: TextureGraphRecord, nodeId?: string) {
  if (slot === 'ground') return;
  ed.texLinks = { ...(ed.texLinks || {}), [slot]: { texId: rec.id, nodeId, applied: texStamp(rec) || Date.now() } };
}
function dropTexLink(slot: string) {
  if (ed.texLinks?.[slot]) {
    const next = { ...ed.texLinks };
    delete next[slot];
    ed.texLinks = Object.keys(next).length ? next : undefined;
  }
}
export function unlinkTexture(slot: string) {
  if (!ed.texLinks?.[slot]) return;
  const next = { ...ed.texLinks };
  delete next[slot];
  ed.texLinks = Object.keys(next).length ? next : undefined;
  onEdited();
  notify();
}
export const getTexLinks = () => ed.texLinks || {};
let texLinkT: any = 0;
/** Latest edit time of a texture, counting the saved textures it pulls in through Saved Texture nodes. */
function texStamp(rec: TextureGraphRecord): number {
  let t = rec.updated || 0;
  for (const id of textureRefDeps(rec.nodes, new Set([rec.id]))) t = Math.max(t, lib.textures.get(id)?.updated || 0);
  return t;
}
function texLinkChanged(texId: string) {
  const uses = (l: TexLink) => {
    if (l.texId === texId) return true;
    const rec = lib.textures.get(l.texId);
    return !!rec && textureRefDeps(rec.nodes, new Set([rec.id])).includes(texId);
  };
  if (!ed.texLinks || !Object.values(ed.texLinks).some(uses)) return;
  clearTimeout(texLinkT);
  texLinkT = setTimeout(() => void refreshTexLinks(), 500);
}
let texLinkBusy = false;
let texLinkAgain = false;
/** Re-applies every linked texture that changed since it was last applied. */
export async function refreshTexLinks(force = false) {
  if (texLinkBusy) {
    texLinkAgain = true;
    return;
  }
  if (swapLock || loading || !ed.texLinks) return;
  texLinkBusy = true;
  const forId = ed.id;
  try {
    for (const [slot, l] of Object.entries({ ...ed.texLinks })) {
      if (ed.id !== forId) break;
      const rec = lib.textures.get(l.texId);
      if (!rec) continue;
      if (!force && texStamp(rec) <= l.applied) continue;
      await applyTextureToAsset(l.texId, slot as TextureApplyTarget, { nodeId: l.nodeId, refresh: true, forId });
    }
  } catch (err) {
    console.warn('Texture link refresh failed', err);
  } finally {
    texLinkBusy = false;
    if (texLinkAgain) {
      texLinkAgain = false;
      setTimeout(() => void refreshTexLinks(), 50);
    }
  }
}

export async function applyTextureToAsset(
  texId: string,
  target: TextureApplyTarget,
  opts?: { nodeId?: string; refresh?: boolean; link?: boolean; forId?: string | null }
): Promise<boolean> {
  const rec = lib.textures.get(texId);
  if (!rec) return false;
  const stale = () => !!opts?.refresh && (ed.id !== opts.forId || swapLock || loading);
  await preloadGraphImages(rec.nodes);
  if (stale()) return false;
  if (target === 'ground') return applyScatterGroundTexture(texId, opts?.nodeId || null);
  const isFoliage = target === 'leaf' || target === 'grass' || target === 'clump' || target === 'card';
  const evalSize = Math.min(isFoliage ? 1024 : 512, rec.exportRes || 4096);
  const res = evaluateTextureGraph(rec.nodes, rec.edges, evalSize, { selfId: rec.id, thumbs: false, targetNodeId: opts?.nodeId });
  const selectedUrl = opts?.nodeId ? res.nodeDataUrls[opts.nodeId] : '';
  const albedoUrl = selectedUrl || res.channelDataUrls.albedo || res.channels.albedo.toDataURL('image/png');
  if (target === 'core' || target === 'snow' || target === 'fruit' || target === 'moss') {
    const normalUrl = res.channelDataUrls.normal || res.channels.normal.toDataURL('image/png');
    const roughnessUrl = res.channelDataUrls.roughness || res.channels.roughness.toDataURL('image/png');
    const aoUrl = res.channelDataUrls.ao || res.channels.ao.toDataURL('image/png');
    const [albedoImg, normalImg, roughnessImg, aoImg] = await Promise.all([
      loadDataImage(albedoUrl),
      loadDataImage(normalUrl),
      loadDataImage(roughnessUrl),
      loadDataImage(aoUrl),
    ]);
    if (stale()) return false;
    const mkAo = () => {
      const t = finishTex(new THREE.Texture(aoImg), true, false);
      t.channel = 0;
      return t;
    };
    if (target === 'core') {
      if (state.coreTex) state.coreTex.dispose();
      clearCorePBR();
      state.coreTex = finishTex(new THREE.Texture(albedoImg), true, true);
      state.coreNormalTex = finishTex(new THREE.Texture(normalImg), true, false);
      state.coreRoughnessTex = finishTex(new THREE.Texture(roughnessImg), true, false);
      state.coreAoTex = mkAo();
      ed.images.core = albedoUrl;
      ed.images.coreNormal = normalUrl;
      ed.images.coreRoughness = roughnessUrl;
      ed.images.coreAo = aoUrl;
      if (!opts?.refresh) Object.assign(P, { cCore: true, cCoreTex: 'leaves' });
    } else if (target === 'snow') {
      if (state.snowTex) state.snowTex.dispose();
      clearSnowPBR();
      state.snowTex = finishTex(new THREE.Texture(albedoImg), true, true);
      state.snowNormalTex = finishTex(new THREE.Texture(normalImg), true, false);
      state.snowRoughnessTex = finishTex(new THREE.Texture(roughnessImg), true, false);
      state.snowAoTex = mkAo();
      state.barkBuilt = null;
      state.skirtBuilt = null;
      ed.images.snow = albedoUrl;
      ed.images.snowNormal = normalUrl;
      ed.images.snowRoughness = roughnessUrl;
      ed.images.snowAo = aoUrl;
      if (!opts?.refresh) {
        if (P.mode === 'grass' || P.mode === 'nodes') P.mode = 'tree';
        if (P.tSnow <= 0) P.tSnow = 0.65;
      }
    } else if (target === 'fruit') {
      if (state.fruitTex) state.fruitTex.dispose();
      clearFruitPBR();
      state.fruitTex = finishTex(new THREE.Texture(albedoImg), true, true);
      state.fruitNormalTex = finishTex(new THREE.Texture(normalImg), true, false);
      state.fruitRoughnessTex = finishTex(new THREE.Texture(roughnessImg), true, false);
      state.fruitAoTex = mkAo();
      ed.images.fruit = albedoUrl;
      ed.images.fruitNormal = normalUrl;
      ed.images.fruitRoughness = roughnessUrl;
      ed.images.fruitAo = aoUrl;
      if (!opts?.refresh) {
        if (P.mode !== 'tree' && P.mode !== 'bush') P.mode = 'tree';
        if (P.tFruit <= 0) P.tFruit = 0.5;
      }
    } else {
      if (state.mossTex) state.mossTex.dispose();
      clearMossPBR();
      state.mossTex = finishTex(new THREE.Texture(albedoImg), true, true);
      state.mossNormalTex = finishTex(new THREE.Texture(normalImg), true, false);
      state.mossRoughnessTex = finishTex(new THREE.Texture(roughnessImg), true, false);
      state.mossAoTex = mkAo();
      ed.images.moss = albedoUrl;
      ed.images.mossNormal = normalUrl;
      ed.images.mossRoughness = roughnessUrl;
      ed.images.mossAo = aoUrl;
      if (!opts?.refresh) {
        if (P.mode !== 'rock') P.mode = 'rock';
        if (P.rMoss <= 0) P.rMoss = 0.75;
      }
    }
    noteTexLink(target, rec, opts);
    syncMaterials();
    rebuild();
    onEdited();
    notify();
    return true;
  }
  if (target === 'bark' || target === 'rock') {
    const normalUrl = res.channelDataUrls.normal || res.channels.normal.toDataURL('image/png');
    const roughnessUrl = res.channelDataUrls.roughness || res.channels.roughness.toDataURL('image/png');
    const aoUrl = res.channelDataUrls.ao || res.channels.ao.toDataURL('image/png');
    const [albedoImg, normalImg, roughnessImg, aoImg] = await Promise.all([
      loadDataImage(albedoUrl),
      loadDataImage(normalUrl),
      loadDataImage(roughnessUrl),
      loadDataImage(aoUrl),
    ]);
    if (stale()) return false;
    if (target === 'bark') {
      if (state.bark) state.bark.dispose();
      clearBarkPBR();
      state.bark = finishTex(new THREE.Texture(albedoImg), true, true);
      state.barkNormalTex = finishTex(new THREE.Texture(normalImg), true, false);
      state.barkRoughnessTex = finishTex(new THREE.Texture(roughnessImg), true, false);
      const aoTex = finishTex(new THREE.Texture(aoImg), true, false);
      aoTex.channel = 0;
      state.barkAoTex = aoTex;
      state.barkCustom = true;
      ed.images.bark = albedoUrl;
      ed.images.barkNormal = normalUrl;
      ed.images.barkRoughness = roughnessUrl;
      ed.images.barkAo = aoUrl;
      if (solidStyle() && !opts?.refresh && P.mode === 'tree') P.tSolidTex = true;
    } else {
      P.rUseTex = true;
      if (state.rockTex) state.rockTex.dispose();
      clearRockPBR();
      state.rockTex = finishTex(new THREE.Texture(albedoImg), true, true);
      state.rockNormalTex = finishTex(new THREE.Texture(normalImg), true, false);
      state.rockRoughnessTex = finishTex(new THREE.Texture(roughnessImg), true, false);
      const aoTex = finishTex(new THREE.Texture(aoImg), true, false);
      aoTex.channel = 0;
      state.rockAoTex = aoTex;
      ed.images.rock = albedoUrl;
      ed.images.rockNormal = normalUrl;
      ed.images.rockRoughness = roughnessUrl;
      ed.images.rockAo = aoUrl;
    }
    noteTexLink(target, rec, opts);
    syncMaterials();
    rebuild();
    onEdited();
    notify();
    return true;
  }

  const img = await loadDataImage(albedoUrl);
  if (stale()) return false;
  let modeChanged = false;
  const R = !!opts?.refresh;
  const flags = (o: Partial<ForgeParams>) => {
    if (!R) Object.assign(P, o);
  };
  const keepPieces = (k: 'grass' | 'leaf', na: Atlas) => {
    const old = state.base[k];
    if (R && old && old.pieces.length === na.pieces.length) applyPieceSettings(na, old.pieces.map(snapPiece));
  };
  if (target === 'grass') {
    const normalUrl = res.channelDataUrls.normal || res.channels.normal.toDataURL('image/png');
    const roughnessUrl = res.channelDataUrls.roughness || res.channels.roughness.toDataURL('image/png');
    const aoUrl = res.channelDataUrls.ao || res.channels.ao.toDataURL('image/png');
    const [normalImg, roughnessImg, aoImg] = await Promise.all([
      loadDataImage(normalUrl),
      loadDataImage(roughnessUrl),
      loadDataImage(aoUrl),
    ]);
    if (stale()) return false;
    modeChanged = !R && P.mode !== 'grass';
    if (solidStyle()) {
      flags({ mode: 'grass', tSolidTex: true, clumpOn: false });
    } else {
      flags({ mode: 'grass', style: 'cards', split: true, clumpOn: false });
    }
    const r = splitImage(img, P);
    const na = makeAtlas(rec.name, r.W, r.H, r.data, r.pieces, img, r.hasAlpha);
    keepPieces('grass', na);
    setBase('grass', na);
    if (state.solidGrassTex) state.solidGrassTex.dispose();
    clearGrassPBR();
    const gt = finishTex(new THREE.Texture(img), false, true);
    gt.wrapS = THREE.RepeatWrapping;
    gt.wrapT = THREE.ClampToEdgeWrapping;
    state.solidGrassTex = gt;
    state.grassCustom = true;
    state.solidGrassBuilt = null;
    const gn = finishTex(new THREE.Texture(normalImg), false, false);
    gn.wrapS = THREE.RepeatWrapping;
    gn.wrapT = THREE.ClampToEdgeWrapping;
    state.grassNormalTex = gn;
    const gr = finishTex(new THREE.Texture(roughnessImg), false, false);
    gr.wrapS = THREE.RepeatWrapping;
    gr.wrapT = THREE.ClampToEdgeWrapping;
    state.grassRoughnessTex = gr;
    const ga = finishTex(new THREE.Texture(aoImg), false, false);
    ga.wrapS = THREE.RepeatWrapping;
    ga.wrapT = THREE.ClampToEdgeWrapping;
    ga.channel = 0;
    state.grassAoTex = ga;
    ed.images.grass = albedoUrl;
    ed.images.grassNormal = normalUrl;
    ed.images.grassRoughness = roughnessUrl;
    ed.images.grassAo = aoUrl;
    if (r.pieces.length > 1) P.gUseAspect = true;
  } else if (target === 'leaf') {
    const normalUrl = res.channelDataUrls.normal || res.channels.normal.toDataURL('image/png');
    const roughnessUrl = res.channelDataUrls.roughness || res.channels.roughness.toDataURL('image/png');
    const aoUrl = res.channelDataUrls.ao || res.channels.ao.toDataURL('image/png');
    const [normalImg, roughnessImg, aoImg] = await Promise.all([
      loadDataImage(normalUrl),
      loadDataImage(roughnessUrl),
      loadDataImage(aoUrl),
    ]);
    if (stale()) return false;
    modeChanged = !R && (P.mode === 'grass' || P.mode === 'rock');
    if (modeChanged) P.mode = 'bush';
    if (solidStyle()) {
      flags({ tSolidTex: true });
    } else {
      flags({ style: 'cards', split: true, clumpOn: false });
    }
    const r = splitImage(img, P);
    const na = makeAtlas(rec.name, r.W, r.H, r.data, r.pieces, img, r.hasAlpha);
    keepPieces('leaf', na);
    setBase('leaf', na);
    if (state.solidLeafTex) state.solidLeafTex.dispose();
    clearLeafPBR();
    state.solidLeafTex = finishTex(new THREE.Texture(img), true, true);
    state.leafNormalTex = finishTex(new THREE.Texture(normalImg), true, false);
    state.leafRoughnessTex = finishTex(new THREE.Texture(roughnessImg), true, false);
    const la = finishTex(new THREE.Texture(aoImg), true, false);
    la.channel = 0;
    state.leafAoTex = la;
    ed.images.leaf = albedoUrl;
    ed.images.leafNormal = normalUrl;
    ed.images.leafRoughness = roughnessUrl;
    ed.images.leafAo = aoUrl;
  } else if (target === 'clump') {
    modeChanged = !R && P.mode === 'rock';
    if (modeChanged) P.mode = 'bush';
    const k = atlasKey();
    flags({ style: 'cards', split: true, clumpOn: true });
    const r = splitImage(img, P);
    const na = makeAtlas(rec.name, r.W, r.H, r.data, r.pieces, img, r.hasAlpha);
    keepPieces(k, na);
    setBase(k, na);
    ed.images[k] = albedoUrl;
  } else if (target === 'card') {
    modeChanged = !R && P.mode === 'rock';
    if (modeChanged) P.mode = 'bush';
    const k = atlasKey();
    flags({ style: 'cards', split: false, clumpOn: false });
    const r = splitImage(img, P);
    const na = makeAtlas(rec.name, r.W, r.H, r.data, r.pieces, img, r.hasAlpha);
    keepPieces(k, na);
    setBase(k, na);
    ed.images[k] = albedoUrl;
  }

  noteTexLink(target, rec, opts);
  if (modeChanged) {
    // Same follow-up as setType(): a new asset type gets its type name (unless renamed) and a reframe.
    if (Object.values(NAMES).includes(P.name)) P.name = NAMES[P.mode];
    needFrame = true;
  }
  syncMaterials();
  rebuild(modeChanged);
  onEdited();
  notify();
  return true;
}

function imgLikeToDataUrl(src: unknown): string {
  if (!src) return '';
  if (typeof src === 'string') return src;
  try {
    if (typeof HTMLCanvasElement !== 'undefined' && src instanceof HTMLCanvasElement) {
      return src.width > 0 && src.height > 0 ? src.toDataURL('image/png') : '';
    }
    const anyImg = src as { naturalWidth?: number; naturalHeight?: number; width?: number; height?: number };
    const w = anyImg.naturalWidth || anyImg.width || 0;
    const h = anyImg.naturalHeight || anyImg.height || 0;
    if (w > 0 && h > 0 && typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.drawImage(src as CanvasImageSource, 0, 0, w, h);
        return c.toDataURL('image/png');
      }
    }
  } catch {}
  return '';
}

function atlasPieceToDataUrl(atlas: Atlas, piece: Piece): string {
  try {
    if (!atlas?.canvas || typeof document === 'undefined') return '';
    if (atlas.canvas.width <= 0 || atlas.canvas.height <= 0) return '';
    const w = Math.max(1, piece.x1 - piece.x0);
    const h = Math.max(1, piece.y1 - piece.y0);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(atlas.canvas, piece.x0, piece.y0, w, h, 0, 0, w, h);
    return c.toDataURL('image/png');
  } catch {
    return '';
  }
}

interface AtlasImagePiece {
  index: number;
  sublabel: string;
  dataUrl: string;
}

interface AtlasImageEntry {
  fullUrl: string;
  pieces: AtlasImagePiece[];
}

function extractAtlasEntry(atlas: Atlas): AtlasImageEntry {
  const fullUrl = imgLikeToDataUrl(atlas.canvas);
  const pieces: AtlasImagePiece[] = [];
  for (let i = 0; i < atlas.pieces.length; i++) {
    const piece = atlas.pieces[i];
    const dataUrl = atlasPieceToDataUrl(atlas, piece);
    if (!dataUrl) continue;
    const w = Math.max(1, piece.x1 - piece.x0);
    const h = Math.max(1, piece.y1 - piece.y0);
    pieces.push({
      index: i,
      sublabel: `${w}×${h}`,
      dataUrl,
    });
  }
  return { fullUrl, pieces };
}

let cachedBuiltinGrassEntry: AtlasImageEntry | null = null;
const cachedBuiltinLeafEntries = new Map<string, AtlasImageEntry>();
const cachedBuiltinBarkUrls = new Map<string, string>();
let cachedBuiltinRockUrl: string | null = null;

function getBuiltinGrassEntry(): AtlasImageEntry {
  if (cachedBuiltinGrassEntry !== null) return cachedBuiltinGrassEntry;
  const atlas = makeGrassAtlas();
  try {
    const entry = extractAtlasEntry(atlas);
    if (entry.fullUrl) cachedBuiltinGrassEntry = entry;
    return entry;
  } finally {
    atlas.tex?.dispose();
  }
}

function getBuiltinLeafEntry(kind: 'broad' | 'small' | 'needles' | 'frond' | string = 'broad'): AtlasImageEntry {
  const key = kind in LEAF_SHEETS ? kind : 'broad';
  const hit = cachedBuiltinLeafEntries.get(key);
  if (hit !== undefined) return hit;
  const atlas = makeLeafAtlas(key);
  try {
    const entry = extractAtlasEntry(atlas);
    if (entry.fullUrl) cachedBuiltinLeafEntries.set(key, entry);
    return entry;
  } finally {
    atlas.tex?.dispose();
  }
}

function getBuiltinBarkDataUrl(style: 'brown' | 'dark' | 'birch' | 'pine' | 'palm' | string = 'brown'): string {
  const key = style || 'brown';
  const hit = cachedBuiltinBarkUrls.get(key);
  if (hit !== undefined) return hit;
  const tex = makeBarkTex(key);
  try {
    const url = imgLikeToDataUrl(tex.image);
    if (url) cachedBuiltinBarkUrls.set(key, url);
    return url;
  } finally {
    tex.dispose();
  }
}

function getBuiltinRockDataUrl(): string {
  if (cachedBuiltinRockUrl !== null) return cachedBuiltinRockUrl;
  const tex = makeRockTex();
  try {
    const url = imgLikeToDataUrl(tex.image);
    if (url) cachedBuiltinRockUrl = url;
    return url;
  } finally {
    tex.dispose();
  }
}

function buildAssetClumpEntry(a: AssetRecord, prm: ForgeParams, baseAtlas: Atlas): AtlasImageEntry {
  const clonedBase: Atlas = {
    ...baseAtlas,
    pieces: baseAtlas.pieces.map((p) => ({ ...p })),
  };
  const snapList = prm.mode === 'grass' ? a.pieces?.grass : a.pieces?.leafBase;
  if (snapList) {
    snapList.forEach((s, i) => {
      const pc = clonedBase.pieces[i];
      if (!pc || !s) return;
      if (s.on !== undefined) pc.on = s.on;
      if (s.weight !== undefined) pc.weight = s.weight;
      if (s.size !== undefined) pc.size = s.size;
      if (s.width !== undefined) pc.width = s.width;
    });
  }
  const savedP = { ...P };
  Object.assign(P, prm);
  try {
    const clump = makeClumpAtlas(clonedBase);
    try {
      return extractAtlasEntry(clump);
    } finally {
      clump.tex?.dispose();
    }
  } catch {
    return { fullUrl: '', pieces: [] };
  } finally {
    Object.assign(P, savedP);
  }
}

export function collectStudioImages(opts: { includeRender?: boolean } = {}): StudioImageItem[] {
  const out: StudioImageItem[] = [];
  const seenKeys = new Set<string>();
  const pushItem = (item: StudioImageItem, assetIdOrLive: string) => {
    if (!item.dataUrl) return;
    const dedupeKey = `${item.category}:${assetIdOrLive}:${item.dataUrl}`;
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);
    out.push(item);
  };

  const pushAtlasPieces = (
    atlas: Atlas | null | undefined,
    idPrefix: string,
    labelPrefix: string,
    category: StudioImageItem['category'],
    assetIdOrLive: string
  ) => {
    if (!atlas || atlas.pieces.length <= 1) return;
    const total = atlas.pieces.length;
    for (let i = 0; i < total; i++) {
      const piece = atlas.pieces[i];
      const dataUrl = atlasPieceToDataUrl(atlas, piece);
      if (!dataUrl) continue;
      const w = Math.max(1, piece.x1 - piece.x0);
      const h = Math.max(1, piece.y1 - piece.y0);
      pushItem(
        {
          id: `${idPrefix}:piece:${i}`,
          label: `${labelPrefix} ${i + 1}/${total}`,
          category,
          sublabel: `${w}×${h}`,
          dataUrl,
          isPiece: true,
        },
        assetIdOrLive
      );
    }
  };

  const pushEntryPieces = (
    pieces: AtlasImagePiece[],
    idPrefix: string,
    labelPrefix: string,
    category: StudioImageItem['category'],
    assetIdOrLive: string
  ) => {
    if (pieces.length <= 1) return;
    const total = pieces.length;
    for (const piece of pieces) {
      pushItem(
        {
          id: `${idPrefix}:piece:${piece.index}`,
          label: `${labelPrefix} ${piece.index + 1}/${total}`,
          category,
          sublabel: piece.sublabel,
          dataUrl: piece.dataUrl,
          isPiece: true,
        },
        assetIdOrLive
      );
    }
  };

  const grassAtlas = state.atlas.grass;
  const baseGrassAtlas = state.base.grass;
  const grassCanvas = grassAtlas?.canvas;
  const baseGrassCanvas = baseGrassAtlas?.canvas;
  const grassIsClump = Boolean(baseGrassCanvas && grassCanvas && baseGrassCanvas !== grassCanvas);
  const grassUrl = imgLikeToDataUrl(grassCanvas);
  if (grassUrl) {
    pushItem(
      {
        id: 'live:grass',
        label: grassIsClump ? 'Grass Clump' : 'Grass Atlas',
        category: 'Studio Live',
        sublabel: grassIsClump ? 'Live Clump' : 'Live Atlas',
        dataUrl: grassUrl,
      },
      'live'
    );
    pushAtlasPieces(
      grassAtlas,
      'live:grass',
      grassIsClump ? 'Grass Clump' : 'Grass Piece',
      'Studio Live',
      'live'
    );
  }
  if (baseGrassCanvas && baseGrassCanvas !== grassCanvas) {
    const baseGrassUrl = imgLikeToDataUrl(baseGrassCanvas);
    if (baseGrassUrl) {
      pushItem(
        {
          id: 'live:grass-base',
          label: 'Grass Base Sheet',
          category: 'Studio Live',
          sublabel: 'Base Sheet',
          dataUrl: baseGrassUrl,
        },
        'live'
      );
      pushAtlasPieces(baseGrassAtlas, 'live:grass-base', 'Grass Piece', 'Studio Live', 'live');
    }
  }

  const leafAtlas = state.atlas.leaf;
  const baseLeafAtlas = state.base.leaf;
  const leafCanvas = leafAtlas?.canvas;
  const baseLeafCanvas = baseLeafAtlas?.canvas;
  const leafIsClump = Boolean(baseLeafCanvas && leafCanvas && baseLeafCanvas !== leafCanvas);
  const leafUrl = imgLikeToDataUrl(leafCanvas);
  if (leafUrl) {
    pushItem(
      {
        id: 'live:leaf',
        label: leafIsClump ? 'Leaf Clump' : 'Leaf Atlas',
        category: 'Studio Live',
        sublabel: leafIsClump ? 'Live Clump' : 'Live Atlas',
        dataUrl: leafUrl,
      },
      'live'
    );
    pushAtlasPieces(
      leafAtlas,
      'live:leaf',
      leafIsClump ? 'Leaf Clump' : 'Leaf Piece',
      'Studio Live',
      'live'
    );
  }
  if (baseLeafCanvas && baseLeafCanvas !== leafCanvas) {
    const baseLeafUrl = imgLikeToDataUrl(baseLeafCanvas);
    if (baseLeafUrl) {
      pushItem(
        {
          id: 'live:leaf-base',
          label: 'Leaf Base Sheet',
          category: 'Studio Live',
          sublabel: 'Base Sheet',
          dataUrl: baseLeafUrl,
        },
        'live'
      );
      pushAtlasPieces(baseLeafAtlas, 'live:leaf-base', 'Leaf Piece', 'Studio Live', 'live');
    }
  }

  const barkUrl = ed.images.bark || imgLikeToDataUrl(state.bark?.image);
  if (barkUrl) {
    pushItem(
      {
        id: 'live:bark',
        label: 'Active Bark',
        category: 'Studio Live',
        sublabel: ed.images.bark ? 'Custom Bark' : P.tBarkStyle,
        dataUrl: barkUrl,
      },
      'live'
    );
  }

  const rockUrl = ed.images.rock || imgLikeToDataUrl(state.rockTex?.image);
  if (rockUrl) {
    pushItem(
      {
        id: 'live:rock',
        label: 'Active Rock',
        category: 'Studio Live',
        sublabel: ed.images.rock ? 'Custom Rock' : 'Procedural Rock',
        dataUrl: rockUrl,
      },
      'live'
    );
  }

  const solidLeafUrl = imgLikeToDataUrl((state.solidLeafTex || state.skirtTex)?.image);
  if (solidLeafUrl) {
    pushItem(
      {
        id: 'live:solid-leaf',
        label: 'Active Foliage Texture',
        category: 'Studio Live',
        sublabel: state.solidLeafTex ? 'Custom Foliage' : P.tLeafSheet,
        dataUrl: solidLeafUrl,
      },
      'live'
    );
  }

  const solidGrassUrl = imgLikeToDataUrl(state.solidGrassTex?.image);
  if (solidGrassUrl) {
    pushItem(
      {
        id: 'live:solid-grass',
        label: 'Active Grass Texture',
        category: 'Studio Live',
        sublabel: state.grassCustom ? 'Custom Grass' : 'Procedural Grass',
        dataUrl: solidGrassUrl,
      },
      'live'
    );
  }

  const snowUrl = imgLikeToDataUrl(state.snowTex?.image);
  if (snowUrl) {
    pushItem(
      {
        id: 'live:snow',
        label: 'Active Snow',
        category: 'Studio Live',
        sublabel: 'Custom Snow',
        dataUrl: snowUrl,
      },
      'live'
    );
  }

  const fruitUrl = imgLikeToDataUrl(state.fruitTex?.image);
  if (fruitUrl) {
    pushItem(
      {
        id: 'live:fruit',
        label: 'Active Fruit / Blossom',
        category: 'Studio Live',
        sublabel: 'Custom Fruit',
        dataUrl: fruitUrl,
      },
      'live'
    );
  }

  const mossUrl = imgLikeToDataUrl(state.mossTex?.image);
  if (mossUrl) {
    pushItem(
      {
        id: 'live:moss',
        label: 'Active Rock Moss',
        category: 'Studio Live',
        sublabel: 'Custom Moss',
        dataUrl: mossUrl,
      },
      'live'
    );
  }

  if (opts.includeRender) {
    try {
      const renderUrl = makeThumb();
      if (renderUrl) {
        pushItem(
          {
            id: 'live:render',
            label: 'Studio 3D Render',
            category: 'Studio Live',
            sublabel: P.name || P.mode,
            dataUrl: renderUrl,
          },
          'live'
        );
      }
    } catch {}
  }

  const mapLabels: [keyof AssetImages, string][] = [
    ['grass', 'Grass Atlas'],
    ['grassNormal', 'Grass Normal'],
    ['grassRoughness', 'Grass Roughness'],
    ['grassAo', 'Grass AO'],
    ['leaf', 'Leaf Atlas'],
    ['leafNormal', 'Leaf Normal'],
    ['leafRoughness', 'Leaf Roughness'],
    ['leafAo', 'Leaf AO'],
    ['bark', 'Bark Albedo'],
    ['barkNormal', 'Bark Normal'],
    ['barkRoughness', 'Bark Roughness'],
    ['barkAo', 'Bark AO'],
    ['rock', 'Rock Albedo'],
    ['rockNormal', 'Rock Normal'],
    ['rockRoughness', 'Rock Roughness'],
    ['rockAo', 'Rock AO'],
    ['core', 'Canopy Core'],
    ['coreNormal', 'Core Normal'],
    ['coreRoughness', 'Core Roughness'],
    ['coreAo', 'Core AO'],
    ['snow', 'Snow Albedo'],
    ['snowNormal', 'Snow Normal'],
    ['snowRoughness', 'Snow Roughness'],
    ['snowAo', 'Snow AO'],
    ['fruit', 'Fruit Albedo'],
    ['fruitNormal', 'Fruit Normal'],
    ['fruitRoughness', 'Fruit Roughness'],
    ['fruitAo', 'Fruit AO'],
    ['moss', 'Moss Albedo'],
    ['mossNormal', 'Moss Normal'],
    ['mossRoughness', 'Moss Roughness'],
    ['mossAo', 'Moss AO'],
  ];
  const knownImageKeys = new Set<string>(mapLabels.map(([k]) => String(k)));

  for (const a of lib.assets.values()) {
    if ((a.projectId || 'default') !== lib.projectId) continue;
    const assetName = a.name || 'Asset';
    if (a.thumb) {
      pushItem(
        {
          id: `asset-render:${a.id}`,
          label: assetName,
          category: 'Asset Render',
          sublabel: a.mode,
          dataUrl: a.thumb,
        },
        a.id
      );
    }
    if (a.images) {
      for (const [key, mapLabel] of mapLabels) {
        const url = a.images[key];
        if (url) {
          pushItem(
            {
              id: `asset-map:${a.id}:${String(key)}`,
              label: `${assetName} — ${mapLabel}`,
              category: 'Asset Map',
              sublabel: mapLabel,
              dataUrl: url,
            },
            a.id
          );
        }
      }
      for (const [key, url] of Object.entries(a.images)) {
        if (!url || knownImageKeys.has(key) || key === 'leafMesh') continue;
        pushItem(
          {
            id: `asset-map:${a.id}:${key}`,
            label: `${assetName} — ${key}`,
            category: 'Asset Map',
            sublabel: key,
            dataUrl: url,
          },
          a.id
        );
      }
    }

    const prm = { ...P0, ...a.params, mode: a.mode, style: a.style } as ForgeParams;
    const rt = a.id === ed.id ? null : runtimes.get(a.id);

    if (a.mode === 'grass') {
      const assetBaseGrass = a.id === ed.id ? state.base.grass : rt?.baseGrass;
      const assetGrass = a.id === ed.id ? state.atlas.grass : rt?.grass;

      if (!a.images?.grass) {
        const builtinGrass = getBuiltinGrassEntry();
        const sheetUrl = imgLikeToDataUrl(assetBaseGrass?.canvas) || builtinGrass.fullUrl;
        if (sheetUrl) {
          pushItem(
            {
              id: `asset-map:${a.id}:grass-sheet`,
              label: `${assetName} — Grass Sheet`,
              category: 'Asset Map',
              sublabel: 'Grass Sheet',
              dataUrl: sheetUrl,
            },
            a.id
          );
        }
        if (assetBaseGrass) {
          pushAtlasPieces(assetBaseGrass, `asset-map:${a.id}:grass-sheet`, `${assetName} — Grass Piece`, 'Asset Map', a.id);
        } else {
          pushEntryPieces(builtinGrass.pieces, `asset-map:${a.id}:grass-sheet`, `${assetName} — Grass Piece`, 'Asset Map', a.id);
        }
      } else if (assetBaseGrass) {
        pushAtlasPieces(assetBaseGrass, `asset-map:${a.id}:grass-sheet`, `${assetName} — Grass Piece`, 'Asset Map', a.id);
      } else if (a.id !== ed.id && !rt && !rtPromises.has(a.id)) {
        void ensureRuntime(a).then(
          () => notify(),
          () => {}
        );
      }

      if (prm.clumpOn) {
        let clumpUrl = '';
        let clumpPieces: AtlasImagePiece[] | null = null;
        let clumpAtlas: Atlas | null = null;
        if (assetGrass && assetGrass !== assetBaseGrass) {
          clumpAtlas = assetGrass;
          clumpUrl = imgLikeToDataUrl(assetGrass.canvas);
        } else if (!a.images?.grass) {
          const base = makeGrassAtlas();
          try {
            const clumpEntry = buildAssetClumpEntry(a, prm, base);
            clumpUrl = clumpEntry.fullUrl;
            clumpPieces = clumpEntry.pieces;
          } finally {
            base.tex?.dispose();
          }
        } else if (a.id !== ed.id && !rt && !rtPromises.has(a.id)) {
          void ensureRuntime(a).then(
            () => notify(),
            () => {}
          );
        }
        if (clumpUrl) {
          pushItem(
            {
              id: `asset-map:${a.id}:grass-clump`,
              label: `${assetName} — Grass Clump`,
              category: 'Asset Map',
              sublabel: 'Grass Clump',
              dataUrl: clumpUrl,
            },
            a.id
          );
          if (clumpAtlas) {
            pushAtlasPieces(clumpAtlas, `asset-map:${a.id}:grass-clump`, `${assetName} — Grass Clump`, 'Asset Map', a.id);
          } else if (clumpPieces) {
            pushEntryPieces(clumpPieces, `asset-map:${a.id}:grass-clump`, `${assetName} — Grass Clump`, 'Asset Map', a.id);
          }
        }
      }
    } else if (a.mode === 'bush' || a.mode === 'tree') {
      const lk = prm.tLeafSheet || 'broad';
      const assetBaseLeaf = a.id === ed.id ? state.base.leaf : rt?.baseLeaf;
      const assetLeaf = a.id === ed.id ? state.atlas.leaf : rt?.leaf;

      if (!a.images?.leaf) {
        const builtinLeaf = getBuiltinLeafEntry(lk);
        const leafSheetUrl = imgLikeToDataUrl(assetBaseLeaf?.canvas) || builtinLeaf.fullUrl;
        if (leafSheetUrl) {
          pushItem(
            {
              id: `asset-map:${a.id}:leaf-sheet`,
              label: `${assetName} — Leaf Sheet (${lk})`,
              category: 'Asset Map',
              sublabel: `Leaf Sheet (${lk})`,
              dataUrl: leafSheetUrl,
            },
            a.id
          );
        }
        if (assetBaseLeaf) {
          pushAtlasPieces(assetBaseLeaf, `asset-map:${a.id}:leaf-sheet`, `${assetName} — Leaf Piece`, 'Asset Map', a.id);
        } else {
          pushEntryPieces(builtinLeaf.pieces, `asset-map:${a.id}:leaf-sheet`, `${assetName} — Leaf Piece`, 'Asset Map', a.id);
        }
      } else if (assetBaseLeaf) {
        pushAtlasPieces(assetBaseLeaf, `asset-map:${a.id}:leaf-sheet`, `${assetName} — Leaf Piece`, 'Asset Map', a.id);
      } else if (a.id !== ed.id && !rt && !rtPromises.has(a.id)) {
        void ensureRuntime(a).then(
          () => notify(),
          () => {}
        );
      }

      if (prm.clumpOn) {
        let clumpUrl = '';
        let clumpPieces: AtlasImagePiece[] | null = null;
        let clumpAtlas: Atlas | null = null;
        if (assetLeaf && assetLeaf !== assetBaseLeaf) {
          clumpAtlas = assetLeaf;
          clumpUrl = imgLikeToDataUrl(assetLeaf.canvas);
        } else if (!a.images?.leaf) {
          const base = makeLeafAtlas(lk);
          try {
            const clumpEntry = buildAssetClumpEntry(a, prm, base);
            clumpUrl = clumpEntry.fullUrl;
            clumpPieces = clumpEntry.pieces;
          } finally {
            base.tex?.dispose();
          }
        } else if (a.id !== ed.id && !rt && !rtPromises.has(a.id)) {
          void ensureRuntime(a).then(
            () => notify(),
            () => {}
          );
        }
        if (clumpUrl) {
          pushItem(
            {
              id: `asset-map:${a.id}:leaf-clump`,
              label: `${assetName} — Leaf Clump`,
              category: 'Asset Map',
              sublabel: 'Leaf Clump',
              dataUrl: clumpUrl,
            },
            a.id
          );
          if (clumpAtlas) {
            pushAtlasPieces(clumpAtlas, `asset-map:${a.id}:leaf-clump`, `${assetName} — Leaf Clump`, 'Asset Map', a.id);
          } else if (clumpPieces) {
            pushEntryPieces(clumpPieces, `asset-map:${a.id}:leaf-clump`, `${assetName} — Leaf Clump`, 'Asset Map', a.id);
          }
        }
      }
      if (a.mode === 'tree' && !a.images?.bark) {
        const barkStyle = prm.tBarkStyle || 'brown';
        const procBarkUrl = imgLikeToDataUrl(rt?.bark?.image) || getBuiltinBarkDataUrl(barkStyle);
        if (procBarkUrl) {
          pushItem(
            {
              id: `asset-map:${a.id}:bark-proc`,
              label: `${assetName} — Bark (${barkStyle})`,
              category: 'Asset Map',
              sublabel: `Bark (${barkStyle})`,
              dataUrl: procBarkUrl,
            },
            a.id
          );
        }
      }
    } else if (a.mode === 'rock' && !a.images?.rock) {
      const procRockUrl = imgLikeToDataUrl(rt?.rockTex?.image) || getBuiltinRockDataUrl();
      if (procRockUrl) {
        pushItem(
          {
            id: `asset-map:${a.id}:rock-proc`,
            label: `${assetName} — Rock Texture`,
            category: 'Asset Map',
            sublabel: 'Procedural Rock',
            dataUrl: procRockUrl,
          },
          a.id
        );
      }
    }
  }

  const builtinGrass = getBuiltinGrassEntry();
  if (builtinGrass.fullUrl) {
    pushItem(
      {
        id: 'builtin:grass',
        label: 'Grass Blades',
        category: 'Built-in',
        sublabel: 'Built-in Sheet',
        dataUrl: builtinGrass.fullUrl,
      },
      'builtin'
    );
    pushEntryPieces(builtinGrass.pieces, 'builtin:grass', 'Grass Blade', 'Built-in', 'builtin');
  }

  const builtinLeafEntries: ['broad' | 'small' | 'needles' | 'frond' | 'bamboo' | 'fan', string][] = [
    ['broad', 'Leaf: Broad'],
    ['small', 'Leaf: Small'],
    ['needles', 'Leaf: Needles'],
    ['frond', 'Leaf: Frond'],
    ['bamboo', 'Leaf: Bamboo'],
    ['fan', 'Leaf: Fan palm'],
  ];
  for (const [kind, label] of builtinLeafEntries) {
    const entry = getBuiltinLeafEntry(kind);
    if (entry.fullUrl) {
      pushItem(
        {
          id: `builtin:leaf:${kind}`,
          label,
          category: 'Built-in',
          sublabel: 'Built-in Sheet',
          dataUrl: entry.fullUrl,
        },
        'builtin'
      );
      pushEntryPieces(entry.pieces, `builtin:leaf:${kind}`, label, 'Built-in', 'builtin');
    }
  }

  const builtinBarkEntries: ['brown' | 'dark' | 'birch' | 'pine' | 'palm' | 'bamboo', string][] = [
    ['brown', 'Bark: Brown'],
    ['dark', 'Bark: Dark'],
    ['birch', 'Bark: Birch'],
    ['pine', 'Bark: Pine'],
    ['palm', 'Bark: Palm'],
    ['bamboo', 'Bark: Bamboo'],
  ];
  for (const [style, label] of builtinBarkEntries) {
    const url = getBuiltinBarkDataUrl(style);
    if (url) {
      pushItem(
        {
          id: `builtin:bark:${style}`,
          label,
          category: 'Built-in',
          sublabel: 'Built-in Bark',
          dataUrl: url,
        },
        'builtin'
      );
    }
  }

  const builtinRockUrl = getBuiltinRockDataUrl();
  if (builtinRockUrl) {
    pushItem(
      {
        id: 'builtin:rock',
        label: 'Rock Procedural',
        category: 'Built-in',
        sublabel: 'Built-in Rock',
        dataUrl: builtinRockUrl,
      },
      'builtin'
    );
  }

  return out;
}

export async function splitDataUrlIntoPieces(dataUrl: string): Promise<StudioImageItem[]> {
  if (!dataUrl) return [];
  const img = await loadDataImage(dataUrl);
  const r = splitImage(img, {
    forceKey: P0.forceKey,
    tolerance: P0.tolerance,
    softness: P0.softness,
    split: true,
    merge: P0.merge,
    minSize: P0.minSize,
  });
  const atlas = makeAtlas('split', r.W, r.H, r.data, r.pieces, img, r.hasAlpha);
  try {
    const items: StudioImageItem[] = [];
    for (let i = 0; i < atlas.pieces.length; i++) {
      const piece = atlas.pieces[i];
      const pieceUrl = atlasPieceToDataUrl(atlas, piece);
      if (!pieceUrl) continue;
      const w = Math.max(1, piece.x1 - piece.x0);
      const h = Math.max(1, piece.y1 - piece.y0);
      items.push({
        id: `split-piece:${i}`,
        label: `Piece ${i + 1}`,
        category: 'Sprite Pieces',
        sublabel: `${w}×${h}`,
        dataUrl: pieceUrl,
        isPiece: true,
      });
    }
    return items;
  } finally {
    atlas.tex?.dispose();
  }
}

export function createTextureFromImage(name: string, dataUrl: string): TextureGraphRecord {
  const nodes: TextureGraphNode[] = [
    createTextureNode('image', { x: 40, y: 200 }, { src: dataUrl, fit: 'cover', channel: 'rgb', repeat: 1 }, 'n_img'),
    createTextureNode('make_tileable', { x: 340, y: 200 }, { mode: 'blend', blendWidth: 0.25, offset: 0.5 }, 'n_tile'),
    createTextureNode('normal', { x: 640, y: 180 }, { strength: 4.5, invertY: 'no' }, 'n_normal'),
    createTextureNode('levels', { x: 640, y: 400 }, { inMin: 0.05, inMax: 0.95, gamma: 1.0, outMin: 0.45, outMax: 0.9 }, 'n_rough'),
    createTextureNode('ao', { x: 640, y: 620 }, { radius: 8, strength: 1.2 }, 'n_ao'),
    createTextureNode('output', { x: 960, y: 220 }, {}, 'n_out'),
  ];
  const edges: TextureGraphEdge[] = [
    { id: 'e_n_img_out__n_tile_in', source: 'n_img', sourceHandle: 'out', target: 'n_tile', targetHandle: 'in' },
    { id: 'e_n_tile_out__n_out_albedo', source: 'n_tile', sourceHandle: 'out', target: 'n_out', targetHandle: 'albedo' },
    { id: 'e_n_tile_out__n_normal_in', source: 'n_tile', sourceHandle: 'out', target: 'n_normal', targetHandle: 'in' },
    { id: 'e_n_tile_out__n_rough_in', source: 'n_tile', sourceHandle: 'out', target: 'n_rough', targetHandle: 'in' },
    { id: 'e_n_tile_out__n_ao_in', source: 'n_tile', sourceHandle: 'out', target: 'n_ao', targetHandle: 'in' },
    { id: 'e_n_tile_out__n_out_height', source: 'n_tile', sourceHandle: 'out', target: 'n_out', targetHandle: 'height' },
    { id: 'e_n_normal_out__n_out_normal', source: 'n_normal', sourceHandle: 'out', target: 'n_out', targetHandle: 'normal' },
    { id: 'e_n_rough_out__n_out_roughness', source: 'n_rough', sourceHandle: 'out', target: 'n_out', targetHandle: 'roughness' },
    { id: 'e_n_ao_out__n_out_ao', source: 'n_ao', sourceHandle: 'out', target: 'n_out', targetHandle: 'ao' },
  ];
  const now = Date.now();
  const rec: TextureGraphRecord = {
    id: uid(),
    projectId: lib.projectId,
    name: (name && String(name).trim()) || 'Image Texture',
    nodes,
    edges,
    thumb: dataUrl || null,
    created: now,
    updated: now,
  };
  void preloadGraphImages(nodes);
  return saveTexture(rec);
}

export const groupOfAsset = (assetId: string): GroupRecord | null => {
  for (const g of lib.groups.values()) if (g.members.some((m) => m.assetId === assetId)) return g;
  return null;
};

export function createGroup(name = 'New group') {
  const g: GroupRecord = { id: uid(), projectId: lib.projectId, name, members: [], arrange: 'row' };
  lib.groups.set(g.id, g);
  persist('groups', g);
  notify();
  return g.id;
}

export function renameGroup(id: string, name: string) {
  const g = lib.groups.get(id);
  name = String(name).trim();
  if (!g || !name) return;
  g.name = name;
  persist('groups', g);
  notify();
}

export async function deleteGroup(id: string) {
  if (groupMode && groupMode.group.id === id) closeGroup();
  lib.groups.delete(id);
  unpersist('groups', id);
  notify();
}

export async function addToGroup(gid: string | undefined, assetId: string) {
  const g = lib.groups.get(gid || (groupMode ? groupMode.group.id : ''));
  const a = lib.assets.get(assetId);
  if (!g || !a) return false;
  if (g.members.some((m) => m.assetId === assetId)) return false;
  for (const og of lib.groups.values()) {
    if (og.id !== g.id && og.members.some((m) => m.assetId === assetId)) {
      og.members = og.members.filter((m) => m.assetId !== assetId);
      persist('groups', og);
      if (groupMode && groupMode.group === og) await composeGroup({ relayout: true, frame: true });
    }
  }
  if (a.projectId !== g.projectId) {
    a.projectId = g.projectId;
    persist('assets', a);
  }
  g.members.push({ assetId, x: 0, z: 0, rotY: 0, placed: false });
  persist('groups', g);
  if (groupMode && groupMode.group === g) await composeGroup({ relayout: true, frame: true });
  notify();
  return true;
}

export async function removeFromGroup(gid: string, assetId: string) {
  const g = lib.groups.get(gid);
  if (!g) return;
  g.members = g.members.filter((m) => m.assetId !== assetId);
  persist('groups', g);
  if (groupMode && groupMode.group === g) await composeGroup({ relayout: true, frame: true });
  notify();
}

function measureItem(it: { wrap: THREE.Group; obj: THREE.Object3D; size?: { x: number; z: number }; c?: { x: number; z: number } }) {
  it.wrap.position.set(0, 0, 0);
  it.wrap.rotation.set(0, 0, 0);
  it.wrap.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(it.obj);
  if (b.isEmpty()) {
    it.size = { x: 0.5, z: 0.5 };
    it.c = { x: 0, z: 0 };
    return;
  }
  const s = b.getSize(V());
  const c = b.getCenter(V());
  it.size = { x: Math.max(0.05, s.x), z: Math.max(0.05, s.z) };
  it.c = { x: c.x, z: c.z };
}

function layoutGroup(gm: GroupModeState, mode: ArrangeMode) {
  const g = gm.group;
  const items = g.members.map((m) => ({ m, it: gm.items.get(m.assetId)! })).filter((e) => e.it);
  const n = items.length;
  if (!n) return;
  items.forEach((e) => measureItem(e.it));
  const avg = items.reduce((t, e) => t + Math.max(e.it.size!.x, e.it.size!.z), 0) / n;
  const gap = Math.max(0.35, avg * 0.14);
  const slots: { x: number; z: number; rot: number }[] = [];
  if (mode === 'grid') {
    const cols = Math.ceil(Math.sqrt(n));
    const rows = Math.ceil(n / cols);
    const cell = Math.max(...items.map((e) => Math.max(e.it.size!.x, e.it.size!.z))) + gap;
    items.forEach((_, i) => slots.push({ x: ((i % cols) - (cols - 1) / 2) * cell, z: (Math.floor(i / cols) - (rows - 1) / 2) * cell, rot: 0 }));
  } else if (mode === 'scatter') {
    const rng = new RNG(Array.from(g.id).reduce((t, ch) => (t * 31 + ch.charCodeAt(0)) | 0, 7) + n * 101 + (g.scatterSeed || 0));
    const rad = items.map((e) => Math.hypot(e.it.size!.x, e.it.size!.z) * 0.4);
    let R = Math.sqrt(rad.reduce((t, r) => t + r * r, 0)) * 2.1 + 0.6;
    const order = items.map((_, i) => i).sort((a, b) => rad[b] - rad[a]);
    const placed: { x: number; z: number; r: number }[] = [];
    for (const i of order) {
      let ok: { x: number; z: number } | null = null;
      for (let tries = 0; tries < 400 && !ok; tries++) {
        if (tries && tries % 60 === 0) R *= 1.12;
        const a = rng.next() * Math.PI * 2;
        const r = Math.sqrt(rng.next()) * R;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        if (placed.every((p) => Math.hypot(p.x - x, p.z - z) >= p.r + rad[i] + 0.2)) ok = { x, z };
      }
      if (!ok) ok = { x: R * 1.2, z: 0 };
      placed.push({ ...ok, r: rad[i] });
      slots[i] = { x: ok.x, z: ok.z, rot: rng.next() * Math.PI * 2 };
    }
  } else {
    const total = items.reduce((t, e) => t + e.it.size!.x, 0) + gap * (n - 1);
    let cur = -total / 2;
    items.forEach((e) => {
      slots.push({ x: cur + e.it.size!.x / 2, z: 0, rot: 0 });
      cur += e.it.size!.x + gap;
    });
  }
  items.forEach((e, i) => {
    const s = slots[i];
    const cs = Math.cos(s.rot);
    const sn = Math.sin(s.rot);
    const ox = e.it.c!.x * cs + e.it.c!.z * sn;
    const oz = -e.it.c!.x * sn + e.it.c!.z * cs;
    e.m.x = s.x - ox;
    e.m.z = s.z - oz;
    e.m.rotY = s.rot;
    e.m.placed = true;
  });
}

function placeItems(gm: GroupModeState) {
  for (const m of gm.group.members) {
    const it = gm.items.get(m.assetId);
    if (!it) continue;
    it.wrap.position.set(m.x || 0, 0, m.z || 0);
    it.wrap.rotation.set(0, m.rotY || 0, 0);
  }
  groupRoot.updateMatrixWorld(true);
}

function updateMemberBox(it: { wrap: THREE.Group; member: { assetId: string } } | undefined) {
  if (!groupMode || !it || it.member.assetId !== ed.id) return;
  it.wrap.updateMatrixWorld(true);
  selBox.box.setFromObject(it.wrap);
  selBox.box.expandByScalar(0.04);
  selBox.visible = true;
  selBox.updateMatrixWorld(true);
}

export async function composeGroup({ frame: fr = false, relayout = false }: { frame?: boolean; relayout?: boolean } = {}) {
  hideCompare();
  const gm = groupMode;
  if (!gm) return;
  const g = gm.group;
  const members = g.members.filter((m) => lib.assets.has(m.assetId));
  if (members.length !== g.members.length) {
    g.members = members;
    persist('groups', g);
  }
  if (members.length && !members.some((m) => m.assetId === ed.id)) {
    for (const m of members) {
      if ((await loadAsset(m.assetId, { keepView: true })) || groupMode !== gm) break;
    }
  }
  for (const m of members) {
    const a = lib.assets.get(m.assetId);
    if (a && m.assetId !== ed.id) {
      try {
        await ensureRuntime(a);
      } catch (err: any) {
        note(err.message || String(err));
      }
    }
  }
  if (groupMode !== gm) return;
  const live = members.filter((m) => lib.assets.has(m.assetId) && (m.assetId === ed.id || runtimes.has(m.assetId)));
  if (ed.id) captureRT(ed.id);
  const hadItems = gm.items.size > 0;
  for (const it of gm.items.values()) {
    groupRoot.remove(it.wrap);
    disposeObj(it.obj);
  }
  gm.items.clear();
  if (live.length) {
    dropSceneCurrent();
    if (!groupRoot.parent) scene.add(groupRoot);
  } else {
    scene.remove(groupRoot);
    selBox.visible = false;
  }
  for (const m of live) {
    const wrap = new THREE.Group();
    wrap.userData.assetId = m.assetId;
    let obj: THREE.Group | null;
    if (m.assetId === ed.id) {
      syncMaterials();
      obj = buildObject(P.previewLod);
      current = obj;
    } else {
      obj = buildAssetObject(lib.assets.get(m.assetId)!, P.previewLod);
    }
    if (!obj) continue;
    fxApply(obj);
    wrap.add(obj);
    groupRoot.add(wrap);
    gm.items.set(m.assetId, { wrap, obj, member: m, tris: stats(obj).tris });
  }
  if (live.length) {
    if (relayout || live.some((m) => !m.placed)) {
      layoutGroup(gm, g.arrange);
      persist('groups', g);
    } else {
      gm.items.forEach(measureItem);
    }
    placeItems(gm);
    applyViewMode(groupRoot);
    gm.items.forEach(updateMemberBox);
    if (fr) frame();
  } else {
    if (hadItems && current && current.parent !== scene) current = null;
    rebuild(true);
  }
  if (current) {
    const st = stats(current);
    updateStats(st);
    clearTimeout(lodTimer);
    lodTimer = setTimeout(() => lodStats(st.tris), 350);
  }
  trimRuntimes();
  notify();
}

export async function openGroup(gid: string) {
  const g = lib.groups.get(gid);
  if (!g) return false;
  flushSave();
  if (groupMode && groupMode.group === g) return true;
  if (groupMode) closeGroup(true);
  loadTok++;
  groupMode = { group: g, items: new Map() };
  notify();
  await composeGroup({ frame: true });
  return true;
}

export function closeGroup(silent?: boolean) {
  if (!groupMode) return;
  if (scatterMode) exitScatter();
  flushSave();
  loadTok++;
  for (const it of groupMode.items.values()) {
    groupRoot.remove(it.wrap);
    disposeObj(it.obj);
  }
  scene.remove(groupRoot);
  selBox.visible = false;
  groupMode = null;
  // An asset edited outside the group (e.g. while the group was empty) sits in the scene itself: drop it too, or it stays behind.
  dropSceneCurrent();
  current = null;
  if (!silent) {
    needFrame = true;
    rebuild(true);
    trimRuntimes();
  }
  notify();
}

export async function selectMember(id: string) {
  if (!groupMode || id === ed.id || !groupMode.items.has(id)) return;
  const prev = ed.id;
  const prevItem = prev ? groupMode.items.get(prev) : undefined;
  const gm = groupMode;
  if (!(await loadAsset(id, { keepView: true })) || groupMode !== gm) return;
  if (prev && prevItem && gm.items.get(prev) === prevItem && lib.assets.has(prev)) {
    const old = prevItem.obj;
    const nu = buildAssetObject(lib.assets.get(prev)!, P.previewLod);
    if (nu) {
      prevItem.wrap.remove(old);
      disposeObj(old);
      fxApply(nu);
      prevItem.wrap.add(nu);
      prevItem.obj = nu;
      applyViewMode(nu);
      prevItem.tris = stats(nu).tris;
    }
  }
  groupMode.items.forEach(updateMemberBox);
  notify();
}

export function setArrange(mode: ArrangeMode) {
  if (!groupMode) return;
  const g = groupMode.group;
  if (mode === g.arrange && mode === 'scatter') g.scatterSeed = (g.scatterSeed || 0) + 1;
  g.arrange = mode;
  layoutGroup(groupMode, mode);
  placeItems(groupMode);
  persist('groups', g);
  groupMode.items.forEach(updateMemberBox);
  frame();
  notify();
}

export async function exportGroupFiles() {
  if (!groupMode) return [];
  flushSave();
  const all: { name: string; data: Uint8Array }[] = [];
  let i = 0;
  for (const m of groupMode.group.members) {
    const a = lib.assets.get(m.assetId);
    if (!a) continue;
    i++;
    const files = await withAsset(a, () => exportFiles());
    files.forEach((f) => all.push({ name: String(i).padStart(2, '0') + '_' + f.name, data: f.data }));
  }
  return all;
}

export async function exportGroup(doDownload = true) {
  if (!groupMode) return null;
  busy(true);
  try {
    const files = await exportGroupFiles();
    if (doDownload && files.length) deliver(files, safeName(groupMode.group.name) + '_group.zip');
    return files;
  } catch (err: any) {
    note('Export failed: ' + err.message);
    return null;
  } finally {
    busy(false);
  }
}

export async function clickAsset(id: string) {
  if (scatterMode && scatterMode.layers.has(id)) {
    scSelect(id);
    return true;
  }
  if (groupMode) {
    if (groupMode.items.has(id)) return selectMember(id);
    closeGroup();
  }
  return loadAsset(id);
}

export function setPreviewLod(i: number) {
  if (i >= P.lodCount || P.previewLod === i) return;
  P.previewLod = i;
  notify();
  if (groupMode) composeGroup({});
  else schedule(true);
}

/* ====================================================================
   INSPECTOR SCHEMA & ACTIONS
   ==================================================================== */
export const isRock = () => P.mode === 'rock';
export const isNodes = () => P.mode === 'nodes';
export const isSolid = () => P.style !== 'cards';
export const isTree = () => P.mode === 'tree';
export const isPalm = () => P.tKind === 'palm';
export const imgShow = () => !isRock() && !isNodes() && !isSolid();
export const rockShow = () => isRock();
export const realRock = () => rockStyle() === 'real';

const SL = (key: string, label: string, min: number, max: number, step: number, o: Partial<ControlDef> = {}): ControlDef => ({
  t: 's',
  key,
  label,
  min,
  max,
  step,
  ...o,
});
const BO = (key: string, label: string, o: Partial<ControlDef> = {}): ControlDef => ({ t: 'b', key, label, ...o });
const OP = (key: string, label: string, opts: Record<string, any>, o: Partial<ControlDef> = {}): ControlDef => ({
  t: 'o',
  key,
  label,
  opts,
  ...o,
});
const CO = (key: string, label: string, o: Partial<ControlDef> = {}): ControlDef => ({ t: 'c', key, label, ...o });
const AC = (key: string, label: string, fn: () => any, o: Partial<ControlDef> = {}): ControlDef => ({ t: 'a', key, label, fn, ...o });
const CV = (key: string, label: string, o: Partial<ControlDef> = {}): ControlDef => ({ t: 'k', key, label, ...o });
const IN = (key: string, label: string, o: Partial<ControlDef> = {}): ControlDef => ({ t: 'i', key, label, ...o });

export const pieceRe = () => pieceChanged();
export const clumpRe = () => {
  busy(true);
  setTimeout(() => {
    try {
      applyClumps();
      schedule();
    } finally {
      busy(false);
    }
  }, 20);
};
export const clumpShow = () => imgShow() && P.clumpOn;
export const clumpCustom = () => {
  uiState.clumpPreset = 'Custom';
  clumpRe();
};
export function clumpToggle(on: boolean) {
  if (on) {
    stripView = 'clumps';
    if (P.mode === 'grass') P.gUseAspect = true;
  }
  notify();
  clumpRe();
}

/** UI requests the engine raises (dialogs the React side opens). */
export const uiEvents = new EventTarget();

/** The current tree seen from the front, for drawing branches over it: polylines (x, y) per branch, with their level. */
export function sketchReference() {
  const t = genTree(new RNG(P.seed));
  return t.branches.map((b) => ({ level: b.level, pts: b.pts.map((q) => [q.x, q.y] as [number, number]), r: b.rad[0] }));
}

/** Replaces the drawn branches (an undoable edit). */
export function setSketch(strokes: number[][]) {
  P.tSketch = strokes.map((f) => f.map((v) => Math.round(v * 1000) / 1000));
  onEdited();
  schedule();
  notify();
}

/** Use a GLB (bytes) as the leaf model on every leaf card. */
export async function setLeafMesh(buf: ArrayBuffer, opts: { drawn?: boolean } = {}) {
  try {
    const m = await parseLeafGLB(buf);
    if (state.leafMesh) disposeLeafMesh(state.leafMesh);
    state.leafMesh = m;
    ed.images.leafMesh = m.url;
    P.cShape = 'mesh';
    if (opts.drawn) Object.assign(P, { cMeshAxis: 'y', cMeshFlip: false });
    captureRT(ed.id);
    onEdited();
    schedule();
    note(`Leaf model: ${m.tris} triangles per leaf`);
  } catch (err: any) {
    note(err.message || String(err));
  }
}

/** Drawn leaf as a 3D blade: saved as a GLB like an imported one. */
export async function setLeafMeshFrom(obj: THREE.Object3D) {
  await setLeafMesh(await meshToGLB(obj), { drawn: true });
}

/** Drawn leaf as the foliage texture (leaf or grass sheet, by mode). */
export async function setDrawnSheet(url: string) {
  const img = await loadDataImage(url);
  const k = atlasKey();
  await setSheet(img, 'drawn leaf');
  ed.images[k] = url;
  dropTexLink(k);
  if (P.cShape === 'mesh') P.cShape = 'quad';
  onEdited();
}

export const curPiece = (): Piece | undefined => {
  const a = stripAtlas();
  return a.pieces[clamp(a.sel, 0, a.pieces.length - 1)];
};

export const actions = {
  loadCard: () => pickImageFile((f) => handleFile(f)),
  importLeafMesh: () => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.glb,model/gltf-binary';
    inp.onchange = () => {
      const f = inp.files?.[0];
      if (f) void f.arrayBuffer().then((b) => setLeafMesh(b));
    };
    inp.click();
  },
  loadPlantKit: () => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.glb,model/gltf-binary';
    inp.onchange = () => {
      const f = inp.files?.[0];
      if (f) void f.arrayBuffer().then((b) => importPlantKit(b, f.name));
    };
    inp.click();
  },
  /** Asks once more before the kit leaves the library */
  removeKit: () => {
    if (kitRemoveArmed !== P.kit) {
      kitRemoveArmed = P.kit;
      notify();
      return;
    }
    kitRemoveArmed = '';
    void removePlantKit(P.kit);
  },
  drawLeaf: () => uiEvents.dispatchEvent(new Event('drawLeaf')),
  drawBranches: () => uiEvents.dispatchEvent(new Event('drawBranches')),
  clearLeafMesh: () => {
    disposeLeafMesh(state.leafMesh);
    state.leafMesh = null;
    delete ed.images.leafMesh;
    captureRT(ed.id);
    if (P.cShape === 'mesh') P.cShape = 'quad';
    onEdited();
    schedule();
  },
  loadBark: () => pickImageFile((f) => handleFile(f, true)),
  resetCard: () => {
    const k = atlasKey();
    delete ed.images[k];
    dropTexLink(k);
    if (k === 'leaf') {
      if (state.solidLeafTex) {
        state.solidLeafTex.dispose();
        state.solidLeafTex = null;
      }
      clearLeafPBR();
    } else {
      if (state.solidGrassTex) {
        state.solidGrassTex.dispose();
        state.solidGrassTex = null;
      }
      state.grassCustom = false;
      state.solidGrassBuilt = null;
      clearGrassPBR();
    }
    setBase(k, k === 'leaf' ? makeLeafAtlas(P.tLeafSheet) : makeGrassAtlas());
    notify();
    schedule();
  },
  loadCore: () => {
    pickImageFile(async (f) => {
      try {
        const img = await loadImageFile(f);
        const url = await readDataURL(f);
        setCoreImage(img);
        ed.images.core = url;
        dropTexLink('core');
        onEdited();
      } catch (err: any) {
        note(err.message || String(err));
      }
    });
  },
  resetCore: () => {
    delete ed.images.core;
    dropTexLink('core');
    clearCorePBR();
    if (state.coreTex) state.coreTex.dispose();
    state.coreTex = null;
    onEdited();
    schedule();
    notify();
  },
  loadSnow: () => {
    pickImageFile(async (f) => {
      try {
        const img = await loadImageFile(f);
        const url = await readDataURL(f);
        setSnowImage(img);
        ed.images.snow = url;
        dropTexLink('snow');
        onEdited();
      } catch (err: any) {
        note(err.message || String(err));
      }
    });
  },
  resetSnow: () => {
    delete ed.images.snow;
    dropTexLink('snow');
    clearSnowPBR();
    if (state.snowTex) state.snowTex.dispose();
    state.snowTex = null;
    state.barkBuilt = null;
    state.skirtBuilt = null;
    onEdited();
    syncMaterials();
    schedule();
    notify();
  },
  loadFruit: () => {
    pickImageFile(async (f) => {
      try {
        const img = await loadImageFile(f);
        const url = await readDataURL(f);
        setFruitImage(img);
        ed.images.fruit = url;
        dropTexLink('fruit');
        onEdited();
      } catch (err: any) {
        note(err.message || String(err));
      }
    });
  },
  resetFruit: () => {
    delete ed.images.fruit;
    dropTexLink('fruit');
    clearFruitPBR();
    if (state.fruitTex) state.fruitTex.dispose();
    state.fruitTex = null;
    onEdited();
    syncMaterials();
    schedule();
    notify();
  },
  loadMoss: () => {
    pickImageFile(async (f) => {
      try {
        const img = await loadImageFile(f);
        const url = await readDataURL(f);
        setMossImage(img);
        ed.images.moss = url;
        dropTexLink('moss');
        onEdited();
      } catch (err: any) {
        note(err.message || String(err));
      }
    });
  },
  resetMoss: () => {
    delete ed.images.moss;
    dropTexLink('moss');
    clearMossPBR();
    if (state.mossTex) state.mossTex.dispose();
    state.mossTex = null;
    onEdited();
    syncMaterials();
    schedule();
    notify();
  },
  resetBark: () => {
    delete ed.images.bark;
    dropTexLink('bark');
    clearBarkPBR();
    state.barkCustom = false;
    state.barkBuilt = null;
    schedule();
    notify();
  },
  randomize: () => {
    P.seed = Math.floor(Math.random() * 99999);
    notify();
    schedule();
  },
  reframe: () => frame(),
  exportGLB: () => exportGLB(),
  exportEach: () => exportPiecesSafe(),
  allOn: () => {
    stripAtlas().pieces.forEach((p) => (p.on = true));
    pieceChanged();
  },
  loadRock: () => {
    P.rUseTex = true;
    notify();
    pickImageFile(async (f) => {
      try {
        const img = await loadImageFile(f);
        const url = await readDataURL(f);
        setRockImage(img);
        ed.images.rock = url;
        onEdited();
      } catch (err: any) {
        note(err.message || String(err));
      }
    });
  },
  resetRock: () => {
    delete ed.images.rock;
    dropTexLink('rock');
    clearRockPBR();
    if (state.rockTex) state.rockTex.dispose();
    state.rockTex = makeRockTex();
    schedule();
    notify();
  },
  shuffle: () => {
    P.clumpSeed++;
    clumpRe();
  },
  check: async () => {
    busy(true);
    try {
      texReport.length = 0;
      const files = await exportFiles();
      let tot = 0;
      const rows = files.map((f) => {
        tot += f.data.length;
        return `${f.name}: <b>${(f.data.length / 1024).toFixed(0)} KB</b>`;
      });
      showInfo(
        `<b>Export check</b><br>${rows.join('<br>')}<br>Total ${(tot / 1024).toFixed(0)} KB<br><span style="opacity:.8">${[
          ...new Set(texReport),
        ].join('<br>')}</span>`
      );
      (window as any).__texCheck = { files: files.map((f) => [f.name, f.data.length]), tex: [...texReport] };
    } catch (err: any) {
      note('Size check failed: ' + err.message);
    } finally {
      busy(false);
    }
  },
};

const PS1_LOOK_RESET = {
  texFilter: P0.texFilter,
  texMax: P0.texMax,
  texPreview: P0.texPreview,
  texAlphaBinary: P0.texAlphaBinary,
  nMode: P0.nMode,
};

const PS1_LOOK_ON: Partial<ForgeParams> = {
  texFilter: 'nearest',
  texMax: 64,
  texPreview: true,
  texAlphaBinary: true,
  nMode: 'hard',
};

const TREE_SHARED_RESET: Partial<ForgeParams> = {
  tint: P0.tint,
};

const BUSH_SHARED_RESET: Partial<ForgeParams> = {
  tSolidTex: P0.tSolidTex,
  tBlobSub: P0.tBlobSub,
  tBlobLump: P0.tBlobLump,
  tFacetJit: P0.tFacetJit,
  tFoliageShade: P0.tFoliageShade,
  tBlobSize: P0.tBlobSize,
  tBlobVar: P0.tBlobVar,
  tSnow: P0.tSnow,
  tSnowColor: P0.tSnowColor,
  tFruit: P0.tFruit,
  tFruitKind: P0.tFruitKind,
  tFruitColor: P0.tFruitColor,
  tFruitSize: P0.tFruitSize,
  tint: P0.tint,
  innerAO: P0.innerAO,
  colorVar: P0.colorVar,
  backfaces: P0.backfaces,
  alphaCov: P0.alphaCov,
  cCore: P0.cCore,
  cCoreDark: P0.cCoreDark,
  clumpOn: P0.clumpOn,
};

const GRASS_SHARED_RESET: Partial<ForgeParams> = {
  ...(Object.fromEntries(CLUMP_KEYS.map((k) => [k, (P0 as any)[k]])) as Partial<ForgeParams>),
  tSolidTex: P0.tSolidTex,
  tint: P0.tint,
  innerAO: P0.innerAO,
  colorVar: P0.colorVar,
  backfaces: P0.backfaces,
  alphaCov: P0.alphaCov,
  clumpOn: P0.clumpOn,
};

export function applyTreePreset(v: string) {
  const prevWasPs1 = !!(PRESETS[uiState.preset] && 'texFilter' in PRESETS[uiState.preset]);
  const manualPs1 = !prevWasPs1 && isPs1Look();
  const nextHasLook = !!(PRESETS[v] && 'texFilter' in PRESETS[v]);
  uiState.preset = v;
  // A drawing stays: presets only change how it grows
  const keepSketch = { tSketch: P.tSketch, tSketchDepth: P.tSketchDepth };
  const had = plantKits.get(P.kit);
  Object.assign(P, TREE_DEFAULTS, KIT_DEFAULTS, CARD_DEFAULTS, TREE_SHARED_RESET, prevWasPs1 && !nextHasLook ? PS1_LOOK_RESET : {}, PRESETS[v], keepSketch);
  if (KIT_PRESETS.has('tree:' + v)) P.kit = defaultKit('clump');
  else {
    // Palms and conifers keep a kit that has their pieces
    const use = kitNeed();
    if (had && use && (use.shape === 'palm' || use.shape === 'conifer') && fits(had, use)) P.kit = had.id;
  }
  if (manualPs1 && !nextHasLook && P.style !== 'cards') P.tSolidTex = true;
  needFrame = true;
  notify();
  schedule();
}
export function applyBushPreset(v: string) {
  const prevWasPs1 = !!(BUSH_PRESETS[uiState.bushPreset] && 'texFilter' in BUSH_PRESETS[uiState.bushPreset]);
  const manualPs1 = !prevWasPs1 && isPs1Look();
  const next = BUSH_PRESETS[v] || {};
  const nextHasLook = 'texFilter' in next;
  uiState.bushPreset = v;
  // A bush keeps its kit; the kit settings start over
  const kit = P.kit;
  Object.assign(P, BUSH_DEFAULTS, kitDefaults('bush'), CARD_DEFAULTS, CANOPY_DEFAULTS, BUSH_SHARED_RESET, prevWasPs1 && !nextHasLook ? PS1_LOOK_RESET : {}, next);
  P.kit = kit;
  if (manualPs1 && !nextHasLook && P.style !== 'cards') P.tSolidTex = !!state.solidLeafTex;
  applyClumps();
  needFrame = true;
  notify();
  schedule();
}
export function applyGrassPreset(v: string) {
  const prevWasPs1 = !!(GRASS_PRESETS[uiState.grassPreset] && 'texFilter' in GRASS_PRESETS[uiState.grassPreset]);
  const manualPs1 = !prevWasPs1 && isPs1Look();
  const next = GRASS_PRESETS[v] || {};
  const nextHasLook = 'texFilter' in next;
  uiState.grassPreset = v;
  Object.assign(P, GRASS_DEFAULTS, kitDefaults('grass'), GRASS_SHARED_RESET, prevWasPs1 && !nextHasLook ? PS1_LOOK_RESET : {}, next);
  if (KIT_PRESETS.has('grass:' + v)) P.kit = defaultKit(kitNeed()!.roles);
  if (manualPs1 && !nextHasLook && P.style !== 'cards') P.tSolidTex = true;
  applyClumps();
  needFrame = true;
  notify();
  schedule();
}
export function applyRockPreset(v: string) {
  const prevWasPs1 = !!(ROCK_PRESETS[uiState.rockPreset] && 'texFilter' in ROCK_PRESETS[uiState.rockPreset]);
  const manualPs1 = !prevWasPs1 && isPs1Look();
  const next = ROCK_PRESETS[v] || {};
  const nextHasLook = 'texFilter' in next;
  const keepTex = !prevWasPs1 && !('rUseTex' in next) ? P.rUseTex : undefined;
  const snowReset = !('tSnow' in next) ? { tSnow: P0.tSnow, tSnowColor: P0.tSnowColor } : {};
  uiState.rockPreset = v;
  Object.assign(P, ROCK_DEFAULTS, snowReset, prevWasPs1 && !nextHasLook ? PS1_LOOK_RESET : {}, next);
  if (keepTex !== undefined) P.rUseTex = keepTex;
  if (isRiverForm(P.rKind)) Object.assign(P, KIT_DEFAULTS, { kit: defaultKit('rock') });
  if (manualPs1 && !nextHasLook && P.style !== 'cards') P.rUseTex = true;
  needFrame = true;
  notify();
  schedule();
}

export function applyGeoTemplate(name: string) {
  const fn = GEO_TEMPLATES[name] || GEO_TEMPLATES['Modular Tree'] || GEO_TEMPLATES['Mossy Rock'];
  uiState.geoPreset = name in GEO_TEMPLATES ? name : 'Modular Tree';
  P.geoGraph = fn();
  P.geoInputs = {};
  geoPreviewNodeId = null;
  geoGraphRev++;
  clearGeoEvalCache();
  needFrame = true;
  onEdited();
  notify();
  schedule();
}

export function setGeoGraph(
  graph: GeoGraphData,
  opts: { record?: boolean; rebuild?: boolean; silent?: boolean; external?: boolean } = {}
) {
  P.geoGraph = JSON.parse(JSON.stringify(graph));
  if (P.geoGraph?.linkedTextureId) geoTexCache.delete(P.geoGraph.linkedTextureId);
  if (opts.external) {
    geoGraphRev++;
  }
  if (opts.record !== false) onEdited();
  if (!opts.silent) notify();
  if (opts.rebuild !== false) schedule();
}

export function promoteActiveAssetToModularGraph(graphOverride?: GeoGraphData, templateName?: string) {
  const mode = P.mode === 'nodes' ? 'tree' : P.mode;
  const preset =
    mode === 'rock'
      ? uiState.rockPreset
      : mode === 'bush'
        ? uiState.bushPreset
        : mode === 'grass'
          ? uiState.grassPreset
          : uiState.preset;
  const nextGraph =
    graphOverride
      ? JSON.parse(JSON.stringify(graphOverride))
      : buildModularGraphFromAsset(mode, preset, P);
  if (templateName) {
    uiState.geoPreset = templateName;
  } else {
    const defaultTpl =
      mode === 'rock'
        ? 'Modular Rock'
        : mode === 'bush'
          ? 'Modular Bush'
          : mode === 'grass'
            ? 'Modular Grass'
            : 'Modular Tree';
    uiState.geoPreset = defaultTpl;
  }
  P.mode = 'nodes';
  P.geoGraph = nextGraph;
  P.geoInputs = {};
  geoPreviewNodeId = null;
  geoGraphRev++;
  clearGeoEvalCache();
  onEdited();
  notify();
  schedule();
}

export function setGeoInputValue(inputId: string, value: any) {
  P.geoInputs = { ...(P.geoInputs || {}), [inputId]: value };
  onEdited();
  notify();
  schedule();
}

export function setType(v: ForgeMode) {
  if (P.mode !== v) P.kitTriangleTarget = kitDefaults(v).kitTriangleTarget;
  P.mode = v;
  P.name = NAMES[v];
  geoPreviewNodeId = null;
  if (v === 'nodes' && !P.geoGraph) {
    const preset = uiState.geoPreset && GEO_TEMPLATES[uiState.geoPreset] ? uiState.geoPreset : 'Modular Tree';
    P.geoGraph = GEO_TEMPLATES[preset]();
    P.geoInputs = {};
  }
  geoGraphRev++;
  applyClumps();
  needFrame = true;
  notify();
  schedule();
}

export function isPs1Look(): boolean {
  return P.texFilter === 'nearest' && P.texMax <= 128 && !!P.texPreview;
}

export function setPs1Look(on: boolean) {
  if (on) {
    if (P.mode !== 'nodes') {
      P.style = 'lowpoly';
      if (P.mode === 'rock') P.rUseTex = true;
      else if (P.mode === 'bush') P.tSolidTex = !!state.solidLeafTex;
      else P.tSolidTex = true;
    }
    Object.assign(P, PS1_LOOK_ON);
  } else {
    Object.assign(P, PS1_LOOK_RESET);
    if (P.mode === 'rock' && P.style !== 'cards' && !ed.images.rock && !ed.texLinks?.rock && !ROCK_PRESETS[uiState.rockPreset]?.rUseTex) {
      P.rUseTex = false;
    }
  }
  notify();
  schedule();
}

export function togglePs1Look() {
  setPs1Look(!isPs1Look());
}

export function setStyle(v: ForgeStyle) {
  const wasPs1 = isPs1Look();
  const prevStyle = P.style;
  P.style = v;
  if (wasPs1 && (v === 'cards' || v === 'stylized' || (v === 'lowpoly' && prevStyle === 'lowpoly'))) {
    Object.assign(P, PS1_LOOK_RESET);
  }
  if (v === 'cards') {
    P.rUseTex = true;
  } else if (!isPs1Look() && !ed.images.rock && !ed.texLinks?.rock && !ROCK_PRESETS[uiState.rockPreset]?.rUseTex) {
    P.rUseTex = false;
  }
  if (v !== 'cards' && P.mode !== 'rock' && P.mode !== 'nodes') {
    const hasCustom =
      (P.mode === 'tree' && (state.barkCustom || !!state.solidLeafTex)) ||
      (P.mode === 'bush' && !!state.solidLeafTex) ||
      (P.mode === 'grass' && state.grassCustom);
    const presetWantsSolidTex =
      (P.mode === 'tree' && !!PRESETS[uiState.preset]?.tSolidTex) ||
      (P.mode === 'bush' && !!BUSH_PRESETS[uiState.bushPreset]?.tSolidTex) ||
      (P.mode === 'grass' && !!GRASS_PRESETS[uiState.grassPreset]?.tSolidTex);
    if (hasCustom || presetWantsSolidTex) P.tSolidTex = true;
  }
  needFrame = true;
  notify();
  schedule();
}

function realDetail(): number {
  return P.style === 'cards' ? clamp(P.polyDetail ?? 1, 0.05, 1) : 1;
}

export function applyPolyPreset(level: 'full' | 'mid' | 'low' | 'ultra') {
  if (level === 'full') {
    P.polyDetail = 1;
    P.nMode = 'default';
  } else if (level === 'mid') {
    P.polyDetail = 0.55;
    P.nMode = 'default';
  } else if (level === 'low') {
    P.polyDetail = 0.25;
    P.nMode = 'hard';
  } else {
    P.polyDetail = 0.1;
    P.nMode = 'hard';
  }
  draftRock();
  schedule();
  notify();
}

let kitRemoveArmed = '';
const riverShow = () => P.mode === 'rock' && isRiverForm(P.rKind);
const kitShow = () => !!kitNeed();

function kitControls(): ControlDef[] {
  const has = () => !!activeKit();
  const shape = kitShape();
  const kits = kitList();
  const opts: Record<string, string> = { None: '' };
  for (const k of kits) opts[k.name] = k.id;
  if (P.kit && !plantKits.has(P.kit)) opts['Missing kit'] = P.kit;
  const sliders = (list: typeof LEAF_SLIDERS) => list.map(([key, label, min, max, step]) => SL(key, label, min, max, step, { show: has }));
  const plant = !!shape && shape !== 'rock';
  return [
    AC('loadPlantKit', 'Load kit (GLB)…', () => actions.loadPlantKit()),
    OP('kit', 'Kit', opts, { show: () => kits.length > 0 || !!P.kit, onChange: (v: string) => v && rememberKit(v) }),
    IN('kitNote', kitNotice(), { show: () => !!kitNotice() }),
    ...(shape === 'tree' ? [SL('tBlobs', 'Clumps', 1, 60, 1, { show: () => has() && P.style === 'cards' })] : []),
    ...(shape === 'bush'
      ? [
          BO('kitHedge', 'Straight hedge'),
          SL('kitLength', 'Hedge length', 0.5, 12, 0.1, { show: () => P.kitHedge }),
        ]
      : []),
    ...(shape ? sliders(KIT_SLIDERS[shape]) : []),
    BO('kitBunchAround', 'Fruit around the stem', { show: () => has() && shape === 'palm' }),
    SL('kitBranchClumps', 'Extra branch clumps', 0, 64, 1, { show: () => has() && shape === 'tree' && P.kitTrunk === 'modelled' }),
    BO('kitSingleLayer', 'Single layer, two-sided material', { show: () => has() && plant }),
    IN('kitBudget', `Asset has ${engineStats.tris.toLocaleString()} triangles, above the ${(P.kitTriangleTarget ?? 12000).toLocaleString()} target.`,
      { show: () => has() && plant && engineStats.tris > P.kitTriangleTarget }),
    OP('kitTrunk', 'Trunk', { Generated: 'generated',
      ...(has() && kitHas(activeKit()!, 'trunk') ? { 'From kit': 'kit', 'As modelled': 'modelled' } : {}),
      ...(has() && kitHas(activeKit()!, 'segment') ? { 'Kit segments': 'segments' } : {}),
    }, { show: () => has() && P.mode === 'tree' && (kitHas(activeKit()!, 'trunk') || kitHas(activeKit()!, 'segment')) }),
    SL('kitTrunkThickness', 'Trunk thickness', 0.25, 3, 0.05, { show: () => has() && P.mode === 'tree' && (P.kitTrunk === 'kit' || P.kitTrunk === 'segments') }),
    BO('kitBark', 'Colour trunk from the kit', { show: () => has() && P.mode === 'tree' && P.kitTrunk === 'generated' && piecesOf(activeKit()!, 'trunk').length > 0 }),
    // Trees have their season under Age & season
    ...(plant && P.mode !== 'tree'
      ? [OP('tSeason', 'Season', SEASON_OPTIONS), SL('tAutumnRed', 'Red leaves', 0, 1, 0.01, { show: () => P.tSeason === 'autumn' })]
      : []),
    ...(plant && shape !== 'mushroom' ? sliders(LEAF_SLIDERS) : []),
    AC('removeKit', kitRemoveArmed && kitRemoveArmed === P.kit ? 'Click again to remove this kit' : 'Remove kit from library', () => actions.removeKit(), {
      show: () => plantKits.has(P.kit),
    }),
  ];
}

/** What each piece of the current kit is used as. */
function kitPieceControls(): ControlDef[] {
  const kit = plantKits.get(P.kit);
  if (!kit) return [];
  return kit.pieces.map((p) => {
    const key = `kitRole:${p.name}`;
    return OP(key, `${p.name} (${p.tris} tris)`, KIT_ROLES, {
      obj: () => ({ [key]: roleOf(kit, p) }),
      nosched: true,
      onChange: (v: KitRole) => setKitRole(kit.id, p.name, v),
    });
  });
}

export const SECTIONS: SectionDef[] = [
  {
    id: 'poly',
    title: 'Polygons & faces',
    show: () => P.style === 'cards' && P.mode !== 'nodes',
    open: true,
    controls: [
      IN('polyPresets', 'Quick poly level'),
      SL('polyDetail', 'Polygon detail', 0.05, 1, 0.05),
      SL('tRadial', 'Trunk radial faces', 3, 24, 1, { show: isTree }),
      SL('tSegs', 'Branch length segs', 2, 30, 1, { show: isTree }),
      SL('tLevels', 'Branch levels', 0, 3, 1, { show: () => isTree() && !isPalm() }),
      SL('tLeafDensity', 'Leaf card density', 0.08, 5, 0.02, { show: () => isTree() && !isPalm() }),
      SL('tFrondSegs', 'Frond segments', 2, 16, 1, { show: () => isTree() && isPalm() }),
      SL('bCount', 'Leaf cards', 1, 1500, 1, { show: () => P.mode === 'bush' }),
      SL('bDensity', 'Card density', 0.08, 5, 0.02, { show: () => P.mode === 'bush' }),
      SL('cSegsL', 'Card length segs', 1, 8, 1, {
        show: () => (P.mode === 'bush' || (isTree() && !isPalm())) && P.cShape !== 'mesh',
      }),
      SL('cSegsW', 'Card width segs', 1, 6, 1, {
        show: () => (P.mode === 'bush' || (isTree() && !isPalm())) && P.cShape !== 'mesh',
      }),
      SL('gCount', 'Blade count', 1, 400, 1, { show: () => P.mode === 'grass' }),
      SL('gSegs', 'Blade segments', 1, 10, 1, { show: () => P.mode === 'grass' }),
      SL('rPlanes', 'Cut planes (facets)', 4, 40, 1, { show: () => P.mode === 'rock' }),
      SL('rTris', 'Triangle target (0 = auto)', 0, 200000, 50, { show: () => P.mode === 'rock' }),
      SL('rRes', 'Mesh resolution', 6, 220, 1, { show: () => P.mode === 'rock' && !(P.rTris > 0) }),
      BO('backfaces', 'Back faces', { show: () => !isRock() }),
      OP('nMode', 'Face shading', { Smooth: 'default', Auto: 'auto', 'Hard faces': 'hard' }, { show: () => P.mode !== 'grass' }),
      SL('nAngle', 'Smooth angle °', 0, 180, 1, { show: () => P.mode !== 'grass' && P.nMode === 'auto' }),
    ],
  },
  {
    id: 'img',
    title: 'Image / sprite sheet',
    show: imgShow,
    controls: [
      AC('loadCard', 'Load foliage image…', actions.loadCard),
      AC('drawLeaf', 'Draw a leaf or blade…', () => actions.drawLeaf()),
      BO('split', 'Split into pieces', { onFinish: resplit }),
      OP('pieceMode', 'Pieces', { 'Mix pieces as variations': 'mix', 'Use one piece': 'single' }, { onChange: () => notify() }),
      AC('allOn', 'Enable all pieces', actions.allOn),
      SL('tolerance', 'BG key tolerance', 0, 0.6, 0.01, { onFinish: resplit }),
      SL('softness', 'BG key softness', 0, 0.3, 0.01, { onFinish: resplit }),
      BO('forceKey', 'Key BG even if alpha', { onFinish: resplit }),
      SL('merge', 'Merge gap (px)', 0, 120, 1, { onFinish: resplit }),
      SL('minSize', 'Min piece size %', 0, 50, 0.5, { onFinish: resplit }),
      OP('tLeafSheet', 'Built-in leaf sheet', SHEETS, {
        onChange: (v) => {
          delete ed.images.leaf;
          dropTexLink('leaf');
          clearLeafPBR();
          if (state.solidLeafTex) {
            state.solidLeafTex.dispose();
            state.solidLeafTex = null;
          }
          setLeafBase(makeLeafAtlas(v));
        },
      }),
      AC('resetCard', 'Reset to built-in sheet', actions.resetCard),
      AC('loadBark', 'Load bark image…', actions.loadBark, { show: isTree }),
      AC('resetBark', 'Reset bark', actions.resetBark, { show: isTree }),
    ],
  },
  {
    id: 'clump',
    group: 'Clump cards',
    title: 'Compose clump cards',
    show: imgShow,
    open: true,
    controls: [
      BO('clumpOn', 'Mix pieces into clump cards', { onChange: clumpToggle }),
      OP(
        'clumpPreset',
        'Preset',
        Object.fromEntries([['Custom', 'Custom'], ...Object.keys(CLUMP_PRESETS).map((k) => [k, k])]),
        {
          obj: () => uiState,
          show: clumpShow,
          onChange: (v) => {
            if (v !== 'Custom') {
              applyClumpPreset(v);
              if (P.mode === 'grass') P.gUseAspect = true;
              notify();
              clumpRe();
            }
          },
        }
      ),
      OP(
        'clumpLayout',
        'Layout',
        {
          Auto: 'auto',
          'Twig (fan along a stem)': 'twig',
          'Tuft / spray (rise from a base)': 'tuft',
          'Cluster (dense blob)': 'cluster',
          'Frond (pairs on a stem)': 'frond',
          'Rosette (ring)': 'rosette',
        },
        { show: clumpShow, onChange: clumpCustom }
      ),
      SL('clumpVars', 'Clump variations', 1, 16, 1, { show: clumpShow, onFinish: clumpCustom }),
      SL('clumpLeaves', 'Pieces per clump', 1, 80, 1, { show: clumpShow, onFinish: clumpCustom }),
      SL('clumpCountVar', 'Count variation', 0, 1, 0.01, { show: clumpShow, onFinish: clumpCustom }),
      OP('clumpRes', 'Clump resolution', { '64': 64, '128': 128, '256': 256, '512': 512, '1024': 1024, '2048': 2048 }, { show: clumpShow, onChange: clumpRe }),
      SL('clumpPad', 'Padding (px)', 0, 32, 1, { show: clumpShow, onFinish: clumpRe }),
      AC('shuffle', 'Reshuffle clumps', actions.shuffle, { show: clumpShow }),
    ],
  },
  {
    id: 'clumpshape',
    group: 'Clump cards',
    title: 'Clump size & shape',
    show: clumpShow,
    controls: [
      SL('clumpLeafSize', 'Piece size', 0.1, 1.5, 0.01, { onFinish: clumpCustom }),
      SL('clumpSizeJit', 'Size jitter', 0, 0.8, 0.01, { onFinish: clumpCustom }),
      SL('clumpSizeFall', 'Size falloff (stem / edge)', 0, 0.9, 0.01, { onFinish: clumpCustom }),
      SL('clumpSpread', 'Fan / spread angle °', 0, 180, 1, { show: () => clumpLayoutOf() !== 'cluster', onFinish: clumpCustom }),
      SL('clumpRotJit', 'Rotation jitter °', 0, 60, 1, { onFinish: clumpCustom }),
      SL('clumpFlip', 'Flip chance', 0, 1, 0.01, { onFinish: clumpCustom }),
      SL('clumpBend', 'Stem curve', -1, 1, 0.01, { show: () => ['twig', 'frond'].includes(clumpLayoutOf()), onFinish: clumpCustom }),
      SL('clumpDroop', 'Gravity droop', 0, 1, 0.01, { show: () => clumpLayoutOf() !== 'rosette', onFinish: clumpCustom }),
      SL('clumpLean', 'Outward lean curve', 0.3, 3, 0.01, { show: () => clumpLayoutOf() === 'tuft', onFinish: clumpCustom }),
      SL('clumpBaseW', 'Base spread', 0, 1, 0.01, { show: () => clumpLayoutOf() === 'tuft', onFinish: clumpCustom }),
      SL('clumpRadius', 'Blob / ring radius', 0.05, 1.5, 0.01, { show: () => ['cluster', 'rosette'].includes(clumpLayoutOf()), onFinish: clumpCustom }),
      SL('clumpBlob', 'Blob width', 0.4, 2.5, 0.01, { show: () => clumpLayoutOf() === 'cluster', onFinish: clumpCustom }),
      SL('clumpOutward', 'Face outward', 0, 1, 0.01, { show: () => clumpLayoutOf() === 'cluster', onFinish: clumpCustom }),
      SL('clumpRings', 'Rings', 1, 4, 1, { show: () => clumpLayoutOf() === 'rosette', onFinish: clumpCustom }),
    ],
  },
  {
    id: 'clumpcolor',
    group: 'Clump cards',
    title: 'Clump colour',
    show: clumpShow,
    controls: [
      SL('clumpHue', 'Hue shift per piece °', 0, 90, 1, { onFinish: clumpCustom }),
      SL('clumpSat', 'Saturation jitter', 0, 0.8, 0.01, { onFinish: clumpCustom }),
      SL('clumpVal', 'Brightness jitter', 0, 0.6, 0.01, { onFinish: clumpCustom }),
      SL('clumpTint', 'Tint jitter per clump', 0, 1, 0.01, { onFinish: clumpCustom }),
      SL('clumpDepth', 'Back-to-front shading', 0, 0.8, 0.01, { onFinish: clumpCustom }),
      SL('clumpAO', 'Base / centre darkening', 0, 1, 0.01, { onFinish: clumpCustom }),
      SL('clumpBackFill', 'Back fill (dark leaves behind)', 0, 1, 0.01, { onFinish: clumpCustom }),
    ],
  },
  {
    id: 'clumppick',
    group: 'Clump cards',
    title: 'Piece choice & mixing',
    show: clumpShow,
    controls: [
      OP('clumpPick', 'Piece choice', { 'By weight': 'weight', 'One type per clump': 'single', 'Cycle in order': 'cycle' }, { onChange: clumpCustom }),
      SL('clumpMix', 'Mix with single pieces %', 0, 90, 1, { onFinish: clumpCustom }),
      BO('clumpLodBest', 'Keep fuller clumps at lower LODs', {}),
    ],
  },
  {
    id: 'clumpstem',
    group: 'Clump cards',
    title: 'Stem / twig',
    show: () => clumpShow() && ['twig', 'frond'].includes(clumpLayoutOf()),
    controls: [
      BO('clumpTwig', 'Draw stem', { onChange: clumpCustom }),
      CO('clumpTwigColor', 'Stem colour', { onFinish: clumpCustom }),
      SL('clumpTwigLen', 'Stem length', 0, 1.5, 0.01, { onFinish: clumpCustom }),
      SL('clumpStemW', 'Stem thickness', 0.2, 4, 0.01, { onFinish: clumpCustom }),
    ],
  },
  {
    id: 'piece',
    title: () => {
      const a = stripAtlas();
      return `Selected ${clumped() && stripView === 'clumps' ? 'clump' : 'piece'} #${clamp(a.sel, 0, a.pieces.length - 1) + 1}`;
    },
    show: imgShow,
    dynamic: true,
    build: () => {
      const p = curPiece();
      if (!p) return [];
      const o = () => curPiece();
      const grass = () => P.mode === 'grass';
      return [
        BO('on', 'Use it', { obj: o, onChange: pieceRe }),
        SL('weight', 'How often', 0, 10, 0.05, { obj: o, onFinish: pieceRe }),
        SL('count', 'Exact count (extra)', 0, 30, 1, { obj: o, show: grass, onFinish: pieceRe }),
        SL('size', 'Size', 0.1, 4, 0.01, { obj: o, onFinish: pieceRe }),
        SL('width', 'Width', 0.1, 4, 0.01, { obj: o, onFinish: pieceRe }),
        SL('lean', 'Lean / bend', 0, 2, 0.01, { obj: o, show: grass, onFinish: pieceRe }),
        OP('place', 'Placement', { Anywhere: 'any', Centre: 'center', Edge: 'edge' }, { obj: o, show: grass }),
        AC('resetPiece', 'Reset piece', () => {
          const cp = curPiece();
          if (cp) Object.assign(cp, { weight: 1, count: 0, size: 1, width: 1, lean: 1, place: 'any' });
          pieceRe();
        }),
      ];
    },
  },
  {
    id: 'plantkit',
    title: 'Kit',
    show: kitShow,
    open: true,
    dynamic: true,
    build: kitControls,
  },
  {
    id: 'plantpieces',
    title: 'Kit pieces',
    show: () => kitShow() && plantKits.has(P.kit),
    dynamic: true,
    build: kitPieceControls,
  },
  {
    id: 'grass',
    title: 'Grass patch (blades)',
    show: () => P.mode === 'grass' && !activeKit(),
    open: true,
    controls: [
      OP('gForm', 'Plant', { Blades: 'blade', Reeds: 'reed' }, { show: solidStyle }),
      SL('gCount', 'Blades', 1, 400, 1),
      SL('gRadius', 'Clump radius', 0, 1.5, 0.01),
      SL('gHMin', 'Height min', 0.02, 3, 0.01),
      SL('gHMax', 'Height max', 0.02, 3, 0.01),
      BO('gUseAspect', 'Width from image'),
      SL('gWidth', 'Blade width', 0.005, 0.5, 0.005),
      SL('gWidthScale', 'Width scale', 0.2, 3, 0.05),
      BO('gEven', 'Even around the centre', { show: () => P.style === 'cards' }),
      BO('gGround', 'Lying on the ground', { show: () => P.style === 'cards' }),
      SL('gGroundTilt', 'Ground tilt °', 0, 15, 0.5, { show: () => P.style === 'cards' && P.gGround }),
      SL('gGroundLift', 'Ground lift (m)', 0, 0.1, 0.001, { show: () => P.style === 'cards' && P.gGround }),
      SL('gLean', 'Lean °', 0, 90, 1, { show: () => P.style !== 'cards' || !P.gGround }),
      SL('gLeanVar', 'Lean variation', 0, 1, 0.01, { show: () => P.style === 'cards' && !P.gGround }),
      SL('gBend', 'Bend °', 0, 120, 1, { show: () => P.style !== 'cards' || !P.gGround }),
      SL('gSegs', 'Segments', 1, 10, 1),
      SL('gNormalUp', 'Normals point up', 0, 1, 0.01),
      SL('gBaseAO', 'Base darkening', 0, 1, 0.01),
    ],
  },
  {
    id: 'gblade',
    title: 'Blade profile',
    adv: true,
    show: () => P.mode === 'grass' && !activeKit(),
    controls: [
      CV('gCrvBend', 'Blade curve (bend along the blade)', { ymax: 1, xl: 'root → tip' }),
      CV('gCrvWidth', 'Width profile', { ymax: 1.5, xl: 'root → tip' }),
      SL('gTaper', 'Tip taper', 0, 1, 0.01),
    ],
  },
  {
    id: 'bush',
    title: 'Bush',
    show: () => P.mode === 'bush',
    open: true,
    controls: [
      OP('bForm', 'Form', { Shrub: 'shrub', Fern: 'fern', 'Straight hedge': 'straight', Corner: 'corner', End: 'end' }, { show: () => solidStyle() && !activeKit() }),
      SL('kitLength', 'Hedge length', 0.5, 12, 0.1, { show: () => solidStyle() && !activeKit() && ['straight','corner','end'].includes(P.bForm) }),
      OP('bCardShape', 'Card shape', { 'Auto (dome for cutouts)': 'auto', Dome: 'dome', Ball: 'ball' }, { show: () => P.style === 'cards' && !activeKit() }),
      SL('bCount', 'Cards', 1, 1500, 1),
      SL('bRxz', 'Width radius', 0.05, 4, 0.01),
      SL('bRy', 'Height radius', 0.05, 4, 0.01),
      SL('bLift', 'Center height', 0, 4, 0.01),
      SL('bSize', 'Card size', 0.02, 3, 0.01),
      SL('bSizeVar', 'Size variation', 0, 1, 0.01),
      SL('bShell', 'Surface vs volume', 0, 1, 0.01),
      SL('bOutward', 'Face outward', 0, 1, 0.01),
      SL('bDensity', 'Density (more, smaller)', 0.08, 5, 0.02),
      SL('bFold', 'Card fold', 0, 0.6, 0.01),
      BO('bCross', 'Crossed cards'),
    ],
  },
  {
    id: 'tree',
    group: 'Tree',
    title: 'Kind',
    show: isTree,
    controls: [OP('tKind', 'Kind', { Branching: 'branching', Palm: 'palm' })],
  },
  {
    id: 'trunk',
    group: 'Tree',
    title: 'Trunk',
    show: isTree,
    controls: [
      SL('tTrunks', 'Trunks', 1, 40, 1, { show: () => !(P.tSketch || []).length }),
      SL('tTrunkSpread', 'Lean / spread °', 0, 60, 1, { show: () => !(P.tSketch || []).length }),
      SL('tClumpR', 'Clump radius (m)', 0, 4, 0.05, { show: () => !(P.tSketch || []).length && P.tTrunks > 1 }),
      OP(
        'tBarkStyle',
        'Bark style',
        { Brown: 'brown', Dark: 'dark', Birch: 'birch', Pine: 'pine', Palm: 'palm', Bamboo: 'bamboo' },
        {
          onChange: () => {
            delete ed.images.bark;
            dropTexLink('bark');
            clearBarkPBR();
            state.barkCustom = false;
            state.barkBuilt = null;
          },
        }
      ),
      CO('tBarkTint', 'Bark tint'),
      SL('tBarkU', 'Bark tiling around', 0.5, 6, 0.1),
      SL('tBarkV', 'Bark tiling along', 0.05, 3, 0.05),
      OP('tHabit', 'Habit', { Branching: '', 'Forked dome': 'orchard' }, { show: () => !(P.tSketch || []).length }),
      SL('tTrunkLen', 'Height', 0.2, 20, 0.1, { show: () => !(P.tSketch || []).length }),
      SL('tTrunkRad', 'Radius', 0.01, 1.5, 0.01),
      SL('tFlare', 'Root flare', 0, 2, 0.05),
      SL('tTrunkGnarl', 'Wobble', 0, 0.5, 0.01),
      SL('tTaper', 'Tip radius ratio', 0.02, 1, 0.01),
      SL('tNodes', 'Joints every (m), 0 = off', 0, 2, 0.05),
      SL('tNodeBulge', 'Joint ring bulge', 0, 0.5, 0.01, { show: () => P.tNodes > 0 }),
      SL('tSegs', 'Length segments', 3, 30, 1),
      SL('tRadial', 'Radial segments', 3, 24, 1, { show: () => P.style === 'cards' }),
      SL('tRadialLow', 'Radial segments', 3, 16, 1, { show: () => P.style === 'lowpoly' }),
      SL('tRadialSty', 'Radial segments', 3, 24, 1, { show: () => P.style === 'stylized' }),
    ],
  },
  {
    id: 'tcurves',
    group: 'Tree',
    title: 'Shape curves',
    show: isTree,
    open: true,
    controls: [
      CV('tCrvRadius', 'Trunk radius along height', { ymax: 2, xl: 'base → top' }),
      CV('tCrvLength', 'Crown silhouette (branch length by height)', {
        ymax: 1,
        xl: 'low → high',
        show: () => !isPalm(),
        onChange: () => {
          if (P.tShape !== 'custom') {
            P.tShape = 'custom';
            notify();
          }
        },
      }),
      CV('tCrvAngle', 'Branch angle by position', { ymax: 2, xl: 'low → high', show: () => !isPalm() }),
    ],
  },
  {
    id: 'tsect',
    group: 'Tree',
    title: 'Cross-section & twist',
    adv: true,
    show: isTree,
    controls: [
      SL('tOval', 'Oval squash', 0, 0.6, 0.01),
      SL('tFlutes', 'Fluted ridges', 0, 16, 1),
      SL('tFluteDepth', 'Flute depth', 0, 0.4, 0.01, { show: () => P.tFlutes > 0 }),
      SL('tButtress', 'Buttress roots', 0, 10, 1),
      SL('tButtressH', 'Buttress height', 0.03, 0.6, 0.01, { show: () => P.tButtress > 0 }),
      SL('tButtressAmt', 'Buttress strength', 0, 3, 0.05, { show: () => P.tButtress > 0 }),
      SL('tTwist', 'Bark twist °', -720, 720, 5),
      SL('tRadialFall', 'Radial segments kept per level', 0.3, 1, 0.01),
    ],
  },
  {
    id: 'tpath',
    group: 'Tree',
    title: 'Trunk path & growth',
    adv: true,
    show: isTree,
    controls: [
      SL('tPathSteps', 'Path detail (shape steps)', 3, 30, 1, { show: () => !P.tPathLegacy }),
      BO('tPathLegacy', 'Shape follows segments (older save)', { show: () => P.tPathLegacy }),
      SL('tBend', 'Trunk bend °', -80, 80, 1),
      SL('tBendDir', 'Bend direction °', 0, 360, 1, { show: () => P.tBend !== 0 }),
      SL('tBendAt', 'Bend lives at height', 0, 1, 0.01, { show: () => P.tBend !== 0 }),
      SL('tWobbleAmt', 'S-curve amount', 0, 0.5, 0.01),
      SL('tWobbleFreq', 'S-curve waves', 0.5, 6, 0.1, { show: () => P.tWobbleAmt > 0 }),
      SL('tGrav0', 'Trunk gravitropism', -0.3, 0.5, 0.01),
      SL('tGrav1', 'Level 1 gravitropism', -0.3, 0.3, 0.01, { show: () => !isPalm() }),
      SL('tGrav2', 'Level 2 gravitropism', -0.3, 0.3, 0.01, { show: () => !isPalm() && P.tLevels >= 2 }),
      SL('tGrav3', 'Level 3 gravitropism', -0.3, 0.3, 0.01, { show: () => !isPalm() && P.tLevels >= 3 }),
      SL('tPhoto', 'Phototropism (lean to light)', 0, 1, 0.01),
      SL('tPhotoAz', 'Light azimuth °', 0, 360, 1, { show: () => P.tPhoto > 0 }),
      SL('tPhotoEl', 'Light elevation °', 0, 90, 1, { show: () => P.tPhoto > 0 }),
      SL('tKinks', 'Branch kinks', 0, 6, 1, { show: () => !isPalm() }),
      SL('tKinkAmt', 'Kink strength', 0, 1, 0.01, { show: () => !isPalm() && P.tKinks > 0 }),
    ],
  },
  {
    id: 'branches',
    group: 'Tree',
    title: 'Branches',
    show: () => isTree() && !isPalm(),
    open: true,
    controls: [
      SL('tLevels', 'Levels', 0, 3, 1),
      SL('tC1', 'Level 1 count', 0, 60, 1),
      SL('tC2', 'Level 2 count', 0, 20, 1),
      SL('tC3', 'Level 3 count', 0, 12, 1),
      OP('tShape', 'Crown shape', {
        Spherical: 'spherical',
        Conical: 'conical',
        Flame: 'flame',
        'Inverse cone': 'inverse',
        Uniform: 'uniform',
        'Custom (curve)': 'custom',
      }),
      SL('tAngle', 'Angle °', 0, 120, 1),
      SL('tAngleVar', 'Angle variation', 0, 45, 1),
      SL('tLenRatio', 'Length ratio', 0.1, 1.2, 0.01),
      SL('tRadRatio', 'Radius ratio', 0.1, 1, 0.01),
      SL('tChildStart', 'Start along parent', 0, 0.95, 0.01),
      SL('tGnarl', 'Gnarl', 0, 0.8, 0.01),
      SL('tUpPull', 'Up pull / droop', -0.3, 0.3, 0.01),
      SL('tTwigDroop', 'Twig weeping', -0.2, 0.8, 0.01),
    ],
  },
  {
    id: 'tlevels',
    group: 'Tree',
    title: 'Branching per level',
    adv: true,
    show: () => isTree() && !isPalm(),
    controls: [
      OP('tPhyllo', 'Arrangement', { 'Spiral (golden)': 'spiral', Alternate: 'alternate', Opposite: 'opposite', Whorled: 'whorled' }),
      SL('tWhorl', 'Branches per whorl', 2, 8, 1, { show: () => P.tPhyllo === 'whorled' }),
      SL('tEnd1', 'Level 1 ends at', 0.2, 1, 0.01),
      SL('tStart2', 'Level 2 starts +', -0.3, 0.4, 0.01, { show: () => P.tLevels >= 2 }),
      SL('tEnd2', 'Level 2 ends at', 0.2, 1, 0.01, { show: () => P.tLevels >= 2 }),
      SL('tAngle2', 'Level 2 angle +°', -60, 60, 1, { show: () => P.tLevels >= 2 }),
      SL('tLenRatio2', 'Level 2 length ×', 0.3, 2, 0.01, { show: () => P.tLevels >= 2 }),
      SL('tRadRatio2', 'Level 2 radius ×', 0.3, 2, 0.01, { show: () => P.tLevels >= 2 }),
      SL('tStart3', 'Level 3 starts +', -0.3, 0.4, 0.01, { show: () => P.tLevels >= 3 }),
      SL('tEnd3', 'Level 3 ends at', 0.2, 1, 0.01, { show: () => P.tLevels >= 3 }),
      SL('tAngle3', 'Level 3 angle +°', -60, 60, 1, { show: () => P.tLevels >= 3 }),
      SL('tLenRatio3', 'Level 3 length ×', 0.3, 2, 0.01, { show: () => P.tLevels >= 3 }),
      SL('tRadRatio3', 'Level 3 radius ×', 0.3, 2, 0.01, { show: () => P.tLevels >= 3 }),
      SL('tBrTaperPow', 'Branch taper curve', 0.4, 3, 0.05),
      SL('tBrTipMul', 'Branch tip thinness ×', 0, 2, 0.05),
      SL('tTaperPow', 'Trunk taper curve', 0.4, 3, 0.05),
      SL('tWeld', 'Weld branch base into parent', 0, 1, 0.01),
      SL('tCollar', 'Branch collar (smooth joins)', 0, 1, 0.01),
      SL('tStubs', 'Dead stubs (broken branches)', 0, 1, 0.01),
      SL('tDeadLow', 'Bare / dead lower branches', 0, 1, 0.01),
      SL('tSnapTop', 'Broken trunk top (snag)', 0, 1, 0.01),
    ],
  },
  {
    id: 'tseg',
    group: 'Tree',
    title: 'Segment density',
    adv: true,
    show: isTree,
    controls: [
      SL('tSegPerM', 'Segments per metre (0 = use count)', 0, 40, 0.5),
      SL('tSegPerMDecay', 'Per-level density ×', 0.3, 1.5, 0.01, { show: () => P.tSegPerM > 0 }),
    ],
  },
  {
    id: 'troots',
    group: 'Tree',
    title: 'Surface roots',
    show: isTree,
    controls: [
      SL('tRoots', 'Roots', 0, 12, 1),
      SL('tRootLen', 'Length (trunk radii)', 1, 12, 0.1, { show: () => P.tRoots > 0 }),
      SL('tRootThick', 'Thickness', 0.1, 1, 0.01, { show: () => P.tRoots > 0 }),
      SL('tRootSpread', 'Spread / waviness', 0, 1, 0.01, { show: () => P.tRoots > 0 }),
    ],
  },
  {
    id: 'leaves',
    group: 'Tree',
    title: 'Leaves',
    show: () => isTree() && !isPalm(),
    controls: [
      SL('tLeaves', 'Cards per twig', 0, 60, 1),
      SL('tLeafSize', 'Card size', 0.05, 4, 0.01),
      SL('tLeafVar', 'Size variation', 0, 1, 0.01),
      SL('tLeafStart', 'Start along twig', 0, 1, 0.01),
      SL('tLeafAngle', 'Angle from twig °', 0, 110, 1),
      BO('tLeavesOnParent', 'Also on parent branches'),
      SL('tLeafHang', 'Hang down', 0, 1, 0.01),
      SL('tLeafDensity', 'Density (more, smaller)', 0.08, 5, 0.02),
      SL('tFold', 'Card fold', 0, 0.6, 0.01),
      BO('tCross', 'Crossed cards'),
      SL('tFill', 'Inner filler cards', 0, 80, 1),
      SL('tLeafWidth', 'Card width scale', 0.2, 3, 0.05),
    ],
  },
  {
    id: 'sketch',
    group: 'Tree',
    title: 'Draw branches',
    show: () => isTree(),
    controls: [
      AC('drawBranches', 'Draw branches with a pen…', () => actions.drawBranches()),
      SL('tSketchDepth', 'Depth swing', 0, 1.5, 0.01, { show: () => (P.tSketch || []).length > 0 && !isPalm() }),
      AC('clearSketch', 'Remove drawn branches', () => setSketch([]), { show: () => (P.tSketch || []).length > 0 }),
    ],
  },
  {
    id: 'growth',
    group: 'Tree',
    title: 'Age & season',
    show: () => isTree(),
    controls: [
      SL('tAge', 'Age (sapling to full grown)', 0.05, 1, 0.01),
      OP('tSeason', 'Season', { Summer: 'summer', Spring: 'spring', 'Blossom (pink)': 'blossom', Autumn: 'autumn', 'Winter (bare)': 'winter' }, { show: () => !isPalm() }),
      SL('tAutumnRed', 'Red leaves', 0, 1, 0.01, { show: () => !isPalm() && P.tSeason === 'autumn' }),
      SL('tWinterKeep', 'Dry leaves kept', 0, 1, 0.01, { show: () => !isPalm() && P.tSeason === 'winter' }),
    ],
  },
  {
    id: 'extras',
    group: 'Tree',
    title: 'Snow, fruit & blossoms',
    show: () => isTree() || P.mode === 'bush',
    controls: [
      SL('tSnow', 'Snow cover', 0, 1, 0.01),
      CO('tSnowColor', 'Snow colour', { show: () => P.tSnow > 0 }),
      AC('loadSnow', 'Load snow texture…', actions.loadSnow, { show: () => P.tSnow > 0 || !!state.snowTex }),
      AC('resetSnow', 'Reset snow texture', actions.resetSnow, { show: () => !!state.snowTex }),
      // A plant kit brings its own fruit and blossoms (see its section)
      SL('tFruit', 'Fruit / blossoms', 0, 1, 0.01, { show: () => (!isPalm() || (solidStyle() && !P.tSolidTex)) && !activeKit() }),
      OP('tFruitKind', 'Kind', { Fruit: 'fruit', Blossoms: 'blossom' }, { show: () => !isPalm() && !activeKit() && P.tFruit > 0 }),
      CO('tFruitColor', 'Colour', { show: () => !isPalm() && !activeKit() && P.tFruit > 0 }),
      SL('tFruitSize', 'Size', 0.02, 0.4, 0.005, { show: () => !isPalm() && !activeKit() && P.tFruit > 0 }),
      AC('loadFruit', 'Load fruit / blossom texture…', actions.loadFruit, { show: () => !isPalm() && !activeKit() && (P.tFruit > 0 || !!state.fruitTex) }),
      AC('resetFruit', 'Reset fruit / blossom texture', actions.resetFruit, { show: () => !!state.fruitTex }),
    ],
  },
  {
    id: 'palm',
    group: 'Tree',
    title: 'Palm fronds',
    show: () => isTree() && isPalm(),
    controls: [
      OP('tFrondForm', 'Leaf form', { 'Feather (frond)': 'feather', 'Fan (fan palm)': 'fan' }, {
        onChange: (v) => {
          // Follow with the matching built-in sheet, unless the user loaded their own
          if (ed.images.leaf || (P.tLeafSheet !== 'frond' && P.tLeafSheet !== 'fan')) return;
          P.tLeafSheet = v === 'fan' ? 'fan' : 'frond';
          dropTexLink('leaf');
          setLeafBase(makeLeafAtlas(P.tLeafSheet));
        },
      }),
      SL('tFronds', 'Fronds', 1, 40, 1, { show: () => !activeKit() }),
      SL('tFrondLen', 'Length', 0.2, 8, 0.05),
      SL('tFrondRise', 'Rise °', -30, 85, 1, { show: () => !activeKit() }),
      SL('tFrondDroop', 'Droop °', 0, 180, 1, { show: () => !activeKit() }),
      SL('tFrondSegs', 'Segments', 2, 16, 1),
      SL('tLeafWidth', 'Frond width scale', 0.2, 3, 0.05),
    ],
  },
  {
    id: 'cardshape',
    group: 'Foliage cards',
    title: 'Card shape & subdivision',
    show: () => imgShow() && (P.mode === 'bush' || (isTree() && !isPalm())),
    open: true,
    controls: [
      OP('cShape', 'Silhouette', { Quad: 'quad', Diamond: 'diamond', 'Fit to alpha': 'alpha', 'Leaf model (3D)': 'mesh' }),
      SL('cShapeN', 'Silhouette vertices', 6, 40, 1, { show: () => P.cShape === 'alpha' }),
      AC('importLeafMesh', 'Import leaf model (GLB)…', () => actions.importLeafMesh()),
      AC('clearLeafMesh', 'Remove leaf model', () => actions.clearLeafMesh(), { show: () => !!state.leafMesh }),
      OP('cMeshAxis', 'Model length axis', { Auto: 'auto', X: 'x', Y: 'y', Z: 'z' }, { show: () => P.cShape === 'mesh' && !!state.leafMesh }),
      BO('cMeshFlip', 'Flip stem and tip', { show: () => P.cShape === 'mesh' && !!state.leafMesh }),
      SL('cMeshScale', 'Model size', 0.2, 3, 0.01, { show: () => P.cShape === 'mesh' && !!state.leafMesh }),
      SL('cMeshWidth', 'Model width', 0.2, 3, 0.01, { show: () => P.cShape === 'mesh' && !!state.leafMesh }),
      SL('cSegsL', 'Length segments', 1, 8, 1, { show: () => P.cShape !== 'mesh' }),
      SL('cSegsW', 'Width segments (per side when folded)', 1, 6, 1, { show: () => P.cShape !== 'mesh' }),
    ],
  },
  {
    id: 'cardcurl',
    group: 'Foliage cards',
    title: 'Curl, twist & sag',
    adv: true,
    show: () => imgShow() && (P.mode === 'bush' || (isTree() && !isPalm())),
    controls: [
      SL('cCurl', 'Curl along length °', -120, 120, 1),
      SL('cCurlW', 'Curl across width', -1, 1, 0.01),
      SL('cTwist', 'Twist °', -180, 180, 1),
      SL('cSag', 'Tip gravity sag °', 0, 90, 1),
      SL('cVar', 'Random variation per card', 0, 1, 0.01),
    ],
  },
  {
    id: 'cardattach',
    group: 'Foliage cards',
    title: 'Pivot, orientation & normals',
    adv: true,
    show: () => imgShow() && (P.mode === 'bush' || (isTree() && !isPalm())),
    controls: [
      SL('cPivot', 'Pivot along card', -0.5, 0.8, 0.01),
      OP('cOrient', 'Orientation', { Outward: 'outward', 'Face up': 'up', Random: 'random', 'Crossed pair': 'cross' }),
      OP('cNormals', 'Normals', { 'Blend to sphere': 'blend', Flat: 'flat', 'Sphere (canopy centre)': 'sphere', Up: 'up' }),
    ],
  },
  {
    id: 'densecanopy',
    group: 'Foliage cards',
    title: 'Dense canopy (fewer cards)',
    show: () => imgShow() && (P.mode === 'bush' || (isTree() && !isPalm())),
    controls: [
      OP('cNormalSrc', 'Normals follow', { 'Ellipsoid (smooth)': 'ellipsoid', 'Canopy hull (shape)': 'hull' }),
      SL('cNormalSoft', 'Hull normal softness', 0.03, 0.6, 0.01, { show: () => P.cNormalSrc === 'hull' }),
      SL('cCorePts', 'Hull detail (points)', 6, 64, 1, { show: () => P.cNormalSrc === 'hull' || P.cCore || P.cShell > 0 }),
      BO('cCore', 'Solid canopy core'),
      SL('cCoreSize', 'Core size', 0.4, 1.05, 0.01, { show: () => P.cCore }),
      SL('cCoreDark', 'Core brightness', 0.1, 1.5, 0.01, { show: () => P.cCore }),
      OP('cCoreTex', 'Core surface', { 'Leaves (texture)': 'leaves', 'Flat colour': 'flat' }, { show: () => P.cCore }),
      SL('cCoreTile', 'Leaf texture tiling', 0.5, 10, 0.1, { show: () => P.cCore && P.cCoreTex !== 'flat' }),
      BO('cCoreCut', 'Cut out gaps (ragged edge)', { show: () => P.cCore && P.cCoreTex !== 'flat' }),
      AC('loadCore', 'Load core image…', actions.loadCore, { show: () => P.cCore && P.cCoreTex !== 'flat' }),
      AC('resetCore', 'Use auto leaf texture', () => actions.resetCore(), { show: () => P.cCore && P.cCoreTex !== 'flat' && !!state.coreTex }),
      SL('cShell', 'Shell cards', 0, 200, 1),
      SL('cShellSize', 'Shell card size', 0.5, 5, 0.05, { show: () => P.cShell > 0 }),
      SL('cShellVar', 'Shell size variation', 0, 0.8, 0.01, { show: () => P.cShell > 0 }),
      SL('cShellTilt', 'Shell tilt out °', 0, 70, 1, { show: () => P.cShell > 0 }),
    ],
  },
  {
    id: 'leafdepth',
    group: 'Foliage cards',
    title: 'Depth darkening & shell placement',
    show: () => imgShow() && (P.mode === 'bush' || (isTree() && !isPalm())),
    controls: [
      OP('cAODepth', 'Depth measured from', { Ellipsoid: 'ellipsoid', 'Canopy hull surface': 'hull' }),
      BO('cAOVert', 'Per-vertex darkening (card bases darker)'),
      SL('cAOTrunk', 'Darken toward trunk', 0, 1, 0.01),
      SL('tShellBias', 'Push leaves to outer shell', 0, 1, 0.01, { show: isTree }),
    ],
  },
  {
    id: 'shading',
    title: 'Shading',
    show: () => !isRock() && !isNodes() && (!isSolid() || P.mode === 'grass'),
    controls: [
      SL('roundness', 'Normal roundness', 0, 1, 0.01),
      BO('backfaces', 'Explicit back faces'),
      SL('alphaCut', 'Alpha cutoff', 0.05, 0.95, 0.01),
      BO('alphaCov', 'Alpha to coverage (softer cutouts)'),
      SL('colorVar', 'Color variation', 0, 1, 0.01),
      SL('innerAO', 'Inner darkening', 0, 1, 0.01),
      CO('tint', 'Tint'),
    ],
  },
  {
    id: 'rshape',
    group: 'Rock',
    title: 'Shape',
    show: rockShow,
    open: true,
    controls: [
      OP('rKind', 'Form', { 'Faceted block': 'faceted', 'Columns (basalt)': 'columns', 'River boulder / stones': 'river', 'River cluster': 'riverCluster', 'River ledge': 'riverLedge' }),
      SL('rSize', 'Size (m)', 0.05, 10, 0.01),
      SL('rSX', 'Width', 0.1, 4, 0.01),
      SL('rSY', 'Height', 0.1, 4, 0.01),
      SL('rSZ', 'Depth', 0.1, 4, 0.01),
      SL('rJitter', 'Irregularity', 0, 1, 0.01),
      SL('rDepth', 'Cut depth variation', 0, 0.5, 0.01),
      SL('rChips', 'Corner chips', 0, 12, 1, { show: () => P.rKind === 'faceted' }),
      SL('rChipDepth', 'Chip depth', 0, 0.6, 0.01, { show: () => P.rKind === 'faceted' }),
      SL('rStack', 'Stacked layers', 1, 8, 1, { show: () => P.rKind === 'faceted' }),
      SL('rColR', 'Column radius', 0.02, 0.4, 0.005, { show: () => P.rKind === 'columns' }),
      SL('rBevel', 'Edge bevel', 0, 0.3, 0.005, { show: () => !riverShow() }),
      SL('rBottom', 'Flat base level', 0.1, 1, 0.01, { show: () => P.rKind !== 'columns' }),
      SL('rSink', 'Sink into ground', 0, 0.5, 0.01),
    ],
  },
  {
    id: 'rsurf',
    group: 'Rock',
    title: 'Surface (realistic)',
    show: () => rockShow() && realRock() && !riverShow(),
    open: true,
    controls: [
      SL('rAmp', 'Weathering', 0, 0.15, 0.001),
      SL('rFreq', 'Weathering scale', 0.5, 6, 0.05),
      SL('rWarp', 'Warp', 0, 0.2, 0.005),
      SL('rCracks', 'Cracks', 0, 0.08, 0.001),
      SL('rCrackScale', 'Crack spacing', 0.5, 5, 0.05),
      SL('rStrata', 'Strata', 0, 1, 0.01),
      SL('rStrataThick', 'Strata thickness', 0.03, 0.4, 0.005),
      SL('rStrataTilt', 'Strata tilt (°)', 0, 45, 0.5),
      SL('rFine', 'Fine grain', 0, 0.03, 0.0005),
    ],
  },
  {
    id: 'rtopo',
    group: 'Rock',
    title: 'Topology',
    show: rockShow,
    open: true,
    controls: [
      SL('rPlanes', 'Cut planes (facets)', 4, 40, 1),
      SL('rBevelSegLow', 'Bevel segments', 0, 4, 1, { show: () => rockStyle() === 'lowpoly' && !riverShow() }),
      SL('rBevelSeg', 'Bevel segments', 0, 4, 1, { show: () => rockStyle() === 'stylized' && !riverShow() }),
      SL('rLodCuts', 'LOD2 cuts kept', 0.2, 1, 0.05, { show: () => !realRock() && !riverShow() }),
      SL('rTris', 'Triangle target (0 = use resolution)', 0, 200000, 50, { show: () => realRock() && !riverShow(), log: true, logMin: 200 }),
      SL('rRes', 'Resolution (cells across)', 6, 220, 1, { show: () => realRock() && !(P.rTris > 0) && !riverShow() }),
      SL('rLod1', 'LOD1 triangles (fraction)', 0.02, 1, 0.01, { show: () => realRock() && !riverShow() }),
      SL('rLod2', 'LOD2 triangles (fraction)', 0.01, 1, 0.01, { show: () => realRock() && !riverShow() }),
    ],
  },
  {
    id: 'rpile',
    group: 'Rock',
    title: 'Pile',
    show: rockShow,
    controls: [SL('rCount', 'Rocks', 1, 60, 1), SL('rPileR', 'Spread radius', 0, 6, 0.05), SL('rPileVar', 'Size variation', 0, 1, 0.01)],
  },
  {
    id: 'rcolor',
    group: 'Rock',
    title: 'Color',
    show: rockShow,
    controls: [
      CO('rColor', 'Rock color'),
      CO('rTopColor', 'Top colour'),
      SL('rTop', 'Top colour amount', 0, 1, 0.01),
      CO('rShadowColor', 'Shadow colour', { show: () => P.style === 'stylized' || riverShow() }),
      SL('rEdge', 'Edge highlight', 0, 1, 0.01, { show: () => !riverShow() }),
      SL('rColorVar', 'Color variation', 0, 1, 0.01, { show: () => !riverShow() }),
      SL('rFaceVar', 'Per-face shade', 0, 0.5, 0.01, { show: () => !realRock() || riverShow() }),
      SL('rCavity', 'Shadow / crevice darkening', 0, 1.5, 0.01),
      SL('rDirt', 'Ground dirt', 0, 1, 0.01, { show: () => realRock() && !riverShow() }),
      SL('rSpeckle', 'Speckle', 0, 1, 0.01, { show: () => realRock() && !riverShow() }),
      SL('rBands', 'Strata colour bands', 0, 1, 0.01, { show: () => realRock() && !riverShow() }),
      SL('rMoss', 'Moss / lichen', 0, 1, 0.01),
      SL('rMossPatches', 'Moss patches', 0, 8, 1, { show: riverShow }),
      SL('rMossSize', 'Moss patch size', 0.3, 2, 0.01, { show: riverShow }),
      SL('rMossHeight', 'Moss spread', 0, 1, 0.01),
      CO('rMossColor', 'Moss color'),
      AC('loadMoss', 'Load moss texture…', actions.loadMoss, { show: () => (P.rMoss > 0 || !!state.mossTex) && !riverShow() }),
      AC('resetMoss', 'Reset moss texture', actions.resetMoss, { show: () => !!state.mossTex && !riverShow() }),
      SL('tSnow', 'Snow cover', 0, 1, 0.01),
      CO('tSnowColor', 'Snow colour', { show: () => P.tSnow > 0 }),
      AC('loadSnow', 'Load snow texture…', actions.loadSnow, { show: () => P.tSnow > 0 || !!state.snowTex }),
      AC('resetSnow', 'Reset snow texture', actions.resetSnow, { show: () => !!state.snowTex }),
      BO('rUseTex', 'Use texture'),
      AC('loadRock', 'Load rock texture…', actions.loadRock),
      AC('resetRock', 'Reset rock texture', actions.resetRock),
      SL('rTexScale', 'Texture tiling', 0.1, 8, 0.05),
    ],
  },
  {
    id: 'solidtex',
    title: 'Textures',
    show: () => isSolid() && !isRock() && !isNodes(),
    open: true,
    controls: [
      BO('tSolidTex', 'Use textures'),
      OP('tLeafSheet', 'Built-in foliage texture', SHEETS, {
        show: () => P.tSolidTex && (P.mode === 'tree' || P.mode === 'bush'),
        onChange: (v) => {
          delete ed.images.leaf;
          dropTexLink('leaf');
          clearLeafPBR();
          if (state.solidLeafTex) {
            state.solidLeafTex.dispose();
            state.solidLeafTex = null;
          }
          setLeafBase(makeLeafAtlas(v));
        },
      }),
      AC('loadCard', 'Load foliage image…', actions.loadCard, { show: () => P.mode === 'tree' || P.mode === 'bush' }),
      AC('loadGrassImg', 'Load grass image…', actions.loadCard, { show: () => P.mode === 'grass' }),
      AC('drawLeaf', 'Draw a leaf or blade…', () => actions.drawLeaf()),
      AC('resetCard', 'Reset foliage / grass texture', actions.resetCard),
      AC('loadBark', 'Load bark image…', actions.loadBark, { show: isTree }),
      AC('resetBark', 'Reset bark texture', actions.resetBark, { show: isTree }),
      SL('alphaCut', 'Alpha cutoff', 0.05, 0.95, 0.01, { show: () => P.tSolidTex && (P.mode !== 'grass' || state.grassCustom) }),
      BO('alphaCov', 'Alpha to coverage (softer cutouts)', { show: () => P.tSolidTex && (P.mode !== 'grass' || state.grassCustom) }),
      CO('tint', 'Texture tint', { show: () => P.tSolidTex && P.mode !== 'grass' }),
    ],
  },
  {
    id: 'look',
    title: 'Low poly / stylized look',
    show: () => isSolid() && !isRock() && !isNodes(),
    open: true,
    controls: (() => {
      const tb = () => P.mode === 'tree' || P.mode === 'bush';
      const t = () => P.mode === 'tree';
      const g = () => P.mode === 'grass';
      return [
        CO('tLeafColor', 'Leaf colour (shadow)', { show: tb }),
        CO('tLeafColor2', 'Leaf colour (light)', { show: tb }),
        CO('tTrunkColor', 'Trunk colour', { show: t }),
        OP(
          'tCanopy',
          'Canopy form',
          { Auto: 'auto', 'Round clumps': 'blobs', 'Leafy clumps': 'leafy', 'Single crown': 'hull', 'Cone tiers': 'cones', 'Conifer skirts': 'skirts', 'Layered pads': 'pads' },
          { show: t }
        ),
        SL('tWeep', 'Hanging branches', 0, 1.5, 0.05, { show: () => t() && P.tCanopy === 'leafy' }),
        SL('tSkirtJagged', 'Skirt / pad jaggedness', 0, 1, 0.01, { show: () => t() && (P.tCanopy === 'skirts' || P.tCanopy === 'pads') }),
        SL('tBlobs', 'Clumps', 1, 60, 1, { show: t }),
        SL('tBlobSize', 'Clump size', 0.1, 4, 0.01, { show: tb }),
        SL('tBlobVar', 'Clump size variation', 0, 1, 0.01, { show: tb }),
        SL('tBlobLump', 'Clump lumpiness', 0, 0.8, 0.01, { show: tb }),
        SL('tTiers', 'Cone tiers', 1, 12, 1, { show: t }),
        SL('tConeR', 'Cone width', 0.2, 5, 0.05, { show: t }),
        CO('gColor', 'Grass base colour', { show: g }),
        CO('gColor2', 'Grass tip colour', { show: g }),
      ];
    })(),
  },
  {
    id: 'lookadv',
    title: 'Canopy geometry',
    adv: true,
    show: () => isSolid() && !isRock() && !isNodes() && P.mode !== 'grass',
    controls: [
      BO('tBlobAuto', 'Auto clump subdivision'),
      SL('tBlobSub', 'Clump subdivision', 0, 3, 1, { show: () => !P.tBlobAuto }),
      SL('tFacetJit', 'Facet jitter', 0, 0.5, 0.01),
      OP('tFoliageShade', 'Foliage shading', { Auto: 'auto', Flat: 'flat', Smooth: 'smooth' }),
      OP('tTrunkShade', 'Trunk shading', { Auto: 'auto', Flat: 'flat', Smooth: 'smooth' }, { show: isTree }),
      SL('tConeOverlap', 'Cone tier overlap', 0.5, 2, 0.01, { show: () => P.mode === 'tree' }),
      SL('tConeDroop', 'Cone tier droop', 0, 1, 0.01, { show: () => P.mode === 'tree' }),
    ],
  },
  {
    id: 'budget',
    title: 'Geometry budget',
    show: () => true,
    open: false,
    controls: [
      SL('triTarget', 'Triangle target, LOD0 (0 = off)', 0, 200000, 50, { show: () => !isRock(), log: true, logMin: 200 }),
      IN('budget', 'Triangles per part'),
    ],
  },
  {
    id: 'normals',
    title: 'Smoothing / normals',
    adv: true,
    show: () => P.mode !== 'grass' || isSolid(),
    controls: [
      OP('nMode', 'Normals', { 'As built': 'default', 'Auto smooth': 'auto', 'Hard edges': 'hard' }),
      SL('nAngle', 'Smooth below angle °', 0, 180, 1, { show: () => P.nMode === 'auto' }),
    ],
  },
  {
    id: 'export',
    title: 'Export',
    controls: [
      SL('lodCount', 'LOD count', 1, 3, 1, {
        onChange: () => {
          if (P.previewLod >= P.lodCount) P.previewLod = P.lodCount - 1;
        },
      }),
      BO('impOn', 'Impostor as farthest LOD (scatter, Godot)'),
      OP(
        'impPreset',
        'Impostor preset',
        {
          Custom: 'custom',
          ...Object.fromEntries(
            Object.entries(IMPOSTOR_PRESETS).map(([k, v]) => {
              const i = impostorAtlasInfo(v.frames, v.res);
              const name = { mobile: 'Mobile', balanced: 'Balanced', dense: 'Dense foliage', high: 'High detail' }[k] || k;
              return [`${name}: ${v.frames}×${v.frames} at ${v.res} px, ${i.side} px atlas (${i.mib.toFixed(1)} MiB), ${v.note}`, k];
            })
          ),
        },
        {
          show: () => P.impOn,
          onChange: (v: string) => {
            const pr = IMPOSTOR_PRESETS[v];
            if (pr) Object.assign(P, { impFrames: pr.frames, impRes: pr.res, impSS: pr.ss });
          },
        }
      ),
      SL('impFrames', 'Impostor frames per side', 4, 12, 1, { show: () => P.impOn, onChange: () => (P.impPreset = 'custom') }),
      SL('impRes', 'Impostor frame size (px)', 32, 256, 32, { show: () => P.impOn, onChange: () => (P.impPreset = 'custom') }),
      SL('impSS', 'Impostor supersampling ×', 1, 3, 1, { show: () => P.impOn, onChange: () => (P.impPreset = 'custom') }),
      AC('exportImp', 'Export impostor atlas (.png)', () => exportImpostorPng(), { show: () => P.impOn }),
      AC('exportGLB', 'Export GLB', actions.exportGLB, { accent: true }),
      SL('rigBones', 'Skinned export: bone budget', 8, 128, 1, { show: () => P.mode === 'tree' }),
      SL('rigLoop', 'Wind loop length (s), skinned export and sprites', 2, 12, 0.5, { show: () => P.mode === 'tree' }),
      AC('exportRig', 'Export skinned GLB with wind', () => exportSkinned(), { show: () => P.mode === 'tree' }),
      AC('exportEach', 'Export one per piece', actions.exportEach, { show: imgShow }),
      OP('spViews', '2D sprites: directions', { 'One (front)': 1, '4 around': 4, '8 around': 8, '16 around': 16 }),
      SL('spElev', '2D sprites: camera height °', 0, 89, 1),
      SL('spFrames', '2D sprites: wind frames (loop length above)', 1, 32, 1, { show: () => P.mode === 'tree' }),
      // Sprites show the asset being edited, not the whole group
      SL('spSize', '2D sprites: frame size (px)', 16, 1024, 1),
      SL('spSS', '2D sprites: supersampling', 1, 3, 1, { show: () => !P.spPixel }),
      BO('spPixel', '2D sprites: pixel art (hard edges)'),
      AC('exportSprites', 'Export 2D sprite sheet', () => exportSprites()),
      BO('turntable', 'Turntable'),
      AC('reframe', 'Frame camera', actions.reframe),
    ],
  },
  {
    id: 'tex',
    title: 'Texture optimizer',
    controls: [
      OP('texFilter', 'Texture filtering', { 'Smooth (linear)': 'linear', 'Pixelated (nearest)': 'nearest' }),
      OP('texMax', 'Max resolution', {
        '16': 16, '32': 32, '64': 64, '128': 128, '256': 256, '512': 512, '1024': 1024, '2048': 2048, '4096': 4096,
      }),
      BO('texPreview', 'Preview export resolution in viewport'),
      BO('texPOT', 'Power-of-two sizes'),
      BO('texLodScale', 'Half size per LOD'),
      OP('texOpaqueFmt', 'Bark / rock format', { 'JPEG (smaller)': 'jpeg', 'PNG (lossless)': 'png' }),
      SL('texJpegQ', 'JPEG quality', 0.4, 1, 0.01),
      BO('texAlphaBinary', 'Hard alpha edges'),
      AC('ps1Look', 'Apply PS1 look (64 px nearest)', () => {
        Object.assign(P, { texFilter: 'nearest', texMax: 64, texPreview: true, texAlphaBinary: true, nMode: 'hard' });
        schedule();
        notify();
      }),
      AC('smoothLook', 'Reset smooth textures', () => {
        Object.assign(P, { texFilter: 'linear', texMax: 1024, texPreview: false, texAlphaBinary: false, nMode: 'default' });
        schedule();
        notify();
      }),
      AC('check', 'Check export size', actions.check),
    ],
  },
];

export const decimalsOf = (s: number | string) => {
  const t = String(s);
  return t.includes('.') ? t.split('.')[1].length : 0;
};
export const getObj = (c: ControlDef) => (c.obj ? c.obj() : P);

let draftRockTimer: any = 0;
export function draftRock() {
  if (!isRock() || !realRock()) return;
  rockDraft = true;
  clearTimeout(draftRockTimer);
  draftRockTimer = setTimeout(() => {
    rockDraft = false;
    schedule(true);
  }, 450);
}

export function commitControl(c: ControlDef, v: any) {
  const obj = getObj(c);
  if (obj) obj[c.key] = v;
  if (c.onChange) c.onChange(v);
  if (!c.nosched) {
    draftRock();
    schedule();
  }
  notify();
}

export function finishControl(c: ControlDef, v: any) {
  if (c.onFinish) c.onFinish(v);
}

/* ====================================================================
   SCATTER SCENE
   ==================================================================== */
function scLayerDefaults(a: AssetRecord, i: number): ScatterLayerCfg {
  const d = { ...SC_LAYER0, seed: (i + 1) * 101 + 3 };
  if (a.mode === 'grass') Object.assign(d, { density: 260, smin: 0.8, smax: 1.4, align: 0.7, sink: 0.03, spacing: 0.1, clump: 0.45, clumpSize: 6, slope: 42, tint: 0.22, shadow: false });
  else if (a.mode === 'bush') Object.assign(d, { density: 2.5, smin: 0.8, smax: 1.3, align: 0.4, sink: 0.04, spacing: 1.6, clump: 0.8, clumpSize: 12, slope: 35, tint: 0.14 });
  else if (a.mode === 'tree') Object.assign(d, { density: 0.6, smin: 0.85, smax: 1.3, align: 0.1, sink: 0.02, spacing: 4.5, clump: 0.85, clumpSize: 26, slope: 28, tint: 0.1 });
  else if (a.mode === 'nodes') Object.assign(d, { density: 1.2, smin: 0.75, smax: 1.35, align: 0.25, sink: 0.05, spacing: 2.2, clump: 0.45, clumpSize: 16, slope: 40, tint: 0.1 });
  else Object.assign(d, { density: 1.4, smin: 0.5, smax: 1.5, align: 0.6, sink: 0.16, spacing: 1.5, clump: 0.3, clumpSize: 16, slope: 50, tint: 0.12 });
  return d;
}

export function scEnsure(g: GroupRecord): ScatterConfig {
  const s = (g.scatter = g.scatter || ({} as ScatterConfig));
  s.terrain = { ...SC_TERRAIN0, ...s.terrain };
  s.scene = { ...SC_SCENE0, ...s.scene };
  s.layers = s.layers || {};
  g.members.forEach((m, i) => {
    const a = lib.assets.get(m.assetId);
    if (a) s.layers[m.assetId] = { ...scLayerDefaults(a, i), ...s.layers[m.assetId] };
  });
  return s;
}

const scKits = new Map<string, ScatterKit>();
/* Shared foliage effect uniforms: wind sway and the season colour shift / leaf drop. */
const scWindU = { uTime: { value: 0 }, uWind: { value: 0 }, uSeason: { value: 0 } };
const FX_KEY = 'jforge.fx';
export const fxSettings: { windOn: boolean; wind: number } = (() => {
  try {
    const j = JSON.parse(localStorage.getItem(FX_KEY) || '{}');
    return { windOn: !!j.windOn, wind: typeof j.wind === 'number' ? clamp(j.wind, 0, 1) : 0.5 };
  } catch {
    return { windOn: false, wind: 0.5 };
  }
})();
export function setFxSettings(o: Partial<typeof fxSettings>) {
  Object.assign(fxSettings, o);
  try {
    localStorage.setItem(FX_KEY, JSON.stringify(fxSettings));
  } catch {}
  notify();
}
/** Season of the open group, 0 = summer, 0.5 = autumn, 1 = winter. */
export const seasonOf = (g: GroupRecord | null | undefined) => clamp(g?.season ?? 0, 0, 1);
export function seasonName(v: number) {
  return v < 0.12 ? 'Summer' : v < 0.4 ? 'Late summer' : v < 0.62 ? 'Autumn' : v < 0.85 ? 'Late autumn' : 'Winter';
}
export function setSeason(v: number) {
  const g = groupMode?.group;
  if (!g) return;
  g.season = clamp(v, 0, 1);
  scWindU.uSeason.value = g.season;
  if (scatterMode) {
    scLast.dirty = true;
    scFallenUpdate();
  }
  persistGroupSoon(g);
  notify();
}
let groupSaveT: any = 0;
function persistGroupSoon(g: GroupRecord) {
  clearTimeout(groupSaveT);
  groupSaveT = setTimeout(() => persist('groups', g), 400);
}
/* How many of a layer's instances stay in the season: grass thins out most, trees keep all. */
function seasonDensity(mode: string, season: number) {
  const w = smooth01(0.5, 1, season);
  return mode === 'grass' ? 1 - 0.55 * w : mode === 'bush' ? 1 - 0.25 * w : 1;
}
export const scRoot = new THREE.Group();
scRoot.name = 'scatter';

const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(1, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { hor: { value: new THREE.Color() }, zen: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:
      'uniform vec3 hor;uniform vec3 zen;varying vec3 vD;void main(){float t=clamp(vD.y,0.,1.);gl_FragColor=vec4(mix(hor,zen,pow(t,0.5)),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  })
);
skyDome.frustumCulled = false;
skyDome.renderOrder = -10;
skyDome.scale.setScalar(1500);
skyDome.visible = false;
skyDome.name = 'sky';

const scFar = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ roughness: 1 }));
scFar.rotation.x = -Math.PI / 2;
scFar.position.y = -0.06;
(scFar.material as THREE.MeshStandardMaterial).depthTest = false;
(scFar.material as THREE.MeshStandardMaterial).depthWrite = false;
scFar.renderOrder = -5;
scFar.frustumCulled = false;
scFar.receiveShadow = true;
scFar.name = 'far ground';

let scGroundTex: THREE.CanvasTexture | null = null;
function scGroundTexture() {
  if (scGroundTex) return scGroundTex;
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d')!;
  const rng = new RNG(99);
  x.fillStyle = '#bdbdbd';
  x.fillRect(0, 0, S, S);
  const wrap = (fn: (ox: number, oy: number) => void) => {
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) fn(ox, oy);
  };
  for (let i = 0; i < 70; i++) {
    const px = rng.next() * S;
    const py = rng.next() * S;
    const r = 18 + rng.next() * 60;
    const v = rng.next() < 0.5 ? 255 : 90;
    const a = 0.05 + rng.next() * 0.08;
    wrap((ox, oy) => {
      const gr = x.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, r);
      gr.addColorStop(0, `rgba(${v},${v},${v},${a})`);
      gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
      x.fillStyle = gr;
      x.fillRect(px + ox - r, py + oy - r, r * 2, r * 2);
    });
  }
  for (let i = 0; i < 9000; i++) {
    const px = rng.next() * S;
    const py = rng.next() * S;
    const l = 2 + rng.next() * 7;
    const a = rng.next() * Math.PI;
    const v = rng.next() < 0.55 ? (110 + rng.next() * 60) | 0 : (210 + rng.next() * 45) | 0;
    x.strokeStyle = `rgba(${v},${v},${v},${0.18 + rng.next() * 0.3})`;
    x.lineWidth = 0.6 + rng.next() * 1.1;
    wrap((ox, oy) => {
      x.beginPath();
      x.moveTo(px + ox, py + oy);
      x.lineTo(px + ox + Math.cos(a) * l, py + oy + Math.sin(a) * l);
      x.stroke();
    });
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return (scGroundTex = t);
}

const smooth01 = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const size01 = (terr: ScatterTerrainRuntime) => terr.size * 0.05;

export function scMakeTerrain(t: ScatterTerrain): ScatterTerrainRuntime {
  const size = t.size;
  const seg = clamp(Math.round(size / 0.8), 40, 220);
  const n = seg + 1;
  const half = size / 2;
  const step = size / seg;
  const nz = makeNoise((t.seed | 0) * 13 + 5);
  const H = new Float32Array(n * n);
  const gain = 0.22 + t.rough * 0.5;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = -half + i * step;
      const z = -half + j * step;
      let a = 1;
      let f = 1 / 46;
      let sum = 0;
      let norm = 0;
      for (let o = 0; o < 4; o++) {
        sum += a * nz(x * f + 3.1, 0.37 * o + 0.1, z * f - 1.7);
        norm += a;
        a *= gain;
        f *= 2.07;
      }
      const e = Math.min(half - Math.abs(x), half - Math.abs(z));
      H[j * n + i] = (sum / norm) * t.height * 1.6 * smooth01(0, size * 0.12, e);
    }
  }
  const at = (i: number, j: number) => H[clamp(j, 0, seg) * n + clamp(i, 0, seg)];
  const terr: ScatterTerrainRuntime = {
    size,
    seg,
    n,
    half,
    step,
    H,
    geo: null as any,
    h(x: number, z: number) {
      const u = clamp((x + half) / step, 0, seg - 1e-6);
      const v = clamp((z + half) / step, 0, seg - 1e-6);
      const i = u | 0;
      const j = v | 0;
      const fu = u - i;
      const fv = v - j;
      return lerp(lerp(H[j * n + i], H[j * n + i + 1], fu), lerp(H[(j + 1) * n + i], H[(j + 1) * n + i + 1], fu), fv);
    },
    normal(x: number, z: number, out: THREE.Vector3) {
      const e = step * 0.75;
      const dx = terr.h(x + e, z) - terr.h(x - e, z);
      const dz = terr.h(x, z + e) - terr.h(x, z - e);
      return out.set(-dx, 2 * e, -dz).normalize();
    },
  };
  const pos = new Float32Array(n * n * 3);
  const nor = new Float32Array(n * n * 3);
  const uv = new Float32Array(n * n * 2);
  const col = new Float32Array(n * n * 3);
  const idx = new Uint32Array(seg * seg * 6);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      pos[k * 3] = -half + i * step;
      pos[k * 3 + 1] = H[k];
      pos[k * 3 + 2] = -half + j * step;
      const dx = at(i + 1, j) - at(i - 1, j);
      const dz = at(i, j + 1) - at(i, j - 1);
      const l = Math.hypot(dx, 2 * step, dz);
      nor[k * 3] = -dx / l;
      nor[k * 3 + 1] = (2 * step) / l;
      nor[k * 3 + 2] = -dz / l;
      uv[k * 2] = ((i / seg) * size) / 4;
      uv[k * 2 + 1] = ((j / seg) * size) / 4;
    }
  }
  let q = 0;
  for (let j = 0; j < seg; j++) {
    for (let i = 0; i < seg; i++) {
      const a = j * n + i;
      const b = a + 1;
      const c = a + n;
      const d = c + 1;
      idx.set([a, c, b, b, c, d], q);
      q += 6;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  terr.geo = g;
  return terr;
}

export function scPaintTerrain(terr: ScatterTerrainRuntime, t: ScatterTerrain) {
  const { n, half, step, geo } = terr;
  const col = geo.attributes.color.array as Float32Array;
  const nz = makeNoise((t.seed | 0) * 7 + 91);
  const nz2 = makeNoise((t.seed | 0) * 3 + 17);
  const c1 = new THREE.Color(t.color);
  const c2 = new THREE.Color(t.color2);
  const earth = new THREE.Color('#6f6048');
  const far = new THREE.Color(t.color).lerp(c2, t.variation * 0.3);
  const c = new THREE.Color();
  const nor = geo.attributes.normal.array as Float32Array;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      const x = -half + i * step;
      const z = -half + j * step;
      const m = clamp(nz(x / 17, 0.5, z / 17) * 1.1 + 0.5, 0, 1);
      const fine = nz2(x / 2.3, 0.2, z / 2.3) * 0.5;
      c.copy(c1).lerp(c2, smooth01(0.25, 0.8, m) * t.variation);
      c.lerp(earth, smooth01(0.82, 0.62, nor[k * 3 + 1]) * 0.55);
      const b = 1 + fine * 0.16;
      c.multiplyScalar(b);
      const e = Math.min(half - Math.abs(x), half - Math.abs(z));
      c.lerp(far, 1 - smooth01(0, size01(terr), e));
      col[k * 3] = c.r;
      col[k * 3 + 1] = c.g;
      col[k * 3 + 2] = c.b;
    }
  }
  geo.attributes.color.needsUpdate = true;
  (scFar.material as THREE.MeshStandardMaterial).color.copy(far).multiplyScalar(1.0);
}

function scDisposeKit(k: ScatterKit | undefined) {
  if (!k) return;
  for (const l of k.lods) for (const p of l.parts) {
    p.geo.dispose();
    const u = (p.mat as THREE.ShaderMaterial).uniforms;
    if (u && u.uAtlas) u.uAtlas.value.dispose();
    p.mat.dispose();
  }
}

/* Not in userData: Material.clone() copies userData but not onBeforeCompile. */
const fxHeights = new WeakMap<THREE.Material, { value: number }>();
/** Bakes the impostor atlas for an asset from its second LOD (or the first when there is only one). */
export function impostorBakeFor(a: AssetRecord, ap?: ForgeParams): ImpostorBake | null {
  const prm = ap || ({ ...P0, ...a.params } as ForgeParams);
  const lod = Math.min(1, Math.max(0, (prm.lodCount | 0) - 1));
  const obj = buildAssetObject(a, lod);
  if (!obj) return null;
  try {
    return bakeImpostor(obj, clamp(prm.impFrames | 0 || 8, 3, 16), clamp(prm.impRes | 0 || 128, 32, 512), clamp(prm.impSS | 0 || 1, 1, 3));
  } finally {
    disposeObj(obj);
  }
}

const FX_DROP: Record<string, number> = { LeafCard: 0.92, LeafMesh: 0.92, Foliage: 0.6, GrassCard: 0.3, [KIT_MAT]: 0.6 };
function fxPatch(mat: THREE.Material, height: number) {
  const have = fxHeights.get(mat);
  if (have) {
    have.value = Math.max(0.2, height);
    return;
  }
  const hv = { value: Math.max(0.2, height) };
  fxHeights.set(mat, hv);
  mat.userData.scatter = true;
  const drop = FX_DROP[mat.name];
  const seasonal = drop !== undefined;
  mat.onBeforeCompile = (sh: any) => {
    sh.uniforms.uTime = scWindU.uTime;
    sh.uniforms.uWind = scWindU.uWind;
    sh.uniforms.uSeason = scWindU.uSeason;
    sh.uniforms.uWindH = hv;
    sh.uniforms.uFxDrop = { value: drop || 0 };
    sh.vertexShader =
      'uniform float uTime;uniform float uWind;uniform float uWindH;varying vec3 vFxP;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
 #ifdef USE_INSTANCING
 vec3 ffIp = vec3(instanceMatrix[3][0],instanceMatrix[3][1],instanceMatrix[3][2]);
 #else
 vec3 ffIp = vec3(0.0);
 #endif
 vFxP = ffIp + position;
 float ffK = clamp(position.y/uWindH,0.0,1.0); ffK*=ffK;
 float ffPh = ffIp.x*0.37+ffIp.z*0.29;
 vec2 ffSw = vec2(sin(uTime*1.6+ffPh)+0.45*sin(uTime*3.3+ffPh*1.9), 0.6*cos(uTime*1.25+ffPh*0.8));
 transformed.xz += ffSw*ffK*uWind*uWindH*0.06;`
      );
    if (seasonal) {
      sh.fragmentShader =
        'uniform float uSeason;uniform float uFxDrop;varying vec3 vFxP;\n' +
        sh.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
 if (uSeason > 0.002) {
  float ffLeaf = smoothstep(-0.03, 0.06, diffuseColor.g - max(diffuseColor.r, diffuseColor.b) * 0.9);
  vec3 ffCell = floor(vFxP * 3.0);
  float ffH = fract(sin(dot(ffCell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  float ffH2 = fract(sin(dot(ffCell + 7.0, vec3(39.346, 11.135, 83.155))) * 24634.6345);
  float ffLum = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
  vec3 ffAut = ffLum * 3.0 * mix(vec3(1.0, 0.72, 0.12), vec3(0.95, 0.3, 0.08), ffH);
  vec3 ffWin = ffLum * vec3(1.9, 1.3, 0.85);
  float ffA = smoothstep(0.0, 0.5, uSeason);
  float ffW = smoothstep(0.5, 1.0, uSeason);
  vec3 ffC = mix(mix(diffuseColor.rgb, ffAut, ffA), ffWin, ffW);
  diffuseColor.rgb = mix(diffuseColor.rgb, ffC, ffLeaf);
  if (ffLeaf > 0.5 && ffH2 < ffW * uFxDrop) discard;
 }`
        );
    }
  };
  mat.customProgramCacheKey = () => (seasonal ? 'ff-fx-s' : 'ff-fx');
  mat.needsUpdate = true;
}
const scPatchWind = fxPatch;

/** Patches the display materials of an object for wind and season, sized by the object's height. */
function fxApply(obj: THREE.Object3D | null) {
  if (!obj) return;
  const box = new THREE.Box3().setFromObject(obj);
  const h = box.isEmpty() ? 1 : box.max.y - Math.min(0, box.min.y);
  let isRockObj = false;
  obj.traverse((o: any) => {
    if (o.isMesh && (o.material === mats.rock || o.material?.name === 'Rock')) isRockObj = true;
  });
  if (isRockObj) return;
  obj.traverse((o: any) => {
    if (!o.isMesh || !o.material || o.material === mats.rock || o.material.name === 'Rock' || o.material === mats.moss || o.material.name === 'RockMoss') return;
    fxPatch(o.material, h);
  });
}

export async function scBuildKit(a: AssetRecord): Promise<ScatterKit> {
  const old = scKits.get(a.id);
  if (old && old.stamp === a.updated) return old;
  scDisposeKit(old);
  scKits.delete(a.id);
  await ensureRuntime(a);
  const nl = clamp(({ ...P0, ...a.params } as ForgeParams).lodCount | 0 || 3, 1, 3);
  const lods: ScatterKit['lods'] = [];
  for (let l = 0; l < nl; l++) {
    const obj = buildAssetObject(a, l);
    if (!obj) throw new Error('Could not build ' + a.name);
    obj.updateMatrixWorld(true);
    const parts: { geo: THREE.BufferGeometry; mat: THREE.Material; rock: boolean }[] = [];
    let tris = 0;
    obj.traverse((o: any) => {
      if (!o.isMesh) return;
      const geo = o.matrixWorld.equals(new THREE.Matrix4()) ? o.geometry : o.geometry.clone().applyMatrix4(o.matrixWorld);
      const mat = o.material;
      mat.userData.own = true;
      tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
      parts.push({ geo, mat, rock: a.mode === 'rock' });
    });
    lods.push({ parts, tris });
  }
  const box = new THREE.Box3();
  for (const p of lods[0].parts) {
    p.geo.computeBoundingBox();
    box.union(p.geo.boundingBox!);
  }
  const sz = box.getSize(V());
  const ctr = box.getCenter(V());
  const kit: ScatterKit = {
    stamp: a.updated,
    lods,
    height: Math.max(0.1, box.max.y),
    r: Math.max(0.1, sz.length() / 2),
    cy: ctr.y,
    sizeY: sz.y,
  };
  if (a.mode !== 'rock') for (const l of lods) for (const p of l.parts) scPatchWind(p.mat, kit.height);
  const ap = { ...P0, ...a.params } as ForgeParams;
  if (ap.impOn) {
    try {
      const bake = impostorBakeFor(a, ap);
      if (bake) {
        const q = new THREE.PlaneGeometry(1, 1);
        lods.push({ parts: [{ geo: q, mat: makeImpostorMaterial(bake, scWindU), rock: false }], tris: 2 });
        kit.imp = true;
      }
    } catch (err) {
      console.warn('Impostor bake failed', err);
    }
  }
  scKits.set(a.id, kit);
  return kit;
}

function scPlace(L: ScatterLayerCfg, terr: ScatterTerrainRuntime, kit: ScatterKit): ScatterPlacement {
  const rng = new RNG(L.seed * 7919 + 13);
  const half = terr.size / 2 - 1.5;
  const mk = L.mask && L.mask.length ? L.mask : null;
  const MN = mk ? Math.round(Math.sqrt(mk.length)) : 0;
  const cellW = mk ? terr.size / MN : 0;
  const cells: number[] = [];
  let area = (2 * half) ** 2;
  if (mk) {
    area = 0;
    for (let i = 0; i < mk.length; i++) {
      if (mk[i] > 5) {
        cells.push(i);
        area += (mk[i] / 255) * cellW * cellW;
      }
    }
  }
  const target = Math.min(SC_MAX_LAYER, Math.round(((mk ? L.paintDensity ?? L.density : L.density) * area) / 100));
  const m = new Float32Array(target * 16);
  const col = new Float32Array(target * 3);
  const scl = new Float32Array(target);
  const out: ScatterPlacement = { n: 0, m, col, sc: scl, target };
  if (!target) return out;
  const nz = makeNoise(L.seed * 31 + 7);
  const cs = Math.max(1, L.clumpSize);
  const sp = L.spacing;
  const sp2 = sp * sp;
  let grid: Int32Array | null = null;
  let cell = 0;
  let gw = 0;
  const px = new Float32Array(target);
  const pz = new Float32Array(target);
  if (sp > 0.02) {
    cell = sp / Math.SQRT2;
    gw = Math.ceil((2 * half) / cell) + 2;
    grid = new Int32Array(gw * gw).fill(-1);
  }
  const cosMax = Math.cos(L.slope * DEG);
  const maxT = target * 14 + 500;
  const q = new THREE.Quaternion();
  const q2 = new THREE.Quaternion();
  const pos = V();
  const scv = V();
  const nrm = V();
  const up = V();
  const mat = new THREE.Matrix4();
  const smin = Math.min(L.smin, L.smax);
  const smax = Math.max(L.smin, L.smax);
  let n = 0;
  let tries = 0;
  while (n < target && tries < maxT) {
    tries++;
    let x = (rng.next() * 2 - 1) * half;
    let z = (rng.next() * 2 - 1) * half;
    if (mk) {
      const c = cells[Math.floor(rng.next() * cells.length)];
      x = -terr.size / 2 + ((c % MN) + rng.next()) * cellW;
      z = -terr.size / 2 + (Math.floor(c / MN) + rng.next()) * cellW;
      if (Math.abs(x) > half || Math.abs(z) > half || rng.next() > mk[c] / 255) continue;
    } else if (L.clump > 0) {
      const v = nz(x / cs, 0.31, z / cs) * 1.25 + 0.5;
      const mkv = smooth01(0.2, 0.75, v);
      if (rng.next() > 1 - L.clump * (1 - mkv)) continue;
    }
    const y = terr.h(x, z);
    if (y < L.hmin || y > L.hmax) continue;
    terr.normal(x, z, nrm);
    if (nrm.y < cosMax) continue;
    let gx = 0;
    let gz = 0;
    if (grid) {
      gx = Math.floor((x + half) / cell);
      gz = Math.floor((z + half) / cell);
      let bad = false;
      for (let a = Math.max(0, gz - 2); a <= Math.min(gw - 1, gz + 2) && !bad; a++) {
        for (let b = Math.max(0, gx - 2); b <= Math.min(gw - 1, gx + 2); b++) {
          const o = grid[a * gw + b];
          if (o < 0) continue;
          const dx = px[o] - x;
          const dz = pz[o] - z;
          if (dx * dx + dz * dz < sp2) {
            bad = true;
            break;
          }
        }
      }
      if (bad) continue;
      grid[gz * gw + gx] = n;
    }
    px[n] = x;
    pz[n] = z;
    const s = smin + (smax - smin) * rng.next();
    const sxz = s * (1 + rng.sym() * 0.07);
    const sy = s * (1 + rng.sym() * 0.1);
    up.copy(UP).lerp(nrm, L.align).normalize();
    q.setFromUnitVectors(UP, up);
    q2.setFromAxisAngle(UP, L.rot ? rng.next() * Math.PI * 2 : 0);
    q.multiply(q2);
    pos.set(x, y - L.sink * kit.sizeY * sy, z);
    scv.set(sxz, sy, sxz);
    mat.compose(pos, q, scv);
    mat.toArray(m, n * 16);
    scl[n] = s;
    const b = 1 - L.tint * rng.next();
    const w = rng.next();
    col[n * 3] = b * (1 + L.tint * 0.5 * (w - 0.5));
    col[n * 3 + 1] = b;
    col[n * 3 + 2] = b * (1 - L.tint * 0.45 * w);
    n++;
  }
  out.n = n;
  return out;
}

function scDisposeMeshes(ly: ScatterLayerRuntime) {
  if (!ly.meshes) return;
  for (const arr of ly.meshes) for (const m of arr) {
    scRoot.remove(m);
    m.dispose();
  }
  ly.meshes = null;
  ly.iMat = null;
  ly.iCol = null;
}

function scBuildMeshes(ly: ScatterLayerRuntime) {
  scDisposeMeshes(ly);
  if (!ly.pl || !ly.kit) return;
  const n = ly.pl.n;
  if (!n) return;
  ly.iMat = [];
  ly.iCol = [];
  ly.meshes = [];
  ly.kit.lods.forEach((lod) => {
    const im = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16);
    const ic = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    im.setUsage(THREE.DynamicDrawUsage);
    ic.setUsage(THREE.DynamicDrawUsage);
    ly.iMat!.push(im);
    ly.iCol!.push(ic);
    ly.meshes!.push(
      lod.parts.map((p) => {
        const mesh = new THREE.InstancedMesh(p.geo, p.mat, 1);
        mesh.instanceMatrix = im;
        mesh.instanceColor = ic;
        mesh.count = 0;
        mesh.visible = false;
        mesh.frustumCulled = false;
        mesh.castShadow = !!ly.L.shadow && !(ly.kit!.imp && lod === ly.kit!.lods[ly.kit!.lods.length - 1]);
        mesh.receiveShadow = true;
        mesh.userData.layer = ly.id;
        scRoot.add(mesh);
        return mesh;
      })
    );
  });
  ly.counts = ly.kit.lods.map(() => 0);
}

const scFrustum = new THREE.Frustum();
const scPV = new THREE.Matrix4();
export const scLast = { pos: V(), quat: new THREE.Quaternion(), t: 0, dirty: true, zoom: 1 };

export function scUpdateLOD() {
  const S = scatterMode;
  if (!S) return;
  camera.updateMatrixWorld();
  scPV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  scFrustum.setFromProjectionMatrix(scPV);
  const pl = scFrustum.planes;
  const cx = camera.position.x;
  const cy = camera.position.y;
  const cz = camera.position.z;
  const bias = S.cfg.scene.lodBias;
  const isOrtho = camProj === 'ortho';
  const orthoD = isOrtho ? (orthoCam.userData.hh / Math.max(0.05, orthoCam.zoom)) / Math.tan(THREE.MathUtils.degToRad(perspCam.fov / 2)) : -1;
  const cull = S.cfg.scene.cam === 'top' || isOrtho ? 1e9 : S.cfg.scene.fog * 1.04;
  const T0 = 16 * bias;
  const T1 = 40 * bias;
  const T2 = 90 * bias;
  let inst = 0;
  let tris = 0;
  let total = 0;
  const lodTot = [0, 0, 0, 0];
  for (const ly of S.layers.values()) {
    if (!ly.pl || !ly.kit) continue;
    total += ly.pl.n;
    if (!ly.meshes) continue;
    const vis = ly.L.on;
    const n = Math.ceil(ly.pl.n * seasonDensity(ly.asset.mode, seasonOf(S.group)));
    const m = ly.pl.m;
    const col = ly.pl.col;
    const sc = ly.pl.sc;
    const k = ly.kit;
    const nl = k.lods.length;
    const cnt = new Array<number>(nl).fill(0);
    if (vis) {
      for (let i = 0; i < n; i++) {
        const o = i * 16;
        const s = sc[i];
        const r = k.r * s * 1.05;
        const px = m[o + 12];
        const py = m[o + 13] + k.cy * s;
        const pz = m[o + 14];
        const dx = px - cx;
        const dy = py - cy;
        const dz = pz - cz;
        const d = orthoD >= 0 ? orthoD : Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d - r > cull) continue;
        let ok = true;
        for (let p = 0; p < 6; p++) {
          const P_ = pl[p];
          if (P_.normal.x * px + P_.normal.y * py + P_.normal.z * pz + P_.constant < -r) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;
        const ratio = d / (k.r * s);
        const nr = k.imp ? nl - 1 : nl;
        let l = ratio < T0 ? 0 : ratio < T1 ? 1 : 2;
        if (l >= nr) l = nr - 1;
        if (k.imp && ratio >= T2) l = nl - 1;
        const a = ly.iMat![l].array as Float32Array;
        const c = ly.iCol![l].array as Float32Array;
        const w = cnt[l]++;
        const ow = w * 16;
        for (let e = 0; e < 16; e++) a[ow + e] = m[o + e];
        c[w * 3] = col[i * 3];
        c[w * 3 + 1] = col[i * 3 + 1];
        c[w * 3 + 2] = col[i * 3 + 2];
      }
    }
    for (let l = 0; l < nl; l++) {
      const c = cnt[l];
      const im = ly.iMat![l];
      const ic = ly.iCol![l];
      im.clearUpdateRanges();
      ic.clearUpdateRanges();
      if (c) {
        im.addUpdateRange(0, c * 16);
        ic.addUpdateRange(0, c * 3);
      }
      im.needsUpdate = ic.needsUpdate = true;
      for (const mesh of ly.meshes[l]) {
        mesh.count = c;
        mesh.visible = c > 0;
      }
      inst += c;
      tris += c * k.lods[l].tris;
      lodTot[l] += c;
    }
    ly.counts = cnt;
  }
  S.stat.inst = inst;
  S.stat.total = total;
  S.stat.tris = tris;
  S.stat.lod = lodTot;
  scLast.pos.copy(camera.position);
  scLast.quat.copy(camera.quaternion);
  scLast.dirty = false;
  scLast.t = performance.now();
}

let scBusyTok = 0;

function disposeGroundPBR(mat: THREE.MeshStandardMaterial) {
  if (mat.map && mat.map !== scGroundTex) mat.map.dispose();
  mat.normalMap?.dispose();
  mat.roughnessMap?.dispose();
  mat.aoMap?.dispose();
}

let scGroundTok = 0;

function scMakeGroundTex(canvas: HTMLCanvasElement, srgb: boolean, isAo = false) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.5, 0.5);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  if (isAo) tex.channel = 0;
  tex.needsUpdate = true;
  return tex;
}

/** Point the scatter ground at cfg.terrain.texId (and texNodeId). Image nodes are loaded before the
 *  graph is evaluated, so the ground never bakes the Image node's loading placeholder. */
function scApplyTerrainTexture(S: ScatterModeState, force = false) {
  if (!S.groundMat) return;
  const rawId = S.cfg.terrain.texId;
  const rec = rawId ? lib.textures.get(rawId) : undefined;
  const nodeId = rec && S.cfg.terrain.texNodeId && rec.nodes.some((n) => n.id === S.cfg.terrain.texNodeId)
    ? S.cfg.terrain.texNodeId
    : null;
  const key = rec ? rec.id + (nodeId ? '#' + nodeId : '') : null;
  if (!force && S.groundMat.userData.texKey === key) return;
  const tok = ++scGroundTok;
  if (!rec) {
    disposeGroundPBR(S.groundMat);
    S.groundMat.map = scGroundTexture();
    S.groundMat.normalMap = null;
    S.groundMat.roughnessMap = null;
    S.groundMat.aoMap = null;
    S.groundMat.roughness = 1;
    S.groundMat.userData.texId = null;
    S.groundMat.userData.texKey = null;
    S.groundMat.needsUpdate = true;
    return;
  }
  S.groundMat.userData.texKey = key;
  void preloadGraphImages(rec.nodes).then(() => {
    // A newer request or a disposed scatter scene wins. Not `scatterMode !== S`: on entry this runs
    // before scatterMode is set, and the texKey above would then block every later attempt.
    if (tok !== scGroundTok || !S.groundMat) return;
    const res = evaluateTextureGraph(rec.nodes, rec.edges, Math.min(512, rec.exportRes || 512), {
      selfId: rec.id,
      thumbs: false,
      targetNodeId: nodeId || undefined,
    });
    const albedo = (nodeId && res.nodeCanvases[nodeId]) || res.channels.albedo;
    disposeGroundPBR(S.groundMat);
    const mk = (canvas: HTMLCanvasElement, srgb: boolean, isAo = false) => {
      const tex = scMakeGroundTex(canvas, srgb, isAo);
      setTexFilter(tex, rec.filter === 'nearest');
      return tex;
    };
    S.groundMat.map = mk(albedo, true);
    S.groundMat.normalMap = mk(res.channels.normal, false);
    S.groundMat.roughnessMap = mk(res.channels.roughness, false);
    S.groundMat.aoMap = mk(res.channels.ao, false, true);
    S.groundMat.roughness = 1;
    S.groundMat.userData.texId = rec.id;
    S.groundMat.needsUpdate = true;
    scLast.dirty = true;
    notify();
  });
}

export function applyScatterGroundTexture(texId: string | null, nodeId: string | null = null): boolean {
  const S = scatterMode;
  if (!S || !S.groundMat) return false;
  S.cfg.terrain.texId = texId || null;
  S.cfg.terrain.texNodeId = texId ? nodeId : null;
  scApplyTerrainTexture(S, true);
  scLast.dirty = true;
  scSave();
  notify();
  return true;
}

function scTerrainMesh(S: ScatterModeState) {
  if (S.terrMesh) {
    scRoot.remove(S.terrMesh);
    S.terrMesh.geometry.dispose();
  }
  S.terr = scMakeTerrain(S.cfg.terrain);
  scPaintTerrain(S.terr, S.cfg.terrain);
  scApplyTerrainTexture(S);
  const mesh = new THREE.Mesh(S.terr.geo, S.groundMat!);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  scRoot.add(mesh);
  S.terrMesh = mesh;
}

async function scAddLayer(S: ScatterModeState, m: { assetId: string }) {
  const a = lib.assets.get(m.assetId);
  if (!a) return;
  const ly: ScatterLayerRuntime = { id: a.id, asset: a, L: S.cfg.layers[a.id], kit: null, pl: null, meshes: null, counts: [0, 0, 0] };
  ly.kit = await scBuildKit(a);
  S.layers.set(a.id, ly);
  ly.pl = scPlace(ly.L, S.terr!, ly.kit);
  scBuildMeshes(ly);
}

export async function enterScatter(gid?: string) {
  if (scatterMode) return true;
  hideCompare();
  const g = lib.groups.get(gid || (groupMode ? groupMode.group.id : ''));
  if (!g) return false;
  const prevProj = camProj;
  if (!groupMode || groupMode.group !== g) await openGroup(g.id);
  if (!groupMode || groupMode.group !== g || scatterMode) return false;
  flushSave();
  const tok = ++scBusyTok;
  busy(true);
  try {
    const cfg = scEnsure(g);
    const S: ScatterModeState = {
      group: g,
      cfg,
      layers: new Map(),
      sel: null,
      keys: new Set(),
      stat: { inst: 0, total: 0, tris: 0, lod: [0, 0, 0], fps: 0, calls: 0, gtris: 0 },
      groundMat: null,
      prev: { env: envName, grid: gridSize, fov: (camera as THREE.PerspectiveCamera).fov, proj: prevProj },
      shadowC: V(1e9, 0, 0),
      lastStat: 0,
      t: performance.now(),
    };
    S.groundMat = new THREE.MeshStandardMaterial({ map: scGroundTexture(), vertexColors: true, roughness: 1, metalness: 0 });
    scApplyTerrainTexture(S);
    scTerrainMesh(S);
    for (const m of g.members) await scAddLayer(S, m);
    if (tok !== scBusyTok || (groupMode && groupMode.group !== g)) {
      scDisposeScatter(S);
      return false;
    }
    scatterMode = S;
    S.sel = g.members.length ? g.members[0].assetId : null;
    groupRoot.visible = false;
    selBox.visible = false;
    syncGeoGizmo(null, null, false);
    ground.visible = false;
    if (grid) grid.visible = false;
    scene.add(scRoot, skyDome);
    scRoot.add(scFar);
    document.body.classList.add('scatter');
    setEnv(cfg.scene.env);
    scApplyScene();
    scFallenBuild(S);
    scApplyCam(cfg.scene.cam, true);
    scUpdateLOD();
    scUpdateStatChip();
    notify();
    return true;
  } catch (err: any) {
    note('Scatter failed: ' + (err.message || err));
    console.error(err);
    return false;
  } finally {
    busy(false);
  }
}

function scDisposeScatter(S: ScatterModeState) {
  scFallenDispose();
  for (const ly of S.layers.values()) scDisposeMeshes(ly);
  if (S.terrMesh) {
    scRoot.remove(S.terrMesh);
    S.terrMesh.geometry.dispose();
    S.terrMesh = null;
  }
  if (S.groundMat) {
    disposeGroundPBR(S.groundMat);
    S.groundMat.dispose();
    S.groundMat = null;
  }
  scGroundTok++;
}

export function exitScatter() {
  const S = scatterMode;
  if (!S) {
    scBusyTok++;
    return;
  }
  scBusyTok++;
  scSave(true);
  setPaint({ on: false });
  scatterMode = null;
  scDisposeScatter(S);
  for (const k of scKits.values()) scDisposeKit(k);
  scKits.clear();
  scene.remove(scRoot, skyDome);
  scRoot.remove(scFar);
  document.body.classList.remove('scatter');
  groupRoot.visible = true;
  ground.visible = true;
  controls.enableZoom = controls.enablePan = true;
  controls.minDistance = 0;
  controls.maxDistance = Infinity;
  controls.minPolarAngle = 0;
  controls.maxPolarAngle = Math.PI;
  (camera as THREE.PerspectiveCamera).fov = S.prev.fov;
  camera.updateProjectionMatrix();
  if (S.prev.proj === 'ortho') setCamProj(S.prev.proj);
  sun.shadow.mapSize.set(2048, 2048);
  if (sun.shadow.map) {
    sun.shadow.map.dispose();
    (sun.shadow as any).map = null;
  }
  setEnv(S.prev.env, S.prev.grid);
  if (grid) grid.visible = true;
  if (current) {
    const st = stats(current);
    updateStats(st);
    clearTimeout(lodTimer);
    lodTimer = setTimeout(() => lodStats(st.tris), 350);
  }
  scWindU.uWind.value = 0;
  if (groupMode) {
    groupMode.items.forEach(updateMemberBox);
    needFrame = true;
    frame();
  }
  notify();
}

let scSaveT: any = 0;
export function scSave(now?: boolean) {
  const S = scatterMode;
  if (!S) return;
  clearTimeout(scSaveT);
  const go = () => {
    scSaveT = 0;
    persist('groups', S.group);
  };
  if (now) go();
  else scSaveT = setTimeout(go, 400);
}

export function scApplyEnv() {
  const S = scatterMode;
  if (!S) return;
  const e = SC_ENV[envName] || SC_ENV.sky;
  const fog = S.cfg.scene.fog;
  const top = S.cfg.scene.cam === 'top';
  const hor = new THREE.Color(e.hor);
  scene.background = hor;
  const flat = top || camProj === 'ortho';
  scene.fog = new THREE.Fog(hor, flat ? 1e6 : fog * 0.22, flat ? 2e6 : fog);
  skyDome.visible = envName === 'sky';
  skyDome.material.uniforms.hor.value.copy(hor);
  skyDome.material.uniforms.zen.value.set(e.zen);
  S.cfg.scene.env = envName;
}

export function scApplyScene() {
  const S = scatterMode;
  if (!S) return;
  const sc = S.cfg.scene;
  scApplyEnv();
  if (S.groundMat) S.groundMat.color.set(0xffffff);
  (scFar.material as THREE.MeshStandardMaterial).map = scGroundTexture();
  (scFar.material as THREE.MeshStandardMaterial).map!.repeat.set(1, 1);
  sun.castShadow = !!sc.shadows;
  scWindU.uWind.value = sc.windOn ? sc.wind : 0;
  for (const ly of S.layers.values()) {
    if (ly.meshes) ly.meshes.forEach((arr, li) => { const imp = !!ly.kit?.imp && li === ly.meshes!.length - 1; for (const m of arr) m.castShadow = sc.shadows && !!ly.L.shadow && !imp; });
  }
  scLast.dirty = true;
}

function scSunFollow(force: boolean) {
  const S = scatterMode;
  if (!S || !S.terr) return;
  const t = controls.target;
  const e = S.cfg.scene.cam === 'walk' ? 42 : clamp(S.terr.size * 0.55, 22, 75);
  if (!force && S.shadowC.distanceTo(t) < e * 0.25 && S.shadowE === e) return;
  S.shadowC.copy(t);
  S.shadowE = e;
  const dir = V(6, 10, 4).normalize();
  sun.position.copy(t).addScaledVector(dir, 120);
  sun.target.position.copy(t);
  sun.target.updateMatrixWorld();
  Object.assign(sun.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 5, far: 260 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(e > 50 ? 4096 : 2048, e > 50 ? 4096 : 2048);
  if (sun.shadow.map && sun.shadow.map.width !== sun.shadow.mapSize.x) {
    sun.shadow.map.dispose();
    (sun.shadow as any).map = null;
  }
}

const EYE = 1.7;
export function scApplyCam(kind: ScatterCam, _fresh?: boolean) {
  const S = scatterMode;
  if (!S || !S.terr) return;
  const sc = S.cfg.scene;
  const size = S.terr.size;
  sc.cam = kind;
  if (kind === 'walk' && paintState.on) setPaint({ on: false });
  controls.enableZoom = controls.enablePan = true;
  controls.minDistance = 0.3;
  controls.maxDistance = size * 3;
  controls.minPolarAngle = 0;
  controls.maxPolarAngle = Math.PI / 2.02;
  if (kind === 'walk' && camProj === 'ortho') setCamProj('persp');
  const ortho = camProj === 'ortho';
  const pcam = perspCam;
  pcam.fov = 45;
  pcam.near = 0.1;
  pcam.far = 2500;
  if (kind === 'orbit') {
    const c = V(0, S.terr.h(0, 0) + 1.5, 0);
    const d = size * 0.58;
    controls.target.copy(c);
    camera.position.copy(c).add(V(0.3, 0.55, 0.78).normalize().multiplyScalar(d));
  } else if (kind === 'top') {
    controls.target.set(0, 0, 0);
    camera.position.set(0.001, size * 1.3, 0);
    controls.maxPolarAngle = Math.PI / 2.02;
  } else {
    pcam.fov = 62;
    const z = Math.min(size * 0.28, 40);
    const x = -size * 0.08;
    const y = S.terr.h(x, z) + EYE;
    camera.position.set(x, y, z);
    const fwd = V(0.18, -0.015, -1).normalize();
    controls.target.copy(camera.position).addScaledVector(fwd, 0.02);
    controls.enableZoom = controls.enablePan = false;
    controls.minDistance = 0.02;
    controls.maxDistance = 0.02;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI - 0.25;
  }
  if (ortho) {
    orthoCam.userData.hh = Math.max(0.5, camera.position.distanceTo(controls.target) * Math.tan(THREE.MathUtils.degToRad(pcam.fov / 2)));
    orthoCam.zoom = 1;
    orthoCam.near = -size * 3;
    orthoCam.far = size * 3;
    resize();
  }
  camera.updateProjectionMatrix();
  controls.update();
  scApplyEnv();
  scSunFollow(true);
  scLast.dirty = true;
  scSave();
  notify();
}

function scWalk(dt: number) {
  const S = scatterMode;
  if (!S || !S.terr || S.cfg.scene.cam !== 'walk' || !S.keys.size) return;
  const f = V();
  camera.getWorldDirection(f);
  f.y = 0;
  if (f.lengthSq() < 1e-6) return;
  f.normalize();
  const r = V(-f.z, 0, f.x);
  const v = V();
  if (S.keys.has('w') || S.keys.has('arrowup')) v.add(f);
  if (S.keys.has('s') || S.keys.has('arrowdown')) v.sub(f);
  if (S.keys.has('d') || S.keys.has('arrowright')) v.add(r);
  if (S.keys.has('a') || S.keys.has('arrowleft')) v.sub(r);
  if (!v.lengthSq()) return;
  v.normalize().multiplyScalar((S.keys.has('shift') ? 7 : 2.6) * dt);
  const half = S.terr.half - 1;
  const nx = clamp(camera.position.x + v.x, -half, half);
  const nz = clamp(camera.position.z + v.z, -half, half);
  const ny = S.terr.h(nx, nz) + EYE;
  const d = V(nx - camera.position.x, ny - camera.position.y, nz - camera.position.z);
  camera.position.add(d);
  controls.target.add(d);
}

export function scFrame() {
  if (scatterMode) scApplyCam(scatterMode.cfg.scene.cam);
}

export function scTick() {
  const S = scatterMode;
  if (!S) return;
  const now = performance.now();
  const dt = Math.min(0.25, (now - S.t) / 1000);
  S.t = now;
  if (dt > 0) S.stat.fps = S.stat.fps ? S.stat.fps * 0.9 + 0.1 / dt : 1 / dt;
  scWalk(dt);
  scWindU.uTime.value = now / 1000;
  skyDome.position.copy(camera.position);
  const zoomed = Math.abs(camera.zoom - scLast.zoom) > 1e-4;
  scLast.zoom = camera.zoom;
  if (zoomed) scLast.dirty = true;
  const moved =
    camera.position.distanceToSquared(scLast.pos) > 0.0004 || 1 - Math.abs(camera.quaternion.dot(scLast.quat)) > 2e-6;
  if ((moved || scLast.dirty) && now - scLast.t > 110) scUpdateLOD();
  scSunFollow(false);
  if (now - S.lastStat > 500) {
    S.lastStat = now;
    scUpdateStatChip();
  }
}

export function scAfterRender() {
  const S = scatterMode;
  if (!S) return;
  const i = renderer.info.render;
  S.stat.calls = i.calls;
  S.stat.gtris = i.triangles;
}

export function scUpdateStatChip() {
  if (!scatterMode) return;
  notify();
}

const scQ = { timer: 0 as any, layers: new Set<string>(), terrain: false, color: false };
export function scQueue(opts: { terrain?: boolean; color?: boolean; layer?: string; now?: boolean }) {
  if (opts.terrain) scQ.terrain = true;
  if (opts.color) scQ.color = true;
  if (opts.layer) scQ.layers.add(opts.layer);
  clearTimeout(scQ.timer);
  scQ.timer = setTimeout(scFlushQ, opts.now ? 0 : 150);
}

export function scFlushQ() {
  const S = scatterMode;
  if (!S) {
    scQ.layers.clear();
    scQ.terrain = scQ.color = false;
    return;
  }
  scQ.timer = 0;
  if (scQ.terrain) {
    scTerrainMesh(S);
    for (const ly of S.layers.values()) scReplace(S, ly);
  } else {
    if (scQ.color && S.terr) scPaintTerrain(S.terr, S.cfg.terrain);
    for (const id of scQ.layers) {
      const ly = S.layers.get(id);
      if (ly) scReplace(S, ly);
    }
  }
  scQ.layers.clear();
  scQ.terrain = scQ.color = false;
  scApplyScene();
  scUpdateLOD();
  scUpdateStatChip();
  scSave();
  notify();
}

function scReplace(S: ScatterModeState, ly: ScatterLayerRuntime) {
  if (!S.terr || !ly.kit) return;
  ly.pl = scPlace(ly.L, S.terr, ly.kit);
  scBuildMeshes(ly);
  scApplyScene();
  scFallenBuild(S);
}

/* Fallen leaves: small tinted quads scattered under trees and bushes, shown more as the season advances. */
const FALLEN_MAX = 14000;
let scFallen: THREE.InstancedMesh | null = null;
let scFallenN = 0;
function scFallenDispose() {
  if (!scFallen) return;
  scRoot.remove(scFallen);
  scFallen.geometry.dispose();
  (scFallen.material as THREE.Material).dispose();
  scFallen.dispose();
  scFallen = null;
  scFallenN = 0;
}
export function scFallenBuild(S: ScatterModeState | null = scatterMode) {
  scFallenDispose();
  if (!S || !S.terr) return;
  const src: { x: number; z: number; r: number }[] = [];
  for (const ly of S.layers.values()) {
    if (!ly.pl || !ly.kit || !ly.L.on || (ly.asset.mode !== 'tree' && ly.asset.mode !== 'bush')) continue;
    const per = ly.asset.mode === 'tree' ? 70 : 24;
    const n = Math.min(ly.pl.n, Math.ceil(FALLEN_MAX / per));
    for (let i = 0; i < n; i++) {
      const o = i * 16;
      const s = ly.pl.sc[i];
      for (let k = 0; k < per; k++) src.push({ x: ly.pl.m[o + 12], z: ly.pl.m[o + 14], r: ly.kit.r * s * (ly.asset.mode === 'tree' ? 0.75 : 0.9) });
    }
  }
  if (!src.length) return;
  const total = Math.min(FALLEN_MAX, src.length);
  const rng = new RNG(4242);
  const geo = new THREE.PlaneGeometry(0.16, 0.1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide, vertexColors: false });
  const mesh = new THREE.InstancedMesh(geo, mat, total);
  mesh.frustumCulled = false;
  mesh.name = 'fallen leaves';
  const mt = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const q2 = new THREE.Quaternion();
  const pos = V();
  const sc = V();
  const nrm = V();
  const c = new THREE.Color();
  // shuffle so showing a fraction thins the pile evenly
  for (let i = src.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [src[i], src[j]] = [src[j], src[i]];
  }
  for (let i = 0; i < total; i++) {
    const a = src[i];
    const ang = rng.next() * Math.PI * 2;
    const d = Math.sqrt(rng.next()) * a.r;
    const x = clamp(a.x + Math.cos(ang) * d, -S.terr.half, S.terr.half);
    const z = clamp(a.z + Math.sin(ang) * d, -S.terr.half, S.terr.half);
    S.terr.normal(x, z, nrm);
    q.setFromUnitVectors(UP, nrm);
    q2.setFromAxisAngle(UP, rng.next() * Math.PI * 2);
    q.multiply(q2);
    const s = 0.7 + rng.next() * 0.9;
    pos.set(x, S.terr.h(x, z) + 0.012, z);
    sc.set(s, s, s);
    mt.compose(pos, q, sc);
    mesh.setMatrixAt(i, mt);
    const t = rng.next();
    c.setHSL(0.02 + t * 0.1, 0.65 - t * 0.2, 0.28 + rng.next() * 0.14);
    mesh.setColorAt(i, c);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  scFallen = mesh;
  scFallenN = total;
  scRoot.add(mesh);
  scFallenUpdate();
}
export function scFallenUpdate() {
  if (!scFallen) return;
  const season = seasonOf(scatterMode?.group);
  const amt = smooth01(0.18, 0.7, season);
  scFallen.count = Math.floor(scFallenN * amt);
  scFallen.visible = scFallen.count > 0;
}

export async function scRebuildLayer(assetId: string) {
  const S = scatterMode;
  if (!S) return;
  const ly = S.layers.get(assetId);
  const a = lib.assets.get(assetId);
  if (!ly || !a) return;
  ly.asset = a;
  ly.kit = await scBuildKit(a);
  scReplace(S, ly);
  scUpdateLOD();
  scUpdateStatChip();
  notify();
}

export function scSelect(id: string) {
  const S = scatterMode;
  if (!S) return;
  S.sel = id;
  notify();
}

function scLayout() {
  const S = scatterMode;
  if (!S || !S.terr) return null;
  const r = (v: number, d: number) => +v.toFixed(d);
  const p = V();
  const q = new THREE.Quaternion();
  const s = V();
  const mt = new THREE.Matrix4();
  const t = S.cfg.terrain;
  const T = S.terr;
  const gridN = Math.min(T.seg, 128);
  const hg: number[] = [];
  for (let j = 0; j <= gridN; j++) {
    for (let i = 0; i <= gridN; i++) hg.push(r(T.h(-T.half + (i / gridN) * T.size, -T.half + (j / gridN) * T.size), 3));
  }
  return {
    format: 'foliage-forge-scatter',
    version: 1,
    units: 'm',
    up: 'Y',
    generator: 'jForge',
    group: S.group.name,
    terrain: {
      ...t,
      heightGrid: {
        n: gridN + 1,
        size: T.size,
        order: 'row-major, rows run along +z, columns along +x, origin at the patch centre',
        data: hg,
      },
    },
    assets: S.group.members
      .filter((m) => S.layers.has(m.assetId))
      .map((m) => {
        const ly = S.layers.get(m.assetId)!;
        const a = ly.asset;
        const pl = ly.pl!;
        const tr: number[][] = [];
        if (ly.L.on) {
          for (let i = 0; i < pl.n; i++) {
            mt.fromArray(pl.m, i * 16).decompose(p, q, s);
            tr.push([r(p.x, 3), r(p.y, 3), r(p.z, 3), r(q.x, 4), r(q.y, 4), r(q.z, 4), r(q.w, 4), r(s.x, 3), r(s.y, 3), r(s.z, 3)]);
          }
        }
        return {
          id: a.id,
          name: a.name,
          type: a.mode,
          style: a.style,
          visible: ly.L.on,
          count: tr.length,
          format: '[px,py,pz,qx,qy,qz,qw,sx,sy,sz]',
          settings: { ...ly.L },
          transforms: tr,
        };
      }),
  };
}

export function scExportLayout(save = true) {
  const lay = scLayout();
  if (!lay) return null;
  if (save) download(new Blob([JSON.stringify(lay)], { type: 'application/json' }), safeName(lay.group) + '_scatter_layout.json');
  return lay;
}

export function memberScreenPos(id: string) {
  const it = groupMode && groupMode.items.get(id);
  if (!it) return null;
  const b = new THREE.Box3().setFromObject(it.wrap);
  const c = b.getCenter(V()).project(camera);
  const r = renderer.domElement.getBoundingClientRect();
  return { x: r.left + ((c.x + 1) / 2) * r.width, y: r.top + ((1 - c.y) / 2) * r.height };
}

/* ---- boot ---- */
setEnv('studio');
rebuild(true);

export const ready = (async () => {
  const ok = await IDB.open();
  if (ok) {
    for (const k of await IDB.all('kits')) {
      try {
        plantKits.set(k.id, await parseKit(k));
      } catch (err) {
        console.warn('Kit could not be read', k.name, err);
      }
    }
    for (const p of await IDB.all('projects')) lib.projects.set(p.id, p);
    for (const a of await IDB.all('assets')) {
      migrateParams(a.params);
      if (!a.projectId) a.projectId = 'default';
      lib.assets.set(a.id, a);
    }
    for (const g of await IDB.all('groups')) {
      if (!g.projectId) g.projectId = 'default';
      lib.groups.set(g.id, g);
    }
    for (const t of await IDB.all('textures')) {
      if (!t.projectId) t.projectId = 'default';
      lib.textures.set(t.id, t);
    }
  }
  if (!lib.projects.size) {
    const def: ProjectRecord = { id: 'default', name: 'Default project', created: Date.now() };
    lib.projects.set(def.id, def);
    persist('projects', def);
  }
  let savedProj: string | null = null;
  try {
    savedProj = localStorage.getItem(PROJ_KEY);
  } catch {}
  lib.projectId = savedProj && lib.projects.has(savedProj) ? savedProj : [...lib.projects.keys()][0];
  lib.ready = true;
  notify();
  let last: string | null = null;
  try {
    last = localStorage.getItem(LAST_KEY);
  } catch {}
  if (last && lib.assets.has(last) && !ed.id && !saveTimer) await loadAsset(last);
})();

lib.pending = lib.pending.then(() => ready);

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushSave();
      if (scSaveT) scSave(true);
    }
  });
}
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    flushSave();
    if (scSaveT) scSave(true);
  });

  (window as any).__ff = {
    P,
    P0,
    state,
    sketchBranches,
    setLeafMesh,
    applyClumps,
    makeClumpAtlas,
    applyClumpPreset,
    CLUMP_PRESETS,
    CLUMP_LAYOUTS,
    migrateParams,
    setBase,
    get stripView() {
      return stripView;
    },
    set stripView(v: StripView) {
      setStripView(v);
    },
    buildObject,
    exporter,
    exportLODBundle,
    exportSkinned,
    exportSprites,
    spriteSheetForCurrent,
    skeletonOf,
    lodSwitches,
    collidersForCurrent,
    splitImage,
    setSheet,
    schedule,
    rebuild,
    exportFiles,
    patchGLB,
    cropAtlas,
    makeZip,
    PRESETS,
    BUSH_PRESETS,
    GRASS_PRESETS,
    ROCK_PRESETS,
    TREE_DEFAULTS,
    BUSH_DEFAULTS,
    GRASS_DEFAULTS,
    ROCK_DEFAULTS,
    kits: { plantKits, addPlantKit, removePlantKit, setKitRole, chooseKit, kitList, kitNotice },
    forceFrame: () => {
      needFrame = true;
    },
    reframe: () => frame(),
    exportEachPiece,
    stats,
    scene,
    get current() {
      return current;
    },
    exportGLB,
    exportGodot,
    godotInputForCurrent,
    get actions() {
      return actions;
    },
    get gui() {
      return { controllersRecursive: () => [], harmless: true };
    },
    ready,
    ui: {
      refreshUI: () => notify(),
      refreshChrome: () => notify(),
      refreshPieceEditor: () => notify(),
      updateFolders: () => notify(),
      buildInspector: () => {},
      renderLibrary: () => notify(),
      renderPieces: () => notify(),
      sections: SECTIONS,
      get secEls() {
        return [];
      },
      setType,
      setStyle,
      isPs1Look,
      setPs1Look,
      togglePs1Look,
      applyPolyPreset,
      showInfo,
      memberScreenPos,
      pickAt: (x: number, y: number) => pickMemberAtFn(x, y),
      get viewMode() {
        return viewState.mode;
      },
      get env() {
        return envName;
      },
      setEnv: (n: EnvName) => {
        setEnv(n);
      },
      get ed() {
        return ed;
      },
      uiState,
      get groupMode() {
        return groupMode;
      },
      get camera() {
        return camera;
      },
      setCamProj,
      setCamAngle,
      renderer,
      get busy() {
        return isBusy() ? 'flex' : 'none';
      },
    },
    lib: {
      saveAsset: () => {
        clearTimeout(saveTimer);
        saveTimer = 0;
        return saveCurrent(true)?.id || '';
      },
      loadAsset,
      listAssets: () =>
        [...lib.assets.values()].map((a) => ({
          id: a.id,
          projectId: a.projectId,
          name: a.name,
          mode: a.mode,
          style: a.style,
          hasThumb: !!a.thumb,
          updated: a.updated,
        })),
      listGroups: () =>
        [...lib.groups.values()].map((g) => ({
          id: g.id,
          projectId: g.projectId,
          name: g.name,
          arrange: g.arrange,
          members: g.members.map((m) => ({ ...m })),
        })),
      listProjects: () => [...lib.projects.values()].map((p) => ({ id: p.id, name: p.name })),
      get projectId() {
        return lib.projectId;
      },
      createProject,
      renameProject,
      deleteProject,
      selectProject,
      groupOfAsset,
      newAsset,
      createGroup,
      renameGroup,
      deleteGroup,
      openGroup,
      addToGroup,
      removeFromGroup,
      closeGroup: () => closeGroup(),
      setViewMode,
      setArrange,
      selectMember,
      duplicateAsset,
      renameAsset,
      deleteAsset,
      createTexture,
      saveTexture,
      renameTexture,
      duplicateTexture,
      deleteTexture,
      applyTextureToAsset,
      listTextures: () =>
        [...lib.textures.values()].map((t) => ({
          id: t.id,
          projectId: t.projectId,
          name: t.name,
          hasThumb: !!t.thumb,
          updated: t.updated,
        })),
      exportGroup,
      exportGroupFiles,
      flush: () => {
        flushSave();
        return lib.pending;
      },
      get assets() {
        return lib.assets;
      },
      get groups() {
        return lib.groups;
      },
      get projects() {
        return lib.projects;
      },
      get textures() {
        return lib.textures;
      },
      get runtimes() {
        return runtimes;
      },
      buildAssetObject,
      get items() {
        return groupMode
          ? [...groupMode.items.entries()].map(([id, it]) => ({
              id,
              tris: it.tris,
              x: it.wrap.position.x,
              z: it.wrap.position.z,
              rotY: it.wrap.rotation.y,
              size: it.size,
            }))
          : [];
      },
      get selBox() {
        return selBox;
      },
    },
    scatter: {
      enter: enterScatter,
      exit: () => exitScatter(),
      groundTexture: applyScatterGroundTexture,
      get mode() {
        return scatterMode;
      },
      update: () => {
        scUpdateLOD();
        scUpdateStatChip();
      },
      cam: (k: ScatterCam) => scApplyCam(k),
      layout: scExportLayout,
      flush: () => scFlushQ(),
      queue: scQueue,
      select: scSelect,
      info: () => {
        const S = scatterMode;
        if (!S) return null;
        return {
          stat: { ...S.stat },
          cam: S.cfg.scene.cam,
          terr: { size: S.terr!.size },
          layers: [...S.layers.values()].map((l) => ({
            id: l.id,
            name: l.asset.name,
            n: l.pl!.n,
            target: l.pl!.target,
            counts: [...l.counts],
            lodTris: l.kit!.lods.map((x) => x.tris),
            meshes: l.meshes ? l.meshes.map((a) => a.length) : [],
          })),
        };
      },
    },
  };
}

export { MODES, STYLES, VIEWS, SC_DENSITY, getPresetMeta, PRESET_CATEGORY_ORDER, type PresetMeta, type PresetPack };

/* ====================================================================
   BIOME PRESETS AND BATCH EXPORT
   ==================================================================== */
export { BIOMES };

/** Creates the biome's assets in the current project, groups them, and sets up the scatter scene. Returns the group id. */
export async function createBiomeGroup(key: string): Promise<string | null> {
  const biome = BIOMES.find((b) => b.key === key);
  if (!biome) return null;
  if (scatterMode) exitScatter();
  if (groupMode) closeGroup(true);
  flushSave();
  busy(true);
  try {
    const g = createGroup(biome.label);
    const gid = typeof g === 'string' ? g : (g as any).id;
    const made: { id: string; item: (typeof biome.items)[number] }[] = [];
    for (const item of biome.items) {
      newAsset();
      setType(item.mode);
      if (item.mode === 'tree') applyTreePreset(item.preset);
      else if (item.mode === 'bush') applyBushPreset(item.preset);
      else if (item.mode === 'grass') applyGrassPreset(item.preset);
      else applyRockPreset(item.preset);
      P.name = item.name;
      if (item.seed != null) P.seed = item.seed;
      if (item.params) Object.assign(P, item.params);
      rebuild(true);
      const rec = saveExplicit();
      made.push({ id: rec.id, item });
    }
    const grp = lib.groups.get(gid)!;
    for (const m of made) await addToGroup(gid, m.id);
    const cfg = scEnsure(grp);
    Object.assign(cfg.terrain, biome.terrain || {});
    if (biome.fog) cfg.scene.fog = biome.fog;
    for (const m of made) Object.assign(cfg.layers[m.id], m.item.layer || {});
    if (biome.season != null) grp.season = biome.season;
    persist('groups', grp);
    notify();
    return gid;
  } finally {
    busy(false);
  }
}

export function isSceneAsset(a?: AssetRecord | null): boolean {
  return Boolean(a && a.mode === 'nodes' && a.params?.geoGraph?.kind === 'scene');
}

export function isTextureAsset(a?: AssetRecord | null): boolean {
  return Boolean(a && a.mode === 'nodes' && a.params?.geoGraph?.kind === 'texture');
}

/* ---- Texture sets for Unreal and zip export ---- */
const PBR_MAPS = ['albedo', 'normal', 'roughness', 'ao', 'height'];

/** The maps wired into the open graph's PBR Material as one texture graph, or null when there are none. */
export function studioTextureSource(materialNodeId: string | null = null): TextureSource | null {
  if (P.mode !== 'nodes' || !P.geoGraph) return null;
  flushPendingRebuild();
  const res =
    !materialNodeId && lastGeoEval?.pbrSources && Object.keys(lastGeoEval.pbrSources).length > 0
      ? lastGeoEval
      : evaluateGeoGraph(P.geoGraph, {
          seed: P.seed,
          lod: 0,
          exposedInputs: P.geoInputs || {},
          previewNodeId: materialNodeId,
          activeAssetId: ed.id || undefined,
        });
  const sources = (materialNodeId ? res.previewPbrSources : res.pbrSources) || {};
  const nodes = new Map<string, TextureGraphNode>();
  const edges = new Map<string, TextureGraphEdge>();
  for (const ch of PBR_MAPS) {
    const img = sources[ch];
    if (!img) continue;
    for (const n of img.nodes as TextureGraphNode[]) nodes.set(n.id, n);
    for (const e of img.edges as TextureGraphEdge[]) edges.set(e.id, e);
    edges.set('jf_' + ch, { id: 'jf_' + ch, source: img.targetId, sourceHandle: img.sourceHandle, target: 'jf_out', targetHandle: ch });
  }
  if (!nodes.size) return null;
  nodes.set('jf_out', { id: 'jf_out', type: 'textureNode', position: { x: 0, y: 0 }, data: { nodeType: 'output', params: {} } });
  const g = P.geoGraph;
  const mat = g.nodes.find((n) => n.id === materialNodeId) ?? g.nodes.find((n) => n.data.nodeType === 'pbr_material');
  return {
    name: P.name.trim() || 'Material',
    nodes: [...nodes.values()],
    edges: [...edges.values()],
    selfId: g.linkedTextureId,
    tileSize: tileSizeOf(g.tileSize),
    convention: g.normalConvention,
    filter: mat?.data.params?.filter === 'nearest' ? 'nearest' : 'linear',
    values: materialNodeId ? res.previewPbrValues : res.pbrValues,
  };
}

/** A saved texture, or (null) the maps of the open Studio graph. */
export function textureSource(textureId: string | null = null): TextureSource {
  let id = textureId;
  if (!id) {
    // The Studio draws every output of Saved Texture and Material Mix nodes as base colour; the saved
    // texture they came from evaluates them properly, so that is exported instead.
    const linked = P.mode === 'nodes' ? P.geoGraph?.linkedTextureId : undefined;
    const refs = !!linked && lib.textures.has(linked) && P.geoGraph!.nodes.some((n) => n.data.nodeType === 'tex_tex_ref' || n.data.nodeType === 'tex_material_mix');
    if (!refs) {
      const open = studioTextureSource();
      if (open) return open;
      throw new Error('No maps to export. Connect maps to a PBR Material node, or choose a saved texture.');
    }
    id = linked!;
  }
  flushSave();
  const rec = lib.textures.get(id);
  if (!rec) throw new Error(`Texture id not found: ${id}`);
  return {
    name: rec.name,
    nodes: rec.nodes,
    edges: rec.edges,
    selfId: rec.id,
    tileSize: tileSizeOf(rec.tileSize),
    convention: rec.normalConvention,
    filter: rec.filter === 'nearest' ? 'nearest' : 'linear',
  };
}

/** Saves the real-world size or the normal convention with the texture (null convention: automatic). */
export function setTextureExportProps(textureId: string | null, patch: { tileSize?: number; normalConvention?: NormalConvention | null }) {
  const id = textureId || (P.mode === 'nodes' ? P.geoGraph?.linkedTextureId : undefined);
  const rec = id ? lib.textures.get(id) : undefined;
  const graph = P.mode === 'nodes' && P.geoGraph && (!textureId || P.geoGraph.linkedTextureId === textureId) ? P.geoGraph : null;
  for (const target of [rec, graph]) {
    if (!target) continue;
    if (patch.tileSize !== undefined) target.tileSize = tileSizeOf(patch.tileSize);
    if (patch.normalConvention === null) delete target.normalConvention;
    else if (patch.normalConvention) target.normalConvention = patch.normalConvention;
  }
  if (rec) persist('textures', rec);
  if (graph) onEdited();
  notify();
}

export interface UnrealTextureResult {
  imported: string[];
  files: string[];
  size: number;
  tileSize: number;
  /** What the graph's normal map was taken to be; it is always sent as DirectX. */
  normal: { from: NormalConvention; traced: string; assumed: boolean };
}

/** Sends a texture set to the Unreal plugin, which builds or updates its material instance. */
export async function sendTexturesToUnreal(
  textureId: string | null,
  opts: { size?: number; pattern?: string; height?: boolean; bridge?: BridgeSettings } = {}
): Promise<UnrealTextureResult> {
  const settings = loadTexExportSettings();
  const cfg = opts.bridge ?? loadBridgeSettings('unreal');
  const ping = await pingBridge('unreal', cfg);
  if (!ping.reachable) throw new Error(`Unreal Engine link is not reachable on 127.0.0.1:${cfg.port}. Open Unreal with the jForge link running.`);
  if (!ping.auth) throw new Error('Unreal Engine link found, but the pairing token is missing or wrong.');
  if (ping.version < UNREAL_TEXTURE_VERSION) {
    throw new Error(
      'The Unreal plugin is too old to import textures. Update the plugin: download jforge_unreal.py again (Export > Blender, Unity and Unreal…) and run it in Unreal.'
    );
  }
  const src = textureSource(textureId);
  const out = await unrealTextureFiles(src, {
    size: opts.size ?? settings.size,
    pattern: opts.pattern ?? settings.pattern,
    height: opts.height ?? settings.height,
  });
  const imported = await postToBridge('unreal', out.files, cfg);
  return {
    imported,
    files: out.names,
    size: out.baked.size,
    tileSize: src.tileSize,
    normal: { from: out.baked.normal, traced: out.baked.traced, assumed: out.baked.assumed },
  };
}

/** A zip of the texture set with the chosen names, packing and normal convention. */
export async function buildTextureZip(
  textureId: string | null,
  opts: {
    size?: number;
    names?: 'jforge' | 'pattern';
    pattern?: string;
    orm?: boolean;
    height16?: boolean;
    normal?: 'graph' | NormalConvention;
    graphNormal?: 'auto' | NormalConvention;
  } = {}
) {
  const settings = loadTexExportSettings();
  const src = textureSource(textureId);
  // textureSource returns a fresh descriptor. A per-export choice must never
  // overwrite the convention saved on a texture or the open Studio graph.
  if (opts.graphNormal !== undefined) src.convention = opts.graphNormal === 'auto' ? undefined : opts.graphNormal;
  const studio = !textureId;
  const out = await texturePackFiles(src, {
    size: opts.size ?? settings.size,
    names: opts.names ?? settings.zipNames,
    pattern: opts.pattern ?? settings.pattern,
    orm: opts.orm ?? settings.zipOrm,
    normal: opts.normal ?? settings.zipNormal,
    height16: opts.height16 ?? settings.height16,
    ...(studio ? { studioName: safeName(src.name) } : {}),
  });
  const zip = makeZip(out.files);
  return {
    filename: studio ? `${safeName(src.name)}_PBR_${out.baked.size}.zip` : `${safeName(src.name)}_textures.zip`,
    bytes: new Uint8Array(await zip.arrayBuffer()),
    files: out.files.map((f) => f.name),
    channels: out.channels,
    size: out.baked.size,
    normal: { from: out.baked.normal, traced: out.baked.traced, assumed: out.baked.assumed },
  };
}

/** Renders and zips all connected PBR channels from the active Studio node graph. */
export async function buildStudioTexturePackZip(
  size = 1024,
  materialNodeId: string | null = null
): Promise<{ filename: string; bytes: Uint8Array; channels: string[]; size: number } | null> {
  if (P.mode !== 'nodes' || !P.geoGraph) return null;
  const res =
    !materialNodeId && lastGeoEval?.pbrSources && Object.keys(lastGeoEval.pbrSources).length > 0
      ? lastGeoEval
      : evaluateGeoGraph(P.geoGraph, {
          seed: P.seed,
          lod: 0,
          exposedInputs: P.geoInputs || {},
          previewNodeId: materialNodeId,
          activeAssetId: ed.id || undefined,
        });
  const sources = (materialNodeId ? res.previewPbrSources : res.pbrSources) || {};
  const entries = Object.entries(sources);
  if (entries.length === 0) return null;
  const base = safeName(P.name || 'material');
  const clamped = Math.max(64, Math.min(1024, Math.round(size)));
  const files: { name: string; data: Uint8Array }[] = [];
  const channels: string[] = [];
  for (const [ch, imgVal] of entries) {
    const ev = evalMixedImage(imgVal, clamped);
    if (!ev) continue;
    const blob: Blob | null = await new Promise((resolve) =>
      ev.canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (!blob) continue;
    files.push({
      name: `${base}_${ch}.png`,
      data: new Uint8Array(await blob.arrayBuffer()),
    });
    channels.push(ch);
  }
  if (files.length === 0) return null;
  const zip = makeZip(files);
  return {
    filename: `${base}_PBR_${clamped}.zip`,
    bytes: new Uint8Array(await zip.arrayBuffer()),
    channels,
    size: clamped,
  };
}

/** Exports all connected PBR channels from the active Studio node graph as a zip pack of PNGs. */
export async function exportStudioTexturePack(size = 1024): Promise<boolean> {
  if (P.mode !== 'nodes' || !P.geoGraph) return false;
  busy(true);
  try {
    const pack = await buildStudioTexturePackZip(size);
    if (!pack) {
      note('No PBR Material channels connected to export.');
      return false;
    }
    const blob = new Blob([pack.bytes as BlobPart], { type: 'application/zip' });
    download(blob, pack.filename);
    showInfo(`<b>Exported PBR texture pack (${pack.size}px · ${pack.channels.length} maps)</b>`, 2600);
    return true;
  } finally {
    busy(false);
  }
}

function exportsWholeAsset(fromNode: string | null): boolean {
  if (!fromNode || !P.geoGraph) return true;
  const sourceOf = (id?: string) => P.geoGraph!.edges.find((e) => e.target === id)?.source;
  const out = P.geoGraph.nodes.find((n) => n.data.nodeType === 'group_output');
  return sourceOf(fromNode) === sourceOf(out?.id);
}

export interface VariantExportManifestEntry {
  index: number;
  seed: number;
  files: string[];
  tris: number[];
  height: number;
  width: number;
}

/** Batch-exports seed variations and LOD chains wired into an export_variants node as a single ZIP with manifest.json. */
export async function buildVariantsZip(nodeId: string): Promise<{
  blob: Blob;
  filename: string;
  variants: VariantExportManifestEntry[];
  fileCount: number;
} | null> {
  const node = P.geoGraph?.nodes.find((n) => n.id === nodeId);
  if (P.mode !== 'nodes' || !node) return null;
  const edge = P.geoGraph!.edges.find((e) => e.target === nodeId && e.targetHandle === 'geometry');
  if (!edge) return null;
  const params = node.data.params || {};
  const count = Math.max(1, Math.min(24, Math.round(Number(params.count ?? 4))));
  const startSeed = Math.max(1, Math.min(9999, Math.round(Number(params.startSeed ?? 1))));
  const seedStep = Math.max(1, Math.min(100, Math.round(Number(params.seedStep ?? 1))));
  const lods = String(params.lods ?? 'all');

  const prevSeed = P.seed;
  const prevLodCount = P.lodCount;
  const targetLodCount = lods === 'lod0' ? 1 : lods === 'all' ? 3 : prevLodCount;
  const allFiles: { name: string; data: Uint8Array }[] = [];
  const variants: VariantExportManifestEntry[] = [];
  try {
    P.lodCount = targetLodCount;
    for (let i = 0; i < count; i++) {
      const seed = startSeed + i * seedStep;
      P.seed = seed;
      const suffix = `_v${String(i + 1).padStart(2, '0')}_s${seed}`;
      const meta = { height: 1, tris: [] as number[], width: 0 };
      const files = await exportFiles(null, suffix, meta, false, false, nodeId);
      if (!files.length) continue;
      allFiles.push(...files);
      variants.push({
        index: i + 1,
        seed,
        files: files.map((f) => f.name),
        tris: meta.tris,
        height: Math.round(meta.height * 1000) / 1000,
        width: Math.round((meta.width || 0) * 1000) / 1000,
      });
    }
  } finally {
    P.seed = prevSeed;
    P.lodCount = prevLodCount;
  }
  if (!variants.length) return null;
  const manifest = {
    version: 1,
    asset: P.name,
    nodeId,
    lodCount: targetLodCount,
    count: variants.length,
    variants,
  };
  allFiles.push({
    name: 'manifest.json',
    data: new TextEncoder().encode(JSON.stringify(manifest, null, 2)),
  });
  return {
    blob: makeZip(allFiles),
    filename: `${safeName(P.name)}_variants.zip`,
    variants,
    fileCount: allFiles.length,
  };
}

/** Runs an export node: exports what is wired into it, not the asset's group output. */
export async function exportFromNode(nodeId: string): Promise<void> {
  const node = P.geoGraph?.nodes.find((n) => n.id === nodeId);
  if (P.mode !== 'nodes' || !node) {
    note('Export nodes work at the top level of a graph, not inside a group.');
    return;
  }
  const kind = node.data.nodeType;
  const port = kind === 'export_pbr' ? 'material' : 'geometry';
  const edge = P.geoGraph!.edges.find((e) => e.target === nodeId && e.targetHandle === port);
  if (!edge) {
    note('Connect something to the ' + port + ' input first.');
    return;
  }
  const params = node.data.params || {};
  if (kind === 'export_pbr') {
    busy(true);
    try {
      const pack = await buildStudioTexturePackZip(Number(params.size ?? 1024), edge.source);
      if (pack) download(new Blob([pack.bytes as BlobPart], { type: 'application/zip' }), pack.filename);
      else note('No maps to export. Connect the material output of a PBR Material node.');
    } catch (err: any) {
      note('Export failed: ' + (err?.message || err));
    } finally {
      busy(false);
    }
    return;
  }
  if (kind === 'export_glb') await exportGLB(nodeId);
  else if (kind === 'export_godot') await exportGodot('zip', false, nodeId);
  else if (kind === 'export_sprites') {
    await exportSprites(
      {
        spViews: Number(params.views ?? 8),
        spSize: Math.max(16, Math.min(1024, Number(params.size ?? 256))),
        spPixel: Boolean(params.pixel),
      },
      nodeId
    );
  } else if (kind === 'export_live_link') {
    const engine = String(params.engine || 'godot');
    if (engine === 'godot') await exportGodot('plugin', false, nodeId);
    else if (engine === 'blender' || engine === 'unity' || engine === 'unreal') {
      await exportBridge(engine, false, nodeId);
    } else note('Unknown target engine: ' + engine);
  } else if (kind === 'export_variants') {
    busy(true);
    try {
      const res = await buildVariantsZip(nodeId);
      if (res) {
        download(res.blob, res.filename);
        note(
          `Exported ${res.variants.length} variant${res.variants.length === 1 ? '' : 's'} (${res.fileCount - 1} GLBs + manifest.json) as ${res.filename}`
        );
      } else note('Nothing to export from this node.');
    } catch (err: any) {
      note('Variant export failed: ' + (err?.message || err));
    } finally {
      busy(false);
    }
  }
}

/** Creates modular node-graph assets for a biome plus a Scene graph asset referencing them via Library Asset nodes. */
export async function createBiomeSceneAsset(key: string): Promise<string | null> {
  const biome = BIOMES.find((b) => b.key === key);
  if (!biome) return null;
  if (scatterMode) exitScatter();
  if (groupMode) closeGroup(true);
  flushSave();
  busy(true);
  try {
    const made: { assetId: string; name: string; mode: string }[] = [];
    for (const item of biome.items) {
      const m = item.mode === 'rock' || item.mode === 'bush' || item.mode === 'grass' ? item.mode : 'tree';
      newAsset();
      P.mode = 'nodes';
      P.style = 'lowpoly';
      P.name = item.name;
      P.seed = item.seed ?? 1;
      P.geoInputs = {};
      P.geoGraph = buildModularGraphForMode(m, {
        preset: item.preset,
        style: 'lowpoly',
        seed: P.seed,
        overrides: item.params,
      });
      uiState.geoPreset =
        m === 'rock'
          ? 'Modular Rock'
          : m === 'bush'
            ? 'Modular Bush'
            : m === 'grass'
              ? 'Modular Grass'
              : 'Modular Tree';
      geoPreviewNodeId = null;
      geoGraphRev++;
      clearGeoEvalCache();
      rebuild(true);
      const rec = saveExplicit();
      made.push({ assetId: rec.id, name: item.name, mode: m });
    }
    newAsset();
    P.mode = 'nodes';
    P.style = 'lowpoly';
    P.name = `${biome.label} Scene`;
    P.seed = 1;
    P.geoInputs = {};
    P.geoGraph = buildBiomeSceneGraph(biome.key, made);
    uiState.geoPreset = `${biome.label} Scene`;
    geoPreviewNodeId = null;
    geoGraphRev++;
    clearGeoEvalCache();
    rebuild(true);
    const sceneRec = saveExplicit();
    notify();
    return sceneRec.id;
  } finally {
    busy(false);
  }
}

/** Converts a legacy Group into a Scene graph asset referencing its member assets. */
export function convertGroupToSceneAsset(groupId: string, scatter = false): string | null {
  const grp = lib.groups.get(groupId);
  if (!grp) return null;
  if (scatterMode) exitScatter();
  if (groupMode) closeGroup(true);
  flushSave();
  const members = grp.members
    .map((m) => lib.assets.get(m.assetId))
    .filter((a): a is AssetRecord => Boolean(a))
    .map((a) => ({ assetId: a.id, name: a.name, mode: a.mode }));
  newAsset();
  P.mode = 'nodes';
  P.style = 'lowpoly';
  P.name = scatter ? `${grp.name} Scene` : `${grp.name} Group`;
  P.seed = 1;
  P.geoInputs = {};
  P.geoGraph = buildGroupSceneGraph(grp.name, members, scatter);
  uiState.geoPreset = P.name;
  geoPreviewNodeId = null;
  geoGraphRev++;
  clearGeoEvalCache();
  rebuild(true);
  const sceneRec = saveExplicit();
  notify();
  return sceneRec.id;
}

/** One zip for the whole current project. 'glb' gives GLBs per LOD in a folder per group, 'godot' gives the Godot zip. */
/** Gives assets with the same (safe) name distinct names so their Godot folders do not overwrite each other. */
function uniqueGodotNames(inputs: GodotAssetInput[]) {
  const seen = new Set<string>();
  for (const i of inputs) {
    let n = i.name;
    let k = 2;
    while (seen.has(godotSafe(n))) n = `${i.name}_${k++}`;
    i.name = n;
    seen.add(godotSafe(n));
  }
}

export async function exportProject(kind: 'glb' | 'godot') {
  flushSave();
  const pid = lib.projectId;
  const assets = [...lib.assets.values()].filter((a) => a.projectId === pid && !a.draft);
  if (!assets.length) {
    note('This project has no saved assets to export.');
    return;
  }
  const groupOf = (id: string) => [...lib.groups.values()].find((g) => g.members.some((m) => m.assetId === id));
  const pname = lib.projects.get(pid)?.name || 'project';
  busy(true);
  try {
    if (kind === 'godot') {
      const inputs: GodotAssetInput[] = [];
      for (const a of assets) inputs.push(await withAsset(a, () => godotInputForCurrent()));
      uniqueGodotNames(inputs);
      download(makeZip(godotZipFiles(inputs)), safeName(pname) + '_godot.zip');
      note(`Exported ${inputs.length} assets for Godot. Extract the zip into your project root.`);
    } else {
      const all: { name: string; data: Uint8Array }[] = [];
      const used = new Set<string>();
      for (const a of assets) {
        const files = await withAsset(a, () => exportFiles());
        const folder = safeName(groupOf(a.id)?.name || 'Ungrouped');
        let base = safeName(a.name);
        while (used.has(folder + '/' + base)) base += '_';
        used.add(folder + '/' + base);
        files.forEach((f) => all.push({ name: `${folder}/${base}/${f.name}`, data: f.data }));
      }
      download(makeZip(all), safeName(pname) + '_glb.zip');
      note(`Exported ${assets.length} assets as GLB.`);
    }
  } catch (err: any) {
    note('Project export failed: ' + (err?.message || err));
  } finally {
    busy(false);
  }
}

/* ====================================================================
   PAINT SCATTER: brush plants onto the terrain; slope and altitude rules of the layer still apply
   ==================================================================== */
export const SC_MASK_N = 96;
const PAINT_DENSITY: Record<string, number> = { tree: 4, bush: 8, grass: 300, rock: 5 };
export const paintState = { on: false, erase: false, radius: 6, strength: 0.5 };
const paintCursor = (() => {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < 64; i++) pts.push(V(Math.cos((i / 64) * Math.PI * 2), 0, Math.sin((i / 64) * Math.PI * 2)));
  const l = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#B6F36B', depthTest: false, transparent: true }));
  l.renderOrder = 20;
  l.frustumCulled = false;
  l.visible = false;
  l.name = 'paint brush';
  return { line: l, pts };
})();
let paintDrag: { lastX: number; lastZ: number; t: number } | null = null;
let paintT: any = 0;
const paintRay = new THREE.Raycaster();

export function setPaint(o: Partial<typeof paintState>) {
  Object.assign(paintState, o);
  if (o.on !== undefined) {
    const S = scatterMode;
    if (o.on && (!S || S.cfg.scene.cam === 'walk')) paintState.on = false;
    // Left button paints while the tool is on; right button still orbits
    controls.mouseButtons.LEFT = (paintState.on ? -1 : THREE.MOUSE.ROTATE) as any;
    if (!paintState.on) {
      paintCursor.line.visible = false;
      paintDrag = null;
    } else if (S && !paintCursor.line.parent) {
      scRoot.add(paintCursor.line);
    }
  }
  notify();
}

function paintHit(e: PointerEvent): { x: number; z: number } | null {
  const S = scatterMode;
  if (!S || !S.terrMesh || !S.terr) return null;
  const r = renderer.domElement.getBoundingClientRect();
  paintRay.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  const hit = paintRay.intersectObject(S.terrMesh, false)[0];
  return hit ? { x: hit.point.x, z: hit.point.z } : null;
}

function paintShowCursor(x: number, z: number) {
  const S = scatterMode;
  if (!S || !S.terr) return;
  const r = paintState.radius;
  const pos = paintCursor.line.geometry.attributes.position as THREE.BufferAttribute;
  paintCursor.pts.forEach((p, i) => {
    const px = x + p.x * r;
    const pz = z + p.z * r;
    pos.setXYZ(i, px, S.terr!.h(clamp(px, -S.terr!.half, S.terr!.half), clamp(pz, -S.terr!.half, S.terr!.half)) + 0.12, pz);
  });
  pos.needsUpdate = true;
  paintCursor.line.visible = true;
}

export function scPaintStamp(x: number, z: number) {
  const S = scatterMode;
  const ly = S && S.sel ? S.layers.get(S.sel) : null;
  if (!S || !S.terr || !ly) return;
  const L = ly.L;
  if (!L.mask || L.mask.length !== SC_MASK_N * SC_MASK_N) L.mask = new Uint8Array(SC_MASK_N * SC_MASK_N);
  if (L.paintDensity == null) L.paintDensity = Math.max(L.density, PAINT_DENSITY[ly.asset.mode] || 4);
  const m = L.mask;
  const cw = S.terr.size / SC_MASK_N;
  const rad = paintState.radius;
  const i0 = Math.max(0, Math.floor((x - rad + S.terr.size / 2) / cw));
  const i1 = Math.min(SC_MASK_N - 1, Math.floor((x + rad + S.terr.size / 2) / cw));
  const j0 = Math.max(0, Math.floor((z - rad + S.terr.size / 2) / cw));
  const j1 = Math.min(SC_MASK_N - 1, Math.floor((z + rad + S.terr.size / 2) / cw));
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const cx = -S.terr.size / 2 + (i + 0.5) * cw;
      const cz = -S.terr.size / 2 + (j + 0.5) * cw;
      const d = Math.hypot(cx - x, cz - z) / rad;
      if (d >= 1) continue;
      const f = (1 - d * d) * paintState.strength * 255 * 0.5;
      const k = j * SC_MASK_N + i;
      m[k] = clamp(Math.round(m[k] + (paintState.erase ? -f : f)), 0, 255);
    }
  }
  scQ.layers.add(ly.id);
  if (!paintT) {
    paintT = setTimeout(() => {
      paintT = 0;
      scFlushQ();
    }, 160);
  }
}

function paintDown(e: PointerEvent) {
  if (!paintState.on || e.button !== 0 || !scatterMode) return;
  const h = paintHit(e);
  if (!h) return;
  e.preventDefault();
  paintDrag = { lastX: h.x, lastZ: h.z, t: performance.now() };
  scPaintStamp(h.x, h.z);
  paintShowCursor(h.x, h.z);
}
function paintMove(e: PointerEvent) {
  if (!paintState.on || !scatterMode) return;
  const h = paintHit(e);
  if (!h) {
    paintCursor.line.visible = false;
    return;
  }
  paintShowCursor(h.x, h.z);
  if (!paintDrag || !(e.buttons & 1)) return;
  const dist = Math.hypot(h.x - paintDrag.lastX, h.z - paintDrag.lastZ);
  if (dist > paintState.radius * 0.25) {
    paintDrag.lastX = h.x;
    paintDrag.lastZ = h.z;
    scPaintStamp(h.x, h.z);
  }
}
function paintUp() {
  if (paintDrag) {
    paintDrag = null;
    clearTimeout(paintT);
    paintT = 0;
    scFlushQ();
    scSave(true);
  }
}

/** Removes the painted mask of a layer so it scatters automatically again. */
export function scClearPaint(assetId: string) {
  const S = scatterMode;
  const ly = S?.layers.get(assetId);
  if (!S || !ly) return;
  ly.L.mask = null;
  scQueue({ layer: assetId, now: true });
}
/** Starts painting a layer from an empty canvas, or fills the whole terrain so you can erase instead. */
export function scStartPaint(assetId: string, fill: boolean) {
  const S = scatterMode;
  const ly = S?.layers.get(assetId);
  if (!S || !ly) return;
  ly.L.mask = new Uint8Array(SC_MASK_N * SC_MASK_N).fill(fill ? 255 : 0);
  if (ly.L.paintDensity == null) ly.L.paintDensity = Math.max(ly.L.density, PAINT_DENSITY[ly.asset.mode] || 4);
  scQueue({ layer: assetId, now: true });
}

/** Godot export of the scatter scene: terrain GLB, the asset scenes, and one scene that places every instance. */
export async function scExportGodot(cap = 4000) {
  const S = scatterMode;
  if (!S || !S.terr || !S.terrMesh) return;
  busy(true);
  try {
    flushSave();
    const inputs: GodotAssetInput[] = [];
    const layers: ScatterLayerOut[] = [];
    let truncated = 0;
    for (const m of S.group.members) {
      const a = lib.assets.get(m.assetId);
      const ly = S.layers.get(m.assetId);
      if (!a || !ly || !ly.pl) continue;
      const input = await withAsset(a, () => godotInputForCurrent());
      inputs.push(input);
      const base = godotSafe(input.name);
      const n = ly.L.on ? Math.min(ly.pl.n, cap) : 0;
      if (ly.L.on && ly.pl.n > cap) truncated += ly.pl.n - cap;
      const mats: number[][] = [];
      for (let i = 0; i < n; i++) mats.push(Array.from(ly.pl.m.subarray(i * 16, i * 16 + 16)));
      layers.push({ name: input.name, scene: `res://jforge/${base}/${base}.tscn`, matrices: mats });
    }
    if (!inputs.length) return;
    uniqueGodotNames(inputs);
    layers.forEach((l, i) => {
      const base = godotSafe(inputs[i].name);
      l.name = inputs[i].name;
      l.scene = `res://jforge/${base}/${base}.tscn`;
    });
    const tm = new THREE.Mesh(S.terr.geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, name: 'Terrain' }));
    tm.name = 'Terrain';
    const terrainGlb = new Uint8Array((await exporter.parseAsync(tm, { binary: true })) as ArrayBuffer);
    const name = godotSafe(S.group.name) + '_scatter';
    const dir = `${GODOT_DIR}/${name}`;
    const files = [
      ...godotZipFiles(inputs),
      { name: `${dir}/terrain.glb`, data: terrainGlb },
      { name: `${dir}/${name}.tscn`, data: new TextEncoder().encode(makeScatterTscn(name, `res://${dir}/terrain.glb`, layers)) },
    ];
    download(makeZip(files), name + '_godot.zip');
    const total = layers.reduce((s, l) => s + l.matrices.length, 0);
    note(
      `Godot scatter scene exported with ${total.toLocaleString()} instances.` +
        (truncated ? ` ${truncated.toLocaleString()} more were left out (limit ${cap} per layer); use the layout JSON for the full set.` : '')
    );
  } catch (err: any) {
    note('Godot scatter export failed: ' + (err?.message || err));
  } finally {
    busy(false);
  }
}

/** Bakes the open asset's impostor and downloads the atlas with a small JSON description. */
export async function exportImpostorPng() {
  if (!ed.id) saveCurrent();
  const a = lib.assets.get(ed.id!);
  if (!a) return;
  busy(true);
  try {
    const bake = impostorBakeFor(a);
    if (!bake) return;
    const blob: Blob = await new Promise((res) => bake.canvas.toBlob((b) => res(b!), 'image/png'));
    const base = safeName(P.name);
    download(blob, base + '_impostor.png');
    download(
      new Blob([JSON.stringify({ frames: bake.frames, frameSize: bake.res, radius: bake.radius, centerY: bake.cy, mapping: 'hemi-octahedral, u=x+z, v=x-z' }, null, 1)], { type: 'application/json' }),
      base + '_impostor.json'
    );
  } finally {
    busy(false);
  }
}
