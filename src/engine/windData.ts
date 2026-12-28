/*
 * Per-vertex wind data for exported meshes.
 *
 * Idea from ProcThreeTree / TreeGen Studio (MIT, SamG-Coder): bake how each vertex
 * hangs off the tree into a vertex attribute, so an engine shader can sway the
 * trunk, swing each main limb on its own phase and flutter the leaves, instead of
 * bending everything by height alone.
 *
 * Layout (glTF TEXCOORD_2 + TEXCOORD_3, which Godot imports as CUSTOM0.xyzw):
 *   x  weight   0..1 path distance from the ground along the branches, over the longest path
 *   y  phase    0..1 one value per main limb and everything growing from it (0 on the trunk)
 *   z  bend     0..1 path distance from the main limb's base, over the longest limb path
 *   w  flutter  0..1 1 on leaves, cards and grass, 0 on bark
 * Phase is constant across a limb and its twigs, and weight and bend grow continuously
 * along every path, so joints stay attached while the shader moves them.
 */
import * as THREE from 'three';

export interface WindBranch {
  pts: THREE.Vector3[];
  level: number;
  length: number;
  d0?: number;
  lim?: number;
  ld0?: number;
}

interface Skel {
  /** ax ay az bx by bz g0 g1 l0 l1 lim branch t0 t1 per segment */
  seg: Float32Array;
  n: number;
  maxG: number;
  maxL: number;
  cell: number;
  min: THREE.Vector3;
  grid: Map<number, number[]>;
}

const S = 14;
const key = (x: number, y: number, z: number) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
const fract = (v: number) => v - Math.floor(v);
const hash1 = (n: number) => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453);

export type { Skel };
export const SEG = S;
export function skeleton(branches: WindBranch[]): Skel | null {
  const segs: number[] = [];
  let maxG = 0;
  let maxL = 0;
  const box = new THREE.Box3();
  for (let bi = 0; bi < branches.length; bi++) {
    const b = branches[bi];
    const n = b.pts.length;
    if (n < 2) continue;
    const d0 = b.d0 ?? 0;
    const ld0 = b.ld0 ?? 0;
    const lim = b.lim ?? -1;
    for (let i = 0; i < n - 1; i++) {
      const a = b.pts[i];
      const c = b.pts[i + 1];
      const t0 = i / (n - 1);
      const t1 = (i + 1) / (n - 1);
      const g0 = d0 + t0 * b.length;
      const g1 = d0 + t1 * b.length;
      const l0 = lim >= 0 ? ld0 + t0 * b.length : 0;
      const l1 = lim >= 0 ? ld0 + t1 * b.length : 0;
      segs.push(a.x, a.y, a.z, c.x, c.y, c.z, g0, g1, l0, l1, lim, bi, t0, t1);
      maxG = Math.max(maxG, g1);
      maxL = Math.max(maxL, l1);
      box.expandByPoint(a).expandByPoint(c);
    }
  }
  const n = segs.length / S;
  if (!n) return null;
  const size = box.getSize(new THREE.Vector3());
  const cell = Math.max(0.05, Math.max(size.x, size.y, size.z) / 24);
  const seg = Float32Array.from(segs);
  const grid = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const o = i * S;
    const x0 = Math.floor((Math.min(seg[o], seg[o + 3]) - box.min.x) / cell);
    const x1 = Math.floor((Math.max(seg[o], seg[o + 3]) - box.min.x) / cell);
    const y0 = Math.floor((Math.min(seg[o + 1], seg[o + 4]) - box.min.y) / cell);
    const y1 = Math.floor((Math.max(seg[o + 1], seg[o + 4]) - box.min.y) / cell);
    const z0 = Math.floor((Math.min(seg[o + 2], seg[o + 5]) - box.min.z) / cell);
    const z1 = Math.floor((Math.max(seg[o + 2], seg[o + 5]) - box.min.z) / cell);
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++)
        for (let z = z0; z <= z1; z++) {
          const k = key(x, y, z);
          const l = grid.get(k);
          if (l) l.push(i);
          else grid.set(k, [i]);
        }
  }
  return { seg, n, maxG: Math.max(maxG, 1e-3), maxL: Math.max(maxL, 1e-3), cell, min: box.min.clone(), grid };
}

