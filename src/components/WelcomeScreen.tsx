import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  createProject,
  deleteProject,
  lib,
  renameProject,
} from '../engine/forgeEngine';
import type { AssetRecord, ProjectRecord, TextureGraphRecord } from '../engine/types';
import { useForgeStore } from '../store/useForgeStore';

interface ProjectMenuState {
  projectId: string;
  x: number;
  y: number;
  confirmDelete: boolean;
}

function formatRelativeDate(ts: number): string {
  if (!ts) return 'Just now';
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  const days = Math.floor(diff / 86_400_000);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  const d = new Date(ts);
  const now = new Date();
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  });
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

export const WelcomeScreen: React.FC = () => {
  // Subscribe to engine version so updates from IDB ready / mutations re-render
  useForgeStore((s) => s.version);
  const openProjectView = useForgeStore((s) => s.openProjectView);
  const openNewAssetInStudio = useForgeStore((s) => s.openNewAssetInStudio);

  const [query, setQuery] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [menu, setMenu] = useState<ProjectMenuState | null>(null);
  const [menuPos, setMenuPos] = useState<{ left: number; top: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!menu || !menuRef.current) {
      setMenuPos(null);
      return;
    }
    const rect = menuRef.current.getBoundingClientRect();
    const pad = 8;
    const left = Math.max(pad, Math.min(window.innerWidth - rect.width - pad, menu.x));
    const top = Math.max(pad, Math.min(window.innerHeight - rect.height - pad, menu.y));
    setMenuPos({ left, top });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenu(null);
      }
    };
    const onScroll = () => setMenu(null);
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [menu]);

  const allProjects = [...lib.projects.values()];
  const q = query.trim().toLowerCase();
  const filteredProjects = q
    ? allProjects.filter((p) => p.name.toLowerCase().includes(q))
    : allProjects;

  const assetsByProject = new Map<string, AssetRecord[]>();
  for (const a of lib.assets.values()) {
    const pid = a.projectId || 'default';
    let list = assetsByProject.get(pid);
    if (!list) {
      list = [];
      assetsByProject.set(pid, list);
    }
    list.push(a);
  }

  const groupCountByProject = new Map<string, number>();
  for (const g of lib.groups.values()) {
    const pid = g.projectId || 'default';
    groupCountByProject.set(pid, (groupCountByProject.get(pid) || 0) + 1);
  }

  const texturesByProject = new Map<string, TextureGraphRecord[]>();
  for (const t of lib.textures.values()) {
    const pid = t.projectId || 'default';
    let list = texturesByProject.get(pid);
    if (!list) {
      list = [];
      texturesByProject.set(pid, list);
    }
    list.push(t);
  }

  const handleNewProject = () => {
    setMenu(null);
    const id = createProject('New project');
    setRenamingId(id);
  };

  const openMenuAt = (projectId: string, x: number, y: number) => {
    setMenu({ projectId, x, y, confirmDelete: false });
  };

  const menuProject: ProjectRecord | undefined = menu ? lib.projects.get(menu.projectId) : undefined;
  const onlyOneProject = lib.projects.size <= 1;

  return (
    <div className="screen-welcome">
      <header className="welcome-hdr">
        <div className="title-wrap">
          <h1>
            <svg width="24" height="24" viewBox="0 0 20 20" aria-hidden="true">
              <path
                d="M10 2 L17 9 L13 16 H7 L3 9 Z"
                fill="none"
                stroke="#B6F36B"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <path d="M10 16 V19" stroke="#B6F36B" strokeWidth="1.6" />
            </svg>
            jForge
          </h1>
          <p>Procedural trees, bushes, grass &amp; rocks for real-time scenes</p>
        </div>

        <div className="actions">
          <label className="search">
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <circle cx="6" cy="6" r="4.5" fill="none" stroke="#9AA0A8" strokeWidth="1.4" />
              <path d="M9.5 9.5 L13 13" stroke="#9AA0A8" strokeWidth="1.4" />
            </svg>
            <input
              type="search"
              placeholder="Search projects"
              aria-label="Search projects"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <button type="button" className="btn accent" onClick={handleNewProject}>
            + New Project
          </button>
          <button type="button" className="btn" onClick={() => openNewAssetInStudio()}>
            Quick Scratchpad
          </button>
        </div>
      </header>

      {filteredProjects.length === 0 ? (
        <div className="proj-grid">
          <div className="empty" style={{ gridColumn: '1 / -1' }}>
            {q ? 'No projects match your search.' : 'No projects yet. Create one to get started.'}
          </div>
        </div>
      ) : (
        <div className="proj-grid">
          {filteredProjects.map((p) => {
            const pAssets = assetsByProject.get(p.id) || [];
            const pTextures = texturesByProject.get(p.id) || [];
            const nGroups = groupCountByProject.get(p.id) || 0;
            const nAssets = pAssets.length;
            const nTextures = pTextures.length;
            const lastUpdated = Math.max(
              pAssets.reduce((mx, a) => Math.max(mx, a.updated || a.created || 0), p.created || 0),
              pTextures.reduce((mx, t) => Math.max(mx, t.updated || t.created || 0), 0)
            );
            const assetThumbs = pAssets
              .filter((a): a is AssetRecord & { thumb: string } => Boolean(a.thumb))
              .sort((a, b) => (b.updated || b.created || 0) - (a.updated || a.created || 0))
              .map((a) => ({ id: `asset-${a.id}`, name: a.name, thumb: a.thumb }));
            const textureThumbs =
              assetThumbs.length < 4
                ? pTextures
                    .filter((t): t is TextureGraphRecord & { thumb: string } => Boolean(t.thumb))
                    .sort((a, b) => (b.updated || b.created || 0) - (a.updated || a.created || 0))
                    .map((t) => ({ id: `tex-${t.id}`, name: t.name, thumb: t.thumb }))
                : [];
            const collageItems = [...assetThumbs, ...textureThumbs].slice(0, 4);
            const isRenaming = renamingId === p.id;
            const isMenuOpen = menu?.projectId === p.id;

            return (
              <div
                key={p.id}
                className={`proj-card${p.id === lib.projectId ? ' active' : ''}`}
                role="button"
                tabIndex={0}
                onClick={() => {
                  if (!isRenaming) openProjectView(p.id);
                }}
                onKeyDown={(e) => {
                  if (!isRenaming && (e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
                    e.preventDefault();
                    openProjectView(p.id);
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  openMenuAt(p.id, e.clientX, e.clientY);
                }}
              >
                <div className="proj-collage">
                  {[0, 1, 2, 3].map((idx) => {
                    const item = collageItems[idx];
                    if (item) {
                      return (
                        <div key={item.id} className="cell">
                          <img src={item.thumb} alt={item.name} draggable={false} />
                        </div>
                      );
                    }
                    return <div key={`empty-${idx}`} className="cell empty-cell" />;
                  })}
                </div>

                <div className="meta">
                  {isRenaming ? (
                    <InlineRenameInput
                      initialValue={p.name}
                      ariaLabel="Rename project"
                      onCommit={(nextName) => {
                        setRenamingId(null);
                        renameProject(p.id, nextName);
                      }}
                      onCancel={() => setRenamingId(null)}
                    />
                  ) : (
                    <div className="nm" title={p.name}>
                      {p.name}
                    </div>
                  )}

                  <button
                    type="button"
                    className={`iconbtn more${isMenuOpen ? ' open' : ''}`}
                    aria-label={`Project options for ${p.name}`}
                    aria-haspopup="menu"
                    aria-expanded={isMenuOpen}
                    onClick={(e) => {
                      e.stopPropagation();
                      const rect = e.currentTarget.getBoundingClientRect();
                      openMenuAt(p.id, rect.left, rect.bottom + 4);
                    }}
                  >
                    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                      <circle cx="3" cy="7" r="1.2" fill="currentColor" />
                      <circle cx="7" cy="7" r="1.2" fill="currentColor" />
                      <circle cx="11" cy="7" r="1.2" fill="currentColor" />
                    </svg>
                  </button>
                </div>

                <div className="meta-sub">
                  <span className="counts">
                    {nGroups} {nGroups === 1 ? 'group' : 'groups'} · {nAssets} {nAssets === 1 ? 'asset' : 'assets'} · {nTextures} {nTextures === 1 ? 'texture' : 'textures'}
                  </span>
                  <span className="updated" title={new Date(lastUpdated).toLocaleString()}>
                    {formatRelativeDate(lastUpdated)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {menu && menuProject && (
        <div
          ref={menuRef}
          className="menu floating"
          role="menu"
          style={{
            left: menuPos ? `${menuPos.left}px` : `${menu.x}px`,
            top: menuPos ? `${menuPos.top}px` : `${menu.y}px`,
            visibility: menuPos ? 'visible' : 'hidden',
          }}
        >
          {menu.confirmDelete ? (
            <div className="confirm">
              <span>Delete &ldquo;{menuProject.name}&rdquo; and all its groups, assets &amp; textures?</span>
              <div>
                <button
                  type="button"
                  className="btn sm danger-outline"
                  onClick={() => {
                    const pid = menuProject.id;
                    setMenu(null);
                    void deleteProject(pid);
                  }}
                >
                  Delete
                </button>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => setMenu((prev) => (prev ? { ...prev, confirmDelete: false } : null))}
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
                  const pid = menuProject.id;
                  setMenu(null);
                  openProjectView(pid);
                }}
              >
                Open
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const pid = menuProject.id;
                  setMenu(null);
                  setRenamingId(pid);
                }}
              >
                Rename
              </button>
              <hr />
              <button
                type="button"
                role="menuitem"
                className="danger"
                disabled={onlyOneProject}
                title={onlyOneProject ? 'At least one project must remain' : undefined}
                onClick={() => setMenu((prev) => (prev ? { ...prev, confirmDelete: true } : null))}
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
export default WelcomeScreen;
