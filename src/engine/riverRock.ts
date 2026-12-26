/*
 * River rocks: rounded boulders of many flat, irregular facets, with patches of moss lying on them,
 * on their own, as a few loose stones, piled into a cluster or lined up as a low ledge.
 *
 * A rock is a convex solid cut out of space by one plane per facet. Its corners closer than a small
 * distance are merged, so no slivers or thin edge strips are left. Lower levels of detail are hulls
 * of some of those corners, so they keep the outline. Moss is a ragged, leafy outline laid over the
 * facets along one direction and lifted along that same direction, which on a convex solid always
 * ends up outside the rock: hardly at all at its rim, a little more in the middle.
 */
import * as THREE from 'three';
import { ConvexHull } from 'three/addons/math/ConvexHull.js';
import type { ForgeParams } from './types';

export const isRiverForm = (kind: string) => kind === 'river' || kind === 'riverCluster' || kind === 'riverLedge';

/** A colour for a facet from a kit atlas: one point of the texture and the tint of the face there. */
export interface FacetPaint {
  u: number;
  v: number;
  col: [number, number, number];
}

/** Picks atlas colours by how a facet faces (normal y) and its height on its rock (0..1). */
export interface RockPainter {
  rock(ny: number, height: number, pick: number): FacetPaint;
  /** `deep`: the darker of the two tones of a patch */
  moss: ((ny: number, height: number, pick: number, deep: boolean) => FacetPaint) | null;
}

export interface RiverOptions {
  lod: number;
  /** Soft edges (stylized) instead of flat facets */
  smooth: boolean;
  paint?: RockPainter | null;
}

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const sstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** mulberry32, as the engine uses, so builds repeat by seed. */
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
const seedOf = (seed: number, k: number) => (Math.imul((seed | 0) + 0x51ed, 2654435761) ^ Math.imul(k + 1, 2246822519)) >>> 0;

/* ------------------------------------------------------------ convex solids */

interface Solid {
  v: V3[];
  /** Corner indices of each face, counter-clockwise seen from outside */
  f: number[][];
}

interface Plane {
  n: V3;
  d: number;
}

/** Normal (by area) and centre of a face. */
function faceOf(s: Solid, face: number[]) {
  const n = V();
  const c = V();
  for (let i = 0; i < face.length; i++) {
    const a = s.v[face[i]];
    const b = s.v[face[(i + 1) % face.length]];
    n.x += (a.y - b.y) * (a.z + b.z);
    n.y += (a.z - b.z) * (a.x + b.x);
    n.z += (a.x - b.x) * (a.y + b.y);
    c.add(a);
  }
  const area = n.length() / 2;
  return { n: n.normalize(), c: c.divideScalar(face.length), area };
}

const planesOf = (s: Solid): Plane[] =>
  s.f.map((face) => {
    const { n, c } = faceOf(s, face);
    return { n, d: n.dot(c) };
  });

/** Cuts a cube down by every plane. Returns the solid and which plane made each face. */
function carve(planes: Plane[]) {
  const R = 3;
  const v: V3[] = [];
  for (let i = 0; i < 8; i++) v.push(V(i & 1 ? R : -R, i & 2 ? R : -R, i & 4 ? R : -R));
  let faces: { p: number; poly: number[] }[] = [
    [1, 3, 7, 5],
    [0, 4, 6, 2],
    [2, 6, 7, 3],
    [0, 1, 5, 4],
    [4, 5, 7, 6],
    [0, 2, 3, 1],
  ].map((poly) => ({ p: -1, poly }));
  planes.forEach((pl, p) => {
    const side = v.map((q) => pl.n.dot(q) - pl.d);
    const made = new Map<string, number>();
    const rim = new Set<number>();
    const out: typeof faces = [];
    let cut = false;
    for (const f of faces) {
      const poly: number[] = [];
      for (let i = 0; i < f.poly.length; i++) {
        const a = f.poly[i];
        const b = f.poly[(i + 1) % f.poly.length];
        const da = side[a];
        const db = side[b];
        if (da <= 1e-9) {
          poly.push(a);
          if (da >= -1e-9) rim.add(a);
        } else cut = true;
        if ((da < -1e-9 && db > 1e-9) || (da > 1e-9 && db < -1e-9)) {
          // One new corner per edge, shared by the two faces along it
          const key = a < b ? `${a}|${b}` : `${b}|${a}`;
          let x = made.get(key);
          if (x === undefined) {
            x = v.push(v[a].clone().lerp(v[b], da / (da - db))) - 1;
            made.set(key, x);
          }
          poly.push(x);
          rim.add(x);
        }
      }
      if (poly.length >= 3) out.push({ p: f.p, poly });
    }
    if (cut && rim.size >= 3) {
      const ids = [...rim];
      const c = ids.reduce((t, i) => t.add(v[i]), V()).divideScalar(ids.length);
      const e1 = v[ids[0]].clone().sub(c).normalize();
      const e2 = V().crossVectors(pl.n, e1);
      const angle = (i: number) => {
        const d = v[i].clone().sub(c);
        return Math.atan2(d.dot(e2), d.dot(e1));
      };
      ids.sort((a, b) => angle(a) - angle(b));
      out.push({ p, poly: ids });
    }
    faces = out;
  });
  return { solid: { v, f: faces.map((f) => f.poly) } as Solid, plane: faces.map((f) => f.p) };
}

