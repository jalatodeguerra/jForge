/*
 * A tiny original plant kit, generated in code for the tests: simple shapes and a colour swatch
 * atlas, written as a GLB. Pieces are laid out side by side, the way a modelling file has them.
 */
import zlib from 'node:zlib';

const COLOURS = ['#2f5d24', '#7fa838', '#f4f1e6', '#f2c230', '#ee8a26', '#f7b04a', '#6a4c48', '#8a6a5c'];
const SWATCH = { dark: 0, light: 1, white: 2, yellow: 3, orange: 4, peach: 5, bark: 6, barkTop: 7 };

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** A 64×8 RGBA PNG: one 8×8 swatch per colour. */
function atlasPng(cutout = false) {
  const w = COLOURS.length * 8;
  const h = 8;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const rgb = parseInt(COLOURS[x >> 3].slice(1), 16);
      raw.set([rgb >> 16, (rgb >> 8) & 255, rgb & 255, cutout && (y<2 || y>5) ? 0 : 255], y * (w * 4 + 1) + 1 + x * 4);
    }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), out.length - 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** Flat shaded triangle soup, each triangle with one swatch. */
export class Shape {
  pos = [];
  nor = [];
  uv = [];
  tri(a, b, c, swatch) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1;
    for (const p of [a, b, c]) {
      this.pos.push(...p);
      this.nor.push(n[0] / l, n[1] / l, n[2] / l);
      this.uv.push((SWATCH[swatch] + 0.5) / COLOURS.length, 0.5);
    }
    return this;
  }
  get tris() {
    return this.pos.length / 9;
  }
  /** An ellipsoid of 4*seg*(rings-1)-ish triangles; `swatch` may depend on height (-1..1). */
  ball(c, r, seg, rings, swatch) {
    const at = (i, j) => {
      const th = (i / rings) * Math.PI;
      const ph = (j / seg) * Math.PI * 2;
      return [c[0] + r[0] * Math.sin(th) * Math.cos(ph), c[1] + r[1] * Math.cos(th), c[2] - r[2] * Math.sin(th) * Math.sin(ph)];
    };
    for (let i = 0; i < rings; i++) {
      const s = typeof swatch === 'function' ? swatch(Math.cos(((i + 0.5) / rings) * Math.PI)) : swatch;
      for (let j = 0; j < seg; j++) {
        if (i > 0) this.tri(at(i, j), at(i + 1, j + 1), at(i, j + 1), s);
        if (i < rings - 1) this.tri(at(i, j), at(i + 1, j), at(i + 1, j + 1), s);
      }
    }
    return this;
  }
}

