import { useForgeStore } from '../store/useForgeStore';
import { currentWorkspace } from '../store/workspaceSessions';
import { WORKSPACES, workspaceNode } from '../engine/geo/workspaces';
import React, { useState } from 'react';
import { GEO_CATEGORIES, GEO_CATEGORY_COLORS, GEO_NODE_LIST } from '../engine/geo';

export function NodeScope() {
  const allNodes = useForgeStore(s => s.allNodes);
  const setAllNodes = useForgeStore(s => s.setAllNodes);
  return (
    <div className="seg sm node-scope" role="group" aria-label="Node filter">
      <button type="button" className={!allNodes ? 'on' : ''} aria-pressed={!allNodes}
        onClick={() => setAllNodes(false)}>{WORKSPACES[currentWorkspace()].label}</button>
      <button type="button" className={allNodes ? 'on' : ''} aria-pressed={allNodes}
        onClick={() => setAllNodes(true)}>All nodes</button>
    </div>
  );
}

/** Library and Add Node use the same filter. Existing mixed graphs remain editable. */
export const NodePalette: React.FC<{ onAdd: (type: string) => void }> = ({ onAdd }) => {
  const workspace = currentWorkspace();
  const allNodes = useForgeStore(s => s.allNodes);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const matches = GEO_NODE_LIST.filter(
    (d) =>
      d.type !== 'group_output' && (allNodes || workspaceNode(workspace, d)) &&
      (!q || `${d.label} ${d.category} ${d.type} ${d.description || ''}`.toLowerCase().includes(q))
  );

  return (
    <div className="node-palette">
      <NodeScope />
      <label className="search">
        <input
          type="search"
          placeholder="Search nodes…"
          aria-label="Search nodes"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
        />
      </label>
      {!matches.length && <small>No matches{!allNodes && ' in ' + WORKSPACES[workspace].label + '. Try All nodes'}.</small>}
      {GEO_CATEGORIES.map((cat) => {
        const defs = matches.filter((d) => d.category === cat);
        if (defs.length === 0) return null;
        return (
          <details key={cat + (q ? '-q' : '')} open={q ? true : cat === WORKSPACES[workspace].primary}>
            <summary>
              <span className="dot" style={{ background: GEO_CATEGORY_COLORS[cat] }} />
              {cat}
              <span className="ct">{defs.length}</span>
            </summary>
            {defs.map((d) => (
              <button
                key={d.type}
                type="button"
                draggable
                title={d.description || d.label}
                onDragStart={(e) => {
                  e.dataTransfer.setData('application/x-jforge-node', d.type);
                  e.dataTransfer.effectAllowed = 'copy';
                }}
                onClick={() => onAdd(d.type)}
              >
                {d.label}
              </button>
            ))}
          </details>
        );
      })}
    </div>
  );
};
