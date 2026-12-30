import type * as THREE from 'three';
import type { LeafMesh } from './leafMesh';
import type { GeoGraphData } from './geo/types';

export type ForgeMode = 'grass' | 'bush' | 'tree' | 'rock' | 'nodes';
export type ForgeStyle = 'cards' | 'lowpoly' | 'stylized';
export type ViewMode = 'shaded' | 'wireframe' | 'overdraw' | 'uv';
export type EnvName = 'studio' | 'sky';
export type CamProj = 'persp' | 'ortho';
export type CamAngle = '3/4' | 'front' | 'side' | 'top';
export type ScatterCam = 'orbit' | 'walk' | 'top';
export type ArrangeMode = 'row' | 'grid' | 'scatter';
export type StripView = 'clumps' | 'source';
export type SaveState = 'none' | 'dirty' | 'saved';
export type CurvePoint = [number, number];

export interface Piece {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  aspect: number;
  on: boolean;
  weight: number;
  count: number;
  size: number;
  width: number;
  lean: number;
  place: 'any' | 'center' | 'edge';
  q?: number;
  clump?: boolean;
  single?: boolean;
}

export interface Atlas {
  name: string;
  W: number;
  H: number;
  data: Uint8ClampedArray;
  flipped: Uint8Array;
  pieces: Piece[];
  source: HTMLImageElement | null;
  hasCutout?: boolean;
  tex: THREE.DataTexture;
  canvas: HTMLCanvasElement;
  sel: number;
  builtin?: string;
  clumpOf?: Atlas;
  capped?: number;
  sig?: string;
  ms?: { layout: number; render: number; pack: number; bleed: number; total: number };
}

