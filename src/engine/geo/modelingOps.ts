import * as THREE from 'three';
import { constField, defaultFieldContext, makeField, toBoolField, toColorField, toFloatField } from './fields';
import { bufferGeoToGeoMesh, computeMeshNormals, defaultMaterial, realizeInstances } from './meshOps';
import {
  cloneGeoSet,
  emptyGeoSet,
  type FieldContext,
  type GeoCurveSpline,
  type GeoField,
  type GeoInstanceItem,
  type GeoMesh,
  type GeoSet,
  type Vec3,
} from './types';

/* ----------------------------------------------------------- New Primitives */

export function makeUVSphereMesh(radius = 0.75, segs = 24, rings = 16): GeoSet {
  const g = new THREE.SphereGeometry(
    Math.max(0.01, radius),
    Math.max(4, Math.min(64, Math.round(segs))),
    Math.max(3, Math.min(48, Math.round(rings)))
  );
  const mesh = bufferGeoToGeoMesh(g, defaultMaterial('UVSphere', '#9aa3ad'), undefined, 'UVSphere');
  g.dispose();
  return { ...emptyGeoSet(), meshes: [mesh] };
}

export function makeTorusMesh(majorRadius = 0.8, minorRadius = 0.25, majorSegs = 24, minorSegs = 12): GeoSet {
  const g = new THREE.TorusGeometry(
    Math.max(0.05, majorRadius),
    Math.max(0.01, minorRadius),
    Math.max(4, Math.min(48, Math.round(minorSegs))),
    Math.max(6, Math.min(64, Math.round(majorSegs)))
  );
  g.rotateX(Math.PI / 2);
  const mesh = bufferGeoToGeoMesh(g, defaultMaterial('Torus', '#9aa3ad'), undefined, 'Torus');
  g.dispose();
  return { ...emptyGeoSet(), meshes: [mesh] };
}

export function makeCurveStar(points = 5, outerRadius = 0.45, innerRadius = 0.22, twistDeg = 0): GeoSet {
  const count = Math.max(3, Math.min(24, Math.round(points))) * 2;
  const pts = new Float32Array(count * 3);
  const radii = new Float32Array(count).fill(1);
  const tilts = new Float32Array(count).fill(0);
  const twistRad = (twistDeg * Math.PI) / 180;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + twistRad;
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    pts[i * 3] = Math.cos(a) * r;
    pts[i * 3 + 1] = 0;
    pts[i * 3 + 2] = Math.sin(a) * r;
  }
  return {
    ...emptyGeoSet(),
    curves: { splines: [{ points: pts, radii, tilts, closed: true }], attributes: {} },
  };
}

export function makeCurveArc(radius = 1.6, startDeg = 0, sweepDeg = 180, resolution = 24): GeoSet {
  const n = Math.max(3, Math.min(256, Math.round(resolution)));
  const a0 = (startDeg * Math.PI) / 180;
  const sw = (sweepDeg * Math.PI) / 180;
  const pts = new Float32Array(n * 3);
  const radii = new Float32Array(n).fill(1);
  const tilts = new Float32Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const a = a0 + sw * t;
    pts[i * 3] = Math.cos(a) * radius;
    pts[i * 3 + 1] = Math.sin(a) * radius;
    pts[i * 3 + 2] = 0;
  }
  return {
    ...emptyGeoSet(),
    curves: { splines: [{ points: pts, radii, tilts, closed: false }], attributes: {} },
  };
}

export function makePointsGrid(cx = 4, cy = 1, cz = 4, sx = 4, sy = 2, sz = 4): GeoSet {
  const nx = Math.max(1, Math.min(32, Math.round(cx)));
  const ny = Math.max(1, Math.min(32, Math.round(cy)));
  const nz = Math.max(1, Math.min(32, Math.round(cz)));
  const total = Math.min(4096, nx * ny * nz);
  const positions = new Float32Array(total * 3);
  const normals = new Float32Array(total * 3);
  const rotations = new Float32Array(total * 3);
  const scales = new Float32Array(total * 3);
  const radii = new Float32Array(total);
  const ids = new Int32Array(total);

  let k = 0;
  for (let z = 0; z < nz && k < total; z++) {
    const pz = nz > 1 ? ((z / (nz - 1)) - 0.5) * sz : 0;
    for (let y = 0; y < ny && k < total; y++) {
      const py = ny > 1 ? (y / (ny - 1)) * sy : 0;
      for (let x = 0; x < nx && k < total; x++, k++) {
        const px = nx > 1 ? ((x / (nx - 1)) - 0.5) * sx : 0;
        positions[k * 3] = px;
        positions[k * 3 + 1] = py;
        positions[k * 3 + 2] = pz;
        normals[k * 3 + 1] = 1;
        scales[k * 3] = 1;
        scales[k * 3 + 1] = 1;
        scales[k * 3 + 2] = 1;
        radii[k] = 0.08;
        ids[k] = k;
      }
    }
  }
  return {
    ...emptyGeoSet(),
    points: { positions, normals, rotations, scales, radii, ids, attributes: {} },
  };
}

