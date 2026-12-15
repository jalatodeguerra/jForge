import { create } from 'zustand';
import {
  closeGroup,
  createTexture,
  createTextureFromImage,
  enterScatter,
  exitScatter,
  groupMode,
  loadAsset,
  newAsset,
  openGroup,
  scatterMode,
  selectProject,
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

export interface ForgeStoreState {
  screen: ScreenName;
  version: number;
  activeTextureId: string | null;
  setScreen: (s: ScreenName) => void;
  openProjectView: (projectId: string) => void;
  openAssetInStudio: (assetId: string) => Promise<boolean>;
  openNewAssetInStudio: () => void;
  openGroupInStudio: (groupId: string, scatter?: boolean) => Promise<boolean>;
  openTextureMaker: (id: string) => void;
  openNewTextureInMaker: (templateKey?: string) => string;
  openNewTextureFromImage: (name: string, dataUrl: string) => string;
}

export const useForgeStore = create<ForgeStoreState>((set) => ({
  screen: 'welcome',
  version: 0,
  activeTextureId: null,
  setScreen: (s) => set({ screen: s }),
  openProjectView: (projectId) => {
    selectProject(projectId);
    set({ screen: 'project' });
  },
  openAssetInStudio: async (assetId) => {
    leaveStudioModes();
    set({ screen: 'studio' });
    return loadAsset(assetId);
  },
  openNewAssetInStudio: () => {
    leaveStudioModes();
    newAsset();
    set({ screen: 'studio' });
  },
  openGroupInStudio: async (groupId, scatter = false) => {
    leaveStudioModes();
    set({ screen: 'studio' });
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
}));

subscribeEngine(() => {
  useForgeStore.setState((state) => ({ version: state.version + 1 }));
});
