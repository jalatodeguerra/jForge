/**
 * Extra Texture Maker nodes (brainstorm batch). Each node is data-driven:
 * a def, a fragment shader and a uniform builder, so the evaluator only needs
 * one generic branch for all of them. The shaders run on WebGL2 only; the CPU
 * fallback passes the first input through (see textureGraph.ts).
 *
 * Multi-output nodes (PBR Split, Gradient Split) have no shader: they declare
 * `portTypes` and are expanded into real nodes (see expandMultiOutputNodes).
 */
import type { TextureNodeDef, TextureNodeType } from './types';
import { FOLIAGE_NODES } from './textureNodesFoliage';
import { DEFAULT_CURVE, GLSL_LUT, curveLut, serializeCurve } from './rampCurve';
import { NEW_NODES } from './textureNodesNew';
import { SURFACE_NODES } from './surfaceNodes';
import { TILING_NODES } from './textureNodesTiling';

/** Curves node saves from before the curve widget: outputs at x = 0, .25, .5, .75, 1. */
function legacyCurve(p: Record<string, number | string>): string {
  if (!['p0', 'p25', 'p50', 'p75', 'p100'].some((k) => k in p)) return DEFAULT_CURVE;
  const d = [0, 0.25, 0.5, 0.75, 1];
  return serializeCurve(['p0', 'p25', 'p50', 'p75', 'p100'].map((k, i) => [d[i], num(p, k, d[i])]));
}

export type UniformValue = number | { i: number } | number[] | { fv: number[] } | { table: number[]; width?: number } | { v4v: number[] };

export interface ExtraNodeSpec {
  def: TextureNodeDef;
  /** Fragment shader (omit for pure expansion nodes). */
  fs?: string;
  /** Sampler uniform name per input port (u_has_<port> is set to 0/1 too). */
  samplers?: Array<[uniform: string, port: string]>;
  uniforms?: (p: Record<string, number | string>) => Record<string, UniformValue>;
}

const num = (p: Record<string, number | string>, k: string, d: number): number => {
  const n = Number(p[k]);
  return Number.isFinite(n) ? n : d;
};
const str = (p: Record<string, number | string>, k: string, d: string): string =>
  typeof p[k] === 'string' ? (p[k] as string) : d;
const hex = (v: unknown): number[] => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(v || ''));
  if (!m) return [0.5, 0.5, 0.5];
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

const HEAD = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform float u_size;
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
vec3 rgb2hsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  float e = 1.0e-10;
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
}
vec3 hsv2rgb(vec3 c) {
  vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
  vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
  return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}
