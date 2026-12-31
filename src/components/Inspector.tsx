import React, { useEffect, useMemo, useState } from 'react';
import {
  applyBushPreset,
  cutoutBushWarning,
  grassAtlasSize,
  switchBushToCards,
  applyGeoTemplate,
  applyGrassPreset,
  applyRockPreset,
  applyTextureToAsset,
  applyTreePreset,
  BUSH_PRESETS,
  ed,
  exportStudioTexturePack,
  getLastGeoEval,
  getSaveState,
  getTexLinks,
  unlinkTexture,
  GRASS_PRESETS,
  lib,
  NAMES,
  notify,
  P,
  PRESETS,
  promoteActiveAssetToModularGraph,
  ROCK_PRESETS,
  scatterMode,
  schedule,
  SECTIONS,
  setGeoInputValue,
  STYLE_LABEL,
  uiState,
} from '../engine/forgeEngine';
import {
  defaultMaterialInputValue,
  WORKSPACES,
  WORKSPACE_TEMPLATES,
  type GeoMaterialInputValue,
} from '../engine/geo';
import { useForgeStore } from '../store/useForgeStore';
import { GeoMaterialInputControl } from './GeoMaterialInputControl';
import { ControlRow } from './InspectorControl';
import type { TextureApplyTarget } from '../engine/types';
import { WorkspaceInspector } from './WorkspaceControls';
import { currentWorkspace } from '../store/workspaceSessions';
import { PresetBrowser } from './PresetBrowser';
import { ScatterPanel } from './ScatterPanel';
import { GraphKitSettings } from './KitSettings';
import { StudioGraphInputsTab, StudioPinnedSections, StudioSelectedNodeTab } from './StudioNodeInspector';
import { AssetOverrides } from './AssetOverrides';

const SLOT_LABEL: Record<string, string> = {
  bark: 'Bark',
  leaf: 'Leaf sheet',
  grass: 'Grass blades',
  clump: 'Clump source',
  rock: 'Rock surface',
  core: 'Canopy core',
  snow: 'Snow',
  fruit: 'Fruit / blossom',
  moss: 'Moss',
};
function slotLabelFor(slot: TextureApplyTarget): string {
  if (P.style !== 'cards') {
    if (slot === 'leaf') return 'Foliage';
    if (slot === 'grass') return 'Grass blades';
  }
  return SLOT_LABEL[slot] || slot;
}
function slotsFor(mode: string, links: Partial<Record<string, unknown>>): TextureApplyTarget[] {
  // the canopy core slot shows once the core is on (cards style, not palms)
  const core: TextureApplyTarget[] = P.cCore && P.style === 'cards' && !(mode === 'tree' && P.tKind === 'palm') ? ['core'] : [];
  const clump: TextureApplyTarget[] = P.style === 'cards' || P.clumpOn || !!links.clump ? ['clump'] : [];
  const snow: TextureApplyTarget[] = P.tSnow > 0 || !!links.snow ? ['snow'] : [];
  const fruit: TextureApplyTarget[] = !(mode === 'tree' && P.tKind === 'palm') && (P.tFruit > 0 || !!links.fruit) ? ['fruit'] : [];
  const moss: TextureApplyTarget[] = P.rMoss > 0 || !!links.moss ? ['moss'] : [];
  return mode === 'tree'
    ? ['bark', 'leaf', ...clump, ...core, ...snow, ...fruit]
    : mode === 'bush'
      ? ['leaf', ...clump, ...core, ...snow, ...fruit]
      : mode === 'grass'
        ? ['grass', ...clump]
        : mode === 'rock'
          ? ['rock', ...moss, ...snow]
          : [];
}

