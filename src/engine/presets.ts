import type {
  EnvName,
  ForgeMode,
  ForgeParams,
  ForgeStyle,
  ScatterLayerCfg,
  ScatterSceneCfg,
  ScatterTerrain,
  UIState,
  ViewMode,
} from './types';

export const P0: ForgeParams = {
  unreal: {},
  mode: 'tree',
  style: 'lowpoly',
  tLeafColor: '#3f7d2e',
  tLeafColor2: '#a6cf5c',
  tTrunkColor: '#6b4a32',
  tBlobs: 14,
  tBlobSize: 0.9,
  tBlobVar: 0.3,
  tBlobLump: 0.22,
  tTiers: 5,
  tConeR: 1.4,
  tCanopy: 'auto',
  gColor: '#37702a',
  gColor2: '#b5d65e',
  seed: 1,
  name: 'Tree',
  // grass
  gForm: 'blade',
  bForm: 'shrub',
  tWeep: 0,
  gCount: 45,
  gRadius: 0.22,
  kit: '',
  kitClumpSize: 1,
  kitStemSize: 1,
  kitLeafSize: 1,
  kitStrandSize: 1,
  kitDetailSize: 1,
  kitAutoLeafSize: true,
  kitTriangleTarget: 12000,
  kitSingleLayer: false,
  kitFruit: 0.35,
  kitFruitSize: 1,
  kitBlossom: 0.4,
  kitBlossomSize: 1,
  kitTint: 0.3,
  kitBark: true,
  kitTrunkThickness: 1,
  kitTrunk: 'generated',
  kitClumpAxis: 'auto',
  kitWindDirection: 0,
  kitArch: 0,
  kitPetals: 0.4,
  kitTopLeaves: 0.45,
  kitTufts: 40,
  kitRadius: 1,
  kitTuftSize: 1,
  kitFlowers: 0.3,
  // leaf colour of kit plants (no change at these values)
  kitHue: 0,
  kitSat: 1,
  kitLight: 1,
  kitVary: 0,
  // the other kit plants
  kitDensity: 1,
  kitBushFlower: 0,
  kitPitchUpper: 60,
  kitPitchLower: -28,
  kitFrondRoll: 16,
  kitBunchAround: false,
  kitFlowerDepth: 0.45,
  kitFlowerSides: 0.35,
  kitBranchClumps: 0,
  kitCrownNormals: 0,
  kitHedge: false,
  kitLength: 2.4,
  kitPatch: 'grass',
  kitWidth: 2,
  kitHeight: 2.2,
  kitDrop: 1.3,
  gHMin: 0.35,
  gHMax: 0.75,
  gWidth: 0.05,
  gUseAspect: false,
  gWidthScale: 1,
  gLean: 18,
  gLeanVar: 1,
  gEven: false,
  gGround: false,
  gGroundTilt: 4,
  gGroundLift: 0.003,
  gBend: 35,
  gSegs: 4,
  gNormalUp: 0.75,
  gBaseAO: 0.45,
  // bush
  bDensity: 1.3,
  bFold: 0.2,
  bCross: false,
  bCardShape: 'auto',
  bCount: 140,
  bRxz: 0.65,
  bRy: 0.5,
  bLift: 0.42,
  bSize: 0.42,
  bSizeVar: 0.3,
  bShell: 0.55,
  bOutward: 0.65,
  // tree
  tTrunkLen: 3.6,
  tTrunkRad: 0.16,
  tFlare: 0.6,
  tSegs: 10,
  tRadial: 9,
  tGnarl: 0.12,
  tTrunkGnarl: 0.05,
  tUpPull: 0.04,
  tLevels: 2,
  tC1: 8,
  tC2: 5,
  tC3: 3,
  tAngle: 50,
  tAngleVar: 12,
  tLenRatio: 0.55,
  tRadRatio: 0.55,
  tChildStart: 0.4,
  tTaper: 0.15,
  tShape: 'spherical',
  tLeaves: 9,
  tLeafSize: 0.65,
  tLeafVar: 0.25,
  tLeafStart: 0.25,
  tLeavesOnParent: true,
  tLeafAngle: 45,
  tBarkU: 2,
  tBarkV: 0.6,
  tKind: 'branching',
  tLeafDensity: 1.6,
  tFold: 0.2,
  tCross: false,
  tFill: 14,
  tTrunks: 1,
  tHabit: '',
  tTrunkSpread: 0,
  tClumpR: 0,
  tNodes: 0,
  tNodeBulge: 0.12,
  tTwigDroop: 0,
  tLeafHang: 0,
  tLeafWidth: 1,
  tFronds: 14,
  tFrondLen: 2.5,
  tFrondDroop: 80,
  tFrondRise: 35,
  tFrondSegs: 6,
  tFrondForm: 'feather',
  tBarkStyle: 'brown',
  tBarkTint: '#ffffff',
  tLeafSheet: 'broad',
  // rocks
  rKind: 'faceted',
  rSize: 1.2,
  rSX: 1,
  rSY: 0.75,
  rSZ: 0.9,
  rPlanes: 16,
  rJitter: 0.3,
  rDepth: 0.14,
  rChips: 3,
  rChipDepth: 0.3,
  rBottom: 0.6,
  rSink: 0.05,
  rStack: 1,
  rColR: 0.09,
  rBevel: 0.07,
  rBevelSeg: 2,
  rBevelSegLow: 1,
  rLodCuts: 0.6,
  rRes: 76,
  rTris: 0,
  rLod1: 0.3,
  rLod2: 0.1,
  rAmp: 0.035,
  rFreq: 2.2,
  rWarp: 0.05,
  rCracks: 0.025,
  rCrackScale: 1.7,
  rStrata: 0,
  rStrataThick: 0.11,
  rStrataTilt: 7,
  rFine: 0.006,
  rCount: 1,
  rPileR: 1,
  rPileVar: 0.6,
  rColor: '#8f8a82',
  rTopColor: '#d6c9a0',
  rShadowColor: '#5b5d74',
  rTop: 0.35,
  rEdge: 0.4,
  rColorVar: 0.25,
  rFaceVar: 0.08,
  rCavity: 0.6,
  rDirt: 0.4,
  rSpeckle: 0.3,
  rBands: 0,
  rMoss: 0,
  rMossColor: '#5f7d33',
  rMossHeight: 0.45,
  rMossPatches: 3,
  rMossSize: 1,
  rUseTex: false,
  rTexScale: 1,
  // shared shading
  roundness: 0.7,
  backfaces: true,
  alphaCut: 0.45,
  colorVar: 0.25,
  innerAO: 0.45,
  tint: '#ffffff',
  // geometry controls
  tCrvRadius: [[0, 1], [0.5, 1], [1, 1]],
  tCrvLength: [[0, 0.48], [0.25, 0.89], [0.5, 0.99], [0.75, 0.74], [1, 0.25]],
  tCrvAngle: [[0, 1], [0.5, 1], [1, 1]],
  tRadialFall: 0.65,
  tOval: 0,
  tFlutes: 0,
  tFluteDepth: 0.15,
  tButtress: 0,
  tButtressH: 0.18,
  tButtressAmt: 1,
  tTwist: 0,
  tBend: 0,
  tBendDir: 0,
  tBendAt: 0.5,
  tWobbleAmt: 0,
  tWobbleFreq: 2,
  tGrav0: 0,
  tGrav1: 0,
  tGrav2: 0,
  tGrav3: 0,
  tPhoto: 0,
  tPhotoAz: 0,
  tPhotoEl: 50,
  tKinks: 0,
  tKinkAmt: 0.4,
  tAngle2: 0,
  tAngle3: 0,
  tLenRatio2: 1,
  tLenRatio3: 1,
  tRadRatio2: 1,
  tRadRatio3: 1,
  tStart2: 0,
  tStart3: 0,
  tEnd1: 1,
  tEnd2: 1,
  tEnd3: 1,
  tPhyllo: 'spiral',
  tWhorl: 3,
  tTaperPow: 1,
  tBrTaperPow: 1,
  tBrTipMul: 1,
  tSegPerM: 0,
  tSegPerMDecay: 1,
  tPathSteps: 10,
  tPathLegacy: false,
  tRadialLow: 5,
  tRadialSty: 7,
  tWeld: 0,
  tCollar: 0,
  tStubs: 0,
  tSnow: 0,
  tSnowColor: '#f4f8ff',
  tFruit: 0,
  tFruitKind: 'fruit',
  tFruitColor: '#c8322a',
  tFruitSize: 0.07,
  tAge: 1,
  tSketch: [],
  tSketchDepth: 0.5,
  tSeason: 'summer',
  tAutumnRed: 0.45,
  tWinterKeep: 0,
  tRoots: 0,
  tRootLen: 4,
  tRootThick: 0.45,
  tRootSpread: 0.5,
  cShape: 'quad',
  cShapeN: 12,
  cMeshAxis: 'auto',
  cMeshFlip: false,
  cMeshScale: 1,
  cMeshWidth: 1,
  cSegsL: 1,
  cSegsW: 1,
  cCurl: 0,
  cCurlW: 0,
  cTwist: 0,
  cSag: 0,
  cVar: 0,
  cPivot: 0,
  cOrient: 'outward',
  cNormals: 'blend',
  cNormalSrc: 'ellipsoid',
  cNormalSoft: 0.15,
  cCore: false,
  cCoreSize: 0.8,
  cCoreDark: 0.9,
  cCorePts: 24,
  cCoreTex: 'leaves',
  cCoreTile: 3,
  cCoreCut: false,
  cShellVar: 0.25,
  cAOVert: false,
  cAODepth: 'ellipsoid',
  cAOTrunk: 0,
  tShellBias: 0,
  cShell: 0,
  cShellSize: 1.8,
  cShellTilt: 20,
  alphaCov: true,
  gCrvBend: [[0, 0], [0.5, 0.5], [1, 1]],
  gCrvWidth: [[0, 1], [0.5, 1], [1, 1]],
  gTaper: 0,
  tBlobSub: 1,
  tBlobAuto: true,
  triTarget: 0,
  tFacetJit: 0,
  tFoliageShade: 'auto',
  tTrunkShade: 'auto',
  tConeOverlap: 1,
  tConeDroop: 0,
  tSolidTex: false,
  tSkirtJagged: 0.45,
  tSnapTop: 0,
  tDeadLow: 0,
  nMode: 'default',
  nAngle: 40,
  polyDetail: 1,
  // pieces
  pieceMode: 'mix',
  split: true,
  tolerance: 0.14,
  softness: 0.08,
  merge: 16,
  minSize: 3,
  forceKey: false,
  // export / preview
  previewLod: 0,
  lodCount: 3,
  impOn: false,
  impFrames: 8,
  impRes: 128,
  impSS: 1,
  impPreset: 'balanced',
  rigBones: 64,
  rigLoop: 6,
  spViews: 1,
  spElev: 20,
  spFrames: 1,
  spSize: 256,
  spSS: 2,
  spPixel: false,
  texMax: 2048,
  texPOT: true,
  texLodScale: true,
  texOpaqueFmt: 'jpeg',
  texJpegQ: 0.85,
  texAlphaBinary: false,
  texFilter: 'linear',
  texPreview: false,
  turntable: false,
  // clump cards
  clumpOn: false,
  clumpSeed: 1,
  clumpLayout: 'auto',
  clumpLeaves: 9,
  clumpCountVar: 0,
  clumpVars: 4,
  clumpLeafSize: 0.45,
  clumpSizeJit: 0.25,
  clumpSizeFall: 0.25,
  clumpSpread: 60,
  clumpRotJit: 12,
  clumpFlip: 0.5,
  clumpBend: 0,
  clumpDroop: 0,
  clumpLean: 1,
  clumpBaseW: 0.15,
  clumpRadius: 0.5,
  clumpBlob: 1,
  clumpOutward: 0.8,
  clumpRings: 2,
  clumpHue: 0,
  clumpSat: 0,
  clumpVal: 0,
  clumpTint: 0,
  clumpDepth: 0.35,
  clumpAO: 0,
  clumpBackFill: 0,
  clumpPick: 'weight',
  clumpMix: 0,
  clumpTwig: true,
  clumpTwigColor: '#4a3520',
  clumpTwigLen: 0.7,
  clumpStemW: 1,
  clumpRes: 512,
  clumpPad: 8,
  clumpLodBest: true,
  // geometry nodes
  geoGraph: null,
  geoInputs: {},
};

const PS1_TREE_LOOK: Partial<ForgeParams> = {
  style: 'lowpoly',
  tSolidTex: true,
  texFilter: 'nearest',
  texMax: 64,
  texPreview: true,
  texAlphaBinary: true,
  nMode: 'hard',
};

const PS1_CARDS_LOOK: Partial<ForgeParams> = {
  style: 'cards',
  tSolidTex: false,
  texFilter: 'nearest',
  texMax: 64,
  texPreview: true,
  texAlphaBinary: true,
  alphaCov: false,
  backfaces: true,
  innerAO: 0.08,
  gBaseAO: 0.92,
  gNormalUp: 0.95,
  colorVar: 0.15,
  nMode: 'hard',
  clumpOn: false,
  cCore: false,
  tint: '#ffffff',
};

const PS1_BUSH_LP_LOOK: Partial<ForgeParams> = {
  style: 'lowpoly',
  tSolidTex: false,
  texFilter: 'nearest',
  texMax: 64,
  texPreview: true,
  texAlphaBinary: true,
  nMode: 'hard',
  clumpOn: false,
  cCore: false,
  tint: '#ffffff',
  tBlobSub: 1,
  tBlobLump: 0.34,
  tFacetJit: 0.24,
  tFoliageShade: 'flat',
};

const PS1_GRASS_LP_LOOK: Partial<ForgeParams> = {
  style: 'lowpoly',
  tSolidTex: false,
  texFilter: 'nearest',
  texMax: 64,
  texPreview: true,
  texAlphaBinary: true,
  nMode: 'hard',
  clumpOn: false,
  tint: '#ffffff',
};

const PS1_ROCK_LOOK: Partial<ForgeParams> = {
  style: 'lowpoly',
  rUseTex: true,
  texFilter: 'nearest',
  texMax: 64,
  texPreview: true,
  texAlphaBinary: false,
  nMode: 'hard',
  rBevelSegLow: 1,
};

