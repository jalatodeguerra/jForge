import React from 'react';
import { lib } from '../engine/forgeEngine';
import type { GeoGraphData, GeoGraphNode } from '../engine/geo';
import { updateGraphNodeParam } from './StudioNodeInspector';

/** Values a Library Asset node changes for this graph only; the library asset itself is not edited. */
export function AssetOverrides({ graph, node }: { graph: GeoGraphData; node: GeoGraphNode }) {
  const asset = lib.assets.get(String(node.data.params?.assetId || ''));
  if (!asset || asset.mode !== 'nodes' || !asset.params?.geoGraph) return null;
  const saved = node.data.params?.overrides;
  const overrides: { assetId?: string; seed?: number; inputs?: Record<string, any> } =
    saved && saved.assetId === asset.id ? saved : {};
  const inputs = (asset.params.geoGraph.exposedInputs || []).filter((i: any) =>
    ['float', 'int', 'bool', 'color'].includes(i.type)
  );
  const save = (next: typeof overrides) =>
    updateGraphNodeParam(graph, node.id, 'overrides', { ...next, assetId: asset.id });
  const setInput = (id: string, v: any) => save({ ...overrides, inputs: { ...overrides.inputs, [id]: v } });
  const own = (id: string, fallback: any) => asset.params.geoInputs?.[id] ?? fallback;
  const changed = overrides.seed !== undefined || Object.keys(overrides.inputs || {}).length > 0;

  return (
    <div className="geo-studio-inputs">
      <div className="geo-insp-row">
        <span>Overrides for this scene</span>
        <button type="button" className="btn sm ghost" disabled={!changed} onClick={() => save({})}>
          Reset
        </button>
      </div>
      <label className="geo-insp-row">
        <span>Seed</span>
        <input
          type="number"
          min={0}
          value={Number(overrides.seed ?? asset.params.seed ?? 1)}
          onChange={(e) => save({ ...overrides, seed: Number(e.target.value) })}
        />
      </label>
      {inputs.map((inp: any) => {
        const value = overrides.inputs?.[inp.id] ?? own(inp.id, inp.default);
        if (inp.type === 'bool' || inp.type === 'color') {
          return (
            <label key={inp.id} className="geo-insp-row">
              <span>{inp.label}</span>
              {inp.type === 'bool' ? (
                <input type="checkbox" checked={Boolean(value)} onChange={(e) => setInput(inp.id, e.target.checked)} />
              ) : (
                <input
                  type="color"
                  value={/^#[0-9a-f]{6}$/i.test(String(value)) ? String(value) : '#7aa352'}
                  onChange={(e) => setInput(inp.id, e.target.value)}
                />
              )}
            </label>
          );
        }
        return (
          <div key={inp.id} className="geo-studio-inp">
            <div className="geo-studio-inp-hdr">
              <span>{inp.label}</span>
              <span>{inp.type === 'int' ? Math.round(Number(value)) : Number(value).toFixed(2)}</span>
            </div>
            <input
              type="range"
              aria-label={inp.label}
              min={inp.min ?? 0}
              max={inp.max ?? 10}
              step={inp.step ?? (inp.type === 'int' ? 1 : 0.05)}
              value={Number(value)}
              onChange={(e) => setInput(inp.id, Number(e.target.value))}
            />
          </div>
        );
      })}
    </div>
  );
}