/* ----------------------------------------------------- Modifiers & Topology */

function deformPoint(
  x: number, y: number, z: number,
  mode: 'twist' | 'bend' | 'taper' | 'stretch',
  axis: 'X' | 'Y' | 'Z',
  factor: number,
  minA: number, maxA: number
): Vec3 {
  const span = Math.max(1e-4, maxA - minA);
  let u = x, v = y, w = z;
  if (axis === 'X') { u = y; v = x; w = z; }
  else if (axis === 'Z') { u = x; v = z; w = y; }
  const t = (v - minA) / span; // 0..1 along deform axis
  const tc = t - 0.5;

  if (mode === 'twist') {
    const ang = factor * t;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const nu = u * ca - w * sa;
    const nw = u * sa + w * ca;
    u = nu; w = nw;
  } else if (mode === 'bend') {
    if (Math.abs(factor) > 1e-4) {
      const ang = factor * tc;
      const rad = span / factor;
      const r2 = rad - u;
      u = rad - r2 * Math.cos(ang);
      v = (minA + maxA) * 0.5 + r2 * Math.sin(ang);
    }
  } else if (mode === 'taper') {
    const s = Math.max(0.05, 1 + factor * (t - 0.5));
    u *= s;
    w *= s;
  } else {
    // stretch preserves rough volume
    const s = 1 + factor * Math.sin(t * Math.PI);
    const inv = 1 / Math.sqrt(Math.max(0.15, s));
    u *= inv;
    w *= inv;
    v = minA + t * span * (1 + factor * 0.35);
  }

  if (axis === 'X') return [v, u, w];
  if (axis === 'Z') return [u, w, v];
  return [u, v, w];
}

export function simpleDeformGeoSet(
  geo: GeoSet,
  mode: 'twist' | 'bend' | 'taper' | 'stretch' = 'twist',
  axis: 'X' | 'Y' | 'Z' = 'Y',
  factor = 1.0
): GeoSet {
  const out = cloneGeoSet(geo);
  const ai = axis === 'X' ? 0 : axis === 'Z' ? 2 : 1;
  let minA = Infinity, maxA = -Infinity;
  const scan = (arr: Float32Array) => {
    for (let i = ai; i < arr.length; i += 3) {
      if (arr[i] < minA) minA = arr[i];
      if (arr[i] > maxA) maxA = arr[i];
    }
  };
  for (const m of out.meshes) scan(m.positions);
  if (out.curves) for (const sp of out.curves.splines) scan(sp.points);
  if (out.points) scan(out.points.positions);
  if (!Number.isFinite(minA)) return out;

  for (const m of out.meshes) {
    const vc = m.positions.length / 3;
    for (let i = 0; i < vc; i++) {
      const p = deformPoint(m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2], mode, axis, factor, minA, maxA);
      m.positions[i * 3] = p[0]; m.positions[i * 3 + 1] = p[1]; m.positions[i * 3 + 2] = p[2];
    }
    computeMeshNormals(m);
  }
  if (out.curves) {
    for (const sp of out.curves.splines) {
      const n = sp.points.length / 3;
      for (let i = 0; i < n; i++) {
        const p = deformPoint(sp.points[i * 3], sp.points[i * 3 + 1], sp.points[i * 3 + 2], mode, axis, factor, minA, maxA);
        sp.points[i * 3] = p[0]; sp.points[i * 3 + 1] = p[1]; sp.points[i * 3 + 2] = p[2];
      }
    }
  }
  if (out.points) {
    const n = out.points.positions.length / 3;
    for (let i = 0; i < n; i++) {
      const p = deformPoint(out.points.positions[i * 3], out.points.positions[i * 3 + 1], out.points.positions[i * 3 + 2], mode, axis, factor, minA, maxA);
      out.points.positions[i * 3] = p[0]; out.points.positions[i * 3 + 1] = p[1]; out.points.positions[i * 3 + 2] = p[2];
    }
  }
  return out;
}

