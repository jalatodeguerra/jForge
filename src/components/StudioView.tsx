import { saveBlob } from '../platform/saveFile';
import { GodotDialog } from './GodotDialog';
import { BridgesDialog } from './BridgesDialog';
import { LeafDrawDialog } from './LeafDrawDialog';
import { MaskPaintDialog } from './MaskPaintDialog';
import { SketchDialog } from './SketchDialog';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  compareInfo,
  setCompareA,
  swapCompare,
  clearCompare,
  uiEvents,
  actions,
  addToGroup,
  atlasKey,
  BUDGET_KEYS,
  busy,
  clamp,
  closeGroup,
  clumped,
  dismissInfo,
  ed,
  enterScatter,
  ENVS,
  exitScatter,
  exportFiles,
  exportGLB,
  exportLODBundle,
  exportSkinned,
  exportGroup,
  exportGodot,
  exportPiecesSafe,
  exportStudioTexturePack,
  flushSave,
  fmtK,
  fmtTris,
  fxSettings,
  setFxSettings,
  seasonName,
  seasonOf,
  setSeason,
  getCamAngle,
  getCamProj,
  getEnvName,
  getGeoGizmoState,
  getGeoPreviewNodeId,
  getInfoMessage,
  getLastGeoEval,
  getStatsSnapshot,
  getStripView,
  groupMode,
  handleFile,
  imgShow,
  isBusy,
  isImageFile,
  isPs1Look,
  isRock,
  isSolid,
  lib,
  loadImageFile,
  makeZip,
  MODES,
  mountViewport,
  NAMES,
  note,
  notify,
  onEdited,
  P,
  promoteActiveAssetToModularGraph,
  removeFromGroup,
  renameGroup,
  saveExplicit,
  scApplyCam,
  scatterMode,
  schedule,
  selectMember,
  selectPiece,
  setArrange,
  setCamAngle,
  setCamProj,
  setEnv,
  setGeoGizmoEnabled,
  setGeoGizmoMode,
  setGeoGizmoPoint,
  setGeoPreviewNodeId,
  setPreviewLod,
  setRockImage,
  setStripView,
  setStyle,
  setType,
  setViewMode,
  showInfo,
  stripAtlas,
  STYLES,
  subscribeGeoGizmo,
  syncGeoGizmo,
  togglePiece,
  togglePs1Look,
  VIEWS,
  viewState,
  type GizmoMode,
  type GizmoTargetInfo,
} from '../engine/forgeEngine';
import { getGeoNodeDef } from '../engine/geo';
import { getHistory, historyJump, redo, undo } from '../engine/history';
import type { ArrangeMode, Atlas, CamAngle, CamProj, EnvName, Piece, ScatterCam } from '../engine/types';
import { useForgeStore, type StudioViewLayout } from '../store/useForgeStore';
import { currentWorkspace, suspendWorkspace } from '../store/workspaceSessions';
import { WorkspacePreview, WorkspaceSwitch } from './WorkspaceControls';
import { Inspector } from './Inspector';
import { StudioNodeGraph } from './StudioNodeGraph';
import { updateGraphNodeParam } from './StudioNodeInspector';
import { StudioSidebar } from './StudioSidebar';

const PieceThumb: React.FC<{ atlas: Atlas; piece: Piece }> = ({ atlas, piece }) => {
  const cvRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const w = Math.max(1, piece.x1 - piece.x0);
    const h = Math.max(1, piece.y1 - piece.y0);
    const s = Math.min(1, 200 / Math.max(w, h));
    cv.width = Math.max(1, Math.round(w * s));
    cv.height = Math.max(1, Math.round(h * s));
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(atlas.canvas, piece.x0, piece.y0, w, h, 0, 0, cv.width, cv.height);
  }, [atlas, atlas.canvas, piece.x0, piece.y0, piece.x1, piece.y1]);

  return <canvas ref={cvRef} />;
};

const readAsDataURL = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });

