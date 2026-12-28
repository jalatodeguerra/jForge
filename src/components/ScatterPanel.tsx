import React, { useEffect, useRef, useState } from 'react';
import {
  applyScatterGroundTexture,
  exitScatter,
  lib,
  NAMES,
  notify,
  SC_DENSITY,
  scApplyEnv,
  scApplyScene,
  scClearPaint,
  scExportGodot,
  exportBridge,
  scStartPaint,
  paintState,
  setPaint,
  scExportLayout,
  scLast,
  scQueue,
  scRebuildLayer,
  scSave,
  scSelect,
  scatterMode,
  scUpdateLOD,
  selectMember,
  setEnv,
  setSeason,
} from '../engine/forgeEngine';
import type { ControlDef, EnvName } from '../engine/types';
import { ControlRow } from './InspectorControl';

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

const EyeSvg = ({ on }: { on: boolean }) =>
  on ? (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path
        d="M1 7 C3 3.5, 11 3.5, 13 7 C11 10.5, 3 10.5, 1 7 Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <circle cx="7" cy="7" r="2" fill="currentColor" />
    </svg>
  ) : (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path
        d="M1 7 C3 3.5, 11 3.5, 13 7 C11 10.5, 3 10.5, 1 7 Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        opacity="0.45"
      />
      <path d="M2 12 L12 2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );

export const ScatterPanel: React.FC = () => {
  const S = scatterMode;
  const [terrainOpen, setTerrainOpen] = useState(true);
  const [sceneOpen, setSceneOpen] = useState(true);
  const panelRef = useRef<HTMLDivElement>(null);

  const selectedLayerId = S?.sel ?? null;
  useEffect(() => {
    if (!selectedLayerId || !panelRef.current) return;
    const el = panelRef.current.querySelector(`.lyr[data-layer="${selectedLayerId}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedLayerId]);

  if (!S) return null;

  const g = S.group;
  const cfg = S.cfg;
  const T = cfg.terrain;
  const SCN = cfg.scene;

  const projectId = lib.projectId || 'default';
  const projectTextures = [...lib.textures.values()]
    .filter((t) => (t.projectId || 'default') === projectId)
    .sort((a, b) => (b.updated || b.created || 0) - (a.updated || a.created || 0));
  const validGroundTexId =
    T.texId && projectTextures.some((t) => t.id === T.texId) ? T.texId : '';

  const terrainControls: ControlDef[] = [
    { t: 's', key: 'size', label: 'Size (m)', min: 20, max: 200, step: 10, nosched: true, obj: () => T, onChange: () => scQueue({ terrain: true }) },
    { t: 's', key: 'height', label: 'Hill height (m)', min: 0, max: 10, step: 0.1, nosched: true, obj: () => T, onChange: () => scQueue({ terrain: true }) },
    { t: 's', key: 'rough', label: 'Roughness', min: 0, max: 1, step: 0.01, nosched: true, obj: () => T, onChange: () => scQueue({ terrain: true }) },
    { t: 's', key: 'seed', label: 'Terrain seed', min: 0, max: 999, step: 1, nosched: true, obj: () => T, onChange: () => scQueue({ terrain: true }) },
    { t: 'c', key: 'color', label: 'Ground colour', nosched: true, obj: () => T, onChange: () => scQueue({ color: true }) },
    { t: 'c', key: 'color2', label: 'Variation colour', nosched: true, obj: () => T, onChange: () => scQueue({ color: true }) },
    { t: 's', key: 'variation', label: 'Colour variation', min: 0, max: 1, step: 0.01, nosched: true, obj: () => T, onChange: () => scQueue({ color: true }) },
  ];

  const sceneControls: ControlDef[] = [
    {
      t: 'o',
      key: 'env',
      label: 'Environment',
      opts: { Studio: 'studio', Sky: 'sky' },
      nosched: true,
      obj: () => SCN,
      onChange: (v: EnvName) => {
        setEnv(v);
        scApplyEnv();
        scSave();
      },
    },
    {
      t: 's',
      key: 'fog',
      label: 'Fog distance (m)',
      min: 30,
      max: 800,
      step: 10,
      nosched: true,
      obj: () => SCN,
      onChange: () => {
        scApplyEnv();
        scLast.dirty = true;
        scSave();
      },
    },
    {
      t: 's',
      key: 'lodBias',
      label: 'LOD distance bias',
      min: 0.3,
      max: 3,
      step: 0.05,
      nosched: true,
      obj: () => SCN,
      onChange: () => {
        scLast.dirty = true;
        scUpdateLOD();
        scSave();
      },
    },
    {
      t: 'b',
      key: 'shadows',
      label: 'Shadows',
      nosched: true,
      obj: () => SCN,
      onChange: () => {
        scApplyScene();
        scSave();
      },
    },
    {
      t: 's',
      key: 'season',
      label: 'Season (summer → autumn → winter)',
      min: 0,
      max: 1,
      step: 0.01,
      nosched: true,
      obj: () => {
        if (g.season == null) g.season = 0;
        return g;
      },
      onChange: (v: number) => setSeason(v),
    },
    {
      t: 'b',
      key: 'windOn',
      label: 'Wind sway',
      nosched: true,
      obj: () => SCN,
      onChange: () => {
        scApplyScene();
        scSave();
      },
    },
    {
      t: 's',
      key: 'wind',
      label: 'Wind strength',
      min: 0,
      max: 1,
      step: 0.01,
      nosched: true,
      obj: () => SCN,
      onChange: () => {
        scApplyScene();
        scSave();
      },
    },
  ];

  const handleRescatter = () => {
    scQueue({ terrain: true, now: true });
  };

  return (
    <div id="scpanel" ref={panelRef}>
      <div className="ihead">
        <div className="nmwrap">
          <div className="ttl">Scatter scene</div>
          <div className="sub">
            {g.name} · {g.members.length} {g.members.length === 1 ? 'layer' : 'layers'} · {T.size} m
          </div>
        </div>
      </div>

      <div className="scbtns">
        <button
          type="button"
          className="abtn accent"
          id="btnScExit"
          onClick={() => exitScatter()}
        >
          ← Back to group
        </button>
        <button
          type="button"
          className="abtn"
          id="btnScRescatter"
          onClick={handleRescatter}
        >
          Re-scatter
        </button>
        <button
          type="button"
          className="abtn"
          id="btnScExport"
          onClick={() => scExportLayout()}
        >
          Export layout JSON
        </button>
        <button type="button" className="abtn" id="btnScGodot" onClick={() => void scExportGodot()}>
          Export Godot scene (.zip)
        </button>
        <button type="button" className="abtn" id="btnScUnreal" onClick={() => void exportBridge('unreal', false, null, true)}>
          Send instances to Unreal level
        </button>
      </div>

      <div className="sec paintsec" id="paintSec">
        <div className="sb">
          <div className="row">
            <button
              type="button"
              className={'abtn' + (paintState.on ? ' accent' : '')}
              id="btnPaint"
              aria-pressed={paintState.on}
              disabled={SCN.cam === 'walk' || !S.sel}
              onClick={() => setPaint({ on: !paintState.on })}
            >
              {paintState.on ? 'Painting: on' : 'Paint scatter'}
            </button>
            <div className="seg" role="group" aria-label="Brush mode">
              <button type="button" className={!paintState.erase ? 'on' : ''} onClick={() => setPaint({ erase: false })}>
                Add
              </button>
              <button type="button" className={paintState.erase ? 'on' : ''} onClick={() => setPaint({ erase: true })}>
                Erase
              </button>
            </div>
          </div>
          {paintState.on && (
            <>
              <ControlRow control={{ t: 's', key: 'radius', label: 'Brush size (m)', min: 1, max: 30, step: 0.5, nosched: true, obj: () => paintState, onChange: () => setPaint({}) }} />
              <ControlRow control={{ t: 's', key: 'strength', label: 'Brush strength', min: 0.05, max: 1, step: 0.05, nosched: true, obj: () => paintState, onChange: () => setPaint({}) }} />
              {S.sel && S.layers.get(S.sel)?.L.mask && (
                <ControlRow
                  control={{ t: 's', key: 'paintDensity', label: 'Painted density / 100 m²', min: 0.2, max: 600, step: 0.2, nosched: true, obj: () => S.layers.get(S.sel!)!.L, onChange: () => scQueue({ layer: S.sel!, now: true }) }}
                />
              )}
              <div className="hint">
                Paints the selected layer ({S.layers.get(S.sel || '')?.asset.name || 'none'}). Its slope and altitude limits still apply. Left drag paints, right drag orbits.
              </div>
              <div className="row">
                <button type="button" className="abtn" onClick={() => S.sel && scStartPaint(S.sel, false)}>
                  Start empty
                </button>
                <button type="button" className="abtn" onClick={() => S.sel && scStartPaint(S.sel, true)}>
                  Fill all
                </button>
                <button type="button" className="abtn" disabled={!S.layers.get(S.sel || '')?.L.mask} onClick={() => S.sel && scClearPaint(S.sel)}>
                  Back to auto
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <div className={`sec${terrainOpen ? '' : ' closed'}`}>
        <button
          type="button"
          className="sh"
          aria-expanded={terrainOpen}
          onClick={() => setTerrainOpen((v) => !v)}
        >
          <span>Terrain</span>
          <span className="chev">
            <ChevronSvg />
          </span>
        </button>
        <div className="sb">
          {terrainControls.map((c) => (
            <ControlRow key={`terrain-${c.key}`} control={c} />
          ))}
          {projectTextures.length > 0 && (
            <div className="row">
              <div className="lbl">Ground texture</div>
              <div className="sel-wrap">
                <select
                  aria-label="Ground texture"
                  value={validGroundTexId}
                  onChange={(e) => {
                    applyScatterGroundTexture(e.target.value || null);
                  }}
                >
                  <option value="">Procedural (default)</option>
                  {projectTextures.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className={`sec${sceneOpen ? '' : ' closed'}`}>
        <button
          type="button"
          className="sh"
          aria-expanded={sceneOpen}
          onClick={() => setSceneOpen((v) => !v)}
        >
          <span>Scene</span>
          <span className="chev">
            <ChevronSvg />
          </span>
        </button>
        <div className="sb">
          {sceneControls.map((c) => (
            <ControlRow key={`scene-${c.key}`} control={c} />
          ))}
        </div>
      </div>

      <div className="grp">Layers</div>

      {g.members.map((m) => {
        const ly = S.layers.get(m.assetId);
        if (!ly) return null;
        const a = ly.asset;
        const L = ly.L;
        const dm = SC_DENSITY[a.mode] || SC_DENSITY.bush;
        const isSel = S.sel === a.id;
        const count = ly.pl ? Math.round(ly.pl.n) : 0;
        const isFull = Boolean(ly.pl && ly.pl.n < ly.pl.target);
        const lq = () => scQueue({ layer: a.id });

        const layerControls: ControlDef[] = [
          { t: 's', key: 'density', label: 'Density / 100 m²', min: dm[0], max: dm[1], step: dm[2], nosched: true, obj: () => L, onChange: lq },
          { t: 's', key: 'smin', label: 'Scale min', min: 0.1, max: 3, step: 0.05, nosched: true, obj: () => L, onChange: lq },
          { t: 's', key: 'smax', label: 'Scale max', min: 0.1, max: 3, step: 0.05, nosched: true, obj: () => L, onChange: lq },
          { t: 'b', key: 'rot', label: 'Random Y rotation', nosched: true, obj: () => L, onChange: lq },
          { t: 's', key: 'align', label: 'Align to slope', min: 0, max: 1, step: 0.01, nosched: true, obj: () => L, onChange: lq },
          { t: 's', key: 'sink', label: 'Sink (fraction of height)', min: 0, max: 0.5, step: 0.01, nosched: true, obj: () => L, onChange: lq },
          { t: 's', key: 'spacing', label: 'Min spacing (m)', min: 0, max: 8, step: 0.05, nosched: true, obj: () => L, onChange: lq },
          { t: 's', key: 'clump', label: 'Clustering', min: 0, max: 1, step: 0.01, nosched: true, obj: () => L, onChange: lq },
          { t: 's', key: 'clumpSize', label: 'Clump size (m)', min: 2, max: 60, step: 1, nosched: true, obj: () => L, onChange: lq },
          { t: 's', key: 'slope', label: 'Max slope (°)', min: 0, max: 80, step: 1, nosched: true, obj: () => L, onChange: lq },
          { t: 's', key: 'hmin', label: 'Altitude min (m)', min: -20, max: 40, step: 0.1, nosched: true, obj: () => L, onChange: lq },
          { t: 's', key: 'hmax', label: 'Altitude max (m)', min: -20, max: 40, step: 0.1, nosched: true, obj: () => L, onChange: lq },
          { t: 's', key: 'tint', label: 'Colour variation', min: 0, max: 0.6, step: 0.01, nosched: true, obj: () => L, onChange: lq },
          {
            t: 'b',
            key: 'shadow',
            label: 'Casts shadows',
            nosched: true,
            obj: () => L,
            onChange: () => {
              scApplyScene();
              scSave();
            },
          },
          { t: 's', key: 'seed', label: 'Layer seed', min: 0, max: 9999, step: 1, nosched: true, obj: () => L, onChange: lq },
        ];

        return (
          <div
            key={a.id}
            className={`lyr${isSel ? ' sel' : ''}${L.on ? '' : ' off'}`}
            data-layer={a.id}
          >
            <div
              className="lyh"
              role="button"
              tabIndex={0}
              onClick={() => scSelect(a.id)}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
                  e.preventDefault();
                  scSelect(a.id);
                }
              }}
            >
              {a.thumb ? <img src={a.thumb} alt="" /> : <span className="ph" />}
              <div className="lyn">
                <div className="nm">{a.name}</div>
                <div className="sub">
                  {NAMES[a.mode]} ·{' '}
                  <span data-count={a.id}>
                    {count.toLocaleString()}
                    {isFull ? ' (full)' : ''}
                  </span>{' '}
                  inst
                </div>
              </div>
              <button
                type="button"
                className="iconbtn eye"
                aria-label="Toggle visibility"
                title="Show / hide layer"
                aria-pressed={L.on}
                onClick={(e) => {
                  e.stopPropagation();
                  L.on = !L.on;
                  scLast.dirty = true;
                  scUpdateLOD();
                  scSave();
                  notify();
                }}
              >
                <EyeSvg on={L.on} />
              </button>
            </div>

            <div className="lybody">
              <div className="sec flat">
                <div className="sb">
                  {layerControls.map((c) => (
                    <ControlRow key={`${a.id}-${c.key}`} control={c} />
                  ))}
                </div>
              </div>
              <div className="lyacts">
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => {
                    L.seed = Math.floor(Math.random() * 9999);
                    scQueue({ layer: a.id, now: true });
                    notify();
                  }}
                >
                  Re-roll seed
                </button>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => void scRebuildLayer(a.id)}
                >
                  Rebuild
                </button>
                <button
                  type="button"
                  className="btn sm"
                  data-edit={a.id}
                  onClick={() => {
                    exitScatter();
                    void selectMember(a.id);
                  }}
                >
                  Edit asset…
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default ScatterPanel;
