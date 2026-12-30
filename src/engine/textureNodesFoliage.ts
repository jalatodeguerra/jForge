/**
 * Foliage nodes for the Texture Maker: Bark, Leaf, Leaf Clump and Grass Tuft.
 * They follow the same data-driven spec as textureNodesExtra.ts (def + fragment
 * shader + uniform builder), so the evaluator needs no special branch for them.
 *
 * Each node has three outputs: Color (RGBA, transparent background for the card
 * nodes), Height (gray, black background) and Mask (white where there is
 * material). Like Splatter, the extra outputs are copies of the node with the
 * `output` param overridden (see expandMultiOutputNodes).
 *
 * Everything is tileable where it matters: Bark uses periodic noise, so it
 * repeats seamlessly around a trunk.
 */
import type { TextureNodeDef } from './types';
import type { ExtraNodeSpec } from './textureNodesExtra';
import { GLSL_LUT, curveLut, densityLut } from './rampCurve';

type P = Record<string, number | string>;
export const num = (p: P, k: string, d: number): number => {
  const n = Number(p[k]);
  return Number.isFinite(n) ? n : d;
};
export const str = (p: P, k: string, d: string): string => (typeof p[k] === 'string' ? (p[k] as string) : d);
export const hex = (v: unknown): number[] => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(v || ''));
  if (!m) return [0.5, 0.5, 0.5];
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
export const pick = (p: P, k: string, opts: string[], d: string): { i: number } => ({ i: Math.max(0, opts.indexOf(str(p, k, d))) });
export const outIdx = (p: P) => pick(p, 'output', ['color', 'height', 'mask'], 'color');

const LOCAL_PORTS = [{ id: 'x', label: 'Local X' }, { id: 'y', label: 'Local Y' }];
export const CELL_PORTS = [{ id: 'id', label: 'Cell ID' }, { id: 'edge', label: 'Edge Dist' }, ...LOCAL_PORTS];
export const CELL_PARAMS = Object.fromEntries(CELL_PORTS.map(({ id }) => [id, { output: id }]));

export const OUTPUTS = [
  { id: 'out', label: 'Color' },
  { id: 'height', label: 'Height' },
  { id: 'mask', label: 'Mask' },
];
export const PORT_PARAMS = { height: { output: 'height' }, mask: { output: 'mask' } };
export const OUTPUT_PARAM: TextureNodeDef['params'][number] = {
  key: 'output',
  label: 'Output',
  type: 'select',
  options: [
    { value: 'color', label: 'Color' },
    { value: 'height', label: 'Height' },
    { value: 'mask', label: 'Mask' },
  ],
  default: 'color',
};
export const SEED = (d = 1): TextureNodeDef['params'][number] => ({ key: 'seed', label: 'Seed', type: 'range', min: 0, max: 999, step: 1, default: d });

