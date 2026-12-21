import { TexAssetSelect, TexCurveWidget, TexGradientWidget } from './TexWidgets';
import React, { memo, useContext, useEffect, useState } from 'react';
import { Handle, Position, useReactFlow, type Node, type NodeProps } from '@xyflow/react';
import { detectImageCropPieces, groupNodeDef, NODE_DEFS, type ImageCropPiece } from '../engine/textureGraph';
import type { TextureNodeCategory, TextureNodeData, TextureParamDef } from '../engine/types';
import { lib } from '../engine/forgeEngine';
import { useForgeStore } from '../store/useForgeStore';

export interface TextureFlowNodeData extends TextureNodeData {
  thumb?: string;
}

export type TextureFlowNode = Node<TextureFlowNodeData, 'textureNode'>;

export const TextureNodeActionsContext = React.createContext<{
  onParamChange: (nodeId: string, key: string, value: number | string) => void;
  onBatchParamChange?: (nodeId: string, patch: Record<string, number | string>) => void;
  onUploadImage?: (nodeId: string, key: string, file: File) => void;
  onOpenStudioImagePicker?: (nodeId: string, key: string) => void;
  onSplitNodeImage?: (nodeId: string, key: string, src: string) => void;
  onPickQuad?: (nodeId: string, draw?: boolean) => void;
  onBakeQuadGrab?: (nodeId: string, replace?: boolean) => void;
} | null>(null);

