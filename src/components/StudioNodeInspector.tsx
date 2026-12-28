import { brickRows } from '../engine/textureGraph';
import React, { useState } from 'react';
import {
  defaultValueForSocketType,
  GEO_CATEGORY_COLORS,
  getGeoNodeDef,
  getPresetAwareDefault,
  isPresetInheritedNode,
  type GeoExposedInput,
  type GeoGraphData,
  type GeoGraphNode,
  type GeoParamDef,
  type GeoPinnedParam,
  type GeoSocketType,
  type Vec3,
} from '../engine/geo';
import {
  getGeoPreviewNodeId,
  lib,
  nodePresetParams,
  P,
  setGeoGraph,
  setGeoInputValue,
  setGeoPreviewNodeId,
} from '../engine/forgeEngine';
import { useForgeStore } from '../store/useForgeStore';
import { NodeKitSettings } from './KitSettings';
import { TexAssetSelect, TexCurveWidget, TexGradientWidget } from './TexWidgets';

const EDITABLE_GROUP_INPUT_TYPES = new Set<GeoSocketType>(['float', 'int', 'bool', 'color', 'vector']);

const decOf = (step = 0.01) => {
  const s = String(step);
  const dot = s.indexOf('.');
  return dot >= 0 ? s.length - dot - 1 : 0;
};

