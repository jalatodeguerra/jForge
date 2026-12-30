import { thinCards } from './cardLod';
/*
 * Plant kits: one GLB whose top-level objects are reusable pieces (leaf clumps, fruit, blossoms,
 * grass tufts, flowers, a trunk), with one or more materials. jForge grows the trunk and branches
 * itself and dresses them with these pieces. A kit may also hold rocks and moss: river rocks are
 * still generated, and take their colours from the atlas points those pieces use.
 *
 * Pivots assumed: the attachment point of each piece (clump stem, top of a fruit's stalk, base of a
 * blossom, tuft or flower), +Y up, metres. A blossom faces +Y.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { FacetPaint, RockPainter } from './riverRock';

export type KitRole =
  | 'clump' | 'fruit' | 'blossom' | 'grass' | 'flower' | 'trunk' | 'rock' | 'moss' | 'none'
  | 'segment' | 'leader' | 'petal'
  | 'frond' | 'heart' | 'bunch' | 'conifer' | 'fern' | 'vine' | 'pad' | 'waterflower' | 'reed' | 'mushroom';

export const KIT_ROLES: Record<string, KitRole> = {
  'Leaf clump': 'clump',
  Fruit: 'fruit',
  Blossom: 'blossom',
  'Grass tuft': 'grass',
  Flower: 'flower',
  'Trunk': 'trunk',
  'Trunk segment': 'segment',
  'Conifer top': 'leader',
  'Floating petal': 'petal',
  'Rock (colour)': 'rock',
  'Moss (colour)': 'moss',
  'Palm frond': 'frond',
  'Palm heart': 'heart',
  'Palm fruit bunch': 'bunch',
  'Conifer branch or tier': 'conifer',
  'Fern frond or plant': 'fern',
  'Hanging strand': 'vine',
  'Floating leaf': 'pad',
  'Water flower': 'waterflower',
  'Reed or seed head': 'reed',
  Mushroom: 'mushroom',
  'Not used': 'none',
};

/** Material name of everything drawn with a kit atlas. */
export const KIT_MAT = 'PlantKit';
/** Mesh name of a generated trunk that uses the atlas (it sways as wood, not as leaves). */
export const KIT_TRUNK = 'KitTrunk';

/** A kit as it is stored in the library: the GLB itself plus the roles the user changed. */
export interface KitRecord {
  id: string;
  /** The library id stays stable across edits. Older records used the initial content id. */
  contentId?: string;
  name: string;
  data: ArrayBuffer;
  roles: Record<string, KitRole>;
  created: number;
  /** Version of the name guessing this record was loaded with (none: before the plant roles, kept as it was) */
  v?: number;
}
export const ROLE_VERSION = 2;

/** Roles whose pieces are leaves: seasons and the Leaf colour settings change them. */
export const LEAF_ROLES: ReadonlySet<KitRole> = new Set<KitRole>(['clump', 'vine', 'grass', 'fern', 'conifer', 'pad', 'reed', 'frond', 'heart', 'leader']);
/**
 * Which season colour each corner of an emitted leaf mesh takes (see kitColour). Kept beside the
 * geometry, not in its userData, which would be written into every exported GLB.
 */
export const leafShade = new WeakMap<THREE.BufferGeometry, Float32Array>();

/** One top-level object of the kit, meshes merged, with its origin at (0,0,0). */
export interface KitPiece {
  name: string;
  /** Role guessed from the name */
  guess: KitRole;
  /** Optional Crown_* empties in the same pivot space as pos. */
  crowns?: THREE.Vector3[];
  pos: Float32Array;
  nor: Float32Array;
  uv: Float32Array;
  col: Float32Array;
  idx: Uint32Array;
  /** Which of the kit's textures each triangle was made with */
  maps: Uint16Array;
  /** Material per source triangle, independent of which image it samples. */
  slots?: Uint16Array;
  /** Preserve card topology rather than replacing it with a solid LOD proxy. */
  cards?: boolean;
  cutoutSlots?: number[];
  /** Authored siblings share the original pivot and placement. */
  lods?: Partial<Record<1 | 2, KitPiece>>;
  min: THREE.Vector3;
  max: THREE.Vector3;
  /** Area weighted centre of the surface */
  mid: THREE.Vector3;
  tris: number;
}

export interface PlantKit {
  id: string;
  name: string;
  record: KitRecord;
  pieces: KitPiece[];
  material: THREE.MeshStandardMaterial;
  atlas: THREE.Texture | null;
  /** Every texture of the file (one per image), as loaded */
  maps: THREE.Texture[];
  /** Source materials first, followed by any seasonal variants. */
  skins: { material: THREE.MeshStandardMaterial; atlas: THREE.Texture | null; source: string }[];
  /** The kit file draws its surfaces from both sides */
  twoSided: boolean;
  warnings: string[];
  /** Goes up when a role changes, so cached builds are redone. */
  rev: number;
}

/** Every kit of the library, parsed and ready, so that building stays synchronous. */
export const plantKits = new Map<string, PlantKit>();

/** Content id: loading the same file again gives the same kit, so assets find it again. */
export function kitIdOf(data: ArrayBuffer) {
  const b = new Uint8Array(data);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < b.length; i++) {
    h1 = Math.imul(h1 ^ b[i], 16777619);
    h2 = Math.imul(h2 + b[i] + 0x9e3779b9, 2246822519);
  }
  return `kit-${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}-${b.length.toString(16)}`;
}

/* ------------------------------------------------------------ roles */

/** The words of a piece name ("SM_PalmFrond_A" gives sm, palm, frond, a). */
const wordsOf = (name: string) =>
  name
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);

/**
 * Guesses what a piece is from its name. Anything unrecognised is 'none'. A kit that was loaded before
 * the plant roles existed (`legacy`) keeps every role it had then; only pieces it left unused get a
 * new one, so saved assets look the same.
 */
export function guessRole(name: string, legacy = false): KitRole {
  const old = guessBasic(name);
  if (legacy && old !== 'none') return old;
  return guessPlant(name) ?? old;
}

/** The roles of palms, conifers, ferns, vines, water plants, reeds and mushrooms, or null. */
function guessPlant(name: string): KitRole | null {
  const words = wordsOf(name);
  const is = (...keys: string[]) => words.some((w) => keys.some((k) => w === k || w === k + 's' || w === k + 'es'));
  const has = (...keys: string[]) => words.some((w) => keys.some((k) => w === k || w === k + 's' || w === k + 'es' || w.endsWith(k) || w.endsWith(k + 's')));
  if (is('ucx', 'collision', 'full', 'half', 'halve', 'halved', 'slice')) return null;
  if (has('trunk') && is('segment', 'section')) return 'segment';
  if (has('trunk') || is('bark', 'stump')) return null;
  const rock = has('rock', 'boulder', 'pebble', 'stone', 'cliff') || is('ledge');
  if (rock) return null;
  if (has('mushroom', 'toadstool', 'fungus') || is('fungi', 'shroom')) return 'mushroom';
  if (has('petal')) return 'petal';
  if (has('lilypad') || (is('pad') && !is('grass')) || (is('lily', 'lotus') && is('leaf', 'leaves'))) return 'pad';
  if (has('waterlily', 'lotus') || (is('water') && (has('lily', 'flower', 'blossom') || is('lilies')))) return 'waterflower';
  if (has('grass', 'tuft')) return null;
  if (has('cattail', 'bulrush', 'seedhead') || is('reed', 'wheat') || (is('seed') && is('head'))) return 'reed';
  if (is('stalk', 'stem', 'sprig')) return null;
  if (has('fern') || is('bracken')) return 'fern';
  if (has('heart') || (is('palm') && is('crown'))) return 'heart';
  if (has('frond') || (is('palm') && is('leaf', 'leaves'))) return 'frond';
  if (has('bunch') && (has('palm', 'coconut', 'date', 'banana', 'fruit') || is('dates'))) return 'bunch';
  if (is('tip', 'top', 'leader')) return 'leader';
  if (has('conifer') || is('bough') || (has('spruce', 'pine', 'fir', 'cedar') && is('branch', 'tier', 'skirt', 'layer', 'whorl'))) return 'conifer';
  if (has('clump') || (is('leaf', 'leaves') && is('wisteria', 'ivy', 'vine', 'creeper'))) return 'clump';
  if (has('blossom') || is('bloom')) return 'blossom';
  if (has('grapevine') || is('vine', 'ivy', 'wisteria', 'liana', 'creeper', 'strand')) return 'vine';
  return null;
}

function guessBasic(name: string): KitRole {
  const words = wordsOf(name);
  // A word, its plural, or a compound that ends in it ("sunflower", "leafclumps")
  const has = (...keys: string[]) => words.some((w) => keys.some((k) => w === k || w === k + 's' || w === k + 'es' || w.endsWith(k) || w.endsWith(k + 's')));
  const is = (...keys: string[]) => words.some((w) => keys.some((k) => w === k || w === k + 's' || w === k + 'es'));
  if (is('full', 'half', 'halve', 'halved', 'slice', 'stalk', 'stem', 'sprig', 'ucx', 'collision')) return 'none';
  // Pieces of a river or shore that are not plants or rocks, whatever stones they carry
  if ((has('bank', 'waterfall', 'foam') || is('water', 'splash', 'ripple')) && !has('flower', 'blossom', 'lily')) return 'none';
  if (has('trunk') || is('bark', 'stump')) return 'trunk';
  const rock = has('rock', 'boulder', 'pebble', 'stone', 'cliff') || is('ledge');
  // "Moss" alone is moss; a "mossy rock" or "boulder moss" piece is a rock (its green faces count as moss)
  if (!rock && (has('moss', 'lichen') || is('mosses'))) return 'moss';
  if (rock) return 'rock';
  if (has('clump', 'foliage', 'canopy') || is('crown', 'leaves') || (is('leaf') && is('cluster', 'bunch'))) return 'clump';
  if (has('blossom') || is('bloom')) return 'blossom';
  if (has('flower', 'daisy', 'tulip', 'poppy', 'dandelion', 'lily', 'clover') || is('daisies', 'poppies', 'lilies', 'lavender', 'bluebell', 'buttercup')) return 'flower';
  if (has('grass', 'tuft') || is('reed', 'sedge', 'fern')) return 'grass';
  // Fruit names are also plant names ("ApricotTree", "Apple_Leaf"): those are not fruit
  if (has('tree', 'bush', 'leaf', 'plant', 'branch')) return 'none';
  if (
    has('fruit', 'berry', 'apple', 'apricot') ||
    is('berries', 'cherry', 'cherries', 'pear', 'peach', 'peaches', 'plum', 'orange', 'lemon', 'lime', 'mango', 'fig', 'coconut', 'persimmon', 'pomegranate', 'olive', 'acorn', 'nut', 'date')
  )
    return 'fruit';
  return 'none';
}

export const roleOf = (kit: PlantKit, p: KitPiece): KitRole => kit.record.roles?.[p.name] ?? p.guess;
export const piecesOf = (kit: PlantKit, role: KitRole) => kit.pieces.filter((p) => roleOf(kit, p) === role);

/* ------------------------------------------------------------ loading */