export const StudioView: React.FC = () => {
  const version = useForgeStore((s) => s.version);
  const setScreen = useForgeStore((s) => s.setScreen);
  const studioViewLayout = useForgeStore((s) => s.studioViewLayout);
  const setStudioViewLayout = useForgeStore((s) => s.setStudioViewLayout);
  const navStack = useForgeStore((s) => s.navStack);
  const navigateBack = useForgeStore((s) => s.navigateBack);
  const [viewToolsOpen, setViewToolsOpen] = useState(false);
  const [dockViewHeight, setDockViewHeight] = useState<number>(() =>
    Math.max(200, Math.min(440, Math.round(window.innerHeight * 0.38)))
  );
  const activeNodeEditor = useForgeStore((s) => s.activeNodeEditor);
  const openTextureSend = useForgeStore((s) => s.openTextureSend);
  const setActiveNodeEditor = useForgeStore((s) => s.setActiveNodeEditor);

  const viewRef = useRef<HTMLDivElement>(null);
  const centerRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const memRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const exportSplitRef = useRef<HTMLDivElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const addMemberBtnRef = useRef<HTMLButtonElement>(null);
  const seedInputRef = useRef<HTMLInputElement>(null);

  const [graphHeight, setGraphHeight] = useState<number>(() =>
    Math.max(240, Math.round(window.innerHeight * 0.44))
  );
  const [draggingSplit, setDraggingSplit] = useState(false);

  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [godotOpen, setGodotOpen] = useState(false);
  const [bridgesOpen, setBridgesOpen] = useState(false);
  const [leafDrawOpen, setLeafDrawOpen] = useState(false);
  const [sketchOpen, setSketchOpen] = useState(false);
  useEffect(() => {
    const open = () => setLeafDrawOpen(true);
    const openSketch = () => setSketchOpen(true);
    uiEvents.addEventListener('drawLeaf', open);
    uiEvents.addEventListener('drawBranches', openSketch);
    return () => {
      uiEvents.removeEventListener('drawLeaf', open);
      uiEvents.removeEventListener('drawBranches', openSketch);
    };
  }, []);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [piecesCollapsed, setPiecesCollapsed] = useState(false);
  const [libCollapsed, setLibCollapsed] = useState(false);
  const [dropActive, setDropActive] = useState(false);
  const [editingSeed, setEditingSeed] = useState(false);
  const [seedDraft, setSeedDraft] = useState('');
  const [groupNameDraft, setGroupNameDraft] = useState<string | null>(null);
  const [memFade, setMemFade] = useState<{ fl: boolean; fr: boolean }>({ fl: false, fr: false });
  const seedDoneRef = useRef(false);
  const [histOpen, setHistOpen] = useState(false);
  const histRef = useRef<HTMLDivElement>(null);
  const selectedGeoNodeId = useForgeStore((s) => s.selectedGeoNodeId);
  const [gizmoInfo, setGizmoInfo] = useState<GizmoTargetInfo | null>(() => getGeoGizmoState());

  useEffect(() => subscribeGeoGizmo(() => setGizmoInfo(getGeoGizmoState())), []);

  const isScatterActive = Boolean(scatterMode);
  useEffect(() => {
    syncGeoGizmo(
      selectedGeoNodeId,
      P.mode === 'nodes' ? P.geoGraph || null : null,
      P.mode === 'nodes' && !isScatterActive
    );
  }, [selectedGeoNodeId, version, isScatterActive]);

  useEffect(() => () => syncGeoGizmo(null, null, false), []);

  useEffect(() => {
    if (!gizmoInfo?.enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (
        t &&
        (t.tagName === 'INPUT' ||
          t.tagName === 'TEXTAREA' ||
          t.tagName === 'SELECT' ||
          t.isContentEditable)
      ) {
        return;
      }
      if (document.querySelector('[aria-modal="true"]')) return;
      const k = e.key.toLowerCase();
      let mode: GizmoMode | null = null;
      if (k === 'g') mode = 'translate';
      else if (k === 'r') mode = 'rotate';
      else if (k === 's') mode = 'scale';
      if (mode && gizmoInfo.modes.includes(mode)) {
        e.preventDefault();
        setGeoGizmoMode(mode);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [gizmoInfo]);

  // Horizontal split drag
  useEffect(() => {
    if (!draggingSplit) return;
    const onMove = (e: PointerEvent) => {
      const main = centerRef.current?.parentElement;
      if (main?.parentElement?.classList.contains('node-dock')) {
        const r = main.getBoundingClientRect();
        setDockViewHeight(Math.max(160, Math.min(Math.round(r.height * 0.75), e.clientY - r.top)));
        return;
      }
      const box = centerRef.current?.getBoundingClientRect();
      if (!box) return;
      const next = box.bottom - e.clientY;
      const minH = 180;
      const maxH = Math.max(minH, Math.round(box.height * 0.78));
      setGraphHeight(Math.max(minH, Math.min(maxH, next)));
    };
    const onUp = () => setDraggingSplit(false);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [draggingSplit]);

  // Undo / redo & Tab layout toggle shortcuts (not while typing in a text field)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const inField = Boolean(
        t &&
          (t.tagName === 'TEXTAREA' ||
            t.tagName === 'SELECT' ||
            (t.tagName === 'INPUT' && !['range', 'checkbox', 'radio'].includes((t as HTMLInputElement).type)))
      );
      if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey && !inField && !scatterMode) {
        // Node assets: only take Tab from the canvas or an unfocused page, so it still
        // moves between controls and inside dialogs and menus
        if (
          P.mode === 'nodes' &&
          (e.shiftKey ||
            document.querySelector('[aria-modal="true"]') ||
            !(t === document.body || (t?.closest('.studio-node-wrap') && !t.closest('.geo-add-menu, button'))))
        ) {
          return;
        }
        e.preventDefault();
        const cur = useForgeStore.getState().studioViewLayout;
        if (P.mode !== 'nodes') setStudioViewLayout(cur === 'viewport' ? 'split' : 'viewport');
        else if (cur === 'viewport') setStudioViewLayout('split');
        else window.dispatchEvent(new CustomEvent('jforge:open-add-menu'));
        return;
      }
      if (!(e.ctrlKey || e.metaKey) || e.altKey || inField) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) undo();
      else if ((k === 'z' && e.shiftKey) || k === 'y') redo();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setStudioViewLayout]);

  useEffect(() => {
    if (!histOpen) return;
    const onDown = (e: MouseEvent) => {
      if (histRef.current && !histRef.current.contains(e.target as Node)) setHistOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [histOpen]);

  // Mount Three.js viewport
  useEffect(() => {
    if (!viewRef.current) return;
    const cleanup = mountViewport(viewRef.current, bottomRef.current);
    return cleanup;
  }, []);

  // Close export menu and picker on outside click / Escape
  useEffect(() => {
    if (!exportMenuOpen && !pickerOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (exportMenuOpen && exportSplitRef.current && !exportSplitRef.current.contains(target)) {
        setExportMenuOpen(false);
      }
      if (
        pickerOpen &&
        pickerRef.current &&
        !pickerRef.current.contains(target) &&
        addMemberBtnRef.current &&
        !addMemberBtnRef.current.contains(target)
      ) {
        setPickerOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setExportMenuOpen(false);
        setPickerOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [exportMenuOpen, pickerOpen]);

  // Focus inline seed editor
  useEffect(() => {
    if (editingSeed && seedInputRef.current) {
      seedInputRef.current.focus();
      seedInputRef.current.select();
    }
  }, [editingSeed]);

  // Update group dock scroll fade masks
  const updateMemFade = useCallback(() => {
    const el = memRef.current;
    if (!el) return;
    const overflow = el.scrollWidth - el.clientWidth;
    setMemFade({
      fl: overflow > 1 && el.scrollLeft > 1,
      fr: overflow > 1 && el.scrollLeft < overflow - 1,
    });
  }, []);

  useEffect(() => {
    const el = memRef.current;
    if (!el) return;
    updateMemFade();
    const ro = new ResizeObserver(updateMemFade);
    ro.observe(el);
    return () => ro.disconnect();
  }, [updateMemFade, groupMode?.group.members.length]);

  // Keep active member chip visible inside #dock .mem
  useEffect(() => {
    const el = memRef.current;
    if (!el || !groupMode) return;
    const act = el.querySelector('.mc.sel') as HTMLElement | null;
    if (!act) return;
    const l = act.offsetLeft - el.offsetLeft;
    const r = l + act.offsetWidth;
    const pad = 44;
    if (l < el.scrollLeft + pad) el.scrollLeft = Math.max(0, l - pad);
    else if (r > el.scrollLeft + el.clientWidth - pad) el.scrollLeft = r - el.clientWidth + pad;
  }, [ed.id, groupMode?.group.id]);

  // Window drag-and-drop image support
  useEffect(() => {
    const onDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
        setDropActive(true);
      }
    };
    const onDragLeave = (e: DragEvent) => {
      if (e.target === document.documentElement || !e.relatedTarget) {
        setDropActive(false);
      }
    };
    const onDrop = async (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
        setDropActive(false);
        const files = [...(e.dataTransfer.files || [])];
        const imgFile = files.find(isImageFile);
        if (imgFile) await handleFile(imgFile);
      }
    };
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, []);

  const handleBackToProject = () => {
    suspendWorkspace(studioViewLayout);
    flushSave();
    if (scatterMode) exitScatter();
    if (groupMode) closeGroup(true);
    setScreen('project');
  };

  const handleExportLodsZip = async () => {
    busy(true);
    try {
      const files = await exportFiles();
      const zip = makeZip(files);
      const safe =
        String(P.name)
          .normalize('NFKD')
          .replace(/[\u0300-\u036f]/g, '')
          .trim()
          .replace(/[^A-Za-z0-9 _.-]+/g, '_') || 'Asset';
      await saveBlob(zip, `${safe}_LODs.zip`);
    } catch (err: any) {
      note('Export failed: ' + (err?.message || err));
    } finally {
      busy(false);
    }
  };

  const startSeedEdit = () => {
    seedDoneRef.current = false;
    setSeedDraft(String(P.seed));
    setEditingSeed(true);
  };

  const finishSeedEdit = (ok: boolean) => {
    if (seedDoneRef.current) return;
    seedDoneRef.current = true;
    setEditingSeed(false);
    if (ok) {
      const n = parseInt(seedDraft, 10);
      if (Number.isFinite(n)) {
        P.seed = clamp(n, 0, 99999);
        schedule();
        notify();
      }
    }
  };

  const inScatter = Boolean(scatterMode);
  const inGroup = Boolean(groupMode);
  const envName = getEnvName();
  const camAngle = getCamAngle();
  const camProj = getCamProj();
  const infoMsg = getInfoMessage();
  const busyActive = isBusy();

  // Stats snapshot
  const st = getStatsSnapshot();
  const cmpInfo = compareInfo();
  const partEntries = BUDGET_KEYS.filter(([k]) => st.parts[k]);
  const scStat = scatterMode?.stat;

  // Pieces strip
  const ak = atlasKey();
  const isClumped = clumped(ak);
  const stripView = isClumped ? getStripView() : 'clumps';
  const activeAtlas = stripAtlas();
  const hidePieces = P.mode === 'nodes' || isRock() || isSolid();

  // Group picker assets (project-scoped)
  const activeGroup = groupMode?.group;
  const projectAssets = activeGroup
    ? [...lib.assets.values()].filter((a) => (a.projectId || 'default') === lib.projectId)
    : [];
  const availableForGroup = activeGroup
    ? projectAssets.filter((a) => !activeGroup.members.some((m) => m.assetId === a.id))
    : [];

  const effectiveLayout: StudioViewLayout = inScatter ? 'viewport' : studioViewLayout;
  /** Node assets: the graph is the main area, preview and settings share the right column. */
  const nodeDock = P.mode === 'nodes' && !inScatter && !inGroup && studioViewLayout !== 'viewport';
  const nodeLayouts = P.mode === 'nodes' && !inGroup;
  const workspace = currentWorkspace();
  const workspaceKey = nodeLayouts ? workspace : 'classic';
  useEffect(() => {
    setViewToolsOpen(false);
    setHistOpen(false);
    setExportMenuOpen(false);
  }, [workspaceKey]);
  const activeGeoPreviewId = P.mode === 'nodes' ? getGeoPreviewNodeId() : null;
  const activeGeoEval = P.mode === 'nodes' ? getLastGeoEval() : null;
  const activeGeoPreviewImage = activeGeoPreviewId ? activeGeoEval?.previewImage || null : null;
  const activeGeoPreviewLabel = (() => {
    if (!activeGeoPreviewId || !P.geoGraph) return '';
    const n = P.geoGraph.nodes.find((x) => x.id === activeGeoPreviewId);
    if (!n) return activeGeoPreviewId;
    return n.data.label || getGeoNodeDef(n.data)?.label || n.data.nodeType;
  })();

  return (
    <div
      id="app"
      data-workspace={nodeLayouts ? workspace : undefined}
      className={`screen-studio${libCollapsed ? ' lib-collapsed' : ''}${nodeDock ? ' node-dock' : ''}${viewToolsOpen ? ' view-tools' : ''}`}
      style={{ '--dock-vp': `${dockViewHeight}px` } as React.CSSProperties}
    >
      <header id="top">
        <button
          type="button"
          className="btn sm ghost"
          onClick={handleBackToProject}
        >
          ← Project
        </button>

        <div className="logo">
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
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
        </div>

        {nodeLayouts && <WorkspaceSwitch workspace={workspace} />}
        {(P.mode === 'nodes' || navStack.length > 0) && (
          <nav className="asset-crumbs" aria-label="Asset path">
            <button type="button" className="crumb" onClick={handleBackToProject} title="Open the project">
              {lib.projects.get(lib.projectId)?.name || 'Project'}
            </button>
            {navStack.map((id, i) => (
              <React.Fragment key={id + i}>
                <span aria-hidden="true">›</span>
                <button type="button" className="crumb" onClick={() => void navigateBack(i)}>
                  {lib.assets.get(id)?.name || 'Asset'}
                </button>
              </React.Fragment>
            ))}
            <span aria-hidden="true">›</span>
            <span className="crumb on" aria-current="page">{P.name}</span>
          </nav>
        )}
        {P.mode !== 'nodes' && (
          <>
            <div className="seg" id="segMode" role="group" aria-label="Type" style={{ marginLeft: 16 }}>
              {MODES.map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  data-v={v}
                  className={P.mode === v ? 'on' : ''}
                  onClick={() => setType(v)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="style-controls">
              <div className="seg" id="segStyle" role="group" aria-label="Style">
                {STYLES.map(([v, label]) => (
                  <button
                    key={v}
                    type="button"
                    data-v={v}
                    className={P.style === v ? 'on' : ''}
                    onClick={() => setStyle(v)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                id="btnPs1"
                className={`ps1-toggle${isPs1Look() ? ' on' : ''}`}
                aria-pressed={isPs1Look()}
                title="Convert active asset to PS1 retro low-poly (64px nearest, binary alpha, hard normals)"
                onClick={() => togglePs1Look()}
              >
                PS1
              </button>
            </div>
            <button
              type="button"
              className="btn sm accent"
              style={{ marginLeft: 8 }}
              title="Upgrade this legacy asset into an editable modular node graph"
              onClick={() => promoteActiveAssetToModularGraph()}
            >
              Convert to Nodes
            </button>
          </>
        )}

        {!inScatter && (
          <div className="seg sm" id="segLayout" role="group" aria-label="Workspace layout" style={{ marginLeft: 6 }}>
            {((nodeLayouts
              ? [
                  ['split', 'Graph'],
                  ['viewport', 'Preview'],
                ]
              : [
                  ['viewport', 'Viewport'],
                  ['split', 'Split'],
                  ['graph', 'Graph'],
                ]) as [StudioViewLayout, string][]).map(([v, label]) => (
              <button
                key={v}
                type="button"
                data-v={v}
                className={(nodeLayouts && v === 'split' ? studioViewLayout !== 'viewport' : studioViewLayout === v) ? 'on' : ''}
                title={`${label} view`}
                onClick={() => setStudioViewLayout(v)}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <div className="grow" />

        <div className="hist" ref={histRef}>
          <button type="button" className="btn sm ghost" id="btnUndo" title="Undo (Ctrl+Z)" aria-label="Undo" disabled={!getHistory().canUndo} onClick={() => undo()}>
            ↶
          </button>
          <button type="button" className="btn sm ghost" id="btnRedo" title="Redo (Ctrl+Shift+Z)" aria-label="Redo" disabled={!getHistory().canRedo} onClick={() => redo()}>
            ↷
          </button>
          <button type="button" className="btn sm ghost" id="btnHistory" aria-haspopup="true" aria-expanded={histOpen} onClick={() => setHistOpen((v) => !v)}>
            History
          </button>
          {histOpen && (
            <div className="menu hist-panel" id="histPanel" role="list">
              {[...getHistory().entries]
                .map((en, i) => ({ en, i }))
                .reverse()
                .map(({ en, i }) => (
                  <button
                    key={i + '-' + en.t}
                    type="button"
                    role="listitem"
                    className={i === getHistory().index ? 'on' : i > getHistory().index ? 'future' : ''}
                    onClick={() => historyJump(i)}
                  >
                    <span>{en.label}</span>
                    <small>{new Date(en.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</small>
                  </button>
                ))}
            </div>
          )}
        </div>

        <button
          type="button"
          className="btn"
          id="btnSave"
          onClick={() => {
            window.dispatchEvent(new CustomEvent('jforge:flush-graph'));
            saveExplicit();
            showInfo('<b>Saved to library</b>', 2200);
          }}
        >
          Save to library
        </button>

        <div className="split" ref={exportSplitRef}>
          {P.mode === 'nodes' && P.geoGraph?.kind === 'texture' ? (
            <button
              type="button"
              className="btn accent"
              id="btnExport"
              onClick={() => void exportStudioTexturePack(1024)}
            >
              Export PBR (.zip)
            </button>
          ) : (
            <button
              type="button"
              className="btn accent"
              id="btnExport"
              onClick={() => void exportGLB()}
            >
              Export GLB
            </button>
          )}
          <button
            type="button"
            className="btn accent caret"
            id="btnCaret"
            aria-label="More export options"
            aria-haspopup="menu"
            aria-expanded={exportMenuOpen}
            onClick={(e) => {
              e.stopPropagation();
              setExportMenuOpen((v) => !v);
            }}
          >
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
          </button>
          <div
            ref={exportMenuRef}
            className="menu"
            id="menuExport"
            role="menu"
            style={{ top: 'calc(100% + 6px)', right: 0 }}
            hidden={!exportMenuOpen}
          >
            {nodeLayouts && workspace === 'materials' ? (
              <>
                {[512, 1024, 2048, 4096].map(size =>
                  <button type="button" role="menuitem" key={size} onClick={() => {
                    setExportMenuOpen(false);
                    void exportStudioTexturePack(size);
                  }}>Export PBR · {size} px</button>)}
                <hr />
                <button type="button" role="menuitem" onClick={() => {
                  setExportMenuOpen(false);
                  openTextureSend(P.geoGraph?.linkedTextureId || null);
                }}>Texture settings and Unreal…</button>
                <button type="button" role="menuitem" onClick={() => {
                  setExportMenuOpen(false);
                  void exportGLB();
                }}>Export preview mesh (.glb)</button>
              </>
            ) : <>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setExportMenuOpen(false);
                void exportGLB();
              }}
            >
              Export GLB
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setExportMenuOpen(false);
                void handleExportLodsZip();
              }}
            >
              Export LODs (.zip)
            </button>
            <button
              type="button"
              role="menuitem"
              title="All LODs as scenes of one GLB with shared textures, plus lod.json and collision.json"
              onClick={() => {
                setExportMenuOpen(false);
                void exportLODBundle();
              }}
            >
              Export LODs as one GLB (.zip)
            </button>
            <button
              type="button"
              role="menuitem"
              title="Trees: one GLB with bones along the branches and a looping Wind animation"
              onClick={() => {
                setExportMenuOpen(false);
                void exportSkinned();
              }}
            >
              Export skinned GLB with wind
            </button>
            <button
              type="button"
              data-k="each"
              role="menuitem"
              disabled={!imgShow()}
              onClick={() => {
                setExportMenuOpen(false);
                void exportPiecesSafe();
              }}
            >
              Export each piece (.zip)
            </button>
            <button
              type="button"
              data-k="check"
              role="menuitem"
              onClick={() => {
                setExportMenuOpen(false);
                void actions.check();
              }}
            >
              Check export size
            </button>
            <hr />
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setExportMenuOpen(false);
                void exportGodot('zip');
              }}
            >
              Export for Godot (.zip)
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setExportMenuOpen(false);
                setGodotOpen(true);
              }}
            >
              Godot connection…
            </button>
            <button
              type="button"
              role="menuitem"
              data-k="bridges"
              onClick={() => {
                setExportMenuOpen(false);
                setBridgesOpen(true);
              }}
            >
              Blender, Unity and Unreal…
            </button>
            {P.mode === 'nodes' && getLastGeoEval()?.pbrChannels && (
              <button
                type="button"
                role="menuitem"
                data-k="textures"
                onClick={() => {
                  setExportMenuOpen(false);
                  openTextureSend(null);
                }}
              >
                Textures: send to Unreal or zip…
              </button>
            )}
            {inGroup && (
              <>
                <hr data-k="groupsep" />
                <button
                  type="button"
                  data-k="group"
                  role="menuitem"
                  onClick={() => {
                    setExportMenuOpen(false);
                    void exportGroup();
                  }}
                >
                  Export group (.glb)
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setExportMenuOpen(false);
                    void exportGodot('zip', true);
                  }}
                >
                  Export group for Godot (.zip)
                </button>
              </>
            )}
            </>}
          </div>
        </div>
      </header>

      {sketchOpen && <SketchDialog onClose={() => setSketchOpen(false)} />}
      {leafDrawOpen && <LeafDrawDialog onClose={() => setLeafDrawOpen(false)} />}
      {activeNodeEditor && P.mode === 'nodes' && P.geoGraph && (() => {
        const targetNode = P.geoGraph.nodes.find((n) => n.id === activeNodeEditor.nodeId);
        if (!targetNode) return null;
        if (activeNodeEditor.kind === 'sketch') {
          let initialStrokes: number[][] = [];
          try {
            const parsed = JSON.parse(String(targetNode.data.params?.strokesJson || '[]'));
            if (Array.isArray(parsed)) initialStrokes = parsed;
          } catch {
            initialStrokes = [];
          }
          return (
            <SketchDialog
              title={`Draw branches · ${targetNode.data.label || 'Branch Sketch'}`}
              initialStrokes={initialStrokes}
              onCommitStrokes={(next) =>
                updateGraphNodeParam(P.geoGraph!, targetNode.id, 'strokesJson', JSON.stringify(next))
              }
              onClose={() => setActiveNodeEditor(null)}
            />
          );
        }
        if (activeNodeEditor.kind === 'mask') {
          return (
            <MaskPaintDialog
              title={`Paint mask · ${targetNode.data.label || 'Paint Mask / Path'}`}
              mode={targetNode.data.params?.mode === 'include' ? 'include' : 'exclude'}
              initialMaskDataUrl={String(targetNode.data.params?.maskDataUrl || '')}
              onCommitMask={(dataUrl) =>
                updateGraphNodeParam(P.geoGraph!, targetNode.id, 'maskDataUrl', dataUrl)
              }
              onClose={() => setActiveNodeEditor(null)}
            />
          );
        }
        return (
          <LeafDrawDialog
            onCommitImage={(dataUrl) =>
              updateGraphNodeParam(P.geoGraph!, targetNode.id, 'imageDataUrl', dataUrl)
            }
            onClose={() => setActiveNodeEditor(null)}
          />
        );
      })()}
      {godotOpen && <GodotDialog inGroup={inGroup} onClose={() => setGodotOpen(false)} />}
      {bridgesOpen && <BridgesDialog inGroup={inGroup} onClose={() => setBridgesOpen(false)} />}
      <main>
        <StudioSidebar
          key={workspaceKey}
          collapsed={libCollapsed}
          onToggleCollapsed={() => setLibCollapsed((v) => !v)}
          onExpand={() => setLibCollapsed(false)}
        />
        <div className="studio-center" ref={centerRef} data-layout={nodeDock ? 'split' : effectiveLayout}>
          <section id="vp" aria-label="Viewport" className={inGroup ? 'group' : undefined}>
            <div id="view" ref={viewRef} />

            {nodeDock && (
              <div className="dock-vp-tools">
                <WorkspacePreview workspace={workspace} />
                <button
                  type="button"
                  className={`btn sm glass${viewToolsOpen ? ' on' : ''}`}
                  aria-pressed={viewToolsOpen}
                  title="View mode, backdrop, wind, LOD, camera and A/B"
                  onClick={() => setViewToolsOpen((v) => !v)}
                >
                  View
                </button>
                <button
                  type="button"
                  className="btn sm glass"
                  aria-label="Expand preview"
                  title="Expand preview"
                  onClick={() => setStudioViewLayout('viewport')}
                >
                  ⤢
                </button>
              </div>
            )}

            {activeGeoPreviewId && (
              <div className="vp-preview-pill glass">
                <span>Previewing: <b>{activeGeoPreviewLabel}</b></span>
                <button
                  type="button"
                  className="iconbtn"
                  title="Return to Group Output"
                  aria-label="Reset node preview"
                  onClick={() => setGeoPreviewNodeId(null)}
                >
                  Reset ×
                </button>
              </div>
            )}

            {gizmoInfo && (
              <div className="vp-gizmo-bar glass" role="toolbar" aria-label="3D Gizmo controls">
                <span className="vp-gizmo-lbl">{gizmoInfo.label}</span>
                {gizmoInfo.enabled && gizmoInfo.modes.length > 0 && (
                  <>
                    <span className="vp-gizmo-sep" />
                    <div className="vp-gizmo-seg" role="group" aria-label="Gizmo mode">
                      {gizmoInfo.modes.map((m) => {
                        const lbl = m === 'translate' ? 'Move' : m === 'rotate' ? 'Rotate' : 'Scale';
                        const hk = m === 'translate' ? 'G' : m === 'rotate' ? 'R' : 'S';
                        return (
                          <button
                            key={m}
                            type="button"
                            className={`vp-gizmo-btn${gizmoInfo.mode === m ? ' on' : ''}`}
                            aria-pressed={gizmoInfo.mode === m}
                            title={`${lbl} (${hk})`}
                            onClick={() => setGeoGizmoMode(m)}
                          >
                            {lbl}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
                {gizmoInfo.enabled && gizmoInfo.points && gizmoInfo.points.length > 0 && (
                  <>
                    <span className="vp-gizmo-sep" />
                    <div className="vp-gizmo-seg" role="group" aria-label="Curve control point">
                      {gizmoInfo.points.map((pt) => (
                        <button
                          key={pt.key}
                          type="button"
                          className={`vp-gizmo-btn${gizmoInfo.activePointKey === pt.key ? ' on' : ''}`}
                          aria-pressed={gizmoInfo.activePointKey === pt.key}
                          onClick={() => setGeoGizmoPoint(pt.key)}
                        >
                          {pt.label}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                <span className="vp-gizmo-sep" />
                <button
                  type="button"
                  className={`vp-gizmo-btn${gizmoInfo.enabled ? ' on' : ''}`}
                  aria-pressed={gizmoInfo.enabled}
                  onClick={() => setGeoGizmoEnabled(!gizmoInfo.enabled)}
                >
                  {gizmoInfo.enabled ? 'Hide' : 'Show'}
                </button>
              </div>
            )}

            {activeGeoPreviewImage && (
              <div className="vp-tex-preview glass">
                <div className="vp-tex-preview-hdr">
                  <span>{activeGeoPreviewLabel}</span>
                  <button
                    type="button"
                    className="iconbtn"
                    title="Close 2D preview"
                    aria-label="Close 2D preview"
                    onClick={() => setGeoPreviewNodeId(null)}
                  >
                    ×
                  </button>
                </div>
                <img src={activeGeoPreviewImage} alt={activeGeoPreviewLabel} />
              </div>
            )}

          <div className="ov tl">
            <div className="seg glass" id="ovViews" role="group" aria-label="View mode">
              {VIEWS.map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  data-v={v}
                  className={viewState.mode === v ? 'on' : ''}
                  onClick={() => setViewMode(v)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="seg glass" id="ovEnv" role="group" aria-label="Background">
              {(Object.keys(ENVS) as EnvName[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  data-v={v}
                  className={envName === v ? 'on' : ''}
                  onClick={() => setEnv(v)}
                >
                  {v === 'studio' ? 'Studio' : 'Sky'}
                </button>
              ))}
            </div>

            {!inScatter && (
              <div className="glass fxchip" id="ovFx">
                <button
                  type="button"
                  className={'fxbtn' + (fxSettings.windOn ? ' on' : '')}
                  id="btnWind"
                  aria-pressed={fxSettings.windOn}
                  onClick={() => setFxSettings({ windOn: !fxSettings.windOn })}
                >
                  Wind
                </button>
                <input
                  type="range"
                  id="rngWind"
                  aria-label="Wind strength"
                  min={0}
                  max={1}
                  step={0.01}
                  value={fxSettings.wind}
                  onChange={(e) => setFxSettings({ wind: +e.target.value, windOn: true })}
                />
                {inGroup && (
                  <>
                    <span className="fxsep" />
                    <label htmlFor="rngSeason">Season</label>
                    <input
                      type="range"
                      id="rngSeason"
                      aria-label="Season"
                      min={0}
                      max={1}
                      step={0.01}
                      value={seasonOf(activeGroup)}
                      onChange={(e) => setSeason(+e.target.value)}
                    />
                    <span className="fxval" id="seasonName">{seasonName(seasonOf(activeGroup))}</span>
                  </>
                )}
              </div>
            )}

            <button
              type="button"
              className="btn sm glass"
              id="btnScatterExit"
              onClick={() => exitScatter()}
            >
              ← Exit scatter
            </button>

            <div className="seg glass" id="ovCam" role="group" aria-label="Camera">
              {([
                ['orbit', 'Orbit'],
                ['walk', 'Walk'],
                ['top', 'Top'],
              ] as [ScatterCam, string][]).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  data-v={v}
                  className={scatterMode?.cfg.scene.cam === v ? 'on' : ''}
                  onClick={() => {
                    if (scatterMode) scApplyCam(v);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="ov tr">
            <div
              className="seg glass mono"
              id="ovLod"
              role="group"
              aria-label="Preview LOD"
              style={{ fontFamily: 'var(--mono)' }}
            >
              {[0, 1, 2].map((i) => (
                <button
                  key={i}
                  type="button"
                  disabled={i >= P.lodCount}
                  className={i === P.previewLod ? 'on' : ''}
                  onClick={() => setPreviewLod(i)}
                >
                  LOD{i}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 6 }}>
              <div className="seg glass" id="ovCamView" role="group" aria-label="Camera angle">
                {([
                  ['3/4', '3/4'],
                  ['front', 'Front'],
                  ['side', 'Side'],
                  ['top', 'Top'],
                ] as [CamAngle, string][]).map(([v, label]) => (
                  <button
                    key={v}
                    type="button"
                    data-v={v}
                    className={camAngle === v ? 'on' : ''}
                    aria-pressed={camAngle === v}
                    onClick={() => setCamAngle(v, true)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {!groupMode && !scatterMode && (
              <div className="seg glass" id="ovCompare" role="group" aria-label="A/B compare">
                {!cmpInfo ? (
                  <button type="button" title="Keep these settings as A and compare your next changes side by side" onClick={() => setCompareA()}>
                    A/B
                  </button>
                ) : (
                  <>
                    <button type="button" title="Keep the current settings as the new A" onClick={() => setCompareA()}>
                      Set A
                    </button>
                    <button type="button" title="Edit A instead (B becomes the reference)" onClick={() => swapCompare()}>
                      Swap
                    </button>
                    <button type="button" title="End compare" onClick={() => clearCompare()}>
                      ×
                    </button>
                  </>
                )}
              </div>
              )}

              <div className="seg glass" id="ovProj" role="group" aria-label="Projection">
                {([
                  ['persp', 'Persp'],
                  ['ortho', 'Ortho'],
                ] as [CamProj, string][]).map(([v, label]) => (
                  <button
                    key={v}
                    type="button"
                    data-v={v}
                    className={camProj === v ? 'on' : ''}
                    aria-pressed={camProj === v}
                    disabled={v === 'ortho' && scatterMode?.cfg.scene.cam === 'walk'}
                    title={v === 'ortho' && scatterMode?.cfg.scene.cam === 'walk' ? 'Not available in Walk camera' : undefined}
                    onClick={() => setCamProj(v)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {cmpInfo && (
            <div
              className="glass"
              id="comparePanel"
              style={{ position: 'absolute', right: 12, top: 96, maxWidth: 300, padding: '8px 10px', borderRadius: 10, fontSize: 12, zIndex: 3 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginBottom: 4 }}>
                <b>A</b>
                <span style={{ opacity: 0.7 }}>left · right</span>
                <b style={{ color: '#B6F36B' }}>B (editing)</b>
              </div>
              {!cmpInfo.active && <div style={{ opacity: 0.7 }}>Shown for a single asset only (not in a group or scatter).</div>}
              <div style={{ fontFamily: 'var(--mono)' }}>
                tris {Math.round(cmpInfo.trisA).toLocaleString()} → {Math.round(cmpInfo.trisB).toLocaleString()}
              </div>
              {cmpInfo.diffs.length === 0 ? (
                <div style={{ opacity: 0.7 }}>No settings differ yet. Change something to compare.</div>
              ) : (
                <div style={{ marginTop: 4, display: 'grid', gap: 2 }}>
                  {cmpInfo.diffs.slice(0, 10).map((d) => (
                    <div key={d.key} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <span style={{ opacity: 0.8 }}>{d.label}</span>
                      <span style={{ fontFamily: 'var(--mono)' }}>
                        {d.a} → {d.b}
                      </span>
                    </div>
                  ))}
                  {cmpInfo.diffs.length > 10 && <div style={{ opacity: 0.6 }}>and {cmpInfo.diffs.length - 10} more</div>}
                </div>
              )}
            </div>
          )}

          <div id="busy" style={{ display: busyActive ? 'flex' : 'none' }}>
            <span className="spin" />
            Working…
          </div>

          <div id="info" style={{ display: infoMsg ? 'block' : 'none' }}>
            {infoMsg && (
              <>
                <span dangerouslySetInnerHTML={{ __html: infoMsg.html }} />
                <button
                  type="button"
                  className="iconbtn x"
                  id="infoX"
                  aria-label="Dismiss"
                  onClick={() => dismissInfo()}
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
              </>
            )}
          </div>

          <div id="drop" style={{ display: dropActive ? 'flex' : 'none' }}>
            Drop image: it becomes the foliage sheet for this mode
          </div>

          <div id="vpBottom" ref={bottomRef}>
            <div className="row1">
              <div className="chip" id="stats">
                {inScatter && scStat ? (
                  <>
                    <div className="l1">
                      <span>
                        <span className="k">instances</span> {Math.round(scStat.inst).toLocaleString()}{' '}
                        <span className="k">/ {Math.round(scStat.total).toLocaleString()}</span>
                      </span>
                      <span>
                        <span className="k">tris</span> {fmtTris(scStat.tris)}
                      </span>
                      <span>
                        <span className="k">draws</span> {scStat.calls}
                      </span>
                      <span>
                        <span className="k">fps</span> {scStat.fps ? scStat.fps.toFixed(0) : '…'}
                      </span>
                    </div>
                    <div className="l2">
                      LOD0 {Math.round(scStat.lod[0] || 0).toLocaleString()} · LOD1{' '}
                      {Math.round(scStat.lod[1] || 0).toLocaleString()} · LOD2{' '}
                      {Math.round(scStat.lod[2] || 0).toLocaleString()}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="l1">
                      <span>
                        <span className="k">tris</span> {Math.round(st.tris).toLocaleString()}
                      </span>
                      <span>
                        <span className="k">verts</span> {st.verts.toLocaleString()}
                      </span>
                      <span>
                        <span className="k">mats</span> {st.mats}
                      </span>
                      <span>
                        <span className="k">tex</span> {st.tex}
                      </span>
                      {st.groupCount > 0 && (
                        <span>
                          <span className="k">group</span> {st.groupCount} assets ·{' '}
                          {Math.round(st.groupTris).toLocaleString()} tris
                        </span>
                      )}
                    </div>
                    <div className="l2">
                      <span id="lodLine">
                        {st.lods
                          ? st.lods.map((t, i) => `LOD${i} ${Math.round(t).toLocaleString()}`).join(' · ')
                          : '…'}
                      </span>
                    </div>
                    {partEntries.length >= 2 && (
                      <div className="l3" id="budgetLine">
                        {partEntries
                          .map(([k, label]) => `${label.split(' ')[0].toLowerCase()} ${fmtK(st.parts[k])}`)
                          .join(' · ')}
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="chip" id="seedChip">
                <span className="k">Seed</span>
                {editingSeed ? (
                  <input
                    ref={seedInputRef}
                    type="text"
                    inputMode="numeric"
                    aria-label="Seed"
                    value={seedDraft}
                    onChange={(e) => setSeedDraft(e.target.value)}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        finishSeedEdit(true);
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        finishSeedEdit(false);
                      }
                    }}
                    onBlur={() => finishSeedEdit(true)}
                  />
                ) : (
                  <span
                    id="seedVal"
                    tabIndex={0}
                    role="button"
                    title="Click to type a seed"
                    onClick={startSeedEdit}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        startSeedEdit();
                      }
                    }}
                  >
                    {P.seed}
                  </span>
                )}
                <button
                  type="button"
                  id="btnRandom"
                  onClick={() => actions.randomize()}
                >
                  Randomize
                </button>
              </div>
            </div>

            <div
              id="pieces"
              className={piecesCollapsed ? 'collapsed' : undefined}
              style={{ display: hidePieces ? 'none' : 'flex' }}
            >
              <div
                className="hdr"
                onDoubleClick={() => setPiecesCollapsed((v) => !v)}
              >
                <button
                  type="button"
                  className="iconbtn chev"
                  id="pcToggle"
                  aria-label={piecesCollapsed ? 'Expand pieces strip' : 'Collapse pieces strip'}
                  onClick={() => setPiecesCollapsed((v) => !v)}
                >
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
                </button>
                <b id="pcTitle">
                  {isClumped && stripView === 'clumps' ? 'Clumps' : 'Pieces'} ({activeAtlas.pieces.length}) ·{' '}
                  {isClumped && stripView === 'clumps'
                    ? `composed from the ${ak === 'grass' ? 'grass' : 'leaf'} sheet`
                    : ak === 'grass'
                      ? 'grass sheet'
                      : 'leaf sheet'}
                </b>
                <div
                  className="seg sm"
                  id="pcView"
                  role="group"
                  aria-label="Pieces strip shows"
                  style={{ display: isClumped ? undefined : 'none' }}
                >
                  <button
                    type="button"
                    data-v="source"
                    className={stripView === 'source' ? 'on' : ''}
                    title="The pieces of the loaded sheet (edits here re-compose the clumps)"
                    onClick={() => setStripView('source')}
                  >
                    Source
                  </button>
                  <button
                    type="button"
                    data-v="clumps"
                    className={stripView === 'clumps' ? 'on' : ''}
                    title="The generated clump pictures the cards use"
                    onClick={() => setStripView('clumps')}
                  >
                    Clumps
                  </button>
                </div>
                <span className="hint" id="pcHint">
                  Click a piece to edit it. Shift+click uses only that piece. Drop an image anywhere to load it.
                </span>
              </div>

              <div className="strip" id="pcStrip">
                {activeAtlas.pieces.map((p, i) => {
                  const tag: string[] = [];
                  if (p.single) tag.push('single');
                  if (p.count > 0) tag.push(`×${p.count}`);
                  else if ((p.weight ?? 1) !== 1) tag.push(`w${Number(p.weight).toFixed(1)}`);
                  if ((p.size ?? 1) !== 1) tag.push(`s${Number(p.size).toFixed(1)}`);

                  return (
                    <div
                      key={`${activeAtlas.name}-${i}-${p.x0}-${p.y0}`}
                      className={`pc${p.on ? '' : ' off'}${i === activeAtlas.sel ? ' sel' : ''}`}
                      title="Click: edit this piece. Shift+click: use only this piece."
                      onClick={(e) => selectPiece(i, e.shiftKey)}
                    >
                      <PieceThumb atlas={activeAtlas} piece={p} />
                      <span className="n">#{i + 1}</span>
                      <button
                        type="button"
                        className={`tg${p.on ? ' on' : ''}`}
                        title="Use this piece"
                        aria-label={`Use piece ${i + 1}`}
                        aria-pressed={p.on}
                        onClick={(e) => {
                          e.stopPropagation();
                          togglePiece(i);
                        }}
                      >
                        {p.on && (
                          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                            <path
                              d="M2 5.2 L4.2 7.4 L8 2.8"
                              fill="none"
                              stroke="#0E0F11"
                              strokeWidth="1.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        )}
                      </button>
                      {tag.length > 0 && <span className="tag">{tag.join(' ')}</span>}
                    </div>
                  );
                })}
              </div>
            </div>

            <div id="dock" style={{ position: 'relative' }}>
              {activeGroup && (
                <>
                  <div className="back" data-gid={activeGroup.id}>
                    <button
                      type="button"
                      id="btnClose"
                      onClick={() => closeGroup()}
                    >
                      <span>←</span>
                      Close group
                    </button>
                    <input
                      type="text"
                      aria-label="Group name"
                      spellCheck={false}
                      value={groupNameDraft !== null ? groupNameDraft : activeGroup.name}
                      onFocus={() => setGroupNameDraft(activeGroup.name)}
                      onChange={(e) => setGroupNameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key === 'Enter') {
                          e.currentTarget.blur();
                        } else if (e.key === 'Escape') {
                          setGroupNameDraft(activeGroup.name);
                          e.currentTarget.blur();
                        }
                      }}
                      onBlur={() => {
                        const val = (groupNameDraft ?? activeGroup.name).trim();
                        if (val && val !== activeGroup.name) {
                          renameGroup(activeGroup.id, val);
                        }
                        setGroupNameDraft(null);
                      }}
                    />
                  </div>

                  <div
                    ref={memRef}
                    className={`mem${memFade.fl ? ' fl' : ''}${memFade.fr ? ' fr' : ''}`}
                    onScroll={updateMemFade}
                    onWheel={(e) => {
                      const el = memRef.current;
                      if (!el) return;
                      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth) {
                        el.scrollLeft += e.deltaY;
                        e.preventDefault();
                      }
                    }}
                  >
                    {activeGroup.members.length === 0 ? (
                      <div style={{ color: 'var(--muted)', alignSelf: 'center', padding: '0 6px' }}>
                        Empty group
                      </div>
                    ) : (
                      activeGroup.members.map((m) => {
                        const a = lib.assets.get(m.assetId);
                        if (!a) return null;
                        const it = groupMode?.items.get(m.assetId);
                        const isSel = m.assetId === ed.id;
                        return (
                          <div
                            key={m.assetId}
                            className={`mc${isSel ? ' sel' : ''}`}
                            role="button"
                            tabIndex={0}
                            data-id={m.assetId}
                            onClick={() => void selectMember(m.assetId)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && e.target === e.currentTarget) {
                                void selectMember(m.assetId);
                              }
                            }}
                          >
                            <span className="nm" title={a.name}>
                              {a.name}
                            </span>
                            <span className="tr">{it ? fmtTris(it.tris) : '…'} tris</span>
                            <button
                              type="button"
                              className="x"
                              aria-label={`Remove ${a.name}`}
                              title="Remove from group"
                              onClick={(e) => {
                                e.stopPropagation();
                                void removeFromGroup(activeGroup.id, m.assetId);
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
                          </div>
                        );
                      })
                    )}
                  </div>

                  <button
                    ref={addMemberBtnRef}
                    type="button"
                    className="addm"
                    onClick={() => setPickerOpen((v) => !v)}
                  >
                    + Add from library
                  </button>

                  <div className="arr">
                    <span>Arrange</span>
                    <div className="seg sm" role="group" aria-label="Arrange">
                      {([
                        ['row', 'Row'],
                        ['grid', 'Grid'],
                        ['scatter', 'Pile'],
                      ] as [ArrangeMode, string][]).map(([v, label]) => (
                        <button
                          key={v}
                          type="button"
                          data-v={v}
                          className={activeGroup.arrange === v ? 'on' : ''}
                          onClick={() => setArrange(v)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    className="scbtn"
                    id="btnScatter"
                    title="Scatter this group over generated terrain to test it in a scene"
                    onClick={() => void enterScatter(activeGroup.id)}
                  >
                    Scatter scene ▸
                  </button>

                  <div
                    ref={pickerRef}
                    className="menu"
                    id="picker"
                    role="menu"
                    hidden={!pickerOpen}
                  >
                    {availableForGroup.length === 0 ? (
                      <div className="confirm">
                        {projectAssets.length
                          ? 'Every asset is already in this group.'
                          : 'The library is empty. Save an asset first.'}
                      </div>
                    ) : (
                      availableForGroup.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setPickerOpen(false);
                            void addToGroup(activeGroup.id, a.id);
                          }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                            {a.thumb && (
                              <img
                                src={a.thumb}
                                alt=""
                                style={{
                                  width: 28,
                                  height: 28,
                                  borderRadius: 4,
                                  objectFit: 'cover',
                                  background: '#1A1D21',
                                }}
                              />
                            )}
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {a.name}
                            </span>
                          </span>
                          <span className="mono" style={{ color: 'var(--muted)', fontSize: 11 }}>
                            {NAMES[a.mode]}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </section>

        {(effectiveLayout === 'split' || nodeDock) && (
          <div
            className={`studio-split-handle${draggingSplit ? ' dragging' : ''}`}
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize node graph panel"
            onPointerDown={(e) => {
              e.preventDefault();
              setDraggingSplit(true);
            }}
          />
        )}

        {effectiveLayout !== 'viewport' && (
          <div
            className="studio-node-wrap"
            style={
              effectiveLayout === 'split' && !nodeDock
                ? { height: graphHeight, flex: `0 0 ${graphHeight}px` }
                : { flex: '1 1 auto', minHeight: 0 }
            }
          >
            <StudioNodeGraph key={workspaceKey} />
          </div>
        )}
        </div>

        <Inspector key={'inspector-' + workspaceKey} />
      </main>

      <div id="shield" style={{ display: busyActive ? 'block' : 'none' }} />

      <input
        type="file"
        id="fileCard"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleFile(f);
        }}
      />
      <input
        type="file"
        id="fileBark"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleFile(f, true);
        }}
      />
      <input
        type="file"
        id="fileRock"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try {
            const [img, url] = await Promise.all([loadImageFile(f), readAsDataURL(f)]);
            setRockImage(img);
            ed.images.rock = url;
            onEdited();
          } catch (err: any) {
            note(err?.message || String(err));
          }
        }}
      />
    </div>
  );
};

export default StudioView;
