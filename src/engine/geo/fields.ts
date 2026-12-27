import * as THREE from 'three';
import type {
  FieldContext,
  FieldValueType,
  GeoField,
  GeoSocketType,
  RGBA,
  Vec3,
} from './types';

/* ---------------------------------------------------------- deterministic RNG */

export function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashInt(n: number): number {
  let x = n | 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = x ^ (x >>> 16);
  return x >>> 0;
}

export function hashFloat1(index: number, seed = 0): number {
  const h = hashInt((index * 374761393) ^ (Math.floor(seed * 1000) * 668265263));
  return h / 4294967296;
}

export function hashVec3(index: number, seed = 0): Vec3 {
  return [
    hashFloat1(index * 3 + 0, seed),
    hashFloat1(index * 3 + 1, seed + 17.31),
    hashFloat1(index * 3 + 2, seed + 47.93),
  ];
}

/* -------------------------------------------------------------- 3D Noise & Voronoi */

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function hash3(ix: number, iy: number, iz: number, seed: number): number {
  let h =
    Math.imul(ix, 374761393) ^
    Math.imul(iy, 668265263) ^
    Math.imul(iz, 2147483647) ^
    Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

const GRADS: readonly Vec3[] = [
  [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
  [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
  [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1],
  [1, 1, 0], [-1, 1, 0], [0, -1, 1], [0, -1, -1],
];

function gradDot(hash: number, x: number, y: number, z: number): number {
  const g = GRADS[hash & 15];
  return g[0] * x + g[1] * y + g[2] * z;
}

/** Smooth 3D gradient noise returning values roughly in [-1, 1]. */
export function noise3D(x: number, y: number, z: number, seed = 0): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const u = fade(fx);
  const v = fade(fy);
  const w = fade(fz);

  const n000 = gradDot(hash3(ix, iy, iz, seed), fx, fy, fz);
  const n100 = gradDot(hash3(ix + 1, iy, iz, seed), fx - 1, fy, fz);
  const n010 = gradDot(hash3(ix, iy + 1, iz, seed), fx, fy - 1, fz);
  const n110 = gradDot(hash3(ix + 1, iy + 1, iz, seed), fx - 1, fy - 1, fz);
  const n001 = gradDot(hash3(ix, iy, iz + 1, seed), fx, fy, fz - 1);
  const n101 = gradDot(hash3(ix + 1, iy, iz + 1, seed), fx - 1, fy, fz - 1);
  const n011 = gradDot(hash3(ix, iy + 1, iz + 1, seed), fx, fy - 1, fz - 1);
  const n111 = gradDot(hash3(ix + 1, iy + 1, iz + 1, seed), fx - 1, fy - 1, fz - 1);

  const nx00 = lerp(n000, n100, u);
  const nx10 = lerp(n010, n110, u);
  const nx01 = lerp(n001, n101, u);
  const nx11 = lerp(n011, n111, u);

  return lerp(lerp(nx00, nx10, v), lerp(nx01, nx11, v), w);
}

/** Multi-octave 3D FBM noise in [0, 1]. */
export function fbm3D(
  x: number,
  y: number,
  z: number,
  opts: {
    octaves?: number;
    roughness?: number;
    lacunarity?: number;
    seed?: number;
    mode?: 'fbm' | 'ridged' | 'billow';
  } = {}
): number {
  const octaves = Math.max(1, Math.min(8, Math.round(opts.octaves ?? 3)));
  const roughness = opts.roughness ?? 0.5;
  const lacunarity = opts.lacunarity ?? 2;
  const seed = Math.floor(opts.seed ?? 0);
  const mode = opts.mode ?? 'fbm';

  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;

  for (let i = 0; i < octaves; i++) {
    const raw = noise3D(x * freq, y * freq, z * freq, seed + i * 101);
    let val: number;
    if (mode === 'ridged') {
      val = 1 - Math.abs(raw);
      val = val * val;
    } else if (mode === 'billow') {
      val = Math.abs(raw);
    } else {
      val = raw * 0.5 + 0.5;
    }
    sum += val * amp;
    norm += amp;
    amp *= roughness;
    freq *= lacunarity;
  }

  return norm > 0 ? Math.max(0, Math.min(1, sum / norm)) : 0.5;
}

export function voronoi3D(
  x: number,
  y: number,
  z: number,
  opts: { randomness?: number; seed?: number } = {}
): { distance: number; edgeDistance: number; color: Vec3 } {
  const rand = Math.max(0, Math.min(1, opts.randomness ?? 1));
  const seed = Math.floor(opts.seed ?? 0);
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);

  let d1 = 1e9;
  let d2 = 1e9;
  let bestColor: Vec3 = [0.5, 0.5, 0.5];

  for (let dz = -1; dz <= 1; dz++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = ix + dx;
        const cy = iy + dy;
        const cz = iz + dz;
        const h1 = hash3(cx, cy, cz, seed);
        const h2 = hash3(cx, cy, cz, seed + 37);
        const h3 = hash3(cx, cy, cz, seed + 91);
        const px = cx + 0.5 + ((h1 / 4294967296) - 0.5) * rand;
        const py = cy + 0.5 + ((h2 / 4294967296) - 0.5) * rand;
        const pz = cz + 0.5 + ((h3 / 4294967296) - 0.5) * rand;
        const dist = Math.hypot(px - x, py - y, pz - z);
        if (dist < d1) {
          d2 = d1;
          d1 = dist;
          bestColor = [h1 / 4294967296, h2 / 4294967296, h3 / 4294967296];
        } else if (dist < d2) {
          d2 = dist;
        }
      }
    }
  }

  return { distance: d1, edgeDistance: Math.max(0, d2 - d1), color: bestColor };
}