/** Merges corners closer than `near` and drops the faces that close up, keeping the solid closed. */
function weld(s: Solid, near: number): Solid {
  const used = [...new Set(s.f.flat())];
  const up = new Map(used.map((i) => [i, i]));
  const root = (i: number) => {
    while (up.get(i) !== i) i = up.get(i)!;
    return i;
  };
  const edges: [number, number, number][] = [];
  for (const face of s.f) {
    for (let k = 0; k < face.length; k++) {
      const a = face[k];
      const b = face[(k + 1) % face.length];
      const d = s.v[a].distanceTo(s.v[b]);
      if (d < near) edges.push([d, a, b]);
    }
  }
  // Shortest edges first; a merged corner does not wander further than the distance from where it was
  edges.sort((x, y) => x[0] - y[0]);
  const members = new Map(used.map((i) => [i, [i]]));
  for (const [, a, b] of edges) {
    const ra = root(a);
    const rb = root(b);
    if (ra === rb) continue;
    const all = [...members.get(ra)!, ...members.get(rb)!];
    if (all.some((i) => all.some((j) => s.v[i].distanceTo(s.v[j]) > near * 1.5))) continue;
    up.set(rb, ra);
    members.set(ra, all);
  }
  const at = new Map<number, number>();
  const v: V3[] = [];
  const idOf = (i: number) => {
    const r = root(i);
    let id = at.get(r);
    if (id === undefined) {
      const m = members.get(r)!;
      id = v.push(m.reduce((t, j) => t.add(s.v[j]), V()).divideScalar(m.length)) - 1;
      at.set(r, id);
    }
    return id;
  };
  const f: number[][] = [];
  for (const face of s.f) {
    const poly = face.map(idOf).filter((x, k, all) => x !== all[(k + 1) % all.length]);
    if (new Set(poly).size >= 3) f.push(poly);
  }
  return { v, f };
}

/**
 * Merging corners bends the faces around them. Corners are eased back until every face is flat
 * again, so what is laid on a face's plane lies on the triangles that draw it.
 */
function flatten(s: Solid) {
  const move = s.v.map(() => V());
  const uses = s.v.map(() => 0);
  for (let pass = 0; pass < 400; pass++) {
    let worst = 0;
    move.forEach((m) => m.set(0, 0, 0));
    uses.fill(0);
    for (const face of s.f) {
      const { n, c } = faceOf(s, face);
      for (const i of face) {
        const off = n.dot(s.v[i]) - n.dot(c);
        worst = Math.max(worst, Math.abs(off));
        move[i].addScaledVector(n, -off);
        uses[i]++;
      }
    }
    if (worst < 2e-5) break;
    s.v.forEach((p, i) => uses[i] && p.addScaledVector(move[i], 1.6 / uses[i]));
  }
  return s;
}

/** How far a ray from a point inside (or before) the solid travels until it leaves it. */
function exit(planes: Plane[], o: V3, d: V3) {
  let t = Infinity;
  for (const p of planes) {
    const k = p.n.dot(d);
    if (k > 1e-6) t = Math.min(t, (p.d - p.n.dot(o)) / k);
  }
  return Number.isFinite(t) ? Math.max(0, t) : 0;
}

const inside = (planes: Plane[], p: V3, margin = 0) => planes.every((q) => q.n.dot(p) - q.d < -margin);

/* ------------------------------------------------------------ one rock */

interface RockShape {
  /** Half width, height, depth of the form the facets touch */
  half: V3;
  /** Facets over the whole form, hidden ones included */
  facets: number;
  /** Where the flat base cuts it, as a share of the half height below the middle */
  base: number;
  jitter: number;
  depth: number;
  /** 2 is an ellipsoid; higher is fuller, toward a rounded block */
  full: number;
  /** Slanted cuts that make an uneven top */
  tops: number;
  /** Top narrower than the middle */
  taper: number;
  leanX: number;
  leanZ: number;
}