/** A GLB from a list of { name, shape, at?, scale?, child? } pieces sharing one atlas. */
export function writeGlb(pieces, card = false) {
  const chunks = [];
  let off = 0;
  const bufferViews = [];
  const accessors = [];
  const view = (buf) => {
    const pad = (4 - (buf.length % 4)) % 4;
    bufferViews.push({ buffer: 0, byteOffset: off, byteLength: buf.length });
    chunks.push(buf, Buffer.alloc(pad));
    off += buf.length + pad;
    return bufferViews.length - 1;
  };
  const accessor = (values, size) => {
    const f = Float32Array.from(values);
    const count = f.length / size;
    const min = Array(size).fill(Infinity);
    const max = Array(size).fill(-Infinity);
    f.forEach((v, i) => {
      min[i % size] = Math.min(min[i % size], v);
      max[i % size] = Math.max(max[i % size], v);
    });
    accessors.push({ bufferView: view(Buffer.from(f.buffer)), componentType: 5126, count, type: `VEC${size}`, min, max });
    return accessors.length - 1;
  };
  const meshes = [];
  const nodes = [];
  const roots = [];
  const meshOf = (shape, name) => {
    meshes.push({
      name,
      primitives: [{ attributes: { POSITION: accessor(shape.pos, 3), NORMAL: accessor(shape.nor, 3), TEXCOORD_0: accessor(shape.uv, 2) }, material: 0 }],
    });
    return meshes.length - 1;
  };
  for (const p of pieces) {
    const node = { name: p.name, translation: p.at || [0, 0, 0], ...(p.scale ? { scale: p.scale } : {}) };
    nodes.push(node);
    roots.push(nodes.length - 1);
    if (p.shape) node.mesh = meshOf(p.shape, p.name);
    if (p.child) {
      nodes.push({ name: `${p.name}_part`, mesh: meshOf(p.child, `${p.name}_part`) });
      node.children = [nodes.length - 1];
    }
    for (const [i, translation] of (p.crowns ?? []).entries()) {
      (node.children ??= []).push(nodes.length);
      nodes.push({ name: 'Crown_' + i, translation });
    }
  }
  const image = view(atlasPng());
  const json = {
    asset: { version: '2.0', generator: 'jForge test fixture' },
    scene: 0,
    scenes: [{ nodes: roots }],
    nodes,
    meshes,
    materials: [{ name: 'KitAtlas', pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.9 }, doubleSided: true }],
    textures: [{ source: 0, sampler: 0 }],
    samplers: [{ magFilter: 9728, minFilter: 9728 }],
    images: [{ bufferView: image, mimeType: 'image/png', name: 'KitAtlas' }],
    accessors,
    bufferViews,
    buffers: [{ byteLength: off }],
  };
  if (card) {
    // A solid stem and a masked plane in a single named piece.
    json.images.push({bufferView:view(atlasPng(true)),mimeType:'image/png',name:'Plume'});
    json.textures.push({source:1,sampler:0});
    json.materials[0].doubleSided = false;
    json.materials.push({ name:'Plume', alphaMode:'MASK', alphaCutoff:0.67, doubleSided:true,
      emissiveFactor:[0.2,0.1,0], pbrMetallicRoughness:{baseColorTexture:{index:1},baseColorFactor:[0.4,0.8,0.5,1]} });
    meshes[1].primitives[0].material = 1;
    json.buffers[0].byteLength = off;
  }
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const bin = Buffer.concat(chunks);
  const head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(28 + text.length + bin.length, 8);
  head.writeUInt32LE(text.length, 12);
  head.writeUInt32LE(0x4e4f534a, 16);
  const binHead = Buffer.alloc(8);
  binHead.writeUInt32LE(bin.length, 0);
  binHead.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, text, binHead, bin]);
}

const clump = (rx, ry, seg, rings) => new Shape().ball([0, ry * 0.7, 0], [rx, ry, rx], seg, rings, (h) => (h > 0.2 ? 'light' : 'dark'));
const fruit = () => new Shape().ball([0, -0.075, 0], [0.065, 0.065, 0.065], 7, 5, (h) => (h > 0 ? 'orange' : 'peach'));

function blossom(r) {
  const s = new Shape();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const p = (k, d, y) => [Math.cos(a + k) * d, y, -Math.sin(a + k) * d];
    s.tri([0, 0.01, 0], p(-0.5, r * 0.7, 0.02), p(0, r, 0.025), 'white').tri([0, 0.01, 0], p(0, r, 0.025), p(0.5, r * 0.7, 0.02), 'white');
  }
  return s.ball([0, 0.022, 0], [r * 0.22, r * 0.15, r * 0.22], 5, 3, 'yellow');
}

function tuft(n, h) {
  const s = new Shape();
  for (let i = 0; i < n; i++) {
    const a = i * 2.4;
    const lean = 0.25 + (i % 3) * 0.18;
    const base = [Math.cos(a) * 0.03, 0, Math.sin(a) * 0.03];
    const side = [-Math.sin(a) * 0.012, 0, Math.cos(a) * 0.012];
    const tip = [base[0] + Math.cos(a) * h * lean, h * (1 - 0.1 * (i % 4)), base[2] + Math.sin(a) * h * lean];
    s.tri([base[0] - side[0], 0, base[2] - side[2]], [base[0] + side[0], 0, base[2] + side[2]], tip, i % 2 ? 'light' : 'dark');
  }
  return s;
}

