import * as THREE from 'three';
import { fbm3D, voronoi3D } from './fields';
import {
  computeMeshNormals,
  defaultMaterial,
  joinGeoSets,
  makeIcosphereMesh,
  realizeInstances,
} from './meshOps';
import { buildTriGrid, findClosestTriangle, raycastTriGrid } from './spatial';
import {
  emptyGeoSet,
  type GeoMaterialSpec,
  type GeoMesh,
  type GeoPoints,
  type GeoSet,
  type GeoSkeletonValue,
  type Vec3,
} from './types';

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

/* =========================================================================
   Modular Grass & Shrubs
   ========================================================================= */

function parseColorRGB(hex: string | undefined, fallback: string): [number, number, number] {
  const c = new THREE.Color(hex && hex.trim() ? hex : fallback);
  return [c.r, c.g, c.b];
}

function finalizeVertexColorMesh(
  pos: number[],
  uvs: number[],
  cols: number[],
  idx: number[],
  mat: GeoMaterialSpec,
  wind?: number[],
  partName?: string
): GeoMesh {
  const mesh: GeoMesh = {
    positions: new Float32Array(pos),
    uvs: new Float32Array(uvs),
    colors: new Float32Array(cols),
    indices: new Uint32Array(idx),
    material: mat,
    flatShading: mat.flatShading ?? true,
    attributes: wind ? { wind_weight: new Float32Array(wind) } : {},
    partName,
  };
  mesh.normals = computeMeshNormals(mesh);
  return mesh;
}

function appendTaperedTube(
  pos: number[],
  uvs: number[],
  cols: number[],
  idx: number[],
  pts: THREE.Vector3[],
  rads: number[],
  sides: number,
  colA: [number, number, number],
  colB: [number, number, number],
  wind?: number[]
): void {
  if (pts.length < 2) return;
  const baseV = pos.length / 3;
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const binorm = new THREE.Vector3();
  const ref = new THREE.Vector3();
  for (let i = 0; i < pts.length; i++) {
    const t = i / (pts.length - 1);
    const p = pts[i];
    const r = rads[i] ?? 0.02;
    if (i === 0) tangent.subVectors(pts[1], pts[0]);
    else if (i === pts.length - 1) tangent.subVectors(pts[i], pts[i - 1]);
    else tangent.subVectors(pts[i + 1], pts[i - 1]);
    if (tangent.lengthSq() < 1e-10) tangent.set(0, 1, 0);
    else tangent.normalize();
    ref.set(Math.abs(tangent.y) < 0.9 ? 0 : 1, Math.abs(tangent.y) < 0.9 ? 1 : 0, 0);
    side.crossVectors(tangent, ref).normalize();
    binorm.crossVectors(tangent, side).normalize();
    const cr = colA[0] + (colB[0] - colA[0]) * t;
    const cg = colA[1] + (colB[1] - colA[1]) * t;
    const cb = colA[2] + (colB[2] - colA[2]) * t;
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      pos.push(
        p.x + (side.x * ca + binorm.x * sa) * r,
        p.y + (side.y * ca + binorm.y * sa) * r,
        p.z + (side.z * ca + binorm.z * sa) * r
      );
      uvs.push(s / sides, t);
      cols.push(cr, cg, cb);
      if (wind) wind.push(Math.pow(t, 1.5) * 0.5);
    }
  }
  for (let i = 0; i < pts.length - 1; i++) {
    for (let s = 0; s < sides; s++) {
      const sNext = (s + 1) % sides;
      const a = baseV + i * sides + s;
      const b = baseV + i * sides + sNext;
      const c = baseV + (i + 1) * sides + s;
      const d = baseV + (i + 1) * sides + sNext;
      idx.push(a, c, b, b, c, d);
    }
  }
}

function appendTaperedRibbon(
  pos: number[],
  uvs: number[],
  cols: number[],
  idx: number[],
  wind: number[],
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  sideHint: THREE.Vector3,
  height: number,
  width: number,
  segments: number,
  bendDeg: number,
  twistDeg: number,
  taper: number,
  fold: number,
  colBase: [number, number, number],
  colTip: [number, number, number],
  sCurve = false
): { tipPos: THREE.Vector3; tipDir: THREE.Vector3 } {
  const segs = Math.max(1, Math.round(segments));
  const useMid = Math.abs(fold) > 0.01;
  const colsPerRow = useMid ? 3 : 2;
  const baseV = pos.length / 3;

  const up = dir.clone().normalize();
  const side0 = sideHint.clone().addScaledVector(up, -sideHint.dot(up));
  if (side0.lengthSq() < 1e-8) side0.set(1, 0, 0).addScaledVector(up, -up.x);
  side0.normalize();
  const fwd0 = new THREE.Vector3().crossVectors(side0, up).normalize();

  const cur = origin.clone();
  const stepLen = height / segs;
  const lastDir = up.clone();

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const bendAng = bendDeg * DEG * (sCurve ? Math.sin(t * Math.PI * 1.15) * 0.65 + t * 0.35 : Math.pow(t, 1.35));
    const cb = Math.cos(bendAng);
    const sb = Math.sin(bendAng);
    const rowDir = up.clone().multiplyScalar(cb).addScaledVector(fwd0, sb).normalize();
    const rowFwd = fwd0.clone().multiplyScalar(cb).addScaledVector(up, -sb).normalize();

    if (i > 0) cur.addScaledVector(lastDir.clone().lerp(rowDir, 0.5).normalize(), stepLen);
    lastDir.copy(rowDir);

    const tw = twistDeg * DEG * t;
    const ct = Math.cos(tw);
    const st = Math.sin(tw);
    const rSide = side0.clone().multiplyScalar(ct).addScaledVector(rowFwd, st).normalize();
    const rFwd = rowFwd.clone().multiplyScalar(ct).addScaledVector(side0, -st).normalize();

    const w = Math.max(i === segs && taper >= 0.9 ? 0.001 : 0.003, width * (1 - taper * Math.pow(t, 1.35)));
    const cr = colBase[0] + (colTip[0] - colBase[0]) * t;
    const cg = colBase[1] + (colTip[1] - colBase[1]) * t;
    const cbCol = colBase[2] + (colTip[2] - colBase[2]) * t;
    const ww = Math.pow(t, 1.6);

    const us = useMid ? [-0.5, 0, 0.5] : [-0.5, 0.5];
    for (let k = 0; k < us.length; k++) {
      const u = us[k];
      const fOff = useMid && k !== 1 ? -fold * w * 0.38 : 0;
      pos.push(
        cur.x + rSide.x * (u * w) + rFwd.x * fOff,
        cur.y + rSide.y * (u * w) + rFwd.y * fOff,
        cur.z + rSide.z * (u * w) + rFwd.z * fOff
      );
      uvs.push(u + 0.5, t);
      cols.push(cr, cg, cbCol);
      wind.push(ww);
    }
  }

  for (let i = 0; i < segs; i++) {
    for (let k = 0; k < colsPerRow - 1; k++) {
      const a = baseV + i * colsPerRow + k;
      const b = a + 1;
      const c = a + colsPerRow;
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }

  return { tipPos: cur.clone(), tipDir: lastDir.clone() };
}

function appendLowPolySphere(
  pos: number[],
  uvs: number[],
  cols: number[],
  idx: number[],
  center: THREE.Vector3,
  radius: number,
  col: [number, number, number],
  sx = 1,
  sy = 1,
  sz = 1,
  subdiv = 0
): void {
  const sph = makeIcosphereMesh(radius, subdiv).meshes[0];
  if (!sph) return;
  const baseV = pos.length / 3;
  const vc = sph.positions.length / 3;
  for (let i = 0; i < vc; i++) {
    pos.push(
      center.x + sph.positions[i * 3] * sx,
      center.y + sph.positions[i * 3 + 1] * sy,
      center.z + sph.positions[i * 3 + 2] * sz
    );
    uvs.push(sph.uvs ? sph.uvs[i * 2] : 0, sph.uvs ? sph.uvs[i * 2 + 1] : 0);
    cols.push(col[0], col[1], col[2]);
  }
  for (let i = 0; i < sph.indices.length; i++) idx.push(baseV + sph.indices[i]);
}

