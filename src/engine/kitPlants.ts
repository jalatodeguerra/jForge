/*
 * The other plants a kit can dress (trees and grass patches are in plantKit.ts): bushes and hedges
 * from leaf clumps, palms from fronds and fruit bunches, conifers from branches or tiers, and patches
 * of ferns, reeds, floating leaves, mushrooms and hanging strands.
 */
import * as THREE from 'three';
import {
  blocked,
  bodyOf,
  emit,
  facesOf,
  halfWidth,
  lumOf,
  meanHalf,
  piecesOf,
  pipOf,
  plantBudget,
  pieceCost,
  omissionNote,
  placeBlossoms,
  proxyOf,
  rand,
  sample,
  seedOf,
  texelsOf,
  thinOf,
  tintOf,
  unseenOf,
  type Face,
  type Inst,
  type KitPiece,
  type KitRole,
  type PlantKit,
  type Rand,
} from './plantKit';

const UP = new THREE.Vector3(0, 1, 0);
const DEG = Math.PI / 180;
const lerp = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;

const yawQ = (a: number) => new THREE.Quaternion().setFromAxisAngle(UP, a);
const matrix = (at: THREE.Vector3, q: THREE.Quaternion, s: number | THREE.Vector3) =>
  new THREE.Matrix4().compose(at, q, typeof s === 'number' ? new THREE.Vector3(s, s, s) : s);
const meshes = (...list: THREE.Mesh[][]) => list.flat();

/* ------------------------------------------------------------ shared pieces */

/** A representative face of some pieces: `rank` 0 is their darkest leaf, 1 their lightest. */
function toneOf(kit: PlantKit, pieces: KitPiece[], rank: number): Face | undefined {
  const texel = kit.atlas ? texelsOf(kit.atlas) : null;
  const faces = pieces.flatMap((p) => facesOf(kit, p)).map((f) => ({ f, lum: lumOf(f, texel) }));
  faces.sort((a, b) => a.lum - b.lum);
  return faces[Math.min(faces.length - 1, Math.floor(rank * faces.length))]?.f;
}

/** A made up closed piece drawn with one atlas point: flat triangles from a list of corners. */
function solidPiece(name: string, P: number[], face: Face | undefined): KitPiece {
  const n = P.length / 3;
  const pos = Float32Array.from(P);
  const nor = new Float32Array(n * 3);
  const uv = new Float32Array(n * 2);
  const col = new Float32Array(n * 3);
  const tri = new THREE.Triangle();
  const v = new THREE.Vector3();
  const box = new THREE.Box3();
  for (let i = 0; i < n; i += 3) {
    tri.a.fromArray(pos, i * 3);
    tri.b.fromArray(pos, i * 3 + 3);
    tri.c.fromArray(pos, i * 3 + 6);
    tri.getNormal(v);
    for (let k = i; k < i + 3; k++) {
      v.toArray(nor, k * 3);
      uv.set([face?.u ?? 0, face?.v ?? 0], k * 2);
      col.set(face?.col ?? [1, 1, 1], k * 3);
      box.expandByPoint(tri.a).expandByPoint(tri.b).expandByPoint(tri.c);
    }
  }
  return {
    name,
    guess: 'none',
    pos,
    nor,
    uv,
    col,
    idx: Uint32Array.from({ length: n }, (_, i) => i),
    maps: new Uint16Array(n / 3),
    slots: new Uint16Array(n / 3).fill(face?.slot ?? 0),
    min: box.min.clone(),
    max: box.max.clone(),
    mid: box.getCenter(new THREE.Vector3()),
    tris: n / 3,
  };
}

/**
 * A piece turned so that it reaches along +X from its origin, whichever way it was modelled (a frond
 * lying along any side, or standing up). Fronds and conifer branches are aimed from this.
 */
const canonCache = new WeakMap<KitPiece, KitPiece>();
function canonOf(p: KitPiece): KitPiece {
  let hit = canonCache.get(p);
  if (hit) return hit;
  const d = p.mid;
  const upright = Math.abs(d.y) > 0.75 * d.length() && p.max.y - p.min.y > Math.max(p.max.x - p.min.x, p.max.z - p.min.z);
  const m = new THREE.Matrix4();
  if (upright) m.makeRotationZ(-Math.PI / 2);
  else if (Math.hypot(d.x, d.z) > 1e-4) m.makeRotationY(Math.atan2(d.z, d.x));
  hit = turned(p, (v, n) => {
    v.applyMatrix4(m);
    n.applyMatrix4(m);
  });
  canonCache.set(p, hit);
  return hit;
}

/** A copy of a piece with every corner and normal changed. */
function turned(p: KitPiece, f: (v: THREE.Vector3, n: THREE.Vector3) => void): KitPiece {
  const pos = new Float32Array(p.pos.length);
  const nor = new Float32Array(p.nor.length);
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const min = new THREE.Vector3(Infinity, Infinity, Infinity);
  const max = min.clone().negate();
  for (let i = 0; i < pos.length; i += 3) {
    v.fromArray(p.pos, i);
    n.fromArray(p.nor, i);
    f(v, n);
    v.toArray(pos, i);
    n.toArray(nor, i);
    min.min(v);
    max.max(v);
  }
  const mid = p.mid.clone();
  f(mid, n.set(0, 1, 0));
  return { ...p, pos, nor, min, max, mid };
}

/** A canonical frond bent downward along its length, `deg` at the tip (in steps of 8, cached). */
const bentCache = new WeakMap<KitPiece, Map<number, KitPiece>>();
function bentOf(p: KitPiece, deg: number): KitPiece {
  const step = Math.round(deg / 8) * 8;
  if (!step || !(p.max.x > 1e-4)) return p;
  let per = bentCache.get(p);
  if (!per) bentCache.set(p, (per = new Map()));
  let hit = per.get(step);
  if (hit) return hit;
  const k = (step * DEG) / p.max.x;
  hit = turned(p, (v, n) => {
    if (v.x <= 0) return;
    const a = k * v.x;
    const s = Math.sin(a), c = Math.cos(a);
    v.set(s / k + v.y * s, (c - 1) / k + v.y * c, v.z);
    n.set(n.x * c + n.y * s, -n.x * s + n.y * c, n.z);
  });
  per.set(step, hit);
  return hit;
}

/** Thinned for the middle distance, thinned again for the far one. */
const lodPiece = (p: KitPiece, lod: number) => (lod <= 0 ? p : lod === 1 ? thinOf(p) : thinOf(thinOf(p)));

/** Backs that no one can see are left out (double sided kits). */
function trimmed(kit: PlantKit, list: Inst[], lod: number): Inst[] {
  if (!kit.twoSided || lod >= 2) return list;
  return list.map((i) => ({ ...i, hidden: unseenOf(i.piece, lod ? 0.15 : 0.03) }));
}

/* ------------------------------------------------------------ bushes and hedges */

export interface KitBushOptions {
  target: number;
  seed: number;
  lod: number;
  /** Half width and half height of the shrub's shell, and how high its middle is */
  rx: number;
  ry: number;
  lift: number;
  /** A straight hedge of this length along X, which tiles end to end */
  hedge: boolean;
  length: number;
  /** Clump size and how many of them */
  size: number;
  density: number;
  fruit: number;
  fruitSize: number;
  blossom: number;
  blossomSize: number;
  flowers: number;
  flowerDepth: number;
  flowerSides: number;
  report?: (message: string) => void;
  tint: number;
}

/** Above this many triangles of clumps, a bush or hedge segment uses thinned ones. */
const BUSH_TRIS = 15000;

interface Spot {
  /** A point of the shrub's shell and the way out of it there */
  at: THREE.Vector3;
  out: THREE.Vector3;
  k: number;
  /** How far its top tips up from the way out */
  tilt?: number;
}

