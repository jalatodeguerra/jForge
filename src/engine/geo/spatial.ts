import * as THREE from 'three';
import { defaultFieldContext, makeField, toVec3Field } from './fields';
import { computeMeshNormals, realizeInstances } from './meshOps';
import type { GeoField, GeoSet, Vec3 } from './types';

export interface SpatialTri {
  ax: number; ay: number; az: number;
  bx: number; by: number; bz: number;
  cx: number; cy: number; cz: number;
  na: Vec3; nb: Vec3; nc: Vec3;
  fnx: number; fny: number; fnz: number;
  va: number; vb: number; vc: number;
  attrArr?: Float32Array;
}

export interface TriGrid {
  tris: SpatialTri[];
  cell: number;
  minX: number; minY: number; minZ: number;
  maxX: number; maxY: number; maxZ: number;
  grid: Map<string, number[]>;
  points: Float32Array;
  meshVerts: Float32Array;
}

export function buildTriGrid(geo: GeoSet, attrName?: string, maxTris = 20_000): TriGrid | null {
  const realized = realizeInstances(geo);
  const tris: SpatialTri[] = [];
  const vertBuf: number[] = [];
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  for (const m of realized.meshes) {
    const norms = m.normals || computeMeshNormals(m);
    const attrArr = attrName ? m.attributes[attrName] : undefined;
    const vc = m.positions.length / 3;
    for (let i = 0; i < vc; i++) {
      const px = m.positions[i * 3], py = m.positions[i * 3 + 1], pz = m.positions[i * 3 + 2];
      vertBuf.push(px, py, pz);
    }
    const tc = Math.floor(m.indices.length / 3);
    const stride = tc > maxTris ? Math.ceil(tc / maxTris) : 1;
    for (let t = 0; t < tc; t += stride) {
      const i0 = m.indices[t * 3];
      const i1 = m.indices[t * 3 + 1];
      const i2 = m.indices[t * 3 + 2];
      const ax = m.positions[i0 * 3], ay = m.positions[i0 * 3 + 1], az = m.positions[i0 * 3 + 2];
      const bx = m.positions[i1 * 3], by = m.positions[i1 * 3 + 1], bz = m.positions[i1 * 3 + 2];
      const cx = m.positions[i2 * 3], cy = m.positions[i2 * 3 + 1], cz = m.positions[i2 * 3 + 2];
      const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
      const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
      let fnx = e1y * e2z - e1z * e2y;
      let fny = e1z * e2x - e1x * e2z;
      let fnz = e1x * e2y - e1y * e2x;
      const fl = Math.hypot(fnx, fny, fnz);
      if (fl < 1e-8) continue;
      fnx /= fl; fny /= fl; fnz /= fl;
      tris.push({
        ax, ay, az, bx, by, bz, cx, cy, cz,
        na: [norms[i0 * 3], norms[i0 * 3 + 1], norms[i0 * 3 + 2]],
        nb: [norms[i1 * 3], norms[i1 * 3 + 1], norms[i1 * 3 + 2]],
        nc: [norms[i2 * 3], norms[i2 * 3 + 1], norms[i2 * 3 + 2]],
        fnx, fny, fnz,
        va: i0, vb: i1, vc: i2,
        attrArr,
      });
      minX = Math.min(minX, ax, bx, cx); minY = Math.min(minY, ay, by, cy); minZ = Math.min(minZ, az, bz, cz);
      maxX = Math.max(maxX, ax, bx, cx); maxY = Math.max(maxY, ay, by, cy); maxZ = Math.max(maxZ, az, bz, cz);
    }
  }

  const pts = realized.points ? realized.points.positions : new Float32Array(0);
  if (tris.length === 0 && pts.length === 0 && vertBuf.length === 0) return null;
  if (!Number.isFinite(minX)) {
    for (let i = 0; i < pts.length; i += 3) {
      minX = Math.min(minX, pts[i]); minY = Math.min(minY, pts[i + 1]); minZ = Math.min(minZ, pts[i + 2]);
      maxX = Math.max(maxX, pts[i]); maxY = Math.max(maxY, pts[i + 1]); maxZ = Math.max(maxZ, pts[i + 2]);
    }
  }
  if (!Number.isFinite(minX)) return null;

  const span = Math.max(0.25, maxX - minX, maxY - minY, maxZ - minZ);
  const cell = Math.max(0.1, span / 16);
  const grid = new Map<string, number[]>();
  for (let i = 0; i < tris.length; i++) {
    const tr = tris[i];
    const gx0 = Math.floor(Math.min(tr.ax, tr.bx, tr.cx) / cell);
    const gx1 = Math.floor(Math.max(tr.ax, tr.bx, tr.cx) / cell);
    const gy0 = Math.floor(Math.min(tr.ay, tr.by, tr.cy) / cell);
    const gy1 = Math.floor(Math.max(tr.ay, tr.by, tr.cy) / cell);
    const gz0 = Math.floor(Math.min(tr.az, tr.bz, tr.cz) / cell);
    const gz1 = Math.floor(Math.max(tr.az, tr.bz, tr.cz) / cell);
    for (let x = gx0; x <= gx1; x++) {
      for (let y = gy0; y <= gy1; y++) {
        for (let z = gz0; z <= gz1; z++) {
          const k = `${x}_${y}_${z}`;
          const list = grid.get(k);
          if (list) list.push(i);
          else grid.set(k, [i]);
        }
      }
    }
  }

  return {
    tris,
    cell,
    minX, minY, minZ,
    maxX, maxY, maxZ,
    grid,
    points: pts,
    meshVerts: new Float32Array(vertBuf),
  };
}

