/*
 * The "forked dome" tree habit: a leaning, twisted trunk that splits into a few heavy elbowed limbs,
 * each ending under a leaf clump. The clumps are laid out as one wide, slightly uneven dome, spaced
 * by their own size so that every one overlaps its neighbours.
 *
 * orchardSkeleton makes the paths and radii (genTree grows them like hand drawn branches, so wind,
 * rigs and colliders work as for any tree). orchardWood makes their mesh: not one tube per branch
 * but one piece of wood, with the trunk's own ring shared between the limbs where it splits.
 */
import * as THREE from 'three';

export interface OrchardLimb {
  path: THREE.Vector3[];
  /** A radius for every point of the path */
  rad: number[];
  /** Index of the limb this one forks from, -1 for the trunk */
  parent: number;
  /** Where along the parent it forks, 0..1 */
  t: number;
  level: number;
  /** A leaf clump sits on the end of this branch */
  crown?: boolean;
  /** How far back from the end the clump hangs, so the end is inside its leaves */
  tuck?: number;
  /** The point of the parent it leaves from */
  at: number;
  /** The parent's ring is divided there (a crotch); otherwise the base is buried in the parent */
  split?: boolean;
}

export interface OrchardRoot {
  path: THREE.Vector3[];
  rad: number[];
}