export function buildKitBush(kit: PlantKit, o: KitBushOptions): THREE.Mesh[] {
  const pieces = piecesOf(kit, 'clump');
  if (!pieces.length) return [];
  const r = rand(seedOf(o.seed, 61));
  const tr = rand(seedOf(o.seed, 67));
  const half = Math.max(1e-4, meanHalf(pieces));
  const a = Math.max(0.1, o.rx);
  const b = Math.max(0.1, o.ry);
  const spots: Spot[] = [];
  const height = Math.max(0.2, o.lift + b);
  const depth = a * 1.5;
  let rc: number;
  let core: number[];
  const centre = new THREE.Vector3();
  const radii = new THREE.Vector3(a, b, a);
  if (o.hedge) {
    const L = Math.max(0.5, o.length);
    rc = Math.min(height * 0.62, depth * 0.68) * o.size;
    const n = Math.max(2, Math.round((L / (rc * 1.3)) * Math.sqrt(o.density)));
    const dx = L / n;
    centre.set(0, height / 2, 0);
    radii.set(L / 2, height / 2, depth / 2);
    // Positions repeat with the length, so the next segment carries straight on
    const put = (i: number, stagger: number, y: number, z: number, out: THREE.Vector3, tilt?: number) => {
      const x = -L / 2 + ((i + stagger) % n) * dx + dx * 0.25 + r.sym() * dx * 0.1;
      spots.push({ at: new THREE.Vector3(x, y + r.sym() * rc * 0.08, z + r.sym() * rc * 0.08), out, k: 1, tilt });
    };
    const top = depth > rc * 1.9 ? [-depth * 0.2, depth * 0.2] : [0];
    top.forEach((z, j) => {
      for (let i = 0; i < n; i++) put(i, j * 0.5, height, z, new THREE.Vector3(0, 1, z * 0.6).normalize());
    });
    // Levels down the two long sides, from under the top to just above the ground
    const lo = Math.min(rc * 0.34, height * 0.25);
    const hi = Math.max(lo, height - rc * 0.8);
    const levels = hi - lo > rc * 0.35 ? 1 + Math.ceil((hi - lo) / (rc * 1.2)) : 1;
    for (const side of [-1, 1]) {
      for (let l = 0; l < levels; l++) {
        const y = levels > 1 ? lerp(lo, hi, l / (levels - 1)) : (lo + hi) / 2;
        // The lowest row tips down, to close the hedge to the ground
        for (let i = 0; i < n; i++) put(i, (l + (side > 0 ? 1 : 0)) * 0.5, y, (side * depth) / 2, new THREE.Vector3(0, 0.15, side).normalize(), l ? 0.3 : -0.15);
      }
    }
    // Both ends, so a single segment is whole (between two segments these are hidden)
    for (const end of [-1, 1]) {
      for (let l = 0; l < levels; l++) {
        const y = levels > 1 ? lerp(lo, hi, l / (levels - 1)) : (lo + hi) / 2;
        spots.push({ at: new THREE.Vector3((end * L) / 2, y, r.sym() * depth * 0.1), out: new THREE.Vector3(end, 0.2, 0).normalize(), k: 0.85, tilt: l ? 0.3 : -0.1 });
      }
    }
    const x = L / 2, y = Math.max(0.1, height - rc * 0.55), z = Math.max(0.05, depth / 2 - rc * 0.6);
    core = boxCorners(x, 0.01, y, z);
  } else {
    centre.set(0, Math.max(o.lift, b * 0.55), 0);
    rc = a * 0.66 * o.size;
    const p = 1.6;
    const c = a ** p;
    const area = 4 * Math.PI * ((c * c + 2 * (a * b) ** p) / 3) ** (1 / p);
    // Clumps are ragged, so they cover the shell about twice over
    const n = clamp(Math.round((o.density * area * 1.7) / (Math.PI * rc * rc)), 4, 60);
    const turn0 = r.next() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      // Even over the shell from the top down to a little under the middle
      const y = clamp(1 - ((i + 0.5) / n) * 1.5 + r.sym() * 0.06, -0.55, 1);
      const ring = Math.sqrt(Math.max(0, 1 - y * y));
      const phi = turn0 + i * 2.39996 + r.sym() * 0.25;
      const u = new THREE.Vector3(Math.cos(phi) * ring, y, Math.sin(phi) * ring);
      spots.push({
        at: u.clone().multiply(radii).add(centre),
        out: new THREE.Vector3(u.x / a, u.y / b, u.z / a).normalize(),
        k: y < 0 ? 0.86 : 1,
      });
    }
    const ico = new THREE.IcosahedronGeometry(1, o.lod < 2 ? 1 : 0);
    const at = ico.attributes.position;
    core = [];
    for (let i = 0; i < at.count; i++) {
      // Uneven, so what shows between the leaves reads as more foliage rather than as a ball
      const q = 1 + 0.3 * ((Math.abs(Math.sin(at.getX(i) * 17.3 + at.getY(i) * 41.7 + at.getZ(i) * 29.1) * 43758.5453) % 1) - 0.5);
      core.push(at.getX(i) * a * 0.6 * q, Math.max(0.01, centre.y + at.getY(i) * b * 0.62 * q), at.getZ(i) * a * 0.6 * q);
    }
    ico.dispose();
  }

  const s0 = rc / half;
  const off = Math.floor(r.next() * pieces.length);
  // Heavy clumps and many of them: each keeps about half its leaves, a little larger
  const heavy = spots.length * (pieces.reduce((t, p) => t + p.tris, 0) / pieces.length) * (kit.twoSided ? 1.7 : 1) > BUSH_TRIS;
  const box = new THREE.Box3();
  const placed: Inst[] = spots.map((sp, i) => {
    const own = pieces[(i + off) % pieces.length];
    const piece = heavy ? thinOf(own) : own;
    const s = s0 * sp.k * r.range(0.9, 1.12);
    // Clumps show their tops outward (their undersides are stalks), tilted up a little
    const axis = new THREE.Vector3(sp.out.x, Math.max(sp.out.y, 0) + (sp.tilt ?? 0.3), sp.out.z).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(UP, axis).multiply(yawQ(r.next() * Math.PI * 2));
    // The point of the clump laid on the shell: most of the way up it, so its stalks are inside
    const floor = Math.max(0, piece.min.y);
    const m = matrix(sp.at, q, s).multiply(new THREE.Matrix4().makeTranslation(0, -(floor + (piece.max.y - floor) * 0.7), 0));
    box.set(piece.min, piece.max).applyMatrix4(m);
    // Leaves do not go far into the ground (a hedge's lowest row may, to stand closed on it)
    const sink = o.hedge ? -rc * 0.35 : -0.04;
    if (box.min.y < sink) m.premultiply(new THREE.Matrix4().makeTranslation(0, Math.min(sink - box.min.y, rc), 0));
    return { piece, m, tint: tintOf(tr, o.tint), scale: s };
  });
  // A dark heart, coloured from the shaded leaves, so nothing can be seen through the shrub
  const heart: Inst = { piece: solidPiece('core', core, toneOf(kit, pieces, 0.4)), m: new THREE.Matrix4(), tint: [0.92, 0.92, 0.92], scale: 1, shade: 0.5 };
  const take = plantBudget(kit, o.target);
  take('clump', [heart], true);
  // Place fruit and blossoms only on clumps that survive the budget.
  const leaves = placed.map(c => o.lod === 0 ? c : { ...c, piece: o.lod === 1 ? thinOf(c.piece) : proxyOf(kit, c.piece) });
  const flowersOn = piecesOf(kit, 'flower');
  // Keep room for at least one head when possible, up to a quarter of the
  // target for a flowering shrub. Don't reserve more than the requested flowers.
  const heads = flowersOn.map(p => o.lod >= 2 && p.tris > 8 ? pipOf(kit, p) : p);
  const headCost = Math.max(0, ...heads.map(piece => pieceCost(kit, { ...heart, piece }, 'flower')));
  const desired = (n: number) => o.flowers > 0 && heads.length ? Math.max(1, Math.round(o.flowers * 1.6 * n)) : 0;
  const reserve = Math.min(headCost * desired(leaves.length), Math.max(headCost, o.target * 0.25));
  const foliage = trimmed(kit, leaves, o.lod);
  const clumps = take('clump', foliage, true, reserve);
  const bodies = clumps.map(bodyOf);

  const fruits = piecesOf(kit, 'fruit');
  /** Is this point on the outer side of the shrub, and can it be seen from outside? */
  const outside = (p: THREE.Vector3, n: THREE.Vector3, out: THREE.Vector3) => {
    out.subVectors(p, centre);
    if (o.hedge) {
      const z = out.z / radii.z;
      if (out.y / radii.y > 0.75) out.set(0, 1, z * 0.3);
      else if (Math.abs(z) > 0.75) out.set(0, 0.2, Math.sign(z));
      else return false;
    } else {
      if (Math.hypot(out.x / a, out.y / b, out.z / a) < 0.9) return false;
      out.set(out.x / a ** 2, out.y / b ** 2, out.z / a ** 2);
    }
    out.normalize();
    if (n.dot(out) < 0) n.negate();
    return n.dot(out) > 0.25 && !blocked(bodies, p.clone().addScaledVector(out, 0.01), out);
  };
  const taken: { p: THREE.Vector3; r: number }[] = [];
  /** Sets pieces down on the leaves: `count` of them, spread over the clumps in turn. */
  const scatter = (count: number, list: KitPiece[], seed: number, minUp: number, place: (piece: KitPiece, p: THREE.Vector3, out: THREE.Vector3, r: Rand) => Inst & { r: number; at: THREE.Vector3 }) => {
    const got: Inst[] = [];
    if (!list.length || count <= 0) return got;
    const rr = rand(seedOf(o.seed, seed));
    const p = new THREE.Vector3(), n = new THREE.Vector3(), out = new THREE.Vector3();
    for (let tries = 0; got.length < count && tries < count * 60; tries++) {
      const body = bodies[(got.length + tries) % bodies.length];
      sample(body, rr, p, n);
      if (p.y < height * 0.18 || !outside(p, n, out) || out.y < minUp) continue;
      const it = place(list[Math.floor(rr.next() * list.length)], p, out, rr);
      if (taken.some((t) => t.p.distanceTo(it.at) < (t.r + it.r) * 1.1)) continue;
      taken.push({ p: it.at, r: it.r });
      got.push(it);
    }
    return got;
  };
  const nClumps = clumps.length;
  const flowerCount = Math.ceil(desired(nClumps) * (o.lod >= 2 ? 0.25 : o.lod ? 0.5 : 1));
  const flowers = scatter(flowerCount, heads, 73, 0.9 - 1.65 * o.flowerSides, (piece, p, out, rr) => {
    const s = s0 * o.blossomSize * rr.range(0.85, 1.15) * (o.lod >= 2 ? 2.1 : 1.4);
    const axis = out.clone().addScaledVector(UP, 1 - o.flowerSides).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(UP, axis).multiply(yawQ(rr.next() * Math.PI * 2));
    const at = p.clone().addScaledVector(axis, -(piece.min.y + (piece.max.y - piece.min.y) * o.flowerDepth) * s);
    return { piece, m: matrix(at, q, s), tint: tintOf(tr, o.tint * 0.35), scale: s, r: halfWidth(piece) * s * 0.7, at: p.clone() };
  });
  let fruit = scatter(Math.round(o.fruit * 2 * nClumps), fruits, 71, -0.35, (piece, p, out, rr) => {
    const s = s0 * o.fruitSize * rr.range(0.9, 1.1);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rr.sym() * 0.2, rr.next() * Math.PI * 2, 0, 'YXZ'));
    const size = piece.max.clone().sub(piece.min);
    const fr = ((size.x + size.z) / 4) * s;
    const at = p.clone().addScaledVector(out, fr * 0.55);
    const origin = at.clone().sub(piece.min.clone().add(piece.max).multiplyScalar(0.5 * s).applyQuaternion(q));
    return { piece, m: matrix(origin, q, s), tint: tintOf(tr, o.tint * 0.6), scale: s, r: fr, at };
  });
  let blossoms = placeBlossoms(
    kit,
    bodies,
    { seed: o.seed, lod: o.lod, anchors: [], wood: [], radius: rc, native: 0, vary: 0, clumpSize: 1, fruit: 0, fruitSize: 1, blossom: o.blossom, blossomSize: o.blossomSize, tint: o.tint },
    s0,
    centre
  );

  if (o.lod === 1) {
    fruit = fruit.slice(0, Math.ceil(fruit.length * 0.55));
    blossoms = blossoms.slice(0, Math.ceil(blossoms.length * 0.5));
  } else if (o.lod >= 2) {
    fruit = fruit.slice(0, Math.ceil(fruit.length * 0.35)).map((f) => ({ ...f, piece: pipOf(kit, f.piece) }));
    blossoms = blossoms.slice(0, Math.ceil(blossoms.length * 0.25)).map((g) => [{ ...g[0], piece: pipOf(kit, g[0].piece) }]);
  }
  const kept = take('flower', trimmed(kit, flowers, o.lod));
  const berries = take('fruit', fruit);
  const petals = trimmed(kit, blossoms.flat(), o.lod);
  const bloom = take('blossom', petals);
  const dropped = foliage.length - clumps.length + fruit.length - berries.length + petals.length - bloom.length;
  if (dropped || kept.length < flowerCount) {
    const notes = [];
    if (dropped) notes.push(`Triangle target left out ${dropped} bush pieces.`);
    if (kept.length < flowers.length) notes.push(`Triangle target left out ${flowers.length - kept.length} flowers.`);
    if (flowers.length < flowerCount) notes.push(`No exposed space for ${flowerCount - flowers.length} flowers.`);
    o.report?.(notes.join(' '));
  }
  return meshes(
    emit(kit, 'clump', [heart, ...clumps], 'KitClumps'),
    emit(kit, 'fruit', berries, 'KitFruit'),
    emit(kit, 'blossom', bloom, 'KitBlossoms'),
    emit(kit, 'flower', kept, 'KitFlowers')
  );
}