export interface ForgeParams {
  unreal: Partial<import('./unrealLink').UnrealOptions>;
  mode: ForgeMode;
  style: ForgeStyle;
  tLeafColor: string;
  tLeafColor2: string;
  tTrunkColor: string;
  /** Tree habit: '' = branching, 'orchard' = forked dome */
  tHabit: string;
  /** Plant kit: id of a kit stored in the library ('' = none) */
  kit: string;
  kitClumpSize: number;
  kitStemSize: number;
  kitLeafSize: number;
  kitStrandSize: number;
  kitDetailSize: number;
  kitAutoLeafSize: boolean;
  kitTriangleTarget: number;
  kitSingleLayer: boolean;
  kitFruit: number;
  kitFruitSize: number;
  kitBlossom: number;
  kitBlossomSize: number;
  kitTint: number;
  /** Colour the generated trunk from the kit atlas */
  kitBark: boolean;
  kitTrunkThickness: number;
  kitTrunk: 'generated' | 'kit' | 'segments' | 'modelled';
  kitClumpAxis: 'auto' | 'up' | 'front';
  kitWindDirection: number;
  kitArch: number;
  kitPetals: number;
  kitTopLeaves: number;
  kitTufts: number;
  kitRadius: number;
  kitTuftSize: number;
  kitFlowers: number;
  /** Leaf colour of kit plants: degrees of hue, factors of saturation and brightness, difference between clumps */
  kitHue: number;
  kitSat: number;
  kitLight: number;
  kitVary: number;
  /** How many clumps, fronds, branches or strands a kit plant gets (factor) */
  kitDensity: number;
  /** Share of flowers on a kit bush */
  kitBushFlower: number;
  kitPitchUpper: number;
  kitPitchLower: number;
  kitFrondRoll: number;
  kitBunchAround: boolean;
  kitFlowerDepth: number;
  kitFlowerSides: number;
  kitBranchClumps: number;
  kitCrownNormals: number;
  /** A kit bush built as a straight hedge of kitLength along X */
  kitHedge: boolean;
  kitLength: number;
  /** What a grass asset is made of when it has a kit */
  kitPatch: 'grass' | 'fern' | 'reed' | 'pads' | 'mushroom' | 'vines';
  /** Hanging strands: the line they hang from and how far down they reach */
  kitWidth: number;
  kitHeight: number;
  kitDrop: number;
  tBlobs: number;
  tBlobSize: number;
  tBlobVar: number;
  tBlobLump: number;
  tTiers: number;
  tConeR: number;
  tCanopy: 'auto' | 'blobs' | 'leafy' | 'hull' | 'cones' | 'skirts' | 'pads';
  gColor: string;
  gColor2: string;
  seed: number;
  name: string;
  // grass
  gCount: number;
  gRadius: number;
  gHMin: number;
  gHMax: number;
  gWidth: number;
  gUseAspect: boolean;
  gWidthScale: number;
  gLean: number;
  gLeanVar: number;
  gEven: boolean;
  gGround: boolean;
  gGroundTilt: number;
  gGroundLift: number;
  gBend: number;
  gForm: 'blade' | 'reed';
  gSegs: number;
  gNormalUp: number;
  gBaseAO: number;
  // bush
  bDensity: number;
  bFold: number;
  bCross: boolean;
  bCount: number;
  bCardShape: 'auto' | 'dome' | 'ball';
  bForm: 'shrub' | 'straight' | 'corner' | 'end' | 'fern';
  bRxz: number;
  bRy: number;
  bLift: number;
  bSize: number;
  bSizeVar: number;
  bShell: number;
  bOutward: number;
  // tree
  tTrunkLen: number;
  tTrunkRad: number;
  tFlare: number;
  tSegs: number;
  tRadial: number;
  tGnarl: number;
  tTrunkGnarl: number;
  tUpPull: number;
  tLevels: number;
  tC1: number;
  tC2: number;
  tC3: number;
  tAngle: number;
  tAngleVar: number;
  tLenRatio: number;
  tRadRatio: number;
  tChildStart: number;
  tTaper: number;
  tShape: 'spherical' | 'conical' | 'flame' | 'inverse' | 'uniform' | 'custom';
  tLeaves: number;
  tLeafSize: number;
  tLeafVar: number;
  tLeafStart: number;
  tLeavesOnParent: boolean;
  tLeafAngle: number;
  tBarkU: number;
  tBarkV: number;
  tKind: 'branching' | 'palm';
  tLeafDensity: number;
  tFold: number;
  tCross: boolean;
  tFill: number;
  tTrunks: number;
  /** Clump radius (m): trunks start spread over this disc, 0 = the old tight ring */
  tClumpR: number;
  /** Jointed trunks (bamboo): metres between nodes, 0 = off */
  tNodes: number;
  /** Ring bulge at each node, as a fraction of the radius */
  tNodeBulge: number;
  tTrunkSpread: number;
  tTwigDroop: number;
  tWeep: number;
  tLeafHang: number;
  tLeafWidth: number;
  tFronds: number;
  tFrondLen: number;
  tFrondDroop: number;
  tFrondRise: number;
  tFrondSegs: number;
  /** Palm leaf form: feather fronds or fan leaves (fan palms) */
  tFrondForm: 'feather' | 'fan';
  tBarkStyle: 'brown' | 'dark' | 'birch' | 'pine' | 'palm' | 'bamboo';
  tBarkTint: string;
  tLeafSheet: 'broad' | 'small' | 'needles' | 'frond' | 'bamboo' | 'fan';
  // rocks
  rKind: 'faceted' | 'columns' | 'river' | 'riverCluster' | 'riverLedge';
  /** River rocks: moss patches on a boulder (0 = none) and their size */
  rMossPatches: number;
  rMossSize: number;
  rSize: number;
  rSX: number;
  rSY: number;
  rSZ: number;
  rPlanes: number;
  rJitter: number;
  rDepth: number;
  rChips: number;
  rChipDepth: number;
  rBottom: number;
  rSink: number;
  rStack: number;
  rColR: number;
  rBevel: number;
  rBevelSeg: number;
  rBevelSegLow: number;
  rLodCuts: number;
  rRes: number;
  rTris: number;
  rLod1: number;
  rLod2: number;
  rAmp: number;
  rFreq: number;
  rWarp: number;
  rCracks: number;
  rCrackScale: number;
  rStrata: number;
  rStrataThick: number;
  rStrataTilt: number;
  rFine: number;
  rCount: number;
  rPileR: number;
  rPileVar: number;
  rColor: string;
  rTopColor: string;
  rShadowColor: string;
  rTop: number;
  rEdge: number;
  rColorVar: number;
  rFaceVar: number;
  rCavity: number;
  rDirt: number;
  rSpeckle: number;
  rBands: number;
  rMoss: number;
  rMossColor: string;
  rMossHeight: number;
  rUseTex: boolean;
  rTexScale: number;
  // shared shading
  roundness: number;
  backfaces: boolean;
  alphaCut: number;
  colorVar: number;
  innerAO: number;
  tint: string;
  // geometry controls
  tCrvRadius: CurvePoint[];
  tCrvLength: CurvePoint[];
  tCrvAngle: CurvePoint[];
  tRadialFall: number;
  tOval: number;
  tFlutes: number;
  tFluteDepth: number;
  tButtress: number;
  tButtressH: number;
  tButtressAmt: number;
  tTwist: number;
  tBend: number;
  tBendDir: number;
  tBendAt: number;
  tWobbleAmt: number;
  tWobbleFreq: number;
  tGrav0: number;
  tGrav1: number;
  tGrav2: number;
  tGrav3: number;
  tPhoto: number;
  tPhotoAz: number;
  tPhotoEl: number;
  tKinks: number;
  tKinkAmt: number;
  tAngle2: number;
  tAngle3: number;
  tLenRatio2: number;
  tLenRatio3: number;
  tRadRatio2: number;
  tRadRatio3: number;
  tStart2: number;
  tStart3: number;
  tEnd1: number;
  tEnd2: number;
  tEnd3: number;
  tPhyllo: 'spiral' | 'alternate' | 'opposite' | 'whorled';
  tWhorl: number;
  tTaperPow: number;
  tBrTaperPow: number;
  tBrTipMul: number;
  tSegPerM: number;
  tSegPerMDecay: number;
  /** Shape resolution of the branch random walk. Segment controls only tessellate this path. */
  tPathSteps: number;
  /** Older saves with segments per metre: the branch walk takes one step per segment. */
  tPathLegacy: boolean;
  /** Radial segments for the low poly and stylized trunks (the cards style uses tRadial). */
  tRadialLow: number;
  tRadialSty: number;
  tWeld: number;
  /** Branch collars: first rings swell and drape onto the parent's bark (0 = off). */
  tCollar: number;
  /** Extras (0 = off): broken branch stubs, snow cover, fruit or blossoms at the leaf tips */
  tStubs: number;
  tSnow: number;
  tSnowColor: string;
  tFruit: number;
  tFruitKind: 'fruit' | 'blossom';
  tFruitColor: string;
  tFruitSize: number;
  /** Growth: 1 = full grown, lower replays the tree younger */
  tAge: number;
  /** Drawn branches: pen strokes on the front view in metres ([x0, y0, x1, y1, ...]) and how far they swing in depth */
  tSketch: number[][];
  tSketchDepth: number;
  /** Season baked into the asset */
  tSeason: 'summer' | 'spring' | 'blossom' | 'autumn' | 'winter';
  tAutumnRed: number;
  tWinterKeep: number;
  tRoots: number;
  tRootLen: number;
  tRootThick: number;
  tRootSpread: number;
  cShape: 'quad' | 'diamond' | 'alpha' | 'mesh';
  cShapeN: number;
  /** Leaf mesh (cShape 'mesh'): length axis of the imported model, flip stem/tip, size and width */
  cMeshAxis: 'auto' | 'x' | 'y' | 'z';
  cMeshFlip: boolean;
  cMeshScale: number;
  cMeshWidth: number;
  cSegsL: number;
  cSegsW: number;
  cCurl: number;
  cCurlW: number;
  cTwist: number;
  cSag: number;
  cVar: number;
  cPivot: number;
  cOrient: 'outward' | 'up' | 'random' | 'cross';
  cNormals: 'blend' | 'flat' | 'sphere' | 'up';
  /** Where canopy normals point from: the bounding ellipsoid, or the hull of the leaf cloud. */
  cNormalSrc: 'ellipsoid' | 'hull';
  /** Softness of hull normals, as a fraction of canopy size. */
  cNormalSoft: number;
  /** Solid low-poly mesh inside the canopy so gaps between cards show leaf colour, not sky. */
  cCore: boolean;
  cCoreSize: number;
  cCoreDark: number;
  cCorePts: number;
  /** Core surface: leafy texture (auto mosaic of the leaf sheet, or a linked Texture Maker texture) or flat colour. */
  cCoreTex: 'leaves' | 'flat';
  cCoreTile: number;
  /** Cut the core texture's gaps out with the alpha cutoff, for a ragged edge. */
  cCoreCut: boolean;
  cShellVar: number;
  /** Darken each card vertex by its own depth, not one value per card. */
  cAOVert: boolean;
  /** Depth for inner darkening: distance in the fitted ellipsoid, or below the canopy hull surface. */
  cAODepth: 'ellipsoid' | 'hull';
  /** Extra darkening toward the trunk axis. */
  cAOTrunk: number;
  /** Tree leaves: push interior cards out toward the canopy shell. */
  tShellBias: number;
  /** Large cards laid on the canopy surface, facing out. */
  cShell: number;
  cShellSize: number;
  cShellTilt: number;
  /** Alpha to coverage for leaf cards (softer, denser cutout edges with MSAA). */
  alphaCov: boolean;
  gCrvBend: CurvePoint[];
  gCrvWidth: CurvePoint[];
  gTaper: number;
  tBlobSub: number;
  tBlobAuto: boolean;
  /** LOD0 triangle target for trees, bushes and grass (0 = off). Topology is reduced to fit. */
  triTarget: number;
  tFacetJit: number;
  tFoliageShade: 'auto' | 'flat' | 'smooth';
  tTrunkShade: 'auto' | 'flat' | 'smooth';
  tConeOverlap: number;
  tConeDroop: number;
  /** Enable textured bark and procedural textured foliage in low-poly / stylized modes. */
  tSolidTex: boolean;
  /** Rim serration / jagged bough lobe amplitude (0..1) for skirts and pads canopies. */
  tSkirtJagged: number;
  /** Snap trunk top into a jagged splintered deadwood snag crown (0..1). */
  tSnapTop: number;
  /** Trunk height fraction (0..1) below which branches are bare/dead. */
  tDeadLow: number;
  nMode: 'default' | 'auto' | 'hard';
  nAngle: number;
  polyDetail: number;
  // pieces
  pieceMode: 'mix' | 'single';
  split: boolean;
  tolerance: number;
  softness: number;
  merge: number;
  minSize: number;
  forceKey: boolean;
  // export / preview
  previewLod: number;
  lodCount: number;
  /** Use an octahedral impostor as the farthest LOD (scatter preview and Godot export). */
  impOn: boolean;
  impFrames: number;
  impRes: number;
  /** Impostor supersampling (1..3) */
  impSS: number;
  impPreset: string;
  /** Skinned export: bone budget and wind loop length (s) */
  rigBones: number;
  rigLoop: number;
  /** 2D sprite sheet export: directions (1/4/8/16), elevation °, wind-loop frames, frame size px, supersampling, pixel art */
  spViews: number;
  spElev: number;
  spFrames: number;
  spSize: number;
  spSS: number;
  spPixel: boolean;
  texMax: number;
  texPOT: boolean;
  texLodScale: boolean;
  texOpaqueFmt: 'jpeg' | 'png';
  texJpegQ: number;
  texAlphaBinary: boolean;
  /** Viewport and export texture sampling: 'nearest' gives a pixelated look. */
  texFilter: 'linear' | 'nearest';
  /** Show textures in the viewport at their export size (Max resolution, Half size per LOD). */
  texPreview: boolean;
  turntable: boolean;
  // clump cards
  clumpOn: boolean;
  clumpSeed: number;
  clumpLayout: 'auto' | 'twig' | 'tuft' | 'cluster' | 'frond' | 'rosette';
  clumpLeaves: number;
  clumpCountVar: number;
  clumpVars: number;
  clumpLeafSize: number;
  clumpSizeJit: number;
  clumpSizeFall: number;
  clumpSpread: number;
  clumpRotJit: number;
  clumpFlip: number;
  clumpBend: number;
  clumpDroop: number;
  clumpLean: number;
  clumpBaseW: number;
  clumpRadius: number;
  clumpBlob: number;
  clumpOutward: number;
  clumpRings: number;
  clumpHue: number;
  clumpSat: number;
  clumpVal: number;
  clumpTint: number;
  clumpDepth: number;
  clumpAO: number;
  /** Darker, larger copy of every leaf drawn behind the clump to close gaps. */
  clumpBackFill: number;
  clumpPick: 'weight' | 'single' | 'cycle';
  clumpMix: number;
  clumpTwig: boolean;
  clumpTwigColor: string;
  clumpTwigLen: number;
  clumpStemW: number;
  clumpRes: number;
  clumpPad: number;
  clumpLodBest: boolean;
  /** Geometry Nodes graph for mode === 'nodes'. */
  geoGraph?: GeoGraphData | null;
  /** Exposed Group Input values for mode === 'nodes'. */
  geoInputs?: Record<string, any>;
  [key: string]: any;
}

