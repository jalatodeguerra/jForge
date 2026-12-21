/**
 * Advanced Tiling nodes for the Texture Maker:
 *  - Offset / Seam Check (offset_wrap): UV wrap offset, mirror/repeat wrap, 2x2/3x3 tiling check, & seam guides
 *  - Stochastic Tile (stochastic_tile): integer-periodic triangular lattice with contrast-preserving blend, scale/flip/lum jitter, & normal-map tangent rotation
 *  - Smart Seam Tile (smart_seam): 2-way/4-way height/luma-guided noise-warped seam blender with tone equalization & seam mask output
 *  - PBR Tile Grid (tile_grid): multi-pattern/procedural tile grid outputting Color, Height, Normal, Cell ID, & Edge Distance
 *  - Tileable Transform (tile_transform): lattice-locked rotation/scale/shear/flip with optional normal-map tangent rotation
 */
import type { ExtraNodeSpec } from './textureNodesExtra';
import { hex, num, str, pick, SEED } from './textureNodesFoliage';

const TILING_HEAD = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform float u_size;
vec2 hash22t(vec2 p, int seed) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973) + float(seed) * 0.0137);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float hash21t(vec2 p, int seed) {
  return hash22t(p, seed).x;
}
float pNoise(vec2 uv, float period, int seed) {
  vec2 p = fract(uv) * period;
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21t(mod(i, period), seed);
  float b = hash21t(mod(i + vec2(1.0, 0.0), period), seed);
  float c = hash21t(mod(i + vec2(0.0, 1.0), period), seed);
  float d = hash21t(mod(i + vec2(1.0, 1.0), period), seed);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float pFbm(vec2 uv, float period, int seed) {
  float s = 0.0, a = 0.5, n = 0.0, per = period;
  for (int o = 0; o < 4; o++) {
    s += a * pNoise(uv, per, seed + o * 29);
    n += a;
    a *= 0.5;
    per *= 2.0;
  }
  return s / n;
}
vec3 rotateNormalXY(vec3 rgb, float ang, vec2 flipSign) {
  vec2 nxy = (rgb.xy * 2.0 - 1.0) * flipSign;
  float ca = cos(ang), sa = sin(ang);
  vec2 r = vec2(nxy.x * ca - nxy.y * sa, nxy.x * sa + nxy.y * ca);
  return vec3(r * 0.5 + 0.5, rgb.z);
}
`;

/* ----------------------------------------------------- 1. Offset / Seam Check */
const FS_OFFSET_WRAP = `${TILING_HEAD}
uniform sampler2D u_in;
uniform float u_offX;
uniform float u_offY;
uniform float u_repeat;
uniform int u_invert;
uniform int u_wrapMode; // 0 repeat, 1 mirror
uniform int u_guides;

vec2 wrapCoord(vec2 p) {
  if (u_wrapMode == 1) {
    return 1.0 - abs(mod(p, 2.0) - 1.0);
  }
  return fract(p);
}

void main() {
  vec2 off = vec2(u_offX, u_offY) * (u_invert == 1 ? -1.0 : 1.0);
  float rep = max(1.0, round(u_repeat));
  vec2 baseUv = v_uv * rep + off;
  vec2 uv = wrapCoord(baseUv);
  vec4 c = texture(u_in, uv);
  if (u_guides == 1) {
    vec2 d = abs(fract(v_uv * rep + off - 0.5) - 0.5);
    float px = (1.5 * rep) / max(64.0, u_size);
    float dashX = step(0.5, fract(v_uv.y * 24.0));
    float dashY = step(0.5, fract(v_uv.x * 24.0));
    float line = max(step(d.x, px) * dashX, step(d.y, px) * dashY);
    c.rgb = mix(c.rgb, vec3(0.71, 0.95, 0.42), line * 0.85);
    c.a = max(c.a, line);
  }
  outColor = c;
}
`;

const offsetWrap: ExtraNodeSpec = {
  def: {
    type: 'offset_wrap',
    label: 'Offset / Seam Check',
    category: 'Tiling',
    inputs: [{ id: 'in', label: 'In' }],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'offsetX', label: 'Offset X', type: 'range', min: -1, max: 1, step: 0.05, default: 0.5 },
      { key: 'offsetY', label: 'Offset Y', type: 'range', min: -1, max: 1, step: 0.05, default: 0.5 },
      { key: 'repeat', label: 'Preview Tiling', type: 'range', min: 1, max: 4, step: 1, default: 1 },
      {
        key: 'direction',
        label: 'Direction',
        type: 'select',
        options: [
          { value: 'forward', label: 'Offset (+)' },
          { value: 'inverse', label: 'Restore (-)' },
        ],
        default: 'forward',
      },
      {
        key: 'wrapMode',
        label: 'Wrap Mode',
        type: 'select',
        options: [
          { value: 'repeat', label: 'Repeat (Toroidal)' },
          { value: 'mirror', label: 'Mirror' },
        ],
        default: 'repeat',
      },
      {
        key: 'guides',
        label: 'Seam Guides',
        type: 'select',
        options: [
          { value: 'no', label: 'Off' },
          { value: 'yes', label: 'Show Seams' },
        ],
        default: 'no',
      },
    ],
  },
  fs: FS_OFFSET_WRAP,
  samplers: [['u_in', 'in']],
  uniforms: (p) => ({
    u_offX: num(p, 'offsetX', 0.5),
    u_offY: num(p, 'offsetY', 0.5),
    u_repeat: num(p, 'repeat', 1),
    u_invert: { i: str(p, 'direction', 'forward') === 'inverse' ? 1 : 0 },
    u_wrapMode: { i: str(p, 'wrapMode', 'repeat') === 'mirror' ? 1 : 0 },
    u_guides: { i: str(p, 'guides', 'no') === 'yes' ? 1 : 0 },
  }),
};

/* ----------------------------------------------------- 2. Stochastic Tile */
const FS_STOCHASTIC_TILE = `${TILING_HEAD}
uniform sampler2D u_in;
uniform float u_scale;
uniform float u_scaleRand;
uniform float u_rotRand;
uniform float u_flipRand;
uniform float u_lumRand;
uniform float u_blend;
uniform float u_contrast;
uniform int u_normalMap;
uniform int u_seed;

vec4 sampleTriVertex(ivec2 vid, ivec2 per, vec2 delta, float sc, vec2 ddx, vec2 ddy) {
  ivec2 wid = ivec2(((vid.x % per.x) + per.x) % per.x, ((vid.y % per.y) + per.y) % per.y);
  vec2 rnd = hash22t(vec2(wid), u_seed);
  vec2 rnd2 = hash22t(vec2(wid) + 37.3, u_seed + 173);
  vec2 rnd3 = hash22t(vec2(wid) + 91.7, u_seed + 311);
  float ang = (rnd2.x - 0.5) * 6.2831853 * u_rotRand;
  float tileScale = max(0.25, sc * (1.0 + (rnd2.y - 0.5) * 2.0 * u_scaleRand));
  vec2 flipSign = vec2(
    rnd3.x < u_flipRand * 0.5 ? -1.0 : 1.0,
    rnd3.y < u_flipRand * 0.5 ? -1.0 : 1.0
  );
  float ca = cos(ang), sa = sin(ang);
  vec2 rDelta = vec2(delta.x * ca - delta.y * sa, delta.x * sa + delta.y * ca) * flipSign;
  vec2 suv = fract(rnd + rDelta * tileScale);
  // Rotate analytic derivatives so mip selection is artifact-free across seams
  vec2 rx = vec2(ddx.x * ca - ddx.y * sa, ddx.x * sa + ddx.y * ca) * flipSign * tileScale;
  vec2 ry = vec2(ddy.x * ca - ddy.y * sa, ddy.x * sa + ddy.y * ca) * flipSign * tileScale;
  vec4 c = textureGrad(u_in, suv, rx, ry);
  if (u_normalMap == 1) {
    c.rgb = rotateNormalXY(c.rgb, -ang, flipSign);
  } else if (u_lumRand > 0.001) {
    float lumMul = 1.0 + (rnd3.x - 0.5) * u_lumRand;
    c.rgb = clamp(c.rgb * lumMul, 0.0, 1.0);
  }
  return c;
}

void main() {
  int sc = max(1, int(round(u_scale)));
  int cols = sc * 2;
  int rows = sc * 2;
  ivec2 per = ivec2(cols, rows);
  vec2 grid = vec2(float(cols), float(rows));
  vec2 st = fract(v_uv) * grid;
  int k = int(floor(st.x));
  int r0 = int(floor(st.y));
  int r1 = r0 + 1;
  float fx = st.x - float(k);
  float fy = st.y - float(r0);

  ivec2 id0, id1, id2;
  vec2 d0, d1, d2;
  float w0, w1, w2;

  // Integer-aligned rhombic/triangular lattice: periodic in both X and Y
  if ((r0 & 1) == 0) {
    if (fx < 0.5 * fy) {
      id0 = ivec2(k, r0);     d0 = vec2(fx, fy);
      id1 = ivec2(k, r1);     d1 = vec2(fx - 0.5, fy - 1.0);
      id2 = ivec2(k - 1, r1); d2 = vec2(fx + 0.5, fy - 1.0);
      w0 = 1.0 - fy;
      w1 = 0.5 * fy + fx;
      w2 = 0.5 * fy - fx;
    } else if (fx > 1.0 - 0.5 * fy) {
      id0 = ivec2(k + 1, r0); d0 = vec2(fx - 1.0, fy);
      id1 = ivec2(k + 1, r1); d1 = vec2(fx - 1.5, fy - 1.0);
      id2 = ivec2(k, r1);     d2 = vec2(fx - 0.5, fy - 1.0);
      w0 = 1.0 - fy;
      w1 = fx - (1.0 - 0.5 * fy);
      w2 = fy - w1;
    } else {
      id0 = ivec2(k, r0);     d0 = vec2(fx, fy);
      id1 = ivec2(k + 1, r0); d1 = vec2(fx - 1.0, fy);
      id2 = ivec2(k, r1);     d2 = vec2(fx - 0.5, fy - 1.0);
      w2 = fy;
      w1 = fx - 0.5 * fy;
      w0 = 1.0 - w1 - w2;
    }
  } else {
    float g = 1.0 - fy;
    if (fx < 0.5 * g) {
      id0 = ivec2(k, r1);     d0 = vec2(fx, fy - 1.0);
      id1 = ivec2(k, r0);     d1 = vec2(fx - 0.5, fy);
      id2 = ivec2(k - 1, r0); d2 = vec2(fx + 0.5, fy);
      w0 = fy;
      w1 = 0.5 * g + fx;
      w2 = 0.5 * g - fx;
    } else if (fx > 1.0 - 0.5 * g) {
      id0 = ivec2(k + 1, r1); d0 = vec2(fx - 1.0, fy - 1.0);
      id1 = ivec2(k + 1, r0); d1 = vec2(fx - 1.5, fy);
      id2 = ivec2(k, r0);     d2 = vec2(fx - 0.5, fy);
      w0 = fy;
      w1 = fx - (1.0 - 0.5 * g);
      w2 = g - w1;
    } else {
      id0 = ivec2(k, r1);     d0 = vec2(fx, fy - 1.0);
      id1 = ivec2(k + 1, r1); d1 = vec2(fx - 1.0, fy - 1.0);
      id2 = ivec2(k, r0);     d2 = vec2(fx - 0.5, fy);
      w2 = g;
      w1 = fx - 0.5 * g;
      w0 = 1.0 - w1 - w2;
    }
  }

  vec2 ddx = dFdx(v_uv) * float(sc);
  vec2 ddy = dFdy(v_uv) * float(sc);
  vec4 c0 = sampleTriVertex(id0, per, d0 / grid, float(sc), ddx, ddy);
  vec4 c1 = sampleTriVertex(id1, per, d1 / grid, float(sc), ddx, ddy);
  vec4 c2 = sampleTriVertex(id2, per, d2 / grid, float(sc), ddx, ddy);

  float expPow = mix(8.0, 1.0, clamp(u_blend * 2.0, 0.0, 1.0));
  w0 = pow(max(w0, 1e-5), expPow);
  w1 = pow(max(w1, 1e-5), expPow);
  w2 = pow(max(w2, 1e-5), expPow);
  float bsum = max(w0 + w1 + w2, 1e-5);
  w0 /= bsum; w1 /= bsum; w2 /= bsum;

  vec4 lin = c0 * w0 + c1 * w1 + c2 * w2;
  if (u_contrast > 0.001 && u_normalMap == 0) {
    // Variance-preserving contrast restoration (Deliot & Heitz)
    vec3 meanCol = (c0.rgb + c1.rgb + c2.rgb) / 3.0;
    float denom = max(0.35, sqrt(w0 * w0 + w1 * w1 + w2 * w2));
    vec3 preserved = meanCol + (lin.rgb - meanCol) / denom;
    lin.rgb = clamp(mix(lin.rgb, preserved, u_contrast), 0.0, 1.0);
  }
  if (u_normalMap == 1) {
    vec3 n = normalize(lin.rgb * 2.0 - 1.0);
    lin.rgb = n * 0.5 + 0.5;
  }
  outColor = clamp(lin, 0.0, 1.0);
}
`;

const stochasticTile: ExtraNodeSpec = {
  def: {
    type: 'stochastic_tile',
    label: 'Stochastic Tile',
    category: 'Tiling',
    inputs: [{ id: 'in', label: 'In' }],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'scale', label: 'Scale', type: 'range', min: 1, max: 12, step: 1, default: 2 },
      { key: 'scaleRand', label: 'Scale Rand', type: 'range', min: 0, max: 0.6, step: 0.05, default: 0.1 },
      { key: 'rotRand', label: 'Rot Rand', type: 'range', min: 0, max: 1, step: 0.05, default: 0.5 },
      { key: 'flipRand', label: 'Mirror Rand', type: 'range', min: 0, max: 1, step: 0.05, default: 0 },
      { key: 'lumRand', label: 'Value Rand', type: 'range', min: 0, max: 0.5, step: 0.05, default: 0.08 },
      { key: 'blend', label: 'Blend Softness', type: 'range', min: 0.05, max: 0.5, step: 0.02, default: 0.2 },
      { key: 'preserveContrast', label: 'Keep Contrast', type: 'range', min: 0, max: 1, step: 0.05, default: 0.75 },
      {
        key: 'normalMap',
        label: 'Normal Map',
        type: 'select',
        options: [
          { value: 'no', label: 'Color / Height' },
          { value: 'yes', label: 'Rotate Normals' },
        ],
        default: 'no',
      },
      SEED(),
    ],
  },
  fs: FS_STOCHASTIC_TILE,
  samplers: [['u_in', 'in']],
  uniforms: (p) => ({
    u_scale: num(p, 'scale', 2),
    u_scaleRand: num(p, 'scaleRand', 0.1),
    u_rotRand: num(p, 'rotRand', 0.5),
    u_flipRand: num(p, 'flipRand', 0),
    u_lumRand: num(p, 'lumRand', 0.08),
    u_blend: num(p, 'blend', 0.2),
    u_contrast: num(p, 'preserveContrast', 0.75),
    u_normalMap: { i: str(p, 'normalMap', 'no') === 'yes' ? 1 : 0 },
    u_seed: { i: Math.round(num(p, 'seed', 1)) },
  }),
};

/* ----------------------------------------------------- 3. Smart Seam Tile */
const FS_SMART_SEAM = `${TILING_HEAD}
uniform sampler2D u_in;
uniform sampler2D u_height;
uniform int u_has_height;
uniform int u_patchMode; // 0 2-way, 1 4-way
uniform float u_seamWidth;
uniform float u_sharpness;
uniform float u_warp;
uniform float u_warpScale;
uniform float u_toneMatch;
uniform int u_seed;
uniform int u_out; // 0 result, 1 seam mask

float sampleH(vec2 uv) {
  vec4 c = u_has_height == 1 ? texture(u_height, uv) : texture(u_in, uv);
  return dot(c.rgb, vec3(0.299, 0.587, 0.114));
}

vec3 lowPass(vec2 uv, float r) {
  vec3 s = texture(u_in, uv).rgb * 0.2;
  s += texture(u_in, fract(uv + vec2(r, 0.0))).rgb * 0.2;
  s += texture(u_in, fract(uv - vec2(r, 0.0))).rgb * 0.2;
  s += texture(u_in, fract(uv + vec2(0.0, r))).rgb * 0.2;
  s += texture(u_in, fract(uv - vec2(0.0, r))).rgb * 0.2;
  return s;
}

void main() {
  float sw = max(0.02, u_seamWidth);
  float sharp = mix(0.45, 0.02, clamp(u_sharpness, 0.0, 1.0));
  float n = pFbm(v_uv, max(2.0, round(u_warpScale)), u_seed) - 0.5;

  if (u_patchMode == 1) {
    // 4-way toroidal patch blend with height-guided cut and optional tone equalization
    vec2 shifts[4];
    shifts[0] = vec2(0.0, 0.0);
    shifts[1] = vec2(0.5, 0.0);
    shifts[2] = vec2(0.0, 0.5);
    shifts[3] = vec2(0.5, 0.5);
    float w[4];
    vec4 col[4];
    float h[4];
    float maxH = -1.0;
    for (int i = 0; i < 4; i++) {
      vec2 uvi = fract(v_uv + shifts[i]);
      col[i] = texture(u_in, uvi);
      h[i] = sampleH(uvi);
      vec2 ed = min(uvi, 1.0 - uvi);
      float bw = smoothstep(0.0, sw, ed.x) * smoothstep(0.0, sw, ed.y);
      float nw = clamp(bw + n * u_warp * (1.0 - abs(bw * 2.0 - 1.0)), 0.0, 1.0);
      w[i] = nw;
      maxH = max(maxH, h[i]);
    }
    // Boost weight of taller patch features in overlap zones
    float wsum = 0.0;
    float maxW = 0.0;
    for (int i = 0; i < 4; i++) {
      float hBoost = exp((h[i] - maxH) / max(0.04, sharp));
      w[i] *= mix(1.0, hBoost, clamp(u_sharpness, 0.0, 1.0));
      wsum += w[i];
      maxW = max(maxW, w[i]);
    }
    vec4 outC = vec4(0.0);
    if (wsum > 1e-5) {
      for (int i = 0; i < 4; i++) outC += col[i] * (w[i] / wsum);
    } else {
      outC = 0.25 * (col[0] + col[1] + col[2] + col[3]);
    }
    if (u_toneMatch > 0.001) {
      vec3 lpTarget = lowPass(v_uv, 0.14);
      vec3 lpBlend = vec3(0.0);
      if (wsum > 1e-5) {
        for (int i = 0; i < 4; i++) lpBlend += lowPass(fract(v_uv + shifts[i]), 0.14) * (w[i] / wsum);
        outC.rgb = clamp(outC.rgb + (lpTarget - lpBlend) * u_toneMatch, 0.0, 1.0);
      }
    }
    if (u_out == 1) {
      float seam = wsum > 1e-5 ? 1.0 - clamp(maxW / wsum, 0.0, 1.0) : 1.0;
      outColor = vec4(vec3(clamp(seam * 1.4, 0.0, 1.0)), 1.0);
    } else {
      outColor = clamp(outC, 0.0, 1.0);
    }
    return;
  }

  // 2-way offset blend
  vec2 uvA = v_uv;
  vec2 uvB = fract(v_uv + vec2(0.5));
  vec4 cA = texture(u_in, uvA);
  vec4 cB = texture(u_in, uvB);
  float hA = sampleH(uvA);
  float hB = sampleH(uvB);

  vec2 eDist = min(uvA, 1.0 - uvA);
  float borderA = smoothstep(0.0, sw, min(eDist.x, eDist.y));
  float baseW = clamp(1.0 - borderA + n * u_warp * (1.0 - abs(borderA * 2.0 - 1.0)), 0.0, 1.0);

  float w;
  if (baseW <= 0.001) w = 0.0;
  else if (baseW >= 0.999) w = 1.0;
  else w = smoothstep(-sharp, sharp, (hB - hA) * 0.65 + (baseW * 2.0 - 1.0));

  if (u_toneMatch > 0.001 && w > 0.001) {
    vec3 lpA = lowPass(uvA, 0.14);
    vec3 lpB = lowPass(uvB, 0.14);
    cB.rgb = clamp(cB.rgb + (lpA - lpB) * u_toneMatch, 0.0, 1.0);
  }

  if (u_out == 1) {
    outColor = vec4(vec3(w), 1.0);
  } else {
    outColor = mix(cA, cB, w);
  }
}
`;

const smartSeam: ExtraNodeSpec = {
  def: {
    type: 'smart_seam',
    label: 'Smart Seam Tile',
    category: 'Tiling',
    inputs: [
      { id: 'in', label: 'In' },
      { id: 'height', label: 'Height' },
    ],
    outputs: [
      { id: 'out', label: 'Out' },
      { id: 'seam', label: 'Seam Mask' },
    ],
    portParams: {
      seam: { output: 'seam' },
    },
    params: [
      {
        key: 'patchMode',
        label: 'Method',
        type: 'select',
        options: [
          { value: '4way', label: '4-Way Patch' },
          { value: '2way', label: '2-Way Offset' },
        ],
        default: '4way',
      },
      { key: 'seamWidth', label: 'Seam Width', type: 'range', min: 0.05, max: 0.45, step: 0.02, default: 0.22 },
      { key: 'sharpness', label: 'Height Cut', type: 'range', min: 0, max: 1, step: 0.05, default: 0.65 },
      { key: 'warp', label: 'Seam Warp', type: 'range', min: 0, max: 1, step: 0.05, default: 0.35 },
      { key: 'warpScale', label: 'Warp Scale', type: 'range', min: 2, max: 16, step: 1, default: 6 },
      { key: 'toneMatch', label: 'Tone Equalize', type: 'range', min: 0, max: 1, step: 0.05, default: 0.4 },
      SEED(),
      {
        key: 'output',
        label: 'Output',
        type: 'select',
        options: [
          { value: 'out', label: 'Result' },
          { value: 'seam', label: 'Seam Mask' },
        ],
        default: 'out',
      },
    ],
  },
  fs: FS_SMART_SEAM,
  samplers: [
    ['u_in', 'in'],
    ['u_height', 'height'],
  ],
  uniforms: (p) => ({
    u_patchMode: { i: str(p, 'patchMode', '4way') === '4way' ? 1 : 0 },
    u_seamWidth: num(p, 'seamWidth', 0.22),
    u_sharpness: num(p, 'sharpness', 0.65),
    u_warp: num(p, 'warp', 0.35),
    u_warpScale: num(p, 'warpScale', 6),
    u_toneMatch: num(p, 'toneMatch', 0.4),
    u_seed: { i: Math.round(num(p, 'seed', 1)) },
    u_out: { i: str(p, 'output', 'out') === 'seam' ? 1 : 0 },
  }),
};

/* ----------------------------------------------------- 4. PBR Tile Grid */
const FS_TILE_GRID = `${TILING_HEAD}
uniform sampler2D u_p1;
uniform int u_has_p1;
uniform sampler2D u_p2;
uniform int u_has_p2;
uniform sampler2D u_p3;
uniform int u_has_p3;
uniform sampler2D u_p4;
uniform int u_has_p4;
uniform float u_tileX;
uniform float u_tileY;
uniform float u_stagger;
uniform float u_scale;
uniform float u_scaleRand;
uniform float u_rotRand;
uniform float u_posRand;
uniform float u_lumRand;
uniform float u_gap;
uniform float u_bevel;
uniform float u_tiltRand;
uniform vec3 u_bgColor;
uniform float u_bgAlpha;
uniform int u_shape; // 0 brick, 1 cobble, 2 hex, 3 scale, 4 diamond
uniform int u_layerMode; // 0 height, 1 alpha, 2 random
uniform int u_seed;
uniform int u_out; // 0 color, 1 height, 2 normal, 3 id, 4 edge

vec4 builtinTile(vec2 uv, float roundness, out vec2 grad) {
  vec2 p = uv - 0.5;
  vec2 q = abs(p) * 2.0;
  float sd = 0.0;
  vec2 sg = sign(p);
  if (u_shape == 1) {
    // Cobble: soft squircle
    float k = mix(2.2, 3.8, roundness);
    float norm = pow(pow(max(q.x, 1e-4), k) + pow(max(q.y, 1e-4), k), 1.0 / k);
    sd = norm - 0.92;
    grad = sg * pow(max(q, 1e-4), vec2(k - 1.0)) / max(pow(norm, k - 1.0), 1e-4);
  } else if (u_shape == 2) {
    // Hexagon
    vec2 ap = q;
    float d1 = ap.x * 0.8660254 + ap.y * 0.5;
    sd = max(d1, ap.y) - 0.9;
    grad = d1 > ap.y ? sg * vec2(0.8660254, 0.5) : vec2(0.0, sg.y);
  } else if (u_shape == 3) {
    // Roof scale / shingle (rounded bottom, flat top)
    float bot = p.y < 0.0 ? length(vec2(p.x, p.y * 1.1)) * 2.0 : max(q.x, q.y * 1.02);
    sd = bot - 0.9;
    grad = p.y < 0.0 ? normalize(p + 1e-5) : sg * vec2(step(q.y, q.x), step(q.x, q.y));
  } else if (u_shape == 4) {
    // Diamond
    sd = (q.x + q.y) * 0.65 - 0.85;
    grad = sg * 0.7071;
  } else {
    // Rounded brick
    float r = mix(0.08, 0.35, roundness);
    vec2 b = max(q - (1.0 - r), 0.0);
    sd = length(b) - r;
    if (length(b) > 1e-4) grad = sg * normalize(b);
    else grad = sg * vec2(step(q.y, q.x), step(q.x, q.y));
  }
  float g = u_gap;
  float bev = max(0.02, u_bevel);
  float m = 1.0 - smoothstep(-g - 0.03, -g + 0.015, sd);
  float h = clamp((-sd - g) / bev, 0.0, 1.0);
  h = h * h * (3.0 - 2.0 * h) * m;
  return vec4(vec3(h), m);
}

vec4 samplePattern(int pickIdx, vec2 uv, float roundness, out vec2 grad, out bool isProc) {
  int count = u_has_p1 + u_has_p2 + u_has_p3 + u_has_p4;
  if (count == 0) {
    isProc = true;
    return builtinTile(uv, roundness, grad);
  }
  isProc = false;
  grad = vec2(0.0);
  int slot = pickIdx % count;
  int seen = 0;
  if (u_has_p1 == 1) { if (seen == slot) return textureLod(u_p1, uv, 0.0); seen++; }
  if (u_has_p2 == 1) { if (seen == slot) return textureLod(u_p2, uv, 0.0); seen++; }
  if (u_has_p3 == 1) { if (seen == slot) return textureLod(u_p3, uv, 0.0); seen++; }
  if (u_has_p4 == 1) { if (seen == slot) return textureLod(u_p4, uv, 0.0); }
  isProc = true;
  return builtinTile(uv, roundness, grad);
}

void main() {
  float tx = max(1.0, round(u_tileX));
  float ty = max(1.0, round(u_tileY));
  // Keep vertical stagger seamless across top/bottom borders
  if (u_stagger > 0.001) ty = max(2.0, round(ty * 0.5) * 2.0);
  vec2 g = v_uv * vec2(tx, ty);
  vec2 baseCell = floor(g);

  vec4 bestCol = vec4(u_bgColor * u_bgAlpha, u_bgAlpha);
  float bestH = 0.0;
  float bestOrder = -1.0;
  float bestId = 0.0;
  float bestEdge = 0.0;
  vec3 bestNorm = vec3(0.5, 0.5, 1.0);

  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      vec2 cell = baseCell + vec2(float(dx), float(dy));
      float rowIdx = mod(cell.y, ty);
      float rowOff = mod(rowIdx, 2.0) * u_stagger;
      vec2 wcell = vec2(mod(cell.x, tx), rowIdx);
      vec2 r1 = hash22t(wcell, u_seed);
      vec2 r2 = hash22t(wcell + 19.7, u_seed + 53);
      vec2 r3 = hash22t(wcell + 43.1, u_seed + 131);
      vec2 center = cell + vec2(0.5 + rowOff, 0.5) + (r1 - 0.5) * u_posRand;
      vec2 d = g - center;
      if (d.x > tx * 0.5) d.x -= tx;
      if (d.x < -tx * 0.5) d.x += tx;
      float sc = max(0.1, u_scale * (1.0 + (r2.x - 0.5) * 2.0 * u_scaleRand));
      float ang = (r2.y - 0.5) * 6.2831853 * u_rotRand;
      float ca = cos(ang), sa = sin(ang);
      vec2 suv = vec2(d.x * ca + d.y * sa, -d.x * sa + d.y * ca) / sc + 0.5;
      if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) continue;

      int pickIdx = int(floor(r1.x * 16.0));
      vec2 pGrad;
      bool isProc;
      vec4 s = samplePattern(pickIdx, suv, r2.x, pGrad, isProc);
      if (s.a <= 0.01) continue;

      float lum = dot(s.rgb, vec3(0.299, 0.587, 0.114));
      vec2 tilt = (r3 - 0.5) * u_tiltRand * 1.4;
      float tiltH = dot(suv - 0.5, tilt);
      float h = clamp(lum * s.a * (1.0 + (r1.y - 0.5) * u_lumRand) + tiltH * s.a, 0.0, 1.0);
      float order = u_layerMode == 2 ? r3.x : u_layerMode == 1 ? float(dy * 3 + dx) : h;

      if (order >= bestOrder) {
        bestOrder = order;
        bestH = max(bestH, h);
        vec3 tileRgb = clamp(s.rgb * (1.0 + (r1.y - 0.5) * u_lumRand), 0.0, 1.0);
        if (u_layerMode == 1 && s.a < 0.999) {
          float outA = s.a + bestCol.a * (1.0 - s.a);
          vec3 outRgb = outA > 1e-4 ? (tileRgb * s.a + bestCol.rgb * bestCol.a * (1.0 - s.a)) / outA : vec3(0.0);
          bestCol = vec4(outRgb, outA);
        } else {
          bestCol = vec4(tileRgb, max(u_bgAlpha, s.a));
        }
        bestId = hash21t(wcell + 3.1, u_seed + 97);
        vec2 ed = min(suv, 1.0 - suv) * 2.0;
        bestEdge = isProc ? h : clamp(min(ed.x, ed.y) * s.a, 0.0, 1.0);
        vec2 slope = isProc ? (-pGrad * (1.0 - h) * 1.4 - tilt) : (-tilt);
        vec2 rotSlope = vec2(slope.x * ca - slope.y * sa, slope.x * sa + slope.y * ca);
        bestNorm = normalize(vec3(rotSlope, 1.0)) * 0.5 + 0.5;
      }
    }
  }
  if (u_out == 1) outColor = vec4(vec3(clamp(bestH, 0.0, 1.0)), 1.0);
  else if (u_out == 2) outColor = vec4(bestNorm, 1.0);
  else if (u_out == 3) outColor = vec4(vec3(bestId), 1.0);
  else if (u_out == 4) outColor = vec4(vec3(bestEdge), 1.0);
  else outColor = bestCol;
}
`;

const tileGrid: ExtraNodeSpec = {
  def: {
    type: 'tile_grid',
    label: 'PBR Tile Grid',
    category: 'Tiling',
    inputs: [
      { id: 'p1', label: 'Pattern 1' },
      { id: 'p2', label: 'Pattern 2' },
      { id: 'p3', label: 'Pattern 3' },
      { id: 'p4', label: 'Pattern 4' },
    ],
    outputs: [
      { id: 'out', label: 'Color' },
      { id: 'height', label: 'Height' },
      { id: 'normal', label: 'Normal' },
      { id: 'id', label: 'Cell ID' },
      { id: 'edge', label: 'Edge Dist' },
    ],
    portParams: {
      height: { output: 'height' },
      normal: { output: 'normal' },
      id: { output: 'id' },
      edge: { output: 'edge' },
    },
    params: [
      {
        key: 'shape',
        label: 'Built-in Shape',
        type: 'select',
        options: [
          { value: 'brick', label: 'Rounded Brick' },
          { value: 'cobble', label: 'Cobblestone' },
          { value: 'hex', label: 'Hexagon' },
          { value: 'scale', label: 'Shingle / Scale' },
          { value: 'diamond', label: 'Diamond' },
        ],
        default: 'brick',
      },
      { key: 'tileX', label: 'Tile X', type: 'range', min: 1, max: 16, step: 1, default: 4 },
      { key: 'tileY', label: 'Tile Y', type: 'range', min: 1, max: 16, step: 1, default: 4 },
      { key: 'stagger', label: 'Row Stagger', type: 'range', min: 0, max: 0.5, step: 0.05, default: 0.5 },
      { key: 'scale', label: 'Scale', type: 'range', min: 0.3, max: 1.5, step: 0.05, default: 0.92 },
      { key: 'gap', label: 'Grout / Gap', type: 'range', min: 0, max: 0.35, step: 0.01, default: 0.06 },
      { key: 'bevel', label: 'Edge Bevel', type: 'range', min: 0.02, max: 0.6, step: 0.02, default: 0.18 },
      { key: 'tiltRand', label: 'Tilt Rand', type: 'range', min: 0, max: 1, step: 0.05, default: 0.2 },
      { key: 'scaleRand', label: 'Scale Rand', type: 'range', min: 0, max: 0.5, step: 0.05, default: 0.12 },
      { key: 'rotRand', label: 'Rot Rand', type: 'range', min: 0, max: 1, step: 0.05, default: 0.08 },
      { key: 'posRand', label: 'Pos Rand', type: 'range', min: 0, max: 0.45, step: 0.05, default: 0.1 },
      { key: 'lumRand', label: 'Value Rand', type: 'range', min: 0, max: 0.8, step: 0.05, default: 0.25 },
      {
        key: 'layerMode',
        label: 'Overlap Mode',
        type: 'select',
        options: [
          { value: 'height', label: 'Height (Tallest)' },
          { value: 'alpha', label: 'Alpha Over' },
          { value: 'random', label: 'Random Order' },
        ],
        default: 'height',
      },
      { key: 'bgColor', label: 'Grout Color', type: 'color', default: '#1a1b1e' },
      {
        key: 'bgAlpha',
        label: 'Background',
        type: 'select',
        options: [
          { value: 'opaque', label: 'Opaque Grout' },
          { value: 'transparent', label: 'Transparent' },
        ],
        default: 'opaque',
      },
      SEED(),
      {
        key: 'output',
        label: 'Output',
        type: 'select',
        options: [
          { value: 'color', label: 'Color' },
          { value: 'height', label: 'Height' },
          { value: 'normal', label: 'Normal' },
          { value: 'id', label: 'Cell ID' },
          { value: 'edge', label: 'Edge Distance' },
        ],
        default: 'color',
      },
    ],
  },
  fs: FS_TILE_GRID,
  samplers: [
    ['u_p1', 'p1'],
    ['u_p2', 'p2'],
    ['u_p3', 'p3'],
    ['u_p4', 'p4'],
  ],
  uniforms: (p) => ({
    u_shape: pick(p, 'shape', ['brick', 'cobble', 'hex', 'scale', 'diamond'], 'brick'),
    u_tileX: num(p, 'tileX', 4),
    u_tileY: num(p, 'tileY', 4),
    u_stagger: num(p, 'stagger', 0.5),
    u_scale: num(p, 'scale', 0.92),
    u_gap: num(p, 'gap', 0.06),
    u_bevel: num(p, 'bevel', 0.18),
    u_tiltRand: num(p, 'tiltRand', 0.2),
    u_scaleRand: num(p, 'scaleRand', 0.12),
    u_rotRand: num(p, 'rotRand', 0.08),
    u_posRand: num(p, 'posRand', 0.1),
    u_lumRand: num(p, 'lumRand', 0.25),
    u_layerMode: pick(p, 'layerMode', ['height', 'alpha', 'random'], 'height'),
    u_bgColor: hex(p.bgColor ?? '#1a1b1e'),
    u_bgAlpha: str(p, 'bgAlpha', 'opaque') === 'transparent' ? 0 : 1,
    u_seed: { i: Math.round(num(p, 'seed', 1)) },
    u_out: pick(p, 'output', ['color', 'height', 'normal', 'id', 'edge'], 'color'),
  }),
};

/* ----------------------------------------------------- 5. Tileable Transform */
const FS_TILE_TRANSFORM = `${TILING_HEAD}
uniform sampler2D u_in;
uniform float u_scaleX;
uniform float u_scaleY;
uniform float u_angle;
uniform float u_shearX;
uniform float u_shearY;
uniform float u_offX;
uniform float u_offY;
uniform int u_snapTile;
uniform int u_flip; // 0 none, 1 x, 2 y, 3 xy
uniform int u_normalMap;