/** A box from -x..x, y0..y1, -z..z as flat triangles. */
function boxCorners(x: number, y0: number, y1: number, z: number) {
  const g = new THREE.BoxGeometry(x * 2, y1 - y0, z * 2).translate(0, (y0 + y1) / 2, 0).toNonIndexed();
  const out = Array.from(g.attributes.position.array as Float32Array);
  g.dispose();
  return out;
}

/* ------------------------------------------------------------ palms */

export interface KitPalmOptions {
  target: number;
  seed: number;
  lod: number;
  /** The top of every trunk and its radius there */
  crowns: { top: THREE.Vector3; rad: number }[];
  /** Fronds of one crown, their length, and how far up the young ones go and how much they droop (degrees) */
  count: number;
  length: number;
  upper: number;
  lower: number;
  droop: number;
  roll: number;
  around: boolean;
  bunch: number;
  bunchSize: number;
  tint: number;
}

export function buildKitPalm(kit: PlantKit, o: KitPalmOptions): THREE.Mesh[] {
  const pieces = piecesOf(kit, 'frond').map(canonOf);
  const bunches = piecesOf(kit, 'bunch');
  if (!pieces.length) return [];
  // Use one scale for the entire crown, so a short frond stays short.
  const scale = o.length / Math.max(1e-4, ...pieces.map(p => p.max.x));
  // Steeper fronds grow at the top. Keep the original rotation through
  // the kit when the modeller supplied only horizontal fronds.
  const slope = (p: KitPiece) => Math.atan2(p.mid.y, Math.hypot(p.mid.x, p.mid.z));
  const byAge = [...pieces].sort((a, b) => slope(b) - slope(a));
  const distinct = slope(byAge[0]) - slope(byAge[byAge.length - 1]) > 0.18;
  const r = rand(seedOf(o.seed, 79));
  const tr = rand(seedOf(o.seed, 83));
  const hearts: Inst[] = [];
  const supplied = piecesOf(kit, 'heart');
  if (!supplied.length) {
    const g = new THREE.IcosahedronGeometry(1, 0);
    supplied.push(solidPiece('heart', Array.from(g.attributes.position.array), toneOf(kit, pieces, 0.38)));
    g.dispose();
  }
  const fronds: Inst[] = [];
  const fruit: Inst[] = [];
  for (const crown of o.crowns) {
    const n = clamp(Math.round(o.count), 5, 48);
    const heart = supplied[hearts.length % supplied.length];
    const radius = Math.max(crown.rad * 1.65, o.length * 0.035);
    const s = radius / Math.max(1e-4, halfWidth(heart));
    const centre = crown.top.clone().addScaledVector(UP, crown.rad * 0.25);
    const origin = centre.clone().addScaledVector(heart.min.clone().lerp(heart.max, 0.5), -s);
    hearts.push({ piece: heart, m: matrix(origin, yawQ(0), s), tint: [1, 1, 1], scale: s });
    const off = r.next() * Math.PI * 2;
    for (let k = 0; k < n; k++) {
      // Youngest first: short and upright at the top, the old ones long, low and drooping
      const t = n > 1 ? k / (n - 1) : 0;
      const phi = off + k * 2.39996 + r.sym() * 0.25;
      const rise = lerp(o.upper, o.lower, t) * DEG;
      const source = distinct ? byAge[Math.round(t * (byAge.length - 1))] : pieces[k % pieces.length];
      const piece = bentOf(source, o.droop * lerp(0.2, 0.75, t));
      const horiz = new THREE.Vector3(Math.cos(phi), 0, Math.sin(phi));
      const q = yawQ(-phi)
        .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rise))
        .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), r.sym() * o.roll * DEG));
      const at = centre.clone().addScaledVector(horiz, radius * 0.12);
      at.y += (0.5 - t) * Math.min(radius, (heart.max.y - heart.min.y) * s * 0.45);
      fronds.push({ piece, m: matrix(at, q, scale), tint: tintOf(tr, o.tint), scale });
    }
    if (o.around && bunches.length && o.bunch > 0) {
      const piece = bunches[Math.floor(r.next() * bunches.length)];
      fruit.push({ piece, m: matrix(crown.top, yawQ(0), o.bunchSize), tint: tintOf(tr, o.tint * 0.5), scale: o.bunchSize });
      continue;
    }
    const hung = bunches.length ? Math.min(7, Math.round(o.bunch * 8)) : 0;
    const turn = r.next() * Math.PI * 2;
    for (let i = 0; i < hung; i++) {
      const phi = turn + (i * Math.PI * 2) / hung + r.sym() * 0.3;
      const horiz = new THREE.Vector3(Math.cos(phi), 0, Math.sin(phi));
      const piece = bunches[Math.floor(r.next() * bunches.length)];
      const s = o.bunchSize * r.range(0.88, 1.1);
      const at = crown.top.clone().addScaledVector(horiz, crown.rad * 1.15);
      at.y -= crown.rad * r.range(0.3, 1.1);
      // Leaning out from the stem, on its stalk
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(-horiz.z, 0, horiz.x), r.range(0.2, 0.45)).multiply(yawQ(r.next() * Math.PI * 2));
      fruit.push({ piece, m: matrix(at, q, s), tint: tintOf(tr, o.tint * 0.5), scale: s });
    }
  }
  const list = o.lod ? fronds.map((f) => ({ ...f, piece: lodPiece(f.piece, o.lod) })) : fronds;
  // At a distance every other frond goes and the rest are widened
  const shown = o.lod >= 2 ? list.filter((_, i) => i % 3 !== 2).map((f) => ({ ...f, m: f.m.clone().scale(new THREE.Vector3(1.05, 1, 1.35)) })) : list;
  const hung = o.lod >= 2 && !o.around ? fruit.map((f) => ({ ...f, piece: pipOf(kit, f.piece) })) : fruit;
  const heartCost = hearts.reduce((sum, h) => sum + pieceCost(kit, h, 'heart'), 0);
  const budget = plantBudget(kit, o.target - heartCost);
  return meshes(
    emit(kit, 'heart', hearts, 'KitHearts'),
    emit(kit, 'frond', budget('frond', shown, true), 'KitFronds'),
    emit(kit, 'bunch', budget('bunch', hung), 'KitBunches')
  );
}