export interface OrchardOptions {
  seed: number;
  /** Height of the fork */
  forkY: number;
  trunkRad: number;
  flare: number;
  /** Most clumps in the crown (some seeds have one less) */
  clumps: number;
  /** Horizontal half width of one clump, in metres */
  clumpR: number;
  /** How much trunk and limbs bend */
  gnarl: number;
  roots: number;
  rootLen: number;
  rootThick: number;
  rootSpread: number;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How far along a path its point `i` is, 0..1. */
function along(path: THREE.Vector3[], i: number) {
  let total = 0;
  let to = 0;
  for (let k = 1; k < path.length; k++) {
    total += path[k].distanceTo(path[k - 1]);
    if (k <= i) to = total;
  }
  return total > 0 ? to / total : 0;
}

export function orchardSkeleton(o: OrchardOptions): { limbs: OrchardLimb[]; roots: OrchardRoot[] } {
  const next = mulberry(Math.imul((o.seed | 0) + 0x51ab, 2654435761) ^ 0x6c8e);
  const sym = () => next() * 2 - 1;
  const range = (lo: number, hi: number) => lo + (hi - lo) * next();

  const R = o.clumpR;
  const R0 = o.trunkRad;
  // The first crotch, and the second one a little higher up the stem
  const H = o.forkY * range(0.92, 1.08);
  const F = H * range(1.22, 1.36);
  const bend = Math.min(1.8, o.gnarl / 0.14);
  const side = next() < 0.5 ? -1 : 1;
  const lean = (next() < 0.5 ? -1 : 1) * range(0.07, 0.34) * H;
  // The trunk bows against its lean before it goes over
  const bow = -Math.sign(lean) * range(0.02, 0.09) * H * bend;
  const leanZ = sym() * 0.1 * H;
  const trunkPath = [
    V(0, -0.1, 0),
    V(bow * 0.5, H * 0.24, leanZ * 0.1),
    V(lean * 0.22 + bow, H * 0.52, leanZ * 0.3 + sym() * 0.05 * H),
    V(lean * 0.62 + bow * 0.4, H * 0.78, leanZ * 0.7),
    V(lean * 0.9, H, leanZ),
    V(lean * 1.02 - side * 0.07 * H, F, leanZ + sym() * 0.08 * H),
  ];
  const fork = trunkPath[5];

  /* ---- where the clumps go: a ring round the fork and one on top */
  const n = Math.max(3, Math.round(o.clumps) - (o.clumps > 4 && next() < 0.4 ? 1 : 0));
  const ring = n - 1;
  // A gap of the ring faces the front (+Z), so the fork shows
  const start = Math.PI / 2 + Math.PI / ring + sym() * 0.45;
  // With few clumps they sit closer in, or they would not touch
  const spread = Math.min(1, 0.3 + ring * 0.17);
  const spots: THREE.Vector3[] = [];
  const az: number[] = [];
  for (let i = 0; i < ring; i++) az.push(start + (i * Math.PI * 2) / ring + sym() * 0.2);
  // One side reaches further out and a little lower: an even dome looks clipped
  const sides = az.map((_, i) => i).filter((i) => Math.abs(Math.cos(az[i])) > 0.55);
  const far = sides.length ? sides[Math.floor(next() * sides.length)] : 0;
  for (let i = 0; i < ring; i++) {
    const reach = R * spread * (i === far ? range(1.5, 1.7) : range(1.08, 1.34));
    const y = F + R * (range(0.5, 0.86) + 0.35 * Math.max(0, -Math.sin(az[i])) - (i === far ? 0.12 : 0));
    spots.push(V(lean * 1.1 + Math.cos(az[i]) * reach, y, Math.sin(az[i]) * reach * 0.85));
  }
  const top = V(lean * 1.1 + sym() * 0.35 * R, F + R * range(1.4, 1.7), -R * range(0, 0.35));

  /* ---- trunk and limbs */
  const limbs: OrchardLimb[] = [];
  limbs.push({
    path: trunkPath,
    rad: [1.05 + o.flare * 0.2, 0.93, 0.85, 0.83, 0.88, 0.66].map((k) => k * R0 * range(0.95, 1.05)),
    parent: -1,
    t: 0,
    level: 0,
    at: 0,
  });

  /**
   * A heavy limb from point `at` of the trunk to under a clump: two or three clear elbows, out and
   * up by turns, thinning all the way to a blunt end.
   */
  const limb = (spot: THREE.Vector3, at: number, thick: number): number => {
    const from = trunkPath[at];
    const end = spot.clone().add(V(0, R * 0.1, 0));
    const v = end.clone().sub(from);
    const len = v.length();
    const flat = V(v.x, 0, v.z);
    const across = flat.lengthSq() > 1e-4 ? V(-flat.z, 0, flat.x).normalize() : V(1, 0, 0);
    // In the upright plane of the limb, pointing out and down: + is a flat stretch, - a steep one
    const out = V(0, 0, 0).crossVectors(v, across).normalize();
    if (out.y > 0) out.negate();
    if (flat.length() < len * 0.3) out.copy(across);
    const us = len > R * 1.5 ? [0.27, 0.53, 0.77] : [0.34, 0.66];
    const first = next() < 0.6 ? 1 : -1;
    const path = [from.clone()];
    us.forEach((u, i) => {
      // Bowed out so it reaches sideways before it climbs, with each elbow to one side of that bow and then the other
      const s = (0.055 * Math.sin(Math.PI * u) + first * (i % 2 ? -1 : 1) * range(0.022, 0.05)) * len * bend * thick ** 2;
      path.push(
        from
          .clone()
          .addScaledVector(v, u + sym() * 0.04)
          .addScaledVector(out, s)
          .addScaledVector(across, sym() * 0.055 * len * bend)
      );
    });
    path.push(end);
    const rad = (us.length === 3 ? [0.72, 0.59, 0.44, 0.29, 0.13] : [0.7, 0.52, 0.34, 0.13]).map((k) => k * R0 * thick);
    limbs.push({ path, rad, parent: 0, t: along(trunkPath, at), level: 1, crown: true, tuck: R * 0.3, at, split: true });
    return limbs.length - 1;
  };

  // The trunk splits twice: one limb low on one side, then the stem into the other side and the top
  const byX = spots.map((p, i) => i).sort((p, q) => (spots[q].x - spots[p].x) * side);
  const low = byX[0];
  const other = byX[byX.length - 1];
  const mains = [limb(spots[low], 4, range(0.96, 1.08)), limb(spots[other], 5, range(0.92, 1.04)), limb(top, 5, range(0.84, 0.94))];

  // The others are slim forks from the elbows of the nearest limb that is below them
  for (let i = 0; i < spots.length; i++) {
    if (i === low || i === other) continue;
    const end = spots[i].clone().add(V(0, R * 0.1, 0));
    let best = mains[2];
    let at = 1;
    let bd = Infinity;
    // From an elbow of a heavy limb, or else from the upper crotch itself: never back across the tree
    for (const [m, k] of [...mains.flatMap((m) => limbs[m].path.slice(1, -2).map((_, k) => [m, k + 1])), [0, 5]]) {
      const p = limbs[m].path[k];
      const to = V(end.x - p.x, 0, end.z - p.z);
      const outward = V(p.x - fork.x, 0, p.z - fork.z);
      const back = outward.lengthSq() > 1e-4 ? Math.max(0, -to.clone().normalize().dot(outward.normalize())) : 0;
      const d =
        p.distanceTo(end) +
        Math.max(0, p.y + 0.3 * R - end.y) * 2 +
        back * to.length() * 1.6 +
        // Not from right beside the crotch, which would crowd it
        (m && k === 1 ? 0.3 * R : m ? 0 : 0.25 * R);
      if (d < bd) (bd = d), (best = m), (at = k);
    }
    const from = limbs[best].path[at];
    const v = end.clone().sub(from);
    const len = v.length();
    const flat = V(v.x, 0, v.z).normalize();
    const mid = from
      .clone()
      .addScaledVector(v, range(0.46, 0.58))
      .addScaledVector(flat, range(0.03, 0.08) * len * bend)
      .add(V(0, -range(0.03, 0.08) * len * bend, 0))
      .addScaledVector(V(-flat.z, 0, flat.x), sym() * 0.05 * len * bend);
    const r = Math.min(0.4 * R0, limbs[best].rad[at] * 0.82);
    limbs.push({
      path: [from.clone(), mid, end],
      rad: [r, Math.min(0.24 * R0, r * 0.75), 0.1 * R0],
      parent: best,
      t: along(limbs[best].path, at),
      // One from the crotch is a small limb of its own: it sways as one
      level: best ? 2 : 1,
      crown: true,
      tuck: R * 0.25,
      at,
    });
  }

  /* ---- roots: thin edged buttresses that leave the trunk and lie down on the ground */
  const roots: OrchardRoot[] = [];
  const nr = Math.round(o.roots);
  const az0 = next() * Math.PI * 2;
  for (let i = 0; i < nr; i++) {
    const g = az0 + (i * Math.PI * 2) / nr + sym() * 0.45 * o.rootSpread;
    const d = V(Math.cos(g), 0, Math.sin(g));
    const len = R0 * o.rootLen * range(0.8, 1.25);
    const w = R0 * o.rootThick * range(0.56, 0.74);
    const turn = V(-d.z, 0, d.x).multiplyScalar(sym() * o.rootSpread * len * 0.28);
    const reach = R0 * 1.3 + len * 1.15;
    roots.push({
      // The top edge: from inside the trunk down to the ground
      path: [
        d.clone().multiplyScalar(R0 * 0.3).setY(R0 * range(1.7, 2.2)),
        d.clone().multiplyScalar(R0 * 1.15 + len * 0.3).addScaledVector(turn, 0.35).setY(R0 * range(0.62, 0.82)),
        d.clone().multiplyScalar(reach).add(turn).setY(-0.02),
      ],
      rad: [w, w * 0.84, w * 0.34],
    });
  }
  return { limbs, roots };
}

/* ------------------------------------------------------------ the wood mesh */

/** What the mesher needs of a grown branch. */
export interface WoodBranch {
  pts: THREE.Vector3[];
  rad: number[];
  level: number;
  par?: WoodBranch;
  joint?: { at: number; split?: boolean };
}

export interface WoodRoot {
  pts: THREE.Vector3[];
  rad: number[];
}

export interface WoodOptions {
  seed: number;
  lod: number;
  /** Sides of the trunk's rings at full detail; limbs have two fewer */
  radial: number;
  /** Turn of the trunk's facets from base to fork, radians */
  twist: number;
  /** Extra width or narrowing of the trunk at an angle and height fraction (flutes, buttresses, oval) */
  section?: (angle: number, frac: number) => number;
  barkU: number;
  barkV: number;
}

interface Loop {
  ids: number[];
  /** The plane the loop lies in faces this way */
  axis: THREE.Vector3;
}

/**
 * The whole trunk, limbs and roots as one mesh, flat triangles outward. Corners are not shared (the
 * normals are smooth over shared points; flat shading recomputes them). `userData.stripe` holds one
 * number per triangle that is the same along a side of a limb, for painting.
 */
export function orchardWood(branches: WoodBranch[], roots: WoodRoot[], o: WoodOptions) {
  const pts: THREE.Vector3[] = [];
  const uvs: [number, number][] = [];
  const tris: number[] = [];
  const stripe: number[] = [];
  const parts = { trunk: 0, branches: 0, roots: 0 };
  const lod = Math.max(0, Math.min(2, o.lod));
  const base = Math.max(3, Math.round(o.radial * [1, 0.72, 0.6][lod]));
  const sidesOf = (level: number) => (level === 0 ? Math.max(5, base + 1) : level === 1 ? Math.max(3, base - 1) : Math.max(3, base - 3));
  const hash = (a: number, b: number, c: number) => {
    const s = Math.sin(a * 91.73 + b * 47.31 + c * 13.97 + o.seed * 7.919) * 43758.5453;
    return s - Math.floor(s);
  };

  const vert = (p: THREE.Vector3, u: number, v: number) => {
    pts.push(p);
    uvs.push([u * o.barkU, v * o.barkV]);
    return pts.length - 1;
  };
  let kind: keyof typeof parts = 'trunk';
  const tri = (a: number, b: number, c: number, s: number) => {
    tris.push(a, b, c);
    stripe.push(s);
    parts[kind]++;
  };

  /** Angles of a loop's corners around `axis`, as seen once the loop is turned to face it. */
  const anglesOf = (loop: Loop, axis: THREE.Vector3, N: THREE.Vector3, B: THREE.Vector3) => {
    const mid = V(0, 0, 0);
    for (const i of loop.ids) mid.add(pts[i]);
    mid.divideScalar(loop.ids.length);
    const q = new THREE.Quaternion().setFromUnitVectors(loop.axis, axis);
    const d = V(0, 0, 0);
    return loop.ids.map((i) => {
      d.subVectors(pts[i], mid).applyQuaternion(q);
      return Math.atan2(d.dot(B), d.dot(N));
    });
  };

  /** Triangles between two loops, both counter clockwise around the direction from `a` to `b`. */
  const bridge = (a: Loop, b: Loop, N: THREE.Vector3, id: number, len: number) => {
    const axis = b.axis;
    const B = V(0, 0, 0).crossVectors(axis, N);
    const A = anglesOf(a, axis, N, B);
    const Z = anglesOf(b, axis, N, B);
    const na = a.ids.length;
    const nb = b.ids.length;
    const turn = (x: number) => x - Math.PI * 2 * Math.floor((x + Math.PI) / (Math.PI * 2));
    let j0 = 0;
    for (let j = 1; j < nb; j++) if (Math.abs(turn(Z[j] - A[0])) < Math.abs(turn(Z[j0] - A[0]))) j0 = j;
    // Angles going on round from the first pair, never backwards
    const unroll = (list: number[], from: number, first: number) => {
      const out = [first];
      for (let k = 1; k <= list.length; k++) {
        const step = turn(list[(from + k) % list.length] - list[(from + k - 1) % list.length]);
        out.push(out[k - 1] + Math.max(1e-3, step));
      }
      return out;
    };
    const ua = unroll(A, 0, A[0]);
    const ub = unroll(Z, j0, A[0] + turn(Z[j0] - A[0]));
    let i = 0;
    let j = 0;
    while (i < na || j < nb) {
      const onA = i < na && (j >= nb || ua[i + 1] + ua[i] < ub[j + 1] + ub[j]);
      // Both halves of a facet, and the facets above and below on that side, share a stripe
      const mid = onA ? (ua[i] + ua[i + 1]) / 2 : (ub[j] + ub[j + 1]) / 2;
      const side = ((Math.floor(((mid - A[0]) / (Math.PI * 2)) * nb) % nb) + nb) % nb;
      const sb = hash(id, side, Math.floor(len / 0.65));
      if (onA) {
        tri(a.ids[i % na], a.ids[(i + 1) % na], b.ids[(j0 + j) % nb], sb);
        i++;
      } else {
        tri(a.ids[i % na], b.ids[(j0 + j + 1) % nb], b.ids[(j0 + j) % nb], sb);
        j++;
      }
    }
  };

  /** Closes a loop with a fan; `outward` when the loop's axis points out of the wood. */
  const cap = (loop: Loop, tip: THREE.Vector3, id: number, len: number, outward: boolean) => {
    const c = vert(tip, 0.5, len);
    const n = loop.ids.length;
    for (let k = 0; k < n; k++) {
      const a = loop.ids[k];
      const b = loop.ids[(k + 1) % n];
      const s = hash(id, k, Math.floor(len / 0.65));
      outward ? tri(a, b, c, s) : tri(b, a, c, s);
    }
  };

  const trunk = branches.find((b) => !b.par && b.level === 0);
  const rootDirs = roots.map((r) => Math.atan2(r.pts[r.pts.length - 1].z, r.pts[r.pts.length - 1].x));
  const forkY = trunk ? trunk.pts[trunk.pts.length - 1].y : 1;

  /** One branch from its base loop (none: its own base, closed) to its blunt end, and all that leaves it. */
  const tube = (br: WoodBranch, from: Loop | null, id: number) => {
    const n = br.pts.length;
    if (n < 2) return;
    const sides = sidesOf(br.level);
    const isTrunk = br === trunk;
    const kids = branches.filter((b) => b.par === br && b.joint);
    let total = 0;
    for (let k = 1; k < n; k++) total += br.pts[k].distanceTo(br.pts[k - 1]);
    const dir = (k: number) => br.pts[k].clone().sub(br.pts[k - 1]).normalize();
    // Facets run the length of the branch: each side has its own width
    const width = Array.from({ length: sides }, (_, j) => 1 + (hash(id, j, 3) * 2 - 1) * 0.13);
    let N = V(0, 0, 0);
    let prev = from;
    let len = 0;
    const ring = (p: THREE.Vector3, r: number, T: THREE.Vector3, k: number, miter: THREE.Vector3 | null, stretch: number): Loop => {
      N.addScaledVector(T, -N.dot(T));
      if (N.lengthSq() < 1e-6) N = Math.abs(T.x) < 0.8 ? V(1, 0, 0).addScaledVector(T, -T.x) : V(0, 0, 1).addScaledVector(T, -T.z);
      N.normalize();
      const B = V(0, 0, 0).crossVectors(T, N);
      // (part of the slider only: much more shears the facets into a chequer)
      const twist = isTrunk ? o.twist * 0.6 * Math.min(1, len / Math.max(total, 1e-3)) : 0;
      const ids: number[] = [];
      for (let j = 0; j < sides; j++) {
        const a = (j / sides) * Math.PI * 2 + twist;
        const off = N.clone().multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
        let m = width[j] * (1 + (hash(id, j + 5, k + 11) * 2 - 1) * 0.045);
        if (isTrunk) {
          const az = Math.atan2(off.z, off.x);
          // The trunk swells toward its roots, so their edges run on up it
          let lobe = 0;
          for (const g of rootDirs) lobe = Math.max(lobe, Math.pow(Math.max(0, Math.cos(az - g)), 8));
          m *= 1 + 0.16 * lobe * Math.pow(Math.max(0, 1 - Math.max(0, p.y) / (forkY * 0.7)), 1.5);
          if (o.section) m *= o.section(az, Math.min(1, len / Math.max(total, 1e-3)));
        }
        off.multiplyScalar(r * m);
        // Widened across a bend, so the limb keeps its thickness through the elbow
        if (miter) off.addScaledVector(miter, off.dot(miter) * (stretch - 1));
        ids.push(vert(p.clone().add(off), j / sides, len));
      }
      return { ids, axis: T.clone() };
    };

    for (let k = from ? 1 : 0; k < n; k++) {
      if (k > 0) len = br.pts.slice(1, k + 1).reduce((t, p, i) => t + p.distanceTo(br.pts[i]), 0);
      const inT = k > 0 ? dir(k) : dir(1);
      const outT = k < n - 1 ? dir(k + 1) : inT;
      const T = inT.clone().add(outT).normalize();
      const miter = inT.clone().sub(outT);
      const stretch = miter.lengthSq() > 1e-4 ? Math.min(1.3, 1 / Math.max(0.5, T.dot(inT))) : 1;
      if (miter.lengthSq() > 1e-4) miter.addScaledVector(T, -miter.dot(T)).normalize();
      // A shoulder part of the way up the first stretch of a split limb, so it grows out of the crotch
      if (k === 1 && from && br.level === 1 && lod === 0) {
        const mid = V(0, 0, 0);
        for (const i of from.ids) mid.add(pts[i]);
        mid.divideScalar(from.ids.length);
        const S = br.pts[1].clone().sub(mid).normalize();
        const at = mid.clone().lerp(br.pts[1], 0.4);
        const here = len;
        len *= 0.4;
        const loop = ring(at, br.rad[0] * 0.6 + br.rad[1] * 0.45, S, 17, null, 1);
        bridge(prev!, loop, N, id, len);
        prev = loop;
        len = here;
      }
      const loop = ring(br.pts[k], br.rad[k], T, k, miter.lengthSq() > 0.5 ? miter : null, stretch);
      if (prev) bridge(prev, loop, N, id, len);
      else {
        const mid = br.pts[0].clone().addScaledVector(T, -br.rad[0] * 0.2);
        cap(loop, mid, id, 0, false);
      }
      prev = loop;
      const here = kids.filter((b) => b.joint!.at === k);
      const splits = here.filter((b) => b.joint!.split);
      for (const b of here) if (!b.joint!.split) buried(b);
      if (!splits.length) continue;
      const last = k === n - 1;
      if (last && splits.length === 1) {
        tube(splits[0], loop, id * 7 + 1);
        return;
      }
      // Divide the ring between the two sides of the crotch: each gets half of it and the centre point
      const a = splits[0];
      const b = last ? splits[1] : null;
      const centre = br.pts[k];
      const toA = a.pts[1].clone().sub(centre).setY(0);
      const toB = (b ? b.pts[1] : br.pts[k + 1]).clone().sub(centre).setY(0);
      const d = toA.sub(toB);
      if (d.lengthSq() < 1e-6) d.set(1, 0, 0);
      d.normalize();
      const half = Math.floor(sides / 2);
      let first = 0;
      let best = -Infinity;
      for (let s = 0; s < sides; s++) {
        let score = 0;
        for (let j = 1; j < half; j++) score += pts[loop.ids[(s + j) % sides]].clone().sub(centre).dot(d);
        if (score > best) (best = score), (first = s);
      }
      const r = br.rad[k];
      const second = (first + half) % sides;
      for (const s of [first, second]) pts[loop.ids[s]] = pts[loop.ids[s]].clone().setY(pts[loop.ids[s]].y + r * 0.12);
      const saddle = vert(centre.clone().setY(centre.y + r * 0.36), 0.5, len);
      const arc = (s: number, e: number): Loop => {
        const ids = [loop.ids[s]];
        for (let j = s; j !== e; ) ids.push(loop.ids[(j = (j + 1) % sides)]);
        ids.push(saddle);
        return { ids, axis: loop.axis };
      };
      tube(a, arc(first, second), id * 7 + 1);
      const rest = arc(second, first);
      if (b) {
        tube(b, rest, id * 7 + 2);
        for (let i = 2; i < splits.length; i++) buried(splits[i]);
        return;
      }
      prev = rest;
    }
    // Blunt end
    const end = br.pts[n - 1];
    cap(prev!, end.clone().addScaledVector(dir(n - 1), br.rad[n - 1] * 0.55), id, len, true);
  };

  let spurs = 0;
  const buried = (b: WoodBranch) => {
    const was = kind;
    kind = 'branches';
    tube(b, null, 100 + ++spurs);
    kind = was;
  };

  // The stem stays the trunk's; what splits off it is counted as branches
  if (trunk) {
    const before = parts.trunk;
    tube(trunk, null, 1);
    let wood = 0;
    for (const b of branches) if (b !== trunk) wood += b.pts.length - 1;
    const all = parts.trunk - before;
    const stem = trunk.pts.length - 1;
    const share = Math.round((all * stem) / (stem + wood));
    parts.trunk = before + share;
    parts.branches += all - share;
  }

  /* ---- roots: a wide foot, a thin light edge on top */
  kind = 'roots';
  roots.forEach((root, ri) => {
    const n = root.pts.length;
    const dirEnd = root.pts[n - 1].clone().sub(root.pts[0]).setY(0).normalize();
    let prev: Loop | null = null;
    let N = V(0, 0, 0);
    let len = 0;
    for (let k = 0; k < n; k++) {
      const p = root.pts[k];
      if (k > 0) len += p.distanceTo(root.pts[k - 1]);
      const T = root.pts[Math.min(n - 1, k + 1)].clone().sub(root.pts[Math.max(0, k - 1)]).setY(0).normalize();
      // To the right of the root, so the loop runs counter clockwise around it
      const side = V(T.z, 0, -T.x);
      const w = root.rad[k];
      const at = (s: number, y: number) => vert(V(p.x, y, p.z).addScaledVector(side, s), 0.5 + s / Math.max(w, 1e-4) / 4, len);
      // Under the ground at the foot, so no edge of it shows
      const foot = -0.06 - w * 0.2;
      const ids = lod === 0 ? [at(w, foot), at(w * 0.2, p.y), at(-w * 0.2, p.y), at(-w, foot)] : [at(w, foot), at(0, p.y), at(-w, foot)];
      const loop = { ids, axis: T };
      N = side.clone();
      if (prev) bridge(prev, loop, N, 200 + ri, len);
      else cap(loop, p.clone().setY(p.y * 0.4).addScaledVector(T, -0.02), 200 + ri, 0, false);
      prev = loop;
    }
    const tip = root.pts[n - 1];
    cap(prev!, tip.clone().setY(-0.07).addScaledVector(dirEnd, root.rad[n - 1] * 0.6), 200 + ri, len, true);
  });

  /* ---- unshared corners, with smooth normals over the shared points */
  const normals = pts.map(() => V(0, 0, 0));
  const e1 = V(0, 0, 0);
  const e2 = V(0, 0, 0);
  for (let t = 0; t < tris.length; t += 3) {
    e1.subVectors(pts[tris[t + 1]], pts[tris[t]]);
    e2.subVectors(pts[tris[t + 2]], pts[tris[t]]);
    e1.cross(e2);
    for (let k = 0; k < 3; k++) normals[tris[t + k]].add(e1);
  }
  const P = new Float32Array(tris.length * 3);
  const Nn = new Float32Array(tris.length * 3);
  const U = new Float32Array(tris.length * 2);
  tris.forEach((i, c) => {
    pts[i].toArray(P, c * 3);
    (normals[i].lengthSq() > 0 ? normals[i].clone().normalize() : UP).toArray(Nn, c * 3);
    let u = uvs[i][0];
    // A triangle across the seam of the bark keeps one side of it
    const first = uvs[tris[c - (c % 3)]][0];
    if (u - first > o.barkU / 2) u -= o.barkU;
    else if (first - u > o.barkU / 2) u += o.barkU;
    U[c * 2] = u;
    U[c * 2 + 1] = uvs[i][1];
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(Nn, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  geometry.userData.stripe = Float32Array.from(stripe);
  return { geometry, parts };
}
