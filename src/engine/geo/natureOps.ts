import * as THREE from 'three';
import { buildTriGrid, findClosestTriangle, raycastTriGrid } from './spatial';
import { emptyGeoSet, type GeoPoints, type GeoSet, type GeoSkeletonValue, type Vec3 } from './types';

const DEG = Math.PI / 180;
const UP = new THREE.Vector3(0, 1, 0);

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function hash01(seed: number, i: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(i + 1, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

function polylineLength(pts: THREE.Vector3[]): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += pts[i].distanceTo(pts[i - 1]);
  return len;
}

function sampleBranchPts(pts: THREE.Vector3[], t: number, out = new THREE.Vector3()): THREE.Vector3 {
  if (!pts.length) return out.set(0, 0, 0);
  if (pts.length === 1) return out.copy(pts[0]);
  const f = clamp(t, 0, 1) * (pts.length - 1);
  const i0 = Math.floor(f);
  const i1 = Math.min(pts.length - 1, i0 + 1);
  return out.lerpVectors(pts[i0], pts[i1], f - i0);
}

function sampleBranchRad(rad: number[], t: number): number {
  if (!rad.length) return 0.04;
  if (rad.length === 1) return rad[0];
  const f = clamp(t, 0, 1) * (rad.length - 1);
  const i0 = Math.floor(f);
  const i1 = Math.min(rad.length - 1, i0 + 1);
  return rad[i0] + (rad[i1] - rad[i0]) * (f - i0);
}

function sampleBranchDir(pts: THREE.Vector3[], t: number, out = new THREE.Vector3()): THREE.Vector3 {
  if (pts.length < 2) return out.set(0, 1, 0);
  const f = clamp(t, 0, 1) * (pts.length - 1);
  const i0 = Math.min(pts.length - 2, Math.floor(f));
  out.subVectors(pts[i0 + 1], pts[i0]);
  if (out.lengthSq() < 1e-10) {
    out.subVectors(pts[pts.length - 1], pts[0]);
  }
  return out.lengthSq() > 1e-10 ? out.normalize() : out.set(0, 1, 0);
}

function cloneBranch(b: any, brMap: Map<any, any>): any {
  const c: any = {
    ...b,
    pts: (b.pts || []).map((v: THREE.Vector3) => v.clone()),
    rad: (b.rad || []).slice(),
  };
  if (Array.isArray(b.cpts)) c.cpts = b.cpts.map((v: THREE.Vector3) => v.clone());
  if (Array.isArray(b.crad)) c.crad = b.crad.slice();
  if (b.joint && typeof b.joint === 'object') c.joint = { ...b.joint };
  brMap.set(b, c);
  return c;
}

function cloneTreeData(t: any): any {
  const brMap = new Map<any, any>();
  const branches = (t.branches || []).map((b: any) => cloneBranch(b, brMap));
  const roots = (t.roots || []).map((r: any) => cloneBranch(r, brMap));
  for (const b of branches) if (b.par && brMap.has(b.par)) b.par = brMap.get(b.par);
  for (const r of roots) if (r.par && brMap.has(r.par)) r.par = brMap.get(r.par);
  const cards = (t.cards || []).map((c: any) => ({
    ...c,
    base: c.base.clone(),
    dir: c.dir.clone(),
    side: c.side ? c.side.clone() : undefined,
    tint: c.tint ? c.tint.clone() : new THREE.Color('#ffffff'),
    br: c.br && brMap.has(c.br) ? brMap.get(c.br) : undefined,
  }));
  return {
    branches,
    roots,
    cards,
    center: t.center ? t.center.clone() : new THREE.Vector3(0, 2, 0),
    radii: t.radii ? t.radii.clone() : new THREE.Vector3(1, 1, 1),
    orchard: Boolean(t.orchard),
  };
}

function skeletonToCurves(t: any): GeoSet {
  const all = [...(t.branches || []), ...(t.roots || [])];
  const splines = all
    .filter((br: any) => br.pts && br.pts.length >= 2)
    .map((br: any) => {
      const n = br.pts.length;
      const points = new Float32Array(n * 3);
      const radii = new Float32Array(n);
      const tilts = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        points[i * 3] = br.pts[i].x;
        points[i * 3 + 1] = br.pts[i].y;
        points[i * 3 + 2] = br.pts[i].z;
        radii[i] = Math.max(0.005, br.rad?.[i] ?? 0.04);
      }
      return { points, radii, tilts, closed: false };
    });
  return {
    ...emptyGeoSet(),
    curves: splines.length > 0 ? { splines, attributes: {} } : null,
  };
}