const _pA = new THREE.Vector3();
const _pB = new THREE.Vector3();
const _pC = new THREE.Vector3();
const _qP = new THREE.Vector3();
const _tri = new THREE.Triangle();
const _closest = new THREE.Vector3();
const _bary = new THREE.Vector3();

export function findClosestTriangle(
  tg: TriGrid,
  px: number,
  py: number,
  pz: number
): { dist: number; pos: Vec3; normal: Vec3; attrVal: number; triIdx: number } {
  if (tg.tris.length === 0) {
    return { dist: 0, pos: [px, py, pz], normal: [0, 1, 0], attrVal: 0, triIdx: -1 };
  }
  const gx = Math.floor(px / tg.cell);
  const gy = Math.floor(py / tg.cell);
  const gz = Math.floor(pz / tg.cell);
  _qP.set(px, py, pz);

  let bestD2 = Infinity;
  let bestTri = -1;
  let bestPos: Vec3 = [px, py, pz];

  const testTri = (ti: number) => {
    const tr = tg.tris[ti];
    _pA.set(tr.ax, tr.ay, tr.az);
    _pB.set(tr.bx, tr.by, tr.bz);
    _pC.set(tr.cx, tr.cy, tr.cz);
    _tri.set(_pA, _pB, _pC);
    _tri.closestPointToPoint(_qP, _closest);
    const d2 = _closest.distanceToSquared(_qP);
    if (d2 < bestD2) {
      bestD2 = d2;
      bestTri = ti;
      bestPos = [_closest.x, _closest.y, _closest.z];
    }
  };

  for (let rad = 0; rad <= 2; rad++) {
    for (let dx = -rad; dx <= rad; dx++) {
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dz = -rad; dz <= rad; dz++) {
          if (rad > 0 && Math.abs(dx) < rad && Math.abs(dy) < rad && Math.abs(dz) < rad) continue;
          const list = tg.grid.get(`${gx + dx}_${gy + dy}_${gz + dz}`);
          if (!list) continue;
          for (let k = 0; k < list.length; k++) testTri(list[k]);
        }
      }
    }
    if (bestTri >= 0 && bestD2 <= (rad * tg.cell) * (rad * tg.cell)) break;
  }

  if (bestTri < 0 || tg.tris.length <= 2500 && bestD2 > (tg.cell * 2) * (tg.cell * 2)) {
    const stride = tg.tris.length > 4000 ? Math.ceil(tg.tris.length / 4000) : 1;
    for (let i = 0; i < tg.tris.length; i += stride) testTri(i);
  }

  if (bestTri < 0) {
    return { dist: 0, pos: [px, py, pz], normal: [0, 1, 0], attrVal: 0, triIdx: -1 };
  }

  const tr = tg.tris[bestTri];
  _pA.set(tr.ax, tr.ay, tr.az);
  _pB.set(tr.bx, tr.by, tr.bz);
  _pC.set(tr.cx, tr.cy, tr.cz);
  _closest.set(bestPos[0], bestPos[1], bestPos[2]);
  THREE.Triangle.getBarycoord(_closest, _pA, _pB, _pC, _bary);
  const w0 = Number.isFinite(_bary.x) ? _bary.x : 1 / 3;
  const w1 = Number.isFinite(_bary.y) ? _bary.y : 1 / 3;
  const w2 = Number.isFinite(_bary.z) ? _bary.z : 1 / 3;

  let nx = tr.na[0] * w0 + tr.nb[0] * w1 + tr.nc[0] * w2;
  let ny = tr.na[1] * w0 + tr.nb[1] * w1 + tr.nc[1] * w2;
  let nz = tr.na[2] * w0 + tr.nb[2] * w1 + tr.nc[2] * w2;
  const nl = Math.hypot(nx, ny, nz);
  if (nl > 1e-6) {
    nx /= nl; ny /= nl; nz /= nl;
  } else {
    nx = tr.fnx; ny = tr.fny; nz = tr.fnz;
  }

  let attrVal = 0;
  if (tr.attrArr && tr.va < tr.attrArr.length && tr.vb < tr.attrArr.length && tr.vc < tr.attrArr.length) {
    attrVal = tr.attrArr[tr.va] * w0 + tr.attrArr[tr.vb] * w1 + tr.attrArr[tr.vc] * w2;
  }

  return { dist: Math.sqrt(bestD2), pos: bestPos, normal: [nx, ny, nz], attrVal, triIdx: bestTri };
}