export const FOLIAGE_HEAD = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform float u_size;
uniform int u_out; // 0 color, 1 height, 2 mask
uniform int u_seed;
vec2 hash22(ivec2 p, ivec2 period, int seed) {
  // float mod: integer % on negative values is undefined in GLSL ES 3.00
  int px = int(mod(float(p.x), float(period.x)));
  int py = int(mod(float(p.y), float(period.y)));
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
// two random numbers for item i (not periodic)
vec2 rnd(int i, int salt) { return hash22(ivec2(i, salt), ivec2(65536), u_seed); }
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
// periodic fbm: the period doubles per octave so the result still tiles
float fbm(vec2 uv, ivec2 period, int oct, int seed) {
  float s = 0.0, a = 0.5, n = 0.0;
  ivec2 per = period;
  for (int o = 0; o < 6; o++) {
    if (o >= oct) break;
    s += a * gradNoise(uv, per, seed + o * 31);
    n += a;
    a *= 0.5;
    per *= 2;
  }
  return s / n;
}
float segDist(vec2 p, vec2 a, vec2 b, out float h) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  h = clamp(dot(pa, ba) / max(dot(ba, ba), 1.0e-8), 0.0, 1.0);
  return length(pa - ba * h);
}
// final write for the card nodes: col/alpha/height -> chosen output
void emit(vec3 col, float a, float h) {
  if (u_out == 1) outColor = vec4(vec3(clamp(h, 0.0, 1.0) * a), 1.0);
  else if (u_out == 2) outColor = vec4(vec3(clamp(a, 0.0, 1.0)), 1.0);
  else outColor = a > 0.0001 ? vec4(clamp(col, 0.0, 1.0), clamp(a, 0.0, 1.0)) : vec4(0.0);
}
`;

/* ---------------------------------------------------------------- Bark */
const FS_BARK = `${FOLIAGE_HEAD}
uniform int u_type; // 0 furrowed, 1 plated, 2 birch, 3 fibrous, 4 ringed
uniform float u_cols;
uniform float u_rows;
uniform float u_depth;
uniform float u_detail;
uniform float u_warp;
uniform vec3 u_colA;
uniform vec3 u_colB;
uniform vec3 u_colC;
uniform float u_lichen;
uniform vec3 u_lichenCol;
uniform float u_var;
// anisotropic periodic voronoi: x = f1, y = f2 - f1 (edge distance), z = cell random
vec3 voro(vec2 uv, ivec2 per, float jit, int seed) {
  vec2 p = fract(uv) * vec2(per);
  ivec2 b = ivec2(floor(p));
  float f1 = 9.0, f2 = 9.0, id = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      ivec2 c = b + ivec2(i, j);
      vec2 r = hash22(c, per, seed);
      vec2 pt = vec2(c) + 0.5 + (r - 0.5) * jit;
      float d = length(p - pt);
      if (d < f1) { f2 = f1; f1 = d; id = hash22(c, per, seed + 7).x; }
      else if (d < f2) f2 = d;
    }
  }
  return vec3(f1, f2 - f1, id);
}
vec3 ramp(float h) {
  return h < 0.5 ? mix(u_colA, u_colB, h * 2.0) : mix(u_colB, u_colC, (h - 0.5) * 2.0);
}
// Measure from the winning site to the bisectors along both axes.
// This maps the actual, warped plate to 0..1 even with jittered seeds.
vec4 plateData(vec2 uv, ivec2 per, float jitter) {
  vec2 p = fract(uv) * vec2(per);
  ivec2 base = ivec2(floor(p)), win = base;
  vec2 centre = vec2(0.);
  float best = 10.;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++) {
    ivec2 c = base + ivec2(i,j);
    vec2 site = vec2(c) + 0.5 + (hash22(c,per,u_seed)-0.5)*jitter;
    float d = length(p-site);
    if(d < best) { best=d; win=c; centre=site; }
  }
  vec2 lo=vec2(-2.), hi=vec2(2.);
  float edge = 2.;
  for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++) {
    if(i==0 && j==0) continue;
    ivec2 c = win + ivec2(i,j);
    vec2 axis = vec2(c) + 0.5 + (hash22(c,per,u_seed)-0.5)*jitter - centre;
    float d = dot(centre + axis*0.5 - p, axis);
    edge = min(edge,d/max(1e-6,length(axis)));
    if(axis.x > 1e-6) hi.x=min(hi.x,d/axis.x);
    if(axis.y > 1e-6) hi.y=min(hi.y,d/axis.y);
    if(axis.x < -1e-6) lo.x=max(lo.x,d/axis.x);
    if(axis.y < -1e-6) lo.y=max(lo.y,d/axis.y);
  }
  return vec4(hash22(win,per,u_seed+7).x, edge*2., -lo/max(hi-lo,vec2(1e-6)));
}
void main() {
  ivec2 per = ivec2(max(1.0, round(u_cols)), max(1.0, round(u_rows)));
  vec2 w = vec2(gradNoise(v_uv, ivec2(3, 3), u_seed + 5), gradNoise(v_uv, ivec2(3, 3), u_seed + 9)) - 0.5;
  vec2 uv = v_uv + w * u_warp * 0.25;
  if (u_out >= 3) {
    vec4 data;
    if (u_type <= 1) data = plateData(uv, per, u_type==0 ? 0.85 : 0.7);
    else {
      // Continuous bark uses the warped pattern lattice. Match the dash
      // frequency on birch and the alternating scar rows on palm trunks.
      if (u_type==2) per.y *= 4;
      if (u_type==4) per.y += per.y%2;
      vec2 p=uv*vec2(per);
      if (u_type==4) p.x += mod(floor(p.y),2.)*0.5;
      ivec2 c=ivec2(floor(p));
      vec2 f=fract(p), e=min(f,1.-f);
      float id = u_type==4 ? hash22(c.yx,per.yx,u_seed).x : hash22(c,per,u_seed).x;
      data=vec4(id,2.*min(e.x,e.y),f);
    }
    outColor=vec4(vec3(clamp(data[u_out-3],0.,1.)),1.);
    return;
  }
  float fine = fbm(uv, ivec2(per.x * 6, max(1, per.y * 2)), 4, u_seed + 40);
  float h = 0.5;
  float cell = 0.5;
  float mark = 0.0;
  float furrow = mix(0.05, 0.32, u_depth);
  if (u_type == 0) {
    vec3 v = voro(uv, per, 0.85, u_seed);
    cell = v.z;
    float plate = smoothstep(0.0, furrow, v.y);
    h = plate * (0.72 + 0.18 * v.z) + (fine - 0.5) * 0.5 * u_detail;
    h += (gradNoise(uv, ivec2(per.x * 8, 1), u_seed + 3) - 0.5) * 0.25 * u_detail * plate;
  } else if (u_type == 1) {
    vec3 v = voro(uv, per, 0.7, u_seed);
    vec3 v2 = voro(uv + 0.37, ivec2(per.x * 2, per.y * 2), 0.8, u_seed + 11);
    cell = v.z;
    float plate = smoothstep(0.0, furrow * 0.6, v.y);
    float flake = smoothstep(0.0, 0.12, v2.y);
    h = plate * (0.55 + 0.25 * v.z + 0.15 * flake) + (fine - 0.5) * 0.35 * u_detail;
  } else if (u_type == 2) {
    // birch: smooth light skin, horizontal lenticel dashes, dark patches
    ivec2 lp = ivec2(max(1, per.x), max(2, per.y * 4));
    vec2 q = fract(uv) * vec2(lp);
    ivec2 c = ivec2(floor(q));
    float dash = 0.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        ivec2 cc = c + ivec2(i, j);
        vec2 r = hash22(cc, lp, u_seed + 21);
        vec2 r2 = hash22(cc, lp, u_seed + 22);
        if (r2.y > 0.75) continue;
        vec2 ctr = vec2(cc) + vec2(0.5, 0.5) + (r - 0.5) * vec2(0.8, 0.5);
        vec2 d = q - ctr;
        float len = 0.15 + 0.5 * r2.x;
        float th = (0.06 + 0.1 * r.y) * (0.6 + u_depth);
        float k = 1.0 - smoothstep(0.7, 1.0, length(vec2(d.x / len, d.y / th)));
        dash = max(dash, k);
      }
    }
    float patches = smoothstep(0.62, 0.72, fbm(uv, ivec2(max(1, per.x), max(1, per.y)), 4, u_seed + 60));
    mark = max(dash, patches);
    h = 0.82 + (fine - 0.5) * 0.15 * u_detail - mark * 0.7;
    cell = fbm(uv, ivec2(2, 2), 2, u_seed + 70);
  } else if (u_type == 3) {
    float n = fbm(uv * vec2(1.0, 1.0), ivec2(per.x * 3, max(1, per.y / 2 + 1)), 5, u_seed);
    float strands = 1.0 - abs(2.0 * n - 1.0);
    h = pow(clamp(strands, 0.0, 1.0), mix(0.6, 2.5, u_depth)) * 0.85 + (fine - 0.5) * 0.3 * u_detail;
    cell = gradNoise(uv, ivec2(per.x, 1), u_seed + 4);
  } else {
    // ringed (palm): horizontal bands with alternating diamond leaf scars (even row count keeps the offset tileable)
    per.y += per.y % 2;
    float y = uv.y * float(per.y);
    float row = floor(y);
    float t = fract(y);
    float band = smoothstep(0.0, 0.18 + 0.2 * (1.0 - u_depth), t) * (1.0 - smoothstep(0.75, 1.0, t));
    float x = uv.x * float(per.x) + (mod(row, 2.0) * 0.5);
    vec2 dq = vec2(fract(x) - 0.5, t - 0.45);
    float diamond = 1.0 - smoothstep(0.32, 0.4, abs(dq.x) + abs(dq.y) * 0.9);
    h = band * (0.55 + 0.3 * diamond) + (fine - 0.5) * 0.35 * u_detail;
    cell = hash22(ivec2(int(row), int(floor(x))), ivec2(per.y, per.x), u_seed).x;
  }
  h = clamp(h, 0.0, 1.0);
  float lich = 0.0;
  if (u_lichen > 0.001) {
    float ln = fbm(uv, ivec2(4, 4), 5, u_seed + 99);
    lich = smoothstep(0.7 - u_lichen * 0.35, 0.74 - u_lichen * 0.35, ln) * smoothstep(0.25, 0.55, h);
  }
  vec3 col = ramp(h);
  if (u_type == 2) col = mix(u_colC, u_colA, mark) * (0.92 + 0.08 * fine);
  col *= 1.0 + (cell - 0.5) * u_var * 0.5;
  col *= mix(0.6, 1.0, smoothstep(0.0, 0.5, h));
  col = mix(col, u_lichenCol * (0.8 + 0.4 * fine), lich);
  h = clamp(h + lich * 0.06, 0.0, 1.0);
  if (u_out == 1) outColor = vec4(vec3(h), 1.0);
  else if (u_out == 2) outColor = vec4(vec3(lich), 1.0);
  else outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