function appendDiamondPetal(
  pos: number[],
  uvs: number[],
  cols: number[],
  idx: number[],
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  side: THREE.Vector3,
  length: number,
  width: number,
  col: [number, number, number]
): void {
  const baseV = pos.length / 3;
  const tip = origin.clone().addScaledVector(dir, length);
  const mid = origin.clone().addScaledVector(dir, length * 0.48);
  const L = mid.clone().addScaledVector(side, -width * 0.5);
  const R = mid.clone().addScaledVector(side, width * 0.5);
  for (const [v, u, vv] of [
    [origin, 0.5, 0],
    [L, 0, 0.5],
    [R, 1, 0.5],
    [tip, 0.5, 1],
  ] as [THREE.Vector3, number, number][]) {
    pos.push(v.x, v.y, v.z);
    uvs.push(u, vv);
    cols.push(col[0], col[1], col[2]);
  }
  idx.push(baseV, baseV + 2, baseV + 1, baseV + 1, baseV + 2, baseV + 3);
}

/* ----------------------------------------------------- 6. Grass Blade */

export interface GrassBladeOpts {
  kind: 'blade' | 'reed' | 'fern' | 'wheat';
  height: number;
  width: number;
  bend: number;
  twist: number;
  segments: number;
  taper: number;
  fold: number;
  leaflets: number;
  colorBase: string;
  colorTip: string;
  material?: GeoMaterialSpec;
}

export function makeGrassBlade(opts: GrassBladeOpts): { geometry: GeoSet; tip: GeoSet } {
  const height = Math.max(0.05, opts.height);
  const width = Math.max(0.005, opts.width);
  const segments = Math.max(1, Math.min(16, Math.round(opts.segments)));
  const taper = clamp(opts.taper, 0, 1);
  const fold = clamp(opts.fold, 0, 1);
  const colBase = parseColorRGB(opts.colorBase, '#2e5c24');
  const colTip = parseColorRGB(opts.colorTip, '#83b844');

  const pos: number[] = [];
  const uvs: number[] = [];
  const cols: number[] = [];
  const idx: number[] = [];
  const wind: number[] = [];

  const mainW = opts.kind === 'wheat' ? width * 0.45 : opts.kind === 'fern' ? width * 0.35 : width;
  const { tipPos, tipDir } = appendTaperedRibbon(
    pos,
    uvs,
    cols,
    idx,
    wind,
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(1, 0, 0),
    height,
    mainW,
    segments,
    opts.bend,
    opts.twist,
    taper,
    opts.kind === 'reed' ? Math.max(0.45, fold) : fold,
    colBase,
    colTip,
    opts.kind === 'reed'
  );

  if (opts.kind === 'wheat') {
    for (const [frac, sideSign, lenMul] of [
      [0.24, 1, 0.42],
      [0.48, -1, 0.34],
    ] as [number, number, number][]) {
      const ang = opts.bend * DEG * Math.pow(frac, 1.35);
      const o = new THREE.Vector3(0, height * frac * Math.cos(ang * 0.5), height * frac * Math.sin(ang * 0.5));
      const leafDir = new THREE.Vector3(sideSign * 0.45, 0.85, 0.25).normalize();
      appendTaperedRibbon(
        pos,
        uvs,
        cols,
        idx,
        wind,
        o,
        leafDir,
        new THREE.Vector3(0, 0, 1),
        height * lenMul,
        width * 0.85,
        Math.max(2, Math.round(segments * 0.5)),
        32 + opts.bend * 0.4,
        10 * sideSign,
        0.95,
        0.35,
        colBase,
        colTip
      );
    }
  } else if (opts.kind === 'fern') {
    const pairs = Math.max(2, Math.min(18, Math.round(opts.leaflets)));
    for (let i = 0; i < pairs; i++) {
      const f = 0.14 + (i / Math.max(1, pairs - 1)) * 0.8;
      const bendA = opts.bend * DEG * Math.pow(f, 1.35);
      // Attach to the actual curved midrib, including its discrete segment bends.
      const stride = fold > 0.01 ? 3 : 2;
      const centre = (row: number) => {
        const first = row * stride * 3;
        if (stride === 3) return new THREE.Vector3().fromArray(pos, first + 3);
        return new THREE.Vector3().fromArray(pos, first).lerp(new THREE.Vector3().fromArray(pos, first + 3), 0.5);
      };
      const j = Math.floor(f * segments);
      const spineP = centre(j).lerp(centre(j + 1), f * segments - j);
      const env = Math.sin(Math.pow(clamp((f - 0.08) / 0.9, 0, 1), 0.72) * Math.PI);
      const leafLen = height * (0.28 + 0.12 * (1 - f)) * Math.max(0.2, env);
      const leafW = Math.max(width * 0.55, width * 1.1 * env);
      for (const sgn of [-1, 1]) {
        const lDir = new THREE.Vector3(sgn * 0.88, 0.34, Math.sin(bendA) * 0.35).normalize();
        const lSide = new THREE.Vector3(0, -0.35, 1).normalize();
        const tCol: [number, number, number] = [
          colBase[0] + (colTip[0] - colBase[0]) * f,
          colBase[1] + (colTip[1] - colBase[1]) * f,
          colBase[2] + (colTip[2] - colBase[2]) * f,
        ];
        appendTaperedRibbon(
          pos,
          uvs,
          cols,
          idx,
          wind,
          spineP,
          lDir,
          lSide,
          leafLen,
          leafW,
          2,
          18,
          6 * sgn,
          0.95,
          0.2,
          tCol,
          colTip
        );
      }
    }
  }

  const mat =
    opts.material ||
    defaultMaterial('GrassBlade', '#ffffff', {
      vertexColors: true,
      doubleSide: true,
      roughness: 0.72,
      flatShading: true,
    });
  const mesh = finalizeVertexColorMesh(pos, uvs, cols, idx, mat, wind, 'GrassBlade');
  const [rx, ry, rz] = eulerFromDir(tipDir.x, tipDir.y, tipDir.z);
  const tip: GeoSet = {
    ...emptyGeoSet(),
    points: {
      positions: new Float32Array([tipPos.x, tipPos.y, tipPos.z]),
      normals: new Float32Array([tipDir.x, tipDir.y, tipDir.z]),
      rotations: new Float32Array([rx, ry, rz]),
      scales: new Float32Array([1, 1, 1]),
      radii: new Float32Array([width]),
      ids: new Int32Array([0]),
      attributes: {},
    },
  };
  return { geometry: { ...emptyGeoSet(), meshes: [mesh] }, tip };
}

/* ----------------------------------------------------- 7. Flower / Seed Head */

export interface FlowerHeadOpts {
  kind: 'daisy' | 'bell' | 'clover' | 'wheat' | 'cattail';
  size: number;
  petals: number;
  petalColor: string;
  centerColor: string;
  droop: number;
  seed: number;
  material?: GeoMaterialSpec;
}

