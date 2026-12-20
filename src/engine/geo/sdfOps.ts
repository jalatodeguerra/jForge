import { computeMeshNormals, defaultMaterial, realizeInstances } from './meshOps';
import { buildTriGrid, findClosestTriangle, type TriGrid } from './spatial';
import { emptyGeoSet, type GeoCurves, type GeoMesh, type GeoPoints, type GeoSet, type Vec3 } from './types';

function smin(a: number, b: number, k: number): number {
  if (k <= 1e-6) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function smax(a: number, b: number, k: number): number {
  if (k <= 1e-6) return Math.max(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
}

interface CapsuleSeg {
  ax: number; ay: number; az: number;
  bx: number; by: number; bz: number;
  ra: number; rb: number;
}

interface SpherePt {
  x: number; y: number; z: number; r: number;
}

interface SdfSource {
  tg: TriGrid | null;
  capsules: CapsuleSeg[];
  spheres: SpherePt[];
  minX: number; minY: number; minZ: number;
  maxX: number; maxY: number; maxZ: number;
  hasAny: boolean;
}

function buildSdfSource(geo: GeoSet, pointRadiusScale = 1): SdfSource {
  const realized = realizeInstances(geo);
  const tg = realized.meshes.length > 0 ? buildTriGrid(realized, undefined, 8_000) : null;
  const capsules: CapsuleSeg[] = [];
  const spheres: SpherePt[] = [];

  let minX = tg ? tg.minX : Infinity;
  let minY = tg ? tg.minY : Infinity;
  let minZ = tg ? tg.minZ : Infinity;
  let maxX = tg ? tg.maxX : -Infinity;
  let maxY = tg ? tg.maxY : -Infinity;
  let maxZ = tg ? tg.maxZ : -Infinity;

  const exp = (x: number, y: number, z: number, r: number) => {
    minX = Math.min(minX, x - r); minY = Math.min(minY, y - r); minZ = Math.min(minZ, z - r);
    maxX = Math.max(maxX, x + r); maxY = Math.max(maxY, y + r); maxZ = Math.max(maxZ, z + r);
  };

  if (realized.curves) {
    for (const sp of realized.curves.splines) {
      const n = sp.points.length / 3;
      const segs = sp.closed ? n : n - 1;
      for (let i = 0; i < segs; i++) {
        const j = (i + 1) % n;
        const ra = Math.max(0.015, (sp.radii[i] ?? 0.1) * pointRadiusScale);
        const rb = Math.max(0.015, (sp.radii[j] ?? 0.1) * pointRadiusScale);
        const ax = sp.points[i * 3], ay = sp.points[i * 3 + 1], az = sp.points[i * 3 + 2];
        const bx = sp.points[j * 3], by = sp.points[j * 3 + 1], bz = sp.points[j * 3 + 2];
        capsules.push({ ax, ay, az, bx, by, bz, ra, rb });
        exp(ax, ay, az, ra);
        exp(bx, by, bz, rb);
      }
    }
  }

  if (realized.points) {
    const p: GeoPoints = realized.points;
    const n = Math.min(p.positions.length / 3, 2500);
    for (let i = 0; i < n; i++) {
      const r = Math.max(0.02, (p.radii[i] || 0.08) * pointRadiusScale);
      const x = p.positions[i * 3], y = p.positions[i * 3 + 1], z = p.positions[i * 3 + 2];
      spheres.push({ x, y, z, r });
      exp(x, y, z, r);
    }
  }

  const hasAny = Boolean((tg && tg.tris.length > 0) || capsules.length > 0 || spheres.length > 0);
  if (!hasAny || !Number.isFinite(minX)) {
    return { tg: null, capsules: [], spheres: [], minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0, hasAny: false };
  }
  return { tg, capsules, spheres, minX, minY, minZ, maxX, maxY, maxZ, hasAny: true };
}

function isInsideTriGrid(tg: TriGrid, px: number, py: number, pz: number): boolean {
  if (px < tg.minX || px > tg.maxX || py < tg.minY || py > tg.maxY || pz < tg.minZ || pz > tg.maxZ) {
    return false;
  }
  // Perturbed +X ray-parity test avoids hitting edges/vertices exactly
  const rdx = 1, rdy = 0.000137, rdz = 0.000271;
  const EPS = 1e-7;
  let hits = 0;
  for (let i = 0; i < tg.tris.length; i++) {
    const tr = tg.tris[i];
    if (
      Math.max(tr.ax, tr.bx, tr.cx) < px ||
      Math.min(tr.ay, tr.by, tr.cy) > py + 0.1 ||
      Math.max(tr.ay, tr.by, tr.cy) < py - 0.1 ||
      Math.min(tr.az, tr.bz, tr.cz) > pz + 0.1 ||
      Math.max(tr.az, tr.bz, tr.cz) < pz - 0.1
    ) {
      continue;
    }
    const e1x = tr.bx - tr.ax, e1y = tr.by - tr.ay, e1z = tr.bz - tr.az;
    const e2x = tr.cx - tr.ax, e2y = tr.cy - tr.ay, e2z = tr.cz - tr.az;
    const hpx = rdy * e2z - rdz * e2y;
    const hpy = rdz * e2x - rdx * e2z;
    const hpz = rdx * e2y - rdy * e2x;
    const det = e1x * hpx + e1y * hpy + e1z * hpz;
    if (det > -EPS && det < EPS) continue;
    const invDet = 1 / det;
    const tx = px - tr.ax, ty = py - tr.ay, tz = pz - tr.az;
    const u = (tx * hpx + ty * hpy + tz * hpz) * invDet;
    if (u < 0 || u > 1) continue;
    const qx = ty * e1z - tz * e1y;
    const qy = tz * e1x - tx * e1z;
    const qz = tx * e1y - ty * e1x;
    const v = (rdx * qx + rdy * qy + rdz * qz) * invDet;
    if (v < 0 || u + v > 1) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) * invDet;
    if (t > EPS) hits++;
  }
  return (hits & 1) === 1;
}

function evalSdfSource(src: SdfSource, px: number, py: number, pz: number, smoothK = 0): number {
  let d = 1e6;
  if (src.tg && src.tg.tris.length > 0) {
    const r = findClosestTriangle(src.tg, px, py, pz);
    const inside = isInsideTriGrid(src.tg, px, py, pz);
    const md = inside ? -r.dist : r.dist;
    d = Math.min(d, md);
  }
  for (let i = 0; i < src.capsules.length; i++) {
    const c = src.capsules[i];
    const abx = c.bx - c.ax, aby = c.by - c.ay, abz = c.bz - c.az;
    const lenSq = abx * abx + aby * aby + abz * abz;
    const t = lenSq > 1e-9 ? Math.max(0, Math.min(1, ((px - c.ax) * abx + (py - c.ay) * aby + (pz - c.az) * abz) / lenSq)) : 0;
    const qx = c.ax + abx * t - px;
    const qy = c.ay + aby * t - py;
    const qz = c.az + abz * t - pz;
    const r = c.ra + (c.rb - c.ra) * t;
    const cd = Math.hypot(qx, qy, qz) - r;
    d = i === 0 && !src.tg ? cd : smin(d, cd, smoothK);
  }
  for (let i = 0; i < src.spheres.length; i++) {
    const s = src.spheres[i];
    const sd = Math.hypot(px - s.x, py - s.y, pz - s.z) - s.r;
    d = i === 0 && !src.tg && src.capsules.length === 0 ? sd : smin(d, sd, smoothK);
  }
  return d;
}

const CUBE_EDGES: readonly [number, number][] = [
  [0, 1], [2, 3], [4, 5], [6, 7],
  [0, 2], [1, 3], [4, 6], [5, 7],
  [0, 4], [1, 5], [2, 6], [3, 7],
];

/**
 * Naive Surface Nets isosurface extractor with optional Laplacian smoothing and box UVs.
 */
function extractSurfaceNets(
  field: Float32Array,
  nx: number, ny: number, nz: number,
  minX: number, minY: number, minZ: number,
  cell: number,
  smoothPasses = 1,
  flatShading = false,
  matName = 'SDFMesh',
  color = '#8b95a0'
): GeoSet {
  const idx = (x: number, y: number, z: number) => (z * ny + y) * nx + x;
  const cellVert = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cIdx = (x: number, y: number, z: number) => (z * (ny - 1) + y) * (nx - 1) + x;
  const verts: number[] = [];

  for (let z = 0; z < nz - 1; z++) {
    for (let y = 0; y < ny - 1; y++) {
      for (let x = 0; x < nx - 1; x++) {
        const vals = [
          field[idx(x, y, z)],
          field[idx(x + 1, y, z)],
          field[idx(x, y + 1, z)],
          field[idx(x + 1, y + 1, z)],
          field[idx(x, y, z + 1)],
          field[idx(x + 1, y, z + 1)],
          field[idx(x, y + 1, z + 1)],
          field[idx(x + 1, y + 1, z + 1)],
        ];
        let mask = 0;
        for (let c = 0; c < 8; c++) if (vals[c] < 0) mask |= 1 << c;
        if (mask === 0 || mask === 255) continue;

        let sx = 0, sy = 0, sz = 0, count = 0;
        for (let e = 0; e < 12; e++) {
          const [c0, c1] = CUBE_EDGES[e];
          const v0 = vals[c0], v1 = vals[c1];
          if ((v0 < 0) === (v1 < 0)) continue;
          const denom = v0 - v1;
          const t = Math.abs(denom) > 1e-8 ? Math.max(0, Math.min(1, v0 / denom)) : 0.5;
          const p0x = c0 & 1, p0y = (c0 >> 1) & 1, p0z = (c0 >> 2) & 1;
          const p1x = c1 & 1, p1y = (c1 >> 1) & 1, p1z = (c1 >> 2) & 1;
          sx += p0x + (p1x - p0x) * t;
          sy += p0y + (p1y - p0y) * t;
          sz += p0z + (p1z - p0z) * t;
          count++;
        }
        if (count === 0) continue;
        const vid = verts.length / 3;
        cellVert[cIdx(x, y, z)] = vid;
        verts.push(
          minX + (x + sx / count) * cell,
          minY + (y + sy / count) * cell,
          minZ + (z + sz / count) * cell
        );
      }
    }
  }

  const indices: number[] = [];
  const pushQuad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) {
      indices.push(a, c, b, a, d, c);
    } else {
      indices.push(a, b, c, a, c, d);
    }
  };

  // Emit quads for interior sign-changing edges (X, Y, Z)
  for (let z = 1; z < nz - 1; z++) {
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 0; x < nx - 1; x++) {
        const a = field[idx(x, y, z)] < 0;
        const b = field[idx(x + 1, y, z)] < 0;
        if (a !== b) {
          pushQuad(
            cellVert[cIdx(x, y - 1, z - 1)],
            cellVert[cIdx(x, y, z - 1)],
            cellVert[cIdx(x, y, z)],
            cellVert[cIdx(x, y - 1, z)],
            !a
          );
        }
      }
    }
  }
  for (let z = 1; z < nz - 1; z++) {
    for (let y = 0; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const a = field[idx(x, y, z)] < 0;
        const b = field[idx(x, y + 1, z)] < 0;
        if (a !== b) {
          pushQuad(
            cellVert[cIdx(x - 1, y, z - 1)],
            cellVert[cIdx(x - 1, y, z)],
            cellVert[cIdx(x, y, z)],
            cellVert[cIdx(x, y, z - 1)],
            !a
          );
        }
      }
    }
  }
  for (let z = 0; z < nz - 1; z++) {
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const a = field[idx(x, y, z)] < 0;
        const b = field[idx(x, y, z + 1)] < 0;
        if (a !== b) {
          pushQuad(
            cellVert[cIdx(x - 1, y - 1, z)],
            cellVert[cIdx(x, y - 1, z)],
            cellVert[cIdx(x, y, z)],
            cellVert[cIdx(x - 1, y, z)],
            !a
          );
        }
      }
    }
  }

  if (verts.length === 0 || indices.length === 0) return emptyGeoSet();

  const positions = new Float32Array(verts);
  const vc = positions.length / 3;
  const passes = Math.max(0, Math.min(6, Math.round(smoothPasses)));
  if (passes > 0) {
    const adj: number[][] = Array.from({ length: vc }, () => []);
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i], b = indices[i + 1], c = indices[i + 2];
      adj[a].push(b, c);
      adj[b].push(a, c);
      adj[c].push(a, b);
    }
    const tmp = new Float32Array(positions.length);
    for (let p = 0; p < passes; p++) {
      tmp.set(positions);
      for (let i = 0; i < vc; i++) {
        const nb = adj[i];
        if (nb.length === 0) continue;
        let sx = 0, sy = 0, sz = 0;
        for (let k = 0; k < nb.length; k++) {
          const ni = nb[k] * 3;
          sx += positions[ni];
          sy += positions[ni + 1];
          sz += positions[ni + 2];
        }
        const inv = 1 / nb.length;
        const o = i * 3;
        tmp[o] = positions[o] + (sx * inv - positions[o]) * 0.45;
        tmp[o + 1] = positions[o + 1] + (sy * inv - positions[o + 1]) * 0.45;
        tmp[o + 2] = positions[o + 2] + (sz * inv - positions[o + 2]) * 0.45;
      }
      positions.set(tmp);
    }
  }

  const mesh: GeoMesh = {
    positions,
    indices: new Uint32Array(indices),
    material: defaultMaterial(matName, color, { flatShading }),
    flatShading,
    attributes: {},
    partName: matName,
  };
  const norms = computeMeshNormals(mesh);

  // Box-projected UVs
  const uvs = new Float32Array(vc * 2);
  for (let i = 0; i < vc; i++) {
    const px = positions[i * 3], py = positions[i * 3 + 1], pz = positions[i * 3 + 2];
    const ax = Math.abs(norms[i * 3]), ay = Math.abs(norms[i * 3 + 1]), az = Math.abs(norms[i * 3 + 2]);
    if (ay >= ax && ay >= az) {
      uvs[i * 2] = px; uvs[i * 2 + 1] = pz;
    } else if (ax >= az) {
      uvs[i * 2] = pz; uvs[i * 2 + 1] = py;
    } else {
      uvs[i * 2] = px; uvs[i * 2 + 1] = py;
    }
  }
  mesh.uvs = uvs;

  return { ...emptyGeoSet(), meshes: [mesh] };
}

