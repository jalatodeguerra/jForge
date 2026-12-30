/**
 * Advanced Tiling nodes for the Texture Maker:
 *  - Offset / Seam Check (offset_wrap): UV wrap offset, mirror/repeat wrap, 2x2/3x3 tiling check, & seam guides
 *  - Stochastic Tile (stochastic_tile): integer-periodic triangular lattice with contrast-preserving blend, scale/flip/lum jitter, & normal-map tangent rotation
 *  - Smart Seam Tile (smart_seam): 2-way/4-way height/luma-guided noise-warped seam blender with tone equalization & seam mask output
 *  - PBR Tile Grid (tile_grid): multi-pattern/procedural tile grid outputting Color, Height, Normal, Cell ID, & Edge Distance
 *  - Wood Planks (planks): boards with random end joints, painted grain and knots; Color, Height, Normal, Board ID, Edge Distance & Mask
 *  - Tileable Transform (tile_transform): lattice-locked rotation/scale/shear/flip with optional normal-map tangent rotation
 */
import type { ExtraNodeSpec } from './textureNodesExtra';
import { CELL_PARAMS, CELL_PORTS, hex, num, str, pick, SEED } from './textureNodesFoliage';

export const TILING_HEAD = `#version 300 es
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
uniform float u_roundness;
uniform float u_roundRand;
uniform float u_tiltRand;
uniform vec3 u_bgColor;
uniform float u_bgAlpha;
uniform int u_shape; // 0 brick, 1 cobble, 2 hex, 3 scale, 4 diamond
uniform int u_layerMode; // 0 height, 1 alpha, 2 random
uniform int u_seed;
uniform int u_out; // 0 color, 1 height, 2 normal, 3 id, 4 edge

vec4 builtinTile(vec2 uv, vec2 extent, float roundness, out vec2 grad) {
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
    // Signed distance in units of half the shorter side, including the flat interior.
    float r = clamp(u_roundness + (roundness - 0.5) * 2.0 * u_roundRand, 0.0, 1.0);
    vec2 d = (q - 1.0) * extent + r;
    vec2 b = max(d, 0.0);
    sd = length(b) + min(max(d.x, d.y), 0.0) - r;
    grad = length(b) > 1e-5 ? sg * normalize(b) : (d.x > d.y ? vec2(sg.x, 0.0) : vec2(0.0, sg.y));
  }
  if (u_shape != 0) {
    // Convert the implicit shape distance along its local normal to texture units.
    vec2 n = grad / extent;
    sd /= max(length(n), 1e-5);
    grad = n / max(length(n), 1e-5);
  }
  float g = u_gap;
  float bev = max(0.02, u_bevel);
  float m = 1.0 - smoothstep(-g - 0.03, -g + 0.015, sd);
  float h = clamp((-sd - g) / bev, 0.0, 1.0);
  h = h * h * (3.0 - 2.0 * h) * m;
  return vec4(vec3(h), m);
}

vec4 samplePattern(int pickIdx, vec2 uv, vec2 extent, float roundness, out vec2 grad, out bool isProc) {
  int count = u_has_p1 + u_has_p2 + u_has_p3 + u_has_p4;
  if (count == 0) {
    isProc = true;
    return builtinTile(uv, extent, roundness, grad);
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
  return builtinTile(uv, extent, roundness, grad);
}

void main() {
  float tx = max(1.0, round(u_tileX));
  float ty = max(1.0, round(u_tileY));
  // Keep vertical stagger seamless across top/bottom borders
  if (u_stagger > 0.001) ty = max(2.0, round(ty * 0.5) * 2.0);
  vec2 aspect = max(tx, ty) / vec2(tx, ty);
  bool builtin = u_has_p1 + u_has_p2 + u_has_p3 + u_has_p4 == 0;
  vec2 g = v_uv * vec2(tx, ty);
  vec2 baseCell = floor(g);

  vec4 bestCol = vec4(u_bgColor * u_bgAlpha, u_bgAlpha);
  float bestH = 0.0;
  float bestOrder = -1.0;
  float bestId = 0.0;
  float bestEdge = 0.0;
  vec2 bestUV = vec2(0.);
  vec3 bestNorm = vec3(0.5, 0.5, 1.0);

  // A rotated plank may cross several rows. Bound the search using the
  // largest possible projected half-extents in grid cells, including jitter.
  vec2 largest = aspect + (u_scale * (1.0 + u_scaleRand) - 1.0);
  float swing = sin(min(0.5, u_rotRand) * 3.14159265);
  vec2 reach = 0.5 * (largest + largest.yx * swing) / aspect;
  ivec2 radius = builtin ? max(ivec2(1), ivec2(reach + 0.5 + 0.5*u_posRand + vec2(u_stagger,0.0))) : ivec2(1);
  for (int dy = -radius.y; dy <= radius.y; dy++) {
    for (int dx = -radius.x; dx <= radius.x; dx++) {
      vec2 cell = baseCell + vec2(float(dx), float(dy));
      float rowIdx = mod(cell.y, ty);
      float rowOff = mod(rowIdx, 2.0) * u_stagger;
      vec2 wcell = vec2(mod(cell.x, tx), rowIdx);
      vec2 r1 = hash22t(wcell, u_seed);
      vec2 r2 = hash22t(wcell + 19.7, u_seed + 53);
      vec2 r3 = hash22t(wcell + 43.1, u_seed + 131);
      vec2 center = cell + vec2(0.5 + rowOff, 0.5) + (r1 - 0.5) * u_posRand;
      vec2 d = g - center;
      // Procedural tiles visit each periodic copy in its actual position.
      if (!builtin) {
        if (d.x > tx * 0.5) d.x -= tx;
        if (d.x < -tx * 0.5) d.x += tx;
      }
      float sc = max(0.1, u_scale * (1.0 + (r2.x - 0.5) * 2.0 * u_scaleRand));
      float ang = (r2.y - 0.5) * 6.2831853 * u_rotRand;
      float ca = cos(ang), sa = sin(ang);
      // Scale insets are also equal on all four sides. Keep image stamps in their own UVs.
      vec2 extent = builtin ? aspect + (sc - 1.0) : vec2(sc);
      if (builtin) d *= aspect;
      vec2 suv = vec2(d.x * ca + d.y * sa, -d.x * sa + d.y * ca) / extent + 0.5;
      if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) continue;

      int pickIdx = int(floor(r1.x * 16.0));
      vec2 pGrad;
      bool isProc;
      vec4 s = samplePattern(pickIdx, suv, extent / sc, r2.x, pGrad, isProc);
      if (s.a <= 0.01) continue;

      float lum = dot(s.rgb, vec3(0.299, 0.587, 0.114));
      vec2 tilt = (r3 - 0.5) * u_tiltRand * 1.4;
      float tiltH = dot(suv - 0.5, tilt);
      float h = clamp(lum * s.a * (1.0 + (r1.y - 0.5) * u_lumRand) + tiltH * s.a, 0.0, 1.0);
      float order = u_layerMode == 2 ? r3.x : u_layerMode == 1 ? float((dy + radius.y) * (2 * radius.x + 1) + dx + radius.x) : h;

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
        bestUV = suv;
        bestId = hash21t(wcell + 3.1, u_seed + 97);
        vec2 ed = min(suv, 1.0 - suv) * 2.0;
        bestEdge = isProc ? h : clamp(min(ed.x, ed.y) * s.a, 0.0, 1.0);
        vec2 slope = isProc ? (pGrad * (1.0 - s.r) * 1.4 - tilt * sc / extent) : (-tilt);
        vec2 rotSlope = vec2(slope.x * ca - slope.y * sa, slope.x * sa + slope.y * ca);
        bestNorm = normalize(vec3(rotSlope, 1.0)) * 0.5 + 0.5;
      }
    }
  }
  if (u_out == 1) outColor = vec4(vec3(clamp(bestH, 0.0, 1.0)), 1.0);
  else if (u_out == 2) outColor = vec4(bestNorm, 1.0);
  else if (u_out == 3) outColor = vec4(vec3(bestId), 1.0);
  else if (u_out == 4) outColor = vec4(vec3(bestEdge), 1.0);
  else if (u_out >= 5) outColor = vec4(vec3(u_out == 5 ? bestUV.x : bestUV.y),1.0);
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
      ...CELL_PORTS,
    ],
    portParams: {
      height: { output: 'height' },
      normal: { output: 'normal' },
      ...CELL_PARAMS,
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
      { key: 'roundness', label: 'Corner Roundness', type: 'range', min: 0, max: 1, step: 0.005, default: 0.215 },
      { key: 'roundRand', label: 'Roundness Rand', type: 'range', min: 0, max: 0.5, step: 0.005, default: 0.135 },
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
    u_roundness: num(p, 'roundness', 0.215),
    u_roundRand: num(p, 'roundRand', 0.135),
    u_tiltRand: num(p, 'tiltRand', 0.2),
    u_scaleRand: num(p, 'scaleRand', 0.12),
    u_rotRand: num(p, 'rotRand', 0.08),
    u_posRand: num(p, 'posRand', 0.1),
    u_lumRand: num(p, 'lumRand', 0.25),
    u_layerMode: pick(p, 'layerMode', ['height', 'alpha', 'random'], 'height'),
    u_bgColor: hex(p.bgColor ?? '#1a1b1e'),
    u_bgAlpha: str(p, 'bgAlpha', 'opaque') === 'transparent' ? 0 : 1,
    u_seed: { i: Math.round(num(p, 'seed', 1)) },
    u_out: pick(p, 'output', ['color', 'height', 'normal', 'id', 'edge', 'x', 'y'], 'color'),
  }),
};

/* ----------------------------------------------------- 5. Wood Planks */
const PLANK_ROWS = 32;
const PLANK_SEGS = 8;

/**
 * Board layout, drawn once per evaluation so the shader only has to look it up:
 * `edges` are the long joints across the boards, `joints` the end joints along each row
 * (without end joints only the first entry of a row is used, as that board's grain shift).
 * All positions are fractions of the texture, so the layout does not depend on the size.
 */
function plankLayout(boards: number, segs: number, widthVar: number, lengthVar: number, seed: number) {
  let s = (Math.imul(seed | 0, 0x9e3779b1) ^ 0x5f356495) >>> 0;
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const edges = new Array<number>(PLANK_ROWS + 1).fill(0);
  for (let i = 0; i < boards; i++) edges[i] = (i + (rand() - 0.5) * 0.7 * widthVar) / boards;
  edges[boards] = edges[0] + 1;

  const rows: number[][] = [];
  const gap = (a: number, b: number) => {
    const d = Math.abs(a - b) % 1;
    return Math.min(d, 1 - d);
  };
  // End joints of neighbouring rows (the last row touches the first) stay apart where possible
  const want = 0.22 / segs;
  for (let r = 0; r < boards; r++) {
    const near = [...(r > 0 ? rows[r - 1] : []), ...(r > 0 && r === boards - 1 ? rows[0] : [])];
    let best: number[] = [];
    let bestScore = -1;
    for (let tries = 0; tries < 24 && bestScore < want; tries++) {
      const off = rand();
      const row: number[] = [];
      for (let j = 0; j < segs; j++) row.push((off + (j + (rand() - 0.5) * 0.7 * lengthVar) / segs + 1) % 1);
      let score = 1;
      for (const a of row) for (const b of near) score = Math.min(score, gap(a, b));
      if (score > bestScore) {
        bestScore = score;
        best = row;
      }
    }
    rows.push(best);
  }
  const joints = new Array<number>(PLANK_ROWS * PLANK_SEGS).fill(0);
  rows.forEach((row, r) => row.forEach((v, j) => (joints[r * segs + j] = v)));
  return { edges, joints };
}

const FS_PLANKS = `${TILING_HEAD}
uniform int u_boards;
uniform int u_segs;
uniform int u_ends; // 0 boards run unbroken, 1 end joints
uniform float u_edge[${PLANK_ROWS + 1}];
uniform vec4 u_joints[${(PLANK_ROWS * PLANK_SEGS) / 4}];
uniform float u_joint;
uniform float u_bevel;
uniform float u_round;
uniform float u_chips;
uniform float u_grain;
uniform float u_grainScale;
uniform float u_wavy;
uniform float u_knots;
uniform vec3 u_colorDark;
uniform vec3 u_colorMid;
uniform vec3 u_colorLight;
uniform vec3 u_grainColor;
uniform vec3 u_edgeColor;
uniform float u_edgeAmount;
uniform float u_edgeWidth;
uniform vec3 u_jointColor;
uniform float u_valueVar;
uniform int u_dir; // 0 boards along U, 1 along V
uniform float u_normalStrength;
uniform float u_normalY; // 1 OpenGL, -1 DirectX
uniform int u_seed;
uniform int u_out; // 0 color, 1 height, 2 normal, 3 id, 4 edge, 5 mask