export function makeFlowerHead(opts: FlowerHeadOpts): GeoSet {
  const size = Math.max(0.02, opts.size);
  const petals = Math.max(3, Math.min(20, Math.round(opts.petals)));
  const pCol = parseColorRGB(opts.petalColor, '#f4efe1');
  const cCol = parseColorRGB(opts.centerColor, '#e0a928');
  const pos: number[] = [];
  const uvs: number[] = [];
  const cols: number[] = [];
  const idx: number[] = [];

  if (opts.kind === 'daisy') {
    appendLowPolySphere(pos, uvs, cols, idx, new THREE.Vector3(0, size * 0.08, 0), size * 0.28, cCol, 1, 0.52, 1, 1);
    const tilt = opts.droop * DEG;
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * Math.PI * 2 + (hash01(opts.seed, i * 11) - 0.5) * 0.08;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const origin = new THREE.Vector3(ca * size * 0.19, size * 0.08, sa * size * 0.19);
      const dir = new THREE.Vector3(ca * Math.cos(tilt), -Math.sin(tilt), sa * Math.cos(tilt)).normalize();
      const side = new THREE.Vector3(-sa, 0, ca);
      appendDiamondPetal(pos, uvs, cols, idx, origin, dir, side, size * 0.78, size * 0.34, pCol);
    }
  } else if (opts.kind === 'bell') {
    const tilt = (45 + opts.droop * 0.5) * DEG;
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const origin = new THREE.Vector3(ca * size * 0.08, size * 0.12, sa * size * 0.08);
      const dir = new THREE.Vector3(ca * Math.sin(tilt), -Math.cos(tilt), sa * Math.sin(tilt)).normalize();
      const side = new THREE.Vector3(-sa, 0, ca);
      appendDiamondPetal(pos, uvs, cols, idx, origin, dir, side, size * 0.92, size * 0.56, pCol);
    }
    appendLowPolySphere(pos, uvs, cols, idx, new THREE.Vector3(0, -size * 0.22, 0), size * 0.16, cCol, 0.7, 1.3, 0.7, 0);
  } else if (opts.kind === 'clover') {
    appendLowPolySphere(pos, uvs, cols, idx, new THREE.Vector3(0, size * 0.02, 0), size * 0.24, cCol, 1.1, 0.6, 1.1, 0);
    for (let i = 0; i < petals; i++) {
      const f = (i + 0.5) / petals;
      const ang = i * 2.3999632 + hash01(opts.seed, i * 17) * 0.3;
      const r = size * 0.44 * Math.sqrt(1 - Math.pow(f * 2 - 1, 2));
      const y = size * (0.1 + f * 0.58);
      appendLowPolySphere(
        pos,
        uvs,
        cols,
        idx,
        new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r),
        size * 0.22,
        pCol,
        1,
        1,
        1,
        0
      );
    }
  } else if (opts.kind === 'wheat') {
    const rows = Math.max(4, Math.min(12, petals));
    for (let i = 0; i < rows; i++) {
      const f = i / (rows - 1);
      const y = size * f * 2.1;
      const sc = 1 - Math.abs(f - 0.42) * 0.75;
      for (const sgn of [-1, 1]) {
        const a = (i % 2) * Math.PI * 0.5 + (sgn > 0 ? 0 : Math.PI);
        const cx = Math.cos(a) * size * 0.18 * sc;
        const cz = Math.sin(a) * size * 0.18 * sc;
        appendLowPolySphere(pos, uvs, cols, idx, new THREE.Vector3(cx, y, cz), size * 0.2 * sc, pCol, 0.8, 1.55, 0.8, 0);
        const o = new THREE.Vector3(cx, y + size * 0.18 * sc, cz);
        const dir = new THREE.Vector3(Math.cos(a) * 0.22, 0.97, Math.sin(a) * 0.22).normalize();
        const side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
        appendDiamondPetal(pos, uvs, cols, idx, o, dir, side, size * 0.65, size * 0.05, cCol);
      }
    }
  } else {
    // cattail
    const spikePts = [new THREE.Vector3(0, -size * 0.7, 0), new THREE.Vector3(0, size * 0.9, 0)];
    appendTaperedTube(pos, uvs, cols, idx, spikePts, [size * 0.34, size * 0.31], 7, cCol, cCol);
    const spearPts = [new THREE.Vector3(0, size * 0.85, 0), new THREE.Vector3(0, size * 2.0, 0)];
    appendTaperedTube(pos, uvs, cols, idx, spearPts, [size * 0.08, size * 0.015], 5, pCol, pCol);
  }

  const mat =
    opts.material ||
    defaultMaterial('FlowerHead', '#ffffff', {
      vertexColors: true,
      doubleSide: true,
      roughness: 0.62,
      flatShading: true,
    });
  return { ...emptyGeoSet(), meshes: [finalizeVertexColorMesh(pos, uvs, cols, idx, mat, undefined, 'FlowerHead')] };
}

/* ----------------------------------------------------- 8. Tuft / Clump */

export interface GrassClumpOpts {
  count: number;
  radius: number;
  splay: number;
  heightVar: number;
  accentRatio: number;
  edgeFalloff: number;
  colorJitter: number;
  realize: boolean;
  seed: number;
}

function appendTransformedMeshes(
  geo: GeoSet,
  mat4: THREE.Matrix4,
  normalMat: THREE.Matrix3,
  tintMul: [number, number, number],
  buckets: Map<string, { mat: GeoMaterialSpec; pos: number[]; uvs: number[]; cols: number[]; idx: number[]; wind: number[]; hasWind: boolean; hasCol: boolean; flat: boolean }>
): void {
  const flatGeo = geo.instances.length > 0 ? realizeInstances(geo) : geo;
  const v = new THREE.Vector3();
  for (const m of flatGeo.meshes) {
    const key = `${m.material.id}|${m.flatShading ? 1 : 0}|${m.colors ? 1 : 0}|${m.attributes.wind_weight ? 1 : 0}`;
    let b = buckets.get(key);
    if (!b) {
      b = {
        mat: m.material,
        pos: [],
        uvs: [],
        cols: [],
        idx: [],
        wind: [],
        hasWind: Boolean(m.attributes.wind_weight),
        hasCol: Boolean(m.colors),
        flat: Boolean(m.flatShading ?? m.material.flatShading),
      };
      buckets.set(key, b);
    }
    const baseV = b.pos.length / 3;
    const vc = m.positions.length / 3;
    const ww = m.attributes.wind_weight;
    for (let i = 0; i < vc; i++) {
      v.set(m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]).applyMatrix4(mat4);
      b.pos.push(v.x, v.y, v.z);
      b.uvs.push(m.uvs ? m.uvs[i * 2] : 0, m.uvs ? m.uvs[i * 2 + 1] : 0);
      if (b.hasCol && m.colors) {
        b.cols.push(
          clamp(m.colors[i * 3] * tintMul[0], 0, 1.5),
          clamp(m.colors[i * 3 + 1] * tintMul[1], 0, 1.5),
          clamp(m.colors[i * 3 + 2] * tintMul[2], 0, 1.5)
        );
      }
      if (b.hasWind && ww) b.wind.push(ww[i]);
    }
    for (let i = 0; i < m.indices.length; i++) b.idx.push(baseV + m.indices[i]);
  }
  void normalMat;
}

