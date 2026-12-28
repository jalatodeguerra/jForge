/**
 * Texture sets for other engines: file name patterns, packed ORM, normal map convention, and the
 * zip the Unreal plugin reads:
 *   <Asset>/<file>.png  and  <Asset>/<Asset>.jforge.json  with kind 'texture'.
 */
import { evaluateTextureGraph, preloadGraphImages, traceNormalConvention, type NormalTrace } from './textureGraph';
import { encodeHeightPNG, encodePNG } from './zip';
import { godotSafe } from './godotExport';
import type { TextureGraphEdge, TextureGraphNode, TextureOutputChannel } from './types';
import type { GeoPbrValues } from './geo/types';

export type NormalConvention = 'opengl' | 'directx';
export const DEFAULT_PATTERN = 'T_{name}_{map}';
export const DEFAULT_TILE_SIZE = 2;
export const TEXTURE_SIZES = [512, 1024, 2048, 4096];

export interface TexExportSettings {
  /** {name} is the texture's name, {map} is BC, N, ORM, H (R and AO in an unpacked zip). */
  pattern: string;
  size: number;
  height: boolean;
  zipNames: 'jforge' | 'pattern';
  zipOrm: boolean;
  height16: boolean;
  zipNormal: 'graph' | NormalConvention;
}

const SETTINGS_KEY = 'jforge.texexport';

export function loadTexExportSettings(): TexExportSettings {
  let s: Partial<TexExportSettings> = {};
  try {
    s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') || {};
  } catch {}
  return {
    pattern: typeof s.pattern === 'string' && s.pattern.trim() ? s.pattern : DEFAULT_PATTERN,
    size: TEXTURE_SIZES.includes(Number(s.size)) ? Number(s.size) : 1024,
    height: s.height !== false,
    zipNames: s.zipNames === 'pattern' ? 'pattern' : 'jforge',
    zipOrm: !!s.zipOrm,
    height16: !!s.height16,
    zipNormal: s.zipNormal === 'opengl' || s.zipNormal === 'directx' ? s.zipNormal : 'graph',
  };
}
export function saveTexExportSettings(s: TexExportSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {}
}

export function tileSizeOf(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.max(0.01, Math.min(1000, n)) : DEFAULT_TILE_SIZE;
}

/** File name without extension, safe as an Unreal asset name. */
export function textureFileName(pattern: string, name: string, map: string): string {
  let p = pattern.trim() || DEFAULT_PATTERN;
  if (!p.includes('{map}')) p += '_{map}';
  return p
    .split('{name}')
    .join(godotSafe(name))
    .split('{map}')
    .join(map)
    .replace(/[^A-Za-z0-9_-]+/g, '_');
}

/** A texture graph ready to bake: a saved texture, or the maps wired into a Studio PBR Material. */
export interface TextureSource {
  name: string;
  nodes: TextureGraphNode[];
  edges: TextureGraphEdge[];
  selfId?: string;
  tileSize: number;
  convention?: NormalConvention;
  filter: 'linear' | 'nearest';
  /** Studio PBR Material only: tint, roughness and metalness, used where no map says otherwise. */
  values?: GeoPbrValues;
}

export interface BakedTexture {
  size: number;
  maps: Record<TextureOutputChannel, Uint8ClampedArray>;
  connected: Set<TextureOutputChannel>;
  height16?: Uint16Array;
  /** What the graph says about its normal map. */
  traced: NormalTrace;
  /** The convention the baked normal map is taken to be in. */
  normal: NormalConvention;
  /** True when the graph could not say and OpenGL was assumed. */
  assumed: boolean;
}

const CHANNELS: TextureOutputChannel[] = ['albedo', 'normal', 'roughness', 'ao', 'height'];

/** The normal convention of a source, without baking it. */
export function sourceNormal(src: TextureSource): { traced: NormalTrace; normal: NormalConvention; assumed: boolean } {
  const out = src.nodes.find((n) => n.data.nodeType === 'output');
  const wired = !!out && src.edges.some((e) => e.target === out.id && e.targetHandle === 'normal');
  const traced = wired ? traceNormalConvention(src.nodes, src.edges, { selfId: src.selfId }) : 'flat';
  return {
    traced,
    normal: src.convention ?? (traced === 'directx' ? 'directx' : 'opengl'),
    assumed: !src.convention && traced === 'unknown',
  };
}

export async function bakeTextureMaps(src: TextureSource, size: number, height16 = false): Promise<BakedTexture> {
  const px = Math.max(16, Math.min(4096, Math.round(size) || 1024));
  await preloadGraphImages(src.nodes);
  const res = evaluateTextureGraph(src.nodes, src.edges, px, { selfId: src.selfId, thumbs: false, raw: true, height16 });
  const out = src.nodes.find((n) => n.data.nodeType === 'output');
  const connected = new Set(CHANNELS.filter((ch) => out && src.edges.some((e) => e.target === out.id && e.targetHandle === ch)));
  const maps = {} as BakedTexture['maps'];
  for (const ch of CHANNELS) {
    const raw = res.channelRaw?.[ch] ?? res.channels[ch].getContext('2d')!.getImageData(0, 0, px, px).data;
    maps[ch] = new Uint8ClampedArray(raw);
  }
  return { size: px, maps, connected, height16: res.height16, ...sourceNormal(src) };
}

