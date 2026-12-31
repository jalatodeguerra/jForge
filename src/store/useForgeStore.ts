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
  lib,
  groupMode,
  loadAsset,
  newAsset,
  newKitAsset,
  type KitMakeId,
  openGroup,
  openTextureInStudio,
  P,
  scatterMode,
  selectProject,
  setType,
  subscribeEngine,
  note,
} from '../engine/forgeEngine';
import { WORKSPACES, type Workspace } from '../engine/geo/workspaces';
import { historyReset } from '../engine/history';
import { currentWorkspace, restoreWorkspace, suspendWorkspace, workspaceTarget } from './workspaceSessions';
import { clearGeoEvalCache } from '../engine/geo/evaluator';

/** Studio entry points from the project grid start clean: a scatter scene or group left open on
 *  another screen must not swallow the asset being opened. */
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
  /** The texture export dialog: a saved texture's id, or null for the maps of the open graph. */
  textureSend: { textureId: string | null } | null;
  openTextureSend: (textureId: string | null) => void;
  closeTextureSend: () => void;
  studioViewLayout: StudioViewLayout;
  switchingWorkspace: boolean;
  openWorkspace: (workspace: Workspace, projectId?: string) => Promise<void>;
  allNodes: boolean;
  setAllNodes: (all: boolean) => void;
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

function startGraph(templateKey: string) {
  newAsset();
  setType('nodes');
  applyGeoTemplate(templateKey);
  P.name = TEMPLATE_DEFAULT_NAME[templateKey] || templateKey;
  // The legacy defaults used to initialize a new asset are not an undo step.
  historyReset('Created');
}

