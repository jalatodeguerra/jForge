/**
 * Advanced Tiling nodes for the Texture Maker:
 *  - Offset / Seam Check (offset_wrap): UV wrap offset + optional seam guide crosshair
 *  - Stochastic Tile (stochastic_tile): Deliot & Heitz triangular dual-grid contrast-preserving tiling
 *  - Smart Seam Tile (smart_seam): height/luma-guided noise-warped toroidal seam blender
 *  - PBR Tile Grid (tile_grid): multi-pattern tile grid outputting Color, Height, Cell ID, Edge Distance
 *  - Tileable Transform (tile_transform): lattice-locked rotation/scale/shear that preserves seamless tiling
 */
import type { ExtraNodeSpec } from './textureNodesExtra';
import { num, str, pick, SEED } from './textureNodesFoliage';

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
`;

/* ----------------------------------------------------- 1. Offset / Seam Check */
const FS_OFFSET_WRAP = `${TILING_HEAD}
uniform sampler2D u_in;
uniform float u_offX;
uniform float u_offY;
uniform int u_invert;
uniform int u_guides;
void main() {
  vec2 off = vec2(u_offX, u_offY) * (u_invert == 1 ? -1.0 : 1.0);
  vec2 uv = fract(v_uv + off);
  vec4 c = texture(u_in, uv);
  if (u_guides == 1) {
    vec2 seam = fract(vec2(0.0) - off);
    vec2 d = abs(fract(v_uv - seam + 0.5) - 0.5);
    float px = 1.5 / max(64.0, u_size);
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
    u_invert: { i: str(p, 'direction', 'forward') === 'inverse' ? 1 : 0 },
    u_guides: { i: str(p, 'guides', 'no') === 'yes' ? 1 : 0 },
  }),
};

/* ----------------------------------------------------- 2. Stochastic Tile */
const FS_STOCHASTIC_TILE = `${TILING_HEAD}
uniform sampler2D u_in;
uniform float u_scale;
uniform float u_rotRand;
uniform float u_blend;
uniform float u_contrast;
uniform int u_seed;

vec2 rot2(vec2 p, float a) {
  float c = cos(a), s = sin(a);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

void triangleGrid(vec2 uv, out float w1, out float w2, out float w3, out vec2 v1, out vec2 v2, out vec2 v3) {
  uv *= 3.464101615; // 2 * sqrt(3)
  const mat2 gridToSkewed = mat2(1.0, 0.0, -0.57735027, 1.15470054);
  vec2 skewed = gridToSkewed * uv;
  vec2 baseId = floor(skewed);
  vec3 temp = vec3(fract(skewed), 0.0);
  temp.z = 1.0 - temp.x - temp.y;
  if (temp.z > 0.0) {
    w1 = temp.z; w2 = temp.y; w3 = temp.x;
    v1 = baseId; v2 = baseId + vec2(0.0, 1.0); v3 = baseId + vec2(1.0, 0.0);
  } else {
    w1 = -temp.z; w2 = 1.0 - temp.y; w3 = 1.0 - temp.x;
    v1 = baseId + vec2(1.0, 1.0); v2 = baseId + vec2(1.0, 0.0); v3 = baseId + vec2(0.0, 1.0);
  }
}

vec4 sampleVertex(vec2 uv, vec2 vid, vec2 period) {
  vec2 wvid = mod(vid, period);
  vec2 rnd = hash22t(wvid, u_seed);
  float ang = (rnd.x - 0.5) * 6.2831853 * u_rotRand;
  vec2 suv = rot2(uv - 0.5, ang) + 0.5 + rnd;
  return texture(u_in, fract(suv));
}

void main() {
  float sc = max(1.0, round(u_scale));
  vec2 uv = v_uv * sc;
  float w1, w2, w3;
  vec2 v1, v2, v3;
  triangleGrid(uv, w1, w2, w3, v1, v2, v3);
  // Sharpen blend weights according to u_blend
  float p = mix(8.0, 1.0, clamp(u_blend * 2.0, 0.0, 1.0));
  w1 = pow(max(w1, 1e-5), p);
  w2 = pow(max(w2, 1e-5), p);
  w3 = pow(max(w3, 1e-5), p);
  float sumW = w1 + w2 + w3;
  w1 /= sumW; w2 /= sumW; w3 /= sumW;

  // Periodic vertex wrap so output tiles seamlessly
  vec2 period = vec2(max(2.0, sc * 4.0));
  vec4 c1 = sampleVertex(uv, v1, period);
  vec4 c2 = sampleVertex(uv, v2, period);
  vec4 c3 = sampleVertex(uv, v3, period);

  vec4 lin = c1 * w1 + c2 * w2 + c3 * w3;
  if (u_contrast > 0.001) {
    // Variance-preserving contrast restoration (Deliot & Heitz approximation)
    vec3 meanCol = (c1.rgb + c2.rgb + c3.rgb) / 3.0;
    float denom = max(0.35, sqrt(w1 * w1 + w2 * w2 + w3 * w3));
    vec3 preserved = meanCol + (lin.rgb - meanCol) / denom;
    lin.rgb = clamp(mix(lin.rgb, preserved, u_contrast), 0.0, 1.0);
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
      { key: 'rotRand', label: 'Rot Rand', type: 'range', min: 0, max: 1, step: 0.05, default: 0.5 },
      { key: 'blend', label: 'Blend Softness', type: 'range', min: 0.05, max: 0.5, step: 0.02, default: 0.2 },
      { key: 'preserveContrast', label: 'Keep Contrast', type: 'range', min: 0, max: 1, step: 0.05, default: 0.75 },
      SEED(),
    ],
  },
  fs: FS_STOCHASTIC_TILE,
  samplers: [['u_in', 'in']],
  uniforms: (p) => ({
    u_scale: num(p, 'scale', 2),
    u_rotRand: num(p, 'rotRand', 0.5),
    u_blend: num(p, 'blend', 0.2),
    u_contrast: num(p, 'preserveContrast', 0.75),
    u_seed: { i: Math.round(num(p, 'seed', 1)) },
  }),
};

/* ----------------------------------------------------- 3. Smart Seam Tile */
const FS_SMART_SEAM = `${TILING_HEAD}
uniform sampler2D u_in;
uniform sampler2D u_height;
uniform int u_has_height;
uniform float u_seamWidth;
uniform float u_sharpness;
uniform float u_warp;
uniform float u_warpScale;
uniform int u_seed;

