import { create } from 'zustand';
import {
  enterScatter,
  loadAsset,
  newAsset,
  openGroup,
  selectProject,
  subscribeEngine,
} from '../engine/forgeEngine';

export type ScreenName = 'welcome' | 'project' | 'studio';

export interface ForgeStoreState {
  screen: ScreenName;
  version: number;
  setScreen: (s: ScreenName) => void;
  openProjectView: (projectId: string) => void;
  openAssetInStudio: (assetId: string) => Promise<boolean>;
  openNewAssetInStudio: () => void;
  openGroupInStudio: (groupId: string, scatter?: boolean) => Promise<boolean>;
}

export const useForgeStore = create<ForgeStoreState>((set) => ({
  screen: 'welcome',
  version: 0,
  setScreen: (s) => set({ screen: s }),
  openProjectView: (projectId) => {
    selectProject(projectId);
    set({ screen: 'project' });
  },
  openAssetInStudio: async (assetId) => {
    set({ screen: 'studio' });
    return loadAsset(assetId);
  },
  openNewAssetInStudio: () => {
    newAsset();
    set({ screen: 'studio' });
  },
  openGroupInStudio: async (groupId, scatter = false) => {
    set({ screen: 'studio' });
    const ok = await openGroup(groupId);
    if (!ok) return false;
    if (scatter) return enterScatter(groupId);
    return true;
  },
}));

subscribeEngine(() => {
  useForgeStore.setState((state) => ({ version: state.version + 1 }));
});
