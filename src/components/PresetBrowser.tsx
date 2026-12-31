import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BUSH_PRESETS,
  getPresetMeta,
  GRASS_PRESETS,
  PRESET_CATEGORY_ORDER,
  PRESETS,
  ROCK_PRESETS,
  scatterMode,
  setType,
  type PresetMeta,
  type PresetPack,
} from '../engine/forgeEngine';
import { GEO_TEMPLATE_NAMES, WORKSPACE_TEMPLATES, WORKSPACES, type Workspace } from '../engine/geo';
import type { ForgeMode } from '../engine/types';

export interface PresetBrowserProps {
  mode: ForgeMode;
  workspace?: Workspace;
  currentPreset: string;
  onSelect: (name: string) => void;
}

const MODE_TABS: { id: ForgeMode; label: string }[] = [
  { id: 'tree', label: 'Trees' },
  { id: 'bush', label: 'Bushes' },
  { id: 'grass', label: 'Grass' },
  { id: 'rock', label: 'Rocks' },
  { id: 'nodes', label: 'Nodes' },
];

function presetNamesFor(mode: ForgeMode): string[] {
  if (mode === 'nodes') return GEO_TEMPLATE_NAMES;
  if (mode === 'bush') return Object.keys(BUSH_PRESETS);
  if (mode === 'grass') return Object.keys(GRASS_PRESETS);
  if (mode === 'rock') return Object.keys(ROCK_PRESETS);
  return Object.keys(PRESETS);
}

const ModeGlyph: React.FC<{ mode: ForgeMode; size?: number }> = ({ mode, size = 14 }) => {
  if (mode === 'tree') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
        <path d="M8 1.5L3.5 8h2.3L3 12h10l-2.8-4h2.3L8 1.5z" fill="currentColor" opacity="0.92" />
        <rect x="7" y="12" width="2" height="3" rx="0.5" fill="currentColor" opacity="0.92" />
      </svg>
    );
  }
  if (mode === 'bush') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="5.2" cy="9.5" r="3.2" fill="currentColor" opacity="0.88" />
        <circle cx="10.8" cy="9.8" r="2.9" fill="currentColor" opacity="0.88" />
        <circle cx="8" cy="6.8" r="3.6" fill="currentColor" opacity="0.95" />
      </svg>
    );
  }
  if (mode === 'grass') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
        <path
          d="M4.5 13.5C4.5 10 3.2 7.5 2 5.5C4 7 5.2 9 6 13.5M8 13.5C8 9.2 8 6.5 8 3C8.8 6.8 9 9.5 9.2 13.5M10.8 13.5C11.2 10 12.2 7.6 14 5.8C12.8 8.2 12 10.6 11.8 13.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (mode === 'rock') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
        <path d="M2.2 11.5L4.5 5.2L9.2 3.2L13.5 6.4L13.8 12.2L8.2 13.2Z" fill="currentColor" opacity="0.92" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="4" cy="4.5" r="2" fill="currentColor" />
      <circle cx="12" cy="8" r="2" fill="currentColor" />
      <circle cx="4.5" cy="12" r="2" fill="currentColor" />
      <path d="M5.8 5.2L10.2 7.3M6.2 11.3L10.2 8.7" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
};

const GridIcon = () => (
  <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true">
    <rect x="1.5" y="1.5" width="4.4" height="4.4" rx="1" fill="none" stroke="currentColor" strokeWidth="1.3" />
    <rect x="8.1" y="1.5" width="4.4" height="4.4" rx="1" fill="none" stroke="currentColor" strokeWidth="1.3" />
    <rect x="1.5" y="8.1" width="4.4" height="4.4" rx="1" fill="none" stroke="currentColor" strokeWidth="1.3" />
    <rect x="8.1" y="8.1" width="4.4" height="4.4" rx="1" fill="none" stroke="currentColor" strokeWidth="1.3" />
  </svg>
);

