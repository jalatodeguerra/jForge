import {
  addPlantKit,
  applyBushPreset,
  applyClumps,
  applyGeoTemplate,
  applyGrassPreset,
  applyRockPreset,
  applyTextureToAsset,
  cutoutBushWarning,
  applyTreePreset,
  BIOMES,
  bleed,
  bridgeInputForCurrent,
  bridgeInputsForGroup,
  unrealInputs,
  unrealScatterInputs,
  buildLODBundleZip,
  buildSkinnedGLB,
  buildStudioTexturePackZip,
  buildTextureZip,
  BUSH_PRESETS,
  CLUMP_KEYS,
  CLUMP_PRESETS,
  createBiomeGroup,
  createBiomeSceneAsset,
  createTexture,
  sendTexturesToUnreal,
  setTextureExportProps,
  studioTextureSource,
  textureSource,
  tileSizeOf,
  ed,
  encodePNG,
  exportFiles,
  exportGodotMaterial,
  exportGroupGLB,
  exportTexturePack,
  flushPendingRebuild,
  getLastGeoEval,
  getSaveState,
  getStatsSnapshot,
  getTexLinks,
  godotInputForCurrent,
  godotInputsForGroup,
  GRASS_PRESETS,
  groupMode,
  isPs1Look,
  isSceneAsset,
  isTextureAsset,
  kitByName,
  kitList,
  kitNotice,
  lib,
  loadAsset,
  makeZip,
  MODES,
  newAsset,
  NODE_DEFS,
  notify,
  openGroup,
  P,
  P0,
  PRESETS,
  ready,
  rebuild,
  renderAssetPreview,
  ROCK_PRESETS,
  safeName,
  saveExplicit,
  saveTexture,
  SECTIONS,
  setGeoGraph,
  setPs1Look,
  setStyle,
  setType,
  spriteSheetForCurrent,
  STYLES,
  TEXTURE_TEMPLATES,
  type ForgeMode,
  type ForgeStyle,
  type TextureApplyTarget,
  type ViewMode,
} from '../engine/forgeEngine';
import { KIT_ROLES, roleOf, type KitRole, type PlantKit } from '../engine/plantKit';
import {
  buildGeoGroupFromSelection,
  createGeoNode,
  GEO_NODE_LIST,
  GEO_TEMPLATE_NAMES,
  GEO_TEMPLATES,
  loadGeoGroupLibrary,
  saveGeoGroupToLibrary,
  type GeoPinnedParam,
} from '../engine/geo';
import { godotZipFiles, loadGodotSettings, pingGodot, sendToGodot } from '../engine/godotExport';
import { BRIDGES, UNREAL_PLANT_VERSION, loadBridgeSettings, pingBridge, sendToBridge, type BridgeId } from '../engine/bridges';
import type { CollisionMode } from '../engine/colliders';
import { useForgeStore } from '../store/useForgeStore';
import { remapFrames } from '../engine/geo/frames';
import { isDesktop } from './saveFile';

declare global {
  interface Window {
    __jforgeAgent?: {
      version: number;
      ready: Promise<boolean>;
      call: (method: string, params?: any) => Promise<any>;
    };
  }
}

let initialized = false;
let serialQueue: Promise<unknown> = Promise.resolve();

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const next = serialQueue.then(fn, fn);
  serialQueue = next.catch(() => undefined);
  return next;
}

function bytesToBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += CHUNK) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + CHUNK)));
  }
  return btoa(parts.join(''));
}

function assetSummary() {
  const rec = ed.id ? lib.assets.get(ed.id) : undefined;
  return {
    id: ed.id,
    name: P.name,
    mode: P.mode,
    graphKind: P.mode === 'nodes' ? (P.geoGraph?.kind || 'asset') : null,
    style: P.style,
    ps1: isPs1Look(),
    seed: P.seed,
    draft: !!rec?.draft,
    saveState: getSaveState(),
    stats: getStatsSnapshot(),
    // Set when the asset asks for a kit it cannot be built from
    ...kitProblem(),
  };
}

function kitProblem() {
  const msg = kitNotice();
  return msg ? { kitNotice: msg } : {};
}

function ensureStudioScreen() {
  const st = useForgeStore.getState();
  if (st.screen === 'welcome' || st.screen === 'project') {
    st.setScreen('studio');
  }
}

function validateAndApplyPreset(preset: string) {
  if (P.mode === 'tree') {
    if (!(preset in PRESETS)) {
      throw new Error(`Unknown tree preset "${preset}". Valid presets: ${Object.keys(PRESETS).join(', ')}`);
    }
    applyTreePreset(preset);
  } else if (P.mode === 'bush') {
    if (!(preset in BUSH_PRESETS)) {
      throw new Error(`Unknown bush preset "${preset}". Valid presets: ${Object.keys(BUSH_PRESETS).join(', ')}`);
    }
    applyBushPreset(preset);
  } else if (P.mode === 'grass') {
    if (!(preset in GRASS_PRESETS)) {
      throw new Error(`Unknown grass preset "${preset}". Valid presets: ${Object.keys(GRASS_PRESETS).join(', ')}`);
    }
    applyGrassPreset(preset);
  } else if (P.mode === 'rock') {
    if (!(preset in ROCK_PRESETS)) {
      throw new Error(`Unknown rock preset "${preset}". Valid presets: ${Object.keys(ROCK_PRESETS).join(', ')}`);
    }
    applyRockPreset(preset);
  } else if (P.mode === 'nodes') {
    if (!(preset in GEO_TEMPLATES)) {
      throw new Error(`Unknown Geometry Nodes template "${preset}". Valid templates: ${GEO_TEMPLATE_NAMES.join(', ')}`);
    }
    applyGeoTemplate(preset);
  }
}

