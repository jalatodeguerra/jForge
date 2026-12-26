import { create } from 'zustand';
import {
  applyGeoTemplate,
  closeGroup,
  convertGroupToSceneAsset,
  createBiomeSceneAsset,
  createTexture,
  createTextureFromImage,
  ed,
  enterScatter,
  exitScatter,
  flushSave,
  lib,
  groupMode,
  loadAsset,
  newAsset,
  newKitAsset,
  type KitMakeId,
  openGroup,
  P,
  scatterMode,
  selectProject,
  setType,
  subscribeEngine,
} from '../engine/forgeEngine';
import { clearGeoEvalCache } from '../engine/geo/evaluator';

/** Studio entry points from the project grid start clean: a scatter scene or group left open on
 *  another screen (e.g. after jumping to the Texture Maker) must not swallow the asset being opened. */
export function leaveStudioModes() {
  if (scatterMode) exitScatter();
  if (groupMode) closeGroup(true);
}
import type { ScreenName } from '../engine/types';

export type { ScreenName };
export type Screen = ScreenName;

export type StudioViewLayout = 'viewport' | 'split' | 'graph';

export interface ActiveNodeEditor {
  nodeId: string;
  kind: 'sketch' | 'leaf' | 'mask';
}

export interface ForgeStoreState {
  screen: ScreenName;
  version: number;
  activeTextureId: string | null;
  studioViewLayout: StudioViewLayout;
  selectedGeoNodeId: string | null;
  activeNodeEditor: ActiveNodeEditor | null;
  /** Assets stepped through by opening a library asset from inside another graph (breadcrumb). */
  navStack: string[];
  openChildAsset: (assetId: string) => Promise<boolean>;
  navigateBack: (index: number) => Promise<boolean>;
  setScreen: (s: ScreenName) => void;
  setStudioViewLayout: (layout: StudioViewLayout) => void;
  setSelectedGeoNodeId: (nodeId: string | null) => void;
  setActiveNodeEditor: (editor: ActiveNodeEditor | null) => void;
  openProjectView: (projectId: string) => void;
  openAssetInStudio: (assetId: string) => Promise<boolean>;
  openNewAssetInStudio: (templateKey?: string) => void;
  /** A new node asset built with a library kit (the Make buttons of the Kits section). */
  openKitAssetInStudio: (kitId: string, make: KitMakeId) => void;
  openNewSceneInStudio: (templateKey?: string, layout?: StudioViewLayout) => void;
  openNewTextureInStudio: (templateKey?: string, layout?: StudioViewLayout) => void;
  openBiomeSceneInStudio: (biomeKey: string) => Promise<boolean>;
  openGroupAsSceneGraph: (groupId: string, scatter?: boolean) => Promise<boolean>;
  openGroupInStudio: (groupId: string, scatter?: boolean) => Promise<boolean>;
  openTextureMaker: (id: string) => void;
  /** Name of the asset to return to when a material was opened from its graph. */
  textureReturn: { assetId: string; name: string } | null;
  openChildTexture: (textureId: string) => void;
  openNewTextureInMaker: (templateKey?: string) => string;
  openNewTextureFromImage: (name: string, dataUrl: string) => string;
  openGeoNodes: (assetId?: string) => Promise<void>;
  openNewGeoNodes: (templateKey?: string) => void;
}

/** The asset the breadcrumb leads to; `navStack` is only valid while it is the open one. */
let navHead: string | null = null;

const TEMPLATE_DEFAULT_NAME: Record<string, string> = {
  'Modular Tree': 'Tree',
  'Textured Tree': 'Tree',
  'Custom Leaf Tree': 'Tree',
  'Modular Rock': 'Rock',
  'Modular Bush': 'Bush',
  'Modular Grass': 'Grass',
  'Oak Bark Material': 'Oak Bark Material',
  'Mossy Stone Material': 'Mossy Stone Material',
  'Forest Floor Material': 'Forest Floor Material',
};