export async function parseKit(record: KitRecord): Promise<PlantKit> {
  if (record.data.byteLength < 12 || new DataView(record.data).getUint32(0, true) !== 0x46546c67) throw new Error('That is not a GLB file');
  const gltf = await new GLTFLoader().parseAsync(record.data.slice(0), '');
  gltf.scene.updateMatrixWorld(true);
  const warnings: string[] = [];
  const found: { name: string; crowns: THREE.Vector3[]; meshes: THREE.Mesh[]; origin: THREE.Vector3 }[] = [];
  // Which material carries the atlas: the textured one that covers the most triangles
  const use = new Map<THREE.MeshStandardMaterial, number>();
  const looseCrowns: THREE.Vector3[] = [];
  for (const node of gltf.scene.children) {
    const meshes: THREE.Mesh[] = [];
    const crowns: THREE.Vector3[] = [];
    node.traverse((o: any) => {
      if (!o.isMesh && /^Crown_/i.test(o.name)) crowns.push(new THREE.Vector3().setFromMatrixPosition(o.matrixWorld));
      if (!o.isMesh || !o.geometry?.attributes?.position) return;
      meshes.push(o);
      const m = (Array.isArray(o.material) ? o.material[0] : o.material) as THREE.MeshStandardMaterial;
      use.set(m, (use.get(m) || 0) + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3);
    });
    if (meshes.length) found.push({ name: node.name || `Piece_${found.length + 1}`, meshes, crowns, origin: new THREE.Vector3().setFromMatrixPosition(node.matrixWorld) });
    else looseCrowns.push(...crowns);
  }
  if (!found.length) throw new Error('No mesh found in that GLB');
  const ranked = [...use].sort((a, b) => b[1] - a[1]);
  const main = (ranked.find(([m]) => m.map) || ranked[0])[0];
  const atlas = main.map || null;
  // One entry per image; the main atlas is always the first
  const maps: THREE.Texture[] = [];
  for (const m of [main, ...ranked.map(([m]) => m)]) if (m.map && !maps.some((t) => t.source.uuid === m.map!.source.uuid)) maps.push(m.map);
  const sources = [main, ...ranked.map(([m]) => m).filter(m => m !== main)];
  const slotFor = new Map(sources.map((m,i) => [m,i]));
  // The atlas workflow bakes backs on open opaque sheets. Mixed kits and
  // cutouts keep the authored side on each material, without duplicating cards.
  const bakeBacks = sources.length === 1 && !main.alphaTest && !main.transparent && main.side === THREE.DoubleSide;
  const skins = sources.map((m, slot) => {
    m.map?.updateMatrix();
    const tex = m.map ? atlasCopy(m.map) : null;
    const material = new THREE.MeshStandardMaterial({
      name: KIT_MAT, map: tex, vertexColors: true, color: m.color,
      roughness: m.roughness ?? 0.85, metalness: m.metalness ?? 0,
      opacity: m.opacity, alphaTest: m.alphaTest || (m.transparent ? 0.5 : 0),
      side: bakeBacks ? THREE.FrontSide : m.side,
      emissive: m.emissive ?? 0, emissiveIntensity: m.emissiveIntensity ?? 1,
      emissiveMap: m.emissiveMap ? atlasCopy(m.emissiveMap) : null,
    });
    if (slot) material.userData.kitSlot = slot;
    return { material, atlas: tex, source: m.map?.source.uuid || '' };
  });
  const rockMaps = new Set(found.filter(f => ['rock','moss'].includes(guessRole(f.name, !record.v)))
    .flatMap(f => f.meshes.map(o => (o.material as THREE.MeshStandardMaterial).map?.source.uuid)).filter(Boolean));
  if (rockMaps.size > 1) warnings.push('Generated rocks use the texture covering most rock and moss faces.');

  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  // Only fold a sibling into its base when a matching base is present.
  const bases = new Map(found.filter(f => !/_LOD[12]$/i.test(f.name))
    .map(f => [f.name.replace(/_LOD0$/i,'').toLowerCase(), f.name]));
  const sibling = (name:string) => {
    const match = /^(.*)_LOD([12])$/i.exec(name);
    const base = match && bases.get(match[1].toLowerCase());
    return base && match ? { base, level:Number(match[2]) as 1 | 2 } : undefined;
  };
  const trunks = found.filter(f => !sibling(f.name) && (record.roles?.[f.name] ?? guessRole(f.name, !record.v)) === 'trunk');
  if (trunks.length === 1 && !trunks[0].crowns.length) trunks[0].crowns.push(...looseCrowns);
  const allPieces: KitPiece[] = found.map(({ name, meshes, origin, crowns }) => {
    const P: number[] = [];
    const N: number[] = [];
    const U: number[] = [];
    const C: number[] = [];
    const I: number[] = [];
    const M: number[] = [];
    const slots: number[] = [];
    for (const o of meshes) {
      const src = o.geometry;
      const g = src.attributes.normal ? src : src.index ? src.toNonIndexed() : src.clone();
      if (!g.attributes.normal) g.computeVertexNormals();
      const pos = g.attributes.position;
      const nor = g.attributes.normal;
      const col = g.attributes.color;
      const mat = (Array.isArray(o.material) ? o.material[0] : o.material) as THREE.MeshStandardMaterial;
      const uv = g.attributes[mat.map?.channel ? 'uv' + mat.map.channel : 'uv'] || g.attributes.uv;
      const slot = slotFor.get(mat)!;
      const b0 = P.length / 3;
      const flip = o.matrixWorld.determinant() < 0;
      nm.getNormalMatrix(o.matrixWorld);
      for (let i = 0; i < pos.count; i++) {
        // World rotation and scale baked in; the piece's own origin stays the pivot
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).sub(origin);
        P.push(v.x, v.y, v.z);
        v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
        N.push(v.x, v.y, v.z);
        const t = new THREE.Vector2(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
        if (mat.map) t.applyMatrix3(mat.map.matrix);
        U.push(t.x, t.y);
        C.push(col ? col.getX(i) : 1, col ? col.getY(i) : 1, col ? col.getZ(i) : 1);
      }
      const n = g.index ? g.index.count : pos.count;
      const at = (i: number) => b0 + (g.index ? g.index.getX(i) : i);
      const map = mat.map ? maps.findIndex((t) => t.source.uuid === mat.map!.source.uuid) : 0;
      for (let i = 0; i + 2 < n; i += 3) {
        I.push(at(i), at(flip ? i + 2 : i + 1), at(flip ? i + 1 : i + 2));
        M.push(map);
        slots.push(slot);
      }
      if (g !== src) g.dispose();
    }
    const pos = Float32Array.from(P);
    const min = new THREE.Vector3(Infinity, Infinity, Infinity);
    const max = min.clone().negate();
    for (let i = 0; i < pos.length; i += 3) {
      v.set(pos[i], pos[i + 1], pos[i + 2]);
      min.min(v);
      max.max(v);
    }
    const mid = new THREE.Vector3();
    const tri = new THREE.Triangle();
    let area = 0;
    for (let i = 0; i < I.length; i += 3) {
      tri.a.fromArray(pos, I[i] * 3);
      tri.b.fromArray(pos, I[i + 1] * 3);
      tri.c.fromArray(pos, I[i + 2] * 3);
      const a = tri.getArea();
      area += a;
      mid.addScaledVector(tri.getMidpoint(v), a);
    }
    if (area > 0) mid.divideScalar(area);
    else mid.copy(min).add(max).multiplyScalar(0.5);
    return {
      name,
      guess: guessRole(name, !record.v),
      crowns: crowns.map(c => c.sub(origin)),
      pos,
      nor: Float32Array.from(N),
      uv: Float32Array.from(U),
      col: Float32Array.from(C),
      idx: Uint32Array.from(I),
      maps: Uint16Array.from(M),
      slots: Uint16Array.from(slots),
      cutoutSlots: [...new Set(slots)].filter(i => skins[i].material.alphaTest > 0),
      cards: slots.some(i => skins[i].material.alphaTest > 0) || new Set(slots).size > 1,
      min,
      max,
      mid,
      tris: I.length / 3,
    };
  });
  const byName = new Map(allPieces.map(p => [p.name,p]));
  const pieces = allPieces.filter(piece => {
    const match = sibling(piece.name);
    if (!match) return true;
    const base = byName.get(match.base)!;
    (base.lods ??= {})[match.level] = piece;
    return false;
  });
  pieces.sort((a, b) => a.name.localeCompare(b.name));

  return { id: record.id, name: record.name, record, pieces, material: skins[0].material,
    atlas: skins[0].atlas, maps, skins, twoSided: bakeBacks, warnings, rev: 0 };
}

/** A texture of the file as jForge draws with it: the UVs already carry its transform. */
function atlasCopy(t: THREE.Texture) {
  const tex = t.clone();
  tex.offset.set(0, 0);
  tex.repeat.set(1, 1);
  tex.rotation = 0;
  tex.channel = 0;
  tex.updateMatrix();
  tex.name = 'PlantKitAtlas';
  tex.needsUpdate = true;
  return tex;
}

export function disposeKit(kit: PlantKit | undefined) {
  if (!kit) return;
  for (const s of kit.skins) {
    s.atlas?.dispose();
    s.material.emissiveMap?.dispose();
    s.material.dispose();
  }
}

/* ------------------------------------------------------------ helpers */

/** mulberry32, the same generator the engine uses, so builds repeat by seed. */
export function rand(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, sym: () => next() * 2 - 1, range: (lo: number, hi: number) => lo + (hi - lo) * next() };
}
export type Rand = ReturnType<typeof rand>;
export const seedOf = (seed: number, k: number) => (Math.imul((seed | 0) + 0x9e37, 2654435761) ^ Math.imul(k + 1, 40503)) >>> 0;

const UP = new THREE.Vector3(0, 1, 0);

export interface Inst {
  piece: KitPiece;
  m: THREE.Matrix4;
  tint: [number, number, number];
  scale: number;
  /** Per triangle of the piece: 1 when the back of that sheet can never be seen, so it is left out */
  hidden?: Uint8Array;
  /** 0..1, which of the season's colours a leaf piece takes (else by its order) */
  shade?: number;
}

/** A small darkening and hue shift per placed piece; 0 keeps the atlas colours exactly. */
export function tintOf(r: Rand, amount: number): [number, number, number] {
  const k = 1 - amount * 0.18 * r.next();
  const warm = r.sym();
  return [k * (1 - amount * 0.12 * Math.max(0, -warm)), k * (1 - amount * 0.03 * r.next()), k * (1 - amount * 0.22 * Math.abs(warm))];
}

/* ------------------------------------------------------------ open surfaces */

/** Which triangles belong to an open sheet (a leaf, a petal, a blade) rather than a closed solid. */
function openTris(p: KitPiece): Uint8Array {
  const ids = new Map<string, number>();
  const at = new Int32Array(p.pos.length / 3);
  for (let i = 0; i < at.length; i++) {
    const key = `${Math.round(p.pos[i * 3] * 1e4)},${Math.round(p.pos[i * 3 + 1] * 1e4)},${Math.round(p.pos[i * 3 + 2] * 1e4)}`;
    let id = ids.get(key);
    if (id === undefined) ids.set(key, (id = ids.size));
    at[i] = id;
  }
  // Connected parts over the welded points; a part with an edge that is not shared twice is open
  const up = Int32Array.from({ length: ids.size }, (_, i) => i);
  const root = (i: number) => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  const edges = new Map<string, [number, number]>();
  for (let t = 0; t < p.idx.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = at[p.idx[t + k]];
      const b = at[p.idx[t + ((k + 1) % 3)]];
      up[root(a)] = root(b);
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      const e = edges.get(key);
      if (e) e[0]++;
      else edges.set(key, [1, a]);
    }
  }
  const open = new Set<number>();
  for (const [n, a] of edges.values()) if (n !== 2) open.add(root(a));
  return Uint8Array.from({ length: p.idx.length / 3 }, (_, t) => (open.has(root(at[p.idx[t * 3]])) ? 1 : 0));
}