/** Nearest segment to p: returns [segment index, parameter along it, distance]. */
export function nearest(sk: Skel, px: number, py: number, pz: number, out: number[]) {
  const cx = Math.floor((px - sk.min.x) / sk.cell);
  const cy = Math.floor((py - sk.min.y) / sk.cell);
  const cz = Math.floor((pz - sk.min.z) / sk.cell);
  let best = -1;
  let bestD = Infinity;
  let bestT = 0;
  const test = (i: number) => {
    const o = i * S;
    const ax = sk.seg[o], ay = sk.seg[o + 1], az = sk.seg[o + 2];
    const dx = sk.seg[o + 3] - ax, dy = sk.seg[o + 4] - ay, dz = sk.seg[o + 5] - az;
    const ll = dx * dx + dy * dy + dz * dz;
    let t = ll > 0 ? ((px - ax) * dx + (py - ay) * dy + (pz - az) * dz) / ll : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = ax + dx * t - px, qy = ay + dy * t - py, qz = az + dz * t - pz;
    const d = qx * qx + qy * qy + qz * qz;
    if (d < bestD) {
      bestD = d;
      best = i;
      bestT = t;
    }
  };
  // Grow the search shell until no unvisited cell can hold anything closer.
  for (let r = 0; r <= 48; r++) {
    for (let x = cx - r; x <= cx + r; x++)
      for (let y = cy - r; y <= cy + r; y++)
        for (let z = cz - r; z <= cz + r; z++) {
          if (Math.max(Math.abs(x - cx), Math.abs(y - cy), Math.abs(z - cz)) !== r) continue;
          const l = sk.grid.get(key(x, y, z));
          if (l) for (const i of l) test(i);
        }
    if (best >= 0 && Math.sqrt(bestD) <= r * sk.cell) break;
  }
  if (best < 0) for (let i = 0; i < sk.n; i++) test(i);
  out[0] = best;
  out[1] = bestT;
  out[2] = Math.sqrt(bestD);
}

/** `mesh` is the mesh's name: a plant kit trunk shares its material with the leaves. */
export const isWood = (m: THREE.Material | THREE.Material[], mesh = '') => {
  const n = (Array.isArray(m) ? m[0] : m)?.name || '';
  return n === 'Bark' || n === 'Trunk' || n === 'Rock' || n === 'Snow' || mesh === 'KitTrunk' || mesh === 'ClimberStems';
};

/** Connected pieces of a mesh (shared indices or identical positions): one id per vertex. */
export function components(geo: THREE.BufferGeometry, pts: Float32Array) {
  const n = pts.length / 3;
  const parent = new Int32Array(n);
  for (let i = 0; i < n; i++) parent[i] = i;
  const find = (x: number) => {
    while (parent[x] !== x) x = parent[x] = parent[parent[x]];
    return x;
  };
  const join = (x: number, y: number) => {
    x = find(x);
    y = find(y);
    if (x !== y) parent[y] = x;
  };
  const idx = geo.index;
  if (idx) for (let t = 0; t + 2 < idx.count; t += 3) join(idx.getX(t), idx.getX(t + 1)), join(idx.getX(t), idx.getX(t + 2));
  else for (let t = 0; t + 2 < n; t += 3) join(t, t + 1), join(t, t + 2);
  // Split vertices (flat normals, seams) of one piece share positions.
  const seen = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const k = Math.round(pts[i * 3] * 1e4) + ',' + Math.round(pts[i * 3 + 1] * 1e4) + ',' + Math.round(pts[i * 3 + 2] * 1e4);
    const j = seen.get(k);
    if (j === undefined) seen.set(k, i);
    else join(j, i);
  }
  const id = new Int32Array(n);
  for (let i = 0; i < n; i++) id[i] = find(i);
  return id;
}

/**
 * Adds wind data to every mesh under root as `uv2` / `uv3` (TEXCOORD_2 / TEXCOORD_3), and a copy
 * of `uv` as `uv1` so the glTF texture coordinate sets stay continuous.
 * branches: the grown tree (no roots). Without it a height-based fallback is written (grass, bushes).
 * Bark follows the branch graph vertex by vertex. Every other connected piece (a leaf card, a frond,
 * a canopy blob, a grass blade) takes its limb and phase once, from its vertex closest to a branch,
 * so one piece never splits between two limbs; weight and bend still grow across it.
 * Geometries are cloned first, since several LODs or objects may share one.
 */