function recomputeTreeBounds(t: any): void {
  const box = new THREE.Box3();
  let any = false;
  for (const c of t.cards || []) {
    box.expandByPoint(c.base.clone().addScaledVector(c.dir, (c.h || 0.5) * 0.5));
    any = true;
  }
  if (!any) {
    for (const b of t.branches || []) {
      if (b.root) continue;
      for (const p of b.pts || []) {
        box.expandByPoint(p);
        any = true;
      }
    }
  }
  if (any) {
    t.center = box.getCenter(new THREE.Vector3());
    t.radii = box.getSize(new THREE.Vector3()).multiplyScalar(0.5).max(new THREE.Vector3(0.2, 0.2, 0.2));
  }
}

function eulerFromDir(dx: number, dy: number, dz: number): [number, number, number] {
  const d = new THREE.Vector3(dx, dy, dz);
  if (d.lengthSq() < 1e-10) return [0, 0, 0];
  d.normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(UP, d);
  const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
  return [e.x, e.y, e.z];
}

function rotateYPoint(v: THREE.Vector3, sinA: number, cosA: number): void {
  const x = v.x * cosA + v.z * sinA;
  const z = -v.x * sinA + v.z * cosA;
  v.x = x;
  v.z = z;
}

/* ----------------------------------------------------- 1. Prune Branches */

export interface PruneTreeOpts {
  chance: number;
  trim: number;
  minHeight: number;
  maxHeight: number;
  minLevel: number;
  maxLevel: number;
  keepStubs: boolean;
  stubFrac: number;
  seed: number;
}

export function pruneTreeSkeleton(skel: GeoSkeletonValue, opts: PruneTreeOpts): GeoSkeletonValue {
  if (!skel.treeData) return skel;
  const t = cloneTreeData(skel.treeData);
  const chance = clamp(opts.chance, 0, 1);
  const trim = clamp(opts.trim, 0, 0.85);
  const minH = opts.minHeight;
  const maxH = opts.maxHeight;
  const minLv = Math.round(opts.minLevel);
  const maxLv = Math.round(opts.maxLevel);
  const stubFrac = clamp(opts.stubFrac, 0.05, 0.6);

  const ordered = t.branches
    .map((b: any, idx: number) => ({ b, idx }))
    .sort((a: any, b: any) => (a.b.level ?? 0) - (b.b.level ?? 0));

  const dropped = new Set<any>();
  const stubbed = new Set<any>();

  const truncateBranch = (b: any, frac: number) => {
    const keepN = Math.max(2, Math.round(b.pts.length * frac));
    if (keepN < b.pts.length) {
      b.pts = b.pts.slice(0, keepN);
      b.rad = b.rad.slice(0, keepN);
      b.length = polylineLength(b.pts);
    }
    if (Array.isArray(b.cpts) && b.cpts.length > 2) {
      const ck = Math.max(2, Math.round(b.cpts.length * frac));
      b.cpts = b.cpts.slice(0, ck);
      if (Array.isArray(b.crad)) b.crad = b.crad.slice(0, ck);
    }
  };

  for (const { b, idx } of ordered) {
    if (b.root) continue;
    if (b.par && (dropped.has(b.par) || stubbed.has(b.par))) {
      dropped.add(b);
      continue;
    }
    const lv = b.level ?? 0;
    if (lv >= minLv && lv <= maxLv) {
      const y0 = b.pts[0]?.y ?? 0;
      const shouldPrune =
        (minH > 0 && y0 < minH) ||
        y0 > maxH ||
        (chance > 0 && hash01(opts.seed, idx * 17 + lv * 131) < chance);
      if (shouldPrune) {
        if (opts.keepStubs && lv >= 1) {
          stubbed.add(b);
          truncateBranch(b, stubFrac);
          b.stub = true;
          b.bare = true;
        } else {
          dropped.add(b);
        }
        continue;
      }
      if (trim > 0) {
        truncateBranch(b, 1 - trim);
      }
    }
  }

  t.branches = t.branches.filter((b: any) => !dropped.has(b));
  t.cards = t.cards.filter((c: any) => {
    if (c.br) {
      if (dropped.has(c.br) || stubbed.has(c.br)) return false;
      const lv = c.br.level ?? 0;
      if (trim > 0 && lv >= minLv && lv <= maxLv && (c.bt ?? 0) > 1 - trim) return false;
      return true;
    }
    if (minH > 0 && c.base.y < minH) return false;
    if (c.base.y > maxH) return false;
    return true;
  });

  recomputeTreeBounds(t);
  return { ...skel, treeData: t, curves: skeletonToCurves(t) };
}

