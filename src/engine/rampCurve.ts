/**
 * Shared data for the Texture Maker's inline widgets: curves and gradients.
 *
 * Both are stored in a node's params as compact JSON strings (params are
 * `number | string`), so saved graphs, groups, undo and Godot export need no
 * schema change:
 *   curve:    "[[0,0],[0.5,0.6],[1,1]]"            points (x, y) in 0..1
 *   gradient: "[[0,\"#112211\"],[1,\"#aacc66\"]]"   stops (pos, hex color)
 *
 * Shaders get them as baked lookup tables (LUT_N entries) via `{ fv }` and
 * `{ v3v }` uniforms, so one GLSL helper serves every node.
 */

export type CurvePoint = [number, number];
/** Gradient stop: [pos 0..1, "#rrggbb"] or [pos 0..1, "#rrggbb", alpha 0..1]. */
export type GradientStop = [number, string] | [number, string, number];

export const LUT_N = 64;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export const DEFAULT_CURVE = '[[0,0],[1,1]]';

export function parseCurve(src: unknown): CurvePoint[] {
  let pts: CurvePoint[] = [];
  try {
    const raw = typeof src === 'string' ? JSON.parse(src) : src;
    if (Array.isArray(raw)) {
      pts = raw
        .filter((p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(+p[0]) && Number.isFinite(+p[1]))
        .map((p) => [clamp01(+p[0]), clamp01(+p[1])] as CurvePoint);
    }
  } catch {
    /* fall through to default */
  }
  if (pts.length < 2) pts = [[0, 0], [1, 1]];
  pts.sort((a, b) => a[0] - b[0]);
  return pts;
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;
export function serializeCurve(pts: CurvePoint[]): string {
  return JSON.stringify(pts.map(([x, y]) => [r3(x), r3(y)]));
}

/**
 * Monotone cubic (Fritsch-Carlson) through the points: smooth, but never
 * overshoots 0..1 or wiggles between points. Flat outside the end points.
 */
export function makeCurveFn(pts: CurvePoint[]): (x: number) => number {
  const n = pts.length;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = xs[i + 1] - xs[i];
    d.push(dx > 1e-6 ? (ys[i + 1] - ys[i]) / dx : 0);
  }
  const m: number[] = new Array(n).fill(0);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  return (x: number) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    if (h < 1e-6) return ys[i + 1];
    const t = (x - xs[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    const v =
      (2 * t3 - 3 * t2 + 1) * ys[i] +
      (t3 - 2 * t2 + t) * h * m[i] +
      (-2 * t3 + 3 * t2) * ys[i + 1] +
      (t3 - t2) * h * m[i + 1];
    return clamp01(v);
  };
}

export function isIdentityCurve(src: unknown): boolean {
  const pts = parseCurve(src);
  return pts.every(([x, y]) => Math.abs(x - y) < 1e-3) && pts[0][0] <= 1e-3 && pts[pts.length - 1][0] >= 1 - 1e-3;
}

/**
 * A density curve (how many items per unit along 0..1) as an inverse-CDF LUT:
 * feed evenly spaced t through it and items bunch where the curve is high.
 */
export function densityLut(src: unknown, n = LUT_N): number[] {
  const f = makeCurveFn(parseCurve(src));
  const M = 256;
  const cdf = [0];
  for (let i = 1; i <= M; i++) {
    const a = Math.max(0.02, f((i - 1) / M));
    const b = Math.max(0.02, f(i / M));
    cdf.push(cdf[i - 1] + (a + b) / 2);
  }
  const total = cdf[M];
  const out: number[] = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const target = (i / (n - 1)) * total;
    while (j < M - 1 && cdf[j + 1] < target) j++;
    const span = cdf[j + 1] - cdf[j];
    out.push(clamp01((j + (span > 1e-9 ? (target - cdf[j]) / span : 0)) / M));
  }
  return out;
}

export function curveLut(src: unknown, n = LUT_N): number[] {
  const f = makeCurveFn(parseCurve(src));
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(f(i / (n - 1)));
  return out;
}

export const CURVE_PRESETS: Array<{ id: string; label: string; value: string }> = [
  { id: 'linear', label: 'Linear', value: '[[0,0],[1,1]]' },
  { id: 'scurve', label: 'S-curve (contrast)', value: '[[0,0],[0.25,0.15],[0.75,0.85],[1,1]]' },
  { id: 'easein', label: 'Ease in (darken)', value: '[[0,0],[0.5,0.22],[1,1]]' },
  { id: 'easeout', label: 'Ease out (brighten)', value: '[[0,0],[0.5,0.78],[1,1]]' },
  { id: 'invert', label: 'Invert', value: '[[0,1],[1,0]]' },
  { id: 'bell', label: 'Bell (peak middle)', value: '[[0,0],[0.5,1],[1,0]]' },
  { id: 'steps', label: 'Terraces', value: '[[0,0],[0.3,0.33],[0.36,0.33],[0.63,0.66],[0.7,0.66],[1,1]]' },
  { id: 'leaf', label: 'Leaf profile', value: '[[0,0],[0.18,0.62],[0.45,0.95],[0.75,0.7],[1,0]]' },
];

/* ------------------------------------------------------------------ gradients */

export const DEFAULT_GRADIENT = '[[0,"#000000"],[1,"#ffffff"]]';

const HEX_RE = /^#?([0-9a-f]{6})$/i;
export function hexToRgb(v: unknown): [number, number, number] {
  const m = HEX_RE.exec(String(v || ''));
  if (!m) return [0.5, 0.5, 0.5];
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export function rgbToHex(c: number[]): string {
  return (
    '#' +
    c
      .slice(0, 3)
      .map((v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0'))
      .join('')
  );
}
export function stopAlpha(s: GradientStop): number {
  return s.length >= 3 && Number.isFinite(s[2]) ? clamp01(s[2]!) : 1;
}

export function parseGradient(src: unknown): GradientStop[] {
  let stops: GradientStop[] = [];
  try {
    const raw = typeof src === 'string' ? JSON.parse(src) : src;
    if (Array.isArray(raw)) {
      stops = raw
        .filter((s) => Array.isArray(s) && s.length >= 2 && Number.isFinite(+s[0]) && HEX_RE.test(String(s[1])))
        .map((s) => {
          const pos = clamp01(+s[0]);
          const col = '#' + HEX_RE.exec(String(s[1]))![1].toLowerCase();
          const a = s.length >= 3 && Number.isFinite(+s[2]) ? clamp01(+s[2]) : 1;
          return a < 0.999 ? ([pos, col, a] as GradientStop) : ([pos, col] as GradientStop);
        });
    }
  } catch {
    /* fall through */
  }
  if (stops.length === 0) stops = parseGradient(DEFAULT_GRADIENT);
  if (stops.length === 1) {
    const a = stopAlpha(stops[0]);
    stops = [stops[0], a < 0.999 ? [1, stops[0][1], a] : [1, stops[0][1]]];
  }
  stops.sort((a, b) => a[0] - b[0]);
  return stops;
}

export function serializeGradient(stops: GradientStop[]): string {
  return JSON.stringify(
    stops.map((s) => {
      const a = stopAlpha(s);
      return a < 0.999 ? [r3(s[0]), s[1], r3(a)] : [r3(s[0]), s[1]];
    })
  );
}

export type GradientInterp = 'linear' | 'smooth' | 'step';

export function sampleGradientRgba(
  stops: GradientStop[],
  t: number,
  interp: GradientInterp = 'linear'
): [number, number, number, number] {
  const x = clamp01(t);
  if (x <= stops[0][0]) {
    const c = hexToRgb(stops[0][1]);
    return [c[0], c[1], c[2], stopAlpha(stops[0])];
  }
  const last = stops[stops.length - 1];
  if (x >= last[0]) {
    const c = hexToRgb(last[1]);
    return [c[0], c[1], c[2], stopAlpha(last)];
  }
  let i = 0;
  while (i < stops.length - 2 && x > stops[i + 1][0]) i++;
  const a = stops[i];
  const b = stops[i + 1];
  const span = b[0] - a[0];
  let f = span > 1e-6 ? (x - a[0]) / span : 1;
  if (interp === 'smooth') f = f * f * (3 - 2 * f);
  else if (interp === 'step') f = f < 1 ? 0 : 1;
  const ca = hexToRgb(a[1]);
  const cb = hexToRgb(b[1]);
  const aa = stopAlpha(a);
  const ab = stopAlpha(b);
  return [
    ca[0] + (cb[0] - ca[0]) * f,
    ca[1] + (cb[1] - ca[1]) * f,
    ca[2] + (cb[2] - ca[2]) * f,
    aa + (ab - aa) * f,
  ];
}

export function sampleGradient(stops: GradientStop[], t: number, interp: GradientInterp = 'linear'): [number, number, number] {
  const c = sampleGradientRgba(stops, t, interp);
  return [c[0], c[1], c[2]];
}

/** Flat rgb triplets, n entries. */
export function gradientLut(src: unknown, interp: GradientInterp = 'linear', n = LUT_N): number[] {
  const stops = parseGradient(src);
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(...sampleGradient(stops, i / (n - 1), interp));
  return out;
}

/** Flat rgba quadruplets, n entries. */
export function gradientLutRgba(src: unknown, interp: GradientInterp = 'linear', n = LUT_N): number[] {
  const stops = parseGradient(src);
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(...sampleGradientRgba(stops, i / (n - 1), interp));
  return out;
}

export function stopToCssRgba(s: GradientStop): string {
  const [r, g, b] = hexToRgb(s[1]);
  const a = stopAlpha(s);
  return `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${r3(a)})`;
}

export function gradientCss(src: unknown): string {
  const stops = parseGradient(src);
  return `linear-gradient(90deg, ${stops.map((s) => `${stopToCssRgba(s)} ${(s[0] * 100).toFixed(1)}%`).join(', ')})`;
}

export const GRADIENT_PRESETS: Array<{ id: string; label: string; value: string }> = [
  { id: 'gray', label: 'Black to white', value: DEFAULT_GRADIENT },
  { id: 'fade_white', label: 'Fade to transparent (white)', value: '[[0,"#ffffff",1],[1,"#ffffff",0]]' },
  { id: 'fade_soft', label: 'Soft alpha mask (0 → 1 → 0)', value: '[[0,"#ffffff",0],[0.5,"#ffffff",1],[1,"#ffffff",0]]' },
  { id: 'foliage', label: 'Foliage greens', value: '[[0,"#161914"],[0.33,"#3d5c28"],[0.67,"#71993e"],[1,"#bed47b"]]' },
  { id: 'grass_blade', label: 'Grass blade (root → tip)', value: '[[0,"#1d3614",1],[0.45,"#4a7d28",1],[0.85,"#98c44d",1],[1,"#d5cf7a",0.85]]' },
  { id: 'season', label: 'Seasons (green, autumn, dead)', value: '[[0,"#4f8a2a"],[0.3,"#8fa83a"],[0.5,"#d9a62b"],[0.68,"#c4521e"],[0.85,"#7a3b1c"],[1,"#5e4a33"]]' },
  { id: 'autumn', label: 'Autumn', value: '[[0,"#5a1f0e"],[0.35,"#a8341a"],[0.7,"#e08a1f"],[1,"#f4cf5a"]]' },
  { id: 'bark', label: 'Bark', value: '[[0,"#1c130c"],[0.5,"#4f3a28"],[1,"#9a8166"]]' },
  { id: 'rock', label: 'Rock', value: '[[0,"#2a2a2c"],[0.55,"#6c6a66"],[1,"#b8b3a8"]]' },
  { id: 'soil', label: 'Soil', value: '[[0,"#21160e"],[0.5,"#5c4128"],[1,"#8f7552"]]' },
  { id: 'flower', label: 'Flower (pink)', value: '[[0,"#7a1747"],[0.6,"#e0569a"],[1,"#fde3ef"]]' },
  { id: 'heat', label: 'Heat', value: '[[0,"#000000"],[0.4,"#8a1a00"],[0.75,"#ffa000"],[1,"#ffffe0"]]' },
];

/** GLSL helpers for baked LUTs; include once per shader that needs them. */
export const GLSL_LUT = `
float lutF(float lut[${LUT_N}], float x) {
  float t = clamp(x, 0.0, 1.0) * float(${LUT_N - 1});
  int i = int(min(floor(t), float(${LUT_N - 2})));
  return mix(lut[i], lut[i + 1], t - float(i));
}
vec3 lutC(vec3 lut[${LUT_N}], float x) {
  float t = clamp(x, 0.0, 1.0) * float(${LUT_N - 1});
  int i = int(min(floor(t), float(${LUT_N - 2})));
  return mix(lut[i], lut[i + 1], t - float(i));
}
vec4 lutC4(vec4 lut[${LUT_N}], float x) {
  float t = clamp(x, 0.0, 1.0) * float(${LUT_N - 1});
  int i = int(min(floor(t), float(${LUT_N - 2})));
  return mix(lut[i], lut[i + 1], t - float(i));
}
`;