export function buildGrassClump(
  bladeGeo: GeoSet | null,
  accentGeo: GeoSet | null,
  surfaceGeo: GeoSet | null,
  opts: GrassClumpOpts
): { geometry: GeoSet; points: GeoSet } {
  const hasBlade = bladeGeo && (bladeGeo.meshes.length > 0 || bladeGeo.instances.length > 0);
  const primary = hasBlade
    ? bladeGeo!
    : makeGrassBlade({
        kind: 'blade',
        height: 0.5,
        width: 0.055,
        bend: 28,
        twist: 10,
        segments: 4,
        taper: 0.92,
        fold: 0.35,
        leaflets: 6,
        colorBase: '#2d5c24',
        colorTip: '#89bd47',
      }).geometry;
  const hasAccent = Boolean(accentGeo && (accentGeo.meshes.length > 0 || accentGeo.instances.length > 0));
  const count = Math.max(1, Math.min(200, Math.round(opts.count)));
  const radius = Math.max(0.01, opts.radius);
  const grid = surfaceGeo && surfaceGeo.meshes.length > 0 ? buildTriGrid(surfaceGeo) : null;

  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const rotations = new Float32Array(count * 3);
  const scales = new Float32Array(count * 3);
  const radii = new Float32Array(count);
  const ids = new Int32Array(count);

  const instances: GeoSet['instances'] = [];
  const buckets = new Map<
    string,
    { mat: GeoMaterialSpec; pos: number[]; uvs: number[]; cols: number[]; idx: number[]; wind: number[]; hasWind: boolean; hasCol: boolean; flat: boolean }
  >();
  const mat4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const tVec = new THREE.Vector3();
  const sVec = new THREE.Vector3();
  const nMat = new THREE.Matrix3();

  for (let i = 0; i < count; i++) {
    const rFrac = Math.sqrt((i + 0.5) / count);
    const ang = i * 2.3999632 + (hash01(opts.seed, i * 13) - 0.5) * 0.6;
    const x = Math.cos(ang) * radius * rFrac;
    const z = Math.sin(ang) * radius * rFrac;
    let y = 0;
    let ny = 1;
    let nx = 0;
    let nz = 0;
    if (grid) {
      const hit = raycastTriGrid(grid, x, 6, z, 0, -1, 0, 14);
      if (hit.hit) {
        y = hit.pos[1];
        nx = hit.normal[0];
        ny = hit.normal[1];
        nz = hit.normal[2];
      } else {
        const near = findClosestTriangle(grid, x, 0, z);
        if (near.triIdx >= 0) {
          y = near.pos[1];
          nx = near.normal[0];
          ny = near.normal[1];
          nz = near.normal[2];
        }
      }
    }
    const pitch = opts.splay * (0.35 + 0.65 * rFrac) * DEG;
    const yaw = -ang + Math.PI * 0.5 + (hash01(opts.seed, i * 19) - 0.5) * 0.55;
    const sc = Math.max(
      0.15,
      (1 - clamp(opts.edgeFalloff, 0, 0.85) * rFrac * rFrac) * (1 + (hash01(opts.seed, i * 29) * 2 - 1) * clamp(opts.heightVar, 0, 0.8))
    );

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    normals[i * 3] = nx;
    normals[i * 3 + 1] = ny;
    normals[i * 3 + 2] = nz;
    rotations[i * 3] = pitch;
    rotations[i * 3 + 1] = yaw;
    rotations[i * 3 + 2] = 0;
    scales[i * 3] = sc;
    scales[i * 3 + 1] = sc;
    scales[i * 3 + 2] = sc;
    radii[i] = 0.08;
    ids[i] = i;

    const chosen = hasAccent && hash01(opts.seed, i * 43 + 7) < clamp(opts.accentRatio, 0, 1) ? accentGeo! : primary;
    if (opts.realize) {
      euler.set(pitch, yaw, 0, 'YXZ');
      quat.setFromEuler(euler);
      tVec.set(x, y, z);
      sVec.set(sc, sc, sc);
      mat4.compose(tVec, quat, sVec);
      const cj = (hash01(opts.seed, i * 59 + 3) * 2 - 1) * clamp(opts.colorJitter, 0, 0.5);
      const tint: [number, number, number] = [1 + cj * 0.85, 1 + cj, 1 + cj * 0.5];
      appendTransformedMeshes(chosen, mat4, nMat, tint, buckets);
    } else {
      instances.push({
        geo: chosen,
        position: [x, y, z],
        rotation: [pitch, yaw, 0],
        scale: [sc, sc, sc],
        id: i,
      });
    }
  }

  const geometry: GeoSet = opts.realize
    ? {
        ...emptyGeoSet(),
        meshes: [...buckets.values()].map((b) => {
          const mesh: GeoMesh = {
            positions: new Float32Array(b.pos),
            uvs: new Float32Array(b.uvs),
            colors: b.hasCol ? new Float32Array(b.cols) : undefined,
            indices: new Uint32Array(b.idx),
            material: b.mat,
            flatShading: b.flat,
            attributes: b.hasWind ? { wind_weight: new Float32Array(b.wind) } : {},
          };
          mesh.normals = computeMeshNormals(mesh);
          return mesh;
        }),
      }
    : { ...emptyGeoSet(), instances };

  const points: GeoSet = {
    ...emptyGeoSet(),
    points: { positions, normals, rotations, scales, radii, ids, attributes: {} },
  };
  return { geometry, points };
}

/* ----------------------------------------------------- 9. Wind & Trample */

export interface FoliageWindOpts {
  strength: number;
  windAngle: number;
  turbulence: number;
  trampleRadius: number;
  gustScale: number;
  phase: number;
  heightPivot: number;
}

export function deformFoliageWind(
  geo: GeoSet,
  collider: GeoSet | null,
  opts: FoliageWindOpts
): GeoSet {
  const src = geo.instances.length > 0 ? realizeInstances(geo) : geo;
  if (src.meshes.length === 0) return src;
  const wx = Math.cos(opts.windAngle * DEG);
  const wz = Math.sin(opts.windAngle * DEG);
  const gust = Math.max(0.05, opts.gustScale);
  const colGrid = collider && collider.meshes.length > 0 && opts.trampleRadius > 0.01 ? buildTriGrid(collider) : null;

  const meshes: GeoMesh[] = src.meshes.map((m) => {
    const pos = new Float32Array(m.positions);
    const vc = pos.length / 3;
    for (let i = 0; i < vc; i++) {
      let x = pos[i * 3];
      let y = pos[i * 3 + 1];
      let z = pos[i * 3 + 2];
      const h = Math.max(0, y - opts.heightPivot);
      if (h > 1e-4) {
        const w = (h * h) / (1 + h * 0.5);
        const wave =
          0.7 +
          0.3 * Math.sin((x * wx + z * wz) * gust + opts.phase) +
          opts.turbulence * (fbm3D(x * gust, y * gust, z * gust, { octaves: 2, seed: 17 }) - 0.5) * 2;
        const push = opts.strength * w * wave;
        x += wx * push;
        z += wz * push;
        y -= Math.abs(push) * 0.22;
        if (y < opts.heightPivot + 0.01 && h > 0.02) y = opts.heightPivot + 0.01;
        if (colGrid) {
          const near = findClosestTriangle(colGrid, x, y, z);
          if (near.triIdx >= 0 && near.dist < opts.trampleRadius) {
            const f = Math.pow(1 - near.dist / opts.trampleRadius, 1.5);
            let dx = x - near.pos[0];
            let dz = z - near.pos[2];
            const dl = Math.hypot(dx, dz);
            if (dl > 1e-4) {
              dx /= dl;
              dz /= dl;
            } else {
              dx = wx;
              dz = wz;
            }
            const amt = opts.trampleRadius * f * 0.55;
            x += dx * amt;
            z += dz * amt;
            y = opts.heightPivot + 0.03 + (y - (opts.heightPivot + 0.03)) * (1 - f * 0.85);
          }
        }
      }
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
    }
    const out: GeoMesh = {
      ...m,
      positions: pos,
      uvs: m.uvs ? new Float32Array(m.uvs) : undefined,
      colors: m.colors ? new Float32Array(m.colors) : undefined,
      indices: new Uint32Array(m.indices),
      attributes: Object.fromEntries(Object.entries(m.attributes).map(([k, v]) => [k, new Float32Array(v)])),
    };
    out.normals = computeMeshNormals(out);
    return out;
  });

  return { ...src, meshes, instances: [] };
}

/* ----------------------------------------------------- 10. Shrub Stems & Shell */

export interface ShrubFrameOpts {
  size: number;
  heightRatio: number;
  stems: number;
  clusters: number;
  shape: 'rounded' | 'sprawling' | 'upright' | 'hedge';
  shellBias: number;
  blobSize: number;
  lump: number;
  leafColor: string;
  leafColor2: string;
  woodColor: string;
  seed: number;
  woodMat?: GeoMaterialSpec;
  leafMat?: GeoMaterialSpec;
}