/* ----------------------------------------------------- 2. Wind & Gravity */

export interface BendTreeOpts {
  wind: number;
  windAngle: number;
  gravity: number;
  twist: number;
  gnarl: number;
  minLevel: number;
  exponent: number;
  seed: number;
}

export function bendTreeSkeleton(skel: GeoSkeletonValue, opts: BendTreeOpts): GeoSkeletonValue {
  if (!skel.treeData) return skel;
  const t = cloneTreeData(skel.treeData);
  const wx = Math.cos(opts.windAngle * DEG);
  const wz = Math.sin(opts.windAngle * DEG);
  const exp = Math.max(0.25, opts.exponent);
  const minLv = Math.round(opts.minLevel);
  const hasTwist = Math.abs(opts.twist) > 1e-4;

  let maxH = 1.0;
  for (const b of t.branches) {
    for (const p of b.pts) if (p.y > maxH) maxH = p.y;
  }

  const origPts = new Map<any, THREE.Vector3[]>();
  const origCpts = new Map<any, THREE.Vector3[]>();
  for (const b of t.branches) {
    origPts.set(b, b.pts.map((v: THREE.Vector3) => v.clone()));
    if (Array.isArray(b.cpts)) origCpts.set(b, b.cpts.map((v: THREE.Vector3) => v.clone()));
  }

  const ordered = t.branches
    .map((b: any, idx: number) => ({ b, idx }))
    .sort((a: any, b: any) => (a.b.level ?? 0) - (b.b.level ?? 0));

  const tmpOrig = new THREE.Vector3();
  const tmpNew = new THREE.Vector3();
  const tmpDelta = new THREE.Vector3();

  for (const { b, idx } of ordered) {
    if (b.root) continue;
    const oPts = origPts.get(b)!;
    const baseDelta = new THREE.Vector3();
    if (b.par && origPts.has(b.par)) {
      const pt = b.pt ?? 0.5;
      sampleBranchPts(origPts.get(b.par)!, pt, tmpOrig);
      sampleBranchPts(b.par.pts, pt, tmpNew);
      baseDelta.subVectors(tmpNew, tmpOrig);
    }

    const lv = b.level ?? 0;
    const lenScale = lv === 0 ? maxH * 0.45 : Math.max(0.3, b.length || 1) * 0.65;
    const phX = hash01(opts.seed, idx * 31 + 3) * Math.PI * 2;
    const phZ = hash01(opts.seed, idx * 37 + 11) * Math.PI * 2;

    const deformPoint = (raw: THREE.Vector3, frac: number, isFirst: boolean): THREE.Vector3 => {
      const p = raw.clone().add(baseDelta);
      if (lv >= minLv) {
        const u = clamp(Math.max(0, p.y) / maxH, 0, 1.5);
        const w = Math.pow(lv === 0 ? u : frac, exp);
        p.x += wx * opts.wind * lenScale * w;
        p.z += wz * opts.wind * lenScale * w;
        p.y -= opts.gravity * lenScale * w;
        if (!isFirst && raw.y > 0.05 && p.y < 0.02) p.y = 0.02;
        if (Math.abs(opts.gnarl) > 1e-4) {
          const gw = opts.gnarl * lenScale * Math.pow(frac, 1.15);
          p.x += Math.sin(frac * 5.2 + phX) * gw;
          p.z += Math.cos(frac * 4.7 + phZ) * gw;
        }
        if (hasTwist) {
          const ang = opts.twist * DEG * u;
          rotateYPoint(p, Math.sin(ang), Math.cos(ang));
        }
      }
      return p;
    };

    const n = oPts.length;
    for (let i = 0; i < n; i++) {
      const frac = n > 1 ? i / (n - 1) : 0;
      b.pts[i] = deformPoint(oPts[i], frac, i === 0);
    }
    if (origCpts.has(b)) {
      const oc = origCpts.get(b)!;
      const cn = oc.length;
      for (let i = 0; i < cn; i++) {
        const frac = cn > 1 ? i / (cn - 1) : 0;
        b.cpts[i] = deformPoint(oc[i], frac, i === 0);
      }
    }
    b.length = polylineLength(b.pts);
  }

  for (const c of t.cards) {
    if (c.br && origPts.has(c.br)) {
      const bt = c.bt ?? 1;
      sampleBranchPts(origPts.get(c.br)!, bt, tmpOrig);
      sampleBranchPts(c.br.pts, bt, tmpNew);
      tmpDelta.subVectors(tmpNew, tmpOrig);
      c.base.add(tmpDelta);
    } else {
      const u = clamp(Math.max(0, c.base.y) / maxH, 0, 1.5);
      const w = Math.pow(u, exp);
      const lenScale = maxH * 0.45;
      c.base.x += wx * opts.wind * lenScale * w;
      c.base.z += wz * opts.wind * lenScale * w;
      c.base.y -= opts.gravity * lenScale * w;
      if (hasTwist) {
        const ang = opts.twist * DEG * u;
        rotateYPoint(c.base, Math.sin(ang), Math.cos(ang));
      }
    }
    c.dir.x += wx * opts.wind * 0.25;
    c.dir.y -= opts.gravity * 0.25;
    c.dir.z += wz * opts.wind * 0.25;
    if (c.dir.lengthSq() > 1e-10) c.dir.normalize();
  }

  recomputeTreeBounds(t);
  return { ...skel, treeData: t, curves: skeletonToCurves(t) };
}

