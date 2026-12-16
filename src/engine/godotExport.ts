/* Godot 4 export: scene + runtime files, a zip for manual use, and a bridge to the jForge editor plugin. */
import { makeZip } from './zip';
import assetGd from '../../godot/addons/jforge/jforge_asset.gd?raw';
import shaderSrc from '../../godot/addons/jforge/jforge_foliage.gdshader?raw';
import impostorShaderSrc from '../../godot/addons/jforge/jforge_impostor.gdshader?raw';
import pluginCfg from '../../godot/addons/jforge/plugin.cfg?raw';
import pluginGd from '../../godot/addons/jforge/plugin.gd?raw';
import receiverGd from '../../godot/addons/jforge/jforge_receiver.gd?raw';
import godotReadme from '../../godot/README.md?raw';

export type GodotFile = { name: string; data: Uint8Array };

export interface GodotAssetInput {
  /** Display name, also used for folder and scene names. */
  name: string;
  /** One GLB per LOD, LOD0 first. */
  lods: GodotFile[];
  /** Height of LOD0 in metres, used to scale the wind sway. */
  height: number;
  wind: boolean;
  tris?: number[];
  /** Octahedral impostor shown beyond `begin` metres (replaces the last LOD far away). */
  impostor?: { png: Uint8Array; frames: number; radius: number; cy: number; begin: number };
  /** Nearest (pixelated) texture filtering. */
  nearest?: boolean;
}

const SCRIPT_PATH = 'res://addons/jforge/jforge_asset.gd';
export const GODOT_DIR = 'jforge';

export const godotSafe = (n: string) =>
  String(n)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'Asset';

const num = (v: number) => String(Math.round(v * 1000) / 1000);

/** Builds the .tscn text for one asset. glbPaths are res:// paths in LOD order. */
export function makeTscn(
  name: string,
  glbPaths: string[],
  height: number,
  wind: boolean,
  imp?: { pngPath: string; frames: number; radius: number; cy: number; begin: number },
  nearest = false
): string {
  const lines: string[] = [];
  lines.push(`[gd_scene load_steps=${glbPaths.length + 2 + (imp ? 4 : 0)} format=3]`, '');
  lines.push(`[ext_resource type="Script" path="${SCRIPT_PATH}" id="1_script"]`);
  glbPaths.forEach((p, i) => lines.push(`[ext_resource type="PackedScene" path="${p}" id="${i + 2}_lod"]`));
  if (imp) {
    lines.push('[ext_resource type="Shader" path="res://addons/jforge/jforge_impostor.gdshader" id="imp_shader"]');
    lines.push(`[ext_resource type="Texture2D" path="${imp.pngPath}" id="imp_atlas"]`, '');
    lines.push('[sub_resource type="ShaderMaterial" id="ShaderMaterial_imp"]', 'shader = ExtResource("imp_shader")');
    lines.push('shader_parameter/atlas = ExtResource("imp_atlas")', `shader_parameter/frames = ${imp.frames}`);
    lines.push(`shader_parameter/size = ${num(imp.radius * 2)}`, `shader_parameter/center_y = ${num(imp.cy)}`, '');
    lines.push('[sub_resource type="QuadMesh" id="QuadMesh_imp"]', 'material = SubResource("ShaderMaterial_imp")', '');
  }
  lines.push('', `[node name="${name}" type="Node3D"]`, 'script = ExtResource("1_script")');
  lines.push(`wind_height = ${num(Math.max(0.1, height))}`);
  if (!wind) lines.push('wind_enabled = false');
  if (nearest) lines.push('pixel_filter = true');
  if (imp) lines.push(`cull_distance = ${num(imp.begin)}`);
  glbPaths.forEach((_, i) => {
    lines.push('', `[node name="LOD${i}" parent="." instance=ExtResource("${i + 2}_lod")]`);
  });
  if (imp) {
    lines.push('', '[node name="Impostor" type="MeshInstance3D" parent="."]', 'mesh = SubResource("QuadMesh_imp")');
    lines.push(`extra_cull_margin = ${num(imp.radius * 4)}`, `visibility_range_begin = ${num(imp.begin)}`, 'cast_shadow = 0');
  }
  return lines.join('\n') + '\n';
}