/**
 * Palm trunks of stacked rings, each widening to a lip: the scars old fronds leave. `userData.stripe`
 * alternates from ring to ring so a painted trunk (paintTrunk) shows them.
 */
export function palmTrunk(trunks: { pts: THREE.Vector3[]; rad: number[] }[], sides: number, lod: number): THREE.BufferGeometry {
  const P: number[] = [];
  const stripe: number[] = [];
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, s: number) => {
    P.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    stripe.push(s);
  };
  const n = Math.max(4, sides - lod);
  const band = (a: THREE.Vector3[], b: THREE.Vector3[], s: number) => {
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      tri(a[j], a[k], b[k], s);
      tri(a[j], b[k], b[j], s);
    }
  };
  for (const { pts, rad } of trunks) {
    const lengths = [0];
    for (let i = 1; i < pts.length; i++) lengths.push(lengths[i - 1] + pts[i].distanceTo(pts[i - 1]));
    const total = lengths[lengths.length - 1];
    const at = (d: number) => {
      let i = 1;
      while (i < pts.length - 1 && lengths[i] < d) i++;
      const t = clamp((d - lengths[i - 1]) / Math.max(1e-6, lengths[i] - lengths[i - 1]), 0, 1);
      return { p: pts[i - 1].clone().lerp(pts[i], t), T: pts[i].clone().sub(pts[i - 1]).normalize(), r: lerp(rad[i - 1], rad[i], t) };
    };
    const step = clamp(rad[rad.length - 1] * 2.2, 0.1, 0.5) * [1, 1.8, 3.5][lod];
    const count = Math.max(2, Math.round(total / step));
    const ring = (d: number, wide: number, spin: number) => {
      const { p, T, r } = at(d);
      const u = new THREE.Vector3(1, 0, 0).addScaledVector(T, -T.x).normalize();
      // The ring must wind around +T for both the side bands and the tip fan.
      const v = new THREE.Vector3().crossVectors(T, u);
      return Array.from({ length: n }, (_, j) => {
        const a = ((j + spin) / n) * Math.PI * 2;
        return p.clone().addScaledVector(u, Math.cos(a) * r * wide).addScaledVector(v, Math.sin(a) * r * wide);
      });
    };
    let below: THREE.Vector3[] | null = null;
    for (let i = 0; i < count; i++) {
      // (far away the rings barely flare: long slopes facing down would read as dark)
      const low = ring((total * i) / count, lod > 1 ? 1.02 : i ? 0.9 : 1.15, (i % 2) * 0.5);
      // Stop before the next ring so its lip slopes up instead of folding inside out.
      const high = ring((total * (i + 0.92)) / count, lod > 1 ? 1.08 : 1.17, (i % 2) * 0.5);
      if (below) band(below, low, 0.95);
      // Far away the rings are long and only a few, so they are all one shade
      band(low, high, lod > 1 ? 0.55 : i % 2 ? 0.72 : 0.18);
      below = high;
    }
    // The head of the stem, inside the fronds
    const end = at(total);
    const neck = ring(total, 1.5, 0).map((p) => p.addScaledVector(end.T, end.r * 1.6));
    band(below!, neck, 0.5);
    const tip = end.p.clone().addScaledVector(end.T, end.r * 4);
    for (let j = 0; j < n; j++) tri(neck[j], neck[(j + 1) % n], tip, 0.6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.computeVertexNormals();
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((P.length / 3) * 2), 2));
  g.userData.stripe = Float32Array.from(stripe);
  return g;
}

/* ------------------------------------------------------------ conifers */

export interface KitConiferOptions {
  triangleTarget: number;
  wood?: { full: number; current: number };
  seed: number;
  lod: number;
  /** The trunk */
  path: THREE.Vector3[];
  rad: number[];
  /** Where the crown starts and ends, and how wide it is at the bottom */
  from: number;
  top: number;
  radius: number;
  tiers: number;
  size: number;
  density: number;
  tint: number;
}

/** A tier goes round its origin; a branch reaches out to one side of it. */
const isTier = (p: KitPiece) => Math.hypot(p.mid.x, p.mid.z) < 0.3 * halfWidth(p);

