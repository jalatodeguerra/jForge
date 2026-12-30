/*
 * Collision shapes for exported assets.
 *
 * Tree capsules follow ProcThreeTree / TreeGen Studio's createTreeColliders
 * (MIT, SamG-Coder): sample the grown trunk at a few fractions, skip the flared
 * base and the thin tip, and optionally add the heaviest main limbs. Rocks get a
 * convex hull point cloud from their lowest LOD.
 */
import * as THREE from 'three';

export type CollisionMode = 'none' | 'trunk' | 'limbs';

export interface Capsule {
  a: [number, number, number];
  b: [number, number, number];
  r: number;
}
export interface Colliders {
  version: 1;
  units: 'metres';
  up: 'Y';
  capsules?: Capsule[];
  /** Convex hull points (rocks). */
  hull?: number[];
}

interface Grown {
  pts: THREE.Vector3[];
  rad: number[];
  level: number;
  length: number;
  root?: boolean;
}

function at(b: Grown, t: number) {
  const n = b.pts.length;
  const f = Math.min(1, Math.max(0, t)) * (n - 1);
  const i = Math.min(Math.floor(f), n - 2);
  const k = f - i;
  return { p: b.pts[i].clone().lerp(b.pts[i + 1], k), r: b.rad[i] + (b.rad[i + 1] - b.rad[i]) * k };
}

const r3 = (v: THREE.Vector3): [number, number, number] => [v.x, v.y, v.z].map((x) => Math.round(x * 1000) / 1000) as any;

/** A single upright blocker at the foot of the thickest stem. Never widen
 * it for a bend, a fork, the root flare or the spread of the canopy. */
export function trunkCapsule(branches: Grown[]): Capsule | undefined {
  let best: Capsule | undefined;
  for (const stem of branches) {
    if (stem.level !== 0 || stem.root || !stem.pts || stem.pts.length < 2 || stem.rad?.length !== stem.pts.length) continue;
    const base = stem.pts[0];
    let height = 0;
    for (const p of stem.pts) height = Math.max(height, p.y - base.y);
    // The generator's root flare ends one quarter of the way up the trunk.
    // On coarse stems skip the first segment so it cannot blend in the flare.
    const t = stem.pts.length === 2 ? 0.25 : Math.max(0.25, 1 / (stem.pts.length - 1));
    // Match the receiver's centre proxy height and leave room for both rounded ends.
    const top = 0.72 * height;
    const r = Math.round(Math.min(at(stem, t).r, top * 0.45) * 1000) / 1000;
    if (!(r > 0 && top > 2 * r) || (best && r <= best.r)) continue;
    // Endpoints are the hemisphere centres. Keep the lower cap on the ground.
    best = { a: r3(base.clone().setY(base.y + r)), b: r3(base.clone().setY(base.y + top - r)), r };
  }
  return best;
}

/** Capsules along the trunk(s), plus up to 8 main limbs for 'limbs'. */
export function treeCapsules(branches: Grown[], mode: CollisionMode): Capsule[] {
  if (mode === 'none') return [];
  let height = 0;
  for (const b of branches) for (const p of b.pts) height = Math.max(height, p.y);
  const out: Capsule[] = [];
  const limbs: { score: number; caps: Capsule[] }[] = [];
  for (const b of branches) {
    if (b.level > 1 || (b.level === 1 && mode === 'trunk')) continue;
    // The flared base and the fine tip are skipped, as are collars on limbs.
    const fr = b.level ? [0.17, 0.46, 0.78] : [0, 0.12, 0.28, 0.46, 0.64, 0.8, 0.94];
    const rings = fr.map((t) => at(b, t));
    if (b.level && Math.max(...rings.map((r) => r.p.y)) < height * 0.14) continue;
    const caps: Capsule[] = [];
    let score = 0;
    for (let j = 1; j < rings.length; j++) {
      const A = rings[j - 1];
      const B = rings[j];
      const r = (A.r + B.r) / 2;
      const len = A.p.distanceTo(B.p);
      if (len < 1e-4 || r < 1e-4) continue;
      // The capsule's rounded end would poke below the ground at the trunk base.
      if (!b.level && j === 1) A.p.lerp(B.p, Math.min(0.8, r / len));
      caps.push({ a: r3(A.p), b: r3(B.p), r: Math.round(r * 1000) / 1000 });
      score += len * r * r;
    }
    if (!b.level) out.push(...caps);
    else if (caps.length && caps[0].r >= height * 0.002) limbs.push({ score, caps });
  }
  limbs.sort((x, y) => y.score - x.score);
  for (const l of limbs.slice(0, 8)) out.push(...l.caps);
  return out;
}

/** Up to `max` well-spread points of an object's vertices, for a convex hull collider. */
export function hullPoints(obj: THREE.Object3D, max = 64): number[] {
  obj.updateMatrixWorld(true);
  const pts: THREE.Vector3[] = [];
  const v = new THREE.Vector3();
  obj.traverse((o: any) => {
    const p = o.isMesh && o.geometry?.attributes?.position;
    if (!p) return;
    for (let i = 0; i < p.count; i++) pts.push(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).clone());
  });
  if (!pts.length) return [];
  // Farthest point sampling keeps the silhouette with few points.
  const c = pts.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(pts.length);
  const pick: THREE.Vector3[] = [];
  const dist = pts.map((p) => p.distanceToSquared(c));
  for (let k = 0; k < Math.min(max, pts.length); k++) {
    let bi = 0;
    for (let i = 1; i < pts.length; i++) if (dist[i] > dist[bi]) bi = i;
    if (dist[bi] < 1e-8) break;
    const q = pts[bi];
    pick.push(q);
    for (let i = 0; i < pts.length; i++) dist[i] = Math.min(dist[i], pts[i].distanceToSquared(q));
  }
  return pick.flatMap((p) => r3(p));
}