/* ----------------------------------------------------- 3. Surface Roots */

export interface AddRootsOpts {
  count: number;
  length: number;
  thickness: number;
  arch: number;
  gnarl: number;
  bury: number;
  subRoots: number;
  replace: boolean;
  seed: number;
}

export function addTreeRoots(
  skel: GeoSkeletonValue,
  surface: GeoSet | null,
  opts: AddRootsOpts
): GeoSkeletonValue {
  if (!skel.treeData) return skel;
  const t = cloneTreeData(skel.treeData);
  const trunk = t.branches.find((b: any) => b.level === 0) || t.branches[0];
  const base = trunk?.pts?.[0]?.clone() || new THREE.Vector3(0, 0, 0);
  const r0 = Math.max(0.05, trunk?.rad?.[0] || 0.2);

  t.roots = opts.replace ? [] : [...(t.roots || [])];
  const count = Math.max(0, Math.round(opts.count));
  if (count === 0) return { ...skel, treeData: t, curves: skeletonToCurves(t) };

  const grid = surface && surface.meshes.length > 0 ? buildTriGrid(surface) : null;
  const groundY = (x: number, z: number, fallbackY: number): number => {
    if (!grid) return base.y;
    const hit = raycastTriGrid(grid, x, base.y + 4, z, 0, -1, 0, 16);
    if (hit.hit) return hit.pos[1];
    const near = findClosestTriangle(grid, x, fallbackY, z);
    return near.triIdx >= 0 ? near.pos[1] : fallbackY;
  };

  const steps = 10;
  const subCount = Math.max(0, Math.round(opts.subRoots));

  for (let i = 0; i < count; i++) {
    const jitter = (hash01(opts.seed, i * 19 + 5) - 0.5) * (Math.PI / Math.max(2, count)) * 0.65;
    const angle = (i / count) * Math.PI * 2 + jitter;
    const dirX = Math.cos(angle);
    const dirZ = Math.sin(angle);
    const sideX = -dirZ;
    const sideZ = dirX;
    const rootLen = opts.length * (0.75 + hash01(opts.seed, i * 23 + 7) * 0.5);
    const startRad = r0 * clamp(opts.thickness, 0.1, 1.5);
    const ph = hash01(opts.seed, i * 41 + 13) * Math.PI * 2;

    const pts: THREE.Vector3[] = [];
    const rad: number[] = [];
    for (let k = 0; k <= steps; k++) {
      const f = k / steps;
      const dist = r0 * 0.55 + rootLen * f;
      const wig = Math.sin(f * Math.PI * 2.2 + ph) * opts.gnarl * rootLen * 0.25 * Math.sin(f * Math.PI);
      const x = base.x + dirX * dist + sideX * wig;
      const z = base.z + dirZ * dist + sideZ * wig;
      const r = Math.max(0.012, startRad * Math.pow(1 - f * 0.88, 1.25));
      const gy = groundY(x, z, base.y);
      const archLift =
        f === 0
          ? r0 * (0.35 + opts.arch * 0.9)
          : opts.arch * r0 * Math.sin(f * Math.PI) * (1 - f * 0.65) + r * 0.35 - opts.bury * Math.pow(f, 2.5);
      pts.push(new THREE.Vector3(x, gy + archLift, z));
      rad.push(r);
    }

    const rootBr: any = {
      pts,
      rad,
      level: 1,
      length: polylineLength(pts),
      root: true,
      bare: true,
      par: trunk,
      pt: 0.04,
    };
    t.roots.push(rootBr);

    for (let s = 0; s < subCount; s++) {
      const sf = 0.35 + hash01(opts.seed, i * 97 + s * 17 + 1) * 0.3;
      const origin = sampleBranchPts(pts, sf);
      const pRad = sampleBranchRad(rad, sf) * 0.55;
      const turn = (hash01(opts.seed, i * 53 + s * 29) < 0.5 ? -1 : 1) * (25 + hash01(opts.seed, i * 61 + s * 31) * 25) * DEG;
      const sAngle = angle + turn;
      const sdx = Math.cos(sAngle);
      const sdz = Math.sin(sAngle);
      const sLen = rootLen * (0.45 + hash01(opts.seed, i * 71 + s * 43) * 0.2);
      const sSteps = 6;
      const sPts: THREE.Vector3[] = [];
      const sRad: number[] = [];
      for (let k = 0; k <= sSteps; k++) {
        const f = k / sSteps;
        const x = origin.x + sdx * sLen * f;
        const z = origin.z + sdz * sLen * f;
        const r = Math.max(0.008, pRad * (1 - f * 0.85));
        const gy = groundY(x, z, origin.y);
        const y = k === 0 ? origin.y : gy + r * 0.3 - opts.bury * Math.pow(f, 2.0);
        sPts.push(new THREE.Vector3(x, y, z));
        sRad.push(r);
      }
      t.roots.push({
        pts: sPts,
        rad: sRad,
        level: 2,
        length: polylineLength(sPts),
        root: true,
        bare: true,
        par: rootBr,
        pt: sf,
      });
    }
  }

  return { ...skel, treeData: t, curves: skeletonToCurves(t) };
}