export function queryGeometryProximity(
  targetGeo: GeoSet,
  sourcePosVal: any,
  element: 'faces' | 'points' = 'faces'
): { position: GeoField<Vec3>; distance: GeoField<number> } {
  const tg = buildTriGrid(targetGeo);
  const srcF = sourcePosVal !== undefined && sourcePosVal !== null ? toVec3Field(sourcePosVal) : null;

  const evalNearest = (p: Vec3): { pos: Vec3; dist: number } => {
    if (!tg) return { pos: [0, 0, 0], dist: 0 };
    if (element === 'points') {
      const arr = tg.points.length > 0 ? tg.points : tg.meshVerts;
      let bestD2 = Infinity;
      let bestPos: Vec3 = [0, 0, 0];
      for (let i = 0; i < arr.length; i += 3) {
        const dx = arr[i] - p[0], dy = arr[i + 1] - p[1], dz = arr[i + 2] - p[2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestPos = [arr[i], arr[i + 1], arr[i + 2]];
        }
      }
      return { pos: bestPos, dist: Number.isFinite(bestD2) ? Math.sqrt(bestD2) : 0 };
    }
    const r = findClosestTriangle(tg, p[0], p[1], p[2]);
    return { pos: r.pos, dist: r.dist };
  };

  return {
    position: makeField<Vec3>('vector', (ctx) => evalNearest(srcF ? srcF.eval(ctx) : ctx.position).pos),
    distance: makeField<number>('float', (ctx) => evalNearest(srcF ? srcF.eval(ctx) : ctx.position).dist),
  };
}

/**
 * Möller–Trumbore ray-triangle intersection against a TriGrid.
 */