export function buildKitConifer(kit: PlantKit, o: KitConiferOptions): THREE.Mesh[] {
  const all = piecesOf(kit, 'conifer');
  if (!all.length) return [];
  const tiersOf = all.filter(isTier);
  const branches = all.filter((p) => !isTier(p)).map(canonOf);
  const r = rand(seedOf(o.seed, 89));
  const tr = rand(seedOf(o.seed, 97));
  const whole = tiersOf.length >= branches.length;
  const budget = o.triangleTarget;
  const cost = (p: KitPiece) => p.tris * (kit.twoSided ? 2 : 1);
  const meanCost = (whole ? tiersOf : branches).reduce((t, p) => t + cost(p), 0) / (whole ? tiersOf : branches).length;
  let n = clamp(Math.round((o.tiers + (whole ? 3 : 6)) * o.density), 4, 24);
  let around = 13 * Math.sqrt(o.density);
  // Light pieces: more branches to the tier, while there is room
  while (!whole && around < 18 * Math.sqrt(o.density) && n * (around + 1) * 0.8 * meanCost < budget) around++;
  // Heavy pieces: fewer of them rather than a huge tree
  while (whole ? n > 3 && (n + 1) * meanCost > budget : (n > 3 || around > 3) && (n * around * 0.9 + 4) * meanCost > budget) {
    if (!whole && around > 5) around -= 0.5;
    else if (n > 3) n--;
    else around -= 0.5;
  }
  const trunkAt = (y: number) => {
    let i = 1;
    while (i < o.path.length - 1 && o.path[i].y < y) i++;
    const a = o.path[i - 1], b = o.path[i];
    const t = clamp((y - a.y) / Math.max(1e-6, b.y - a.y), 0, 1);
    return { p: a.clone().lerp(b, t), r: lerp(o.rad[i - 1], o.rad[i], t) };
  };
  // The gap between whorls decreases in proportion to the remaining crown radius.
  const fraction = (i: number) => (1 - 0.2 ** (i / n)) / 0.8;
  const height = (i: number) => lerp(o.from, o.top, fraction(i));
  const nearest = (pool: KitPiece[], reach: number, size: (p: KitPiece) => number) => {
    let best = Infinity;
    let chosen = pool[0];
    let ties = 0;
    for (const p of pool) {
      const error = Math.abs(size(p) - reach);
      if (error < best) { best = error; chosen = p; ties = 1; }
      else if (error === best && r.next() < 1 / ++ties) chosen = p;
    }
    return chosen;
  };
  const radiusAt = (f: number) => o.radius * o.size * lerp(1, 0.2, f);
  const list: Inst[] = [];
  const cones: Inst[] = [];
  const tone = toneOf(kit, all, 0.58);
  const heart = toneOf(kit, all, 0.35);
  for (let i = 0; i < n; i++) {
    const f = fraction(i);
    const y = height(i);
    const step = height(i+1) - y;
    const R = radiusAt(f) * r.range(0.93, 1.07);
    const tall = Math.max(step * 2, R * 0.6);
    if (whole) {
      const piece = nearest(tiersOf, R, halfWidth);
      const s = R / Math.max(1e-4, halfWidth(piece));
      const high = Math.max(1e-4, piece.max.y - piece.min.y);
      const sy = clamp(tall / high, s * 0.8, s * 1.25);
      const at = trunkAt(y).p.setY(y - piece.min.y * sy);
      list.push({ piece, m: matrix(at, yawQ(r.next() * Math.PI * 2), new THREE.Vector3(s, sy, s)), tint: tintOf(tr, o.tint), scale: s });
      continue;
    }
    // A dark heart round the trunk, so the tier cannot be seen through
    cones.push(coneInst(trunkAt(y - step * 0.25).p.setY(y - step * 0.25), R * 0.34, tall * 0.9, r.next() * 6, heart, tintOf(tr, o.tint * 0.5).map((v) => v * 0.85) as [number, number, number]));
    const m = Math.max(3, Math.round(lerp(around, around * 0.75, f)));
    const turn = r.next() * Math.PI * 2;
    for (let j = 0; j < m; j++) {
      const reach = R * r.range(0.9, 1.1);
      const piece = nearest(branches, reach, p => p.max.x);
      const phi = turn + (j * Math.PI * 2) / m + r.sym() * 0.25;
      const rise = (lerp(-17, 24, f) + r.sym() * 7) * DEG;
      const horiz = new THREE.Vector3(Math.cos(phi), 0, Math.sin(phi));
      const h = y + (j % 2) * step * 0.45 + r.range(0, 0.2) * step;
      const trunk = trunkAt(h);
      const s = reach / Math.max(1e-4, piece.max.x);
      const q = yawQ(-phi).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rise));
      const wide = s * clamp(16 / m, 1, 1.25);
      list.push({ piece, m: matrix(trunk.p.setY(h).addScaledVector(horiz, trunk.r * 0.5), q, new THREE.Vector3(s, s, wide)), tint: tintOf(tr, o.tint), scale: s });
    }
  }
  // The leader: a last small tier, or a few branches standing up
  const tipR = radiusAt(1) * 0.85;
  const step = o.top - height(n-1);
  const tipY = o.top - step * 0.65;
  const leaders = piecesOf(kit, 'leader');
  const leader: Inst[] = [];
  const tipH = Math.max(step * 1.5, o.top + step * 0.6 - tipY);
  if (leaders.length) {
    const piece = nearest(leaders, tipR, halfWidth);
    const s = Math.max(tipH / Math.max(0.01, piece.max.y-piece.min.y), tipR / Math.max(0.01, halfWidth(piece)));
    leader.push({ piece, m: matrix(trunkAt(tipY).p.setY(tipY-piece.min.y*s), yawQ(r.next()*6), s), tint: tintOf(tr, o.tint), scale: s });
  } else if (whole) {
    const piece = nearest(tiersOf, tipR, halfWidth);
    const s = tipR / Math.max(1e-4, halfWidth(piece));
    const sy = clamp(tipH / Math.max(1e-4, piece.max.y - piece.min.y), s * 0.8, s * 1.25);
    list.push({ piece, m: matrix(trunkAt(tipY).p.setY(tipY - piece.min.y * sy), yawQ(r.next() * 6), new THREE.Vector3(s, sy, s)), tint: tintOf(tr, o.tint), scale: s });
  } else {
    for (let j = 0; j < 4; j++) {
      const piece = nearest(branches, tipH, p => p.max.x);
      const s = (j ? tipH * 0.75 : tipH) / Math.max(1e-4, piece.max.x);
      const q = yawQ((-j * Math.PI * 2) / 3).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (j ? 58 : 90) * DEG));
      list.push({ piece, m: matrix(trunkAt(tipY).p.setY(tipY), q, s), tint: tintOf(tr, o.tint), scale: s });
    }
  }
  const take = plantBudget(kit, budget);
  let tip = take('leader', leader);
  let layers = take('conifer', list, true);
  let cores = take('conifer', cones);
  if (o.lod > 0) {
    // Use the actual LOD0 selection (including wood), not the user cap.
    // Keep real branch silhouettes at a distance and sample across all tiers.
    const sum = (items: Inst[], role: KitRole = 'conifer') =>
      items.reduce((t,it) => t + pieceCost(kit,it,role),0);
    const full = sum(tip,'leader') + sum(layers) + sum(cores) + (o.wood?.full ?? 0);
    const target = Math.max(1, Math.round(full * (o.lod === 1 ? 0.5 : 0.2)) - (o.wood?.current ?? 0));
    const fit = plantBudget(kit, target);
    tip = fit('leader', tip.filter(it => pieceCost(kit,it,'leader') <= target * 0.4));
    const room = target - sum(tip,'leader');
    // Thin individual pieces first when that still fills the budget.
    // Whole tiers that cannot fit get a simple silhouette in their place.
    for (let level = 1; level <= o.lod; level++) {
      const simpler = layers.map(it => ({ ...it, piece: thinOf(it.piece) }));
      if (sum(simpler) < room * 0.9) break;
      layers = simpler;
    }
    const selected = fit('conifer', layers);
    if (whole) {
      const kept = new Set(selected);
      cores = layers.filter(it => !kept.has(it)).map(it => {
        const at = new THREE.Vector3().setFromMatrixPosition(it.m);
        const radius = it.scale * halfWidth(it.piece);
        return coneInst(at, radius*0.92, Math.max(radius*0.6, (it.piece.max.y-it.piece.min.y)*it.scale), 0, tone, it.tint);
      });
    }
    layers = selected;
    if (!layers.length && !tip.length && !whole) {
      // A kit branch can cost more than the entire distant tree.
      // Keep the crown envelope even when LOD0 had no room for inner cones.
      cores = Array.from({length:n}, (_, i) => {
        const y = height(i), R = radiusAt(fraction(i));
        return coneInst(trunkAt(y).p.setY(y), R*0.92, Math.max((height(i+1)-y)*2, R*0.6), 0, tone, [1,1,1]);
      });
    }
    cores = fit('conifer', cores, !layers.length && !tip.length);
  }
  return meshes(emit(kit, 'conifer', [...cores, ...layers], 'KitConifer'), emit(kit, 'leader', tip, 'KitConiferTop'));
}

/** A plain ragged cone standing for a tier at a distance. */
function coneInst(at: THREE.Vector3, r: number, h: number, turn: number, tone: Face | undefined, tint: [number, number, number]): Inst {
  const n = 7;
  const rim = Array.from({ length: n }, (_, j) => {
    const a = turn + (j / n) * Math.PI * 2;
    const k = j % 2 ? 0.82 : 1;
    return [Math.cos(a) * r * k, j % 2 ? h * 0.08 : 0, -Math.sin(a) * r * k];
  });
  const P: number[] = [];
  rim.forEach((a, j) => {
    const b = rim[(j + 1) % n];
    P.push(...a, ...b, 0, h, 0);
    P.push(...b, ...a, 0, h * 0.25, 0);
  });
  return { piece: solidPiece('cone', P, tone), m: new THREE.Matrix4().makeTranslation(at.x, at.y, at.z), tint, scale: 1 };
}