/** A rock standing on y = 0 at the origin. */
function makeRock(r: Rand, o: RockShape): Solid {
  const count = Math.max(12, Math.round(o.facets));
  const spacing = Math.sqrt((4 * Math.PI) / count);
  const q = o.full / (o.full - 1);
  const waves = [0, 1, 2].map(() => ({ k: V(r.sym(), r.sym(), r.sym()).normalize().multiplyScalar(r.range(1.6, 3.2)), ph: r.next() * 6.283 }));
  const spin = r.next() * 6.283;
  let planes: Plane[] = [];
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count;
    const rad = Math.sqrt(1 - y * y);
    const ph = i * 2.39996 + spin;
    const n = V(Math.cos(ph) * rad, y, Math.sin(ph) * rad);
    // Pushed about by up to half the spacing and more: facets of clearly different sizes
    n.add(V(r.sym(), r.sym(), r.sym()).multiplyScalar(spacing * (0.2 + 0.6 * o.jitter))).normalize();
    const lump = waves.reduce((t, w) => t + Math.sin(n.dot(w.k) + w.ph), 0) / 3;
    const reach = (Math.abs(n.x) ** q + Math.abs(n.y) ** q + Math.abs(n.z) ** q) ** (1 / q);
    // Upper side facets pulled in: a dome narrower above than below, with every face still flat
    const narrow = 1 - 1.6 * o.taper * Math.max(0, n.y) * (1 - n.y);
    const d = reach * narrow * (1 + 0.2 * o.jitter * lump) * (1 - o.depth * r.next());
    // A few left out, so their neighbours grow
    if (r.next() > 0.07) planes.push({ n, d });
  }
  for (let i = 0; i < o.tops; i++) {
    const a = r.next() * 6.283;
    const tilt = r.range(0.25, 0.75);
    const n = V(Math.cos(a) * tilt, 1, Math.sin(a) * tilt).normalize();
    planes.push({ n, d: (Math.abs(n.x) ** q + Math.abs(n.y) ** q + Math.abs(n.z) ** q) ** (1 / q) * r.range(0.84, 0.94) });
  }
  const floor: Plane = { n: V(0, -1, 0), d: o.base };
  let solid = carve([floor, ...planes]).solid;
  // Take away the planes that leave a small or thin facet, so no chips or strips are left
  for (let pass = 0; pass < 3; pass++) {
    const cut = carve([floor, ...planes]);
    const faces = cut.solid.f.map((f) => faceOf(cut.solid, f));
    const areas = faces.map((f) => f.area).sort((a, b) => a - b);
    const small = areas[areas.length >> 1] * 0.3;
    const drop = new Set<number>();
    cut.solid.f.forEach((f, i) => {
      if (cut.plane[i] <= 0) return;
      let around = 0;
      for (let k = 0; k < f.length; k++) around += cut.solid.v[f[k]].distanceTo(cut.solid.v[f[(k + 1) % f.length]]);
      const round = (4 * Math.PI * faces[i].area) / (around * around);
      if (faces[i].area < small || round < 0.45) drop.add(cut.plane[i] - 1);
    });
    solid = cut.solid;
    if (!drop.size) break;
    planes = planes.filter((_, i) => !drop.has(i));
    solid = carve([floor, ...planes]).solid;
  }
  solid = flatten(weld(solid, spacing * 0.2));
  // Only stretching and shearing from here: both keep faces flat
  for (const p of solid.v) {
    p.set(p.x * o.half.x, (p.y + o.base) * o.half.y, p.z * o.half.z);
    p.x += p.y * o.leanX;
    p.z += p.y * o.leanZ;
  }
  return solid;
}

/** A hull of the corners that spread furthest, at about `share` of the triangles. */
function simpler(s: Solid, share: number): Solid {
  const full = s.f.reduce((t, f) => t + f.length - 2, 0);
  const want = Math.min(s.v.length, Math.max(6, Math.round((full * share) / 2) + 2));
  const picked: number[] = [];
  const take = (i: number) => {
    if (!picked.includes(i)) picked.push(i);
  };
  // The outermost corners first, so width, depth and height stay
  for (const k of ['x', 'y', 'z'] as const) {
    let lo = 0;
    let hi = 0;
    for (let i = 1; i < s.v.length; i++) {
      if (s.v[i][k] < s.v[lo][k]) lo = i;
      if (s.v[i][k] > s.v[hi][k]) hi = i;
    }
    take(lo);
    take(hi);
  }
  const far = s.v.map((p) => Math.min(...picked.map((i) => p.distanceToSquared(s.v[i]))));
  while (picked.length < want) {
    let best = 0;
    for (let i = 1; i < far.length; i++) if (far[i] > far[best]) best = i;
    if (far[best] <= 1e-12) break;
    picked.push(best);
    for (let i = 0; i < far.length; i++) far[i] = Math.min(far[i], s.v[i].distanceToSquared(s.v[best]));
  }
  const v = picked.map((i) => s.v[i]);
  const hull = new ConvexHull().setFromPoints(v);
  const f: number[][] = [];
  for (const face of hull.faces) {
    const ids: number[] = [];
    let e = face.edge;
    do {
      ids.push(v.indexOf(e.head().point));
      e = e.next;
    } while (e !== face.edge);
    f.push(ids);
  }
  return { v, f };
}

/* ------------------------------------------------------------ moss */

interface Patch {
  /** Direction it is laid on from, and the frame of its outline */
  axis: V3;
  t1: V3;
  t2: V3;
  origin: V3;
  /** Round the edge: a notch, a shoulder and a tip for each leafy point */
  outline: [number, number][];
  /** The ring round its lighter, raised middle: one point inside each notch */
  core: [number, number][];
  reach: number;
  tone: number;
  /** A small bit beside a larger patch: left out further away */
  bit: boolean;
}

interface Outline {
  outline: [number, number][];
  core: [number, number][];
  reach: number;
}

/**
 * A ragged outline of small leaf-like points round a lobed form, counter-clockwise and star shaped
 * around 0,0: every leaf is a notch, a shoulder and a tip, and a ring point inside its notch.
 */