/** A kit param may be given as the kit's id or its name ('' or null for none). */
function kitId(val: unknown): string {
  if (!val) return '';
  const kit = findKit(String(val));
  return kit.id;
}

function findKit(ref: string): PlantKit {
  const kits = kitList();
  const kit = kits.find((k) => k.id === ref) || kitByName(ref);
  if (!kit) throw new Error(`Unknown kit "${ref}". Loaded kits: ${kits.map((k) => k.name).join(', ') || 'none'}`);
  return kit;
}

function kitSummary(kit: PlantKit) {
  return {
    id: kit.id,
    name: kit.name,
    pieces: kit.pieces.map((p) => ({ name: p.name, role: roleOf(kit, p), tris: p.tris })),
    ...(kit.warnings.length ? { warnings: kit.warnings } : {}),
  };
}

function base64ToBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

function applyParamPatch(patch: Record<string, any>): boolean {
  const clumpSet = new Set<string>(CLUMP_KEYS);
  let touchedClump = false;
  for (const [key, val] of Object.entries(patch)) {
    if (!Object.prototype.hasOwnProperty.call(P0, key)) {
      throw new Error(`Unknown ForgeParams key "${key}". Use jforge_catalog(section="params") to inspect valid keys.`);
    }
    (P as any)[key] = key === 'kit' ? kitId(val) : val;
    if (clumpSet.has(key)) touchedClump = true;
  }
  return touchedClump;
}

const MODE_IDS: ForgeMode[] = MODES.map(([id]) => id);
const STYLE_IDS: ForgeStyle[] = STYLES.map(([id]) => id);

function applyUpdates(params: any) {
  let touchedClump = false;
  if (params?.mode !== undefined) {
    if (!MODE_IDS.includes(params.mode)) {
      throw new Error(`Unknown mode "${params.mode}". Valid modes: ${MODE_IDS.join(', ')}`);
    }
    setType(params.mode as ForgeMode);
    touchedClump = true;
  }
  if (params?.preset !== undefined) {
    validateAndApplyPreset(String(params.preset));
    touchedClump = true;
  }
  if (params?.style !== undefined) {
    if (!STYLE_IDS.includes(params.style)) {
      throw new Error(`Unknown style "${params.style}". Valid styles: ${STYLE_IDS.join(', ')}`);
    }
    setStyle(params.style as ForgeStyle);
  }
  if (params?.ps1 !== undefined) {
    setPs1Look(Boolean(params.ps1));
  }
  if (params?.name !== undefined) {
    P.name = String(params.name);
  }
  if (params?.seed !== undefined) {
    const s = Number(params.seed);
    if (!Number.isFinite(s)) throw new Error(`Invalid seed: ${params.seed}`);
    P.seed = s;
  }
  if (params?.params && typeof params.params === 'object') {
    if (applyParamPatch(params.params)) touchedClump = true;
  }
  if (touchedClump) {
    applyClumps();
  }
  rebuild(true);
  notify();
  if (params?.save !== false) {
    saveExplicit();
  }
}

function compactGeoEval() {
  const ev = getLastGeoEval();
  const graph = P.geoGraph;
  const errMap = ev?.errors || {};
  const errEntries = Object.entries(errMap);
  return {
    ok: errEntries.length === 0,
    kind: graph?.kind || 'asset',
    errors: errMap,
    warnings: [] as string[],
    nodeCount: graph?.nodes?.length ?? 0,
    edgeCount: graph?.edges?.length ?? 0,
    nodes: (graph?.nodes || []).map((n) => ({
      id: n.id,
      nodeType: n.data.nodeType,
      label: n.data.label,
      params: n.data.params,
    })),
    inputs: graph?.exposedInputs || [],
    pinnedParams: graph?.pinnedParams || [],
    pbrChannels: Object.keys(ev?.pbrSources || {}),
  };
}

function extractParamsCatalog(mode?: ForgeMode) {
  const prevMode = P.mode;
  const out: any[] = [];
  try {
    if (mode && MODE_IDS.includes(mode)) P.mode = mode;
    for (const sec of SECTIONS) {
      let show = true;
      if (mode && sec.show) {
        try {
          show = !!sec.show();
        } catch {
          show = true;
        }
      }
      if (!show) continue;
      const title = typeof sec.title === 'function' ? sec.title() : sec.title;
      let controls = sec.controls || [];
      if (!controls.length && sec.build) {
        try {
          controls = sec.build();
        } catch {
          controls = [];
        }
      }
      for (const c of controls) {
        if (!c || c.t === 'a' || !c.key || c.key === 'kitNote' || c.key.startsWith('kitRole:')) continue;
        out.push({
          key: c.key,
          label: c.label,
          type: c.t,
          section: title,
          default: (P0 as any)[c.key],
          min: c.min,
          max: c.max,
          step: c.step,
          opts: c.opts ? Object.keys(c.opts) : undefined,
        });
      }
    }
  } finally {
    P.mode = prevMode;
  }
  return out;
}

