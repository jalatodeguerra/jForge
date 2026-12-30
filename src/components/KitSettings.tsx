import React from 'react';
import { readSupport } from '../engine/geo/supportGlb';
import {
  getLastGeoEval,
  getStatsSnapshot,
  kitHas,
  kitList,
  kitsFor,
  loadKitFiles,
  nodeKitNotice,
  P,
  rememberKit,
} from '../engine/forgeEngine';
import { hasKitPreset, KIT_SLIDERS, LEAF_SLIDERS, nodeKitUse, nodeSetting, SEASON_OPTIONS } from '../engine/geo/kitNodes';
import { getGeoNodeDef, type GeoGraphData, type GeoGraphNode } from '../engine/geo';
import type { ControlDef } from '../engine/types';
import { useForgeStore } from '../store/useForgeStore';
import { ControlRow } from './InspectorControl';
import { pickKitFiles } from './KitsPanel';
import { updateGraphNodeParam } from './StudioNodeInspector';

/** The latest version of a node: controls outlive the render that made them. */
const write = (id: string, key: string, value: unknown) => {
  if (P.geoGraph) updateGraphNodeParam(P.geoGraph, id, key, value);
};

/** Kit choice and, once one is chosen, its settings for one graph node. Nothing when a kit does nothing for it. */
export const NodeKitSettings: React.FC<{ graph: GeoGraphData; node: GeoGraphNode; title?: string }> = ({ graph, node, title }) => {
  useForgeStore((s) => s.version);
  const use = nodeKitUse(node.data);
  if (!use) return null;
  const id = String(nodeSetting(node.data, 'kit') || '');
  const kits = kitsFor(use);
  // Without any kit, only a node that was made for one says so
  if (!id && !kitList().length && !hasKitPreset(node.data)) return null;
  const kit = kitList().find((k) => k.id === id);
  const notice = nodeKitNotice(node.data);

  const loadHere = () =>
    pickKitFiles(async (files) => {
      const loaded = await loadKitFiles(files);
      const fit = loaded.find((l) => kitsFor(use).some((k) => k.id === l));
      // The same file again restores the node by itself; another one is taken instead of the missing kit
      const now = P.geoGraph?.nodes.find((n) => n.id === node.id);
      if (fit && now && !kitsFor(use).some((k) => k.id === nodeSetting(now.data, 'kit'))) write(node.id, 'kit', fit);
    });

  const slider = (key: string, label: string, min: number, max: number, step: number, value: number): ControlDef => ({
    t: 's',
    key,
    label,
    min,
    max,
    step,
    obj: () => ({ [key]: value }),
    nosched: true,
    onChange: (v: number) => write(node.id, key, v),
  });

  const toggle = (key: 'kitBark' | 'kitHedge' | 'kitSingleLayer' | 'kitAutoLeafSize' | 'kitBunchAround', label: string): ControlDef => ({
    t: 'b',
    key,
    label,
    obj: () => ({ [key]: Boolean(nodeSetting(node.data, key)) }),
    nosched: true,
    onChange: (v: boolean) => write(node.id, key, v),
  });

  const controls: ControlDef[] = [];
  const leaves: ControlDef[] = [];
  if (kit && !notice) {
    // A conifer whose kit has only clumps is dressed like any tree
    const shape = use.shape === 'conifer' && !kitHas(kit, 'conifer') ? 'tree' : use.shape;
    const push = (to: ControlDef[], list: typeof LEAF_SLIDERS) => {
      for (const [key, label, min, max, step] of list) to.push(slider(key, label, min, max, step, Number(nodeSetting(node.data, key))));
    };
    if (shape === 'bush') {
      controls.push(toggle('kitHedge', 'Straight hedge'));
      if (nodeSetting(node.data, 'kitHedge')) push(controls, [['kitLength', 'Hedge length', 0.5, 12, 0.1]]);
    }
    push(controls, KIT_SLIDERS[shape]);
    if (shape === 'palm') controls.push(toggle('kitBunchAround', 'Fruit around the stem'));
    if (shape === 'tree' && nodeSetting(node.data, 'kitTrunk') === 'modelled')
      push(controls, [['kitBranchClumps', 'Extra branch clumps', 0, 64, 1]]);
    if (shape === 'climber') {
      if (kitHas(kit, 'clump')) {
        controls.push(toggle('kitAutoLeafSize', 'Auto leaf size'));
        push(controls, [['kitLeafSize', 'Leaf size', 0.25, 3, 0.05]]);
      }
      if (kitHas(kit, 'vine')) push(controls, [['kitStrandSize', 'Strand size', 0.25, 3, 0.05]]);
      const details = (['mushroom', 'moss', 'flower', 'blossom'] as const).filter(role => kitHas(kit, role));
      if (details.length) {
        const name = details.length === 1 ? details[0][0].toUpperCase() + details[0].slice(1) : 'Other piece';
        push(controls, [['kitDetailSize', name + ' size', 0.25, 3, 0.05]]);
      }
    }
    if (shape !== 'rock') {
      controls.push(toggle('kitSingleLayer', 'Single layer, two-sided material'));
    }
    if (node.data.nodeType === 'tree_skeleton' && ['kit','segments'].includes(nodeSetting(node.data, 'kitTrunk')))
      push(controls, [['kitTrunkThickness', 'Trunk thickness', 0.25, 3, 0.05]]);
    if (node.data.nodeType === 'tree_skeleton' && nodeSetting(node.data, 'kitTrunk') === 'generated' && kitHas(kit, 'trunk')) controls.push(toggle('kitBark', 'Colour trunk from the kit'));
    if (shape === 'rock') {
      // Rock nodes keep their moss under their own names
      const key = node.data.nodeType === 'rock_shape' ? 'riverMoss' : 'moss';
      const wired = graph.edges.some((e) => e.target === node.id && e.targetHandle === key);
      if (!wired) {
        controls.push(slider(key, 'Moss', 0, 1, 0.05, Number(node.data.params?.[key] ?? nodeSetting(node.data, 'rMoss'))));
      }
    } else if (shape !== 'mushroom') push(leaves, LEAF_SLIDERS);
  }
  const target = controls.some(c => c.key === 'kitTriangleTarget') ? nodeSetting(node.data, 'kitTriangleTarget') : 0;
  const triangles = getStatsSnapshot().tris;
  const budgetNote = getLastGeoEval()?.nodeStats[node.id]?.budgetNote;
  // A tree's season is kept on its Tree Canopy node; palms have none
  const canopy =
    node.data.nodeType === 'tree_skeleton' && use.shape !== 'palm'
      ? graph.nodes.find((n) => n.data.nodeType === 'tree_canopy' && graph.edges.some((e) => e.source === node.id && e.target === n.id))
      : undefined;
  const seasonNode = node.data.nodeType === 'jforge_bush' || node.data.nodeType === 'jforge_grass' ? node : canopy;
  const season = kit && !notice && seasonNode ? String(seasonNode.data.params?.season || nodeSetting(node.data, 'tSeason') || 'summer') : null;
  // A material wired into the node after this one (Rock Surface) is not used on kit rocks
  const next = graph.edges.filter((e) => e.source === node.id).map((e) => e.target);
  const material = use.shape === 'rock' && !!kit && graph.edges.some((e) => next.includes(e.target) && e.targetHandle === 'material');

  return (
    <div className="kit-settings" data-kit-node={node.data.nodeType}>
      {title && <div className="kit-settings-title">{title}</div>}
      <div className="geo-insp-row">
        <span>Kit</span>
        <select
          className="tex-node-select"
          aria-label="Kit"
          value={id}
          onChange={(e) => {
            rememberKit(e.target.value);
            write(node.id, 'kit', e.target.value);
          }}
        >
          <option value="">None</option>
          {kits.map((k) => (
            <option key={k.id} value={k.id}>
              {k.name}
            </option>
          ))}
          {id && !kits.some((k) => k.id === id) && <option value={id}>{kit ? kit.name : 'Missing kit'}</option>}
        </select>
      </div>
      {node.data.nodeType === 'kit_climber' && (
        <div className="kit-note">
          {graph.edges.some(e => e.target === node.id && e.targetHandle === 'target') ? 'Using the connected mesh or curve.' : <>
            <label className="btn sm">
              Load support GLB…
              <input hidden type="file" accept=".glb" onChange={async e => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                const current = P.geoGraph;
                try {
                  const support = await readSupport(file);
                  if (current === P.geoGraph) write(node.id, 'support', support);
                } catch (error) { window.alert(String(error)); }
              }} />
            </label>
            {node.data.params.support ? <button className="btn sm" onClick={() => write(node.id, 'support', null)}>
              Remove {node.data.params.support.name}
            </button> : ' Preview wall · 3 × 2.4 m'}
          </>}
        </div>
      )}
      {kit && node.data.nodeType === 'kit_climber' && kitHas(kit, 'clump') && (
        <div className="geo-insp-row">
          <span>Clump axis</span>
          <select className="tex-node-select" aria-label="Clump axis" value={nodeSetting(node.data,'kitClumpAxis')}
            onChange={e => write(node.id,'kitClumpAxis',e.target.value)}>
            <option value="auto">Auto</option>
            <option value="up">+Y · tree clumps</option>
            <option value="front">+Z · flat ivy</option>
          </select>
        </div>
      )}
      {budgetNote && <div className="kit-note" role="status">{budgetNote}</div>}
      {target > 0 && triangles > target && (
        <div className="kit-note" role="alert">Asset has {triangles.toLocaleString()} triangles, above the {target.toLocaleString()} target.</div>
      )}
      {notice && <div className="kit-note" role="alert">{notice}</div>}
      {(notice || (!id && !kits.length)) && (
        <button type="button" className="btn sm accent" onClick={loadHere}>
          Load kit (GLB)…
        </button>
      )}
      {kit && !notice && node.data.nodeType === 'tree_skeleton' && (kitHas(kit, 'trunk') || kitHas(kit, 'segment')) && (
        <div className="geo-insp-row">
          <span>Trunk</span>
          <select className="tex-node-select" aria-label="Trunk" value={nodeSetting(node.data, 'kitTrunk')}
            onChange={e => write(node.id, 'kitTrunk', e.target.value)}>
            <option value="generated">Generated</option>
            {kitHas(kit, 'trunk') && <option value="kit">From kit</option>}
            {kitHas(kit, 'trunk') && <option value="modelled">As modelled</option>}
            {kitHas(kit, 'segment') && <option value="segments">Kit segments</option>}
          </select>
        </div>
      )}
      {controls.map((c) => (
        <ControlRow key={c.key} control={c} />
      ))}
      {season !== null && seasonNode && (
        <div className="geo-insp-row">
          <span>Season</span>
          <select className="tex-node-select" aria-label="Season" value={season} onChange={(e) => write(seasonNode.id, 'season', e.target.value)}>
            {Object.entries(SEASON_OPTIONS).map(([label, value]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      )}
      {leaves.map((c) => (
        <ControlRow key={c.key} control={c} />
      ))}
      {material && <div className="kit-hint">The kit colours these rocks, not the material wired into Rock Surface. Set Kit to None to use it.</div>}
    </div>
  );
};

/** The Asset tab's Kit section: one block per node in the graph that can take a kit. */
export const GraphKitSettings: React.FC<{ graph: GeoGraphData }> = ({ graph }) => {
  useForgeStore((s) => s.version);
  const hosts = graph.nodes.filter((n) => nodeKitUse(n.data));
  const shown = hosts.filter((n) => nodeSetting(n.data, 'kit') || kitList().length || hasKitPreset(n.data));
  if (!shown.length) return null;
  return (
    <section className="insp-kit" aria-label="Kit settings">
      <div className="insp-kit-hdr">Kit settings</div>
      {shown.map((n) => (
        <NodeKitSettings
          key={n.id}
          graph={graph}
          node={n}
          title={shown.length > 1 ? n.data.label || getGeoNodeDef(n.data)?.label || n.data.nodeType : undefined}
        />
      ))}
    </section>
  );
};
