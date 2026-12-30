import type { ExtraNodeSpec } from './textureNodesExtra';
import type { TextureNodeDef } from './types';
import { CELL_PARAMS, CELL_PORTS, hex, num, pick, SEED } from './textureNodesFoliage';
import { TILING_HEAD } from './textureNodesTiling';

type Param = TextureNodeDef['params'][number];
const range = (key: string, label: string, value: number, min = 0, max = 1, step = 0.01): Param => ({
  key,
  label,
  type: 'range',
  min,
  max,
  step,
  default: value,
});
const color = (key: string, label: string, value: string): Param => ({ key, label, type: 'color', default: value });
const variant: Param = {
  key: 'variant',
  label: 'Tile Variant',
  type: 'select',
  default: 'A',
  options: ['A', 'B', 'C', 'D'].map((value) => ({ value, label: value })),
};
const seed = (p: Record<string, number | string>) => ({
  i: Math.round(num(p, 'seed', 1)) + 127 * pick(p, 'variant', ['A', 'B', 'C', 'D'], 'A').i,
});

const MAX_STONES = 128;
const ROW_STRIDE = MAX_STONES + 1; // Last texel stores the wrapped row origin.

/** Cumulative UV joints, bottom course first. A bounded draw leaves a
 * feasible remainder for all later stones, including the last one. */
export function masonryJoints(p: Record<string, number | string>) {
  const rows = Math.max(1, Math.min(32, Math.round(num(p, 'rows', 8))));
  const cols = Math.max(1, Math.min(MAX_STONES, Math.round(num(p, 'cols', 5))));
  const min = Math.max(0, Math.min(1, num(p, 'minWidth', 0)));
  const max = Math.min(1, Math.max(0, num(p, 'maxWidth', 0)) || 1);
  const explicit = String(p.rowWidths || '').trim();
  if (!explicit && !min && !p.maxWidth) return null;
  const lists = explicit ? explicit.split(/[;\n]/).map(row => {
    const colon = row.indexOf(':');
    const prefix = colon < 0 ? '' : row.slice(0, colon).trim();
    const start = prefix && Number.isFinite(Number(prefix)) ? Number(prefix) : undefined;
    return { start, values: row.slice(colon + 1).trim().split(/[ ,]+/).map(Number) };
  }) : [];
  const first = Math.max(1, Math.ceil(1 / max - 1e-8));
  const last = Math.min(MAX_STONES, Math.floor(1 / min + 1e-8));
  // Prefer a feasible count with slack. Five 0.2-wide stones would use
  // the entire tile and silently remove variation for a 0.2..0.425 range.
  let count = first <= last ? Math.min(last, Math.max(first, cols)) : cols;
  if (first < last && count * min >= 1 - 1e-8) count--;
  else if (first < last && count * max <= 1 + 1e-8) count++;
  let state = seed(p).i >>> 0;
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  // Separate stream so shifting a course never changes its stone widths.
  let phase = (seed(p).i ^ 0x9e3779b9) >>> 0;
  const offset = Math.min(1, Math.max(0, num(p, 'offset', 1)));
  const table: number[] = [];
  for (let row = 0; row < rows; row++) {
    const entry = lists.length ? lists[row % lists.length] : undefined;
    const list = entry?.values;
    const widths = list && list.length <= MAX_STONES && list.every(w => Number.isFinite(w) && w > 0) ? list : null;
    const total = widths?.reduce((a,b) => a+b, 0) || 1;
    const n = widths?.length ?? count;
    let x = 0;
    for (let i = 0; i < n; i++) {
      const remaining = n - i - 1;
      const lo = Math.max(min, 1 - x - remaining * max);
      const hi = Math.min(max, 1 - x - remaining * min);
      x += widths ? widths[i] / total : first > last ? 1/n : lo + random() * (hi-lo);
      table.push(remaining ? x : 1);
    }
    while (table.length < row * ROW_STRIDE + MAX_STONES) table.push(1);
    phase = (Math.imul(phase, 1664525) + 1013904223) >>> 0;
    const start = entry?.start ?? (phase / 4294967296) * offset / n;
    table.push(start - Math.floor(start));
  }
  return table;
}