export const PRESETS: Record<string, Partial<ForgeParams>> = {
  Broadleaf: {},
  Oak: {
    tButtress: 5, tButtressH: 0.16, tButtressAmt: 0.5, tRoots: 5, tRootLen: 3.6, tRootThick: 0.6, tRootSpread: 0.6,
    tBlobSize: 1.15, tBlobs: 12, tTrunkLen: 2.4, tTrunkRad: 0.32, tFlare: 0.8, tLevels: 3, tC1: 6, tC2: 5, tC3: 3,
    tAngle: 62, tAngleVar: 15, tLenRatio: 0.78, tRadRatio: 0.6, tChildStart: 0.45, tGnarl: 0.22, tUpPull: 0.0,
    tTwigDroop: 0.03, tLeaves: 7, tLeafSize: 0.6, tBarkStyle: 'dark', tBarkU: 3, tCollar: 0.55,
  },
  Birch: {
    tBlobSize: 0.7, tBlobs: 12, tLeafColor: '#5b8f2e', tLeafColor2: '#d2e27a', tTrunkColor: '#e4e0d6',
    tTrunkLen: 7, tTrunkRad: 0.12, tFlare: 0.3, tC1: 14, tC2: 5, tAngle: 38, tLenRatio: 0.38, tShape: 'flame',
    tUpPull: 0.06, tTwigDroop: 0.1, tLeaves: 12, tLeafSize: 0.38, tLeafHang: 0.3, tChildStart: 0.35,
    tBarkStyle: 'birch', tLeafSheet: 'small', tBarkV: 0.3,
  },
  'Birch clump': {
    tBlobSize: 0.65, tBlobs: 16, tLeafColor: '#5b8f2e', tLeafColor2: '#d2e27a', tTrunkColor: '#e4e0d6',
    tTrunks: 3, tTrunkSpread: 14, tTrunkLen: 6, tTrunkRad: 0.1, tFlare: 0.2, tC1: 9, tC2: 4, tAngle: 38,
    tLenRatio: 0.4, tShape: 'flame', tUpPull: 0.06, tTwigDroop: 0.1, tLeaves: 11, tLeafSize: 0.36, tLeafHang: 0.3,
    tChildStart: 0.4, tBarkStyle: 'birch', tLeafSheet: 'small', tBarkV: 0.3,
  },
  Willow: {
    tWeep: 1, tCanopy: 'leafy',
    tBlobSize: 0.85, tBlobs: 16, tBlobLump: 0.3, tLeafColor: '#5d8a2c', tLeafColor2: '#c3d873',
    tTrunkLen: 2.6, tTrunkRad: 0.26, tFlare: 0.6, tC1: 9, tC2: 7, tAngle: 55, tLenRatio: 0.95, tChildStart: 0.6,
    tUpPull: 0.1, tTwigDroop: 0.38, tGnarl: 0.08, tLeaves: 16, tLeafSize: 0.34, tLeafHang: 0.75, tLeafStart: 0.1,
    tLeafSheet: 'small', tBarkStyle: 'dark', tSegs: 14, tPathSteps: 14,
  },
  Pine: {
    tBlobSize: 1.0, tBlobs: 9, tLeafColor: '#2c5a2b', tLeafColor2: '#6f9a45', tTrunkColor: '#8a4b2e',
    tTrunkLen: 9, tTrunkRad: 0.2, tC1: 14, tC2: 6, tChildStart: 0.62, tAngle: 62, tLenRatio: 0.42, tShape: 'spherical',
    tUpPull: 0.05, tGnarl: 0.2, tTrunkGnarl: 0.07, tLeaves: 14, tLeafSize: 0.85, tLeafWidth: 1.3, tLeafAngle: 30,
    tLeafSheet: 'needles', tBarkStyle: 'pine', tBarkU: 3,
  },
  'Spruce / Fir': {
    tPhyllo: 'whorled', tWhorl: 5, tGrav1: -0.02, tLeafColor: '#244d2c', tLeafColor2: '#5f8f4a', tConeR: 1.7,
    tTiers: 6, tTrunkLen: 7, tTrunkRad: 0.18, tC1: 45, tC2: 4, tAngle: 82, tAngleVar: 6, tLenRatio: 0.32,
    tShape: 'conical', tUpPull: -0.03, tTwigDroop: 0.05, tLeaves: 12, tLeafSize: 0.6, tLeafAngle: 25,
    tChildStart: 0.12, tGnarl: 0.05, tRadRatio: 0.35, tLeafSheet: 'needles', tBarkStyle: 'dark',
  },
  Cypress: {
    tCanopy: 'hull', tBlobSize: 0.7, tBlobs: 12, tLeafColor: '#2a5530', tLeafColor2: '#679552',
    tTrunkLen: 7, tTrunkRad: 0.15, tC1: 40, tC2: 3, tChildStart: 0.08, tAngle: 24, tAngleVar: 8, tLenRatio: 0.2,
    tShape: 'flame', tUpPull: 0.1, tGnarl: 0.06, tLeaves: 9, tLeafSize: 0.55, tLeafAngle: 20,
    tLeafSheet: 'needles', tBarkStyle: 'dark',
  },
  'Acacia (umbrella)': {
    tBlobSize: 0.9, tBlobs: 12, tLeafColor: '#6a8a2e', tLeafColor2: '#c9c867',
    tTrunkLen: 3.2, tTrunkRad: 0.17, tTrunkSpread: 8, tLevels: 3, tC1: 4, tC2: 4, tC3: 4, tChildStart: 0.7,
    tAngle: 42, tAngleVar: 10, tLenRatio: 0.75, tShape: 'inverse', tUpPull: 0.02, tTwigDroop: 0.02, tGnarl: 0.18,
    tLeaves: 7, tLeafSize: 0.5, tLeafAngle: 70, tLeafSheet: 'small', tBarkStyle: 'dark',
  },
  Palm: {
    tFrondSegs: 12, tFruit: 0.45, tFruitColor: '#86522d', tFruitSize: 0.13,
    tBend: 34, tBendDir: 35, tBendAt: 0.6, tWobbleAmt: 0.05, tWobbleFreq: 1.5, tLeafColor: '#3f7d2e',
    tLeafColor2: '#b9d45e', tTrunkColor: '#8a7352', tKind: 'palm', tTrunkLen: 6, tTrunkRad: 0.17, tTaper: 0.7,
    tFlare: 0.5, tTrunkGnarl: 0.03, tTrunkSpread: 16, tSegs: 14, tPathSteps: 14, tRadial: 10, tFronds: 14, tFrondLen: 2.6,
    tFrondDroop: 85, tFrondRise: 40, tLeafWidth: 1.5, tLeafSheet: 'frond', tBarkStyle: 'palm', tBarkV: 1.2, tBarkU: 3,
  },
  Sapling: {
    tBlobSize: 0.4, tBlobs: 6, tTrunkLen: 1.4, tTrunkRad: 0.03, tFlare: 0, tC1: 5, tC2: 3, tAngle: 45,
    tLenRatio: 0.5, tLeaves: 6, tLeafSize: 0.3, tChildStart: 0.35, tRadial: 6,
  },
  'Gnarly old': {
    tBlobSize: 1.0, tBlobs: 12, tTrunkColor: '#4d3a2c', tTrunkLen: 2.6, tTrunkRad: 0.3, tLevels: 3,
    tC1: 5, tC2: 4, tC3: 3, tAngle: 55, tLenRatio: 0.7, tShape: 'spherical', tUpPull: 0.02, tLeaves: 6,
    tLeafSize: 0.6, tChildStart: 0.5, tGnarl: 0.3, tTrunkGnarl: 0.15, tBarkStyle: 'dark',
  },
  'Dead tree': {
    tTrunkColor: '#7a6e64', tTrunkLen: 3.2, tTrunkRad: 0.18, tLevels: 3, tC1: 6, tC2: 4, tC3: 3, tAngle: 45,
    tLenRatio: 0.6, tShape: 'spherical', tLeaves: 0, tGnarl: 0.25, tBarkStyle: 'dark', tBarkTint: '#b8b0a8',
  },
  Maple: {
    tButtress: 4, tButtressH: 0.14, tButtressAmt: 0.35, tRoots: 4, tRootLen: 2.8, tRootThick: 0.45, tRootSpread: 0.5,
    tBlobSize: 1.05, tBlobs: 14, tLeafColor: '#b8451e', tLeafColor2: '#f0a830', tTrunkLen: 2.8, tTrunkRad: 0.25,
    tFlare: 0.65, tLevels: 3, tC1: 7, tC2: 5, tC3: 3, tAngle: 54, tAngleVar: 14, tLenRatio: 0.68, tRadRatio: 0.58,
    tChildStart: 0.42, tGnarl: 0.16, tLeaves: 9, tLeafSize: 0.62, tBarkStyle: 'dark',
  },
  Redwood: {
    tButtress: 6, tButtressH: 0.16, tButtressAmt: 0.55, tFlutes: 6, tFluteDepth: 0.12, tPhyllo: 'whorled', tWhorl: 5,
    tLeafColor: '#224a28', tLeafColor2: '#528240', tTrunkColor: '#6e3622', tTrunkLen: 14, tTrunkRad: 0.52, tFlare: 0.9,
    tTaper: 0.1, tConeR: 1.9, tTiers: 7, tC1: 36, tC2: 4, tAngle: 78, tAngleVar: 8, tLenRatio: 0.24, tRadRatio: 0.3,
    tChildStart: 0.45, tShape: 'conical', tUpPull: -0.02, tLeaves: 11, tLeafSize: 0.6, tLeafSheet: 'needles',
    tBarkStyle: 'pine', tBarkU: 4,
  },
  Bonsai: {
    tRoots: 4, tRootLen: 1.6, tRootThick: 0.5, tRootSpread: 0.6, tBend: 38, tBendDir: 25, tBendAt: 0.45, tTwist: 55,
    tTrunkLen: 1.5, tTrunkRad: 0.14, tFlare: 0.7, tLevels: 3, tC1: 5, tC2: 4, tC3: 3, tAngle: 64, tAngleVar: 18,
    tLenRatio: 0.65, tChildStart: 0.48, tGnarl: 0.28, tTrunkGnarl: 0.16, tLeaves: 10, tLeafSize: 0.38,
    tBlobSize: 0.55, tBlobs: 10, tLeafSheet: 'small', tBarkStyle: 'dark',
  },
  Olive: {
    tTrunks: 2, tTrunkSpread: 12, tLeafColor: '#6e8259', tLeafColor2: '#b4c49a', tTrunkColor: '#6b6052',
    tTrunkLen: 2.2, tTrunkRad: 0.2, tFlare: 0.5, tLevels: 3, tC1: 6, tC2: 5, tC3: 3, tAngle: 56, tAngleVar: 16,
    tLenRatio: 0.66, tChildStart: 0.52, tGnarl: 0.24, tTrunkGnarl: 0.18, tLeaves: 9, tLeafSize: 0.42,
    tLeafSheet: 'small', tBarkStyle: 'dark',
  },
  'Autumn Birch': {
    tBlobSize: 0.7, tBlobs: 12, tLeafColor: '#c98a22', tLeafColor2: '#f2cc4b', tTrunkColor: '#e4e0d6',
    tTrunkLen: 7, tTrunkRad: 0.12, tFlare: 0.3, tC1: 14, tC2: 5, tAngle: 38, tLenRatio: 0.38, tShape: 'flame',
    tUpPull: 0.06, tTwigDroop: 0.1, tLeaves: 12, tLeafSize: 0.38, tLeafHang: 0.3, tChildStart: 0.35,
    tBarkStyle: 'birch', tLeafSheet: 'small', tBarkV: 0.3,
  },
  Baobab: {
    tTrunkLen: 3.6, tTrunkRad: 0.62, tFlare: 0.5, tTaper: 0.4,
    tCrvRadius: [[0, 1.25], [0.4, 1.5], [0.8, 1.05], [1, 0.7]], tRadial: 12, tTrunkColor: '#7d6f62',
    tBarkStyle: 'brown', tBarkTint: '#d8cfc4', tLevels: 2, tC1: 9, tC2: 4, tChildStart: 0.88, tAngle: 72,
    tAngleVar: 14, tLenRatio: 0.68, tRadRatio: 0.36, tShape: 'uniform', tUpPull: 0.12, tGnarl: 0.25, tLeaves: 5,
    tLeafSize: 0.4, tBlobSize: 0.6, tBlobs: 10, tLeafSheet: 'small', tLeafColor: '#5f7f2a', tLeafColor2: '#b5c460',
  },
  'Cherry blossom': {
    tTrunkLen: 1.8, tTrunkRad: 0.2, tFlare: 0.5, tLevels: 3, tC1: 5, tC2: 5, tC3: 3, tChildStart: 0.45, tAngle: 58,
    tAngleVar: 15, tLenRatio: 0.82, tRadRatio: 0.55, tShape: 'spherical', tGnarl: 0.2, tTrunkGnarl: 0.1,
    tUpPull: 0.02, tLeaves: 8, tLeafSize: 0.4, tBlobSize: 0.85, tBlobs: 13, tLeafSheet: 'small',
    tLeafColor: '#e6a1bd', tLeafColor2: '#fde0ea', tBarkStyle: 'dark', tTrunkColor: '#4a3530', tSeason: 'blossom',
    tFruit: 0.5, tFruitKind: 'blossom', tFruitColor: '#fbe3ec', tFruitSize: 0.09,
  },
  'Weeping cherry': {
    tTrunkLen: 2.4, tTrunkRad: 0.17, tFlare: 0.4, tLevels: 2, tC1: 10, tC2: 7, tChildStart: 0.7, tAngle: 40,
    tLenRatio: 0.9, tUpPull: 0.12, tTwigDroop: 0.6, tGnarl: 0.12, tLeaves: 14, tLeafSize: 0.32, tLeafHang: 0.8,
    tLeafStart: 0.1, tBlobSize: 0.75, tBlobs: 16, tBlobLump: 0.3, tLeafSheet: 'small', tLeafColor: '#e59bbb',
    tLeafColor2: '#fde3ec', tBarkStyle: 'dark', tTrunkColor: '#4a3530', tFruit: 0.4, tFruitKind: 'blossom',
    tFruitColor: '#fbe3ec', tSegs: 14, tSeason: 'blossom',
  },
  'Lombardy poplar': {
    tTrunkLen: 10, tTrunkRad: 0.2, tFlare: 0.4, tC1: 40, tC2: 4, tChildStart: 0.1, tAngle: 22, tAngleVar: 6,
    tLenRatio: 0.36, tShape: 'flame', tUpPull: 0.14, tGnarl: 0.06, tLeaves: 10, tLeafSize: 0.4, tCanopy: 'hull',
    tBlobSize: 0.7, tBlobs: 12, tLeafSheet: 'small', tLeafColor: '#4d7f2a', tLeafColor2: '#b2cd66',
    tBarkStyle: 'dark', tTrunkColor: '#6b6458',
  },
  'Stone pine': {
    tTrunkLen: 6, tTrunkRad: 0.24, tFlare: 0.5, tTrunkGnarl: 0.08, tLevels: 2, tC1: 8, tC2: 6, tChildStart: 0.82,
    tAngle: 78, tAngleVar: 12, tLenRatio: 0.85, tRadRatio: 0.5, tShape: 'uniform', tUpPull: 0.12, tGnarl: 0.18,
    tLeaves: 12, tLeafSize: 0.75, tLeafWidth: 1.3, tLeafAngle: 30, tBlobSize: 1.1, tBlobs: 14, tLeafSheet: 'needles',
    tLeafColor: '#2e5a2c', tLeafColor2: '#7aa04c', tBarkStyle: 'pine', tTrunkColor: '#8a4b2e', tBarkU: 3,
  },
  Apple: {
    tTrunkLen: 1.4, tTrunkRad: 0.16, tFlare: 0.4, tLevels: 3, tC1: 5, tC2: 4, tC3: 3, tChildStart: 0.4, tAngle: 55,
    tAngleVar: 14, tLenRatio: 0.78, tRadRatio: 0.58, tShape: 'spherical', tGnarl: 0.2, tTrunkGnarl: 0.1, tLeaves: 8,
    tLeafSize: 0.45, tBlobSize: 0.8, tBlobs: 12, tLeafColor: '#3f6e26', tLeafColor2: '#9cc25a', tBarkStyle: 'dark',
    tTrunkColor: '#5a4636', tFruit: 0.5, tFruitKind: 'fruit', tFruitColor: '#c8322a', tFruitSize: 0.1,
  },
  'Tree fern': {
    tKind: 'palm', tTrunkLen: 2.6, tTrunkRad: 0.15, tTaper: 0.85, tFlare: 0.3, tBend: 8, tBendAt: 0.5,
    tTrunkGnarl: 0.04, tSegs: 10, tRadial: 10, tFronds: 18, tFrondLen: 2.2, tFrondRise: 30, tFrondDroop: 100,
    tFrondSegs: 7, tLeafWidth: 1.0, tLeafSheet: 'frond', tLeafColor: '#3e6e2a', tLeafColor2: '#9cc455',
    tBarkStyle: 'palm', tTrunkColor: '#4a3a2c', tBarkU: 3, tBarkV: 1.5,
  },
  'Bamboo clump': {
    tTrunks: 12, tClumpR: 0.7, tTrunkSpread: 9, tTrunkLen: 8, tTrunkRad: 0.055, tFlare: 0, tTaper: 0.55,
    tTrunkGnarl: 0.02, tNodes: 0.45, tNodeBulge: 0.14, tSegs: 16, tRadial: 8, tBarkStyle: 'bamboo',
    tTrunkColor: '#7f9b3c', tLevels: 2, tC1: 8, tC2: 3, tChildStart: 0.5, tAngle: 48, tAngleVar: 12, tLenRatio: 0.18,
    tRadRatio: 0.3, tShape: 'uniform', tUpPull: 0.0, tTwigDroop: 0.3, tGnarl: 0.08, tLeaves: 5, tLeafSize: 0.5,
    tLeafHang: 0.45, tLeafAngle: 55, tLeafSheet: 'bamboo', tLeafColor: '#5c8a2a', tLeafColor2: '#bfd76a',
    tBlobSize: 0.32, tBlobs: 36, tCanopy: 'blobs', tFill: 0, tBlobLump: 0.35,
  },
  'Bamboo stalk': {
    tTrunks: 1, tClumpR: 0, tTrunkSpread: 4, tTrunkLen: 6, tTrunkRad: 0.06, tFlare: 0, tTaper: 0.55,
    tTrunkGnarl: 0.02, tNodes: 0.45, tNodeBulge: 0.14, tSegs: 16, tRadial: 8, tBarkStyle: 'bamboo',
    tTrunkColor: '#7f9b3c', tLevels: 2, tC1: 12, tC2: 3, tChildStart: 0.5, tAngle: 48, tAngleVar: 12, tLenRatio: 0.18,
    tRadRatio: 0.3, tShape: 'uniform', tUpPull: 0.0, tTwigDroop: 0.3, tGnarl: 0.08, tLeaves: 5, tLeafSize: 0.5,
    tLeafHang: 0.45, tLeafAngle: 55, tLeafSheet: 'bamboo', tLeafColor: '#5c8a2a', tLeafColor2: '#bfd76a',
    tBlobSize: 0.32, tBlobs: 14, tCanopy: 'blobs', tFill: 0, tBlobLump: 0.35,
  },
  'Fan palm': {
    tKind: 'palm', tFrondForm: 'fan', tLeafSheet: 'fan', tTrunkLen: 7, tTrunkRad: 0.2, tTaper: 0.7, tFlare: 0.6,
    tTrunkGnarl: 0.02, tBend: 6, tSegs: 14, tRadial: 10, tFronds: 22, tFrondLen: 2.0, tFrondRise: 40, tFrondDroop: 45,
    tFrondSegs: 6, tLeafWidth: 1.0, tLeafColor: '#4d7a2e', tLeafColor2: '#a9c763', tBarkStyle: 'palm',
    tTrunkColor: '#7a6a52', tBarkU: 3, tBarkV: 1.2,
  },
  'Dwarf fan palm': {
    tKind: 'palm', tFrondForm: 'fan', tLeafSheet: 'fan', tTrunks: 4, tTrunkSpread: 22, tTrunkLen: 1.4,
    tTrunkRad: 0.11, tTaper: 0.8, tFlare: 0.3, tTrunkGnarl: 0.05, tSegs: 8, tRadial: 8, tFronds: 14, tFrondLen: 1.3,
    tFrondRise: 45, tFrondDroop: 35, tFrondSegs: 5, tLeafWidth: 1.0, tLeafColor: '#4f6f36', tLeafColor2: '#a7bd78',
    tBarkStyle: 'palm', tTrunkColor: '#6a5a44', tBarkU: 3, tBarkV: 1.5,
  },
  'Winter spruce': {
    tCanopy: 'skirts', tSolidTex: true, tTiers: 7, tConeR: 2.1, tConeOverlap: 1.25, tConeDroop: 0.65,
    tSkirtJagged: 0.6, tTrunkLen: 6.5, tTrunkRad: 0.22, tFlare: 0.7, tChildStart: 0.18, tRadial: 6, tSegs: 8,
    tBarkStyle: 'dark', tLeafColor: '#254a31', tLeafColor2: '#4e7c52', tSnow: 0.78, tLeafSheet: 'needles',
    tShape: 'conical', tPhyllo: 'whorled', tWhorl: 5, tC1: 28, tC2: 4, tLeaves: 10,
  },
  'Winter spire': {
    tCanopy: 'skirts', tSolidTex: true, tTiers: 9, tConeR: 1.05, tConeOverlap: 1.3, tConeDroop: 0.55,
    tSkirtJagged: 0.55, tTrunkLen: 7.5, tTrunkRad: 0.16, tChildStart: 0.22, tRadial: 5, tSegs: 8,
    tBarkStyle: 'dark', tLeafColor: '#254a31', tLeafColor2: '#4e7c52', tSnow: 0.75, tLeafSheet: 'needles',
    tShape: 'conical',
  },
  'Windswept pine': {
    tCanopy: 'skirts', tSolidTex: true, tBend: 30, tBendDir: 15, tBendAt: 0.45, tWobbleAmt: 0.14,
    tWobbleFreq: 1.2, tTrunkGnarl: 0.08, tTrunkLen: 6.0, tTrunkRad: 0.22, tFlare: 0.9, tButtress: 4,
    tButtressH: 0.16, tButtressAmt: 0.45, tTiers: 7, tConeR: 1.55, tConeOverlap: 1.2, tConeDroop: 0.72,
    tSkirtJagged: 0.7, tChildStart: 0.24, tRadial: 5, tSegs: 10, tBarkStyle: 'dark', tLeafColor: '#254a31',
    tLeafColor2: '#4e7c52', tSnow: 0.82, tLeafSheet: 'needles', tShape: 'conical',
  },
  'Twin winter pine': {
    tTrunks: 2, tTrunkSpread: 18, tBend: 18, tWobbleAmt: 0.12, tTrunkGnarl: 0.1, tTrunkLen: 5.5,
    tTrunkRad: 0.22, tFlare: 1.0, tButtress: 5, tButtressAmt: 0.5, tRoots: 4, tRootLen: 3.2, tRootThick: 0.45,
    tLevels: 2, tC1: 8, tC2: 4, tChildStart: 0.52, tAngle: 58, tLenRatio: 0.55, tRadRatio: 0.48, tGnarl: 0.2,
    tCanopy: 'pads', tSolidTex: true, tBlobs: 15, tBlobSize: 1.15, tBlobVar: 0.28, tConeDroop: 0.45,
    tSkirtJagged: 0.55, tRadial: 6, tSegs: 8, tBarkStyle: 'pine', tLeafColor: '#254a31', tLeafColor2: '#4e7c52',
    tSnow: 0.85, tLeafSheet: 'needles',
  },
  'Squat winter cedar': {
    tTrunkLen: 3.4, tTrunkRad: 0.28, tFlare: 1.0, tRoots: 4, tRootLen: 3.0, tRootThick: 0.45,
    tCanopy: 'skirts', tSolidTex: true, tTiers: 5, tConeR: 2.5, tConeOverlap: 1.25, tConeDroop: 0.62,
    tSkirtJagged: 0.65, tChildStart: 0.22, tRadial: 6, tSegs: 7, tBarkStyle: 'dark', tLeafColor: '#254a31',
    tLeafColor2: '#4e7c52', tSnow: 0.82, tLeafSheet: 'needles', tShape: 'conical',
  },
  'Winter birch': {
    tTrunks: 2, tTrunkSpread: 11, tTrunkLen: 6.2, tTrunkRad: 0.13, tFlare: 0.45, tLevels: 3, tC1: 12, tC2: 5,
    tC3: 3, tChildStart: 0.34, tAngle: 36, tAngleVar: 12, tLenRatio: 0.46, tRadRatio: 0.52, tGnarl: 0.16,
    tTrunkGnarl: 0.08, tUpPull: 0.08, tShape: 'flame', tSeason: 'winter', tWinterKeep: 0, tSolidTex: true,
    tRadial: 5, tSegs: 8, tBarkStyle: 'birch', tBarkV: 0.32, tSnow: 0.2, tLeafSheet: 'small',
  },
  'Gnarled winter tree': {
    tTrunkLen: 4.0, tTrunkRad: 0.38, tFlare: 1.5, tButtress: 6, tButtressH: 0.28, tButtressAmt: 0.85,
    tRoots: 6, tRootLen: 4.5, tRootThick: 0.55, tRootSpread: 0.7, tBend: 24, tWobbleAmt: 0.28,
    tWobbleFreq: 1.3, tTwist: 65, tTrunkGnarl: 0.18, tLevels: 3, tC1: 7, tC2: 5, tC3: 3, tChildStart: 0.48,
    tAngle: 58, tAngleVar: 18, tLenRatio: 0.72, tRadRatio: 0.55, tGnarl: 0.32, tKinks: 2, tKinkAmt: 0.4,
    tTwigDroop: 0.22, tSeason: 'winter', tWinterKeep: 0, tSolidTex: true, tRadial: 6, tSegs: 9,
    tBarkStyle: 'dark', tBarkTint: '#d8d2cc', tSnow: 0.72, tLeafSheet: 'small',
  },
  'Winter snag': {
    tTrunkLen: 4.6, tTrunkRad: 0.3, tTaper: 0.52, tFlare: 1.2, tButtress: 5, tButtressH: 0.22,
    tButtressAmt: 0.65, tRoots: 5, tRootLen: 3.6, tRootThick: 0.48, tBend: 10, tTrunkGnarl: 0.12,
    tSnapTop: 0.95, tEnd1: 0.78, tLevels: 2, tC1: 9, tC2: 3, tChildStart: 0.28, tAngle: 64, tAngleVar: 18,
    tLenRatio: 0.42, tRadRatio: 0.45, tGnarl: 0.28, tStubs: 0.9, tDeadLow: 1.0, tLeaves: 0,
    tSeason: 'winter', tWinterKeep: 0, tSolidTex: true, tRadial: 6, tSegs: 8, tBarkStyle: 'dark',
    tBarkTint: '#cfc8be', tSnow: 0.58,
  },
  'Winter redwood': {
    tTrunkLen: 9.5, tTrunkRad: 0.52, tTaper: 0.16, tFlare: 1.35, tButtress: 6, tButtressH: 0.22,
    tButtressAmt: 0.65, tRoots: 5, tRootLen: 3.8, tRootThick: 0.5, tFlutes: 6, tFluteDepth: 0.12,
    tLevels: 2, tC1: 20, tC2: 4, tChildStart: 0.25, tDeadLow: 0.54, tStubs: 0.35, tAngle: 76, tAngleVar: 10,
    tLenRatio: 0.36, tRadRatio: 0.36, tTwigDroop: 0.14, tGnarl: 0.14, tCanopy: 'pads', tSolidTex: true,
    tBlobs: 16, tBlobSize: 1.3, tBlobVar: 0.28, tConeDroop: 0.5, tSkirtJagged: 0.55, tRadial: 7, tSegs: 9,
    tBarkStyle: 'pine', tBarkU: 3, tLeafColor: '#254a31', tLeafColor2: '#4e7c52', tSnow: 0.85,
    tLeafSheet: 'needles',
  },
  'PS1 Oak': {
    ...PS1_TREE_LOOK,
    tCanopy: 'pads', tLeafSheet: 'broad', tBarkStyle: 'brown', tTrunkLen: 2.6, tTrunkRad: 0.34, tFlare: 1.0,
    tButtress: 5, tButtressH: 0.18, tButtressAmt: 0.55, tRoots: 5, tRootLen: 3.4, tRootThick: 0.55,
    tLevels: 3, tC1: 6, tC2: 4, tC3: 2, tChildStart: 0.44, tAngle: 58, tAngleVar: 16, tLenRatio: 0.78,
    tRadRatio: 0.58, tGnarl: 0.22, tBlobs: 16, tBlobSize: 1.15, tBlobVar: 0.25, tConeDroop: 0.35,
    tSkirtJagged: 0.5, tRadial: 6, tSegs: 7, tLeafColor: '#35742c', tLeafColor2: '#82be44', tLeaves: 8,
  },
  'PS1 Pine': {
    ...PS1_TREE_LOOK,
    tCanopy: 'skirts', tLeafSheet: 'needles', tBarkStyle: 'pine', tBarkU: 3, tTrunkLen: 7.2, tTrunkRad: 0.22,
    tFlare: 0.75, tTiers: 7, tConeR: 2.0, tConeOverlap: 1.25, tConeDroop: 0.6, tSkirtJagged: 0.62,
    tChildStart: 0.16, tDeadLow: 0.28, tStubs: 0.65, tC1: 18, tC2: 3, tAngle: 76, tLenRatio: 0.32,
    tShape: 'conical', tRadial: 5, tSegs: 8, tLeafColor: '#1f4d28', tLeafColor2: '#4e8442', tLeaves: 10,
  },
  'PS1 Autumn Maple': {
    ...PS1_TREE_LOOK,
    tCanopy: 'pads', tLeafSheet: 'broad', tSeason: 'autumn', tAutumnRed: 0.65, tBarkStyle: 'dark',
    tTrunkLen: 2.8, tTrunkRad: 0.28, tFlare: 0.85, tButtress: 4, tButtressAmt: 0.4, tRoots: 4, tRootLen: 3.0,
    tLevels: 3, tC1: 7, tC2: 4, tC3: 2, tChildStart: 0.42, tAngle: 54, tAngleVar: 14, tLenRatio: 0.72,
    tRadRatio: 0.56, tGnarl: 0.18, tBlobs: 16, tBlobSize: 1.1, tBlobVar: 0.26, tConeDroop: 0.32,
    tSkirtJagged: 0.48, tRadial: 6, tSegs: 7, tLeafColor: '#b53a16', tLeafColor2: '#f2a92c', tLeaves: 9,
  },
  'PS1 Cherry Blossom': {
    ...PS1_TREE_LOOK,
    tCanopy: 'pads', tLeafSheet: 'small', tSeason: 'blossom', tBarkStyle: 'dark', tBarkTint: '#8a6c68',
    tTrunkLen: 2.3, tTrunkRad: 0.24, tFlare: 0.7, tBend: 22, tBendAt: 0.5, tTrunkGnarl: 0.12, tLevels: 3,
    tC1: 6, tC2: 4, tC3: 2, tChildStart: 0.44, tAngle: 60, tAngleVar: 16, tLenRatio: 0.84, tRadRatio: 0.55,
    tGnarl: 0.22, tBlobs: 16, tBlobSize: 1.05, tBlobVar: 0.26, tConeDroop: 0.3, tSkirtJagged: 0.45,
    tRadial: 6, tSegs: 8, tLeafColor: '#d97fa3', tLeafColor2: '#ffe2ee', tLeaves: 9,
  },
  'PS1 Weeping Willow': {
    ...PS1_TREE_LOOK,
    tCanopy: 'pads', tLeafSheet: 'small', tBarkStyle: 'dark', tTrunkLen: 3.0, tTrunkRad: 0.32, tFlare: 0.9,
    tRoots: 5, tRootLen: 3.2, tBend: 14, tTrunkGnarl: 0.12, tLevels: 2, tC1: 9, tC2: 5, tChildStart: 0.58,
    tAngle: 54, tAngleVar: 12, tLenRatio: 0.9, tRadRatio: 0.5, tUpPull: 0.08, tTwigDroop: 0.55, tGnarl: 0.14,
    tBlobs: 15, tBlobSize: 1.0, tBlobVar: 0.25, tConeDroop: 0.9, tSkirtJagged: 0.72, tRadial: 6, tSegs: 8,
    tLeafColor: '#366328', tLeafColor2: '#82b048', tLeaves: 14, tLeafHang: 0.75,
  },
  'PS1 Birch': {
    ...PS1_TREE_LOOK,
    tCanopy: 'pads', tLeafSheet: 'small', tBarkStyle: 'birch', tBarkV: 0.32, tTrunks: 2, tTrunkSpread: 11,
    tTrunkLen: 6.4, tTrunkRad: 0.14, tFlare: 0.4, tLevels: 2, tC1: 12, tC2: 4, tChildStart: 0.36, tAngle: 38,
    tLenRatio: 0.44, tShape: 'flame', tUpPull: 0.06, tGnarl: 0.12, tBlobs: 15, tBlobSize: 0.85, tBlobVar: 0.28,
    tConeDroop: 0.35, tSkirtJagged: 0.5, tRadial: 5, tSegs: 8, tLeafColor: '#4a8026', tLeafColor2: '#b3d455',
    tLeaves: 11,
  },
  'PS1 Palm': {
    ...PS1_TREE_LOOK,
    tKind: 'palm', tFrondForm: 'feather', tLeafSheet: 'frond', tBarkStyle: 'palm', tBarkU: 2.5, tBarkV: 1.2,
    tTrunkLen: 6.2, tTrunkRad: 0.2, tTaper: 0.68, tFlare: 0.65, tBend: 36, tBendDir: 25, tBendAt: 0.55,
    tTrunkSpread: 14, tTrunkGnarl: 0.04, tRadial: 6, tSegs: 10, tFronds: 13, tFrondLen: 2.7, tFrondDroop: 88,
    tFrondRise: 38, tFrondSegs: 5, tLeafWidth: 1.4, tLeafColor: '#367d2a', tLeafColor2: '#8cd446',
  },
  'PS1 Fan Palm': {
    ...PS1_TREE_LOOK,
    tKind: 'palm', tFrondForm: 'fan', tLeafSheet: 'fan', tBarkStyle: 'palm', tBarkU: 2.5, tBarkV: 1.2,
    tTrunkLen: 5.5, tTrunkRad: 0.24, tTaper: 0.72, tFlare: 0.75, tBend: 12, tRadial: 6, tSegs: 9, tFronds: 18,
    tFrondLen: 2.1, tFrondRise: 42, tFrondDroop: 40, tFrondSegs: 4, tLeafWidth: 1.05, tLeafColor: '#458530',
    tLeafColor2: '#a5dc58',
  },
  'PS1 Swamp Cypress': {
    ...PS1_TREE_LOOK,
    tCanopy: 'pads', tLeafSheet: 'small', tBarkStyle: 'dark', tBarkTint: '#b4bea2', tTrunkLen: 6.8,
    tTrunkRad: 0.44, tTaper: 0.18, tFlare: 1.5, tButtress: 6, tButtressH: 0.28, tButtressAmt: 0.85,
    tRoots: 6, tRootLen: 4.4, tRootThick: 0.52, tRootSpread: 0.65, tLevels: 2, tC1: 14, tC2: 4,
    tChildStart: 0.34, tDeadLow: 0.52, tStubs: 0.35, tAngle: 68, tAngleVar: 14, tLenRatio: 0.48,
    tRadRatio: 0.44, tTwigDroop: 0.48, tGnarl: 0.2, tBlobs: 13, tBlobSize: 1.15, tBlobVar: 0.28,
    tConeDroop: 0.82, tSkirtJagged: 0.68, tRadial: 6, tSegs: 8, tLeafColor: '#446636', tLeafColor2: '#84a862',
    tLeaves: 10,
  },
  'PS1 Dead Haunted': {
    ...PS1_TREE_LOOK,
    tBarkStyle: 'dark', tBarkTint: '#bfb8ad', tTrunkLen: 3.8, tTrunkRad: 0.36, tFlare: 1.45, tButtress: 6,
    tButtressH: 0.26, tButtressAmt: 0.8, tRoots: 6, tRootLen: 4.2, tRootThick: 0.52, tRootSpread: 0.72,
    tBend: 24, tWobbleAmt: 0.24, tWobbleFreq: 1.3, tTwist: 75, tTrunkGnarl: 0.18, tLevels: 3, tC1: 6, tC2: 4,
    tC3: 2, tChildStart: 0.44, tAngle: 56, tAngleVar: 20, tLenRatio: 0.74, tRadRatio: 0.54, tGnarl: 0.36,
    tKinks: 2, tKinkAmt: 0.45, tStubs: 0.3, tLeaves: 0, tSeason: 'winter', tWinterKeep: 0, tRadial: 5,
    tSegs: 6,
  },
  'PS1 Savanna Acacia': {
    ...PS1_TREE_LOOK,
    tCanopy: 'pads', tLeafSheet: 'small', tBarkStyle: 'brown', tBarkTint: '#bfa892', tTrunks: 2,
    tTrunkSpread: 22, tTrunkLen: 3.6, tTrunkRad: 0.2, tFlare: 0.7, tRoots: 4, tRootLen: 2.8, tLevels: 2,
    tC1: 6, tC2: 4, tChildStart: 0.68, tAngle: 56, tAngleVar: 12, tLenRatio: 0.78, tRadRatio: 0.5,
    tShape: 'inverse', tGnarl: 0.2, tBlobs: 11, tBlobSize: 1.55, tBlobVar: 0.22, tConeDroop: 0.22,
    tSkirtJagged: 0.45, tRadial: 6, tSegs: 7, tLeafColor: '#6a8832', tLeafColor2: '#b8c858', tLeaves: 8,
  },
  'PS1 Bamboo Grove': {
    ...PS1_TREE_LOOK,
    tCanopy: 'pads', tLeafSheet: 'bamboo', tBarkStyle: 'bamboo', tTrunks: 6, tClumpR: 0.65, tTrunkSpread: 10,
    tTrunkLen: 6.8, tTrunkRad: 0.06, tFlare: 0, tTaper: 0.55, tNodes: 0, tNodeBulge: 0.12, tLevels: 2,
    tC1: 7, tC2: 3, tChildStart: 0.52, tAngle: 48, tLenRatio: 0.22, tRadRatio: 0.35, tShape: 'uniform',
    tGnarl: 0.08, tBlobs: 20, tBlobSize: 0.68, tBlobVar: 0.25, tConeDroop: 0.45, tSkirtJagged: 0.6,
    tRadial: 4, tSegs: 7, tLeafColor: '#3a6e24', tLeafColor2: '#8ec446', tLeaves: 6,
  },
  Apricot: {
    tHabit: 'orchard', tTrunkLen: 1.15, tTrunkRad: 0.36, tFlare: 0.45, tTwist: 50, tRadial: 7, tRadialLow: 7, tSegs: 5,
    tRoots: 5, tRootLen: 1.6, tRootThick: 0.72, tRootSpread: 0.6, tLevels: 2, tC1: 6, tGnarl: 0.14,
    tLeaves: 8, tLeafSize: 0.5, tLeafStart: 0.6, tBlobSize: 0.66, tBlobs: 12, tBlobLump: 0.28,
    tLeafColor: '#3c6e28', tLeafColor2: '#b3c946', tTrunkColor: '#6a4a45', tBarkStyle: 'dark',
    kitFruit: 0.42, kitFruitSize: 1.3, kitBlossom: 0.65, kitBlossomSize: 1.25,
  },
};