/** The fixture kit: names like the real kit, including the ones that must not be picked up. */
export function makeKitGlb() {
  return writeGlb(fixturePieces());
}

function fixturePieces() {
  const trunk = new Shape();
  for (let i = 0; i < 6; i++) {
    const p = (j, y, r) => [Math.cos((j / 6) * Math.PI * 2) * r, y, -Math.sin((j / 6) * Math.PI * 2) * r];
    const s = i % 2 ? 'bark' : 'barkTop';
    trunk.tri(p(i, 0, 0.2), p(i + 1, 0, 0.2), p(i + 1, 1, 0.14), s).tri(p(i, 0, 0.2), p(i + 1, 1, 0.14), p(i, 1, 0.14), s);
  }
  const flower = () => tuft(5, 0.18).ball([0, 0.2, 0], [0.045, 0.012, 0.045], 7, 3, 'white').ball([0, 0.215, 0], [0.016, 0.01, 0.016], 5, 3, 'yellow');
  const cluster = () => {
    const s = blossom(0.05);
    const b = blossom(0.04);
    for (let i = 0; i < b.pos.length; i += 3) b.pos[i] += 0.07;
    s.pos.push(...b.pos);
    s.nor.push(...b.nor);
    s.uv.push(...b.uv);
    return s;
  };
  const at = (i) => [i * 1.6 - 8, 0, (i % 3) * 1.2];
  const list = [
    { name: 'SM_ApricotTree_Trunk_A', shape: trunk },
    { name: 'SM_ApricotTree_Clump_A', shape: clump(0.5, 0.36, 12, 8) },
    { name: 'SM_ApricotTree_Clump_B', shape: clump(0.46, 0.34, 11, 7) },
    // Nested: half the clump sits in a child node
    { name: 'SM_ApricotTree_Clump_C', shape: clump(0.4, 0.3, 10, 6), child: new Shape().ball([0.2, 0.3, 0], [0.22, 0.18, 0.22], 8, 5, 'light') },
    { name: 'SM_Apricot', shape: fruit() },
    { name: 'SM_Apricot_Half', shape: fruit() },
    { name: 'SM_Apricot_Stalk', shape: new Shape().tri([0, 0, 0], [0.01, -0.03, 0], [-0.01, -0.03, 0], 'bark') },
    { name: 'SM_ApricotBlossom_A', shape: blossom(0.05) },
    { name: 'SM_ApricotBlossom_Cluster', shape: cluster() },
    { name: 'SM_ApricotLeaf_Sprig', shape: tuft(3, 0.1) },
    { name: 'SM_Grass_Tuft_A', shape: tuft(14, 0.28) },
    { name: 'SM_Grass_Tuft_B', shape: tuft(11, 0.22) },
    { name: 'SM_Grass_Tuft_C', shape: tuft(18, 0.32) },
    { name: 'SM_Daisy_Cluster', shape: flower() },
    // Modelled at double size and scaled down: the node's scale has to be baked in
    { name: 'SM_OrangeFlower', shape: tuft(6, 0.5).ball([0, 0.52, 0], [0.09, 0.03, 0.09], 7, 3, 'orange'), scale: [0.5, 0.5, 0.5] },
    { name: 'SM_ApricotTree_Full_A', shape: clump(1, 1, 8, 6) },
  ];
  return list.map((p, i) => ({ ...p, at: at(i) }));
}