export function solidifyGeoSet(geo: GeoSet, thickness = 0.08, offset = -1): GeoSet {
  const out = cloneGeoSet(geo);
  for (let mi = 0; mi < out.meshes.length; mi++) {
    const m = out.meshes[mi];
    const norms = m.normals || computeMeshNormals(m);
    const vc = m.positions.length / 3;
    const tc = Math.floor(m.indices.length / 3);
    if (vc === 0 || tc === 0) continue;

    const frontShift = thickness * (offset + 1) * 0.5;
    const backShift = thickness * (offset - 1) * 0.5;

    const positions = new Float32Array(vc * 2 * 3);
    const uvs = m.uvs ? new Float32Array(vc * 2 * 2) : undefined;
    for (let i = 0; i < vc; i++) {
      const o = i * 3;
      const nx = norms[o], ny = norms[o + 1], nz = norms[o + 2];
      positions[o] = m.positions[o] + nx * frontShift;
      positions[o + 1] = m.positions[o + 1] + ny * frontShift;
      positions[o + 2] = m.positions[o + 2] + nz * frontShift;
      const bo = (vc + i) * 3;
      positions[bo] = m.positions[o] + nx * backShift;
      positions[bo + 1] = m.positions[o + 1] + ny * backShift;
      positions[bo + 2] = m.positions[o + 2] + nz * backShift;
      if (uvs && m.uvs) {
        uvs[i * 2] = m.uvs[i * 2]; uvs[i * 2 + 1] = m.uvs[i * 2 + 1];
        uvs[(vc + i) * 2] = m.uvs[i * 2]; uvs[(vc + i) * 2 + 1] = m.uvs[i * 2 + 1];
      }
    }

    // Track directed edges to stitch boundary rim quads
    const edgeCount = new Map<string, { a: number; b: number; count: number }>();
    const addEdge = (a: number, b: number) => {
      const revKey = `${b}_${a}`;
      const rev = edgeCount.get(revKey);
      if (rev) {
        rev.count++;
      } else {
        const key = `${a}_${b}`;
        const cur = edgeCount.get(key);
        if (cur) cur.count++;
        else edgeCount.set(key, { a, b, count: 1 });
      }
    };

    const indices: number[] = [];
    for (let t = 0; t < tc; t++) {
      const a = m.indices[t * 3], b = m.indices[t * 3 + 1], c = m.indices[t * 3 + 2];
      indices.push(a, b, c);
      indices.push(vc + a, vc + c, vc + b);
      addEdge(a, b); addEdge(b, c); addEdge(c, a);
    }
    for (const e of edgeCount.values()) {
      if (e.count === 1) {
        indices.push(e.a, vc + e.a, vc + e.b, e.a, vc + e.b, e.b);
      }
    }

    const nm: GeoMesh = {
      ...m,
      positions,
      uvs,
      colors: undefined,
      indices: new Uint32Array(indices),
      attributes: {},
    };
    computeMeshNormals(nm);
    out.meshes[mi] = nm;
  }
  return out;
}

export function scaleElementsGeoSet(geo: GeoSet, selectionVal: any, scaleVal: any): GeoSet {
  const out = cloneGeoSet(geo);
  const selF = selectionVal === undefined ? constField('bool', true) : toBoolField(selectionVal, true);
  const sclF = toFloatField(scaleVal, 0.85);

  for (let mi = 0; mi < out.meshes.length; mi++) {
    const m = out.meshes[mi];
    const tc = Math.floor(m.indices.length / 3);
    const posOut = new Float32Array(tc * 3 * 3);
    const uvOut = m.uvs ? new Float32Array(tc * 3 * 2) : undefined;
    const colOut = m.colors ? new Float32Array(tc * 3 * 3) : undefined;
    const idxOut = new Uint32Array(tc * 3);

    for (let t = 0; t < tc; t++) {
      const i0 = m.indices[t * 3], i1 = m.indices[t * 3 + 1], i2 = m.indices[t * 3 + 2];
      const cx = (m.positions[i0 * 3] + m.positions[i1 * 3] + m.positions[i2 * 3]) / 3;
      const cy = (m.positions[i0 * 3 + 1] + m.positions[i1 * 3 + 1] + m.positions[i2 * 3 + 1]) / 3;
      const cz = (m.positions[i0 * 3 + 2] + m.positions[i1 * 3 + 2] + m.positions[i2 * 3 + 2]) / 3;
      const ctx: FieldContext = {
        index: t,
        count: tc,
        position: [cx, cy, cz],
        normal: m.normals ? [m.normals[i0 * 3], m.normals[i0 * 3 + 1], m.normals[i0 * 3 + 2]] : [0, 1, 0],
        uv: m.uvs ? [m.uvs[i0 * 2], m.uvs[i0 * 2 + 1]] : [0, 0],
      };
      const s = selF.eval(ctx) ? sclF.eval(ctx) : 1;
      const verts = [i0, i1, i2];
      for (let k = 0; k < 3; k++) {
        const vi = verts[k];
        const oi = t * 3 + k;
        posOut[oi * 3] = cx + (m.positions[vi * 3] - cx) * s;
        posOut[oi * 3 + 1] = cy + (m.positions[vi * 3 + 1] - cy) * s;
        posOut[oi * 3 + 2] = cz + (m.positions[vi * 3 + 2] - cz) * s;
        if (uvOut && m.uvs) {
          uvOut[oi * 2] = m.uvs[vi * 2];
          uvOut[oi * 2 + 1] = m.uvs[vi * 2 + 1];
        }
        if (colOut && m.colors) {
          colOut[oi * 3] = m.colors[vi * 3];
          colOut[oi * 3 + 1] = m.colors[vi * 3 + 1];
          colOut[oi * 3 + 2] = m.colors[vi * 3 + 2];
        }
        idxOut[oi] = oi;
      }
    }
    const nm: GeoMesh = {
      ...m,
      positions: posOut,
      uvs: uvOut,
      colors: colOut,
      indices: idxOut,
      attributes: {},
    };
    computeMeshNormals(nm);
    out.meshes[mi] = nm;
  }
  return out;
}