export const useForgeStore = create<ForgeStoreState>((set, get) => ({
  screen: 'welcome',
  version: 0,
  activeTextureId: null,
  textureSend: null,
  openTextureSend: (textureId) => set({ textureSend: { textureId } }),
  closeTextureSend: () => set({ textureSend: null }),
  studioViewLayout: 'viewport',
  switchingWorkspace: false,
  allNodes: false,
  setAllNodes: (allNodes) => set({ allNodes }),
  openWorkspace: async (workspace, projectId = lib.projectId) => {
    if (get().switchingWorkspace || groupMode || scatterMode) return;
    const switchingProject = projectId !== lib.projectId;
    if (!switchingProject && workspace === currentWorkspace()) return;
    set({ switchingWorkspace: true });
    try {
      suspendWorkspace(get().studioViewLayout);
      if (switchingProject && !selectProject(projectId)) return;
      const { doc, saved } = workspaceTarget(workspace);
      clearGeoEvalCache();
      if (doc) {
        const ok = doc.source === 'texture' ? openTextureInStudio(doc.id, saved?.linked) : await loadAsset(doc.id);
        if (!ok) {
          note('Could not open the saved ' + WORKSPACES[workspace].label + ' document.');
          return;
        }
      } else {
        startGraph(WORKSPACES[workspace].starter);
      }
      navHead = null;
      set({
        studioViewLayout: saved?.layout ?? 'split', selectedGeoNodeId: null,
        activeTextureId: P.geoGraph?.linkedTextureId || null, activeNodeEditor: null, navStack: [],
      });
      restoreWorkspace(workspace, saved);
    } finally {
      set({ switchingWorkspace: false });
    }
  },
  selectedGeoNodeId: null,
  activeNodeEditor: null,
  navStack: [],
  setScreen: (s) => set({ screen: s }),
  setStudioViewLayout: (layout) => {
    if (layout === 'viewport' && get().studioViewLayout !== 'viewport') suspendWorkspace(get().studioViewLayout);
    set({ studioViewLayout: layout });
  },
  setSelectedGeoNodeId: (nodeId) => set({ selectedGeoNodeId: nodeId }),
  setActiveNodeEditor: (editor) => set({ activeNodeEditor: editor }),
  openProjectView: (projectId) => {
    selectProject(projectId);
    set({ screen: 'project' });
  },
  openAssetInStudio: async (assetId) => {
    leaveStudioModes();
    set({ screen: 'studio', studioViewLayout: 'viewport', selectedGeoNodeId: null, activeTextureId: null, navStack: [] });
    const ok = await loadAsset(assetId);
    // Node assets open on their graph; classic assets keep the viewport-first layout.
    if (P.mode === 'nodes') set({ studioViewLayout: 'split' });
    return ok;
  },
  openChildAsset: async (assetId) => {
    if (!lib.assets.has(assetId) || assetId === ed.id) return false;
    suspendWorkspace(get().studioViewLayout);
    // Read after the save: a brand new asset only gets its id then
    const parent = ed.id;
    const stack = get().navStack;
    leaveStudioModes();
    set({ selectedGeoNodeId: null, activeTextureId: null });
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
    suspendWorkspace(get().studioViewLayout);
    clearGeoEvalCache();
    navHead = id;
    const ok = await loadAsset(id);
    set({ selectedGeoNodeId: null, activeTextureId: null, navStack: stack.slice(0, index) });
    return ok;
  },
  openNewAssetInStudio: (templateKey = 'Modular Tree') => {
    if (get().screen === 'studio') suspendWorkspace(get().studioViewLayout);
    leaveStudioModes();
    startGraph(templateKey);
    set({ screen: 'studio', studioViewLayout: 'split', selectedGeoNodeId: null, activeTextureId: null, navStack: [] });
  },
  openKitAssetInStudio: (kitId, make) => {
    leaveStudioModes();
    if (!newKitAsset(kitId, make)) return;
    set({ screen: 'studio', studioViewLayout: 'split', selectedGeoNodeId: null, activeTextureId: null, navStack: [] });
  },
  openNewSceneInStudio: (templateKey = 'Forest Scene', layout = 'split') => {
    if (get().screen === 'studio') suspendWorkspace(get().studioViewLayout);
    leaveStudioModes();
    startGraph(templateKey);
    set({ screen: 'studio', studioViewLayout: layout, selectedGeoNodeId: null, activeTextureId: null, navStack: [] });
  },
  openNewTextureInStudio: (templateKey = 'Oak Bark Material', layout = 'split') => {
    if (get().screen === 'studio') suspendWorkspace(get().studioViewLayout);
    leaveStudioModes();
    startGraph(templateKey);
    set({ screen: 'studio', studioViewLayout: layout, selectedGeoNodeId: null, activeTextureId: null, navStack: [] });
  },
  openBiomeSceneInStudio: async (biomeKey) => {
    leaveStudioModes();
    const aid = await createBiomeSceneAsset(biomeKey);
    if (!aid) return false;
    set({ screen: 'studio', studioViewLayout: 'split', selectedGeoNodeId: null, activeTextureId: null, navStack: [] });
    return loadAsset(aid);
  },
  openGroupAsSceneGraph: async (groupId, scatter = false) => {
    leaveStudioModes();
    const aid = convertGroupToSceneAsset(groupId, scatter);
    if (!aid) return false;
    set({ screen: 'studio', studioViewLayout: 'split', selectedGeoNodeId: null, activeTextureId: null, navStack: [] });
    return loadAsset(aid);
  },
  openGroupInStudio: async (groupId, scatter = false) => {
    leaveStudioModes();
    set({ screen: 'studio', studioViewLayout: 'viewport', selectedGeoNodeId: null, activeTextureId: null, navStack: [] });
    const ok = await openGroup(groupId);
    if (!ok) return false;
    if (scatter) return enterScatter(groupId);
    return true;
  },
  openChildTexture: (textureId) => {
    if (!lib.textures.has(textureId)) return;
    suspendWorkspace(get().studioViewLayout);
    const parent = ed.id;
    const stack = get().navStack;
    leaveStudioModes();
    clearGeoEvalCache();
    if (!openTextureInStudio(textureId)) return;
    set({
      screen: 'studio',
      studioViewLayout: 'split',
      selectedGeoNodeId: null,
      activeTextureId: textureId,
      ...(parent ? { navStack: [...stack, parent] } : {}),
    });
  },
  openTextureMaker: (id) => {
    if (get().screen === 'studio') suspendWorkspace(get().studioViewLayout);
    leaveStudioModes();
    if (!openTextureInStudio(id)) return;
    set({ screen: 'studio', studioViewLayout: 'split', selectedGeoNodeId: null, activeTextureId: id, navStack: [] });
  },
  openNewTextureInMaker: (templateKey) => {
    const rec = createTexture(templateKey);
    get().openTextureMaker(rec.id);
    return rec.id;
  },
  openNewTextureFromImage: (name, dataUrl) => {
    const rec = createTextureFromImage(name, dataUrl);
    get().openTextureMaker(rec.id);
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
    set({ screen: 'studio', studioViewLayout: 'split', selectedGeoNodeId: null, activeTextureId: null, navStack: [] });
  },
  openNewGeoNodes: (templateKey = 'Modular Tree') => {
    if (get().screen === 'studio') suspendWorkspace(get().studioViewLayout);
    leaveStudioModes();
    startGraph(templateKey);
    set({ screen: 'studio', studioViewLayout: 'split', selectedGeoNodeId: null, activeTextureId: null, navStack: [] });
  },
}));

let lastId: string | null = null;
let lastNodes = false;
let lastWorkspace = currentWorkspace();

subscribeEngine(() => {
  const state = useForgeStore.getState();
  const patch: Partial<ForgeStoreState> = { version: state.version + 1 };
  const linkedTex = P.mode === 'nodes' ? P.geoGraph?.linkedTextureId || null : null;
  if (linkedTex !== state.activeTextureId) patch.activeTextureId = linkedTex;
  const id = ed.id;
  const workspace = currentWorkspace();
  if (workspace !== lastWorkspace || linkedTex !== state.activeTextureId) {
    patch.allNodes = false;
    patch.selectedGeoNodeId = null;
    patch.activeNodeEditor = null;
    lastWorkspace = workspace;
  }
  if (id !== lastId) {
    // Switched some other way (library card, project switch, agent): the breadcrumb no longer applies
    if (state.navStack.length && id !== navHead && !linkedTex) patch.navStack = [];
    // Classic and node assets each get their own default layout
    const nodes = P.mode === 'nodes';
    if (!state.switchingWorkspace && nodes !== lastNodes && !groupMode && !scatterMode && state.screen === 'studio') {
      patch.studioViewLayout = nodes ? 'split' : 'viewport';
    }
    lastId = id;
  }
  lastNodes = P.mode === 'nodes';
  const stack = patch.navStack ?? state.navStack;
  if (stack.some((a) => !lib.assets.has(a))) patch.navStack = stack.filter((a) => lib.assets.has(a));
  useForgeStore.setState(patch);
});
