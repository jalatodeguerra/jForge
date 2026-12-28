/*
 * Seasons and leaf colour for plant kits. A kit has one atlas that trunk, fruit and leaves all
 * sample, so leaves cannot be tinted in place, and vertex colours can only darken (a green leaf never
 * turns orange). Instead the atlas gets copies of itself side by side: the first tile is untouched,
 * the others are recoloured, and each leaf piece has its UVs moved onto one of them. It stays one
 * material with one base colour texture, so it looks the same in any engine that imports the GLB.
 *
 * Only texels near the leaves' own hue change (twigs, seed heads and flower centres keep theirs), in
 * OKLab, where the painted light and dark of the leaves survive a change of hue.
 */
import * as THREE from 'three';
import { facesOf, KIT_MAT, LEAF_ROLES, leafShade, piecesOf, texelsOf, type PlantKit } from './plantKit';

export type LeafSeason = 'summer' | 'spring' | 'blossom' | 'autumn' | 'winter';

export interface LeafLook {
  season: LeafSeason;
  /** What the leaves are: broad leaves, grasses and water plants, or needles */
  family: 'leaf' | 'herb' | 'evergreen';
  /** Degrees added to the hue */
  hue: number;
  /** Factors on saturation and brightness */
  sat: number;
  light: number;
  /** Difference between one clump and another, 0..1 */
  vary: number;
  /** Share of red (rust for grasses) among the autumn leaves */
  red: number;
}

/** One colour of leaves: how a texel of hue `h` (the leaves' own hue is `h0`) comes out. */
interface Shade {
  weight: number;
  map(L: number, C: number, h: number, h0: number): [number, number, number];
}

/** Is there anything to change? (Summer with untouched colours draws the kit exactly as it is.) */
export const plainLook = (o: LeafLook) => o.season === 'summer' && !o.hue && o.sat === 1 && o.light === 1 && !o.vary;

function shadesOf(o: LeafLook): Shade[] {
  // Each shade keeps some of the texel's own difference in hue from the average leaf
  const to = (weight: number, hue: number, c: (C: number) => number, l: (L: number) => number, keep = 0.45): Shade => ({
    weight,
    map: (L, C, h, h0) => [l(L), c(C), hue + (h - h0) * keep],
  });
  let list: Shade[];
  if (o.family === 'evergreen') {
    // Needles stay on: bronzed a little in autumn, darker and duller in winter
    if (o.season === 'autumn') list = [{ weight: 1, map: (L, C, h) => [L * 0.98, C * 0.9, h - 13] }];
    else if (o.season === 'winter') list = [{ weight: 1, map: (L, C, h) => [L * 0.86, C * 0.6, h + 8] }];
    else if (o.season === 'spring') list = [{ weight: 1, map: (L, C, h) => [L * 1.06 + 0.03, C * 1.1, h - 8] }];
    else if (o.season === 'blossom') list = [{ weight: 1, map: (L, C, h) => [L * 1.04 + 0.02, C * 1.05, h - 6] }];
    else list = [{ weight: 1, map: (L, C, h) => [L, C, h] }];
  } else if (o.season === 'autumn' && o.family === 'herb') {
    list = [
      to(o.red * 0.6 + 0.05, 58, (C) => Math.max(C, 0.09) * 1.1, (L) => L * 0.95 + 0.02),
      to((1 - o.red) * 0.55, 80, (C) => Math.max(C, 0.09), (L) => L * 1.04 + 0.04),
      to((1 - o.red) * 0.45, 94, (C) => Math.max(C * 0.95, 0.09), (L) => Math.min(0.86, L * 1.02 + 0.05)),
    ];
  } else if (o.season === 'autumn') {
    // Lightness is capped: a very light orange or red has no room for colour and turns cream
    list = [
      to(o.red, 34, (C) => Math.min(0.19, Math.max(C, 0.1) * 1.2), (L) => Math.min(0.63, L * 0.86)),
      to((1 - o.red) * 0.55, 54, (C) => Math.max(C * 1.15, 0.13), (L) => Math.min(0.73, L * 0.93 + 0.02)),
      to((1 - o.red) * 0.45, 82, (C) => Math.max(C * 1.1, 0.14), (L) => Math.min(0.82, L * 0.98 + 0.03)),
    ];
  } else if (o.season === 'winter') {
    list = [to(1, 64, (C) => C * 0.5, (L) => L * 0.9 + 0.02, 0.3)];
  } else if (o.season === 'spring') {
    list = [{ weight: 1, map: (L, C, h) => [Math.min(0.95, L * 1.06 + 0.06), C * 1.08, h - 7] }];
  } else if (o.season === 'blossom') {
    list = [to(1, 2, (C) => Math.min(0.12, 0.05 + C * 0.5), (L) => 0.48 + L * 0.48, 0.25)];
  } else list = [{ weight: 1, map: (L, C, h) => [L, C, h] }];
  // Variation: a single colour becomes three, around it; several each lean their own way
  if (o.vary > 0 && list.length === 1) list = [list[0], list[0], list[0]];
  const mid = (list.length - 1) / 2;
  return list.map((s, i) => {
    const k = list.length > 1 ? (i - mid) / mid : 0;
    return {
      weight: s.weight,
      map: (L, C, h, h0) => {
        const [l, c, hh] = s.map(L, C, h, h0);
        return [l * (1 + k * o.vary * 0.14) * o.light, c * o.sat, hh - k * o.vary * 28 + o.hue];
      },
    };
  });
}