export function flipFacesGeoSet(geo: GeoSet): GeoSet {
  const out = cloneGeoSet(geo);
  for (const m of out.meshes) {
    for (let i = 0; i < m.indices.length; i += 3) {
      const tmp = m.indices[i + 1];
      m.indices[i + 1] = m.indices[i + 2];
      m.indices[i + 2] = tmp;
    }
    computeMeshNormals(m);
  }
  return out;
}

/**
 * Pure-TS 3D incremental Convex Hull (capped at 600 points for real-time speed).
 */
export function convexHullGeoSet(geo: GeoSet): GeoSet {
  const realized = realizeInstances(geo);
  const rawPts: Vec3[] = [];
  for (const m of realized.meshes) {
    for (let i = 0; i < m.positions.length; i += 3) {
      rawPts.push([m.positions[i], m.positions[i + 1], m.positions[i + 2]]);
    }
  }
  if (realized.curves) {
    for (const sp of realized.curves.splines) {
      for (let i = 0; i < sp.points.length; i += 3) {
        rawPts.push([sp.points[i], sp.points[i + 1], sp.points[i + 2]]);
      }
    }
  }
  if (realized.points) {
    for (let i = 0; i < realized.points.positions.length; i += 3) {
      rawPts.push([realized.points.positions[i], realized.points.positions[i + 1], realized.points.positions[i + 2]]);
    }
  }
  if (rawPts.length < 4) return emptyGeoSet();

  // Deduplicate / subsample if large
  const stride = rawPts.length > 600 ? Math.ceil(rawPts.length / 600) : 1;
  const pts: THREE.Vector3[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < rawPts.length; i += stride) {
    const p = rawPts[i];
    const k = `${Math.round(p[0] * 1000)}_${Math.round(p[1] * 1000)}_${Math.round(p[2] * 1000)}`;
    if (!seen.has(k)) {
      seen.add(k);
      pts.push(new THREE.Vector3(p[0], p[1], p[2]));
    }
  }
  if (pts.length < 4) return emptyGeoSet();

  // Pick initial tetrahedron with largest volume
  let i0 = 0;
  for (let i = 1; i < pts.length; i++) if (pts[i].x < pts[i0].x) i0 = i;
  let i1 = 0, maxD = -1;
  for (let i = 0; i < pts.length; i++) {
    const d = pts[i].distanceToSquared(pts[i0]);
    if (d > maxD) { maxD = d; i1 = i; }
  }
  const line = new THREE.Line3(pts[i0], pts[i1]);
  const tmp = new THREE.Vector3();
  let i2 = -1; maxD = -1;
  for (let i = 0; i < pts.length; i++) {
    if (i === i0 || i === i1) continue;
    line.closestPointToPoint(pts[i], false, tmp);
    const d = tmp.distanceToSquared(pts[i]);
    if (d > maxD) { maxD = d; i2 = i; }
  }
  if (i2 < 0 || maxD < 1e-10) return emptyGeoSet();
  const tri0 = new THREE.Plane().setFromCoplanarPoints(pts[i0], pts[i1], pts[i2]);
  let i3 = -1; maxD = -1;
  for (let i = 0; i < pts.length; i++) {
    if (i === i0 || i === i1 || i === i2) continue;
    const d = Math.abs(tri0.distanceToPoint(pts[i]));
    if (d > maxD) { maxD = d; i3 = i; }
  }
  if (i3 < 0 || maxD < 1e-6) return emptyGeoSet();

  const center = new THREE.Vector3().add(pts[i0]).add(pts[i1]).add(pts[i2]).add(pts[i3]).multiplyScalar(0.25);

  interface HullFace { a: number; b: number; c: number; n: THREE.Vector3; d: number }
  const makeFace = (a: number, b: number, c: number): HullFace => {
    const e1 = pts[b].clone().sub(pts[a]);
    const e2 = pts[c].clone().sub(pts[a]);
    const n = e1.cross(e2).normalize();
    let d = n.dot(pts[a]);
    if (n.dot(center) - d > 0) {
      n.negate();
      d = -d;
      return { a, b: c, c: b, n, d };
    }
    return { a, b, c, n, d };
  };

  let faces: HullFace[] = [
    makeFace(i0, i1, i2),
    makeFace(i0, i1, i3),
    makeFace(i1, i2, i3),
    makeFace(i2, i0, i3),
  ];

  const EPS = 1e-5;
  for (let pi = 0; pi < pts.length; pi++) {
    if (pi === i0 || pi === i1 || pi === i2 || pi === i3) continue;
    const p = pts[pi];
    const visible: HullFace[] = [];
    const kept: HullFace[] = [];
    for (const f of faces) {
      if (f.n.dot(p) - f.d > EPS) visible.push(f);
      else kept.push(f);
    }
    if (visible.length === 0) continue;

    // Horizon edges: directed edges appearing exactly once among visible faces
    const edgeMap = new Map<string, [number, number]>();
    const toggle = (u: number, v: number) => {
      const rev = `${v}_${u}`;
      if (edgeMap.has(rev)) edgeMap.delete(rev);
      else edgeMap.set(`${u}_${v}`, [u, v]);
    };
    for (const f of visible) {
      toggle(f.a, f.b); toggle(f.b, f.c); toggle(f.c, f.a);
    }
    for (const [u, v] of edgeMap.values()) {
      kept.push(makeFace(u, v, pi));
    }
    faces = kept;
  }

  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  for (let fi = 0; fi < faces.length; fi++) {
    const f = faces[fi];
    const base = fi * 3;
    const verts = [pts[f.a], pts[f.b], pts[f.c]];
    for (const v of verts) {
      pos.push(v.x, v.y, v.z);
      uvs.push(v.x + v.z, v.y);
    }
    idx.push(base, base + 1, base + 2);
  }
  const mesh: GeoMesh = {
    positions: new Float32Array(pos),
    uvs: new Float32Array(uvs),
    indices: new Uint32Array(idx),
    material: defaultMaterial('ConvexHull', '#9ca3af', { flatShading: true }),
    flatShading: true,
    attributes: {},
    partName: 'ConvexHull',
  };
  computeMeshNormals(mesh);
  return { ...emptyGeoSet(), meshes: [mesh] };
}

