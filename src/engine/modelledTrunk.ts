import { Matrix4, Vector3 } from 'three';
import { bodyOf, sample, piecesOf, rand, seedOf, type Inst, type KitPiece, type PlantKit } from './plantKit';

const tipCache = new WeakMap<KitPiece, Vector3[]>();

/** Sweep the mesh from the canopy down. When two branches meet, the
 * shorter peak is a tip if it rose far enough above the fork. Equal-height
 * caps form one plateau. Weld UV and normal seams for connectivity only. */
function findTips(p: KitPiece): Vector3[] {
  const cached = tipCache.get(p);
  if (cached) return cached;
  const h = p.max.y - p.min.y;
  const ids = new Map<string, number>();
  const points: Vector3[] = [];
  const vertices = Uint32Array.from({ length: p.pos.length / 3 }, (_, i) => {
    const v = new Vector3().fromArray(p.pos, i * 3);
    const key = v.toArray().map(c => Math.round(c * 1e5 / h)).join(',');
    const old = ids.get(key);
    if (old !== undefined) return old;
    ids.set(key, points.length);
    return points.push(v) - 1;
  });
  const neighbours = points.map(() => [] as number[]);
  for (let i = 0; i < p.idx.length; i++) {
    const a = vertices[p.idx[i]], b = vertices[p.idx[i % 3 === 2 ? i - 2 : i + 1]];
    if (points[a].y <= points[b].y) neighbours[a].push(b);
    else neighbours[b].push(a);
  }
  const parents = points.map((_, i) => i);
  const root = (i: number) => {
    while (i !== parents[i]) i = parents[i] = parents[parents[i]];
    return i;
  };
  const peaks = points.map(v => v.clone());
  const weights = points.map(() => 1);
  const tips: Vector3[] = [];
  const add = (i: number, fork: number) => {
    if (peaks[i].y - fork >= 0.08*h && peaks[i].y >= p.min.y + 0.3*h) tips.push(peaks[i]);
  };
  for (const i of [...parents].sort((a,b) => points[b].y - points[a].y)) {
    const y = points[i].y;
    for (const j of neighbours[i]) {
      let a = root(i), b = root(j);
      if (a === b) continue;
      if (peaks[b].y > peaks[a].y) [a,b] = [b,a];
      if (peaks[a].y - y < 1e-5*h) {
        weights[a] += weights[b];
        peaks[a].lerp(peaks[b], weights[b] / weights[a]);
      } else add(b,y);
      parents[b] = a;
    }
  }
  // Include each connected stem's highest point, ignoring unused vertices.
  const tops = new Set<number>();
  for (const i of p.idx) tops.add(root(vertices[i]));
  for (const i of tops) add(i,p.min.y);
  tips.sort((a,b) => b.y - a.y);
  const distinct: Vector3[] = [];
  for (const tip of tips) {
    if (distinct.every(v => v.distanceTo(tip) > h * 0.06)) distinct.push(tip);
    if (distinct.length === 64) break;
  }
  tipCache.set(p, distinct);
  return distinct;
}

/** Preserve every local offset, including root flare and separate stems. */
export function modelledTrunk(kit: PlantKit, seed: number, height: number, extra = 0) {
  const pool = piecesOf(kit, 'trunk').filter(p => p.max.y - p.min.y > 1e-5);
  if (!pool.length) return null;
  const piece = pool[Math.floor(rand(seedOf(seed, 401)).next() * pool.length)];
  const scale = height / (piece.max.y - piece.min.y);
  const m = new Matrix4().makeScale(scale,scale,scale).setPosition(0,-piece.min.y*scale,0);
  const trunk: Inst = { piece, scale, m, tint: [1,1,1] };
  const local = piece.crowns?.length ? piece.crowns : findTips(piece);
  const tips = local.map(v => v.clone().applyMatrix4(m)).filter(v => v.lengthSq() > 1e-10);
  if (!tips.length) tips.push(new Vector3(0,height,0));
  // Pick well-separated points on actual wood, including curved and offset limbs.
  // Never interpolate a straight line through the air from a marker to the root.
  if (extra > 0) {
    const body = bodyOf(trunk);
    const r = rand(seedOf(seed, 409));
    const p = new Vector3(), n = new Vector3();
    const low = Math.max(height * 0.35, Math.min(...tips.map(v => v.y)) - height * 0.3);
    for (let i = 0; i < Math.min(64, Math.round(extra)); i++) {
      let best = height * 0.025;
      let at: Vector3 | undefined;
      for (let j = 0; j < 64; j++) {
        sample(body, r, p, n);
        if (p.y < low || Math.abs(n.y) > 0.98) continue;
        const distance = Math.min(...tips.map(v => v.distanceTo(p)));
        if (distance > best) { best = distance; at = p.clone(); }
      }
      if (at) tips.push(at);
    }
  }
  return { trunk, tips };
}
