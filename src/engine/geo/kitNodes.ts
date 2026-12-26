import { GRASS_PRESETS, KIT_DEFAULTS, KIT_PRESETS, P0, PRESETS, ROCK_PRESETS } from '../presets';
import { isRiverForm } from '../riverRock';
import type { ForgeParams } from '../types';

/*
 * How graph nodes carry a kit. The `kit` node param is a library kit id ('' = none); the other kit
 * settings (clump size, fruit, moss...) are node params of the same name as in ForgeParams. A node
 * without them keeps what its preset (and, for a converted asset, `classic`) says.
 */

export type KitNodeKind = 'tree' | 'grass' | 'rock';

const KIT_NODE_KINDS: Record<string, KitNodeKind> = {
  tree_skeleton: 'tree',
  jforge_tree: 'tree',
  jforge_grass: 'grass',
  rock_shape: 'rock',
  jforge_rock: 'rock',
};

/** The piece role a kit needs to dress each kind of node. */
export const KIT_NODE_ROLE = { tree: 'clump', grass: 'grass', rock: 'rock' } as const;

const KIT_KEYS = Object.keys(KIT_DEFAULTS);
const PRESETS_OF: Record<KitNodeKind, Record<string, Partial<ForgeParams>>> = { tree: PRESETS, grass: GRASS_PRESETS, rock: ROCK_PRESETS };

interface KitNodeData {
  nodeType: string;
  params: Record<string, any>;
}

/** The kit settings set on a node itself. */
export function kitParamsOf(params: Record<string, any>): Partial<ForgeParams> {
  const out: Record<string, any> = {};
  for (const k of KIT_KEYS) if (params[k] !== undefined) out[k] = params[k];
  return out;
}

/** The value a forge setting has for this node: its own, else the converted asset's, else the preset's. */
export function nodeSetting<K extends keyof ForgeParams>(data: KitNodeData, key: K): ForgeParams[K] {
  const p = data.params || {};
  const kind = KIT_NODE_KINDS[data.nodeType];
  const classic: Partial<ForgeParams> = p.classic && p.classic.preset === (p.preset || '') && data.nodeType !== 'jforge_tree' && data.nodeType !== 'jforge_rock' ? p.classic.params : {};
  const preset: Partial<ForgeParams> = (kind && PRESETS_OF[kind][p.preset]) || {};
  return ((p as Partial<ForgeParams>)[key] ?? classic[key] ?? preset[key] ?? P0[key]) as ForgeParams[K];
}

/** What a kit can dress this node as, or null when a kit does nothing for it. */
export function kitNodeKind(data: KitNodeData): KitNodeKind | null {
  const kind = KIT_NODE_KINDS[data.nodeType] ?? null;
  if (kind === 'tree' && nodeSetting(data, 'tKind') === 'palm') return null;
  // A rock shape's own Kind param wins over its preset
  if (kind === 'rock' && !isRiverForm(data.params?.kind || nodeSetting(data, 'rKind'))) return null;
  return kind;
}

const isKitPreset = (kind: KitNodeKind, preset: string) =>
  kind === 'rock' ? isRiverForm(ROCK_PRESETS[preset]?.rKind ?? 'faceted') : KIT_PRESETS.has(`${kind}:${preset}`);

/** Sizes that make up a kit preset's shape: node input or param -> forge setting. */
const PRESET_SIZES: Record<KitNodeKind, [string, keyof ForgeParams][]> = {
  tree: [['trunkLen', 'tTrunkLen'], ['trunkRad', 'tTrunkRad']],
  rock: [['size', 'rSize']],
  grass: [],
};

/** Whether a node's preset is one made for kits. */
export function hasKitPreset(data: KitNodeData): boolean {
  const kind = KIT_NODE_KINDS[data.nodeType];
  return !!kind && isKitPreset(kind, String(data.params?.preset || ''));
}

export interface PresetChange {
  /** The node's params with the new preset */
  params: Record<string, any>;
  /** Size inputs that follow the preset */
  sizes: Record<string, number>;
}

/**
 * Picking a preset on a node. As in the classic inspector the kit settings start over, and a preset made
 * for kits takes one: the node's current kit if it suits, else `fallback` (the last used or only one).
 */
export function changeNodePreset(
  data: KitNodeData,
  preset: string,
  suits: (kitId: string, kind: KitNodeKind) => boolean,
  fallback: (kind: KitNodeKind) => string
): PresetChange {
  const params: Record<string, any> = { ...data.params, preset };
  const sizes: PresetChange['sizes'] = {};
  const kind = KIT_NODE_KINDS[data.nodeType];
  if (!kind) return { params, sizes };
  const before = String(data.params.preset || '');
  const current = String(nodeSetting(data, 'kit') || '');
  for (const k of KIT_KEYS) delete params[k];
  delete params.riverMoss;
  const enters = isKitPreset(kind, preset);
  if (enters) {
    const kit = current && suits(current, kind) ? current : fallback(kind);
    if (kit) params.kit = kit;
  }
  // Into or out of a kit preset the shape changes too: its rock form and sizes are the preset's
  if (enters || isKitPreset(kind, before)) {
    delete params.kind;
    for (const [port, key] of PRESET_SIZES[kind]) sizes[port] = (PRESETS_OF[kind][preset]?.[key] ?? P0[key]) as number;
  }
  return { params, sizes };
}
