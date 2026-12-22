import React, { useState } from 'react';
import { GEO_CATEGORIES, GEO_CATEGORY_COLORS, GEO_NODE_LIST } from '../engine/geo';

/** Library "Nodes" tab: every node by category. Click to add, or drag onto the graph. */
export const NodePalette: React.FC<{ onAdd: (type: string) => void }> = ({ onAdd }) => {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const matches = GEO_NODE_LIST.filter(
    (d) =>
      d.type !== 'group_output' &&
      (!q || `${d.label} ${d.category} ${d.type} ${d.description || ''}`.toLowerCase().includes(q))
  );

  return (
    <div className="node-palette">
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
      {GEO_CATEGORIES.map((cat) => {
        const defs = matches.filter((d) => d.category === cat);
        if (defs.length === 0) return null;
        return (
          <details key={cat + (q ? '-q' : '')} open={q ? true : cat === 'jForge'}>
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