export function makeShrubFrame(opts: ShrubFrameOpts): {
  geometry: GeoSet;
  stems: GeoSet;
  foliage: GeoSet;
  shellPoints: GeoSet;
} {
  const size = Math.max(0.15, opts.size);
  const rx = size * (opts.shape === 'sprawling' ? 1.35 : opts.shape === 'upright' ? 0.68 : opts.shape === 'hedge' ? 1.15 : 1.0);
  const rz = size * (opts.shape === 'sprawling' ? 1.25 : opts.shape === 'upright' ? 0.68 : opts.shape === 'hedge' ? 0.68 : 0.95);
  const ry = size * clamp(opts.heightRatio, 0.3, 2.2) * (opts.shape === 'sprawling' ? 0.62 : opts.shape === 'upright' ? 1.45 : 0.95);
  const cy = ry * 0.62;

  const wColA = parseColorRGB(opts.woodColor, '#4e3824');
  const wColB = [clamp(wColA[0] * 1.25, 0, 1), clamp(wColA[1] * 1.22, 0, 1), clamp(wColA[2] * 1.15, 0, 1)] as [number, number, number];
  const lColA = parseColorRGB(opts.leafColor, '#2f6128');
  const lColB = parseColorRGB(opts.leafColor2, '#6fa33c');

  // Woody inner stems
  const stemCount = Math.max(0, Math.min(20, Math.round(opts.stems)));
  const sPos: number[] = [];
  const sUvs: number[] = [];
  const sCols: number[] = [];
  const sIdx: number[] = [];
  const sWind: number[] = [];
  for (let i = 0; i < stemCount; i++) {
    const a = (i / Math.max(1, stemCount)) * Math.PI * 2 + (hash01(opts.seed, i * 17) - 0.5) * 0.6;
    const reach = 0.48 + hash01(opts.seed, i * 29) * 0.35;
    const tx = Math.cos(a) * rx * reach;
    const tz = Math.sin(a) * rz * reach;
    const ty = cy + ry * (0.1 + hash01(opts.seed, i * 31) * 0.45);
    const p0 = new THREE.Vector3(Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04);
    const p1 = new THREE.Vector3(tx * 0.42, ty * 0.45, tz * 0.42);
    const p2 = new THREE.Vector3(tx, ty, tz);
    const r0 = size * 0.048;
    appendTaperedTube(sPos, sUvs, sCols, sIdx, [p0, p1, p2], [r0, r0 * 0.68, r0 * 0.28], 5, wColA, wColB, sWind);
    // Single small fork
    const fa = a + (hash01(opts.seed, i * 41) < 0.5 ? -0.6 : 0.6);
    const fp2 = new THREE.Vector3(
      p1.x + Math.cos(fa) * rx * 0.34,
      p1.y + ry * 0.28,
      p1.z + Math.sin(fa) * rz * 0.34
    );
    appendTaperedTube(sPos, sUvs, sCols, sIdx, [p1, fp2], [r0 * 0.55, r0 * 0.2], 4, wColA, wColB, sWind);
  }
  const woodMat =
    opts.woodMat ||
    defaultMaterial('ShrubWood', '#ffffff', {
      vertexColors: true,
      roughness: 0.9,
      flatShading: true,
    });
  const stemsGeo: GeoSet =
    sIdx.length > 0
      ? { ...emptyGeoSet(), meshes: [finalizeVertexColorMesh(sPos, sUvs, sCols, sIdx, woodMat, sWind, 'ShrubStems')] }
      : emptyGeoSet();

  // Shell points + lumpy foliage blobs
  const clusterCount = Math.max(1, Math.min(48, Math.round(opts.clusters)));
  const positions = new Float32Array(clusterCount * 3);
  const normals = new Float32Array(clusterCount * 3);
  const rotations = new Float32Array(clusterCount * 3);
  const scales = new Float32Array(clusterCount * 3);
  const radii = new Float32Array(clusterCount);
  const ids = new Int32Array(clusterCount);
  const shellAttr = new Float32Array(clusterCount);

  const fPos: number[] = [];
  const fUvs: number[] = [];
  const fCols: number[] = [];
  const fIdx: number[] = [];
  const baseBlob = makeIcosphereMesh(1, 1).meshes[0];

  for (let i = 0; i < clusterCount; i++) {
    const phi = Math.acos(1 - 2 * ((i + 0.5) / clusterCount));
    const theta = i * 2.3999632 + (hash01(opts.seed, i * 19 + 3) - 0.5) * 0.45;
    let ux = Math.sin(phi) * Math.cos(theta);
    let uy = Math.cos(phi);
    let uz = Math.sin(phi) * Math.sin(theta);
    if (opts.shape === 'hedge') {
      const m = Math.max(Math.abs(ux), Math.abs(uy), Math.abs(uz), 1e-4);
      ux /= m;
      uy /= m;
      uz /= m;
    }
    const rFill = Math.cbrt(hash01(opts.seed, i * 37 + 1));
    const rShell = clamp(opts.shellBias, 0, 1);
    const rr = rFill + (1 - rFill) * rShell;
    const px = ux * rx * rr * 0.85;
    const py = Math.max(0.08 + size * 0.08, cy + uy * ry * rr * 0.78);
    const pz = uz * rz * rr * 0.85;

    const bRad = Math.max(0.1, size * opts.blobSize * (0.78 + hash01(opts.seed, i * 47) * 0.42));
    const nDir = new THREE.Vector3(ux, Math.max(0.1, uy + 0.25), uz).normalize();
    const [erx, ery, erz] = eulerFromDir(nDir.x, nDir.y, nDir.z);

    const spx = px + nDir.x * bRad * 0.92;
    const spy = Math.max(0.12, py + nDir.y * bRad * 0.78);
    const spz = pz + nDir.z * bRad * 0.92;
    positions[i * 3] = spx;
    positions[i * 3 + 1] = spy;
    positions[i * 3 + 2] = spz;
    normals[i * 3] = nDir.x;
    normals[i * 3 + 1] = nDir.y;
    normals[i * 3 + 2] = nDir.z;
    rotations[i * 3] = erx;
    rotations[i * 3 + 1] = ery;
    rotations[i * 3 + 2] = erz;
    scales[i * 3] = 1;
    scales[i * 3 + 1] = 1;
    scales[i * 3 + 2] = 1;
    radii[i] = bRad;
    ids[i] = i;
    shellAttr[i] = rr;

    if (baseBlob) {
      const baseV = fPos.length / 3;
      const vc = baseBlob.positions.length / 3;
      for (let v = 0; v < vc; v++) {
        const vx = baseBlob.positions[v * 3];
        const vy = baseBlob.positions[v * 3 + 1];
        const vz = baseBlob.positions[v * 3 + 2];
        const lump =
          1 +
          opts.lump *
            (fbm3D(px + vx * 1.4, py + vy * 1.4, pz + vz * 1.4, { octaves: 2, seed: opts.seed + i }) - 0.5) *
            1.6;
        const wx = px + vx * bRad * lump;
        const wy = Math.max(0.02, py + vy * bRad * lump * 0.85);
        const wz = pz + vz * bRad * lump;
        fPos.push(wx, wy, wz);
        fUvs.push(baseBlob.uvs ? baseBlob.uvs[v * 2] : 0, baseBlob.uvs ? baseBlob.uvs[v * 2 + 1] : 0);
        const shade = clamp(((wy / Math.max(0.2, cy + ry)) * 0.72 + (vy * 0.5 + 0.5) * 0.28), 0, 1);
        fCols.push(
          lColA[0] + (lColB[0] - lColA[0]) * shade,
          lColA[1] + (lColB[1] - lColA[1]) * shade,
          lColA[2] + (lColB[2] - lColA[2]) * shade
        );
      }
      for (let k = 0; k < baseBlob.indices.length; k++) fIdx.push(baseV + baseBlob.indices[k]);
    }
  }

  const leafMat =
    opts.leafMat ||
    defaultMaterial('ShrubFoliage', '#ffffff', {
      vertexColors: true,
      roughness: 0.78,
      flatShading: true,
    });
  const foliageGeo: GeoSet =
    fIdx.length > 0
      ? { ...emptyGeoSet(), meshes: [finalizeVertexColorMesh(fPos, fUvs, fCols, fIdx, leafMat, undefined, 'ShrubFoliage')] }
      : emptyGeoSet();
  const shellPoints: GeoSet = {
    ...emptyGeoSet(),
    points: { positions, normals, rotations, scales, radii, ids, attributes: { shell_factor: shellAttr } },
  };
  return {
    geometry: joinGeoSets([stemsGeo, foliageGeo]),
    stems: stemsGeo,
    foliage: foliageGeo,
    shellPoints,
  };
}

/* =========================================================================
   Modular Rocks
   ========================================================================= */

function meshBounds(m: GeoMesh): {
  cx: number;
  cy: number;
  cz: number;
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  rad: number;
} {
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity;
  let maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;
  const p = m.positions;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i],
      y = p[i + 1],
      z = p[i + 2];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }
  if (!Number.isFinite(minX)) {
    return { cx: 0, cy: 0, cz: 0, minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0, rad: 1 };
  }
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const rad = Math.max(0.05, Math.hypot(maxX - cx, maxY - cy, maxZ - cz));
  return { cx, cy, cz, minX, minY, minZ, maxX, maxY, maxZ, rad };
}