function outlineOf(r: Rand, radius: number, leaves: number): Outline {
  const turn = r.next() * 6.283;
  const a = r.next() * 6.283;
  const b = r.next() * 6.283;
  const stretch = r.range(1, 1.18);
  const outline: [number, number][] = [];
  const core: [number, number][] = [];
  let reach = 0;
  const step = (Math.PI * 2) / leaves;
  for (let i = 0; i < leaves; i++) {
    const from = (i + r.sym() * 0.16) * step;
    const put = (to: [number, number][], t: number, k: number) => {
      // Two slow waves make the lobes
      const size = radius * k * (1 + 0.17 * Math.sin(2 * t + a) + 0.17 * Math.sin(3 * t + b));
      const x = Math.cos(t) * size * stretch;
      const y = (Math.sin(t) * size) / stretch;
      to.push([x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)]);
      reach = Math.max(reach, Math.hypot(x, y));
    };
    put(outline, from, r.range(0.86, 0.94));
    put(outline, from + step * r.range(0.18, 0.34), r.range(1.01, 1.09));
    put(outline, from + step * r.range(0.54, 0.7), r.next() < 0.3 ? r.range(0.96, 1.02) : r.range(1.07, 1.2));
    put(core, from, r.range(0.5, 0.74));
  }
  return { outline, core, reach };
}

/** A patch looking at a rock along `axis`, centred where the line from `heart` leaves the rock. */
function patchAt(planes: Plane[], heart: V3, axis: V3, shape: Outline, tone: number, bit: boolean): Patch {
  const origin = heart.clone().addScaledVector(axis, exit(planes, heart, axis));
  const t1 = V().crossVectors(Math.abs(axis.y) < 0.99 ? V(0, 1, 0) : V(1, 0, 0), axis).normalize();
  return { axis, t1, t2: V().crossVectors(axis, t1), origin, outline: shape.outline, core: shape.core, reach: shape.reach, tone, bit };
}

/** A triangle of a patch in its flat frame, with how far each corner stands off the rock. */
interface Leafing {
  p: [number, number][];
  h: number[];
  rim: boolean;
}

/**
 * The patch as triangles: close up, the middle as a fan inside a ring and the leafy rim between the
 * ring and the outline. Further away (and for scraps) it is one fan from the centre to the outline.
 */
function leafing(patch: Patch, lod: number, size: number): Leafing[] {
  const edge = Math.min(0.0034, size * 0.02);
  const mid = Math.min(0.034, size * (patch.bit ? 0.012 : lod === 2 ? 0.01 : 0.026));
  const leaves = patch.core.length;
  const out: Leafing[] = [];
  const O: [number, number] = [0, 0];
  // Fewer points further away: no shoulders, then only the tips
  const keep = lod === 0 && !patch.bit ? [0, 1, 2] : lod === 2 ? [2] : [0, 2];
  const rim = patch.outline.filter((_, i) => keep.includes(i % 3));
  if (patch.bit || lod > 0) {
    rim.forEach((p, i) => out.push({ p: [O, p, rim[(i + 1) % rim.length]], h: [mid, edge, edge], rim: patch.bit }));
    return out;
  }
  const per = keep.length;
  const raised = patch.core.map((_, i) => mid * (0.55 + 0.3 * (Math.abs(Math.sin(i * 12.9898 + patch.tone * 78.233) * 43758.5453) % 1)));
  for (let k = 0; k < leaves; k++) {
    const next = (k + 1) % leaves;
    const a = patch.core[k];
    const b = patch.core[next];
    out.push({ p: [O, a, b], h: [mid, raised[k], raised[next]], rim: false });
    for (let j = 0; j + 1 < per; j++) out.push({ p: [a, rim[k * per + j], rim[k * per + j + 1]], h: [raised[k], edge, edge], rim: true });
    const tip = rim[k * per + per - 1];
    out.push({ p: [a, tip, b], h: [raised[k], edge, raised[next]], rim: true });
    out.push({ p: [b, tip, rim[next * per]], h: [raised[next], edge, edge], rim: true });
  }
  return out;
}

/** The faces that look toward the patch, as convex polygons in its flat frame. */
function frontFaces(s: Solid, p: Patch) {
  const out: { n: V3; d: number; poly: [number, number][] }[] = [];
  for (const face of s.f) {
    const { n, c } = faceOf(s, face);
    if (n.dot(p.axis) < 0.3) continue;
    out.push({
      n,
      d: n.dot(c),
      poly: face.map((i) => {
        const q = s.v[i].clone().sub(p.origin);
        return [q.dot(p.t1), q.dot(p.t2)] as [number, number];
      }),
    });
  }
  return out;
}

/** The point of a face's plane seen at (x, y) of the patch. */
function onFace(p: Patch, f: { n: V3; d: number }, x: number, y: number) {
  const q = p.origin.clone().addScaledVector(p.t1, x).addScaledVector(p.t2, y);
  return q.addScaledVector(p.axis, (f.d - f.n.dot(q)) / f.n.dot(p.axis));
}

