import { create } from 'zustand';
import {
  applyGeoTemplate,
  closeGroup,
  convertGroupToSceneAsset,
  createBiomeSceneAsset,
  createTexture,
  createTextureFromImage,
  enterScatter,
  exitScatter,
  groupMode,
  loadAsset,
  newAsset,
  openGroup,
  P,
  scatterMode,
  selectProject,
  setType,
  subscribeEngine,
} from '../engine/forgeEngine';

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
  setScreen: (s: ScreenName) => void;
  setStudioViewLayout: (layout: StudioViewLayout) => void;
  setSelectedGeoNodeId: (nodeId: string | null) => void;
  setActiveNodeEditor: (editor: ActiveNodeEditor | null) => void;
  openProjectView: (projectId: string) => void;
  openAssetInStudio: (assetId: string) => Promise<boolean>;
  openNewAssetInStudio: (templateKey?: string) => void;
  openNewSceneInStudio: (templateKey?: string, layout?: StudioViewLayout) => void;
  openNewTextureInStudio: (templateKey?: string, layout?: StudioViewLayout) => void;
  openBiomeSceneInStudio: (biomeKey: string) => Promise<boolean>;
  openGroupAsSceneGraph: (groupId: string, scatter?: boolean) => Promise<boolean>;
  openGroupInStudio: (groupId: string, scatter?: boolean) => Promise<boolean>;
  openTextureMaker: (id: string) => void;
  openNewTextureInMaker: (templateKey?: string) => string;
  openNewTextureFromImage: (name: string, dataUrl: string) => string;
  openGeoNodes: (assetId?: string) => Promise<void>;
  openNewGeoNodes: (templateKey?: string) => void;
}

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

export const useForgeStore = create<ForgeStoreState>((set) => ({
  screen: 'welcome',
  version: 0,
  activeTextureId: null,
  studioViewLayout: 'viewport',
  selectedGeoNodeId: null,
  activeNodeEditor: null,
  setScreen: (s) => set({ screen: s }),
  setStudioViewLayout: (layout) => set({ studioViewLayout: layout }),
  setSelectedGeoNodeId: (nodeId) => set({ selectedGeoNodeId: nodeId }),
  setActiveNodeEditor: (editor) => set({ activeNodeEditor: editor }),
  openProjectView: (projectId) => {
    selectProject(projectId);
    set({ screen: 'project' });
  },
  openAssetInStudio: async (assetId) => {
    leaveStudioModes();
    set({ screen: 'studio', studioViewLayout: 'viewport', selectedGeoNodeId: null });
    return loadAsset(assetId);
  },
  openNewAssetInStudio: (templateKey = 'Modular Tree') => {
    leaveStudioModes();
    newAsset();
    setType('nodes');
    applyGeoTemplate(templateKey);
    P.name = TEMPLATE_DEFAULT_NAME[templateKey] || templateKey;
    set({ screen: 'studio', studioViewLayout: 'viewport', selectedGeoNodeId: null });
  },
  openNewSceneInStudio: (templateKey = 'Forest Scene', layout = 'viewport') => {
    leaveStudioModes();
    newAsset();
    setType('nodes');
    applyGeoTemplate(templateKey);
    P.name = templateKey;
    set({ screen: 'studio', studioViewLayout: layout, selectedGeoNodeId: null });
  },
  openNewTextureInStudio: (templateKey = 'Oak Bark Material', layout = 'split') => {
    leaveStudioModes();
    newAsset();
    setType('nodes');
    applyGeoTemplate(templateKey);
    P.name = templateKey;
    set({ screen: 'studio', studioViewLayout: layout, selectedGeoNodeId: null });
  },
  openBiomeSceneInStudio: async (biomeKey) => {
    leaveStudioModes();
    const aid = await createBiomeSceneAsset(biomeKey);
    if (!aid) return false;
    set({ screen: 'studio', studioViewLayout: 'split', selectedGeoNodeId: null });
    return loadAsset(aid);
  },
  openGroupAsSceneGraph: async (groupId, scatter = false) => {
    leaveStudioModes();
    const aid = convertGroupToSceneAsset(groupId, scatter);
    if (!aid) return false;
    set({ screen: 'studio', studioViewLayout: 'split', selectedGeoNodeId: null });
    return loadAsset(aid);
  },
  openGroupInStudio: async (groupId, scatter = false) => {
    leaveStudioModes();
    set({ screen: 'studio', studioViewLayout: 'viewport', selectedGeoNodeId: null });
    const ok = await openGroup(groupId);
    if (!ok) return false;
    if (scatter) return enterScatter(groupId);
    return true;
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
    set({ screen: 'studio', studioViewLayout: 'split', selectedGeoNodeId: null });
  },
  openNewGeoNodes: (templateKey = 'Modular Tree') => {
    leaveStudioModes();
    newAsset();
    setType('nodes');
    applyGeoTemplate(templateKey);
    set({ screen: 'studio', studioViewLayout: 'split', selectedGeoNodeId: null });
  },
}));

subscribeEngine(() => {
  useForgeStore.setState((state) => ({ version: state.version + 1 }));
});