/**
 * A kit drawn double sided is exported one sided instead: renderers turn the normal over on a back
 * face, so a sheet goes black from its other side (and grass with normals pointing up, from half of
 * all views). Every open sheet gets a real second face, and both faces share one normal that points
 * where the light comes from. Grass keeps its own normals; the others are turned outward and up.
 */
type Sheet = KitPiece & { /** Per triangle: the source triangle it is the back of, else -1 */ back?: Int32Array };
const sheetCache = new WeakMap<KitPiece, Map<KitRole, Sheet>>();
function sheetOf(p: KitPiece, role: KitRole): Sheet {
  let per = sheetCache.get(p);
  if (!per) sheetCache.set(p, (per = new Map()));
  let hit = per.get(role);
  if (hit) return hit;
  if (role === 'pad' || role === 'petal' || role === 'trunk') return p;
  const open = openTris(p);
  if (!open.some((o) => o)) {
    per.set(role, p);
    return p;
  }
  const flat: KitRole[] = ['grass', 'flower', 'blossom', 'reed', 'waterflower', 'pad'];
  const radial = flat.includes(role) ? 0 : role === 'fern' || role === 'frond' ? 0.3 : 0.7;
  const blend = role === 'grass' || role === 'blossom' || role === 'reed' ? 0 : 0.45;
  const centre = p.min.clone().add(p.max).multiplyScalar(0.5);
  // Reed plumes need separate lighting normals on the back of each open face.
  const offset = role === 'reed' ? p.pos.length / 3 : 0;
  const nor = p.nor.slice();
  const visited = new Uint8Array(p.pos.length / 3);
  const I: number[] = [];
  const B: number[] = [];
  const n = new THREE.Vector3();
  const out = new THREE.Vector3();
  for (let t = 0; t < open.length; t++) {
    const a = p.idx[t * 3], b = p.idx[t * 3 + 1], c = p.idx[t * 3 + 2];
    I.push(a, b, c);
    B.push(-1);
    if (!open[t]) continue;
    if (offset) {
      I.push(a + offset, c + offset, b + offset);
      B.push(t);
      continue;
    }
    for (const i of [a, b, c]) {
      // Leaf cards use their authored normals as the zero point of the
      // crown control. The added reverse triangles share those vertices.
      if (role === 'clump' && p.cards) continue;
      if (visited[i]) continue;
      visited[i] = 1;
      out.fromArray(p.pos, i * 3).sub(centre).setY(0).normalize().multiplyScalar(radial).add(UP).normalize();
      n.fromArray(p.nor, i * 3);
      if (n.dot(out) < 0) n.negate();
      n.addScaledVector(out, blend).normalize().toArray(nor, i * 3);
    }
    I.push(a, c, b);
    B.push(t);
  }
  hit = { ...p, nor, idx: Uint32Array.from(I), tris: I.length / 3, back: Int32Array.from(B) };
  if (offset) {
    const pair = (v: Float32Array, back = v) => {
      const both = new Float32Array(v.length * 2);
      both.set(v);
      both.set(back, v.length);
      return both;
    };
    Object.assign(hit, { pos: pair(p.pos), nor: pair(nor, nor.map(v => -v)), uv: pair(p.uv), col: pair(p.col) });
  }
  per.set(role, hit);
  return hit;
}

// Some GLBs contain unindexed triangles. Share identical corners once per
// source piece, without welding across hard edges, colours or texture seams.
const indexedPieces = new WeakMap<KitPiece, Sheet>();
function indexed(piece: Sheet): Sheet {
  const cached = indexedPieces.get(piece);
  if (cached) return cached;
  const vertices = new Map<string, number>();
  const remap = new Uint32Array(piece.pos.length / 3);
  const source: number[] = [];
  for (let i = 0; i < remap.length; i++) {
    const j = i * 3, u = i * 2;
    const key = [piece.pos[j], piece.pos[j+1], piece.pos[j+2], piece.nor[j], piece.nor[j+1], piece.nor[j+2],
      piece.uv[u], piece.uv[u+1], piece.col[j], piece.col[j+1], piece.col[j+2]].join(',');
    let id = vertices.get(key);
    if (id === undefined) {
      id = source.push(i) - 1;
      vertices.set(key, id);
    }
    remap[i] = id;
  }
  const compact = (data: Float32Array, size: number) => {
    const out = new Float32Array(source.length * size);
    source.forEach((v, i) => out.set(data.subarray(v * size, (v + 1) * size), i * size));
    return out;
  };
  const result = source.length === remap.length ? piece : {
    ...piece, pos: compact(piece.pos, 3), nor: compact(piece.nor, 3),
    uv: compact(piece.uv, 2), col: compact(piece.col, 3), idx: piece.idx.map(i => remap[i]),
  };
  indexedPieces.set(piece, result);
  return result;
}

// Group by material, not image. A single named GLB piece can contain
// several primitives and two primitives may use different cutoffs on one map.
type Draw = Inst & { idx: ArrayLike<number>; used: number[] | null };
export function emit(kit: PlantKit, role: KitRole, placed: Inst[], name: string): THREE.Mesh[] {
  const batches = new Map<number, Draw[]>();
  for (const [order, it] of placed.entries()) {
    const piece = indexed(kit.twoSided ? sheetOf(it.piece, role) : it.piece);
    if (!piece.idx.length) continue;
    const slots = piece.slots;
    const append = (slot: number, idx: ArrayLike<number>, used: number[] | null) => {
      let list = batches.get(slot);
      if (!list) batches.set(slot, list = []);
      list.push({ ...it, piece, idx, used, shade:it.shade ?? (order*0.618034+0.13)%1 });
    };
    if (!(it.hidden && piece.back) && (!slots || !piece.cards || slots.every(s => s === slots[0]))) {
      append(slots?.[0] ?? 0, piece.idx, null);
      continue;
    }
    const parts = new Map<number, { idx: number[]; used: number[]; vertices: Map<number,number> }>();
    for (let t = 0; t < piece.idx.length/3; t++) {
      if (piece.back && piece.back[t] >= 0 && it.hidden?.[piece.back[t]]) continue;
      const slot = slots?.[t] ?? 0;
      let part = parts.get(slot);
      if (!part) parts.set(slot, part = {idx: [], used: [], vertices: new Map()});
      for (let k=0; k<3; k++) {
        const v = piece.idx[t*3+k];
        let index = part.vertices.get(v);
        if (index === undefined) part.vertices.set(v,index = part.used.push(v)-1);
        part.idx.push(index);
      }
    }
    for (const [slot,part] of parts) append(slot,part.idx,part.used);
  }
  return [...batches].sort(([a],[b]) => a-b).map(([slot, list]) =>
    emitBatch(kit.skins?.[slot]?.material ?? kit.material, role, name, list));
}

function emitBatch(material: THREE.Material, role: KitRole, name: string, list: Draw[]) {
  let nv = 0;
  let ni = 0;
  for (const it of list) {
    nv += it.used ? it.used.length : it.piece.pos.length / 3;
    ni += it.idx.length;
  }
  const P = new Float32Array(nv * 3);
  const N = new Float32Array(nv * 3);
  const U = new Float32Array(nv * 2);
  const C = new Float32Array(nv * 3);
  const I = new Uint32Array(ni);
  // Which season colour each corner takes (leaf pieces only; see kitColour)
  const S = LEAF_ROLES.has(role) ? new Float32Array(nv) : null;
  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  let vo = 0;
  let io = 0;
  let count = 0;
  for (const { piece, m, tint, idx, used, shade } of list) {
    nm.getNormalMatrix(m);
    const n = used ? used.length : piece.pos.length / 3;
    for (let i = 0; i < n; i++) {
      const from = used ? used[i] : i;
      v.fromArray(piece.pos, from * 3).applyMatrix4(m).toArray(P, (vo + i) * 3);
      v.fromArray(piece.nor, from * 3).applyMatrix3(nm).normalize().toArray(N, (vo + i) * 3);
      U[(vo + i) * 2] = piece.uv[from * 2];
      U[(vo + i) * 2 + 1] = piece.uv[from * 2 + 1];
      for (let k = 0; k < 3; k++) C[(vo + i) * 3 + k] = piece.col[from * 3 + k] * tint[k];
    }
    for (let i = 0; i < idx.length; i++) I[io + i] = vo + idx[i];
    // Golden ratio steps: even a few pieces get a spread of the colours
    S?.fill(shade ?? (count++ * 0.618034 + 0.13) % 1, vo, vo + n);
    vo += n;
    io += idx.length;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setIndex(new THREE.BufferAttribute(I, 1));
  if (S) leafShade.set(g, S);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, material);
  mesh.name = name;
  return mesh;
}

/* ------------------------------------------------------------ backs that are never seen */

/** Directions spread evenly over the sphere, to look at a sheet from. */
const LOOKS = Array.from({ length: 48 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 48;
  const r = Math.sqrt(1 - y * y);
  return new THREE.Vector3(Math.cos(i * 2.39996) * r, y, Math.sin(i * 2.39996) * r);
});

/** A set of triangles (9 numbers each) with a ball around them. */
interface Soup {
  tri: ArrayLike<number>;
  sphere: THREE.Sphere;
}

/** Does the ray meet any of them, from either side? */
function meets(soup: Soup, o: THREE.Vector3, d: THREE.Vector3): boolean {
  const cx = soup.sphere.center.x - o.x, cy = soup.sphere.center.y - o.y, cz = soup.sphere.center.z - o.z;
  const along = cx * d.x + cy * d.y + cz * d.z;
  const r2 = soup.sphere.radius * soup.sphere.radius;
  const c2 = cx * cx + cy * cy + cz * cz;
  if (c2 > r2 && (along < 0 || c2 - along * along > r2)) return false;
  const t = soup.tri;
  for (let i = 0; i < t.length; i += 9) {
    const ax = t[i], ay = t[i + 1], az = t[i + 2];
    const ux = t[i + 3] - ax, uy = t[i + 4] - ay, uz = t[i + 5] - az;
    const vx = t[i + 6] - ax, vy = t[i + 7] - ay, vz = t[i + 8] - az;
    const px = d.y * vz - d.z * vy, py = d.z * vx - d.x * vz, pz = d.x * vy - d.y * vx;
    const det = ux * px + uy * py + uz * pz;
    if (det > -1e-12 && det < 1e-12) continue;
    const sx = o.x - ax, sy = o.y - ay, sz = o.z - az;
    const u = (sx * px + sy * py + sz * pz) / det;
    if (u < 0 || u > 1) continue;
    const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux;
    const v = (d.x * qx + d.y * qy + d.z * qz) / det;
    if (v < 0 || u + v > 1) continue;
    if ((vx * qx + vy * qy + vz * qz) / det > 1e-4) return true;
  }
  return false;
}