/** The part of a polygon inside a convex counter-clockwise one (Sutherland–Hodgman). */
function clipPoly(subject: [number, number][], convex: [number, number][]) {
  let out = subject;
  for (let i = 0; i < convex.length && out.length; i++) {
    const [ax, ay] = convex[i];
    const [bx, by] = convex[(i + 1) % convex.length];
    const side = (p: [number, number]) => (bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax);
    const next: [number, number][] = [];
    for (let k = 0; k < out.length; k++) {
      const p = out[k];
      const q = out[(k + 1) % out.length];
      const a = side(p);
      const b = side(q);
      if (a >= 0) next.push(p);
      if ((a >= 0) !== (b >= 0)) {
        const t = a / (a - b);
        next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
    out = next;
  }
  return out.filter((p, k) => Math.hypot(p[0] - out[(k + 1) % out.length][0], p[1] - out[(k + 1) % out.length][1]) > 1e-6);
}

/** Twice the signed area of a flat polygon. */
const area2 = (p: [number, number][]) => p.reduce((t, a, i) => t + a[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * a[1], 0);

/** The stretch of the segment a–b over a convex polygon, as two positions along it, or null. */
function clipSegment(a: [number, number], b: [number, number], convex: [number, number][]): [number, number] | null {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < convex.length; i++) {
    const [px, py] = convex[i];
    const [qx, qy] = convex[(i + 1) % convex.length];
    const side = (p: [number, number]) => (qx - px) * (p[1] - py) - (qy - py) * (p[0] - px);
    const s0 = side(a);
    const s1 = side(b);
    if (s0 < 0 && s1 < 0) return null;
    if (s0 < 0) lo = Math.max(lo, s0 / (s0 - s1));
    else if (s1 < 0) hi = Math.min(hi, s0 / (s0 - s1));
  }
  return hi - lo > 1e-4 ? [lo, hi] : null;
}

/* ------------------------------------------------------------ layout */

interface Rock {
  solid: Solid;
  planes: Plane[];
  x: number;
  z: number;
  /** Mean half width */
  r: number;
  height: number;
  /** Moss patches it is given (larger first) */
  moss: number;
}

function placed(solid: Solid, x: number, z: number, moss = 0, sink = 0): Rock {
  let height = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of solid.v) {
    height = Math.max(height, p.y);
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  }
  // The base goes a little way into the ground
  for (const p of solid.v) p.set(p.x + x, p.y - sink * height, p.z + z);
  return { solid, planes: planesOf(solid), x, z, r: (maxX - minX + maxZ - minZ) / 4, height: height * (1 - sink), moss };
}

const yawed = (s: Solid, a: number) => {
  const c = Math.cos(a);
  const d = Math.sin(a);
  for (const p of s.v) p.set(p.x * c - p.z * d, p.y, p.x * d + p.z * c);
  return s;
};

/** Where `child` (made at the origin) has to stand to lean against `parent` from direction `a`. */
function against(parent: Rock, child: Solid, a: number, overlap: number): [number, number] {
  const dir = V(Math.cos(a), 0, Math.sin(a));
  let h = 0;
  for (const p of child.v) h = Math.max(h, p.y);
  const y = Math.min(h * 0.45, parent.height * 0.6);
  const reach = exit(parent.planes, V(parent.x, y, parent.z), dir) + exit(planesOf(child), V(0, y, 0), dir.clone().negate()) * (1 - overlap);
  return [parent.x + dir.x * reach, parent.z + dir.z * reach];
}

/** A rock of the shared form, its facet count following its size. */
function rockOf(P: ForgeParams, r: Rand, half: V3, extra: Partial<RockShape> = {}): Solid {
  const size = (half.x + half.z) / 2;
  const facets = P.rPlanes * 3.7 * clamp((size / 0.8) ** 0.5, 0.45, 1.12);
  return makeRock(r, {
    half,
    facets,
    base: P.rBottom,
    jitter: P.rJitter,
    depth: P.rDepth,
    full: 2.1,
    tops: 0,
    taper: r.range(0, 0.14),
    leanX: r.sym() * 0.3 * P.rJitter,
    leanZ: r.sym() * 0.3 * P.rJitter,
    ...extra,
  });
}

/** A boulder, or a handful of loose stones when the count is over one. */
function layStones(P: ForgeParams): Rock[] {
  const count = Math.max(1, Math.round(P.rCount));
  const out: Rock[] = [];
  const r = rand(seedOf(P.seed, 1));
  for (let i = 0; i < count; i++) {
    const own = rand(seedOf(P.seed, 100 + i));
    const k = i ? lerp(1, 0.45, own.next() * P.rPileVar) : 1;
    const half = V(P.rSX * own.range(0.93, 1.07), P.rSY * own.range(0.9, 1.1), P.rSZ * own.range(0.93, 1.07)).multiplyScalar((P.rSize * k) / 2);
    const solid = yawed(rockOf(P, own, half), own.next() * 6.283);
    let x = 0;
    let z = 0;
    if (i) {
      // Near the others but not inside them: the spread grows until there is room
      const rr = (half.x + half.z) / 2;
      for (let t = 0; t < 120; t++) {
        const a = r.next() * 6.283;
        const d = Math.sqrt(r.next()) * P.rPileR * (1 + t / 60);
        x = Math.cos(a) * d;
        z = Math.sin(a) * d;
        if (out.every((o) => Math.hypot(o.x - x, o.z - z) > (o.r + rr) * 1.02)) break;
      }
    }
    out.push(placed(solid, x, z, count > 1 && i ? 0 : Math.round(P.rMossPatches), P.rSink));
  }
  return out;
}

/** One or two large boulders, medium ones leaning on them and pebbles at their feet. */
function layCluster(P: ForgeParams): Rock[] {
  const r = rand(seedOf(P.seed, 2));
  const count = Math.max(3, Math.round(P.rCount));
  const big = P.rSize / 2;
  const shape = (i: number, k: number) => {
    const own = rand(seedOf(P.seed, 200 + i));
    const half = V(P.rSX * own.range(0.92, 1.1), P.rSY * own.range(0.9, 1.1), P.rSZ * own.range(0.92, 1.08)).multiplyScalar(big * k);
    return { own, half };
  };
  const mains = count >= 6 && r.next() < 0.6 ? 2 : 1;
  const mediums = Math.max(1, Math.round((count - mains) * 0.4));
  const first = shape(0, 1);
  const rocks = [placed(rockOf(P, first.own, first.half), 0, 0, Math.round(P.rMossPatches), P.rSink)];
  // They gather left and right of the main one, so the pile reads as a group, not a ring
  let side = r.next() < 0.5 ? 0 : Math.PI;
  const clash = (x: number, z: number, rr: number, gap: number, parent: Rock) =>
    rocks.some((o) => o !== parent && Math.hypot(o.x - x, o.z - z) < (o.r + rr) * gap);
  const lean = (i: number, k: number, parents: Rock[], overlap: number, gap: number, moss: number, angle: () => number, tilt: number) => {
    const { own, half } = shape(i, k);
    let best: { parent: Rock; solid: Solid; x: number; z: number } | null = null;
    for (let t = 0; t < 14; t++) {
      const parent = parents[Math.floor(r.next() * parents.length)];
      const a = angle();
      // Tipped toward what it leans on, with the base staying flat on the ground
      const solid = rockOf(P, rand(seedOf(P.seed, 300 + i)), half, { leanX: -Math.cos(a) * tilt, leanZ: -Math.sin(a) * tilt });
      const [x, z] = against(parent, solid, a, overlap);
      best = { parent, solid, x, z };
      if (!clash(x, z, (half.x + half.z) / 2, gap * (1 - t / 30), parent)) break;
    }
    rocks.push(placed(best!.solid, best!.x, best!.z, moss, P.rSink * own.range(0.8, 1.4)));
  };
  if (mains > 1) lean(1, r.range(0.7, 0.8), [rocks[0]], 0.3, 0.8, Math.max(0, Math.round(P.rMossPatches) - 1), () => side + r.sym() * 0.5, 0.05);
  const large = rocks.slice();
  for (let i = 0; i < mediums; i++) {
    side += Math.PI + (i % 2 ? 0.5 : 0);
    const s = side;
    lean(10 + i, r.range(0.46, 0.6) * lerp(1, 0.85, r.next() * P.rPileVar), large, 0.3, 0.78, i < 2 && P.rMossPatches > 0 ? 1 : 0, () => s + r.sym() * 0.7, 0.16);
  }
  const bodies = rocks.slice();
  for (let i = 0; rocks.length < count; i++) {
    const k = r.range(0.23, 0.33);
    // Mostly toward the front and the two ends
    lean(30 + i, k, bodies, 0.28, 0.98, 0, () => (r.next() < 0.72 ? r.range(0.05, 0.95) * Math.PI : r.next() * 6.283), 0.02);
  }
  return rocks;
}

/** A slightly curved row of upright boulders grown into each other, with small ones at its foot. */
function layLedge(P: ForgeParams): Rock[] {
  const r = rand(seedOf(P.seed, 3));
  const n = clamp(Math.round(3.2 * P.rSX), 2, 24);
  const H = P.rSize;
  const tall: { half: V3; own: Rand; x: number; i: number }[] = [];
  let x = 0;
  for (let i = 0; i < n; i++) {
    const own = rand(seedOf(P.seed, 400 + i));
    const end = i === 0 || i === n - 1;
    const height = H * (end ? own.range(0.8, 0.98) : own.range(0.54, 0.76) + (own.next() < 0.2 ? 0.14 : 0)) * (P.rSY / 0.95);
    const half = V((H * own.range(0.66, 0.92)) / 2, height / (1 + P.rBottom), (H * own.range(0.58, 0.76) * (P.rSZ / 0.95)) / 2);
    if (i) x += (tall[i - 1].half.x + half.x) * 0.68;
    tall.push({ half, own, x, i });
  }
  const bow = (r.next() < 0.5 ? -1 : 1) * x * r.range(0.06, 0.12);
  const rocks = tall.map((t) => {
    const at = n > 1 ? (t.x / Math.max(1e-6, x)) * 2 - 1 : 0;
    const solid = rockOf(P, t.own, t.half, { full: 2.7, tops: 2 + Math.floor(t.own.next() * 2), base: Math.max(P.rBottom, 0.7), taper: t.own.range(0.02, 0.2), leanX: t.own.sym() * 0.09, leanZ: -t.own.range(0, 0.1) });
    // The row follows the curve
    yawed(solid, -Math.atan((4 * bow * at) / Math.max(1e-6, x)) + t.own.sym() * 0.3);
    return placed(solid, t.x - x / 2, bow * (at * at - 0.4) + t.own.sym() * H * 0.04, 0, P.rSink);
  });
  // Moss on the tops of some of them, always on one end
  const mossy = Math.round(P.rMossPatches);
  rocks.forEach((rock, i) => (rock.moss = mossy && (i === n - 1 || (i % 2 === 0 && r.next() < 0.75)) ? Math.max(1, mossy - 2) : 0));
  const wall = rocks.slice();
  const feet = Math.max(0, Math.round(P.rCount));
  for (let i = 0; i < feet; i++) {
    const own = rand(seedOf(P.seed, 500 + i));
    // Spread along the foot, each against the wall rock behind it
    const k = Math.min(n - 1, Math.floor(((i + own.range(0.15, 0.85)) / feet) * n));
    const h = H * own.range(0.24, 0.42) * (i % 3 === 0 ? 1.3 : 1);
    const w = h * own.range(0.8, 1.15);
    const solid = yawed(rockOf(P, own, V(w / 2, h / (1 + P.rBottom), w / 2.2), { full: 2.5, tops: 1 }), own.next() * 6.283);
    const [px, pz] = against(wall[k], solid, Math.PI / 2 + own.sym() * 0.55, 0.3);
    rocks.push(placed(solid, px, pz, 0, P.rSink * 1.2));
  }
  return rocks;
}

/** Moss patches of every rock, chosen on the full detail shapes. */
function layMoss(P: ForgeParams, rocks: Rock[]): Patch[][] {
  const amount = clamp(P.rMoss, 0, 1);
  return rocks.map((rock, ri) => {
    const out: Patch[] = [];
    const count = amount > 0 ? Math.min(12, rock.moss) : 0;
    if (!count) return out;
    const r = rand(seedOf(P.seed, 600 + ri));
    const heart = V(rock.x, rock.height * 0.4, rock.z);
    const others = rocks.filter((o) => o !== rock);
    // Seen from above and from one side of the rock to the other
    const az0 = r.next() * 6.283;
    // Upright rocks carry it on their caps only
    const upright = rock.height > rock.r * 1.5;
    const low = lerp(65, 15, clamp(P.rMossHeight, 0, 1)) + (upright ? 16 : 0);
    const fits = (p: Patch) => {
      if (p.origin.y < rock.height * (upright ? 0.7 : 0.45)) return false;
      if (out.some((o) => o.origin.distanceTo(p.origin) < (o.reach + p.reach) * 0.95)) return false;
      // Nothing of it may vanish inside a neighbour or reach down to the ground
      const faces = frontFaces(rock.solid, p);
      return p.outline.every(([x, y]) => {
        const f = faces.find((g) => clipSegment([x, y], [x + 1e-4, y + 1e-4], g.poly));
        // Nowhere so steep to the outline that it would be drawn out into a tongue
        if (!f || f.n.dot(p.axis) < 0.6) return false;
        const at = onFace(p, f, x, y);
        return at.y > rock.height * 0.25 && !others.some((o) => inside(o.planes, at, -0.01 * rock.r));
      });
    };
    for (let i = 0; i < count; i++) {
      for (let t = 0; t < 24; t++) {
        const az = az0 + (i * 6.283) / Math.max(2, count) + r.sym() * 0.7 + t * 0.9;
        const el = (r.range(low, Math.min(84, low + 32)) + (i ? 0 : 6)) * THREE.MathUtils.DEG2RAD;
        const axis = V(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
        const radius = rock.r * P.rMossSize * (0.55 + 0.45 * amount) * (i ? r.range(0.22, 0.32) : r.range(0.4, 0.48)) * (1 - t * 0.022);
        const p = patchAt(rock.planes, heart, axis, outlineOf(r, radius * 1.02, i ? 9 : 12), r.sym(), false);
        if (!fits(p)) continue;
        out.push(p);
        // A scrap broken off the larger patches
        if (i < 2 && r.next() < 0.75) {
          for (let k = 0; k < 8; k++) {
            const a = r.next() * 6.283;
            const off = p.origin.clone().addScaledVector(p.t1, Math.cos(a) * p.reach * 1.35).addScaledVector(p.t2, Math.sin(a) * p.reach * 1.35);
            const bit = patchAt(rock.planes, heart, off.sub(heart).normalize(), outlineOf(r, radius * 0.27, 5), p.tone, true);
            if (bit.axis.y > 0.35 && fits(bit)) {
              out.push(bit);
              break;
            }
          }
        }
        break;
      }
    }
    return out;
  });
}

/* ------------------------------------------------------------ mesh */

export function buildRiverGeometry(P: ForgeParams, opt: RiverOptions): THREE.BufferGeometry {
  const rocks = P.rKind === 'riverCluster' ? layCluster(P) : P.rKind === 'riverLedge' ? layLedge(P) : layStones(P);
  const patches = layMoss(P, rocks);
  const lod = clamp(Math.round(opt.lod), 0, 2);

  // The group stands around the origin
  const box = new THREE.Box3();
  for (const rock of rocks) for (const p of rock.solid.v) box.expandByPoint(p);
  const shift = rocks.length > 1 ? V(-(box.min.x + box.max.x) / 2, 0, -(box.min.z + box.max.z) / 2) : V();

  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const side = new THREE.Color(P.rColor);
  const top = new THREE.Color(P.rTopColor);
  const deep = new THREE.Color(P.rShadowColor);
  const moss = new THREE.Color(P.rMossColor);
  const olive = moss.clone().multiply(new THREE.Color(0.62, 0.56, 0.7));
  const ts = P.rTexScale;

  /** A flat convex polygon (corners in order) with one colour. */
  const add = (pts: V3[], n: V3, c: THREE.Color, paint: FacetPaint | null, normals?: V3[]) => {
    const base = pos.length / 3;
    const t = Math.abs(n.y) < 0.95 ? V(0, 1, 0).cross(n).normalize() : V(1, 0, 0);
    const b = V().crossVectors(n, t);
    pts.forEach((p, i) => {
      pos.push(p.x + shift.x, p.y, p.z + shift.z);
      const m = normals ? normals[i] : n;
      nor.push(m.x, m.y, m.z);
      if (paint) {
        uv.push(paint.u, paint.v);
        col.push(paint.col[0] * c.r, paint.col[1] * c.g, paint.col[2] * c.b);
      } else {
        uv.push(p.dot(t) * ts, p.dot(b) * ts);
        col.push(Math.min(1, c.r), Math.min(1, c.g), Math.min(1, c.b));
      }
    });
    for (let i = 1; i < pts.length - 1; i++) idx.push(base, base + i, base + i + 1);
  };

  rocks.forEach((rock, ri) => {
    const solid = lod ? simpler(rock.solid, lod === 1 ? 0.5 : 0.2) : rock.solid;
    const r = rand(seedOf(P.seed, 700 + ri));
    const faces = solid.f.map((f) => faceOf(solid, f));
    const around: V3[] = solid.v.map(() => V());
    if (opt.smooth) solid.f.forEach((f, i) => f.forEach((k) => around[k].addScaledVector(faces[i].n, faces[i].area)));
    around.forEach((n) => n.normalize());
    solid.f.forEach((f, i) => {
      const { n, c } = faces[i];
      const h = clamp(c.y / Math.max(1e-4, rock.height), 0, 1);
      // Each facet keeps its own shade, taken from where it is so every detail level agrees
      const hash = Math.abs(Math.sin(Math.round(n.x * 5) * 12.9898 + Math.round(n.y * 5) * 78.233 + Math.round(n.z * 5) * 37.719 + ri * 4.1 + P.seed * 0.137) * 43758.5453) % 1;
      let colour: THREE.Color;
      let paint: FacetPaint | null = null;
      if (opt.paint) {
        paint = opt.paint.rock(n.y, h, hash);
        colour = new THREE.Color(1, 1, 1).multiplyScalar(1 - 0.1 * P.kitTint * hash);
      } else {
        // Warm toward the sky, lilac on the sides, deep violet low down and underneath
        colour = side.clone().lerp(top, sstep(-0.05, 0.9, n.y) * clamp(P.rTop, 0, 1));
        const low = (1 - sstep(0, 0.78, h)) * 0.7 + sstep(0.1, -0.6, n.y) * 0.25;
        colour.lerp(deep, clamp(low * P.rCavity, 0, 1));
        colour.multiplyScalar(1 + P.rFaceVar * (hash * 2 - 1));
        const warm = (((hash * 7.31) % 1) - 0.5) * P.rFaceVar * 0.5;
        colour.r *= 1 + warm;
        colour.b *= 1 - warm;
      }
      const normals = opt.smooth ? f.map((k) => n.clone().multiplyScalar(1.4).add(around[k]).normalize()) : undefined;
      add(f.map((k) => solid.v[k]), n, colour, paint, normals);
    });

    const mossPaint = opt.paint?.moss;
    if (opt.paint && !mossPaint) return;
    for (const patch of patches[ri]) {
      if (lod && patch.bit) continue;
      const faces = frontFaces(solid, patch);
      for (const leaf of leafing(patch, lod, rock.r)) {
        const [a, b, c] = leaf.p;
        const det = area2(leaf.p);
        if (det < 1e-10) continue;
        // Two tones in uneven halves: one side of a patch is deeper, its rim more than its middle
        const turn = patch.tone * Math.PI;
        const across = ((a[0] + b[0] + c[0]) * Math.cos(turn) + (a[1] + b[1] + c[1]) * Math.sin(turn)) / (3 * patch.reach);
        const dark = across < (leaf.rim ? 0.3 : -0.12);
        // How far off the rock a point of this triangle stands: even over the whole of it
        const height = ([x, y]: [number, number]) => {
          const u = ((b[0] - x) * (c[1] - y) - (c[0] - x) * (b[1] - y)) / det;
          const v = ((c[0] - x) * (a[1] - y) - (a[0] - x) * (c[1] - y)) / det;
          return leaf.h[0] * u + leaf.h[1] * v + leaf.h[2] * (1 - u - v);
        };
        for (const f of faces) {
          const part = clipPoly(leaf.p, f.poly);
          if (part.length < 3 || area2(part) < 1e-9) continue;
          const pts = part.map((p) => onFace(patch, f, p[0], p[1]).addScaledVector(patch.axis, height(p)));
          const n = faceOf({ v: pts, f: [] }, pts.map((_, i) => i)).n;
          const hash = Math.abs(Math.sin(f.n.x * 91.7 + f.n.y * 47.3 + f.n.z * 63.1 + patch.tone * 19 + (dark ? 5 : 0)) * 43758.5453) % 1;
          let colour: THREE.Color;
          let paint: FacetPaint | null = null;
          if (mossPaint) {
            paint = mossPaint(f.n.y, clamp(pts[0].y / Math.max(1e-4, rock.height), 0, 1), hash, dark);
            colour = new THREE.Color(1, 1, 1).multiplyScalar(dark ? 0.86 : 1);
          } else {
            // A yellow green and a deeper green
            colour = olive.clone().lerp(moss, clamp(0.75 * sstep(0.25, 0.9, f.n.y) + 0.2 * patch.tone + 0.3 * (hash - 0.35) + 0.2, 0, 1));
            if (dark) colour.multiply(new THREE.Color(0.68, 0.77, 0.84));
            colour.multiplyScalar(0.95 + 0.1 * hash);
          }
          add(pts, n, colour, paint);
        }
      }
    }
  });

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