const float TAU = 6.2831853;

struct Board {
  float x;   // along the board, from its middle
  float y;   // across the board, from its middle
  float len; // length (1 for an unbroken board)
  float wid; // width
  float d;   // distance inside the face, negative in the joint
  vec2 key;  // one value per board
};

float jointAt(int i) {
  return u_joints[i >> 2][i & 3];
}

/* Carved wear: slanted cuts off corners and shallow angular notches along the edges, all in the
   board's own space, plus a slow wobble (periodic noise, different on each board). */
float chipped(Board b, vec2 uv, int own) {
  float d = b.d + u_chips * 0.004 * (pNoise(uv, 18.0, u_seed + own) - 0.5);
  float size = min(1.0, 7.0 / float(u_boards)) * min(1.0, u_chips * 1.6); // narrow boards, smaller chips
  float side = b.y < 0.0 ? 0.0 : 1.0;
  float ey = 0.5 * b.wid - 0.5 * u_joint - abs(b.y);

  float cells = max(1.0, floor(b.len / 0.085 + 0.5));
  float cell = b.len / cells;
  float c = min(cells - 1.0, floor((b.x + 0.5 * b.len) / cell));
  vec2 id = b.key + vec2(c * 5.0 + side, c * 3.0);
  vec2 h = hash22t(id, u_seed + 131);
  if (h.x < u_chips * 0.7) {
    vec2 k = hash22t(id + 19.3, u_seed + 149);
    float centre = (c + 0.35 + 0.3 * h.y) * cell - 0.5 * b.len;
    float t = (b.x - centre) / (cell * (0.14 + 0.21 * k.x));
    // lopsided: one flank steeper than the other
    float tri = max(0.0, 1.0 - abs(t) * (t < 0.0 ? 1.6 : 1.0));
    d = min(d, ey - size * (0.002 + 0.0055 * k.y) * tri);
  }
  if (u_ends == 0) return d;

  float ex = 0.5 * b.len - 0.5 * u_joint - abs(b.x);
  float end = b.x < 0.0 ? 0.0 : 1.0;
  vec2 q = hash22t(b.key + vec2(end * 11.0 + side * 2.0, 43.0), u_seed + 167);
  if (q.x < u_chips * 0.8) {
    vec2 k = hash22t(b.key + vec2(end * 11.0 + side * 2.0, 57.0), u_seed + 181);
    float slant = 0.5 + 1.2 * k.x;
    d = min(d, (ex * slant + ey - size * (0.008 + 0.022 * q.y)) / sqrt(1.0 + slant * slant));
  }
  vec2 e = hash22t(b.key + vec2(end * 29.0, 71.0), u_seed + 191);
  if (e.x < u_chips * 0.6) {
    float t = (b.y - (e.y - 0.5) * b.wid * 0.5) / (b.wid * 0.13);
    d = min(d, ex - size * 0.006 * max(0.0, 1.0 - abs(t) * (t < 0.0 ? 1.0 : 1.7)));
  }
  return d;
}