`;

/**
 * Shared "distance to the nearest pixel of the opposite alpha state" search,
 * in pixels, capped at maxR. Ring/angle sampling, so it is an approximation
 * (thin features narrower than the ring spacing can be missed).
 */
const NEAREST_OPP = `
float nearestOpposite(sampler2D tex, vec2 uv, bool inside, float thr, float maxR) {
  float best = 1.0e9;
  for (int r = 1; r <= 12; r++) {
    float d = maxR * float(r) / 12.0;
    for (int k = 0; k < 16; k++) {
      float a = float(k) * 0.39269908 + float(r) * 0.2;
      vec2 o = vec2(cos(a), sin(a)) * d / u_size;
      bool sIn = texture(tex, uv + o).a >= thr;
      if (sIn != inside) best = min(best, d);
    }
    if (best < 1.0e8) break;
  }
  return best;
}
`;

const FS_OUTLINE = `${HEAD}${NEAREST_OPP}
uniform sampler2D u_in;
uniform float u_width;
uniform int u_pos; // 0 outside, 1 inside, 2 centered
uniform vec3 u_color;
uniform float u_opacity;
uniform float u_thr;
void main() {
  vec4 c = texture(u_in, v_uv);
  float rad = max(1.0, u_width * u_size / 256.0);
  bool inside = c.a >= u_thr;
  float reach = u_pos == 2 ? rad * 0.5 : rad;
  float stroke = 0.0;
  if ((u_pos == 0 && !inside) || (u_pos == 1 && inside) || u_pos == 2) {
    float d = nearestOpposite(u_in, v_uv, inside, u_thr, reach);
    stroke = 1.0 - smoothstep(reach - 1.0, reach, d);
  }
  float sa = stroke * u_opacity;
  float outA = sa + c.a * (1.0 - sa);
  vec3 rgb = outA > 1.0e-4 ? (u_color * sa + c.rgb * c.a * (1.0 - sa)) / outA : c.rgb;
  outColor = vec4(clamp(rgb, 0.0, 1.0), clamp(outA, 0.0, 1.0));
}
`;

const FS_DILATE = `${HEAD}
uniform sampler2D u_in;
uniform int u_mode; // 0 dilate, 1 erode
uniform float u_radius;
void main() {
  vec4 c = texture(u_in, v_uv);
  float rad = max(1.0, u_radius * u_size / 256.0);
  float bestA = c.a;
  vec3 bestRgb = c.rgb;
  for (int r = 1; r <= 8; r++) {
    float d = rad * float(r) / 8.0;
    for (int k = 0; k < 16; k++) {
      float a = float(k) * 0.39269908 + float(r) * 0.3;
      vec4 s = texture(u_in, v_uv + vec2(cos(a), sin(a)) * d / u_size);
      if (u_mode == 0) {
        if (s.a > bestA + 1.0e-4) { bestA = s.a; bestRgb = s.rgb; }
      } else {
        bestA = min(bestA, s.a);
      }
    }
  }
  outColor = vec4(bestRgb, bestA);
}
`;

const FS_EDGE_FALLOFF = `${HEAD}${NEAREST_OPP}
uniform sampler2D u_in;
uniform float u_width;
uniform float u_strength;
uniform float u_power;
uniform int u_mode; // 0 tint, 1 fade alpha
uniform vec3 u_color;
void main() {
  vec4 c = texture(u_in, v_uv);
  float rad = max(1.0, u_width * u_size / 256.0);
  float f = 0.0;
  if (c.a >= 0.5) {
    float d = nearestOpposite(u_in, v_uv, true, 0.5, rad);
    float t = clamp(d / rad, 0.0, 1.0);
    f = pow(1.0 - t, max(0.1, u_power)) * u_strength;
  }
  f = clamp(f, 0.0, 1.0);
  if (u_mode == 0) outColor = vec4(mix(c.rgb, u_color, f), c.a);
  else outColor = vec4(c.rgb, c.a * (1.0 - f));
}
`;

const FS_TRANSLUCENCY = `${HEAD}
uniform sampler2D u_in;
uniform sampler2D u_height;
uniform int u_has_height;
uniform vec3 u_tint;
uniform float u_strength;
uniform float u_vein;
uniform float u_power;
void main() {
  vec4 c = texture(u_in, v_uv);
  float l = pow(clamp(luma(c.rgb), 0.0, 1.0), max(0.1, u_power));
  float veinMask = 1.0;
  if (u_has_height == 1) {
    float h = luma(texture(u_height, v_uv).rgb);
    veinMask = clamp(1.0 - u_vein * (h - 0.5) * 2.0, 0.0, 1.5);
  }
  vec3 t = u_tint * (0.35 + 0.65 * l) * veinMask * u_strength;
  outColor = vec4(clamp(t, 0.0, 1.0), c.a);
}
`;

const FS_COLOR_VARIATION = `${HEAD}
uniform sampler2D u_in;
uniform sampler2D u_id;
uniform int u_has_id;
uniform float u_hue;
uniform float u_sat;
uniform float u_val;
uniform float u_cells;
uniform float u_seed;
vec3 rnd3(float x) {
  return fract(sin(vec3(x * 127.1 + u_seed * 3.7, x * 269.5 + u_seed * 1.3, x * 419.2 + u_seed * 5.1)) * 43758.5453);
}
void main() {
  vec4 c = texture(u_in, v_uv);
  float key;
  if (u_has_id == 1) {
    key = luma(texture(u_id, v_uv).rgb) * 255.0;
  } else {
    vec2 cell = floor(fract(v_uv) * u_cells);
    key = cell.x * 13.0 + cell.y * 71.0 + 1.0;
  }
  vec3 r = rnd3(key) - 0.5;
  vec3 hsv = rgb2hsv(c.rgb);
  hsv.x = fract(hsv.x + r.x * 2.0 * u_hue);
  hsv.y = clamp(hsv.y * (1.0 + r.y * 2.0 * u_sat), 0.0, 1.0);
  hsv.z = clamp(hsv.z * (1.0 + r.z * 2.0 * u_val), 0.0, 1.0);
  outColor = vec4(hsv2rgb(hsv), c.a);
}
`;

const FS_MOSS_DIRT = `${HEAD}
uniform sampler2D u_ao;
uniform sampler2D u_curv;
uniform sampler2D u_noise;
uniform int u_has_ao;
uniform int u_has_curv;
uniform int u_has_noise;
uniform int u_mode; // 0 dirt (cavities), 1 moss (convex / exposed)
uniform float u_amount;
uniform float u_thr;
uniform float u_soft;
uniform float u_wAo;
uniform float u_wCurv;
uniform float u_wNoise;
void main() {
  float v = 0.0;
  float wsum = 0.0001;
  if (u_has_ao == 1) {
    float ao = luma(texture(u_ao, v_uv).rgb);
    v += (u_mode == 0 ? 1.0 - ao : ao) * u_wAo;
    wsum += u_wAo;
  }
  if (u_has_curv == 1) {
    float cv = luma(texture(u_curv, v_uv).rgb);
    v += (u_mode == 0 ? 1.0 - cv : cv) * u_wCurv;
    wsum += u_wCurv;
  }
  if (u_has_noise == 1) {
    float n = luma(texture(u_noise, v_uv).rgb);
    v += n * u_wNoise;
    wsum += u_wNoise;
  }
  v = v / wsum + (u_amount - 0.5);
  float m = smoothstep(u_thr - u_soft, u_thr + u_soft, v);
  outColor = vec4(vec3(m), 1.0);
}
`;

const FS_THRESHOLD = `${HEAD}
uniform sampler2D u_in;
uniform int u_mode; // 0 threshold (luma), 1 quantize (per channel)
uniform float u_level;
uniform float u_soft;
uniform float u_steps;
void main() {
  vec4 c = texture(u_in, v_uv);
  if (u_mode == 0) {
    float m = smoothstep(u_level - u_soft, u_level + u_soft + 1.0e-5, luma(c.rgb));
    outColor = vec4(vec3(m), c.a);
  } else {
    float s = max(2.0, u_steps) - 1.0;
    outColor = vec4(floor(c.rgb * s + 0.5) / s, c.a);
  }
}
`;

const FS_CURVES = `${HEAD}${GLSL_LUT}
uniform sampler2D u_in;
uniform highp sampler2D u_curve;
uniform int u_chan; // 0 rgb, 1 r, 2 g, 3 b, 4 alpha, 5 luminance
void main() {
  vec4 c = texture(u_in, v_uv);
  if (u_chan == 0) c.rgb = vec3(lutF(u_curve, c.r), lutF(u_curve, c.g), lutF(u_curve, c.b));
  else if (u_chan == 1) c.r = lutF(u_curve, c.r);
  else if (u_chan == 2) c.g = lutF(u_curve, c.g);
  else if (u_chan == 3) c.b = lutF(u_curve, c.b);
  else if (u_chan == 4) c.a = lutF(u_curve, c.a);
  else {
    float l = luma(c.rgb);
    float nl = lutF(u_curve, l);
    c.rgb = l > 1.0e-4 ? c.rgb * (nl / l) : vec3(nl);
  }
  outColor = clamp(c, 0.0, 1.0);
}
`;

const FS_MASK_SELECT = `${HEAD}
uniform sampler2D u_in;
uniform int u_mode; // 0 luma, 1 hue, 2 saturation
uniform float u_center;
uniform float u_range;
uniform float u_soft;
uniform int u_invert;
void main() {
  vec4 c = texture(u_in, v_uv);
  float v;
  float d;
  if (u_mode == 0) { v = luma(c.rgb); d = abs(v - u_center); }
  else if (u_mode == 1) {
    v = rgb2hsv(c.rgb).x;
    d = abs(v - u_center);
    d = min(d, 1.0 - d);
  } else { v = rgb2hsv(c.rgb).y; d = abs(v - u_center); }
  float m = 1.0 - smoothstep(u_range, u_range + max(u_soft, 1.0e-4), d);
  if (u_invert == 1) m = 1.0 - m;
  outColor = vec4(vec3(m), 1.0);
}
`;

const FS_VECTOR_WARP = `${HEAD}
uniform sampler2D u_in;
uniform sampler2D u_vec;
uniform int u_has_vec;
uniform int u_mode; // 0 RG vector, 1 luma gradient
uniform float u_strength;
void main() {
  vec2 off = vec2(0.0);
  if (u_has_vec == 1) {
    if (u_mode == 0) {
      off = (texture(u_vec, v_uv).rg - 0.5) * 2.0 * u_strength;
    } else {
      float e = 1.0 / u_size;
      float gx = luma(texture(u_vec, v_uv + vec2(e, 0.0)).rgb) - luma(texture(u_vec, v_uv - vec2(e, 0.0)).rgb);
      float gy = luma(texture(u_vec, v_uv + vec2(0.0, e)).rgb) - luma(texture(u_vec, v_uv - vec2(0.0, e)).rgb);
      off = vec2(gx, gy) * 0.5 * u_size * u_strength * 0.1;
    }
  }
  outColor = texture(u_in, v_uv + off);
}
`;

const FS_EMBOSS = `${HEAD}
uniform sampler2D u_in;
uniform int u_mode; // 0 emboss, 1 sharpen
uniform float u_strength;
uniform float u_angle;
uniform float u_radius;
void main() {
  vec4 c = texture(u_in, v_uv);
  float px = max(1.0, u_radius * u_size / 256.0) / u_size;
  if (u_mode == 0) {
    float a = radians(u_angle);
    vec2 o = vec2(cos(a), sin(a)) * px;
    float d = luma(texture(u_in, v_uv + o).rgb) - luma(texture(u_in, v_uv - o).rgb);
    outColor = vec4(vec3(clamp(0.5 + d * u_strength, 0.0, 1.0)), c.a);
  } else {
    vec3 blur = vec3(0.0);
    for (int k = 0; k < 8; k++) {
      float a = float(k) * 0.78539816;
      blur += texture(u_in, v_uv + vec2(cos(a), sin(a)) * px).rgb;
    }
    blur = (blur / 8.0 + c.rgb) * 0.5;
    outColor = vec4(clamp(c.rgb + (c.rgb - blur) * u_strength, 0.0, 1.0), c.a);
  }
}
`;

const FS_PIXELATE = `${HEAD}
uniform sampler2D u_in;
uniform float u_cells;
void main() {
  float n = max(2.0, u_cells);
  vec2 uv = (floor(fract(v_uv) * n) + 0.5) / n;
  outColor = texture(u_in, uv);
}
`;

const FS_SCRATCHES = `${HEAD}
uniform int u_style; // 0 scratches, 1 cracks
uniform float u_density;
uniform float u_length;
uniform float u_width;
uniform float u_angle;
uniform float u_angleRand;
uniform float u_warp;
uniform float u_contrast;
uniform int u_seed;
vec2 hash22(ivec2 p, ivec2 period, int seed) {
  int px = ((p.x % period.x) + period.x) % period.x;
  int py = ((p.y % period.y) + period.y) % period.y;
  uint h1 = uint(px) * 1597334677u ^ uint(py) * 3812015801u ^ uint(seed) * 2654435761u + 17u;
  h1 = (h1 ^ (h1 >> 15u)) * 0x85ebca6bu;
  h1 = (h1 ^ (h1 >> 13u)) * 0xc2b2ae35u;
  h1 = h1 ^ (h1 >> 16u);
  uint h2 = uint(py) * 1597334677u ^ uint(px) * 3812015801u ^ uint(seed + 131) * 2246822519u + 31u;
  h2 = (h2 ^ (h2 >> 15u)) * 0x85ebca6bu;
  h2 = (h2 ^ (h2 >> 13u)) * 0xc2b2ae35u;
  h2 = h2 ^ (h2 >> 16u);
  return vec2(float(h1 & 0x00ffffffu), float(h2 & 0x00ffffffu)) / float(0x01000000u);
}
float gradNoise(vec2 uv, ivec2 period, int seed) {
  vec2 p = fract(uv) * vec2(period);
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a0 = hash22(i, period, seed).x * 6.2831853;
  float a1 = hash22(i + ivec2(1, 0), period, seed).x * 6.2831853;
  float a2 = hash22(i + ivec2(0, 1), period, seed).x * 6.2831853;
  float a3 = hash22(i + ivec2(1, 1), period, seed).x * 6.2831853;
  float n00 = dot(vec2(cos(a0), sin(a0)), f);
  float n10 = dot(vec2(cos(a1), sin(a1)), f - vec2(1.0, 0.0));
  float n01 = dot(vec2(cos(a2), sin(a2)), f - vec2(0.0, 1.0));
  float n11 = dot(vec2(cos(a3), sin(a3)), f - vec2(1.0, 1.0));
  return mix(mix(n00, n10, u.x), mix(n01, n11, u.x), u.y) * 0.70710678 + 0.5;
}
float segDist(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1.0e-6), 0.0, 1.0);
  return length(pa - ba * h);
}
void main() {
  int g = max(2, int(u_density));
  ivec2 per = ivec2(g);
  vec2 uv = v_uv;
  if (u_style == 1 && u_warp > 0.0) {
    int wp = max(2, g / 2);
    uv += (vec2(gradNoise(uv, ivec2(wp), u_seed + 11), gradNoise(uv + 0.37, ivec2(wp), u_seed + 29)) - 0.5) * u_warp * 0.3;
  }
  vec2 p = fract(uv) * float(g);
  ivec2 base = ivec2(floor(p));
  float v = 0.0;
  float aa = 1.5 / u_size * float(g);
  if (u_style == 0) {
    for (int j = -2; j <= 2; j++) {
      for (int i = -2; i <= 2; i++) {
        ivec2 cell = base + ivec2(i, j);
        vec2 r1 = hash22(cell, per, u_seed);
        vec2 r2 = hash22(cell, per, u_seed + 53);
        vec2 ctr = vec2(cell) + r1;
        float ang = radians(u_angle) + (r2.x - 0.5) * 3.14159265 * u_angleRand;
        float hl = u_length * (0.25 + 0.75 * r2.y);
        vec2 dir = vec2(cos(ang), sin(ang));
        float d = segDist(p, ctr - dir * hl, ctr + dir * hl);
        float w = u_width * float(g) * (0.4 + 0.6 * r1.y);
        float s = (1.0 - smoothstep(w * 0.5, w * 0.5 + aa, d)) * (0.5 + 0.5 * r2.y);
        v = max(v, s);
      }
    }
  } else {
    float f1 = 8.0;
    float f2 = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        ivec2 cell = base + ivec2(i, j);
        vec2 pt = vec2(cell) + 0.1 + 0.8 * hash22(cell, per, u_seed);
        float d = length(p - pt);
        if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) { f2 = d; }
      }
    }
    float e = f2 - f1;
    float w = u_width * float(g);
    v = 1.0 - smoothstep(w * 0.5, w * 0.5 + aa, e);
  }
  v = clamp((v - 0.5) * u_contrast + 0.5, 0.0, 1.0);
  outColor = vec4(vec3(v), 1.0);
}
`;

const FS_SOLID_COLOR = `${HEAD}
uniform vec3 u_color;
uniform float u_alpha;
void main() {
  outColor = vec4(u_color, u_alpha);
}
`;

const out1 = [{ id: 'out', label: 'Out' }];
const inIn = [{ id: 'in', label: 'In' }];

export const EXTRA_NODES: Partial<Record<TextureNodeType, ExtraNodeSpec>> = {
  math: {
    def: {
      type: 'math', label: 'Math', category: 'Filter',
      inputs: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], outputs: out1,
      params: [{ key: 'operation', label: 'Operation', type: 'select', default: 'add', options: [
        { value: 'add', label: 'Add (unclamped)' }, { value: 'subtract', label: 'Subtract (unclamped)' },
        { value: 'abs', label: 'Absolute value of A' },
      ] }],
    },
    samplers: [['u_a','a'], ['u_b','b']],
    fs: `${HEAD}