export function sdfBoolean(
  geoA: GeoSet,
  geoB: GeoSet,
  op: 'union' | 'difference' | 'intersect' = 'union',
  opts: { resolution?: number; smoothK?: number; smoothPasses?: number } = {}
): GeoSet {
  const sA = buildSdfSource(geoA, 1);
  const sB = buildSdfSource(geoB, 1);
  if (!sA.hasAny && !sB.hasAny) return emptyGeoSet();
  if (!sA.hasAny) return op === 'union' ? geoB : emptyGeoSet();
  if (!sB.hasAny) return op === 'intersect' ? emptyGeoSet() : geoA;

  const res = Math.max(12, Math.min(52, Math.round(opts.resolution ?? 26)));
  const k = Math.max(0, opts.smoothK ?? 0.08);
  const minX = op === 'difference' ? sA.minX : Math.min(sA.minX, sB.minX);
  const minY = op === 'difference' ? sA.minY : Math.min(sA.minY, sB.minY);
  const minZ = op === 'difference' ? sA.minZ : Math.min(sA.minZ, sB.minZ);
  const maxX = op === 'difference' ? sA.maxX : Math.max(sA.maxX, sB.maxX);
  const maxY = op === 'difference' ? sA.maxY : Math.max(sA.maxY, sB.maxY);
  const maxZ = op === 'difference' ? sA.maxZ : Math.max(sA.maxZ, sB.maxZ);

  const span = Math.max(0.2, maxX - minX, maxY - minY, maxZ - minZ);
  const cell = span / (res - 4);
  const pad = cell * 2 + k;
  const oMinX = minX - pad, oMinY = minY - pad, oMinZ = minZ - pad;
  const nx = Math.max(8, Math.min(56, Math.ceil((maxX - minX + pad * 2) / cell) + 1));
  const ny = Math.max(8, Math.min(56, Math.ceil((maxY - minY + pad * 2) / cell) + 1));
  const nz = Math.max(8, Math.min(56, Math.ceil((maxZ - minZ + pad * 2) / cell) + 1));

  const field = new Float32Array(nx * ny * nz);
  for (let z = 0; z < nz; z++) {
    const pz = oMinZ + z * cell;
    for (let y = 0; y < ny; y++) {
      const py = oMinY + y * cell;
      for (let x = 0; x < nx; x++) {
        const px = oMinX + x * cell;
        const da = evalSdfSource(sA, px, py, pz, k);
        const db = evalSdfSource(sB, px, py, pz, k);
        let d = da;
        if (op === 'union') d = smin(da, db, k);
        else if (op === 'difference') d = smax(da, -db, k);
        else d = smax(da, db, k);
        field[(z * ny + y) * nx + x] = d;
      }
    }
  }

  const baseColor = geoA.meshes[0]?.material?.color || '#8c96a4';
  return extractSurfaceNets(field, nx, ny, nz, oMinX, oMinY, oMinZ, cell, opts.smoothPasses ?? 1, false, 'Boolean', baseColor);
}

