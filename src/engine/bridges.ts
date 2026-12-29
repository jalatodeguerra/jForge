/**
 * Live links to Blender, Unity and Unreal: the same protocol as the Godot plugin.
 * Each editor runs a small HTTP server on 127.0.0.1 (see plugins/), answering
 *   GET  /ping   -> { ok, name: 'jforge-<engine>', version, auth }
 *   POST /import -> a zip of <Asset>/<Asset>[_LODn].glb and <Asset>/<Asset>.jforge.json
 *                   (Unreal version 2 also takes texture sets, see texturePack.ts)
 * with the pairing token in the X-JForge-Token header.
 */
import { makeZip } from './zip';
import { godotSafe } from './godotExport';
import blenderAddon from '../../plugins/blender/jforge_blender/__init__.py?raw';
import unityScript from '../../plugins/unity/Editor/JForgeReceiver.cs?raw';
import unrealScript from '../../plugins/unreal/jforge_unreal.py?raw';
import pluginsReadme from '../../plugins/README.md?raw';

export type BridgeId = 'blender' | 'unity' | 'unreal';

export interface BridgeInfo {
  id: BridgeId;
  label: string;
  port: number;
  /** One merged mesh per LOD (Unreal makes one asset per glTF mesh). */
  merged: boolean;
  install: string;
}

export const BRIDGES: Record<BridgeId, BridgeInfo> = {
  blender: {
    id: 'blender',
    label: 'Blender',
    port: 47654,
    merged: false,
    install: 'Blender 4.0+: Edit > Preferences > Add-ons > Install… (4.2+: Install from Disk), pick the zip, enable "jForge live link". The token is in the 3D View sidebar (N) > jForge.',
  },
  unity: {
    id: 'unity',
    label: 'Unity',
    port: 47655,
    merged: false,
    install: 'Unity 2021.3+: extract the zip into your project (Assets/jForge/Editor/JForgeReceiver.cs) and install glTFast (com.unity.cloud.gltfast). The token is in Window > jForge Link.',
  },
  unreal: {
    id: 'unreal',
    label: 'Unreal Engine',
    port: 47656,
    merged: true,
    install: 'Unreal 5.1+ with the Python Editor Script Plugin: Tools > Execute Python Script > jforge_unreal.py (or add it to Startup Scripts). The token is saved in Saved/jForge/token.txt (its path is printed in the Output Log).',
  },
};
export const BRIDGE_IDS = Object.keys(BRIDGES) as BridgeId[];

export interface BridgeSettings {
  port: number;
  token: string;
  live: boolean;
}

const key = (id: BridgeId) => 'jforge.bridge.' + id;

export function loadBridgeSettings(id: BridgeId): BridgeSettings {
  const port = BRIDGES[id].port;
  try {
    const s = JSON.parse(localStorage.getItem(key(id)) || '{}');
    return { port: Number(s.port) || port, token: String(s.token || ''), live: !!s.live };
  } catch {
    return { port, token: '', live: false };
  }
}
export const saveBridgeSettings = (id: BridgeId, s: BridgeSettings) => localStorage.setItem(key(id), JSON.stringify(s));
export const liveBridges = () => BRIDGE_IDS.filter((id) => typeof localStorage !== 'undefined' && loadBridgeSettings(id).live);

/** The first Unreal plugin that imports texture sets; older ones would accept the zip and do nothing. */
export const UNREAL_TEXTURE_VERSION = 2;
export const UNREAL_PLANT_VERSION = 3;

export type BridgePing = { reachable: boolean; auth: boolean; version: number };
export async function pingBridge(id: BridgeId, s = loadBridgeSettings(id)): Promise<BridgePing> {
  try {
    const r = await fetch(`http://127.0.0.1:${s.port}/ping`, { headers: { 'X-JForge-Token': s.token }, signal: AbortSignal.timeout(2500) });
    const j = await r.json();
    return { reachable: j?.name === 'jforge-' + id, auth: !!j?.auth, version: Number(j?.version) || 1 };
  } catch {
    return { reachable: false, auth: false, version: 0 };
  }
}

export interface BridgeAsset {
  unreal?: import('./unrealLink').UnrealSetup;
  name: string;
  /** One GLB per LOD, LOD0 first. */
  lods: { name: string; data: Uint8Array }[];
  height: number;
  tris: number[];
  /** LOD switch points as fractions of the viewport height (one fewer than lods). */
  screen: number[];
  mode: string;
}

/** The zip the plugins read. Asset folders are made unique when two assets share a name. */
export function bridgeZipFiles(assets: BridgeAsset[]) {
  const enc = new TextEncoder();
  const files: { name: string; data: Uint8Array }[] = [];
  const used = new Set<string>();
  for (const a of assets) {
    let dir = godotSafe(a.name);
    for (let k = 2; used.has(dir.toLowerCase()); k++) dir = godotSafe(a.name) + '_' + k;
    used.add(dir.toLowerCase());
    const names = a.lods.map((_, i) => dir + (a.lods.length > 1 ? '_LOD' + i : '') + '.glb');
    a.lods.forEach((f, i) => files.push({ name: `${dir}/${names[i]}`, data: f.data }));
    const meta = { version: a.unreal ? 3 : 1, unreal: a.unreal, name: a.name, mode: a.mode, files: names, height: a.height, tris: a.tris, screen: a.screen, units: 'metres', up: 'Y' };
    files.push({ name: `${dir}/${dir}.jforge.json`, data: enc.encode(JSON.stringify(meta, null, 1)) });
  }
  return files;
}

export function sendToBridge(id: BridgeId, assets: BridgeAsset[], s = loadBridgeSettings(id)): Promise<string[]> {
  return postToBridge(id, bridgeZipFiles(assets), s);
}

export async function postToBridge(id: BridgeId, files: { name: string; data: Uint8Array }[], s = loadBridgeSettings(id)): Promise<string[]> {
  const r = await fetch(`http://127.0.0.1:${s.port}/import`, {
    method: 'POST',
    headers: { 'X-JForge-Token': s.token, 'Content-Type': 'application/zip' },
    body: makeZip(files),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.error || `${BRIDGES[id].label} answered ${r.status}`);
  return j.assets || [];
}

/** The plugin for one editor, as a zip ready to install. */
export function bridgePluginZip(id: BridgeId): Blob {
  const enc = (s: string) => new TextEncoder().encode(s);
  const readme = { name: 'README.txt', data: enc(pluginsReadme) };
  if (id === 'blender') return makeZip([{ name: 'jforge_blender/__init__.py', data: enc(blenderAddon) }]);
  if (id === 'unity') return makeZip([{ name: 'Assets/jForge/Editor/JForgeReceiver.cs', data: enc(unityScript) }, readme]);
  return makeZip([{ name: 'jforge_unreal.py', data: enc(unrealScript) }, readme]);
}