/* ------------------------------------------------------------ OKLab */

const toLinear = new Float32Array(256).map((_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const toByte = (c: number) => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055));

/** sRGB bytes to [lightness, chroma, hue in degrees]. */
function oklch(r: number, g: number, b: number): [number, number, number] {
  const R = toLinear[r], G = toLinear[g], B = toLinear[b];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const Bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, Bb), (Math.atan2(Bb, A) * 180) / Math.PI];
}

/** Back to linear RGB; a colour outside sRGB gets a little darker and duller until it fits. */
function linearOf(L: number, C: number, h: number): [number, number, number] {
  const a = (h * Math.PI) / 180;
  const ca = Math.cos(a), sa = Math.sin(a);
  L = Math.max(0, Math.min(1, L));
  for (let k = 0; ; k++) {
    const A = C * ca, B = C * sa;
    const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
    const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
    const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
    const out: [number, number, number] = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
    if (k >= 12 || out.every((v) => v >= -0.001 && v <= 1.001)) return out.map((v) => Math.max(0, Math.min(1, v))) as [number, number, number];
    // Darker too: losing saturation alone turns the lightest leaves cream or pale pink
    C *= 0.93;
    L *= 0.975;
  }
}

/* ------------------------------------------------------------ the leaves' own hues */

const hueCache = new WeakMap<THREE.Material, { rev: number; hues: number[] }>();