/* ---------------------------------------------------------------- Leaf */
const FS_LEAF = `${FOLIAGE_HEAD}
uniform int u_shape; // 0 ovate, 1 lanceolate, 2 round, 3 heart, 4 maple, 5 oak, 6 needle, 7 palm frond
uniform float u_length;
uniform float u_width;
uniform float u_tip;
uniform float u_serr;
uniform float u_serrN;
uniform float u_lobes;
uniform float u_lobeDepth;
uniform float u_bend;
uniform float u_veins;
uniform float u_veinN;
uniform float u_stem;
uniform vec3 u_colBase;
uniform vec3 u_colTip;
uniform vec3 u_colVein;
uniform float u_edge;
uniform vec3 u_edgeCol;
uniform float u_spots;
const float PI = 3.14159265;
// normalized half-width profile (0..1) at t (0 base .. 1 tip)
float profile(float t) {
  if (t < 0.0 || t > 1.0) return 0.0;
  float w;
  if (u_shape == 1) w = pow(max(0.0, sin(PI * pow(t, 0.85))), 0.7);
  else if (u_shape == 2) w = sqrt(max(0.0, 1.0 - (2.0 * t - 1.0) * (2.0 * t - 1.0)));
  else if (u_shape == 3) w = pow(max(0.0, sin(PI * (0.12 + 0.88 * pow(t, 0.8)))), 0.75);
  else if (u_shape == 6) w = smoothstep(0.0, 0.06, t) * (1.0 - pow(t, 3.0));
  else if (u_shape == 7) w = max(0.0, sin(PI * t)) * (1.0 - 0.3 * t);
  else w = pow(max(0.0, sin(PI * pow(t, 0.72))), 0.8);
  // pointed tip
  w *= mix(1.0, clamp((1.0 - t) * 2.2, 0.0, 1.0), u_tip * smoothstep(0.45, 1.0, t));
  if (u_shape == 5) {
    float lobe = 0.5 + 0.5 * cos(2.0 * PI * (t * u_lobes + 0.5));
    w *= mix(1.0 - u_lobeDepth * 0.6, 1.0, pow(lobe, 0.6));
  }
  return w;
}
void main() {
  vec2 p = v_uv;
  float L = min(u_length, 0.97 / (1.0 + u_stem));
  float stemL = u_stem * L;
  float y0 = 0.5 - (L + stemL) * 0.5 + stemL; // leaf base
  float t = (p.y - y0) / L;
  float cx = 0.5 + u_bend * 0.18 * L * t * t;
  float dx = p.x - cx;
  float adx = abs(dx);
  float W = min(L * u_width * 0.5, 0.47);
  float aa = 1.25 / u_size;
  float a = 0.0;
  float xn = 0.0;   // 0 at the midrib .. 1 at the edge
  float vein = 0.0;
  float tt = clamp(t, 0.0, 1.0);

  if (u_shape == 4) {
    // palmate (maple-like): polar outline around a point low on the blade
    vec2 o = vec2(0.5, y0 + L * 0.38);
    vec2 d = p - o;
    float r = length(d);
    float ang = atan(d.x, d.y); // 0 = up
    float span = PI * 0.82;
    float n = max(3.0, round(u_lobes));
    float ph = (clamp(ang / span, -1.0, 1.0) * 0.5 + 0.5) * n;
    float lf = abs(fract(ph) - 0.5) * 2.0; // 0 lobe centre .. 1 sinus
    float side = pow(abs(ang) / span, 2.0);
    float R = L * 0.6 * (1.0 - u_lobeDepth * 0.62 * pow(lf, mix(2.0, 0.9, u_tip))) * mix(1.0, 0.62, side);
    R *= 1.0 - u_serr * 0.1 * fract(ang * u_serrN * 0.6);
    if (abs(ang) > span) R = 0.0;
    a = 1.0 - smoothstep(R - aa, R + aa, r);
    xn = clamp(r / max(R, 1e-4), 0.0, 1.0);
    tt = xn;
    float lc = (floor(ph) + 0.5) / n * 2.0 - 1.0; // nearest lobe centre angle (normalized)
    float dAng = abs(ang - lc * span);
    float vw = (0.006 + 0.004 * (1.0 - xn)) / max(r, 0.02);
    vein = (1.0 - smoothstep(vw * 0.5, vw, dAng)) * (1.0 - smoothstep(0.85, 1.0, xn));
    float sub = abs(fract(r / (L * 0.6) * u_veinN * 0.5 - abs(ang - lc * span) * 1.5) - 0.5);
    vein = max(vein, (1.0 - smoothstep(0.03, 0.07, sub)) * 0.45 * smoothstep(0.15, 0.4, xn) * (1.0 - smoothstep(0.8, 1.0, xn)));
  } else {
    float w = profile(t);
    if (u_shape != 6 && u_shape != 7 && u_serr > 0.001) w *= 1.0 - u_serr * 0.14 * fract(t * u_serrN);
    float halfW = W * w * (u_shape == 6 ? 0.25 : 1.0);
    if (u_shape == 7) {
      // palm/fern frond: separate leaflets along the midrib
      float lt = fract(t * u_lobes * 2.0 - adx / max(W, 1e-4) * 0.9);
      float gap = min(lt, 1.0 - lt) * 2.0 - u_lobeDepth * 0.45;
      halfW *= 1.5 * step(0.08, t) * smoothstep(0.0, 0.08, gap);
    }
    a = 1.0 - smoothstep(halfW - aa, halfW + aa, adx);
    a *= smoothstep(-aa / L, aa / L, t) * (1.0 - smoothstep(1.0 - aa / L, 1.0 + aa / L, t));
    if (u_shape == 3) {
      // heart: v-notch at the base
      float notch = 0.16 * (1.0 - clamp(adx / max(W * 0.5, 1e-4), 0.0, 1.0));
      a *= smoothstep(notch - aa / L, notch + aa / L, t);
    }
    xn = clamp(adx / max(halfW, 1e-4), 0.0, 1.0);
    float midW = (u_shape == 6 ? 0.0025 : 0.005) * (1.0 - 0.7 * tt) * (0.5 + u_width);
    vein = 1.0 - smoothstep(midW * 0.6, midW + aa, adx);
    if (u_shape != 6) {
      float u = t - (adx / max(W, 1e-4)) * 0.38;
      float d = abs(fract(u * u_veinN + 0.5) - 0.5) / u_veinN * L;
      float lw = 0.0035 * (1.0 - xn) + 0.0008;
      vein = max(vein, (1.0 - smoothstep(lw, lw + aa, d)) * smoothstep(0.02, 0.06, xn) * (1.0 - smoothstep(0.8, 0.97, xn)) * 0.75);
    }
  }

  // stem below the base
  float stemA = 0.0;
  if (stemL > 0.0005) {
    float hh;
    float sd = segDist(p, vec2(0.5, y0 - stemL), vec2(cx, y0 + L * (u_shape == 4 ? 0.36 : 0.04)), hh);
    float sw = max(1.2 / u_size, L * 0.012 * (0.6 + u_width * 0.6) * (1.0 - 0.4 * hh));
    stemA = 1.0 - smoothstep(sw - aa, sw + aa, sd);
  }

  // holes / blemishes
  float spot = 0.0;
  if (u_spots > 0.001 && a > 0.0) {
    float n = gradNoise(p * 1.0, ivec2(9, 9), u_seed + 77);
    float n2 = gradNoise(p * 1.0, ivec2(23, 23), u_seed + 78);
    float hole = smoothstep(0.86 - u_spots * 0.12, 0.88 - u_spots * 0.12, n2) * step(0.2, xn);
    a *= 1.0 - hole;
    spot = smoothstep(0.72 - u_spots * 0.2, 0.8 - u_spots * 0.2, n);
  }
  float alpha = max(a, stemA);
  if (alpha <= 0.0001) { emit(vec3(0.0), 0.0, 0.0); return; }

  float tn = gradNoise(p, ivec2(6, 6), u_seed + 5);
  vec3 col = mix(u_colBase, u_colTip, clamp(tt * 0.8 + xn * 0.2 + (tn - 0.5) * 0.25, 0.0, 1.0));
  col = mix(col, u_colVein, vein * u_veins * 0.8);
  float edge = smoothstep(0.55, 1.0, xn + (tn - 0.5) * 0.5);
  col = mix(col, u_edgeCol, clamp(edge * u_edge * 1.3, 0.0, 1.0));
  col = mix(col, u_edgeCol * 0.55, spot * 0.75);
  col *= 0.88 + 0.18 * sqrt(max(0.0, 1.0 - xn * xn));
  if (stemA > a) col = mix(u_colVein * 0.8, col, a);

  float h = 0.25 + 0.55 * sqrt(max(0.0, 1.0 - xn * xn)) - vein * u_veins * 0.18;
  if (stemA > a) h = 0.5;
  emit(col, alpha, h);
}
`;

