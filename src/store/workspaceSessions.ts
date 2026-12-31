import type { Viewport } from '@xyflow/react';
import {
  P, ed, lib, camera, controls, flushSave, flushPendingRebuild, groupMode, scatterMode,
  getCamAngle, getCamProj, getEnvName, setCamAngle, setCamProj, setEnv, setViewMode, viewState, resize,
} from '../engine/forgeEngine';
import { graphWorkspace, type Workspace } from '../engine/geo/workspaces';
import type { GeoGraphData } from '../engine/geo/types';
import { getHistory, historyFlush, resumeHistory } from '../engine/history';
import type { StudioViewLayout } from './useForgeStore';

type DocumentRef = { id: string; source: 'asset' | 'texture' };

function captureView() {
  return {
    angle: getCamAngle(), projection: getCamProj(), mode: viewState.mode, environment: getEnvName(),
    position: camera.position.clone(), target: controls.target.clone(), zoom: camera.zoom,
    halfHeight: camera.userData.hh,
  };
}

interface Session extends DocumentRef {
  layout: StudioViewLayout;
  history: ReturnType<typeof getHistory>;
  view: ReturnType<typeof captureView>;
  canvas?: Viewport;
  linked?: { updated: number; graph: GeoGraphData };
}

// Keep at most three undo stacks. The documents themselves always live in the project library.
const sessions = new Map<Workspace, Session>();
let project: string | undefined;

export function currentWorkspace(): Workspace {
  return graphWorkspace(P.mode === 'nodes' ? P.geoGraph : null);
}

function sessionFor(workspace: Workspace) {
  if (project !== lib.projectId) {
    project = lib.projectId;
    sessions.clear();
  }
  return sessions.get(workspace);
}

function activeDocument(): DocumentRef | null {
  const linked = P.geoGraph?.linkedTextureId;
  if (linked) return { id: linked, source: 'texture' };
  return ed.id ? { id: ed.id, source: 'asset' } : null;
}

export function initialCanvasView() {
  const doc = activeDocument();
  const saved = sessionFor(currentWorkspace());
  return saved && doc?.source === saved.source && doc.id === saved.id ? saved.canvas : undefined;
}

export function suspendWorkspace(layout: StudioViewLayout) {
  if (P.mode !== 'nodes' || groupMode || scatterMode) return;
  const workspace = currentWorkspace();
  // First collect the canvas debounce, then build the thumbnail and persist even a fresh draft.
  const detail = { canvas: layout === 'viewport' ? initialCanvasView() : undefined };
  window.dispatchEvent(new CustomEvent('jforge:flush-graph', { detail }));
  flushPendingRebuild();
  flushSave();
  historyFlush();
  const doc = activeDocument();
  if (!doc) return;
  sessionFor(workspace);
  // Legacy texture records store just the texture network. Remember the Studio preview too.
  const texture = doc.source === 'texture' && lib.textures.get(doc.id);
  const linked = texture && P.geoGraph ? { updated: texture.updated, graph: structuredClone(P.geoGraph) } : undefined;
  sessions.set(workspace, { ...doc, layout, history: getHistory(), view: captureView(), canvas: detail.canvas, linked });
}

/** Prefer this project's last open document, then its most recently edited matching record. */
export function workspaceTarget(workspace: Workspace) {
  const saved = sessionFor(workspace);
  let recent: DocumentRef | undefined;
  let latest = -Infinity;
  for (const asset of lib.assets.values()) {
    if ((asset.projectId || 'default') !== lib.projectId || asset.mode !== 'nodes' ||
        graphWorkspace(asset.params.geoGraph) !== workspace) continue;
    if (saved?.source === 'asset' && saved.id === asset.id) return { doc: saved, saved };
    if (asset.updated > latest) {
      recent = { id: asset.id, source: 'asset' };
      latest = asset.updated;
    }
  }
  if (workspace === 'materials') {
    for (const texture of lib.textures.values()) {
      if ((texture.projectId || 'default') !== lib.projectId) continue;
      if (saved?.source === 'texture' && saved.id === texture.id) return { doc: saved, saved };
      if (texture.updated > latest) {
        recent = { id: texture.id, source: 'texture' };
        latest = texture.updated;
      }
    }
  }
  return { doc: recent, saved: undefined };
}

export function restoreWorkspace(workspace: Workspace, saved?: Session) {
  flushPendingRebuild();
  const view = saved?.view;
  setCamProj(view?.projection ?? 'persp');
  setCamAngle(view?.angle ?? '3/4');
  const environment = view?.environment ?? (workspace === 'scenes' ? 'sky' : 'studio');
  if (environment !== getEnvName()) setEnv(environment);
  setViewMode(view?.mode ?? 'shaded');
  if (saved && view) {
    camera.position.copy(view.position);
    controls.target.copy(view.target);
    camera.zoom = view.zoom;
    if (view.halfHeight != null) camera.userData.hh = view.halfHeight;
    resize();
    controls.update();
    resumeHistory(saved.history);
  }
}