float sampleH(vec2 uv) {
  vec4 c = u_has_height == 1 ? texture(u_height, uv) : texture(u_in, uv);
  return dot(c.rgb, vec3(0.299, 0.587, 0.114));
}

void main() {
  vec2 uvA = v_uv;
  vec2 uvB = fract(v_uv + vec2(0.5));
  vec4 cA = texture(u_in, uvA);
  vec4 cB = texture(u_in, uvB);
  float hA = sampleH(uvA);
  float hB = sampleH(uvB);

  // Border distance of A: 0 near edges (where seam is), 1 in the center
  vec2 eDist = min(uvA, 1.0 - uvA);
  float borderA = smoothstep(0.0, max(0.02, u_seamWidth), min(eDist.x, eDist.y));

  // Noise-warped seam contour so transition follows organic shapes
  float n = pFbm(v_uv, max(2.0, round(u_warpScale)), u_seed) - 0.5;
  float baseW = clamp(1.0 - borderA + n * u_warp * (1.0 - abs(borderA * 2.0 - 1.0)), 0.0, 1.0);

  // Height-guided seam cut: let taller features win cleanly across the seam
  float sharp = mix(0.45, 0.02, clamp(u_sharpness, 0.0, 1.0));
  float w;
  if (baseW <= 0.001) w = 0.0;
  else if (baseW >= 0.999) w = 1.0;
  else w = smoothstep(-sharp, sharp, (hB - hA) * 0.65 + (baseW * 2.0 - 1.0));

  outColor = mix(cA, cB, w);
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
    outputs: [{ id: 'out', label: 'Out' }],
    params: [
      { key: 'seamWidth', label: 'Seam Width', type: 'range', min: 0.05, max: 0.45, step: 0.02, default: 0.22 },
      { key: 'sharpness', label: 'Height Cut', type: 'range', min: 0, max: 1, step: 0.05, default: 0.65 },
      { key: 'warp', label: 'Seam Warp', type: 'range', min: 0, max: 1, step: 0.05, default: 0.35 },
      { key: 'warpScale', label: 'Warp Scale', type: 'range', min: 2, max: 16, step: 1, default: 6 },
      SEED(),
    ],
  },
  fs: FS_SMART_SEAM,
  samplers: [
    ['u_in', 'in'],
    ['u_height', 'height'],
  ],
  uniforms: (p) => ({
    u_seamWidth: num(p, 'seamWidth', 0.22),
    u_sharpness: num(p, 'sharpness', 0.65),
    u_warp: num(p, 'warp', 0.35),
    u_warpScale: num(p, 'warpScale', 6),
    u_seed: { i: Math.round(num(p, 'seed', 1)) },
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
uniform int u_seed;
uniform int u_out; // 0 color, 1 height, 2 id, 3 edge

vec4 builtinTile(vec2 uv, float roundness) {
  vec2 q = abs(uv - 0.5) * 2.0;
  float r = mix(0.12, 0.42, roundness);
  vec2 b = max(q - (1.0 - r), 0.0);
  float d = length(b) - r;
  float m = 1.0 - smoothstep(-0.06, 0.02, d);
  float h = clamp(1.0 - (length(max(q - 0.2, 0.0)) * 0.7), 0.0, 1.0) * m;
  return vec4(vec3(h), m);
}

vec4 samplePattern(int pickIdx, vec2 uv, float roundness) {
  int count = u_has_p1 + u_has_p2 + u_has_p3 + u_has_p4;
  if (count == 0) return builtinTile(uv, roundness);
  int slot = pickIdx % count;
  int seen = 0;
  if (u_has_p1 == 1) { if (seen == slot) return textureLod(u_p1, uv, 0.0); seen++; }
  if (u_has_p2 == 1) { if (seen == slot) return textureLod(u_p2, uv, 0.0); seen++; }
  if (u_has_p3 == 1) { if (seen == slot) return textureLod(u_p3, uv, 0.0); seen++; }
  if (u_has_p4 == 1) { if (seen == slot) return textureLod(u_p4, uv, 0.0); }
  return builtinTile(uv, roundness);
}

void main() {
  float tx = max(1.0, round(u_tileX));
  float ty = max(1.0, round(u_tileY));
  vec2 g = v_uv * vec2(tx, ty);
  vec2 baseCell = floor(g);

  vec4 bestCol = vec4(0.0);
  float bestH = 0.0;
  float bestId = 0.0;
  float bestEdge = 0.0;

  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      vec2 cell = baseCell + vec2(float(dx), float(dy));
      float rowIdx = mod(cell.y, ty);
      float rowOff = mod(rowIdx, 2.0) * u_stagger;
      vec2 wcell = vec2(mod(cell.x, tx), rowIdx);
      vec2 r1 = hash22t(wcell, u_seed);
      vec2 r2 = hash22t(wcell + 19.7, u_seed + 53);
      vec2 center = cell + vec2(0.5 + rowOff, 0.5) + (r1 - 0.5) * u_posRand;
      vec2 d = g - center;
      // Wrap horizontal stagger cleanly
      if (d.x > tx * 0.5) d.x -= tx;
      if (d.x < -tx * 0.5) d.x += tx;
      float sc = max(0.1, u_scale * (1.0 + (r2.x - 0.5) * 2.0 * u_scaleRand));
      float ang = (r2.y - 0.5) * 6.2831853 * u_rotRand;
      float ca = cos(ang), sa = sin(ang);
      vec2 suv = vec2(d.x * ca + d.y * sa, -d.x * sa + d.y * ca) / sc + 0.5;
      if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) continue;
      int pickIdx = int(floor(r1.x * 16.0));
      vec4 s = samplePattern(pickIdx, suv, r2.x);
      float lum = dot(s.rgb, vec3(0.299, 0.587, 0.114));
      float h = lum * s.a * (1.0 + (r1.y - 0.5) * u_lumRand);
      if (s.a > 0.01 && h >= bestH) {
        bestH = h;
        bestCol = vec4(clamp(s.rgb * (1.0 + (r1.y - 0.5) * u_lumRand), 0.0, 1.0), s.a);
        bestId = hash21t(wcell + 3.1, u_seed + 97);
        vec2 ed = min(suv, 1.0 - suv) * 2.0;
        bestEdge = clamp(min(ed.x, ed.y) * s.a, 0.0, 1.0);
      }
    }
  }
  if (u_out == 1) outColor = vec4(vec3(clamp(bestH, 0.0, 1.0)), 1.0);
  else if (u_out == 2) outColor = vec4(vec3(bestId), 1.0);
  else if (u_out == 3) outColor = vec4(vec3(bestEdge), 1.0);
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
      { id: 'id', label: 'Cell ID' },
      { id: 'edge', label: 'Edge Dist' },
    ],
    portParams: {
      height: { output: 'height' },
      id: { output: 'id' },
      edge: { output: 'edge' },
    },
    params: [
      { key: 'tileX', label: 'Tile X', type: 'range', min: 1, max: 16, step: 1, default: 4 },
      { key: 'tileY', label: 'Tile Y', type: 'range', min: 1, max: 16, step: 1, default: 4 },
      { key: 'stagger', label: 'Row Stagger', type: 'range', min: 0, max: 0.5, step: 0.05, default: 0.5 },
      { key: 'scale', label: 'Scale', type: 'range', min: 0.3, max: 1.4, step: 0.05, default: 0.92 },
      { key: 'scaleRand', label: 'Scale Rand', type: 'range', min: 0, max: 0.5, step: 0.05, default: 0.12 },
      { key: 'rotRand', label: 'Rot Rand', type: 'range', min: 0, max: 1, step: 0.05, default: 0.08 },
      { key: 'posRand', label: 'Pos Rand', type: 'range', min: 0, max: 0.45, step: 0.05, default: 0.1 },
      { key: 'lumRand', label: 'Value Rand', type: 'range', min: 0, max: 0.8, step: 0.05, default: 0.25 },
      SEED(),
      {
        key: 'output',
        label: 'Output',
        type: 'select',
        options: [
          { value: 'color', label: 'Color' },
          { value: 'height', label: 'Height' },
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
    u_tileX: num(p, 'tileX', 4),
    u_tileY: num(p, 'tileY', 4),
    u_stagger: num(p, 'stagger', 0.5),
    u_scale: num(p, 'scale', 0.92),
    u_scaleRand: num(p, 'scaleRand', 0.12),
    u_rotRand: num(p, 'rotRand', 0.08),
    u_posRand: num(p, 'posRand', 0.1),
    u_lumRand: num(p, 'lumRand', 0.25),
    u_seed: { i: Math.round(num(p, 'seed', 1)) },
    u_out: pick(p, 'output', ['color', 'height', 'id', 'edge'], 'color'),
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

void main() {
  float sx = max(1.0, round(u_scaleX));
  float sy = max(1.0, round(u_scaleY));
  float a = radians(u_angle);
  float c = cos(a), s = sin(a);
  vec2 uv;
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
  } else {
    vec2 p = v_uv - 0.5;
    p = vec2(p.x + p.y * u_shearX, p.y + p.x * u_shearY);
    p = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
    uv = p * vec2(u_scaleX, u_scaleY) + 0.5 + vec2(u_offX, u_offY);
  }
  outColor = texture(u_in, fract(uv));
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
      { key: 'shearX', label: 'Shear X', type: 'range', min: -1, max: 1, step: 0.05, default: 0 },
      { key: 'shearY', label: 'Shear Y', type: 'range', min: -1, max: 1, step: 0.05, default: 0 },
      { key: 'offsetX', label: 'Offset X', type: 'range', min: -1, max: 1, step: 0.02, default: 0 },
      { key: 'offsetY', label: 'Offset Y', type: 'range', min: -1, max: 1, step: 0.02, default: 0 },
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
  }),
};

export const TILING_NODES: Record<string, ExtraNodeSpec> = {
  offset_wrap: offsetWrap,
  stochastic_tile: stochasticTile,
  smart_seam: smartSeam,
  tile_grid: tileGrid,
  tile_transform: tileTransform,
};
