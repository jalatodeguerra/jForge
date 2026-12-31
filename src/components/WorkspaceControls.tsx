import React from 'react';
import { WORKSPACES, type Workspace } from '../engine/geo/workspaces';
import { getGeoNodeDef } from '../engine/geo/nodes';
import {
  P, getStatsSnapshot, setCamAngle, setCamProj, setViewMode, viewState, getCamAngle, getCamProj,
} from '../engine/forgeEngine';
import { useForgeStore } from '../store/useForgeStore';
import { updateGraphNodeParam } from './StudioNodeInspector';

const icons = {
  geometry: <path d="M9 1.5 16 5.3v7.4L9 16.5l-7-3.8V5.3ZM2 5.3 9 9l7-3.7M9 9v7.5" />,
  materials: <><circle cx="9" cy="9" r="7" /><path d="M4.6 9a4.4 4.4 0 0 1 4.3-4.4M4 13c4.5.8 9.8-4 9.5-9" /></>,
  scenes: <path d="m1.5 13 5-9L10 10l2.4-4 4.1 7ZM7.7 13l2.3-3M2 16h14" />,
};

export function WorkspaceSwitch({ workspace }: { workspace: Workspace }) {
  const open = useForgeStore(s => s.openWorkspace);
  const switching = useForgeStore(s => s.switchingWorkspace);
  return (
    <div className="workspace-switch" role="group" aria-label="Studio workspace" aria-busy={switching}>
      {(Object.keys(WORKSPACES) as Workspace[]).map(id => (
        <button key={id} type="button" data-workspace={id} aria-pressed={workspace === id}
          disabled={switching} onClick={() => void open(id)} title={WORKSPACES[id].label}>
          <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor"
            strokeWidth="1.45" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">{icons[id]}</svg>
          <span>{WORKSPACES[id].label}</span>
        </button>
      ))}
    </div>
  );
}

export function WorkspacePreview({ workspace }: { workspace: Workspace }) {
  if (workspace === 'materials') {
    const preview = P.geoGraph?.nodes.find(n => n.data.nodeType === 'material_preview');
    if (!preview) return null;
    return (
      <select aria-label="Material preview shape" className="workspace-shape glass"
        value={String(preview.data.params.shape || 'sphere')}
        onChange={event => {
          window.dispatchEvent(new CustomEvent('jforge:flush-graph'));
          updateGraphNodeParam(P.geoGraph!, preview.id, 'shape', event.target.value);
        }}>
        <option value="sphere">Sphere</option>
        <option value="plane">Plane</option>
        <option value="cube">Cube</option>
        <option value="cylinder">Cylinder</option>
      </select>
    );
  }
  if (workspace === 'scenes') {
    const overhead = getCamProj() === 'ortho' && getCamAngle() === 'top';
    return (
      <button type="button" className="btn sm glass" aria-pressed={overhead} onClick={() => {
        setCamProj(overhead ? 'persp' : 'ortho');
        setCamAngle(overhead ? '3/4' : 'top');
      }}>{overhead ? 'Perspective' : 'Top view'}</button>
    );
  }
  const wire = viewState.mode === 'wireframe';
  return (
    <button type="button" className={'btn sm glass' + (wire ? ' on' : '')} aria-pressed={wire}
      onClick={() => setViewMode(wire ? 'shaded' : 'wireframe')}>Wireframe</button>
  );
}

export function WorkspaceInspector({ workspace }: { workspace: Workspace }) {
  const graph = P.geoGraph;
  if (!graph) return null;
  if (workspace === 'geometry') {
    const stats = getStatsSnapshot();
    return (
      <div className="workspace-stats" aria-label="Mesh statistics">
        {[[stats.verts, 'Vertices'], [stats.tris, 'Triangles'], [stats.mats, 'Materials']].map(([value, name]) =>
          <span key={name}><b>{value.toLocaleString()}</b>{name}</span>)}
      </div>
    );
  }
  if (workspace !== 'scenes') return null;
  const layers = graph.nodes.filter(n => n.data.nodeType.startsWith('scene_') || n.data.nodeType === 'jforge_asset');
  return (
    <section className="scene-layers" aria-label="Scene layers">
      <strong>Scene layers</strong>
      {!layers.length && <span>Add terrain, scatter or a library asset to get started.</span>}
      {layers.map(n => {
        const name = getGeoNodeDef(n.data)?.label || n.data.nodeType;
        return (
          <button type="button" key={n.id} title={'Inspect ' + name} onClick={() => {
            const store = useForgeStore.getState();
            store.setStudioViewLayout('split');
            store.setSelectedGeoNodeId(n.id);
            window.requestAnimationFrame(() =>
              window.dispatchEvent(new CustomEvent('jforge:focus-node', { detail: n.id })));
          }}>
            <span>{n.data.label || name}</span>
            <small>{n.data.label && n.data.label !== name ? name : 'Inspect'} ›</small>
          </button>
        );
      })}
    </section>
  );
}