function geoSetBounds(geo: GeoSet): { minY: number; maxY: number; height: number; rad: number } {
  let minY = Infinity,
    maxY = -Infinity,
    maxR = 0.25;
  for (const m of geo.meshes) {
    const b = meshBounds(m);
    if (b.minY < minY) minY = b.minY;
    if (b.maxY > maxY) maxY = b.maxY;
    const hr = Math.hypot(b.maxX - b.minX, b.maxZ - b.minZ) * 0.5;
    if (hr > maxR) maxR = hr;
  }
  if (!Number.isFinite(minY)) return { minY: 0, maxY: 1, height: 1, rad: 0.5 };
  return { minY, maxY, height: Math.max(0.1, maxY - minY), rad: maxR };
}

function ensureVertexColors(m: GeoMesh): Float32Array {
  const vc = m.positions.length / 3;
  if (m.colors && m.colors.length === vc * 3) return new Float32Array(m.colors);
  const c = new THREE.Color(m.material.color || '#8c8f92');
  const out = new Float32Array(vc * 3);
  for (let i = 0; i < vc; i++) {
    out[i * 3] = c.r;
    out[i * 3 + 1] = c.g;
    out[i * 3 + 2] = c.b;
  }
  return out;
}

function cloneMeshGeom(m: GeoMesh, pos: Float32Array, colors?: Float32Array): GeoMesh {
  const out: GeoMesh = {
    ...m,
    positions: pos,
    uvs: m.uvs ? new Float32Array(m.uvs) : undefined,
    colors: colors ?? (m.colors ? new Float32Array(m.colors) : undefined),
    indices: new Uint32Array(m.indices),
    material: colors ? { ...m.material, vertexColors: true } : m.material,
    attributes: Object.fromEntries(Object.entries(m.attributes).map(([k, v]) => [k, new Float32Array(v)])),
  };
  return out;
}

/* ----------------------------------------------------- 11. Chisel / Facet Cuts */

export interface RockFractureOpts {
  planes: number;
  depth: number;
  chips: number;
  bevel: number;
  flatTop: number;
  flatBottom: boolean;
  seed: number;
}

export function fractureRockMesh(geo: GeoSet, opts: RockFractureOpts): GeoSet {
  const src = geo.instances.length > 0 ? realizeInstances(geo) : geo;
  if (src.meshes.length === 0) return src;

  const nPlanes = Math.max(0, Math.min(48, Math.round(opts.planes)));
  const nChips = Math.max(0, Math.min(24, Math.round(opts.chips)));
  const depth = clamp(opts.depth, 0, 0.75);
  const flatTop = clamp(opts.flatTop, 0, 0.65);

  const meshes = src.meshes.map((m) => {
    const b = meshBounds(m);
    const pos = new Float32Array(m.positions);
    const vc = pos.length / 3;
    const wearAttr = new Float32Array(vc);
    const bev = Math.max(1e-4, clamp(opts.bevel, 0, 0.35) * b.rad);

    // Build deterministic cut planes in local space centered on mesh bounds.
    const cuts: { nx: number; ny: number; nz: number; d: number }[] = [];
    for (let k = 0; k < nPlanes; k++) {
      const phi = Math.acos(1 - 2 * ((k + 0.5) / Math.max(1, nPlanes)));
      const theta = k * 2.3999632 + (hash01(opts.seed, k * 13 + 1) - 0.5) * 0.55;
      const nx = Math.sin(phi) * Math.cos(theta);
      const ny = Math.cos(phi);
      const nz = Math.sin(phi) * Math.sin(theta);
      const d = b.rad * (1 - depth * (0.45 + 0.55 * hash01(opts.seed, k * 17 + 5)));
      cuts.push({ nx, ny, nz, d });
    }
    for (let k = 0; k < nChips; k++) {
      const u = hash01(opts.seed, k * 23 + 101) * 2 - 1;
      const theta = hash01(opts.seed, k * 29 + 107) * Math.PI * 2;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      const d = b.rad * (1 - depth * (0.9 + 0.35 * hash01(opts.seed, k * 31 + 113)));
      cuts.push({ nx: s * Math.cos(theta), ny: u, nz: s * Math.sin(theta), d });
    }
    if (flatTop > 0.005) {
      cuts.push({ nx: 0, ny: 1, nz: 0, d: Math.max(0.05, (b.maxY - b.cy) * (1 - flatTop)) });
    }

    for (let i = 0; i < vc; i++) {
      let rx = pos[i * 3] - b.cx;
      let ry = pos[i * 3 + 1] - b.cy;
      let rz = pos[i * 3 + 2] - b.cz;
      let wear = 0;
      for (let c = 0; c < cuts.length; c++) {
        const pl = cuts[c];
        const ex = rx * pl.nx + ry * pl.ny + rz * pl.nz - pl.d;
        if (ex > -bev) {
          // C1 smooth-clamp bevel: 0 at ex = -bev, ex at ex >= bev
          const push = ex >= bev ? ex : ((ex + bev) * (ex + bev)) / (4 * bev);
          rx -= push * pl.nx;
          ry -= push * pl.ny;
          rz -= push * pl.nz;
          wear += push / (b.rad * 0.25);
        }
      }
      const wx = rx + b.cx;
      let wy = ry + b.cy;
      const wz = rz + b.cz;
      if (opts.flatBottom && wy < b.minY + b.rad * 0.08) {
        wy = b.minY + Math.max(0, wy - b.minY) * 0.2;
      }
      pos[i * 3] = wx;
      pos[i * 3 + 1] = wy;
      pos[i * 3 + 2] = wz;
      wearAttr[i] = Math.min(1, wear);
    }

    const out = cloneMeshGeom(m, pos);
    out.attributes.facet_wear = wearAttr;
    out.normals = computeMeshNormals(out);
    return out;
  });

  return { ...src, meshes, instances: [] };
}

/* ----------------------------------------------------- 12. Strata / Terraces */

export interface RockStrataOpts {
  layers: number;
  strength: number;
  tilt: number;
  noise: number;
  sharpness: number;
  bandColor: string;
  bandAmt: number;
  seed: number;
}

export function strataRockMesh(geo: GeoSet, opts: RockStrataOpts): GeoSet {
  const src = geo.instances.length > 0 ? realizeInstances(geo) : geo;
  if (src.meshes.length === 0) return src;

  const layers = Math.max(0.25, opts.layers);
  const strength = opts.strength;
  const ct = Math.cos(opts.tilt * DEG);
  const st = Math.sin(opts.tilt * DEG);
  const sharp = clamp(opts.sharpness, 0, 1);
  const bandAmt = clamp(opts.bandAmt, 0, 1);
  const hasBand = Boolean(opts.bandColor && opts.bandColor.trim() && bandAmt > 0.005);
  const bandRGB = hasBand ? parseColorRGB(opts.bandColor, '#9e6240') : null;

  const meshes = src.meshes.map((m) => {
    const b = meshBounds(m);
    const pos = new Float32Array(m.positions);
    const vc = pos.length / 3;
    const cols = bandRGB ? ensureVertexColors(m) : undefined;
    const strataAttr = new Float32Array(vc);
    const baseAmp = Math.max(0.001, Math.abs(strength) * b.rad * 0.25);

    for (let i = 0; i < vc; i++) {
      const x = pos[i * 3];
      const y = pos[i * 3 + 1];
      const z = pos[i * 3 + 2];
      const h = (y - b.cy) * ct + (x - b.cx) * st;
      const wNoise =
        opts.noise > 0 ? (fbm3D(x * 0.9, y * 0.9, z * 0.9, { octaves: 2, seed: opts.seed }) - 0.5) * opts.noise * 0.6 : 0;
      const ph = (h + wNoise) * layers + opts.seed * 0.19;
      const sWave = Math.sin(ph * Math.PI * 2);
      const frac = ph - Math.floor(ph);
      const tWave = Math.tanh(sWave * 4.5) * 0.7 + (frac * 2 - 1) * 0.3;
      const disp = (sWave * (1 - sharp) + tWave * sharp) * strength * b.rad * 0.25;

      let dx = x - b.cx;
      let dz = z - b.cz;
      const dl = Math.hypot(dx, dz);
      if (dl > 1e-4) {
        dx /= dl;
        dz /= dl;
      } else {
        dx = 0;
        dz = 0;
      }
      const ny = m.normals ? Math.abs(m.normals[i * 3 + 1]) : 0;
      const sideW = 1 - ny * 0.65;
      pos[i * 3] = x + dx * disp * sideW;
      pos[i * 3 + 1] = y + disp * 0.15 * sharp;
      pos[i * 3 + 2] = z + dz * disp * sideW;

      const sVal = clamp(0.5 + (disp / baseAmp) * 0.5, 0, 1);
      strataAttr[i] = sVal;
      if (cols && bandRGB && sVal < 0.5) {
        const w = (1 - sVal * 2) * bandAmt;
        cols[i * 3] = cols[i * 3] * (1 - w) + bandRGB[0] * w;
        cols[i * 3 + 1] = cols[i * 3 + 1] * (1 - w) + bandRGB[1] * w;
        cols[i * 3 + 2] = cols[i * 3 + 2] * (1 - w) + bandRGB[2] * w;
      }
    }

    const out = cloneMeshGeom(m, pos, cols);
    out.attributes.strata = strataAttr;
    out.normals = computeMeshNormals(out);
    return out;
  });

  return { ...src, meshes, instances: [] };
}