Board boardAt(vec2 uv) {
  Board b;
  vec2 q = u_dir == 1 ? uv.yx : uv;
  float across = fract(q.y - u_edge[0]) + u_edge[0];
  int row = 0;
  for (int i = 1; i < ${PLANK_ROWS}; i++) {
    if (i >= u_boards || across < u_edge[i]) break;
    row = i;
  }
  float lo = u_edge[row], hi = u_edge[row + 1];
  b.wid = hi - lo;
  b.y = across - 0.5 * (lo + hi);

  int seg = 0;
  float along = fract(q.x);
  if (u_ends == 1) {
    float best = 2.0;
    for (int j = 0; j < ${PLANK_SEGS}; j++) {
      if (j >= u_segs) break;
      float d = fract(along - jointAt(row * u_segs + j));
      if (d < best) {
        best = d;
        seg = j;
      }
    }
    int next = seg + 1 < u_segs ? seg + 1 : 0;
    b.len = u_segs == 1 ? 1.0 : fract(jointAt(row * u_segs + next) - jointAt(row * u_segs + seg));
    b.x = best - 0.5 * b.len;
  } else {
    b.len = 1.0;
    b.x = fract(along - jointAt(row * u_segs)) - 0.5;
  }
  b.key = vec2(float(row) * 17.0 + 3.0, float(seg) * 31.0 + 5.0);

  float hy = 0.5 * b.wid - 0.5 * u_joint;
  float sd = abs(b.y) - hy;
  if (u_ends == 1) {
    float hx = 0.5 * b.len - 0.5 * u_joint;
    // Every corner gets its own radius, so the boards do not look stamped
    vec2 corner = vec2(b.x < 0.0 ? 0.0 : 1.0, b.y < 0.0 ? 0.0 : 2.0);
    float r = u_round * min(0.04, 0.3 / float(u_boards)) * (0.35 + 1.3 * hash21t(b.key + corner * 7.0, u_seed + 11));
    r = max(0.0, min(r, min(hx, hy)));
    vec2 c = vec2(abs(b.x) - hx, abs(b.y) - hy) + r;
    sd = length(max(c, 0.0)) + min(max(c.x, c.y), 0.0) - r;
  }
  b.d = -sd;
  if (u_chips > 0.0) b.d = chipped(b, uv, row * 13 + seg * 57);
  return b;
}