export interface UIState {
  preset: string;
  rockPreset: string;
  bushPreset: string;
  grassPreset: string;
  clumpPreset: string;
  geoPreset?: string;
  [key: string]: string;
}

export interface AssetImages {
  grass?: string;
  grassNormal?: string;
  grassRoughness?: string;
  grassAo?: string;
  leaf?: string;
  leafNormal?: string;
  leafRoughness?: string;
  leafAo?: string;
  bark?: string;
  barkNormal?: string;
  barkRoughness?: string;
  barkAo?: string;
  rock?: string;
  rockNormal?: string;
  rockRoughness?: string;
  rockAo?: string;
  core?: string;
  coreNormal?: string;
  coreRoughness?: string;
  coreAo?: string;
  snow?: string;
  snowNormal?: string;
  snowRoughness?: string;
  snowAo?: string;
  fruit?: string;
  fruitNormal?: string;
  fruitRoughness?: string;
  fruitAo?: string;
  moss?: string;
  mossNormal?: string;
  mossRoughness?: string;
  mossAo?: string;
  [key: string]: string | undefined;
}

export interface TexLink {
  texId: string;
  nodeId?: string;
  /** `updated` stamp of the texture when it was last applied. */
  applied: number;
}

export interface EditorState {
  id: string | null;
  images: AssetImages;
  /** Texture Maker textures kept in sync with this asset's slots (bark, leaf, grass, rock, clump, card). */
  texLinks?: Record<string, TexLink>;
  created: number;
  draft: boolean;
}