// Complete all 40 reviewed PS1 tree presets (self-contained, reusing base presets above)
Object.assign(PRESETS, {
  // PS1 Winter (8)
  'PS1 Snow Spruce': { ...PRESETS['Winter spruce'], ...PS1_TREE_LOOK },
  'PS1 Tall Snow Spire': { ...PRESETS['Winter spire'], ...PS1_TREE_LOOK },
  'PS1 Windswept Snow Pine': { ...PRESETS['Windswept pine'], ...PS1_TREE_LOOK },
  'PS1 Twin Snow Pine': { ...PRESETS['Twin winter pine'], ...PS1_TREE_LOOK },
  'PS1 Squat Snow Cedar': { ...PRESETS['Squat winter cedar'], ...PS1_TREE_LOOK },
  'PS1 Snow Redwood': { ...PRESETS['Winter redwood'], ...PS1_TREE_LOOK },
  'PS1 Curved Snow Bonsai': {
    ...PRESETS['Twin winter pine'], ...PS1_TREE_LOOK,
    tTrunks: 1, tTrunkSpread: 0, tBend: 28, tWobbleAmt: 0.18, tTrunkLen: 6.4, tChildStart: 0.56, tBlobs: 10, tBlobSize: 1.15,
  },
  'PS1 Frosted Pine Snag': {
    ...PRESETS['Winter redwood'], ...PS1_TREE_LOOK,
    tTrunkLen: 5.6, tTrunkRad: 0.24, tBend: 34, tBendAt: 0.48, tDeadLow: 0.72, tStubs: 0.85, tC1: 12, tBlobs: 5, tBlobSize: 1.05, tBarkStyle: 'dark', tSnow: 0.82,
  },
  // PS1 Woodland (4 additional)
  'PS1 Stone Pine': {
    ...PRESETS['PS1 Oak'], ...PS1_TREE_LOOK,
    tBarkStyle: 'pine', tBarkU: 3, tTrunkLen: 6.4, tTrunkRad: 0.26, tFlare: 0.6, tButtress: 0, tRoots: 3, tLevels: 2,
    tC1: 8, tC2: 4, tChildStart: 0.72, tAngle: 56, tLenRatio: 0.65, tShape: 'inverse', tLeafSheet: 'needles',
    tBlobs: 13, tBlobSize: 1.35, tConeDroop: 0.25, tLeafColor: '#285226', tLeafColor2: '#669442',
  },
  'PS1 Tall Cypress': {
    ...PRESETS['PS1 Pine'], ...PS1_TREE_LOOK,
    tCanopy: 'skirts', tTrunkLen: 7.8, tTrunkRad: 0.18, tFlare: 0.5, tDeadLow: 0, tStubs: 0, tChildStart: 0.1,
    tTiers: 10, tConeR: 0.95, tConeOverlap: 1.35, tConeDroop: 0.32, tSkirtJagged: 0.5, tBarkStyle: 'dark',
    tLeafColor: '#2a6636', tLeafColor2: '#5a9c52',
  },
  'PS1 Ancient Beech': {
    ...PRESETS['PS1 Oak'], ...PS1_TREE_LOOK,
    tTrunkLen: 3.1, tTrunkRad: 0.46, tFlare: 1.3, tButtress: 7, tButtressH: 0.24, tButtressAmt: 0.85,
    tRoots: 7, tRootLen: 4.2, tBarkStyle: 'dark', tBarkTint: '#c2bcb2', tBlobs: 20, tBlobSize: 1.25,
    tLeafColor: '#2f6a28', tLeafColor2: '#88c448',
  },
  'PS1 Emerald Cedar': {
    ...PRESETS['PS1 Pine'], ...PS1_TREE_LOOK,
    tTrunkLen: 5.2, tTrunkRad: 0.28, tDeadLow: 0, tStubs: 0, tChildStart: 0.18, tTiers: 6, tConeR: 2.55,
    tConeOverlap: 1.28, tConeDroop: 0.56, tSkirtJagged: 0.7, tBarkStyle: 'dark', tLeafColor: '#19472e', tLeafColor2: '#428056',
  },
  // PS1 Autumn & Fantasy (6 additional)
  'PS1 Golden Birch Clump': {
    ...PRESETS['PS1 Birch'], ...PS1_TREE_LOOK,
    tTrunks: 3, tTrunkSpread: 14, tSeason: 'autumn', tLeafColor: '#c47b14', tLeafColor2: '#ffe04a',
  },
  'PS1 Weeping Sakura': {
    ...PRESETS['PS1 Weeping Willow'], ...PS1_TREE_LOOK,
    tSeason: 'blossom', tBarkTint: '#856764', tLeafColor: '#d9769e', tLeafColor2: '#ffe4ef',
  },
  'PS1 Golden Larch': {
    ...PRESETS['PS1 Pine'], ...PS1_TREE_LOOK,
    tBarkStyle: 'dark', tDeadLow: 0.2, tStubs: 0.3, tTiers: 8, tConeR: 1.65, tLeafColor: '#b87616', tLeafColor2: '#f2c844',
  },
  'PS1 Frostblue Pine': {
    ...PRESETS['PS1 Pine'], ...PS1_TREE_LOOK,
    tBarkStyle: 'dark', tBarkTint: '#94a2b8', tDeadLow: 0.18, tTiers: 7, tConeR: 1.85, tSnow: 0.28,
    tLeafColor: '#1b4764', tLeafColor2: '#52a6c4',
  },
  'PS1 Arcane Violet Oak': {
    ...PRESETS['PS1 Oak'], ...PS1_TREE_LOOK,
    tBend: 20, tTwist: 65, tBarkStyle: 'dark', tBarkTint: '#9288a4', tLeafColor: '#512872', tLeafColor2: '#b26ee0',
  },
  'PS1 Bloodwood Tree': {
    ...PRESETS['PS1 Oak'], ...PS1_TREE_LOOK,
    tBarkStyle: 'birch', tBarkTint: '#e6dcd0', tBend: 18, tGnarl: 0.3, tBlobs: 15, tLeafColor: '#7e181e', tLeafColor2: '#e03e34',
  },
  // PS1 Tropical & Desert (4 additional)
  'PS1 Twin Beach Palms': {
    ...PRESETS['PS1 Palm'], ...PS1_TREE_LOOK,
    tTrunks: 2, tTrunkSpread: 20, tBend: 28, tTrunkLen: 5.8, tFronds: 11,
  },
  'PS1 Oasis Fan Palms': {
    ...PRESETS['PS1 Fan Palm'], ...PS1_TREE_LOOK,
    tTrunks: 4, tTrunkSpread: 24, tTrunkLen: 1.9, tTrunkRad: 0.13, tFronds: 12, tFrondLen: 1.45,
  },
  'PS1 Giant Baobab': {
    ...PRESETS['Baobab'], ...PS1_TREE_LOOK,
    tTrunkLen: 4.5, tTrunkRad: 0.78, tFlare: 0.7, tRadial: 7, tSegs: 7, tC1: 10, tC2: 5, tCanopy: 'pads',
    tLeafSheet: 'small', tBlobs: 16, tBlobSize: 1.05, tConeDroop: 0.25, tBarkStyle: 'brown', tBarkTint: '#cfc0ae',
    tLeafColor: '#4e7426', tLeafColor2: '#9ec44a',
  },
  'PS1 Jungle Banyan': {
    ...PRESETS['PS1 Oak'], ...PS1_TREE_LOOK,
    tTrunkLen: 3.4, tTrunkRad: 0.45, tButtress: 7, tButtressH: 0.34, tButtressAmt: 1.05, tRoots: 8, tRootLen: 5.2,
    tRootThick: 0.58, tBlobs: 20, tBlobSize: 1.25, tBarkStyle: 'dark', tBarkTint: '#a0aa90',
    tLeafColor: '#1f642c', tLeafColor2: '#62bf48',
  },
  // PS1 Swamp & Deadwood (6 additional)
  'PS1 Bare Winter Birch': { ...PRESETS['Winter birch'], ...PS1_TREE_LOOK },
  'PS1 Gnarled Snow Dead': { ...PRESETS['Gnarled winter tree'], ...PS1_TREE_LOOK },
  'PS1 Splintered Snow Snag': { ...PRESETS['Winter snag'], ...PS1_TREE_LOOK },
  'PS1 Charred Wildfire Snag': {
    ...PRESETS['Winter snag'], ...PS1_TREE_LOOK,
    tSnow: 0, tBarkStyle: 'dark', tBarkTint: '#5a5450', tTrunkLen: 5.4, tSnapTop: 1, tStubs: 0.85, tBend: 16,
  },
  'PS1 Desert Bleached Dead': {
    ...PRESETS['PS1 Dead Haunted'], ...PS1_TREE_LOOK,
    tBarkStyle: 'brown', tBarkTint: '#e2d6c4', tBend: 30, tWobbleAmt: 0.28, tTrunkLen: 3.2, tStubs: 0.45,
  },
  'PS1 Ancient Mossy Stump': {
    ...PRESETS['Winter snag'], ...PS1_TREE_LOOK,
    tSnow: 0, tTrunkLen: 1.7, tTrunkRad: 0.58, tTaper: 0.88, tFlare: 1.4, tButtress: 7, tButtressH: 0.45,
    tButtressAmt: 0.9, tRoots: 7, tRootLen: 4.5, tRootThick: 0.6, tSnapTop: 0.85, tLevels: 1, tC1: 2,
    tStubs: 1, tLeaves: 0, tBarkStyle: 'dark', tBarkTint: '#b4bea0', tRadial: 7, tSegs: 5,
  },
  // Taiga Summer & Autumn (8 unified — style-agnostic)
  'Siberian Larch (Summer)': {
    ...PRESETS['Spruce / Fir'],
    tTrunkLen: 9.2, tTrunkRad: 0.2, tChildStart: 0.26, tDeadLow: 0.22, tStubs: 0.4, tC1: 38, tC2: 4,
    tAngle: 84, tLenRatio: 0.34, tTwigDroop: 0.14, tLeaves: 11, tLeafSize: 0.56, tLeafSheet: 'needles',
    tBarkStyle: 'dark', tBarkTint: '#b8a898', tLeafColor: '#4e8030', tLeafColor2: '#a8d058', tint: '#e4f8a8',
    tCanopy: 'skirts', tTiers: 9, tConeR: 1.65, tConeOverlap: 1.15, tConeDroop: 0.48, tSkirtJagged: 0.72,
    tSolidTex: true,
  },
  'Siberian Larch (Golden)': {
    ...PRESETS['Spruce / Fir'],
    tTrunkLen: 9.2, tTrunkRad: 0.2, tChildStart: 0.26, tDeadLow: 0.22, tStubs: 0.4, tC1: 38, tC2: 4,
    tAngle: 84, tLenRatio: 0.34, tTwigDroop: 0.14, tLeaves: 11, tLeafSize: 0.56, tLeafSheet: 'needles',
    tBarkStyle: 'dark', tBarkTint: '#b8a898', tSeason: 'autumn', tAutumnRed: 0.08, tLeafColor: '#c27a12',
    tLeafColor2: '#ffe04a', tint: '#ffe678', tCanopy: 'skirts', tTiers: 9, tConeR: 1.65, tConeOverlap: 1.15,
    tConeDroop: 0.48, tSkirtJagged: 0.72, tSolidTex: true,
  },
  'Scots Pine (Taiga)': {
    ...PRESETS['Pine'],
    tTrunkLen: 10.5, tTrunkRad: 0.22, tFlare: 0.55, tChildStart: 0.68, tDeadLow: 0.46, tStubs: 0.62,
    tC1: 14, tC2: 6, tAngle: 64, tLenRatio: 0.44, tGnarl: 0.22, tTrunkGnarl: 0.08, tLeaves: 14, tLeafSize: 0.82,
    tLeafSheet: 'needles', tBarkStyle: 'pine', tBarkU: 3, tBarkTint: '#df8c58', tTrunkColor: '#b85c30',
    tLeafColor: '#316a38', tLeafColor2: '#7cb25a', tint: '#e4f6d8', tCanopy: 'pads', tBlobs: 12, tBlobSize: 1.18,
    tConeDroop: 0.28, tSkirtJagged: 0.6, tSolidTex: true,
  },
  'Siberian Cedar Pine': {
    ...PRESETS['Pine'],
    tTrunkLen: 8.6, tTrunkRad: 0.36, tFlare: 0.95, tButtress: 5, tButtressAmt: 0.55, tRoots: 5, tRootLen: 3.6,
    tChildStart: 0.36, tDeadLow: 0.2, tStubs: 0.35, tC1: 22, tC2: 5, tAngle: 72, tLenRatio: 0.48,
    tShape: 'spherical', tGnarl: 0.16, tLeaves: 15, tLeafSize: 0.8, tLeafSheet: 'needles', tBarkStyle: 'dark',
    tBarkTint: '#9a8c82', tLeafColor: '#286450', tLeafColor2: '#6aad8c', tint: '#dcf4e6', tCanopy: 'pads',
    tBlobs: 18, tBlobSize: 1.28, tConeDroop: 0.42, tSkirtJagged: 0.65, tSolidTex: true,
  },
  'Siberian Fir': {
    ...PRESETS['Spruce / Fir'],
    tTrunkLen: 9.2, tTrunkRad: 0.18, tChildStart: 0.06, tC1: 52, tC2: 4, tAngle: 86, tLenRatio: 0.28,
    tTwigDroop: 0.1, tLeaves: 13, tLeafSize: 0.56, tLeafSheet: 'needles', tBarkStyle: 'dark',
    tLeafColor: '#235e46', tLeafColor2: '#5ca47e', tint: '#dcf6ea', tCanopy: 'skirts', tTiers: 10, tConeR: 1.5,
    tConeOverlap: 1.32, tConeDroop: 0.58, tSkirtJagged: 0.62, tSolidTex: true,
  },
  'Siberian Candle Spruce': {
    ...PRESETS['Spruce / Fir'],
    tTrunkLen: 9.8, tTrunkRad: 0.16, tChildStart: 0.14, tC1: 54, tC2: 3, tAngle: 98, tLenRatio: 0.19,
    tTwigDroop: 0.16, tLeaves: 12, tLeafSize: 0.48, tLeafSheet: 'needles', tBarkStyle: 'dark',
    tLeafColor: '#28644c', tLeafColor2: '#64a278', tint: '#dff4e4', tCanopy: 'skirts', tTiers: 11, tConeR: 0.92,
    tConeOverlap: 1.38, tConeDroop: 0.72, tSkirtJagged: 0.58, tSolidTex: true,
  },
  'Russian Silver Birch': {
    ...PRESETS['Birch'],
    tTrunkLen: 8.2, tTrunkRad: 0.12, tTrunks: 2, tTrunkSpread: 10, tChildStart: 0.34, tC1: 16, tC2: 6,
    tAngle: 40, tLenRatio: 0.42, tTwigDroop: 0.28, tLeafHang: 0.58, tLeaves: 13, tLeafSize: 0.38,
    tLeafSheet: 'small', tBarkStyle: 'birch', tBarkV: 0.32, tLeafColor: '#4c8a2c', tLeafColor2: '#bee268',
    tint: '#e8fab4', tCanopy: 'pads', tBlobs: 14, tBlobSize: 0.92, tConeDroop: 0.55, tSolidTex: true,
  },
  'Siberian Autumn Aspen': {
    ...PRESETS['Birch'],
    tTrunkLen: 8.6, tTrunkRad: 0.16, tChildStart: 0.46, tC1: 14, tC2: 5, tAngle: 42, tLenRatio: 0.44,
    tShape: 'spherical', tTwigDroop: 0.06, tLeaves: 12, tLeafSize: 0.42, tLeafSheet: 'small',
    tBarkStyle: 'birch', tBarkTint: '#bcc2b2', tTrunkColor: '#9ca494', tSeason: 'autumn', tAutumnRed: 0.75,
    tLeafColor: '#b52818', tLeafColor2: '#f69c28', tint: '#ffaa64', tCanopy: 'pads', tBlobs: 14, tBlobSize: 1,
    tConeDroop: 0.25, tSolidTex: true,
  },
  // Siberian Winter & Subarctic (8 unified — style-agnostic)
  'Siberian Snow Candle': {
    ...PRESETS['Winter spire'],
    tTrunkLen: 9.6, tTrunkRad: 0.16, tChildStart: 0.12, tC1: 48, tC2: 4, tAngle: 98, tLenRatio: 0.2,
    tTwigDroop: 0.18, tLeaves: 12, tLeafSize: 0.52, tLeafSheet: 'needles', tBarkStyle: 'dark',
    tLeafColor: '#1d4434', tLeafColor2: '#467458', tSnow: 0.88, tCanopy: 'skirts', tTiers: 11, tConeR: 0.95,
    tConeOverlap: 1.38, tConeDroop: 0.78, tSkirtJagged: 0.58, tSolidTex: true,
  },
  'Heavy-Snow Siberian Fir': {
    ...PRESETS['Winter spruce'],
    tTrunkLen: 8.2, tTrunkRad: 0.24, tFlare: 0.85, tChildStart: 0.08, tC1: 44, tC2: 4, tAngle: 88,
    tLenRatio: 0.34, tTwigDroop: 0.14, tLeaves: 13, tLeafSize: 0.6, tLeafSheet: 'needles', tBarkStyle: 'dark',
    tLeafColor: '#183f30', tLeafColor2: '#447656', tSnow: 0.92, tCanopy: 'skirts', tTiers: 9, tConeR: 2.05,
    tConeOverlap: 1.32, tConeDroop: 0.76, tSkirtJagged: 0.64, tSolidTex: true,
  },
  'Bare Winter Larch': {
    ...PRESETS['Spruce / Fir'],
    tTrunkLen: 8.8, tTrunkRad: 0.2, tFlare: 0.65, tLevels: 2, tChildStart: 0.22, tDeadLow: 0.35, tStubs: 0.45,
    tC1: 30, tC2: 4, tAngle: 86, tLenRatio: 0.34, tTwigDroop: 0.18, tGnarl: 0.12, tLeaves: 0,
    tSeason: 'winter', tWinterKeep: 0, tBarkStyle: 'dark', tBarkTint: '#bcb4a8', tSnow: 0.62, tSolidTex: true,
  },
  'Snow Scots Pine': {
    ...PRESETS['Pine'],
    tTrunkLen: 10, tTrunkRad: 0.24, tFlare: 0.7, tChildStart: 0.64, tDeadLow: 0.48, tStubs: 0.65, tC1: 14,
    tC2: 5, tAngle: 66, tLenRatio: 0.46, tGnarl: 0.22, tLeaves: 14, tLeafSize: 0.82, tLeafSheet: 'needles',
    tBarkStyle: 'pine', tBarkU: 3, tBarkTint: '#d88856', tLeafColor: '#21482c', tLeafColor2: '#4f7c52',
    tSnow: 0.82, tCanopy: 'pads', tBlobs: 13, tBlobSize: 1.22, tConeDroop: 0.42, tSkirtJagged: 0.6,
    tSolidTex: true,
  },
  'Siberian Rowan (Berries)': {
    ...PRESETS['Apple'],
    tTrunks: 2, tTrunkSpread: 14, tTrunkLen: 3.6, tTrunkRad: 0.12, tLevels: 3, tC1: 7, tC2: 4, tC3: 3,
    tChildStart: 0.42, tAngle: 48, tLenRatio: 0.65, tGnarl: 0.16, tLeaves: 7, tLeafSize: 0.38,
    tLeafSheet: 'small', tBarkStyle: 'dark', tBarkTint: '#9c928c', tSeason: 'autumn', tAutumnRed: 0.65,
    tLeafColor: '#8e3824', tLeafColor2: '#d87a38', tSnow: 0.45, tFruit: 0.92, tFruitKind: 'fruit',
    tFruitColor: '#e62418', tFruitSize: 0.11, tCanopy: 'pads', tBlobs: 11, tBlobSize: 0.78, tSolidTex: true,
  },
  'Drunken Permafrost Larch': {
    ...PRESETS['Windswept pine'],
    tTrunkLen: 7.4, tTrunkRad: 0.19, tFlare: 0.75, tBend: 40, tBendDir: 20, tBendAt: 0.32, tWobbleAmt: 0.24,
    tWobbleFreq: 1.5, tKinks: 2, tKinkAmt: 0.34, tChildStart: 0.28, tDeadLow: 0.32, tStubs: 0.45, tC1: 30,
    tC2: 4, tAngle: 82, tLenRatio: 0.32, tTwigDroop: 0.16, tLeaves: 10, tLeafSize: 0.52, tLeafSheet: 'needles',
    tBarkStyle: 'dark', tBarkTint: '#b4aaa0', tLeafColor: '#6c6e2a', tLeafColor2: '#c4b044', tSnow: 0.62,
    tCanopy: 'skirts', tTiers: 8, tConeR: 1.3, tConeOverlap: 1.15, tConeDroop: 0.56, tSkirtJagged: 0.72,
    tSolidTex: true,
  },
  'Dwarf Siberian Pine': {
    ...PRESETS['Twin winter pine'],
    tTrunks: 3, tTrunkSpread: 38, tTrunkLen: 2, tTrunkRad: 0.11, tFlare: 0.6, tBend: 46, tBendAt: 0.42,
    tWobbleAmt: 0.22, tGnarl: 0.32, tLevels: 2, tC1: 8, tC2: 4, tChildStart: 0.34, tAngle: 68, tLenRatio: 0.62,
    tLeaves: 12, tLeafSize: 0.52, tLeafSheet: 'needles', tBarkStyle: 'pine', tLeafColor: '#1d4a34',
    tLeafColor2: '#4d825a', tSnow: 0.55, tCanopy: 'pads', tBlobs: 14, tBlobSize: 0.72, tConeDroop: 0.38,
    tSkirtJagged: 0.62, tSolidTex: true,
  },
  'Frost-Split Taiga Snag': {
    ...PRESETS['Winter snag'],
    tTrunkLen: 6.2, tTrunkRad: 0.26, tTaper: 0.48, tFlare: 1.15, tButtress: 5, tRoots: 5, tRootLen: 3.4,
    tBend: 24, tBendAt: 0.45, tWobbleAmt: 0.16, tSnapTop: 0.9, tLevels: 2, tC1: 12, tC2: 3, tChildStart: 0.24,
    tAngle: 72, tLenRatio: 0.4, tGnarl: 0.26, tStubs: 0.92, tDeadLow: 1, tLeaves: 0, tSeason: 'winter',
    tWinterKeep: 0, tBarkStyle: 'dark', tBarkTint: '#d6d2cc', tSnow: 0.72, tSolidTex: true,
  },
});