export function arrayDuplicateGeoSet(
  geo: GeoSet,
  mode: 'linear' | 'radial' = 'linear',
  count = 4,
  offset: Vec3 = [1.5, 0, 0],
  rotDeg: Vec3 = [0, 0, 0],
  scaleStep = 1.0,
  radius = 2.0,
  axis: 'X' | 'Y' | 'Z' = 'Y'
): GeoSet {
  const n = Math.max(1, Math.min(256, Math.round(count)));
  const instances: GeoInstanceItem[] = [];
  const rx = (rotDeg[0] * Math.PI) / 180;
  const ry = (rotDeg[1] * Math.PI) / 180;
  const rz = (rotDeg[2] * Math.PI) / 180;

  for (let i = 0; i < n; i++) {
    const s = Math.pow(Math.max(0.05, scaleStep), i);
    if (mode === 'radial') {
      const a = (i / n) * Math.PI * 2;
      let p: Vec3 = [Math.cos(a) * radius, 0, Math.sin(a) * radius];
      let r: Vec3 = [0, -a, 0];
      if (axis === 'X') { p = [0, Math.cos(a) * radius, Math.sin(a) * radius]; r = [a, 0, 0]; }
      else if (axis === 'Z') { p = [Math.cos(a) * radius, Math.sin(a) * radius, 0]; r = [0, 0, a]; }
      instances.push({
        geo,
        position: [p[0] + offset[0] * i, p[1] + offset[1] * i, p[2] + offset[2] * i],
        rotation: [r[0] + rx * i, r[1] + ry * i, r[2] + rz * i],
        scale: [s, s, s],
        id: i,
      });
    } else {
      instances.push({
        geo,
        position: [offset[0] * i, offset[1] * i, offset[2] * i],
        rotation: [rx * i, ry * i, rz * i],
        scale: [s, s, s],
        id: i,
      });
    }
  }
  return { ...emptyGeoSet(), instances };
}