export interface PieceSnap {
  on: boolean;
  weight: number;
  count: number;
  size: number;
  width: number;
  lean: number;
  place: 'any' | 'center' | 'edge';
}

export interface PiecesSnapshot {
  grass: PieceSnap[];
  grassClump: PieceSnap[] | null;
  leafBase: PieceSnap[];
  leaf: PieceSnap[] | null;
  sel: {
    grass: number;
    grassBase: number;
    leaf: number;
    leafBase: number;
  };
}

export interface AssetRecord {
  id: string;
  projectId: string;
  name: string;
  mode: ForgeMode;
  style: ForgeStyle;
  params: Partial<ForgeParams>;
  images: AssetImages;
  texLinks?: Record<string, TexLink>;
  pieces: PiecesSnapshot;
  preset: UIState;
  thumb: string | null;
  created: number;
  updated: number;
  draft?: boolean;
}

export interface GroupMember {
  assetId: string;
  x: number;
  z: number;
  rotY: number;
  placed: boolean;
}

export interface ScatterTerrain {
  size: number;
  height: number;
  rough: number;
  seed: number;
  color: string;
  color2: string;
  variation: number;
  texId?: string | null;
  /** Graph node used as the ground albedo instead of the PBR Output (null = output). */
  texNodeId?: string | null;
}

