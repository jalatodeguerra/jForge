import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { KitsPanel } from './KitsPanel';
import { NodePalette } from './NodePalette';
import {
  addToGroup,
  applyScatterGroundTexture,
  applyTextureToAsset,
  clickAsset as activateAsset,
  collectStudioImages,
  createGroup,
  deleteAsset,
  deleteGroup,
  duplicateAsset,
  ed,
  enterScatter,
  exitScatter,
  groupMode,
  groupOfAsset,
  isSceneAsset,
  isTextureAsset,
  isSolid,
  keepDraft,
  lib,
  makeThumb,
  NAMES,
  openGroup,
  P,
  removeFromGroup,
  renameAsset,
  renameGroup,
  scatterMode,
  scSelect,
  selectMember,
  selectProject,
  showInfo,
  STYLE_LABEL,
} from '../engine/forgeEngine';
import type { AssetRecord, GroupRecord, TextureApplyTarget, TextureGraphRecord } from '../engine/types';
import { loadGeoGroupLibrary, removeGeoGroupFromLibrary } from '../engine/geo';
import { currentWorkspace, suspendWorkspace } from '../store/workspaceSessions';
import { useForgeStore } from '../store/useForgeStore';

export type SidebarTab = 'all' | 'scenes' | 'assets' | 'textures' | 'drafts';

export interface StudioSidebarProps {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onExpand: () => void;
}

type RenameTarget =
  | { kind: 'group'; id: string }
  | { kind: 'asset'; id: string }
  | null;

interface GroupMenuState {
  groupId: string;
  x: number;
  y: number;
  confirmDelete: boolean;
}

interface AssetMenuState {
  assetId: string;
  x: number;
  y: number;
  confirmDelete: boolean;
}

interface InlineRenameInputProps {
  initialValue: string;
  ariaLabel: string;
  onCommit: (nextName: string) => void;
  onCancel: () => void;
}

function InlineRenameInput({
  initialValue,
  ariaLabel,
  onCommit,
  onCancel,
}: InlineRenameInputProps) {
  const [value, setValue] = useState(initialValue);
  const inputRef = useRef<HTMLInputElement>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    el.select();
  }, []);

  const finish = (ok: boolean) => {
    if (doneRef.current) return;
    doneRef.current = true;
    const trimmed = value.trim();
    if (ok && trimmed) {
      onCommit(trimmed);
    } else {
      onCancel();
    }
  };

  return (
    <input
      ref={inputRef}
      className="rn"
      type="text"
      aria-label={ariaLabel}
      value={value}
      spellCheck={false}
      onChange={(e) => setValue(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') {
          e.preventDefault();
          finish(true);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          finish(false);
        }
      }}
      onBlur={() => finish(true)}
    />
  );
}

function hasAssetDragType(e: React.DragEvent): boolean {
  const types = e.dataTransfer?.types;
  if (!types) return false;
  return types.includes('text/plain') || types.includes('Text');
}

const MoreDotsSvg = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
    <circle cx="3" cy="7" r="1.2" fill="currentColor" />
    <circle cx="7" cy="7" r="1.2" fill="currentColor" />
    <circle cx="11" cy="7" r="1.2" fill="currentColor" />
  </svg>
);

const AssetPlaceholderSvg = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
    <path
      d="M10 2 L17 9 L13 16 H7 L3 9 Z"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path d="M10 16 V19" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);