const SearchIcon = () => (
  <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true">
    <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <path d="M10.4 10.4L13.6 13.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const ChevronLeft = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
    <path d="M7.5 2.5L4 6L7.5 9.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const ChevronRight = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
    <path d="M4.5 2.5L8 6L4.5 9.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const PresetBrowser: React.FC<PresetBrowserProps> = ({ mode, workspace, currentPreset, onSelect }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [pack, setPack] = useState<'all' | PresetPack>('all');
  const [category, setCategory] = useState<string>('All');

  const wrapRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const allItems = useMemo<PresetMeta[]>(() => {
    const names = workspace ? WORKSPACE_TEMPLATES[workspace] : presetNamesFor(mode);
    return names.map((name) => getPresetMeta(mode, name));
  }, [mode, workspace]);

  const currentIndex = useMemo(() => {
    const idx = allItems.findIndex((it) => it.name === currentPreset);
    return idx >= 0 ? idx : 0;
  }, [allItems, currentPreset]);

  const currentMeta = allItems[currentIndex] || getPresetMeta(mode, currentPreset);

  const packCounts = useMemo(() => {
    const counts = { all: allItems.length, ps1: 0, taiga: 0, winter: 0, classic: 0 };
    for (const it of allItems) counts[it.pack] += 1;
    return counts;
  }, [allItems]);

  const effectivePack: 'all' | PresetPack =
    mode === 'nodes'
      ? 'all'
      : pack === 'taiga' && packCounts.taiga === 0
        ? 'all'
        : pack === 'winter' && packCounts.winter === 0
          ? 'all'
          : pack === 'ps1' && packCounts.ps1 === 0
            ? 'all'
            : pack;

  const packFiltered = useMemo(
    () => (effectivePack === 'all' ? allItems : allItems.filter((it) => it.pack === effectivePack)),
    [allItems, effectivePack]
  );

  const availableCategories = useMemo(() => {
    const present = new Set(packFiltered.map((it) => it.category));
    const ordered = (PRESET_CATEGORY_ORDER[mode] || []).filter((c) => present.has(c));
    for (const c of present) if (!ordered.includes(c)) ordered.push(c);
    return ordered;
  }, [mode, packFiltered]);

  const effectiveCategory =
    category !== 'All' && availableCategories.includes(category) ? category : 'All';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const terms = q ? q.split(/\s+/).filter(Boolean) : [];
    return packFiltered.filter((it) => {
      if (effectiveCategory !== 'All' && it.category !== effectiveCategory) return false;
      if (terms.length && !terms.every((t) => it.tags.includes(t))) return false;
      return true;
    });
  }, [packFiltered, effectiveCategory, query]);

  const grouped = useMemo(() => {
    if (effectiveCategory !== 'All' || query.trim()) return null;
    const order = availableCategories;
    const buckets = new Map<string, PresetMeta[]>();
    for (const it of filtered) {
      let arr = buckets.get(it.category);
      if (!arr) {
        arr = [];
        buckets.set(it.category, arr);
      }
      arr.push(it);
    }
    return order
      .map((cat) => ({ category: cat, items: buckets.get(cat) || [] }))
      .filter((g) => g.items.length > 0);
  }, [filtered, effectiveCategory, query, availableCategories]);

  // Close if scatter mode turns on
  useEffect(() => {
    if (scatterMode && open) setOpen(false);
  }, [scatterMode, open]);

  // Auto-focus search on open
  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => searchRef.current?.focus(), 20);
    return () => window.clearTimeout(t);
  }, [open]);

  // Keep active preset card visible inside the browser body
  useEffect(() => {
    if (!open || !bodyRef.current) return;
    const act = bodyRef.current.querySelector('.pb-card.on') as HTMLElement | null;
    if (act) act.scrollIntoView({ block: 'nearest' });
  }, [open, currentPreset, mode]);

  const stepPreset = (dir: 1 | -1, pool: PresetMeta[] = allItems) => {
    if (!pool.length) return;
    const idx = pool.findIndex((it) => it.name === currentPreset);
    const nextIdx = idx < 0 ? 0 : (idx + dir + pool.length) % pool.length;
    onSelect(pool[nextIdx].name);
  };

  const pickRandom = () => {
    const pool = filtered.length ? filtered : allItems;
    if (!pool.length) return;
    if (pool.length === 1) {
      onSelect(pool[0].name);
      return;
    }
    let next = pool[Math.floor(Math.random() * pool.length)];
    if (next.name === currentPreset) {
      const idx = pool.indexOf(next);
      next = pool[(idx + 1) % pool.length];
    }
    onSelect(next.name);
  };

  // Outside click and keyboard navigation while drawer is open
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (drawerRef.current?.contains(target)) return;
      if (wrapRef.current?.contains(target)) return;
      if (target.closest('#top')) return;
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        return;
      }
      const target = e.target as HTMLElement | null;
      const inSearchWithText =
        target === searchRef.current && Boolean((target as HTMLInputElement)?.value.length);
      if (e.key === 'ArrowDown' || (e.key === 'ArrowRight' && !inSearchWithText)) {
        if (filtered.length) {
          e.preventDefault();
          stepPreset(1, filtered);
        }
      } else if (e.key === 'ArrowUp' || (e.key === 'ArrowLeft' && !inSearchWithText)) {
        if (filtered.length) {
          e.preventDefault();
          stepPreset(-1, filtered);
        }
      }
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, filtered, currentPreset]);

  const handleModeTab = (nextMode: ForgeMode) => {
    if (nextMode === mode) return;
    setCategory('All');
    if (nextMode === 'nodes') setPack('all');
    setType(nextMode);
  };

  const renderCard = (it: PresetMeta) => {
    const active = it.name === currentPreset;
    const showStylePill =
      it.pack === 'ps1' && (mode === 'bush' || mode === 'grass') && it.renderStyle;
    return (
      <button
        key={it.name}
        type="button"
        className={`pb-card${active ? ' on' : ''}`}
        data-preset={it.name}
        title={it.name}
        onClick={() => onSelect(it.name)}
        onDoubleClick={() => {
          onSelect(it.name);
          setOpen(false);
        }}
      >
        <span
          className="pb-swatch"
          style={{ background: `linear-gradient(135deg, ${it.swatches[0]} 50%, ${it.swatches[1]} 50%)` }}
        >
          <span className="pb-glyph">
            <ModeGlyph mode={mode} size={14} />
          </span>
        </span>
        <span className="pb-card-txt">
          <span className="pb-card-nm">{it.displayName}</span>
          {(it.pack === 'ps1' || it.pack === 'taiga' || it.pack === 'winter' || showStylePill) && (
            <span className="pb-card-meta">
              {it.pack === 'ps1' && <span className="pb-badge ps1">PS1</span>}
              {it.pack === 'taiga' && <span className="pb-badge taiga">Taiga</span>}
              {it.pack === 'winter' && <span className="pb-badge winter">Winter</span>}
              {showStylePill && (
                <span className="pb-badge style">
                  {it.renderStyle === 'lowpoly' ? 'Low poly' : 'Cards'}
                </span>
              )}
            </span>
          )}
        </span>
      </button>
    );
  };

  const drawer =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={drawerRef}
            className="pb-drawer"
            role="dialog"
            aria-label="Preset Browser"
          >
            <div className="pb-drawer-hdr">
              <div className="pb-drawer-title">
                <span>{workspace ? WORKSPACES[workspace].label + ' templates' : 'Presets'}</span>
                <span className="pb-total-badge">{allItems.length}</span>
              </div>
              <button
                type="button"
                className="iconbtn"
                aria-label="Close preset browser"
                onClick={() => setOpen(false)}
              >
                ×
              </button>
            </div>

            {!workspace && <div className="pb-modes" role="tablist" aria-label="Preset mode">
              {MODE_TABS.map((tab) => {
                const count = presetNamesFor(tab.id).length;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={mode === tab.id}
                    className={mode === tab.id ? 'on' : ''}
                    onClick={() => handleModeTab(tab.id)}
                  >
                    <span>{tab.label}</span>
                    <small>{count}</small>
                  </button>
                );
              })}
            </div>}

            <label className="pb-search">
              <SearchIcon />
              <input
                ref={searchRef}
                type="search"
                placeholder={`Search ${allItems.length} presets (name, biome, style)…`}
                aria-label="Search presets"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== 'Escape' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') {
                    e.stopPropagation();
                  }
                }}
              />
              {query && (
                <button
                  type="button"
                  className="pb-clear"
                  aria-label="Clear search"
                  onClick={() => {
                    setQuery('');
                    searchRef.current?.focus();
                  }}
                >
                  ×
                </button>
              )}
            </label>

            {mode !== 'nodes' && (
              <div className="pb-packs" role="group" aria-label="Style pack">
                <button
                  type="button"
                  className={effectivePack === 'all' ? 'on' : ''}
                  onClick={() => {
                    setPack('all');
                    setCategory('All');
                  }}
                >
                  All <small>{packCounts.all}</small>
                </button>
                {packCounts.ps1 > 0 && (
                  <button
                    type="button"
                    className={`ps1${effectivePack === 'ps1' ? ' on' : ''}`}
                    onClick={() => {
                      setPack('ps1');
                      setCategory('All');
                    }}
                  >
                    PS1 <small>{packCounts.ps1}</small>
                  </button>
                )}
                {packCounts.taiga > 0 && (
                  <button
                    type="button"
                    className={`taiga${effectivePack === 'taiga' ? ' on' : ''}`}
                    onClick={() => {
                      setPack('taiga');
                      setCategory('All');
                    }}
                  >
                    Taiga <small>{packCounts.taiga}</small>
                  </button>
                )}
                {packCounts.winter > 0 && (
                  <button
                    type="button"
                    className={`winter${effectivePack === 'winter' ? ' on' : ''}`}
                    onClick={() => {
                      setPack('winter');
                      setCategory('All');
                    }}
                  >
                    Winter <small>{packCounts.winter}</small>
                  </button>
                )}
                <button
                  type="button"
                  className={effectivePack === 'classic' ? 'on' : ''}
                  onClick={() => {
                    setPack('classic');
                    setCategory('All');
                  }}
                >
                  Classic <small>{packCounts.classic}</small>
                </button>
              </div>
            )}

            {availableCategories.length > 1 && (
              <div className="pb-cats" role="group" aria-label="Category filter">
                <button
                  type="button"
                  className={effectiveCategory === 'All' ? 'on' : ''}
                  onClick={() => setCategory('All')}
                >
                  All
                </button>
                {availableCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={effectiveCategory === cat ? 'on' : ''}
                    onClick={() => setCategory(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}

            <div className="pb-body" ref={bodyRef}>
              {filtered.length === 0 ? (
                <div className="pb-empty">
                  <p>No presets match &ldquo;{query.trim()}&rdquo;.</p>
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => {
                      setQuery('');
                      setPack('all');
                      setCategory('All');
                    }}
                  >
                    Clear filters
                  </button>
                </div>
              ) : grouped ? (
                grouped.map((g) => (
                  <section key={g.category} className="pb-group">
                    <h4 className="pb-group-hdr">
                      <span>{g.category}</span>
                      <small>{g.items.length}</small>
                    </h4>
                    <div className="pb-grid">{g.items.map(renderCard)}</div>
                  </section>
                ))
              ) : (
                <div className="pb-grid">{filtered.map(renderCard)}</div>
              )}
            </div>

            <div className="pb-foot">
              <span className="pb-foot-count">
                Showing {filtered.length} of {allItems.length}
              </span>
              <div className="pb-foot-btns">
                <button
                  type="button"
                  className="iconbtn pb-step"
                  title="Previous preset"
                  aria-label="Previous filtered preset"
                  disabled={!filtered.length}
                  onClick={() => stepPreset(-1, filtered)}
                >
                  <ChevronLeft />
                </button>
                <button
                  type="button"
                  className="iconbtn pb-step"
                  title="Next preset"
                  aria-label="Next filtered preset"
                  disabled={!filtered.length}
                  onClick={() => stepPreset(1, filtered)}
                >
                  <ChevronRight />
                </button>
                <button
                  type="button"
                  className="btn sm"
                  disabled={!filtered.length}
                  onClick={pickRandom}
                >
                  Random
                </button>
                <button
                  type="button"
                  className="btn sm accent"
                  onClick={() => setOpen(false)}
                >
                  Done
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div className="pb-wrap" id="presetWrap" ref={wrapRef}>
      <div className="pb-head-row">
        <span className="lbl">Preset</span>
        <div className="pb-head-actions">
          <span className="pb-counter">
            {currentIndex + 1} / {allItems.length}
          </span>
          <button
            type="button"
            className="iconbtn pb-step"
            title="Previous preset"
            aria-label="Previous preset"
            onClick={() => stepPreset(-1)}
          >
            <ChevronLeft />
          </button>
          <button
            type="button"
            className="iconbtn pb-step"
            title="Next preset"
            aria-label="Next preset"
            onClick={() => stepPreset(1)}
          >
            <ChevronRight />
          </button>
        </div>
      </div>

      <button
        type="button"
        id="presetSel"
        className={`pb-trigger${open ? ' open' : ''}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={`${currentMeta.name} — Click to browse all ${allItems.length} presets`}
        onClick={() => setOpen((v) => !v)}
      >
        <span
          className="pb-trigger-swatch"
          style={{
            background: `linear-gradient(135deg, ${currentMeta.swatches[0]} 50%, ${currentMeta.swatches[1]} 50%)`,
          }}
        />
        <span className="pb-trigger-name">{currentMeta.displayName}</span>
        {currentMeta.pack === 'ps1' && <span className="pb-badge ps1">PS1</span>}
        {currentMeta.pack === 'taiga' && <span className="pb-badge taiga">Taiga</span>}
        {currentMeta.pack === 'winter' && <span className="pb-badge winter">Winter</span>}
        <span className="pb-trigger-icon">
          <GridIcon />
        </span>
      </button>

      {drawer}
    </div>
  );
};
