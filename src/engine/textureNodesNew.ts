/**
 * Texture Maker nodes, batch 3: Season Tint, Needle Sprig, Flower and Atlas
 * Packer. Same data-driven spec as textureNodesExtra.ts / textureNodesFoliage.ts.
 * Season Tint is the first node driven by a gradient widget param (see
 * rampCurve.ts); its palette is baked into a LUT uniform.
 */
import type { TextureNodeDef } from './types';
import type { ExtraNodeSpec } from './textureNodesExtra';
import { FOLIAGE_HEAD, OUTPUTS, OUTPUT_PARAM, PORT_PARAMS, SEED, hex, num, outIdx, pick, str } from './textureNodesFoliage';
import { GLSL_LUT, curveLut, gradientLut } from './rampCurve';

type Param = TextureNodeDef['params'][number];

/* ------------------------------------------------------------ Season Tint */

const SEASON_PALETTE = '[[0,"#4f8a2a"],[0.3,"#8fa83a"],[0.5,"#d9a62b"],[0.68,"#c4521e"],[0.85,"#7a3b1c"],[1,"#5e4a33"]]';

const FS_SEASON = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform float u_size;
uniform sampler2D u_in;
uniform sampler2D u_mask;
uniform int u_has_mask;
uniform highp sampler2D u_pal;
uniform float u_season;
uniform float u_strength;
uniform float u_variation;
uniform float u_scale;
uniform int u_affect; // 0 all, 1 greens only
uniform float u_keep; // keep original shading 0..1
uniform int u_seed;
${GLSL_LUT}
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
float hash(ivec2 p, int per) {
  p = ivec2(mod(vec2(p), float(per)));
  uint h = uint(p.x) * 1597334677u ^ uint(p.y) * 3812015801u ^ uint(u_seed) * 2654435761u;
  h = (h ^ (h >> 15u)) * 0x85ebca6bu;
  h = (h ^ (h >> 13u)) * 0xc2b2ae35u;
  h ^= h >> 16u;
  return float(h & 0x00ffffffu) / float(0x01000000u);
}
// periodic value noise, so a tiling input stays tileable
float vnoise(vec2 uv, int per) {
  vec2 p = fract(uv) * float(per);
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i, per), hash(i + ivec2(1, 0), per), f.x), mix(hash(i + ivec2(0, 1), per), hash(i + ivec2(1, 1), per), f.x), f.y);
}
vec3 rgb2hsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + 1.0e-10)), d / (q.x + 1.0e-10), q.x);
}
void main() {
  vec4 c = texture(u_in, v_uv);
  int per = int(max(1.0, round(u_scale)));
  float n = vnoise(v_uv, per) * 0.65 + vnoise(v_uv, per * 3) * 0.35;
  // variation turns some areas earlier/later than others (mostly earlier, like real trees)
  float s = clamp(u_season + (n - 0.4) * u_variation * 0.8, 0.0, 1.0);
  vec3 ref = lutC(u_pal, 0.0);
  vec3 target = lutC(u_pal, s);
  float lr = max(luma(ref), 0.03);
  float li = luma(c.rgb);
  vec3 shaded = target * clamp(li / lr, 0.0, 2.5);
  vec3 tinted = mix(target, shaded, u_keep);
  float w = 1.0;
  if (u_affect == 1) {
    vec3 hsv = rgb2hsv(c.rgb);
    // yellow-green .. cyan-green hues with some saturation
    w = smoothstep(0.1, 0.17, hsv.x) * (1.0 - smoothstep(0.48, 0.56, hsv.x)) * smoothstep(0.08, 0.2, hsv.y);
  }
  if (u_has_mask == 1) w *= luma(texture(u_mask, v_uv).rgb);
  outColor = vec4(clamp(mix(c.rgb, tinted, clamp(u_strength * w, 0.0, 1.0)), 0.0, 1.0), c.a);
}
`;

const seasonTint: ExtraNodeSpec = {
  def: {
    type: 'season_tint',
    label: 'Season Tint',
    category: 'Filter',
    inputs: [
      { id: 'in', label: 'In' },
      { id: 'mask', label: 'Mask' },
    ],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'season', label: 'Season', type: 'range', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'palette', label: 'Green → Autumn → Dead', type: 'gradient', default: SEASON_PALETTE },
      { key: 'strength', label: 'Strength', type: 'range', min: 0, max: 1, step: 0.05, default: 1 },
      { key: 'variation', label: 'Variation', type: 'range', min: 0, max: 1, step: 0.05, default: 0.35 },
      { key: 'scale', label: 'Variation Scale', type: 'range', min: 1, max: 32, step: 1, default: 6 },
      { key: 'keep', label: 'Keep Shading', type: 'range', min: 0, max: 1, step: 0.05, default: 1 },
      {
        key: 'affect',
        label: 'Affect',
        type: 'select',
        options: [
          { value: 'greens', label: 'Greens only' },
          { value: 'all', label: 'Everything' },
        ],
        default: 'greens',
      },
      SEED(),
    ],
  },
  fs: FS_SEASON,
  samplers: [
    ['u_in', 'in'],
    ['u_mask', 'mask'],
  ],
  uniforms: (p) => ({
    u_pal: { table: gradientLut(p.palette ?? SEASON_PALETTE, 'linear') },
    u_season: num(p, 'season', 0.5),
    u_strength: num(p, 'strength', 1),
    u_variation: num(p, 'variation', 0.35),
    u_scale: num(p, 'scale', 6),
    u_keep: num(p, 'keep', 1),
    u_affect: { i: str(p, 'affect', 'greens') === 'all' ? 0 : 1 },
    u_seed: { i: Math.round(num(p, 'seed', 1)) },
  }),
};

/* ----------------------------------------------------------- Needle Sprig */

const FS_NEEDLE = `${FOLIAGE_HEAD}
uniform int u_type; // 0 fir (flat), 1 spruce (all round), 2 pine (long, at tips)
uniform float u_length;
uniform float u_branches;
uniform float u_spread;
uniform float u_droop;
uniform float u_needleLen;
uniform float u_density;
uniform float u_needleW;
uniform float u_angle;
uniform float u_twig;
uniform vec3 u_colBase;
uniform vec3 u_colTip;
uniform vec3 u_twigCol;
uniform float u_colorVar;
uniform float u_brown;
const int MAXB = 12;
vec4 acc;
float hAcc;
void over(vec3 c, float a, float h) {
  acc.rgb = c * a + acc.rgb * (1.0 - a);
  acc.a = a + acc.a * (1.0 - a);
  hAcc = h * a + hAcc * (1.0 - a);
}
// one branch: straight chord a -> a + dir * L, drooped sideways by u_droop
void branch(vec2 p, vec2 a, vec2 dir, float L, float tw, int bi, float aa, float depth) {
  vec2 nrm = vec2(-dir.y, dir.x);
  vec2 d = p - a;
  float u = dot(d, dir);
  float reach = u_needleLen * 1.25 + tw + aa;
  if (u < -reach || u > L + reach) return;
  float t = clamp(u / L, 0.0, 1.0);
  float side0 = sign(dot(dir, vec2(1.0, 0.0)) + 1.0e-4);
  float v = dot(d, nrm) - u_droop * L * 0.35 * t * t * -side0;
  if (abs(v) > reach) return;
  // needles first (twig drawn on top)
  float spacing = mix(0.03, 0.006, u_density);
  float ang = u_angle;
  int perSpot = u_type == 2 ? 3 : u_type == 1 ? 2 : 1;
  float sgn = v >= 0.0 ? 1.0 : -1.0;
  float av = abs(v);
  for (int j = 0; j < 3; j++) {
    if (j >= perSpot) break;
    float aj = clamp(ang + (u_type == 2 ? (float(j) - 1.0) * 0.28 : u_type == 1 ? (float(j) - 0.5) * 0.7 : 0.0), 0.08, 3.06);
    // the needle whose line passes through this pixel starts near u - |v| * cot(angle)
    float sa = max(sin(aj), 0.08);
    float k0 = floor((u - av * cos(aj) / sa) / spacing);
    // angle jitter (0.1 rad) shifts the start by about |v| * 0.1 / sin^2
    int win = int(clamp(ceil(av * 0.1 / (sa * sa) / spacing) + 2.0, 3.0, 10.0));
    for (int dk = -10; dk <= 10; dk++) {
      if (dk < -win || dk > win) continue;
      float k = k0 + float(dk);
      float uk = k * spacing;
      if (uk < 0.0 || uk > L) continue;
      float tk = uk / L;
      // pine needles grow in tufts toward the twig tips
      if (u_type == 2 && tk < 0.45) continue;
      int id = int(k) * 7 + j + bi * 1013 + (sgn > 0.0 ? 0 : 50021);
      vec2 r = rnd(id, 11);
      vec2 r2 = rnd(id, 12);
      float lenScale = u_type == 1 ? mix(0.45, 1.0, r.x) : u_type == 2 ? mix(0.8, 1.05, r.x) : mix(0.85, 1.0, r.x);
      // shorter needles toward the tip of the twig
      float nl = u_needleLen * lenScale * (u_type == 2 ? 1.0 : mix(1.0, 0.55, tk * tk));
      float a2 = aj + (r.y - 0.5) * 0.2;
      vec2 base = vec2(uk, 0.0);
      vec2 tip = base + vec2(cos(a2), sin(a2)) * nl;
      float hh;
      float dd = segDist(vec2(u, av), base, tip, hh);
      float w = u_needleW * (1.0 - 0.75 * hh) + 0.35 / u_size;
      float al = 1.0 - smoothstep(w - aa, w + aa, dd);
      if (al <= 0.002) continue;
      vec3 c = mix(u_colBase, u_colTip, hh * 0.7 + tk * 0.3);
      c *= 1.0 + (r2.x - 0.5) * u_colorVar * 0.6;
      c = mix(c, vec3(0.45, 0.3, 0.16), step(1.0 - u_brown, r2.y) * 0.85);
      float xn = clamp(dd / max(w, 1.0e-4), 0.0, 1.0);
      c *= 0.8 + 0.25 * (1.0 - xn);
      c *= mix(0.65, 1.0, depth);
      over(c, al, 0.35 + 0.4 * depth + 0.15 * (1.0 - xn));
    }
  }
  float twW = tw * (1.0 - 0.6 * t) + 0.3 / u_size;
  if (u > -aa && u < L + aa) {
    float al = 1.0 - smoothstep(twW - aa, twW + aa, abs(v));
    if (al > 0.002) over(u_twigCol * (0.85 + 0.25 * (1.0 - abs(v) / max(twW, 1.0e-4))), al, 0.6 + 0.3 * depth);
  }
}
void main() {
  vec2 p = v_uv;
  float aa = 1.1 / u_size;
  acc = vec4(0.0);
  hAcc = 0.0;
  vec2 r0 = rnd(0, 3);
  vec2 a = vec2(0.5 + (r0.x - 0.5) * 0.04, 0.03);
  float L = 0.92 * u_length;
  vec2 dir = normalize(vec2((r0.y - 0.5) * 0.12, 1.0));
  int B = int(clamp(round(u_branches), 0.0, float(MAXB)));
  // side twigs (behind the main twig)
  for (int b = 0; b < MAXB; b++) {
    if (b >= B) break;
    vec2 r = rnd(b, 5);
    float f = mix(0.12, 0.82, (float(b) + 0.5 + (r.x - 0.5) * 0.4) / float(max(B, 1)));
    float sgn = (b % 2 == 0) ? 1.0 : -1.0;
    vec2 o = a + dir * L * f;
    float phi = u_spread * (0.75 + 0.25 * r.y);
    vec2 bd = normalize(dir * cos(phi) + vec2(dir.y, -dir.x) * sin(phi) * sgn);
    float bl = L * 0.55 * (1.0 - 0.65 * f) * (0.85 + 0.3 * r.x);
    branch(p, o, bd, bl, u_twig * 0.7, b + 1, aa, 0.45 + 0.35 * f);
  }
  branch(p, a, dir, L, u_twig, 0, aa, 1.0);
  emit(acc.a > 0.0001 ? acc.rgb / acc.a : vec3(0.0), acc.a, hAcc / max(acc.a, 1.0e-4));
}
`;

const NEEDLE_TYPES = ['fir', 'spruce', 'pine'];
const needleSprig: ExtraNodeSpec = {
  def: {
    type: 'needle_sprig',
    label: 'Needle Sprig',
    category: 'Foliage',
    inputs: [],
    outputs: OUTPUTS,
    portParams: PORT_PARAMS,
    params: [
      {
        key: 'sprigType',
        label: 'Type',
        type: 'select',
        options: [
          { value: 'fir', label: 'Fir (flat rows)' },
          { value: 'spruce', label: 'Spruce (short, all round)' },
          { value: 'pine', label: 'Pine (long tufts)' },
        ],
        default: 'fir',
      },
      { key: 'length', label: 'Twig Length', type: 'range', min: 0.3, max: 1, step: 0.02, default: 0.9 },
      { key: 'branches', label: 'Side Twigs', type: 'range', min: 0, max: 12, step: 1, default: 6 },
      { key: 'spread', label: 'Side Angle', type: 'range', min: 0.2, max: 1.4, step: 0.05, default: 0.75 },
      { key: 'droop', label: 'Droop', type: 'range', min: -1, max: 1, step: 0.05, default: 0.2 },
      { key: 'needleLen', label: 'Needle Length', type: 'range', min: 0.01, max: 0.3, step: 0.005, default: 0.06 },
      { key: 'density', label: 'Needle Density', type: 'range', min: 0, max: 1, step: 0.05, default: 0.6 },
      { key: 'needleW', label: 'Needle Width', type: 'range', min: 0.001, max: 0.012, step: 0.0005, default: 0.004 },
      { key: 'angle', label: 'Needle Angle', type: 'range', min: 0.2, max: 1.5, step: 0.05, default: 1.0 },
      { key: 'twig', label: 'Twig Width', type: 'range', min: 0, max: 0.03, step: 0.001, default: 0.006 },
      { key: 'colorBase', label: 'Base Color', type: 'color', default: '#1f3a22' },
      { key: 'colorTip', label: 'Tip Color', type: 'color', default: '#4f7d3a' },
      { key: 'twigColor', label: 'Twig Color', type: 'color', default: '#5a3d24' },
      { key: 'colorVar', label: 'Color Variation', type: 'range', min: 0, max: 1, step: 0.05, default: 0.35 },
      { key: 'brown', label: 'Dead Needles', type: 'range', min: 0, max: 1, step: 0.05, default: 0.05 },
      SEED(),
      OUTPUT_PARAM,
    ],
  },
  fs: FS_NEEDLE,
  samplers: [],
  uniforms: (p) => {
    const type = pick(p, 'sprigType', NEEDLE_TYPES, 'fir');
    return {
      u_type: type,
      u_length: num(p, 'length', 0.9),
      u_branches: num(p, 'branches', 6),
      u_spread: num(p, 'spread', 0.75),
      u_droop: num(p, 'droop', 0.2),
      u_needleLen: num(p, 'needleLen', 0.06),
      u_density: num(p, 'density', 0.6),
      u_needleW: num(p, 'needleW', 0.004),
      u_angle: num(p, 'angle', 1.0),
      u_twig: num(p, 'twig', 0.006),
      u_colBase: hex(p.colorBase),
      u_colTip: hex(p.colorTip),
      u_twigCol: hex(p.twigColor),
      u_colorVar: num(p, 'colorVar', 0.35),
      u_brown: num(p, 'brown', 0.05),
      u_seed: { i: Math.round(num(p, 'seed', 1)) },
      u_out: outIdx(p),
    };
  },
};

/* ----------------------------------------------------------------- Flower */

const FS_FLOWER = `${FOLIAGE_HEAD}
uniform float u_count;
uniform float u_sizeP;
uniform float u_sizeRand;
uniform float u_spreadP;
uniform float u_petals;
uniform int u_shape; // 0 round, 1 pointed, 2 notched (heart), 3 strap (daisy)
uniform float u_petalW;
uniform float u_layers;
uniform float u_centerP;
uniform float u_cup;
uniform vec3 u_colIn;
uniform vec3 u_colOut;
uniform vec3 u_colCenter;
uniform float u_colorVar;
uniform float u_stripes;
const int MAXF = 16;
const float PI = 3.14159265;
vec4 acc;
float hAcc;
void over(vec3 c, float a, float h) {
  acc.rgb = c * a + acc.rgb * (1.0 - a);
  acc.a = a + acc.a * (1.0 - a);
  hAcc = h * a + hAcc * (1.0 - a);
}
float halfWidth(float s) {
  float w;
  if (u_shape == 0) w = sqrt(max(1.0 - pow(2.0 * pow(s, 0.75) - 1.0, 2.0), 0.0));
  else if (u_shape == 1) w = sin(PI * pow(s, 0.8)) * sqrt(1.0 - s * 0.5);
  else if (u_shape == 2) w = sqrt(max(1.0 - pow(2.0 * pow(s, 0.6) - 1.0, 2.0), 0.0));
  else w = smoothstep(0.0, 0.12, s) * sqrt(max(1.0 - pow(max(s - 0.85, 0.0) / 0.15, 2.0), 0.0));
  return max(w, 0.0);
}
void main() {
  vec2 p = v_uv;
  float aa = 1.1 / u_size;
  acc = vec4(0.0);
  hAcc = 0.0;
  int N = int(clamp(round(u_count), 1.0, float(MAXF)));
  int NL = int(clamp(round(u_layers), 1.0, 3.0));
  for (int f = 0; f < MAXF; f++) {
    if (f >= N) break;
    vec2 r1 = rnd(f, 1);
    vec2 r2 = rnd(f, 2);
    vec2 c0 = vec2(0.5);
    float R = u_sizeP * 0.48 * (1.0 - u_sizeRand * r2.x);
    if (N > 1) {
      // sunflower spiral keeps flowers apart; spread scales it
      float k = (float(f) + 0.5) / float(N);
      float ga = float(f) * 2.39996 + r1.x * 0.6;
      c0 = vec2(0.5) + vec2(cos(ga), sin(ga)) * sqrt(k) * (0.5 - R) * u_spreadP;
    }
    vec2 d = p - c0;
    // cupped flowers seen from slightly above: squash vertically
    d.y /= mix(1.0, 0.6, u_cup);
    float r = length(d);
    if (r > R + aa * 2.0) continue;
    float rot = r1.y * 6.2831853;
    float ang = atan(d.y, d.x) - rot;
    vec3 tintVar = vec3(1.0 + (r2.y - 0.5) * u_colorVar * 0.5);
    float rc = R * u_centerP;
    for (int l = 0; l < 3; l++) {
      if (l >= NL) break;
      int layer = NL - 1 - l; // outer layer first
      float n = max(3.0, round(u_petals));
      float sector = 6.2831853 / n;
      float off = float(layer) * sector * 0.5;
      float Lp = R * (1.0 - 0.22 * float(layer));
      float k0 = round((ang - off) / sector);
      for (int dk = -1; dk <= 1; dk++) {
        float k = k0 + float(dk);
        float pa = k * sector + off;
        vec2 dir = vec2(cos(pa), sin(pa));
        vec2 q = vec2(dot(vec2(cos(ang), sin(ang)) * r, dir), dot(vec2(cos(ang), sin(ang)) * r, vec2(-dir.y, dir.x)));
        vec2 rr = rnd(f * 131 + int(mod(k, n)) + layer * 4099, 7);
        float lp = Lp * (0.9 + 0.15 * rr.x);
        float s = (q.x - rc * 0.4) / max(lp - rc * 0.4, 1.0e-4);
        if (s < 0.0 || s > 1.0) continue;
        // width 1 = neighbouring petals just touch at their widest point
        float wmax = u_petalW * lp * 0.7 * sin(PI / n);
        float w = halfWidth(s) * wmax;
        float dd = abs(q.y) - w;
        if (u_shape == 2) {
          // notch at the tip: cut a V into the middle of the petal end
          float sCut = 1.0 - 0.22 * max(0.0, 1.0 - abs(q.y) / max(0.45 * wmax, 1.0e-4));
          dd = max(dd, (s - sCut) * lp);
        }
        float al = 1.0 - smoothstep(-aa, aa, dd);
        if (al <= 0.002) continue;
        float yn = clamp(abs(q.y) / max(w, 1.0e-4), 0.0, 1.0);
        vec3 c = mix(u_colIn, u_colOut, smoothstep(0.0, 1.0, s)) * tintVar;
        c *= 1.0 + (rr.y - 0.5) * u_colorVar * 0.3;
        c *= 1.0 - u_stripes * 0.25 * (0.5 + 0.5 * cos(yn * 14.0)) * (1.0 - s);
        // darker rim so overlapping petals read as separate
        c *= 0.62 + 0.38 * (1.0 - pow(yn, 3.0)) * (1.0 - 0.3 * smoothstep(0.85, 1.0, s));
        c *= mix(0.72, 1.0, float(l) / max(float(NL - 1), 1.0));
        float h = 0.35 + 0.35 * (1.0 - yn * yn) * sin(PI * s) + 0.1 * float(l);
        over(c, al, h);
      }
    }
    // center disc with seeds
    if (rc > 0.0) {
      float al = 1.0 - smoothstep(rc - aa, rc + aa, r);
      if (al > 0.002) {
        float rn = r / rc;
        vec2 g = d / rc * 6.0;
        vec2 cell = floor(g);
        vec2 hs = rnd(int(cell.x + 64.0) * 131 + int(cell.y + 64.0) + f * 7919, 9);
        float dots = 1.0 - smoothstep(0.2, 0.42, length(fract(g) - 0.25 - hs * 0.5));
        vec3 c = u_colCenter * (0.75 + 0.45 * dots) * (1.0 - 0.35 * rn * rn);
        over(c, al, 0.8 + 0.15 * (1.0 - rn) + 0.05 * dots);
      }
    }
  }
  emit(acc.a > 0.0001 ? acc.rgb / acc.a : vec3(0.0), acc.a, hAcc / max(acc.a, 1.0e-4));
}
`;

const FLOWER_SHAPES = ['round', 'pointed', 'notched', 'strap'];
const flower: ExtraNodeSpec = {
  def: {
    type: 'flower',
    label: 'Flower',
    category: 'Foliage',
    inputs: [],
    outputs: OUTPUTS,
    portParams: PORT_PARAMS,
    params: [
      { key: 'count', label: 'Flowers', type: 'range', min: 1, max: 16, step: 1, default: 1 },
      { key: 'size', label: 'Size', type: 'range', min: 0.1, max: 1, step: 0.02, default: 0.9 },
      { key: 'sizeRand', label: 'Size Rand', type: 'range', min: 0, max: 0.8, step: 0.05, default: 0.25 },
      { key: 'spread', label: 'Spread', type: 'range', min: 0, max: 1, step: 0.05, default: 0.85 },
      { key: 'petals', label: 'Petals', type: 'range', min: 3, max: 32, step: 1, default: 6 },
      {
        key: 'petalShape',
        label: 'Petal Shape',
        type: 'select',
        options: [
          { value: 'round', label: 'Round (rose, apple)' },
          { value: 'pointed', label: 'Pointed (lily, star)' },
          { value: 'notched', label: 'Notched (cherry)' },
          { value: 'strap', label: 'Strap (daisy)' },
        ],
        default: 'round',
      },
      { key: 'petalWidth', label: 'Petal Width', type: 'range', min: 0.2, max: 3, step: 0.05, default: 1.2 },
      { key: 'layers', label: 'Layers', type: 'range', min: 1, max: 3, step: 1, default: 1 },
      { key: 'center', label: 'Center Size', type: 'range', min: 0, max: 0.6, step: 0.02, default: 0.2 },
      { key: 'cup', label: 'Tilt', type: 'range', min: 0, max: 1, step: 0.05, default: 0 },
      { key: 'colorInner', label: 'Inner Color', type: 'color', default: '#f6c6d8' },
      { key: 'colorOuter', label: 'Outer Color', type: 'color', default: '#e0569a' },
      { key: 'colorCenter', label: 'Center Color', type: 'color', default: '#f2c230' },
      { key: 'stripes', label: 'Stripes', type: 'range', min: 0, max: 1, step: 0.05, default: 0.3 },
      { key: 'colorVar', label: 'Color Variation', type: 'range', min: 0, max: 1, step: 0.05, default: 0.3 },
      SEED(),
      OUTPUT_PARAM,
    ],
  },
  fs: FS_FLOWER,
  samplers: [],
  uniforms: (p) => ({
    u_count: num(p, 'count', 1),
    u_sizeP: num(p, 'size', 0.9),
    u_sizeRand: num(p, 'sizeRand', 0.25),
    u_spreadP: num(p, 'spread', 0.85),
    u_petals: num(p, 'petals', 6),
    u_shape: pick(p, 'petalShape', FLOWER_SHAPES, 'round'),
    u_petalW: num(p, 'petalWidth', 1.2),
    u_layers: num(p, 'layers', 1),
    u_centerP: num(p, 'center', 0.2),
    u_cup: num(p, 'cup', 0),
    u_colIn: hex(p.colorInner),
    u_colOut: hex(p.colorOuter),
    u_colCenter: hex(p.colorCenter),
    u_stripes: num(p, 'stripes', 0.3),
    u_colorVar: num(p, 'colorVar', 0.3),
    u_seed: { i: Math.round(num(p, 'seed', 1)) },
    u_out: outIdx(p),
  }),
};

/* ----------------------------------------------------------- Atlas Packer */

const ATLAS_SLOTS = 9;
const ATLAS_LAYOUTS: Array<[string, string, number, number]> = [
  ['2x1', '2 × 1 (side by side)', 2, 1],
  ['1x2', '1 × 2 (stacked)', 1, 2],
  ['2x2', '2 × 2', 2, 2],
  ['3x1', '3 × 1', 3, 1],
  ['4x1', '4 × 1 (strip)', 4, 1],
  ['3x2', '3 × 2', 3, 2],
  ['4x2', '4 × 2', 4, 2],
  ['3x3', '3 × 3', 3, 3],
];

const FS_ATLAS = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform float u_size;
${Array.from({ length: ATLAS_SLOTS }, (_, i) => `uniform sampler2D u_t${i};\nuniform int u_has_in${i + 1};`).join('\n')}
uniform vec2 u_grid;
uniform float u_pad;
uniform int u_fit; // 0 stretch, 1 fit (keep square)
uniform vec4 u_bg;
vec4 slot(int i, vec2 uv) {
${Array.from({ length: ATLAS_SLOTS }, (_, i) => `  if (i == ${i}) return u_has_in${i + 1} == 1 ? texture(u_t${i}, uv) : u_bg;`).join('\n')}
  return u_bg;
}
void main() {
  vec2 g = u_grid;
  // cells are numbered in reading order from the top left
  vec2 cuv = vec2(v_uv.x, 1.0 - v_uv.y) * g;
  vec2 cell = min(floor(cuv), g - 1.0);
  vec2 f = cuv - cell; // 0..1 inside the cell, y down
  int idx = int(cell.y * g.x + cell.x);
  // padding around each cell, in cell units
  vec2 padv = vec2(u_pad) * g;
  vec2 lo = padv;
  vec2 hi = 1.0 - padv;
  if (u_fit == 1) {
    // keep the source square: letterbox inside the (possibly wide/tall) cell
    float aspect = g.y / g.x; // cell width / height in texture space
    vec2 ext = hi - lo;
    vec2 sq = aspect > 1.0 ? vec2(ext.y / aspect, ext.y) : vec2(ext.x, ext.x * aspect);
    vec2 mid = (lo + hi) * 0.5;
    lo = mid - sq * 0.5;
    hi = mid + sq * 0.5;
  }
  vec2 uv = (f - lo) / max(hi - lo, vec2(1.0e-5));
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    outColor = u_bg;
    return;
  }
  outColor = slot(idx, vec2(uv.x, 1.0 - uv.y));
}
`;