/** Slots that accept a texture dragged or picked from the library; a linked texture keeps updating the asset as its graph changes. */
const TextureSlots: React.FC<{ onEdit: (id: string) => void }> = ({ onEdit }) => {
  const [over, setOver] = useState<string | null>(null);
  const links = getTexLinks();
  const slots = slotsFor(P.mode, links);
  const projectTextures = [...lib.textures.values()]
    .filter((t) => (t.projectId || 'default') === (lib.projectId || 'default'))
    .sort((a, b) => a.name.localeCompare(b.name));
  if (!slots.length) return null;
  return (
    <div className="texslots" id="texSlots" aria-label="Texture slots">
      {slots.map((slot) => {
        const l = links[slot];
        const tex = l ? lib.textures.get(l.texId) : null;
        const label = slotLabelFor(slot);
        return (
          <div
            key={slot}
            className={'texslot' + (over === slot ? ' over' : '') + (tex ? ' linked' : '')}
            data-slot={slot}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('application/x-jforge-texture')) {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'copy';
                setOver(slot);
              }
            }}
            onDragLeave={() => setOver((o) => (o === slot ? null : o))}
            onDrop={(e) => {
              const id = e.dataTransfer.getData('application/x-jforge-texture');
              setOver(null);
              if (id && lib.textures.has(id)) {
                e.preventDefault();
                void applyTextureToAsset(id, slot, { link: true });
              }
            }}
          >
            <span className="slot-name">{label}</span>
            {tex ? (
              <>
                {tex.thumb && <img src={tex.thumb} alt="" />}
                <span className="slot-tex" title={tex.name}>
                  {tex.name} <em>live</em>
                </span>
                <button type="button" className="btn sm" onClick={() => onEdit(tex.id)}>
                  Edit
                </button>
                <button type="button" className="iconbtn" aria-label={`Unlink ${label} texture`} title="Stop following this texture" onClick={() => unlinkTexture(slot)}>
                  ×
                </button>
              </>
            ) : projectTextures.length > 0 ? (
              <select
                className="slot-pick"
                aria-label={`Pick ${label} texture`}
                value=""
                onChange={(e) => {
                  const id = e.target.value;
                  if (id && lib.textures.has(id)) void applyTextureToAsset(id, slot, { link: true });
                }}
              >
                <option value="">Pick or drop texture…</option>
                {projectTextures.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="slot-empty">Drop a texture here</span>
            )}
          </div>
        );
      })}
    </div>
  );
};