/* Painted grain: a few long tapered strokes in the board's own space, bending round knots.
   x of the result = dark strokes, y = light strokes, z = knot heart, w = knot rings. */
vec4 grainAt(Board b) {
  float scale = max(0.25, u_grainScale);
  // strokes keep their size in the texture: a wide board gets more of them, not fatter ones
  int lanes = int(clamp(floor(b.wid * 18.0 * scale + 0.5), 2.0, 12.0));
  float laneW = b.wid / float(lanes);
  float cells = max(1.0, floor(b.len * 2.4 * scale + 0.5));
  float cell = b.len / cells;

  vec2 h1 = hash22t(b.key + 101.0, u_seed);
  vec2 h2 = hash22t(b.key + 211.0, u_seed);
  // Whole numbers of waves per texture, so unbroken boards wrap
  float wave = u_wavy * min(b.wid, 0.22) * (0.15 * sin(TAU * (floor(1.0 + h1.x * 2.0) * b.x + h1.y))
    + 0.07 * sin(TAU * (floor(3.0 + h2.x * 3.0) * b.x + h2.y)));
  float y = b.y - wave;

  vec4 res = vec4(0.0);
  vec2 kn = hash22t(b.key + 307.0, u_seed);
  bool knot = kn.x < u_knots;
  vec2 kc = vec2(0.0);
  float kry = 0.0, krx = 1.0, kdx = 0.0;
  if (knot) {
    vec2 kp = hash22t(b.key + 401.0, u_seed);
    kry = min(b.wid * (0.06 + 0.08 * kn.y), 0.026);
    krx = kry * (1.5 + 1.2 * kp.y);
    kc = vec2((kp.x - 0.5) * max(0.0, b.len - 6.0 * krx), (hash21t(b.key + 409.0, u_seed) - 0.5) * b.wid * 0.45);
    kdx = b.x - kc.x;
    if (u_ends == 0) kdx = fract(kdx + 0.5) - 0.5;
    // a slightly lopsided oval, so no two knots look stamped
    float tilt = (kp.y - 0.5) * 0.5;
    vec2 o = vec2(kdx + tilt * (y - kc.y), y - kc.y) / vec2(krx, kry);
    float ang = atan(o.y, o.x);
    float e = length(o) * (1.0 + 0.09 * sin(2.0 * ang + kp.x * TAU) + 0.05 * sin(3.0 * ang + kp.y * TAU));
    res.z = 1.0 - smoothstep(0.55, 1.15, e);
    // one broken ring round the heart
    float arc = 0.55 + 0.45 * sin(ang + kn.y * TAU);
    res.w = (1.0 - smoothstep(0.1, 0.65, abs(e - 1.85))) * arc;
  }

  for (int i = 0; i < 12; i++) {
    if (i >= lanes) break;
    float phase = hash21t(b.key + float(i) * 7.3, u_seed + 61);
    float m0 = floor((b.x + 0.5 * b.len) / cell + phase);
    for (int k = -1; k <= 1; k++) {
      float m = m0 + float(k);
      vec2 id = b.key + vec2(float(i) * 23.0, mod(m, cells) * 41.0);
      vec2 a = hash22t(id, u_seed + 71);
      vec2 c = hash22t(id + 13.7, u_seed + 89);
      float cx = (m + 0.5 - phase + (a.x - 0.5) * 0.7) * cell - 0.5 * b.len;
      float halfL = cell * (0.45 + 0.5 * a.y);
      float u = (b.x - cx) / halfL;
      if (abs(u) >= 1.0) continue;
      float taper = 1.0 - u * u;
      float cy = -0.5 * b.wid + (float(i) + 0.5 + (c.x - 0.5) * 0.8) * laneW;
      float yc = cy + (c.y - 0.5) * 0.35 * laneW * u;
      if (knot) {
        float away = (cy - kc.y) / (3.0 * kry);
        float near = kdx / (2.4 * krx);
        yc += (cy >= kc.y ? 1.5 : -1.5) * kry * exp(-near * near - away * away);
      }
      vec2 s = hash22t(id + 29.1, u_seed + 97);
      float w = laneW * (0.07 + 0.27 * s.x * s.x) * sqrt(taper);
      float dist = abs(y - yc);
      // a crisp heart with a soft halo, like a loaded brush
      float v = (1.0 - smoothstep(w * 0.55, w + 0.0012, dist)) * 0.75 + (1.0 - smoothstep(0.0, w * 3.0 + 0.002, dist)) * 0.25;
      v *= smoothstep(0.0, 0.55, taper) * (0.5 + 0.5 * s.y);
      if (c.y > 0.72) res.y = max(res.y, v);
      else res.x = max(res.x, v);
    }
  }
  return res;
}