export const BUSH_PRESETS: Record<string, Partial<ForgeParams>> = {
  Shrub: { kitFruit: 0, kitBlossom: 0.25 },
  'Boxwood hedge': {
    bForm: 'straight',
    kitHedge: true, kitFruit: 0, kitBlossom: 0,
    bRxz: 0.55, bRy: 0.65, bLift: 0.48, bCount: 220, bSize: 0.28, bSizeVar: 0.15, bShell: 0.85, bOutward: 0.4,
    tLeafColor: '#2f6324', tLeafColor2: '#699e42', tLeafSheet: 'small',
  },
  'Fern mound': {
    bForm: 'fern',
    bRxz: 0.85, bRy: 0.35, bLift: 0.18, bCount: 90, bSize: 0.62, bSizeVar: 0.25, bShell: 0.6, bOutward: 0.88,
    bFold: 0.12, tLeafColor: '#3b7a2a', tLeafColor2: '#99cc55', tLeafSheet: 'frond',
  },
  Juniper: {
    bRxz: 0.95, bRy: 0.28, bLift: 0.2, bCount: 160, bSize: 0.36, bSizeVar: 0.3, bShell: 0.55, bOutward: 0.75,
    tLeafColor: '#295432', tLeafColor2: '#628c54', tLeafSheet: 'needles',
  },
  Bramble: {
    bRxz: 1.0, bRy: 0.48, bLift: 0.32, bCount: 180, bSize: 0.42, bSizeVar: 0.45, bShell: 0.35, bOutward: 0.8,
    bCross: true, tLeafColor: '#3f6b28', tLeafColor2: '#89a844',
  },
  'Autumn shrub': {
    bRxz: 0.75, bRy: 0.55, bLift: 0.4, bCount: 160, bSize: 0.4, bSizeVar: 0.35, bShell: 0.5, bOutward: 0.7,
    tLeafColor: '#b84b1e', tLeafColor2: '#eba434',
  },
};

