import { BUSH_PRESETS, GRASS_PRESETS, KIT_DEFAULTS, kitDefaults, KIT_PRESETS, P0, PRESETS, ROCK_PRESETS } from '../presets';
import { isRiverForm } from '../riverRock';
import type { KitRole } from '../plantKit';
import type { ForgeParams } from '../types';

/*
 * What a kit can dress, and how graph nodes carry it. The `kit` node param is a library kit id
 * ('' = none); the other kit settings (clump size, fruit, moss...) are node params of the same name as
 * in ForgeParams. A node without them keeps what its preset (and, for a converted asset, `classic`) says.
 */

/* ------------------------------------------------------------ what needs which pieces */

/** The kind of plant (or rock) that is built from a kit. */
export type KitShape = 'tree' | 'palm' | 'conifer' | 'bush' | 'grass' | 'fern' | 'reed' | 'pads' | 'mushroom' | 'vines' | 'climber' | 'rock';

export interface KitUse {
  shape: KitShape;
  /** A kit needs a piece of one of these */
  roles: KitRole[];
  /** What that piece is called, and what is built without it, for messages */
  piece: string;
  instead: string;
}

const USES: Record<KitShape, Omit<KitUse, 'shape'>> = {
  tree: { roles: ['clump'], piece: 'leaf clump', instead: 'the ordinary canopy is built' },
  palm: { roles: ['frond'], piece: 'palm frond', instead: 'the ordinary fronds are built' },
  // Without conifer pieces, clumps dress it as they do any tree
  conifer: { roles: ['conifer', 'clump'], piece: 'conifer branch or leaf clump', instead: 'the ordinary canopy is built' },
  bush: { roles: ['clump'], piece: 'leaf clump', instead: 'the ordinary bush is built' },
  grass: { roles: ['grass', 'fern', 'reed'], piece: 'grass tuft', instead: 'the ordinary grass is built' },
  fern: { roles: ['fern'], piece: 'fern', instead: 'plain grass is built' },
  reed: { roles: ['reed'], piece: 'reed or seed head', instead: 'plain grass is built' },
  pads: { roles: ['pad'], piece: 'floating leaf', instead: 'plain grass is built' },
  mushroom: { roles: ['mushroom'], piece: 'mushroom', instead: 'plain grass is built' },
  climber: { roles: ['clump', 'vine', 'blossom', 'flower', 'moss', 'mushroom'], piece: 'leaf, strand, flower, moss or mushroom', instead: 'the climber is empty' },
  vines: { roles: ['vine'], piece: 'hanging strand', instead: 'plain grass is built' },
  rock: { roles: ['rock'], piece: 'rock', instead: 'the built-in colours are used' },
};

/** The settings that decide what a tree, bush, grass or rock is. */
export type KitSettingsOf = Pick<ForgeParams, 'tKind' | 'tHabit' | 'tShape' | 'tCanopy' | 'tLeafSheet' | 'kitPatch' | 'rKind'> & { mode: string };

/** Spruces, firs, pines: trees that conifer branches or tiers dress. */
const isConifer = (s: KitSettingsOf) =>
  s.tHabit !== 'orchard' && (s.tShape === 'conical' || s.tCanopy === 'cones' || s.tCanopy === 'skirts' || (s.tLeafSheet === 'needles' && s.tShape !== 'inverse'));

/** How a kit applies to these settings, or null when kits do nothing for them. */
export function kitUseOf(s: KitSettingsOf): KitUse | null {
  const shape: KitShape | null =
    s.mode === 'tree'
      ? s.tKind === 'palm'
        ? 'palm'
        : isConifer(s)
          ? 'conifer'
          : 'tree'
      : s.mode === 'bush'
        ? 'bush'
        : s.mode === 'grass'
          ? s.kitPatch || 'grass'
          : s.mode === 'rock' && isRiverForm(s.rKind)
            ? 'rock'
            : null;
  return shape ? { shape, ...USES[shape] } : null;
}

/* ------------------------------------------------------------ settings shown for each */

export type KitSlider = [key: keyof ForgeParams & string, label: string, min: number, max: number, step: number];