uniform highp sampler2D u_a, u_b;
uniform int u_op, u_has_b;
void main() {
  vec4 a = texture(u_a, v_uv);
  vec3 b = u_has_b == 1 ? texture(u_b, v_uv).rgb : vec3(0.);
  outColor = vec4(u_op == 2 ? abs(a.rgb) : u_op == 1 ? a.rgb-b : a.rgb+b, a.a);
}
`,
    uniforms: p => ({ u_op: { i: p.operation === 'abs' ? 2 : p.operation === 'subtract' ? 1 : 0 } }),
  },
  solid_color: {
    def: {
      type: 'solid_color',
      label: 'Solid Color',
      category: 'Generator',
      inputs: [],
      outputs: out1,
      params: [
        { key: 'color', label: 'Color', type: 'color', default: '#6b8f3a' },
        { key: 'alpha', label: 'Alpha', type: 'range', min: 0, max: 1, step: 0.01, default: 1 },
      ],
    },
    fs: FS_SOLID_COLOR,
    samplers: [],
    uniforms: (p) => ({ u_color: hex(p.color), u_alpha: num(p, 'alpha', 1) }),
  },
  outline: {
    def: {
      type: 'outline',
      label: 'Outline',
      category: 'Filter',
      inputs: inIn,
      outputs: out1,
      params: [
        { key: 'width', label: 'Width', type: 'range', min: 1, max: 32, step: 1, default: 4 },
        {
          key: 'position',
          label: 'Position',
          type: 'select',
          options: [
            { value: 'outside', label: 'Outside' },
            { value: 'inside', label: 'Inside' },
            { value: 'center', label: 'Centered' },
          ],
          default: 'outside',
        },
        { key: 'color', label: 'Color', type: 'color', default: '#1b2a14' },
        { key: 'opacity', label: 'Opacity', type: 'range', min: 0, max: 1, step: 0.05, default: 1 },
        { key: 'threshold', label: 'Alpha Threshold', type: 'range', min: 0.05, max: 0.95, step: 0.05, default: 0.5 },
      ],
    },
    fs: FS_OUTLINE,
    samplers: [['u_in', 'in']],
    uniforms: (p) => ({
      u_width: num(p, 'width', 4),
      u_pos: { i: str(p, 'position', 'outside') === 'inside' ? 1 : str(p, 'position', 'outside') === 'center' ? 2 : 0 },
      u_color: hex(p.color),
      u_opacity: num(p, 'opacity', 1),
      u_thr: num(p, 'threshold', 0.5),
    }),
  },
  dilate_erode: {
    def: {
      type: 'dilate_erode',
      label: 'Dilate / Erode',
      category: 'Filter',
      inputs: inIn,
      outputs: out1,
      params: [
        {
          key: 'mode',
          label: 'Mode',
          type: 'select',
          options: [
            { value: 'dilate', label: 'Dilate (grow)' },
            { value: 'erode', label: 'Erode (shrink)' },
          ],
          default: 'dilate',
        },
        { key: 'radius', label: 'Radius', type: 'range', min: 1, max: 24, step: 1, default: 3 },
      ],
    },
    fs: FS_DILATE,
    samplers: [['u_in', 'in']],
    uniforms: (p) => ({ u_mode: { i: str(p, 'mode', 'dilate') === 'erode' ? 1 : 0 }, u_radius: num(p, 'radius', 3) }),
  },
  edge_falloff: {
    def: {
      type: 'edge_falloff',
      label: 'Edge Falloff',
      category: 'Filter',
      inputs: inIn,
      outputs: out1,
      params: [
        {
          key: 'mode',
          label: 'Mode',
          type: 'select',
          options: [
            { value: 'tint', label: 'Tint toward color' },
            { value: 'fade', label: 'Fade alpha' },
          ],
          default: 'tint',
        },
        { key: 'color', label: 'Edge Color', type: 'color', default: '#243318' },
        { key: 'width', label: 'Width', type: 'range', min: 1, max: 48, step: 1, default: 10 },
        { key: 'strength', label: 'Strength', type: 'range', min: 0, max: 1, step: 0.05, default: 0.7 },
        { key: 'power', label: 'Curve', type: 'range', min: 0.3, max: 4, step: 0.1, default: 1.5 },
      ],
    },
    fs: FS_EDGE_FALLOFF,
    samplers: [['u_in', 'in']],
    uniforms: (p) => ({
      u_mode: { i: str(p, 'mode', 'tint') === 'fade' ? 1 : 0 },
      u_color: hex(p.color),
      u_width: num(p, 'width', 10),
      u_strength: num(p, 'strength', 0.7),
      u_power: num(p, 'power', 1.5),
    }),
  },
  translucency: {
    def: {
      type: 'translucency',
      label: 'Translucency',
      category: 'PBR',
      inputs: [
        { id: 'in', label: 'Albedo' },
        { id: 'height', label: 'Height' },
      ],
      outputs: out1,
      params: [
        { key: 'tint', label: 'Glow Color', type: 'color', default: '#c9e36a' },
        { key: 'strength', label: 'Strength', type: 'range', min: 0, max: 2, step: 0.05, default: 1 },
        { key: 'power', label: 'Brightness Curve', type: 'range', min: 0.3, max: 3, step: 0.1, default: 1 },
        { key: 'vein', label: 'Vein Blocking', type: 'range', min: 0, max: 2, step: 0.05, default: 0.8 },
      ],
    },
    fs: FS_TRANSLUCENCY,
    samplers: [
      ['u_in', 'in'],
      ['u_height', 'height'],
    ],
    uniforms: (p) => ({
      u_tint: hex(p.tint),
      u_strength: num(p, 'strength', 1),
      u_power: num(p, 'power', 1),
      u_vein: num(p, 'vein', 0.8),
    }),
  },
  color_variation: {
    def: {
      type: 'color_variation',
      label: 'Color Variation',
      category: 'Filter',
      inputs: [
        { id: 'in', label: 'In' },
        { id: 'id', label: 'ID Map' },
      ],
      outputs: out1,
      params: [
        { key: 'hue', label: 'Hue', type: 'range', min: 0, max: 0.5, step: 0.01, default: 0.05 },
        { key: 'sat', label: 'Saturation', type: 'range', min: 0, max: 1, step: 0.05, default: 0.2 },
        { key: 'val', label: 'Brightness', type: 'range', min: 0, max: 1, step: 0.05, default: 0.2 },
        { key: 'cells', label: 'Cells (no ID map)', type: 'range', min: 2, max: 32, step: 1, default: 6 },
        { key: 'seed', label: 'Seed', type: 'range', min: 0, max: 999, step: 1, default: 1 },
      ],
    },
    fs: FS_COLOR_VARIATION,
    samplers: [
      ['u_in', 'in'],
      ['u_id', 'id'],
    ],
    uniforms: (p) => ({
      u_hue: num(p, 'hue', 0.05),
      u_sat: num(p, 'sat', 0.2),
      u_val: num(p, 'val', 0.2),
      u_cells: num(p, 'cells', 6),
      u_seed: num(p, 'seed', 1),
    }),
  },
  moss_dirt: {
    def: {
      type: 'moss_dirt',
      label: 'Moss / Dirt Mask',
      category: 'PBR',
      inputs: [
        { id: 'ao', label: 'AO' },
        { id: 'curv', label: 'Curvature' },
        { id: 'noise', label: 'Noise' },
      ],
      outputs: [{ id: 'out', label: 'Mask' }],
      params: [
        {
          key: 'mode',
          label: 'Mode',
          type: 'select',
          options: [
            { value: 'dirt', label: 'Dirt (cavities)' },
            { value: 'moss', label: 'Moss (exposed / convex)' },
          ],
          default: 'dirt',
        },
        { key: 'amount', label: 'Amount', type: 'range', min: 0, max: 1, step: 0.02, default: 0.5 },
        { key: 'threshold', label: 'Threshold', type: 'range', min: 0, max: 1, step: 0.02, default: 0.5 },
        { key: 'softness', label: 'Softness', type: 'range', min: 0.01, max: 0.5, step: 0.01, default: 0.12 },
        { key: 'aoWeight', label: 'AO Weight', type: 'range', min: 0, max: 2, step: 0.05, default: 1 },
        { key: 'curvWeight', label: 'Curvature Weight', type: 'range', min: 0, max: 2, step: 0.05, default: 1 },
        { key: 'noiseWeight', label: 'Noise Weight', type: 'range', min: 0, max: 2, step: 0.05, default: 0.6 },
      ],
    },
    fs: FS_MOSS_DIRT,
    samplers: [
      ['u_ao', 'ao'],
      ['u_curv', 'curv'],
      ['u_noise', 'noise'],
    ],
    uniforms: (p) => ({
      u_mode: { i: str(p, 'mode', 'dirt') === 'moss' ? 1 : 0 },
      u_amount: num(p, 'amount', 0.5),
      u_thr: num(p, 'threshold', 0.5),
      u_soft: num(p, 'softness', 0.12),
      u_wAo: num(p, 'aoWeight', 1),
      u_wCurv: num(p, 'curvWeight', 1),
      u_wNoise: num(p, 'noiseWeight', 0.6),
    }),
  },
  pbr_split: {
    def: {
      type: 'pbr_split',
      label: 'PBR Split',
      category: 'PBR',
      inputs: [{ id: 'in', label: 'Height' }],
      outputs: [
        { id: 'normal', label: 'Normal' },
        { id: 'ao', label: 'AO' },
        { id: 'curvature', label: 'Curvature' },
        { id: 'roughness', label: 'Roughness' },
      ],
      portTypes: {
        normal: { type: 'normal', map: { normalStrength: 'strength', invertY: 'invertY' } },
        ao: { type: 'ao', map: { aoRadius: 'radius', aoStrength: 'strength' } },
        curvature: { type: 'curvature', map: { curvRadius: 'radius', curvContrast: 'contrast' } },
        roughness: { type: 'levels', params: { inMin: 0, inMax: 1, gamma: 1 }, map: { roughHigh: 'outMin', roughLow: 'outMax' } },
      },
      params: [
        { key: 'normalStrength', label: 'Normal Strength', type: 'range', min: 0.1, max: 16, step: 0.1, default: 4 },
        {
          key: 'invertY',
          label: 'Normal Y',
          type: 'select',
          options: [
            { value: 'no', label: 'OpenGL (+Y)' },
            { value: 'yes', label: 'DirectX (-Y)' },
          ],
          default: 'no',
        },
        { key: 'aoRadius', label: 'AO Radius', type: 'range', min: 1, max: 24, step: 1, default: 8 },
        { key: 'aoStrength', label: 'AO Strength', type: 'range', min: 0, max: 3, step: 0.1, default: 1.2 },
        { key: 'curvRadius', label: 'Curvature Radius', type: 'range', min: 1, max: 8, step: 1, default: 2 },
        { key: 'curvContrast', label: 'Curvature Contrast', type: 'range', min: 0.5, max: 8, step: 0.25, default: 2.5 },
        { key: 'roughHigh', label: 'Roughness (low areas)', type: 'range', min: 0, max: 1, step: 0.02, default: 0.92 },
        { key: 'roughLow', label: 'Roughness (high areas)', type: 'range', min: 0, max: 1, step: 0.02, default: 0.65 },
      ],
    },
  },
  gradient_split: {
    def: {
      type: 'gradient_split',
      label: 'Gradient Split',
      category: 'Generator',
      inputs: [],
      outputs: [
        { id: 'x', label: 'X' },
        { id: 'y', label: 'Y' },
        { id: 'radial', label: 'Radial' },
      ],
      portTypes: {
        x: { type: 'gradient', params: { mode: 'linear', angle: 0 }, map: { repeat: 'repeat' } },
        y: { type: 'gradient', params: { mode: 'linear', angle: 90 }, map: { repeat: 'repeat' } },
        radial: { type: 'gradient', params: { mode: 'radial' }, map: { repeat: 'repeat', smooth: 'smooth' } },
      },
      params: [
        { key: 'repeat', label: 'Repeat', type: 'range', min: 1, max: 8, step: 1, default: 1 },
        { key: 'smooth', label: 'Radial Smooth', type: 'range', min: 0, max: 1, step: 0.05, default: 0.5 },
      ],
    },
  },
  threshold_quantize: {
    def: {
      type: 'threshold_quantize',
      label: 'Threshold / Quantize',
      category: 'Filter',
      inputs: inIn,
      outputs: out1,
      params: [
        {
          key: 'mode',
          label: 'Mode',
          type: 'select',
          options: [
            { value: 'threshold', label: 'Threshold' },
            { value: 'quantize', label: 'Quantize (posterize)' },
          ],
          default: 'threshold',
        },
        { key: 'level', label: 'Level', type: 'range', min: 0, max: 1, step: 0.01, default: 0.5 },
        { key: 'softness', label: 'Softness', type: 'range', min: 0, max: 0.5, step: 0.01, default: 0.02 },
        { key: 'steps', label: 'Steps', type: 'range', min: 2, max: 16, step: 1, default: 4 },
      ],
    },
    fs: FS_THRESHOLD,
    samplers: [['u_in', 'in']],
    uniforms: (p) => ({
      u_mode: { i: str(p, 'mode', 'threshold') === 'quantize' ? 1 : 0 },
      u_level: num(p, 'level', 0.5),
      u_soft: num(p, 'softness', 0.02),
      u_steps: num(p, 'steps', 4),
    }),
  },
  curves: {
    def: {
      type: 'curves',
      label: 'Curves',
      category: 'Filter',
      inputs: inIn,
      outputs: out1,
      params: [
        {
          key: 'curve',
          label: 'Curve',
          type: 'curve',
          default: DEFAULT_CURVE,
          // saves from before the curve widget stored 5 fixed sliders
          fallback: (p) => legacyCurve(p),
        },
        {
          key: 'channel',
          label: 'Channel',
          type: 'select',
          options: [
            { value: 'rgb', label: 'RGB' },
            { value: 'r', label: 'Red' },
            { value: 'g', label: 'Green' },
            { value: 'b', label: 'Blue' },
            { value: 'a', label: 'Alpha' },
            { value: 'luma', label: 'Luminance (keep hue)' },
          ],
          default: 'rgb',
        },
      ],
    },
    fs: FS_CURVES,
    samplers: [['u_in', 'in']],
    uniforms: (p) => ({
      u_curve: { table: curveLut(p.curve ?? legacyCurve(p)) },
      u_chan: { i: Math.max(0, ['rgb', 'r', 'g', 'b', 'a', 'luma'].indexOf(str(p, 'channel', 'rgb'))) },
    }),
  },
  distance_field: {
    def: {
      type: 'distance_field',
      label: 'Distance Field',
      category: 'Filter',
      inputs: inIn,
      outputs: out1,
      params: [
        {
          key: 'mode',
          label: 'Mode',
          type: 'select',
          options: [
            { value: 'inside', label: 'Inside' },
            { value: 'outside', label: 'Outside' },
            { value: 'signed', label: 'Signed (0.5 = edge)' },
          ],
          default: 'inside',
        },
        { key: 'source', label: 'Source', type: 'select', default: 'luma', fallback: () => 'alpha',
          options: [{ value: 'luma', label: 'Luminance' }, { value: 'alpha', label: 'Alpha' }] },
        { key: 'wrap', label: 'Wrap edges', type: 'select', default: 'on',
          options: [{ value: 'on', label: 'Repeat' }, { value: 'off', label: 'No wrapping' }] },
        { key: 'maxDist', label: 'Max Distance', type: 'range', min: 2, max: 96, step: 1, default: 24 },
        { key: 'threshold', label: 'Threshold', type: 'range', min: 0.05, max: 0.95, step: 0.05, default: 0.5 },
      ],
    },
  },
  mask_select: {
    def: {
      type: 'mask_select',
      label: 'Mask Select',
      category: 'Filter',
      inputs: inIn,
      outputs: [{ id: 'out', label: 'Mask' }],
      params: [
        {
          key: 'mode',
          label: 'Select By',
          type: 'select',
          options: [
            { value: 'luma', label: 'Brightness' },
            { value: 'hue', label: 'Hue' },
            { value: 'sat', label: 'Saturation' },
          ],
          default: 'luma',
        },
        { key: 'center', label: 'Center', type: 'range', min: 0, max: 1, step: 0.01, default: 0.5 },
        { key: 'range', label: 'Range', type: 'range', min: 0, max: 0.5, step: 0.01, default: 0.15 },
        { key: 'softness', label: 'Softness', type: 'range', min: 0, max: 0.5, step: 0.01, default: 0.1 },
        {
          key: 'invert',
          label: 'Invert',
          type: 'select',
          options: [
            { value: 'no', label: 'No' },
            { value: 'yes', label: 'Yes' },
          ],
          default: 'no',
        },
      ],
    },
    fs: FS_MASK_SELECT,
    samplers: [['u_in', 'in']],
    uniforms: (p) => ({
      u_mode: { i: str(p, 'mode', 'luma') === 'hue' ? 1 : str(p, 'mode', 'luma') === 'sat' ? 2 : 0 },
      u_center: num(p, 'center', 0.5),
      u_range: num(p, 'range', 0.15),
      u_soft: num(p, 'softness', 0.1),
      u_invert: { i: str(p, 'invert', 'no') === 'yes' ? 1 : 0 },
    }),
  },
  vector_warp: {
    def: {
      type: 'vector_warp',
      label: 'Vector Warp',
      category: 'Filter',
      inputs: [
        { id: 'in', label: 'In' },
        { id: 'vec', label: 'Warp By' },
      ],
      outputs: out1,
      params: [
        {
          key: 'mode',
          label: 'Mode',
          type: 'select',
          options: [
            { value: 'rg', label: 'Red/Green as vector' },
            { value: 'gradient', label: 'Follow brightness gradient' },
          ],
          default: 'rg',
        },
        { key: 'strength', label: 'Strength', type: 'range', min: 0, max: 0.5, step: 0.005, default: 0.05 },
      ],
    },
    fs: FS_VECTOR_WARP,
    samplers: [
      ['u_in', 'in'],
      ['u_vec', 'vec'],
    ],
    uniforms: (p) => ({ u_mode: { i: str(p, 'mode', 'rg') === 'gradient' ? 1 : 0 }, u_strength: num(p, 'strength', 0.05) }),
  },
  emboss_sharpen: {
    def: {
      type: 'emboss_sharpen',
      label: 'Emboss / Sharpen',
      category: 'Filter',
      inputs: inIn,
      outputs: out1,
      params: [
        {
          key: 'mode',
          label: 'Mode',
          type: 'select',
          options: [
            { value: 'emboss', label: 'Emboss' },
            { value: 'sharpen', label: 'Sharpen' },
          ],
          default: 'emboss',
        },
        { key: 'strength', label: 'Strength', type: 'range', min: 0, max: 8, step: 0.1, default: 2 },
        { key: 'angle', label: 'Light Angle', type: 'range', min: 0, max: 360, step: 15, default: 135 },
        { key: 'radius', label: 'Radius', type: 'range', min: 1, max: 8, step: 1, default: 1 },
      ],
    },
    fs: FS_EMBOSS,
    samplers: [['u_in', 'in']],
    uniforms: (p) => ({
      u_mode: { i: str(p, 'mode', 'emboss') === 'sharpen' ? 1 : 0 },
      u_strength: num(p, 'strength', 2),
      u_angle: num(p, 'angle', 135),
      u_radius: num(p, 'radius', 1),
    }),
  },
  pixelate: {
    def: {
      type: 'pixelate',
      label: 'Pixelate',
      category: 'Filter',
      inputs: inIn,
      outputs: out1,
      params: [{ key: 'cells', label: 'Cells', type: 'range', min: 2, max: 256, step: 1, default: 32 }],
    },
    fs: FS_PIXELATE,
    samplers: [['u_in', 'in']],
    uniforms: (p) => ({ u_cells: num(p, 'cells', 32) }),
  },
  scratches: {
    def: {
      type: 'scratches',
      label: 'Scratches / Cracks',
      category: 'Generator',
      inputs: [],
      outputs: out1,
      params: [
        {
          key: 'style',
          label: 'Style',
          type: 'select',
          options: [
            { value: 'scratches', label: 'Scratches' },
            { value: 'cracks', label: 'Cracks' },
          ],
          default: 'scratches',
        },
        { key: 'density', label: 'Density', type: 'range', min: 2, max: 24, step: 1, default: 8 },
        { key: 'length', label: 'Length', type: 'range', min: 0.2, max: 2, step: 0.05, default: 0.8 },
        { key: 'width', label: 'Width', type: 'range', min: 0.002, max: 0.06, step: 0.002, default: 0.012 },
        { key: 'angle', label: 'Angle', type: 'range', min: 0, max: 180, step: 5, default: 30 },
        { key: 'angleRand', label: 'Angle Random', type: 'range', min: 0, max: 1, step: 0.05, default: 0.4 },
        { key: 'warp', label: 'Crack Warp', type: 'range', min: 0, max: 1, step: 0.05, default: 0.5 },
        { key: 'contrast', label: 'Contrast', type: 'range', min: 0.5, max: 4, step: 0.1, default: 1.5 },
        { key: 'seed', label: 'Seed', type: 'range', min: 0, max: 999, step: 1, default: 1 },
      ],
    },
    fs: FS_SCRATCHES,
    samplers: [],
    uniforms: (p) => ({
      u_style: { i: str(p, 'style', 'scratches') === 'cracks' ? 1 : 0 },
      u_density: num(p, 'density', 8),
      u_length: num(p, 'length', 0.8),
      u_width: num(p, 'width', 0.012),
      u_angle: num(p, 'angle', 30),
      u_angleRand: num(p, 'angleRand', 0.4),
      u_warp: num(p, 'warp', 0.5),
      u_contrast: num(p, 'contrast', 1.5),
      u_seed: { i: Math.round(num(p, 'seed', 1)) },
    }),
  },
  material_mix: {
    def: {
      type: 'material_mix',
      label: 'Material Mix',
      category: 'PBR',
      inputs: [{ id: 'mask', label: 'Mask' }],
      outputs: [
        { id: 'albedo', label: 'Albedo' },
        { id: 'normal', label: 'Normal' },
        { id: 'roughness', label: 'Roughness' },
        { id: 'ao', label: 'AO' },
        { id: 'height', label: 'Height' },
        { id: 'blend_mask', label: 'Blend Mask' },
      ],
      params: [
        { key: 'matA', label: 'Material A', type: 'texture', default: '' },
        { key: 'matB', label: 'Material B', type: 'texture', default: '' },
        {
          key: 'mode',
          label: 'Blend Mode',
          type: 'select',
          options: [
            { value: 'mix', label: 'Mask / Factor' },
            { value: 'height', label: 'Height Blend' },
          ],
          default: 'mix',
        },
        { key: 'mix', label: 'Mix', type: 'range', min: 0, max: 1, step: 0.01, default: 0.5 },
        { key: 'heightContrast', label: 'Height Sharpness', type: 'range', min: 0.02, max: 1, step: 0.02, default: 0.2 },
        { key: 'heightBias', label: 'Height Bias', type: 'range', min: -1, max: 1, step: 0.02, default: 0 },
        {
          key: 'normalMode',
          label: 'Normal Blend',
          type: 'select',
          options: [
            { value: 'lerp', label: 'Blend (Lerp)' },
            { value: 'rnm', label: 'Detail Overlay' },
          ],
          default: 'lerp',
        },
        {
          key: 'invertMask',
          label: 'Invert Mask',
          type: 'select',
          options: [
            { value: 'no', label: 'No' },
            { value: 'yes', label: 'Yes' },
          ],
          default: 'no',
        },
      ],
    },
    fs: `${HEAD}