float heightOf(Board b) {
  float t = clamp(b.d / max(u_bevel, 0.0012), 0.0, 1.0);
  float prof = t * (2.0 - t);
  float top = 0.82 + (hash21t(b.key + 503.0, u_seed) - 0.5) * 0.08;
  if (prof > 0.0 && (u_grain > 0.0 || u_knots > 0.0)) {
    vec4 g = grainAt(b);
    top -= u_grain * (0.05 * g.x - 0.02 * g.y) + 0.05 * g.z + 0.02 * g.w;
  }
  return 0.2 + (top - 0.2) * prof;
}

float heightUv(vec2 uv) {
  return heightOf(boardAt(uv));
}

vec3 colorOf(Board b, vec2 uv) {
  float face = step(0.0, b.d);
  if (face < 0.5) return u_jointColor;
  vec2 h = hash22t(b.key + 601.0, u_seed);
  float t = h.x;
  vec3 base = t < 0.5 ? mix(u_colorDark, u_colorMid, smoothstep(0.2, 0.42, t)) : mix(u_colorMid, u_colorLight, smoothstep(0.58, 0.8, t));
  base *= 1.0 + (h.y - 0.5) * u_valueVar * 0.36;
  // one broad, soft wash of light and shade along each board
  vec2 ph = hash22t(b.key + 701.0, u_seed);
  float wash = sin(TAU * (b.x * 2.0 + ph.x)) * 0.6 + sin(TAU * (b.x * 3.0 + ph.y + b.y / b.wid * 0.7)) * 0.4;
  base *= 1.0 + wash * u_valueVar * 0.11;

  vec4 g = grainAt(b);
  vec3 col = mix(base, u_grainColor, g.x * u_grain * 0.78);
  col = mix(col, min(vec3(1.0), mix(base, u_colorLight, 0.5) * 1.14), g.y * u_grain * 0.6);
  col = mix(col, u_grainColor, g.w * 0.5 * max(u_grain, 0.4));
  col = mix(col, u_grainColor * 0.8, g.z * 0.85);

  // thin pale worn edge, thicker and fainter in patches
  if (u_edgeAmount > 0.0 && u_edgeWidth > 0.0) {
    float wear = pNoise(uv, 14.0, u_seed + 23);
    float w = u_edgeWidth * (0.6 + 0.8 * wear);
    float rim = 1.0 - smoothstep(w * 0.7, w * 1.15 + 0.0005, b.d);
    col = mix(col, u_edgeColor, clamp(rim * u_edgeAmount * (0.7 + 0.6 * wear), 0.0, 1.0));
  }
  return clamp(col, 0.0, 1.0);
}