/** Procedural 3D wave texture in [0, 1]. */
export function wave3D(
  x: number,
  y: number,
  z: number,
  opts: {
    mode?: 'bands' | 'rings';
    axis?: 'X' | 'Y' | 'Z' | 'diagonal';
    scale?: number;
    distortion?: number;
    detail?: number;
    seed?: number;
  } = {}
): number {
  const mode = opts.mode || 'bands';
  const axis = opts.axis || 'Y';
  const scale = opts.scale ?? 4;
  const distAmt = opts.distortion ?? 1.5;
  const oct = Math.max(1, Math.min(6, Math.round(opts.detail ?? 2)));
  const seed = Math.floor(opts.seed ?? 0);

  let coord = 0;
  if (mode === 'rings') {
    if (axis === 'X') coord = Math.hypot(y, z);
    else if (axis === 'Y') coord = Math.hypot(x, z);
    else if (axis === 'Z') coord = Math.hypot(x, y);
    else coord = Math.hypot(x, y, z);
  } else {
    if (axis === 'X') coord = x;
    else if (axis === 'Z') coord = z;
    else if (axis === 'diagonal') coord = (x + y + z) * 0.57735;
    else coord = y;
  }

  let phase = coord * scale * Math.PI * 2;
  if (distAmt !== 0) {
    phase += (fbm3D(x * 1.4, y * 1.4, z * 1.4, { octaves: oct, seed }) - 0.5) * distAmt * Math.PI * 2;
  }
  return Math.sin(phase) * 0.5 + 0.5;
}

/** Procedural 3D gradient texture in [0, 1]. */
export function gradient3D(
  x: number,
  y: number,
  z: number,
  opts: {
    mode?: 'linear' | 'spherical' | 'quadratic_sphere' | 'radial';
    center?: Vec3;
    radius?: number;
  } = {}
): number {
  const mode = opts.mode || 'linear';
  const c = opts.center || [0, 0, 0];
  const r = Math.max(1e-4, opts.radius ?? 1);
  const dx = (x - c[0]) / r;
  const dy = (y - c[1]) / r;
  const dz = (z - c[2]) / r;

  if (mode === 'spherical') {
    return Math.max(0, 1 - Math.hypot(dx, dy, dz));
  }
  if (mode === 'quadratic_sphere') {
    const t = Math.max(0, 1 - Math.hypot(dx, dy, dz));
    return t * t;
  }
  if (mode === 'radial') {
    const ang = Math.atan2(dz, dx) / (Math.PI * 2);
    return ang < 0 ? ang + 1 : ang;
  }
  return Math.max(0, Math.min(1, dy * 0.5 + 0.5));
}

/* --------------------------------------------------------------- Fields */

export function isField(v: any): v is GeoField {
  return Boolean(v && typeof v === 'object' && v.__field === true && typeof v.eval === 'function');
}