const masonry: ExtraNodeSpec = {
  def: {
    type: 'masonry',
    label: 'Masonry',
    category: 'Tiling',
    inputs: [],
    outputs: [
      { id: 'out', label: 'Color' },
      { id: 'height', label: 'Height' },
      { id: 'normal', label: 'Normal' },
      ...CELL_PORTS,
    ],
    portParams: { height: { output: 'height' }, normal: { output: 'normal' }, ...CELL_PARAMS },
    params: [
      range('cols', 'Columns', 5, 1, 24, 1),
      range('rows', 'Rows', 8, 1, 32, 1),
      range('minWidth', 'Minimum width (UV)', 0, 0, 1, 0.001),
      range('maxWidth', 'Maximum width (UV)', 0, 0, 1, 0.001),
      { key: 'rowWidths', label: 'Row widths (start: a,b,c; d,e)', type: 'string', default: '', inspectorOnly: true },
      range('radius', 'Corner radius', 0, 0, 1, 0.005),
      range('radiusVar', 'Radius variation', 0),
      range('overlap', 'Row overlap', 0, 0, 0.8, 0.01),
      range('widthVar', 'Width Variation', 0.75),
      range('heightVar', 'Course Variation', 0.5),
      range('offset', 'Random Offset', 1),
      range('span', 'Double Courses', 0.18),
      range('jitter', 'Corner Jitter', 0.36),
      range('chips', 'Cut Size', 0.45),
      range('share', 'Chipped Stones', 0.6),
      range('gap', 'Joint Width', 0.045, 0, 0.3, 0.005),
      range('bevel', 'Bevel', 0.09, 0.005, 0.4, 0.005),
      range('facets', 'Facet Depth', 0.5),
      color('dark', 'Dark Stone', '#75695a'),
      color('light', 'Light Stone', '#beaf94'),
      color('mortar', 'Mortar', '#493e35'),
      variant,
      SEED(),
    ],
  },
  fs: `${TILING_HEAD}
uniform int u_seed, u_out;
uniform highp sampler2D u_layout;
uniform int u_exact;
uniform float u_radius, u_radiusVar, u_overlap;
uniform vec2 u_count;
uniform float u_w, u_h, u_shift, u_span, u_jitter, u_chip, u_share, u_gap, u_bevel, u_facets;
uniform vec3 u_dark, u_light, u_mortar;

float course(float y) {
  return y + (hash21t(vec2(0.,mod(y,u_count.y)),u_seed)-0.5)*u_h*0.68;
}
bool spans(float x, float pair) {
  return pair+1. < u_count.y && hash21t(vec2(mod(x,u_count.x),pair),u_seed+17) < u_span;
}
// A spanning block locks both its side joints on the paired rows. Free joints
// can move independently, with bounded displacement to prevent crossings.
float joint(float x, float row, float pair) {
  bool locked = spans(x-1.,pair) || spans(x,pair);
  float r = locked ? pair : row;
  float shift = hash21t(vec2(3.,u_span>0. ? pair : row),u_seed+31)*u_shift;
  float local = locked || u_span==0. ? 0. : (hash21t(vec2(7.,row),u_seed+29)-0.5)*0.28*u_shift;
  return x + shift + local + (hash21t(vec2(mod(x,u_count.x),r),u_seed+5)-0.5)*0.62*u_w;
}
vec2 corner(vec2 g) {
  vec2 i = floor(g), f = fract(g);
  return mix(mix(hash22t(mod(i,u_count),u_seed+21),hash22t(mod(i+vec2(1,0),u_count),u_seed+21),f.x),
             mix(hash22t(mod(i+vec2(0,1),u_count),u_seed+21),hash22t(mod(i+1.,u_count),u_seed+21),f.x),f.y);
}
void main() {
  vec2 g = v_uv*u_count;
  if (u_exact==0) g += (corner(g)-0.5)*0.32*u_jitter;
  float y = floor(g.y);
  if(g.y < course(y)) y--; else if(g.y >= course(y+1.)) y++;
  vec2 units = max(u_count.x,u_count.y)/u_count;
  vec2 p, halfSize, rnd, n;
  float d;
  // Try the overhanging slate first. Its gaps and rounded lip reveal the
  // course underneath, including across the periodic top/bottom boundary.
  for(int layer=1; layer>=0; --layer) {
    float base = y + float(layer);
    float lip = course(base) - u_overlap * (course(base) - course(base-1.));
    if(layer==1 && g.y<lip) continue;
    float row = mod(base,u_count.y), pair = floor(row*0.5)*2.;
    float x = floor(g.x);
    vec2 lo, hi;
    float localX = g.x;
    if(u_exact==1) {
      // Work in the same wrapped row space for the lookup and all distance,
      // normal and local coordinate outputs, including overhanging layers.
      float u = fract(v_uv.x - texelFetch(u_layout,ivec2(${MAX_STONES},int(row)),0).r);
      localX = u * u_count.x;
      int a=0, b=${MAX_STONES - 1};
      for(int k=0;k<7;k++) {
        int mid=(a+b)/2;
        if(u < texelFetch(u_layout,ivec2(mid,int(row)),0).r) b=mid;
        else a=mid+1;
      }
      x=float(a);
      float left=a==0 ? 0. : texelFetch(u_layout,ivec2(a-1,int(row)),0).r;
      lo=vec2(left*u_count.x,lip);
      hi=vec2(texelFetch(u_layout,ivec2(a,int(row)),0).r*u_count.x,course(base+1.));
    } else {
      for(int i=0; i<2; ++i) if(g.x < joint(x,row,pair)) x--;
      if(g.x >= joint(x+1.,row,pair)) x++;
      bool tall = spans(x,pair);
      if(tall) { base -= row-pair; row=pair; lip=course(base); }
      lo=vec2(joint(x,row,pair),lip);
      hi=vec2(joint(x+1.,row,pair),course(base+(tall ? 2. : 1.)));
      x=mod(x,u_count.x);
    }
    vec2 key = vec2(x,row);
    p = (vec2(localX,g.y)-(lo+hi)*0.5)*units;
    halfSize = (hi-lo)*units*0.5;
    vec2 edge = halfSize-abs(p);
    rnd = hash22t(key,u_seed+73);
    d = min(edge.x,edge.y);
    n = edge.x<edge.y ? vec2(sign(p.x),0) : vec2(0,sign(p.y));
    if(u_radius > 0.) {
      float r=min(halfSize.x,halfSize.y)*min(1.,u_radius*(1.+u_radiusVar*(2.*rnd.y-1.)));
      vec2 q=max(vec2(0.),r-edge);
      if(dot(q,q)>0.) { d=r-length(q); n=sign(p)*normalize(q); }
    } else if(rnd.y < u_share) {
      float cut = min(halfSize.x,halfSize.y)*u_chip*(0.1+hash21t(key+sign(p)*4.7,u_seed+61)*0.74);
      float chamfer = (edge.x+edge.y-cut)*0.707107;
      if(chamfer<d) { d=chamfer; n=sign(p)*0.707107; }
    }
    if(d>u_gap*0.5) break;
  }
  vec2 local=clamp(0.5+0.5*p/halfSize,0.,1.);
  float dist = max(0.,d-u_gap*0.5);
  float t = clamp(dist/u_bevel,0.,1.);
  float ramp = t*t*(3.-2.*t);
  // Three planes meet on a shallow ridge. Keep the winning slope for normals.
  vec2 slope = vec2(0.);
  float plane = -2.;
  for(int i=0;i<3;i++) {
    float a = rnd.x*6.2831853+float(i)*2.0943951;
    vec2 dir = vec2(cos(a),sin(a));
    float v = dot(dir,p/halfSize);
    if(v>plane) { plane=v; slope=dir/halfSize; }
  }
  float top = 0.78+0.18*rnd.x-plane*0.17*u_facets;
  if(u_overlap>0.) {
    top *= 1.-0.45*local.y;
    slope.y += 0.22/halfSize.y;
  }
  float h = ramp*top;
  vec2 normal = n*(6.*t*(1.-t)*top) + slope*0.17*u_facets*ramp;
  vec3 stone = mix(u_dark,u_light,rnd.x)*(0.8+0.24*h);
  vec3 rgb = mix(u_mortar,stone,smoothstep(0.,0.4,t));
  if(u_out==1) rgb=vec3(h);
  if(u_out==2) rgb=normalize(vec3(normal,1.))*0.5+0.5;
  if(u_out==3) rgb=vec3(rnd.x);
  if(u_out==4) rgb=vec3(clamp(2.*dist,0.,1.));
  if(u_out==5) rgb=vec3(local.x);
  if(u_out==6) rgb=vec3(local.y);
  outColor=vec4(rgb,1.);
}
`,
  uniforms: (p) => {
    const joints = masonryJoints(p);
    return {
      u_layout: { table: joints ?? [1], width: joints ? ROW_STRIDE : 1 },
      u_exact: { i: joints ? 1 : 0 },
      u_radius: +p.radius,
      u_radiusVar: +p.radiusVar,
      u_overlap: +p.overlap,
      u_count: [Math.max(1, Math.round(num(p, 'cols', 5))), Math.max(1, Math.min(32, Math.round(num(p, 'rows', 8))))],
      u_w: +p.widthVar,
      u_h: +p.heightVar,
      u_shift: +p.offset,
      u_span: +p.overlap > 0 ? 0 : +p.span,
      u_jitter: +p.jitter,
      u_chip: +p.chips,
      u_share: +p.share,
      u_gap: +p.gap,
      u_bevel: +p.bevel,
      u_facets: +p.facets,
      u_dark: hex(p.dark),
      u_light: hex(p.light),
      u_mortar: hex(p.mortar),
      u_seed: seed(p),
      u_out: pick(p, 'output', ['color', 'height', 'normal', 'id', 'edge', 'x', 'y'], 'color'),
    };
  },
};