void main() {
  float px = 1.0 / u_size;
  if (u_out == 1) {
    float h = 0.0;
    h += heightUv(v_uv + px * vec2(-0.125, -0.375));
    h += heightUv(v_uv + px * vec2(0.375, -0.125));
    h += heightUv(v_uv + px * vec2(0.125, 0.375));
    h += heightUv(v_uv + px * vec2(-0.375, 0.125));
    outColor = vec4(vec3(h * 0.25), 1.0);
    return;
  }
  if (u_out == 2) {
    // Differences of the float height, so the 8 bit height map never shows as steps
    float e = 0.75 * px;
    float dx = heightUv(v_uv + vec2(e, 0.0)) - heightUv(v_uv - vec2(e, 0.0));
    float dy = heightUv(v_uv + vec2(0.0, e)) - heightUv(v_uv - vec2(0.0, e));
    vec2 slope = vec2(dx, dy) / (2.0 * e) * u_normalStrength * 0.015;
    vec3 n = normalize(vec3(-slope.x, -slope.y * u_normalY, 1.0));
    outColor = vec4(n * 0.5 + 0.5, 1.0);
    return;
  }
  if (u_out == 3) {
    // one sample: blending IDs would invent boards along the joints
    outColor = vec4(vec3(hash21t(boardAt(v_uv).key + 809.0, u_seed + 97)), 1.0);
    return;
  }
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 o = i == 0 ? vec2(-0.125, -0.375) : i == 1 ? vec2(0.375, -0.125) : i == 2 ? vec2(0.125, 0.375) : vec2(-0.375, 0.125);
    vec2 uv = v_uv + px * o;
    Board b = boardAt(uv);
    if (u_out == 4) acc += vec3(clamp(b.d / max(0.5 / float(u_boards) - 0.5 * u_joint, 0.005), 0.0, 1.0));
    else if (u_out == 5) acc += vec3(step(0.0, b.d));
    else acc += colorOf(b, uv);
  }
  outColor = vec4(acc * 0.25, 1.0);
}
`;

const planks: ExtraNodeSpec = {
  def: {
    type: 'planks',
    label: 'Wood Planks',
    category: 'Tiling',
    inputs: [],
    outputs: [
      { id: 'out', label: 'Color' },
      { id: 'height', label: 'Height' },
      { id: 'normal', label: 'Normal' },
      { id: 'id', label: 'Board ID' },
      { id: 'edge', label: 'Edge Dist' },
      { id: 'mask', label: 'Mask' },
    ],
    portParams: {
      height: { output: 'height' },
      normal: { output: 'normal' },
      id: { output: 'id' },
      edge: { output: 'edge' },
      mask: { output: 'mask' },
    },
    params: [
      {
        key: 'direction',
        label: 'Direction',
        type: 'select',
        options: [
          { value: 'u', label: 'Along U (flat)' },
          { value: 'v', label: 'Along V (upright)' },
        ],
        default: 'u',
      },
      { key: 'boards', label: 'Boards', type: 'range', min: 1, max: PLANK_ROWS, step: 1, default: 6 },
      { key: 'widthVar', label: 'Width Variation', type: 'range', min: 0, max: 1, step: 0.05, default: 0.3 },
      {
        key: 'joints',
        label: 'End Joints',
        type: 'select',
        options: [
          { value: 'random', label: 'Random per Row' },
          { value: 'none', label: 'None' },
        ],
        default: 'random',
      },
      { key: 'segments', label: 'Boards per Row', type: 'range', min: 1, max: PLANK_SEGS, step: 1, default: 2 },
      { key: 'lengthVar', label: 'Length Variation', type: 'range', min: 0, max: 1, step: 0.05, default: 0.6, inspectorOnly: true },
      { key: 'joint', label: 'Joint Width', type: 'range', min: 0, max: 0.04, step: 0.001, default: 0.009 },
      { key: 'bevel', label: 'Bevel', type: 'range', min: 0, max: 0.06, step: 0.001, default: 0.014 },
      { key: 'round', label: 'Corner Rounding', type: 'range', min: 0, max: 1, step: 0.05, default: 0.35, inspectorOnly: true },
      { key: 'chips', label: 'Edge Chips', type: 'range', min: 0, max: 1, step: 0.05, default: 0.3 },
      { key: 'grain', label: 'Grain', type: 'range', min: 0, max: 1, step: 0.05, default: 0.65 },
      { key: 'grainScale', label: 'Grain Scale', type: 'range', min: 0.5, max: 2.5, step: 0.05, default: 1, inspectorOnly: true },
      { key: 'waviness', label: 'Grain Waviness', type: 'range', min: 0, max: 1, step: 0.05, default: 0.45, inspectorOnly: true },
      { key: 'knots', label: 'Knots', type: 'range', min: 0, max: 1, step: 0.05, default: 0.3 },
      { key: 'colorDark', label: 'Dark Board', type: 'color', default: '#8f5c42', inspectorOnly: true },
      { key: 'colorMid', label: 'Mid Board', type: 'color', default: '#ab724e', inspectorOnly: true },
      { key: 'colorLight', label: 'Light Board', type: 'color', default: '#c28c5e', inspectorOnly: true },
      { key: 'grainColor', label: 'Grain Color', type: 'color', default: '#683c32', inspectorOnly: true },
      { key: 'edgeColor', label: 'Worn Edge', type: 'color', default: '#dcae80', inspectorOnly: true },
      { key: 'edgeAmount', label: 'Edge Wear', type: 'range', min: 0, max: 1, step: 0.05, default: 0.65, inspectorOnly: true },
      { key: 'edgeWidth', label: 'Edge Width', type: 'range', min: 0, max: 0.02, step: 0.0005, default: 0.006, inspectorOnly: true },
      { key: 'jointColor', label: 'Joint Color', type: 'color', default: '#43282f', inspectorOnly: true },
      { key: 'valueVar', label: 'Value Variation', type: 'range', min: 0, max: 1, step: 0.05, default: 0.4, inspectorOnly: true },
      { key: 'normalStrength', label: 'Normal Strength', type: 'range', min: 0, max: 4, step: 0.1, default: 1, inspectorOnly: true },
      {
        key: 'normalFormat',
        label: 'Normal Format',
        type: 'select',
        options: [
          { value: 'opengl', label: 'OpenGL (+Y)' },
          { value: 'directx', label: 'DirectX (-Y)' },
        ],
        default: 'opengl',
        inspectorOnly: true,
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
          { value: 'id', label: 'Board ID' },
          { value: 'edge', label: 'Edge Distance' },
          { value: 'mask', label: 'Mask' },
        ],
        default: 'color',
        inspectorOnly: true,
      },
    ],
  },
  fs: FS_PLANKS,
  samplers: [],
  uniforms: (p) => {
    const int = (k: string, d: number, max: number) => Math.min(max, Math.max(1, Math.round(num(p, k, d))));
    const boards = int('boards', 6, PLANK_ROWS);
    const segs = int('segments', 2, PLANK_SEGS);
    const seed = Math.round(num(p, 'seed', 1));
    const layout = plankLayout(boards, segs, num(p, 'widthVar', 0.3), num(p, 'lengthVar', 0.6), seed);
    return {
      u_boards: { i: boards },
      u_segs: { i: segs },
      u_ends: { i: str(p, 'joints', 'random') === 'none' ? 0 : 1 },
      u_edge: { fv: layout.edges },
      u_joints: { v4v: layout.joints },
      u_joint: num(p, 'joint', 0.009),
      u_bevel: num(p, 'bevel', 0.014),
      u_round: num(p, 'round', 0.35),
      u_chips: num(p, 'chips', 0.3),
      u_grain: num(p, 'grain', 0.65),
      u_grainScale: num(p, 'grainScale', 1),
      u_wavy: num(p, 'waviness', 0.45),
      u_knots: num(p, 'knots', 0.3),
      u_colorDark: hex(p.colorDark ?? '#8f5c42'),
      u_colorMid: hex(p.colorMid ?? '#ab724e'),
      u_colorLight: hex(p.colorLight ?? '#c28c5e'),
      u_grainColor: hex(p.grainColor ?? '#683c32'),
      u_edgeColor: hex(p.edgeColor ?? '#dcae80'),
      u_edgeAmount: num(p, 'edgeAmount', 0.65),
      u_edgeWidth: num(p, 'edgeWidth', 0.006),
      u_jointColor: hex(p.jointColor ?? '#43282f'),
      u_valueVar: num(p, 'valueVar', 0.4),
      u_dir: { i: str(p, 'direction', 'u') === 'v' ? 1 : 0 },
      u_normalStrength: num(p, 'normalStrength', 1),
      u_normalY: str(p, 'normalFormat', 'opengl') === 'directx' ? -1 : 1,
      u_seed: { i: seed },
      u_out: pick(p, 'output', ['color', 'height', 'normal', 'id', 'edge', 'mask'], 'color'),
    };
  },
};

/* ----------------------------------------------------- 6. Tileable Transform */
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
  planks,
  tile_transform: tileTransform,
};