export function makeField<T>(valueType: FieldValueType, fn: (ctx: FieldContext) => T): GeoField<T> {
  return {
    __field: true,
    valueType,
    eval: fn,
  };
}

export function constField<T>(valueType: FieldValueType, value: T): GeoField<T> {
  return makeField(valueType, () => value);
}

export function defaultFieldContext(): FieldContext {
  return {
    index: 0,
    count: 1,
    position: [0, 0, 0],
    normal: [0, 1, 0],
    uv: [0, 0],
    splineFactor: 0,
    splineLength: 1,
    splineIndex: 0,
    instanceIndex: 0,
    id: 0,
  };
}

export function hexToRgba(hex: string): RGBA {
  if (typeof hex !== 'string') return [1, 1, 1, 1];
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [1, 1, 1, 1];
  let s = m[1];
  if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
  return [
    parseInt(s.slice(0, 2), 16) / 255,
    parseInt(s.slice(2, 4), 16) / 255,
    parseInt(s.slice(4, 6), 16) / 255,
    1,
  ];
}

export function rgbaToHex(c: RGBA | Vec3): string {
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  const h = (n: number) => clampByte(n).toString(16).padStart(2, '0');
  return `#${h(c[0])}${h(c[1])}${h(c[2])}`;
}

function asFloat(v: any, fallback = 0): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : fallback;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (Array.isArray(v)) {
    if (v.length >= 3) return (Number(v[0]) + Number(v[1]) + Number(v[2])) / 3 || 0;
    return Number(v[0]) || fallback;
  }
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function asVec3(v: any, fallback: Vec3 = [0, 0, 0]): Vec3 {
  if (Array.isArray(v)) {
    return [
      Number.isFinite(Number(v[0])) ? Number(v[0]) : fallback[0],
      Number.isFinite(Number(v[1])) ? Number(v[1]) : fallback[1],
      Number.isFinite(Number(v[2])) ? Number(v[2]) : fallback[2],
    ];
  }
  if (typeof v === 'number' && Number.isFinite(v)) return [v, v, v];
  if (typeof v === 'boolean') {
    const f = v ? 1 : 0;
    return [f, f, f];
  }
  if (typeof v === 'string' && v.startsWith('#')) {
    const c = hexToRgba(v);
    return [c[0], c[1], c[2]];
  }
  return [fallback[0], fallback[1], fallback[2]];
}

function asColor(v: any, fallback: RGBA = [1, 1, 1, 1]): RGBA {
  if (typeof v === 'string') return hexToRgba(v);
  if (Array.isArray(v)) {
    return [
      Number.isFinite(Number(v[0])) ? Number(v[0]) : fallback[0],
      Number.isFinite(Number(v[1])) ? Number(v[1]) : fallback[1],
      Number.isFinite(Number(v[2])) ? Number(v[2]) : fallback[2],
      v.length >= 4 && Number.isFinite(Number(v[3])) ? Number(v[3]) : 1,
    ];
  }
  if (typeof v === 'number' && Number.isFinite(v)) return [v, v, v, 1];
  if (typeof v === 'boolean') {
    const f = v ? 1 : 0;
    return [f, f, f, 1];
  }
  return [fallback[0], fallback[1], fallback[2], fallback[3]];
}

export function toFloatField(val: any, fallback = 0): GeoField<number> {
  if (isField(val)) {
    if (val.valueType === 'float') return val as GeoField<number>;
    return makeField('float', (ctx) => asFloat(val.eval(ctx), fallback));
  }
  const f = asFloat(val, fallback);
  return constField('float', f);
}

export function toIntField(val: any, fallback = 0): GeoField<number> {
  if (isField(val)) {
    return makeField('int', (ctx) => Math.round(asFloat(val.eval(ctx), fallback)));
  }
  return constField('int', Math.round(asFloat(val, fallback)));
}

export function toBoolField(val: any, fallback = false): GeoField<boolean> {
  if (isField(val)) {
    if (val.valueType === 'bool') return val as GeoField<boolean>;
    return makeField('bool', (ctx) => {
      const r = val.eval(ctx);
      if (typeof r === 'boolean') return r;
      return asFloat(r, fallback ? 1 : 0) > 0.5;
    });
  }
  const b = typeof val === 'boolean' ? val : val === undefined || val === null ? fallback : asFloat(val, fallback ? 1 : 0) > 0.5;
  return constField('bool', b);
}