/** A creek kit of simple shapes: rocks and moss, plus the water and bank pieces that must not be picked up. */
export function makeRiverKitGlb() {
  const rock = (r) => new Shape().ball([0, r * 0.6, 0], [r, r * 0.7, r], 9, 7, (h) => (h > 0.2 ? 'barkTop' : 'bark'));
  const moss = () => new Shape().ball([0, 0.04, 0], [0.3, 0.06, 0.3], 8, 4, (h) => (h > 0 ? 'light' : 'dark'));
  const flat = () => new Shape().tri([0, 0, 0], [1, 0, 0], [0, 0, -1], 'white');
  const list = [
    { name: 'SM_Creek_Boulder_1', shape: rock(1) },
    { name: 'SM_Creek_Stone_1', shape: rock(0.2) },
    { name: 'SM_Creek_Rock_Cluster', shape: rock(0.8) },
    { name: 'SM_Creek_Ledge', shape: rock(1.2) },
    { name: 'SM_PebblePile', shape: rock(0.1) },
    { name: 'SM_Cliff_A', shape: rock(1.5) },
    { name: 'SM_Creek_Moss', shape: moss() },
    { name: 'SM_Lichen_B', shape: moss() },
    { name: 'SM_Creek_BankEdge', shape: rock(0.5) },
    { name: 'SM_Creek_Water', shape: flat() },
    { name: 'SM_Creek_Foam', shape: flat() },
    { name: 'SM_Creek_Waterfall', shape: flat() },
    { name: 'SM_Creek_Ripple', shape: flat() },
    { name: 'SM_Waterlily_Flower', shape: tuft(5, 0.1) },
  ];
  return writeGlb(list.map((p, i) => ({ ...p, at: [i * 3 - 20, 0, 0] })));
}

/** A flat leaf: two triangles from `from` to `to`, `half` wide across `side`. */
function leaf(s, from, to, side, half, swatch) {
  const mid = [0, 1, 2].map((i) => from[i] + (to[i] - from[i]) * 0.45);
  const l = mid.map((v, i) => v + side[i] * half);
  const r = mid.map((v, i) => v - side[i] * half);
  return s.tri(from, r, to, swatch).tri(from, to, l, swatch);
}

/** A frond along +X: a flat stem with leaflets on both sides, arching a little. */
function frond(length, pairs, wide) {
  const s = new Shape();
  const at = (t) => [t * length, Math.sin(t * Math.PI) * length * 0.12, 0];
  for (let i = 0; i < pairs; i++) {
    const t = 0.08 + (i / pairs) * 0.86;
    const w = wide * (1 - 0.55 * t);
    for (const k of [-1, 1]) {
      const tip = [at(t)[0] + w * 0.9, at(t)[1] - w * 0.12, k * w];
      leaf(s, at(t), tip, [0.7, 0, -0.7 * k], w * 0.2, i % 2 ? 'light' : 'dark');
    }
  }
  return leaf(s, at(0.86), at(1.08), [0, 0, 1], wide * 0.16, 'light');
}

/** A hanging strand: leaves down -Y from its origin. */
function strand(length) {
  const s = new Shape();
  for (let i = 0; i < 12; i++) {
    const y = -(i / 12) * length;
    const a = i * 2.4;
    const out = [Math.cos(a), 0, Math.sin(a)];
    leaf(s, [0, y, 0], [out[0] * 0.09, y - 0.09, out[2] * 0.09], [-out[2], 0, out[0]], 0.035, i % 3 ? 'light' : 'dark');
    leaf(s, [0, y, 0], [0, y - length / 12, 0], [1, 0, 0], 0.006, 'dark');
  }
  return s;
}

/** A round floating leaf with a notch, around its origin. */
function lilyPad(r) {
  const s = new Shape();
  const n = 11;
  for (let i = 0; i < n - 1; i++) {
    const p = (j) => [Math.cos((j / n) * Math.PI * 2) * r, 0.012, -Math.sin((j / n) * Math.PI * 2) * r];
    s.tri([0, 0.004, 0], p(i), p(i + 1), i % 3 ? 'light' : 'dark');
  }
  return s;
}

/** A skirt of boughs round its origin: one tier of a conifer. */
function tier(r, h) {
  const s = new Shape();
  const n = 9;
  for (let i = 0; i < n; i++) {
    const p = (j, k, y) => [Math.cos((j / n) * Math.PI * 2) * k, y, -Math.sin((j / n) * Math.PI * 2) * k];
    s.tri(p(i - 0.55, r * 0.8, 0.02), p(i, r, -0.04), [0, h, 0], 'dark').tri(p(i, r, -0.04), p(i + 0.55, r * 0.8, 0.02), [0, h, 0], 'light');
  }
  return s;
}

