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
  gCount: 45,
  gRadius: 0.22,
  gHMin: 0.35,
  gHMax: 0.75,
  gWidth: 0.05,
  gUseAspect: false,
  gWidthScale: 1,
  gLean: 18,
  gBend: 35,
  gSegs: 4,
  gNormalUp: 0.75,
  gBaseAO: 0.45,
  // bush
  bDensity: 1.3,
  bFold: 0.2,
  bCross: false,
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
  tTrunkSpread: 0,
  tTwigDroop: 0,
  tLeafHang: 0,
  tLeafWidth: 1,
  tFronds: 14,
  tFrondLen: 2.5,
  tFrondDroop: 80,
  tFrondRise: 35,
  tFrondSegs: 6,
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
  tRoots: 0,
  tRootLen: 4,
  tRootThick: 0.45,
  tRootSpread: 0.5,
  cShape: 'quad',
  cShapeN: 12,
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
  nMode: 'default',
  nAngle: 40,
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
  texMax: 2048,
  texPOT: true,
  texLodScale: true,
  texOpaqueFmt: 'jpeg',
  texJpegQ: 0.85,
  texAlphaBinary: false,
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
  clumpPick: 'weight',
  clumpMix: 0,
  clumpTwig: true,
  clumpTwigColor: '#4a3520',
  clumpTwigLen: 0.7,
  clumpStemW: 1,
  clumpRes: 512,
  clumpPad: 8,
  clumpLodBest: true,
};

export const PRESETS: Record<string, Partial<ForgeParams>> = {
  Broadleaf: {},
  Oak: {
    tButtress: 5, tButtressH: 0.16, tButtressAmt: 0.5, tRoots: 5, tRootLen: 3.6, tRootThick: 0.6, tRootSpread: 0.6,
    tBlobSize: 1.15, tBlobs: 12, tTrunkLen: 2.4, tTrunkRad: 0.32, tFlare: 0.8, tLevels: 3, tC1: 6, tC2: 5, tC3: 3,
    tAngle: 62, tAngleVar: 15, tLenRatio: 0.78, tRadRatio: 0.6, tChildStart: 0.45, tGnarl: 0.22, tUpPull: 0.0,
    tTwigDroop: 0.03, tLeaves: 7, tLeafSize: 0.6, tBarkStyle: 'dark', tBarkU: 3,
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
};

export const BUSH_PRESETS: Record<string, Partial<ForgeParams>> = {
  Shrub: {},
  'Boxwood hedge': {
    bRxz: 0.55, bRy: 0.65, bLift: 0.48, bCount: 220, bSize: 0.28, bSizeVar: 0.15, bShell: 0.85, bOutward: 0.4,
    tLeafColor: '#2f6324', tLeafColor2: '#699e42', tLeafSheet: 'small',
  },
  'Fern mound': {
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

export const GRASS_PRESETS: Record<string, Partial<ForgeParams>> = {
  'Meadow tuft': {},
  'Tall reeds': {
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
};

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
};

export const BUDGET_KEYS: [string, string][] = [
  ['trunk', 'Trunk'],
  ['branches', 'Branches'],
  ['roots', 'Roots'],
  ['leaves', 'Leaves / foliage'],
  ['rock', 'Rock'],
];

export const NAMES: Record<ForgeMode, string> = {
  grass: 'Grass',
  bush: 'Bush',
  tree: 'Tree',
  rock: 'Rock',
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
};