export function raycastTriGrid(
  tg: TriGrid,
  ox: number, oy: number, oz: number,
  dx: number, dy: number, dz: number,
  maxDist: number
): { hit: boolean; pos: Vec3; normal: Vec3; dist: number } {
  const dl = Math.hypot(dx, dy, dz);
  if (dl < 1e-8 || tg.tris.length === 0) {
    return { hit: false, pos: [ox, oy, oz], normal: [0, 1, 0], dist: maxDist };
  }
  const rdx = dx / dl, rdy = dy / dl, rdz = dz / dl;

  // Quick AABB slab test
  const invX = Math.abs(rdx) > 1e-9 ? 1 / rdx : 1e9;
  const invY = Math.abs(rdy) > 1e-9 ? 1 / rdy : 1e9;
  const invZ = Math.abs(rdz) > 1e-9 ? 1 / rdz : 1e9;
  const tx1 = (tg.minX - ox) * invX, tx2 = (tg.maxX - ox) * invX;
  const ty1 = (tg.minY - oy) * invY, ty2 = (tg.maxY - oy) * invY;
  const tz1 = (tg.minZ - oz) * invZ, tz2 = (tg.maxZ - oz) * invZ;
  const tmin = Math.max(Math.min(tx1, tx2), Math.min(ty1, ty2), Math.min(tz1, tz2));
  const tmax = Math.min(Math.max(tx1, tx2), Math.max(ty1, ty2), Math.max(tz1, tz2));
  if (tmax < 0 || tmin > tmax || tmin > maxDist) {
    return { hit: false, pos: [ox, oy, oz], normal: [0, 1, 0], dist: maxDist };
  }

  let bestT = maxDist;
  let hit = false;
  let hitN: Vec3 = [0, 1, 0];
  const EPS = 1e-7;

  for (let i = 0; i < tg.tris.length; i++) {
    const tr = tg.tris[i];
    const e1x = tr.bx - tr.ax, e1y = tr.by - tr.ay, e1z = tr.bz - tr.az;
    const e2x = tr.cx - tr.ax, e2y = tr.cy - tr.ay, e2z = tr.cz - tr.az;
    const px = rdy * e2z - rdz * e2y;
    const py = rdz * e2x - rdx * e2z;
    const pz = rdx * e2y - rdy * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (det > -EPS && det < EPS) continue;
    const invDet = 1 / det;
    const tx = ox - tr.ax, ty = oy - tr.ay, tz = oz - tr.az;
    const u = (tx * px + ty * py + tz * pz) * invDet;
    if (u < 0 || u > 1) continue;
    const qx = ty * e1z - tz * e1y;
    const qy = tz * e1x - tx * e1z;
    const qz = tx * e1y - ty * e1x;
    const v = (rdx * qx + rdy * qy + rdz * qz) * invDet;
    if (v < 0 || u + v > 1) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) * invDet;
    if (t > EPS && t < bestT) {
      bestT = t;
      hit = true;
      hitN = [tr.fnx, tr.fny, tr.fnz];
    }
  }

  if (!hit) return { hit: false, pos: [ox, oy, oz], normal: [0, 1, 0], dist: maxDist };
  return {
    hit: true,
    pos: [ox + rdx * bestT, oy + rdy * bestT, oz + rdz * bestT],
    normal: hitN,
    dist: bestT,
  };
}

export function queryRaycast(
  targetGeo: GeoSet,
  originVal: any,
  dirVal: any,
  maxDist = 10
): {
  isHit: GeoField<boolean>;
  hitPosition: GeoField<Vec3>;
  hitNormal: GeoField<Vec3>;
  hitDistance: GeoField<number>;
} {
  const tg = buildTriGrid(targetGeo);
  const oF = originVal !== undefined && originVal !== null ? toVec3Field(originVal) : null;
  const dF = toVec3Field(dirVal ?? [0, -1, 0], [0, -1, 0]);
  const md = Math.max(0.01, maxDist);

  const run = (ctx = defaultFieldContext()) => {
    if (!tg) return { hit: false, pos: [0, 0, 0] as Vec3, normal: [0, 1, 0] as Vec3, dist: md };
    const o = oF ? oF.eval(ctx) : ctx.position;
    const d = dF.eval(ctx);
    return raycastTriGrid(tg, o[0], o[1], o[2], d[0], d[1], d[2], md);
  };

  return {
    isHit: makeField<boolean>('bool', (ctx) => run(ctx).hit),
    hitPosition: makeField<Vec3>('vector', (ctx) => run(ctx).pos),
    hitNormal: makeField<Vec3>('vector', (ctx) => run(ctx).normal),
    hitDistance: makeField<number>('float', (ctx) => run(ctx).dist),
  };
}

export function sampleNearestSurface(
  targetGeo: GeoSet,
  posVal: any,
  attrName?: string
): { position: GeoField<Vec3>; normal: GeoField<Vec3>; value: GeoField<number> } {
  const tg = buildTriGrid(targetGeo, attrName?.trim() || undefined);
  const pF = posVal !== undefined && posVal !== null ? toVec3Field(posVal) : null;
  const sample = (ctx = defaultFieldContext()) => {
    if (!tg) return { pos: [0, 0, 0] as Vec3, normal: [0, 1, 0] as Vec3, attrVal: 0 };
    const p = pF ? pF.eval(ctx) : ctx.position;
    return findClosestTriangle(tg, p[0], p[1], p[2]);
  };
  return {
    position: makeField<Vec3>('vector', (ctx) => sample(ctx).pos),
    normal: makeField<Vec3>('vector', (ctx) => sample(ctx).normal),
    value: makeField<number>('float', (ctx) => sample(ctx).attrVal),
  };
}