void main() {
  float sx = max(1.0, round(u_scaleX));
  float sy = max(1.0, round(u_scaleY));
  float a = radians(u_angle);
  float c = cos(a), s = sin(a);
  vec2 uv;
  float effAng = a;
  if (u_snapTile == 1) {
    // Lattice-locked integer matrix: guarantees 100% seamless tiling for any angle
    vec2 r1 = round(vec2(c, -s) * sx);
    vec2 r2 = round(vec2(s, c) * sy);
    if (dot(r1, r1) < 0.5) r1 = vec2(sx, 0.0);
    if (dot(r2, r2) < 0.5) r2 = vec2(0.0, sy);
    float shX = round(u_shearX * 4.0);
    float shY = round(u_shearY * 4.0);
    vec2 p = v_uv;
    uv = vec2(dot(r1, p) + shX * p.y, dot(r2, p) + shY * p.x) + vec2(u_offX, u_offY);
    effAng = atan(r2.x, r1.x);
  } else {
    vec2 p = v_uv - 0.5;
    p = vec2(p.x + p.y * u_shearX, p.y + p.x * u_shearY);
    p = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
    uv = p * vec2(u_scaleX, u_scaleY) + 0.5 + vec2(u_offX, u_offY);
  }
  vec2 fuv = fract(uv);
  vec2 flipSign = vec2(1.0);
  if (u_flip == 1 || u_flip == 3) { fuv.x = 1.0 - fuv.x; flipSign.x = -1.0; }
  if (u_flip == 2 || u_flip == 3) { fuv.y = 1.0 - fuv.y; flipSign.y = -1.0; }
  vec4 col = texture(u_in, fuv);
  if (u_normalMap == 1) {
    col.rgb = rotateNormalXY(col.rgb, effAng, flipSign);
  }
  outColor = col;
}
`;

const tileTransform: ExtraNodeSpec = {
  def: {
    type: 'tile_transform',
    label: 'Tileable Transform',
    category: 'Tiling',
    inputs: [{ id: 'in', label: 'In' }],
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'scaleX', label: 'Repeat X', type: 'range', min: 1, max: 12, step: 1, default: 2 },
      { key: 'scaleY', label: 'Repeat Y', type: 'range', min: 1, max: 12, step: 1, default: 2 },
      { key: 'angle', label: 'Angle', type: 'range', min: 0, max: 360, step: 5, default: 0 },
      {
        key: 'snapTile',
        label: 'Seamless Lock',
        type: 'select',
        options: [
          { value: 'yes', label: 'Lock to Tile Lattice' },
          { value: 'no', label: 'Free Angle' },
        ],
        default: 'yes',
      },
      {
        key: 'flip',
        label: 'Flip',
        type: 'select',
        options: [
          { value: 'none', label: 'None' },
          { value: 'x', label: 'Flip X' },
          { value: 'y', label: 'Flip Y' },
          { value: 'xy', label: 'Flip X & Y' },
        ],
        default: 'none',
      },
      { key: 'shearX', label: 'Shear X', type: 'range', min: -1, max: 1, step: 0.05, default: 0 },
      { key: 'shearY', label: 'Shear Y', type: 'range', min: -1, max: 1, step: 0.05, default: 0 },
      { key: 'offsetX', label: 'Offset X', type: 'range', min: -1, max: 1, step: 0.02, default: 0 },
      { key: 'offsetY', label: 'Offset Y', type: 'range', min: -1, max: 1, step: 0.02, default: 0 },
      {
        key: 'normalMap',
        label: 'Normal Map',
        type: 'select',
        options: [
          { value: 'no', label: 'Color / Height' },
          { value: 'yes', label: 'Rotate Normals' },
        ],
        default: 'no',
      },
    ],
  },
  fs: FS_TILE_TRANSFORM,
  samplers: [['u_in', 'in']],
  uniforms: (p) => ({
    u_scaleX: num(p, 'scaleX', 2),
    u_scaleY: num(p, 'scaleY', 2),
    u_angle: num(p, 'angle', 0),
    u_shearX: num(p, 'shearX', 0),
    u_shearY: num(p, 'shearY', 0),
    u_offX: num(p, 'offsetX', 0),
    u_offY: num(p, 'offsetY', 0),
    u_snapTile: { i: str(p, 'snapTile', 'yes') === 'yes' ? 1 : 0 },
    u_flip: pick(p, 'flip', ['none', 'x', 'y', 'xy'], 'none'),
    u_normalMap: { i: str(p, 'normalMap', 'no') === 'yes' ? 1 : 0 },
  }),
};

export const TILING_NODES: Record<string, ExtraNodeSpec> = {
  offset_wrap: offsetWrap,
  stochastic_tile: stochasticTile,
  smart_seam: smartSeam,
  tile_grid: tileGrid,
  tile_transform: tileTransform,
};
