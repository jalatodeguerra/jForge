/*
 * Plant kits: one GLB whose top-level objects are reusable pieces (leaf clumps, fruit, blossoms,
 * grass tufts, flowers, a trunk) that share one atlas material. jForge grows the trunk and branches
 * itself and dresses them with these pieces.
 *
 * Pivots assumed: the attachment point of each piece (clump stem, top of a fruit's stalk, base of a
 * blossom, tuft or flower), +Y up, metres. A blossom faces +Y.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export type KitRole = 'clump' | 'fruit' | 'blossom' | 'grass' | 'flower' | 'trunk' | 'none';

export const KIT_ROLES: Record<string, KitRole> = {
  'Leaf clump': 'clump',
  Fruit: 'fruit',
  Blossom: 'blossom',
  'Grass tuft': 'grass',
  Flower: 'flower',
  'Trunk (colour)': 'trunk',
  'Not used': 'none',
};

/** Material name of everything drawn with a kit atlas. */
export const KIT_MAT = 'PlantKit';
/** Mesh name of a generated trunk that uses the atlas (it sways as wood, not as leaves). */
export const KIT_TRUNK = 'KitTrunk';

/** A kit as it is stored in the library: the GLB itself plus the roles the user changed. */
export interface KitRecord {
  id: string;
  name: string;
  data: ArrayBuffer;
  roles: Record<string, KitRole>;
  created: number;
}