Object.assign(BUSH_PRESETS, {
  'Boxwood corner': { ...BUSH_PRESETS['Boxwood hedge'], bForm: 'corner' },
  'Boxwood end': { ...BUSH_PRESETS['Boxwood hedge'], bForm: 'end' },
  // PS1 Cutout (10)
  'PS1 Woodland Shrub': {
    ...BUSH_PRESETS['Shrub'], ...PS1_CARDS_LOOK,
    bDensity: 1, tLeafSheet: 'broad', bCount: 38, bSize: 0.62, bCross: true, bRxz: 0.68, bRy: 0.52, bLift: 0.4,
  },
  'PS1 Boxwood Hedge': {
    ...BUSH_PRESETS['Boxwood hedge'], ...PS1_CARDS_LOOK,
    bDensity: 1, tLeafSheet: 'small', bCount: 72, bSize: 0.38, bRxz: 0.56, bRy: 0.66, bLift: 0.48, bShell: 0.88,
    bCross: true, cCore: true, cCoreDark: 0.72, tint: '#d4f0c0',
  },
  'PS1 Forest Fern Mound': {
    ...BUSH_PRESETS['Fern mound'], ...PS1_CARDS_LOOK,
    bDensity: 1, tLeafSheet: 'frond', bCount: 54, bSize: 0.92, bRxz: 0.85, bRy: 0.42, bLift: 0.22, bOutward: 0.92,
    bFold: 0.18, bCross: false, tint: '#ecffc4',
  },
  'PS1 Spreading Juniper': {
    ...BUSH_PRESETS['Juniper'], ...PS1_CARDS_LOOK,
    bDensity: 1, tLeafSheet: 'needles', bCount: 84, bSize: 0.56, bRxz: 0.92, bRy: 0.36, bLift: 0.24, bOutward: 0.78,
    bCross: true, tint: '#d8f5e8',
  },
  'PS1 Tangled Bramble': {
    ...BUSH_PRESETS['Bramble'], ...PS1_CARDS_LOOK,
    bDensity: 1, tLeafSheet: 'small', bCount: 88, bSize: 0.62, bSizeVar: 0.45, bRxz: 0.96, bRy: 0.5, bLift: 0.34,
    bShell: 0.35, bCross: true, tint: '#d6e2a8',
  },
  'PS1 Tropical Fan Bush': {
    ...BUSH_PRESETS['Shrub'], ...PS1_CARDS_LOOK,
    bDensity: 1, tLeafSheet: 'fan', bCount: 44, bSize: 0.88, bRxz: 0.78, bRy: 0.48, bLift: 0.28, bOutward: 0.88,
    bFold: 0.15, bCross: false, tint: '#ecffc0',
  },
  'PS1 Bamboo Shoot Clump': {
    ...BUSH_PRESETS['Shrub'], ...PS1_CARDS_LOOK,
    bDensity: 1, tLeafSheet: 'bamboo', bCount: 44, bSize: 0.68, bRxz: 0.46, bRy: 0.78, bLift: 0.52, bOutward: 0.55,
    bCross: true, tint: '#e6ff9a',
  },
  'PS1 Dry Desert Scrub': {
    ...BUSH_PRESETS['Shrub'], ...PS1_CARDS_LOOK,
    bDensity: 1, tLeafSheet: 'small', bCount: 68, bSize: 0.54, bSizeVar: 0.4, bRxz: 0.82, bRy: 0.46, bLift: 0.28,
    bShell: 0.45, bCross: true, tint: '#ffe28a',
  },
  'PS1 Frosted Pine Bush': {
    ...BUSH_PRESETS['Shrub'], ...PS1_CARDS_LOOK,
    bDensity: 1, tLeafSheet: 'needles', bCount: 84, bSize: 0.54, bRxz: 0.74, bRy: 0.5, bLift: 0.36, bCross: true,
    tint: '#e8f4ff',
  },
  'PS1 Swamp Mossy Bush': {
    ...BUSH_PRESETS['Shrub'], ...PS1_CARDS_LOOK,
    bDensity: 1, tLeafSheet: 'broad', bCount: 66, bSize: 0.64, bRxz: 0.86, bRy: 0.46, bLift: 0.34, bCross: true,
    tint: '#b8e09e',
  },
  // PS1 Low-Poly (6)
  'PS1 Snowy Winter Bush': {
    ...BUSH_PRESETS['Shrub'], ...PS1_BUSH_LP_LOOK,
    bCount: 110, bRxz: 0.75, bRy: 0.54, bLift: 0.36, tBlobSize: 1.02, tLeafColor: '#22543c', tLeafColor2: '#f4f9ff',
  },
  'PS1 Autumn Flame Shrub': {
    ...BUSH_PRESETS['Shrub'], ...PS1_BUSH_LP_LOOK,
    bCount: 120, bRxz: 0.78, bRy: 0.54, bLift: 0.38, tBlobSize: 1, tLeafColor: '#9c2016', tLeafColor2: '#f5b82e',
  },
  'PS1 Sakura Blossom Bush': {
    ...BUSH_PRESETS['Shrub'], ...PS1_BUSH_LP_LOOK,
    bCount: 115, bRxz: 0.72, bRy: 0.52, bLift: 0.38, tBlobSize: 1.05, tLeafColor: '#c45484', tLeafColor2: '#ffe4f0',
  },
  'PS1 Chunky Emerald Bush': {
    ...BUSH_PRESETS['Shrub'], ...PS1_BUSH_LP_LOOK,
    bCount: 96, bRxz: 0.75, bRy: 0.55, bLift: 0.4, tBlobSize: 1.15, tBlobLump: 0.4, tFacetJit: 0.3,
    tLeafColor: '#1f6426', tLeafColor2: '#8ee044',
  },
  'PS1 Box Topiary Hedge': {
    ...BUSH_PRESETS['Shrub'], ...PS1_BUSH_LP_LOOK,
    bCount: 144, bRxz: 0.52, bRy: 0.72, bLift: 0.52, bShell: 0.85, tBlobSize: 0.88, tBlobLump: 0.2, tFacetJit: 0.15,
    tLeafColor: '#205226', tLeafColor2: '#5ea446',
  },
  'PS1 Arcane Violet Shrub': {
    ...BUSH_PRESETS['Shrub'], ...PS1_BUSH_LP_LOOK,
    bCount: 108, bRxz: 0.76, bRy: 0.52, bLift: 0.38, tBlobSize: 1.05, tBlobLump: 0.42, tFacetJit: 0.32,
    tLeafColor: '#421d68', tLeafColor2: '#c27ef2',
  },
  // Taiga understory (4 unified — style-agnostic)
  'Taiga Lingonberry Shrub': {
    ...BUSH_PRESETS['Shrub'],
    tLeafSheet: 'small', bRxz: 0.72, bRy: 0.36, bLift: 0.26, bCount: 150, bSize: 0.34, bSizeVar: 0.28,
    bShell: 0.65, bOutward: 0.72, tLeafColor: '#245c32', tLeafColor2: '#66a856', tFruit: 0.82,
    tFruitKind: 'fruit', tFruitColor: '#df241c', tFruitSize: 0.05, tBlobSize: 1.02, tBlobLump: 0.35, tFacetJit: 0.22,
  },
  'Taiga Bilberry Bush': {
    ...BUSH_PRESETS['Shrub'],
    tLeafSheet: 'small', bRxz: 0.78, bRy: 0.42, bLift: 0.3, bCount: 145, bSize: 0.36, bSizeVar: 0.32,
    bShell: 0.58, bOutward: 0.7, tLeafColor: '#3a6c2e', tLeafColor2: '#b8943c', tint: '#ece8b8', tFruit: 0.78,
    tFruitKind: 'fruit', tFruitColor: '#48429e', tFruitSize: 0.05, tBlobSize: 1.04, tBlobLump: 0.35, tFacetJit: 0.22,
  },
  'Siberian Snow Shrub': {
    ...BUSH_PRESETS['Juniper'],
    tLeafSheet: 'needles', bRxz: 0.88, bRy: 0.38, bLift: 0.26, bCount: 145, bSize: 0.4, bSizeVar: 0.3,
    bShell: 0.62, bOutward: 0.75, tLeafColor: '#1e5238', tLeafColor2: '#4d8a62', tSnow: 0.52,
    tBlobSize: 1.06, tBlobLump: 0.35, tFacetJit: 0.22,
  },
  'Taiga Bog Rosemary': {
    ...BUSH_PRESETS['Shrub'],
    tLeafSheet: 'needles', bRxz: 0.68, bRy: 0.44, bLift: 0.32, bCount: 135, bSize: 0.34, bSizeVar: 0.28,
    bShell: 0.6, bOutward: 0.68, tLeafColor: '#3e7668', tLeafColor2: '#9fd0c2', tint: '#cde8e2',
    tSnow: 0.24, tBlobSize: 1.0, tBlobLump: 0.34, tFacetJit: 0.2,
  },
});