/* ----------------------------------------------------- 4. Branch Points */

export interface BranchPointsOpts {
  mode: 'tips' | 'along' | 'joints' | 'crown';
  minLevel: number;
  maxLevel: number;
  density: number;
  offsetAlong: number;
  scaleMul: number;
  seed: number;
}

export function extractTreeBranchPoints(skel: GeoSkeletonValue, opts: BranchPointsOpts): GeoSet {
  const t = skel.treeData;
  if (!t) return emptyGeoSet();

  const samples: { pos: Vec3; dir: Vec3; rad: number; level: number; fac: number }[] = [];
  const minLv = Math.round(opts.minLevel);
  const maxLv = Math.round(opts.maxLevel);
  const density = Math.max(0.05, opts.density);
  const tmpP = new THREE.Vector3();
  const tmpD = new THREE.Vector3();

  if (opts.mode === 'crown') {
    const cards = t.cards || [];
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      if (density < 1 && hash01(opts.seed, i * 13 + 7) > density) continue;
      const repeats = density > 1 ? Math.max(1, Math.round(density)) : 1;
      for (let r = 0; r < repeats; r++) {
        const j = r === 0 ? 0 : 0.18;
        const px = c.base.x + c.dir.x * (c.h || 0.5) * 0.5 + (hash01(opts.seed, i * 31 + r * 7) - 0.5) * j;
        const py = c.base.y + c.dir.y * (c.h || 0.5) * 0.5 + (hash01(opts.seed, i * 37 + r * 11) - 0.5) * j;
        const pz = c.base.z + c.dir.z * (c.h || 0.5) * 0.5 + (hash01(opts.seed, i * 41 + r * 13) - 0.5) * j;
        samples.push({
          pos: [px, py, pz],
          dir: [c.dir.x, c.dir.y, c.dir.z],
          rad: Math.max(0.03, (c.h || 0.5) * 0.35),
          level: c.br?.level ?? maxLv,
          fac: 1,
        });
      }
    }
  } else {
    const branches = t.branches || [];
    for (let bi = 0; bi < branches.length; bi++) {
      const b = branches[bi];
      if (b.root || !b.pts || b.pts.length < 2) continue;
      const lv = b.level ?? 0;
      if (lv < minLv || lv > maxLv) continue;

      if (opts.mode === 'tips') {
        if (b.stub) continue;
        if (density < 1 && hash01(opts.seed, bi * 29 + 3) > density) continue;
        const f = clamp(opts.offsetAlong, 0, 1);
        sampleBranchPts(b.pts, f, tmpP);
        sampleBranchDir(b.pts, f, tmpD);
        samples.push({
          pos: [tmpP.x, tmpP.y, tmpP.z],
          dir: [tmpD.x, tmpD.y, tmpD.z],
          rad: sampleBranchRad(b.rad || [], f),
          level: lv,
          fac: f,
        });
      } else if (opts.mode === 'joints') {
        if (!b.par) continue;
        if (density < 1 && hash01(opts.seed, bi * 31 + 5) > density) continue;
        sampleBranchPts(b.pts, 0, tmpP);
        sampleBranchDir(b.pts, 0, tmpD);
        samples.push({
          pos: [tmpP.x, tmpP.y, tmpP.z],
          dir: [tmpD.x, tmpD.y, tmpD.z],
          rad: sampleBranchRad(b.rad || [], 0),
          level: lv,
          fac: 0,
        });
      } else {
        // 'along'
        const total = Math.max(0.05, b.length || polylineLength(b.pts));
        const step = Math.max(0.08, 0.5 / density);
        const count = Math.max(1, Math.floor(total / step));
        for (let k = 0; k <= count; k++) {
          const f = count === 0 ? 1 : k / count;
          sampleBranchPts(b.pts, f, tmpP);
          sampleBranchDir(b.pts, f, tmpD);
          samples.push({
            pos: [tmpP.x, tmpP.y, tmpP.z],
            dir: [tmpD.x, tmpD.y, tmpD.z],
            rad: sampleBranchRad(b.rad || [], f),
            level: lv,
            fac: f,
          });
        }
      }
    }
  }

  const n = samples.length;
  if (n === 0) return emptyGeoSet();

  const positions = new Float32Array(n * 3);
  const normals = new Float32Array(n * 3);
  const rotations = new Float32Array(n * 3);
  const scales = new Float32Array(n * 3);
  const radii = new Float32Array(n);
  const ids = new Int32Array(n);
  const branchLevel = new Float32Array(n);
  const branchRadius = new Float32Array(n);
  const splineFactor = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const s = samples[i];
    positions[i * 3] = s.pos[0];
    positions[i * 3 + 1] = s.pos[1];
    positions[i * 3 + 2] = s.pos[2];
    normals[i * 3] = s.dir[0];
    normals[i * 3 + 1] = s.dir[1];
    normals[i * 3 + 2] = s.dir[2];
    const [rx, ry, rz] = eulerFromDir(s.dir[0], s.dir[1], s.dir[2]);
    rotations[i * 3] = rx;
    rotations[i * 3 + 1] = ry;
    rotations[i * 3 + 2] = rz;
    const sc = Math.max(0.05, s.rad * 4 * opts.scaleMul);
    scales[i * 3] = sc;
    scales[i * 3 + 1] = sc;
    scales[i * 3 + 2] = sc;
    radii[i] = s.rad;
    ids[i] = i;
    branchLevel[i] = s.level;
    branchRadius[i] = s.rad;
    splineFactor[i] = s.fac;
  }

  const points: GeoPoints = {
    positions,
    normals,
    rotations,
    scales,
    radii,
    ids,
    attributes: {
      branch_level: branchLevel,
      branch_radius: branchRadius,
      spline_factor: splineFactor,
    },
  };
  return { ...emptyGeoSet(), points };
}