export const StudioSidebar: React.FC<StudioSidebarProps> = ({
  collapsed,
  onToggleCollapsed,
  onExpand,
}) => {
  useForgeStore((s) => s.version);
  const activeTextureId = useForgeStore((s) => s.activeTextureId);
  const openTextureMaker = useForgeStore((s) => s.openTextureMaker);
  const openTextureSend = useForgeStore((s) => s.openTextureSend);
  const openNewTextureInMaker = useForgeStore((s) => s.openNewTextureInMaker);
  const openNewTextureFromImage = useForgeStore((s) => s.openNewTextureFromImage);
  const openNewAssetInStudio = useForgeStore((s) => s.openNewAssetInStudio);
  const openNewSceneInStudio = useForgeStore((s) => s.openNewSceneInStudio);
  const openNewTextureInStudio = useForgeStore((s) => s.openNewTextureInStudio);
  const openGroupAsSceneGraph = useForgeStore((s) => s.openGroupAsSceneGraph);
  const studioViewLayout = useForgeStore((s) => s.studioViewLayout);
  const setStudioViewLayout = useForgeStore((s) => s.setStudioViewLayout);
  const dispatchToGraph = (event: CustomEvent) => {
    // Mount the canvas before dispatching. A delayed insert can land in a different workspace.
    if (studioViewLayout === 'viewport') flushSync(() => setStudioViewLayout('split'));
    window.dispatchEvent(event);
  };

  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<SidebarTab>(() => {
    if (P.mode !== 'nodes' || groupMode || scatterMode) return 'all';
    return currentWorkspace() === 'materials' ? 'textures' : currentWorkspace() === 'scenes' ? 'scenes' : 'assets';
  });
  const clickAsset = (id: string) => {
    suspendWorkspace(studioViewLayout);
    return activateAsset(id);
  };
  const [renaming, setRenaming] = useState<RenameTarget>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);
  const [groupMenu, setGroupMenu] = useState<GroupMenuState | null>(null);
  const [assetMenu, setAssetMenu] = useState<AssetMenuState | null>(null);
  const [menuPos, setMenuPos] = useState<{ left: number; top: number } | null>(null);
  const [groupLibRev, setGroupLibRev] = useState(0);
  const [libMode, setLibMode] = useState<'project' | 'nodes'>('project');
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onGroups = () => setGroupLibRev((r) => r + 1);
    window.addEventListener('jforge:geo-groups-changed', onGroups);
    return () => window.removeEventListener('jforge:geo-groups-changed', onGroups);
  }, []);

  useLayoutEffect(() => {
    const coords = groupMenu ?? assetMenu;
    if (!coords || !menuRef.current) {
      setMenuPos(null);
      return;
    }
    const rect = menuRef.current.getBoundingClientRect();
    const pad = 8;
    const left = Math.max(pad, Math.min(window.innerWidth - rect.width - pad, coords.x));
    const top = Math.max(pad, Math.min(window.innerHeight - rect.height - pad, coords.y));
    setMenuPos((prev) => (prev && prev.left === left && prev.top === top ? prev : { left, top }));
  }, [
    groupMenu?.groupId,
    groupMenu?.x,
    groupMenu?.y,
    groupMenu?.confirmDelete,
    assetMenu?.assetId,
    assetMenu?.x,
    assetMenu?.y,
    assetMenu?.confirmDelete,
  ]);

  useEffect(() => {
    if (!groupMenu && !assetMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setGroupMenu(null);
        setAssetMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setGroupMenu(null);
        setAssetMenu(null);
      }
    };
    const onScroll = (e: Event) => {
      if (menuRef.current && menuRef.current.contains(e.target as Node)) return;
      setGroupMenu(null);
      setAssetMenu(null);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [groupMenu, assetMenu]);

  const inScatter = Boolean(scatterMode);
  const projects = [...lib.projects.values()];
  const activeProject = lib.projects.get(lib.projectId) ?? projects[0];
  const projectId = activeProject ? activeProject.id : 'default';

  const projGroups: GroupRecord[] = [...lib.groups.values()].filter(
    (g) => (g.projectId || 'default') === projectId
  );

  const groupedIds = new Set<string>();
  for (const g of projGroups) {
    for (const m of g.members) groupedIds.add(m.assetId);
  }

  const allProjectAssets = [...lib.assets.values()].filter(
    (a) => (a.projectId || 'default') === projectId
  );
  const nDrafts = allProjectAssets.filter((a) => a.draft).length;
  const effectiveTab: SidebarTab = tab === 'drafts' && nDrafts === 0 ? 'all' : tab;
  const q = query.trim().toLowerCase();

  const matchesAsset = (a: AssetRecord) => {
    if (effectiveTab === 'drafts' && !a.draft) return false;
    if (!q) return true;
    const kindLbl = isSceneAsset(a) ? 'scene' : isTextureAsset(a) ? 'texture material' : a.mode === 'nodes' ? 'nodes' : NAMES[a.mode];
    return `${a.name} ${kindLbl} ${NAMES[a.mode]} ${STYLE_LABEL[a.style]}`.toLowerCase().includes(q);
  };

  const groupEntries = projGroups
    .map((g) => {
      const members = g.members
        .map((m) => lib.assets.get(m.assetId))
        .filter((a): a is AssetRecord => Boolean(a));
      const groupMatches = !q || g.name.toLowerCase().includes(q);
      const visibleMembers = members.filter((a) => {
        if (effectiveTab === 'drafts' && !a.draft) return false;
        if (!q) return true;
        return groupMatches || `${a.name} ${NAMES[a.mode]} ${STYLE_LABEL[a.style]}`.toLowerCase().includes(q);
      });
      const show =
        effectiveTab === 'drafts'
          ? visibleMembers.length > 0
          : !q || groupMatches || visibleMembers.length > 0;
      return { group: g, allCount: members.length, visibleMembers, show };
    })
    .filter((entry) => entry.show);

  const allUngrouped = allProjectAssets
    .filter((a) => !groupedIds.has(a.id))
    .sort((a, b) => Number(!!a.draft) - Number(!!b.draft) || b.created - a.created);
  const allScenes = allUngrouped.filter((a) => isSceneAsset(a));
  const visibleScenes = allScenes.filter(matchesAsset);
  const allTextureAssets = allUngrouped.filter((a) => isTextureAsset(a));
  const visibleTextureAssets = allTextureAssets.filter(matchesAsset);
  const allNonSceneAssets = allUngrouped.filter((a) => !isSceneAsset(a) && !isTextureAsset(a));
  const visibleUngrouped = allNonSceneAssets.filter(matchesAsset);

  const allProjectTextures: TextureGraphRecord[] = [...lib.textures.values()]
    .filter((t) => (t.projectId || 'default') === projectId)
    .sort((a, b) => (b.updated || b.created || 0) - (a.updated || a.created || 0));
  const visibleTextures = q
    ? allProjectTextures.filter((t) => `${t.name} material`.toLowerCase().includes(q))
    : allProjectTextures;

  const openGroupMenu = (
    e: React.MouseEvent<HTMLElement>,
    groupId: string,
    fromContext = false
  ) => {
    e.stopPropagation();
    setAssetMenu(null);
    if (fromContext) {
      e.preventDefault();
      setGroupMenu({
        groupId,
        x: e.clientX,
        y: e.clientY,
        confirmDelete: false,
      });
    } else {
      const rect = e.currentTarget.getBoundingClientRect();
      setGroupMenu({
        groupId,
        x: rect.left,
        y: rect.bottom + 4,
        confirmDelete: false,
      });
    }
  };

  const openAssetMenu = (
    e: React.MouseEvent<HTMLElement>,
    assetId: string,
    fromContext = false
  ) => {
    e.stopPropagation();
    setGroupMenu(null);
    if (fromContext) {
      e.preventDefault();
      setAssetMenu({
        assetId,
        x: e.clientX,
        y: e.clientY,
        confirmDelete: false,
      });
    } else {
      const rect = e.currentTarget.getBoundingClientRect();
      setAssetMenu({
        assetId,
        x: rect.left,
        y: rect.bottom + 4,
        confirmDelete: false,
      });
    }
  };

  const handleNewGroup = () => {
    setGroupMenu(null);
    setAssetMenu(null);
    const gid = createGroup('New group');
    setRenaming({ kind: 'group', id: gid });
  };

  const handleSelectRailTab = (nextTab: SidebarTab) => {
    setTab(nextTab);
    onExpand();
  };

  const handleApplyTexture = async (texId: string, target: TextureApplyTarget) => {
    const ok = await applyTextureToAsset(texId, target);
    if (ok) {
      const rec = lib.textures.get(texId);
      const labels: Record<TextureApplyTarget, string> = {
        bark: 'bark',
        rock: 'rock',
        ground: 'scatter ground',
        leaf: 'leaf sheet',
        grass: 'grass sheet',
        clump: 'clump source',
        card: 'single card',
        core: 'canopy core',
        snow: 'snow',
        fruit: 'fruit / blossoms',
        moss: 'rock moss',
      };
      showInfo(`<b>Applied ${rec ? rec.name : 'texture'} to ${labels[target]}</b>`, 2000);
    }
  };

  if (collapsed) {
    return (
      <aside id="lib" className="collapsed" aria-label="Project browser">
        <button
          type="button"
          className="lib-rail-btn"
          aria-label="Expand sidebar"
          aria-expanded={false}
          title="Expand project browser"
          onClick={onToggleCollapsed}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <rect
              x="2"
              y="2.5"
              width="12"
              height="11"
              rx="2"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.3"
            />
            <path d="M6 2.5 V13.5" stroke="currentColor" strokeWidth="1.3" />
            <path
              d="M8.5 6 L10.8 8 L8.5 10"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        <div className="lib-rail-sep" />

        <button
          type="button"
          className={`lib-rail-btn${effectiveTab === 'all' ? ' on' : ''}`}
          aria-label="Show all project items"
          title="All"
          onClick={() => handleSelectRailTab('all')}
        >
          <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
            <rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1" fill="none" stroke="currentColor" strokeWidth="1.3" />
            <rect x="9" y="2.5" width="4.5" height="4.5" rx="1" fill="none" stroke="currentColor" strokeWidth="1.3" />
            <rect x="2.5" y="9" width="4.5" height="4.5" rx="1" fill="none" stroke="currentColor" strokeWidth="1.3" />
            <rect x="9" y="9" width="4.5" height="4.5" rx="1" fill="none" stroke="currentColor" strokeWidth="1.3" />
          </svg>
        </button>

        <button
          type="button"
          className={`lib-rail-btn${effectiveTab === 'scenes' ? ' on' : ''}`}
          aria-label="Show scenes"
          title={`Scenes (${allScenes.length})`}
          onClick={() => handleSelectRailTab('scenes')}
        >
          <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M2.5 4.5 C2.5 3.7 3.2 3 4 3 H6.5 L8 4.5 H12.5 C13.3 4.5 14 5.2 14 6 V11.5 C14 12.3 13.3 13 12.5 13 H4 C3.2 13 2.5 12.3 2.5 11.5 Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        <button
          type="button"
          className={`lib-rail-btn${effectiveTab === 'assets' ? ' on' : ''}`}
          aria-label="Show assets"
          title={`Assets (${allNonSceneAssets.length})`}
          onClick={() => handleSelectRailTab('assets')}
        >
          <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M8 2 L13.5 7.5 L10.5 13 H5.5 L2.5 7.5 Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <path d="M8 13 V15" stroke="currentColor" strokeWidth="1.3" />
          </svg>
        </button>

        <button
          type="button"
          className={`lib-rail-btn${effectiveTab === 'textures' ? ' on' : ''}`}
          aria-label="Show textures"
          title={`Textures (${allProjectTextures.length})`}
          onClick={() => handleSelectRailTab('textures')}
        >
          <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
            <rect x="2.5" y="2.5" width="11" height="11" rx="2" fill="none" stroke="currentColor" strokeWidth="1.3" />
            <path d="M2.5 8 H13.5 M8 2.5 V13.5" stroke="currentColor" strokeWidth="1.2" />
          </svg>
        </button>

        {nDrafts > 0 && (
          <button
            type="button"
            className={`lib-rail-btn${effectiveTab === 'drafts' ? ' on' : ''}`}
            aria-label={`Show drafts (${nDrafts})`}
            title={`Drafts (${nDrafts})`}
            onClick={() => handleSelectRailTab('drafts')}
          >
            <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
              <circle cx="8" cy="8" r="5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeDasharray="2.5 2" />
            </svg>
            <span className="lib-rail-dot" />
          </button>
        )}
      </aside>
    );
  }

  const showScenes =
    effectiveTab === 'all' ||
    effectiveTab === 'scenes' ||
    (effectiveTab === 'drafts' && visibleScenes.length > 0);
  const showGroups =
    projGroups.length > 0 &&
    (effectiveTab === 'all' || (effectiveTab === 'drafts' && groupEntries.length > 0));
  const showAssets =
    effectiveTab === 'all' || effectiveTab === 'assets' || effectiveTab === 'drafts';
  const showTextures = effectiveTab === 'all' || effectiveTab === 'textures';

  const menuGroup = groupMenu ? lib.groups.get(groupMenu.groupId) : undefined;
  const menuAsset = assetMenu ? lib.assets.get(assetMenu.assetId) : undefined;
  const openGrp = groupMode?.group ?? null;

  const modeTabs = P.mode === 'nodes' && !inScatter && (
    <div className="seg lib-mode" role="tablist" aria-label="Library">
      {(
        [
          ['project', 'Project'],
          ['nodes', 'Nodes'],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={libMode === id}
          className={libMode === id ? 'on' : ''}
          onClick={() => setLibMode(id)}
        >
          {label}
        </button>
      ))}
    </div>
  );

  if (modeTabs && libMode === 'nodes') {
    return (
      <aside id="lib" aria-label="Node library">
        {modeTabs}
        <NodePalette
          onAdd={(type) => dispatchToGraph(new CustomEvent('jforge:add-geo-node', { detail: { type } }))}
        />
      </aside>
    );
  }

  return (
    <aside id="lib" aria-label="Project browser">
      {modeTabs}
      {/* Header: Project selector + Collapse */}
      <div className="projbar">
        <div className="sel-wrap" style={{ flex: 1, minWidth: 0 }}>
          <select
            aria-label="Active project"
            value={projectId}
            onChange={(e) => {
              if (scatterMode) exitScatter();
              if (P.mode === 'nodes' && !groupMode) {
                void useForgeStore.getState().openWorkspace(currentWorkspace(), e.target.value);
              } else {
                selectProject(e.target.value);
              }
            }}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          className="iconbtn"
          aria-label="Collapse sidebar"
          aria-expanded={true}
          title="Collapse sidebar"
          onClick={onToggleCollapsed}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <rect
              x="2"
              y="2.5"
              width="12"
              height="11"
              rx="2"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.3"
            />
            <path d="M6 2.5 V13.5" stroke="currentColor" strokeWidth="1.3" />
            <path
              d="M10.8 6 L8.5 8 L10.8 10"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>

      {/* Quick Search */}
      <label className="search">
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
          <circle cx="6" cy="6" r="4.5" fill="none" stroke="#9AA0A8" strokeWidth="1.4" />
          <path d="M9.5 9.5 L13 13" stroke="#9AA0A8" strokeWidth="1.4" />
        </svg>
        <input
          type="search"
          placeholder="Search project…"
          aria-label="Search project"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && query) {
              e.stopPropagation();
              setQuery('');
            }
          }}
        />
      </label>

      {/* Filter pills */}
      <div className="lib-tabs" role="tablist" aria-label="Filter project items">
        {(
          [
            ['all', 'All'],
            ['scenes', 'Scenes'],
            ['assets', 'Assets'],
            ['textures', 'Textures'],
          ] as [SidebarTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={effectiveTab === key}
            className={effectiveTab === key ? 'on' : ''}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}

        {nDrafts > 0 && (
          <button
            type="button"
            role="tab"
            aria-selected={effectiveTab === 'drafts'}
            className={`drafts-pill${effectiveTab === 'drafts' ? ' on' : ''}`}
            onClick={() => setTab('drafts')}
          >
            <span>Drafts</span>
            <span className="pill-ct">{nDrafts}</span>
          </button>
        )}
      </div>

      {/* Kits belong to the asset library. */}
      {(effectiveTab === 'all' || effectiveTab === 'assets') && <KitsPanel variant="sidebar" />}

      {/* Scenes Section */}
      {showScenes && (
        <section className="lib-sec" aria-label="Scenes">
          <div className="sechd">
            <span>Scenes ({allScenes.length})</span>
            <button
              type="button"
              className="lib-add-btn"
              onClick={() => openNewSceneInStudio('Forest Scene', 'split')}
            >
              + New Scene
            </button>
          </div>
          {allScenes.length === 0 ? (
            <div className="empty">No scenes yet. Create one to compose terrain and scatter layers.</div>
          ) : visibleScenes.length === 0 ? (
            <div className="empty">No scenes match your filter.</div>
          ) : (
            <div className="agrid">
              {visibleScenes.map((a) => {
                const isSel = ed.id === a.id;
                return (
                  <div
                    key={a.id}
                    className={`acard${isSel ? ' sel' : ''}`}
                    role="button"
                    tabIndex={0}
                    title={a.name}
                    onClick={() => {
                      if (scatterMode) exitScatter();
                      void clickAsset(a.id);
                    }}
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
                        e.preventDefault();
                        if (scatterMode) exitScatter();
                        void clickAsset(a.id);
                      }
                    }}
                  >
                    <div className="th">
                      {a.thumb ? (
                        <img src={a.thumb} alt={a.name} draggable={false} />
                      ) : (
                        <span className="ph" aria-hidden="true">
                          <AssetPlaceholderSvg />
                        </span>
                      )}
                    </div>
                    <span className="badge scene-badge">Scene</span>
                    <div className="nm">{a.name}</div>
                    <div className="sub">Scene · {a.params?.geoGraph?.nodes?.length || 0} nodes</div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Legacy Groups Section (shown only when groups exist) */}
      {showGroups && (
        <section className="lib-sec" aria-label="Groups">
          <div className="sechd">
            <span>Legacy Groups ({projGroups.length})</span>
            <button type="button" className="lib-add-btn" onClick={handleNewGroup}>
              + Group
            </button>
          </div>

          {projGroups.length === 0 ? (
            <div className="empty">
              No groups yet. Create one to compose or scatter assets.
            </div>
          ) : groupEntries.length === 0 ? (
            <div className="empty">No groups match your search.</div>
          ) : (
            <div className="glist">
              {groupEntries.map(({ group: g, allCount, visibleMembers }) => {
                const isActiveGroup = groupMode?.group.id === g.id;
                const isScatteringGroup = scatterMode?.group.id === g.id;
                const isRenamingGroup = renaming?.kind === 'group' && renaming.id === g.id;
                const isMenuOpen = groupMenu?.groupId === g.id;
                const isDropOver = dragOverTarget === g.id;

                return (
                  <div
                    key={g.id}
                    className={`lib-group${isDropOver ? ' drop-over' : ''}`}
                    onDragOver={(e) => {
                      if (scatterMode) return;
                      if (hasAssetDragType(e)) {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (dragOverTarget !== g.id) setDragOverTarget(g.id);
                      }
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                        if (dragOverTarget === g.id) setDragOverTarget(null);
                      }
                    }}
                    onDrop={(e) => {
                      if (scatterMode) return;
                      e.preventDefault();
                      setDragOverTarget(null);
                      const assetId = e.dataTransfer.getData('text/plain');
                      if (assetId && lib.assets.has(assetId)) {
                        void addToGroup(g.id, assetId);
                      }
                    }}
                  >
                    <div
                      className={`grow-item${isActiveGroup ? ' sel' : ''}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        if (isRenamingGroup) return;
                        if (scatterMode && scatterMode.group.id !== g.id) {
                          exitScatter();
                        }
                        if (!scatterMode || scatterMode.group.id !== g.id) {
                          void openGroup(g.id);
                        }
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setRenaming({ kind: 'group', id: g.id });
                      }}
                      onKeyDown={(e) => {
                        if (
                          !isRenamingGroup &&
                          (e.key === 'Enter' || e.key === ' ') &&
                          e.target === e.currentTarget
                        ) {
                          e.preventDefault();
                          if (scatterMode && scatterMode.group.id !== g.id) exitScatter();
                          if (!scatterMode || scatterMode.group.id !== g.id) void openGroup(g.id);
                        }
                      }}
                      onContextMenu={(e) => openGroupMenu(e, g.id, true)}
                    >
                      {isRenamingGroup ? (
                        <InlineRenameInput
                          initialValue={g.name}
                          ariaLabel="Rename group"
                          onCommit={(nextName) => {
                            setRenaming(null);
                            renameGroup(g.id, nextName);
                          }}
                          onCancel={() => setRenaming(null)}
                        />
                      ) : (
                        <span className="nm" title={g.name}>
                          {g.name}
                        </span>
                      )}

                      <span className="ct">{allCount}</span>

                      <button
                        type="button"
                        className="lib-scatter-btn"
                        title="Convert this legacy group into a Scene node graph"
                        onClick={(e) => {
                          e.stopPropagation();
                          void openGroupAsSceneGraph(g.id, false);
                        }}
                      >
                        → Scene
                      </button>

                      <button
                        type="button"
                        className={`lib-scatter-btn${isScatteringGroup ? ' on' : ''}`}
                        disabled={allCount === 0}
                        title={
                          allCount === 0
                            ? 'Add at least 1 asset to scatter'
                            : isScatteringGroup
                              ? 'Exit scatter scene'
                              : 'Enter scatter scene'
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          if (allCount === 0) return;
                          if (isScatteringGroup) {
                            exitScatter();
                          } else {
                            if (scatterMode) exitScatter();
                            void enterScatter(g.id);
                          }
                        }}
                      >
                        Scatter
                      </button>

                      <button
                        type="button"
                        className={`iconbtn more${isMenuOpen ? ' open' : ''}`}
                        aria-label={`Options for ${g.name}`}
                        aria-haspopup="menu"
                        aria-expanded={isMenuOpen}
                        onClick={(e) => openGroupMenu(e, g.id, false)}
                      >
                        <MoreDotsSvg />
                      </button>
                    </div>

                    {visibleMembers.length > 0 && (
                      <div className="gmem">
                        {visibleMembers.map((a) => {
                          const isMemberSel = scatterMode
                            ? scatterMode.sel === a.id
                            : ed.id === a.id;

                          return (
                            <div
                              key={a.id}
                              className={`gmem-item${isMemberSel ? ' sel' : ''}`}
                              draggable={!inScatter}
                              role="button"
                              tabIndex={0}
                              title={a.name}
                              onDragStart={(e) => {
                                if (scatterMode) {
                                  e.preventDefault();
                                  return;
                                }
                                e.dataTransfer.setData('text/plain', a.id);
                                e.dataTransfer.effectAllowed = 'move';
                              }}
                              onDragEnd={() => setDragOverTarget(null)}
                              onClick={async () => {
                                if (scatterMode) {
                                  if (scatterMode.layers.has(a.id)) {
                                    scSelect(a.id);
                                  } else {
                                    exitScatter();
                                    await openGroup(g.id);
                                    await selectMember(a.id);
                                  }
                                } else if (groupMode?.group.id === g.id) {
                                  await selectMember(a.id);
                                } else {
                                  await openGroup(g.id);
                                  await selectMember(a.id);
                                }
                              }}
                              onKeyDown={(e) => {
                                if (
                                  (e.key === 'Enter' || e.key === ' ') &&
                                  e.target === e.currentTarget
                                ) {
                                  e.preventDefault();
                                  if (scatterMode) {
                                    if (scatterMode.layers.has(a.id)) scSelect(a.id);
                                    else {
                                      exitScatter();
                                      void openGroup(g.id).then(() => selectMember(a.id));
                                    }
                                  } else if (groupMode?.group.id === g.id) {
                                    void selectMember(a.id);
                                  } else {
                                    void openGroup(g.id).then(() => selectMember(a.id));
                                  }
                                }
                              }}
                            >
                              {a.thumb ? (
                                <img src={a.thumb} alt="" draggable={false} />
                              ) : (
                                <span className="ph" aria-hidden="true" />
                              )}
                              <span className="nm">{a.name}</span>
                              {!inScatter && (
                                <button
                                  type="button"
                                  className="x"
                                  aria-label={`Remove ${a.name} from ${g.name}`}
                                  title="Remove from group"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (scatterMode) return;
                                    void removeFromGroup(g.id, a.id);
                                  }}
                                >
                                  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                                    <path
                                      d="M2 2 L8 8 M8 2 L2 8"
                                      stroke="currentColor"
                                      strokeWidth="1.5"
                                      strokeLinecap="round"
                                    />
                                  </svg>
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Assets Section */}
      {showAssets && (
        <section
          id="assetsBox"
          className={`lib-sec${dragOverTarget === '__ungrouped__' ? ' drop-over' : ''}`}
          aria-label="Assets"
          onDragOver={(e) => {
            if (scatterMode) return;
            if (hasAssetDragType(e)) {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (dragOverTarget !== '__ungrouped__') setDragOverTarget('__ungrouped__');
            }
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              if (dragOverTarget === '__ungrouped__') setDragOverTarget(null);
            }
          }}
          onDrop={(e) => {
            if (scatterMode) return;
            e.preventDefault();
            setDragOverTarget(null);
            const aid = e.dataTransfer.getData('text/plain');
            const og = aid ? groupOfAsset(aid) : null;
            if (og) {
              void removeFromGroup(og.id, aid);
            }
          }}
        >
          <div className="sechd">
            <span>
              {effectiveTab === 'drafts'
                ? `Drafts (${visibleUngrouped.length})`
                : `Assets (${allNonSceneAssets.length})`}
            </span>
            <select
              className="lib-add-btn lib-add-select"
              aria-label="New asset"
              value=""
              onChange={(e) => {
                if (e.target.value) openNewAssetInStudio(e.target.value);
              }}
            >
              <option value="">+ New Asset</option>
              <option value="Modular Tree">Tree</option>
              <option value="Modular Rock">Rock</option>
              <option value="Modular Bush">Bush</option>
              <option value="Modular Grass">Grass</option>
            </select>
          </div>

          {allNonSceneAssets.length === 0 ? (
            <div className="empty">
              No assets yet. Click + New Asset to create a modular asset.
            </div>
          ) : visibleUngrouped.length === 0 ? (
            <div className="empty">No assets match your filter.</div>
          ) : (
            <div className="agrid">
              {visibleUngrouped.map((a) => {
                const isSel = scatterMode ? scatterMode.sel === a.id : ed.id === a.id;
                const isRenamingAsset = renaming?.kind === 'asset' && renaming.id === a.id;
                const isMenuOpen = assetMenu?.assetId === a.id;

                return (
                  <div
                    key={a.id}
                    className={`acard${isSel ? ' sel' : ''}`}
                    draggable={!isRenamingAsset && !inScatter}
                    role="button"
                    tabIndex={0}
                    title={a.name}
                    onDragStart={(e) => {
                      if (scatterMode) {
                        e.preventDefault();
                        return;
                      }
                      e.dataTransfer.setData('text/plain', a.id);
                      e.dataTransfer.setData('application/x-jforge-asset', a.id);
                      // "move" drops it into a group, "copy" places it on the node graph.
                      e.dataTransfer.effectAllowed = 'copyMove';
                    }}
                    onDragEnd={() => setDragOverTarget(null)}
                    onClick={() => {
                      if (isRenamingAsset) return;
                      if (scatterMode) {
                        if (scatterMode.layers.has(a.id)) {
                          scSelect(a.id);
                        } else {
                          exitScatter();
                          void clickAsset(a.id);
                        }
                      } else {
                        void clickAsset(a.id);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (
                        !isRenamingAsset &&
                        (e.key === 'Enter' || e.key === ' ') &&
                        e.target === e.currentTarget
                      ) {
                        e.preventDefault();
                        if (scatterMode) {
                          if (scatterMode.layers.has(a.id)) scSelect(a.id);
                          else {
                            exitScatter();
                            void clickAsset(a.id);
                          }
                        } else {
                          void clickAsset(a.id);
                        }
                      }
                    }}
                    onContextMenu={(e) => openAssetMenu(e, a.id, true)}
                  >
                    <div className="th">
                      {a.thumb ? (
                        <img src={a.thumb} alt={a.name} draggable={false} />
                      ) : (
                        <span className="ph">
                          <AssetPlaceholderSvg size={20} />
                        </span>
                      )}
                    </div>

                    {a.draft && (
                      <span className="badge" title="Autosaved draft: Save to library keeps it">
                        Draft
                      </span>
                    )}

                    <button
                      type="button"
                      className={`iconbtn more${isMenuOpen ? ' open' : ''}`}
                      aria-label={`Options for ${a.name}`}
                      aria-haspopup="menu"
                      aria-expanded={isMenuOpen}
                      onClick={(e) => openAssetMenu(e, a.id, false)}
                    >
                      <MoreDotsSvg />
                    </button>

                    {isRenamingAsset ? (
                      <InlineRenameInput
                        initialValue={a.name}
                        ariaLabel="Rename asset"
                        onCommit={(nextName) => {
                          setRenaming(null);
                          renameAsset(a.id, nextName);
                        }}
                        onCancel={() => setRenaming(null)}
                      />
                    ) : (
                      <div className="nm">{a.name}</div>
                    )}

                    <div className="sub">
                      {a.mode === 'nodes'
                        ? `Nodes · ${a.preset?.geoPreset || `${a.params?.geoGraph?.nodes?.length || 0} nodes`}`
                        : `${NAMES[a.mode]} · ${STYLE_LABEL[a.style]}`}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Textures Section */}
      {showTextures && (
        <section className="lib-sec" aria-label="Textures">
          <div className="sechd">
            <span>Textures ({allTextureAssets.length + allProjectTextures.length})</span>
            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
              <button
                type="button"
                className="lib-add-btn"
                title="Create a tileable texture from the current asset's texture or render"
                onClick={() => {
                  const items = collectStudioImages({ includeRender: false });
                  const byId = new Map(items.map((it) => [it.id, it.dataUrl]));
                  let dataUrl = '';
                  if (P.mode === 'tree') {
                    dataUrl =
                      ed.images.bark ||
                      byId.get('live:bark') ||
                      byId.get('live:solid-leaf') ||
                      ed.images.leaf ||
                      byId.get('live:leaf') ||
                      '';
                  } else if (P.mode === 'rock') {
                    dataUrl = ed.images.rock || byId.get('live:rock') || '';
                  } else if (P.mode === 'bush') {
                    dataUrl =
                      byId.get('live:solid-leaf') ||
                      ed.images.bark ||
                      ed.images.leaf ||
                      byId.get('live:leaf') ||
                      byId.get('live:bark') ||
                      '';
                  } else if (P.mode === 'grass') {
                    dataUrl =
                      byId.get('live:solid-grass') ||
                      ed.images.grass ||
                      byId.get('live:grass') ||
                      '';
                  }
                  if (!dataUrl) {
                    try {
                      dataUrl = makeThumb() || '';
                    } catch {
                      dataUrl = '';
                    }
                  }
                  if (!dataUrl) {
                    showInfo('No active asset texture or render available');
                    return;
                  }
                  openNewTextureFromImage(`${P.name || 'Asset'} Tex`, dataUrl);
                }}
              >
                From Asset
              </button>
              <button
                type="button"
                className="lib-add-btn"
                onClick={() => openNewTextureInStudio('Oak Bark Material', 'split')}
              >
                + New Texture
              </button>
            </div>
          </div>

          {allTextureAssets.length + allProjectTextures.length === 0 ? (
            <div className="empty">
              No procedural textures yet. Create one to build bark, stone, or floor PBR materials.
            </div>
          ) : visibleTextureAssets.length + visibleTextures.length === 0 ? (
            <div className="empty">No textures match your search.</div>
          ) : (
            <>
              {visibleTextureAssets.length > 0 && (
                <div className="agrid" style={{ marginBottom: visibleTextures.length > 0 ? 8 : 0 }}>
                  {visibleTextureAssets.map((a) => {
                    const isSel = ed.id === a.id;
                    return (
                      <div
                        key={a.id}
                        className={`acard${isSel ? ' sel' : ''}`}
                        role="button"
                        tabIndex={0}
                        title={a.name}
                        onClick={() => {
                          if (scatterMode) exitScatter();
                          void clickAsset(a.id);
                        }}
                        onKeyDown={(e) => {
                          if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
                            e.preventDefault();
                            if (scatterMode) exitScatter();
                            void clickAsset(a.id);
                          }
                        }}
                      >
                        <div className="th">
                          {a.thumb ? (
                            <img src={a.thumb} alt={a.name} draggable={false} />
                          ) : (
                            <span className="ph" aria-hidden="true">
                              <AssetPlaceholderSvg />
                            </span>
                          )}
                        </div>
                        <span className="badge tex-badge">Texture</span>
                        <div className="nm">{a.name}</div>
                        <div className="sub">Texture · {a.params?.geoGraph?.nodes?.length || 0} nodes</div>
                      </div>
                    );
                  })}
                </div>
              )}
              {visibleTextures.length > 0 && (
            <div className="tex-lib-list">
              {visibleTextures.map((tex) => {
                const isActiveGround =
                  inScatter && scatterMode?.cfg.terrain.texId === tex.id;
                const isSel = isActiveGround || tex.id === activeTextureId;

                return (
                  <div
                    key={tex.id}
                    className={`tex-lib-card${isSel ? ' sel' : ''}`}
                    draggable={!inScatter}
                    title="Drag onto a texture slot in the inspector"
                    onDragStart={(e) => {
                      e.dataTransfer.setData('application/x-jforge-texture', tex.id);
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                  >
                    <div className="tex-lib-top">
                      <div className="tex-lib-th">
                        {tex.thumb ? (
                          <img src={tex.thumb} alt={tex.name} draggable={false} />
                        ) : (
                          <span className="ph" aria-hidden="true">
                            <svg width="16" height="16" viewBox="0 0 20 20">
                              <rect
                                x="3"
                                y="3"
                                width="14"
                                height="14"
                                rx="2"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.4"
                              />
                              <path
                                d="M3 10 H17 M10 3 V17"
                                stroke="currentColor"
                                strokeWidth="1.2"
                              />
                            </svg>
                          </span>
                        )}
                      </div>
                      <div className="tex-lib-meta">
                        <div className="tex-lib-nm" title={tex.name}>
                          {tex.name}
                        </div>
                        <div className="tex-lib-sub">
                          {tex.nodes.length} {tex.nodes.length === 1 ? 'node' : 'nodes'}
                        </div>
                      </div>
                    </div>

                    <div className="tex-lib-acts">
                      {inScatter ? (
                        <button
                          type="button"
                          className={`btn sm${isActiveGround ? ' on' : ''}`}
                          title="Apply as scatter terrain ground texture"
                          onClick={() => applyScatterGroundTexture(tex.id)}
                        >
                          Ground
                        </button>
                      ) : P.mode === 'rock' ? (
                        <>
                          <button
                            type="button"
                            className="btn sm"
                            title="Apply to current rock asset"
                            onClick={() => void handleApplyTexture(tex.id, 'rock')}
                          >
                            Rock
                          </button>
                          <button
                            type="button"
                            className="btn sm"
                            title="Apply as rock moss texture"
                            onClick={() => void handleApplyTexture(tex.id, 'moss')}
                          >
                            Moss
                          </button>
                          <button
                            type="button"
                            className="btn sm"
                            title="Apply as snow texture"
                            onClick={() => void handleApplyTexture(tex.id, 'snow')}
                          >
                            Snow
                          </button>
                        </>
                      ) : P.mode === 'grass' ? (
                        isSolid() ? (
                          <button
                            type="button"
                            className="btn sm"
                            title="Apply as grass texture"
                            onClick={() => void handleApplyTexture(tex.id, 'grass')}
                          >
                            Apply Grass
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="btn sm"
                              title="Apply as grass sheet"
                              onClick={() => void handleApplyTexture(tex.id, 'grass')}
                            >
                              Grass
                            </button>
                            <button
                              type="button"
                              className="btn sm"
                              title="Apply as single card"
                              onClick={() => void handleApplyTexture(tex.id, 'card')}
                            >
                              Card
                            </button>
                          </>
                        )
                      ) : P.mode === 'bush' ? (
                        isSolid() ? (
                          <>
                            <button
                              type="button"
                              className="btn sm"
                              title="Apply as foliage texture"
                              onClick={() => void handleApplyTexture(tex.id, 'leaf')}
                            >
                              Foliage
                            </button>
                            <button
                              type="button"
                              className="btn sm"
                              title="Apply as snow texture"
                              onClick={() => void handleApplyTexture(tex.id, 'snow')}
                            >
                              Snow
                            </button>
                            <button
                              type="button"
                              className="btn sm"
                              title="Apply as fruit / blossom texture"
                              onClick={() => void handleApplyTexture(tex.id, 'fruit')}
                            >
                              Fruit
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="btn sm"
                              title="Apply as leaf sheet"
                              onClick={() => void handleApplyTexture(tex.id, 'leaf')}
                            >
                              Leaf
                            </button>
                            <button
                              type="button"
                              className="btn sm"
                              title="Apply as clump source"
                              onClick={() => void handleApplyTexture(tex.id, 'clump')}
                            >
                              Clump
                            </button>
                            <button
                              type="button"
                              className="btn sm"
                              title="Apply as single card"
                              onClick={() => void handleApplyTexture(tex.id, 'card')}
                            >
                              Card
                            </button>
                            <button
                              type="button"
                              className="btn sm"
                              title="Apply as the canopy core's leaf texture (turns the core on)"
                              onClick={() => void handleApplyTexture(tex.id, 'core')}
                            >
                              Core
                            </button>
                            <button
                              type="button"
                              className="btn sm"
                              title="Apply as snow texture"
                              onClick={() => void handleApplyTexture(tex.id, 'snow')}
                            >
                              Snow
                            </button>
                            <button
                              type="button"
                              className="btn sm"
                              title="Apply as fruit / blossom texture"
                              onClick={() => void handleApplyTexture(tex.id, 'fruit')}
                            >
                              Fruit
                            </button>
                          </>
                        )
                      ) : P.mode === 'tree' ? (
                        isSolid() ? (
                          <>
                            <button
                              type="button"
                              className="btn sm"
                              title="Apply as bark texture"
                              onClick={() => void handleApplyTexture(tex.id, 'bark')}
                            >
                              Bark
                            </button>
                            <button
                              type="button"
                              className="btn sm"
                              title="Apply as foliage texture"
                              onClick={() => void handleApplyTexture(tex.id, 'leaf')}
                            >
                              Foliage
                            </button>
                            <button
                              type="button"
                              className="btn sm"
                              title="Apply as snow texture"
                              onClick={() => void handleApplyTexture(tex.id, 'snow')}
                            >
                              Snow
                            </button>
                            <button
                              type="button"
                              className="btn sm"
                              title="Apply as fruit / blossom texture"
                              onClick={() => void handleApplyTexture(tex.id, 'fruit')}
                            >
                              Fruit
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="btn sm"
                              title="Apply as bark texture"
                              onClick={() => void handleApplyTexture(tex.id, 'bark')}
                            >
                              Bark
                            </button>
                            <button
                              type="button"
                              className="btn sm"
                              title="Apply as leaf sheet"
                              onClick={() => void handleApplyTexture(tex.id, 'leaf')}
                            >
                              Leaf
                            </button>
                            <button
                              type="button"
                              className="btn sm"
                              title="Apply as clump source"
                              onClick={() => void handleApplyTexture(tex.id, 'clump')}
                            >
                              Clump
                            </button>
                            <button
                              type="button"
                              className="btn sm"
                              title="Apply as the canopy core's leaf texture (turns the core on)"
                              onClick={() => void handleApplyTexture(tex.id, 'core')}
                            >
                              Core
                            </button>
                            <button
                              type="button"
                              className="btn sm"
                              title="Apply as snow texture"
                              onClick={() => void handleApplyTexture(tex.id, 'snow')}
                            >
                              Snow
                            </button>
                            <button
                              type="button"
                              className="btn sm"
                              title="Apply as fruit / blossom texture"
                              onClick={() => void handleApplyTexture(tex.id, 'fruit')}
                            >
                              Fruit
                            </button>
                          </>
                        )
                      ) : P.mode === 'nodes' ? (
                        <span style={{ fontSize: 10, color: 'var(--muted)', alignSelf: 'center', marginRight: 4 }}>
                          Use Texture Maker node
                        </span>
                      ) : null}

                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => openTextureMaker(tex.id)}
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        className="btn sm"
                        data-k="unreal"
                        title="Send to Unreal, or export a zip"
                        onClick={() => openTextureSend(tex.id)}
                      >
                        Unreal…
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
              )}
            </>
          )}
        </section>
      )}

      {(() => {
        void groupLibRev;
        const savedNodeGroups = loadGeoGroupLibrary(projectId).filter(
          (g) => !q || g.name.toLowerCase().includes(q)
        );
        if (savedNodeGroups.length === 0) return null;
        if (effectiveTab !== 'all' && effectiveTab !== 'assets') return null;
        return (
          <section className="lib-sec" aria-label="Reusable node groups">
            <div className="sechd">
              <span>Node Groups ({savedNodeGroups.length})</span>
            </div>
            <div className="sb-nodegroup-list">
              {savedNodeGroups.map((grp) => (
                <div
                  key={grp.id}
                  className="sb-nodegroup-row"
                  draggable
                  title="Drag into node graph or click + Add"
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-jforge-group', grp.id);
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                >
                  <span className="sb-nodegroup-dot" />
                  <div className="sb-nodegroup-meta">
                    <strong>{grp.name}</strong>
                    <small>
                      {grp.nodes.length} nodes · {grp.inputs.length}→{grp.outputs.length}
                    </small>
                  </div>
                  <div className="sb-nodegroup-acts">
                    <button
                      type="button"
                      className="btn sm"
                      title={`Insert "${grp.name}" into active graph`}
                      onClick={() => dispatchToGraph(
                        new CustomEvent('jforge:insert-geo-group', { detail: { groupId: grp.id } })
                      )}
                    >
                      + Add
                    </button>
                    <button
                      type="button"
                      className="btn sm ghost"
                      title={`Remove "${grp.name}" from project library`}
                      aria-label={`Remove ${grp.name}`}
                      onClick={() => removeGeoGroupFromLibrary(grp.id)}
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        );
      })()}

      {/* Floating Group Context Menu */}
      {groupMenu && menuGroup && (
        <div
          ref={menuRef}
          className="menu floating"
          role="menu"
          style={{
            left: menuPos ? `${menuPos.left}px` : `${groupMenu.x}px`,
            top: menuPos ? `${menuPos.top}px` : `${groupMenu.y}px`,
            visibility: menuPos ? 'visible' : 'hidden',
          }}
        >
          {groupMenu.confirmDelete ? (
            <div className="confirm">
              <span>Delete &ldquo;{menuGroup.name}&rdquo;? Assets stay ungrouped.</span>
              <div>
                <button
                  type="button"
                  className="btn sm danger-outline"
                  onClick={() => {
                    const gid = menuGroup.id;
                    setGroupMenu(null);
                    void deleteGroup(gid);
                  }}
                >
                  Delete
                </button>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() =>
                    setGroupMenu((prev) => (prev ? { ...prev, confirmDelete: false } : null))
                  }
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const gid = menuGroup.id;
                  setGroupMenu(null);
                  if (scatterMode) exitScatter();
                  void openGroup(gid);
                }}
              >
                Open
              </button>

              <button
                type="button"
                role="menuitem"
                disabled={menuGroup.members.length === 0}
                onClick={() => {
                  const gid = menuGroup.id;
                  setGroupMenu(null);
                  if (scatterMode) exitScatter();
                  void enterScatter(gid);
                }}
              >
                Scatter
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const gid = menuGroup.id;
                  setGroupMenu(null);
                  setRenaming({ kind: 'group', id: gid });
                }}
              >
                Rename
              </button>

              <hr />

              <button
                type="button"
                role="menuitem"
                className="danger"
                onClick={() =>
                  setGroupMenu((prev) => (prev ? { ...prev, confirmDelete: true } : null))
                }
              >
                Delete
              </button>
            </>
          )}
        </div>
      )}

      {/* Floating Asset Context Menu */}
      {assetMenu && menuAsset && (
        <div
          ref={menuRef}
          className="menu floating"
          role="menu"
          style={{
            left: menuPos ? `${menuPos.left}px` : `${assetMenu.x}px`,
            top: menuPos ? `${menuPos.top}px` : `${assetMenu.y}px`,
            visibility: menuPos ? 'visible' : 'hidden',
          }}
        >
          {assetMenu.confirmDelete ? (
            <div className="confirm">
              <span>Delete &ldquo;{menuAsset.name}&rdquo; from the library?</span>
              <div>
                <button
                  type="button"
                  className="btn sm danger-outline"
                  onClick={() => {
                    const aid = menuAsset.id;
                    setAssetMenu(null);
                    void deleteAsset(aid);
                  }}
                >
                  Delete
                </button>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() =>
                    setAssetMenu((prev) => (prev ? { ...prev, confirmDelete: false } : null))
                  }
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <>
              {menuAsset.draft && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const aid = menuAsset.id;
                    setAssetMenu(null);
                    keepDraft(aid);
                  }}
                >
                  Save to library
                </button>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const aid = menuAsset.id;
                  setAssetMenu(null);
                  setRenaming({ kind: 'asset', id: aid });
                }}
              >
                Rename
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const aid = menuAsset.id;
                  setAssetMenu(null);
                  duplicateAsset(aid);
                }}
              >
                Duplicate
              </button>

              <button
                type="button"
                role="menuitem"
                disabled={!openGrp || inScatter}
                title={
                  !openGrp
                    ? 'Open a group first'
                    : inScatter
                      ? 'Unavailable in scatter mode'
                      : `Move to ${openGrp.name}`
                }
                onClick={() => {
                  if (!openGrp || inScatter) return;
                  const aid = menuAsset.id;
                  const gid = openGrp.id;
                  setAssetMenu(null);
                  void addToGroup(gid, aid);
                }}
              >
                {openGrp ? `Move to "${openGrp.name}"` : 'Move to open group'}
              </button>

              <hr />

              <button
                type="button"
                role="menuitem"
                className="danger"
                onClick={() =>
                  setAssetMenu((prev) => (prev ? { ...prev, confirmDelete: true } : null))
                }
              >
                Delete
              </button>
            </>
          )}
        </div>
      )}
    </aside>
  );
};

export default StudioSidebar;
