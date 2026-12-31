import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GraphFrames } from './GraphFrames';
import type { GeoFrame } from '../engine/geo/types';
import { remapFrames } from '../engine/geo/frames';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  useReactFlow,
  type Connection,
  type Edge,
  type FinalConnectionState,
  type NodeTypes,
  type OnBeforeDelete,
  type OnConnectEnd,
  type OnConnectStart,
  type OnEdgesChange,
  type OnNodesChange,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  addGeoGroupPort,
  areSocketTypesCompatible,
  autoLayoutGeoGraph,
  buildGeoGroupFromSelection,
  buildModularGraphFromAsset,
  createGeoNode,
  defaultValueForSocketType,
  evaluateGeoGraph,
  GEO_CATEGORIES,
  GEO_CATEGORY_COLORS,
  GEO_NODE_LIST,
  GEO_SOCKET_TYPES,
  GEO_SUBCATEGORY_ORDER,
  WORKSPACE_TEMPLATES,
  workspaceNode,
  GEO_TEMPLATES,
  getGeoNodeDef,
  getGeoNodeSubcategory,
  isMixedTexNodeType,
  loadGeoGroupLibrary,
  removeGeoGroupFromLibrary,
  removeGeoGroupPort,
  reorderGeoGroupPort,
  saveGeoGroupToLibrary,
  SOCKET_COLORS,
  SUBGRAPH_NEW_PORT_HANDLE,
  ungroupGeoNode,
  updateGeoGroupPort,
  type GeoExposedInput,
  type GeoGraphData,
  type GeoGraphEdge,
  type GeoGraphNode,
  type GeoGroupDef,
  type GeoGroupInputPort,
  type GeoGroupOutputPort,
  type GeoNodeCategory,
  type GeoPinnedParam,
  type GeoPortDef,
  type GeoSocketType,
} from '../engine/geo';
import {
  applyGeoTemplate,
  ed,
  getGeoGraphRev,
  getGeoPreviewNodeId,
  getLastGeoEval,
  lib,
  P,
  nodePresetParams,
  promoteActiveAssetToModularGraph,
  setGeoGraph,
  setGeoPreviewNodeId,
  showInfo,
  uiState,
} from '../engine/forgeEngine';
import { assetReaches } from '../engine/geo/assetRefs';
import { NodeScope } from './NodePalette';
import { currentWorkspace, initialCanvasView } from '../store/workspaceSessions';
import { useForgeStore } from '../store/useForgeStore';
import { GeoNode, GeoNodeActionsContext, type GeoFlowNode } from './GeoNode';

const nodeTypes: NodeTypes = {
  geoNode: GeoNode,
};

function toGraphNodes(nodes: GeoFlowNode[]): GeoGraphNode[] {
  return nodes.map((n) => ({
    id: n.id,
    type: n.type || 'geoNode',
    position: { x: n.position.x, y: n.position.y },
    data: {
      nodeType: n.data.nodeType,
      label: n.data.label,
      params: JSON.parse(JSON.stringify(n.data.params || {})),
      ...(n.data.muted ? { muted: true } : {}),
      ...(n.data.group ? { group: JSON.parse(JSON.stringify(n.data.group)) } : {}),
    },
  }));
}

function toGraphEdges(edges: Edge[]): GeoGraphEdge[] {
  return edges.map((e) => ({
    id: e.id,
    source: e.source,
    sourceHandle: e.sourceHandle ?? null,
    target: e.target,
    targetHandle: e.targetHandle ?? null,
  }));
}

function fromGraphNodes(nodes: GeoGraphNode[]): GeoFlowNode[] {
  return nodes.map((n) => ({
    id: n.id,
    type: n.type || 'geoNode',
    position: { x: n.position.x, y: n.position.y },
    data: {
      nodeType: n.data.nodeType,
      label: n.data.label,
      params: JSON.parse(JSON.stringify(n.data.params || {})),
      ...(n.data.muted ? { muted: true } : {}),
      ...(n.data.group ? { group: JSON.parse(JSON.stringify(n.data.group)) } : {}),
    },
  }));
}

function wouldCreateCycle(edges: Edge[], source: string, target: string): boolean {
  if (source === target) return true;
  const adj = new Map<string, string[]>();
  for (const e of edges) {
    let list = adj.get(e.source);
    if (!list) {
      list = [];
      adj.set(e.source, list);
    }
    list.push(e.target);
  }
  const visited = new Set<string>([target]);
  const stack = [target];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (cur === source) return true;
    for (const next of adj.get(cur) || []) {
      if (!visited.has(next)) {
        visited.add(next);
        stack.push(next);
      }
    }
  }
  return false;
}

let nodeClipboard: { nodes: GeoGraphNode[]; edges: GeoGraphEdge[] } | null = null;
let pasteCount = 0;

const isBoundaryNodeType = (t: string) =>
  t === 'group_output' || t === 'subgraph_in' || t === 'subgraph_out';
const isSingletonBoundaryType = (t: string) =>
  isBoundaryNodeType(t) || t === 'group_input';

/** Texture settings kept on the graph itself, which the canvas does not hold. */
function textureProps(): Pick<GeoGraphData, 'linkedTextureId' | 'tileSize' | 'normalConvention'> {
  const g = P.mode === 'nodes' ? P.geoGraph : null;
  return {
    ...(g?.linkedTextureId ? { linkedTextureId: g.linkedTextureId } : {}),
    ...(g?.tileSize !== undefined ? { tileSize: g.tileSize } : {}),
    ...(g?.normalConvention ? { normalConvention: g.normalConvention } : {}),
  };
}

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val));
}

function resolveRerouteSocketType(
  nodeId: string,
  byId: Map<string, GeoFlowNode>,
  edges: Edge[],
  exposedInputs: GeoExposedInput[],
  dir: 'both' | 'upstream' | 'downstream' = 'both',
  visited = new Set<string>()
): GeoSocketType {
  if (visited.has(nodeId)) return 'any';
  visited.add(nodeId);
  if (dir !== 'downstream') {
    const inEdge = edges.find((e) => e.target === nodeId);
    if (inEdge) {
      const sn = byId.get(inEdge.source);
      if (sn) {
        if (sn.data.nodeType === 'reroute') {
          const t = resolveRerouteSocketType(sn.id, byId, edges, exposedInputs, 'upstream', visited);
          if (t !== 'any') return t;
        } else if (sn.data.nodeType === 'group_input') {
          const inp = exposedInputs.find((x) => x.id === inEdge.sourceHandle);
          if (inp) return inp.type;
        } else {
          const def = getGeoNodeDef(sn.data);
          const port = def?.outputs.find((o) => o.id === inEdge.sourceHandle) || def?.outputs[0];
          if (port && port.type !== 'any') return port.type;
        }
      }
    }
  }
  if (dir !== 'upstream') {
    for (const outEdge of edges) {
      if (outEdge.source !== nodeId) continue;
      const tn = byId.get(outEdge.target);
      if (!tn) continue;
      if (tn.data.nodeType === 'reroute') {
        const t = resolveRerouteSocketType(tn.id, byId, edges, exposedInputs, 'downstream', visited);
        if (t !== 'any') return t;
      } else {
        const def = getGeoNodeDef(tn.data);
        const port = def?.inputs.find((i) => i.id === outEdge.targetHandle) || def?.inputs[0];
        if (port && port.type !== 'any') return port.type;
      }
    }
  }
  return 'any';
}

interface SpliceCandidate {
  edge: Edge;
  inPort: GeoPortDef;
  outPort: GeoPortDef;
  dist: number;
}

function getEdgePortType(
  node: GeoFlowNode,
  handleId: string | null | undefined,
  dir: 'source' | 'target',
  byId: Map<string, GeoFlowNode>,
  allEdges: Edge[],
  exposed: GeoExposedInput[]
): GeoSocketType | null {
  if (node.data.nodeType === 'reroute') {
    return resolveRerouteSocketType(
      node.id,
      byId,
      allEdges,
      exposed,
      dir === 'source' ? 'upstream' : 'downstream'
    );
  }
  if (node.data.nodeType === 'group_input' && dir === 'source') {
    const inp = exposed.find((x) => x.id === handleId);
    return (inp?.type || 'float') as GeoSocketType;
  }
  const def = getGeoNodeDef(node.data);
  if (!def) return null;
  const list = dir === 'source' ? def.outputs : def.inputs;
  const port = list.find((p) => p.id === handleId) || list[0];
  return port ? port.type : null;
}

function findSpliceCandidate(
  node: GeoFlowNode,
  flowCenter: { x: number; y: number },
  allNodes: GeoFlowNode[],
  allEdges: Edge[],
  exposed: GeoExposedInput[]
): SpliceCandidate | null {
  if (isSingletonBoundaryType(node.data.nodeType)) return null;
  const def = getGeoNodeDef(node.data);
  if (!def || def.inputs.length === 0 || def.outputs.length === 0) return null;
  const byId = new Map(allNodes.map((n) => [n.id, n]));
  let best: SpliceCandidate | null = null;
  for (const e of allEdges) {
    if (e.source === node.id || e.target === node.id) continue;
    const srcNode = byId.get(e.source);
    const dstNode = byId.get(e.target);
    if (!srcNode || !dstNode) continue;
    const srcType = getEdgePortType(srcNode, e.sourceHandle, 'source', byId, allEdges, exposed);
    const dstType = getEdgePortType(dstNode, e.targetHandle, 'target', byId, allEdges, exposed);
    if (!srcType || !dstType) continue;
    const inPort =
      def.inputs.find((p) => p.type === srcType) ||
      def.inputs.find((p) => areSocketTypesCompatible(srcType, p.type));
    const outPort =
      def.outputs.find((p) => p.type === dstType) ||
      def.outputs.find((p) => areSocketTypesCompatible(p.type, dstType));
    if (!inPort || !outPort) continue;
    const sw = srcNode.measured?.width ?? (srcNode.data.nodeType === 'reroute' ? 22 : 200);
    const sh = srcNode.measured?.height ?? (srcNode.data.nodeType === 'reroute' ? 22 : 90);
    const dh = dstNode.measured?.height ?? (dstNode.data.nodeType === 'reroute' ? 22 : 90);
    const sx = srcNode.position.x + sw;
    const sy = srcNode.position.y + sh * 0.5;
    const tx = dstNode.position.x;
    const ty = dstNode.position.y + dh * 0.5;
    const dx = Math.max(40, Math.abs(tx - sx) * 0.5);
    const c1x = sx + dx;
    const c1y = sy;
    const c2x = tx - dx;
    const c2y = ty;
    let minDist = Infinity;
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      const bx = mt * mt * mt * sx + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * tx;
      const by = mt * mt * mt * sy + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * ty;
      const d = Math.hypot(bx - flowCenter.x, by - flowCenter.y);
      if (d < minDist) minDist = d;
    }
    if (minDist < 38 && (!best || minDist < best.dist)) {
      best = { edge: e, inPort, outPort, dist: minDist };
    }
  }
  return best;
}

function styleEdges(rawEdges: Edge[], nodes: GeoFlowNode[], exposedInputs: GeoExposedInput[]): Edge[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  return rawEdges.map((e) => {
    const sn = byId.get(e.source);
    let color = '#8b949e';
    if (sn) {
      if (sn.data.nodeType === 'reroute') {
        const st = resolveRerouteSocketType(sn.id, byId, rawEdges, exposedInputs);
        color = SOCKET_COLORS[st] || color;
      } else if (sn.data.nodeType === 'group_input') {
        const inp = exposedInputs.find((x) => x.id === e.sourceHandle);
        if (inp) color = SOCKET_COLORS[inp.type] || color;
      } else {
        const def = getGeoNodeDef(sn.data);
        const port = def?.outputs.find((o) => o.id === e.sourceHandle) || def?.outputs[0];
        if (port) color = SOCKET_COLORS[port.type] || color;
      }
    }
    return {
      ...e,
      type: 'default',
      style: { stroke: color, strokeWidth: 2 },
    };
  });
}

interface PendingConn {
  nodeId: string;
  handleId: string | null;
  handleType: 'source' | 'target';
  socketType: GeoSocketType;
}

interface GroupEditFrame {
  groupNodeId: string;
  group: GeoGroupDef;
  parentNodes: GeoFlowNode[];
  parentEdges: Edge[];
  parentExposed: GeoExposedInput[];
  parentPinned: GeoPinnedParam[];
}

const SUB_IN_ID = '__sub_in';
const SUB_OUT_ID = '__sub_out';

function buildSubgraphCanvas(grp: GeoGroupDef): { nodes: GeoFlowNode[]; edges: Edge[] } {
  const innerNodes = fromGraphNodes(grp.nodes || []);
  const aliveIds = new Set(innerNodes.map((n) => n.id));
  let minX = 0;
  let maxX = 240;
  let avgY = 120;
  if (innerNodes.length > 0) {
    minX = Math.min(...innerNodes.map((n) => n.position.x));
    maxX = Math.max(...innerNodes.map((n) => n.position.x));
    avgY = innerNodes.reduce((s, n) => s + n.position.y, 0) / innerNodes.length;
  }
  const clonedGrp: GeoGroupDef = JSON.parse(JSON.stringify(grp));
  const boundaryNodes: GeoFlowNode[] = [
    {
      id: SUB_IN_ID,
      type: 'geoNode',
      position: { x: minX - 260, y: avgY },
      data: { nodeType: 'subgraph_in', label: 'Group Inputs', params: {}, group: clonedGrp },
    },
    {
      id: SUB_OUT_ID,
      type: 'geoNode',
      position: { x: maxX + 290, y: avgY },
      data: { nodeType: 'subgraph_out', label: 'Group Outputs', params: {}, group: JSON.parse(JSON.stringify(grp)) },
    },
  ];
  const boundaryEdges: Edge[] = [];
  for (const gi of grp.inputs) {
    const targets = gi.targets?.length
      ? gi.targets
      : gi.nodeId
        ? [{ nodeId: gi.nodeId, port: gi.port }]
        : [];
    for (let ti = 0; ti < targets.length; ti++) {
      const tgt = targets[ti];
      if (!tgt.nodeId || !aliveIds.has(tgt.nodeId)) continue;
      boundaryEdges.push({
        id: `__sin_${gi.id}_${ti}`,
        source: SUB_IN_ID,
        sourceHandle: gi.id,
        target: tgt.nodeId,
        targetHandle: tgt.port,
      });
    }
  }
  for (const go of grp.outputs) {
    if (!go.nodeId || !aliveIds.has(go.nodeId)) continue;
    boundaryEdges.push({
      id: `__sout_${go.id}`,
      source: go.nodeId,
      sourceHandle: go.port,
      target: SUB_OUT_ID,
      targetHandle: go.id,
    });
  }
  const allNodes = [...boundaryNodes, ...innerNodes];
  const innerEdges = (grp.edges || []).map((e) => ({ ...e }));
  const allEdges = styleEdges([...boundaryEdges, ...innerEdges], allNodes, []);
  return { nodes: allNodes, edges: allEdges };
}

