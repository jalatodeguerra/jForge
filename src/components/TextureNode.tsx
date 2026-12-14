import React, { memo } from 'react';
import { Handle, Position, useReactFlow, type Node, type NodeProps } from '@xyflow/react';
import { NODE_DEFS } from '../engine/textureGraph';
import type { TextureNodeCategory, TextureNodeData } from '../engine/types';

export interface TextureFlowNodeData extends TextureNodeData {
  thumb?: string;
}

export type TextureFlowNode = Node<TextureFlowNodeData, 'textureNode'>;

const CATEGORY_COLORS: Record<TextureNodeCategory, string> = {
  Generator: '#6BC2F3',
  Filter: '#F3B66B',
  PBR: '#C084FC',
  Output: '#B6F36B',
};

export const TextureNode: React.FC<NodeProps<TextureFlowNode>> = memo(
  ({ id, data, selected }) => {
    const { deleteElements } = useReactFlow();
    const def = NODE_DEFS[data.nodeType];
    if (!def) return null;

    const isOutput = data.nodeType === 'output';
    const accent = CATEGORY_COLORS[def.category] || '#B6F36B';
    const title = data.label || def.label;
    const hasInputs = def.inputs.length > 0;
    const hasOutputs = !isOutput && def.outputs.length > 0;

    return (
      <div
        className={`tex-node${selected ? ' sel' : ''}${isOutput ? ' is-output' : ''}`}
        style={{ '--node-accent': accent } as React.CSSProperties}
      >
        <div className="tex-node-hdr">
          <span className="tex-node-badge">{def.category}</span>
          <span className="tex-node-title" title={title}>
            {title}
          </span>
          <button
            type="button"
            className="tex-node-del nodrag nopan"
            disabled={isOutput}
            aria-label={isOutput ? 'Output node cannot be deleted' : `Delete ${title}`}
            title={isOutput ? 'Output node cannot be deleted' : 'Delete node'}
            onClick={(e) => {
              e.stopPropagation();
              if (!isOutput) {
                void deleteElements({ nodes: [{ id }] });
              }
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

        {(hasInputs || hasOutputs) && (
          <div className="tex-node-ports">
            <div className="tex-ports-col in">
              {def.inputs.map((port) => (
                <div key={port.id} className="tex-port-row in">
                  <Handle
                    type="target"
                    position={Position.Left}
                    id={port.id}
                    className="tex-handle tex-handle-in"
                  />
                  <span className="tex-port-lbl">{port.label}</span>
                </div>
              ))}
            </div>
            {hasOutputs && (
              <div className="tex-ports-col out">
                {def.outputs.map((port) => (
                  <div key={port.id} className="tex-port-row out">
                    <span className="tex-port-lbl">{port.label}</span>
                    <Handle
                      type="source"
                      position={Position.Right}
                      id={port.id}
                      className="tex-handle tex-handle-out"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="tex-node-preview">
          <div className="tex-node-thumb-box">
            {data.thumb ? (
              <img
                src={data.thumb}
                alt={`${title} preview`}
                className="tex-node-thumb"
                draggable={false}
              />
            ) : (
              <div className="tex-node-thumb-ph">…</div>
            )}
          </div>
          <div className="tex-node-out-ind">
            <span className="dot" />
            <span>{isOutput ? 'Output (Albedo)' : 'Output'}</span>
          </div>
        </div>
      </div>
    );
  }
);

TextureNode.displayName = 'TextureNode';
