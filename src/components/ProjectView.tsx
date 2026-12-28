import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  addToGroup,
  BIOMES,
  createGroup,
  deleteAsset,
  deleteGroup,
  deleteTexture,
  duplicateAsset,
  duplicateTexture,
  ed,
  exportProject,
  groupOfAsset,
  isSceneAsset,
  isTextureAsset,
  keepDraft,
  lib,
  NAMES,
  removeFromGroup,
  renameAsset,
  renameGroup,
  renameProject,
  renameTexture,
  STYLE_LABEL,
} from '../engine/forgeEngine';
import { KitsPanel } from './KitsPanel';
import type { AssetRecord, GroupRecord, TextureGraphRecord } from '../engine/types';
import { useForgeStore } from '../store/useForgeStore';

type RenameTarget =
  | { kind: 'project'; id: string }
  | { kind: 'group'; id: string }
  | { kind: 'asset'; id: string }
  | { kind: 'texture'; id: string }
  | null;

interface AssetMenuState {
  assetId: string;
  groupId: string | null;
  x: number;
  y: number;
  confirmDelete: boolean;
  showMoveSub: boolean;
  moveSubPinned: boolean;
}

interface TextureMenuState {
  textureId: string;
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

function InlineRenameInput({ initialValue, ariaLabel, onCommit, onCancel }: InlineRenameInputProps) {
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

export const ProjectView: React.FC = () => {
  useForgeStore((s) => s.version);
  const setScreen = useForgeStore((s) => s.setScreen);
  const activeTextureId = useForgeStore((s) => s.activeTextureId);
  const openAssetInStudio = useForgeStore((s) => s.openAssetInStudio);
  const openNewAssetInStudio = useForgeStore((s) => s.openNewAssetInStudio);
  const openGroupInStudio = useForgeStore((s) => s.openGroupInStudio);
  const openNewSceneInStudio = useForgeStore((s) => s.openNewSceneInStudio);
  const openNewTextureInStudio = useForgeStore((s) => s.openNewTextureInStudio);
  const openBiomeSceneInStudio = useForgeStore((s) => s.openBiomeSceneInStudio);
  const openGroupAsSceneGraph = useForgeStore((s) => s.openGroupAsSceneGraph);
  const openTextureMaker = useForgeStore((s) => s.openTextureMaker);
  const openTextureSend = useForgeStore((s) => s.openTextureSend);
  const openGeoNodes = useForgeStore((s) => s.openGeoNodes);

  const [biomeMenu, setBiomeMenu] = useState<'biome' | 'export' | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'drafts'>('all');
  const [renaming, setRenaming] = useState<RenameTarget>(null);
  const [confirmDeleteGroupId, setConfirmDeleteGroupId] = useState<string | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null); // group id or '__ungrouped__'
  const [assetMenu, setAssetMenu] = useState<AssetMenuState | null>(null);
  const [textureMenu, setTextureMenu] = useState<TextureMenuState | null>(null);
  const [menuPos, setMenuPos] = useState<{
    left: number;
    top: number;
    flipSub: boolean;
    inlineSub: boolean;
  } | null>(null);
  const [subMenuTop, setSubMenuTop] = useState<number | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const subMenuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const coords = assetMenu ?? textureMenu;
    if (!coords || !menuRef.current) {
      setMenuPos(null);
      return;
    }
    const rect = menuRef.current.getBoundingClientRect();
    const pad = 8;
    const left = Math.max(pad, Math.min(window.innerWidth - rect.width - pad, coords.x));
    const top = Math.max(pad, Math.min(window.innerHeight - rect.height - pad, coords.y));
    const fitsRight = left + rect.width + 180 <= window.innerWidth - pad;
    const fitsLeft = left - 180 >= pad;
    const flipSub = !fitsRight && fitsLeft;
    const inlineSub = !fitsRight && !fitsLeft;
    setMenuPos((prev) =>
      prev &&
      prev.left === left &&
      prev.top === top &&
      prev.flipSub === flipSub &&
      prev.inlineSub === inlineSub
        ? prev
        : { left, top, flipSub, inlineSub }
    );
  }, [
    assetMenu?.assetId,
    assetMenu?.groupId,
    assetMenu?.x,
    assetMenu?.y,
    assetMenu?.confirmDelete,
    assetMenu?.showMoveSub,
    textureMenu?.textureId,
    textureMenu?.x,
    textureMenu?.y,
    textureMenu?.confirmDelete,
  ]);

  useLayoutEffect(() => {
    if (!assetMenu?.showMoveSub || !subMenuRef.current || menuPos?.inlineSub) {
      setSubMenuTop(null);
      return;
    }
    const subEl = subMenuRef.current;
    const wrapEl = subEl.parentElement;
    if (!wrapEl) return;
    const wrapRect = wrapEl.getBoundingClientRect();
    const subRect = subEl.getBoundingClientRect();
    const pad = 8;
    const defaultTop = wrapRect.top - 4;
    const clampedViewportTop = Math.max(
      pad,
      Math.min(window.innerHeight - subRect.height - pad, defaultTop)
    );
    setSubMenuTop(clampedViewportTop - wrapRect.top);
  }, [assetMenu?.showMoveSub, menuPos, assetMenu?.assetId, assetMenu?.groupId]);

  useEffect(() => {
    if (!assetMenu && !textureMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setAssetMenu(null);
        setTextureMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAssetMenu(null);
        setTextureMenu(null);
      }
    };
    const onScroll = (e: Event) => {
      if (menuRef.current && menuRef.current.contains(e.target as Node)) return;
      setAssetMenu(null);
      setTextureMenu(null);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [assetMenu, textureMenu]);

  const project = lib.projects.get(lib.projectId) ?? [...lib.projects.values()][0];
  const projectId = project ? project.id : 'default';
  const projectName = project ? project.name : 'Default project';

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
  const effectiveFilter = nDrafts > 0 ? filter : 'all';
  const q = query.trim().toLowerCase();

  const matchesAsset = (a: AssetRecord) => {
    if (effectiveFilter === 'drafts' && !a.draft) return false;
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
        if (effectiveFilter === 'drafts' && !a.draft) return false;
        if (!q) return true;
        return groupMatches || `${a.name} ${NAMES[a.mode]} ${STYLE_LABEL[a.style]}`.toLowerCase().includes(q);
      });
      const show =
        (!q && effectiveFilter === 'all') ||
        (effectiveFilter === 'all' && groupMatches) ||
        visibleMembers.length > 0;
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

  const handleNewGroup = () => {
    setAssetMenu(null);
    setTextureMenu(null);
    const gid = createGroup('New group');
    setRenaming({ kind: 'group', id: gid });
  };

  const openAssetMenu = (
    e: React.MouseEvent<HTMLElement>,
    assetId: string,
    groupId: string | null,
    fromContext = false
  ) => {
    e.stopPropagation();
    setTextureMenu(null);
    if (fromContext) {
      e.preventDefault();
      setAssetMenu({
        assetId,
        groupId,
        x: e.clientX,
        y: e.clientY,
        confirmDelete: false,
        showMoveSub: false,
        moveSubPinned: false,
      });
    } else {
      const rect = e.currentTarget.getBoundingClientRect();
      setAssetMenu({
        assetId,
        groupId,
        x: rect.left,
        y: rect.bottom + 4,
        confirmDelete: false,
        showMoveSub: false,
        moveSubPinned: false,
      });
    }
  };

  const openTextureMenu = (
    e: React.MouseEvent<HTMLElement>,
    textureId: string,
    fromContext = false
  ) => {
    e.stopPropagation();
    setAssetMenu(null);
    if (fromContext) {
      e.preventDefault();
      setTextureMenu({
        textureId,
        x: e.clientX,
        y: e.clientY,
        confirmDelete: false,
      });
    } else {
      const rect = e.currentTarget.getBoundingClientRect();
      setTextureMenu({
        textureId,
        x: rect.left,
        y: rect.bottom + 4,
        confirmDelete: false,
      });
    }
  };

  const renderAssetCard = (a: AssetRecord, groupId: string | null) => {
    const isRenamingAsset = renaming?.kind === 'asset' && renaming.id === a.id;
    const isMenuOpen = assetMenu?.assetId === a.id && assetMenu?.groupId === groupId;

    return (
      <div
        key={`${groupId || 'ungrouped'}-${a.id}`}
        className={`asset-card-lg${a.id === ed.id ? ' sel' : ''}`}
        draggable={!isRenamingAsset}
        role="button"
        tabIndex={0}
        title={a.name}
        onDragStart={(e) => {
          e.dataTransfer.setData('text/plain', a.id);
          e.dataTransfer.effectAllowed = 'move';
        }}
        onDragEnd={() => setDragOverTarget(null)}
        onClick={() => {
          if (!isRenamingAsset) void openAssetInStudio(a.id);
        }}
        onKeyDown={(e) => {
          if (!isRenamingAsset && (e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
            e.preventDefault();
            void openAssetInStudio(a.id);
          }
        }}
        onContextMenu={(e) => openAssetMenu(e, a.id, groupId, true)}
      >
        <div className="th">
          {a.thumb ? (
            <img src={a.thumb} alt={a.name} draggable={false} />
          ) : (
            <span className="ph" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 20 20">
                <path
                  d="M10 2 L17 9 L13 16 H7 L3 9 Z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
                <path d="M10 16 V19" stroke="currentColor" strokeWidth="1.4" />
              </svg>
            </span>
          )}
        </div>

        {isSceneAsset(a) ? (
          <span className="badge scene-badge" title="Scene graph">
            Scene
          </span>
        ) : isTextureAsset(a) ? (
          <span className="badge tex-badge" title="Procedural PBR texture graph">
            Texture
          </span>
        ) : (
          a.draft && (
            <span className="badge" title="Autosaved draft: Save to library keeps it">
              Draft
            </span>
          )
        )}

        {groupId && (
          <button
            type="button"
            className="iconbtn remove-btn"
            aria-label={`Remove ${a.name} from group`}
            title="Remove from group"
            onClick={(e) => {
              e.stopPropagation();
              void removeFromGroup(groupId, a.id);
            }}
          >
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
              <path d="M2 2 L8 8 M8 2 L2 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        )}

        <button
          type="button"
          className={`iconbtn more${isMenuOpen ? ' open' : ''}`}
          aria-label={`Options for ${a.name}`}
          aria-haspopup="menu"
          aria-expanded={isMenuOpen}
          onClick={(e) => openAssetMenu(e, a.id, groupId, false)}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <circle cx="3" cy="7" r="1.2" fill="currentColor" />
            <circle cx="7" cy="7" r="1.2" fill="currentColor" />
            <circle cx="11" cy="7" r="1.2" fill="currentColor" />
          </svg>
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
          {isSceneAsset(a)
            ? `Scene · ${a.params?.geoGraph?.nodes?.length || 0} nodes`
            : isTextureAsset(a)
              ? `Texture · ${a.params?.geoGraph?.nodes?.length || 0} nodes`
              : a.mode === 'nodes'
                ? `Nodes · ${a.preset?.geoPreset || `${a.params?.geoGraph?.nodes?.length || 0} nodes`}`
                : `${NAMES[a.mode]} · ${STYLE_LABEL[a.style]}`}
        </div>
      </div>
    );
  };

  const renderTextureCard = (tex: TextureGraphRecord) => {
    const isRenamingTex = renaming?.kind === 'texture' && renaming.id === tex.id;
    const isMenuOpen = textureMenu?.textureId === tex.id;

    return (
      <div
        key={tex.id}
        className={`asset-card-lg${tex.id === activeTextureId ? ' sel' : ''}`}
        role="button"
        tabIndex={0}
        title={tex.name}
        onClick={() => {
          if (!isRenamingTex) openTextureMaker(tex.id);
        }}
        onKeyDown={(e) => {
          if (!isRenamingTex && (e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
            e.preventDefault();
            openTextureMaker(tex.id);
          }
        }}
        onContextMenu={(e) => openTextureMenu(e, tex.id, true)}
      >
        <div className="th">
          {tex.thumb ? (
            <img src={tex.thumb} alt={tex.name} draggable={false} />
          ) : (
            <span className="ph" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 20 20">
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

        <button
          type="button"
          className={`iconbtn more${isMenuOpen ? ' open' : ''}`}
          aria-label={`Options for ${tex.name}`}
          aria-haspopup="menu"
          aria-expanded={isMenuOpen}
          onClick={(e) => openTextureMenu(e, tex.id, false)}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <circle cx="3" cy="7" r="1.2" fill="currentColor" />
            <circle cx="7" cy="7" r="1.2" fill="currentColor" />
            <circle cx="11" cy="7" r="1.2" fill="currentColor" />
          </svg>
        </button>

        {isRenamingTex ? (
          <InlineRenameInput
            initialValue={tex.name}
            ariaLabel="Rename texture"
            onCommit={(nextName) => {
              setRenaming(null);
              renameTexture(tex.id, nextName);
            }}
            onCancel={() => setRenaming(null)}
          />
        ) : (
          <div className="nm">{tex.name}</div>
        )}

        <div className="sub">
          {tex.nodes.length} nodes · Material
        </div>
      </div>
    );
  };

  const menuAsset = assetMenu ? lib.assets.get(assetMenu.assetId) : undefined;
  const menuTexture = textureMenu ? lib.textures.get(textureMenu.textureId) : undefined;
  const moveTargets = assetMenu
    ? projGroups.filter((g) => g.id !== assetMenu.groupId)
    : [];

  return (
    <div className="screen-project">
      <header className="proj-top">
        <button type="button" className="btn sm ghost" onClick={() => setScreen('welcome')}>
          ← Projects
        </button>

        {renaming?.kind === 'project' && renaming.id === projectId ? (
          <InlineRenameInput
            initialValue={projectName}
            ariaLabel="Rename project"
            onCommit={(nextName) => {
              setRenaming(null);
              renameProject(projectId, nextName);
            }}
            onCancel={() => setRenaming(null)}
          />
        ) : (
          <button
            type="button"
            className="title-btn"
            title="Click to rename project"
            onClick={() => setRenaming({ kind: 'project', id: projectId })}
          >
            {projectName}
          </button>
        )}

        <div className="grow" />

        {nDrafts > 0 && (
          <div className="chips" role="group" aria-label="Filter assets">
            <button
              type="button"
              className={effectiveFilter === 'all' ? 'on' : ''}
              onClick={() => setFilter('all')}
            >
              All · {allProjectAssets.length}
            </button>
            <button
              type="button"
              className={effectiveFilter === 'drafts' ? 'on' : ''}
              onClick={() => setFilter('drafts')}
            >
              Drafts · {nDrafts}
            </button>
          </div>
        )}

        <label className="search">
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <circle cx="6" cy="6" r="4.5" fill="none" stroke="#9AA0A8" strokeWidth="1.4" />
            <path d="M9.5 9.5 L13 13" stroke="#9AA0A8" strokeWidth="1.4" />
          </svg>
          <input
            type="search"
            placeholder="Search scenes, assets & textures"
            aria-label="Search scenes, assets & textures"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>

        <div className="tb-menu">
          <button type="button" className="btn sm" id="btnBiome" onClick={() => setBiomeMenu(biomeMenu === 'biome' ? null : 'biome')}>
            + Biome
          </button>
          {biomeMenu === 'biome' && (
            <div className="menu tb-pop" id="biomeMenu" role="menu" onMouseLeave={() => setBiomeMenu(null)}>
              {BIOMES.map((b) => (
                <button
                  key={b.key}
                  type="button"
                  role="menuitem"
                  data-biome={b.key}
                  onClick={async () => {
                    setBiomeMenu(null);
                    await openBiomeSceneInStudio(b.key);
                  }}
                >
                  <span>
                    {b.label}
                    <small>{b.blurb}</small>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="tb-menu">
          <button type="button" className="btn sm" id="btnExportProject" onClick={() => setBiomeMenu(biomeMenu === 'export' ? null : 'export')}>
            Export project
          </button>
          {biomeMenu === 'export' && (
            <div className="menu tb-pop" id="exportProjectMenu" role="menu" onMouseLeave={() => setBiomeMenu(null)}>
              <button type="button" role="menuitem" onClick={() => { setBiomeMenu(null); void exportProject('glb'); }}>
                <span>All assets as GLB (.zip)<small>One folder per group, GLB per LOD</small></span>
              </button>
              <button type="button" role="menuitem" onClick={() => { setBiomeMenu(null); void exportProject('godot'); }}>
                <span>All assets for Godot (.zip)<small>Scene per asset, LODs, wind shader</small></span>
              </button>
            </div>
          )}
        </div>
        <button
          type="button"
          className="btn sm"
          onClick={() => {
            setAssetMenu(null);
            setTextureMenu(null);
            openNewSceneInStudio('Forest Scene', 'split');
          }}
        >
          + New Scene
        </button>
        <button
          type="button"
          className="btn sm"
          onClick={() => {
            setAssetMenu(null);
            setTextureMenu(null);
            openNewTextureInStudio('Oak Bark Material', 'split');
          }}
        >
          + New Texture
        </button>
        <button type="button" className="btn sm accent" onClick={() => openNewAssetInStudio('Modular Tree')}>
          + New Asset
        </button>
      </header>

      <div className="proj-body">
        <div className="proj-body-inner">
          {/* Scenes */}
          <section className="group-section">
            <div className="gs-hdr">
              <div className="gs-title">
                <span>Scenes</span>
                <span className="gs-count">{allScenes.length}</span>
              </div>
              <div className="gs-actions">
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => openNewSceneInStudio('Forest Scene', 'split')}
                >
                  + New Scene
                </button>
              </div>
            </div>

            {allScenes.length === 0 ? (
              <div className="empty">
                No scenes yet. Click <b>+ New Scene</b> or <b>+ Biome</b> to compose terrain, scatter layers, and climate as a node graph.
              </div>
            ) : visibleScenes.length === 0 ? (
              <div className="empty">No scenes match your current filter.</div>
            ) : (
              <div className="asset-grid-lg">
                {visibleScenes.map((a) => renderAssetCard(a, null))}
              </div>
            )}
          </section>

          {/* Legacy Groups (shown only when groups exist) */}
          {projGroups.length > 0 &&
            groupEntries.map(({ group: g, allCount, visibleMembers }) => {
              const isRenamingGroup = renaming?.kind === 'group' && renaming.id === g.id;
              const isConfirmingDelete = confirmDeleteGroupId === g.id;
              const isDropOver = dragOverTarget === g.id;

              return (
                <section
                  key={g.id}
                  className={`group-section${isDropOver ? ' drop-over' : ''}`}
                  onDragOver={(e) => {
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
                    e.preventDefault();
                    setDragOverTarget(null);
                    const assetId = e.dataTransfer.getData('text/plain');
                    if (assetId && lib.assets.has(assetId)) {
                      void addToGroup(g.id, assetId);
                    }
                  }}
                >
                  <div className="gs-hdr">
                    <div
                      className="gs-title"
                      onDoubleClick={() => setRenaming({ kind: 'group', id: g.id })}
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
                        <span>{g.name}</span>
                      )}
                      <span className="gs-count">
                        {allCount} {allCount === 1 ? 'asset' : 'assets'} · Legacy Group
                      </span>
                    </div>

                    <div className="gs-actions">
                      <button
                        type="button"
                        className="btn sm accent"
                        onClick={() => void openGroupAsSceneGraph(g.id, false)}
                      >
                        Scene Graph
                      </button>
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => void openGroupInStudio(g.id)}
                      >
                        Open Group
                      </button>
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => void openGroupInStudio(g.id, true)}
                      >
                        Scatter Scene
                      </button>
                      <button
                        type="button"
                        className="btn sm ghost"
                        onClick={() => setRenaming({ kind: 'group', id: g.id })}
                      >
                        Rename
                      </button>
                      {isConfirmingDelete ? (
                        <span className="gs-confirm">
                          <span>Assets stay ungrouped.</span>
                          <button
                            type="button"
                            className="btn sm danger-outline"
                            onClick={() => {
                              setConfirmDeleteGroupId(null);
                              void deleteGroup(g.id);
                            }}
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            className="btn sm"
                            onClick={() => setConfirmDeleteGroupId(null)}
                          >
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="btn sm ghost"
                          onClick={() => setConfirmDeleteGroupId(g.id)}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>

                  {visibleMembers.length === 0 ? (
                    <div className="empty">
                      {allCount === 0
                        ? 'Empty group — drag assets here or use Move to group from an asset menu.'
                        : 'No group members match your current filter.'}
                    </div>
                  ) : (
                    <div className="asset-grid-lg">
                      {visibleMembers.map((a) => renderAssetCard(a, g.id))}
                    </div>
                  )}
                </section>
              );
            })}

          {/* Assets */}
          <section
            className={`group-section${dragOverTarget === '__ungrouped__' ? ' drop-over' : ''}`}
            onDragOver={(e) => {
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
              e.preventDefault();
              setDragOverTarget(null);
              const aid = e.dataTransfer.getData('text/plain');
              const og = aid ? groupOfAsset(aid) : null;
              if (og) {
                void removeFromGroup(og.id, aid);
              }
            }}
          >
            <div className="gs-hdr">
              <div className="gs-title">
                <span>Assets</span>
                <span className="gs-count">{allNonSceneAssets.length}</span>
              </div>
              <div className="gs-actions">
                <button type="button" className="btn sm" onClick={() => openNewAssetInStudio('Modular Tree')}>
                  + New Asset
                </button>
              </div>
            </div>

            {allNonSceneAssets.length === 0 ? (
              <div className="empty">
                No assets yet. Create a new node-first asset to get started.
              </div>
            ) : visibleUngrouped.length === 0 ? (
              <div className="empty">No assets match your current filter.</div>
            ) : (
              <div className="asset-grid-lg">
                {visibleUngrouped.map((a) => renderAssetCard(a, null))}
              </div>
            )}
          </section>

          <KitsPanel variant="page" />

          {/* Textures */}
          <section className="group-section">
            <div className="gs-hdr">
              <div className="gs-title">
                <span>Textures</span>
                <span className="gs-count">{allTextureAssets.length + allProjectTextures.length}</span>
              </div>
              <div className="gs-actions">
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => {
                    setAssetMenu(null);
                    setTextureMenu(null);
                    openNewTextureInStudio('Oak Bark Material', 'split');
                  }}
                >
                  + New Texture
                </button>
              </div>
            </div>

            {allTextureAssets.length + allProjectTextures.length === 0 ? (
              <div className="empty">
                No procedural textures yet. Create a texture to build bark, stone, or floor PBR materials.
              </div>
            ) : visibleTextureAssets.length + visibleTextures.length === 0 ? (
              <div className="empty">No textures match your current search.</div>
            ) : (
              <div className="asset-grid-lg">
                {visibleTextureAssets.map((a) => renderAssetCard(a, null))}
                {visibleTextures.map((tex) => renderTextureCard(tex))}
              </div>
            )}
          </section>
        </div>
      </div>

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
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const aid = menuAsset.id;
                  setAssetMenu(null);
                  void openAssetInStudio(aid);
                }}
              >
                Open in Studio
              </button>

              {menuAsset.mode === 'nodes' && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const aid = menuAsset.id;
                    setAssetMenu(null);
                    void openGeoNodes(aid);
                  }}
                >
                  Edit Node Graph
                </button>
              )}

              {isTextureAsset(menuAsset) && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const aid = menuAsset.id;
                    setAssetMenu(null);
                    void openAssetInStudio(aid).then((ok) => ok && openTextureSend(null));
                  }}
                >
                  Send to Unreal / export…
                </button>
              )}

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

              <div
                className={`submenu-wrap${
                  assetMenu.showMoveSub && moveTargets.length > 0 ? ' open' : ''
                }${menuPos?.flipSub ? ' flip-left' : ''}`}
                onMouseEnter={() => {
                  if (moveTargets.length > 0) {
                    setAssetMenu((prev) => (prev ? { ...prev, showMoveSub: true } : null));
                  }
                }}
                onMouseLeave={() =>
                  setAssetMenu((prev) =>
                    prev ? { ...prev, showMoveSub: prev.moveSubPinned } : null
                  )
                }
                onFocus={() => {
                  if (moveTargets.length > 0) {
                    setAssetMenu((prev) => (prev ? { ...prev, showMoveSub: true } : null));
                  }
                }}
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setAssetMenu((prev) =>
                      prev ? { ...prev, showMoveSub: prev.moveSubPinned } : null
                    );
                  }
                }}
              >
                <button
                  type="button"
                  role="menuitem"
                  aria-haspopup="menu"
                  aria-expanded={assetMenu.showMoveSub && moveTargets.length > 0}
                  disabled={moveTargets.length === 0}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (moveTargets.length > 0) {
                      setAssetMenu((prev) => {
                        if (!prev) return null;
                        const nextPinned = !prev.moveSubPinned;
                        return {
                          ...prev,
                          showMoveSub: nextPinned,
                          moveSubPinned: nextPinned,
                        };
                      });
                    }
                  }}
                >
                  <span>Move to group</span>
                  <span className="sub-caret">
                    {menuPos?.inlineSub && assetMenu.showMoveSub ? '▾' : '▸'}
                  </span>
                </button>

                {assetMenu.showMoveSub && moveTargets.length > 0 && (
                  <div
                    ref={subMenuRef}
                    className={`submenu${menuPos?.inlineSub ? ' inline' : menuPos?.flipSub ? ' flip-left' : ''}`}
                    role="menu"
                    style={
                      !menuPos?.inlineSub && subMenuTop !== null
                        ? { top: `${subMenuTop}px` }
                        : undefined
                    }
                  >
                    {moveTargets.map((tg) => (
                      <button
                        key={tg.id}
                        type="button"
                        role="menuitem"
                        onClick={(e) => {
                          e.stopPropagation();
                          const aid = menuAsset.id;
                          setAssetMenu(null);
                          void addToGroup(tg.id, aid);
                        }}
                      >
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {tg.name}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {assetMenu.groupId && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const gid = assetMenu.groupId!;
                    const aid = menuAsset.id;
                    setAssetMenu(null);
                    void removeFromGroup(gid, aid);
                  }}
                >
                  Remove from group
                </button>
              )}

              <hr />

              <button
                type="button"
                role="menuitem"
                className="danger"
                onClick={() =>
                  setAssetMenu((prev) =>
                    prev
                      ? { ...prev, confirmDelete: true, showMoveSub: false, moveSubPinned: false }
                      : null
                  )
                }
              >
                Delete
              </button>
            </>
          )}
        </div>
      )}

      {textureMenu && menuTexture && (
        <div
          ref={menuRef}
          className="menu floating"
          role="menu"
          style={{
            left: menuPos ? `${menuPos.left}px` : `${textureMenu.x}px`,
            top: menuPos ? `${menuPos.top}px` : `${textureMenu.y}px`,
            visibility: menuPos ? 'visible' : 'hidden',
          }}
        >
          {textureMenu.confirmDelete ? (
            <div className="confirm">
              <span>Delete &ldquo;{menuTexture.name}&rdquo; from the library?</span>
              <div>
                <button
                  type="button"
                  className="btn sm danger-outline"
                  onClick={() => {
                    const tid = menuTexture.id;
                    setTextureMenu(null);
                    void deleteTexture(tid);
                  }}
                >
                  Delete
                </button>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() =>
                    setTextureMenu((prev) => (prev ? { ...prev, confirmDelete: false } : null))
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
                  const tid = menuTexture.id;
                  setTextureMenu(null);
                  openTextureMaker(tid);
                }}
              >
                Open in Texture Maker
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const tid = menuTexture.id;
                  setTextureMenu(null);
                  openTextureSend(tid);
                }}
              >
                Send to Unreal / export…
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const tid = menuTexture.id;
                  setTextureMenu(null);
                  setRenaming({ kind: 'texture', id: tid });
                }}
              >
                Rename
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const tid = menuTexture.id;
                  setTextureMenu(null);
                  duplicateTexture(tid);
                }}
              >
                Duplicate
              </button>

              <hr />

              <button
                type="button"
                role="menuitem"
                className="danger"
                onClick={() =>
                  setTextureMenu((prev) => (prev ? { ...prev, confirmDelete: true } : null))
                }
              >
                Delete
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};
export default ProjectView;
