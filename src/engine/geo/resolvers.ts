import type { GeoMaterialSpec, GeoSet } from './types';

export interface GeoTreeBuildOpts {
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
}

export interface GeoTreeResult {
  full: GeoSet;
  bark: GeoSet;
  leaves: GeoSet;
  skeleton: GeoSet;
  branches: any[];
}

export interface GeoRockBuildOpts {
  preset?: string;
  style?: 'cards' | 'lowpoly' | 'stylized';
  seed?: number;
  lod?: number;
  size?: number;
  moss?: number;
  color?: string;
}

export interface GeoGrassBuildOpts {
  preset?: string;
  style?: 'cards' | 'lowpoly' | 'stylized';
  seed?: number;
  lod?: number;
  count?: number;
  height?: number;
  color?: string;
}

export interface GeoBushBuildOpts {
  preset?: string;
  style?: 'cards' | 'lowpoly' | 'stylized';
  seed?: number;
  lod?: number;
  size?: number;
  density?: number;
  color?: string;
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
  buildRock: (opts: GeoRockBuildOpts) => GeoSet;
  buildGrass: (opts: GeoGrassBuildOpts) => GeoSet;
  buildBush: (opts: GeoBushBuildOpts) => GeoSet;
  buildLibraryAsset: (assetId: string, lod: number, visitedIds: Set<string>) => GeoSet | null;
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