export interface ScatterLayerOut {
  name: string;
  /** res:// path of the asset scene */
  scene: string;
  /** Transforms: Three.js column-major 4x4 matrices, 16 numbers each */
  matrices: number[][];
}

/** A scene with the terrain and every painted/scattered instance as an instance of the asset scenes. */
export function makeScatterTscn(name: string, terrainPath: string, layers: ScatterLayerOut[]): string {
  const L: string[] = [];
  L.push(`[gd_scene load_steps=${layers.length + 2} format=3]`, '');
  L.push(`[ext_resource type="PackedScene" path="${terrainPath}" id="1_terrain"]`);
  layers.forEach((l, i) => L.push(`[ext_resource type="PackedScene" path="${l.scene}" id="${i + 2}_asset"]`));
  L.push('', `[node name="${name}" type="Node3D"]`, '', '[node name="Terrain" parent="." instance=ExtResource("1_terrain")]');
  layers.forEach((l, i) => {
    const grp = godotSafe(l.name) + '_' + (i + 1);
    L.push('', `[node name="${grp}" type="Node3D" parent="."]`);
    l.matrices.forEach((m, k) => {
      // Godot's Transform3D lists the basis row by row, then the origin
      const t = [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10], m[12], m[13], m[14]].map(num).join(', ');
      L.push('', `[node name="i${k}" parent="${grp}" instance=ExtResource("${i + 2}_asset")]`, `transform = Transform3D(${t})`);
    });
  });
  return L.join('\n') + '\n';
}

const enc = (s: string) => new TextEncoder().encode(s);

/** Runtime files shared by every exported asset (the plugin ships the same ones). */
export function godotRuntimeFiles(): GodotFile[] {
  return [
    { name: 'addons/jforge/jforge_asset.gd', data: enc(assetGd) },
    { name: 'addons/jforge/jforge_foliage.gdshader', data: enc(shaderSrc) },
    { name: 'addons/jforge/jforge_impostor.gdshader', data: enc(impostorShaderSrc) },
  ];
}

/** Files that go under res://jforge/<Asset>/ for one asset. */
export function godotAssetFiles(a: GodotAssetInput): GodotFile[] {
  const base = godotSafe(a.name);
  const dir = `${GODOT_DIR}/${base}`;
  const out: GodotFile[] = [];
  const paths: string[] = [];
  a.lods.forEach((f, i) => {
    const fn = a.lods.length > 1 ? `${base}_LOD${i}.glb` : `${base}.glb`;
    out.push({ name: `${dir}/${fn}`, data: f.data });
    paths.push(`res://${dir}/${fn}`);
  });
  let impArg;
  if (a.impostor) {
    const pn = `${base}_impostor.png`;
    out.push({ name: `${dir}/${pn}`, data: a.impostor.png });
    impArg = { pngPath: `res://${dir}/${pn}`, frames: a.impostor.frames, radius: a.impostor.radius, cy: a.impostor.cy, begin: a.impostor.begin };
  }
  out.push({ name: `${dir}/${base}.tscn`, data: enc(makeTscn(base, paths, a.height, a.wind, impArg, !!a.nearest)) });
  out.push({
    name: `${dir}/${base}.jforge.json`,
    data: enc(JSON.stringify({ name: a.name, lods: a.lods.length, tris: a.tris || [], height: a.height, wind: a.wind, exported: new Date().toISOString() }, null, 1)),
  });
  return out;
}