function getCurrentPresetName(): string {
  if (P.mode === 'rock') return uiState.rockPreset;
  if (P.mode === 'bush') return uiState.bushPreset;
  if (P.mode === 'grass') return uiState.grassPreset;
  if (P.mode === 'tree') return uiState.preset;
  return uiState.geoPreset || 'Modular Tree';
}

function resolveGraphSnapshot(): GeoGraphData {
  if (P.mode === 'nodes') {
    if (P.geoGraph && Array.isArray(P.geoGraph.nodes) && P.geoGraph.nodes.length > 0) {
      return JSON.parse(JSON.stringify(P.geoGraph));
    }
    const tpl = GEO_TEMPLATES[uiState.geoPreset || 'Modular Tree'] || GEO_TEMPLATES['Mossy Rock'];
    return tpl();
  }
  return buildModularGraphFromAsset(P.mode, getCurrentPresetName(), P);
}

/** Changes when a setting of the classic asset shown in the preview graph changes. */
function previewSignature(): string {
  const g = resolveGraphSnapshot();
  return JSON.stringify([g.nodes.map((n) => n.data.params), g.exposedInputs]);
}

interface OpenGroups {
  frames: GroupEditFrame[];
  nodes: GeoFlowNode[];
  edges: Edge[];
}

/** Re-opens the same groups on a root graph that changed underneath; stops at the first one that is gone. */
function reopenGroups(path: string[], root: GeoGraphData): OpenGroups {
  const exposed = JSON.parse(JSON.stringify(root.exposedInputs || [])) as GeoExposedInput[];
  const pinned = JSON.parse(JSON.stringify(root.pinnedParams || [])) as GeoPinnedParam[];
  const frames: GroupEditFrame[] = [];
  let nodes = fromGraphNodes(root.nodes || []);
  let edges = styleEdges((root.edges || []).map((e) => ({ ...e })), nodes, exposed);
  for (const groupNodeId of path) {
    const target = nodes.find((n) => n.id === groupNodeId);
    if (target?.data.nodeType !== 'geo_group' || !target.data.group) break;
    const group: GeoGroupDef = JSON.parse(JSON.stringify(target.data.group));
    frames.push({ groupNodeId, group, parentNodes: nodes, parentEdges: edges, parentExposed: exposed, parentPinned: pinned });
    ({ nodes, edges } = buildSubgraphCanvas(group));
  }
  return { frames, nodes, edges };
}