export type ScatterTerrainConfig = ScatterTerrain;

export interface ScatterSceneCfg {
  env: EnvName;
  fog: number;
  lodBias: number;
  shadows: boolean;
  windOn: boolean;
  wind: number;
  cam: ScatterCam;
}

export interface ScatterLayerCfg {
  on: boolean;
  density: number;
  smin: number;
  smax: number;
  rot: boolean;
  align: number;
  sink: number;
  spacing: number;
  clump: number;
  clumpSize: number;
  slope: number;
  hmin: number;
  hmax: number;
  tint: number;
  shadow: boolean;
  seed: number;
  /** Painted density, a SC_MASK_N x SC_MASK_N grid over the terrain (0-255). When set, only painted cells scatter. */
  mask?: Uint8Array | null;
  /** Density (per 100 m2 of fully painted ground) used while a mask is set. */
  paintDensity?: number;
}

export interface ScatterConfig {
  terrain: ScatterTerrain;
  scene: ScatterSceneCfg;
  layers: Record<string, ScatterLayerCfg>;
}

export interface GroupRecord {
  id: string;
  projectId: string;
  name: string;
  members: GroupMember[];
  arrange: ArrangeMode;
  scatterSeed?: number;
  scatter?: ScatterConfig;
  /** 0 summer, 0.5 autumn, 1 winter. */
  season?: number;
}

export interface ProjectRecord {
  id: string;
  name: string;
  created: number;
}