async function pingAllEditors() {
  const [godot, blender, unity, unreal] = await Promise.all([
    pingGodot().catch(() => ({ reachable: false, auth: false, version: 0 })),
    pingBridge('blender').catch(() => ({ reachable: false, auth: false, version: 0 })),
    pingBridge('unity').catch(() => ({ reachable: false, auth: false, version: 0 })),
    pingBridge('unreal').catch(() => ({ reachable: false, auth: false, version: 0 })),
  ]);
  return { godot, blender, unity, unreal };
}

function graphNormalOption(value: unknown) {
  if (value === undefined) return undefined;
  if (value === 'auto' || value === 'opengl' || value === 'directx') return value;
  throw new Error('graphNormal must be auto, opengl or directx.');
}

async function dispatchAgentCall(method: string, params: any = {}): Promise<any> {
  await ready;

  switch (method) {
    case 'status': {
      const st = useForgeStore.getState();
      const editors = params?.checkEditors === false ? null : await pingAllEditors();
      return {
        screen: st.screen,
        projectId: lib.projectId,
        projectName: lib.projects.get(lib.projectId)?.name || '',
        asset: {
          id: ed.id,
          name: P.name,
          mode: P.mode,
          style: P.style,
          seed: P.seed,
        },
        ...(editors ? { editors } : {}),
      };
    }

    case 'catalog': {
      const section = params?.section || 'overview';
      if (section === 'overview') {
        return {
          modes: MODE_IDS,
          styles: STYLE_IDS,
          presets: {
            tree: Object.keys(PRESETS),
            bush: Object.keys(BUSH_PRESETS),
            grass: Object.keys(GRASS_PRESETS),
            rock: Object.keys(ROCK_PRESETS),
            clump: Object.keys(CLUMP_PRESETS),
          },
          biomes: BIOMES.map((b) => ({
            key: b.key,
            label: b.label,
            blurb: b.blurb,
            items: b.items.map((it) => `${it.mode}:${it.preset} (${it.name})`),
          })),
          geoTemplates: GEO_TEMPLATE_NAMES,
          nodeGroups: loadGeoGroupLibrary().map((g) => ({
            id: g.id,
            name: g.name,
            nodeCount: g.nodes.length,
          })),
          textureTemplates: Object.keys(TEXTURE_TEMPLATES),
        };
      }
      if (section === 'presets') {
        return {
          tree: Object.keys(PRESETS),
          bush: Object.keys(BUSH_PRESETS),
          grass: Object.keys(GRASS_PRESETS),
          rock: Object.keys(ROCK_PRESETS),
          clump: Object.keys(CLUMP_PRESETS),
          defaults: { ...P0, geoGraph: undefined },
        };
      }
      if (section === 'biomes') {
        return { biomes: BIOMES };
      }
      if (section === 'geo') {
        return {
          templates: GEO_TEMPLATE_NAMES,
          groups: loadGeoGroupLibrary().map((g) => ({
            id: g.id,
            name: g.name,
            projectId: g.projectId || null,
            nodeCount: g.nodes.length,
            inputs: g.inputs.map((i) => ({ id: i.id, label: i.label, type: i.type })),
            outputs: g.outputs.map((o) => ({ id: o.id, label: o.label, type: o.type })),
          })),
          nodes: GEO_NODE_LIST.map((n: any) => ({
            type: n.type,
            label: n.label,
            category: n.category,
            inputs: (n.inputs || []).map((p: any) => ({ id: p.id, label: p.label, type: p.type })),
            outputs: (n.outputs || []).map((p: any) => ({ id: p.id, label: p.label, type: p.type })),
            params: (n.params || []).map((p: any) => ({
              key: p.key,
              label: p.label,
              type: p.type,
              default: p.default,
              min: p.min,
              max: p.max,
              step: p.step,
              options: p.options,
            })),
          })),
        };
      }
      if (section === 'textures') {
        return {
          templates: Object.keys(TEXTURE_TEMPLATES),
          nodes: Object.values(NODE_DEFS).map((n: any) => ({
            type: n.type,
            label: n.label,
            category: n.category,
            inputs: n.inputs || [],
            outputs: n.outputs || [],
            params: (n.params || []).map((p: any) => ({
              key: p.key,
              label: p.label,
              type: p.type,
              default: p.default,
              min: p.min,
              max: p.max,
              step: p.step,
              options: p.options,
            })),
          })),
        };
      }
      if (section === 'params') {
        return {
          mode: params?.mode || null,
          params: extractParamsCatalog(params?.mode),
        };
      }
      throw new Error(`Unknown catalog section "${section}".`);
    }

    case 'get_state': {
      flushPendingRebuild();
      const includeParams = params?.includeParams !== false;
      const includeGeoGraph = params?.includeGeoGraph === true;
      const st = useForgeStore.getState();
      const rec = ed.id ? lib.assets.get(ed.id) : undefined;
      const out: any = {
        screen: st.screen,
        projectId: lib.projectId,
        projectName: lib.projects.get(lib.projectId)?.name || '',
        asset: {
          id: ed.id,
          name: P.name,
          mode: P.mode,
          graphKind: P.mode === 'nodes' ? (P.geoGraph?.kind || 'asset') : null,
          style: P.style,
          ps1: isPs1Look(),
          seed: P.seed,
          draft: !!rec?.draft,
          saveState: getSaveState(),
        },
        stats: getStatsSnapshot(),
        geoInputs: P.geoInputs || {},
        pinnedParams: P.mode === 'nodes' ? (P.geoGraph?.pinnedParams || []) : [],
        pbrChannels: P.mode === 'nodes' ? Object.keys(getLastGeoEval()?.pbrSources || {}) : [],
        texLinks: getTexLinks(),
        group: groupMode
          ? {
              id: groupMode.group.id,
              name: groupMode.group.name,
              arrange: groupMode.group.arrange,
              season: groupMode.group.season ?? 0,
              members: groupMode.group.members.map((m) => m.assetId),
            }
          : null,
      };
      if (includeParams) {
        const clone: any = { ...P };
        if (!includeGeoGraph) delete clone.geoGraph;
        out.params = clone;
      }
      if (includeGeoGraph) {
        out.geoGraph = P.geoGraph || null;
      }
      Object.assign(out, kitProblem());
      return out;
    }

    case 'list_library': {
      const filterPid = params?.projectId;
      const projects = [...lib.projects.values()].map((p) => ({
        id: p.id,
        name: p.name,
        created: p.created,
      }));
      const assets = [...lib.assets.values()]
        .filter((a) => !filterPid || a.projectId === filterPid)
        .map((a) => ({
          id: a.id,
          projectId: a.projectId,
          name: a.name,
          mode: a.mode,
          kind:
            a.mode === 'nodes'
              ? isSceneAsset(a)
                ? 'scene'
                : isTextureAsset(a)
                  ? 'texture'
                  : 'asset'
              : null,
          style: a.style,
          seed: a.params?.seed,
          draft: !!a.draft,
          updated: a.updated,
        }));
      const groups = [...lib.groups.values()]
        .filter((g) => !filterPid || g.projectId === filterPid)
        .map((g) => ({
          id: g.id,
          projectId: g.projectId,
          name: g.name,
          memberIds: g.members.map((m) => m.assetId),
          season: g.season ?? 0,
        }));
      const textures = [...lib.textures.values()]
        .filter((t) => !filterPid || t.projectId === filterPid)
        .map((t) => ({
          id: t.id,
          projectId: t.projectId,
          name: t.name,
          updated: t.updated,
          tileSize: tileSizeOf(t.tileSize),
          nodeCount: t.nodes?.length ?? 0,
        }));
      const nodeGroups = loadGeoGroupLibrary(filterPid).map((g) => ({
        id: g.id,
        name: g.name,
        projectId: g.projectId || null,
        nodeCount: g.nodes.length,
        inputs: g.inputs.length,
        outputs: g.outputs.length,
      }));
      return {
        currentProjectId: lib.projectId,
        projects,
        assets,
        groups,
        textures,
        nodeGroups,
      };
    }

    case 'load_kit': {
      if (!params?.base64) throw new Error('load_kit requires the GLB bytes (base64).');
      const roles = (params.roles || undefined) as Record<string, KitRole> | undefined;
      const valid = Object.values(KIT_ROLES);
      for (const role of Object.values(roles || {})) {
        if (!valid.includes(role)) throw new Error(`Unknown kit role "${role}". Valid roles: ${valid.join(', ')}`);
      }
      const kit = await addPlantKit(base64ToBuffer(String(params.base64)), String(params.name || 'Kit'), roles);
      await lib.pending;
      return kitSummary(kit);
    }

    case 'list_kits': {
      return { kits: kitList().map(kitSummary) };
    }

    case 'create_asset': {
      newAsset();
      ensureStudioScreen();
      applyUpdates(params);
      await lib.pending;
      return assetSummary();
    }

    case 'load_asset': {
      let rec;
      if (params?.id) {
        rec = lib.assets.get(String(params.id));
        if (!rec) throw new Error(`Asset id not found: ${params.id}`);
      } else if (params?.name) {
        const target = String(params.name).toLowerCase();
        const matches = [...lib.assets.values()].filter((a) => a.name.toLowerCase() === target);
        rec = matches.find((a) => a.projectId === lib.projectId) || matches[0];
        if (!rec) throw new Error(`Asset named "${params.name}" not found.`);
      } else {
        throw new Error('load_asset requires either id or name.');
      }
      await loadAsset(rec.id);
      ensureStudioScreen();
      rebuild(true);
      notify();
      await lib.pending;
      return assetSummary();
    }

    case 'set_params': {
      ensureStudioScreen();
      applyUpdates(params);
      await lib.pending;
      return assetSummary();
    }

    case 'set_geo_graph': {
      ensureStudioScreen();
      if (P.mode !== 'nodes') setType('nodes');
      if (params?.template !== undefined) {
        const tpl = String(params.template);
        if (!(tpl in GEO_TEMPLATES)) {
          throw new Error(`Unknown Geometry Nodes template "${tpl}". Valid templates: ${GEO_TEMPLATE_NAMES.join(', ')}`);
        }
        applyGeoTemplate(tpl);
      }
      if (params?.graph !== undefined) {
        setGeoGraph(params.graph, { rebuild: false });
      }
      const hasPatch =
        params?.kind !== undefined ||
        Array.isArray(params?.removeNodeIds) ||
        Array.isArray(params?.addNodes) ||
        Array.isArray(params?.addEdges) ||
        (params?.nodeParams && typeof params.nodeParams === 'object') ||
        Array.isArray(params?.pinParams) ||
        (params?.groupSelection && typeof params.groupSelection === 'object');
      if (hasPatch && P.geoGraph) {
        const graph = JSON.parse(JSON.stringify(P.geoGraph));
        if (params?.kind === 'asset' || params?.kind === 'scene' || params?.kind === 'texture') {
          graph.kind = params.kind;
        }
        if (Array.isArray(params?.removeNodeIds) && params.removeNodeIds.length > 0) {
          const drop = new Set(
            params.removeNodeIds
              .map(String)
              .filter((id: string) => {
                const n = graph.nodes.find((x: any) => x.id === id);
                return n && n.data.nodeType !== 'group_output';
              })
          );
          graph.nodes = graph.nodes.filter((n: any) => !drop.has(n.id));
          graph.edges = graph.edges.filter((e: any) => !drop.has(e.source) && !drop.has(e.target));
          if (Array.isArray(graph.pinnedParams)) {
            graph.pinnedParams = graph.pinnedParams.filter((p: GeoPinnedParam) => !drop.has(p.nodeId));
          }
        }
        if (Array.isArray(params?.addNodes)) {
          for (const spec of params.addNodes) {
            if (!spec || !spec.nodeType) continue;
            const pos =
              spec.position && typeof spec.position.x === 'number' && typeof spec.position.y === 'number'
                ? spec.position
                : { x: 160, y: 120 };
            let resolvedGroup;
            if (spec.groupId || spec.nodeType === 'geo_group') {
              const gid = spec.groupId ? String(spec.groupId) : '';
              resolvedGroup = gid ? loadGeoGroupLibrary().find((g) => g.id === gid) : undefined;
              if (gid && !resolvedGroup) throw new Error(`Node group id not found: ${gid}`);
            }
            const created = createGeoNode(String(spec.nodeType), pos, {
              ...(spec.id ? { id: String(spec.id) } : {}),
              ...(spec.label ? { label: String(spec.label) } : {}),
              ...(spec.params && typeof spec.params === 'object' ? { params: spec.params } : {}),
              ...(resolvedGroup ? { group: resolvedGroup, label: spec.label || resolvedGroup.name } : {}),
            });
            graph.nodes.push(created);
          }
        }
        if (Array.isArray(params?.addEdges)) {
          for (let i = 0; i < params.addEdges.length; i++) {
            const e = params.addEdges[i];
            if (!e || !e.source || !e.target) continue;
            graph.edges.push({
              id: `ae_${Date.now().toString(36)}_${i}`,
              source: String(e.source),
              sourceHandle: e.sourceHandle ?? null,
              target: String(e.target),
              targetHandle: e.targetHandle ?? null,
            });
          }
        }
        if (params?.nodeParams && typeof params.nodeParams === 'object') {
          for (const [targetKey, patch] of Object.entries(params.nodeParams)) {
            if (!patch || typeof patch !== 'object') continue;
            const node =
              graph.nodes.find((n: any) => n.id === targetKey) ||
              graph.nodes.find((n: any) => n.data.nodeType === targetKey);
            if (!node) {
              throw new Error(`Node not found for nodeParams key "${targetKey}".`);
            }
            node.data.params = { ...(node.data.params || {}), ...(patch as Record<string, any>) };
          }
        }
        if (Array.isArray(params?.pinParams)) {
          const existing: GeoPinnedParam[] = Array.isArray(graph.pinnedParams) ? [...graph.pinnedParams] : [];
          for (const pin of params.pinParams) {
            if (!pin || !pin.nodeId || !pin.paramKey) continue;
            const id = `${pin.nodeId}:${pin.paramKey}`;
            const idx = existing.findIndex((p) => p.id === id);
            const entry: GeoPinnedParam = {
              id,
              nodeId: String(pin.nodeId),
              paramKey: String(pin.paramKey),
              section: pin.section ? String(pin.section) : 'Parameters',
              ...(pin.label ? { label: String(pin.label) } : {}),
            };
            if (idx >= 0) existing[idx] = entry;
            else existing.push(entry);
          }
          graph.pinnedParams = existing;
        }
        if (params?.groupSelection && typeof params.groupSelection === 'object') {
          const gs = params.groupSelection;
          const ids = Array.isArray(gs.nodeIds) ? gs.nodeIds.map(String) : [];
          const res = buildGeoGroupFromSelection(
            String(gs.name || 'Node Group'),
            graph.nodes,
            graph.edges,
            new Set(ids),
            lib.projectId || 'default'
          );
          if (!res) {
            throw new Error('groupSelection did not match any groupable nodes.');
          }
          graph.nodes = res.nextNodes;
          graph.edges = res.nextEdges;
          if (graph.frames) graph.frames = remapFrames(graph.frames, new Set(ids), [res.groupNode.id]);
          if (gs.saveToLibrary !== false && res.groupNode.data.group) {
            saveGeoGroupToLibrary(res.groupNode.data.group);
          }
        }
        setGeoGraph(graph, { rebuild: false });
      }
      if (params?.inputs && typeof params.inputs === 'object') {
        P.geoInputs = { ...(P.geoInputs || {}), ...params.inputs };
      }
      if (params?.name !== undefined) {
        P.name = String(params.name);
      }
      rebuild(true);
      notify();
      if (params?.save !== false) saveExplicit();
      await lib.pending;
      return {
        ...assetSummary(),
        geoEval: compactGeoEval(),
      };
    }

    case 'create_texture': {
      const template = params?.template ? String(params.template) : 'Oak Bark';
      if (!(template in TEXTURE_TEMPLATES)) {
        throw new Error(`Unknown texture template "${template}". Valid templates: ${Object.keys(TEXTURE_TEMPLATES).join(', ')}`);
      }
      const rec = createTexture(template, params?.name);
      if (params?.tileSize !== undefined) rec.tileSize = tileSizeOf(params.tileSize);
      if (Array.isArray(params?.nodes)) rec.nodes = params.nodes;
      if (Array.isArray(params?.edges)) rec.edges = params.edges;
      saveTexture(rec);
      let appliedTo: string | null = null;
      if (params?.applyTo) {
        const ok = await applyTextureToAsset(rec.id, params.applyTo as TextureApplyTarget);
        appliedTo = ok ? params.applyTo : null;
      }
      await lib.pending;
      return {
        id: rec.id,
        name: rec.name,
        nodeCount: rec.nodes?.length ?? 0,
        edgeCount: rec.edges?.length ?? 0,
        appliedTo,
        ...(appliedTo === 'leaf' && cutoutBushWarning() ? { warning: cutoutBushWarning() + ' Set style to cards for a grounded dome.' } : {}),
      };
    }

    case 'create_biome': {
      const key = String(params?.key || '');
      if (!BIOMES.some((b) => b.key === key)) {
        throw new Error(`Unknown biome key "${key}". Valid keys: ${BIOMES.map((b) => b.key).join(', ')}`);
      }
      if (params?.asSceneGraph === true) {
        ensureStudioScreen();
        const assetId = await createBiomeSceneAsset(key);
        if (!assetId) throw new Error(`Failed to create biome scene "${key}".`);
        await lib.pending;
        return {
          assetId,
          kind: 'scene',
          ...assetSummary(),
          geoEval: compactGeoEval(),
        };
      }
      const gid = await createBiomeGroup(key);
      if (!gid) throw new Error(`Failed to create biome "${key}".`);
      if (params?.open === true) {
        ensureStudioScreen();
        await openGroup(gid);
      }
      await lib.pending;
      const grp = lib.groups.get(gid);
      return {
        groupId: gid,
        name: grp?.name || key,
        members: grp?.members.map((m) => ({
          id: m.assetId,
          name: lib.assets.get(m.assetId)?.name || '',
        })) || [],
      };
    }

    case 'render_preview': {
      const prev = renderAssetPreview({
        angle: params?.angle,
        viewMode: params?.viewMode as ViewMode | undefined,
        lod: params?.lod,
        size: params?.size,
        background: params?.background,
      });
      const prefix = 'data:image/png;base64,';
      const base64 = prev.dataUrl.startsWith(prefix) ? prev.dataUrl.slice(prefix.length) : prev.dataUrl;
      return {
        mimeType: 'image/png',
        width: prev.width,
        height: prev.height,
        base64,
        stats: prev.stats,
        bounds: prev.bounds,
      };
    }

    case 'export_asset': {
      const format = String(params?.format || '');
      const wholeGroup = params?.wholeGroup === true;
      const collision = params?.collision as CollisionMode | undefined;
      const base = safeName(wholeGroup && groupMode ? groupMode.group.name : P.name);

      if (format === 'glb') {
        // The GLB contract is one binary scene. Only lod_bundle creates a LOD archive.
        const file = wholeGroup && groupMode
          ? await exportGroupGLB()
          : (await exportFiles(null, '', undefined, false, false, null, 1))[0];
        return {
          filename: file.name,
          mimeType: 'model/gltf-binary',
          byteLength: file.data.byteLength,
          base64: bytesToBase64(file.data),
          files: [file.name],
        };
      }

      if (format === 'lod_bundle') {
        const bundle = await buildLODBundleZip();
        return {
          filename: bundle.name,
          mimeType: 'application/zip',
          byteLength: bundle.data.byteLength,
          base64: bytesToBase64(bundle.data),
          meta: { tris: bundle.tris },
        };
      }

      if (format === 'godot_zip') {
        const inputs = wholeGroup && groupMode ? await godotInputsForGroup(collision) : [await godotInputForCurrent(collision)];
        if (!inputs.length) throw new Error('No assets to export for Godot.');
        const files = godotZipFiles(inputs);
        const zip = makeZip(files);
        const bytes = new Uint8Array(await zip.arrayBuffer());
        return {
          filename: `${base}_godot.zip`,
          mimeType: 'application/zip',
          byteLength: bytes.byteLength,
          base64: bytesToBase64(bytes),
          files: files.map((f) => f.name),
        };
      }

      if (format === 'skinned_glb') {
        const out = await buildSkinnedGLB();
        return {
          filename: out.name,
          mimeType: 'model/gltf-binary',
          byteLength: out.data.byteLength,
          base64: bytesToBase64(out.data),
          meta: { bones: out.bones },
        };
      }

      if (format === 'sprites') {
        const sh = spriteSheetForCurrent();
        const W = sh.canvas.width;
        const H = sh.canvas.height;
        const img = sh.canvas.getContext('2d')!.getImageData(0, 0, W, H);
        if (!P.spPixel) bleed(img.data, W, H, 4);
        const png = (await encodePNG(W, H, new Uint8Array(img.data.buffer))) as Uint8Array;
        const spriteBase = `${safeName(P.name)}_sprites`;
        if (sh.meta.views === 1 && sh.meta.frames === 1) {
          return {
            filename: `${safeName(P.name)}.png`,
            mimeType: 'image/png',
            byteLength: png.byteLength,
            base64: bytesToBase64(png),
            meta: sh.meta,
          };
        }
        const { frameList, frameTags, ...rest } = sh.meta;
        const json = {
          frames: frameList,
          meta: { app: 'jForge', image: `${spriteBase}.png`, size: { w: W, h: H }, format: 'RGBA8888', frameTags },
          ...rest,
        };
        const zip = makeZip([
          { name: `${spriteBase}.png`, data: png },
          { name: `${spriteBase}.json`, data: new TextEncoder().encode(JSON.stringify(json, null, 2)) },
        ]);
        const bytes = new Uint8Array(await zip.arrayBuffer());
        return {
          filename: `${spriteBase}.zip`,
          mimeType: 'application/zip',
          byteLength: bytes.byteLength,
          base64: bytesToBase64(bytes),
          files: [`${spriteBase}.png`, `${spriteBase}.json`],
          meta: rest,
        };
      }

      if (format === 'texture_pack' || format === 'godot_material') {
        const size = Math.max(16, Math.min(4096, Math.round(Number(params?.textureSize) || 1024)));
        // A file name pattern, ORM packing or a normal convention goes through the texture set export
        const packing = params?.height16 === true || params?.namePattern !== undefined || params?.orm === true ||
          params?.normalFormat !== undefined || params?.graphNormal !== undefined;
        if (format === 'texture_pack' && packing) {
          const open = !params?.textureId && studioTextureSource();
          const id = params?.textureId
            ? String(params.textureId)
            : open
              ? null
              : ([...lib.textures.values()].sort((a, b) => (b.updated || 0) - (a.updated || 0))[0]?.id ?? null);
          const normal = params.normalFormat ?? 'graph';
          if (!['graph', 'opengl', 'directx'].includes(normal)) throw new Error('normalFormat must be graph, opengl or directx.');
          const pack = await buildTextureZip(id, {
            size,
            orm: params.orm === true,
            height16: params.height16 === true,
            normal,
            graphNormal: graphNormalOption(params.graphNormal),
            names: params.namePattern !== undefined ? 'pattern' : 'jforge',
            ...(params.namePattern !== undefined ? { pattern: String(params.namePattern) } : {}),
          });
          return {
            filename: pack.filename,
            mimeType: 'application/zip',
            byteLength: pack.bytes.byteLength,
            base64: bytesToBase64(pack.bytes),
            files: pack.files,
            meta: { ...(id ? { textureId: id } : { assetId: ed.id, assetName: P.name }), channels: pack.channels, size: pack.size, normal: pack.normal },
          };
        }
        if (format === 'texture_pack' && !params?.textureId && P.mode === 'nodes' && P.geoGraph) {
          const pack = await buildStudioTexturePackZip(size);
          if (pack) {
            return {
              filename: pack.filename,
              mimeType: 'application/zip',
              byteLength: pack.bytes.byteLength,
              base64: bytesToBase64(pack.bytes),
              meta: { assetId: ed.id, assetName: P.name, channels: pack.channels, size: pack.size },
            };
          }
        }
        let rec = params?.textureId ? lib.textures.get(String(params.textureId)) : undefined;
        if (!rec && !params?.textureId) {
          rec = [...lib.textures.values()].sort((a, b) => (b.updated || 0) - (a.updated || 0))[0];
        }
        if (!rec) {
          throw new Error(params?.textureId ? `Texture id not found: ${params.textureId}` : 'No textures in the library.');
        }
        const blob = format === 'texture_pack' ? await exportTexturePack(rec, size) : await exportGodotMaterial(rec, size);
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const suffix = format === 'texture_pack' ? 'textures' : 'godot_material';
        return {
          filename: `${safeName(rec.name)}_${suffix}.zip`,
          mimeType: 'application/zip',
          byteLength: bytes.byteLength,
          base64: bytesToBase64(bytes),
          meta: { textureId: rec.id, textureName: rec.name, size },
        };
      }

      throw new Error(`Unknown export format "${format}".`);
    }

    case 'send_to_editor': {
      const target = String(params?.target || '');
      const wholeGroup = params?.wholeGroup === true;
      if (target === 'godot') {
        const baseCfg = loadGodotSettings();
        const cfg = {
          ...baseCfg,
          ...(params?.port ? { port: Number(params.port) } : {}),
          ...(params?.token !== undefined ? { token: String(params.token) } : {}),
        };
        const ping = await pingGodot(cfg);
        if (!ping.reachable) {
          throw new Error(`Godot plugin is not reachable on 127.0.0.1:${cfg.port}. Open Godot with the jForge plugin enabled.`);
        }
        if (!ping.auth) {
          throw new Error('Godot plugin found, but the pairing token is missing or wrong.');
        }
        const inputs = wholeGroup && groupMode ? await godotInputsForGroup() : [await godotInputForCurrent()];
        const scene = await sendToGodot(inputs, cfg);
        return { target, imported: scene ? [scene] : inputs.map((i) => i.name) };
      }

      // Texture sets: asked for with textureId, textureSize or textures; otherwise meshes as before
      const wantsTextures = !!params?.textureId || params?.textureSize !== undefined || params?.textures === true;
      if (wantsTextures) {
        if (target !== 'unreal') throw new Error('Sending textures works with target "unreal" only. For other editors use jforge_export.');
        const textureId = params.textureId ? String(params.textureId) : null;
        const graphNormal = graphNormalOption(params.graphNormal);
        textureSource(textureId); // fail early when there is nothing to send
        if (params.tileSize !== undefined || graphNormal !== undefined) {
          setTextureExportProps(textureId, {
            ...(params.tileSize !== undefined ? { tileSize: Number(params.tileSize) } : {}),
            ...(graphNormal !== undefined ? { normalConvention: graphNormal === 'auto' ? null : graphNormal } : {}),
          });
          await lib.pending;
        }
        const baseCfg = loadBridgeSettings('unreal');
        const res = await sendTexturesToUnreal(textureId, {
          ...(params.textureSize !== undefined ? { size: Number(params.textureSize) } : {}),
          ...(params.namePattern !== undefined ? { pattern: String(params.namePattern) } : {}),
          ...(params.height !== undefined ? { height: params.height !== false } : {}),
          bridge: {
            ...baseCfg,
            ...(params.port ? { port: Number(params.port) } : {}),
            ...(params.token !== undefined ? { token: String(params.token) } : {}),
          },
        });
        const { imported, ...textures } = res;
        return { target, imported, textures };
      }

      if (target === 'blender' || target === 'unity' || target === 'unreal') {
        const id = target as BridgeId;
        const baseCfg = loadBridgeSettings(id);
        const cfg = {
          ...baseCfg,
          ...(params?.port ? { port: Number(params.port) } : {}),
          ...(params?.token !== undefined ? { token: String(params.token) } : {}),
        };
        const ping = await pingBridge(id, cfg);
        if (!ping.reachable) {
          throw new Error(`${BRIDGES[id].label} link is not reachable on 127.0.0.1:${cfg.port}. Open ${BRIDGES[id].label} with the jForge link running.`);
        }
        if (!ping.auth) {
          throw new Error(`${BRIDGES[id].label} link found, but the pairing token is missing or wrong.`);
        }
        const merged = BRIDGES[id].merged;
        if (id === 'unreal' && ping.version < UNREAL_PLANT_VERSION) throw new Error('Update the plugin to Unreal link v3 before sending meshes.');
        const inputs = id === 'unreal'
          ? params?.scatter ? await unrealScatterInputs(params.unreal) : await unrealInputs(wholeGroup && !!groupMode,null,params?.unreal)
          : wholeGroup && groupMode ? await bridgeInputsForGroup(merged) : [await bridgeInputForCurrent(merged)];
        const imported = await sendToBridge(id, inputs, cfg);
        return { target, imported };
      }

      throw new Error(`Unknown editor target "${target}". Valid targets: godot, blender, unity, unreal.`);
    }

    default:
      throw new Error(`Unknown agent RPC method "${method}".`);
  }
}

export function initAgentApi() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  window.__jforgeAgent = {
    version: 1,
    ready: ready.then(() => true),
    call: (method: string, params?: any) => enqueue(() => dispatchAgentCall(method, params)),
  };

  if (isDesktop()) {
    void (async () => {
      try {
        const [{ listen }, { invoke }] = await Promise.all([
          import('@tauri-apps/api/event'),
          import('@tauri-apps/api/core'),
        ]);
        await listen<{ id: number; method: string; params: any }>('jforge:agent-request', async ({ payload }) => {
          try {
            const result = await enqueue(() => dispatchAgentCall(payload.method, payload.params));
            await invoke('agent_api_reply', { id: payload.id, ok: true, result, error: null });
          } catch (err: any) {
            await invoke('agent_api_reply', {
              id: payload.id,
              ok: false,
              result: null,
              error: String(err?.message || err),
            });
          }
        });
        await ready;
        await invoke('agent_api_ready');
      } catch (err) {
        console.error('[jForge] failed to initialize desktop agent bridge', err);
      }
    })();
  }
}