export const GRASS_PRESETS: Record<string, Partial<ForgeParams>> = {
  'Meadow tuft': {},
  'Tall reeds': {
    gForm: 'reed',
    gCount: 32, gRadius: 0.28, gHMin: 0.9, gHMax: 1.5, gWidth: 0.045, gLean: 12, gBend: 48, gSegs: 6, gTaper: 0.6,
    gColor: '#4d7a32', gColor2: '#c8cf6b',
  },
  'Lawn patch': {
    gCount: 80, gRadius: 0.32, gHMin: 0.1, gHMax: 0.18, gWidth: 0.032, gLean: 15, gBend: 20, gSegs: 3,
    gColor: '#3d7d28', gColor2: '#86c248',
  },
  'Savanna dry': {
    gCount: 55, gRadius: 0.3, gHMin: 0.4, gHMax: 0.9, gWidth: 0.035, gLean: 28, gBend: 55, gSegs: 5, gTaper: 0.5,
    gColor: '#9c8133', gColor2: '#e0c96e',
  },
  Sedge: {
    gCount: 48, gRadius: 0.2, gHMin: 0.35, gHMax: 0.65, gWidth: 0.04, gLean: 34, gBend: 68, gSegs: 5,
    gColor: '#2e6638', gColor2: '#7ab356',
  },
  'Forest fern grass': {
    gCount: 36, gRadius: 0.26, gHMin: 0.28, gHMax: 0.52, gWidth: 0.065, gLean: 26, gBend: 42, gSegs: 4,
    gColor: '#2c6326', gColor2: '#74ad44',
  },
  'Orchard grass': {
    gCount: 110, gRadius: 0.42, gHMin: 0.14, gHMax: 0.38, gWidth: 0.032, gLean: 26, gBend: 48, gSegs: 3,
    gColor: '#4a7a24', gColor2: '#c0cf4c', kitTufts: 52, kitRadius: 0.9,
  },
  // Patches made for plant kits. The blade settings are what is built without one.
  'Fern patch': {
    kitPatch: 'fern', kitTufts: 11, kitRadius: 0.9, kitFlowers: 0.2,
    gCount: 44, gRadius: 0.45, gHMin: 0.25, gHMax: 0.5, gWidth: 0.07, gLean: 34, gBend: 55, gColor: '#2c6326', gColor2: '#74ad44',
  },
  'Reed bed': {
    kitPatch: 'reed', kitTufts: 36, kitRadius: 0.8, kitFlowers: 0,
    gCount: 70, gRadius: 0.6, gHMin: 0.9, gHMax: 1.5, gWidth: 0.04, gLean: 9, gBend: 30, gSegs: 5, gColor: '#4d7a32', gColor2: '#c8cf6b',
  },
  'Lily pads': {
    kitPatch: 'pads', kitTufts: 20, kitRadius: 1.3, kitFlowers: 0.3,
    gCount: 40, gRadius: 0.6, gHMin: 0.04, gHMax: 0.09, gWidth: 0.09, gLean: 60, gBend: 20, gColor: '#2f6b34', gColor2: '#7ab356',
  },
  'Mushroom group': {
    kitPatch: 'mushroom', kitTufts: 11, kitRadius: 0.55, kitFlowers: 0,
    gCount: 18, gRadius: 0.25, gHMin: 0.08, gHMax: 0.16, gWidth: 0.03, gColor: '#3d6d28', gColor2: '#9ab848',
  },
  'Hanging vines': {
    kitPatch: 'vines', kitWidth: 2, kitHeight: 2.2, kitDrop: 1.3, kitFlowers: 0,
    gCount: 40, gRadius: 0.5, gHMin: 0.2, gHMax: 0.4, gWidth: 0.04, gColor: '#2e6638', gColor2: '#7ab356',
  },
};

Object.assign(GRASS_PRESETS, {
  // PS1 Cutout (8)
  'PS1 Meadow Grass Tuft': {
    ...GRASS_PRESETS['Meadow tuft'], ...PS1_CARDS_LOOK,
    gCount: 30, gRadius: 0.22, gHMin: 0.34, gHMax: 0.68, gWidth: 0.09, gLean: 20, gBend: 36, gSegs: 2,
  },
  'PS1 Tall Marsh Reeds': {
    ...GRASS_PRESETS['Tall reeds'], ...PS1_CARDS_LOOK,
    gCount: 28, gRadius: 0.24, gHMin: 0.85, gHMax: 1.45, gWidth: 0.08, gLean: 12, gBend: 44, gSegs: 3, gTaper: 0.45,
    tint: '#ebffb0',
  },
  'PS1 Short Lawn Patch': {
    ...GRASS_PRESETS['Lawn patch'], ...PS1_CARDS_LOOK,
    gCount: 56, gRadius: 0.36, gHMin: 0.14, gHMax: 0.25, gWidth: 0.068, gLean: 16, gBend: 22, gSegs: 2,
    tint: '#deffa8',
  },
  'PS1 Dry Savanna Grass': {
    ...GRASS_PRESETS['Savanna dry'], ...PS1_CARDS_LOOK,
    gCount: 36, gRadius: 0.28, gHMin: 0.42, gHMax: 0.88, gWidth: 0.08, gLean: 28, gBend: 55, gSegs: 3, gTaper: 0.4,
    tint: '#ffe68c',
  },
  'PS1 Swamp Sedge': {
    ...GRASS_PRESETS['Sedge'], ...PS1_CARDS_LOOK,
    gCount: 34, gRadius: 0.2, gHMin: 0.36, gHMax: 0.68, gWidth: 0.088, gLean: 34, gBend: 66, gSegs: 3,
    tint: '#a8d8a0',
  },
  'PS1 Frosted Winter Grass': {
    ...GRASS_PRESETS['Meadow tuft'], ...PS1_CARDS_LOOK,
    gCount: 32, gRadius: 0.24, gHMin: 0.3, gHMax: 0.58, gWidth: 0.088, gLean: 26, gBend: 42, gSegs: 2,
    tint: '#e4f4ff',
  },
  'PS1 Billboard Tuft': {
    ...GRASS_PRESETS['Meadow tuft'], ...PS1_CARDS_LOOK,
    clumpOn: true, clumpLayout: 'tuft', clumpLeaves: 6, clumpVars: 4, clumpLeafSize: 0.92, clumpSpread: 38,
    clumpLean: 1.3, clumpHue: 8, clumpVal: 0.12, clumpAO: 0.08, gBaseAO: 0.95, gCount: 14, gRadius: 0.28,
    gHMin: 0.4, gHMax: 0.66, gUseAspect: true, gLean: 8, gBend: 18, gSegs: 2,
  },
  'PS1 Wildflower Clump': {
    ...GRASS_PRESETS['Meadow tuft'], ...PS1_CARDS_LOOK,
    clumpOn: true, clumpLayout: 'tuft', clumpLeaves: 6, clumpVars: 5, clumpLeafSize: 0.78, clumpSpread: 48,
    clumpLean: 1.5, clumpHue: 34, clumpSat: 0.3, clumpVal: 0.22, clumpTint: 0.25, clumpAO: 0.08, gBaseAO: 0.95,
    gCount: 14, gRadius: 0.32, gHMin: 0.36, gHMax: 0.62, gUseAspect: true, gLean: 10, gBend: 22, gSegs: 2,
    tint: '#fff6c8',
  },
  // PS1 Low-Poly (8)
  'PS1 Low-Poly Meadow': {
    ...GRASS_PRESETS['Meadow tuft'], ...PS1_GRASS_LP_LOOK,
    gCount: 28, gRadius: 0.24, gHMin: 0.32, gHMax: 0.62, gWidth: 0.065, gLean: 24, gBend: 38, gSegs: 2,
    gColor: '#266324', gColor2: '#9ee048',
  },
  'PS1 Snow-Tipped Tundra': {
    ...GRASS_PRESETS['Meadow tuft'], ...PS1_GRASS_LP_LOOK,
    gCount: 30, gRadius: 0.25, gHMin: 0.26, gHMax: 0.52, gWidth: 0.068, gLean: 28, gBend: 35, gSegs: 2,
    gColor: '#3a5458', gColor2: '#f2f8ff',
  },
  'PS1 Autumn Rust Grass': {
    ...GRASS_PRESETS['Meadow tuft'], ...PS1_GRASS_LP_LOOK,
    gCount: 34, gRadius: 0.26, gHMin: 0.38, gHMax: 0.78, gWidth: 0.06, gLean: 26, gBend: 48, gSegs: 3,
    gColor: '#7a2c14', gColor2: '#f2b034',
  },
  'PS1 Golden Wheat Sheaf': {
    ...GRASS_PRESETS['Meadow tuft'], ...PS1_GRASS_LP_LOOK,
    gCount: 32, gRadius: 0.22, gHMin: 0.72, gHMax: 1.15, gWidth: 0.045, gLean: 10, gBend: 36, gSegs: 3,
    gColor: '#8c6b1c', gColor2: '#fae072',
  },
  'PS1 Wide Jungle Fern': {
    ...GRASS_PRESETS['Meadow tuft'], ...PS1_GRASS_LP_LOOK,
    gCount: 18, gRadius: 0.24, gHMin: 0.38, gHMax: 0.68, gWidth: 0.11, gLean: 34, gBend: 55, gSegs: 3, gTaper: 0.25,
    gColor: '#1a5824', gColor2: '#6ec440',
  },
  'PS1 Desert Spiky Agave': {
    ...GRASS_PRESETS['Meadow tuft'], ...PS1_GRASS_LP_LOOK,
    gCount: 20, gRadius: 0.14, gHMin: 0.32, gHMax: 0.58, gWidth: 0.095, gLean: 42, gBend: 10, gSegs: 2,
    gColor: '#2b5946', gColor2: '#8ec498',
  },
  'PS1 Dead Withered Grass': {
    ...GRASS_PRESETS['Meadow tuft'], ...PS1_GRASS_LP_LOOK,
    gCount: 26, gRadius: 0.26, gHMin: 0.26, gHMax: 0.6, gWidth: 0.052, gLean: 32, gBend: 62, gSegs: 3,
    gColor: '#483e32', gColor2: '#a89a82',
  },
  'PS1 Arcane Glowing Grass': {
    ...GRASS_PRESETS['Meadow tuft'], ...PS1_GRASS_LP_LOOK,
    gCount: 26, gRadius: 0.24, gHMin: 0.36, gHMax: 0.74, gWidth: 0.065, gLean: 20, gBend: 42, gSegs: 3,
    gColor: '#4e28a4', gColor2: '#88f0ff',
  },
  // Taiga understory (4 unified — style-agnostic)
  'Taiga Reindeer Moss': {
    gCount: 74, gRadius: 0.34, gHMin: 0.09, gHMax: 0.2, gWidth: 0.092, gLean: 46, gBend: 20, gSegs: 3,
    gTaper: 0.25, gColor: '#9eae98', gColor2: '#f0f5ea', tint: '#d8e4e6', tSolidTex: true,
  },
  'Permafrost Tussock': {
    gCount: 56, gRadius: 0.22, gHMin: 0.28, gHMax: 0.58, gWidth: 0.044, gLean: 34, gBend: 62, gSegs: 4,
    gTaper: 0.55, gColor: '#967632', gColor2: '#f2cf66', tint: '#ffd670', tSolidTex: true,
  },
  'Taiga Boreal Sedge': {
    gCount: 48, gRadius: 0.22, gHMin: 0.38, gHMax: 0.72, gWidth: 0.052, gLean: 28, gBend: 64, gSegs: 4,
    gTaper: 0.5, gColor: '#3f8242', gColor2: '#a4d46c', tint: '#c8f0c0', tSolidTex: true,
  },
  'Siberian Frost Grass': {
    gCount: 46, gRadius: 0.25, gHMin: 0.24, gHMax: 0.48, gWidth: 0.056, gLean: 26, gBend: 32, gSegs: 3,
    gTaper: 0.42, gColor: '#5c8498', gColor2: '#f2f9ff', tint: '#b8e0ff', tSolidTex: true,
  },
});

export const ROCK_PRESETS: Record<string, Partial<ForgeParams>> = {
  Boulder: {},
  'Round stone': { rPlanes: 26, rJitter: 0.2, rDepth: 0.08, rChips: 0, rBevel: 0.16, rSY: 0.62, rCracks: 0, rAmp: 0.02 },
  'Mossy boulder': { rMoss: 0.9, rMossHeight: 0.5, rSize: 1.6, rPlanes: 18, rColor: '#7f7d76' },
  Granite: { rPlanes: 20, rChips: 5, rColor: '#8b877f', rSpeckle: 0.45, rCracks: 0.03, rBevel: 0.05 },
  Slab: { rSY: 0.32, rSX: 1.6, rSZ: 1.1, rPlanes: 13, rChips: 4, rBottom: 0.75, rCracks: 0.03 },
  'Layered cliff': {
    rSize: 2.4, rSX: 1.2, rSY: 1.1, rSZ: 0.85, rStack: 3, rPlanes: 18, rStrata: 0.6, rBands: 0.25,
    rColor: '#a08870', rTopColor: '#cdbb8f', rCracks: 0.015, rAmp: 0.02,
  },
  'Cliff chunk': { rSize: 3, rSX: 1.5, rSY: 1.4, rSZ: 1, rStack: 4, rPlanes: 16, rBottom: 0.9 },
  Spire: { rSize: 1.6, rSY: 2.4, rSX: 0.8, rSZ: 0.65, rPlanes: 14, rChips: 2, rBottom: 0.9 },
  'Basalt columns': {
    rKind: 'columns', rSize: 1.6, rSX: 1, rSY: 0.9, rSZ: 1, rColR: 0.1, rDepth: 0.3, rJitter: 0.4,
    rColor: '#4f4e4c', rTopColor: '#8c8a7a', rBevel: 0.08, rCracks: 0, rAmp: 0.02, rMoss: 0.5, rMossColor: '#9c9a70',
  },
  'Pebble pile': { rCount: 14, rSize: 0.35, rPileR: 0.9, rPlanes: 12, rChips: 1, rBevel: 0.12, rSink: 0.12 },
  'Rock cluster': { rCount: 5, rSize: 0.9, rPileR: 1.2, rPileVar: 0.8 },
};

/** Rounded, many-faceted river rocks with patches of moss (see riverRock.ts). */
const RIVER_LOOK: Partial<ForgeParams> = {
  rSX: 1, rSY: 0.86, rSZ: 0.93, rPlanes: 24, rJitter: 0.5, rDepth: 0.07, rBottom: 0.44, rSink: 0.05,
  rColor: '#a290b6', rTopColor: '#cdadb1', rShadowColor: '#8276b8', rTop: 1, rCavity: 1, rFaceVar: 0.06,
  rMoss: 0.7, rMossHeight: 0.55, rMossColor: '#a9bd2c', rUseTex: false,
};
Object.assign(ROCK_PRESETS, {
  'River boulder': { ...RIVER_LOOK, rKind: 'river', rSize: 1.6 },
  'River stones': { ...RIVER_LOOK, rKind: 'river', rSize: 0.4, rCount: 5, rPileR: 0.45, rPileVar: 0.7, rMoss: 0 },
  'River rock cluster': { ...RIVER_LOOK, rKind: 'riverCluster', rSize: 1.6, rCount: 9 },
  'River ledge': { ...RIVER_LOOK, rKind: 'riverLedge', rSize: 1.5, rSX: 1.6, rSY: 0.95, rPlanes: 22, rCount: 6 },
});