const StudioNodeGraphInner: React.FC = () => {
  const version = useForgeStore((s) => s.version);
  const workspace = currentWorkspace();
  const allNodes = useForgeStore(s => s.allNodes);
  const [canvasView] = useState(initialCanvasView);
  const selectedGeoNodeId = useForgeStore((s) => s.selectedGeoNodeId);
  const setSelectedGeoNodeId = useForgeStore((s) => s.setSelectedGeoNodeId);
  const rf = useReactFlow<GeoFlowNode, Edge>();
  const wrapRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const pendingConnRef = useRef<PendingConn | null>(null);
  const commitTimerRef = useRef<number>(0);
  const pendingCommitRef = useRef<(() => void) | null>(null);

  const isPreviewMode = P.mode !== 'nodes';
  const presetName = getCurrentPresetName();
  const geoRev = getGeoGraphRev();
  const assetKey = `${ed.id || P.geoGraph?.linkedTextureId || 'draft'}:${P.mode}`;
  const previewSig = useMemo(
    () => (isPreviewMode ? previewSignature() : ''),
    // P is mutated in place; `version` is bumped on every change to it
    [isPreviewMode, version, assetKey, presetName]
  );
  const syncKey = `${assetKey}:${geoRev}:${previewSig}`;

  const [nodes, setNodes] = useState<GeoFlowNode[]>(() => {
    const snap = resolveGraphSnapshot();
    const selId = useForgeStore.getState().selectedGeoNodeId;
    return fromGraphNodes(snap.nodes).map((n) => (n.id === selId ? { ...n, selected: true } : n));
  });
  const [edges, setEdges] = useState<Edge[]>(() => {
    const snap = resolveGraphSnapshot();
    return styleEdges(
      snap.edges.map((e) => ({ ...e })),
      fromGraphNodes(snap.nodes),
      snap.exposedInputs || []
    );
  });
  const [exposedInputs, setExposedInputs] = useState<GeoExposedInput[]>(() => {
    const snap = resolveGraphSnapshot();
    return JSON.parse(JSON.stringify(snap.exposedInputs || []));
  });
  const [pinnedParams, setPinnedParams] = useState<GeoPinnedParam[]>(() => {
    const snap = resolveGraphSnapshot();
    return JSON.parse(JSON.stringify(snap.pinnedParams || []));
  });
  const [groupLib, setGroupLib] = useState<GeoGroupDef[]>(() =>
    loadGeoGroupLibrary(lib.projectId || 'default')
  );
  const [groupEditStack, setGroupEditStack] = useState<GroupEditFrame[]>([]);
  const [groupPrompt, setGroupPrompt] = useState<{ name: string; selectedIds: string[] } | null>(null);
  const [portEditorOpen, setPortEditorOpen] = useState(false);

  const [addMenu, setAddMenu] = useState<{
    x: number;
    y: number;
    flowPos: { x: number; y: number };
    pendingConn?: PendingConn;
  } | null>(null);
  const [addSearch, setAddSearch] = useState('');
  const [addMenuCat, setAddMenuCat] = useState<GeoNodeCategory | 'Groups' | null>(null);
  const [addMenuSubCat, setAddMenuSubCat] = useState<string | null>(null);
  const [addFocusIdx, setAddFocusIdx] = useState(0);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; nodeId: string; nodeIds: string[] } | null>(null);
  const [spliceEdgeId, setSpliceEdgeId] = useState<string | null>(null);

  const nodesRef = useRef<GeoFlowNode[]>(nodes);
  const edgesRef = useRef<Edge[]>(edges);
  const exposedRef = useRef<GeoExposedInput[]>(exposedInputs);
  const pinnedRef = useRef<GeoPinnedParam[]>(pinnedParams);
  const groupEditStackRef = useRef<GroupEditFrame[]>(groupEditStack);
  const lastAssetKeyRef = useRef<string>(assetKey);
  const graphKindRef = useRef<GeoGraphData['kind']>(resolveGraphSnapshot().kind);
  const lastSyncKeyRef = useRef<string>(syncKey);
  const [frames, setFrames] = useState<GeoFrame[]>(() => resolveGraphSnapshot().frames || []);
  const framesRef = useRef(frames);
  framesRef.current = frames;
  nodesRef.current = nodes;
  edgesRef.current = edges;
  exposedRef.current = exposedInputs;
  pinnedRef.current = pinnedParams;
  groupEditStackRef.current = groupEditStack;

  // Keep project-scoped Node Group library synced
  useEffect(() => {
    const refresh = () => setGroupLib(loadGeoGroupLibrary(lib.projectId || 'default'));
    refresh();
    window.addEventListener('jforge:geo-groups-changed', refresh);
    return () => window.removeEventListener('jforge:geo-groups-changed', refresh);
  }, [version]);

  useEffect(() => {
    setAddFocusIdx(0);
  }, [addSearch, addMenu, allNodes]);

  useEffect(() => {
    setAddMenuSubCat(null);
  }, [addMenuCat, addMenu]);

  // Re-hydrate ONLY on external changes (asset load, template switch, undo/redo, mode change, Inspector edits)
  useEffect(() => {
    if (syncKey === lastSyncKeyRef.current) return;
    lastSyncKeyRef.current = syncKey;
    const assetChanged = assetKey !== lastAssetKeyRef.current;
    lastAssetKeyRef.current = assetKey;
    // A canvas edit still waiting to be committed was made on the graph that has just been replaced
    window.clearTimeout(commitTimerRef.current);
    pendingCommitRef.current = null;
    const snap = resolveGraphSnapshot();
    graphKindRef.current = snap.kind;
    const openPath = groupEditStackRef.current.map((f) => f.groupNodeId);
    const view = reopenGroups(assetChanged ? [] : openPath, snap);
    if (openPath.length > 0) {
      groupEditStackRef.current = view.frames;
      setGroupEditStack(view.frames);
      if (view.frames.length < openPath.length) {
        setGroupPrompt(null);
        setPortEditorOpen(false);
      }
      // Group edits are mirrored to the group library, so an undo of one is too
      for (const f of view.frames) saveGeoGroupToLibrary(f.group);
    }
    const prevIds = nodesRef.current.map((n) => n.id).sort().join(',');
    const nextIds = view.nodes.map((n) => n.id).sort().join(',');
    const selId = useForgeStore.getState().selectedGeoNodeId;
    const fn = view.nodes.map((n) => ({
      ...n,
      selected: Boolean(selId && n.id === selId),
    }));
    const exp = JSON.parse(JSON.stringify(snap.exposedInputs || [])) as GeoExposedInput[];
    const pins = JSON.parse(JSON.stringify(snap.pinnedParams || [])) as GeoPinnedParam[];
    setNodes(fn);
    setEdges(view.edges);
    setExposedInputs(exp);
    setPinnedParams(pins);
    setFrames(snap.frames || []);
    framesRef.current = snap.frames || [];
    if (prevIds !== nextIds) {
      window.requestAnimationFrame(() => {
        try {
          void rf.fitView({ padding: 0.18, duration: 180 });
        } catch {
          /* ignore */
        }
      });
    }
  }, [syncKey, assetKey, rf]);

  // Fit a new graph, or keep the suspended canvas's exact zoom and pan.
  useEffect(() => {
    if (canvasView) return;
    const id = window.setTimeout(() => {
      try {
        void rf.fitView({ padding: 0.18, duration: 0 });
      } catch {
        /* ignore */
      }
    }, 60);
    return () => window.clearTimeout(id);
  }, [rf]);

  // Close popups on outside click / Escape
  useEffect(() => {
    if (!addMenu && !ctxMenu) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (addMenu && target && !target.closest('.geo-add-menu')) {
        setAddMenu(null);
      }
      if (ctxMenu && target && !target.closest('.geo-ctx-menu')) {
        setCtxMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAddMenu(null);
        setCtxMenu(null);
      }
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [addMenu, ctxMenu]);

  const spliceSubgraphToRoot = useCallback(
    (
      nextNodes: GeoFlowNode[],
      nextEdges: Edge[],
      opts: { overrideName?: string; overrideGroup?: GeoGroupDef } = {}
    ): {
      rootData: GeoGraphData;
      updatedGroup: GeoGroupDef;
      modifiedGroups: GeoGroupDef[];
      nextStack: GroupEditFrame[];
    } | null => {
      const curStack = groupEditStackRef.current;
      if (curStack.length === 0) return null;
      const top = curStack[curStack.length - 1];
      const baseGroup = opts.overrideGroup ?? top.group;
      const innerNodes = nextNodes.filter((n) => n.id !== SUB_IN_ID && n.id !== SUB_OUT_ID);
      const innerEdges = nextEdges.filter((e) => e.source !== SUB_IN_ID && e.target !== SUB_OUT_ID);
      const aliveIds = new Set(innerNodes.map((n) => n.id));

      const nextInputs: GeoGroupInputPort[] = baseGroup.inputs.map((gi) => {
        const matched = nextEdges.filter(
          (e) => e.source === SUB_IN_ID && e.sourceHandle === gi.id && aliveIds.has(e.target)
        );
        const targets = matched.map((e) => ({ nodeId: e.target, port: e.targetHandle || '' }));
        return {
          ...gi,
          nodeId: targets[0]?.nodeId || '',
          port: targets[0]?.port || '',
          targets,
        };
      });
      const nextOutputs: GeoGroupOutputPort[] = baseGroup.outputs.map((go) => {
        const edge = nextEdges.find(
          (e) => e.target === SUB_OUT_ID && e.targetHandle === go.id && aliveIds.has(e.source)
        );
        return {
          ...go,
          nodeId: edge?.source || '',
          port: edge?.sourceHandle || '',
        };
      });

      const updatedGroup: GeoGroupDef = {
        ...baseGroup,
        name: opts.overrideName !== undefined ? opts.overrideName : baseGroup.name,
        nodes: toGraphNodes(innerNodes),
        edges: toGraphEdges(innerEdges),
        inputs: nextInputs,
        outputs: nextOutputs,
      };

      const nextStack = curStack.map((f) => ({ ...f }));
      const modifiedGroups: GeoGroupDef[] = [updatedGroup];
      let childGroup: GeoGroupDef = updatedGroup;
      let childNodeId = top.groupNodeId;

      for (let i = nextStack.length - 1; i >= 0; i--) {
        const frame = nextStack[i];
        const affectedNodeIds = new Set<string>();
        const updatedParents = frame.parentNodes.map((n) => {
          if (n.id === childNodeId || (n.data.nodeType === 'geo_group' && n.data.group?.id === childGroup.id)) {
            affectedNodeIds.add(n.id);
            return {
              ...n,
              data: {
                ...n.data,
                label: childGroup.name,
                group: JSON.parse(JSON.stringify(childGroup)),
              },
            };
          }
          return n;
        });

        const validInIds = new Set(childGroup.inputs.map((p) => p.id));
        const validOutIds = new Set(childGroup.outputs.map((p) => p.id));
        const prunedParentEdges = frame.parentEdges.filter((e) => {
          if (affectedNodeIds.has(e.target) && e.targetHandle && !validInIds.has(e.targetHandle)) {
            return false;
          }
          if (affectedNodeIds.has(e.source) && e.sourceHandle && !validOutIds.has(e.sourceHandle)) {
            return false;
          }
          return true;
        });

        frame.parentNodes = updatedParents;
        frame.parentEdges = prunedParentEdges;
        if (i === 0 && frame.parentPinned.length > 0) {
          frame.parentPinned = frame.parentPinned.filter(
            (pin) => !affectedNodeIds.has(pin.nodeId) || validInIds.has(pin.paramKey)
          );
        }
        if (i === nextStack.length - 1) {
          frame.group = updatedGroup;
        }
        if (i > 0) {
          const prevFrame = nextStack[i - 1];
          const prevInnerNodes = updatedParents.filter((n) => n.id !== SUB_IN_ID && n.id !== SUB_OUT_ID);
          const prevInnerEdges = prunedParentEdges.filter(
            (e) => e.source !== SUB_IN_ID && e.target !== SUB_OUT_ID
          );
          const prevAliveIds = new Set(prevInnerNodes.map((n) => n.id));
          const prevInputs: GeoGroupInputPort[] = prevFrame.group.inputs.map((gi) => {
            const matched = prunedParentEdges.filter(
              (e) => e.source === SUB_IN_ID && e.sourceHandle === gi.id && prevAliveIds.has(e.target)
            );
            const targets = matched.map((e) => ({ nodeId: e.target, port: e.targetHandle || '' }));
            return {
              ...gi,
              nodeId: targets[0]?.nodeId || '',
              port: targets[0]?.port || '',
              targets,
            };
          });
          const prevOutputs: GeoGroupOutputPort[] = prevFrame.group.outputs.map((go) => {
            const edge = prunedParentEdges.find(
              (e) => e.target === SUB_OUT_ID && e.targetHandle === go.id && prevAliveIds.has(e.source)
            );
            return {
              ...go,
              nodeId: edge?.source || '',
              port: edge?.sourceHandle || '',
            };
          });
          const nextPrevGroup: GeoGroupDef = {
            ...prevFrame.group,
            nodes: toGraphNodes(prevInnerNodes),
            edges: toGraphEdges(prevInnerEdges),
            inputs: prevInputs,
            outputs: prevOutputs,
          };
          prevFrame.group = nextPrevGroup;
          frame.parentNodes = updatedParents.map((n) =>
            n.id === SUB_IN_ID || n.id === SUB_OUT_ID
              ? { ...n, data: { ...n.data, group: JSON.parse(JSON.stringify(nextPrevGroup)) } }
              : n
          );
          modifiedGroups.push(nextPrevGroup);
          childGroup = nextPrevGroup;
          childNodeId = prevFrame.groupNodeId;
        }
      }

      groupEditStackRef.current = nextStack;
      setGroupEditStack(nextStack);

      const rootFrame = nextStack[0];
      const styledRootEdges = styleEdges(rootFrame.parentEdges, rootFrame.parentNodes, rootFrame.parentExposed);
      const rootData: GeoGraphData = {
        ...textureProps(),
        ...(graphKindRef.current ? { kind: graphKindRef.current } : {}),
        ...(framesRef.current.length ? { frames: framesRef.current } : {}),
        nodes: toGraphNodes(rootFrame.parentNodes),
        edges: toGraphEdges(styledRootEdges),
        exposedInputs: rootFrame.parentExposed,
        pinnedParams: rootFrame.parentPinned,
      };
      return { rootData, updatedGroup, modifiedGroups, nextStack };
    },
    []
  );

  const commitGraph = useCallback(
    (
      nextNodes: GeoFlowNode[],
      nextEdges: Edge[],
      nextExp: GeoExposedInput[] = exposedRef.current,
      opts: { debounce?: boolean; forcePromote?: boolean } = {}
    ) => {
      const styled = styleEdges(nextEdges, nextNodes, nextExp);
      setNodes(nextNodes);
      setEdges(styled);

      if (groupEditStackRef.current.length > 0) {
        const spliced = spliceSubgraphToRoot(nextNodes, styled);
        if (!spliced) return;
        const { rootData, modifiedGroups } = spliced;
        const pushSub = () => {
          for (const g of modifiedGroups) saveGeoGroupToLibrary(g);
          if (P.mode !== 'nodes' || opts.forcePromote) {
            promoteActiveAssetToModularGraph(rootData);
          } else {
            setGeoGraph(rootData, { record: true, rebuild: true });
          }
        };
        window.clearTimeout(commitTimerRef.current);
        pendingCommitRef.current = null;
        if (opts.debounce && P.mode === 'nodes' && !opts.forcePromote) {
          pendingCommitRef.current = pushSub;
          commitTimerRef.current = window.setTimeout(() => {
            pendingCommitRef.current = null;
            pushSub();
          }, 60);
        } else {
          pushSub();
        }
        return;
      }

      setExposedInputs(nextExp);

      const aliveNodeIds = new Set(nextNodes.map((n) => n.id));
      const nextPins = pinnedRef.current.filter((p) => aliveNodeIds.has(p.nodeId));
      setPinnedParams(nextPins);

      const data: GeoGraphData = {
        ...textureProps(),
        ...(graphKindRef.current ? { kind: graphKindRef.current } : {}),
        ...(framesRef.current.length ? { frames: framesRef.current } : {}),
        nodes: toGraphNodes(nextNodes),
        edges: toGraphEdges(styled),
        exposedInputs: nextExp,
        pinnedParams: nextPins,
      };

      const push = () => {
        if (P.mode !== 'nodes' || opts.forcePromote) {
          promoteActiveAssetToModularGraph(data);
        } else {
          setGeoGraph(data, { record: true, rebuild: true });
        }
      };

      window.clearTimeout(commitTimerRef.current);
      pendingCommitRef.current = null;
      if (opts.debounce && P.mode === 'nodes' && !opts.forcePromote) {
        pendingCommitRef.current = push;
        commitTimerRef.current = window.setTimeout(() => {
          pendingCommitRef.current = null;
          push();
        }, 60);
      } else {
        push();
      }
    },
    [spliceSubgraphToRoot]
  );

  const applyActiveGroupPortChange = useCallback(
    (
      nextGroup: GeoGroupDef,
      edgeTransform?: (edges: Edge[], nodes: GeoFlowNode[]) => Edge[]
    ) => {
      if (groupEditStackRef.current.length === 0) return;
      const syncedNodes = nodesRef.current.map((n) =>
        n.id === SUB_IN_ID || n.id === SUB_OUT_ID
          ? { ...n, data: { ...n.data, group: JSON.parse(JSON.stringify(nextGroup)) } }
          : n
      );
      const inMap = new Map(nextGroup.inputs.map((p) => [p.id, p]));
      const outMap = new Map(nextGroup.outputs.map((p) => [p.id, p]));
      const nodeById = new Map(syncedNodes.map((n) => [n.id, n]));

      let nextEdges = edgesRef.current.filter((e) => {
        if (e.source === SUB_IN_ID) {
          const gi = e.sourceHandle ? inMap.get(e.sourceHandle) : undefined;
          if (!gi) return false;
          const tn = nodeById.get(e.target);
          const tDef = tn ? getGeoNodeDef(tn.data) : undefined;
          const tp = tDef?.inputs.find((p) => p.id === e.targetHandle);
          if (tp && !areSocketTypesCompatible(gi.type, tp.type)) return false;
        }
        if (e.target === SUB_OUT_ID) {
          const go = e.targetHandle ? outMap.get(e.targetHandle) : undefined;
          if (!go) return false;
          const sn = nodeById.get(e.source);
          const sDef = sn ? getGeoNodeDef(sn.data) : undefined;
          const sp = sDef?.outputs.find((p) => p.id === e.sourceHandle);
          if (sp && !areSocketTypesCompatible(sp.type, go.type)) return false;
        }
        return true;
      });
      if (edgeTransform) {
        nextEdges = edgeTransform(nextEdges, syncedNodes);
      }
      const styled = styleEdges(nextEdges, syncedNodes, []);
      setNodes(syncedNodes);
      setEdges(styled);
      const spliced = spliceSubgraphToRoot(syncedNodes, styled, { overrideGroup: nextGroup });
      if (!spliced) return;
      for (const g of spliced.modifiedGroups) saveGeoGroupToLibrary(g);
      setGeoGraph(spliced.rootData, { record: true, rebuild: true });
    },
    [spliceSubgraphToRoot]
  );

  const saveFrames = (next: GeoFrame[]) => {
    framesRef.current = next;
    setFrames(next);
    commitGraph(nodesRef.current, edgesRef.current);
  };
  const frameSelected = () => {
    const nodeIds = nodesRef.current.filter((n) => n.selected).map((n) => n.id);
    if (nodeIds.length === 0) {
      showInfo('Select one or more nodes to frame.', 2000);
      return;
    }
    saveFrames([...framesRef.current, { id: `frame_${Date.now().toString(36)}`, label: 'Frame', nodeIds }]);
  };

  // V shows the selected node in the viewport, M mutes it
  const nodeKeysRef = useRef<{ onPreviewNode(id: string): void; onToggleMute(id: string): void } | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if ((key !== 'v' && key !== 'm') || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat) return;
      const t = e.target as HTMLElement;
      if (t !== document.body && !(wrapRef.current?.contains(t) && !t.closest('input, textarea, select, button'))) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      const sel = nodesRef.current.filter((n) => n.selected);
      if (sel.length !== 1) return;
      e.preventDefault();
      if (key === 'v') {
        // Only where the node has a preview button
        if (wrapRef.current?.querySelector(`.react-flow__node[data-id="${CSS.escape(sel[0].id)}"] [aria-label="Preview node"]`)) {
          nodeKeysRef.current?.onPreviewNode(sel[0].id);
        }
      }
      else if (!['group_input', 'group_output', 'subgraph_in', 'subgraph_out'].includes(sel[0].data.nodeType)) {
        nodeKeysRef.current?.onToggleMute(sel[0].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Sync Shift+A shortcut to open Add Node menu at pointer (or center of graph pane)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.shiftKey && e.key.toLowerCase() === 'a') {
        const t = e.target as HTMLElement | null;
        if (
          t &&
          (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')
        ) {
          return;
        }
        const wrap = wrapRef.current;
        if (!wrap) return;
        const rect = wrap.getBoundingClientRect();
        if (rect.width < 10 || rect.height < 10) return;
        e.preventDefault();
        const ptr = pointerRef.current;
        const inside =
          ptr &&
          ptr.x >= rect.left &&
          ptr.x <= rect.right &&
          ptr.y >= rect.top &&
          ptr.y <= rect.bottom;
        const clientX = inside ? ptr.x : rect.left + rect.width / 2;
        const clientY = inside ? ptr.y : rect.top + rect.height / 2;
        setAddSearch('');
        setAddMenuCat(null);
        setAddMenu({
          x: Math.min(window.innerWidth - 276, Math.max(8, inside ? clientX : clientX - 120)),
          y: Math.min(window.innerHeight - 360, Math.max(8, inside ? clientY : clientY - 150)),
          flowPos: rf.screenToFlowPosition({ x: clientX, y: clientY }),
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rf]);

  // Leaving this asset: apply an edit still waiting on its debounce timer.
  useEffect(() => {
    const flush = (event: Event) => {
      const { detail } = event as CustomEvent;
      if (detail && !groupEditStackRef.current.length) detail.canvas = rf.getViewport();
      const pending = pendingCommitRef.current;
      if (!pending) return;
      window.clearTimeout(commitTimerRef.current);
      pendingCommitRef.current = null;
      pending();
    };
    const focus = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      if (groupEditStackRef.current.length || !rf.getNode(id)) return;
      setNodes(list => list.map(n => ({ ...n, selected: n.id === id })));
      void rf.fitView({ nodes: [{ id }], padding: 0.3, maxZoom: 1, duration: 180 });
    };
    window.addEventListener('jforge:focus-node', focus);
    window.addEventListener('jforge:flush-graph', flush);
    return () => {
      window.removeEventListener('jforge:focus-node', focus);
      window.removeEventListener('jforge:flush-graph', flush);
    };
  }, [rf]);

  // Events from outside the canvas: Tab, and the library's Nodes tab.
  const addNodeRef = useRef<(type: string) => void>(() => {});
  useEffect(() => {
    const openMenu = () => {
      const wrap = wrapRef.current;
      if (!wrap) return;
      const rect = wrap.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      const ptr = pointerRef.current;
      const inside =
        ptr && ptr.x >= rect.left && ptr.x <= rect.right && ptr.y >= rect.top && ptr.y <= rect.bottom;
      const x = inside ? ptr.x : rect.left + rect.width / 2;
      const y = inside ? ptr.y : rect.top + rect.height / 2;
      setAddSearch('');
      setAddMenuCat(null);
      setAddMenu({
        x: Math.min(window.innerWidth - 276, Math.max(8, inside ? x : x - 120)),
        y: Math.min(window.innerHeight - 360, Math.max(8, inside ? y : y - 150)),
        flowPos: rf.screenToFlowPosition({ x, y }),
      });
    };
    const addNode = (e: Event) => {
      const type = (e as CustomEvent<{ type?: string }>).detail?.type;
      if (type) addNodeRef.current(type);
    };
    window.addEventListener('jforge:open-add-menu', openMenu);
    window.addEventListener('jforge:add-geo-node', addNode);
    return () => {
      window.removeEventListener('jforge:open-add-menu', openMenu);
      window.removeEventListener('jforge:add-geo-node', addNode);
    };
  }, [rf]);

  // Opening another asset (library, breadcrumb, double-click) frames its graph.
  const assetId = ed.id;
  const fittedIdRef = useRef(assetId);
  useEffect(() => {
    if (fittedIdRef.current === assetId) return;
    const t = window.setTimeout(() => {
      fittedIdRef.current = assetId;
      void rf.fitView({ padding: 0.18 });
    }, 150);
    return () => window.clearTimeout(t);
  }, [assetId, rf]);

  // Clean up debounce timer on unmount
  useEffect(() => () => window.clearTimeout(commitTimerRef.current), []);

  const onNodesChange: OnNodesChange<GeoFlowNode> = useCallback(
    (changes) => {
      const protectedIds = new Set(
        nodesRef.current
          .filter(
            (n) =>
              n.data.nodeType === 'group_output' ||
              n.data.nodeType === 'subgraph_in' ||
              n.data.nodeType === 'subgraph_out'
          )
          .map((n) => n.id)
      );
      for (const id of protectedIds) {
        const nc = changes.getForNode(id);
        if (nc.some((c) => c.type === 'remove')) {
          const filtered = nc.filter((c) => c.type !== 'remove');
          changes.removeForNode(id);
          for (const c of filtered) changes.add(c);
        }
      }
      const hasRemove = changes.getByType('remove').length > 0;
      const dragEnded = changes.getByType('position').some((c) => c.dragging === false);
      const next = changes.applyTo(nodesRef.current);
      if (hasRemove) {
        const alive = new Set(next.map((n) => n.id));
        const nextEdges = edgesRef.current.filter((e) => alive.has(e.source) && alive.has(e.target));
        commitGraph(next, nextEdges);
      } else {
        setNodes(next);
        if (dragEnded && P.mode === 'nodes') {
          if (groupEditStackRef.current.length > 0) {
            const spliced = spliceSubgraphToRoot(next, edgesRef.current);
            if (spliced) {
              for (const g of spliced.modifiedGroups) saveGeoGroupToLibrary(g);
              setGeoGraph(spliced.rootData, { record: false, rebuild: false, silent: true });
            }
          } else {
            setGeoGraph(
              {
                ...textureProps(),
                ...(graphKindRef.current ? { kind: graphKindRef.current } : {}),
                ...(framesRef.current.length ? { frames: framesRef.current } : {}),
                nodes: toGraphNodes(next),
                edges: toGraphEdges(edgesRef.current),
                exposedInputs: exposedRef.current,
                pinnedParams: pinnedRef.current,
              },
              { record: false, rebuild: false, silent: true }
            );
          }
        }
      }
      const selChange = changes.getByType('select').find((c) => c.selected);
      if (selChange && 'id' in selChange) {
        setSelectedGeoNodeId(selChange.id);
      }
    },
    [commitGraph, setSelectedGeoNodeId, spliceSubgraphToRoot]
  );

  const onEdgesChange: OnEdgesChange<Edge> = useCallback(
    (changes) => {
      const hasRemove = changes.getByType('remove').length > 0;
      const next = changes.applyTo(edgesRef.current);
      if (hasRemove) {
        commitGraph(nodesRef.current, next);
      } else {
        setEdges(next);
      }
    },
    [commitGraph]
  );

  const onBeforeDelete: OnBeforeDelete<GeoFlowNode, Edge> = useCallback(async ({ edges: delEdges }) => {
    const selectedEdges = delEdges.filter((e) => e.selected);
    if (selectedEdges.length === 0) return false;
    return {
      nodes: [],
      edges: selectedEdges,
    };
  }, []);

  const getPortType = useCallback(
    (nodeId: string, handleId: string | null | undefined, dir: 'source' | 'target'): GeoSocketType | null => {
      const byId = new Map(nodesRef.current.map((n) => [n.id, n]));
      const node = byId.get(nodeId);
      if (!node) return null;
      return getEdgePortType(node, handleId, dir, byId, edgesRef.current, exposedRef.current);
    },
    []
  );

  const isValidConnection = useCallback(
    (conn: Edge | Connection) => {
      if (!conn.source || !conn.target) return false;
      if (wouldCreateCycle(edgesRef.current, conn.source, conn.target)) return false;
      if (conn.source === SUB_IN_ID && conn.sourceHandle === SUBGRAPH_NEW_PORT_HANDLE) {
        return (
          conn.target !== SUB_OUT_ID &&
          conn.target !== SUB_IN_ID &&
          Boolean(getPortType(conn.target, conn.targetHandle, 'target'))
        );
      }
      if (conn.target === SUB_OUT_ID && conn.targetHandle === SUBGRAPH_NEW_PORT_HANDLE) {
        return (
          conn.source !== SUB_IN_ID &&
          conn.source !== SUB_OUT_ID &&
          Boolean(getPortType(conn.source, conn.sourceHandle, 'source'))
        );
      }
      if (conn.sourceHandle === SUBGRAPH_NEW_PORT_HANDLE || conn.targetHandle === SUBGRAPH_NEW_PORT_HANDLE) {
        return false;
      }
      const st = getPortType(conn.source, conn.sourceHandle, 'source');
      const dt = getPortType(conn.target, conn.targetHandle, 'target');
      if (!st || !dt) return false;
      return areSocketTypesCompatible(st, dt);
    },
    [getPortType]
  );

  const onConnect = useCallback(
    (conn: Connection) => {
      if (!conn.source || !conn.target) return;
      const stack = groupEditStackRef.current;
      // Drag-to-expose new Group Input
      if (stack.length > 0 && conn.source === SUB_IN_ID && conn.sourceHandle === SUBGRAPH_NEW_PORT_HANDLE) {
        const top = stack[stack.length - 1];
        const tNode = nodesRef.current.find((n) => n.id === conn.target);
        const tDef = tNode ? getGeoNodeDef(tNode.data) : undefined;
        const tPort = tDef?.inputs.find((p) => p.id === conn.targetHandle);
        if (!tPort) return;
        const { group: nextGrp, portId } = addGeoGroupPort(top.group, 'input', {
          label: tPort.label,
          type: tPort.type,
          nodeId: conn.target,
          port: conn.targetHandle || '',
          default: tPort.default,
          min: tPort.min,
          max: tPort.max,
          step: tPort.step,
        });
        applyActiveGroupPortChange(nextGrp, (curEdges) => {
          const filtered = tPort.multi
            ? curEdges
            : curEdges.filter((e) => !(e.target === conn.target && e.targetHandle === conn.targetHandle));
          return addEdge(
            {
              id: `__sin_${portId}_${Date.now().toString(36)}`,
              source: SUB_IN_ID,
              sourceHandle: portId,
              target: conn.target!,
              targetHandle: conn.targetHandle ?? null,
            },
            filtered
          );
        });
        return;
      }
      // Drag-to-expose new Group Output
      if (stack.length > 0 && conn.target === SUB_OUT_ID && conn.targetHandle === SUBGRAPH_NEW_PORT_HANDLE) {
        const top = stack[stack.length - 1];
        const sNode = nodesRef.current.find((n) => n.id === conn.source);
        const sDef = sNode ? getGeoNodeDef(sNode.data) : undefined;
        const sPort = sDef?.outputs.find((p) => p.id === conn.sourceHandle);
        if (!sPort) return;
        const { group: nextGrp, portId } = addGeoGroupPort(top.group, 'output', {
          label: sPort.label,
          type: sPort.type,
          nodeId: conn.source,
          port: conn.sourceHandle || '',
        });
        applyActiveGroupPortChange(nextGrp, (curEdges) =>
          addEdge(
            {
              id: `__sout_${portId}_${Date.now().toString(36)}`,
              source: conn.source!,
              sourceHandle: conn.sourceHandle ?? null,
              target: SUB_OUT_ID,
              targetHandle: portId,
            },
            curEdges
          )
        );
        return;
      }
      const tNode = nodesRef.current.find((n) => n.id === conn.target);
      const tDef = tNode ? getGeoNodeDef(tNode.data) : undefined;
      const tPort = tDef?.inputs.find((p) => p.id === conn.targetHandle);
      const filtered = tPort?.multi
        ? edgesRef.current
        : edgesRef.current.filter(
            (e) => !(e.target === conn.target && e.targetHandle === conn.targetHandle)
          );
      const nextEdges = addEdge(
        {
          ...conn,
          id: `ge_${conn.source}_${conn.sourceHandle || 'o'}_${conn.target}_${conn.targetHandle || 'i'}_${Date.now().toString(36)}`,
        },
        filtered
      );
      commitGraph(nodesRef.current, nextEdges);
    },
    [applyActiveGroupPortChange, commitGraph]
  );

  const onConnectStart: OnConnectStart = useCallback(
    (_evt, params) => {
      if (!params.nodeId || !params.handleType) return;
      const sock = getPortType(params.nodeId, params.handleId, params.handleType);
      if (!sock) return;
      pendingConnRef.current = {
        nodeId: params.nodeId,
        handleId: params.handleId ?? null,
        handleType: params.handleType,
        socketType: sock,
      };
    },
    [getPortType]
  );

  const onConnectEnd: OnConnectEnd = useCallback(
    (event, state: FinalConnectionState) => {
      const pending = pendingConnRef.current;
      pendingConnRef.current = null;
      if (!pending || state.isValid) return;
      const e = event as MouseEvent;
      if (typeof e.clientX !== 'number' || typeof e.clientY !== 'number') return;
      setAddSearch('');
      setAddMenuCat(null);
      setAddMenu({
        x: Math.min(window.innerWidth - 260, Math.max(8, e.clientX)),
        y: Math.min(window.innerHeight - 340, Math.max(8, e.clientY)),
        flowPos: rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }),
        pendingConn: pending,
      });
    },
    [rf]
  );

  const handleAddNode = useCallback(
    (nodeType: string, group?: GeoGroupDef) => {
      const menu = addMenu;
      const wrap = wrapRef.current;
      const flowPos = menu
        ? menu.flowPos
        : wrap
          ? rf.screenToFlowPosition({
              x: wrap.getBoundingClientRect().left + wrap.getBoundingClientRect().width / 2,
              y: wrap.getBoundingClientRect().top + wrap.getBoundingClientRect().height / 2,
            })
          : { x: 100, y: 100 };
      // Without a pointer position, keep repeated adds from hiding one another
      const at = { ...flowPos };
      while (!menu && nodesRef.current.some((n) => Math.abs(n.position.x - at.x) < 12 && Math.abs(n.position.y - at.y) < 12)) {
        at.x += 28;
        at.y += 28;
      }
      const created = createGeoNode(nodeType, at, group ? { group, label: group.name } : {});
      const fn: GeoFlowNode = {
        id: created.id,
        type: 'geoNode',
        position: created.position,
        data: { ...created.data },
        selected: true,
      };
      const nextNodes = [...nodesRef.current.map((n) => ({ ...n, selected: false })), fn];
      let nextEdges = edgesRef.current;

      const pending = menu?.pendingConn;
      if (pending) {
        const def = getGeoNodeDef(fn.data);
        if (def) {
          if (pending.handleType === 'source') {
            const match = def.inputs.find((p) => areSocketTypesCompatible(pending.socketType, p.type));
            if (match) {
              nextEdges = addEdge(
                {
                  id: `ge_${Date.now().toString(36)}`,
                  source: pending.nodeId,
                  sourceHandle: pending.handleId,
                  target: fn.id,
                  targetHandle: match.id,
                },
                nextEdges
              );
            }
          } else {
            const match = def.outputs.find((p) => areSocketTypesCompatible(p.type, pending.socketType));
            if (match) {
              nextEdges = addEdge(
                {
                  id: `ge_${Date.now().toString(36)}`,
                  source: fn.id,
                  sourceHandle: match.id,
                  target: pending.nodeId,
                  targetHandle: pending.handleId,
                },
                nextEdges
              );
            }
          }
        }
      }
      setAddMenu(null);
      setSelectedGeoNodeId(fn.id);
      commitGraph(nextNodes, nextEdges);
    },
    [addMenu, commitGraph, rf, setSelectedGeoNodeId]
  );

  addNodeRef.current = handleAddNode;

  const handleEnterGroup = useCallback(
    (nodeId: string) => {
      const target = nodesRef.current.find((n) => n.id === nodeId);
      if (!target || target.data.nodeType !== 'geo_group' || !target.data.group) return;
      const clonedGrp: GeoGroupDef = JSON.parse(JSON.stringify(target.data.group));
      const frame: GroupEditFrame = {
        groupNodeId: nodeId,
        group: clonedGrp,
        parentNodes: nodesRef.current,
        parentEdges: edgesRef.current,
        parentExposed: exposedRef.current,
        parentPinned: pinnedRef.current,
      };
      const nextStack = [...groupEditStackRef.current, frame];
      groupEditStackRef.current = nextStack;
      setGroupEditStack(nextStack);
      setGroupPrompt(null);
      setCtxMenu(null);
      setAddMenu(null);
      setSelectedGeoNodeId(null);
      const sub = buildSubgraphCanvas(clonedGrp);
      setNodes(sub.nodes);
      setEdges(sub.edges);
      window.requestAnimationFrame(() => {
        try {
          void rf.fitView({ padding: 0.22, duration: 180 });
        } catch {
          /* ignore */
        }
      });
    },
    [rf, setSelectedGeoNodeId]
  );

  const handleExitToLevel = useCallback(
    (level: number) => {
      const stack = groupEditStackRef.current;
      if (stack.length === 0) return;
      const safeLevel = Math.max(0, Math.min(stack.length - 1, level));
      const targetFrame = stack[safeLevel];
      const nextStack = stack.slice(0, safeLevel);
      groupEditStackRef.current = nextStack;
      setGroupEditStack(nextStack);
      setGroupPrompt(null);
      setCtxMenu(null);
      setAddMenu(null);
      setSelectedGeoNodeId(null);
      setNodes(targetFrame.parentNodes);
      setEdges(styleEdges(targetFrame.parentEdges, targetFrame.parentNodes, targetFrame.parentExposed));
      if (safeLevel === 0) {
        setPortEditorOpen(false);
        setExposedInputs(targetFrame.parentExposed);
        setPinnedParams(targetFrame.parentPinned);
      }
      window.requestAnimationFrame(() => {
        try {
          void rf.fitView({ padding: 0.2, duration: 180 });
        } catch {
          /* ignore */
        }
      });
    },
    [rf, setSelectedGeoNodeId]
  );

  const handleRenameActiveGroup = useCallback(
    (nextName: string) => {
      if (groupEditStackRef.current.length === 0) return;
      const spliced = spliceSubgraphToRoot(nodesRef.current, edgesRef.current, { overrideName: nextName });
      if (!spliced) return;
      for (const g of spliced.modifiedGroups) saveGeoGroupToLibrary(g);
      setGeoGraph(spliced.rootData, { record: false, rebuild: false, silent: true });
    },
    [spliceSubgraphToRoot]
  );

  const handlePromotePortToParent = useCallback(
    (dir: 'input' | 'output', portId: string) => {
      const stack = groupEditStackRef.current;
      if (stack.length < 2) return;
      const topIdx = stack.length - 1;
      const top = stack[topIdx];
      const parentFrame = stack[topIdx - 1];
      const portObj =
        dir === 'input'
          ? top.group.inputs.find((p) => p.id === portId)
          : top.group.outputs.find((p) => p.id === portId);
      if (!portObj) return;

      const { group: nextParentGroup, portId: parentPortId } = addGeoGroupPort(parentFrame.group, dir, {
        label: portObj.label,
        type: portObj.type,
        nodeId: top.groupNodeId,
        port: portObj.id,
        ...(dir === 'input'
          ? {
              default: (portObj as GeoGroupInputPort).default,
              min: (portObj as GeoGroupInputPort).min,
              max: (portObj as GeoGroupInputPort).max,
              step: (portObj as GeoGroupInputPort).step,
            }
          : {}),
      });

      const nextStack = stack.map((f) => ({ ...f }));
      nextStack[topIdx - 1] = { ...nextStack[topIdx - 1], group: nextParentGroup };
      const clonedParentGrp = JSON.parse(JSON.stringify(nextParentGroup));
      const updatedTopParentNodes = nextStack[topIdx].parentNodes.map((n) =>
        n.id === SUB_IN_ID || n.id === SUB_OUT_ID
          ? { ...n, data: { ...n.data, group: JSON.parse(JSON.stringify(clonedParentGrp)) } }
          : n
      );
      const bridgeEdge: Edge =
        dir === 'input'
          ? {
              id: `__sin_${parentPortId}_${Date.now().toString(36)}`,
              source: SUB_IN_ID,
              sourceHandle: parentPortId,
              target: top.groupNodeId,
              targetHandle: portObj.id,
            }
          : {
              id: `__sout_${parentPortId}_${Date.now().toString(36)}`,
              source: top.groupNodeId,
              sourceHandle: portObj.id,
              target: SUB_OUT_ID,
              targetHandle: parentPortId,
            };
      nextStack[topIdx] = {
        ...nextStack[topIdx],
        parentNodes: updatedTopParentNodes,
        parentEdges: [...nextStack[topIdx].parentEdges, bridgeEdge],
      };
      groupEditStackRef.current = nextStack;
      setGroupEditStack(nextStack);

      const spliced = spliceSubgraphToRoot(nodesRef.current, edgesRef.current);
      if (!spliced) return;
      for (const g of spliced.modifiedGroups) saveGeoGroupToLibrary(g);
      setGeoGraph(spliced.rootData, { record: true, rebuild: true });
      showInfo(`Exposed "${portObj.label}" on ${nextParentGroup.name}`, 2200);
    },
    [spliceSubgraphToRoot]
  );

  const nodeActions = useMemo(
    () => ({
      onParamChange(nodeId: string, key: string, value: any) {
        const nextNodes = nodesRef.current.map((n) => {
          if (n.id !== nodeId) return n;
          // A preset also brings its kit and sizes
          const params =
            key === 'preset'
              ? nodePresetParams(toGraphNodes([n])[0], value, toGraphEdges(edgesRef.current))
              : { ...(n.data.params || {}), [key]: value };
          return { ...n, data: { ...n.data, params } };
        });
        commitGraph(nextNodes, edgesRef.current, exposedRef.current, { debounce: true });
      },
      onPreviewNode(nodeId: string) {
        if (groupEditStackRef.current.length > 0) return;
        const cur = getGeoPreviewNodeId();
        if (P.mode !== 'nodes') {
          promoteActiveAssetToModularGraph({
            nodes: toGraphNodes(nodesRef.current),
            edges: toGraphEdges(edgesRef.current),
            exposedInputs: exposedRef.current,
            pinnedParams: pinnedRef.current,
          });
        }
        setGeoPreviewNodeId(cur === nodeId ? null : nodeId);
      },
      onToggleMute(nodeId: string) {
        const nextNodes = nodesRef.current.map((n) =>
          n.id === nodeId ? { ...n, data: { ...n.data, muted: !n.data.muted } } : n
        );
        commitGraph(nextNodes, edgesRef.current);
      },
      onEnterGroup(nodeId: string) {
        handleEnterGroup(nodeId);
      },
      onTogglePortEditor() {
        setPortEditorOpen((v) => !v);
      },
    }),
    [commitGraph, handleEnterGroup]
  );

  // Listen for "+ Add" clicks from StudioSidebar Node Groups section
  useEffect(() => {
    const onInsertGroup = (e: Event) => {
      const grpId = (e as CustomEvent<{ groupId?: string }>).detail?.groupId;
      if (!grpId) return;
      if (groupEditStackRef.current.some((f) => f.group.id === grpId)) {
        showInfo('Cannot nest a group inside itself.', 2200);
        return;
      }
      const grp = loadGeoGroupLibrary(lib.projectId || 'default').find((g) => g.id === grpId);
      if (!grp) return;
      const wrap = wrapRef.current;
      const rect = wrap?.getBoundingClientRect();
      const flowPos =
        rect && rect.width > 10 && rect.height > 10
          ? rf.screenToFlowPosition({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })
          : { x: 140, y: 120 };
      const created = createGeoNode('geo_group', flowPos, { group: grp, label: grp.name });
      const fn: GeoFlowNode = {
        id: created.id,
        type: 'geoNode',
        position: created.position,
        data: { ...created.data },
        selected: true,
      };
      setSelectedGeoNodeId(fn.id);
      commitGraph([...nodesRef.current.map((n) => ({ ...n, selected: false })), fn], edgesRef.current);
    };
    window.addEventListener('jforge:insert-geo-group', onInsertGroup);
    const onEnterGroupEvt = (e: Event) => {
      const nodeId = (e as CustomEvent<{ nodeId?: string }>).detail?.nodeId;
      if (nodeId) handleEnterGroup(nodeId);
    };
    window.addEventListener('jforge:enter-geo-group', onEnterGroupEvt);
    return () => {
      window.removeEventListener('jforge:insert-geo-group', onInsertGroup);
      window.removeEventListener('jforge:enter-geo-group', onEnterGroupEvt);
    };
  }, [commitGraph, handleEnterGroup, rf, setSelectedGeoNodeId]);

  const handleAutoLayout = useCallback(() => {
    const laidOut = autoLayoutGeoGraph(
      toGraphNodes(nodesRef.current),
      toGraphEdges(edgesRef.current)
    );
    const posMap = new Map(laidOut.map((n) => [n.id, n.position]));
    const nextNodes: GeoFlowNode[] = nodesRef.current.map((n) => ({
      ...n,
      position: posMap.get(n.id) || n.position,
    }));
    commitGraph(nextNodes, edgesRef.current);
    window.requestAnimationFrame(() => void rf.fitView({ padding: 0.18, duration: 200 }));
  }, [commitGraph, rf]);

  const handleGroupSelected = useCallback(() => {
    const selectedIds = nodesRef.current
      .filter(
        (n) =>
          n.selected &&
          n.data.nodeType !== 'group_output' &&
          n.data.nodeType !== 'group_input' &&
          !n.data.nodeType.startsWith('export_') &&
          n.data.nodeType !== 'subgraph_in' &&
          n.data.nodeType !== 'subgraph_out'
      )
      .map((n) => n.id);
    if (selectedIds.length === 0) {
      showInfo('Select one or more nodes to group.', 2000);
      return;
    }
    const existing = loadGeoGroupLibrary(lib.projectId || 'default');
    setGroupPrompt({ name: `Group ${existing.length + 1}`, selectedIds });
  }, []);

  const handleConfirmGroup = useCallback(() => {
    if (!groupPrompt) return;
    const cleanName = groupPrompt.name.trim() || 'Node Group';
    const res = buildGeoGroupFromSelection(
      cleanName,
      toGraphNodes(nodesRef.current),
      toGraphEdges(edgesRef.current),
      new Set(groupPrompt.selectedIds),
      lib.projectId || 'default'
    );
    setGroupPrompt(null);
    if (!res) return;
    if (res.groupNode.data.group) {
      saveGeoGroupToLibrary(res.groupNode.data.group);
      setGroupLib(loadGeoGroupLibrary(lib.projectId || 'default'));
    }
    const nextNodes = fromGraphNodes(res.nextNodes).map((n) => ({
      ...n,
      selected: n.id === res.groupNode.id,
    }));
    const nextEdges = res.nextEdges.map((e) => ({ ...e }));
    setSelectedGeoNodeId(res.groupNode.id);
    if (groupEditStackRef.current.length === 0) {
      framesRef.current = remapFrames(framesRef.current, new Set(groupPrompt.selectedIds), [res.groupNode.id]);
      setFrames(framesRef.current);
    }
    commitGraph(nextNodes, nextEdges);
  }, [commitGraph, groupPrompt, setSelectedGeoNodeId]);

  const handleUngroupNode = useCallback(
    (nodeId: string) => {
      const res = ungroupGeoNode(
        nodeId,
        toGraphNodes(nodesRef.current),
        toGraphEdges(edgesRef.current)
      );
      setCtxMenu(null);
      if (!res) return;
      if (selectedGeoNodeId === nodeId) setSelectedGeoNodeId(null);
      if (groupEditStackRef.current.length === 0) {
        const before = new Set(nodesRef.current.map((n) => n.id));
        const restored = res.nextNodes.map((n) => n.id).filter((id) => !before.has(id));
        framesRef.current = remapFrames(framesRef.current, new Set([nodeId]), restored);
        setFrames(framesRef.current);
      }
      commitGraph(fromGraphNodes(res.nextNodes), res.nextEdges.map((e) => ({ ...e })));
    },
    [commitGraph, selectedGeoNodeId, setSelectedGeoNodeId]
  );

  const duplicateNodeIds = useCallback(
    (ids: string[]) => {
      const idSet = new Set(ids);
      const origs = nodesRef.current.filter(
        (n) => idSet.has(n.id) && !isSingletonBoundaryType(n.data.nodeType)
      );
      if (origs.length === 0) return;
      const idMap = new Map<string, string>();
      const created: GeoFlowNode[] = origs.map((orig) => {
        const dup = createGeoNode(
          orig.data.nodeType,
          { x: orig.position.x + 40, y: orig.position.y + 40 },
          {
            label: orig.data.label,
            params: deepClone(orig.data.params || {}),
            group: orig.data.group ? deepClone(orig.data.group) : undefined,
          }
        );
        idMap.set(orig.id, dup.id);
        return {
          id: dup.id,
          type: 'geoNode',
          position: dup.position,
          data: {
            ...dup.data,
            ...(orig.data.muted ? { muted: true } : {}),
          },
          selected: true,
        };
      });
      const ts = Date.now().toString(36);
      const clonedEdges: Edge[] = edgesRef.current
        .filter((e) => idMap.has(e.source) && idMap.has(e.target))
        .map((e, idx) => ({
          id: `ge_dup_${ts}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
          source: idMap.get(e.source)!,
          sourceHandle: e.sourceHandle ?? null,
          target: idMap.get(e.target)!,
          targetHandle: e.targetHandle ?? null,
        }));
      setSelectedGeoNodeId(created[0].id);
      commitGraph(
        [...nodesRef.current.map((n) => ({ ...n, selected: false })), ...created],
        [...edgesRef.current, ...clonedEdges]
      );
      setCtxMenu(null);
    },
    [commitGraph, setSelectedGeoNodeId]
  );

  const handleDuplicateNode = useCallback(
    (nodeId: string) => duplicateNodeIds([nodeId]),
    [duplicateNodeIds]
  );

  const handleDeleteNodes = useCallback(
    (ids: string[]) => {
      const idSet = new Set(ids);
      const removeIds = new Set(
        nodesRef.current
          .filter((n) => idSet.has(n.id) && !isBoundaryNodeType(n.data.nodeType))
          .map((n) => n.id)
      );
      if (removeIds.size === 0) return;
      const nextNodes = nodesRef.current.filter((n) => !removeIds.has(n.id));
      const nextEdges = edgesRef.current.filter(
        (e) => !removeIds.has(e.source) && !removeIds.has(e.target)
      );
      if (selectedGeoNodeId && removeIds.has(selectedGeoNodeId)) setSelectedGeoNodeId(null);
      const curPreview = getGeoPreviewNodeId();
      if (curPreview && removeIds.has(curPreview)) setGeoPreviewNodeId(null);
      commitGraph(nextNodes, nextEdges);
      setCtxMenu(null);
    },
    [commitGraph, selectedGeoNodeId, setSelectedGeoNodeId]
  );

  const handleDeleteNode = useCallback(
    (nodeId: string) => handleDeleteNodes([nodeId]),
    [handleDeleteNodes]
  );

  const handleToggleMuteNodes = useCallback(
    (ids: string[]) => {
      const idSet = new Set(ids);
      const mutable = nodesRef.current.filter(
        (n) => idSet.has(n.id) && !isSingletonBoundaryType(n.data.nodeType)
      );
      if (mutable.length === 0) return;
      const muteAll = mutable.some((n) => !n.data.muted);
      const mutableSet = new Set(mutable.map((n) => n.id));
      const nextNodes = nodesRef.current.map((n) => {
        if (!mutableSet.has(n.id)) return n;
        if (muteAll) return { ...n, data: { ...n.data, muted: true } };
        const { muted: _m, ...rest } = n.data;
        void _m;
        return { ...n, data: rest };
      });
      commitGraph(nextNodes, edgesRef.current);
      setCtxMenu(null);
    },
    [commitGraph]
  );

  const handleDissolveReroute = useCallback(
    (nodeId: string) => {
      const target = nodesRef.current.find((n) => n.id === nodeId);
      if (!target || target.data.nodeType !== 'reroute') return;
      const inEdge = edgesRef.current.find((e) => e.target === nodeId);
      const outEdges = edgesRef.current.filter((e) => e.source === nodeId);
      const nextNodes = nodesRef.current.filter((n) => n.id !== nodeId);
      let nextEdges = edgesRef.current.filter((e) => e.source !== nodeId && e.target !== nodeId);
      if (inEdge) {
        const ts = Date.now().toString(36);
        for (let i = 0; i < outEdges.length; i++) {
          const oe = outEdges[i];
          const exists = nextEdges.some(
            (e) =>
              e.source === inEdge.source &&
              (e.sourceHandle ?? null) === (inEdge.sourceHandle ?? null) &&
              e.target === oe.target &&
              (e.targetHandle ?? null) === (oe.targetHandle ?? null)
          );
          if (!exists && inEdge.source !== oe.target) {
            nextEdges = [
              ...nextEdges,
              {
                id: `ge_dis_${ts}_${i}_${Math.random().toString(36).slice(2, 6)}`,
                source: inEdge.source,
                sourceHandle: inEdge.sourceHandle ?? null,
                target: oe.target,
                targetHandle: oe.targetHandle ?? null,
              },
            ];
          }
        }
      }
      if (selectedGeoNodeId === nodeId) setSelectedGeoNodeId(null);
      commitGraph(nextNodes, nextEdges);
      setCtxMenu(null);
    },
    [commitGraph, selectedGeoNodeId, setSelectedGeoNodeId]
  );

  const handleBakeTexNode = useCallback(
    (nodeId: string) => {
      const orig = nodesRef.current.find((n) => n.id === nodeId);
      if (!orig || !isMixedTexNodeType(orig.data.nodeType)) return;
      const res = evaluateGeoGraph(
        {
          nodes: toGraphNodes(nodesRef.current),
          edges: toGraphEdges(edgesRef.current),
          exposedInputs: exposedRef.current,
        },
        {
          seed: P.seed,
          previewNodeId: nodeId,
          previewImageSize: 512,
        }
      );
      const dataUrl = res.previewImage;
      if (!dataUrl) {
        showInfo('Could not bake texture node.', 1800);
        setCtxMenu(null);
        return;
      }
      const def = getGeoNodeDef(orig.data);
      const baked = createGeoNode(
        'tex_image',
        { x: orig.position.x + 40, y: orig.position.y + 160 },
        {
          label: `${orig.data.label || def?.label || 'Texture'} (Baked)`,
          params: { src: dataUrl, fit: 'cover', channel: 'rgb', repeat: 1 },
        }
      );
      const fn: GeoFlowNode = {
        id: baked.id,
        type: 'geoNode',
        position: baked.position,
        data: { ...baked.data },
        selected: true,
      };
      setSelectedGeoNodeId(fn.id);
      commitGraph([...nodesRef.current.map((n) => ({ ...n, selected: false })), fn], edgesRef.current);
      setCtxMenu(null);
      showInfo('Baked 512×512 Image node', 1600);
    },
    [commitGraph, setSelectedGeoNodeId]
  );

  const applySplice = useCallback(
    (node: GeoFlowNode, candidate: SpliceCandidate, nextNodes: GeoFlowNode[], curEdges: Edge[]) => {
      const e = candidate.edge;
      const ts = Date.now().toString(36);
      const splicedEdges: Edge[] = [
        ...curEdges.filter((x) => x.id !== e.id),
        {
          id: `ge_sp_${ts}_a`,
          source: e.source,
          sourceHandle: e.sourceHandle ?? null,
          target: node.id,
          targetHandle: candidate.inPort.id,
        },
        {
          id: `ge_sp_${ts}_b`,
          source: node.id,
          sourceHandle: candidate.outPort.id,
          target: e.target,
          targetHandle: e.targetHandle ?? null,
        },
      ];
      const def = getGeoNodeDef(node.data);
      commitGraph(nextNodes, splicedEdges);
      showInfo(`Spliced ${node.data.label || def?.label || node.data.nodeType} into wire`, 1400);
    },
    [commitGraph]
  );

  // Ctrl/Cmd+C (Copy), Ctrl/Cmd+V (Paste), Ctrl/Cmd+D (Duplicate)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k !== 'c' && k !== 'v' && k !== 'd') return;
      const t = e.target as HTMLElement | null;
      if (
        t &&
        (t.tagName === 'INPUT' ||
          t.tagName === 'TEXTAREA' ||
          t.tagName === 'SELECT' ||
          t.isContentEditable)
      ) {
        return;
      }
      if (document.querySelector('[aria-modal="true"]')) return;
      if (k === 'c') {
        if (window.getSelection()?.toString()) return;
        let sel = nodesRef.current.filter(
          (n) => n.selected && !isSingletonBoundaryType(n.data.nodeType)
        );
        if (sel.length === 0 && selectedGeoNodeId) {
          sel = nodesRef.current.filter(
            (n) => n.id === selectedGeoNodeId && !isSingletonBoundaryType(n.data.nodeType)
          );
        }
        if (sel.length === 0) return;
        e.preventDefault();
        const selIds = new Set(sel.map((n) => n.id));
        const copiedNodes = toGraphNodes(sel);
        const copiedEdges = toGraphEdges(
          edgesRef.current.filter((edg) => selIds.has(edg.source) && selIds.has(edg.target))
        );
        nodeClipboard = { nodes: copiedNodes, edges: copiedEdges };
        pasteCount = 0;
        showInfo(`Copied ${copiedNodes.length} node${copiedNodes.length === 1 ? '' : 's'}`, 1400);
      } else if (k === 'v') {
        if (!nodeClipboard || nodeClipboard.nodes.length === 0) return;
        const ancestorIds = new Set(groupEditStackRef.current.map((f) => f.group.id));
        const valid = nodeClipboard.nodes.filter((n) => {
          if (n.data.nodeType === 'geo_group' && n.data.group && ancestorIds.has(n.data.group.id)) {
            return false;
          }
          if (n.data.nodeType === 'jforge_asset') {
            const aid = String(n.data.params?.assetId || '');
            if (aid && assetReaches(aid, ed.id)) return false;
          }
          return true;
        });
        if (valid.length === 0) {
          showInfo('Copied nodes cannot be pasted here.', 1800);
          return;
        }
        e.preventDefault();
        const minX = Math.min(...valid.map((n) => n.position.x));
        const minY = Math.min(...valid.map((n) => n.position.y));
        const maxX = Math.max(...valid.map((n) => n.position.x));
        const maxY = Math.max(...valid.map((n) => n.position.y));
        const cx = (minX + maxX) * 0.5;
        const cy = (minY + maxY) * 0.5;
        const rect = wrapRef.current?.getBoundingClientRect();
        const ptr = pointerRef.current;
        const ptrInside =
          rect &&
          ptr &&
          ptr.x >= rect.left &&
          ptr.x <= rect.right &&
          ptr.y >= rect.top &&
          ptr.y <= rect.bottom;
        let dx = (pasteCount + 1) * 40;
        let dy = (pasteCount + 1) * 40;
        if (ptrInside && ptr) {
          const flowPtr = rf.screenToFlowPosition({ x: ptr.x, y: ptr.y });
          dx = flowPtr.x - cx + pasteCount * 16;
          dy = flowPtr.y - cy + pasteCount * 16;
        }
        pasteCount++;
        const idMap = new Map<string, string>();
        const pastedNodes: GeoFlowNode[] = valid.map((orig) => {
          const created = createGeoNode(
            orig.data.nodeType,
            { x: orig.position.x + dx, y: orig.position.y + dy },
            {
              label: orig.data.label,
              params: deepClone(orig.data.params || {}),
              group: orig.data.group ? deepClone(orig.data.group) : undefined,
            }
          );
          idMap.set(orig.id, created.id);
          return {
            id: created.id,
            type: 'geoNode',
            position: created.position,
            data: {
              ...created.data,
              ...(orig.data.muted ? { muted: true } : {}),
            },
            selected: true,
          };
        });
        const ts = Date.now().toString(36);
        const pastedEdges: Edge[] = nodeClipboard.edges
          .filter((edg) => idMap.has(edg.source) && idMap.has(edg.target))
          .map((edg, idx) => ({
            id: `ge_pst_${ts}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
            source: idMap.get(edg.source)!,
            sourceHandle: edg.sourceHandle ?? null,
            target: idMap.get(edg.target)!,
            targetHandle: edg.targetHandle ?? null,
          }));
        setSelectedGeoNodeId(pastedNodes[0].id);
        commitGraph(
          [...nodesRef.current.map((n) => ({ ...n, selected: false })), ...pastedNodes],
          [...edgesRef.current, ...pastedEdges]
        );
        showInfo(`Pasted ${pastedNodes.length} node${pastedNodes.length === 1 ? '' : 's'}`, 1400);
      } else if (k === 'd') {
        let ids = nodesRef.current
          .filter((n) => n.selected && !isSingletonBoundaryType(n.data.nodeType))
          .map((n) => n.id);
        if (ids.length === 0 && selectedGeoNodeId) {
          const single = nodesRef.current.find(
            (n) => n.id === selectedGeoNodeId && !isSingletonBoundaryType(n.data.nodeType)
          );
          if (single) ids = [single.id];
        }
        if (ids.length === 0) return;
        e.preventDefault();
        duplicateNodeIds(ids);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [commitGraph, duplicateNodeIds, rf, selectedGeoNodeId, setSelectedGeoNodeId]);

  // Hydrate eval stats, errors, thumbnails, preview state onto nodes without disturbing positions
  void version;
  const evalRes = P.mode === 'nodes' ? getLastGeoEval() : null;
  const activePreviewId = P.mode === 'nodes' ? getGeoPreviewNodeId() : null;

  const displayNodes = useMemo(() => {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const incomingByNode = new Map<string, Set<string>>();
    for (const e of edges) {
      if (!e.targetHandle) continue;
      let s = incomingByNode.get(e.target);
      if (!s) {
        s = new Set();
        incomingByNode.set(e.target, s);
      }
      s.add(e.targetHandle);
    }
    return nodes.map((n) => ({
      ...n,
      data: {
        ...n.data,
        stats: evalRes?.nodeStats?.[n.id],
        error: evalRes?.errors?.[n.id],
        thumbUrl: evalRes?.nodeThumbs?.[n.id],
        isPreviewed: activePreviewId === n.id,
        connectedInputs: [...(incomingByNode.get(n.id) || [])],
        exposedInputs,
        ...(n.data.nodeType === 'reroute'
          ? { rerouteSocketType: resolveRerouteSocketType(n.id, byId, edges, exposedInputs) }
          : {}),
      },
    }));
  }, [nodes, edges, evalRes, activePreviewId, exposedInputs]);

  const displayEdges = useMemo(() => {
    if (!spliceEdgeId) return edges;
    return edges.map((e) =>
      e.id === spliceEdgeId ? { ...e, className: 'geo-edge-splice-target' } : e
    );
  }, [edges, spliceEdgeId]);

  const filteredAddNodes = useMemo(() => {
    const q = addSearch.trim().toLowerCase();
    const pending = addMenu?.pendingConn;
    return GEO_NODE_LIST.filter((d) => {
      if (d.type === 'group_output' || (!allNodes && !workspaceNode(workspace, d))) return false;
      if (pending) {
        const compatible =
          pending.handleType === 'source'
            ? d.inputs.some((p) => areSocketTypesCompatible(pending.socketType, p.type))
            : d.outputs.some((p) => areSocketTypesCompatible(p.type, pending.socketType));
        if (!compatible) return false;
      }
      if (!q) return true;
      const sub = getGeoNodeSubcategory(d) || '';
      return `${d.label} ${d.category} ${sub} ${d.type} ${d.description || ''}`.toLowerCase().includes(q);
    });
  }, [addSearch, addMenu, workspace, allNodes]);

  const filteredGroups = useMemo(() => {
    const q = addSearch.trim().toLowerCase();
    const pending = addMenu?.pendingConn;
    const ancestorIds = new Set(groupEditStack.map((f) => f.group.id));
    return groupLib.filter((g) => {
      if (ancestorIds.has(g.id)) return false;
      if (pending) {
        const compatible =
          pending.handleType === 'source'
            ? g.inputs.some((p) => areSocketTypesCompatible(pending.socketType, p.type))
            : g.outputs.some((p) => areSocketTypesCompatible(p.type, pending.socketType));
        if (!compatible) return false;
      }
      if (!q) return true;
      return g.name.toLowerCase().includes(q);
    });
  }, [groupLib, groupEditStack, addSearch, addMenu]);

  const addNodesByCategory = useMemo(() => {
    const map = new Map<GeoNodeCategory, typeof filteredAddNodes>();
    for (const def of filteredAddNodes) {
      let arr = map.get(def.category);
      if (!arr) {
        arr = [];
        map.set(def.category, arr);
      }
      arr.push(def);
    }
    return map;
  }, [filteredAddNodes]);

  return (
    <div
      className="studio-node-dock"
      ref={wrapRef}
      onPointerMove={(e) => {
        pointerRef.current = { x: e.clientX, y: e.clientY };
      }}
    >
      <div className="studio-node-bar">
        <button
          type="button"
          className="btn sm accent"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const wrapRect = wrapRef.current?.getBoundingClientRect();
            setAddSearch('');
            setAddMenuCat(null);
            setAddMenu({
              x: Math.min(window.innerWidth - 270, Math.max(8, rect.left)),
              y: Math.max(8, rect.bottom + 6),
              flowPos: wrapRect
                ? rf.screenToFlowPosition({
                    x: wrapRect.left + wrapRect.width / 2,
                    y: wrapRect.top + wrapRect.height / 2,
                  })
                : { x: 100, y: 100 },
            });
          }}
        >
          + Add Node
        </button>

        <select
          className="tex-node-select"
          style={{ width: 150 }}
          aria-label="Load modular graph template"
          value=""
          onChange={(e) => {
            const v = e.target.value;
            if (!v) return;
            if (groupEditStackRef.current.length > 0) {
              groupEditStackRef.current = [];
              setGroupEditStack([]);
            }
            if (P.mode !== 'nodes') {
              const fn = GEO_TEMPLATES[v];
              if (fn) promoteActiveAssetToModularGraph(fn(), v);
            } else if (P.geoGraph?.linkedTextureId) {
              useForgeStore.getState().openNewTextureInStudio(v);
            } else {
              applyGeoTemplate(v);
            }
          }}
        >
          <option value="">{P.geoGraph?.linkedTextureId ? 'New from template…' : 'Templates…'}</option>
          {WORKSPACE_TEMPLATES[workspace].map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>

        <button type="button" className="btn sm ghost" onClick={handleAutoLayout} title="Auto-arrange nodes">
          Layout
        </button>
        {groupPrompt ? (
          <div className="studio-group-prompt">
            <input
              type="text"
              autoFocus
              aria-label="Node group name"
              value={groupPrompt.name}
              onChange={(e) => setGroupPrompt((prev) => (prev ? { ...prev, name: e.target.value } : null))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleConfirmGroup();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setGroupPrompt(null);
                }
              }}
            />
            <button type="button" className="btn sm accent" onClick={handleConfirmGroup}>
              Create
            </button>
            <button type="button" className="btn sm ghost" onClick={() => setGroupPrompt(null)}>
              Cancel
            </button>
          </div>
        ) : (
          <>
          {groupEditStack.length === 0 && (
            <button type="button" className="btn sm ghost" onClick={frameSelected} title="Draw a labelled box around the selected nodes">
              Frame
            </button>
          )}
          <button type="button" className="btn sm ghost" onClick={handleGroupSelected} title="Group selected nodes">
            Group
          </button>
          </>
        )}
        <button
          type="button"
          className="btn sm ghost"
          onClick={() => void rf.fitView({ padding: 0.18, duration: 200 })}
          title="Fit graph view"
        >
          Fit
        </button>

        {activePreviewId && groupEditStack.length === 0 && (
          <button
            type="button"
            className="btn sm"
            style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
            onClick={() => setGeoPreviewNodeId(null)}
          >
            Clear Preview ×
          </button>
        )}

        <div className="grow" />

        {isPreviewMode ? (
          <div className="studio-node-chip">
            <span>Modular preview · edit any node to customize</span>
            <button
              type="button"
              className="btn sm"
              onClick={() =>
                promoteActiveAssetToModularGraph({
                  nodes: toGraphNodes(nodesRef.current),
                  edges: toGraphEdges(edgesRef.current),
                  exposedInputs: exposedRef.current,
                  pinnedParams: pinnedRef.current,
                })
              }
            >
              Customize
            </button>
          </div>
        ) : (
          <span
            className="studio-node-stats mono"
            title={
              evalRes
                ? `Incremental eval cache: ${evalRes.cacheHits} hits, ${evalRes.cacheMisses} computed`
                : undefined
            }
          >
            {nodes.length} nodes · {evalRes ? `${evalRes.totalMs.toFixed(1)} ms` : 'ready'}
            {evalRes && evalRes.cacheHits > 0
              ? ` · ${evalRes.cacheHits}/${evalRes.cacheHits + evalRes.cacheMisses} cached`
              : ''}
          </span>
        )}
      </div>

      {groupEditStack.length > 0 && (() => {
        const activeFrame = groupEditStack[groupEditStack.length - 1];
        const activeGrp = activeFrame.group;
        const parentName =
          groupEditStack.length >= 2 ? groupEditStack[groupEditStack.length - 2].group.name : '';
        const renderDefaultControl = (p: GeoGroupInputPort) => {
          if (p.type === 'float' || p.type === 'int') {
            const isInt = p.type === 'int';
            const val = p.default ?? defaultValueForSocketType(p.type);
            return (
              <input
                type="number"
                className="studio-port-def"
                aria-label={`${p.label} default`}
                step={p.step ?? (isInt ? 1 : 0.1)}
                value={Number.isFinite(Number(val)) ? val : 0}
                onChange={(e) => {
                  const raw = e.target.value === '' ? 0 : Number(e.target.value);
                  const next = isInt ? Math.round(raw) : raw;
                  applyActiveGroupPortChange(updateGeoGroupPort(activeGrp, 'input', p.id, { default: next }));
                }}
              />
            );
          }
          if (p.type === 'bool') {
            return (
              <input
                type="checkbox"
                className="studio-port-def-bool"
                aria-label={`${p.label} default`}
                checked={Boolean(p.default)}
                onChange={(e) =>
                  applyActiveGroupPortChange(
                    updateGeoGroupPort(activeGrp, 'input', p.id, { default: e.target.checked })
                  )
                }
              />
            );
          }
          if (p.type === 'color') {
            const val = typeof p.default === 'string' && p.default.startsWith('#') ? p.default : '#88aa66';
            return (
              <input
                type="color"
                className="studio-port-def-color"
                aria-label={`${p.label} default color`}
                value={val}
                onChange={(e) =>
                  applyActiveGroupPortChange(
                    updateGeoGroupPort(activeGrp, 'input', p.id, { default: e.target.value })
                  )
                }
              />
            );
          }
          return null;
        };
        const renderPortList = (dir: 'input' | 'output') => {
          const list = dir === 'input' ? activeGrp.inputs : activeGrp.outputs;
          return (
            <div className="studio-port-col">
              <div className="studio-port-col-hdr">
                <span>{dir === 'input' ? `Inputs (${list.length})` : `Outputs (${list.length})`}</span>
                <button
                  type="button"
                  className="btn sm ghost"
                  onClick={() => {
                    const { group: nextGrp } = addGeoGroupPort(activeGrp, dir, {
                      type: 'float',
                    });
                    applyActiveGroupPortChange(nextGrp);
                  }}
                >
                  {dir === 'input' ? '+ Input' : '+ Output'}
                </button>
              </div>
              {list.length === 0 ? (
                <div className="studio-port-empty">
                  No {dir === 'input' ? 'inputs' : 'outputs'} exposed yet.
                </div>
              ) : (
                list.map((p, idx) => (
                  <div key={p.id} className="studio-port-row">
                    <span
                      className="studio-port-dot"
                      style={{ background: SOCKET_COLORS[p.type] || '#A1A1AA' }}
                    />
                    <input
                      type="text"
                      className="studio-port-name"
                      aria-label="Port name"
                      value={p.label}
                      onChange={(e) =>
                        applyActiveGroupPortChange(
                          updateGeoGroupPort(activeGrp, dir, p.id, { label: e.target.value })
                        )
                      }
                    />
                    <select
                      className="studio-port-type"
                      aria-label="Port type"
                      value={p.type}
                      onChange={(e) =>
                        applyActiveGroupPortChange(
                          updateGeoGroupPort(activeGrp, dir, p.id, {
                            type: e.target.value as GeoSocketType,
                          })
                        )
                      }
                    >
                      {GEO_SOCKET_TYPES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    {dir === 'input' && renderDefaultControl(p as GeoGroupInputPort)}
                    <button
                      type="button"
                      className="studio-port-icon"
                      disabled={idx === 0}
                      title="Move port up"
                      aria-label="Move port up"
                      onClick={() =>
                        applyActiveGroupPortChange(reorderGeoGroupPort(activeGrp, dir, p.id, -1))
                      }
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="studio-port-icon"
                      disabled={idx === list.length - 1}
                      title="Move port down"
                      aria-label="Move port down"
                      onClick={() =>
                        applyActiveGroupPortChange(reorderGeoGroupPort(activeGrp, dir, p.id, 1))
                      }
                    >
                      ↓
                    </button>
                    {groupEditStack.length >= 2 && (
                      <button
                        type="button"
                        className="studio-port-icon promote"
                        title={`Expose on ${parentName}`}
                        aria-label={`Expose ${p.label} on ${parentName}`}
                        onClick={() => handlePromotePortToParent(dir, p.id)}
                      >
                        ↑ Parent
                      </button>
                    )}
                    <button
                      type="button"
                      className="studio-port-icon danger"
                      title="Delete port"
                      aria-label="Delete port"
                      onClick={() =>
                        applyActiveGroupPortChange(removeGeoGroupPort(activeGrp, dir, p.id))
                      }
                    >
                      ×
                    </button>
                  </div>
                ))
              )}
            </div>
          );
        };
        return (
          <>
            <div className="studio-node-crumbs" role="navigation" aria-label="Subgraph breadcrumb">
              <button type="button" className="studio-crumb-btn" onClick={() => handleExitToLevel(0)}>
                Root
              </button>
              {groupEditStack.map((frame, i) => {
                const isLast = i === groupEditStack.length - 1;
                return (
                  <React.Fragment key={`${frame.groupNodeId}_${i}`}>
                    <span className="studio-crumb-sep">›</span>
                    {isLast ? (
                      <input
                        type="text"
                        className="studio-crumb-name"
                        aria-label="Edit active group name"
                        value={frame.group.name}
                        onChange={(e) => handleRenameActiveGroup(e.target.value)}
                      />
                    ) : (
                      <button
                        type="button"
                        className="studio-crumb-btn"
                        onClick={() => handleExitToLevel(i + 1)}
                      >
                        {frame.group.name}
                      </button>
                    )}
                  </React.Fragment>
                );
              })}
              <div className="grow" />
              <button
                type="button"
                className={`btn sm ghost studio-crumb-ports-btn${portEditorOpen ? ' on' : ''}`}
                aria-expanded={portEditorOpen}
                onClick={() => setPortEditorOpen((v) => !v)}
              >
                Ports ({activeGrp.inputs.length}→{activeGrp.outputs.length})
              </button>
              <button
                type="button"
                className="btn sm"
                onClick={() => handleExitToLevel(groupEditStack.length - 1)}
              >
                ← Done
              </button>
            </div>
            {portEditorOpen && (
              <div className="studio-port-drawer" aria-label="Subgraph port editor">
                {renderPortList('input')}
                {renderPortList('output')}
              </div>
            )}
          </>
        );
      })()}

      <div
        className="studio-node-canvas"
        onDragOver={(e) => {
          if (
            e.dataTransfer.types.includes('application/x-jforge-group') ||
            e.dataTransfer.types.includes('application/x-jforge-asset') ||
            e.dataTransfer.types.includes('application/x-jforge-node')
          ) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
          }
        }}
        onDrop={(e) => {
          const grpId = e.dataTransfer.getData('application/x-jforge-group');
          const assetId = e.dataTransfer.getData('application/x-jforge-asset');
          const nodeType = e.dataTransfer.getData('application/x-jforge-node');
          if (!grpId && !assetId && !nodeType) return;
          e.preventDefault();
          const flowPos = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
          let fn: GeoFlowNode | null = null;
          if (grpId) {
            if (groupEditStackRef.current.some((f) => f.group.id === grpId)) {
              showInfo('Cannot nest a group inside itself.', 2200);
              return;
            }
            const grp = loadGeoGroupLibrary(lib.projectId || 'default').find((g) => g.id === grpId);
            if (!grp) return;
            const created = createGeoNode('geo_group', flowPos, { group: grp, label: grp.name });
            fn = {
              id: created.id,
              type: 'geoNode',
              position: created.position,
              data: { ...created.data },
              selected: true,
            };
          } else {
            if (assetId && assetReaches(assetId, ed.id)) {
              showInfo('An asset cannot contain itself.', 2200);
              return;
            }
            const created = assetId
              ? createGeoNode('jforge_asset', flowPos, {
                  params: { assetId },
                  label: lib.assets.get(assetId)?.name,
                })
              : createGeoNode(nodeType, flowPos);
            fn = {
              id: created.id,
              type: 'geoNode',
              position: created.position,
              data: { ...created.data },
              selected: true,
            };
          }
          if (fn) {
            setSelectedGeoNodeId(fn.id);
            const nextNodes = [...nodesRef.current.map((n) => ({ ...n, selected: false })), fn];
            const cand = findSpliceCandidate(fn, flowPos, nodesRef.current, edgesRef.current, exposedRef.current);
            if (cand) {
              applySplice(fn, cand, nextNodes, edgesRef.current);
            } else {
              commitGraph(nextNodes, edgesRef.current);
            }
          }
        }}
      >
        <GeoNodeActionsContext.Provider value={(nodeKeysRef.current = nodeActions)}>
          <ReactFlow
            nodes={displayNodes}
            edges={displayEdges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onBeforeDelete={onBeforeDelete}
            onConnect={onConnect}
            onConnectStart={onConnectStart}
            onConnectEnd={onConnectEnd}
            isValidConnection={isValidConnection}
            onNodeClick={(_evt, node) => setSelectedGeoNodeId(node.id)}
            onNodeDoubleClick={(evt, node) => {
              if ((evt.target as HTMLElement).closest('button, input, select, textarea, label')) return;
              if (node.data.nodeType === 'geo_group') handleEnterGroup(node.id);
              else if (node.data.nodeType === 'jforge_asset') {
                const id = String(node.data.params?.assetId || '');
                if (id) void useForgeStore.getState().openChildAsset(id);
              } else if (node.data.nodeType === 'jforge_texture') {
                const id = String(node.data.params?.textureId || '');
                if (groupEditStackRef.current.length > 0) setSelectedGeoNodeId(null);
                if (id) useForgeStore.getState().openChildTexture(id);
              }
            }}
            onEdgeDoubleClick={(evt, edge) => {
              evt.preventDefault();
              evt.stopPropagation();
              const p = rf.screenToFlowPosition({ x: evt.clientX, y: evt.clientY });
              const rr = createGeoNode('reroute', { x: p.x - 11, y: p.y - 11 });
              const fn: GeoFlowNode = {
                id: rr.id,
                type: 'geoNode',
                position: rr.position,
                data: { ...rr.data },
                selected: true,
              };
              const ts = Date.now().toString(36);
              const nextNodes = [...nodesRef.current.map((n) => ({ ...n, selected: false })), fn];
              const nextEdges: Edge[] = [
                ...edgesRef.current.filter((e) => e.id !== edge.id),
                {
                  id: `ge_rr_${ts}_a`,
                  source: edge.source,
                  sourceHandle: edge.sourceHandle ?? null,
                  target: fn.id,
                  targetHandle: 'in',
                },
                {
                  id: `ge_rr_${ts}_b`,
                  source: fn.id,
                  sourceHandle: 'out',
                  target: edge.target,
                  targetHandle: edge.targetHandle ?? null,
                },
              ];
              setSelectedGeoNodeId(fn.id);
              commitGraph(nextNodes, nextEdges);
            }}
            onNodeDrag={(_evt, draggedNode) => {
              const selCount = nodesRef.current.filter((n) => n.selected).length;
              const hasEdges = edgesRef.current.some(
                (e) => e.source === draggedNode.id || e.target === draggedNode.id
              );
              if (selCount > 1 || hasEdges) {
                setSpliceEdgeId((prev) => (prev ? null : prev));
                return;
              }
              const w = draggedNode.measured?.width ?? (draggedNode.data.nodeType === 'reroute' ? 22 : 200);
              const h = draggedNode.measured?.height ?? (draggedNode.data.nodeType === 'reroute' ? 22 : 90);
              const center = { x: draggedNode.position.x + w * 0.5, y: draggedNode.position.y + h * 0.5 };
              const cand = findSpliceCandidate(
                draggedNode as GeoFlowNode,
                center,
                nodesRef.current,
                edgesRef.current,
                exposedRef.current
              );
              setSpliceEdgeId(cand ? cand.edge.id : null);
            }}
            onNodeDragStop={(_evt, draggedNode) => {
              setSpliceEdgeId(null);
              const selCount = nodesRef.current.filter((n) => n.selected).length;
              const hasEdges = edgesRef.current.some(
                (e) => e.source === draggedNode.id || e.target === draggedNode.id
              );
              if (selCount > 1 || hasEdges) return;
              const w = draggedNode.measured?.width ?? (draggedNode.data.nodeType === 'reroute' ? 22 : 200);
              const h = draggedNode.measured?.height ?? (draggedNode.data.nodeType === 'reroute' ? 22 : 90);
              const center = { x: draggedNode.position.x + w * 0.5, y: draggedNode.position.y + h * 0.5 };
              const cand = findSpliceCandidate(
                draggedNode as GeoFlowNode,
                center,
                nodesRef.current,
                edgesRef.current,
                exposedRef.current
              );
              if (cand) {
                const updatedNodes = nodesRef.current.map((n) =>
                  n.id === draggedNode.id ? { ...n, position: draggedNode.position } : n
                );
                applySplice(draggedNode as GeoFlowNode, cand, updatedNodes, edgesRef.current);
              }
            }}
            onPaneClick={() => setSelectedGeoNodeId(null)}
            onPaneContextMenu={(evt) => {
              evt.preventDefault();
              setCtxMenu(null);
              setAddSearch('');
              setAddMenuCat(null);
              setAddMenu({
                x: Math.min(window.innerWidth - 276, Math.max(8, evt.clientX)),
                y: Math.min(window.innerHeight - 360, Math.max(8, evt.clientY)),
                flowPos: rf.screenToFlowPosition({ x: evt.clientX, y: evt.clientY }),
              });
            }}
            onNodeContextMenu={(evt, node) => {
              evt.preventDefault();
              setAddMenu(null);
              const selectedIds = nodesRef.current.filter((n) => n.selected).map((n) => n.id);
              const keepMulti = selectedIds.length > 1 && selectedIds.includes(node.id);
              if (!keepMulti) setSelectedGeoNodeId(node.id);
              setCtxMenu({
                x: Math.min(window.innerWidth - 180, evt.clientX),
                y: Math.min(window.innerHeight - 180, evt.clientY),
                nodeId: node.id,
                nodeIds: keepMulti ? selectedIds : [node.id],
              });
            }}
            onSelectionContextMenu={(evt, selNodes) => {
              evt.preventDefault();
              setAddMenu(null);
              const ids = selNodes.map((n) => n.id);
              if (ids.length === 0) return;
              setCtxMenu({
                x: Math.min(window.innerWidth - 180, evt.clientX),
                y: Math.min(window.innerHeight - 180, evt.clientY),
                nodeId: ids[0],
                nodeIds: ids,
              });
            }}
            fitView={!canvasView}
            defaultViewport={canvasView}
            zoomOnDoubleClick={false}
            minZoom={0.18}
            maxZoom={2.2}
            proOptions={{ hideAttribution: true }}
            multiSelectionKeyCode={['Shift', 'Meta', 'Control']}
            deleteKeyCode={['Backspace', 'Delete']}
          >
            <Background variant={BackgroundVariant.Dots} gap={18} size={1.2} color="#2c3138" />
            {groupEditStack.length === 0 && (
              <GraphFrames
                frames={frames}
                nodes={nodes}
                onRename={(id, label) => saveFrames(framesRef.current.map((f) => (f.id === id ? { ...f, label } : f)))}
                onRemove={(id) => saveFrames(framesRef.current.filter((f) => f.id !== id))}
              />
            )}
            <Controls showInteractive={false} />
            <MiniMap
              style={{ width: 144, height: 96 }}
              pannable
              zoomable
              nodeColor={(n) => {
                const def = getGeoNodeDef((n as GeoFlowNode).data);
                return def ? GEO_CATEGORY_COLORS[def.category] || '#5FD38D' : '#5FD38D';
              }}
              maskColor="rgba(14,15,17,0.68)"
            />
          </ReactFlow>
        </GeoNodeActionsContext.Provider>
      </div>

      {addMenu && (() => {
        const isSearching = addSearch.trim() !== '';
        const totalOptions = filteredAddNodes.length + filteredGroups.length;
        const safeIdx = totalOptions > 0 ? Math.min(addFocusIdx, totalOptions - 1) : 0;
        const flipLeft = typeof window !== 'undefined' && addMenu.x + 430 > window.innerWidth;
        const visibleCats = GEO_CATEGORIES.filter((cat) => (addNodesByCategory.get(cat)?.length ?? 0) > 0);
        const menuCats: (GeoNodeCategory | 'Groups')[] = [
          ...visibleCats,
          ...(filteredGroups.length > 0 ? (['Groups'] as const) : []),
        ];
        const clampFixedMenu = (desiredX: number, desiredY: number) => (el: HTMLDivElement | null) => {
          if (!el) return;
          const pad = 8;
          const rect = el.getBoundingClientRect();
          const x = Math.max(pad, Math.min(window.innerWidth - rect.width - pad, desiredX));
          const y = Math.max(pad, Math.min(window.innerHeight - rect.height - pad, desiredY));
          el.style.left = `${Math.round(x)}px`;
          el.style.top = `${Math.round(y)}px`;
        };
        return (
          <div
            ref={clampFixedMenu(addMenu.x, addMenu.y)}
            className="geo-add-menu"
            role="menu"
            aria-label="Add node"
            style={{
              left: Math.max(8, Math.min(window.innerWidth - 236, addMenu.x)),
              top: Math.max(8, Math.min(window.innerHeight - 440, addMenu.y)),
            }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <NodeScope />
            {addMenu.pendingConn && (
              <div className="geo-add-pending">
                <span
                  className="dot"
                  style={{ background: SOCKET_COLORS[addMenu.pendingConn.socketType] || '#a1a1aa' }}
                />
                <span>Connect {addMenu.pendingConn.socketType}</span>
                <small>{addMenu.pendingConn.handleType === 'source' ? 'Input' : 'Output'} filter</small>
              </div>
            )}
            <input
              type="text"
              className="tex-ctx-search"
              autoFocus
              placeholder="Search nodes…"
              aria-label="Search nodes"
              value={addSearch}
              onChange={(e) => {
                setAddSearch(e.target.value);
                if (e.target.value.trim() !== '') setAddMenuCat(null);
              }}
              onKeyDown={(e) => {
                if (isSearching) {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    if (totalOptions > 0) setAddFocusIdx((i) => (i + 1) % totalOptions);
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    if (totalOptions > 0) setAddFocusIdx((i) => (i - 1 + totalOptions) % totalOptions);
                  } else if (e.key === 'Enter' && totalOptions > 0) {
                    e.preventDefault();
                    if (safeIdx < filteredAddNodes.length) {
                      handleAddNode(filteredAddNodes[safeIdx].type);
                    } else {
                      const grp = filteredGroups[safeIdx - filteredAddNodes.length];
                      if (grp) handleAddNode('geo_group', grp);
                    }
                  }
                } else if (menuCats.length > 0) {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    const cur = addMenuCat ? menuCats.indexOf(addMenuCat) : -1;
                    setAddMenuCat(menuCats[(cur + 1) % menuCats.length]);
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    const cur = addMenuCat ? menuCats.indexOf(addMenuCat) : 0;
                    setAddMenuCat(menuCats[(cur - 1 + menuCats.length) % menuCats.length]);
                  }
                }
              }}
            />
            {!isSearching ? (
              <div className="tex-ctx-list">
                {menuCats.length === 0 ? (
                  <div className="geo-add-empty">No compatible nodes</div>
                ) : (
                  menuCats.map((cat) => {
                    const isOpen = addMenuCat === cat;
                    const isGroupsCat = cat === 'Groups';
                    const catNodes = isGroupsCat ? [] : addNodesByCategory.get(cat) || [];
                    const dotColor = isGroupsCat ? '#f472b6' : GEO_CATEGORY_COLORS[cat] || '#5FD38D';
                    const count = isGroupsCat ? filteredGroups.length : catNodes.length;

                    // Group nodes by subcategory when this category has 2+ non-empty subcategories
                    let subEntries: { name: string; nodes: typeof catNodes }[] = [];
                    if (!isGroupsCat && catNodes.length > 0) {
                      const subMap = new Map<string, typeof catNodes>();
                      let mappedCount = 0;
                      for (const def of catNodes) {
                        const sub = getGeoNodeSubcategory(def);
                        if (sub) mappedCount++;
                        const bucket = sub || 'Other';
                        let arr = subMap.get(bucket);
                        if (!arr) {
                          arr = [];
                          subMap.set(bucket, arr);
                        }
                        arr.push(def);
                      }
                      if (mappedCount > 0 && subMap.size >= 2) {
                        const order = GEO_SUBCATEGORY_ORDER[cat] || [];
                        const orderedNames = [
                          ...order.filter((s) => subMap.has(s)),
                          ...[...subMap.keys()].filter((s) => !order.includes(s)),
                        ];
                        subEntries = orderedNames.map((name) => ({ name, nodes: subMap.get(name)! }));
                      }
                    }
                    const hasNested = subEntries.length >= 2;
                    const flipSub2 =
                      flipLeft || (typeof window !== 'undefined' && addMenu.x + 630 > window.innerWidth);
                    const clampSubmenuEl = (el: HTMLDivElement | null) => {
                      if (!el) return;
                      el.style.top = '-4px';
                      const rect = el.getBoundingClientRect();
                      const pad = 8;
                      let topOffset = -4;
                      const overflowBottom = rect.bottom - (window.innerHeight - pad);
                      if (overflowBottom > 0) topOffset -= overflowBottom;
                      if (rect.top + (topOffset + 4) < pad) {
                        topOffset += pad - (rect.top + (topOffset + 4));
                      }
                      el.style.top = `${Math.round(topOffset)}px`;
                    };

                    return (
                      <div
                        key={cat}
                        className={`tex-ctx-cat${isOpen ? ' open' : ''}${flipLeft ? ' flip-left' : ''}`}
                        onMouseEnter={() => setAddMenuCat(cat)}
                      >
                        <button
                          type="button"
                          className="tex-ctx-cat-btn"
                          onClick={() => setAddMenuCat(isOpen ? null : cat)}
                        >
                          <span className="geo-add-dot" style={{ background: dotColor }} />
                          <span className="tex-ctx-cat-lbl">{isGroupsCat ? 'Node Groups' : cat}</span>
                          <span className="geo-add-cat-count">{count}</span>
                          <span className="tex-ctx-arrow">›</span>
                        </button>
                        {isOpen && (
                          <div
                            ref={clampSubmenuEl}
                            className={`tex-ctx-submenu${hasNested ? ' has-nested' : ''}${flipLeft ? ' flip-left' : ''}`}
                          >
                            {isGroupsCat
                              ? filteredGroups.map((grp) => (
                                  <button
                                    key={grp.id}
                                    type="button"
                                    className="tex-ctx-item"
                                    onClick={() => handleAddNode('geo_group', grp)}
                                  >
                                    <span className="geo-add-dot" style={{ background: '#f472b6' }} />
                                    <span className="tex-ctx-item-lbl">{grp.name}</span>
                                  </button>
                                ))
                              : hasNested
                                ? subEntries.map((sub) => {
                                    const subOpen = addMenuSubCat === sub.name;
                                    return (
                                      <div
                                        key={sub.name}
                                        className={`tex-ctx-cat${subOpen ? ' open' : ''}${flipSub2 ? ' flip-left' : ''}`}
                                        onMouseEnter={() => setAddMenuSubCat(sub.name)}
                                      >
                                        <button
                                          type="button"
                                          className="tex-ctx-cat-btn"
                                          onClick={() => setAddMenuSubCat(subOpen ? null : sub.name)}
                                        >
                                          <span className="geo-add-dot" style={{ background: dotColor }} />
                                          <span className="tex-ctx-cat-lbl">{sub.name}</span>
                                          <span className="geo-add-cat-count">{sub.nodes.length}</span>
                                          <span className="tex-ctx-arrow">›</span>
                                        </button>
                                        {subOpen && (
                                          <div
                                            ref={clampSubmenuEl}
                                            className={`tex-ctx-submenu geo-add-sub2${flipSub2 ? ' flip-left' : ''}`}
                                          >
                                            {sub.nodes.map((def) => (
                                              <button
                                                key={def.type}
                                                type="button"
                                                className="tex-ctx-item"
                                                onClick={() => handleAddNode(def.type)}
                                              >
                                                <span className="geo-add-dot" style={{ background: dotColor }} />
                                                <span className="tex-ctx-item-lbl">{def.label}</span>
                                              </button>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })
                                : catNodes.map((def) => (
                                    <button
                                      key={def.type}
                                      type="button"
                                      className="tex-ctx-item"
                                      onClick={() => handleAddNode(def.type)}
                                    >
                                      <span className="geo-add-dot" style={{ background: dotColor }} />
                                      <span className="tex-ctx-item-lbl">{def.label}</span>
                                    </button>
                                  ))}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              <div className="tex-ctx-list tex-ctx-search-list">
                {filteredAddNodes.map((def, idx) => (
                  <button
                    key={def.type}
                    type="button"
                    className={`tex-ctx-item${idx === safeIdx ? ' on' : ''}`}
                    onMouseEnter={() => setAddFocusIdx(idx)}
                    onClick={() => handleAddNode(def.type)}
                  >
                    <span
                      className="geo-add-dot"
                      style={{ background: GEO_CATEGORY_COLORS[def.category] || '#5FD38D' }}
                    />
                    <span className="tex-ctx-item-lbl">{def.label}</span>
                    <span className="geo-add-search-cat">{def.category}</span>
                  </button>
                ))}
                {filteredGroups.map((grp, gIdx) => {
                  const idx = filteredAddNodes.length + gIdx;
                  return (
                    <button
                      key={grp.id}
                      type="button"
                      className={`tex-ctx-item${idx === safeIdx ? ' on' : ''}`}
                      onMouseEnter={() => setAddFocusIdx(idx)}
                      onClick={() => handleAddNode('geo_group', grp)}
                    >
                      <span className="geo-add-dot" style={{ background: '#f472b6' }} />
                      <span className="tex-ctx-item-lbl">{grp.name}</span>
                      <span className="geo-add-search-cat">Group</span>
                    </button>
                  );
                })}
                {totalOptions === 0 && (
                  <div className="geo-add-empty">No matching nodes</div>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {ctxMenu && (() => {
        const clampCtxMenu = (el: HTMLDivElement | null) => {
          if (!el) return;
          const pad = 8;
          const rect = el.getBoundingClientRect();
          el.style.left = `${Math.round(Math.max(pad, Math.min(window.innerWidth - rect.width - pad, ctxMenu.x)))}px`;
          el.style.top = `${Math.round(Math.max(pad, Math.min(window.innerHeight - rect.height - pad, ctxMenu.y)))}px`;
        };
        if (ctxMenu.nodeIds.length > 1) {
          const idSet = new Set(ctxMenu.nodeIds);
          const selNodes = nodesRef.current.filter((n) => idSet.has(n.id));
          const groupableCount = selNodes.filter(
            (n) => !isSingletonBoundaryType(n.data.nodeType) && !n.data.nodeType.startsWith('export_')
          ).length;
          const mutableCount = selNodes.filter((n) => !isSingletonBoundaryType(n.data.nodeType)).length;
          const duplicatableCount = mutableCount;
          const deletableCount = selNodes.filter((n) => !isBoundaryNodeType(n.data.nodeType)).length;
          return (
            <div
              ref={clampCtxMenu}
              className="menu geo-ctx-menu"
              style={{ position: 'fixed', left: ctxMenu.x, top: ctxMenu.y }}
            >
              <div className="geo-ctx-hdr">{ctxMenu.nodeIds.length} nodes selected</div>
              <button
                type="button"
                disabled={groupableCount === 0}
                onClick={() => {
                  setCtxMenu(null);
                  handleGroupSelected();
                }}
              >
                Group Selection
              </button>
              {groupEditStack.length === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCtxMenu(null);
                    frameSelected();
                  }}
                >
                  Frame Selection
                </button>
              )}
              <button
                type="button"
                disabled={mutableCount === 0}
                onClick={() => handleToggleMuteNodes(ctxMenu.nodeIds)}
              >
                Mute / Unmute All
              </button>
              <button
                type="button"
                disabled={duplicatableCount === 0}
                onClick={() => duplicateNodeIds(ctxMenu.nodeIds)}
              >
                Duplicate ({duplicatableCount})
              </button>
              <button
                type="button"
                className="danger"
                disabled={deletableCount === 0}
                onClick={() => handleDeleteNodes(ctxMenu.nodeIds)}
              >
                Delete ({deletableCount})
              </button>
            </div>
          );
        }
        const ctxNode = nodesRef.current.find((n) => n.id === ctxMenu.nodeId);
        const isGroupNode = ctxNode?.data.nodeType === 'geo_group';
        const isReroute = ctxNode?.data.nodeType === 'reroute';
        const isProtectedNode = !ctxNode || isBoundaryNodeType(ctxNode.data.nodeType);
        return (
          <div
            ref={clampCtxMenu}
            className="menu geo-ctx-menu"
            style={{ position: 'fixed', left: ctxMenu.x, top: ctxMenu.y }}
          >
            {isGroupNode && (
              <>
                <button type="button" onClick={() => handleEnterGroup(ctxMenu.nodeId)}>
                  Edit Group Inside
                </button>
                <button type="button" onClick={() => handleUngroupNode(ctxMenu.nodeId)}>
                  Ungroup
                </button>
              </>
            )}
            {isReroute && (
              <button type="button" onClick={() => handleDissolveReroute(ctxMenu.nodeId)}>
                Dissolve (Keep Wire)
              </button>
            )}
            {ctxNode && isMixedTexNodeType(ctxNode.data.nodeType) && ctxNode.data.nodeType !== 'tex_image' && (
              <button type="button" onClick={() => handleBakeTexNode(ctxMenu.nodeId)}>
                Bake to Image Node (512px)
              </button>
            )}
            {!isReroute && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    nodeActions.onPreviewNode(ctxMenu.nodeId);
                    setCtxMenu(null);
                  }}
                >
                  {activePreviewId === ctxMenu.nodeId ? 'Stop previewing' : 'Preview in Viewport'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    nodeActions.onToggleMute(ctxMenu.nodeId);
                    setCtxMenu(null);
                  }}
                >
                  Mute / Unmute
                </button>
              </>
            )}
            <button type="button" onClick={() => handleDuplicateNode(ctxMenu.nodeId)}>
              Duplicate
            </button>
            <button
              type="button"
              className="danger"
              disabled={isProtectedNode}
              title={isProtectedNode ? 'Boundary node cannot be deleted' : undefined}
              onClick={() => handleDeleteNode(ctxMenu.nodeId)}
            >
              Delete
            </button>
          </div>
        );
      })()}
    </div>
  );
};

export const StudioNodeGraph: React.FC = () => (
  <ReactFlowProvider>
    <StudioNodeGraphInner />
  </ReactFlowProvider>
);

export default StudioNodeGraph;