export const useForgeStore = create<ForgeStoreState>((set, get) => ({
  screen: 'welcome',
  version: 0,
  activeTextureId: null,
  studioViewLayout: 'viewport',
  selectedGeoNodeId: null,
  activeNodeEditor: null,
  navStack: [],
  setScreen: (s) => set({ screen: s, textureReturn: null }),
  setStudioViewLayout: (layout) => set({ studioViewLayout: layout }),
  setSelectedGeoNodeId: (nodeId) => set({ selectedGeoNodeId: nodeId }),
  setActiveNodeEditor: (editor) => set({ activeNodeEditor: editor }),
  openProjectView: (projectId) => {
    selectProject(projectId);
    set({ screen: 'project' });
  },
  openAssetInStudio: async (assetId) => {
    leaveStudioModes();
    set({ screen: 'studio', studioViewLayout: 'viewport', selectedGeoNodeId: null, navStack: [] });
    const ok = await loadAsset(assetId);
    // Node assets open on their graph; classic assets keep the viewport-first layout.
    if (P.mode === 'nodes') set({ studioViewLayout: 'split' });
    return ok;
  },
  openChildAsset: async (assetId) => {
    if (!lib.assets.has(assetId) || assetId === ed.id) return false;
    window.dispatchEvent(new CustomEvent('jforge:flush-graph'));
    flushSave();
    // Read after the save: a brand new asset only gets its id then
    const parent = ed.id;
    const stack = get().navStack;
    leaveStudioModes();
    set({ selectedGeoNodeId: null });
    // Nested assets are cached by their direct child's timestamp only
    clearGeoEvalCache();
    navHead = assetId;
    const ok = await loadAsset(assetId);
    if (ok && parent) set({ navStack: [...stack, parent] });
    return ok;
  },
  navigateBack: async (index) => {
    const stack = get().navStack;
    const id = stack[index];
    if (!id) return false;
    window.dispatchEvent(new CustomEvent('jforge:flush-graph'));
    flushSave();
    clearGeoEvalCache();
    navHead = id;
    const ok = await loadAsset(id);
    set({ selectedGeoNodeId: null, navStack: stack.slice(0, index) });
    return ok;
  },
  openNewAssetInStudio: (templateKey = 'Modular Tree') => {
    leaveStudioModes();
    newAsset();
    setType('nodes');
    applyGeoTemplate(templateKey);
    P.name = TEMPLATE_DEFAULT_NAME[templateKey] || templateKey;
    set({ screen: 'studio', studioViewLayout: 'split', selectedGeoNodeId: null, navStack: [] });
  },
  openKitAssetInStudio: (kitId, make) => {
    leaveStudioModes();
    if (!newKitAsset(kitId, make)) return;
    set({ screen: 'studio', studioViewLayout: 'split', selectedGeoNodeId: null, navStack: [] });
  },
  openNewSceneInStudio: (templateKey = 'Forest Scene', layout = 'split') => {
    leaveStudioModes();
    newAsset();
    setType('nodes');
    applyGeoTemplate(templateKey);
    P.name = templateKey;
    set({ screen: 'studio', studioViewLayout: layout, selectedGeoNodeId: null, navStack: [] });
  },
  openNewTextureInStudio: (templateKey = 'Oak Bark Material', layout = 'split') => {
    leaveStudioModes();
    newAsset();
    setType('nodes');
    applyGeoTemplate(templateKey);
    P.name = templateKey;
    set({ screen: 'studio', studioViewLayout: layout, selectedGeoNodeId: null, navStack: [] });
  },
  openBiomeSceneInStudio: async (biomeKey) => {
    leaveStudioModes();
    const aid = await createBiomeSceneAsset(biomeKey);
    if (!aid) return false;
    set({ screen: 'studio', studioViewLayout: 'split', selectedGeoNodeId: null, navStack: [] });
    return loadAsset(aid);
  },
  openGroupAsSceneGraph: async (groupId, scatter = false) => {
    leaveStudioModes();
    const aid = convertGroupToSceneAsset(groupId, scatter);
    if (!aid) return false;
    set({ screen: 'studio', studioViewLayout: 'split', selectedGeoNodeId: null, navStack: [] });
    return loadAsset(aid);
  },
  openGroupInStudio: async (groupId, scatter = false) => {
    leaveStudioModes();
    set({ screen: 'studio', studioViewLayout: 'viewport', selectedGeoNodeId: null, navStack: [] });
    const ok = await openGroup(groupId);
    if (!ok) return false;
    if (scatter) return enterScatter(groupId);
    return true;
  },
  textureReturn: null,
  openChildTexture: (textureId) => {
    if (!lib.textures.has(textureId)) return;
    window.dispatchEvent(new CustomEvent('jforge:flush-graph'));
    flushSave();
    set({ screen: 'texture', activeTextureId: textureId, textureReturn: { assetId: ed.id || '', name: P.name } });
  },
  openTextureMaker: (id) => {
    set({ screen: 'texture', activeTextureId: id });
  },
  openNewTextureInMaker: (templateKey) => {
    const rec = createTexture(templateKey);
    set({ screen: 'texture', activeTextureId: rec.id });
    return rec.id;
  },
  openNewTextureFromImage: (name, dataUrl) => {
    const rec = createTextureFromImage(name, dataUrl);
    set({ screen: 'texture', activeTextureId: rec.id });
    return rec.id;
  },
  openGeoNodes: async (assetId) => {
    leaveStudioModes();
    if (assetId) {
      await loadAsset(assetId);
    }
    if (P.mode !== 'nodes') {
      setType('nodes');
    } else if (!P.geoGraph) {
      applyGeoTemplate('Modular Tree');
    }
    set({ screen: 'studio', studioViewLayout: 'split', selectedGeoNodeId: null, navStack: [] });
  },
  openNewGeoNodes: (templateKey = 'Modular Tree') => {
    leaveStudioModes();
    newAsset();
    setType('nodes');
    applyGeoTemplate(templateKey);
    set({ screen: 'studio', studioViewLayout: 'split', selectedGeoNodeId: null, navStack: [] });
  },
}));

let lastId: string | null = null;
let lastNodes = false;

subscribeEngine(() => {
  const state = useForgeStore.getState();
  const patch: Partial<ForgeStoreState> = { version: state.version + 1 };
  const id = ed.id;
  if (id !== lastId) {
    // Switched some other way (library card, project switch, agent): the breadcrumb no longer applies
    if (state.navStack.length && id !== navHead) patch.navStack = [];
    // Classic and node assets each get their own default layout
    const nodes = P.mode === 'nodes';
    if (nodes !== lastNodes && !groupMode && !scatterMode && state.screen === 'studio') {
      patch.studioViewLayout = nodes ? 'split' : 'viewport';
    }
    lastId = id;
  }
  lastNodes = P.mode === 'nodes';
  const stack = patch.navStack ?? state.navStack;
  if (stack.some((a) => !lib.assets.has(a))) patch.navStack = stack.filter((a) => lib.assets.has(a));
  useForgeStore.setState(patch);
});
