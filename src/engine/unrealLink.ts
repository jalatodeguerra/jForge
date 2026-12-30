import * as THREE from 'three';
import type { ForgeParams } from './types';
import type { GeoSet } from './geo/types';
import { treeCapsules, trunkCapsule, type Capsule } from './colliders';

export type UnrealOptions = {
  wind: boolean;
  collision: 'auto' | 'none' | 'disabled' | 'trunk' | 'capsule' | 'box' | 'convex';
  foliage: boolean;
  nanite: boolean;
  shadows: 'auto' | 'on' | 'off';
  variants: number;
  screen: number[];
};
export const unrealDefaults: UnrealOptions = {
  wind: true, collision: 'auto', foliage: false, nanite: false, shadows: 'auto', variants: 1, screen: [],
};
export type UnrealKind = 'tree' | 'bush' | 'grass' | 'rock' | 'other';
export type UnrealSetup = {
  kind: UnrealKind;
  seed: number;
  wind: boolean;
  nanite: boolean;
  shadows: boolean;
  foliage: boolean;
  collision: Exclude<UnrealOptions['collision'],'auto' | 'trunk'>;
  /** Older v3 receivers still import the single shape as an ordinary capsule. */
  trunkOnly?: boolean;
  capsules?: Capsule[];
  scene?: string;
  transforms?: number[][];
};

export function unrealOptions(over?: Partial<UnrealOptions>): UnrealOptions {
  const o = { ...unrealDefaults, ...over };
  if (!Number.isInteger(o.variants) || o.variants < 1 || o.variants > 6) throw new Error('Choose 1 to 6 seed variants.');
  if (!['auto','none','disabled','trunk','capsule','box','convex'].includes(o.collision) || !['auto','on','off'].includes(o.shadows))
    throw new Error('Unknown Unreal collision or shadow option.');
  if (!Array.isArray(o.screen) || o.screen.some((n,i) => !(Number.isFinite(n) && n > 0 && n < (i ? o.screen[i-1] : 1))))
    throw new Error('LOD screen sizes must decrease from 1 to 0.');
  return o;
}

export function unrealKind(p: ForgeParams): UnrealKind {
  if (p.mode !== 'nodes') return p.mode;
  const nodes = p.geoGraph?.nodes.map(n=>n.data.nodeType) ?? [];
  if (nodes.some(n => ['tree_skeleton','branch_sketch','tree_canopy','jforge_tree'].includes(n))) return 'tree';
  if (nodes.some(n => ['jforge_bush','shrub_frame'].includes(n))) return 'bush';
  if (nodes.some(n => ['jforge_grass','kit_climber','grass_clump','grass_blade'].includes(n))) return 'grass';
  if (nodes.some(n => ['rock_shape','jforge_rock'].includes(n))) return 'rock';
  return 'other';
}

export function unrealSetup(o: UnrealOptions, kind: UnrealKind, seed: number): UnrealSetup {
  const plant = kind === 'tree' || kind === 'grass' || kind === 'bush';
  const auto = kind === 'tree' ? 'capsule' : kind === 'rock' ? 'convex' : 'none';
  return {
    kind, seed, wind: plant && o.wind, nanite: o.nanite, foliage: o.foliage,
    collision: o.collision === 'auto' || o.collision === 'trunk' ? auto : o.collision,
    ...(o.collision === 'trunk' && kind === 'tree' && { trunkOnly: true }),
    shadows: o.shadows === 'auto' ? kind !== 'grass' : o.shadows === 'on',
  };
}

/** Use the same LOD0 skeleton for individual sends and instanced scene prototypes. */
export function fitUnrealCollision(setup: UnrealSetup, branches?: GeoSet['skeleton']) {
  if (!branches?.length || (setup.collision !== 'capsule' && setup.collision !== 'box')) return;
  if (setup.trunkOnly) {
    const cap = trunkCapsule(branches);
    if (cap) setup.capsules = [cap];
  } else if (branches[0].rad) {
    setup.capsules = treeCapsules(branches, 'trunk');
  }
}

/** Column-major glTF transform to Unreal centimetres, Z up, left handed. */
export function unrealTransform(m: THREE.Matrix4) {
  const p = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Quaternion();
  m.decompose(p,q,s);
  return [100*p.x,100*p.z,100*p.y,-q.x,-q.z,-q.y,q.w,s.x,s.z,s.y];
}

/** Reuse each prototype across all of its placements, including nested groups. */
export function unrealLayers(geo: GeoSet) {
  const layers = new Map<GeoSet,number[][]>();
  function collect(g: GeoSet, parent: THREE.Matrix4, depth: number) {
    if (depth>8) return;
    if (g.meshes.length) {
      if (!layers.has(g)) layers.set(g,[]);
      layers.get(g)!.push(unrealTransform(parent));
    }
    for (const it of g.instances) {
      const t = new THREE.Vector3().fromArray(it.position);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...it.rotation));
      const s = new THREE.Vector3().fromArray(it.scale);
      collect(it.geo,new THREE.Matrix4().compose(t,q,s).premultiply(parent),depth+1);
    }
  }
  collect(geo,new THREE.Matrix4(),0);
  return layers;
}