const kinds = ['Packed Dirt Path', 'Short Grass', 'Tilled Soil', 'Sand', 'Pebbles', 'Plaster', 'Thatch'];
const ground: ExtraNodeSpec = {
  def: {
    type: 'ground',
    label: 'Ground & Building Surface',
    category: 'Generator',
    inputs: [],
    outputs: [
      { id: 'out', label: 'Color' },
      { id: 'height', label: 'Height' },
      { id: 'variation', label: 'Variation' },
    ],
    portParams: { height: { output: 'height' }, variation: { output: 'variation' } },
    params: [
      {
        key: 'kind',
        type: 'select',
        label: 'Surface',
        default: kinds[0],
        options: kinds.map((value) => ({ value, label: value })),
      },
      range('scale', 'Scale', 1, 1, 4, 1),
      range('largeVariation', 'Large Variation', 0.2),
      range('detail', 'Fine Detail', 0.65),
      {
        key: 'finish',
        label: 'Finish',
        type: 'select',
        default: 'relief',
        options: [
          { value: 'relief', label: 'Relief' },
          ...[2, 3, 4].map(n => ({ value: 'paint' + n, label: 'Painted · ' + n + ' tones' })),
        ],
      },
      color('dark', 'Shadow', '#785436'),
      color('light', 'Highlight', '#d5ac71'),
      variant,
      SEED(),
    ],
  },
  fs: `${TILING_HEAD}
uniform int u_seed, u_kind, u_out, u_finish;
uniform float u_scale, u_detail, u_variation;
uniform vec3 u_dark, u_light;
void main() {
  vec2 uv=fract(v_uv*u_scale);
  // Integer lattice transforms preserve the wrap in both axes. Combine
  // differently oriented lattices to break the horizontal rows of value noise.
  vec2 a=mat2(2.,1.,-1.,2.)*uv;
  vec2 b=mat2(1.,2.,-2.,1.)*uv;
  float large=clamp(.5 + .72*(pFbm(a,2.,u_seed)+pFbm(b,3.,u_seed+71)-1.),0.,1.);
  // Keep the full signal available even when baked-in variation is disabled.
  if (u_out==2) {
    outColor=vec4(vec3(large),1.);
    return;
  }
  float base=.5+u_variation*(large-.5);
  if (u_finish>0) {
    // Layer short, soft-edged strokes on a flat surface. No grain or relief.
    float brush=0.;
    const float cells=13.;
    vec2 g=uv*cells;
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) {
      vec2 cell=floor(g)+vec2(x,y);
      vec2 id=mod(cell,cells);
      vec2 rnd=hash22t(id,u_seed+29);
      vec2 q=g-cell-.25-rnd*.5;
      float angle=(rnd.x-.5)*3.14+float(u_kind)*.81;
      q=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*q;
      float d=length(q/vec2(.88,.33));
      brush=max(brush,(1.-smoothstep(.48,1.,d))*(.45+.55*rnd.y));
    }
    float v=clamp(.12+.88*brush+base-.5,0.,1.);
    float steps=float(u_finish+1);
    float bands=v*steps;
    float shade=(floor(bands)+smoothstep(.24,.76,fract(bands)))/steps;
    outColor=vec4(u_out==1 ? vec3(.5) : mix(u_dark,u_light,shade),1.);
    return;
  }
  float grain=pNoise(uv,85.,u_seed+8)-0.5;
  base+=.32*u_detail*(pFbm(a,9.,u_seed+42)-.5);
  float h=base;
  float tint=0.;
  if (u_kind==0 || u_kind==1 || u_kind==4) {
    // Stamp ellipses across wrapped cell boundaries for chips, blades and stones.
    float count=u_kind==1 ? 36. : u_kind==4 ? 12. : 23.;
    vec2 g=uv*count;
    float relief=0.;
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) {
      vec2 cell=floor(g)+vec2(x,y);
      vec2 id=mod(cell,count);
      vec2 rnd=hash22t(id,u_seed+13);
      vec2 q=g-cell-0.18-rnd*0.64;
      vec2 r=hash22t(id,u_seed+6);
      float a=(r.x-0.5)*(u_kind==1 ? 1.9 : 6.28);
      q=mat2(cos(a),sin(a),-sin(a),cos(a))*q;
      vec2 radius=u_kind==1 ? vec2(.135,.7) : u_kind==4 ? vec2(.55,.43) : vec2(.23,.18);
      float dist=length(q/(radius*(.6+.5*r.y)));
      float v=(1.-smoothstep(.52,1.,dist))*(.5+.5*r.x);
      relief=max(relief,v);
    }
    h=u_kind==0 ? .8*base+.25*relief : .34*base+.7*relief;
    tint=relief*.16;
  } else if (u_kind==2) {
    float row=uv.x*7.+.24*base;
    h=.5*base+.5*(.5-.5*cos(6.2831853*row));
  } else if (u_kind==3) {
    h=.72*base+.14+.14*sin(6.2831853*(uv.y*9.+base));
  } else if (u_kind==5) {
    h=.25+.5*base-.25*smoothstep(.72,.93,pNoise(uv,37.,u_seed+4));
  } else {
    float row=floor(uv.y*5.+.3*base);
    float straw=pNoise(vec2(uv.x,0.),94.,u_seed+int(mod(row,5.)));
    h=.25*base+.45*straw+.3*fract(uv.y*5.+.3*base);
  }
  h=clamp(h+grain*.22*u_detail,0.,1.);
  float shade=clamp(.65*h+.35*base+tint,0.,1.);
  vec3 rgb=mix(u_dark,u_light,mix(shade,floor(shade*5.+.5)/5.,.2));
  outColor=vec4(u_out==1 ? vec3(h) : rgb,1.);
}
`,
  uniforms: (p) => ({
    u_seed: seed(p),
    u_kind: pick(p, 'kind', kinds, kinds[0]),
    u_out: pick(p, 'output', ['color', 'height', 'variation'], 'color'),
    u_finish: pick(p, 'finish', ['relief', 'paint2', 'paint3', 'paint4'], 'relief'),
    u_variation: num(p, 'largeVariation', 0.2),
    u_scale: Math.max(1, Math.round(+p.scale)),
    u_detail: +p.detail,
    u_dark: hex(p.dark),
    u_light: hex(p.light),
  }),
};

const strip: ExtraNodeSpec = {
  def: {
    type: 'transition_strip',
    label: 'Transition Strip',
    category: 'Tiling',
    inputs: [],
    outputs: [{ id: 'out', label: 'Mask' }],
    params: [range('width', 'Blend Width', 0.38, 0.02, 0.8), range('rough', 'Edge Breakup', 0.65), SEED()],
  },
  fs: `${TILING_HEAD}
uniform float u_width, u_rough;
uniform int u_seed;
void main() {
  float edge=.5+(pFbm(v_uv,5.,u_seed)-.5)*u_rough*(.98-u_width);
  outColor=vec4(vec3(smoothstep(edge-u_width*.5,edge+u_width*.5,v_uv.x)),1.);
}
`,
  uniforms: (p) => ({ u_width: +p.width, u_rough: +p.rough, u_seed: seed(p) }),
};

export const SURFACE_NODES = { masonry, ground, transition_strip: strip };