/** The main hue of the leaf pieces of each role (a kit of green clumps and pink ones has two). */
function leafHues(kit: PlantKit, slot: number): number[] {
  const { material, atlas } = kit.skins[slot];
  const hit = hueCache.get(material);
  if (hit && hit.rev === kit.rev) return hit.hues;
  const texel = atlas ? texelsOf(atlas) : null;
  const hues: number[] = [];
  for (const role of LEAF_ROLES) {
    let x = 0, y = 0;
    for (const p of piecesOf(kit, role)) {
      for (const f of facesOf(kit, p)) {
        if (f.slot !== slot) continue;
        const c = texel ? texel(f.u, f.v) : [255, 255, 255];
        const [, C, h] = oklch(Math.round(c[0] * f.col[0]), Math.round(c[1] * f.col[1]), Math.round(c[2] * f.col[2]));
        const w = f.area * Math.max(0, C - 0.03);
        x += Math.cos((h * Math.PI) / 180) * w;
        y += Math.sin((h * Math.PI) / 180) * w;
      }
    }
    if (x || y) hues.push((Math.atan2(y, x) * 180) / Math.PI);
  }
  hueCache.set(material, { rev: kit.rev, hues });
  return hues;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const turn = (d: number) => d - 360 * Math.round(d / 360);

/* ------------------------------------------------------------ the atlas with its copies */

interface Skin {
  key: string;
  material: THREE.MeshStandardMaterial;
  cols: number;
  rows: number;
  /** Size of one tile in texels */
  w: number;
  h: number;
  /** Cumulative share of each shade */
  share: number[];
}

const skinCache = new WeakMap<THREE.Material, Skin[]>();
/** Looks kept per kit: enough for a scene of a few seasons. */
const KEPT = 6;

function skinOf(kit: PlantKit, o: LeafLook, slot: number): Skin | null {
  const baseSkin = kit.skins[slot];
  const src = baseSkin.atlas?.image as { width: number; height: number } | undefined;
  if (!src?.width) return null;
  const key = [slot, o.season, o.family, o.hue, o.sat, o.light, o.vary, o.season === 'autumn' ? o.red : 0, kit.rev].join('|');
  let list = skinCache.get(baseSkin.material);
  if (!list) skinCache.set(baseSkin.material, (list = []));
  const at = list.findIndex((s) => s.key === key);
  if (at >= 0) {
    const [hit] = list.splice(at, 1);
    list.push(hit);
    return hit;
  }
  const shades = shadesOf(o);
  const tiles = shades.length + 1;
  const cols = tiles > 3 ? Math.ceil(tiles / 2) : tiles;
  const rows = Math.ceil(tiles / cols);
  const k = Math.min(1, 4096 / (src.width * cols), 4096 / (src.height * rows));
  const w = Math.max(1, Math.floor(src.width * k));
  const h = Math.max(1, Math.floor(src.height * k));
  const canvas = document.createElement('canvas');
  canvas.width = w * cols;
  canvas.height = h * rows;
  const x = canvas.getContext('2d', { willReadFrequently: true })!;
  x.imageSmoothingEnabled = k < 1;
  x.drawImage(src as CanvasImageSource, 0, 0, w, h);
  const base = x.getImageData(0, 0, w, h);
  const hues = leafHues(kit, slot);
  const out = shades.map(() => new ImageData(new Uint8ClampedArray(base.data), w, h));
  const d = base.data;
  // An atlas has few colours and many texels of each
  const done = new Map<number, number[] | null>();
  for (let i = 0; i < d.length; i += 4) {
    const rgb = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
    let made = done.get(rgb);
    if (made === undefined) {
      made = null;
      const [L, C, hh] = oklch(d[i], d[i + 1], d[i + 2]);
      let w0 = 0;
      let h0 = 0;
      for (const main of hues) {
        const m = 1 - smooth(34, 50, Math.abs(turn(hh - main)));
        if (m > w0) (w0 = m), (h0 = main);
      }
      w0 *= smooth(0.02, 0.05, C);
      if (w0 > 0) {
        made = [];
        const was = [toLinear[d[i]], toLinear[d[i + 1]], toLinear[d[i + 2]]];
        for (const s of shades) {
          const [l, c, a] = s.map(L, C, h0 + turn(hh - h0), h0);
          const now = linearOf(l, c, a);
          for (let j = 0; j < 3; j++) made.push(toByte(was[j] + (now[j] - was[j]) * w0));
        }
      }
      done.set(rgb, made);
    }
    if (!made) continue;
    for (let s = 0; s < shades.length; s++) out[s].data.set([made[s * 3], made[s * 3 + 1], made[s * 3 + 2]], i);
  }
  out.forEach((img, s) => x.putImageData(img, ((s + 1) % cols) * w, Math.floor((s + 1) / cols) * h));
  const atlas = new THREE.CanvasTexture(canvas);
  const from = baseSkin.atlas!;
  atlas.name = 'PlantKitAtlas';
  atlas.flipY = from.flipY;
  atlas.colorSpace = from.colorSpace;
  atlas.magFilter = from.magFilter;
  atlas.minFilter = from.minFilter;
  atlas.anisotropy = from.anisotropy;
  const material = baseSkin.material.clone();
  material.map = atlas;
  const total = shades.reduce((t, s) => t + s.weight, 0) || 1;
  let sum = 0;
  const skin: Skin = { key, material, cols, rows, w, h, share: shades.map((s) => (sum += s.weight / total)) };
  list.push(skin);
  // The kit's skins follow the texture look settings and are disposed with it
  kit.skins.push({ material, atlas, source: 'look:' + key });
  while (list.length > KEPT) {
    const old = list.shift()!;
    const i = kit.skins.findIndex((s) => s.source === 'look:' + old.key);
    if (i >= 0) kit.skins.splice(i, 1);
    old.material.map?.dispose();
    old.material.dispose();
  }
  return skin;
}

/**
 * Draws kit meshes in a look: leaf corners (leafShade, see emit) move onto a recoloured copy of
 * the atlas, everything else onto the untouched one.
 */
export function dressKit(kit: PlantKit, meshes: (THREE.Mesh | null)[], o: LeafLook) {
  if (plainLook(o)) return;
  for (const mesh of meshes) {
    if (!mesh || (mesh.material as THREE.Material).name !== KIT_MAT) continue;
    const slot = kit.skins.findIndex(s => s.material === mesh.material);
    if (slot < 0 || kit.skins[slot].source.startsWith('look:')) continue;
    const skin = skinOf(kit, o, slot);
    if (!skin) continue;
    const g = mesh.geometry;
    const uv = g.attributes.uv;
    const shade = leafShade.get(g);
    const U = new Float32Array(uv.count * 2);
    // Half a texel in from the edges, so a tile does not pick up its neighbour
    const du = 0.5 / skin.w, dv = 0.5 / skin.h;
    for (let i = 0; i < uv.count; i++) {
      let tile = 0;
      if (shade && shade[i] >= 0) {
        tile = 1;
        while (tile < skin.share.length && shade[i] > skin.share[tile - 1]) tile++;
      }
      let u = uv.getX(i), v = uv.getY(i);
      if (u < -1e-3 || u > 1.001) u -= Math.floor(u);
      if (v < -1e-3 || v > 1.001) v -= Math.floor(v);
      U[i * 2] = (Math.min(1 - du, Math.max(du, u)) + (tile % skin.cols)) / skin.cols;
      U[i * 2 + 1] = (Math.min(1 - dv, Math.max(dv, v)) + Math.floor(tile / skin.cols)) / skin.rows;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    mesh.material = skin.material;
  }
}