export interface LibraryState {
  projects: Map<string, ProjectRecord>;
  projectId: string;
  assets: Map<string, AssetRecord>;
  groups: Map<string, GroupRecord>;
  textures: Map<string, TextureGraphRecord>;
  ready: boolean;
  pending: Promise<any>;
}

export interface RuntimeResources {
  grass: Atlas;
  leaf: Atlas;
  baseGrass: Atlas;
  baseLeaf: Atlas;
  bark: THREE.Texture | null;
  barkNormalTex: THREE.Texture | null;
  barkRoughnessTex: THREE.Texture | null;
  barkAoTex: THREE.Texture | null;
  barkCustom: boolean;
  barkBuilt: string | null;
  rockTex: THREE.Texture | undefined;
  rockNormalTex: THREE.Texture | null;
  rockRoughnessTex: THREE.Texture | null;
  rockAoTex: THREE.Texture | null;
  solidLeafTex?: THREE.Texture | null;
  leafNormalTex?: THREE.Texture | null;
  leafRoughnessTex?: THREE.Texture | null;
  leafAoTex?: THREE.Texture | null;
  solidGrassTex?: THREE.Texture | null;
  solidGrassBuilt?: string | null;
  grassCustom?: boolean;
  grassNormalTex?: THREE.Texture | null;
  grassRoughnessTex?: THREE.Texture | null;
  grassAoTex?: THREE.Texture | null;
  coreTex?: THREE.Texture | null;
  coreNormalTex?: THREE.Texture | null;
  coreRoughnessTex?: THREE.Texture | null;
  coreAoTex?: THREE.Texture | null;
  snowTex?: THREE.Texture | null;
  snowNormalTex?: THREE.Texture | null;
  snowRoughnessTex?: THREE.Texture | null;
  snowAoTex?: THREE.Texture | null;
  fruitTex?: THREE.Texture | null;
  fruitNormalTex?: THREE.Texture | null;
  fruitRoughnessTex?: THREE.Texture | null;
  fruitAoTex?: THREE.Texture | null;
  mossTex?: THREE.Texture | null;
  mossNormalTex?: THREE.Texture | null;
  mossRoughnessTex?: THREE.Texture | null;
  mossAoTex?: THREE.Texture | null;
  leafMesh?: LeafMesh | null;
}

export interface GroupItem {
  wrap: THREE.Group;
  obj: THREE.Object3D;
  member: GroupMember;
  tris: number;
  size?: { x: number; z: number };
  c?: { x: number; z: number };
}

export interface GroupModeState {
  group: GroupRecord;
  items: Map<string, GroupItem>;
}

export interface ScatterKit {
  stamp: number;
  lods: { parts: { geo: THREE.BufferGeometry; mat: THREE.Material; rock: boolean }[]; tris: number }[];
  height: number;
  r: number;
  cy: number;
  sizeY: number;
  /** The last LOD is an octahedral impostor quad. */
  imp?: boolean;
}

export interface ScatterPlacement {
  n: number;
  m: Float32Array;
  col: Float32Array;
  sc: Float32Array;
  target: number;
}

export interface ScatterLayerRuntime {
  id: string;
  asset: AssetRecord;
  L: ScatterLayerCfg;
  kit: ScatterKit | null;
  pl: ScatterPlacement | null;
  meshes: THREE.InstancedMesh[][] | null;
  iMat?: THREE.InstancedBufferAttribute[] | null;
  iCol?: THREE.InstancedBufferAttribute[] | null;
  counts: number[];
}

export interface ScatterStat {
  inst: number;
  total: number;
  tris: number;
  lod: number[];
  fps: number;
  calls: number;
  gtris: number;
}

export interface ScatterTerrainRuntime {
  size: number;
  seg: number;
  n: number;
  half: number;
  step: number;
  H: Float32Array;
  geo: THREE.BufferGeometry;
  h: (x: number, z: number) => number;
  normal: (x: number, z: number, out: THREE.Vector3) => THREE.Vector3;
}

export interface ScatterModeState {
  group: GroupRecord;
  cfg: ScatterConfig;
  layers: Map<string, ScatterLayerRuntime>;
  sel: string | null;
  keys: Set<string>;
  stat: ScatterStat;
  groundMat: THREE.MeshStandardMaterial | null;
  terr?: ScatterTerrainRuntime;
  terrMesh?: THREE.Mesh | null;
  prev: { env: EnvName; grid: number; fov: number; proj: CamProj };
  shadowC: THREE.Vector3;
  shadowE?: number;
  lastStat: number;
  t: number;
}