uniform sampler2D u_a;
uniform int u_has_a_ch;
uniform sampler2D u_b;
uniform int u_has_b_ch;
uniform sampler2D u_ha;
uniform int u_has_a_height;
uniform sampler2D u_hb;
uniform int u_has_b_height;
uniform sampler2D u_mask;
uniform int u_has_mask;
uniform int u_mode; // 0 mix, 1 height
uniform float u_mix;
uniform float u_contrast;
uniform float u_bias;
uniform int u_normalMode; // 0 lerp, 1 detail overlay
uniform int u_invertMask;
uniform int u_out; // 0 albedo, 1 normal, 2 roughness, 3 ao, 4 height, 5 blend_mask
void main() {
  float m = u_has_mask == 1 ? dot(texture(u_mask, v_uv).rgb, vec3(0.299, 0.587, 0.114)) : 1.0;
  if (u_invertMask == 1) m = 1.0 - m;
  float fac = clamp(m * u_mix, 0.0, 1.0);
  float w = fac;
  if (u_mode == 1) {
    float ha = u_has_a_height == 1 ? dot(texture(u_ha, v_uv).rgb, vec3(0.299, 0.587, 0.114)) : 0.5;
    float hb = u_has_b_height == 1 ? dot(texture(u_hb, v_uv).rgb, vec3(0.299, 0.587, 0.114)) : 0.5;
    if (fac <= 0.001) {
      w = 0.0;
    } else if (fac >= 0.999) {
      w = 1.0;
    } else {
      float d = (hb + u_bias) - ha + (fac * 2.0 - 1.0);
      float c = max(0.01, u_contrast);
      w = smoothstep(-c, c, d);
    }
  }
  if (u_out == 5) {
    outColor = vec4(vec3(w), 1.0);
    return;
  }
  vec4 defA = u_out == 1 ? vec4(0.5, 0.5, 1.0, 1.0) : u_out == 3 ? vec4(1.0) : vec4(0.5, 0.5, 0.5, 1.0);
  vec4 ca = u_has_a_ch == 1 ? texture(u_a, v_uv) : defA;
  vec4 cb = u_has_b_ch == 1 ? texture(u_b, v_uv) : defA;
  if (u_out == 1) {
    vec3 na = ca.rgb * 2.0 - 1.0;
    vec3 nb = cb.rgb * 2.0 - 1.0;
    vec3 n;
    if (u_normalMode == 1) {
      n = normalize(vec3(na.xy + nb.xy * w, max(0.01, na.z * mix(1.0, max(0.01, nb.z), w))));
    } else {
      n = normalize(mix(na, nb, w));
    }
    outColor = vec4(n * 0.5 + 0.5, 1.0);
    return;
  }
  outColor = mix(ca, cb, w);
}
`,
    samplers: [
      ['u_a', 'a_ch'],
      ['u_b', 'b_ch'],
      ['u_ha', 'a_height'],
      ['u_hb', 'b_height'],
      ['u_mask', 'mask'],
    ],
    uniforms: (p) => ({
      u_mode: { i: str(p, 'mode', 'mix') === 'height' ? 1 : 0 },
      u_mix: num(p, 'mix', 0.5),
      u_contrast: num(p, 'heightContrast', 0.2),
      u_bias: num(p, 'heightBias', 0),
      u_normalMode: { i: str(p, 'normalMode', 'lerp') === 'rnm' ? 1 : 0 },
      u_invertMask: { i: str(p, 'invertMask', 'no') === 'yes' ? 1 : 0 },
      u_out: {
        i: Math.max(0, ['albedo', 'normal', 'roughness', 'ao', 'height', 'blend_mask'].indexOf(str(p, '_ch', 'albedo'))),
      },
    }),
  },
  ...SURFACE_NODES,
  ...(FOLIAGE_NODES as Partial<Record<TextureNodeType, ExtraNodeSpec>>),
  ...(NEW_NODES as Partial<Record<TextureNodeType, ExtraNodeSpec>>),
  ...(TILING_NODES as Partial<Record<TextureNodeType, ExtraNodeSpec>>),
};
