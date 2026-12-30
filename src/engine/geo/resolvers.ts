import type { GeoMaterialSpec, GeoSet, GeoSkeletonValue } from './types';
import type { ForgeParams } from '../types';

/**
 * Settings of the classic asset a node was converted from. They sit between the preset and the node's
 * own params, and stop applying once the node's preset is changed.
 */
export interface GeoClassicBase {
  preset: string;
  params: Record<string, any>;
  /** The node's size / height input at conversion time: later changes scale the classic proportions */
  ref?: number;
}

export interface GeoTreeBuildOpts {
  /** Kit settings set on the node (see kitNodes.ts) */
  kitParams?: Partial<ForgeParams>;
  preset?: string;
  style?: 'cards' | 'lowpoly' | 'stylized';
  seed?: number;
  lod?: number;
  trunkLen?: number;
  trunkRad?: number;
  levels?: number;
  leafSize?: number;
  leafColor?: string;
  age?: number;
  gnarl?: number;
  trunkGnarl?: number;
  angle?: number;
  upPull?: number;
  taper?: number;
  flare?: number;
  branchCount?: number;
  lenRatio?: number;
  droop?: number;
  trunks?: number;
  roots?: number;
  shape?: 'spherical' | 'conical' | 'flame' | 'inverse' | 'uniform' | 'custom';
  phyllo?: 'spiral' | 'alternate' | 'opposite' | 'whorled';
  sketch?: number[][];
  sketchDepth?: number;
  classic?: GeoClassicBase;
}

export interface GeoTreeResult {
  full: GeoSet;
  bark: GeoSet;
  leaves: GeoSet;
  skeleton: GeoSet;
  branches: any[];
}

export interface GeoTreeBarkOpts {
  lod?: number;
  barkStyle?: string;
  barkTint?: string;
  material?: GeoMaterialSpec;
  radial?: number;
  segs?: number;
  barkU?: number;
  barkV?: number;
  flutes?: number;
  fluteDepth?: number;
  buttress?: number;
  twist?: number;
}

export interface GeoTreeCanopyOpts {
  lod?: number;
  style?: 'cards' | 'lowpoly' | 'stylized';
  leafSize?: number;
  leafColor?: string;
  leafColor2?: string;
  material?: GeoMaterialSpec;
  canopy?: 'auto' | 'blobs' | 'leafy' | 'hull' | 'cones' | 'skirts' | 'pads';
  blobs?: number;
  blobSize?: number;
  blobLump?: number;
  leafDensity?: number;
  leafCount?: number;
  leafVar?: number;
  leafAngle?: number;
  snow?: number;
  fruit?: number;
  fruitKind?: 'fruit' | 'blossom';
  fruitColor?: string;
  season?: 'summer' | 'autumn' | 'winter';
}

export interface GeoRockBuildOpts {
  /** Kit settings set on the node (see kitNodes.ts) */
  kitParams?: Partial<ForgeParams>;
  preset?: string;
  style?: 'cards' | 'lowpoly' | 'stylized';
  seed?: number;
  lod?: number;
  size?: number;
  moss?: number;
  color?: string;
}

export interface GeoRockShapeOpts {
  /** Kit settings set on the node (see kitNodes.ts) */
  kitParams?: Partial<ForgeParams>;
  preset?: string;
  style?: 'cards' | 'lowpoly' | 'stylized';
  seed?: number;
  lod?: number;
  size?: number;
  color?: string;
  kind?: ForgeParams['rKind'];
  /** Moss amount of the river forms, which lay their own patches */
  riverMoss?: number;
  scaleX?: number;
  scaleY?: number;
  scaleZ?: number;
  planes?: number;
  depth?: number;
  chips?: number;
  bevel?: number;
  cracks?: number;
  strata?: number;
  warp?: number;
  count?: number;
  pileR?: number;
  classic?: GeoClassicBase;
}

export interface GeoRockSurfaceOpts {
  moss?: number;
  mossColor?: string;
  mossHeight?: number;
  snow?: number;
  material?: GeoMaterialSpec;
  topColor?: string;
  topAmt?: number;
  edgeWear?: number;
  roughness?: number;
}

export interface GeoGrassBuildOpts {
  report?: (message: string) => void;
  /** Kit settings set on the node (see kitNodes.ts) */
  kitParams?: Partial<ForgeParams>;
  preset?: string;
  style?: 'cards' | 'lowpoly' | 'stylized';
  seed?: number;
  lod?: number;
  count?: number;
  height?: number;
  color?: string;
  color2?: string;
  material?: GeoMaterialSpec;
  radius?: number;
  width?: number;
  lean?: number;
  bend?: number;
  classic?: GeoClassicBase;
  season?: ForgeParams['tSeason'];
}

export interface GeoBushBuildOpts {
  report?: (message: string) => void;
  /** Kit settings set on the node (see kitNodes.ts) */
  kitParams?: Partial<ForgeParams>;
  season?: ForgeParams['tSeason'];
  /** Factor on the preset's size */
  scale?: number;
  preset?: string;
  style?: 'cards' | 'lowpoly' | 'stylized';
  seed?: number;
  lod?: number;
  size?: number;
  density?: number;
  color?: string;
  color2?: string;
  material?: GeoMaterialSpec;
  blobs?: number;
  leafSize?: number;
  shell?: number;
  snow?: number;
  fruit?: number;
  classic?: GeoClassicBase;
}

export interface GeoResolvedTexture {
  material: GeoMaterialSpec;
  width: number;
  height: number;
  albedo: Uint8ClampedArray;
  heightData: Uint8ClampedArray;
  stamp: number;
}

export interface GeoResolvers {
  buildTree: (opts: GeoTreeBuildOpts) => GeoTreeResult;
  buildTreeSkeleton: (opts: GeoTreeBuildOpts) => { skeleton: GeoSkeletonValue; curves: GeoSet };
  buildTreeBark: (skeleton: GeoSkeletonValue, opts: GeoTreeBarkOpts) => GeoSet;
  buildTreeCanopy: (skeleton: GeoSkeletonValue, opts: GeoTreeCanopyOpts) => GeoSet;
  buildRock: (opts: GeoRockBuildOpts) => GeoSet;
  buildRockShape: (opts: GeoRockShapeOpts) => GeoSet;
  buildRockSurface: (geo: GeoSet, opts: GeoRockSurfaceOpts) => GeoSet;
  buildClimber: (opts: import('./climber').ClimberOptions) => GeoSet;
  buildGrass: (opts: GeoGrassBuildOpts) => GeoSet;
  buildBush: (opts: GeoBushBuildOpts) => GeoSet;
  buildLibraryAsset: (
    assetId: string,
    lod: number,
    visitedIds: Set<string>,
    overrides?: { seed?: number; inputs?: Record<string, any> }
  ) => GeoSet | null;
  resolveTexture: (textureId: string) => GeoResolvedTexture | null;
  getAssetStamp: (assetId: string) => string;
  getTextureStamp: (textureId: string) => string;
}

let activeResolvers: GeoResolvers | null = null;

export function setGeoResolvers(r: GeoResolvers): void {
  activeResolvers = r;
}

export function getGeoResolvers(): GeoResolvers | null {
  return activeResolvers;
}