/** One top-level object of the kit, meshes merged, with its origin at (0,0,0). */
export interface KitPiece {
  name: string;
  /** Role guessed from the name */
  guess: KitRole;
  pos: Float32Array;
  nor: Float32Array;
  uv: Float32Array;
  col: Float32Array;
  idx: Uint32Array;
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

/** Guesses what a piece is from its name. Anything unrecognised is 'none'. */
export function guessRole(name: string): KitRole {
  const words = name
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);
  // A word, its plural, or a compound that ends in it ("sunflower", "leafclumps")
  const has = (...keys: string[]) => words.some((w) => keys.some((k) => w === k || w === k + 's' || w === k + 'es' || w.endsWith(k) || w.endsWith(k + 's')));
  const is = (...keys: string[]) => words.some((w) => keys.some((k) => w === k || w === k + 's' || w === k + 'es'));
  if (is('full', 'half', 'halve', 'halved', 'slice', 'stalk', 'stem', 'sprig', 'ucx', 'collision')) return 'none';
  if (has('trunk') || is('bark', 'stump')) return 'trunk';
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
  const found: { name: string; meshes: THREE.Mesh[]; origin: THREE.Vector3 }[] = [];
  // Which material carries the atlas: the textured one that covers the most triangles
  const use = new Map<THREE.MeshStandardMaterial, number>();
  for (const node of gltf.scene.children) {
    const meshes: THREE.Mesh[] = [];
    node.traverse((o: any) => {
      if (!o.isMesh || !o.geometry?.attributes?.position) return;
      meshes.push(o);
      const m = (Array.isArray(o.material) ? o.material[0] : o.material) as THREE.MeshStandardMaterial;
      use.set(m, (use.get(m) || 0) + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3);
    });
    if (meshes.length) found.push({ name: node.name || `Piece_${found.length + 1}`, meshes, origin: new THREE.Vector3().setFromMatrixPosition(node.matrixWorld) });
  }
  if (!found.length) throw new Error('No mesh found in that GLB');
  const ranked = [...use].sort((a, b) => b[1] - a[1]);
  const main = (ranked.find(([m]) => m.map) || ranked[0])[0];
  const atlas = main.map || null;
  if (atlas) {
    if (new Set(ranked.filter(([m]) => m.map).map(([m]) => m.map!.source.uuid)).size > 1)
      warnings.push('The kit has more than one texture; only the main atlas is used.');
    if (ranked.some(([m]) => !m.map)) warnings.push('Some parts have a material without the atlas; they are drawn with the atlas.');
    atlas.updateMatrix();
  }

  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  const pieces: KitPiece[] = found.map(({ name, meshes, origin }) => {
    const P: number[] = [];
    const N: number[] = [];
    const U: number[] = [];
    const C: number[] = [];
    const I: number[] = [];
    for (const o of meshes) {
      const src = o.geometry;
      const g = src.attributes.normal ? src : src.index ? src.toNonIndexed() : src.clone();
      if (!g.attributes.normal) g.computeVertexNormals();
      const pos = g.attributes.position;
      const nor = g.attributes.normal;
      const uv = g.attributes.uv;
      const col = g.attributes.color;
      const mat = (Array.isArray(o.material) ? o.material[0] : o.material) as THREE.MeshStandardMaterial;
      const tint = mat.color || new THREE.Color(1, 1, 1);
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
        if (atlas) t.applyMatrix3(atlas.matrix);
        U.push(t.x, t.y);
        C.push((col ? col.getX(i) : 1) * tint.r, (col ? col.getY(i) : 1) * tint.g, (col ? col.getZ(i) : 1) * tint.b);
      }
      const n = g.index ? g.index.count : pos.count;
      const at = (i: number) => b0 + (g.index ? g.index.getX(i) : i);
      for (let i = 0; i + 2 < n; i += 3) I.push(at(i), at(flip ? i + 2 : i + 1), at(flip ? i + 1 : i + 2));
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
      guess: guessRole(name),
      pos,
      nor: Float32Array.from(N),
      uv: Float32Array.from(U),
      col: Float32Array.from(C),
      idx: Uint32Array.from(I),
      min,
      max,
      mid,
      tris: I.length / 3,
    };
  });
  pieces.sort((a, b) => a.name.localeCompare(b.name));

  let tex: THREE.Texture | null = null;
  if (atlas) {
    tex = atlas.clone();
    tex.offset.set(0, 0);
    tex.repeat.set(1, 1);
    tex.rotation = 0;
    tex.channel = 0;
    tex.name = 'PlantKitAtlas';
    tex.needsUpdate = true;
  }
  const material = new THREE.MeshStandardMaterial({
    name: KIT_MAT,
    map: tex,
    vertexColors: true,
    roughness: main.roughness ?? 0.85,
    metalness: 0,
    // Always one sided: double sided kits get real back faces (see sheetOf)
    side: THREE.FrontSide,
    alphaTest: tex && (main.alphaTest > 0 || main.transparent) ? main.alphaTest || 0.5 : 0,
  });
  return { id: record.id, name: record.name, record, pieces, material, atlas: tex, twoSided: main.side !== THREE.FrontSide, warnings, rev: 0 };
}

export function disposeKit(kit: PlantKit | undefined) {
  if (!kit) return;
  kit.atlas?.dispose();
  kit.material.dispose();
}

/* ------------------------------------------------------------ helpers */

