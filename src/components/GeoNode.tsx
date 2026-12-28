import { brickRows } from '../engine/textureGraph';
import React, { memo, useContext, useEffect } from 'react';
import { Handle, Position, useUpdateNodeInternals, type Node, type NodeProps } from '@xyflow/react';
import {
  GEO_CATEGORY_COLORS,
  getGeoNodeDef,
  loadGeoGroupLibrary,
  SOCKET_COLORS,
  SUBGRAPH_NEW_PORT_HANDLE,
  type GeoExposedInput,
  type GeoGraphNodeData,
  type GeoNodeStats,
  type GeoPortDef,
  type GeoSocketType,
  type Vec3,
} from '../engine/geo';
import { exportFromNode, kitList, kitsFor, lib, rememberKit } from '../engine/forgeEngine';
import { nodeKitUse, nodeSetting } from '../engine/geo/kitNodes';
import { useForgeStore } from '../store/useForgeStore';
import { TexAssetSelect, TexCurveWidget, TexGradientWidget } from './TexWidgets';

export interface GeoFlowNodeData extends GeoGraphNodeData {
  stats?: GeoNodeStats;
  error?: string;
  thumbUrl?: string;
  isPreviewed?: boolean;
  connectedInputs?: string[];
  exposedInputs?: GeoExposedInput[];
  rerouteSocketType?: GeoSocketType;
}

export type GeoFlowNode = Node<GeoFlowNodeData, 'geoNode'>;

export interface GeoNodeActions {
  onParamChange: (nodeId: string, key: string, value: any) => void;
  onPreviewNode: (nodeId: string) => void;
  onToggleMute: (nodeId: string) => void;
  onEnterGroup?: (nodeId: string) => void;
  onTogglePortEditor?: () => void;
}

export const GeoNodeActionsContext = React.createContext<GeoNodeActions | null>(null);

function decimalsOf(step = 0.01): number {
  const s = String(step);
  const dot = s.indexOf('.');
  return dot >= 0 ? s.length - dot - 1 : 0;
}