const png = (b: BakedTexture, rgba: Uint8ClampedArray) => encodePNG(b.size, b.size, new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.byteLength));

/** The normal map in the wanted convention: green is flipped only when the baked one differs. */
function normalAs(b: BakedTexture, want: 'graph' | NormalConvention) {
  if (want === 'graph' || want === b.normal || b.traced === 'flat') return b.maps.normal;
  const o = new Uint8ClampedArray(b.maps.normal);
  for (let i = 1; i < o.length; i += 4) o[i] = 255 - o[i];
  return o;
}

/** AO in red, roughness in green, metalness in blue: the channels the preview material reads. */
function ormMap(b: BakedTexture, values?: GeoPbrValues) {
  const metal = Math.round(Math.max(0, Math.min(1, values?.metalness ?? 0)) * 255);
  const rough = values && !b.connected.has('roughness') ? Math.round(values.roughness * 255) : null;
  const ao = values && !b.connected.has('ao') ? 255 : null;
  const o = new Uint8ClampedArray(b.size * b.size * 4);
  for (let i = 0; i < o.length; i += 4) {
    o[i] = ao ?? b.maps.ao[i];
    o[i + 1] = rough ?? b.maps.roughness[i + 1];
    o[i + 2] = metal;
    o[i + 3] = 255;
  }
  return o;
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const toSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

/** Base colour as the preview shows it: the PBR Material's tint is multiplied in, in linear light. */
function baseColor(b: BakedTexture, values?: GeoPbrValues) {
  if (!values) return b.maps.albedo;
  const tint = [1, 3, 5].map((i) => parseInt(values.color.slice(i, i + 2), 16) / 255);
  const tex = b.connected.has('albedo');
  if (tex && tint.every((t) => t === 1)) return b.maps.albedo;
  const lut = tint.map((t) => Uint8ClampedArray.from({ length: 256 }, (_, v) => Math.round(toSrgb(toLinear(tex ? v / 255 : 1) * toLinear(t)) * 255)));
  const o = new Uint8ClampedArray(b.maps.albedo);
  for (let i = 0; i < o.length; i += 4) {
    for (let k = 0; k < 3; k++) o[i + k] = lut[k][o[i + k]];
    if (!tex) o[i + 3] = 255;
  }
  return o;
}

/** The files the Unreal plugin reads: always base colour, DirectX normal and ORM; height when wired. */
export async function unrealTextureFiles(src: TextureSource, opts: { size: number; pattern: string; height: boolean }) {
  const baked = await bakeTextureMaps(src, opts.size);
  const dir = godotSafe(src.name);
  const list: [key: string, map: string, rgba: Uint8ClampedArray][] = [
    ['basecolor', 'BC', baseColor(baked, src.values)],
    ['normal', 'N', normalAs(baked, 'directx')],
    ['orm', 'ORM', ormMap(baked, src.values)],
  ];
  if (opts.height && baked.connected.has('height')) list.push(['height', 'H', baked.maps.height]);
  const names: Record<string, string> = {};
  const files: { name: string; data: Uint8Array }[] = [];
  for (const [key, map, rgba] of list) {
    names[key] = textureFileName(opts.pattern, src.name, map) + '.png';
    files.push({ name: `${dir}/${names[key]}`, data: await png(baked, rgba) });
  }
  const meta = { version: 2, kind: 'texture', name: src.name, tileSize: src.tileSize, filter: src.filter, normalFormat: 'directx', maps: names };
  files.push({ name: `${dir}/${dir}.jforge.json`, data: new TextEncoder().encode(JSON.stringify(meta, null, 1)) });
  return { files, dir, names: Object.values(names), baked };
}

const ZIP_MAPS: [ch: TextureOutputChannel | 'orm', short: string][] = [
  ['albedo', 'BC'],
  ['normal', 'N'],
  ['orm', 'ORM'],
  ['roughness', 'R'],
  ['ao', 'AO'],
  ['height', 'H'],
];

/**
 * PNGs for a zip export. `studioName` keeps what the Studio's Export PBR does: only wired maps, and
 * jForge names that start with that name. Saved textures get all maps as albedo.png etc.
 */
export async function texturePackFiles(
  src: TextureSource,
  opts: { size: number; names: 'jforge' | 'pattern'; pattern: string; orm: boolean; normal: 'graph' | NormalConvention; height16?: boolean; studioName?: string }
) {
  const baked = await bakeTextureMaps(src, opts.size, opts.height16);
  const studio = opts.studioName !== undefined;
  const prefix = studio ? opts.studioName + '_' : '';
  const files: { name: string; data: Uint8Array }[] = [];
  const channels: string[] = [];
  for (const [ch, short] of ZIP_MAPS) {
    if (ch === 'orm' ? !opts.orm : (opts.orm && (ch === 'roughness' || ch === 'ao')) || (studio && !baked.connected.has(ch))) continue;
    const rgba = ch === 'orm' ? ormMap(baked, src.values) : ch === 'normal' ? normalAs(baked, opts.normal) : baked.maps[ch];
    const name = opts.names === 'pattern' ? textureFileName(opts.pattern, src.name, short) : prefix + ch;
    const data = ch === 'height' && baked.height16 ? await encodeHeightPNG(baked.size, baked.height16) : await png(baked, rgba);
    files.push({ name: name + '.png', data });
    channels.push(ch);
  }
  return { files, channels, baked };
}
