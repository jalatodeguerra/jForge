import React, { useState } from 'react';
import {
  GEO_CATEGORY_COLORS,
  getGeoNodeDef,
  type GeoExposedInput,
  type GeoGraphData,
  type GeoGraphNode,
  type GeoParamDef,
  type Vec3,
} from '../engine/geo';
import {
  getGeoPreviewNodeId,
  lib,
  P,
  setGeoGraph,
  setGeoInputValue,
  setGeoPreviewNodeId,
} from '../engine/forgeEngine';
import { useForgeStore } from '../store/useForgeStore';
import { TexAssetSelect, TexCurveWidget, TexGradientWidget } from './TexWidgets';

const decOf = (step = 0.01) => {
  const s = String(step);
  const dot = s.indexOf('.');
  return dot >= 0 ? s.length - dot - 1 : 0;
};

interface NodeTabProps {
  graph: GeoGraphData;
  node: GeoGraphNode | null;
}

export const StudioSelectedNodeTab: React.FC<NodeTabProps> = ({ graph, node }) => {
  useForgeStore((s) => s.version);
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
  const isPreviewed = getGeoPreviewNodeId() === node.id;

  const updateParam = (key: string, value: any) => {
    const next: GeoGraphData = {
      ...graph,
      nodes: graph.nodes.map((n) =>
        n.id === node.id
          ? { ...n, data: { ...n.data, params: { ...(n.data.params || {}), [key]: value } } }
          : n
      ),
    };
    setGeoGraph(next, { record: true, rebuild: true, external: true });
  };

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

  const projectTextures = [...lib.textures.values()]
    .filter((t) => (t.projectId || 'default') === (lib.projectId || 'default'))
    .sort((a, b) => a.name.localeCompare(b.name));

  const renderField = (
    key: string,
    label: string,
    type: GeoParamDef['type'],
    val: any,
    meta: { min?: number; max?: number; step?: number; default?: any; options?: { value: string; label: string }[] }
  ) => {
    if (type === 'curve' || type === 'gradient') {
      const W = type === 'curve' ? TexCurveWidget : TexGradientWidget;
      return (
        <div key={key} className="insp-node-block">
          <W
            label={label}
            value={String(val ?? '')}
            onChange={(v) => updateParam(key, v)}
          />
        </div>
      );
    }
    if (type === 'bool') {
      return (
        <label key={key} className="geo-insp-row">
          <span>{label}</span>
          <input
            type="checkbox"
            checked={Boolean(val)}
            onChange={(e) => updateParam(key, e.target.checked)}
          />
        </label>
      );
    }
    if (type === 'select') {
      return (
        <div key={key} className="geo-insp-row">
          <span>{label}</span>
          <select
            className="tex-node-select"
            style={{ width: 140 }}
            value={String(val ?? meta.default ?? '')}
            onChange={(e) => updateParam(key, e.target.value)}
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
        <div key={key} className="geo-insp-row">
          <span>{label}</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input
              type="color"
              value={hex}
              onChange={(e) => updateParam(key, e.target.value)}
            />
            {val && (
              <button
                type="button"
                className="btn sm ghost"
                style={{ padding: '1px 5px' }}
                title="Reset color"
                onClick={() => updateParam(key, '')}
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
        <div key={key} className="geo-insp-row">
          <span>{label}</span>
          <input
            type="text"
            className="insp-node-text"
            value={String(val ?? '')}
            onChange={(e) => updateParam(key, e.target.value)}
          />
        </div>
      );
    }
    if (type === 'asset') {
      return (
        <div key={key} className="geo-insp-row">
          <span>{label}</span>
          <TexAssetSelect
            className="tex-node-select"
            label={label}
            value={String(val || '')}
            onChange={(v) => updateParam(key, v)}
          />
        </div>
      );
    }
    if (type === 'texture') {
      return (
        <div key={key} className="geo-insp-row">
          <span>{label}</span>
          <select
            className="tex-node-select"
            style={{ width: 140 }}
            value={String(val || '')}
            onChange={(e) => updateParam(key, e.target.value)}
          >
            <option value="">Pick texture…</option>
            {projectTextures.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      );
    }
    if (type === 'vec3') {
      const vec: Vec3 = Array.isArray(val) && val.length >= 3
        ? [Number(val[0]) || 0, Number(val[1]) || 0, Number(val[2]) || 0]
        : [0, 0, 0];
      return (
        <div key={key} className="insp-node-block">
          <div className="geo-studio-inp-hdr">
            <span>{label}</span>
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
                  updateParam(key, next);
                }}
              />
            ))}
          </div>
        </div>
      );
    }
    // range | int
    const min = meta.min ?? 0;
    const max = meta.max ?? 10;
    const step = meta.step ?? (type === 'int' ? 1 : 0.05);
    const num = Number(val ?? meta.default ?? 0);
    const safe = Number.isFinite(num) ? num : 0;
    return (
      <div key={key} className="geo-studio-inp">
        <div className="geo-studio-inp-hdr">
          <span>{label}</span>
          <span className="mono">
            {type === 'int' ? Math.round(safe) : safe.toFixed(Math.min(3, decOf(step)))}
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
            updateParam(key, type === 'int' ? Math.round(v) : v);
          }}
        />
      </div>
    );
  };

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

      {def.params.length > 0 && (
        <div className="insp-node-section">
          <div className="insp-node-sec-title">Parameters</div>
          {def.params.map((p) =>
            renderField(p.key, p.label, p.type, node.data.params?.[p.key] ?? p.default, p)
          )}
        </div>
      )}

      {def.inputs.some((inp) => !connected.has(inp.id) && inp.default !== undefined) && (
        <div className="insp-node-section">
          <div className="insp-node-sec-title">Input Defaults</div>
          {def.inputs
            .filter((inp) => !connected.has(inp.id) && inp.default !== undefined)
            .map((inp) => {
              const t: GeoParamDef['type'] =
                inp.type === 'int'
                  ? 'int'
                  : inp.type === 'bool'
                    ? 'bool'
                    : inp.type === 'color'
                      ? 'color'
                      : inp.type === 'vector'
                        ? 'vec3'
                        : 'range';
              return renderField(inp.id, inp.label, t, node.data.params?.[inp.id] ?? inp.default, inp);
            })}
        </div>
      )}
    </div>
  );
};

interface InputsTabProps {
  graph: GeoGraphData;
}

export const StudioGraphInputsTab: React.FC<InputsTabProps> = ({ graph }) => {
  const [newLabel, setNewLabel] = useState('');
  const [newType, setNewType] = useState<GeoExposedInput['type']>('float');
  const exposed = graph.exposedInputs || [];

  const updateExposed = (nextExp: GeoExposedInput[]) => {
    setGeoGraph({ ...graph, exposedInputs: nextExp }, { record: true, rebuild: true, external: true });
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
      <div className="insp-node-section">
        <div className="insp-node-sec-title">Exposed Asset Inputs</div>
        {exposed.length === 0 ? (
          <div className="insp-node-empty">No exposed inputs yet. Add one below to pin controls to the Asset tab.</div>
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
        <div className="insp-node-sec-title">Add Input</div>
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