/* ----------------------------------------------------- 13. Cracks & Water Wear */

export interface RockErodeOpts {
  cracks: number;
  crackScale: number;
  crackWidth: number;
  wear: number;
  darken: number;
  wetLevel: number;
  seed: number;
}

export function erodeRockMesh(geo: GeoSet, opts: RockErodeOpts): GeoSet {
  const src = geo.instances.length > 0 ? realizeInstances(geo) : geo;
  if (src.meshes.length === 0) return src;

  const wear = clamp(opts.wear, 0, 1);
  const cracks = clamp(opts.cracks, 0, 1);
  const crackScale = Math.max(0.1, opts.crackScale);
  const crackWidth = Math.max(0.01, opts.crackWidth);
  const darken = clamp(opts.darken, 0, 1);

  const meshes = src.meshes.map((m) => {
    const pos = new Float32Array(m.positions);
    const vc = pos.length / 3;

    // 1. Welded Laplacian smoothing so flat-shaded split vertices never tear
    if (wear > 0.005 && vc > 0) {
      const keyToGroup = new Map<string, number>();
      const vertGroup = new Int32Array(vc);
      const groups: number[][] = [];
      for (let i = 0; i < vc; i++) {
        const key = `${Math.round(pos[i * 3] * 1000)}_${Math.round(pos[i * 3 + 1] * 1000)}_${Math.round(pos[i * 3 + 2] * 1000)}`;
        let gid = keyToGroup.get(key);
        if (gid === undefined) {
          gid = groups.length;
          keyToGroup.set(key, gid);
          groups.push([]);
        }
        vertGroup[i] = gid;
        groups[gid].push(i);
      }
      const nGroups = groups.length;
      const adj: Set<number>[] = Array.from({ length: nGroups }, () => new Set<number>());
      const idx = m.indices;
      for (let t = 0; t + 2 < idx.length; t += 3) {
        const a = vertGroup[idx[t]];
        const b = vertGroup[idx[t + 1]];
        const c = vertGroup[idx[t + 2]];
        if (a !== b) {
          adj[a].add(b);
          adj[b].add(a);
        }
        if (b !== c) {
          adj[b].add(c);
          adj[c].add(b);
        }
        if (c !== a) {
          adj[c].add(a);
          adj[a].add(c);
        }
      }
      const gPos = new Float32Array(nGroups * 3);
      const nextPos = new Float32Array(nGroups * 3);
      for (let g = 0; g < nGroups; g++) {
        const vi = groups[g][0];
        gPos[g * 3] = pos[vi * 3];
        gPos[g * 3 + 1] = pos[vi * 3 + 1];
        gPos[g * 3 + 2] = pos[vi * 3 + 2];
      }
      const iters = Math.max(1, Math.min(4, Math.ceil(wear * 3)));
      const lambda = wear * 0.32;
      for (let it = 0; it < iters; it++) {
        for (let g = 0; g < nGroups; g++) {
          const nb = adj[g];
          if (nb.size === 0) {
            nextPos[g * 3] = gPos[g * 3];
            nextPos[g * 3 + 1] = gPos[g * 3 + 1];
            nextPos[g * 3 + 2] = gPos[g * 3 + 2];
            continue;
          }
          let ax = 0,
            ay = 0,
            az = 0;
          for (const j of nb) {
            ax += gPos[j * 3];
            ay += gPos[j * 3 + 1];
            az += gPos[j * 3 + 2];
          }
          ax /= nb.size;
          ay /= nb.size;
          az /= nb.size;
          nextPos[g * 3] = gPos[g * 3] + (ax - gPos[g * 3]) * lambda;
          nextPos[g * 3 + 1] = gPos[g * 3 + 1] + (ay - gPos[g * 3 + 1]) * lambda;
          nextPos[g * 3 + 2] = gPos[g * 3 + 2] + (az - gPos[g * 3 + 2]) * lambda;
        }
        gPos.set(nextPos);
      }
      for (let g = 0; g < nGroups; g++) {
        const gx = gPos[g * 3],
          gy = gPos[g * 3 + 1],
          gz = gPos[g * 3 + 2];
        for (const vi of groups[g]) {
          pos[vi * 3] = gx;
          pos[vi * 3 + 1] = gy;
          pos[vi * 3 + 2] = gz;
        }
      }
    }

    // 2. Voronoi fissure carving
    const b = meshBounds({ ...m, positions: pos });
    const crevAttr = new Float32Array(vc);
    if (cracks > 0.005) {
      for (let i = 0; i < vc; i++) {
        const x = pos[i * 3];
        const y = pos[i * 3 + 1];
        const z = pos[i * 3 + 2];
        const vor = voronoi3D(x * crackScale, y * crackScale, z * crackScale, { randomness: 0.95, seed: opts.seed });
        if (vor.edgeDistance < crackWidth) {
          const crev = Math.pow(1 - vor.edgeDistance / crackWidth, 1.8);
          crevAttr[i] = crev;
          let dx = b.cx - x;
          let dy = b.cy - y;
          let dz = b.cz - z;
          const dl = Math.hypot(dx, dy, dz);
          if (dl > 1e-4) {
            dx /= dl;
            dy /= dl;
            dz /= dl;
          }
          if (m.normals) {
            dx = dx * 0.55 - m.normals[i * 3] * 0.45;
            dy = dy * 0.55 - m.normals[i * 3 + 1] * 0.45;
            dz = dz * 0.55 - m.normals[i * 3 + 2] * 0.45;
            const nl = Math.hypot(dx, dy, dz);
            if (nl > 1e-4) {
              dx /= nl;
              dy /= nl;
              dz /= nl;
            }
          }
          const push = cracks * 0.14 * b.rad * crev;
          pos[i * 3] = x + dx * push;
          pos[i * 3 + 1] = y + dy * push;
          pos[i * 3 + 2] = z + dz * push;
        }
      }
    }

    // 3. Crevice AO darkening & wet waterline tint
    const needColors = (cracks > 0.005 && darken > 0.005) || opts.wetLevel > -9;
    const cols = needColors ? ensureVertexColors(m) : undefined;
    if (cols) {
      for (let i = 0; i < vc; i++) {
        let mul = 1;
        if (cracks > 0.005 && darken > 0.005 && crevAttr[i] > 0) {
          mul *= 1 - darken * 0.72 * crevAttr[i];
        }
        if (opts.wetLevel > -9) {
          const y = pos[i * 3 + 1];
          if (y < opts.wetLevel + 0.15) {
            const wf = clamp((opts.wetLevel + 0.15 - y) / 0.15, 0, 1);
            mul *= 1 - 0.42 * wf;
          }
        }
        cols[i * 3] = clamp(cols[i * 3] * mul, 0, 1);
        cols[i * 3 + 1] = clamp(cols[i * 3 + 1] * mul, 0, 1);
        cols[i * 3 + 2] = clamp(cols[i * 3 + 2] * mul, 0, 1);
      }
    }

    const out = cloneMeshGeom(m, pos, cols);
    out.attributes.crevice = crevAttr;
    out.normals = computeMeshNormals(out);
    return out;
  });

  return { ...src, meshes, instances: [] };
}