Object.assign(ROCK_PRESETS, {
  // PS1 Natural (8)
  'PS1 Classic Boulder': {
    ...ROCK_PRESETS['Boulder'], ...PS1_ROCK_LOOK,
    rPlanes: 14, rChips: 3, rBevel: 0.05, rColor: '#8c8a86', rTopColor: '#c4c0b4', rEdge: 0.45, rTexScale: 1.2,
  },
  'PS1 Mossy Forest Boulder': {
    ...ROCK_PRESETS['Mossy boulder'], ...PS1_ROCK_LOOK,
    rPlanes: 15, rMoss: 0.95, rMossHeight: 0.52, rMossColor: '#4d7a2a', rColor: '#767570', rTopColor: '#9e9c92', rTexScale: 1.1,
  },
  'PS1 Snow-Capped Alpine': {
    ...ROCK_PRESETS['Boulder'], ...PS1_ROCK_LOOK,
    rSize: 1.5, rPlanes: 16, rChips: 3, rColor: '#545c68', rTopColor: '#a6b2c2', rMoss: 0.95, rMossColor: '#f5f9ff',
    rMossHeight: 0.52, rEdge: 0.5, rTexScale: 1.2,
  },
  'PS1 Smooth River Stone': {
    ...ROCK_PRESETS['Round stone'], ...PS1_ROCK_LOOK,
    rPlanes: 18, rSY: 0.58, rSX: 1.15, rColor: '#7d8286', rTopColor: '#b4bcc2', rBevel: 0.14, rTexScale: 1,
  },
  'PS1 Flat Stepping Slab': {
    ...ROCK_PRESETS['Slab'], ...PS1_ROCK_LOOK,
    rSX: 1.65, rSY: 0.3, rSZ: 1.15, rPlanes: 12, rChips: 4, rColor: '#8d887e', rTopColor: '#c8c2b0',
    rMoss: 0.35, rMossColor: '#5e7e34', rTexScale: 1.3,
  },
  'PS1 Rock Cluster': {
    ...ROCK_PRESETS['Rock cluster'], ...PS1_ROCK_LOOK,
    rCount: 5, rSize: 1.15, rPileR: 1.05, rPileVar: 0.72, rPlanes: 12, rColor: '#888680', rTopColor: '#c2beb0',
    rMoss: 0.45, rMossColor: '#5c8436', rTexScale: 1.2,
  },
  'PS1 River Pebble Pile': {
    ...ROCK_PRESETS['Pebble pile'], ...PS1_ROCK_LOOK,
    rCount: 12, rSize: 0.5, rPileR: 0.9, rPlanes: 10, rChips: 1, rColor: '#92969c', rTopColor: '#d0d4d8', rTexScale: 1.3,
  },
  'PS1 Tall Cliff Outcrop': {
    ...ROCK_PRESETS['Cliff chunk'], ...PS1_ROCK_LOOK,
    rSize: 2.4, rSX: 1.35, rSY: 1.3, rSZ: 0.95, rStack: 3, rPlanes: 14, rColor: '#76726c', rTopColor: '#b4ae9e',
    rMoss: 0.55, rMossColor: '#527430', rTexScale: 1.5,
  },
  // PS1 Exotic (8)
  'PS1 Red Canyon Mesa': {
    ...ROCK_PRESETS['Layered cliff'], ...PS1_ROCK_LOOK,
    rSize: 2.1, rSX: 1.25, rSY: 1.05, rSZ: 0.85, rStack: 3, rPlanes: 15, rColor: '#b8623c', rTopColor: '#e8a870',
    rCavity: 0.7, rTexScale: 1.3,
  },
  'PS1 Desert Sandstone': {
    ...ROCK_PRESETS['Boulder'], ...PS1_ROCK_LOOK,
    rSize: 1.4, rSX: 1.25, rSY: 0.72, rSZ: 0.95, rPlanes: 13, rChips: 4, rColor: '#c8a468', rTopColor: '#f0d89e',
    rEdge: 0.55, rTexScale: 1.2,
  },
  'PS1 Rocky Mountain Spire': {
    ...ROCK_PRESETS['Spire'], ...PS1_ROCK_LOOK,
    rSize: 1.6, rSY: 2.4, rSX: 0.78, rSZ: 0.65, rPlanes: 12, rChips: 3, rColor: '#888c94', rTopColor: '#d0d6e0',
    rEdge: 0.55, rTexScale: 1.4,
  },
  'PS1 Hex Basalt Columns': {
    ...ROCK_PRESETS['Basalt columns'], ...PS1_ROCK_LOOK,
    rKind: 'columns', rSize: 1.6, rColR: 0.11, rDepth: 0.32, rColor: '#666a74', rTopColor: '#b4b8bc',
    rMoss: 0.45, rMossColor: '#7ea84c', rTexScale: 1.3,
  },
  'PS1 Snowy Basalt Columns': {
    ...ROCK_PRESETS['Basalt columns'], ...PS1_ROCK_LOOK,
    rKind: 'columns', rSize: 1.6, rSY: 1.15, rColR: 0.11, rDepth: 0.35, rColor: '#566072', rTopColor: '#b2c0d4',
    rMoss: 0.92, rMossColor: '#eef5ff', rMossHeight: 0.55, rTexScale: 1.3,
  },
  'PS1 Volcanic Obsidian': {
    ...ROCK_PRESETS['Boulder'], ...PS1_ROCK_LOOK,
    rSize: 1.45, rSX: 1.05, rSY: 1.15, rSZ: 0.9, rPlanes: 11, rChips: 5, rBevel: 0.04, rColor: '#565460',
    rTopColor: '#c0704e', rEdge: 0.85, rCavity: 0.45, rFaceVar: 0.16, rTexScale: 1.2,
  },
  'PS1 Glacial Ice Boulder': {
    ...ROCK_PRESETS['Spire'], ...PS1_ROCK_LOOK,
    rSize: 1.4, rSX: 1.05, rSY: 1.35, rSZ: 0.9, rPlanes: 11, rChips: 4, rBevel: 0.03, rColor: '#6cb8dc',
    rTopColor: '#e8f8ff', rMoss: 0.65, rMossColor: '#f2fbff', rMossHeight: 0.48, rEdge: 0.75, rTexScale: 1,
  },
  'PS1 Arcane Crystal Spire': {
    ...ROCK_PRESETS['Spire'], ...PS1_ROCK_LOOK,
    rCount: 3, rSize: 1.35, rPileR: 0.48, rPileVar: 0.65, rSY: 2.2, rSX: 0.55, rSZ: 0.5, rPlanes: 9, rChips: 2,
    rBevel: 0.03, rBevelSegLow: 0, rColor: '#b070f5', rTopColor: '#ffd8ff', rTop: 0.55, rEdge: 0.95,
    rCavity: 0.2, rFaceVar: 0.16, rTexScale: 0.8,
  },
  // Taiga understory (4 unified — style-agnostic)
  'Taiga Lichen Boulder': {
    ...ROCK_PRESETS['Granite'],
    rSize: 1.55, rPlanes: 18, rChips: 4, rBevel: 0.06, rColor: '#6d7074', rTopColor: '#aeb4aa',
    rSpeckle: 0.45, rMoss: 0.85, rMossHeight: 0.48, rMossColor: '#9eae6c', rCracks: 0.03,
  },
  'Siberian Snow Boulder': {
    ...ROCK_PRESETS['Boulder'],
    rSize: 1.5, rPlanes: 17, rChips: 3, rBevel: 0.06, rColor: '#505864', rTopColor: '#98a6b8',
    rMoss: 0.45, rMossColor: '#cad8e8', rMossHeight: 0.55, tSnow: 0.82,
  },
  'Permafrost Frost Slab': {
    ...ROCK_PRESETS['Slab'],
    rSize: 1.45, rSX: 1.65, rSY: 0.34, rSZ: 1.15, rPlanes: 14, rChips: 4, rBottom: 0.78,
    rColor: '#5c646e', rTopColor: '#b0bcc8', rCracks: 0.035, tSnow: 0.52,
  },
  'Taiga Mossy Outcrop': {
    ...ROCK_PRESETS['Cliff chunk'],
    rSize: 2.3, rSX: 1.3, rSY: 1.35, rSZ: 0.92, rStack: 3, rPlanes: 16, rBottom: 0.88,
    rColor: '#5e6264', rTopColor: '#989e92', rMoss: 0.92, rMossHeight: 0.52, rMossColor: '#3f722e',
    rCracks: 0.025,
  },
});

export const ROCK_DEFAULTS: Partial<ForgeParams> = Object.fromEntries(
  Object.entries(P0).filter(([k]) => /^r[A-Z]/.test(k))
);
export const TREE_DEFAULTS: Partial<ForgeParams> = Object.fromEntries(
  Object.entries(P0).filter(([k]) => /^t[A-Z]/.test(k))
);
export const BUSH_DEFAULTS: Partial<ForgeParams> = Object.fromEntries(
  Object.entries(P0).filter(([k]) => /^b[A-Z]/.test(k) || k === 'tLeafColor' || k === 'tLeafColor2' || k === 'tLeafSheet')
);
/** Card shape/subdivision and normals settings: reset by tree and bush presets so a preset never
 *  inherits the topology of the asset it replaces. */
export const CARD_DEFAULTS: Partial<ForgeParams> = Object.fromEntries(
  Object.entries(P0).filter(([k]) => /^c[A-Z]/.test(k) || k === 'nMode' || k === 'nAngle')
);
/** Canopy clump settings shared by low poly / stylized bushes (tree presets reset them via TREE_DEFAULTS). */
export const CANOPY_DEFAULTS: Partial<ForgeParams> = Object.fromEntries(
  Object.entries(P0).filter(([k]) => /^tBlob(Size|Var|Lump|Sub|Auto)$/.test(k) || k === 'tFacetJit' || k === 'tFoliageShade')
);
/** Plant kit settings: applying a tree or grass preset resets them. */
export const KIT_DEFAULTS: Partial<ForgeParams> = Object.fromEntries(
  Object.entries(P0).filter(([k]) => /^kit([A-Z]|$)/.test(k))
);
export const SMALL_KIT_DEFAULTS = { ...KIT_DEFAULTS, kitTriangleTarget: 4000 };
export const kitDefaults = (mode: string): Partial<ForgeParams> => mode === 'bush' || mode === 'grass' ? SMALL_KIT_DEFAULTS : KIT_DEFAULTS;

/** Presets that are dressed with a plant kit when the library has one. */
export const KIT_PRESETS = new Set([
  'tree:Apricot',
  'grass:Orchard grass',
  'grass:Fern patch',
  'grass:Reed bed',
  'grass:Lily pads',
  'grass:Mushroom group',
  'grass:Hanging vines',
]);
export const GRASS_DEFAULTS: Partial<ForgeParams> = Object.fromEntries(
  Object.entries(P0).filter(([k]) => /^g[A-Z]/.test(k) || k === 'gColor' || k === 'gColor2')
);

export const CLUMP_LAYOUTS: Record<string, string> = {
  twig: 'Twig',
  tuft: 'Tuft / spray',
  cluster: 'Cluster',
  frond: 'Frond',
  rosette: 'Rosette',
};

export const CLUMP_PRESETS: Record<string, Partial<ForgeParams> & { _grass?: Partial<ForgeParams> }> = {
  'Leafy twig': {
    clumpLayout: 'twig', clumpLeaves: 9, clumpCountVar: 0.2, clumpVars: 4, clumpLeafSize: 0.45,
    clumpSpread: 60, clumpBend: 0.25, clumpTwig: true, clumpTwigLen: 0.7, clumpSizeFall: 0.25,
    clumpHue: 6, clumpVal: 0.08, clumpTint: 0.1, clumpDepth: 0.35, clumpAO: 0,
  },
  'Grass tuft': {
    clumpLayout: 'tuft', clumpLeaves: 11, clumpCountVar: 0.25, clumpVars: 5, clumpLeafSize: 0.8,
    clumpSizeJit: 0.3, clumpSizeFall: 0.4, clumpSpread: 34, clumpLean: 1.3, clumpRotJit: 5,
    clumpDroop: 0.25, clumpFlip: 0.5, clumpBaseW: 0.12, clumpHue: 5, clumpVal: 0.12, clumpTint: 0.12,
    clumpDepth: 0.3, clumpAO: 0.5, clumpPick: 'weight',
    _grass: { gCount: 16, gRadius: 0.3, gHMin: 0.35, gHMax: 0.6, gUseAspect: true, gLean: 8, gBend: 20, gWidthScale: 1 },
  },
  'Wildflower bunch': {
    clumpLayout: 'tuft', clumpLeaves: 7, clumpCountVar: 0.3, clumpVars: 5, clumpLeafSize: 0.6,
    clumpSizeJit: 0.3, clumpSizeFall: 0.3, clumpSpread: 48, clumpLean: 1.6, clumpRotJit: 8,
    clumpDroop: 0.35, clumpBaseW: 0.2, clumpHue: 14, clumpSat: 0.2, clumpVal: 0.15, clumpTint: 0.2,
    clumpDepth: 0.25, clumpAO: 0.35, clumpPick: 'weight',
    _grass: { gCount: 14, gRadius: 0.35, gHMin: 0.3, gHMax: 0.55, gUseAspect: true, gLean: 8, gBend: 20 },
  },
  'Dense bush': {
    clumpLayout: 'cluster', clumpLeaves: 60, clumpCountVar: 0.2, clumpVars: 4, clumpLeafSize: 0.42,
    clumpSizeJit: 0.3, clumpSizeFall: 0.3, clumpRadius: 0.36, clumpBlob: 1.15, clumpOutward: 0.8,
    clumpRotJit: 18, clumpHue: 6, clumpVal: 0.12, clumpTint: 0.1, clumpDepth: 0.5, clumpAO: 0.45,
    clumpPick: 'weight',
  },
  'Fern frond': {
    clumpLayout: 'frond', clumpLeaves: 17, clumpCountVar: 0.15, clumpVars: 4, clumpLeafSize: 0.3,
    clumpSizeJit: 0.12, clumpSizeFall: 0.65, clumpSpread: 58, clumpBend: 0.4, clumpDroop: 0.3,
    clumpRotJit: 5, clumpTwig: true, clumpTwigLen: 1.2, clumpStemW: 1.1, clumpTwigColor: '#35502a',
    clumpDepth: 0.15, clumpHue: 3, clumpVal: 0.06, clumpTint: 0.1, clumpAO: 0.15, clumpPick: 'weight',
  },
  Rosette: {
    clumpLayout: 'rosette', clumpLeaves: 14, clumpCountVar: 0.1, clumpVars: 3, clumpLeafSize: 0.5,
    clumpSizeJit: 0.12, clumpSizeFall: 0.35, clumpSpread: 180, clumpRings: 2, clumpRadius: 0.3,
    clumpRotJit: 6, clumpFlip: 0.5, clumpHue: 4, clumpVal: 0.1, clumpTint: 0.1, clumpDepth: 0.3,
    clumpAO: 0.4, clumpPick: 'weight',
  },
};

export const CLUMP_KEYS = Object.keys(P0).filter((k) => /^clump[A-Z]/.test(k));

export const UIS0: UIState = {
  preset: 'Broadleaf',
  rockPreset: 'Boulder',
  bushPreset: 'Shrub',
  grassPreset: 'Meadow tuft',
  clumpPreset: 'Custom',
  geoPreset: 'Mossy Rock',
};

export const BUDGET_KEYS: [string, string][] = [
  ['trunk', 'Trunk'],
  ['branches', 'Branches'],
  ['roots', 'Roots'],
  ['leaves', 'Leaves / foliage'],
  ['core', 'Canopy core'],
  ['rock', 'Rock'],
];

export const NAMES: Record<ForgeMode, string> = {
  grass: 'Grass',
  bush: 'Bush',
  tree: 'Tree',
  rock: 'Rock',
  nodes: 'Geo Nodes',
};

export const STYLE_LABEL: Record<ForgeStyle, string> = {
  cards: 'Realistic',
  lowpoly: 'Low poly',
  stylized: 'Stylized',
};

export const MODES: [ForgeMode, string][] = [
  ['grass', 'Grass'],
  ['bush', 'Bush'],
  ['tree', 'Tree'],
  ['rock', 'Rock'],
  ['nodes', 'Nodes'],
];

export const STYLES: [ForgeStyle, string][] = [
  ['cards', 'Realistic'],
  ['lowpoly', 'Low poly'],
  ['stylized', 'Stylized'],
];

export const VIEWS: [ViewMode, string][] = [
  ['shaded', 'Shaded'],
  ['wireframe', 'Wireframe'],
  ['overdraw', 'Overdraw'],
  ['uv', 'UV checker'],
];

export const VIEW_MODES: ViewMode[] = ['shaded', 'wireframe', 'overdraw', 'uv'];

export const SHEETS: Record<string, ForgeParams['tLeafSheet']> = {
  'Broad leaves': 'broad',
  'Small leaves': 'small',
  Needles: 'needles',
  'Palm fronds': 'frond',
  'Bamboo leaves': 'bamboo',
  'Fan palm leaves': 'fan',
};

export const ENVS: Record<EnvName, { bg: string; fog: [number, number]; ground: string; grid: [string, string]; hemi: [string, string, number] }> = {
  studio: { bg: '#191C20', fog: [34, 90], ground: '#20242A', grid: ['#303640', '#272b32'], hemi: ['#e6ecf3', '#3a4048', 1.25] },
  sky: { bg: '#9fb6c9', fog: [30, 80], ground: '#5d6b49', grid: ['#3d4a33', '#4d5a40'], hemi: ['#dfefff', '#4a5a3a', 1.3] },
};