/** Picker for a Saved Texture node: every texture in this project except the one being edited. */
export const TextureRefSelect: React.FC<{ value: string; onChange: (id: string) => void; className?: string; label: string }> = ({
  value,
  onChange,
  className,
  label,
}) => {
  const version = useForgeStore((s) => s.version);
  const activeId = useForgeStore((s) => s.activeTextureId);
  void version;
  const list = [...lib.textures.values()]
    .filter((t) => t.id !== activeId && (t.projectId || 'default') === (lib.projectId || 'default'))
    .sort((a, b) => a.name.localeCompare(b.name));
  const missing = value && !lib.textures.has(value);
  return (
    <select className={className} aria-label={label} value={value || ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">Pick a saved texture…</option>
      {missing && <option value={value}>(missing texture)</option>}
      {list.map((t) => (
        <option key={t.id} value={t.id}>
          {t.name}
        </option>
      ))}
    </select>
  );
};

export const CATEGORY_COLORS: Record<TextureNodeCategory, string> = {
  Generator: '#6BC2F3',
  Foliage: '#5FD38D',
  Filter: '#F3B66B',
  Tiling: '#4FD1C5',
  PBR: '#C084FC',
  Output: '#B6F36B',
};

function decimalsOf(step = 0.01): number {
  const s = String(step);
  const dot = s.indexOf('.');
  return dot >= 0 ? s.length - dot - 1 : 0;
}

function clampVal(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export interface ImageSliceRowProps {
  nodeId: string;
  src: string;
  cropX: number;
  cropY: number;
  cropW: number;
  cropH: number;
  onBatchParamChange?: (nodeId: string, patch: Record<string, number | string>) => void;
}

export const ImageSliceRow: React.FC<ImageSliceRowProps> = ({
  nodeId,
  src,
  cropX,
  cropY,
  cropW,
  cropH,
  onBatchParamChange,
}) => {
  const [pieces, setPieces] = useState<ImageCropPiece[]>([]);

  useEffect(() => {
    let cancelled = false;
    if (!src) {
      setPieces([]);
      return;
    }
    void detectImageCropPieces(src).then((detected) => {
      if (!cancelled) {
        setPieces(detected);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [src]);

  const isCropped = cropX > 0.005 || cropY > 0.005 || cropW < 0.995 || cropH < 0.995;
  const tol = 0.015;
  const matchedIdx = isCropped
    ? pieces.findIndex(
        (p) =>
          Math.abs(cropX - p.cropX) <= tol &&
          Math.abs(cropY - p.cropY) <= tol &&
          Math.abs(cropW - p.cropW) <= tol &&
          Math.abs(cropH - p.cropH) <= tol
      )
    : -1;
  const selectValue = !isCropped ? '-1' : matchedIdx >= 0 ? String(matchedIdx) : 'custom';

  return (
    <div className="tex-node-slice-row nodrag nopan">
      <span className="tex-node-param-lbl">Slice</span>
      <select
        className="tex-node-select nodrag nopan"
        aria-label="Slice"
        value={selectValue}
        onChange={(e) => {
          const val = e.target.value;
          if (val === '-1') {
            onBatchParamChange?.(nodeId, { cropX: 0, cropY: 0, cropW: 1, cropH: 1 });
          } else {
            const idx = Number(val);
            const piece = Number.isInteger(idx) ? pieces[idx] : undefined;
            if (piece) {
              onBatchParamChange?.(nodeId, {
                cropX: piece.cropX,
                cropY: piece.cropY,
                cropW: piece.cropW,
                cropH: piece.cropH,
              });
            }
          }
        }}
      >
        <option value="-1">Full Image</option>
        {pieces.map((p, i) => (
          <option key={`${p.label}-${i}`} value={String(i)}>
            {`${p.label} (${p.width}×${p.height})`}
          </option>
        ))}
        {selectValue === 'custom' && <option value="custom">Custom Crop</option>}
      </select>
      {isCropped && (
        <button
          type="button"
          className="tex-crop-reset nodrag nopan"
          title="Reset crop to full image"
          onClick={() =>
            onBatchParamChange?.(nodeId, { cropX: 0, cropY: 0, cropW: 1, cropH: 1 })
          }
        >
          Reset
        </button>
      )}
    </div>
  );
};

export const TextureNode: React.FC<NodeProps<TextureFlowNode>> = memo(
  ({ id, data, selected }) => {
    const { deleteElements } = useReactFlow();
    const actions = useContext(TextureNodeActionsContext);
    const def = data.nodeType === 'group' ? groupNodeDef(data.group) : NODE_DEFS[data.nodeType];
    if (!def) return null;

    const isOutput = data.nodeType === 'output';
    const accent = CATEGORY_COLORS[def.category] || '#B6F36B';
    const title = data.label || def.label;
    const hasInputs = def.inputs.length > 0;
    const hasOutputs = !isOutput && def.outputs.length > 0;

    const renderParam = (p: TextureParamDef) => {
      const rawVal = data.params?.[p.key] ?? p.fallback?.(data.params || {}) ?? p.default;

      if (p.inspectorOnly) return null;

      if (p.type === 'asset') {
        return (
          <div key={p.key} className="tex-node-param-row">
            <span className="tex-node-param-lbl">{p.label}</span>
            <TexAssetSelect
              className="tex-node-select nodrag nopan"
              label={p.label}
              value={String(rawVal || '')}
              onChange={(v) => actions?.onParamChange(id, p.key, v)}
            />
          </div>
        );
      }

      if (p.type === 'curve' || p.type === 'gradient') {
        const W = p.type === 'curve' ? TexCurveWidget : TexGradientWidget;
        return (
          <W key={p.key} compact label={p.label} value={String(rawVal)} onChange={(v) => actions?.onParamChange(id, p.key, v)} />
        );
      }

      if (p.type === 'range') {
        const min = p.min ?? 0;
        const max = p.max ?? 1;
        const step = p.step ?? 0.01;
        const dec = decimalsOf(step);
        const num = typeof rawVal === 'number' ? rawVal : Number(rawVal);
        const safeVal = clampVal(Number.isFinite(num) ? num : Number(p.default), min, max);
        const pct = max > min ? ((safeVal - min) / (max - min)) * 100 : 0;

        return (
          <div key={p.key} className="tex-node-slider">
            <div className="tex-node-slider-fill" style={{ width: `${pct}%` }} />
            <span className="tex-node-slider-lbl">{p.label}</span>
            <span className="tex-node-slider-val">{safeVal.toFixed(dec)}</span>
            <input
              type="range"
              className="tex-node-range nodrag nopan"
              aria-label={p.label}
              min={min}
              max={max}
              step={step}
              value={safeVal}
              onChange={(e) => {
                const v = clampVal(Number(Number(e.target.value).toFixed(dec)), min, max);
                actions?.onParamChange(id, p.key, v);
              }}
            />
          </div>
        );
      }

      if (p.type === 'select') {
        const strVal = String(rawVal);
        return (
          <div key={p.key} className="tex-node-param-row">
            <span className="tex-node-param-lbl">{p.label}</span>
            <select
              className="tex-node-select nodrag nopan"
              aria-label={p.label}
              value={strVal}
              onChange={(e) => actions?.onParamChange(id, p.key, e.target.value)}
            >
              {(p.options || []).map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        );
      }

      if (p.type === 'texture') {
        return (
          <div key={p.key} className="tex-node-param-row">
            <span className="tex-node-param-lbl">{p.label}</span>
            <TextureRefSelect
              className="tex-node-select nodrag nopan"
              label={p.label}
              value={String(rawVal || '')}
              onChange={(v) => actions?.onParamChange(id, p.key, v)}
            />
          </div>
        );
      }

      if (p.type === 'image') {
        const strSrc = String(rawVal || '');
        const hasSrc = Boolean(strSrc);
        const rawCx = Number(data.params?.cropX ?? 0);
        const rawCy = Number(data.params?.cropY ?? 0);
        const rawCw = Number(data.params?.cropW ?? 1);
        const rawCh = Number(data.params?.cropH ?? 1);
        const cropX = clampVal(Number.isFinite(rawCx) ? rawCx : 0, 0, 0.998);
        const cropY = clampVal(Number.isFinite(rawCy) ? rawCy : 0, 0, 0.998);
        const cropW = clampVal(Number.isFinite(rawCw) ? rawCw : 1, 0.002, 1);
        const cropH = clampVal(Number.isFinite(rawCh) ? rawCh : 1, 0.002, 1);
        return (
          <React.Fragment key={p.key}>
            <div className="tex-node-img-controls nodrag nopan">
              <label className="tex-node-img-btn nodrag nopan" title="Upload image file">
                Upload
                <input
                  type="file"
                  accept="image/*"
                  className="nodrag nopan"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) actions?.onUploadImage?.(id, p.key, f);
                    e.target.value = '';
                  }}
                />
              </label>
              <button
                type="button"
                className="tex-node-img-btn nodrag nopan"
                title="Pick image from Studio or Assets"
                onClick={() => actions?.onOpenStudioImagePicker?.(id, p.key)}
              >
                From Studio
              </button>
              {hasSrc && (
                <>
                  {data.nodeType === 'image' && (
                    <button
                      type="button"
                      className="tex-node-img-btn nodrag nopan"
                      title="Split spritesheet into individual pieces like Studio"
                      onClick={() => actions?.onSplitNodeImage?.(id, p.key, strSrc)}
                    >
                      Split
                    </button>
                  )}
                  <button
                    type="button"
                    className="tex-node-img-btn clear nodrag nopan"
                    title="Clear image"
                    aria-label="Clear image"
                    onClick={() => actions?.onParamChange(id, p.key, '')}
                  >
                    ×
                  </button>
                </>
              )}
            </div>
            {data.nodeType === 'image' && p.key === 'src' && hasSrc && (
              <ImageSliceRow
                nodeId={id}
                src={strSrc}
                cropX={cropX}
                cropY={cropY}
                cropW={cropW}
                cropH={cropH}
                onBatchParamChange={actions?.onBatchParamChange}
              />
            )}
            {data.nodeType === 'quad_grab' && p.key === 'src' && hasSrc && (
              <div className="tex-node-quad-row nodrag nopan">
                <button
                  type="button"
                  className="tex-node-img-btn nodrag nopan"
                  title="Open source image in preview panel to drag or draw 4 corners"
                  onClick={() => actions?.onPickQuad?.(id, false)}
                >
                  Pick Quad
                </button>
                <button
                  type="button"
                  className="tex-node-img-btn nodrag nopan"
                  title="Bake grabbed texture to an Image node"
                  onClick={() => actions?.onBakeQuadGrab?.(id, false)}
                >
                  Bake
                </button>
              </div>
            )}
          </React.Fragment>
        );
      }

      const colorVal = String(rawVal);
      return (
        <div key={p.key} className="tex-node-param-row">
          <span className="tex-node-param-lbl">{p.label}</span>
          <div className="tex-node-color-wrap">
            <label className="tex-node-color-swatch nodrag nopan" style={{ background: colorVal }}>
              <input
                type="color"
                className="nodrag nopan"
                aria-label={p.label}
                value={colorVal}
                onChange={(e) => actions?.onParamChange(id, p.key, e.target.value)}
              />
            </label>
            <span className="tex-node-color-hex">{colorVal}</span>
          </div>
        </div>
      );
    };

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

        <div className="tex-node-top-thumb">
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

        {def.params.length > 0 && (
          <div className="tex-node-params">{def.params.map(renderParam)}</div>
        )}
      </div>
    );
  }
);

TextureNode.displayName = 'TextureNode';