/* ------------------------------------------------------------ patches and hanging strands */

export type KitPatch = 'fern' | 'reed' | 'pads' | 'mushroom' | 'vines';

export interface KitPatchOptions {
  target: number;
  seed: number;
  lod: number;
  count: number;
  radius: number;
  size: number;
  flowers: number;
  tint: number;
  arch?: number;
  topLeaves?: number;
  report?: (message: string) => void;
  wind?: number;
  petals?: number;
  /** Hanging strands: the length of the line they hang from, its height, how far they reach down, how many */
  width: number;
  height: number;
  drop: number;
  density: number;
}

interface Disc {
  x: number;
  z: number;
  r: number;
}

/** A free point of the patch for something of radius `rad`, or null. */
function spot(taken: Disc[], rad: number, radius: number, gap: number, r: Rand, tries = 60): Disc | null {
  for (let i = 0; i < tries; i++) {
    const a = r.next() * Math.PI * 2;
    const d = Math.sqrt(r.next()) * radius;
    const p = { x: Math.cos(a) * d, z: Math.sin(a) * d, r: rad };
    if (taken.every((t) => Math.hypot(t.x - p.x, t.z - p.z) >= (t.r + rad) * gap)) {
      taken.push(p);
      return p;
    }
  }
  return null;
}

export function buildKitPatch(kit: PlantKit, kind: KitPatch, o: KitPatchOptions): THREE.Mesh[] {
  if (kind === 'vines') return vines(kit, o);
  const role: KitRole = kind === 'pads' ? 'pad' : kind;
  const pieces = piecesOf(kit, role);
  if (!pieces.length) return [];
  const r = rand(seedOf(o.seed, 101));
  const tr = rand(seedOf(o.seed, 103));
  // Further away: fewer, each a little larger
  const share = [1, 0.65, 0.4][o.lod];
  const grow = [1, 1.14, 1.35][o.lod];
  const want = Math.max(1, Math.round(o.count));
  const keep = <T>(list: T[]) => list.slice(0, Math.max(1, Math.ceil(list.length * share)));
  const pick = () => pieces[Math.floor(r.next() * pieces.length)];
  const rim = (p: Disc) => Math.hypot(p.x, p.z) / Math.max(1e-6, o.radius);
  const stand = (piece: KitPiece, x: number, z: number, s: number, q: THREE.Quaternion, amount = o.tint, y = 0): Inst => ({
    piece,
    m: matrix(new THREE.Vector3(x, y, z), q, s),
    tint: tintOf(tr, amount),
    scale: s,
  });
  const taken: Disc[] = [];
  const main: Inst[] = [];
  const extra: { role: KitRole; name: string; list: Inst[] }[] = [];
  const take = plantBudget(kit, o.target);
  const patch = (role: KitRole, shown: Inst[], name: string) => meshes(
    emit(kit, role, take(role, trimmed(kit, shown, o.lod), true), name),
    ...extra.map(e => emit(kit, e.role, take(e.role, trimmed(kit, e.list, o.lod)), e.name))
  );
  const flowers = piecesOf(kit, 'flower');
  /** Small flowers in the gaps of the patch. */
  const sprinkle = (count: number) => {
    const list: Inst[] = [];
    for (let i = 0; i < count && flowers.length; i++) {
      const piece = flowers[Math.floor(r.next() * flowers.length)];
      const s = o.size * r.range(0.9, 1.2);
      const p = spot(taken, halfWidth(piece) * s, o.radius * 1.1, 0.5, r);
      if (p) list.push(stand(piece, p.x, p.z, s, yawQ(r.next() * 6), o.tint * 0.5));
    }
    if (o.lod < 2 && list.length) extra.push({ role: 'flower', name: 'KitFlowers', list: keep(list) });
  };

  if (kind === 'pads') {
    const pads: (Disc & { s: number })[] = [];
    for (let i = 0; i < want * 3 && pads.length < want; i++) {
      const piece = pick();
      const s = o.size * r.range(0.62, 1.15);
      const p = spot(taken, halfWidth(piece) * s, o.radius, 0.92, r, 20);
      if (!p) continue;
      pads.push({ ...p, s });
      // Flat on the water; a hair apart in height so two that touch do not flicker
      const y = 0.004 + (pads.length % 4) * 0.0015 - Math.min(0, piece.mid.y) * s;
      main.push(stand(piece, p.x, p.z, s * grow, yawQ(r.next() * Math.PI * 2), o.tint, y));
    }
    const blooms = piecesOf(kit, 'waterflower');
    const list: Inst[] = [];
    const count = blooms.length ? Math.round(o.flowers * pads.length) : 0;
    for (let i = 0; i < count; i++) {
      const piece = blooms[Math.floor(r.next() * blooms.length)];
      const s = o.size * r.range(0.85, 1.15);
      const rad = halfWidth(piece) * s;
      // In open water by preference, else resting on a leaf
      let p: Disc | null = spot(taken, rad * 0.9, o.radius, 0.9, r, 25);
      // Flowers are authored with their origin on the water, including submerged stems.
      if (!p) {
        const on = pads[Math.floor(r.next() * pads.length)];
        const a = r.next() * Math.PI * 2;
        p = { x: on.x + Math.cos(a) * on.r * 0.4, z: on.z + Math.sin(a) * on.r * 0.4, r: rad };
        const q = p;
        if (list.some((it) => Math.hypot(it.m.elements[12] - q.x, it.m.elements[14] - q.z) < rad * 1.8)) continue;
      }
      list.push(stand(piece, p.x, p.z, s, yawQ(r.next() * 6), o.tint * 0.4, 0));
    }
    if (list.length) extra.push({ role: 'waterflower', name: 'KitWaterFlowers', list: keep(list) });
    const loose = piecesOf(kit, 'petal');
    const petals: Inst[] = [];
    for (let i = 0; loose.length && i < Math.round((o.petals ?? 0.4) * pads.length * 3); i++) {
      const piece = loose[Math.floor(r.next() * loose.length)];
      const s = o.size * r.range(0.75, 1.15);
      const p = spot(taken, halfWidth(piece) * s, o.radius * 1.1, 0.92, r);
      if (p) petals.push(stand(piece, p.x, p.z, s, yawQ(r.next() * 6), o.tint, 0.002));
    }
    if (petals.length && o.lod < 2) extra.push({ role: 'petal', name: 'KitPetals', list: keep(petals) });
    return patch('pad', keep(main), 'KitPads');
  }

  if (kind === 'mushroom') {
    const groups = Math.max(1, Math.round(want / 5));
    const centres: Disc[] = [];
    const big = Math.max(...pieces.map(halfWidth)) * o.size;
    for (let g = 0; g < groups; g++) {
      const c = spot(centres, big * 2.6, o.radius * 0.85, 0.9, r) ?? spot(centres, 0, o.radius, 0, r)!;
      const own = Math.ceil((want - main.length) / (groups - g));
      for (let i = 0, made = 0; i < own * 8 && made < own; i++) {
        const piece = pick();
        // One big one, the young ones crowding round its foot
        const s = o.size * (made ? r.range(0.4, 0.82) : r.range(1.15, 1.35));
        const rad = halfWidth(piece) * s;
        const a = r.next() * Math.PI * 2;
        const d = made ? r.range(0.7, 2.6) * big : 0;
        const p = { x: c.x + Math.cos(a) * d, z: c.z + Math.sin(a) * d, r: rad };
        if (taken.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < (t.r + rad) * 0.72)) continue;
        taken.push(p);
        made++;
        const lean = made > 1 ? r.range(0.06, 0.3) : r.range(0, 0.07);
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.sin(a), 0, -Math.cos(a)), lean).multiply(yawQ(r.next() * 6));
        main.push(stand(piece, p.x, p.z, s, q));
      }
    }
    return patch('mushroom', keep(main).map(i => o.lod ? { ...i, piece: lodPiece(i.piece, o.lod) } : i), 'KitMushrooms');
  }

  if (kind === 'fern') {
    const flat = pieces.map(canonOf);
    // A single frond reaches to one side of its origin; a plant is all round it
    const frond = pieces.map((p, i) => !isTier(p) || (flat[i].min.x > -0.2 * flat[i].max.x && flat[i].max.x > p.max.y * 1.5));
    const singles = flat.filter((_, i) => frond[i]);
    for (let i = 0; i < want; i++) {
      const at = Math.floor(r.next() * pieces.length);
      const s = o.size * r.range(0.8, 1.15);
      const reach = (frond[at] ? flat[at].max.x * 0.7 : halfWidth(pieces[at])) * s;
      const p = spot(taken, reach, o.radius, 0.6, r, 40) ?? spot(taken, reach, o.radius, 0.3, r, 40);
      if (!p) continue;
      const k = s * lerp(1.12, 0.82, rim(p));
      if (!frond[at]) {
        main.push(stand(pieces[at], p.x, p.z, k * grow, yawQ(r.next() * Math.PI * 2)));
        continue;
      }
      // A crown of fronds: upright young ones in the middle, older ones arching out low
      const alternate = singles[(singles.indexOf(flat[at]) + 1) % singles.length];
      const m = [9, 6, 4][o.lod];
      const turn = r.next() * Math.PI * 2;
      for (let j = 0; j < m; j++) {
        const own = j % 3 === 2 ? alternate : flat[at];
        const rise = (j % 3 === 0 ? r.range(52, 72) : r.range(24, 46)) * DEG;
        const phi = turn + j * 2.39996 + r.sym() * 0.2;
        const q = yawQ(-phi).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rise));
        const piece = bentOf(own, r.range(38, 70));
        const len = k * r.range(0.82, 1.12) * grow;
        main.push({ piece, m: matrix(new THREE.Vector3(p.x + Math.cos(phi) * 0.02, 0.01, p.z + Math.sin(phi) * 0.02), q, len), tint: tintOf(tr, o.tint), scale: len });
      }
    }
    sprinkle(Math.round(o.flowers * want));
    const shown = keep(main).map((i) => (o.lod ? { ...i, piece: lodPiece(i.piece, o.lod) } : i));
    return patch('fern', shown, 'KitFerns');
  }

  // Reeds: dense stands, taller in the middle, with some grass at their feet
  const wind = (o.wind ?? 0) * DEG;
  const stems = Math.max(1, Math.round(want));
  for (let i = 0; i < stems; i++) {
    const piece = pick();
    const s = o.size * r.range(0.72, 1.15);
    const p = spot(taken, halfWidth(piece) * s, o.radius, 0.3, r, 30) ?? spot(taken, halfWidth(piece) * s, o.radius, 0, r)!;
    const q = yawQ(wind + r.sym() * 0.34).multiply(
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), r.range(0.02, 0.12))
    );
    main.push(stand(piece, p.x, p.z, s * lerp(1.15, 0.8, rim(p) ** 2) * grow, q));
  }
  const tufts = piecesOf(kit, 'grass');
  const feet: Inst[] = [];
  for (let i = 0; i < stems * 0.35 && tufts.length; i++) {
    const piece = tufts[Math.floor(r.next() * tufts.length)];
    const s = o.size * r.range(0.8, 1.15);
    const a = r.next() * Math.PI * 2;
    const d = Math.sqrt(r.next()) * o.radius * 1.15;
    feet.push(stand(piece, Math.cos(a) * d, Math.sin(a) * d, s * grow, yawQ(wind + r.sym() * 0.4)));
  }
  if (feet.length) extra.push({ role: 'grass', name: 'KitGrass', list: keep(feet) });
  sprinkle(Math.round(o.flowers * stems * 0.25));
  const shown = keep(main).map((i) => (o.lod ? { ...i, piece: lodPiece(i.piece, o.lod) } : i));
  return patch('reed', shown, 'KitReeds');
}