/* ---------------------------------------------------------------- Leaf Clump */
const FS_CLUMP = `${FOLIAGE_HEAD}
uniform sampler2D u_leaf;
uniform sampler2D u_leaf2;
uniform int u_has_leaf;
uniform int u_has_leaf2;
uniform int u_layout; // 0 round, 1 twig, 2 rosette, 3 drooping, 4 needles
uniform float u_count;
uniform float u_leafSize;
uniform float u_sizeRand;
uniform float u_spread;
uniform float u_angleRand;
uniform float u_bend;
uniform float u_twig;
uniform vec3 u_twigCol;
uniform float u_shade;
uniform float u_colorVar;
uniform float u_backFill;
uniform highp sampler2D u_dist;
uniform highp sampler2D u_sizeAlong;
${GLSL_LUT}
const float PI = 3.14159265;
const int MAXN = 96;
// built-in leaf when nothing is plugged in: base at (0.5, 0), tip at (0.5, 1)
vec4 builtinLeaf(vec2 uv, bool needle) {
  float t = uv.y;
  if (t < 0.0 || t > 1.0) return vec4(0.0);
  float w = needle ? 0.035 * (1.0 - t * 0.7) : 0.3 * pow(max(0.0, sin(PI * pow(t, 0.72))), 0.8);
  float d = abs(uv.x - 0.5);
  float a = 1.0 - smoothstep(w - 0.02, w + 0.005, d);
  vec3 col = mix(vec3(0.20, 0.36, 0.11), vec3(0.45, 0.65, 0.22), t * 0.8 + d * 0.6);
  col = mix(col, vec3(0.55, 0.7, 0.3), (1.0 - smoothstep(0.004, 0.012, d)) * 0.5);
  return vec4(col, a);
}
// stem curve (twig / drooping / needles): s in 0..1
vec2 stemAt(float s) {
  if (u_layout == 3) return vec2(0.5 + u_bend * 0.25 * s + 0.12 * sin(s * PI) * sign(u_bend + 0.0001), 0.97 - s * 0.55 * u_spread - 0.25 * s * s);
  return vec2(0.5 + u_bend * 0.22 * s * s, 0.03 + s * (0.6 + 0.34 * u_spread));
}
void main() {
  vec2 p = v_uv;
  int N = int(clamp(round(u_count), 1.0, float(MAXN)));
  float aa = 1.25 / u_size;
  vec4 acc = vec4(0.0);
  float hAcc = 0.0;
  bool needle = u_layout == 4;
  bool useStem = u_layout == 1 || u_layout == 3 || u_layout == 4;
  vec2 C = u_layout == 2 ? vec2(0.5, 0.5) : vec2(0.5, 0.45);

  // twig / stem drawn behind the leaves
  if (u_twig > 0.0001) {
    float best = 9.0;
    float bestS = 0.0;
    if (useStem) {
      vec2 prev = stemAt(0.0);
      for (int k = 1; k <= 12; k++) {
        float s = float(k) / 12.0;
        vec2 cur = stemAt(s);
        float hh;
        float d = segDist(p, prev, cur, hh);
        if (d < best) { best = d; bestS = (float(k - 1) + hh) / 12.0; }
        prev = cur;
      }
    } else {
      float hh;
      best = segDist(p, vec2(0.5, 0.0), C, hh);
      bestS = hh * 0.5;
    }
    float tw = u_twig * (1.0 - 0.6 * bestS) + 0.6 / u_size;
    float ta = 1.0 - smoothstep(tw - aa, tw + aa, best);
    if (ta > 0.0) {
      acc = vec4(u_twigCol * (0.8 + 0.2 * (1.0 - bestS)) * ta, ta);
      hAcc = 0.3 * ta;
    }
  }

  // pass 0 (Back Fill): a larger, darker copy of every leaf behind the clump closes the gaps
  for (int pass = 0; pass < 2; pass++) {
  if (pass == 0 && u_backFill < 0.001) continue;
  float gs = pass == 0 ? 1.0 + 0.45 * u_backFill : 1.0;
  float dk = pass == 0 ? 1.0 - 0.55 * u_backFill : 1.0;
  for (int i = 0; i < MAXN; i++) {
    if (i >= N) break;
    vec2 r1 = rnd(i, 1);
    vec2 r2 = rnd(i, 2);
    vec2 r3 = rnd(i, 3);
    float fi = (float(i) + 0.5) / float(N);
    float depth = fi; // later leaves are drawn on top
    float len = u_leafSize * (1.0 - u_sizeRand * r1.x) * gs;
    vec2 base;
    float ang; // 0 = up, positive = clockwise (to the right)
    if (u_layout == 0) {
      float th = (float(i) * 2.39996) + (r2.x - 0.5) * u_angleRand * 1.5;
      float fore = mix(1.0, 0.5, fi * (0.5 + 0.5 * r2.y)); // front leaves point at the viewer
      len *= fore;
      base = C + vec2(sin(th), cos(th)) * (u_spread * 0.2 * sqrt(r1.y) - len * 0.3 * fi);
      ang = th;
    } else if (u_layout == 2) {
      float th = float(i) * 2.39996 + (r2.x - 0.5) * u_angleRand;
      len *= mix(1.0, 0.45, fi);
      base = C + vec2(sin(th), cos(th)) * 0.02;
      ang = th;
    } else {
      // along the stem, alternating sides; drooping leaves hang down
      // Density Along Twig: evenly spaced fi through the inverse CDF bunches leaves where the curve is high
      float s = useStem ? mix(0.1, 0.98, lutF(u_dist, fi)) : fi;
      if (i == N - 1 && u_layout != 3) s = 1.0;
      base = stemAt(s);
      vec2 tg = normalize(stemAt(min(1.0, s + 0.02)) - stemAt(max(0.0, s - 0.02)));
      float tAng = atan(tg.x, tg.y);
      float sideS = (i % 2 == 0) ? 1.0 : -1.0;
      float open = needle ? mix(0.35, 0.8, u_spread) : mix(0.5, 1.15, u_spread);
      ang = tAng + sideS * open + (r2.x - 0.5) * u_angleRand * 0.9;
      if (i == N - 1 && u_layout != 3) ang = tAng + (r2.x - 0.5) * 0.2;
      if (u_layout == 3) ang = mix(ang, PI * sign(ang + 0.0001), 0.55);
      len *= mix(1.0, 0.7, s * (u_layout == 1 ? 0.6 : 0.2));
      len *= lutF(u_sizeAlong, s);
      depth = 0.3 + 0.7 * r3.y;
    }
    // Size Along (radial layouts: from the first leaf drawn to the last)
    if (u_layout == 0 || u_layout == 2) len *= lutF(u_sizeAlong, fi);
    if (len < 0.004) continue;
    vec2 dir = vec2(sin(ang), cos(ang));
    vec2 q = p - base;
    float along = dot(q, dir);
    if (along < -0.02 || along > len * 1.02) continue;
    float across = dir.y * q.x - dir.x * q.y;
    if (abs(across) > len * 0.55) continue;
    vec2 luv = vec2(0.5 + across / len, along / len);
    if (r3.x > 0.5) luv.x = 1.0 - luv.x; // mirror half of the leaves
    vec4 s;
    bool two = u_has_leaf2 == 1 && r2.y > 0.5;
    if (u_has_leaf == 1 && !two) s = textureLod(u_leaf, luv, 0.0);
    else if (u_has_leaf2 == 1 && (two || u_has_leaf == 0)) s = textureLod(u_leaf2, luv, 0.0);
    else s = builtinLeaf(luv, needle);
    if (luv.x < 0.0 || luv.x > 1.0 || luv.y < 0.0 || luv.y > 1.0) s = vec4(0.0);
    if (s.a <= 0.002) continue;
    // per-leaf colour variation and inner shading
    vec3 c = s.rgb;
    float v = (r1.y - 0.5) * u_colorVar;
    c *= 1.0 + v * 0.6;
    c = mix(c, c * vec3(1.15, 1.05, 0.6), max(0.0, (r3.y - 0.6)) * u_colorVar * 1.5);
    float shade = mix(1.0 - u_shade * 0.65, 1.0, depth);
    if (u_layout == 0 || u_layout == 2) shade *= mix(1.0 - u_shade * 0.35, 1.0, smoothstep(0.0, u_leafSize * 0.8, length(p - C)));
    c *= shade * dk;
    acc.rgb = c * s.a + acc.rgb * (1.0 - s.a);
    acc.a = s.a + acc.a * (1.0 - s.a);
    float lh = (0.35 + 0.55 * depth + 0.1 * dot(s.rgb, vec3(0.3, 0.59, 0.11))) * (pass == 0 ? 0.5 : 1.0);
    hAcc = lh * s.a + hAcc * (1.0 - s.a);
  }
  }
  // acc is premultiplied; emit() wants straight colour
  emit(acc.a > 0.0001 ? acc.rgb / acc.a : vec3(0.0), acc.a, hAcc / max(acc.a, 1e-4));
}
`;