const PinIcon: React.FC<{ pinned: boolean }> = ({ pinned }) => (
  <svg width="11" height="11" viewBox="0 0 16 16" fill={pinned ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    <path d="M9.5 2.5 13.5 6.5l-2 2-1.5-.5-2.5 2.5.5 2-1.5 1.5-2.5-2.5L2 14l2.5-2.5-2.5-2.5L3.5 7.5l2 .5L8 5.5 7.5 4l2-1.5Z" />
  </svg>
);

const ChevronSvg: React.FC = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
    <path d="M2.5 4.5 L6 8 L9.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

interface ControlMeta {
  min?: number;
  max?: number;
  step?: number;
  default?: any;
  options?: { value: string; label: string }[];
}

function getParamMetaAndValue(graph: GeoGraphData, node: GeoGraphNode, key: string): {
  type: GeoParamDef['type'];
  label: string;
  meta: ControlMeta;
  val: any;
  hasOverride: boolean;
} | null {
  const def = getGeoNodeDef(node.data);
  if (!def) return null;
  const pDef = def.params.find((p) => p.key === key);
  if (pDef) {
    const raw = node.data.params?.[key];
    const hasOverride = raw !== undefined && raw !== '';
    const val = hasOverride ? raw : getPresetAwareDefault(node, key, graph);
    return { type: pDef.type, label: pDef.label, meta: pDef, val, hasOverride };
  }
  const inp = def.inputs.find((i) => i.id === key);
  const canEditInput =
    Boolean(inp) &&
    (inp!.default !== undefined ||
      (node.data.nodeType === 'geo_group' && EDITABLE_GROUP_INPUT_TYPES.has(inp!.type)));
  if (inp && canEditInput) {
    const type: GeoParamDef['type'] =
      inp.type === 'int'
        ? 'int'
        : inp.type === 'bool'
          ? 'bool'
          : inp.type === 'color'
            ? 'color'
            : inp.type === 'vector'
              ? 'vec3'
              : 'range';
    const fallbackDef = inp.default !== undefined ? inp.default : defaultValueForSocketType(inp.type);
    const raw = node.data.params?.[key];
    const hasOverride = raw !== undefined && raw !== '';
    const resolvedDefault = getPresetAwareDefault(node, key, graph);
    const val = hasOverride ? raw : (resolvedDefault !== undefined ? resolvedDefault : fallbackDef);
    return { type, label: inp.label, meta: { ...inp, default: fallbackDef }, val, hasOverride };
  }
  return null;
}

export function updateGraphNodeParam(
  graph: GeoGraphData,
  nodeId: string,
  key: string,
  value: any
): void {
  const next: GeoGraphData = {
    ...graph,
    nodes: graph.nodes.map((n) => {
      if (n.id !== nodeId) return n;
      let nextParams = { ...(n.data.params || {}) };
      // A preset also brings its kit and sizes
      if (key === 'preset' && value !== undefined) nextParams = nodePresetParams(n, value, graph.edges);
      else if (value === undefined) {
        delete nextParams[key];
      } else {
        nextParams[key] = value;
      }
      return { ...n, data: { ...n.data, params: nextParams } };
    }),
  };
  setGeoGraph(next, { record: true, rebuild: true, external: true });
}

export function togglePinnedParam(
  graph: GeoGraphData,
  node: GeoGraphNode,
  paramKey: string
): void {
  const def = getGeoNodeDef(node.data);
  const existing = graph.pinnedParams || [];
  const idx = existing.findIndex((p) => p.nodeId === node.id && p.paramKey === paramKey);
  const nextPins: GeoPinnedParam[] =
    idx >= 0
      ? existing.filter((_, i) => i !== idx)
      : [
          ...existing,
          {
            id: `pin_${node.id}_${paramKey}`,
            nodeId: node.id,
            paramKey,
            section: node.data.label || def?.label || 'Controls',
          },
        ];
  setGeoGraph({ ...graph, pinnedParams: nextPins }, { record: true, rebuild: false, external: true });
}

interface RenderControlOpts {
  graph: GeoGraphData;
  node: GeoGraphNode;
  paramKey: string;
  labelOverride?: string;
  showPin?: boolean;
  isPinned?: boolean;
  onTogglePin?: () => void;
}

const GeoParamControlRow: React.FC<RenderControlOpts> = ({
  graph,
  node,
  paramKey,
  labelOverride,
  showPin,
  isPinned,
  onTogglePin,
}) => {
  const info = getParamMetaAndValue(graph, node, paramKey);
  if (!info) return null;
  const { type, meta, val, hasOverride } = info;
  const label = labelOverride || info.label;
  const isGroupNode = node.data.nodeType === 'geo_group';
  const canReset =
    hasOverride &&
    (isGroupNode || (isPresetInheritedNode(node.data.nodeType) && paramKey !== 'preset' && paramKey !== 'style'));

  const projectTextures =
    type === 'texture'
      ? [...lib.textures.values()]
          .filter((t) => (t.projectId || 'default') === (lib.projectId || 'default'))
          .sort((a, b) => a.name.localeCompare(b.name))
      : [];

  const actions = (
    <span className="insp-row-actions">
      {canReset && (
        <button
          type="button"
          className="insp-reset-btn"
          title={isGroupNode ? 'Reset to group default' : 'Reset to preset default'}
          aria-label={`Reset ${label}`}
          onClick={() => updateGraphNodeParam(graph, node.id, paramKey, undefined)}
        >
          ↺
        </button>
      )}
      {showPin && onTogglePin && (
        <button
          type="button"
          className={`insp-pin-btn${isPinned ? ' on' : ''}`}
          title={isPinned ? 'Unpin from Asset Inspector' : 'Pin to Asset Inspector'}
          aria-label={isPinned ? `Unpin ${label}` : `Pin ${label}`}
          aria-pressed={Boolean(isPinned)}
          onClick={onTogglePin}
        >
          <PinIcon pinned={Boolean(isPinned)} />
        </button>
      )}
    </span>
  );

  if (type === 'curve' || type === 'gradient') {
    const W = type === 'curve' ? TexCurveWidget : TexGradientWidget;
    return (
      <div className="insp-node-block">
        <div className="geo-studio-inp-hdr">
          <span>{label}</span>
          {actions}
        </div>
        <W
          label={label}
          value={String(val ?? '')}
          onChange={(v) => updateGraphNodeParam(graph, node.id, paramKey, v)}
        />
      </div>
    );
  }

  if (type === 'bool') {
    return (
      <div className="geo-insp-row">
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
          <input
            type="checkbox"
            checked={Boolean(val)}
            onChange={(e) => updateGraphNodeParam(graph, node.id, paramKey, e.target.checked)}
          />
          <span>{label}</span>
        </label>
        {actions}
      </div>
    );
  }

  if (type === 'select') {
    return (
      <div className="geo-insp-row">
        <span>{label}</span>
        <div className="insp-ctrl-right">
          <select
            className="tex-node-select"
            style={{ width: 124 }}
            value={String(val ?? meta.default ?? '')}
            onChange={(e) => updateGraphNodeParam(graph, node.id, paramKey, e.target.value)}
          >
            {(meta.options || []).map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {actions}
        </div>
      </div>
    );
  }

  if (type === 'color') {
    const hex = typeof val === 'string' && /^#[0-9a-f]{6}$/i.test(val) ? val : '#7a8a78';
    return (
      <div className="geo-insp-row">
        <span>{label}</span>
        <div className="insp-ctrl-right">
          <input
            type="color"
            value={hex}
            onChange={(e) => updateGraphNodeParam(graph, node.id, paramKey, e.target.value)}
          />
          {actions}
        </div>
      </div>
    );
  }

  if (type === 'string') {
    return (
      <div className="geo-insp-row">
        <span>{label}</span>
        <div className="insp-ctrl-right">
          <input
            type="text"
            className="insp-node-text"
            style={{ width: 120 }}
            value={String(val ?? '')}
            onChange={(e) => updateGraphNodeParam(graph, node.id, paramKey, e.target.value)}
          />
          {actions}
        </div>
      </div>
    );
  }

  if (type === 'asset') {
    return (
      <div className="geo-insp-row">
        <span>{label}</span>
        <div className="insp-ctrl-right">
          <TexAssetSelect
            className="tex-node-select"
            label={label}
            value={String(val || '')}
            onChange={(v) => updateGraphNodeParam(graph, node.id, paramKey, v)}
          />
          {actions}
        </div>
      </div>
    );
  }

  if (type === 'texture') {
    return (
      <div className="geo-insp-row">
        <span>{label}</span>
        <div className="insp-ctrl-right">
          <select
            className="tex-node-select"
            style={{ width: 124 }}
            value={String(val || '')}
            onChange={(e) => updateGraphNodeParam(graph, node.id, paramKey, e.target.value)}
          >
            <option value="">Pick texture…</option>
            {projectTextures.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          {actions}
        </div>
      </div>
    );
  }

  if (type === 'image_file') {
    const hasImg = typeof val === 'string' && val.length > 0;
    return (
      <div className="geo-insp-row">
        <span>{label}</span>
        <div className="insp-ctrl-right">
          <label className="btn sm ghost" style={{ padding: '2px 8px', fontSize: 11, cursor: 'pointer' }}>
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
                reader.onload = () => updateGraphNodeParam(graph, node.id, paramKey, String(reader.result || ''));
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
              onClick={() => updateGraphNodeParam(graph, node.id, paramKey, '')}
            >
              ×
            </button>
          )}
          {actions}
        </div>
      </div>
    );
  }

  if (type === 'vec3') {
    const vec: Vec3 =
      Array.isArray(val) && val.length >= 3
        ? [Number(val[0]) || 0, Number(val[1]) || 0, Number(val[2]) || 0]
        : [0, 0, 0];
    return (
      <div className="insp-node-block">
        <div className="geo-studio-inp-hdr">
          <span>{label}</span>
          {actions}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
          {(['X', 'Y', 'Z'] as const).map((axis, i) => (
            <input
              key={axis}
              type="number"
              step={0.1}
              className="insp-node-num"
              aria-label={`${label} ${axis}`}
              value={vec[i]}
              onChange={(e) => {
                const next: Vec3 = [...vec] as Vec3;
                next[i] = Number(e.target.value) || 0;
                updateGraphNodeParam(graph, node.id, paramKey, next);
              }}
            />
          ))}
        </div>
      </div>
    );
  }

  // range | int
  const num = node.data.nodeType === 'tex_brick' && paramKey === 'rows' ? brickRows(node.data.params) : Number(val ?? meta.default ?? 0);
  const safe = Number.isFinite(num) ? num : 0;
  const min = meta.min ?? (safe < 0 ? Math.floor(safe) - 2 : 0);
  const max = meta.max ?? Math.max(10, Math.ceil(safe) + 5);
  const step = meta.step ?? (type === 'int' ? 1 : 0.05);
  return (
    <div className="geo-studio-inp">
      <div className="geo-studio-inp-hdr">
        <span>{label}</span>
        <span className="insp-ctrl-right">
          <span className="mono">
            {type === 'int' ? Math.round(safe) : safe.toFixed(Math.min(3, decOf(step)))}
          </span>
          {actions}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={Math.max(min, Math.min(max, safe))}
        onChange={(e) => {
          const v = Number(e.target.value);
          updateGraphNodeParam(graph, node.id, paramKey, type === 'int' ? Math.round(v) : v);
        }}
      />
    </div>
  );
};

/* ----------------------------------------------------- Pinned Asset Sections */

export const StudioPinnedSections: React.FC<{ graph: GeoGraphData }> = ({ graph }) => {
  useForgeStore((s) => s.version);
  const setSelectedGeoNodeId = useForgeStore((s) => s.setSelectedGeoNodeId);
  const setStudioViewLayout = useForgeStore((s) => s.setStudioViewLayout);
  const [closedMap, setClosedMap] = useState<Record<string, boolean>>({});

  const pins = graph.pinnedParams || [];
  if (pins.length === 0) return null;

  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  const sections: { name: string; items: { pin: GeoPinnedParam; node: GeoGraphNode }[] }[] = [];
  const secIdx = new Map<string, number>();

  for (const pin of pins) {
    const node = nodeMap.get(pin.nodeId);
    if (!node) continue;
    const secName = pin.section?.trim() || 'Controls';
    let idx = secIdx.get(secName);
    if (idx === undefined) {
      idx = sections.length;
      secIdx.set(secName, idx);
      sections.push({ name: secName, items: [] });
    }
    sections[idx].items.push({ pin, node });
  }

  if (sections.length === 0) return null;

  return (
    <div className="insp-pinned-wrap">
      {sections.map((sec) => {
        const isOpen = !closedMap[sec.name];
        return (
          <div key={sec.name} className={`sec insp-pinned-sec${isOpen ? ' open' : ''}`}>
            <button
              type="button"
              className="sh"
              aria-expanded={isOpen}
              onClick={() =>
                setClosedMap((prev) => ({ ...prev, [sec.name]: !prev[sec.name] }))
              }
            >
              <span>{sec.name}</span>
              <span className="chev">
                <ChevronSvg />
              </span>
            </button>
            <div className="sb insp-pinned-body">
              {sec.items.map(({ pin, node }) => (
                <div key={pin.id} className="insp-pinned-item">
                  <GeoParamControlRow
                    graph={graph}
                    node={node}
                    paramKey={pin.paramKey}
                    labelOverride={pin.label}
                    showPin={false}
                  />
                  <button
                    type="button"
                    className="insp-focus-node-btn"
                    title={`Select ${node.data.label || node.data.nodeType} in node graph`}
                    onClick={() => {
                      setSelectedGeoNodeId(node.id);
                      setStudioViewLayout('split');
                    }}
                  >
                    {node.data.label || node.data.nodeType}
                  </button>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
};

/* ----------------------------------------------------- Selected Node Tab */

interface NodeTabProps {
  graph: GeoGraphData;
  node: GeoGraphNode | null;
}

export const StudioSelectedNodeTab: React.FC<NodeTabProps> = ({ graph, node }) => {
  useForgeStore((s) => s.version);
  const setActiveNodeEditor = useForgeStore((s) => s.setActiveNodeEditor);
  if (!node) {
    return (
      <div className="insp-node-empty">
        Select a node in the graph to inspect and tweak all of its parameters.
      </div>
    );
  }
  const def = getGeoNodeDef(node.data);
  if (!def) {
    return <div className="insp-node-empty">Unknown node type: {node.data.nodeType}</div>;
  }

  const accent = GEO_CATEGORY_COLORS[def.category] || '#5FD38D';
  const connected = new Set(
    graph.edges.filter((e) => e.target === node.id && e.targetHandle).map((e) => e.targetHandle!)
  );
  const pinnedKeys = new Set(
    (graph.pinnedParams || []).filter((p) => p.nodeId === node.id).map((p) => p.paramKey)
  );
  const isPreviewed = getGeoPreviewNodeId() === node.id;
  const isGroupNode = node.data.nodeType === 'geo_group';
  const editableInputs = def.inputs.filter(
    (inp) =>
      !connected.has(inp.id) &&
      (inp.default !== undefined || (isGroupNode && EDITABLE_GROUP_INPUT_TYPES.has(inp.type)))
  );

  const toggleMute = () => {
    const next: GeoGraphData = {
      ...graph,
      nodes: graph.nodes.map((n) =>
        n.id === node.id ? { ...n, data: { ...n.data, muted: !n.data.muted } } : n
      ),
    };
    setGeoGraph(next, { record: true, rebuild: true, external: true });
  };

  const canPreview = def.outputs.some(
    (o) =>
      o.type === 'geometry' ||
      o.type === 'skeleton' ||
      o.type === 'image' ||
      o.type === 'material'
  );

  return (
    <div className="insp-node-pane">
      <div className="insp-node-hdr" style={{ borderLeftColor: accent }}>
        <div className="insp-node-meta">
          <span className="insp-node-cat" style={{ color: accent }}>{def.category}</span>
          <b className="insp-node-title">{node.data.label || def.label}</b>
        </div>
        <div className="insp-node-acts">
          {canPreview && (
            <button
              type="button"
              className={`btn sm${isPreviewed ? ' accent' : ' ghost'}`}
              onClick={() => setGeoPreviewNodeId(isPreviewed ? null : node.id)}
              title="Preview this node in viewport"
            >
              {isPreviewed ? 'Previewing' : 'Preview'}
            </button>
          )}
          {node.data.nodeType !== 'group_output' && node.data.nodeType !== 'group_input' && (
            <button
              type="button"
              className={`btn sm${node.data.muted ? '' : ' ghost'}`}
              onClick={toggleMute}
            >
              {node.data.muted ? 'Muted' : 'Mute'}
            </button>
          )}
        </div>
      </div>
      {def.description && <p className="insp-node-desc">{def.description}</p>}
      <NodeKitSettings graph={graph} node={node} />

      {node.data.nodeType === 'branch_sketch' && (
        <button
          type="button"
          className="btn sm accent"
          style={{ width: '100%' }}
          onClick={() => setActiveNodeEditor({ nodeId: node.id, kind: 'sketch' })}
        >
          Draw Branches…
        </button>
      )}
      {node.data.nodeType === 'draw_leaf' && (
        <button
          type="button"
          className="btn sm accent"
          style={{ width: '100%' }}
          onClick={() => setActiveNodeEditor({ nodeId: node.id, kind: 'leaf' })}
        >
          Draw Leaf…
        </button>
      )}
      {node.data.nodeType === 'scene_mask_paint' && (
        <button
          type="button"
          className="btn sm accent"
          style={{ width: '100%' }}
          onClick={() => setActiveNodeEditor({ nodeId: node.id, kind: 'mask' })}
        >
          Paint Mask…
        </button>
      )}
      {isGroupNode && (
        <button
          type="button"
          className="btn sm accent"
          style={{ width: '100%' }}
          onClick={() =>
            window.dispatchEvent(
              new CustomEvent('jforge:enter-geo-group', { detail: { nodeId: node.id } })
            )
          }
        >
          Edit Group Inside ({node.data.group?.nodes?.length ?? 0} nodes)
        </button>
      )}

      {def.params.length > 0 && (
        <div className="insp-node-section">
          <div className="insp-node-sec-title">Parameters</div>
          {def.params.map((p) => (
            <GeoParamControlRow
              key={p.key}
              graph={graph}
              node={node}
              paramKey={p.key}
              showPin
              isPinned={pinnedKeys.has(p.key)}
              onTogglePin={() => togglePinnedParam(graph, node, p.key)}
            />
          ))}
        </div>
      )}

      {(editableInputs.length > 0 || isGroupNode) && (
        <div className="insp-node-section">
          <div className="insp-node-sec-title">
            {isGroupNode ? 'Group Input Defaults' : 'Input Defaults'}
          </div>
          {editableInputs.length === 0 ? (
            <div className="insp-node-empty">
              No editable unconnected inputs. Click Edit Group → Ports to expose float, int, bool, color, or vector inputs.
            </div>
          ) : (
            editableInputs.map((inp) => (
              <GeoParamControlRow
                key={inp.id}
                graph={graph}
                node={node}
                paramKey={inp.id}
                showPin
                isPinned={pinnedKeys.has(inp.id)}
                onTogglePin={() => togglePinnedParam(graph, node, inp.id)}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
};

/* ----------------------------------------------------- Inputs & Pins Tab */

interface InputsTabProps {
  graph: GeoGraphData;
}

export const StudioGraphInputsTab: React.FC<InputsTabProps> = ({ graph }) => {
  const setSelectedGeoNodeId = useForgeStore((s) => s.setSelectedGeoNodeId);
  const [newLabel, setNewLabel] = useState('');
  const [newType, setNewType] = useState<GeoExposedInput['type']>('float');
  const exposed = graph.exposedInputs || [];
  const pins = graph.pinnedParams || [];
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));

  const updateExposed = (nextExp: GeoExposedInput[]) => {
    setGeoGraph({ ...graph, exposedInputs: nextExp }, { record: true, rebuild: true, external: true });
  };

  const updatePins = (nextPins: GeoPinnedParam[]) => {
    setGeoGraph({ ...graph, pinnedParams: nextPins }, { record: true, rebuild: false, external: true });
  };

  const addInput = () => {
    const label = newLabel.trim() || `Input ${exposed.length + 1}`;
    const id = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || `in_${Date.now().toString(36)}`;
    const uniqueId = exposed.some((x) => x.id === id) ? `${id}_${exposed.length + 1}` : id;
    const defVal =
      newType === 'bool'
        ? false
        : newType === 'color'
          ? '#7aa352'
          : newType === 'vector'
            ? [0, 0, 0]
            : 1;
    updateExposed([
      ...exposed,
      {
        id: uniqueId,
        label,
        type: newType,
        default: defVal as any,
        min: 0,
        max: newType === 'int' ? 20 : 10,
        step: newType === 'int' ? 1 : 0.05,
      },
    ]);
    setNewLabel('');
  };

  return (
    <div className="insp-node-pane">
      <div className="insp-node-section" style={{ borderTop: 0, paddingTop: 0 }}>
        <div className="insp-node-sec-title">Pinned Asset Controls</div>
        {pins.length === 0 ? (
          <div className="insp-node-empty">
            Click the pin icon on any parameter in the Node tab to promote it to the Asset Inspector.
          </div>
        ) : (
          pins.map((pin) => {
            const node = nodeMap.get(pin.nodeId);
            const nodeLabel = node?.data.label || node?.data.nodeType || pin.nodeId;
            const nodeDef = node ? getGeoNodeDef(node.data) : undefined;
            const paramLabel =
              nodeDef?.params.find((p) => p.key === pin.paramKey)?.label ||
              nodeDef?.inputs.find((i) => i.id === pin.paramKey)?.label ||
              pin.paramKey;
            return (
              <div key={pin.id} className="insp-pin-row">
                <div className="geo-insp-row">
                  <button
                    type="button"
                    className="insp-pin-link"
                    onClick={() => setSelectedGeoNodeId(pin.nodeId)}
                    title="Select source node"
                  >
                    {nodeLabel} · <code>{paramLabel}</code>
                  </button>
                  <button
                    type="button"
                    className="btn sm ghost"
                    style={{ padding: '1px 5px' }}
                    onClick={() => updatePins(pins.filter((p) => p.id !== pin.id))}
                    title="Unpin"
                  >
                    ×
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
                  <input
                    type="text"
                    className="insp-node-text"
                    aria-label="Pinned section"
                    placeholder="Section"
                    value={pin.section}
                    onChange={(e) =>
                      updatePins(
                        pins.map((p) => (p.id === pin.id ? { ...p, section: e.target.value } : p))
                      )
                    }
                  />
                  <input
                    type="text"
                    className="insp-node-text"
                    aria-label="Pinned label"
                    placeholder="Label (auto)"
                    value={pin.label || ''}
                    onChange={(e) =>
                      updatePins(
                        pins.map((p) => (p.id === pin.id ? { ...p, label: e.target.value || undefined } : p))
                      )
                    }
                  />
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="insp-node-section">
        <div className="insp-node-sec-title">Exposed Group Inputs</div>
        {exposed.length === 0 ? (
          <div className="insp-node-empty">No exposed inputs yet. Add one below to wire via Group Input.</div>
        ) : (
          exposed.map((inp) => {
            const raw = P.geoInputs?.[inp.id] !== undefined ? P.geoInputs[inp.id] : inp.default;
            return (
              <div key={inp.id} className="insp-exp-card">
                <div className="geo-insp-row">
                  <b>{inp.label}</b>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className="mono" style={{ fontSize: 10, color: 'var(--muted)' }}>{inp.type}</span>
                    <button
                      type="button"
                      className="btn sm ghost"
                      style={{ padding: '1px 5px' }}
                      onClick={() => updateExposed(exposed.filter((x) => x.id !== inp.id))}
                      title="Remove exposed input"
                    >
                      ×
                    </button>
                  </div>
                </div>
                {(inp.type === 'float' || inp.type === 'int') && (
                  <input
                    type="range"
                    min={inp.min ?? 0}
                    max={inp.max ?? 10}
                    step={inp.step ?? (inp.type === 'int' ? 1 : 0.05)}
                    value={Number(raw) || 0}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setGeoInputValue(inp.id, inp.type === 'int' ? Math.round(v) : v);
                    }}
                  />
                )}
                {inp.type === 'bool' && (
                  <label className="geo-insp-row">
                    <span>Value</span>
                    <input
                      type="checkbox"
                      checked={Boolean(raw)}
                      onChange={(e) => setGeoInputValue(inp.id, e.target.checked)}
                    />
                  </label>
                )}
                {inp.type === 'color' && (
                  <input
                    type="color"
                    value={/^#[0-9a-f]{6}$/i.test(String(raw)) ? String(raw) : '#7aa352'}
                    onChange={(e) => setGeoInputValue(inp.id, e.target.value)}
                  />
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="insp-node-section">
        <div className="insp-node-sec-title">Add Group Input</div>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            type="text"
            className="insp-node-text"
            style={{ flex: 1 }}
            placeholder="Label (e.g. Height)"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') addInput();
            }}
          />
          <select
            className="tex-node-select"
            style={{ width: 78 }}
            value={newType}
            onChange={(e) => setNewType(e.target.value as GeoExposedInput['type'])}
          >
            <option value="float">Float</option>
            <option value="int">Int</option>
            <option value="bool">Bool</option>
            <option value="color">Color</option>
          </select>
        </div>
        <button type="button" className="btn sm accent" style={{ width: '100%', marginTop: 6 }} onClick={addInput}>
          + Expose Input
        </button>
      </div>
    </div>
  );
};