const atlasParams: Param[] = [
  {
    key: 'layout',
    label: 'Layout',
    type: 'select',
    options: ATLAS_LAYOUTS.map(([value, label]) => ({ value, label })),
    default: '2x2',
  },
  { key: 'padding', label: 'Padding', type: 'range', min: 0, max: 0.05, step: 0.0025, default: 0.005 },
  {
    key: 'fit',
    label: 'Fit',
    type: 'select',
    options: [
      { value: 'fit', label: 'Keep square' },
      { value: 'stretch', label: 'Stretch to cell' },
    ],
    default: 'fit',
  },
  {
    key: 'background',
    label: 'Background',
    type: 'select',
    options: [
      { value: 'transparent', label: 'Transparent' },
      { value: 'black', label: 'Black' },
      { value: 'flat_normal', label: 'Flat normal' },
      { value: 'white', label: 'White' },
    ],
    default: 'transparent',
  },
];

const atlasPacker: ExtraNodeSpec = {
  def: {
    type: 'atlas_packer',
    label: 'Atlas Packer',
    category: 'Tiling',
    inputs: Array.from({ length: ATLAS_SLOTS }, (_, i) => ({ id: `in${i + 1}`, label: `Cell ${i + 1}` })),
    outputs: [{ id: 'out', label: 'Atlas' }],
    params: atlasParams,
  },
  fs: FS_ATLAS,
  samplers: Array.from({ length: ATLAS_SLOTS }, (_, i) => [`u_t${i}`, `in${i + 1}`] as [string, string]),
  uniforms: (p) => {
    const lay = ATLAS_LAYOUTS.find((l) => l[0] === str(p, 'layout', '2x2')) || ATLAS_LAYOUTS[2];
    const bg = str(p, 'background', 'transparent');
    return {
      u_grid: [lay[2], lay[3]],
      u_pad: num(p, 'padding', 0.005),
      u_fit: { i: str(p, 'fit', 'fit') === 'stretch' ? 0 : 1 },
      u_bg: bg === 'black' ? [0, 0, 0, 1] : bg === 'white' ? [1, 1, 1, 1] : bg === 'flat_normal' ? [0.5, 0.5, 1, 1] : [0, 0, 0, 0],
    };
  },
};