function fmtCount(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k`;
  return String(n);
}

const GeoTextureSelect: React.FC<{
  value: string;
  onChange: (id: string) => void;
  label: string;
}> = ({ value, onChange, label }) => {
  const version = useForgeStore((s) => s.version);
  void version;
  const list = [...lib.textures.values()]
    .filter((t) => (t.projectId || 'default') === (lib.projectId || 'default'))
    .sort((a, b) => a.name.localeCompare(b.name));
  const missing = value && !lib.textures.has(value);
  return (
    <select
      className="tex-node-select nodrag nopan"
      aria-label={label}
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">Pick texture…</option>
      {missing && <option value={value}>(missing)</option>}
      {list.map((t) => (
        <option key={t.id} value={t.id}>
          {t.name}
        </option>
      ))}
    </select>
  );
};

const GeoGroupSelect: React.FC<{
  value: string;
  onChange: (id: string) => void;
  label: string;
}> = ({ value, onChange, label }) => {
  const version = useForgeStore((s) => s.version);
  void version;
  const list = loadGeoGroupLibrary();
  const missing = value && !list.some((g) => g.id === value);
  return (
    <select
      className="tex-node-select nodrag nopan"
      aria-label={label}
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">Pick node group…</option>
      {missing && <option value={value}>(missing)</option>}
      {list.map((g) => (
        <option key={g.id} value={g.id}>
          {g.name}
        </option>
      ))}
    </select>
  );
};

/** The kit choice on a node's card, once there is a kit to choose (or one it asks for). */
const NodeKitRow: React.FC<{ data: GeoFlowNodeData; onPick: (id: string) => void }> = ({ data, onPick }) => {
  useForgeStore((s) => s.version);
  const use = nodeKitUse(data);
  if (!use) return null;
  const id = String(nodeSetting(data, 'kit') || '');
  if (!id && !kitList().length) return null;
  const kits = kitsFor(use);
  return (
    <div className="geo-node-kit">
      <div className="tex-node-param-row">
        <span className="tex-node-param-lbl">Kit</span>
        <select
          className="tex-node-select nodrag nopan"
          aria-label="Kit"
          value={id}
          onChange={(e) => {
            rememberKit(e.target.value);
            onPick(e.target.value);
          }}
        >
          <option value="">None</option>
          {kits.map((k) => (
            <option key={k.id} value={k.id}>
              {k.name}
            </option>
          ))}
          {id && !kits.some((k) => k.id === id) && <option value={id}>Missing kit</option>}
        </select>
      </div>
    </div>
  );
};

export const GeoNode: React.FC<NodeProps<GeoFlowNode>> = memo(({ id, data, selected }) => {
  const updateNodeInternals = useUpdateNodeInternals();
  const actions = useContext(GeoNodeActionsContext);
  const def = getGeoNodeDef(data);

  const isOutput = data.nodeType === 'group_output';
  const isGroupInput = data.nodeType === 'group_input';
  const isSubIn = data.nodeType === 'subgraph_in';
  const isSubOut = data.nodeType === 'subgraph_out';
  const isSubBoundary = isSubIn || isSubOut;

  const inputs: GeoPortDef[] = def?.inputs || [];
  const outputs: GeoPortDef[] = isGroupInput
    ? (data.exposedInputs || []).map((inp) => ({
        id: inp.id,
        label: inp.label,
        type: inp.type,
      }))
    : def?.outputs || [];

  const portSignature = `${inputs.map((p) => `${p.id}:${p.type}`).join(',')}|${outputs.map((p) => `${p.id}:${p.type}`).join(',')}|${data.nodeType}`;
  useEffect(() => {
    updateNodeInternals(id);
  }, [id, portSignature, updateNodeInternals]);

  if (!def) return null;

  if (data.nodeType === 'reroute') {
    const sockType = data.rerouteSocketType || 'any';
    const dotColor = SOCKET_COLORS[sockType] || '#CBD5E1';
    return (
      <div
        className={`geo-reroute-node${selected ? ' sel' : ''}`}
        style={{ '--sock-color': dotColor } as React.CSSProperties}
        title={`Reroute (${sockType})`}
      >
        <Handle type="target" position={Position.Left} id="in" className="geo-reroute-handle in" />
        <span className="geo-reroute-dot" />
        <Handle type="source" position={Position.Right} id="out" className="geo-reroute-handle out" />
      </div>
    );
  }

  const accent = GEO_CATEGORY_COLORS[def.category] || '#00D6A3';
  const title = data.label || def.label;
  const connectedSet = new Set(data.connectedInputs || []);

  const canPreview =
    !isSubBoundary &&
    (outputs.some(
      (o) =>
        o.type === 'geometry' ||
        o.type === 'skeleton' ||
        o.type === 'image' ||
        o.type === 'material'
    ) ||
      data.nodeType === 'viewer');

  const setActiveNodeEditor = useForgeStore((s) => s.setActiveNodeEditor);

  const renderInlineControl = (
    key: string,
    label: string,
    type: 'range' | 'int' | 'bool' | 'select' | 'color' | 'vec3' | 'string' | 'curve' | 'gradient' | 'asset' | 'texture' | 'image_file' | 'group_select',
    val: any,
    meta: { min?: number; max?: number; step?: number; default?: any; options?: { value: string; label: string }[] } = {}
  ) => {
    if (type === 'image_file') {
      const hasImg = typeof val === 'string' && val.length > 0;
      return (
        <div key={key} className="tex-node-param-row">
          <span className="tex-node-param-lbl">{label}</span>
          <div className="geo-img-picker nodrag nopan">
            <label className="btn sm ghost" style={{ padding: '2px 7px', fontSize: 11, cursor: 'pointer' }}>
              {hasImg ? 'Replace…' : 'Load…'}
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  const reader = new FileReader();
                  reader.onload = () => actions?.onParamChange(id, key, String(reader.result || ''));
                  reader.readAsDataURL(f);
                }}
              />
            </label>
            {hasImg && (
              <button
                type="button"
                className="btn sm ghost"
                style={{ padding: '2px 5px', fontSize: 11 }}
                title="Clear image"
                onClick={() => actions?.onParamChange(id, key, '')}
              >
                ×
              </button>
            )}
          </div>
        </div>
      );
    }

    if (type === 'curve' || type === 'gradient') {
      const W = type === 'curve' ? TexCurveWidget : TexGradientWidget;
      return (
        <W
          key={key}
          compact
          label={label}
          value={String(val ?? '')}
          onChange={(v) => actions?.onParamChange(id, key, v)}
        />
      );
    }

    if (type === 'asset') {
      return (
        <div key={key} className="tex-node-param-row">
          <span className="tex-node-param-lbl">{label}</span>
          <TexAssetSelect
            className="tex-node-select nodrag nopan"
            label={label}
            value={String(val || '')}
            onChange={(v) => actions?.onParamChange(id, key, v)}
          />
        </div>
      );
    }

    if (type === 'texture') {
      return (
        <div key={key} className="tex-node-param-row">
          <span className="tex-node-param-lbl">{label}</span>
          <GeoTextureSelect
            label={label}
            value={String(val || '')}
            onChange={(v) => actions?.onParamChange(id, key, v)}
          />
        </div>
      );
    }

    if (type === 'group_select') {
      return (
        <div key={key} className="tex-node-param-row">
          <span className="tex-node-param-lbl">{label}</span>
          <GeoGroupSelect
            label={label}
            value={String(val || '')}
            onChange={(v) => actions?.onParamChange(id, key, v)}
          />
        </div>
      );
    }

    if (type === 'bool') {
      return (
        <label key={key} className="geo-node-bool nodrag nopan">
          <input
            type="checkbox"
            checked={Boolean(val)}
            onChange={(e) => actions?.onParamChange(id, key, e.target.checked)}
          />
          <span>{label}</span>
        </label>
      );
    }

    if (type === 'select') {
      return (
        <div key={key} className="tex-node-param-row">
          <span className="tex-node-param-lbl">{label}</span>
          <select
            className="tex-node-select nodrag nopan"
            aria-label={label}
            value={String(val ?? meta.default ?? '')}
            onChange={(e) => actions?.onParamChange(id, key, e.target.value)}
          >
            {(meta.options || []).map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      );
    }

    if (type === 'color') {
      const hex = typeof val === 'string' && /^#[0-9a-f]{6}$/i.test(val) ? val : '#7a8a78';
      return (
        <div key={key} className="tex-node-param-row">
          <span className="tex-node-param-lbl">{label}</span>
          <div className="geo-node-color-wrap nodrag nopan">
            <input
              type="color"
              aria-label={label}
              value={hex}
              onChange={(e) => actions?.onParamChange(id, key, e.target.value)}
            />
            {meta.default === '' && val && (
              <button
                type="button"
                className="geo-node-clear"
                title="Reset to default color"
                onClick={() => actions?.onParamChange(id, key, '')}
              >
                ×
              </button>
            )}
          </div>
        </div>
      );
    }

    if (type === 'string') {
      return (
        <div key={key} className="tex-node-param-row">
          <span className="tex-node-param-lbl">{label}</span>
          <input
            type="text"
            className="geo-node-text nodrag nopan"
            aria-label={label}
            value={String(val ?? '')}
            onChange={(e) => actions?.onParamChange(id, key, e.target.value)}
          />
        </div>
      );
    }

    if (type === 'vec3') {
      const arr: Vec3 = Array.isArray(val)
        ? [Number(val[0]) || 0, Number(val[1]) || 0, Number(val[2]) || 0]
        : [0, 0, 0];
      const setAxis = (idx: number, raw: string) => {
        const next: Vec3 = [...arr];
        const parsed = Number(raw);
        next[idx] = Number.isFinite(parsed) ? parsed : 0;
        actions?.onParamChange(id, key, next);
      };
      return (
        <div key={key} className="geo-node-vec3 nodrag nopan">
          <span className="tex-node-param-lbl">{label}</span>
          <div className="geo-vec3-inputs">
            {(['X', 'Y', 'Z'] as const).map((ax, i) => (
              <label key={ax} className="geo-vec3-cell">
                <span>{ax}</span>
                <input
                  type="number"
                  step={0.1}
                  value={arr[i]}
                  onChange={(e) => setAxis(i, e.target.value)}
                />
              </label>
            ))}
          </div>
        </div>
      );
    }

    // range or int
    const isInt = type === 'int';
    const min = meta.min ?? (isInt ? 0 : -10);
    const max = meta.max ?? (isInt ? 100 : 10);
    const step = meta.step ?? (isInt ? 1 : 0.05);
    const dec = isInt ? 0 : decimalsOf(step);
    const num = data.nodeType === 'tex_brick' && key === 'rows' ? brickRows(data.params) : Number(val);
    const safeVal = Number.isFinite(num) ? num : Number(meta.default ?? 0);
    const clamped = Math.min(max, Math.max(min, safeVal));
    const pct = max > min ? ((clamped - min) / (max - min)) * 100 : 0;

    return (
      <div key={key} className="tex-node-slider">
        <div className="tex-node-slider-fill" style={{ width: `${pct}%`, background: accent, opacity: 0.22 }} />
        <span className="tex-node-slider-lbl">{label}</span>
        <span className="tex-node-slider-val">{safeVal.toFixed(dec)}</span>
        <input
          type="range"
          className="tex-node-range nodrag nopan"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={clamped}
          onChange={(e) => {
            const v = Number(Number(e.target.value).toFixed(dec));
            actions?.onParamChange(id, key, isInt ? Math.round(v) : v);
          }}
        />
      </div>
    );
  };

  const renderPortInline = (port: GeoPortDef) => {
    if (isSubOut || connectedSet.has(port.id) || port.type === 'geometry' || port.type === 'material' || port.type === 'texture') {
      return null;
    }
    const raw = data.params?.[port.id] ?? port.default;
    if (raw === undefined && port.type !== 'vector') return null;
    if (port.type === 'int') return renderInlineControl(port.id, port.label, 'int', raw, port);
    if (port.type === 'float') return renderInlineControl(port.id, port.label, 'range', raw, port);
    if (port.type === 'bool') return renderInlineControl(port.id, port.label, 'bool', raw, port);
    if (port.type === 'color') return renderInlineControl(port.id, port.label, 'color', raw, port);
    if (port.type === 'vector' && raw !== undefined) return renderInlineControl(port.id, port.label, 'vec3', raw, port);
    return null;
  };

  const st = data.stats;
  const statParts: string[] = [];
  if (st) {
    if (st.tris > 0) statParts.push(`${fmtCount(st.tris)} tris`);
    else if (st.curves > 0) statParts.push(`${st.curves} crv`);
    else if (st.points > 0) statParts.push(`${fmtCount(st.points)} pts`);
    else if (st.instances > 0) statParts.push(`${fmtCount(st.instances)} inst`);
    if (st.cached) statParts.push('cached');
    else if (st.ms > 0) statParts.push(`${st.ms.toFixed(st.ms < 10 ? 1 : 0)}ms`);
  }

  return (
    <div
      className={`geo-node${selected ? ' sel' : ''}${data.muted ? ' muted' : ''}${data.isPreviewed ? ' previewed' : ''}${data.error ? ' err' : ''}`}
      style={{ '--node-accent': accent } as React.CSSProperties}
    >
      <div className="geo-node-hdr">
        <span className="geo-node-badge">{def.category}</span>
        <span className="geo-node-title" title={title}>
          {title}
        </span>
        {canPreview && (
          <button
            type="button"
            className={`geo-node-iconbtn nodrag nopan${data.isPreviewed ? ' on' : ''}`}
            title={data.isPreviewed ? 'Stop previewing this node' : 'Preview this node in 3D viewport'}
            aria-label="Preview node"
            onClick={(e) => {
              e.stopPropagation();
              actions?.onPreviewNode(id);
            }}
          >
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M1.5 8s2.5-4.5 6.5-4.5S14.5 8 14.5 8s-2.5 4.5-6.5 4.5S1.5 8 1.5 8Z" />
              <circle cx="8" cy="8" r="2" />
            </svg>
          </button>
        )}
        {!isOutput && !isGroupInput && !isSubBoundary && (
          <button
            type="button"
            className={`geo-node-iconbtn nodrag nopan${data.muted ? ' muted' : ''}`}
            title={data.muted ? 'Unmute node (M)' : 'Mute node (M)'}
            aria-label="Mute node"
            onClick={(e) => {
              e.stopPropagation();
              actions?.onToggleMute(id);
            }}
          >
            M
          </button>
        )}
      </div>

      <div className="geo-node-body">
        {data.thumbUrl && (
          <div className="geo-node-thumb">
            <img src={data.thumbUrl} alt="" />
          </div>
        )}
        {data.nodeType === 'branch_sketch' && (
          <div className="geo-node-action-row nodrag nopan">
            <button
              type="button"
              className="geo-node-action-btn"
              onClick={(e) => {
                e.stopPropagation();
                setActiveNodeEditor({ nodeId: id, kind: 'sketch' });
              }}
            >
              Draw Branches…
            </button>
            <span className="geo-node-badge-sm">
              {(() => {
                try {
                  const arr = JSON.parse(String(data.params?.strokesJson || '[]'));
                  const n = Array.isArray(arr) ? arr.filter((s: any) => Array.isArray(s) && s.length >= 4).length : 0;
                  return n === 0 ? 'Procedural' : `${n} stroke${n === 1 ? '' : 's'}`;
                } catch {
                  return 'Procedural';
                }
              })()}
            </span>
          </div>
        )}
        {data.nodeType === 'draw_leaf' && (
          <div className="geo-node-action-row nodrag nopan">
            <button
              type="button"
              className="geo-node-action-btn"
              onClick={(e) => {
                e.stopPropagation();
                setActiveNodeEditor({ nodeId: id, kind: 'leaf' });
              }}
            >
              Draw Leaf…
            </button>
          </div>
        )}
        {data.nodeType === 'scene_mask_paint' && (
          <div className="geo-node-action-row nodrag nopan">
            <button
              type="button"
              className="geo-node-action-btn"
              onClick={(e) => {
                e.stopPropagation();
                setActiveNodeEditor({ nodeId: id, kind: 'mask' });
              }}
            >
              Paint Mask…
            </button>
            <span className="geo-node-badge-sm">
              {data.params?.maskDataUrl ? 'Painted' : 'Empty'}
            </span>
          </div>
        )}
        {data.nodeType.startsWith('export_') && (
          <div className="geo-node-action-row nodrag nopan">
            <button
              type="button"
              className="geo-node-action-btn"
              onClick={(e) => {
                e.stopPropagation();
                window.dispatchEvent(new CustomEvent('jforge:flush-graph'));
                void exportFromNode(id);
              }}
            >
              {data.nodeType === 'export_live_link'
                ? `Send to ${{ godot: 'Godot', blender: 'Blender', unity: 'Unity', unreal: 'Unreal' }[String(data.params?.engine || 'godot')] || 'Engine'}`
                : data.nodeType === 'export_variants'
                  ? 'Export Variants'
                  : 'Export'}
            </button>
          </div>
        )}
        {data.nodeType === 'geo_group' && (
          <div className="geo-node-action-row nodrag nopan">
            <button
              type="button"
              className="geo-node-action-btn"
              onClick={(e) => {
                e.stopPropagation();
                actions?.onEnterGroup?.(id);
              }}
            >
              Edit Group
            </button>
            <span className="geo-node-badge-sm">
              {data.group?.nodes?.length ?? 0} nodes
            </span>
          </div>
        )}
        {isSubIn && (
          <div className="geo-node-action-row nodrag nopan">
            <button
              type="button"
              className="geo-node-action-btn"
              onClick={(e) => {
                e.stopPropagation();
                actions?.onTogglePortEditor?.();
              }}
            >
              Edit Ports
            </button>
            <span className="geo-node-badge-sm">{outputs.length} in</span>
          </div>
        )}
        {isSubOut && (
          <div className="geo-node-action-row nodrag nopan">
            <button
              type="button"
              className="geo-node-action-btn"
              onClick={(e) => {
                e.stopPropagation();
                actions?.onTogglePortEditor?.();
              }}
            >
              Edit Ports
            </button>
            <span className="geo-node-badge-sm">{inputs.length} out</span>
          </div>
        )}
        {(outputs.length > 0 || isSubIn) && (
          <div className="geo-node-outputs">
            {outputs.map((port) => {
              const color = SOCKET_COLORS[port.type] || '#A1A1AA';
              const isDiamond = Boolean(port.field);
              return (
                <div key={port.id} className="geo-port-row out">
                  <span className="geo-port-lbl">{port.label}</span>
                  <Handle
                    type="source"
                    position={Position.Right}
                    id={port.id}
                    className={`geo-handle${isDiamond ? ' diamond' : ''}`}
                    style={{ '--sock-color': color } as React.CSSProperties}
                    title={`${port.label} (${port.type}${isDiamond ? ' field' : ''})`}
                  />
                </div>
              );
            })}
            {isSubIn && (
              <div className="geo-port-row out virtual-port">
                <span className="geo-port-lbl">+ New Input</span>
                <Handle
                  type="source"
                  position={Position.Right}
                  id={SUBGRAPH_NEW_PORT_HANDLE}
                  className="geo-handle virtual"
                  title="Drag to any node input to expose a new Group Input"
                />
              </div>
            )}
          </div>
        )}

        <NodeKitRow data={data} onPick={(v) => actions?.onParamChange(id, 'kit', v)} />

        {def.params.filter((p) => !p.inspectorOnly).length > 0 && (
          <div className="geo-node-params">
            {def.params
              .filter((p) => !p.inspectorOnly)
              .map((p) => renderInlineControl(p.key, p.label, p.type, data.params?.[p.key] ?? p.default, p))}
          </div>
        )}

        {(inputs.length > 0 || isSubOut) && (
          <div className="geo-node-inputs">
            {inputs.map((port) => {
              const color = SOCKET_COLORS[port.type] || '#A1A1AA';
              const isDiamond = Boolean(port.field);
              const isMulti = Boolean(port.multi);
              const inline = renderPortInline(port);
              return (
                <div key={port.id} className="geo-port-row in">
                  <Handle
                    type="target"
                    position={Position.Left}
                    id={port.id}
                    className={`geo-handle${isDiamond ? ' diamond' : ''}${isMulti ? ' multi' : ''}`}
                    style={{ '--sock-color': color } as React.CSSProperties}
                    title={`${port.label} (${port.type}${isMulti ? ' multi' : ''}${isDiamond ? ' field' : ''})`}
                  />
                  {inline ? (
                    <div className="geo-port-inline">{inline}</div>
                  ) : (
                    <span className="geo-port-lbl">{port.label}</span>
                  )}
                </div>
              );
            })}
            {isSubOut && (
              <div className="geo-port-row in virtual-port">
                <Handle
                  type="target"
                  position={Position.Left}
                  id={SUBGRAPH_NEW_PORT_HANDLE}
                  className="geo-handle virtual"
                  title="Drag from any node output to expose a new Group Output"
                />
                <span className="geo-port-lbl">+ New Output</span>
              </div>
            )}
          </div>
        )}

        {isGroupInput && outputs.length === 0 && (
          <div className="geo-node-empty">Add inputs in the Group Inputs tab</div>
        )}
      </div>

      {data.error && (
        <div className="geo-node-error" title={data.error}>
          {data.error}
        </div>
      )}

      {!data.error && statParts.length > 0 && (
        <div className={`geo-node-stats${st?.cached ? ' cached' : ''}`}>{statParts.join(' · ')}</div>
      )}
    </div>
  );
});
GeoNode.displayName = 'GeoNode';