/** Strands hanging from a line along X at a height: two ragged rows, long and short. */
function vines(kit: PlantKit, o: KitPatchOptions): THREE.Mesh[] {
  const pieces = piecesOf(kit, 'vine');
  if (!pieces.length) return [];
  const r = rand(seedOf(o.seed, 107));
  const tr = rand(seedOf(o.seed, 109));
  const wide = Math.max(0.03, meanHalf(pieces) * 2 * o.size);
  const W = Math.max(0.1, o.width);
  const share = [1, 0.65, 0.45][o.lod];
  const spread = [1, 1.3, 1.6][o.lod];
  const n = clamp(Math.round((W / (wide * 0.55)) * o.density * share), 2, 160);
  const strands: Inst[][] = [];
  const shortest = pieces.reduce((a,b) => a.min.y > b.min.y ? a : b);
  const height = (x: number) => o.height + (o.arch ?? 0) * Math.max(0, 1 - (2*x/W)**2);
  const hang = (piece: KitPiece, x: number, z: number, from: number, length: number) => {
    const list: Inst[] = [];
    const own = Math.max(1e-3, -piece.min.y);
    // A long strand is several pieces one under another, rather than one stretched thin
    const parts = clamp(Math.round(length / (own * o.size)), 1, 5);
    const each = length / parts;
    const sy = Math.min(each / own, o.size * 1.5);
    for (let j = 0; j < parts; j++) {
      const sx = Math.min(sy * 1.2, o.size * r.range(0.9, 1.1) * spread * (1 - 0.1 * j));
      list.push({
        piece: lodPiece(piece, o.lod),
        m: matrix(new THREE.Vector3(x + r.sym() * wide * 0.08, from - j * own * sy * 0.9, z), yawQ(r.next() * Math.PI * 2), new THREE.Vector3(sx, sy, sx)),
        tint: tintOf(tr, o.tint),
        scale: sx,
      });
    }
    strands.push(list);
  };
  for (let i = 0; i < n; i++) {
    const x = -W / 2 + ((i + 0.5) / n) * W + (r.sym() * W) / n / 3;
    const z = (i % 2 ? 1 : -1) * wide * r.range(0.05, 0.3);
    const length = o.drop * r.range(0.45, 1.1);
    const from = height(x) - r.next() * 0.06;
    hang(pieces[Math.floor(r.next() * pieces.length)], x, z, from, length);
    // Short ones between, so the top is thick
    const filler = Math.min(W / 2, x + W / n / 2);
    hang(shortest, filler, -z * 1.3, height(filler) + 0.02, o.drop * r.range(0.18, 0.36));
  }
  const leaves = piecesOf(kit, 'clump');
  const top: Inst[] = [];
  const count = Math.round(n * (o.topLeaves ?? 0.45));
  for (let i = 0; leaves.length && i < count; i++) {
    const piece = leaves[Math.floor(r.next() * leaves.length)];
    const x = W * ((i + 0.5) / count - 0.5);
    const s = Math.min(o.size, wide / Math.max(0.01, halfWidth(piece))) * r.range(0.8, 1.1);
    const at = new THREE.Vector3(x, height(x) - piece.mid.y * s, 0);
    top.push({ piece: lodPiece(piece, o.lod), m: matrix(at, yawQ(r.next()*6), s), scale: s, tint: tintOf(tr, o.tint) });
  }
  // Reserve space for both roles. Sample across the arch before extending
  // any strands and never buy a lower piece if its parent was left out.
  const rows = strands.map(s => trimmed(kit, s, o.lod));
  const cheapest = Math.min(...rows.map(s => pieceCost(kit, s[0], 'vine')));
  const leafBudget = Math.max(0, o.target - cheapest);
  const reserve = Math.min(leafBudget, Math.floor(o.target * 0.3));
  const first = plantBudget(kit, reserve)('clump', top);
  if (!first.length && top.length) first.push(...plantBudget(kit, leafBudget)('clump', top).slice(0,1));
  const take = plantBudget(kit, o.target);
  const foliage = take('clump', first);
  const chosen: Inst[] = [];
  let active = rows;
  for (let i = 0; active.length; i++) {
    const row = active.map(s => s[i]);
    const kept = new Set(take('vine', row, i === 0));
    chosen.push(...kept);
    active = active.filter((s, j) => kept.has(row[j]) && s.length > i + 1);
  }
  foliage.push(...take('clump', top.filter(it => !foliage.includes(it))));
  const requested = rows.flat();
  const total = requested.length + top.length;
  const placed = chosen.length + foliage.length;
  if (o.report && placed < total * 0.8) {
    const required = requested.reduce((n,it) => n + pieceCost(kit,it,'vine'),0)
      + top.reduce((n,it) => n + pieceCost(kit,it,'clump'),0);
    o.report(omissionNote('vine patch', total, placed, required, o.lod));
  }
  return meshes(emit(kit, 'vine', chosen, 'KitVines'), emit(kit, 'clump', foliage, 'KitVineLeaves'));
}
/** Cut long faces across the stem before bending. Even a low-poly trunk with just
 * two end rings can follow a curved skeleton without losing its UV seams. */