const size = (label: string): KitSlider => ['kitClumpSize', label, 0.4, 2.5, 0.01];
const density = (label: string): KitSlider => ['kitDensity', label, 0.4, 2, 0.05];
const wind: KitSlider = ['kitWindDirection', 'Wind direction °', -180, 180, 1];
const budget: KitSlider = ['kitTriangleTarget', 'Triangle target', 500, 100000, 500];
const tint: KitSlider = ['kitTint', 'Colour variation', 0, 1, 0.01];
const fruit: KitSlider[] = [
  ['kitFruit', 'Fruit amount', 0, 1, 0.01],
  ['kitFruitSize', 'Fruit size', 0.3, 3, 0.01],
  ['kitBlossom', 'Blossom amount', 0, 1, 0.01],
  ['kitBlossomSize', 'Blossom size', 0.3, 3, 0.01],
];
const patch = (flowers: string | null, count = 'Plants in patch'): KitSlider[] => [
  budget,
  ['kitTufts', count, 1, 300, 1],
  ['kitRadius', 'Patch radius', 0.1, 6, 0.05],
  ['kitTuftSize', 'Plant size', 0.3, 3, 0.01],
  ...(flowers ? ([['kitFlowers', flowers, 0, 1, 0.01]] as KitSlider[]) : []),
  tint,
];

export const KIT_SLIDERS: Record<KitShape, KitSlider[]> = {
  tree: [budget, size('Clump size'), ['kitCrownNormals', 'Crown normals', 0, 1, 0.01], ...fruit, tint],
  palm: [
    budget, size('Frond size'), ['tFronds', 'Fronds', 5, 48, 1],
    ['kitPitchUpper', 'Upper pitch °', -90, 90, 1], ['kitPitchLower', 'Lower pitch °', -90, 90, 1],
    ['tFrondDroop', 'Extra droop °', 0, 180, 1], ['kitFrondRoll', 'Extra roll °', 0, 90, 1],
    ['kitFruit', 'Fruit bunches', 0, 1, 0.01], ['kitFruitSize', 'Bunch size', 0.3, 3, 0.01], tint],
  conifer: [budget, size('Crown width'), density('Branches'), tint],
  bush: [budget, size('Clump size'), density('Clumps'), ...fruit, ['kitBushFlower', 'Flower amount', 0, 1, 0.01],
    ['kitFlowerDepth', 'Flower depth', 0, 1, 0.01], ['kitFlowerSides', 'Flowers down sides', 0, 1, 0.01], tint],
  grass: [...patch('Flowers'), wind],
  fern: patch('Flowers', 'Ferns in patch'),
  reed: [...patch('Flowers', 'Reeds in bed'), wind],
  pads: [...patch('Water flowers', 'Leaf pads'), ['kitPetals', 'Floating petals', 0, 1, 0.01]],
  mushroom: patch(null, 'Mushrooms'),
  climber: [budget, ['kitStemSize', 'Stem thickness', 0.25, 3, 0.05], tint],
  vines: [
    budget,
    ['kitWidth', 'Width', 0.2, 12, 0.1],
    ['kitHeight', 'Hang from height', 0.3, 10, 0.05],
    ['kitArch', 'Arch rise', 0, 6, 0.05],
    ['kitTopLeaves', 'Leaves along top', 0, 1, 0.01],
    ['kitDrop', 'Length', 0.2, 8, 0.05],
    size('Strand size'),
    density('Strands'),
    tint,
  ],
  rock: [tint],
};

/** The Leaf colour settings, for every plant of a kit. */
export const LEAF_SLIDERS: KitSlider[] = [
  ['kitHue', 'Leaf hue shift °', -180, 180, 1],
  ['kitSat', 'Leaf saturation', 0, 2, 0.01],
  ['kitLight', 'Leaf brightness', 0.4, 1.6, 0.01],
  ['kitVary', 'Leaf colour variation', 0, 1, 0.01],
];

export const SEASON_OPTIONS = { Summer: 'summer', Spring: 'spring', 'Blossom (pink)': 'blossom', Autumn: 'autumn', Winter: 'winter' } as const;

/* ------------------------------------------------------------ graph nodes */

export type KitNodeKind = 'tree' | 'bush' | 'grass' | 'rock';

const KIT_NODE_KINDS: Record<string, KitNodeKind> = {
  tree_skeleton: 'tree',
  jforge_bush: 'bush',
  jforge_grass: 'grass',
  kit_climber: 'grass',
  rock_shape: 'rock',
};

const KIT_KEYS = [...Object.keys(KIT_DEFAULTS), 'tFronds', 'tFrondDroop'];
const PRESETS_OF: Record<KitNodeKind, Record<string, Partial<ForgeParams>>> = { tree: PRESETS, bush: BUSH_PRESETS, grass: GRASS_PRESETS, rock: ROCK_PRESETS };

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