/* ---------------------------------------------------------------- Grass Tuft */
const FS_GRASS = `${FOLIAGE_HEAD}
uniform sampler2D u_blade;
uniform int u_has_blade;
uniform sampler2D u_blade2;
uniform int u_has_blade2;
uniform float u_count;
uniform float u_height;
uniform float u_heightRand;
uniform float u_width;
uniform float u_spread;
uniform float u_fan;
uniform float u_bend;
uniform vec3 u_colBase;
uniform vec3 u_colTip;
uniform float u_dry;
uniform vec3 u_dryCol;
uniform float u_colorVar;
const int MAXN = 96;
vec2 bladeAt(vec2 b, float ang, float h, float bend, float s) {
  return b + vec2(sin(ang) * s * h + sign(ang + 0.0001) * bend * s * s * h * 0.45, cos(ang) * s * h - bend * s * s * h * 0.3);
}
void main() {
  vec2 p = v_uv;
  int N = int(clamp(round(u_count), 1.0, float(MAXN)));
  float aa = 1.25 / u_size;
  bool hasTex = u_has_blade == 1 || u_has_blade2 == 1;
  vec4 acc = vec4(0.0);
  float hAcc = 0.0;
  for (int i = 0; i < MAXN; i++) {
    if (i >= N) break;
    vec2 r1 = rnd(i, 1);
    vec2 r2 = rnd(i, 2);
    vec2 r3 = rnd(i, 3);
    float bx = 0.5 + (r1.x - 0.5) * u_spread * 0.7;
    vec2 b = vec2(bx, 0.015);
    float ang = (r1.y - 0.5) * u_fan * 1.6 + (bx - 0.5) * u_fan * 1.2;
    float h = u_height * 0.95 * (1.0 - u_heightRand * r2.x);
    float bend = u_bend * (0.4 + 0.6 * r2.y);
    float padW = hasTex ? u_width * 4.0 : u_width;
    // quick reject on the bounding box
    if (abs(p.x - bx) > h * (abs(sin(ang)) + 0.45 * bend) + padW + aa + 0.01 || p.y > h + 0.03) continue;
    float best = 9.0, bestS = 0.0, bestSide = 0.0;
    vec2 prev = b;
    for (int k = 1; k <= 8; k++) {
      float s = float(k) / 8.0;
      vec2 cur = bladeAt(b, ang, h, bend, s);
      vec2 ba = cur - prev;
      float hh = clamp(dot(p - prev, ba) / max(dot(ba, ba), 1.0e-8), 0.0, 1.0);
      vec2 diff = p - (prev + ba * hh);
      float d = length(diff);
      if (d < best) {
        best = d;
        bestS = (float(k - 1) + hh) / 8.0;
        vec2 tg = normalize(ba + vec2(0.0, 1.0e-6));
        bestSide = dot(diff, vec2(tg.y, -tg.x));
      }
      prev = cur;
    }
    if (hasTex) {
      float halfW = u_width * 3.5 * (1.0 - u_heightRand * 0.3 * r3.x) + 0.5 / u_size;
      if (best > halfW + aa) continue;
      vec2 buv = vec2(0.5 + bestSide / max(halfW * 2.0, 1.0e-4), bestS);
      if (r3.x > 0.5) buv.x = 1.0 - buv.x;
      if (buv.x < 0.0 || buv.x > 1.0 || buv.y < 0.0 || buv.y > 1.0) continue;
      bool use2 = u_has_blade2 == 1 && (u_has_blade == 0 || r2.y > 0.5);
      vec4 stex = use2 ? textureLod(u_blade2, buv, 0.0) : textureLod(u_blade, buv, 0.0);
      float edgeFade = 1.0 - smoothstep(halfW - aa, halfW + aa, best);
      float a = stex.a * edgeFade;
      if (a <= 0.002) continue;
      vec3 c = stex.rgb;
      c *= 1.0 + (r3.y - 0.5) * u_colorVar * 0.7;
      float dryAmt = smoothstep(1.0 - u_dry, 1.0 - u_dry + 0.25, bestS + (r3.x - 0.5) * 0.3) * step(0.001, u_dry);
      c = mix(c, u_dryCol, dryAmt);
      c *= 0.65 + 0.35 * smoothstep(0.0, 0.3, bestS);
      acc.rgb = c * a + acc.rgb * (1.0 - a);
      acc.a = a + acc.a * (1.0 - a);
      float bh = 0.3 + 0.5 * (float(i) / float(N)) + 0.2 * dot(c, vec3(0.3, 0.59, 0.11));
      hAcc = bh * a + hAcc * (1.0 - a);
      continue;
    }
    float w = u_width * (1.0 - u_heightRand * 0.3 * r3.x) * pow(1.0 - bestS, 0.75) + 0.4 / u_size;
    float a = 1.0 - smoothstep(w - aa, w + aa, best);
    if (a <= 0.002) continue;
    vec3 c = mix(u_colBase, u_colTip, bestS);
    c *= 1.0 + (r3.y - 0.5) * u_colorVar * 0.7;
    float dryAmt = smoothstep(1.0 - u_dry, 1.0 - u_dry + 0.25, bestS + (r3.x - 0.5) * 0.3) * step(0.001, u_dry);
    c = mix(c, u_dryCol, dryAmt);
    float xn = clamp(best / max(w, 1e-4), 0.0, 1.0);
    c *= 0.85 + 0.2 * (1.0 - xn);
    c *= 0.55 + 0.45 * smoothstep(0.0, 0.35, bestS);
    acc.rgb = c * a + acc.rgb * (1.0 - a);
    acc.a = a + acc.a * (1.0 - a);
    float bh = 0.3 + 0.5 * (float(i) / float(N)) + 0.2 * (1.0 - xn);
    hAcc = bh * a + hAcc * (1.0 - a);
  }
  emit(acc.a > 0.0001 ? acc.rgb / acc.a : vec3(0.0), acc.a, hAcc / max(acc.a, 1e-4));
}
`;