export interface ControlDef {
  t: 's' | 'b' | 'o' | 'c' | 'a' | 'k' | 'i';
  key: string;
  label: string;
  min?: number;
  max?: number;
  step?: number;
  opts?: Record<string, any>;
  fn?: () => any;
  obj?: () => any;
  show?: () => boolean;
  onChange?: (v: any) => void;
  onFinish?: (v: any) => void;
  accent?: boolean;
  ymin?: number;
  ymax?: number;
  xl?: string;
  nosched?: boolean;
  /** Slider moves on a log scale; 0 stays reachable at the far left when min is 0. */
  log?: boolean;
  logMin?: number;
}

export interface SectionDef {
  id: string;
  group?: string;
  title: string | (() => string);
  show?: () => boolean;
  open?: boolean;
  adv?: boolean;
  dynamic?: boolean;
  controls?: ControlDef[];
  build?: () => ControlDef[];
}

export interface StatsSnapshot {
  tris: number;
  verts: number;
  mats: number;
  tex: string;
  lods: number[] | null;
  parts: Record<string, number>;
  groupCount: number;
  groupTris: number;
  piecesCount: number;
}

export interface InfoMessage {
  html: string;
  id: number;
}

export type ScreenName = 'welcome' | 'project' | 'studio';

export type TextureNodeType =
  | 'simplex'
  | 'voronoi'
  | 'math'
  | 'fibers'
  | 'gradient'
  | 'shape'
  | 'wave'
  | 'checker'
  | 'brick'
  | 'musgrave'
  | 'weave'
  | 'leaf_blade'
  | 'veins'
  | 'splatter'
  | 'cellular_fbm'
  | 'image'
  | 'quad_grab'
  | 'levels'
  | 'colorize'
  | 'blend'
  | 'height_blend'
  | 'rgba_pack'
  | 'rgba_split'
  | 'warp'
  | 'blur'
  | 'invert'
  | 'transform'
  | 'slope_blur'
  | 'dir_blur'
  | 'bevel'
  | 'color_ramp'
  | 'hsl'
  | 'alpha_cutout'
  | 'high_pass'
  | 'exposure'
  | 'delight'
  | 'premultiply'
  | 'simplify'
  | 'smooth_outline'
  | 'sheet_cell'
  | 'edge_bleed'
  | 'tile_sampler'
  | 'make_tileable'
  | 'hex_tile'
  | 'mirror_tile'
  | 'sprite_frame'
  | 'normal'
  | 'ao'
  | 'curvature'
  | 'outline'
  | 'dilate_erode'
  | 'edge_falloff'
  | 'translucency'
  | 'color_variation'
  | 'moss_dirt'
  | 'pbr_split'
  | 'gradient_split'
  | 'threshold_quantize'
  | 'curves'
  | 'distance_field'
  | 'mask_select'
  | 'vector_warp'
  | 'emboss_sharpen'
  | 'pixelate'
  | 'scratches'
  | 'group'
  | 'solid_color'
  | 'bark'
  | 'leaf'
  | 'leaf_clump'
  | 'grass_tuft'
  | 'season_tint'
  | 'needle_sprig'
  | 'flower'
  | 'atlas_packer'
  | 'leaf_shape'
  | 'mesh_bake'
  | 'tex_ref'
  | 'material_mix'
  | 'offset_wrap'
  | 'stochastic_tile'
  | 'smart_seam'
  | 'masonry'
  | 'ground'
  | 'transition_strip'
  | 'tile_grid'
  | 'planks'
  | 'tile_transform'
  | 'clone_stamp'
  | 'output';

export type TextureNodeCategory = 'Generator' | 'Foliage' | 'Filter' | 'Tiling' | 'PBR' | 'Output';

export interface TexturePortDef {
  id: string;
  label: string;
}

export interface TextureParamOption {
  value: string;
  label: string;
}

