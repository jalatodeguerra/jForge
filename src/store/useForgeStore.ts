import { create } from 'zustand';
import {
  applyGeoTemplate,
  closeGroup,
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
  kind: 'sketch' | 'leaf';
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
  openNewAssetInStudio: () => void;
  openGroupInStudio: (groupId: string, scatter?: boolean) => Promise<boolean>;
  openTextureMaker: (id: string) => void;
  openNewTextureInMaker: (templateKey?: string) => string;
  openNewTextureFromImage: (name: string, dataUrl: string) => string;
  openGeoNodes: (assetId?: string) => Promise<void>;
  openNewGeoNodes: (templateKey?: string) => void;
}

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
  openNewAssetInStudio: () => {
    leaveStudioModes();
    newAsset();
    set({ screen: 'studio', studioViewLayout: 'viewport', selectedGeoNodeId: null });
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