const bark: ExtraNodeSpec = {
  def: {
    type: 'bark',
    label: 'Bark',
    category: 'Foliage',
    inputs: [],
    outputs: [...OUTPUTS.map((o) => (o.id === 'mask' ? { id: 'mask', label: 'Lichen' } : o)), ...CELL_PORTS],
    portParams: { ...PORT_PARAMS, ...CELL_PARAMS },
    params: [
      {
        key: 'barkType',
        label: 'Type',
        type: 'select',
        options: [
          { value: 'furrowed', label: 'Furrowed (oak)' },
          { value: 'plated', label: 'Plated (pine)' },
          { value: 'birch', label: 'Smooth (birch)' },
          { value: 'fibrous', label: 'Fibrous (cedar)' },
          { value: 'ringed', label: 'Ringed (palm)' },
        ],
        default: 'furrowed',
      },
      { key: 'cols', label: 'Columns', type: 'range', min: 1, max: 24, step: 1, default: 6 },
      { key: 'rows', label: 'Rows', type: 'range', min: 1, max: 24, step: 1, default: 2 },
      { key: 'depth', label: 'Depth', type: 'range', min: 0, max: 1, step: 0.05, default: 0.5 },
      { key: 'detail', label: 'Detail', type: 'range', min: 0, max: 1, step: 0.05, default: 0.5 },
      { key: 'warp', label: 'Warp', type: 'range', min: 0, max: 1, step: 0.05, default: 0.35 },
      { key: 'colorA', label: 'Dark', type: 'color', default: '#21160e' },
      { key: 'colorB', label: 'Mid', type: 'color', default: '#4f3a28' },
      { key: 'colorC', label: 'Light', type: 'color', default: '#8a6f55' },
      { key: 'variation', label: 'Variation', type: 'range', min: 0, max: 1, step: 0.05, default: 0.4 },
      { key: 'lichen', label: 'Lichen / Moss', type: 'range', min: 0, max: 1, step: 0.05, default: 0 },
      { key: 'lichenColor', label: 'Lichen Color', type: 'color', default: '#6f8a3a' },
      SEED(),
      OUTPUT_PARAM,
    ],
  },
  fs: FS_BARK,
  samplers: [],
  uniforms: (p) => ({
    u_type: pick(p, 'barkType', ['furrowed', 'plated', 'birch', 'fibrous', 'ringed'], 'furrowed'),
    u_cols: num(p, 'cols', 6),
    u_rows: num(p, 'rows', 2),
    u_depth: num(p, 'depth', 0.5),
    u_detail: num(p, 'detail', 0.5),
    u_warp: num(p, 'warp', 0.35),
    u_colA: hex(p.colorA),
    u_colB: hex(p.colorB),
    u_colC: hex(p.colorC),
    u_var: num(p, 'variation', 0.4),
    u_lichen: num(p, 'lichen', 0),
    u_lichenCol: hex(p.lichenColor),
    u_seed: { i: Math.round(num(p, 'seed', 1)) },
    u_out: pick(p, 'output', ['color','height','mask','id','edge','x','y'], 'color'),
  }),
};

