import React from 'react';
import { ViewportPortal, type Node } from '@xyflow/react';
import type { GeoFrame } from '../engine/geo/types';

/** Boxes sized to their member nodes, so they follow when a node is moved. */
export function GraphFrames({
  frames,
  nodes,
  onRename,
  onRemove,
}: {
  frames: GeoFrame[];
  nodes: Node[];
  onRename: (id: string, label: string) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <ViewportPortal>
      {frames.map((f) => {
        const members = nodes.filter((n) => f.nodeIds.includes(n.id));
        if (members.length === 0) return null;
        const x = Math.min(...members.map((n) => n.position.x)) - 20;
        const y = Math.min(...members.map((n) => n.position.y)) - 40;
        const right = Math.max(...members.map((n) => n.position.x + (n.measured?.width ?? 200))) + 20;
        const bottom = Math.max(...members.map((n) => n.position.y + (n.measured?.height ?? 120))) + 20;
        return (
          <div
            key={f.id}
            className="graph-frame"
            style={{ transform: `translate(${x}px, ${y}px)`, width: right - x, height: bottom - y }}
          >
            <div className="graph-frame-head nodrag nopan">
              <input
                key={f.label}
                aria-label="Frame name"
                defaultValue={f.label}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
                onBlur={(e) => {
                  if (e.target.value !== f.label) onRename(f.id, e.target.value);
                }}
              />
              <button type="button" aria-label="Remove frame" onClick={() => onRemove(f.id)}>
                ×
              </button>
            </div>
          </div>
        );
      })}
    </ViewportPortal>
  );
}