/* ---------------------------------------------------- Leaf Shape from Curve */

const LEAF_OUTLINE = '[[0,0],[0.12,0.5],[0.4,0.95],[0.72,0.72],[1,0]]';
const LEAF_RIB = '[[0,0.5],[1,0.5]]';

const FS_LEAF_SHAPE = `${FOLIAGE_HEAD}${GLSL_LUT}
uniform highp sampler2D u_outline;
uniform highp sampler2D u_rib;
uniform sampler2D u_veinsIn;
uniform int u_has_veins;
uniform float u_length;
uniform float u_width;
uniform float u_asym;
uniform float u_serr;
uniform float u_teeth;
uniform float u_veins;
uniform float u_veinN;
uniform float u_veinAng;
uniform float u_stem;
uniform vec3 u_colBase;
uniform vec3 u_colTip;
uniform vec3 u_colVein;
uniform float u_edge;
uniform vec3 u_edgeCol;
uniform float u_colorVar;
void main() {
  vec2 p = v_uv;
  float aa = 1.1 / u_size;
  float y0 = 0.02 + u_stem;
  float L = (0.98 - y0) * u_length;
  float t = (p.y - y0) / L;
  // midrib: the Midrib curve bends it sideways (0.5 = straight)
  float rib = 0.5 + (lutF(u_rib, clamp(t, 0.0, 1.0)) - 0.5) * 0.8;
  float d = p.x - rib;
  float side = d >= 0.0 ? 1.0 : -1.0;
  float w = lutF(u_outline, clamp(t, 0.0, 1.0)) * u_width * 0.5 * (1.0 + u_asym * side);
  // serration: saw teeth along the edge pointing to the tip
  float tooth = fract(t * u_teeth);
  w *= 1.0 - u_serr * 0.12 * tooth;
  float inside = (t >= 0.0 && t <= 1.0) ? w - abs(d) : -1.0;
  float a = smoothstep(-aa, aa, inside);
  // stem below the blade
  float stemW = 0.006 + 0.3 / u_size;
  float hh;
  float sd = segDist(p, vec2(0.5 + (lutF(u_rib, 0.0) - 0.5) * 0.8, 0.02), vec2(0.5 + (lutF(u_rib, 0.0) - 0.5) * 0.8, y0 + 0.01), hh);
  float stemA = u_stem > 0.001 ? 1.0 - smoothstep(stemW - aa, stemW + aa, sd) : 0.0;
  float an = clamp(abs(d) / max(w, 1e-4), 0.0, 1.0);
  vec3 c = mix(u_colBase, u_colTip, clamp(t, 0.0, 1.0));
  c *= 1.0 + (rnd(int(floor(t * 40.0)) + int(side) * 97, 3).x - 0.5) * u_colorVar * 0.15;
  // veins: midrib + side veins running out toward the tip
  float midV = 1.0 - smoothstep(0.0035, 0.0035 + aa * 1.5, abs(d));
  float cotA = 1.0 / tan(clamp(u_veinAng, 0.2, 1.5));
  float ph = (t * L - abs(d) * cotA) / max(L / u_veinN, 1e-3);
  float fp = fract(ph);
  // perpendicular distance to the nearest side vein, in uv
  float vd = min(fp, 1.0 - fp) * (L / u_veinN) * sin(clamp(u_veinAng, 0.2, 1.5));
  float vw = 0.0022 * (1.0 - an * 0.7);
  float sideV = (1.0 - smoothstep(vw, vw + aa * 1.5, vd)) * step(0.0, ph) * (1.0 - smoothstep(0.75, 0.98, an));
  float veinAmt = max(midV, sideV * 0.8) * u_veins;
  if (u_has_veins == 1) veinAmt = max(veinAmt, dot(texture(u_veinsIn, p).rgb, vec3(0.333)) * u_veins);
  c = mix(c, u_colVein, veinAmt);
  c = mix(c, u_edgeCol, smoothstep(0.7, 1.0, an) * u_edge);
  c *= 0.85 + 0.15 * (1.0 - an * an);
  float h = (0.45 + 0.45 * (1.0 - an * an)) - veinAmt * 0.15;
  vec3 col = mix(u_colVein * 0.75, c, a);
  float alpha = max(a, stemA);
  if (a < stemA) h = 0.5;
  emit(col, alpha, h);
}
`;

