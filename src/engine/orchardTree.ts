/*
 * The "forked dome" tree habit: a short leaning trunk that forks low into a few heavy elbowed limbs,
 * each ending under a leaf clump. The clumps are laid out as one wide, slightly uneven dome, spaced
 * by their own size so that every one overlaps its neighbours. Only the paths and radii are made
 * here; genTree grows them like hand drawn branches.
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

export function orchardSkeleton(o: OrchardOptions): { limbs: OrchardLimb[]; roots: OrchardRoot[] } {
  let a = (Math.imul((o.seed | 0) + 0x51ab, 2654435761) ^ 0x6c8e) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const sym = () => next() * 2 - 1;
  const range = (lo: number, hi: number) => lo + (hi - lo) * next();
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  const R = o.clumpR;
  const R0 = o.trunkRad;
  const H = o.forkY * range(0.9, 1.12);
  const kink = () => V(sym(), sym() * 0.6, sym()).multiplyScalar(o.gnarl * R * 0.8);
  const lean = sym() * 0.26 * H;
  const fork = V(lean, H, sym() * 0.05);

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
    const reach = R * spread * (i === far ? range(1.4, 1.6) : range(1.0, 1.22));
    const y = H + R * (range(0.66, 0.96) + 0.35 * Math.max(0, -Math.sin(az[i])) - (i === far ? 0.12 : 0));
    spots.push(V(lean * 1.2 + Math.cos(az[i]) * reach, y, Math.sin(az[i]) * reach * 0.85));
  }
  const top = V(lean * 1.2 + sym() * 0.3 * R, H + R * range(1.3, 1.55), -R * range(0, 0.35));

  /* ---- trunk and limbs */
  const limbs: OrchardLimb[] = [];
  const trunk: OrchardLimb = {
    path: [V(0, -0.1, 0), V(lean * 0.08, H * 0.18, 0), V(lean * 0.35 + sym() * o.gnarl * 0.3, H * 0.52, sym() * o.gnarl * 0.2), V(lean * 0.9, H * 0.86, 0), fork.clone(), fork.clone().add(V(0, R0 * 0.55, 0))],
    rad: [1 + o.flare, 1.14, 1.02, 1.06, 0.94, 0.05].map((k) => k * R0),
    parent: -1,
    t: 0,
    level: 0,
  };
  limbs.push(trunk);

  /** A heavy limb: out from the fork first, then up into its clump. */
  const limb = (spot: THREE.Vector3, thick: number): number => {
    const end = spot.clone().add(V(0, R * 0.2, 0));
    const v = end.clone().sub(fork);
    const at = (h: number, y: number) => fork.clone().add(V(v.x * h, v.y * y, v.z * h));
    limbs.push({
      path: [fork.clone().add(V(0, -R0 * 0.8, 0)), at(0.45, 0.28).add(kink()), at(0.68, 0.68).add(kink()), end],
      rad: [0.74, 0.6, 0.5, 0.02].map((k) => k * R0 * thick),
      parent: 0,
      t: 0.8,
      level: 1,
      crown: true,
    });
    return limbs.length - 1;
  };
  const forked = (from: number, spot: THREE.Vector3) => {
    const base = limbs[from].path[1];
    const end = spot.clone().add(V(0, R * 0.2, 0));
    const mid = base.clone().lerp(end, 0.55).add(V(0, -R * 0.08, 0)).add(kink());
    limbs.push({
      path: [base.clone(), mid, end],
      rad: [0.54, 0.42, 0.02].map((k) => k * R0),
      parent: from,
      t: 1 / 3,
      level: 2,
      crown: true,
    });
  };

  const leader = limb(top, 0.95);
  // Two more limbs make the Y: each goes to the outermost clump on its side
  const side = (s: number) => spots.filter((p) => (p.x - fork.x) * s >= 0).sort((p, q) => (q.x - p.x) * s);
  for (const s of [-1, 1]) {
    const mine = side(s);
    if (!mine.length) continue;
    const main = limb(mine[0], 1);
    // The others fork off the nearest heavy limb: the back ones off the leader
    for (const p of mine.slice(1)) forked(p.z < -R * 0.75 ? leader : main, p);
  }

  /* ---- roots: short fat wedges that start inside the trunk */
  const roots: OrchardRoot[] = [];
  const nr = Math.round(o.roots);
  const az0 = next() * Math.PI * 2;
  for (let i = 0; i < nr; i++) {
    const g = az0 + (i * Math.PI * 2) / nr + sym() * 0.45 * o.rootSpread;
    const d = V(Math.cos(g), 0, Math.sin(g));
    const len = R0 * o.rootLen * range(0.75, 1.15);
    const th = R0 * o.rootThick * range(0.85, 1.15);
    const bend = V(-d.z, 0, d.x).multiplyScalar(sym() * o.rootSpread * len * 0.3);
    roots.push({
      path: [
        d.clone().multiplyScalar(R0 * 0.25).setY(R0 * 1.45),
        d.clone().multiplyScalar(R0 * 1.0 + len * 0.2).addScaledVector(bend, 0.4).setY(R0 * 0.42),
        d.clone().multiplyScalar(R0 * 0.9 + len).add(bend).setY(-th * 0.1),
        // Closed off just past the end: the material is one sided, an open tube would show a hole
        d.clone().multiplyScalar(R0 * 0.9 + len + th * 0.3).add(bend).setY(-th * 0.3),
      ],
      rad: [th * 0.95, th, th * 0.38, th * 0.02],
    });
  }
  return { limbs, roots };
}