/* --------------------------------------------------------------- Curve Tools */

export function trimCurveGeoSet(geo: GeoSet, startF = 0, endF = 1): GeoSet {
  if (!geo.curves || geo.curves.splines.length === 0) return geo;
  const f0 = Math.max(0, Math.min(1, startF));
  const f1 = Math.max(0, Math.min(1, endF));
  const lo = Math.min(f0, f1);
  const hi = Math.max(f0, f1);
  if (hi - lo < 1e-4) return emptyGeoSet();

  const out = cloneGeoSet(geo);
  const nextSplines: GeoCurveSpline[] = [];
  for (const sp of out.curves!.splines) {
    const n = sp.points.length / 3;
    if (n < 2) continue;
    const cum = new Float32Array(n);
    for (let i = 1; i < n; i++) {
      cum[i] = cum[i - 1] + Math.hypot(
        sp.points[i * 3] - sp.points[(i - 1) * 3],
        sp.points[i * 3 + 1] - sp.points[(i - 1) * 3 + 1],
        sp.points[i * 3 + 2] - sp.points[(i - 1) * 3 + 2]
      );
    }
    const len = cum[n - 1];
    if (len < 1e-6) continue;
    const sampleAt = (d: number): { p: Vec3; r: number; t: number } => {
      let s = 0;
      while (s < n - 2 && cum[s + 1] < d) s++;
      const l = cum[s + 1] - cum[s];
      const u = l > 1e-8 ? Math.max(0, Math.min(1, (d - cum[s]) / l)) : 0;
      return {
        p: [
          sp.points[s * 3] + (sp.points[(s + 1) * 3] - sp.points[s * 3]) * u,
          sp.points[s * 3 + 1] + (sp.points[(s + 1) * 3 + 1] - sp.points[s * 3 + 1]) * u,
          sp.points[s * 3 + 2] + (sp.points[(s + 1) * 3 + 2] - sp.points[s * 3 + 2]) * u,
        ],
        r: sp.radii[s] + (sp.radii[s + 1] - sp.radii[s]) * u,
        t: sp.tilts[s] + (sp.tilts[s + 1] - sp.tilts[s]) * u,
      };
    };

    const dStart = lo * len;
    const dEnd = hi * len;
    const pts: number[] = [];
    const rads: number[] = [];
    const tilts: number[] = [];

    const a = sampleAt(dStart);
    pts.push(...a.p); rads.push(a.r); tilts.push(a.t);
    for (let i = 0; i < n; i++) {
      if (cum[i] > dStart + 1e-5 && cum[i] < dEnd - 1e-5) {
        pts.push(sp.points[i * 3], sp.points[i * 3 + 1], sp.points[i * 3 + 2]);
        rads.push(sp.radii[i]);
        tilts.push(sp.tilts[i]);
      }
    }
    const b = sampleAt(dEnd);
    pts.push(...b.p); rads.push(b.r); tilts.push(b.t);

    nextSplines.push({
      points: new Float32Array(pts),
      radii: new Float32Array(rads),
      tilts: new Float32Array(tilts),
      closed: false,
    });
  }
  out.curves = { splines: nextSplines, attributes: out.curves!.attributes };
  return out;
}

export function smoothCurveGeoSet(geo: GeoSet, iterations = 2): GeoSet {
  if (!geo.curves || geo.curves.splines.length === 0) return geo;
  const iters = Math.max(1, Math.min(5, Math.round(iterations)));
  const out = cloneGeoSet(geo);

  for (let si = 0; si < out.curves!.splines.length; si++) {
    let sp = out.curves!.splines[si];
    for (let it = 0; it < iters; it++) {
      const n = sp.points.length / 3;
      if (n < 3 || n > 256) break;
      const pts: number[] = [];
      const rads: number[] = [];
      const tilts: number[] = [];
      if (!sp.closed) {
        pts.push(sp.points[0], sp.points[1], sp.points[2]);
        rads.push(sp.radii[0]);
        tilts.push(sp.tilts[0]);
      }
      const segs = sp.closed ? n : n - 1;
      for (let i = 0; i < segs; i++) {
        const j = (i + 1) % n;
        for (const [w0, w1] of [[0.75, 0.25], [0.25, 0.75]] as const) {
          pts.push(
            sp.points[i * 3] * w0 + sp.points[j * 3] * w1,
            sp.points[i * 3 + 1] * w0 + sp.points[j * 3 + 1] * w1,
            sp.points[i * 3 + 2] * w0 + sp.points[j * 3 + 2] * w1
          );
          rads.push(sp.radii[i] * w0 + sp.radii[j] * w1);
          tilts.push(sp.tilts[i] * w0 + sp.tilts[j] * w1);
        }
      }
      if (!sp.closed) {
        const l = n - 1;
        pts.push(sp.points[l * 3], sp.points[l * 3 + 1], sp.points[l * 3 + 2]);
        rads.push(sp.radii[l]);
        tilts.push(sp.tilts[l]);
      }
      sp = { points: new Float32Array(pts), radii: new Float32Array(rads), tilts: new Float32Array(tilts), closed: sp.closed };
    }
    out.curves!.splines[si] = sp;
  }
  return out;
}