/* ----------------------------------------------------- 5. Join Skeletons */

export interface GraftTreeOpts {
  offset: Vec3;
  scale: number;
  rotY: number;
  asBranches: boolean;
}

function transformTreeData(t: any, opts: GraftTreeOpts): void {
  const s = Math.max(0.05, opts.scale);
  const ang = opts.rotY * DEG;
  const sinA = Math.sin(ang);
  const cosA = Math.cos(ang);
  const [ox, oy, oz] = opts.offset;

  const xformPos = (v: THREE.Vector3) => {
    v.multiplyScalar(s);
    rotateYPoint(v, sinA, cosA);
    v.x += ox;
    v.y += oy;
    v.z += oz;
  };
  const xformDir = (v: THREE.Vector3) => {
    rotateYPoint(v, sinA, cosA);
    if (v.lengthSq() > 1e-10) v.normalize();
  };

  for (const b of [...(t.branches || []), ...(t.roots || [])]) {
    for (const p of b.pts || []) xformPos(p);
    for (let i = 0; i < (b.rad || []).length; i++) b.rad[i] *= s;
    if (Array.isArray(b.cpts)) for (const p of b.cpts) xformPos(p);
    if (Array.isArray(b.crad)) for (let i = 0; i < b.crad.length; i++) b.crad[i] *= s;
    b.length = (b.length || 0) * s;
    if (opts.asBranches && !b.root) b.level = Math.min(3, (b.level ?? 0) + 1);
  }
  for (const c of t.cards || []) {
    xformPos(c.base);
    xformDir(c.dir);
    if (c.side) xformDir(c.side);
    if (c.h !== undefined) c.h *= s;
  }
  recomputeTreeBounds(t);
}

export function graftTreeSkeletons(
  skelA: GeoSkeletonValue | null,
  skelB: GeoSkeletonValue | null,
  opts: GraftTreeOpts
): GeoSkeletonValue | null {
  if (!skelA && !skelB) return null;
  if (!skelB) return skelA;
  if (!skelA) {
    if (!skelB.treeData) return skelB;
    const tOnly = cloneTreeData(skelB.treeData);
    transformTreeData(tOnly, opts);
    return { ...skelB, treeData: tOnly, curves: skeletonToCurves(tOnly) };
  }
  if (!skelA.treeData || !skelB.treeData) return skelA;
  const tA = cloneTreeData(skelA.treeData);
  const tB = cloneTreeData(skelB.treeData);
  transformTreeData(tB, opts);
  tA.branches.push(...tB.branches);
  tA.cards.push(...tB.cards);
  tA.roots.push(...(tB.roots || []));
  recomputeTreeBounds(tA);
  return { ...skelA, treeData: tA, curves: skeletonToCurves(tA) };
}