/**
 * Per triangle of a piece: 1 when at most `share` of the lines of sight to its back get past the
 * piece's own triangles (wherever it is put, they stay round it). Looked at from all round, also
 * from below, from four points of each face.
 */
function unseenBacks(p: KitPiece, share: number): Uint8Array {
  const out = new Uint8Array(p.idx.length / 3);
  const tri = new Float32Array(p.idx.length * 3);
  p.idx.forEach((v, i) => tri.set(p.pos.subarray(v * 3, v * 3 + 3), i * 3));
  const soup = { tri, sphere: new THREE.Box3(p.min, p.max).getBoundingSphere(new THREE.Sphere()) };
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const back = new THREE.Vector3(), mid = new THREE.Vector3();
  const from = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const corners = [a, b, c];
  for (let t = 0; t < out.length; t++) {
    corners.forEach((v, k) => v.fromArray(p.pos, p.idx[t * 3 + k] * 3));
    back.subVectors(c, a).cross(mid.subVectors(b, a)).normalize();
    mid.copy(a).add(b).add(c).divideScalar(3);
    from.forEach((f, k) => f.copy(mid).lerp(k ? corners[k - 1] : mid, 0.7).addScaledVector(back, 1e-3));
    const looks = LOOKS.filter((d) => d.dot(back) >= 0.12);
    let spare = Math.floor(share * looks.length * from.length);
    out[t] = looks.every((d) => from.every((f) => meets(soup, f, d) || spare-- > 0)) ? 1 : 0;
  }
  return out;
}

/** The same, worked out once for each piece and share. */
const unseenCache = new WeakMap<KitPiece, Map<number, Uint8Array>>();
export function unseenOf(p: KitPiece, share: number): Uint8Array {
  let per = unseenCache.get(p);
  if (!per) unseenCache.set(p, (per = new Map()));
  let hit = per.get(share);
  if (!hit) per.set(share, (hit = unseenBacks(p, share)));
  return hit;
}

/**
 * A lighter clump for the middle distance: about half of its leaves, the outer ones first, each a
 * little larger so the crown stays as full. The stalks inside go; other closed parts stay.
 */
const thinCache = new WeakMap<KitPiece, KitPiece>();
export function thinOf(p: KitPiece): KitPiece {
  if (p.lods?.[1]) return p.lods[1];
  if (p.cards) return thinCards(p);
  let hit = thinCache.get(p);
  if (hit) return hit;
  const open = openTris(p);
  const ids = new Map<string, number>();
  const at = Int32Array.from({ length: p.pos.length / 3 }, (_, i) => {
    const key = `${Math.round(p.pos[i * 3] * 1e4)},${Math.round(p.pos[i * 3 + 1] * 1e4)},${Math.round(p.pos[i * 3 + 2] * 1e4)}`;
    let id = ids.get(key);
    if (id === undefined) ids.set(key, (id = ids.size));
    return id;
  });
  const up = Int32Array.from({ length: ids.size }, (_, i) => i);
  const root = (i: number) => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  for (let t = 0; t < p.idx.length; t += 3) for (let k = 1; k < 3; k++) up[root(at[p.idx[t + k]])] = root(at[p.idx[t]]);
  const leaves = new Map<number, { tris: number[]; mid: THREE.Vector3; area: number }>();
  const tri = new THREE.Triangle();
  const c = new THREE.Vector3();
  for (let t = 0; t < open.length; t++) {
    if (!open[t]) continue;
    const key = root(at[p.idx[t * 3]]);
    let leaf = leaves.get(key);
    if (!leaf) leaves.set(key, (leaf = { tris: [], mid: new THREE.Vector3(), area: 0 }));
    tri.a.fromArray(p.pos, p.idx[t * 3] * 3);
    tri.b.fromArray(p.pos, p.idx[t * 3 + 1] * 3);
    tri.c.fromArray(p.pos, p.idx[t * 3 + 2] * 3);
    const area = tri.getArea();
    leaf.tris.push(t);
    leaf.mid.addScaledVector(tri.getMidpoint(c), area);
    leaf.area += area;
  }
  if (leaves.size < 8) {
    thinCache.set(p, p);
    return p;
  }
  const half = p.max.clone().sub(p.min).multiplyScalar(0.5).max(new THREE.Vector3(1e-3, 1e-3, 1e-3));
  const centre = p.min.clone().add(p.max).multiplyScalar(0.5);
  // Outer leaves make the outline; a little of chance keeps the thinning from being a shell
  const list = [...leaves.values()].map((l, i) => {
    l.mid.divideScalar(l.area || 1);
    const out = c.copy(l.mid).sub(centre).divide(half).length();
    return { ...l, rank: out + 0.6 * (Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1) };
  });
  list.sort((a, b) => b.rank - a.rank);
  const keep = list.slice(0, Math.ceil(list.length * 0.5));
  const P: number[] = [];
  const N: number[] = [];
  const U: number[] = [];
  const C: number[] = [];
  const I: number[] = [];
  const M: number[] = [];
  const put = (t: number, mid: THREE.Vector3 | null) => {
    for (let k = 0; k < 3; k++) {
      const v = p.idx[t * 3 + k];
      for (let j = 0; j < 3; j++) P.push(mid ? mid.getComponent(j) + (p.pos[v * 3 + j] - mid.getComponent(j)) * 1.28 : p.pos[v * 3 + j]);
      N.push(p.nor[v * 3], p.nor[v * 3 + 1], p.nor[v * 3 + 2]);
      U.push(p.uv[v * 2], p.uv[v * 2 + 1]);
      C.push(p.col[v * 3], p.col[v * 3 + 1], p.col[v * 3 + 2]);
      I.push(I.length);
    }
    M.push(p.maps?.[t] ?? 0);
  };
  for (const l of keep) for (const t of l.tris) put(t, l.mid);
  // Closed parts: the bigger ones (the dark middle of a tuft of leaves) stay, thin stalks go
  const solid = new Map<number, { tris: number[]; box: THREE.Box3 }>();
  for (let t = 0; t < open.length; t++) {
    if (open[t]) continue;
    const key = root(at[p.idx[t * 3]]);
    let part = solid.get(key);
    if (!part) solid.set(key, (part = { tris: [], box: new THREE.Box3() }));
    part.tris.push(t);
    for (let k = 0; k < 3; k++) part.box.expandByPoint(c.fromArray(p.pos, p.idx[t * 3 + k] * 3));
  }
  for (const part of solid.values()) if (part.tris.length > 12) for (const t of part.tris) put(t, null);
  hit = { ...p, pos: Float32Array.from(P), nor: Float32Array.from(N), uv: Float32Array.from(U), col: Float32Array.from(C), idx: Uint32Array.from(I), maps: Uint16Array.from(M), tris: I.length / 3 };
  thinCache.set(p, hit);
  return hit;
}

/* ------------------------------------------------------------ colours from the atlas */

export interface Face {
  slot: number;
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  area: number;
  u: number;
  v: number;
  col: [number, number, number];
}

/** The atlas's texels as [r, g, b, a], or null when the image cannot be read. */
const texelCache = new WeakMap<THREE.Texture, ((u: number, v: number) => number[]) | null>();
export function texelsOf(tex: THREE.Texture) {
  let f = texelCache.get(tex);
  if (f !== undefined) return f;
  f = null;
  try {
    const img = tex.image as ImageBitmap;
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const x = c.getContext('2d', { willReadFrequently: true })!;
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    const wrap = (t: number) => t - Math.floor(t);
    f = (u, v) => {
      const at = (Math.min(c.height - 1, Math.floor(wrap(v) * c.height)) * c.width + Math.min(c.width - 1, Math.floor(wrap(u) * c.width))) * 4;
      return [d[at], d[at + 1], d[at + 2], d[at + 3]];
    };
  } catch {
    // unreadable image: treat everything as opaque
  }
  texelCache.set(tex, f);
  return f;
}

/** Faces of a piece, each with a point of its texture, its height, facing and size. */
export function facesOf(kit: PlantKit, p: KitPiece): Face[] {
  const tri = new THREE.Triangle();
  const n = new THREE.Vector3();
  const c = new THREE.Vector3();
  const out: Face[] = [];

  for (let i = 0; i < p.idx.length; i += 3) {
    const [a, b, d] = [p.idx[i], p.idx[i + 1], p.idx[i + 2]];
    tri.a.fromArray(p.pos, a * 3);
    tri.b.fromArray(p.pos, b * 3);
    tri.c.fromArray(p.pos, d * 3);
    const area = tri.getArea();
    if (!(area > 0)) continue;
    const u = (p.uv[a * 2] + p.uv[b * 2] + p.uv[d * 2]) / 3;
    const v = (p.uv[a * 2 + 1] + p.uv[b * 2 + 1] + p.uv[d * 2 + 1]) / 3;
    const slot = p.slots?.[i/3] ?? 0;
    const skin = kit.skins?.[slot];
    const texel = skin?.atlas && skin.material.alphaTest > 0 ? texelsOf(skin.atlas) : null;
    if (texel && texel(u, v)[3] / 255 < skin.material.alphaTest) continue;
    tri.getNormal(n);
    tri.getMidpoint(c);
    out.push({ slot, x: c.x, y: c.y, z: c.z, nx: n.x, ny: n.y, nz: n.z, area, u, v, col: [p.col[a * 3], p.col[a * 3 + 1], p.col[a * 3 + 2]] });
  }
  return out;
}

/** How light an atlas texel is, 0..1 (1 when the image cannot be read). */
export function lumOf(f: Face, texel: ((u: number, v: number) => number[]) | null) {
  const c = texel ? texel(f.u, f.v) : [255, 255, 255];
  return (0.3 * c[0] * f.col[0] + 0.55 * c[1] * f.col[1] + 0.15 * c[2] * f.col[2]) / 255;
}

/** The kit trunk's faces, and the alike lists made of them so far (roles can change: kept by rev). */
interface TrunkPool {
  rev: number;
  pool: { f: Face; h: number; lum: number }[];
  total: number;
  alike: Map<string, TrunkPool['pool']>;
}
const trunkPools = new WeakMap<PlantKit, TrunkPool>();
export function trunkSlot(kit: PlantKit) {
  return (piecesOf(kit,'trunk')[0] ?? piecesOf(kit,'segment')[0])?.slots?.[0] ?? 0;
}
function trunkPool(kit: PlantKit): TrunkPool {
  let hit = trunkPools.get(kit);
  if (hit && hit.rev === kit.rev) return hit;
  const slot = trunkSlot(kit);
  const texture = kit.skins[slot].atlas;
  const texel = texture ? texelsOf(texture) : null;
  const pool = [...piecesOf(kit, 'trunk'), ...piecesOf(kit, 'segment')].flatMap((p) => {
    const height = Math.max(1e-3, p.max.y);
    return facesOf(kit, p).filter(f => f.slot === slot).map((f) => ({ f, h: THREE.MathUtils.clamp(f.y / height, 0, 1), lum: lumOf(f, texel) }));
  });
  hit = { rev: kit.rev, pool, total: pool.reduce((t, p) => t + p.f.area, 0), alike: new Map() };
  trunkPools.set(kit, hit);
  return hit;
}

/**
 * Colours a generated trunk from the atlas. A kit's trunk is painted by the way its planes face (light
 * on one side and on top, dark and cool on the other) and by height, so each facet takes the colour
 * the kit's own trunk has on faces that look the same way at the same height. Which of the alike faces
 * it takes follows the facet's stripe (one value along a side of a limb, when the mesh says so), so
 * the variation runs up the wood in streaks instead of patches.
 */