const ChevronSvg = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
    <path
      d="M2.5 4.5 L6 8 L9.5 4.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const Inspector: React.FC = () => {
  const [openMap, setOpenMap] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const sec of SECTIONS) {
      initial[sec.id] = Boolean(sec.open);
    }
    return initial;
  });

  const openTextureMaker = useForgeStore((s) => s.openTextureMaker);
  const openTextureSend = useForgeStore((s) => s.openTextureSend);
  const openNewTextureInMaker = useForgeStore((s) => s.openNewTextureInMaker);
  const studioViewLayout = useForgeStore((s) => s.studioViewLayout);
  const setStudioViewLayout = useForgeStore((s) => s.setStudioViewLayout);
  const selectedGeoNodeId = useForgeStore((s) => s.selectedGeoNodeId);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [selectedTexId, setSelectedTexId] = useState<string>('');
  const [inspTab, setInspTab] = useState<'asset' | 'node' | 'inputs'>('asset');

  useEffect(() => {
    setSelectedTexId('');
  }, [ed.id, P.mode]);

  useEffect(() => {
    if (studioViewLayout === 'viewport') {
      setInspTab('asset');
    } else if (P.mode === 'nodes' && selectedGeoNodeId) {
      setInspTab('node');
    }
  }, [studioViewLayout, selectedGeoNodeId, P.mode]);

  const workspace = currentWorkspace();
  const presetInfo = useMemo(() => {
    if (P.mode === 'nodes') {
      const list = WORKSPACE_TEMPLATES[workspace];
      const currentPreset = list.includes(uiState.geoPreset || '') ? uiState.geoPreset! : list[0];
      return { list, currentPreset };
    }
    const map: Record<string, Record<string, any>> = {
      rock: ROCK_PRESETS,
      bush: BUSH_PRESETS,
      grass: GRASS_PRESETS,
      tree: PRESETS,
    };
    const valMap: Record<string, string> = {
      rock: uiState.rockPreset,
      bush: uiState.bushPreset,
      grass: uiState.grassPreset,
      tree: uiState.preset,
    };
    const list = Object.keys(map[P.mode] || PRESETS);
    const currentPreset = list.includes(valMap[P.mode]) ? valMap[P.mode] : list[0];
    return { list, currentPreset };
  }, [P.mode, workspace, uiState.rockPreset, uiState.bushPreset, uiState.grassPreset, uiState.preset, uiState.geoPreset]);

  if (scatterMode) {
    return (
      <aside id="insp" aria-label="Inspector">
        <ScatterPanel />
      </aside>
    );
  }

  const grassSize = grassAtlasSize();
  const saveState = getSaveState();
  const displayName = nameDraft !== null ? nameDraft : P.name;

  const projectId = lib.projectId || 'default';
  const projectTextures = [...lib.textures.values()]
    .filter((t) => (t.projectId || 'default') === projectId)
    .sort((a, b) => (b.updated || b.created || 0) - (a.updated || a.created || 0));
  const showTextureRow =
    projectTextures.length > 0 &&
    (P.mode === 'tree' || P.mode === 'rock' || P.mode === 'grass' || P.mode === 'bush');
  const validSelectedTexId = projectTextures.some((t) => t.id === selectedTexId)
    ? selectedTexId
    : '';

  const handlePresetChange = (v: string) => {
    if (P.mode === 'nodes') applyGeoTemplate(v);
    else if (P.mode === 'tree') applyTreePreset(v);
    else if (P.mode === 'bush') applyBushPreset(v);
    else if (P.mode === 'grass') applyGrassPreset(v);
    else if (P.mode === 'rock') applyRockPreset(v);
  };

  // Compute group visibility so group headers only appear when at least one section in the group is visible
  const grpVis = new Map<string, boolean>();
  const sectionVisible = SECTIONS.map((sec) => {
    const vis = !sec.show || Boolean(sec.show());
    if (sec.group) {
      grpVis.set(sec.group, Boolean(grpVis.get(sec.group)) || vis);
    }
    return vis;
  });

  const renderedGroups = new Set<string>();
  const showNodeTabs = studioViewLayout !== 'viewport' && P.mode === 'nodes' && Boolean(P.geoGraph);
  const activeInspTab = showNodeTabs ? inspTab : 'asset';
  const selectedGeoNode =
    showNodeTabs && selectedGeoNodeId && P.geoGraph
      ? P.geoGraph.nodes.find((n) => n.id === selectedGeoNodeId) || null
      : null;

  return (
    <aside id="insp" aria-label="Inspector">
      <div className="ihead">
        <div className="nmwrap">
          <input
            id="nameInp"
            className="nm"
            type="text"
            aria-label="Asset name"
            spellCheck={false}
            value={displayName}
            onFocus={() => setNameDraft(P.name)}
            onChange={(e) => {
              const v = e.target.value;
              setNameDraft(v);
              P.name = v;
              if (ed.id) {
                const a = lib.assets.get(ed.id);
                if (a) a.name = v;
              }
              schedule();
              notify();
            }}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
            onBlur={() => {
              const trimmed = (nameDraft ?? P.name).trim();
              if (!trimmed) {
                P.name = NAMES[P.mode];
                if (ed.id) {
                  const a = lib.assets.get(ed.id);
                  if (a) a.name = P.name;
                }
                schedule();
                notify();
              }
              setNameDraft(null);
            }}
          />
          <div className="sub">
            <span id="subTxt">
              {P.mode === 'nodes'
                ? `${WORKSPACES[workspace].label} · ${uiState.geoPreset || P.name || presetInfo.currentPreset}`
                : `${NAMES[P.mode]} · ${STYLE_LABEL[P.style]} · ${presetInfo.currentPreset}`}
            </span>
            <span
              id="saved"
              className={saveState !== 'none' ? 'on' : ''}
              style={saveState === 'dirty' ? { color: 'var(--muted)' } : undefined}
            >
              {saveState === 'dirty' ? 'Saving…' : saveState === 'saved' ? 'Saved' : ''}
            </span>
          </div>
        </div>
      </div>

      {showNodeTabs && (
        <div className="insp-node-tabs" role="tablist" aria-label="Inspector mode">
          {([
            ['asset', workspace === 'materials' ? 'Material' : workspace === 'scenes' ? 'Scene' : 'Geometry'],
            ['node', 'Node'],
            ['inputs', 'Inputs'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeInspTab === id}
              className={activeInspTab === id ? 'on' : ''}
              onClick={() => setInspTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {showNodeTabs && activeInspTab === 'node' && P.geoGraph && (
        <div className="ibody">
          <StudioSelectedNodeTab graph={P.geoGraph} node={selectedGeoNode} />
          {selectedGeoNode?.data.nodeType === 'jforge_asset' && (
            <AssetOverrides graph={P.geoGraph} node={selectedGeoNode} />
          )}
        </div>
      )}

      {showNodeTabs && activeInspTab === 'inputs' && P.geoGraph && (
        <div className="ibody">
          <StudioGraphInputsTab graph={P.geoGraph} />
        </div>
      )}

      {activeInspTab === 'asset' && (
        <>
      {P.mode !== 'nodes' && (
        <div className="legacy-upgrade-banner">
          <span>
            Legacy <strong>{NAMES[P.mode]}</strong> asset
          </span>
          <button
            type="button"
            className="btn sm accent"
            onClick={() => promoteActiveAssetToModularGraph()}
          >
            Convert to Nodes
          </button>
        </div>
      )}

      {P.mode === 'nodes' && <WorkspaceInspector workspace={workspace} />}
      {P.mode === 'nodes' && (() => {
        const ch = getLastGeoEval()?.pbrChannels;
        if (!ch) return null;
        const items: [string, string][] = [];
        if (ch.albedo) items.push(['Albedo', ch.albedo]);
        if (ch.normal) items.push(['Normal', ch.normal]);
        if (ch.roughness) items.push(['Rough', ch.roughness]);
        if (ch.ao) items.push(['AO', ch.ao]);
        if (ch.height) items.push(['Height', ch.height]);
        if (items.length === 0) return null;
        return (
          <div className="insp-pbr-box" aria-label="PBR Channels">
            <div className="insp-pbr-hdr">
              <span>PBR Channels</span>
              <button
                type="button"
                className="btn sm"
                onClick={() => void exportStudioTexturePack(1024)}
              >
                Export PBR (.zip)
              </button>
              <button type="button" className="btn sm" data-k="unreal" onClick={() => openTextureSend(null)}>
                Send to Unreal…
              </button>
            </div>
            <div className="insp-pbr-strip">
              {items.map(([label, src]) => (
                <div key={label} className="insp-pbr-item" title={label}>
                  <img src={src} alt={label} />
                  <span>{label}</span>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {P.mode === 'nodes' && P.geoGraph && <GraphKitSettings graph={P.geoGraph} />}

      {!(P.mode === 'nodes' && P.geoGraph?.linkedTextureId) && <PresetBrowser
        workspace={P.mode === 'nodes' ? workspace : undefined}
        mode={P.mode}
        currentPreset={presetInfo.currentPreset}
        onSelect={handlePresetChange}
      />}

      {P.mode === 'nodes' && (
        <div className="geo-studio-card" id="geoStudioCard">
          <div className="geo-studio-top">
            <span className="geo-studio-meta">
              {P.geoGraph?.nodes?.length || 0} nodes · {P.geoGraph?.edges?.length || 0} links
            </span>
            <button type="button" className="btn sm accent" onClick={() => setStudioViewLayout('split')}>
              {studioViewLayout === 'viewport' ? 'Open Node Graph' : 'Graph Open'}
            </button>
          </div>
          {(P.geoGraph?.exposedInputs || []).length > 0 && (
            <div className="geo-studio-inputs">
              {(P.geoGraph?.exposedInputs || []).map((inp) => {
                const raw = P.geoInputs?.[inp.id] !== undefined ? P.geoInputs[inp.id] : inp.default;
                if (inp.type === 'bool') {
                  return (
                    <label key={inp.id} className="geo-insp-row">
                      <span>{inp.label}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(raw)}
                        onChange={(e) => setGeoInputValue(inp.id, e.target.checked)}
                      />
                    </label>
                  );
                }
                if (inp.type === 'color') {
                  return (
                    <div key={inp.id} className="geo-insp-row">
                      <span>{inp.label}</span>
                      <input
                        type="color"
                        value={/^#[0-9a-f]{6}$/i.test(String(raw)) ? String(raw) : '#7aa352'}
                        onChange={(e) => setGeoInputValue(inp.id, e.target.value)}
                      />
                    </div>
                  );
                }
                if (inp.type === 'material') {
                  const matVal: GeoMaterialInputValue =
                    raw && typeof raw === 'object' && !Array.isArray(raw)
                      ? defaultMaterialInputValue(raw as Partial<GeoMaterialInputValue>)
                      : defaultMaterialInputValue(typeof raw === 'string' ? { color: raw } : {});
                  return (
                    <GeoMaterialInputControl
                      key={inp.id}
                      label={inp.label}
                      value={matVal}
                      onChange={(next) => setGeoInputValue(inp.id, next)}
                      onEditTexture={openTextureMaker}
                    />
                  );
                }
                if (inp.type === 'float' || inp.type === 'int') {
                  const min = inp.min ?? 0;
                  const max = inp.max ?? 10;
                  const step = inp.step ?? (inp.type === 'int' ? 1 : 0.05);
                  const num = Number(raw);
                  const safe = Number.isFinite(num) ? num : Number(inp.default ?? 0);
                  return (
                    <div key={inp.id} className="geo-studio-inp">
                      <div className="geo-studio-inp-hdr">
                        <span>{inp.label}</span>
                        <span>{inp.type === 'int' ? Math.round(safe) : safe.toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min={min}
                        max={max}
                        step={step}
                        value={Math.min(max, Math.max(min, safe))}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setGeoInputValue(inp.id, inp.type === 'int' ? Math.round(v) : v);
                        }}
                      />
                    </div>
                  );
                }
                return null;
              })}
            </div>
          )}
        </div>
      )}

      {grassSize && <div className="kit-hint" data-grass-size>Grass texture export · {grassSize} px</div>}
      {cutoutBushWarning() && (
        <div className="kit-note" role="alert">
          {cutoutBushWarning()}{' '}
          <button type="button" className="btn sm" onClick={switchBushToCards}>Switch to image cards</button>
        </div>
      )}
      {showTextureRow && <TextureSlots onEdit={openTextureMaker} />}

      {showTextureRow && (
        <div className="presetrow" id="textureWrap">
          <span className="lbl">Texture</span>
          <div className="sel-wrap">
            <select
              id="textureSel"
              aria-label="Project texture"
              value={validSelectedTexId}
              onChange={(e) => {
                const texId = e.target.value;
                setSelectedTexId(texId);
                if (texId) {
                  const target =
                    P.mode === 'rock'
                      ? 'rock'
                      : P.mode === 'grass'
                        ? 'grass'
                        : P.mode === 'bush'
                          ? 'leaf'
                          : 'bark';
                  void applyTextureToAsset(texId, target, { link: true });
                }
              }}
            >
              <option value="">Apply project texture…</option>
              {projectTextures.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flex: 'none' }}>
            {validSelectedTexId && (
              <button
                type="button"
                className="btn sm"
                title="Open selected texture in Texture Maker"
                onClick={() => openTextureMaker(validSelectedTexId)}
              >
                Edit
              </button>
            )}
            <button
              type="button"
              className="iconbtn"
              aria-label="New texture"
              title="Create new texture"
              onClick={() => openNewTextureInMaker(P.mode === 'rock' ? 'Granite Rock' : 'Oak Bark')}
            >
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                <path
                  d="M6 2 V10 M2 6 H10"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>
        </div>
      )}

      <div id="secs">
        {P.mode === 'nodes' && P.geoGraph && (
          <StudioPinnedSections graph={P.geoGraph} />
        )}
        {SECTIONS.map((sec, idx) => {
          const vis = sectionVisible[idx];
          const showGroupHeader =
            Boolean(sec.group) &&
            !renderedGroups.has(sec.group!) &&
            Boolean(grpVis.get(sec.group!));
          if (showGroupHeader && sec.group) {
            renderedGroups.add(sec.group);
          }

          if (!vis) {
            return null;
          }

          const isOpen = openMap[sec.id] ?? Boolean(sec.open);
          const title = typeof sec.title === 'function' ? sec.title() : sec.title;
          const controls = sec.dynamic && sec.build ? sec.build() : (sec.controls ?? []);

          return (
            <React.Fragment key={sec.id}>
              {showGroupHeader && <div className="grp">{sec.group}</div>}
              <div
                className={`sec${isOpen ? '' : ' closed'}${sec.adv ? ' adv' : ''}`}
                data-sec={sec.id}
              >
                <button
                  type="button"
                  className="sh"
                  aria-expanded={isOpen}
                  onClick={() =>
                    setOpenMap((prev) => ({
                      ...prev,
                      [sec.id]: !(prev[sec.id] ?? Boolean(sec.open)),
                    }))
                  }
                >
                  <span>{title}</span>
                  <span className="chev">
                    <ChevronSvg />
                  </span>
                </button>
                <div className="sb">
                  {controls.map((c) => (
                    <ControlRow key={`${sec.id}-${c.key}`} control={c} />
                  ))}
                </div>
              </div>
            </React.Fragment>
          );
        })}
      </div>
        </>
      )}
    </aside>
  );
};

export default Inspector;