const leafShape: ExtraNodeSpec = {
  def: {
    type: 'leaf_shape',
    label: 'Leaf Shape (Curve)',
    category: 'Foliage',
    inputs: [{ id: 'veins', label: 'Veins' }],
    outputs: OUTPUTS,
    portParams: PORT_PARAMS,
    params: [
      { key: 'outline', label: 'Outline (width along leaf)', type: 'curve', default: LEAF_OUTLINE },
      { key: 'midrib', label: 'Midrib Bend', type: 'curve', default: LEAF_RIB },
      { key: 'length', label: 'Length', type: 'range', min: 0.3, max: 1, step: 0.02, default: 0.95 },
      { key: 'width', label: 'Width', type: 'range', min: 0.1, max: 1, step: 0.02, default: 0.55 },
      { key: 'asym', label: 'Asymmetry', type: 'range', min: -0.5, max: 0.5, step: 0.05, default: 0 },
      { key: 'serration', label: 'Serration', type: 'range', min: 0, max: 1, step: 0.05, default: 0 },
      { key: 'teeth', label: 'Teeth', type: 'range', min: 4, max: 60, step: 1, default: 22 },
      { key: 'veins', label: 'Veins', type: 'range', min: 0, max: 1, step: 0.05, default: 0.6 },
      { key: 'veinCount', label: 'Vein Count', type: 'range', min: 2, max: 24, step: 1, default: 8 },
      { key: 'veinAngle', label: 'Vein Angle', type: 'range', min: 0.2, max: 1.5, step: 0.05, default: 0.7 },
      { key: 'stem', label: 'Stem', type: 'range', min: 0, max: 0.3, step: 0.01, default: 0.06 },
      { key: 'colorBase', label: 'Base Color', type: 'color', default: '#2f5a1c' },
      { key: 'colorTip', label: 'Tip Color', type: 'color', default: '#6f9e35' },
      { key: 'colorVein', label: 'Vein Color', type: 'color', default: '#9cbf5a' },
      { key: 'edge', label: 'Edge Tint', type: 'range', min: 0, max: 1, step: 0.05, default: 0 },
      { key: 'edgeColor', label: 'Edge Color', type: 'color', default: '#b5852f' },
      { key: 'colorVar', label: 'Color Variation', type: 'range', min: 0, max: 1, step: 0.05, default: 0.3 },
      SEED(),
      OUTPUT_PARAM,
    ],
  },
  fs: FS_LEAF_SHAPE,
  samplers: [['u_veinsIn', 'veins']],
  uniforms: (p) => ({
    u_outline: { table: curveLut(p.outline ?? LEAF_OUTLINE) },
    u_rib: { table: curveLut(p.midrib ?? LEAF_RIB) },
    u_length: num(p, 'length', 0.95),
    u_width: num(p, 'width', 0.55),
    u_asym: num(p, 'asym', 0),
    u_serr: num(p, 'serration', 0),
    u_teeth: num(p, 'teeth', 22),
    u_veins: num(p, 'veins', 0.6),
    u_veinN: num(p, 'veinCount', 8),
    u_veinAng: num(p, 'veinAngle', 0.7),
    u_stem: num(p, 'stem', 0.06),
    u_colBase: hex(p.colorBase),
    u_colTip: hex(p.colorTip),
    u_colVein: hex(p.colorVein),
    u_edge: num(p, 'edge', 0),
    u_edgeCol: hex(p.edgeColor),
    u_colorVar: num(p, 'colorVar', 0.3),
    u_seed: { i: Math.round(num(p, 'seed', 1)) },
    u_out: outIdx(p),
  }),
};

/** Grid size of an Atlas Packer layout (cols, rows), e.g. for exporters. */
export function atlasGrid(layout: string): [number, number] {
  const lay = ATLAS_LAYOUTS.find((l) => l[0] === layout) || ATLAS_LAYOUTS[2];
  return [lay[2], lay[3]];
}

export const NEW_NODES: Record<string, ExtraNodeSpec> = {
  season_tint: seasonTint,
  needle_sprig: needleSprig,
  flower,
  atlas_packer: atlasPacker,
  leaf_shape: leafShape,
};