export function paintTrunk(kit: PlantKit, geo: THREE.BufferGeometry, seed: number): THREE.BufferGeometry | null {
  const { pool, total, alike } = trunkPool(kit);
  if (!pool.length) return null;
  const stripes = geo.userData.stripe as Float32Array | undefined;
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.userData = {};
  const pos = g.attributes.position;
  const n = pos.count;
  const U = new Float32Array(n * 2);
  const C = new Float32Array(n * 3);
  let top = 1e-3;
  for (let i = 0; i < n; i++) top = Math.max(top, pos.getY(i));
  const tri = new THREE.Triangle();
  const nv = new THREE.Vector3();
  const mid = new THREE.Vector3();
  // Faces alike in facing and height, dark to light: a share of the bark big enough to hold a few tones
  const near = (x: number, y: number, z: number, h: number) => {
    const key = `${x},${y},${z},${h}`;
    let list = alike.get(key);
    if (!list) {
      const nx = x / 4, ny = y / 4, nz = z / 4;
      const l = Math.hypot(nx, ny, nz) || 1;
      const score = pool
        .map((p) => ({ p, s: (p.f.nx * nx + p.f.ny * ny + p.f.nz * nz) / l - 0.35 * Math.abs(p.h - h / 5) }))
        .sort((a, b) => b.s - a.s);
      let area = 0;
      let k = 0;
      while (k < score.length && (area < total * 0.05 || k < 7)) area += score[k++].p.f.area;
      list = score.slice(0, k).map((e) => e.p).sort((a, b) => a.lum - b.lum);
      alike.set(key, list);
    }
    return list;
  };
  const next = new THREE.Vector3();
  const normalOf = (i: number, to: THREE.Vector3) => {
    tri.a.fromBufferAttribute(pos, i);
    tri.b.fromBufferAttribute(pos, i + 1);
    tri.c.fromBufferAttribute(pos, i + 2);
    return tri.getNormal(to);
  };
  const corners = (i: number) => [0, 1, 2].map((k) => `${pos.getX(i + k).toFixed(4)},${pos.getY(i + k).toFixed(4)},${pos.getZ(i + k).toFixed(4)}`);
  for (let i = 0; i + 2 < n; ) {
    let size = 3;
    normalOf(i, nv);
    tri.getMidpoint(mid);
    // Two triangles that share an edge and hardly bend between them are one facet
    if (i + 5 < n && normalOf(i + 3, next).dot(nv) > 0.82) {
      const a = corners(i);
      if (corners(i + 3).filter((c) => a.includes(c)).length === 2) {
        size = 6;
        nv.add(next).normalize();
      }
    }
    const stripe =
      stripes?.[i / 3] ??
      Math.abs(Math.sin(Math.floor(mid.x * 3) * 12.9898 + Math.floor(mid.y * 1.6) * 78.233 + Math.floor(mid.z * 3) * 37.719 + seed * 0.137) * 43758.5453) % 1;
    const list = near(Math.round(nv.x * 4), Math.round(nv.y * 4), Math.round(nv.z * 4), Math.round(THREE.MathUtils.clamp(mid.y / top, 0, 1) * 5));
    const want = THREE.MathUtils.clamp(0.52 + (stripe - 0.5) * 0.5, 0, 1) * list.reduce((t, p) => t + p.f.area, 0);
    let at = 0;
    for (let sum = list[0].f.area; sum < want && at < list.length - 1; sum += list[++at].f.area);
    const { f } = list[at];
    for (let k = i; k < i + size; k++) {
      U[k * 2] = f.u;
      U[k * 2 + 1] = f.v;
      C.set(f.col, k * 3);
    }
    i += size;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  return g;
}

/* ------------------------------------------------------------ rock colours */

interface Swatch extends FacetPaint {
  ny: number;
  /** Height on its own rock, 0..1 */
  h: number;
  /** The colour seen there */
  rgb: [number, number, number];
}

/** The height range of the connected part each triangle belongs to (a cluster piece is many rocks). */
function partHeights(p: KitPiece): [number, number][] {
  const ids = new Map<string, number>();
  const at = new Int32Array(p.pos.length / 3);
  for (let i = 0; i < at.length; i++) {
    const key = `${Math.round(p.pos[i * 3] * 1e4)},${Math.round(p.pos[i * 3 + 1] * 1e4)},${Math.round(p.pos[i * 3 + 2] * 1e4)}`;
    let id = ids.get(key);
    if (id === undefined) ids.set(key, (id = ids.size));
    at[i] = id;
  }
  const up = Int32Array.from({ length: ids.size }, (_, i) => i);
  const root = (i: number) => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  for (let t = 0; t < p.idx.length; t += 3) for (let k = 1; k < 3; k++) up[root(at[p.idx[t + k]])] = root(at[p.idx[t]]);
  const span = new Map<number, [number, number]>();
  for (let i = 0; i < p.idx.length; i++) {
    const r = root(at[p.idx[i]]);
    const y = p.pos[p.idx[i] * 3 + 1];
    const s = span.get(r);
    if (!s) span.set(r, [y, y]);
    else (s[0] = Math.min(s[0], y)), (s[1] = Math.max(s[1], y));
  }
  return Array.from({ length: p.idx.length / 3 }, (_, t) => span.get(root(at[p.idx[t * 3]]))!);
}

/**
 * The atlas point to use for a facet that faces `ny` at height `h`: one of the kit faces alike in both,
 * whose colour is typical of them. A kit's painted variation from face to face is not dealt out at
 * random, which would look like patchwork.
 */
function chooser(pool: Swatch[]) {
  const near = new Map<string, Swatch[]>();
  const k = Math.min(pool.length, Math.max(9, Math.min(41, Math.round(pool.length * 0.05))));
  return (ny: number, h: number, pick: number): FacetPaint => {
    const a = Math.round(ny * 8) / 8;
    const b = Math.round(h * 8) / 8;
    const key = `${a},${b}`;
    let list = near.get(key);
    if (!list) {
      const far = (s: Swatch) => (s.ny - a) ** 2 + 0.7 * (s.h - b) ** 2;
      const alike = [...pool].sort((x, y) => far(x) - far(y)).slice(0, k);
      const mid = [0, 1, 2].map((c) => alike.map((s) => s.rgb[c]).sort((x, y) => x - y)[alike.length >> 1]);
      const off = (s: Swatch) => (s.rgb[0] - mid[0]) ** 2 + (s.rgb[1] - mid[1]) ** 2 + (s.rgb[2] - mid[2]) ** 2;
      // The few closest to the middle colour, for a little difference between neighbours
      list = alike.sort((x, y) => off(x) - off(y)).slice(0, 4);
      near.set(key, list);
    }
    return list[Math.min(list.length - 1, Math.floor(pick * list.length))];
  };
}

export interface RockSkin {
  material: THREE.MeshStandardMaterial;
  paint: RockPainter;
}

const rockCache = new WeakMap<PlantKit, { rev: number; skin: RockSkin | null }>();

/** What generated rocks are drawn with: the atlas of the kit's rock pieces and where to sample it. */
export function rockSkin(kit: PlantKit): RockSkin | null {
  const hit = rockCache.get(kit);
  if (hit && hit.rev === kit.rev) return hit.skin;
  const rocks = piecesOf(kit, 'rock');
  const mosses = piecesOf(kit, 'moss');
  let skin: RockSkin | null = null;
  if (rocks.length) {
    // The texture most of the rock and moss surface was made with
    const uses = kit.maps.map(() => 0);
    for (const p of [...rocks, ...mosses]) for (const m of p.maps) uses[m]++;
    const map = uses.indexOf(Math.max(0, ...uses));
    const source = kit.maps[map]?.source.uuid || '';
    let own = kit.skins.find((s) => s.source === source);
    if (!own) {
      const atlas = atlasCopy(kit.maps[map]);
      const material = kit.material.clone();
      material.map = atlas;
      material.alphaTest = 0;
      own = { material, atlas, source };
      kit.skins.push(own);
    }
    const texel = own.atlas ? texelsOf(own.atlas) : null;
    const rockPool: Swatch[] = [];
    const mossPool: Swatch[] = [];
    const green: Swatch[] = [];
    const tri = new THREE.Triangle();
    const n = new THREE.Vector3();
    for (const [pieces, isMoss] of [[rocks, false], [mosses, true]] as [KitPiece[], boolean][]) {
      for (const p of pieces) {
        const spans = partHeights(p);
        const areas: number[] = [];
        for (let t = 0; t < p.idx.length / 3; t++) {
          tri.a.fromArray(p.pos, p.idx[t * 3] * 3);
          tri.b.fromArray(p.pos, p.idx[t * 3 + 1] * 3);
          tri.c.fromArray(p.pos, p.idx[t * 3 + 2] * 3);
          areas.push(tri.getArea());
        }
        // Slivers are left out: their middle may sit on the edge of a texture island
        const least = [...areas].sort((a, b) => a - b)[areas.length >> 1] * 0.2;
        for (let t = 0; t < areas.length; t++) {
          if (!(areas[t] > least) || p.maps[t] !== map) continue;
          const v = [p.idx[t * 3], p.idx[t * 3 + 1], p.idx[t * 3 + 2]];
          tri.a.fromArray(p.pos, v[0] * 3);
          tri.b.fromArray(p.pos, v[1] * 3);
          tri.c.fromArray(p.pos, v[2] * 3);
          tri.getNormal(n);
          const [lo, hi] = spans[t];
          const u = (p.uv[v[0] * 2] + p.uv[v[1] * 2] + p.uv[v[2] * 2]) / 3;
          const w = (p.uv[v[0] * 2 + 1] + p.uv[v[1] * 2 + 1] + p.uv[v[2] * 2 + 1]) / 3;
          const col: [number, number, number] = [p.col[v[0] * 3], p.col[v[0] * 3 + 1], p.col[v[0] * 3 + 2]];
          const c = texel ? texel(u, w) : [255, 255, 255];
          const [r, g, b] = [c[0] * col[0], c[1] * col[1], c[2] * col[2]];
          const s: Swatch = { ny: n.y, h: ((tri.a.y + tri.b.y + tri.c.y) / 3 - lo) / Math.max(1e-4, hi - lo), u, v: w, col, rgb: [r, g, b] };
          // Moss painted or laid on a rock piece is green: it belongs to the moss
          if (isMoss) mossPool.push(s);
          else if (g > r * 0.92 && g > b * 1.4) green.push(s);
          else rockPool.push(s);
        }
      }
    }
    const moss = [...mossPool, ...green];
    const stone = rockPool.length ? rockPool : green;
    // The kit's own two tones of moss: its darker and its lighter half
    moss.sort((a, b) => a.rgb[0] + a.rgb[1] + a.rgb[2] - (b.rgb[0] + b.rgb[1] + b.rgb[2]));
    const half = Math.ceil(moss.length / 2);
    const dark = moss.length ? chooser(moss.slice(0, half)) : null;
    const light = moss.length > 1 ? chooser(moss.slice(half)) : dark;
    const tones = dark && light ? (ny: number, h: number, pick: number, deep: boolean) => (deep ? dark : light)(ny, h, pick) : null;
    if (stone.length) skin = { material: own.material, paint: { rock: chooser(stone), moss: tones } };
  }
  rockCache.set(kit, { rev: kit.rev, skin });
  return skin;
}

/** A cheap stand-in for a clump: a faceted ball of its size, coloured from its outermost leaves. */
const proxyCache = new WeakMap<KitPiece, KitPiece>();
export function proxyOf(kit: PlantKit, p: KitPiece): KitPiece {
  if (p.lods?.[2]) return p.lods[2];
  if (p.cards) return thinCards(thinOf(p));
  let hit = proxyCache.get(p);
  if (hit) return hit;
  const detail = p.tris >= 200 ? 1 : 0;
  if (p.tris <= 20) return p;
  const ico = new THREE.IcosahedronGeometry(1, detail);
  const at = ico.attributes.position;
  const centre = p.min.clone().add(p.max).multiplyScalar(0.5);
  const half = p.max.clone().sub(p.min).multiplyScalar(0.5);
  const faces = facesOf(kit, p);
  const n = at.count;
  const P = new Float32Array(n * 3);
  const N = new Float32Array(n * 3);
  const U = new Float32Array(n * 2);
  const C = new Float32Array(n * 3).fill(1);
  const u = new THREE.Vector3();
  const tri = new THREE.Triangle();
  const nv = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    u.fromBufferAttribute(at, i);
    // Lumpy, but the same for every copy of a shared corner
    const h = Math.abs(Math.sin(u.x * 12.9898 + u.y * 78.233 + u.z * 37.719) * 43758.5453) % 1;
    u.multiply(half).multiplyScalar(0.74 + 0.24 * h).add(centre).toArray(P, i * 3);
  }
  for (let i = 0; i < n; i += 3) {
    tri.a.fromArray(P, i * 3);
    tri.b.fromArray(P, i * 3 + 3);
    tri.c.fromArray(P, i * 3 + 6);
    tri.getNormal(nv);
    tri.getMidpoint(c);
    let best: Face | null = null;
    let bd = Infinity;
    for (const f of faces) {
      const d = (f.x - c.x) ** 2 + (f.y - c.y) ** 2 + (f.z - c.z) ** 2;
      if (d < bd) (bd = d), (best = f);
    }
    for (let k = i; k < i + 3; k++) {
      nv.toArray(N, k * 3);
      if (best) {
        U[k * 2] = best.u;
        U[k * 2 + 1] = best.v;
        C.set(best.col, k * 3);
      }
    }
  }
  ico.dispose();
  hit = { ...p, pos: P, nor: N, uv: U, col: C, idx: Uint32Array.from({ length: n }, (_, i) => i), tris: n / 3 };
  proxyCache.set(p, hit);
  return hit;
}

