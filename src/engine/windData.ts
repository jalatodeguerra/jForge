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
  /** ax ay az bx by bz g0 g1 l0 l1 lim per segment */
  seg: Float32Array;
  n: number;
  maxG: number;
  maxL: number;
  cell: number;
  min: THREE.Vector3;
  grid: Map<number, number[]>;
}

const S = 11;
const key = (x: number, y: number, z: number) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
const fract = (v: number) => v - Math.floor(v);
const hash1 = (n: number) => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453);

function skeleton(branches: WindBranch[]): Skel | null {
  const segs: number[] = [];
  let maxG = 0;
  let maxL = 0;
  const box = new THREE.Box3();
  for (const b of branches) {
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
      segs.push(a.x, a.y, a.z, c.x, c.y, c.z, g0, g1, l0, l1, lim);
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
function nearest(sk: Skel, px: number, py: number, pz: number, out: number[]) {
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

const isWood = (m: THREE.Material | THREE.Material[]) => {
  const n = (Array.isArray(m) ? m[0] : m)?.name || '';
  return n === 'Bark' || n === 'Trunk' || n === 'Rock';
};

/**
 * Adds `uv2` / `uv3` (exported as TEXCOORD_2 / TEXCOORD_3) wind data to every mesh under root.
 * branches: the grown tree (no roots). Without it, a height-based fallback is written
 * (grass, bushes), with a phase per 35 cm patch so neighbouring tufts do not move in lockstep.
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
    const wood = isWood(o.material);
    m.multiplyMatrices(inv, o.matrixWorld);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      let weight: number, phase: number, bend: number;
      if (sk) {
        nearest(sk, v.x, v.y, v.z, hit);
        const o2 = hit[0] * S;
        const t = hit[1];
        // Leaves and cards sit off the branch: the offset adds to their path, so outer tips move most.
        const off = wood ? 0 : hit[2];
        const g = sk.seg[o2 + 6] + (sk.seg[o2 + 7] - sk.seg[o2 + 6]) * t + off;
        weight = Math.min(1, g / sk.maxG);
        const lim = sk.seg[o2 + 10];
        if (lim >= 0) {
          phase = hash1(lim + 1);
          bend = Math.min(1, (sk.seg[o2 + 8] + (sk.seg[o2 + 9] - sk.seg[o2 + 8]) * t + off) / sk.maxL);
        } else if (!wood && off > 0) {
          // Fronds and leaves hanging straight off the trunk: a phase per direction, bend by reach.
          const ox = v.x - (sk.seg[o2] + (sk.seg[o2 + 3] - sk.seg[o2]) * t);
          const oz = v.z - (sk.seg[o2 + 2] + (sk.seg[o2 + 5] - sk.seg[o2 + 2]) * t);
          phase = hash1(Math.round(((Math.atan2(oz, ox) / (Math.PI * 2)) + 1) * 12) + 97);
          bend = Math.min(1, off / (sk.maxG * 0.5));
        } else {
          phase = 0;
          bend = 0;
        }
      } else {
        weight = Math.min(1, Math.max(0, (v.y - minY) / h));
        phase = hash1(Math.floor(v.x / 0.35) * 73.13 + Math.floor(v.z / 0.35) * 19.7);
        bend = weight;
      }
      a[i * 2] = weight;
      a[i * 2 + 1] = phase;
      b[i * 2] = bend;
      b[i * 2 + 1] = wood ? 0 : 1;
    }
    geo.setAttribute('uv2', new THREE.BufferAttribute(a, 2));
    geo.setAttribute('uv3', new THREE.BufferAttribute(b, 2));
  });
}