function trunkRings(p: KitPiece, cuts: number[], budget: number): KitPiece {
  const pos = Array.from(p.pos), nor = Array.from(p.nor), uv = Array.from(p.uv), col = Array.from(p.col);
  let faces = Array.from(p.idx);
  let slots = Array.from(p.slots ?? new Uint16Array(p.tris));
  for (const cut of cuts) {
    const y = lerp(p.min.y, p.max.y, cut);
    const next: number[] = [];
    const splits = new Map<string, number>();
    const nextSlots: number[] = [];
    const split = (a: number, b: number) => {
      const key = Math.min(a,b) + ':' + Math.max(a,b);
      if (splits.has(key)) return splits.get(key)!;
      const t = (y - pos[a*3+1]) / (pos[b*3+1] - pos[a*3+1]);
      const id = pos.length / 3;
      for (const attr of [pos, nor, uv, col]) {
        const stride = attr === uv ? 2 : 3;
        for (let k=0; k<stride; k++) attr.push(lerp(attr[a*stride+k],attr[b*stride+k],t));
      }
      splits.set(key, id);
      return id;
    };
    for (let i=0; i<faces.length; i+=3) {
      const tri = faces.slice(i,i+3);
      const side = tri.map(id => pos[id*3+1] - y);
      if (Math.min(...side) >= -1e-6 || Math.max(...side) <= 1e-6) {
        next.push(...tri);
        nextSlots.push(slots[i/3]);
        continue;
      }
      const low: number[] = [], high: number[] = [];
      for (let j=0; j<3; j++) {
        const k = (j+1)%3;
        if (side[j] <= 0) low.push(tri[j]);
        if (side[j] >= 0) high.push(tri[j]);
        if (side[j]*side[k]<0) {
          const id = split(tri[j],tri[k]);
          low.push(id);
          high.push(id);
        }
      }
      for (const poly of [low,high]) {
        for (let j=2; j<poly.length; j++) { next.push(poly[0],poly[j-1],poly[j]); nextSlots.push(slots[i/3]); }
      }
    }
    if (next.length > budget * 3) break;
    faces = next;
    slots = nextSlots;
  }
  if (faces.length === p.idx.length) return p;
  return { ...p, pos: Float32Array.from(pos), nor: Float32Array.from(nor), uv: Float32Array.from(uv),
    col: Float32Array.from(col), idx: Uint32Array.from(faces), slots: Uint16Array.from(slots), tris: faces.length/3 };
}


// Intersect the actual triangles so even a model with just two end rings can
// lean. The median ignores isolated flared roots and a tapered tip.
const profiles = new WeakMap<KitPiece, { radius: number; centres: THREE.Vector3[] }>();
function trunkProfile(p: KitPiece) {
  const cached = profiles.get(p);
  if (cached) return cached;
  const centres: THREE.Vector3[] = [], radii: number[] = [];
  const point = new THREE.Vector3(), other = new THREE.Vector3();
  for (let k = 0; k <= 32; k++) {
    const y = lerp(p.min.y, p.max.y, k / 32);
    const box = new THREE.Box3();
    for (let i = 0; i < p.idx.length; i++) {
      const a = p.idx[i] * 3, b = p.idx[i % 3 === 2 ? i - 2 : i + 1] * 3;
      const lo = p.pos[a + 1], hi = p.pos[b + 1];
      if (y < Math.min(lo, hi) || y > Math.max(lo, hi)) continue;
      point.fromArray(p.pos, a);
      if (lo !== hi) point.lerp(other.fromArray(p.pos, b), (y - lo) / (hi - lo));
      box.expandByPoint(point);
    }
    const size = box.getSize(point);
    const radius = Math.max(size.x, size.z) / 2;
    if (radius > 1e-6) radii.push(radius);
    if (!box.isEmpty()) centres.push(box.getCenter(new THREE.Vector3()).setY(y));
  }
  radii.sort((a,b) => a-b);
  const result = { radius: radii[Math.floor(radii.length / 2)] ?? halfWidth(p), centres };
  profiles.set(p, result);
  return result;
}

/** Map a model's local Y to distance along the same stems that carry the crown.
 * Transport a frame between samples so bends don't introduce abrupt roll. */
export function kitTrunks(kit: PlantKit, stems: { pts: THREE.Vector3[]; rad: number[] }[],
                          mode: 'generated' | 'kit' | 'segments', seed: number, lod: number, target: number, thickness = 1) {
  if (!mode || mode === 'generated') return null;
  const pool = piecesOf(kit, mode === 'segments' ? 'segment' : 'trunk')
    .filter(p => p.max.y - p.min.y > 1e-5 && halfWidth(p) > 1e-5);
  if (!pool.length) return null;
  const r = rand(seedOf(seed, 401));
  const parts: Inst[] = [];
  for (const {pts, rad} of stems) {
    if (pts.length < 2) continue;
    const dist = [0];
    const frames: THREE.Quaternion[] = [];
    let last = UP;
    let frame = new THREE.Quaternion();
    pts.forEach((v, i) => {
      if (i) dist.push(dist[i-1] + v.distanceTo(pts[i-1]));
      const dir = pts[Math.min(pts.length-1, i+1)].clone().sub(pts[Math.max(0,i-1)]).normalize();
      if (dir.lengthSq()) {
        frame = new THREE.Quaternion().setFromUnitVectors(last, dir).multiply(frame);
        last = dir;
      }
      frames.push(frame);
    });
    const length = dist[dist.length - 1];
    if (length < 1e-5) continue;
    const model = pool[Math.floor(r.next() * pool.length)];
    const { radius, centres } = trunkProfile(model);
    const scale = clamp(thickness, 0.25, 3) / Math.max(1e-5, radius);
    const natural = (model.max.y - model.min.y) * Math.max(0.001, rad[0]) * scale;
    const cap = Math.floor(target * 0.6 / (stems.length * Math.max(1, model.tris)));
    const count = mode === 'kit' ? 1 : Math.max(1, Math.min(96, cap, Math.round(length / natural)));
    const original = lodPiece(model,lod);
    const samples = Math.min(10 >> lod, pts.length - 2);
    const cuts = Array.from({length:samples}, (_,k) =>
      dist[Math.round((k+1)*(pts.length-1)/(samples+1))]/length);
    const p = count === 1 && cuts.length ? trunkRings(original, cuts, target * 0.6 / stems.length) : original;
    let angle = r.next() * Math.PI * 2;
    for (let j = 0; j < count; j++) {
      const h = Math.max(1e-5, p.max.y - p.min.y);
      const sy = length / (count*h);
      const turn = yawQ(angle);
      angle += r.sym() * 0.23;
      const q = new THREE.Quaternion();
      const at = new THREE.Vector3();
      const bent = turned(p, (v, n) => {
        const d = length * (j + (v.y - p.min.y)/h) / count;
        let i = 1;
        while (i < pts.length - 1 && dist[i] < d) i++;
        const t = clamp((d-dist[i-1]) / Math.max(1e-8, dist[i]-dist[i-1]), 0, 1);
        const sx = Math.max(0.001, lerp(rad[i-1],rad[i],t)) * scale;
        if (centres.length > 1) {
          let k = 1;
          while (k < centres.length - 1 && centres[k].y < v.y) k++;
          const a = centres[k - 1], b = centres[k];
          const f = clamp((v.y - a.y) / (b.y - a.y), 0, 1);
          v.x -= lerp(a.x, b.x, f);
          v.z -= lerp(a.z, b.z, f);
          // Inverse transpose of the shear that removes the original lean.
          n.y += (n.x * (b.x - a.x) + n.z * (b.z - a.z)) / (b.y - a.y);
        }
        q.slerpQuaternions(frames[i-1], frames[i], t).multiply(turn);
        at.lerpVectors(pts[i-1], pts[i], t);
        v.set(v.x*sx, 0, v.z*sx).applyQuaternion(q).add(at);
        n.set(n.x/sx, n.y/sy, n.z/sx).normalize().applyQuaternion(q);
      });
      parts.push({ piece: bent, m: new THREE.Matrix4(), tint: [1,1,1], scale: 1 });
    }
  }
  return emit(kit, 'trunk', parts, 'KitTrunk');
}