/** An 8 triangle ball with the colour of a fruit, for the far level of detail. */
const pipCache = new WeakMap<KitPiece, KitPiece>();
export function pipOf(kit: PlantKit, p: KitPiece): KitPiece {
  if (p.cards) return p;
  let hit = pipCache.get(p);
  if (hit) return hit;
  const oct = new THREE.OctahedronGeometry(1, 0);
  const at = oct.attributes.position;
  const centre = p.min.clone().add(p.max).multiplyScalar(0.5);
  const half = p.max.clone().sub(p.min).multiplyScalar(0.5);
  const faces = facesOf(kit, p).sort((a, b) => b.area - a.area);
  const f = faces[0];
  const n = at.count;
  const P = new Float32Array(n * 3);
  const N = new Float32Array(n * 3);
  const U = new Float32Array(n * 2);
  const C = new Float32Array(n * 3).fill(1);
  const u = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    u.fromBufferAttribute(at, i).toArray(N, i * 3);
    u.multiply(half).add(centre).toArray(P, i * 3);
    if (f) {
      U[i * 2] = f.u;
      U[i * 2 + 1] = f.v;
      C.set(f.col, i * 3);
    }
  }
  oct.dispose();
  hit = { ...p, pos: P, nor: N, uv: U, col: C, idx: Uint32Array.from({ length: n }, (_, i) => i), tris: n / 3 };
  pipCache.set(p, hit);
  return hit;
}

/* ------------------------------------------------------------ surfaces of the placed clumps */

/** One placed clump as world space triangles, for hanging fruit and laying blossoms on it. */
export interface Body {
  tri: Float32Array;
  /** Running total of triangle areas, to pick points evenly */
  cum: Float32Array;
  box: THREE.Box3;
  sphere: THREE.Sphere;
  centre: THREE.Vector3;
}

export function bodyOf(it: Inst): Body {
  const { piece: p, m } = it;
  const tri = new Float32Array(p.idx.length * 3);
  const cum = new Float32Array(p.idx.length / 3);
  const box = new THREE.Box3();
  const t = new THREE.Triangle();
  const v = [t.a, t.b, t.c];
  let area = 0;
  for (let i = 0; i < p.idx.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      v[k].fromArray(p.pos, p.idx[i + k] * 3).applyMatrix4(m);
      v[k].toArray(tri, (i + k) * 3);
      box.expandByPoint(v[k]);
    }
    area += t.getArea();
    cum[i / 3] = area;
  }
  return { tri, cum, box, sphere: box.getBoundingSphere(new THREE.Sphere()), centre: p.mid.clone().applyMatrix4(m) };
}

const _ray = new THREE.Ray();
const _tri = new THREE.Triangle();
const _hit = new THREE.Vector3();

/** Is anything of the clumps along this ray? */
export function blocked(bodies: Body[], o: THREE.Vector3, d: THREE.Vector3, far = Infinity): boolean {
  _ray.set(o, d);
  for (const b of bodies) {
    if (!_ray.intersectsSphere(b.sphere) || b.sphere.center.distanceTo(o) - b.sphere.radius > far) continue;
    for (let i = 0; i < b.tri.length; i += 9) {
      _tri.a.fromArray(b.tri, i);
      _tri.b.fromArray(b.tri, i + 3);
      _tri.c.fromArray(b.tri, i + 6);
      if (_ray.intersectTriangle(_tri.a, _tri.b, _tri.c, false, _hit) && _hit.distanceTo(o) <= far) return true;
    }
  }
  return false;
}

/** The first point of the clumps that a ray meets, or null. */
function firstHit(bodies: Body[], o: THREE.Vector3, d: THREE.Vector3): THREE.Vector3 | null {
  _ray.set(o, d);
  let best: THREE.Vector3 | null = null;
  let near = Infinity;
  for (const b of bodies) {
    if (!_ray.intersectsSphere(b.sphere) || b.sphere.center.distanceTo(o) - b.sphere.radius > near) continue;
    for (let i = 0; i < b.tri.length; i += 9) {
      _tri.a.fromArray(b.tri, i);
      _tri.b.fromArray(b.tri, i + 3);
      _tri.c.fromArray(b.tri, i + 6);
      if (!_ray.intersectTriangle(_tri.a, _tri.b, _tri.c, false, _hit)) continue;
      const dist = _hit.distanceTo(o);
      if (dist < near) (near = dist), (best = (best || new THREE.Vector3()).copy(_hit));
    }
  }
  return best;
}

/** Is any leaf within r of p? */
export function crowded(bodies: Body[], p: THREE.Vector3, r: number): boolean {
  for (const b of bodies) {
    if (b.sphere.center.distanceTo(p) > b.sphere.radius + r) continue;
    for (let i = 0; i < b.tri.length; i += 9) {
      _tri.a.fromArray(b.tri, i);
      _tri.b.fromArray(b.tri, i + 3);
      _tri.c.fromArray(b.tri, i + 6);
      if (_tri.closestPointToPoint(p, _hit).distanceTo(p) < r) return true;
    }
  }
  return false;
}

/** A random point of a clump's surface and the normal of the face it is on. */
export function sample(b: Body, r: Rand, p: THREE.Vector3, n: THREE.Vector3) {
  const at = r.next() * b.cum[b.cum.length - 1];
  let lo = 0;
  let hi = b.cum.length - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (b.cum[m] < at) lo = m + 1;
    else hi = m;
  }
  _tri.a.fromArray(b.tri, lo * 9);
  _tri.b.fromArray(b.tri, lo * 9 + 3);
  _tri.c.fromArray(b.tri, lo * 9 + 6);
  let u = r.next();
  let v = r.next();
  if (u + v > 1) (u = 1 - u), (v = 1 - v);
  p.copy(_tri.a).multiplyScalar(1 - u - v).addScaledVector(_tri.b, u).addScaledVector(_tri.c, v);
  _tri.getNormal(n);
}

/* ------------------------------------------------------------ tree */

/** A branch segment with its radii: fruit and blossoms keep clear of the wood. */
export interface KitWood {
  a: THREE.Vector3;
  b: THREE.Vector3;
  ra: number;
  rb: number;
}

export interface KitTreeOptions {
  seed: number;
  lod: number;
  /** Where the clumps go: branch ends and points along the outer branches */
  anchors: THREE.Vector3[];
  crownNormals?: number;
  wood: KitWood[];
  /** Horizontal half width a clump of average size gets, in metres */
  radius: number;
  /** Above 0: the crown is laid out already (one clump per anchor) and pieces keep their modelled size times this */
  native: number;
  /** Size variation between clumps */
  vary: number;
  clumpSize: number;
  triangleTarget?: number;
  fruit: number;
  fruitSize: number;
  blossom: number;
  blossomSize: number;
  tint: number;
}

export const halfWidth = (p: KitPiece) => Math.max(p.max.x - p.min.x, p.max.z - p.min.z) / 2;

export const meanHalf = (clumps: KitPiece[]) => clumps.reduce((t, p) => t + halfWidth(p), 0) / Math.max(1, clumps.length);

/** Half width of an average leaf clump, as modelled. */
export const clumpHalfWidth = (kit: PlantKit) => meanHalf(piecesOf(kit, 'clump'));

/** How much the kit's pieces are scaled: as modelled for a laid out crown, else an average clump gets the asked radius. */
function kitScale(clumps: KitPiece[], o: KitTreeOptions) {
  return o.native > 0 ? o.native : o.radius / Math.max(1e-4, meanHalf(clumps));
}