/* ----------------------------------------------------- 14. Boulder Stack / Talus */

export interface RockPileOpts {
  count: number;
  radius: number;
  stackHeight: number;
  pebbles: number;
  scaleFalloff: number;
  embed: number;
  realize: boolean;
  seed: number;
}

export function buildRockPile(
  rockGeo: GeoSet | null,
  pebbleGeo: GeoSet | null,
  surfaceGeo: GeoSet | null,
  opts: RockPileOpts
): { geometry: GeoSet; points: GeoSet } {
  const hasRock = rockGeo && (rockGeo.meshes.length > 0 || rockGeo.instances.length > 0);
  const primary = hasRock
    ? rockGeo!
    : fractureRockMesh(makeIcosphereMesh(0.75, 2), {
        planes: 14,
        depth: 0.18,
        chips: 4,
        bevel: 0.08,
        flatTop: 0.1,
        flatBottom: true,
        seed: opts.seed,
      });
  const hasPebble = pebbleGeo && (pebbleGeo.meshes.length > 0 || pebbleGeo.instances.length > 0);
  const pebbleSrc = hasPebble ? pebbleGeo! : primary;

  const baseBounds = geoSetBounds(primary);
  const pebbleBounds = geoSetBounds(pebbleSrc);
  const count = Math.max(1, Math.min(20, Math.round(opts.count)));
  const pebbleCount = Math.max(0, Math.min(60, Math.round(opts.pebbles)));
  const radius = Math.max(0.1, opts.radius);
  const stackH = clamp(opts.stackHeight, 0, 1);
  const falloff = clamp(opts.scaleFalloff, 0, 0.75);
  const embed = clamp(opts.embed, 0, 0.6);
  const grid = surfaceGeo && surfaceGeo.meshes.length > 0 ? buildTriGrid(surfaceGeo) : null;

  const sampleGroundY = (x: number, z: number): number => {
    if (!grid) return 0;
    const hit = raycastTriGrid(grid, x, 10, z, 0, -1, 0, 24);
    if (hit.hit) return hit.pos[1];
    const near = findClosestTriangle(grid, x, 0, z);
    return near.triIdx >= 0 ? near.pos[1] : 0;
  };

  const totalPts = count + pebbleCount;
  const positions = new Float32Array(totalPts * 3);
  const normals = new Float32Array(totalPts * 3);
  const rotations = new Float32Array(totalPts * 3);
  const scales = new Float32Array(totalPts * 3);
  const radii = new Float32Array(totalPts);
  const ids = new Int32Array(totalPts);

  const instances: GeoSet['instances'] = [];
  const buckets = new Map<
    string,
    { mat: GeoMaterialSpec; pos: number[]; uvs: number[]; cols: number[]; idx: number[]; wind: number[]; hasWind: boolean; hasCol: boolean; flat: boolean }
  >();
  const mat4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const tVec = new THREE.Vector3();
  const sVec = new THREE.Vector3();
  const nMat = new THREE.Matrix3();

  const placeItem = (
    idxPt: number,
    src: GeoSet,
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    sc: number,
    rad: number,
    tint: [number, number, number]
  ) => {
    positions[idxPt * 3] = x;
    positions[idxPt * 3 + 1] = y;
    positions[idxPt * 3 + 2] = z;
    normals[idxPt * 3] = 0;
    normals[idxPt * 3 + 1] = 1;
    normals[idxPt * 3 + 2] = 0;
    rotations[idxPt * 3] = rx;
    rotations[idxPt * 3 + 1] = ry;
    rotations[idxPt * 3 + 2] = rz;
    scales[idxPt * 3] = sc;
    scales[idxPt * 3 + 1] = sc;
    scales[idxPt * 3 + 2] = sc;
    radii[idxPt] = rad;
    ids[idxPt] = idxPt;

    if (opts.realize) {
      euler.set(rx, ry, rz, 'YXZ');
      quat.setFromEuler(euler);
      tVec.set(x, y, z);
      sVec.set(sc, sc, sc);
      mat4.compose(tVec, quat, sVec);
      appendTransformedMeshes(src, mat4, nMat, tint, buckets);
    } else {
      instances.push({
        geo: src,
        position: [x, y, z],
        rotation: [rx, ry, rz],
        scale: [sc, sc, sc],
        id: idxPt,
      });
    }
  };

  // Main stacked/clustered boulders
  for (let i = 0; i < count; i++) {
    let x = 0,
      z = 0,
      sc = 1,
      y = 0;
    let rx = 0,
      ry = hash01(opts.seed, i * 19) * Math.PI * 2,
      rz = 0;
    if (i === 0) {
      const gy = sampleGroundY(0, 0);
      y = gy - baseBounds.minY * sc - baseBounds.height * sc * embed;
    } else {
      const rFrac = Math.sqrt(i / count) * (1 - stackH * 0.45);
      const ang = i * 2.3999632 + (hash01(opts.seed, i * 13) - 0.5) * 0.5;
      x = Math.cos(ang) * radius * rFrac;
      z = Math.sin(ang) * radius * rFrac;
      sc = Math.max(0.25, 1 - falloff * (i / Math.max(1, count - 1))) * (0.85 + hash01(opts.seed, i * 29) * 0.3);
      const gy = sampleGroundY(x, z);
      const stackLift = stackH > 0.05 ? stackH * baseBounds.height * (1 - rFrac) * 0.65 : 0;
      y = gy + stackLift - baseBounds.minY * sc - baseBounds.height * sc * embed;
      rx = (hash01(opts.seed, i * 37) - 0.5) * 0.32;
      rz = (hash01(opts.seed, i * 41) - 0.5) * 0.32;
    }
    const cj = (hash01(opts.seed, i * 53) * 2 - 1) * 0.08;
    placeItem(i, primary, x, y, z, rx, ry, rz, sc, baseBounds.rad * sc, [1 + cj, 1 + cj, 1 + cj]);
  }

  // Scree pebbles scattered around outer skirt
  for (let p = 0; p < pebbleCount; p++) {
    const k = count + p;
    const ang = (p / Math.max(1, pebbleCount)) * Math.PI * 2 + (hash01(opts.seed, k * 17) - 0.5) * 0.9;
    const dist = radius * (0.55 + hash01(opts.seed, k * 23) * 0.85);
    const x = Math.cos(ang) * dist;
    const z = Math.sin(ang) * dist;
    const sc = 0.08 + hash01(opts.seed, k * 31) * 0.16;
    const gy = sampleGroundY(x, z);
    const y = gy - pebbleBounds.minY * sc - pebbleBounds.height * sc * embed;
    const rx = (hash01(opts.seed, k * 43) - 0.5) * 0.6;
    const ry = hash01(opts.seed, k * 47) * Math.PI * 2;
    const rz = (hash01(opts.seed, k * 59) - 0.5) * 0.6;
    const cj = (hash01(opts.seed, k * 61) * 2 - 1) * 0.12;
    placeItem(k, pebbleSrc, x, y, z, rx, ry, rz, sc, pebbleBounds.rad * sc, [1 + cj, 1 + cj, 1 + cj]);
  }

  const geometry: GeoSet = opts.realize
    ? {
        ...emptyGeoSet(),
        meshes: [...buckets.values()].map((b) => {
          const mesh: GeoMesh = {
            positions: new Float32Array(b.pos),
            uvs: new Float32Array(b.uvs),
            colors: b.hasCol ? new Float32Array(b.cols) : undefined,
            indices: new Uint32Array(b.idx),
            material: b.mat,
            flatShading: b.flat,
            attributes: b.hasWind ? { wind_weight: new Float32Array(b.wind) } : {},
          };
          mesh.normals = computeMeshNormals(mesh);
          return mesh;
        }),
      }
    : { ...emptyGeoSet(), instances };

  const points: GeoSet = {
    ...emptyGeoSet(),
    points: { positions, normals, rotations, scales, radii, ids, attributes: {} },
  };
  return { geometry, points };
}