export function voxelRemesh(
  geo: GeoSet,
  opts: { resolution?: number; pointRadius?: number; smoothPasses?: number; flatShading?: boolean } = {}
): GeoSet {
  const src = buildSdfSource(geo, opts.pointRadius ?? 1);
  if (!src.hasAny) return emptyGeoSet();

  const res = Math.max(12, Math.min(52, Math.round(opts.resolution ?? 26)));
  const span = Math.max(0.2, src.maxX - src.minX, src.maxY - src.minY, src.maxZ - src.minZ);
  const cell = span / (res - 4);
  const pad = cell * 2;
  const oMinX = src.minX - pad, oMinY = src.minY - pad, oMinZ = src.minZ - pad;
  const nx = Math.max(8, Math.min(56, Math.ceil((src.maxX - src.minX + pad * 2) / cell) + 1));
  const ny = Math.max(8, Math.min(56, Math.ceil((src.maxY - src.minY + pad * 2) / cell) + 1));
  const nz = Math.max(8, Math.min(56, Math.ceil((src.maxZ - src.minZ + pad * 2) / cell) + 1));

  const field = new Float32Array(nx * ny * nz);
  field.fill(1e6);
  const blend = cell * 0.9;

  if (src.tg && src.tg.tris.length > 0) {
    for (let z = 0; z < nz; z++) {
      const pz = oMinZ + z * cell;
      for (let y = 0; y < ny; y++) {
        const py = oMinY + y * cell;
        const rowOff = (z * ny + y) * nx;
        for (let x = 0; x < nx; x++) {
          const px = oMinX + x * cell;
          const r = findClosestTriangle(src.tg, px, py, pz);
          const inside = isInsideTriGrid(src.tg, px, py, pz);
          field[rowOff + x] = inside ? -r.dist : r.dist;
        }
      }
    }
  }

  for (let i = 0; i < src.capsules.length; i++) {
    const c = src.capsules[i];
    const margin = Math.max(c.ra, c.rb) + blend + cell * 2.5;
    const x0 = Math.max(0, Math.floor((Math.min(c.ax, c.bx) - margin - oMinX) / cell));
    const x1 = Math.min(nx - 1, Math.ceil((Math.max(c.ax, c.bx) + margin - oMinX) / cell));
    const y0 = Math.max(0, Math.floor((Math.min(c.ay, c.by) - margin - oMinY) / cell));
    const y1 = Math.min(ny - 1, Math.ceil((Math.max(c.ay, c.by) + margin - oMinY) / cell));
    const z0 = Math.max(0, Math.floor((Math.min(c.az, c.bz) - margin - oMinZ) / cell));
    const z1 = Math.min(nz - 1, Math.ceil((Math.max(c.az, c.bz) + margin - oMinZ) / cell));
    const abx = c.bx - c.ax, aby = c.by - c.ay, abz = c.bz - c.az;
    const lenSq = abx * abx + aby * aby + abz * abz;
    for (let z = z0; z <= z1; z++) {
      const pz = oMinZ + z * cell;
      for (let y = y0; y <= y1; y++) {
        const py = oMinY + y * cell;
        const rowOff = (z * ny + y) * nx;
        for (let x = x0; x <= x1; x++) {
          const px = oMinX + x * cell;
          const t = lenSq > 1e-9 ? Math.max(0, Math.min(1, ((px - c.ax) * abx + (py - c.ay) * aby + (pz - c.az) * abz) / lenSq)) : 0;
          const qx = c.ax + abx * t - px;
          const qy = c.ay + aby * t - py;
          const qz = c.az + abz * t - pz;
          const r = c.ra + (c.rb - c.ra) * t;
          const cd = Math.hypot(qx, qy, qz) - r;
          const fi = rowOff + x;
          const cur = field[fi];
          field[fi] = cur >= 1e5 ? cd : smin(cur, cd, blend);
        }
      }
    }
  }

  for (let i = 0; i < src.spheres.length; i++) {
    const s = src.spheres[i];
    const margin = s.r + blend + cell * 2.5;
    const x0 = Math.max(0, Math.floor((s.x - margin - oMinX) / cell));
    const x1 = Math.min(nx - 1, Math.ceil((s.x + margin - oMinX) / cell));
    const y0 = Math.max(0, Math.floor((s.y - margin - oMinY) / cell));
    const y1 = Math.min(ny - 1, Math.ceil((s.y + margin - oMinY) / cell));
    const z0 = Math.max(0, Math.floor((s.z - margin - oMinZ) / cell));
    const z1 = Math.min(nz - 1, Math.ceil((s.z + margin - oMinZ) / cell));
    for (let z = z0; z <= z1; z++) {
      const dz = oMinZ + z * cell - s.z;
      for (let y = y0; y <= y1; y++) {
        const dy = oMinY + y * cell - s.y;
        const rowOff = (z * ny + y) * nx;
        for (let x = x0; x <= x1; x++) {
          const dx = oMinX + x * cell - s.x;
          const sd = Math.hypot(dx, dy, dz) - s.r;
          const fi = rowOff + x;
          const cur = field[fi];
          field[fi] = cur >= 1e5 ? sd : smin(cur, sd, blend);
        }
      }
    }
  }

  const baseColor = geo.meshes[0]?.material?.color || '#725238';
  return extractSurfaceNets(
    field,
    nx, ny, nz,
    oMinX, oMinY, oMinZ,
    cell,
    opts.smoothPasses ?? 2,
    Boolean(opts.flatShading),
    'Remesh',
    baseColor
  );
}

export type { GeoCurves, Vec3 };