function placeClumps(kit: PlantKit, o: KitTreeOptions): Inst[] {
  const pieces = piecesOf(kit, 'clump');
  const light = [...pieces].sort((a, b) => a.tris - b.tris).slice(0, Math.ceil(pieces.length / 2));
  const k = kitScale(pieces, o);
  const r = rand(seedOf(o.seed, 11));
  const tr = rand(seedOf(o.seed, 13));
  const mid = new THREE.Vector3();
  for (const a of o.anchors) mid.add(a);
  mid.divideScalar(Math.max(1, o.anchors.length));
  let lo = Infinity;
  let hi = -Infinity;
  for (const a of o.anchors) (lo = Math.min(lo, a.y)), (hi = Math.max(hi, a.y));
  const off = Math.floor(r.next() * pieces.length);
  return o.anchors.map((a, i) => {
    // The top of a crown filled by branch ends takes the lighter pieces
    const list = !o.native && a.y > lo + (hi - lo) * 0.7 ? light : pieces;
    const piece = list[(i + off + (!o.native && r.next() < 0.3 ? 1 : 0)) % list.length];
    const s = k * o.clumpSize * (o.native ? r.range(0.94, 1.1) : 1 + r.sym() * o.vary * 0.5);
    const out = new THREE.Vector3(a.x - mid.x, 0, a.z - mid.z);
    const far = Math.min(1, out.length() / Math.max(0.3, o.radius * 2));
    if (out.lengthSq() < 1e-8) out.set(1, 0, 0);
    out.normalize();
    const tilt = r.range(0.04, 0.3) * far;
    const axis = UP.clone().addScaledVector(out, Math.tan(tilt)).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(UP, axis).multiply(new THREE.Quaternion().setFromAxisAngle(UP, r.next() * Math.PI * 2));
    // The point of the clump that sits on the branch end: low in the leaves, between stem and middle
    const floor = Math.max(0, piece.min.y);
    // A laid out crown has the branch running up to the piece's own pivot
    const attach = o.native
      ? new THREE.Vector3(0, Math.max(0, piece.max.y) * 0.04, 0)
      : new THREE.Vector3(piece.mid.x * 0.6, floor + (piece.max.y - floor) * 0.3, piece.mid.z * 0.6);
    const m = new THREE.Matrix4().compose(a, q, new THREE.Vector3(s, s, s)).multiply(new THREE.Matrix4().makeTranslation(-attach.x, -attach.y, -attach.z));
    return { piece, m, tint: tintOf(tr, o.tint), scale: s };
  });
}

function nearWood(wood: KitWood[], p: THREE.Vector3, pad: number) {
  const ab = new THREE.Vector3();
  const q = new THREE.Vector3();
  for (const w of wood) {
    ab.subVectors(w.b, w.a);
    const t = Math.max(0, Math.min(1, q.subVectors(p, w.a).dot(ab) / Math.max(1e-9, ab.lengthSq())));
    if (q.copy(w.a).addScaledVector(ab, t).distanceTo(p) < w.ra + (w.rb - w.ra) * t + pad) return true;
  }
  return false;
}

/** Takes one accepted spot from each clump in turn until there are enough or no clump has more. */
function roundRobin(n: number, count: number, r: Rand, tries: number, attempt: (body: number, r: Rand) => boolean, seed: number) {
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r.next() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const own = order.map((b) => rand(seedOf(seed, b)));
  const left = order.map(() => tries);
  let got = 0;
  for (let live = true; live && got < count; ) {
    live = false;
    for (let k = 0; k < n && got < count; k++) {
      while (left[k] > 0) {
        left[k]--;
        live = true;
        if (attempt(order[k], own[k])) {
          got++;
          break;
        }
      }
    }
  }
}

export interface Hung extends Inst {
  centre: THREE.Vector3;
  r: number;
}

/** Fruit hanging by its stalk from the underside of the clumps, mostly toward their rim. */
function placeFruit(kit: PlantKit, bodies: Body[], o: KitTreeOptions, k: number, axis: THREE.Vector3): Hung[] {
  const pieces = piecesOf(kit, 'fruit');
  const out: Hung[] = [];
  const count = Math.round(o.fruit * 5 * bodies.length);
  if (!pieces.length || count <= 0) return out;
  const tr = rand(seedOf(o.seed, 29));
  const from = new THREE.Vector3();
  roundRobin(
    bodies.length,
    count,
    rand(seedOf(o.seed, 23)),
    60,
    (bi, r) => {
      const b = bodies[bi];
      const piece = pieces[Math.floor(r.next() * pieces.length)];
      const yaw = r.next() * Math.PI * 2;
      const tilt = r.sym() * 0.16;
      const s = k * o.fruitSize * r.range(0.93, 1.07);
      // Mostly on the side away from the trunk, where it is seen
      const a = Math.atan2(b.centre.z - axis.z, b.centre.x - axis.x) + r.sym() * 2.2;
      const rad = (Math.max(b.box.max.x - b.box.min.x, b.box.max.z - b.box.min.z) / 2) * r.range(0.45, 0.85);
      // Looking up from below, the first leaf met has nothing under it: the stalk hangs from there
      from.set(b.centre.x + Math.cos(a) * rad, b.box.min.y - 1, b.centre.z + Math.sin(a) * rad);
      const p = firstHit(bodies, from, UP);
      if (!p || p.y > b.box.min.y + (b.box.max.y - b.box.min.y) * 0.55 || p.y < b.box.min.y - 0.02) return false;
      // Not from the very tip of a leaf, where it would seem to hang in the air: leaves around too
      let held = 0;
      for (let i = 0; i < 4; i++) {
        from.set(p.x + Math.cos((i * Math.PI) / 2) * 0.11 * s, p.y - 0.3 * s, p.z + Math.sin((i * Math.PI) / 2) * 0.11 * s);
        if (blocked(bodies, from, UP, 0.55 * s)) held++;
      }
      if (held < 3) return false;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, yaw, 0, 'YXZ'));
      const centre = piece.min.clone().add(piece.max).multiplyScalar(0.5 * s).applyQuaternion(q).add(p);
      const fr = ((piece.max.x - piece.min.x + (piece.max.z - piece.min.z)) / 4) * s;
      if (centre.y - (piece.max.y - piece.min.y) * 0.5 * s < 0.05) return false;
      if (out.some((f) => f.centre.distanceTo(centre) < (f.r + fr) * 1.15)) return false;
      if (nearWood(o.wood, centre, fr * 0.9)) return false;
      if (crowded(bodies, centre, fr * 0.8)) return false;
      // The top of the stalk goes a little way into the leaf it hangs from
      const m = new THREE.Matrix4().compose(p.clone().setY(p.y + 0.035 * s), q, new THREE.Vector3(s, s, s));
      out.push({ piece, m, tint: tintOf(tr, o.tint * 0.6), scale: s, centre, r: fr });
      return true;
    },
    seedOf(o.seed, 31)
  );
  return out;
}

/** The side a tree is usually seen from. */
const FRONT = new THREE.Vector3(0, 0, 1);

/** Blossoms lying on the upward and outward faces of the clumps, in tight groups of two or three. */
export function placeBlossoms(kit: PlantKit, bodies: Body[], o: KitTreeOptions, k: number, axis: THREE.Vector3): Hung[][] {
  const pieces = piecesOf(kit, 'blossom');
  const groups: Hung[][] = [];
  const count = Math.round(o.blossom * 3 * bodies.length);
  if (!pieces.length || count <= 0) return groups;
  const single = Math.min(...pieces.map(halfWidth));
  const all: Hung[] = [];
  const tr = rand(seedOf(o.seed, 43));
  const twoSided = kit.twoSided;
  const lay = (b: Body, r: Rand, piece: KitPiece, near: Hung | null): Hung | null => {
    const p = new THREE.Vector3();
    const n = new THREE.Vector3();
    sample(b, r, p, n);
    const spin = r.next() * Math.PI * 2;
    const s = k * o.blossomSize * r.range(0.85, 1.15);
    const rad = halfWidth(piece) * s;
    if (near) {
      const d = p.distanceTo(near.centre);
      if (d < (rad + near.r) * 0.72 || d > (rad + near.r) * 1.35) return null;
    }
    // Leaves are two sided: the face that points away from the middle of the clump is the outer one
    if (twoSided && n.dot(p.clone().sub(b.centre)) < 0) n.negate();
    const away = new THREE.Vector3(p.x - axis.x, 0, p.z - axis.z).normalize();
    if (!(n.y > 0.25 || (n.dot(away) > 0.5 && n.y > -0.05))) return null;
    const centre = p.clone().addScaledVector(n, 0.004 + rad * 0.06);
    if (all.some((h) => h.centre.distanceTo(centre) < (h.r + rad) * 0.72)) return null;
    if (nearWood(o.wood, centre, rad * 0.3)) return null;
    // Nothing above it: not along its own face, not toward the sky outside the tree
    if (blocked(bodies, centre, n)) return null;
    if (blocked(bodies, centre, n.clone().add(UP).add(away).normalize())) return null;
    const side = new THREE.Vector3().crossVectors(n, Math.abs(n.y) < 0.9 ? UP : new THREE.Vector3(1, 0, 0)).normalize();
    // Around its rim: nothing over it, and leaves under it on all but one side at most
    const down = n.clone().negate();
    let held = 0;
    for (let i = 0; i < 4; i++) {
      const rim = centre.clone().addScaledVector(side, rad * 0.7).addScaledVector(n, rad * 0.12);
      if (blocked(bodies, rim, n, rad * 1.4)) return null;
      if (blocked(bodies, rim, down, rad * 0.12 + single * s * 0.6)) held++;
      side.applyAxisAngle(n, Math.PI / 2);
    }
    if (held < 3) return null;
    // Turned out from the crown and to the front, where it is looked at, more than to the sky
    const face = n.clone().addScaledVector(away, 0.45).addScaledVector(FRONT, 0.35).addScaledVector(UP, 0.15).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(UP, face).multiply(new THREE.Quaternion().setFromAxisAngle(UP, spin));
    const m = new THREE.Matrix4().compose(centre, q, new THREE.Vector3(s, s, s));
    return { piece, m, tint: tintOf(tr, o.tint * 0.35), scale: s, centre, r: rad };
  };
  roundRobin(
    bodies.length,
    count,
    rand(seedOf(o.seed, 41)),
    80,
    (bi, r) => {
      const piece = pieces[Math.floor(r.next() * pieces.length)];
      // A cluster piece is already a group
      const extra = halfWidth(piece) > single * 1.5 ? 0 : 1 + Math.floor(r.next() * 2);
      const first = lay(bodies[bi], r, piece, null);
      if (!first) return false;
      // A group starts where it can be seen: on the outer side, more often than not the front one
      const out = new THREE.Vector3(first.centre.x - axis.x, 0, first.centre.z - axis.z).normalize();
      if (out.z < -0.35 && r.next() < 0.6) return false;
      const group = [first];
      all.push(first);
      for (let i = 0; i < 40 && group.length <= extra; i++) {
        const next = lay(bodies[bi], r, piece, first);
        if (next) group.push(next), all.push(next);
      }
      groups.push(group);
      return true;
    },
    seedOf(o.seed, 47)
  );
  return groups;
}

export const patchLodShare = (lod: number) => [1, 0.65, 0.4][Math.min(2,lod)];

export function omissionNote(plant: string, requested: number, placed: number, required: number, lod: number) {
  const fit = Math.ceil(required / patchLodShare(lod) / 500) * 500;
  return `Left out ${requested-placed} of ${requested} pieces. A triangle target of ${fit.toLocaleString()} fits the full ${plant}.`;
}

export function pieceCost(kit: PlantKit, it: Inst, role: KitRole) {
  if (!kit.twoSided) return it.piece.idx.length / 3;
  const sheet = sheetOf(it.piece, role);
  if (!it.hidden || !sheet.back) return sheet.idx.length / 3;
  return sheet.tris - sheet.back.reduce((n, t) => n + (t >= 0 && it.hidden![t] ? 1 : 0), 0);
}

/** Spend the triangle target on complete pieces, then decorations. Sample
 * across the placement order to avoid trimming one end of a hedge or vine row. */