export const SC_MAX_LAYER = 60000;
export const SC_TERRAIN0: ScatterTerrain = { size: 100, height: 3.2, rough: 0.45, seed: 7, color: '#5a7a36', color2: '#a39a52', variation: 0.55 };
export const SC_SCENE0: ScatterSceneCfg = { env: 'sky', fog: 220, lodBias: 1, shadows: true, windOn: true, wind: 0.35, cam: 'orbit' };
export const SC_LAYER0: ScatterLayerCfg = {
  on: true, density: 20, smin: 0.85, smax: 1.2, rot: true, align: 0.2, sink: 0.02, spacing: 0,
  clump: 0.4, clumpSize: 12, slope: 35, hmin: -50, hmax: 50, tint: 0.12, shadow: true, seed: 1,
};
export const SC_ENV: Record<EnvName, { hor: string; zen: string }> = {
  studio: { hor: '#191C20', zen: '#191C20' },
  sky: { hor: '#c9d9e4', zen: '#6e9dcc' },
};
export const SC_DENSITY: Record<ForgeMode, [number, number, number]> = {
  grass: [0, 800, 5],
  bush: [0, 40, 0.5],
  tree: [0, 12, 0.1],
  rock: [0, 30, 0.25],
  nodes: [0, 30, 0.25],
};

export type PresetPack = 'classic' | 'taiga' | 'winter' | 'ps1';

export interface PresetMeta {
  name: string;
  displayName: string;
  pack: PresetPack;
  category: string;
  swatches: [string, string];
  renderStyle?: ForgeStyle;
  tags: string;
}

export const PRESET_CATEGORY_ORDER: Record<ForgeMode, string[]> = {
  tree: [
    'PS1 Winter',
    'PS1 Woodland',
    'PS1 Autumn & Fantasy',
    'PS1 Tropical & Desert',
    'PS1 Swamp & Deadwood',
    'Taiga Summer & Autumn',
    'Siberian Winter & Subarctic',
    'Winter',
    'Classic',
  ],
  bush: ['PS1 Cutout', 'PS1 Low-Poly', 'Taiga', 'Classic'],
  grass: ['PS1 Cutout', 'PS1 Low-Poly', 'Taiga', 'Classic'],
  rock: ['PS1 Natural', 'PS1 Exotic', 'Taiga', 'Classic'],
  nodes: ['Templates'],
};

const TREE_TAIGA_CATEGORY: Record<string, string> = {
  'Siberian Larch (Summer)': 'Taiga Summer & Autumn',
  'Siberian Larch (Golden)': 'Taiga Summer & Autumn',
  'Scots Pine (Taiga)': 'Taiga Summer & Autumn',
  'Siberian Cedar Pine': 'Taiga Summer & Autumn',
  'Siberian Fir': 'Taiga Summer & Autumn',
  'Siberian Candle Spruce': 'Taiga Summer & Autumn',
  'Russian Silver Birch': 'Taiga Summer & Autumn',
  'Siberian Autumn Aspen': 'Taiga Summer & Autumn',
  'Siberian Snow Candle': 'Siberian Winter & Subarctic',
  'Heavy-Snow Siberian Fir': 'Siberian Winter & Subarctic',
  'Bare Winter Larch': 'Siberian Winter & Subarctic',
  'Snow Scots Pine': 'Siberian Winter & Subarctic',
  'Siberian Rowan (Berries)': 'Siberian Winter & Subarctic',
  'Drunken Permafrost Larch': 'Siberian Winter & Subarctic',
  'Dwarf Siberian Pine': 'Siberian Winter & Subarctic',
  'Frost-Split Taiga Snag': 'Siberian Winter & Subarctic',
};

const TAIGA_BUSHES = new Set([
  'Taiga Lingonberry Shrub',
  'Taiga Bilberry Bush',
  'Siberian Snow Shrub',
  'Taiga Bog Rosemary',
]);

const TAIGA_GRASSES = new Set([
  'Taiga Reindeer Moss',
  'Permafrost Tussock',
  'Taiga Boreal Sedge',
  'Siberian Frost Grass',
]);

const TAIGA_ROCKS = new Set([
  'Taiga Lichen Boulder',
  'Siberian Snow Boulder',
  'Permafrost Frost Slab',
  'Taiga Mossy Outcrop',
]);

const TREE_PS1_CATEGORY: Record<string, string> = {
  'PS1 Snow Spruce': 'PS1 Winter',
  'PS1 Tall Snow Spire': 'PS1 Winter',
  'PS1 Windswept Snow Pine': 'PS1 Winter',
  'PS1 Twin Snow Pine': 'PS1 Winter',
  'PS1 Squat Snow Cedar': 'PS1 Winter',
  'PS1 Snow Redwood': 'PS1 Winter',
  'PS1 Curved Snow Bonsai': 'PS1 Winter',
  'PS1 Frosted Pine Snag': 'PS1 Winter',
  'PS1 Oak': 'PS1 Woodland',
  'PS1 Pine': 'PS1 Woodland',
  'PS1 Birch': 'PS1 Woodland',
  'PS1 Weeping Willow': 'PS1 Woodland',
  'PS1 Stone Pine': 'PS1 Woodland',
  'PS1 Tall Cypress': 'PS1 Woodland',
  'PS1 Ancient Beech': 'PS1 Woodland',
  'PS1 Emerald Cedar': 'PS1 Woodland',
  'PS1 Autumn Maple': 'PS1 Autumn & Fantasy',
  'PS1 Golden Birch Clump': 'PS1 Autumn & Fantasy',
  'PS1 Cherry Blossom': 'PS1 Autumn & Fantasy',
  'PS1 Weeping Sakura': 'PS1 Autumn & Fantasy',
  'PS1 Golden Larch': 'PS1 Autumn & Fantasy',
  'PS1 Frostblue Pine': 'PS1 Autumn & Fantasy',
  'PS1 Arcane Violet Oak': 'PS1 Autumn & Fantasy',
  'PS1 Bloodwood Tree': 'PS1 Autumn & Fantasy',
  'PS1 Palm': 'PS1 Tropical & Desert',
  'PS1 Twin Beach Palms': 'PS1 Tropical & Desert',
  'PS1 Fan Palm': 'PS1 Tropical & Desert',
  'PS1 Oasis Fan Palms': 'PS1 Tropical & Desert',
  'PS1 Savanna Acacia': 'PS1 Tropical & Desert',
  'PS1 Giant Baobab': 'PS1 Tropical & Desert',
  'PS1 Bamboo Grove': 'PS1 Tropical & Desert',
  'PS1 Jungle Banyan': 'PS1 Tropical & Desert',
  'PS1 Swamp Cypress': 'PS1 Swamp & Deadwood',
  'PS1 Bare Winter Birch': 'PS1 Swamp & Deadwood',
  'PS1 Gnarled Snow Dead': 'PS1 Swamp & Deadwood',
  'PS1 Splintered Snow Snag': 'PS1 Swamp & Deadwood',
  'PS1 Dead Haunted': 'PS1 Swamp & Deadwood',
  'PS1 Charred Wildfire Snag': 'PS1 Swamp & Deadwood',
  'PS1 Desert Bleached Dead': 'PS1 Swamp & Deadwood',
  'PS1 Ancient Mossy Stump': 'PS1 Swamp & Deadwood',
};

const WINTER_TREES = new Set([
  'Winter spruce',
  'Winter spire',
  'Windswept pine',
  'Twin winter pine',
  'Squat winter cedar',
  'Winter birch',
  'Gnarled winter tree',
  'Winter snag',
  'Winter redwood',
]);

const ROCK_PS1_NATURAL = new Set([
  'PS1 Classic Boulder',
  'PS1 Mossy Forest Boulder',
  'PS1 Snow-Capped Alpine',
  'PS1 Smooth River Stone',
  'PS1 Flat Stepping Slab',
  'PS1 Rock Cluster',
  'PS1 River Pebble Pile',
  'PS1 Tall Cliff Outcrop',
]);

const CARD_SWATCH_OVERRIDES: Record<string, [string, string]> = {
  'PS1 Woodland Shrub': ['#2d6b26', '#7ec248'],
  'PS1 Boxwood Hedge': ['#2b5e22', '#70ae42'],
  'PS1 Forest Fern Mound': ['#337828', '#a0df54'],
  'PS1 Spreading Juniper': ['#265c42', '#70b892'],
  'PS1 Tangled Bramble': ['#425e28', '#98b454'],
  'PS1 Tropical Fan Bush': ['#2f7a26', '#9ae44e'],
  'PS1 Bamboo Shoot Clump': ['#4c7a24', '#c2eb5c'],
  'PS1 Dry Desert Scrub': ['#8a7428', '#e6c85e'],
  'PS1 Frosted Pine Bush': ['#2e5b4f', '#cce8ff'],
  'PS1 Swamp Mossy Bush': ['#2d5e30', '#86bf6c'],
  'PS1 Meadow Grass Tuft': ['#2f6f26', '#92d848'],
  'PS1 Tall Marsh Reeds': ['#42742c', '#d0e86c'],
  'PS1 Short Lawn Patch': ['#387a24', '#a8e858'],
  'PS1 Dry Savanna Grass': ['#96782a', '#f2cf66'],
  'PS1 Swamp Sedge': ['#2d6636', '#7ab872'],
  'PS1 Frosted Winter Grass': ['#4a6b70', '#dceeff'],
  'PS1 Billboard Tuft': ['#367028', '#a2d84a'],
  'PS1 Wildflower Clump': ['#5c822c', '#f8d85a'],
};

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full, 16);
  if (!Number.isFinite(n)) return [120, 128, 120];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

function tintHex(base: string, tint: string): string {
  const [br, bg, bb] = hexToRgb(base);
  const [tr, tg, tb] = hexToRgb(tint);
  return rgbToHex((br * tr) / 255, (bg * tg) / 255, (bb * tb) / 255);
}

const META_CACHE = new Map<string, PresetMeta>();

export function getPresetMeta(mode: ForgeMode, name: string): PresetMeta {
  const key = `${mode}:${name}`;
  const hit = META_CACHE.get(key);
  if (hit) return hit;

  let pack: PresetPack = 'classic';
  let category = 'Classic';
  let displayName = name;
  let swatches: [string, string] = ['#5e8a38', '#a8d45c'];
  let renderStyle: ForgeStyle | undefined;
  let extraTags = '';

  if (mode === 'tree') {
    const pr = PRESETS[name] || {};
    renderStyle = pr.style;
    if (name.startsWith('PS1 ')) {
      pack = 'ps1';
      displayName = name.slice(4);
      category = TREE_PS1_CATEGORY[name] || 'PS1 Woodland';
      extraTags = `${pr.tLeafSheet || ''} ${pr.tCanopy || ''} ${pr.tBarkStyle || ''} ${pr.tSeason || ''} ${pr.tSnow ? 'snow winter' : ''}`;
    } else if (name in TREE_TAIGA_CATEGORY) {
      pack = 'taiga';
      category = TREE_TAIGA_CATEGORY[name];
      extraTags = `taiga siberia siberian boreal subarctic russia ${pr.tLeafSheet || ''} ${pr.tCanopy || ''} ${pr.tBarkStyle || ''} ${pr.tSeason || ''} ${pr.tSnow ? 'snow winter frost' : ''} ${(pr.tFruit ?? 0) > 0 ? 'berry berries rowan fruit' : ''} realistic lowpoly stylized ps1`;
    } else if (WINTER_TREES.has(name)) {
      pack = 'winter';
      category = 'Winter';
      extraTags = `snow frost ${pr.tBarkStyle || ''}`;
    } else {
      extraTags = `${pr.tLeafSheet || ''} ${pr.tBarkStyle || ''} ${pr.tSeason || ''} ${pr.tKind || ''}`;
    }
    const bare = pr.tLeaves === 0 || (pr.tWinterKeep === 0 && pr.tSeason === 'winter');
    if (bare) {
      const bark =
        pr.tBarkStyle === 'birch'
          ? '#d9d4c8'
          : pr.tBarkTint && pr.tBarkTint !== '#ffffff'
            ? pr.tBarkTint
            : pr.tTrunkColor || '#5e4c3c';
      swatches = [bark, (pr.tSnow ?? 0) > 0.2 ? '#edf4ff' : '#8a7c70'];
    } else if ((pr.tSnow ?? 0) > 0.35) {
      swatches = [pr.tLeafColor || '#254a31', '#edf4ff'];
    } else {
      swatches = [pr.tLeafColor || '#3f7d2e', pr.tLeafColor2 || '#a6cf5c'];
    }
  } else if (mode === 'bush') {
    const pr = BUSH_PRESETS[name] || {};
    renderStyle = pr.style;
    if (name.startsWith('PS1 ')) {
      pack = 'ps1';
      displayName = name.slice(4);
      category = pr.style === 'lowpoly' ? 'PS1 Low-Poly' : 'PS1 Cutout';
      extraTags = `${pr.tLeafSheet || ''} ${pr.style === 'lowpoly' ? 'lowpoly faceted' : 'cards cutout alpha'}`;
    } else if (TAIGA_BUSHES.has(name)) {
      pack = 'taiga';
      category = 'Taiga';
      extraTags = `taiga siberia siberian boreal subarctic russia ${pr.tLeafSheet || ''} ${(pr.tFruit ?? 0) > 0 ? 'berry berries fruit' : ''} ${(pr.tSnow ?? 0) > 0 ? 'snow winter frost' : ''} realistic lowpoly stylized ps1`;
    } else {
      extraTags = `${pr.tLeafSheet || ''}`;
    }
    if (CARD_SWATCH_OVERRIDES[name]) {
      swatches = CARD_SWATCH_OVERRIDES[name];
    } else if ((pr.tFruit ?? 0) > 0.35 && pr.tFruitColor) {
      swatches = [pr.tLeafColor || '#245834', pr.tFruitColor];
    } else if ((pr.tSnow ?? 0) > 0.35) {
      swatches = [pr.tLeafColor || '#1f4d36', '#edf4ff'];
    } else if (pr.style === 'cards' && pr.tint && pr.tint !== '#ffffff') {
      swatches = [tintHex('#3a7a30', pr.tint), tintHex('#8ad04c', pr.tint)];
    } else {
      swatches = [pr.tLeafColor || '#3f7d2e', pr.tLeafColor2 || '#a6cf5c'];
    }
  } else if (mode === 'grass') {
    const pr = GRASS_PRESETS[name] || {};
    renderStyle = pr.style;
    if (name.startsWith('PS1 ')) {
      pack = 'ps1';
      displayName = name.slice(4);
      category = pr.style === 'lowpoly' ? 'PS1 Low-Poly' : 'PS1 Cutout';
      extraTags = `${pr.clumpOn ? 'clump billboard sprite' : ''} ${pr.style === 'lowpoly' ? 'lowpoly faceted' : 'cards cutout alpha'}`;
    } else if (TAIGA_GRASSES.has(name)) {
      pack = 'taiga';
      category = 'Taiga';
      extraTags = `taiga siberia siberian boreal subarctic russia permafrost lichen moss tundra sedge frost realistic lowpoly stylized ps1`;
    }
    if (CARD_SWATCH_OVERRIDES[name]) {
      swatches = CARD_SWATCH_OVERRIDES[name];
    } else if (pr.style === 'cards' && pr.tint && pr.tint !== '#ffffff') {
      swatches = [tintHex('#2f6b24', pr.tint), tintHex('#8cc848', pr.tint)];
    } else {
      swatches = [pr.gColor || '#37702a', pr.gColor2 || '#b5d65e'];
    }
  } else if (mode === 'rock') {
    const pr = ROCK_PRESETS[name] || {};
    renderStyle = pr.style;
    if (name.startsWith('PS1 ')) {
      pack = 'ps1';
      displayName = name.slice(4);
      category = ROCK_PS1_NATURAL.has(name) ? 'PS1 Natural' : 'PS1 Exotic';
      extraTags = `${pr.rKind || 'faceted'} ${(pr.rMoss ?? 0) >= 0.4 ? 'moss snow cap' : ''} stone boulder`;
    } else if (TAIGA_ROCKS.has(name)) {
      pack = 'taiga';
      category = 'Taiga';
      extraTags = `taiga siberia siberian boreal subarctic russia permafrost lichen granite moss ${(pr.tSnow ?? 0) > 0 ? 'snow frost winter' : ''} stone boulder realistic lowpoly stylized ps1`;
    } else {
      extraTags = `${pr.rKind || 'faceted'} stone`;
    }
    if ((pr.tSnow ?? 0) > 0.35) {
      swatches = [pr.rColor || '#5c646e', '#edf4ff'];
    } else if ((pr.rMoss ?? 0) >= 0.4) {
      swatches = [pr.rColor || '#807e78', pr.rMossColor || '#5f7d33'];
    } else {
      swatches = [pr.rColor || '#8f8a82', pr.rTopColor || '#d6c9a0'];
    }
  } else {
    category = 'Templates';
    swatches = ['#4d6b56', '#b6f36b'];
    extraTags = 'geometry nodes template';
  }

  const meta: PresetMeta = {
    name,
    displayName,
    pack,
    category,
    swatches,
    renderStyle,
    tags: `${name} ${displayName} ${pack} ${category} ${renderStyle || ''} ${extraTags}`.toLowerCase(),
  };
  META_CACHE.set(key, meta);
  return meta;
}