/* ------------------------------------------- Vertex Colors, UVs & Attributes */

const _tmpColor = new THREE.Color();

export function setVertexColorGeoSet(
  geo: GeoSet,
  selectionVal: any,
  colorVal: any,
  blendMode: 'replace' | 'mix' | 'multiply' | 'add' = 'replace',
  factorVal: any = 1
): GeoSet {
  const out = cloneGeoSet(geo);
  const selF = selectionVal === undefined ? constField('bool', true) : toBoolField(selectionVal, true);
  const colF = toColorField(colorVal, [1, 1, 1, 1]);
  const facF = toFloatField(factorVal, 1);

  for (const m of out.meshes) {
    const vc = m.positions.length / 3;
    const norms = m.normals || computeMeshNormals(m);
    const colors = m.colors && m.colors.length === vc * 3 ? new Float32Array(m.colors) : new Float32Array(vc * 3).fill(1);
    if (!m.colors) {
      // Seed from existing material base color in linear space
      _tmpColor.set(m.material.color || '#ffffff');
      for (let i = 0; i < vc; i++) {
        colors[i * 3] = _tmpColor.r;
        colors[i * 3 + 1] = _tmpColor.g;
        colors[i * 3 + 2] = _tmpColor.b;
      }
    }

    for (let i = 0; i < vc; i++) {
      const ctx: FieldContext = {
        index: i,
        count: vc,
        position: [m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]],
        normal: [norms[i * 3], norms[i * 3 + 1], norms[i * 3 + 2]],
        uv: m.uvs ? [m.uvs[i * 2], m.uvs[i * 2 + 1]] : [0, 0],
        attributes: m.attributes,
      };
      if (!selF.eval(ctx)) continue;
      const c = colF.eval(ctx);
      const f = Math.max(0, Math.min(1, facF.eval(ctx)));
      // Convert sRGB field color -> linear RGB for Three.js vertexColors
      _tmpColor.setRGB(
        Math.max(0, Math.min(1, c[0])),
        Math.max(0, Math.min(1, c[1])),
        Math.max(0, Math.min(1, c[2])),
        THREE.SRGBColorSpace
      );
      const br = colors[i * 3], bg = colors[i * 3 + 1], bb = colors[i * 3 + 2];
      let nr = _tmpColor.r, ng = _tmpColor.g, nb = _tmpColor.b;
      if (blendMode === 'mix') {
        nr = br * (1 - f) + nr * f;
        ng = bg * (1 - f) + ng * f;
        nb = bb * (1 - f) + nb * f;
      } else if (blendMode === 'multiply') {
        nr = br * (1 - f + f * nr);
        ng = bg * (1 - f + f * ng);
        nb = bb * (1 - f + f * nb);
      } else if (blendMode === 'add') {
        nr = br + nr * f;
        ng = bg + ng * f;
        nb = bb + nb * f;
      }
      colors[i * 3] = nr;
      colors[i * 3 + 1] = ng;
      colors[i * 3 + 2] = nb;
    }

    m.colors = colors;
    m.material = { ...m.material, id: `${m.material.id}_vc`, color: '#ffffff', vertexColors: true };
  }
  return out;
}