export function addWindData(root: THREE.Object3D, branches: WindBranch[] | null | undefined) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const sk = branches && branches.length ? skeleton(branches) : null;
  const box = new THREE.Box3().setFromObject(root);
  const minY = Math.min(0, box.min.y);
  const h = Math.max(0.05, box.max.y - minY);
  const v = new THREE.Vector3();
  const m = new THREE.Matrix4();
  const hit = [0, 0, 0];
  root.traverse((o: any) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    o.geometry = o.geometry.clone();
    const geo = o.geometry as THREE.BufferGeometry;
    const pos = geo.attributes.position;
    const n = pos.count;
    const a = new Float32Array(n * 2);
    const b = new Float32Array(n * 2);
    const wood = isWood(o.material, o.name);
    m.multiplyMatrices(inv, o.matrixWorld);
    const P = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      P[i * 3] = v.x;
      P[i * 3 + 1] = v.y;
      P[i * 3 + 2] = v.z;
    }
    // Per vertex: weight path g, limb id, limb path l, distance off the skeleton
    const G = new Float32Array(n);
    const L = new Float32Array(n);
    const LIM = new Int32Array(n).fill(-1);
    const OFF = new Float32Array(n);
    const DIR = new Float32Array(n);
    if (sk) {
      for (let i = 0; i < n; i++) {
        nearest(sk, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], hit);
        const o2 = hit[0] * S;
        const t = hit[1];
        G[i] = sk.seg[o2 + 6] + (sk.seg[o2 + 7] - sk.seg[o2 + 6]) * t;
        L[i] = sk.seg[o2 + 8] + (sk.seg[o2 + 9] - sk.seg[o2 + 8]) * t;
        LIM[i] = sk.seg[o2 + 10];
        OFF[i] = hit[2];
        const ox = P[i * 3] - (sk.seg[o2] + (sk.seg[o2 + 3] - sk.seg[o2]) * t);
        const oz = P[i * 3 + 2] - (sk.seg[o2 + 2] + (sk.seg[o2 + 5] - sk.seg[o2 + 2]) * t);
        DIR[i] = Math.atan2(oz, ox);
      }
    }
    const comp = wood ? null : components(geo, P);
    // Anchor per piece: with a skeleton the vertex closest to a branch, else the lowest vertex.
    const anchor = new Map<number, number>();
    if (comp)
      for (let i = 0; i < n; i++) {
        const c = comp[i];
        const k = anchor.get(c);
        if (k === undefined || (sk ? OFF[i] < OFF[k] : P[i * 3 + 1] < P[k * 3 + 1])) anchor.set(c, i);
      }
    for (let i = 0; i < n; i++) {
      let weight: number, phase: number, bend: number;
      const k = comp ? anchor.get(comp[i])! : i;
      // Path from the anchor across the piece, so outer tips of a card move most.
      const dx = P[i * 3] - P[k * 3], dy = P[i * 3 + 1] - P[k * 3 + 1], dz = P[i * 3 + 2] - P[k * 3 + 2];
      const across = comp ? Math.sqrt(dx * dx + dy * dy + dz * dz) : 0;
      if (sk) {
        const off = wood ? 0 : OFF[k] + across;
        weight = Math.min(1, (G[k] + off) / sk.maxG);
        const lim = LIM[k];
        if (lim >= 0) {
          phase = hash1(lim + 1);
          bend = Math.min(1, (L[k] + off) / sk.maxL);
        } else if (!wood && off > 0) {
          // Fronds and leaves hanging straight off the trunk: a phase per direction, bend by reach.
          phase = hash1(Math.round((DIR[k] / (Math.PI * 2) + 1) * 12) + 97);
          bend = Math.min(1, off / (sk.maxG * 0.5));
        } else {
          phase = 0;
          bend = 0;
        }
      } else {
        weight = Math.min(1, Math.max(0, (P[i * 3 + 1] - minY) / h));
        phase = hash1(Math.floor(P[k * 3] / 0.35) * 73.13 + Math.floor(P[k * 3 + 2] / 0.35) * 19.7 + (comp ? comp[i] % 97 : 0) * 0.013);
        bend = weight;
      }
      a[i * 2] = weight;
      a[i * 2 + 1] = phase;
      b[i * 2] = bend;
      b[i * 2 + 1] = wood ? 0 : 1;
    }
    // glTF wants TEXCOORD_n sets without gaps: make sure 0 and 1 exist before 2 and 3.
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    if (!geo.attributes.uv1) geo.setAttribute('uv1', geo.attributes.uv.clone());
    geo.setAttribute('uv2', new THREE.BufferAttribute(a, 2));
    geo.setAttribute('uv3', new THREE.BufferAttribute(b, 2));
  });
}