// Older climbers stored one explicit Piece size. Keep it as the starting
// value of each independent control, with no second automatic multiplier.
export function climberSizes(p: Partial<ForgeParams>) {
  const legacy = p.kitClumpSize;
  return {
    kitStemSize: p.kitStemSize ?? legacy ?? P0.kitStemSize,
    kitLeafSize: p.kitLeafSize ?? legacy ?? P0.kitLeafSize,
    kitStrandSize: p.kitStrandSize ?? legacy ?? P0.kitStrandSize,
    kitDetailSize: p.kitDetailSize ?? legacy ?? P0.kitDetailSize,
    kitAutoLeafSize: p.kitAutoLeafSize ?? (legacy == null && P0.kitAutoLeafSize),
  };
}

/** The value a forge setting has for this node: its own, else the converted asset's, else the preset's. */
export function nodeSetting<K extends keyof ForgeParams>(data: KitNodeData, key: K): ForgeParams[K] {
  const p = data.params || {};
  if (data.nodeType === 'kit_climber') {
    const sizes: Partial<ForgeParams> = climberSizes(p);
    if (sizes[key] !== undefined) return sizes[key];
  }
  const kind = KIT_NODE_KINDS[data.nodeType];
  const classic: Partial<ForgeParams> = p.classic && p.classic.preset === (p.preset || '') ? p.classic.params : {};
  const preset: Partial<ForgeParams> = (kind && PRESETS_OF[kind][p.preset]) || {};
  return ((p as Partial<ForgeParams>)[key] ?? classic[key] ?? preset[key] ?? kitDefaults(kind)[key] ?? P0[key]) as ForgeParams[K];
}

/** How a kit applies to a node, or null when a kit does nothing for it. */
export function nodeKitUse(data: KitNodeData): KitUse | null {
  const kind = KIT_NODE_KINDS[data.nodeType];
  if (data.nodeType === 'kit_climber') return { shape: 'climber', ...USES.climber };
  if (!kind) return null;
  const of = <K extends keyof ForgeParams>(k: K) => nodeSetting(data, k);
  return kitUseOf({
    mode: kind,
    tKind: of('tKind'),
    tHabit: of('tHabit'),
    tShape: data.params?.shape || of('tShape'),
    tCanopy: of('tCanopy'),
    tLeafSheet: of('tLeafSheet'),
    kitPatch: of('kitPatch'),
    // A rock shape's own Kind param wins over its preset
    rKind: data.params?.kind || of('rKind'),
  });
}

/** The kind of node this is when a kit can dress it, else null. */
export function kitNodeKind(data: KitNodeData): KitNodeKind | null {
  return nodeKitUse(data) ? KIT_NODE_KINDS[data.nodeType] : null;
}

const isKitPreset = (kind: KitNodeKind, preset: string) =>
  kind === 'rock' ? isRiverForm(ROCK_PRESETS[preset]?.rKind ?? 'faceted') : KIT_PRESETS.has(`${kind}:${preset}`);

/** Sizes that make up a kit preset's shape: node input or param -> forge setting. */
const PRESET_SIZES: Record<KitNodeKind, [string, keyof ForgeParams][]> = {
  tree: [['trunkLen', 'tTrunkLen'], ['trunkRad', 'tTrunkRad']],
  rock: [['size', 'rSize']],
  bush: [],
  grass: [],
};

/** Whether a node's preset is one made for kits. */
export function hasKitPreset(data: KitNodeData): boolean {
  const kind = KIT_NODE_KINDS[data.nodeType];
  return data.nodeType === 'kit_climber' || !!kind && isKitPreset(kind, String(data.params?.preset || ''));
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
 * Bushes, palms and conifers keep a kit they already have, when it has their pieces.
 */
export function changeNodePreset(
  data: KitNodeData,
  preset: string,
  suits: (kitId: string, use: KitUse) => boolean,
  fallback: (use: KitUse) => string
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
  const use = nodeKitUse({ nodeType: data.nodeType, params });
  if (enters) {
    const kit = use && (current && suits(current, use) ? current : fallback(use));
    if (kit) params.kit = kit;
  } else if (current && use && ['bush', 'palm', 'conifer'].includes(use.shape) && suits(current, use)) {
    params.kit = current;
  }
  // Into or out of a kit preset the shape changes too: its rock form and sizes are the preset's
  if (enters || isKitPreset(kind, before)) {
    delete params.kind;
    for (const [port, key] of PRESET_SIZES[kind]) sizes[port] = (PRESETS_OF[kind][preset]?.[key] ?? P0[key]) as number;
  }
  return { params, sizes };
}