const LEAF_SHAPES = ['ovate', 'lanceolate', 'round', 'heart', 'maple', 'oak', 'needle', 'frond'];
const leaf: ExtraNodeSpec = {
  def: {
    type: 'leaf',
    label: 'Leaf',
    category: 'Foliage',
    inputs: [],
    outputs: OUTPUTS,
    portParams: PORT_PARAMS,
    params: [
      {
        key: 'shape',
        label: 'Shape',
        type: 'select',
        options: [
          { value: 'ovate', label: 'Ovate (beech)' },
          { value: 'lanceolate', label: 'Lanceolate (willow)' },
          { value: 'round', label: 'Round (aspen)' },
          { value: 'heart', label: 'Heart (linden)' },
          { value: 'maple', label: 'Palmate (maple)' },
          { value: 'oak', label: 'Lobed (oak)' },
          { value: 'needle', label: 'Needle (pine)' },
          { value: 'frond', label: 'Frond (palm/fern)' },
        ],
        default: 'ovate',
      },
      { key: 'length', label: 'Length', type: 'range', min: 0.3, max: 0.98, step: 0.02, default: 0.8 },
      { key: 'width', label: 'Width', type: 'range', min: 0.1, max: 1.2, step: 0.02, default: 0.55 },
      { key: 'tip', label: 'Pointy Tip', type: 'range', min: 0, max: 1, step: 0.05, default: 0.5 },
      { key: 'serration', label: 'Serration', type: 'range', min: 0, max: 1, step: 0.05, default: 0.2 },
      { key: 'teeth', label: 'Teeth', type: 'range', min: 6, max: 60, step: 1, default: 24 },
      { key: 'lobes', label: 'Lobes', type: 'range', min: 2, max: 12, step: 1, default: 5 },
      { key: 'lobeDepth', label: 'Lobe Depth', type: 'range', min: 0, max: 1, step: 0.05, default: 0.55 },
      { key: 'bend', label: 'Bend', type: 'range', min: -1, max: 1, step: 0.05, default: 0.1 },
      { key: 'veins', label: 'Veins', type: 'range', min: 0, max: 1, step: 0.05, default: 0.6 },
      { key: 'veinCount', label: 'Vein Count', type: 'range', min: 3, max: 20, step: 1, default: 8 },
      { key: 'stem', label: 'Stem', type: 'range', min: 0, max: 0.4, step: 0.02, default: 0.1 },
      { key: 'colorBase', label: 'Base Color', type: 'color', default: '#2f5a1c' },
      { key: 'colorTip', label: 'Tip Color', type: 'color', default: '#6f9e35' },
      { key: 'colorVein', label: 'Vein Color', type: 'color', default: '#9cbf5a' },
      { key: 'edge', label: 'Edge Tint', type: 'range', min: 0, max: 1, step: 0.05, default: 0 },
      { key: 'edgeColor', label: 'Edge Color', type: 'color', default: '#b5852f' },
      { key: 'spots', label: 'Holes / Spots', type: 'range', min: 0, max: 1, step: 0.05, default: 0 },
      SEED(),
      OUTPUT_PARAM,
    ],
  },
  fs: FS_LEAF,
  samplers: [],
  uniforms: (p) => ({
    u_shape: pick(p, 'shape', LEAF_SHAPES, 'ovate'),
    u_length: num(p, 'length', 0.8),
    u_width: num(p, 'width', 0.55),
    u_tip: num(p, 'tip', 0.5),
    u_serr: num(p, 'serration', 0.2),
    u_serrN: num(p, 'teeth', 24),
    u_lobes: num(p, 'lobes', 5),
    u_lobeDepth: num(p, 'lobeDepth', 0.55),
    u_bend: num(p, 'bend', 0.1),
    u_veins: num(p, 'veins', 0.6),
    u_veinN: num(p, 'veinCount', 8),
    u_stem: num(p, 'stem', 0.1),
    u_colBase: hex(p.colorBase),
    u_colTip: hex(p.colorTip),
    u_colVein: hex(p.colorVein),
    u_edge: num(p, 'edge', 0),
    u_edgeCol: hex(p.edgeColor),
    u_spots: num(p, 'spots', 0),
    u_seed: { i: Math.round(num(p, 'seed', 1)) },
    u_out: outIdx(p),
  }),
};