export function plantBudget(kit: PlantKit, target: number) {
  let remaining = target;
  return (role: KitRole, list: Inst[], required = false, reserve = 0): Inst[] => {
    // Temporarily hold back room for a later role. Unused room stays available.
    let left = remaining - reserve;
    if (!list.length) return [];
    const costs = list.map(it => pieceCost(kit, it, role));
    const sum = costs.reduce((a, b) => a + b, 0);
    if (sum <= left) { remaining -= sum; return list; }
    const count = Math.max(1, Math.floor(list.length * left / sum));
    const selected = new Set<number>();
    const take = (i: number) => {
      if (costs[i] > left || selected.has(i)) return;
      selected.add(i);
      left -= costs[i];
    };
    for (let i = 0; i < count; i++) take(Math.floor((i + 0.5) * list.length / count));
    for (let i = 0; i < list.length; i++) take(i);
    if (required && !selected.size) {
      const cheapest = costs.indexOf(Math.min(...costs));
      selected.add(cheapest);
      left -= costs[cheapest];
    }
    remaining = left + reserve;
    return list.filter((_, i) => selected.has(i));
  };
}

/** Cull enclosed pieces first, then spread the affordable clumps over the
 * silhouette. Use the actual sheet topology, including any visible backs. */
function fitClumps(kit: PlantKit, placed: Inst[], budget: number): Inst[] {
  const bodies = placed.map(bodyOf);
  const exposed = placed.filter((_, i) => {
    const others = bodies.filter((_, j) => i !== j);
    const b = bodies[i];
    return LOOKS.some(dir => {
      const start = b.centre.clone().addScaledVector(dir, b.sphere.radius * 0.45);
      return !blocked(others, start, dir);
    });
  });
  const pool = exposed.length ? exposed : placed;
  const cost = (it: Inst) => pieceCost(kit, it, 'clump');
  if (pool.reduce((n, it) => n + cost(it), 0) <= budget) return pool;
  const centres = pool.map(it => it.piece.mid.clone().applyMatrix4(it.m));
  const nearest = centres.map(() => Infinity);
  const keep: Inst[] = [];
  let remaining = budget;
  while (remaining > 0) {
    let pick = -1;
    for (let i = 0; i < pool.length; i++) {
      if (nearest[i] <= 0 || cost(pool[i]) > remaining) continue;
      if (pick < 0 || (keep.length ? nearest[i] > nearest[pick] : centres[i].y > centres[pick].y)) pick = i;
    }
    if (pick < 0) break;
    keep.push(pool[pick]);
    remaining -= cost(pool[pick]);
    centres.forEach((v, i) => { nearest[i] = Math.min(nearest[i], v.distanceToSquared(centres[pick])); });
  }
  // An individual piece can be more expensive than the whole target.
  if (!keep.length) keep.push(pool.reduce((a,b) => cost(a) < cost(b) ? a : b));
  const grow = Math.min(2.4, Math.pow(pool.length / keep.length, 0.38));
  return keep.map(it => {
    const pivot = new THREE.Vector3().setFromMatrixPosition(it.m);
    const m = it.m.clone().scale(new THREE.Vector3(grow, grow, grow)).setPosition(pivot);
    return { ...it, m, scale: it.scale * grow };
  });
}

/** The canopy of a tree from a kit: clumps, fruit and blossoms (LOD2: cheap balls and a few dots). */
export function buildKitCanopy(kit: PlantKit, o: KitTreeOptions): { clumps: THREE.Mesh[]; fruit: THREE.Mesh[]; blossoms: THREE.Mesh[] } {
  const none = { clumps: [], fruit: [], blossoms: [] };
  if (!piecesOf(kit, 'clump').length || !o.anchors.length) return none;
  // Reserve some room for decorations. Use the same distribution at all LODs.
  const share = 1 - (piecesOf(kit, 'fruit').length ? 0.14 * o.fruit : 0) - (piecesOf(kit, 'blossom').length ? 0.12 * o.blossom : 0);
  const target = o.triangleTarget ?? Infinity;
  let clumps = fitClumps(kit, placeClumps(kit, o), target * share);
  let room = target - clumps.reduce((sum, c) => sum + pieceCost(kit, c, 'clump'), 0);
  const k = kitScale(piecesOf(kit, 'clump'), o);
  if (o.lod >= 2) clumps = clumps.map((c) => ({ ...c, piece: proxyOf(kit, c.piece) }));
  const axis = new THREE.Vector3();
  for (const a of o.anchors) axis.add(a);
  axis.divideScalar(o.anchors.length);
  const bodies = clumps.map(bodyOf);
  let fruit: Inst[] = placeFruit(kit, bodies, o, k, axis);
  let blossoms = placeBlossoms(kit, bodies, o, k, axis);
  // Charge actual piece costs before LOD thinning. Keep groups together, interleaving
  // fruit and blossoms so one expensive decoration cannot displace the other kind.
  const flowers = blossoms.map(group => group.reduce((sum, it) => sum + pieceCost(kit, it, 'blossom'), 0));
  const fruits = fruit.map(it => pieceCost(kit, it, 'fruit'));
  for (let i = 0; i < Math.max(fruits.length, flowers.length); i++) {
    for (const costs of [fruits, flowers]) {
      if (i >= costs.length) continue;
      if (costs[i] <= room) room -= costs[i];
      else costs[i] = 0;
    }
  }
  fruit = fruit.filter((_, i) => fruits[i] > 0);
  blossoms = blossoms.filter((_, i) => flowers[i] > 0);
  // Fewer of both further away; the first ones stay where they were
  if (o.lod === 1) {
    fruit = fruit.slice(0, Math.ceil(fruit.length * 0.55));
    blossoms = blossoms.slice(0, Math.ceil(blossoms.length * 0.5));
    clumps = clumps.map((c) => ({ ...c, piece: thinOf(c.piece) }));
  } else if (o.lod >= 2) {
    fruit = fruit.slice(0, Math.ceil(fruit.length * 0.35)).map((f) => ({ ...f, piece: pipOf(kit, f.piece) }));
    const small = new THREE.Matrix4().makeScale(0.65, 0.65, 0.65);
    blossoms = blossoms.slice(0, Math.ceil(blossoms.length * 0.25)).map((g) => [{ ...g[0], m: g[0].m.clone().multiply(small), piece: pipOf(kit, g[0].piece) }]);
  }
  // A double sided kit gets real backs only where they can be seen
  if (kit.twoSided && o.lod < 2) {
    // Hardly seen is as good as unseen, the more so at a distance
    const share = o.lod ? 0.15 : 0.03;
    clumps = clumps.map((c) => ({ ...c, hidden: unseenOf(c.piece, share) }));
    blossoms = blossoms.map((g) => g.map((h) => ({ ...h, hidden: unseenOf(h.piece, share) })));
  }
  // Bend the final vertex buffers (shared by preview, exporters and Unreal),
  // using one centre across all atlas/material batches. Never modify kit data.
  const leaves = emit(kit, 'clump', clumps, 'KitClumps');
  const strength = THREE.MathUtils.clamp(o.crownNormals ?? 0, 0, 1);
  if (strength && leaves.length) {
    const box = new THREE.Box3();
    for (const mesh of leaves) box.union(mesh.geometry.boundingBox!);
    const centre = box.getCenter(new THREE.Vector3());
    const radial = new THREE.Vector3(), n = new THREE.Vector3();
    for (const { geometry } of leaves) {
      const { position, normal } = geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        radial.fromBufferAttribute(position, i).sub(centre);
        if (radial.lengthSq() < 1e-14) continue;
        n.fromBufferAttribute(normal, i).lerp(radial.normalize(), strength);
        if (n.lengthSq() < 1e-12) n.copy(radial);
        n.normalize();
        normal.setXYZ(i, n.x, n.y, n.z);
      }
    }
  }
  return {
    clumps: leaves,
    fruit: emit(kit, 'fruit', fruit, 'KitFruit'),
    blossoms: emit(kit, 'blossom', blossoms.flat(), 'KitBlossoms'),
  };
}

/* ------------------------------------------------------------ grass patch */

export interface KitGrassOptions {
  target: number;
  seed: number;
  lod: number;
  count: number;
  radius: number;
  wind?: number;
  /** Share of the patch that is flowers, 0..1 */
  flowers: number;
  size: number;
  tint: number;
}

/** What a grass patch is made of: the grass tufts, else any ferns and reeds. */
export const grassPieces = (kit: PlantKit) => {
  const tufts = piecesOf(kit, 'grass');
  return tufts.length ? tufts : [...piecesOf(kit, 'fern'), ...piecesOf(kit, 'reed')];
};

/** A patch of kit tufts, spaced so they do not pile up, with some spots given to flowers. */
export function buildKitGrass(kit: PlantKit, o: KitGrassOptions): THREE.Mesh[] {
  const tufts = grassPieces(kit);
  const flowers = piecesOf(kit, 'flower');
  if (!tufts.length) return [];
  const r = rand(seedOf(o.seed, 53));
  const tr = rand(seedOf(o.seed, 59));
  const spots: { x: number; z: number; r: number; s: number; yaw: number; pick: number; flower: number }[] = [];
  const want = Math.max(1, Math.round(o.count));
  for (let tries = 0; spots.length < want && tries < want * 40; tries++) {
    const a = r.next() * Math.PI * 2;
    const d = Math.sqrt(r.next()) * o.radius;
    // A soft mound: taller in the middle, low at the rim
    const s = o.size * r.range(0.85, 1.15) * (1.2 - 0.5 * (d / Math.max(1e-6, o.radius)) ** 2);
    const pick = r.next();
    // Tufts are modelled leaning one way: keep them leaning about the same way
    const spot = { x: Math.cos(a) * d, z: Math.sin(a) * d, r: 0, s, yaw: r.sym() * 0.45, pick, flower: r.next() };
    spot.r = halfWidth(tufts[Math.floor(pick * tufts.length)]) * s;
    if (spots.every((p) => Math.hypot(p.x - spot.x, p.z - spot.z) >= (p.r + spot.r) * 0.4)) spots.push(spot);
  }
  const keep = Math.max(1, Math.ceil(spots.length * [1, 0.65, 0.35][o.lod]));
  const grow = [1, 1.12, 1.35][o.lod];
  const grass: Inst[] = [];
  const bloom: Inst[] = [];
  for (const sp of spots.slice(0, keep)) {
    // Flowers sit toward the rim, where the grass is low enough to show them
    const rim = Math.hypot(sp.x, sp.z) / Math.max(1e-6, o.radius);
    const isFlower = o.lod < 2 && flowers.length > 0 && sp.flower < o.flowers * (rim > 0.6 ? 0.65 : 0.1);
    const list = isFlower ? flowers : tufts;
    const piece = list[Math.floor(sp.pick * list.length)];
    // Flowers keep their own size (a little over), whatever the mound does
    const s = (isFlower ? o.size * 1.25 : sp.s) * grow;
    // A flower patch has no lean: any way round
    const yaw = isFlower ? sp.yaw * 7 : sp.yaw + THREE.MathUtils.degToRad(o.wind ?? 0);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(sp.x, 0, sp.z),
      new THREE.Quaternion().setFromAxisAngle(UP, yaw),
      new THREE.Vector3(s, s, s)
    );
    (isFlower ? bloom : grass).push({ piece, m, tint: tintOf(tr, o.tint), scale: s });
  }
  const take = plantBudget(kit, o.target);
  return [
    ...emit(kit, 'grass', take('grass', grass, true), 'KitGrass'),
    ...emit(kit, 'flower', take('flower', bloom, !grass.length), 'KitFlowers'),
  ].filter(Boolean) as THREE.Mesh[];
}