export interface TextureParamDef {
  key: string;
  label: string;
  /** 'texture': id of another saved Texture Maker texture (Saved Texture node). */
  /**
   * 'asset': id of a library asset ('' = the asset open in the Studio).
   * 'curve': JSON points [[x,y],...]; 'gradient': JSON stops [[pos,"#hex"],...].
   * Both get inline editor widgets (see rampCurve.ts / TexWidgets.tsx).
   */
  type: 'range' | 'select' | 'color' | 'image' | 'texture' | 'curve' | 'gradient' | 'asset' | 'string';
  /** Show only in the Node Inspector, not on the node itself (keeps nodes compact). */
  inspectorOnly?: boolean;
  /** Value used when a node has no value for this key (e.g. derived from legacy params of older saves). */
  fallback?: (params: Record<string, number | string>) => number | string;
  min?: number;
  max?: number;
  step?: number;
  options?: TextureParamOption[];
  default: number | string;
}

export interface TextureNodeDef {
  type: TextureNodeType;
  label: string;
  category: TextureNodeCategory;
  inputs: TexturePortDef[];
  outputs: TexturePortDef[];
  /**
   * Multi-output nodes: per-output-port param overrides. Each listed port is
   * evaluated as its own copy of the node with these params applied. Ports not
   * listed (e.g. a legacy `out`) use the node's own params unchanged.
   */
  portParams?: Record<string, Record<string, number | string>>;
  /**
   * Multi-output nodes made of other node types: each output port is expanded
   * into a node of `type` with `params` plus this node's params renamed via
   * `map` (this node's param key -> target param key).
   */
  portTypes?: Record<string, { type: TextureNodeType; params?: Record<string, number | string>; map?: Record<string, string> }>;
  params: TextureParamDef[];
}

/** A reusable subgraph: its inner nodes and the ports it exposes. */
export interface TextureGroupDef {
  id: string;
  name: string;
  nodes: TextureGraphNode[];
  edges: TextureGraphEdge[];
  /** Exposed inputs: connect into `port` of the inner node `nodeId`. */
  inputs: { label: string; nodeId: string; port: string }[];
  /** Exposed outputs: read the output `port` of the inner node `nodeId`. */
  outputs: { label: string; nodeId: string; port: string }[];
}

export interface TextureNodeData extends Record<string, unknown> {
  nodeType: TextureNodeType;
  label?: string;
  params: Record<string, number | string>;
  /** Only for nodeType 'group': the subgraph this node stands for (copied in, so the graph stays self-contained). */
  group?: TextureGroupDef;
}

export interface TextureGraphNode {
  id: string;
  type?: string;
  position: { x: number; y: number };
  data: TextureNodeData;
}

export interface TextureGraphEdge {
  id: string;
  source: string;
  sourceHandle?: string | null;
  target: string;
  targetHandle?: string | null;
}

export interface TextureGraphRecord {
  id: string;
  projectId: string;
  name: string;
  nodes: TextureGraphNode[];
  edges: TextureGraphEdge[];
  thumb: string | null;
  created: number;
  updated: number;
  /** Export resolution in px (Texture Maker). */
  exportRes?: number;
  /** Sampling for previews, applied ground textures and the Godot material. */
  filter?: 'linear' | 'nearest';
  /** Real-world size of one tile in metres (default 2). Sets the tiling in Unreal. */
  tileSize?: number;
  /** Overrides which way the normal map's green channel is read on export (absent: worked out from the graph). */
  normalConvention?: 'opengl' | 'directx';
}

export type TextureApplyTarget = 'bark' | 'rock' | 'ground' | 'leaf' | 'grass' | 'clump' | 'card' | 'core' | 'snow' | 'fruit' | 'moss';

export type TextureOutputChannel = 'albedo' | 'normal' | 'roughness' | 'ao' | 'height';

export interface TextureEvalResult {
  size: number;
  nodeThumbs: Record<string, string>;
  nodeCanvases: Record<string, HTMLCanvasElement>;
  nodeDataUrls: Record<string, string>;
  channels: Record<TextureOutputChannel, HTMLCanvasElement>;
  channelDataUrls: Record<TextureOutputChannel, string>;
  /** Straight-alpha RGBA, top-down, at `size`. Data channels (normal, roughness, ao, height) are opaque. */
  channelRaw?: Record<TextureOutputChannel, Uint8ClampedArray>;
  height16?: Uint16Array;
  usedFallback?: boolean;
}

export interface StudioImageItem {
  id: string;
  label: string;
  category: 'Studio Live' | 'Asset Render' | 'Asset Map' | 'Built-in' | 'Sprite Pieces';
  sublabel?: string;
  dataUrl: string;
  isPiece?: boolean;
}