/** mulberry32, the same generator the engine uses, so builds repeat by seed. */
function rand(seed: number) {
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
type Rand = ReturnType<typeof rand>;
const seedOf = (seed: number, k: number) => (Math.imul((seed | 0) + 0x9e37, 2654435761) ^ Math.imul(k + 1, 40503)) >>> 0;

const UP = new THREE.Vector3(0, 1, 0);

interface Inst {
  piece: KitPiece;
  m: THREE.Matrix4;
  tint: [number, number, number];
  scale: number;
}

/** A small darkening and hue shift per placed piece; 0 keeps the atlas colours exactly. */
function tintOf(r: Rand, amount: number): [number, number, number] {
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
const sheetCache = new WeakMap<KitPiece, Map<KitRole, KitPiece>>();
function sheetOf(p: KitPiece, role: KitRole): KitPiece {
  let per = sheetCache.get(p);
  if (!per) sheetCache.set(p, (per = new Map()));
  let hit = per.get(role);
  if (hit) return hit;
  const open = openTris(p);
  if (!open.some((o) => o)) {
    per.set(role, p);
    return p;
  }
  const radial = role === 'grass' || role === 'flower' || role === 'blossom' ? 0 : 0.7;
  const blend = role === 'grass' || role === 'blossom' ? 0 : 0.45;
  const centre = p.min.clone().add(p.max).multiplyScalar(0.5);
  const P: number[] = [];
  const N: number[] = [];
  const U: number[] = [];
  const C: number[] = [];
  const I: number[] = [];
  const n = new THREE.Vector3();
  const out = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const put = (v: number, nx: number, ny: number, nz: number) => {
    P.push(p.pos[v * 3], p.pos[v * 3 + 1], p.pos[v * 3 + 2]);
    N.push(nx, ny, nz);
    U.push(p.uv[v * 2], p.uv[v * 2 + 1]);
    C.push(p.col[v * 3], p.col[v * 3 + 1], p.col[v * 3 + 2]);
    return N.length / 3 - 1;
  };
  for (let t = 0; t < open.length; t++) {
    const v = [p.idx[t * 3], p.idx[t * 3 + 1], p.idx[t * 3 + 2]];
    mid.set(0, 0, 0);
    n.set(0, 0, 0);
    for (const i of v) {
      mid.x += p.pos[i * 3] / 3;
      mid.y += p.pos[i * 3 + 1] / 3;
      mid.z += p.pos[i * 3 + 2] / 3;
      n.x += p.nor[i * 3];
      n.y += p.nor[i * 3 + 1];
      n.z += p.nor[i * 3 + 2];
    }
    if (!open[t]) {
      I.push(...v.map((i) => put(i, p.nor[i * 3], p.nor[i * 3 + 1], p.nor[i * 3 + 2])));
      continue;
    }
    out.subVectors(mid, centre).setY(0).normalize().multiplyScalar(radial).add(UP).normalize();
    const sign = n.dot(out) < 0 ? -1 : 1;
    const nor = v.map((i) => {
      n.set(p.nor[i * 3], p.nor[i * 3 + 1], p.nor[i * 3 + 2]).multiplyScalar(sign);
      return n.addScaledVector(out, blend).normalize().toArray();
    });
    const front = v.map((i, k) => put(i, nor[k][0], nor[k][1], nor[k][2]));
    const back = v.map((i, k) => put(i, nor[k][0], nor[k][1], nor[k][2]));
    I.push(front[0], front[1], front[2], back[0], back[2], back[1]);
  }
  hit = { ...p, pos: Float32Array.from(P), nor: Float32Array.from(N), uv: Float32Array.from(U), col: Float32Array.from(C), idx: Uint32Array.from(I), tris: I.length / 3 };
  per.set(role, hit);
  return hit;
}

/** All instances of one kind merged into one mesh. */
function emit(kit: PlantKit, role: KitRole, placed: Inst[], name: string): THREE.Mesh | null {
  const list = kit.twoSided ? placed.map((i) => ({ ...i, piece: sheetOf(i.piece, role) })) : placed;
  let nv = 0;
  let ni = 0;
  for (const it of list) {
    nv += it.piece.pos.length / 3;
    ni += it.piece.idx.length;
  }
  if (!ni) return null;
  const P = new Float32Array(nv * 3);
  const N = new Float32Array(nv * 3);
  const U = new Float32Array(nv * 2);
  const C = new Float32Array(nv * 3);
  const I = new Uint32Array(ni);
  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  let vo = 0;
  let io = 0;
  for (const { piece, m, tint } of list) {
    nm.getNormalMatrix(m);
    const n = piece.pos.length / 3;
    for (let i = 0; i < n; i++) {
      v.fromArray(piece.pos, i * 3).applyMatrix4(m).toArray(P, (vo + i) * 3);
      v.fromArray(piece.nor, i * 3).applyMatrix3(nm).normalize().toArray(N, (vo + i) * 3);
      U[(vo + i) * 2] = piece.uv[i * 2];
      U[(vo + i) * 2 + 1] = piece.uv[i * 2 + 1];
      for (let k = 0; k < 3; k++) C[(vo + i) * 3 + k] = piece.col[i * 3 + k] * tint[k];
    }
    for (let i = 0; i < piece.idx.length; i++) I[io + i] = vo + piece.idx[i];
    vo += n;
    io += piece.idx.length;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setIndex(new THREE.BufferAttribute(I, 1));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, kit.material);
  mesh.name = name;
  return mesh;
}

/* ------------------------------------------------------------ colours from the atlas */

interface Face {
  x: number;
  y: number;
  z: number;
  ny: number;
  area: number;
  u: number;
  v: number;
  col: [number, number, number];
}

/** The atlas's texels as [r, g, b, a], or null when the image cannot be read. */
const texelCache = new WeakMap<THREE.Texture, ((u: number, v: number) => number[]) | null>();
function texelsOf(tex: THREE.Texture) {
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
function facesOf(kit: PlantKit, p: KitPiece): Face[] {
  const tri = new THREE.Triangle();
  const n = new THREE.Vector3();
  const c = new THREE.Vector3();
  const out: Face[] = [];
  const texel = kit.atlas && kit.material.alphaTest > 0 ? texelsOf(kit.atlas) : null;
  for (let i = 0; i < p.idx.length; i += 3) {
    const [a, b, d] = [p.idx[i], p.idx[i + 1], p.idx[i + 2]];
    tri.a.fromArray(p.pos, a * 3);
    tri.b.fromArray(p.pos, b * 3);
    tri.c.fromArray(p.pos, d * 3);
    const area = tri.getArea();
    if (!(area > 0)) continue;
    const u = (p.uv[a * 2] + p.uv[b * 2] + p.uv[d * 2]) / 3;
    const v = (p.uv[a * 2 + 1] + p.uv[b * 2 + 1] + p.uv[d * 2 + 1]) / 3;
    if (texel && texel(u, v)[3] / 255 < kit.material.alphaTest) continue;
    tri.getNormal(n);
    tri.getMidpoint(c);
    out.push({ x: c.x, y: c.y, z: c.z, ny: n.y, area, u, v, col: [p.col[a * 3], p.col[a * 3 + 1], p.col[a * 3 + 2]] });
  }
  return out;
}

/** How light an atlas texel is, 0..1 (1 when the image cannot be read). */
function lumOf(f: Face, texel: ((u: number, v: number) => number[]) | null) {
  const c = texel ? texel(f.u, f.v) : [255, 255, 255];
  return (0.3 * c[0] * f.col[0] + 0.55 * c[1] * f.col[1] + 0.15 * c[2] * f.col[2]) / 255;
}

/** Where painted bark takes its light from: left, above and in front. */
const SUN = new THREE.Vector3(-0.5, 0.7, 0.5).normalize();

/**
 * Colours a generated trunk from the atlas: the kit trunk's own colours, sorted from dark to light,
 * are dealt out by the way each facet faces (light toward one side and up, dark on the other side and
 * below), so neighbouring facets are related, with a slight variation from facet to facet.
 */
export function paintTrunk(kit: PlantKit, geo: THREE.BufferGeometry, seed: number): THREE.BufferGeometry | null {
  const texel = kit.atlas ? texelsOf(kit.atlas) : null;
  const pool = piecesOf(kit, 'trunk')
    .flatMap((p) => facesOf(kit, p))
    .map((f) => ({ f, lum: lumOf(f, texel) }))
    .sort((a, b) => a.lum - b.lum);
  if (!pool.length) return null;
  let total = 0;
  const cum = pool.map((p) => (total += p.f.area));
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const pos = g.attributes.position;
  const n = pos.count;
  const U = new Float32Array(n * 2);
  const C = new Float32Array(n * 3);
  const tri = new THREE.Triangle();
  const corner = (i: number, at: number) => tri.a.fromBufferAttribute(pos, i + at);
  const keys = (i: number) => [0, 1, 2].map((k) => corner(i, k).toArray().map((x) => Math.round(x * 1e4)).join(','));
  const nv = new THREE.Vector3();
  const nw = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const normalOf = (i: number, to: THREE.Vector3) => {
    tri.a.fromBufferAttribute(pos, i);
    tri.b.fromBufferAttribute(pos, i + 1);
    tri.c.fromBufferAttribute(pos, i + 2);
    return tri.getNormal(to);
  };
  for (let i = 0; i + 2 < n; ) {
    // The two triangles of a quad are one facet
    let size = 3;
    normalOf(i, nv);
    mid.copy(tri.a).add(tri.b).add(tri.c).divideScalar(3);
    if (i + 5 < n) {
      const a = keys(i);
      if (keys(i + 3).filter((k) => a.includes(k)).length === 2 && normalOf(i + 3, nw).dot(nv) > 0.7) {
        size = 6;
        nv.add(nw).normalize();
      }
    }
    const h = Math.abs(Math.sin(Math.floor(mid.x * 3) * 12.9898 + Math.floor(mid.y * 1.6) * 78.233 + Math.floor(mid.z * 3) * 37.719 + seed * 0.137) * 43758.5453) % 1;
    const tone = 0.66 + 0.26 * nv.dot(SUN) + 0.16 * Math.max(0, nv.y) - 0.1 * Math.max(0, -nv.y) + 0.12 * (h - 0.5);
    // By share of the bark's surface, leaving out the few darkest and lightest faces
    const want = THREE.MathUtils.clamp(0.06 + 0.88 * tone, 0.34, 0.97) * total;
    let lo = 0;
    let hi = cum.length - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (cum[m] < want) lo = m + 1;
      else hi = m;
    }
    const { f } = pool[lo];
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

/** A cheap stand-in for a clump: a faceted ball of its size, coloured from its outermost leaves. */
const proxyCache = new WeakMap<KitPiece, KitPiece>();
function proxyOf(kit: PlantKit, p: KitPiece): KitPiece {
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
function pipOf(kit: PlantKit, p: KitPiece): KitPiece {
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
interface Body {
  tri: Float32Array;
  /** Running total of triangle areas, to pick points evenly */
  cum: Float32Array;
  box: THREE.Box3;
  sphere: THREE.Sphere;
  centre: THREE.Vector3;
}

function bodyOf(it: Inst): Body {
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
function blocked(bodies: Body[], o: THREE.Vector3, d: THREE.Vector3, far = Infinity): boolean {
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
function crowded(bodies: Body[], p: THREE.Vector3, r: number): boolean {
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
function sample(b: Body, r: Rand, p: THREE.Vector3, n: THREE.Vector3) {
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
  wood: KitWood[];
  /** Horizontal half width a clump of average size gets, in metres */
  radius: number;
  /** Above 0: the crown is laid out already (one clump per anchor) and pieces keep their modelled size times this */
  native: number;
  /** Size variation between clumps */
  vary: number;
  clumpSize: number;
  fruit: number;
  fruitSize: number;
  blossom: number;
  blossomSize: number;
  tint: number;
}

const halfWidth = (p: KitPiece) => Math.max(p.max.x - p.min.x, p.max.z - p.min.z) / 2;

const meanHalf = (clumps: KitPiece[]) => clumps.reduce((t, p) => t + halfWidth(p), 0) / Math.max(1, clumps.length);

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

interface Hung extends Inst {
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

/** Blossoms lying on the upward and outward faces of the clumps, in small groups. */
function placeBlossoms(kit: PlantKit, bodies: Body[], o: KitTreeOptions, k: number, axis: THREE.Vector3): Hung[][] {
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
      if (d < (rad + near.r) * 0.8 || d > (rad + near.r) * 1.9) return null;
    }
    // Leaves are two sided: the face that points away from the middle of the clump is the outer one
    if (twoSided && n.dot(p.clone().sub(b.centre)) < 0) n.negate();
    const away = new THREE.Vector3(p.x - axis.x, 0, p.z - axis.z).normalize();
    if (!(n.y > 0.25 || (n.dot(away) > 0.5 && n.y > -0.05))) return null;
    const centre = p.clone().addScaledVector(n, 0.004 + rad * 0.06);
    if (all.some((h) => h.centre.distanceTo(centre) < (h.r + rad) * 0.8)) return null;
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
    // Turned a little to the sky, so it reads as a flower and not as a white sliver
    const face = n.clone().addScaledVector(UP, 0.35).normalize();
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
      const extra = halfWidth(piece) > single * 1.5 ? 0 : Math.floor(r.next() * 3);
      const first = lay(bodies[bi], r, piece, null);
      if (!first) return false;
      const group = [first];
      all.push(first);
      for (let i = 0; i < 24 && group.length <= extra; i++) {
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

/** The canopy of a tree from a kit: clumps, fruit and blossoms (LOD2: cheap balls and a few dots). */
export function buildKitCanopy(kit: PlantKit, o: KitTreeOptions): { clumps: THREE.Mesh | null; fruit: THREE.Mesh | null; blossoms: THREE.Mesh | null } {
  const none = { clumps: null, fruit: null, blossoms: null };
  if (!piecesOf(kit, 'clump').length || !o.anchors.length) return none;
  let clumps = placeClumps(kit, o);
  const k = kitScale(piecesOf(kit, 'clump'), o);
  if (o.lod >= 2) clumps = clumps.map((c) => ({ ...c, piece: proxyOf(kit, c.piece) }));
  const axis = new THREE.Vector3();
  for (const a of o.anchors) axis.add(a);
  axis.divideScalar(o.anchors.length);
  const bodies = clumps.map(bodyOf);
  let fruit: Inst[] = placeFruit(kit, bodies, o, k, axis);
  let blossoms = placeBlossoms(kit, bodies, o, k, axis);
  // Fewer of both further away; the first ones stay where they were
  if (o.lod === 1) {
    fruit = fruit.slice(0, Math.ceil(fruit.length * 0.55));
    blossoms = blossoms.slice(0, Math.ceil(blossoms.length * 0.5));
  } else if (o.lod >= 2) {
    fruit = fruit.slice(0, Math.ceil(fruit.length * 0.35)).map((f) => ({ ...f, piece: pipOf(kit, f.piece) }));
    const small = new THREE.Matrix4().makeScale(0.65, 0.65, 0.65);
    blossoms = blossoms.slice(0, Math.ceil(blossoms.length * 0.25)).map((g) => [{ ...g[0], m: g[0].m.clone().multiply(small), piece: pipOf(kit, g[0].piece) }]);
  }
  return {
    clumps: emit(kit, 'clump', clumps, 'KitClumps'),
    fruit: emit(kit, 'fruit', fruit, 'KitFruit'),
    blossoms: emit(kit, 'blossom', blossoms.flat(), 'KitBlossoms'),
  };
}

/* ------------------------------------------------------------ grass patch */

export interface KitGrassOptions {
  seed: number;
  lod: number;
  count: number;
  radius: number;
  /** Share of the patch that is flowers, 0..1 */
  flowers: number;
  size: number;
  tint: number;
}

/** A patch of kit tufts, spaced so they do not pile up, with some spots given to flowers. */
export function buildKitGrass(kit: PlantKit, o: KitGrassOptions): THREE.Mesh[] {
  const tufts = piecesOf(kit, 'grass');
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
    const yaw = isFlower ? sp.yaw * 7 : sp.yaw;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(sp.x, 0, sp.z),
      new THREE.Quaternion().setFromAxisAngle(UP, yaw),
      new THREE.Vector3(s, s, s)
    );
    (isFlower ? bloom : grass).push({ piece, m, tint: tintOf(tr, o.tint), scale: s });
  }
  return [emit(kit, 'grass', grass, 'KitGrass'), emit(kit, 'flower', bloom, 'KitFlowers')].filter(Boolean) as THREE.Mesh[];
}