export function uvProjectGeoSet(
  geo: GeoSet,
  projection: 'box' | 'planar_y' | 'planar_z' | 'cylindrical' | 'spherical' = 'box',
  scale = 1,
  offsetU = 0,
  offsetV = 0
): GeoSet {
  const out = cloneGeoSet(geo);
  for (const m of out.meshes) {
    const vc = m.positions.length / 3;
    const norms = m.normals || computeMeshNormals(m);
    const uvs = new Float32Array(vc * 2);
    for (let i = 0; i < vc; i++) {
      const px = m.positions[i * 3], py = m.positions[i * 3 + 1], pz = m.positions[i * 3 + 2];
      let u = 0, v = 0;
      if (projection === 'planar_y') {
        u = px; v = pz;
      } else if (projection === 'planar_z') {
        u = px; v = py;
      } else if (projection === 'cylindrical') {
        u = Math.atan2(pz, px) / (Math.PI * 2) + 0.5;
        v = py;
      } else if (projection === 'spherical') {
        const l = Math.hypot(px, py, pz) || 1;
        u = Math.atan2(pz, px) / (Math.PI * 2) + 0.5;
        v = Math.asin(Math.max(-1, Math.min(1, py / l))) / Math.PI + 0.5;
      } else {
        const ax = Math.abs(norms[i * 3]), ay = Math.abs(norms[i * 3 + 1]), az = Math.abs(norms[i * 3 + 2]);
        if (ay >= ax && ay >= az) { u = px; v = pz; }
        else if (ax >= az) { u = pz; v = py; }
        else { u = px; v = py; }
      }
      uvs[i * 2] = u * scale + offsetU;
      uvs[i * 2 + 1] = v * scale + offsetV;
    }
    m.uvs = uvs;
  }
  return out;
}

export function computeAttributeStatistic(
  geo: GeoSet,
  attrVal: any
): { min: number; max: number; mean: number; range: number } {
  const f = toFloatField(attrVal, 0);
  let min = Infinity, max = -Infinity, sum = 0, count = 0;

  for (const m of geo.meshes) {
    const vc = m.positions.length / 3;
    for (let i = 0; i < vc; i++) {
      const v = f.eval({
        index: i,
        count: vc,
        position: [m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]],
        normal: m.normals ? [m.normals[i * 3], m.normals[i * 3 + 1], m.normals[i * 3 + 2]] : [0, 1, 0],
        uv: m.uvs ? [m.uvs[i * 2], m.uvs[i * 2 + 1]] : [0, 0],
        attributes: m.attributes,
      });
      if (!Number.isFinite(v)) continue;
      if (v < min) min = v;
      if (v > max) max = v;
      sum += v;
      count++;
    }
  }
  if (geo.points) {
    const n = geo.points.positions.length / 3;
    for (let i = 0; i < n; i++) {
      const v = f.eval({
        index: i,
        count: n,
        position: [geo.points.positions[i * 3], geo.points.positions[i * 3 + 1], geo.points.positions[i * 3 + 2]],
        normal: [geo.points.normals[i * 3], geo.points.normals[i * 3 + 1], geo.points.normals[i * 3 + 2]],
        uv: [0, 0],
        id: geo.points.ids[i],
        attributes: geo.points.attributes,
      });
      if (!Number.isFinite(v)) continue;
      if (v < min) min = v;
      if (v > max) max = v;
      sum += v;
      count++;
    }
  }
  if (count === 0 || !Number.isFinite(min)) return { min: 0, max: 0, mean: 0, range: 0 };
  return { min, max, mean: sum / count, range: max - min };
}

export function captureAttributeGeoSet(
  geo: GeoSet,
  attrVal: any,
  key: string
): { geometry: GeoSet; field: GeoField<number> } {
  const out = cloneGeoSet(geo);
  const f = toFloatField(attrVal, 0);
  for (const m of out.meshes) {
    const vc = m.positions.length / 3;
    const arr = new Float32Array(vc);
    for (let i = 0; i < vc; i++) {
      arr[i] = f.eval({
        index: i,
        count: vc,
        position: [m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]],
        normal: m.normals ? [m.normals[i * 3], m.normals[i * 3 + 1], m.normals[i * 3 + 2]] : [0, 1, 0],
        uv: m.uvs ? [m.uvs[i * 2], m.uvs[i * 2 + 1]] : [0, 0],
        attributes: m.attributes,
      });
    }
    m.attributes[key] = arr;
  }
  if (out.points) {
    const n = out.points.positions.length / 3;
    const arr = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      arr[i] = f.eval({
        index: i,
        count: n,
        position: [out.points.positions[i * 3], out.points.positions[i * 3 + 1], out.points.positions[i * 3 + 2]],
        normal: [out.points.normals[i * 3], out.points.normals[i * 3 + 1], out.points.normals[i * 3 + 2]],
        uv: [0, 0],
        id: out.points.ids[i],
        attributes: out.points.attributes,
      });
    }
    out.points.attributes[key] = arr;
  }
  const field = makeField<number>('float', (ctx) => {
    const arr = ctx.attributes?.[key];
    return arr && ctx.index < arr.length ? arr[ctx.index] : f.eval(ctx);
  });
  void defaultFieldContext;
  return { geometry: out, field };
}