function reed(h) {
  const s = new Shape();
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1;
    leaf(s, [0, 0, 0], [Math.cos(a) * h * 0.2, h * 0.75, Math.sin(a) * h * 0.2], [-Math.sin(a), 0, Math.cos(a)], 0.025, i % 2 ? 'light' : 'dark');
  }
  leaf(s, [0, 0, 0], [0.01, h, 0], [1, 0, 0], 0.008, 'light');
  return s.ball([0.01, h, 0], [0.025, 0.09, 0.025], 6, 4, 'bark');
}

const mushroom = (r, h) =>
  new Shape().ball([0, h * 0.5, 0], [r * 0.3, h * 0.55, r * 0.3], 6, 4, 'white').ball([0, h, 0], [r, r * 0.55, r], 9, 5, (y) => (y > -0.2 ? 'orange' : 'white'));

/** The fixture kit plus a piece of every other plant role. */
export function makeGardenKitPieces() {
  const bunch = new Shape();
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    bunch.ball([Math.cos(a) * 0.07, -0.12 - i * 0.025, Math.sin(a) * 0.07], [0.05, 0.06, 0.05], 5, 3, i % 2 ? 'orange' : 'peach');
  }
  const water = new Shape();
  for (let ring = 0; ring < 2; ring++) {
    for (let i = 0; i < 6; i++) {
      const a = ((i + ring / 2) / 6) * Math.PI * 2;
      const r = 0.12 - ring * 0.04;
      leaf(water, [0, 0.02, 0], [Math.cos(a) * r, 0.05 + ring * 0.05, Math.sin(a) * r], [-Math.sin(a), 0, Math.cos(a)], 0.035, 'white');
    }
  }
  water.ball([0, 0.05, 0], [0.03, 0.025, 0.03], 5, 3, 'yellow');
  return [
    { name: 'SM_PalmFrond_A', shape: frond(1.6, 11, 0.36) },
    { name: 'SM_PalmFrond_B', shape: frond(1.4, 10, 0.32) },
    { name: 'SM_Date_Bunch', shape: bunch },
    { name: 'SM_Pine_Branch_A', shape: frond(0.9, 8, 0.22) },
    { name: 'SM_Fern_Frond_A', shape: frond(0.55, 9, 0.13) },
    { name: 'SM_Ivy_Strand_A', shape: strand(0.8) },
    { name: 'SM_Wisteria_Vine', shape: strand(1.1) },
    { name: 'SM_LilyPad_A', shape: lilyPad(0.22) },
    { name: 'SM_LilyPad_B', shape: lilyPad(0.16) },
    { name: 'SM_Lotus_Flower', shape: water },
    { name: 'SM_Cattail_A', shape: reed(1.1) },
    { name: 'SM_Reed_Stalk_B', shape: reed(0.9) },
    { name: 'SM_Mushroom_A', shape: mushroom(0.09, 0.14) },
    { name: 'SM_Toadstool_B', shape: mushroom(0.07, 0.1) },
  ];
}

export function makeGardenKitGlb() {
  const own = makeGardenKitPieces().map((p, i) => ({ ...p, at: [i * 2 - 14, 0, 6] }));
  return writeGlb([...fixturePieces(), ...own]);
}

/** A conifer kit of tiers (no branches): the other way conifer pieces are modelled. */
export function makeTierKitGlb() {
  return writeGlb([
    { name: 'SM_Spruce_Tier_A', shape: tier(1, 0.7), at: [0, 0, 0] },
    { name: 'SM_Spruce_Tier_B', shape: tier(0.9, 0.65), at: [3, 0, 0] },
  ]);
}

export function makeCardKitGlb() {
  const shape = new Shape().ball([0,0.4,0],[0.02,0.4,0.02],6,3,'bark');
  const child = new Shape().tri([-.1,.7,0],[.1,.7,0],[.1,1,0],'light')
    .tri([-.1,.7,0],[.1,1,0],[-.1,1,0],'light');
  child.uv = [0,1,1,1,1,0,0,1,1,0,0,0];
  return writeGlb([{name:'Reed_Head',shape,child}],true);
}