/** Full zip for manual use: extract into the Godot project root. */
export function godotZipFiles(assets: GodotAssetInput[], includeRuntime = true): GodotFile[] {
  const files = assets.flatMap(godotAssetFiles);
  return includeRuntime ? [...files, ...godotRuntimeFiles(), { name: 'jforge/README.txt', data: enc(godotReadme) }] : files;
}

/** The editor plugin as a zip (extract into the project root, then enable it in Project Settings → Plugins). */
export function godotPluginZip(): Blob {
  const f = (n: string, s: string) => ({ name: `addons/jforge/${n}`, data: enc(s) });
  return makeZip([
    f('plugin.cfg', pluginCfg),
    f('plugin.gd', pluginGd),
    f('jforge_receiver.gd', receiverGd),
    f('jforge_asset.gd', assetGd),
    f('jforge_foliage.gdshader', shaderSrc),
    f('jforge_impostor.gdshader', impostorShaderSrc),
    { name: 'addons/jforge/README.txt', data: enc(godotReadme) },
  ]);
}

/** A StandardMaterial3D .tres for a Texture Maker PBR pack (files are the PNGs in the zip). */
export function makeStandardMaterialTres(dirRes: string, nearest = false): string {
  const L: string[] = [];
  const ch = ['albedo', 'normal', 'roughness', 'ao', 'height'];
  L.push(`[gd_resource type="StandardMaterial3D" load_steps=${ch.length + 1} format=3]`, '');
  ch.forEach((c, i) => L.push(`[ext_resource type="Texture2D" path="${dirRes}/${c}.png" id="${i + 1}_${c}"]`));
  L.push('', '[resource]');
  L.push('albedo_texture = ExtResource("1_albedo")');
  L.push('normal_enabled = true', 'normal_texture = ExtResource("2_normal")');
  L.push('roughness_texture = ExtResource("3_roughness")', 'roughness_texture_channel = 0');
  L.push('ao_enabled = true', 'ao_texture = ExtResource("4_ao")', 'ao_texture_channel = 0');
  L.push('heightmap_enabled = true', 'heightmap_scale = 1.5', 'heightmap_texture = ExtResource("5_height")');
  // BaseMaterial3D.TEXTURE_FILTER_NEAREST_WITH_MIPMAPS
  if (nearest) L.push('texture_filter = 2');
  return L.join('\n') + '\n';
}

/* ------------------------------------------------------------ plugin bridge */
const LS_KEY = 'jforge.godot';
export interface GodotSettings {
  port: number;
  token: string;
  live: boolean;
}
export const loadGodotSettings = (): GodotSettings => {
  try {
    const s = JSON.parse(localStorage.getItem(LS_KEY) || '{}');
    return { port: Number(s.port) || 47653, token: String(s.token || ''), live: !!s.live };
  } catch {
    return { port: 47653, token: '', live: false };
  }
};
export const saveGodotSettings = (s: GodotSettings) => localStorage.setItem(LS_KEY, JSON.stringify(s));

export type GodotPing = { reachable: boolean; auth: boolean };
export async function pingGodot(s = loadGodotSettings()): Promise<GodotPing> {
  try {
    const r = await fetch(`http://127.0.0.1:${s.port}/ping`, { headers: { 'X-JForge-Token': s.token }, signal: AbortSignal.timeout(2500) });
    const j = await r.json();
    return { reachable: j?.name === 'jforge-godot', auth: !!j?.auth };
  } catch {
    return { reachable: false, auth: false };
  }
}

/** Sends the asset files (no runtime files, the plugin has them) to the plugin. Returns the scene path. */
export async function sendToGodot(assets: GodotAssetInput[], s = loadGodotSettings()): Promise<string> {
  const zip = makeZip(godotZipFiles(assets, false));
  const r = await fetch(`http://127.0.0.1:${s.port}/import`, {
    method: 'POST',
    headers: { 'X-JForge-Token': s.token, 'Content-Type': 'application/zip' },
    body: zip,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.error || `Godot answered ${r.status}`);
  return j.scene as string;
}