export function toVec3Field(val: any, fallback: Vec3 = [0, 0, 0]): GeoField<Vec3> {
  if (isField(val)) {
    if (val.valueType === 'vector') return val as GeoField<Vec3>;
    return makeField('vector', (ctx) => asVec3(val.eval(ctx), fallback));
  }
  const v = asVec3(val, fallback);
  return constField('vector', v);
}

export function toColorField(val: any, fallback: RGBA = [1, 1, 1, 1]): GeoField<RGBA> {
  if (isField(val)) {
    if (val.valueType === 'color') return val as GeoField<RGBA>;
    return makeField('color', (ctx) => asColor(val.eval(ctx), fallback));
  }
  const c = asColor(val, fallback);
  return constField('color', c);
}

export function evalConstantFloat(val: any, fallback = 0): number {
  return toFloatField(val, fallback).eval(defaultFieldContext());
}

export function evalConstantInt(val: any, fallback = 0): number {
  return toIntField(val, fallback).eval(defaultFieldContext());
}

export function evalConstantBool(val: any, fallback = false): boolean {
  return toBoolField(val, fallback).eval(defaultFieldContext());
}

export function evalConstantVec3(val: any, fallback: Vec3 = [0, 0, 0]): Vec3 {
  return toVec3Field(val, fallback).eval(defaultFieldContext());
}

export function evalConstantColor(val: any, fallback: RGBA = [1, 1, 1, 1]): RGBA {
  return toColorField(val, fallback).eval(defaultFieldContext());
}

/* ----------------------------------------------------- Socket Compatibility */

const NUMERIC_VALUE_SOCKETS = new Set<GeoSocketType>(['float', 'int', 'bool', 'vector', 'color']);

export function areSocketTypesCompatible(src: GeoSocketType, dst: GeoSocketType): boolean {
  if (src === 'any' || dst === 'any') return true;
  if (src === dst) return true;
  if ((src === 'image' && dst === 'texture') || (src === 'texture' && dst === 'image')) return true;
  if (NUMERIC_VALUE_SOCKETS.has(src) && NUMERIC_VALUE_SOCKETS.has(dst)) return true;
  return false;
}

/* --------------------------------------------------------- Rotation Helpers */

const _tmpV1 = new THREE.Vector3();
const _tmpV2 = new THREE.Vector3();
const _tmpQ1 = new THREE.Quaternion();
const _tmpQ2 = new THREE.Quaternion();
const _tmpE1 = new THREE.Euler(0, 0, 0, 'XYZ');
const _tmpE2 = new THREE.Euler(0, 0, 0, 'XYZ');

export function alignEulerToVector(
  axis: 'X' | 'Y' | 'Z',
  dir: Vec3,
  pivot: 'auto' | 'X' | 'Y' | 'Z' = 'auto',
  factor = 1
): Vec3 {
  const len = Math.hypot(dir[0], dir[1], dir[2]);
  if (len < 1e-6 || factor <= 0) return [0, 0, 0];
  _tmpV2.set(dir[0] / len, dir[1] / len, dir[2] / len);
  if (axis === 'X') _tmpV1.set(1, 0, 0);
  else if (axis === 'Z') _tmpV1.set(0, 0, 1);
  else _tmpV1.set(0, 1, 0);

  void pivot;
  _tmpQ1.setFromUnitVectors(_tmpV1, _tmpV2);
  if (factor < 1) {
    _tmpQ2.identity();
    _tmpQ1.slerp(_tmpQ2, 1 - Math.max(0, Math.min(1, factor)));
  }
  _tmpE1.setFromQuaternion(_tmpQ1, 'XYZ');
  return [_tmpE1.x, _tmpE1.y, _tmpE1.z];
}

export function composeEulers(a: Vec3, b: Vec3): Vec3 {
  _tmpE1.set(a[0], a[1], a[2], 'XYZ');
  _tmpE2.set(b[0], b[1], b[2], 'XYZ');
  _tmpQ1.setFromEuler(_tmpE1);
  _tmpQ2.setFromEuler(_tmpE2);
  _tmpQ1.multiply(_tmpQ2);
  _tmpE1.setFromQuaternion(_tmpQ1, 'XYZ');
  return [_tmpE1.x, _tmpE1.y, _tmpE1.z];
}