const CLUMP_LAYOUTS = ['round', 'twig', 'rosette', 'drooping', 'needles'];
const leafClump: ExtraNodeSpec = {
  def: {
    type: 'leaf_clump',
    label: 'Leaf Clump',
    category: 'Foliage',
    inputs: [
      { id: 'leaf', label: 'Leaf' },
      { id: 'leaf2', label: 'Leaf 2' },
    ],
    outputs: OUTPUTS,
    portParams: PORT_PARAMS,
    params: [
      {
        key: 'layout',
        label: 'Layout',
        type: 'select',
        options: [
          { value: 'round', label: 'Round cluster' },
          { value: 'twig', label: 'Twig spray' },
          { value: 'rosette', label: 'Rosette (top view)' },
          { value: 'drooping', label: 'Drooping (willow)' },
          { value: 'needles', label: 'Needle twig (conifer)' },
        ],
        default: 'round',
      },
      { key: 'count', label: 'Leaves', type: 'range', min: 1, max: 96, step: 1, default: 24 },
      { key: 'leafSize', label: 'Leaf Size', type: 'range', min: 0.08, max: 0.7, step: 0.01, default: 0.4 },
      { key: 'sizeRand', label: 'Size Rand', type: 'range', min: 0, max: 0.8, step: 0.05, default: 0.3 },
      { key: 'spread', label: 'Spread', type: 'range', min: 0, max: 1, step: 0.05, default: 0.6 },
      { key: 'angleRand', label: 'Angle Rand', type: 'range', min: 0, max: 1, step: 0.05, default: 0.4 },
      { key: 'bend', label: 'Stem Bend', type: 'range', min: -1, max: 1, step: 0.05, default: 0.15 },
      { key: 'twig', label: 'Twig Width', type: 'range', min: 0, max: 0.03, step: 0.001, default: 0.008 },
      { key: 'twigColor', label: 'Twig Color', type: 'color', default: '#4a3523' },
      { key: 'shade', label: 'Inner Shade', type: 'range', min: 0, max: 1, step: 0.05, default: 0.5 },
      { key: 'colorVar', label: 'Color Variation', type: 'range', min: 0, max: 1, step: 0.05, default: 0.35 },
      { key: 'backFill', label: 'Back Fill', type: 'range', min: 0, max: 1, step: 0.05, default: 0 },
      { key: 'density', label: 'Density Along Twig', type: 'curve', default: '[[0,0.5],[1,0.5]]', inspectorOnly: true },
      { key: 'sizeAlong', label: 'Leaf Size Along Twig', type: 'curve', default: '[[0,1],[1,1]]', inspectorOnly: true },
      SEED(),
      OUTPUT_PARAM,
    ],
  },
  fs: FS_CLUMP,
  samplers: [
    ['u_leaf', 'leaf'],
    ['u_leaf2', 'leaf2'],
  ],
  uniforms: (p) => ({
    u_layout: pick(p, 'layout', CLUMP_LAYOUTS, 'round'),
    u_count: num(p, 'count', 24),
    u_leafSize: num(p, 'leafSize', 0.4),
    u_sizeRand: num(p, 'sizeRand', 0.3),
    u_spread: num(p, 'spread', 0.6),
    u_angleRand: num(p, 'angleRand', 0.4),
    u_bend: num(p, 'bend', 0.15),
    u_twig: num(p, 'twig', 0.008),
    u_twigCol: hex(p.twigColor),
    u_shade: num(p, 'shade', 0.5),
    u_colorVar: num(p, 'colorVar', 0.35),
    u_backFill: num(p, 'backFill', 0),
    u_dist: { table: densityLut(p.density ?? '[[0,0.5],[1,0.5]]') },
    u_sizeAlong: { table: curveLut(p.sizeAlong ?? '[[0,1],[1,1]]') },
    u_seed: { i: Math.round(num(p, 'seed', 1)) },
    u_out: outIdx(p),
  }),
};

const grassTuft: ExtraNodeSpec = {
  def: {
    type: 'grass_tuft',
    label: 'Grass Tuft',
    category: 'Foliage',
    inputs: [
      { id: 'blade', label: 'Blade' },
      { id: 'blade2', label: 'Blade 2' },
    ],
    outputs: OUTPUTS,
    portParams: PORT_PARAMS,
    params: [
      { key: 'count', label: 'Blades', type: 'range', min: 1, max: 96, step: 1, default: 28 },
      { key: 'height', label: 'Height', type: 'range', min: 0.2, max: 1, step: 0.02, default: 0.85 },
      { key: 'heightRand', label: 'Height Rand', type: 'range', min: 0, max: 0.9, step: 0.05, default: 0.45 },
      { key: 'width', label: 'Blade Width', type: 'range', min: 0.003, max: 0.06, step: 0.001, default: 0.014 },
      { key: 'spread', label: 'Base Spread', type: 'range', min: 0, max: 1, step: 0.05, default: 0.35 },
      { key: 'fan', label: 'Fan', type: 'range', min: 0, max: 1, step: 0.05, default: 0.45 },
      { key: 'bend', label: 'Bend', type: 'range', min: 0, max: 1, step: 0.05, default: 0.3 },
      { key: 'colorBase', label: 'Root Color', type: 'color', default: '#24401a' },
      { key: 'colorTip', label: 'Tip Color', type: 'color', default: '#8db84a' },
      { key: 'dry', label: 'Dry Tips', type: 'range', min: 0, max: 1, step: 0.05, default: 0.15 },
      { key: 'dryColor', label: 'Dry Color', type: 'color', default: '#c8b46a' },
      { key: 'colorVar', label: 'Color Variation', type: 'range', min: 0, max: 1, step: 0.05, default: 0.35 },
      SEED(),
      OUTPUT_PARAM,
    ],
  },
  fs: FS_GRASS,
  samplers: [
    ['u_blade', 'blade'],
    ['u_blade2', 'blade2'],
  ],
  uniforms: (p) => ({
    u_count: num(p, 'count', 28),
    u_height: num(p, 'height', 0.85),
    u_heightRand: num(p, 'heightRand', 0.45),
    u_width: num(p, 'width', 0.014),
    u_spread: num(p, 'spread', 0.35),
    u_fan: num(p, 'fan', 0.45),
    u_bend: num(p, 'bend', 0.3),
    u_colBase: hex(p.colorBase),
    u_colTip: hex(p.colorTip),
    u_dry: num(p, 'dry', 0.15),
    u_dryCol: hex(p.dryColor),
    u_colorVar: num(p, 'colorVar', 0.35),
    u_seed: { i: Math.round(num(p, 'seed', 1)) },
    u_out: outIdx(p),
  }),
};

export const FOLIAGE_NODES: Record<string, ExtraNodeSpec> = {
  bark,
  leaf,
  leaf_clump: leafClump,
  grass_tuft: grassTuft,
};

