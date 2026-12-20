import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  type NodeTypes,
  type OnBeforeDelete,
  type OnEdgesChange,
  type OnNodesChange,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  areSocketTypesCompatible,
  buildGeoGroupFromSelection,
  createGeoNode,
  evaluateGeoGraph,
  extractGeoSpreadsheet,
  GEO_CATEGORIES,
  GEO_CATEGORY_COLORS,
  GEO_NODE_LIST,
  GEO_TEMPLATE_NAMES,
  GEO_TEMPLATES,
  getGeoNodeDef,
  loadGeoGroupLibrary,
  removeGeoGroupFromLibrary,
  saveGeoGroupToLibrary,
  SOCKET_COLORS,
  type GeoEvalResult,
  type GeoExposedInput,
  type GeoGraphData,
  type GeoGraphEdge,
  type GeoGraphNode,
  type GeoGroupDef,
  type GeoNodeCategory,
  type GeoSpreadsheetDomain,
  type Vec3,
} from '../engine/geo';
import {
  ed,
  exportGLB,
  lib,
  notify,
  P,
  saveExplicit,
  setGeoGraph,
  setGeoInputValue,
  showInfo,
  uiState,
} from '../engine/forgeEngine';
import { useForgeStore } from '../store/useForgeStore';
import { GeoNode, GeoNodeActionsContext, type GeoFlowNode } from './GeoNode';
import { GeoPreview3D } from './GeoPreview3D';
import { TexCurveWidget, TexGradientWidget } from './TexWidgets';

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

function styleEdges(rawEdges: Edge[], nodes: GeoFlowNode[], exposedInputs: GeoExposedInput[]): Edge[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  return rawEdges.map((e) => {
    const sn = byId.get(e.source);
    let color = '#8b949e';
    if (sn) {
      if (sn.data.nodeType === 'group_input') {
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

type SideTab = 'inspector' | 'inputs' | 'spreadsheet';

const GeoNodesInner: React.FC = () => {
  const setScreen = useForgeStore((s) => s.setScreen);
  const rf = useReactFlow<GeoFlowNode, Edge>();
  const flowWrapRef = useRef<HTMLDivElement>(null);

  const initialGraph: GeoGraphData = useMemo(() => {
    if (P.geoGraph && Array.isArray(P.geoGraph.nodes) && P.geoGraph.nodes.length > 0) {
      return JSON.parse(JSON.stringify(P.geoGraph));
    }
    const g = (GEO_TEMPLATES[uiState.geoPreset || 'Mossy Rock'] || GEO_TEMPLATES['Mossy Rock'])();
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [nodes, setNodes] = useState<GeoFlowNode[]>(() => fromGraphNodes(initialGraph.nodes));
  const [edges, setEdges] = useState<Edge[]>(() =>
    styleEdges(
      initialGraph.edges.map((e) => ({ ...e })),
      fromGraphNodes(initialGraph.nodes),
      initialGraph.exposedInputs || []
    )
  );
  const [exposedInputs, setExposedInputs] = useState<GeoExposedInput[]>(
    () => JSON.parse(JSON.stringify(initialGraph.exposedInputs || []))
  );
  const [evalTick, setEvalTick] = useState(0);
  const [evalResult, setEvalResult] = useState<GeoEvalResult | null>(null);
  const [previewNodeId, setPreviewNodeId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [sideTab, setSideTab] = useState<SideTab>('inspector');
  const [sheetDomain, setSheetDomain] = useState<GeoSpreadsheetDomain>('vertices');
  const [lod, setLod] = useState<number>(P.previewLod || 0);
  const [seed, setSeed] = useState<number>(P.seed || 1);
  const [nameDraft, setNameDraft] = useState<string>(P.name || 'Geo Nodes');
  const [templateKey, setTemplateKey] = useState<string>(uiState.geoPreset || 'Mossy Rock');
  const [groupLib, setGroupLib] = useState<GeoGroupDef[]>(() => loadGeoGroupLibrary());

  const [paneWidth, setPaneWidth] = useState<number>(420);
  const [resizing, setResizing] = useState(false);

  const [addMenu, setAddMenu] = useState<{ x: number; y: number; flowPos: { x: number; y: number } } | null>(null);
  const [addSearch, setAddSearch] = useState('');
  const [addCat, setAddCat] = useState<GeoNodeCategory | 'All'>('All');
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; nodeId: string } | null>(null);

  const nodesRef = useRef<GeoFlowNode[]>(nodes);
  const edgesRef = useRef<Edge[]>(edges);
  const exposedRef = useRef<GeoExposedInput[]>(exposedInputs);
  nodesRef.current = nodes;
  edgesRef.current = edges;
  exposedRef.current = exposedInputs;

  // Local undo/redo stack
  const histRef = useRef<{ stack: string[]; idx: number }>({
    stack: [JSON.stringify({ nodes: toGraphNodes(nodes), edges: toGraphEdges(edges), exposedInputs })],
    idx: 0,
  });
  const [histMeta, setHistMeta] = useState({ canUndo: false, canRedo: false });
  const restoringRef = useRef(false);
  const evalTimerRef = useRef<number>(0);

  const pushHistory = useCallback((gn: GeoGraphNode[], ge: GeoGraphEdge[], exp: GeoExposedInput[]) => {
    if (restoringRef.current) return;
    const snap = JSON.stringify({ nodes: gn, edges: ge, exposedInputs: exp });
    const h = histRef.current;
    if (h.stack[h.idx] === snap) return;
    h.stack = h.stack.slice(0, h.idx + 1);
    h.stack.push(snap);
    if (h.stack.length > 60) h.stack.shift();
    h.idx = h.stack.length - 1;
    setHistMeta({ canUndo: h.idx > 0, canRedo: false });
  }, []);

  const restoreSnapshot = useCallback((snap: string) => {
    try {
      const parsed = JSON.parse(snap) as GeoGraphData;
      restoringRef.current = true;
      const fn = fromGraphNodes(parsed.nodes || []);
      const exp = parsed.exposedInputs || [];
      setNodes(fn);
      setEdges(styleEdges((parsed.edges || []).map((e) => ({ ...e })), fn, exp));
      setExposedInputs(exp);
      setGeoGraph(parsed, { record: false, rebuild: false, silent: true });
      setEvalTick((t) => t + 1);
    } finally {
      window.setTimeout(() => {
        restoringRef.current = false;
      }, 0);
    }
  }, []);

  const handleUndo = useCallback(() => {
    const h = histRef.current;
    if (h.idx <= 0) return;
    h.idx--;
    restoreSnapshot(h.stack[h.idx]);
    setHistMeta({ canUndo: h.idx > 0, canRedo: h.idx < h.stack.length - 1 });
  }, [restoreSnapshot]);

  const handleRedo = useCallback(() => {
    const h = histRef.current;
    if (h.idx >= h.stack.length - 1) return;
    h.idx++;
    restoreSnapshot(h.stack[h.idx]);
    setHistMeta({ canUndo: h.idx > 0, canRedo: h.idx < h.stack.length - 1 });
  }, [restoreSnapshot]);

  // Evaluate graph & sync to forgeEngine debounced (no notify() loop)
  useEffect(() => {
    window.clearTimeout(evalTimerRef.current);
    evalTimerRef.current = window.setTimeout(() => {
      const data: GeoGraphData = {
        nodes: toGraphNodes(nodesRef.current),
        edges: toGraphEdges(edgesRef.current),
        exposedInputs: exposedRef.current,
      };
      const res = evaluateGeoGraph(data, {
        seed,
        lod,
        exposedInputs: P.geoInputs || {},
        previewNodeId,
        activeAssetId: ed.id || undefined,
      });
      setEvalResult(res);
      setGeoGraph(data, { record: false, rebuild: false, silent: true });
    }, 90);
    return () => window.clearTimeout(evalTimerRef.current);
  }, [evalTick, seed, lod, previewNodeId]);

  // Record initial graph into P.geoGraph so Studio immediately matches
  useEffect(() => {
    if (!P.geoGraph) {
      setGeoGraph(initialGraph, { record: false, rebuild: false, silent: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const commitGraph = useCallback(
    (nextNodes: GeoFlowNode[], nextEdges: Edge[], nextExp = exposedRef.current) => {
      const styled = styleEdges(nextEdges, nextNodes, nextExp);
      setNodes(nextNodes);
      setEdges(styled);
      setExposedInputs(nextExp);
      pushHistory(toGraphNodes(nextNodes), toGraphEdges(styled), nextExp);
      setGeoGraph(
        { nodes: toGraphNodes(nextNodes), edges: toGraphEdges(styled), exposedInputs: nextExp },
        { record: true, rebuild: false, silent: true }
      );
      setEvalTick((t) => t + 1);
    },
    [pushHistory]
  );

  const onNodesChange: OnNodesChange<GeoFlowNode> = useCallback((changes) => {
    const protectedIds = new Set(
      nodesRef.current.filter((n) => n.data.nodeType === 'group_output').map((n) => n.id)
    );
    for (const id of protectedIds) {
      const nodeChanges = changes.getForNode(id);
      if (nodeChanges.some((c) => c.type === 'remove')) {
        const filtered = nodeChanges.filter((c) => c.type !== 'remove');
        changes.removeForNode(id);
        for (const c of filtered) changes.add(c);
      }
    }
    const hasStructural =
      changes.getByType('remove').length > 0 || changes.getByType('add').length > 0;
    setNodes((nds) => changes.applyTo(nds));
    if (hasStructural) {
      setEvalTick((t) => t + 1);
    }
  }, []);

  const onEdgesChange: OnEdgesChange<Edge> = useCallback((changes) => {
    const hasStructural =
      changes.getByType('remove').length > 0 ||
      changes.getByType('add').length > 0 ||
      changes.getByType('replace').length > 0;
    setEdges((eds) => changes.applyTo(eds));
    if (hasStructural) {
      setEvalTick((t) => t + 1);
    }
  }, []);

  const onBeforeDelete: OnBeforeDelete<GeoFlowNode, Edge> = useCallback(async ({ nodes: delNodes, edges: delEdges }) => {
    return {
      nodes: delNodes.filter((n) => n.data.nodeType !== 'group_output'),
      edges: delEdges,
    };
  }, []);

  const isValidConnection = useCallback(
    (conn: Connection | Edge) => {
      if (!conn.source || !conn.target || conn.source === conn.target) return false;
      if (wouldCreateCycle(edges, conn.source, conn.target)) return false;
      const sn = nodes.find((n) => n.id === conn.source);
      const tn = nodes.find((n) => n.id === conn.target);
      if (!sn || !tn) return false;

      let srcType = null as any;
      if (sn.data.nodeType === 'group_input') {
        srcType = exposedInputs.find((x) => x.id === conn.sourceHandle)?.type;
      } else {
        const sDef = getGeoNodeDef(sn.data);
        srcType = (sDef?.outputs.find((o) => o.id === conn.sourceHandle) || sDef?.outputs[0])?.type;
      }
      const tDef = getGeoNodeDef(tn.data);
      const dstType = (tDef?.inputs.find((i) => i.id === conn.targetHandle) || tDef?.inputs[0])?.type;
      if (!srcType || !dstType) return false;
      return areSocketTypesCompatible(srcType, dstType);
    },
    [edges, nodes, exposedInputs]
  );

  const onConnect = useCallback(
    (conn: Connection) => {
      if (!isValidConnection(conn)) return;
      const tn = nodes.find((n) => n.id === conn.target);
      const tDef = tn ? getGeoNodeDef(tn.data) : undefined;
      const tPort = tDef?.inputs.find((i) => i.id === conn.targetHandle);
      const isMulti = Boolean(tPort?.multi);
      const filtered = isMulti
        ? edges
        : edges.filter((e) => !(e.target === conn.target && e.targetHandle === conn.targetHandle));
      const next = addEdge(
        { ...conn, id: `ge_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}` },
        filtered
      );
      commitGraph(nodes, next);
    },
    [isValidConnection, nodes, edges, commitGraph]
  );

  const handleParamChange = useCallback(
    (nodeId: string, key: string, value: any) => {
      setNodes((nds) =>
        nds.map((n) =>
          n.id === nodeId
            ? { ...n, data: { ...n.data, params: { ...(n.data.params || {}), [key]: value } } }
            : n
        )
      );
      setEvalTick((t) => t + 1);
    },
    []
  );

  const handleToggleMute = useCallback(
    (nodeId: string) => {
      const next = nodes.map((n) =>
        n.id === nodeId ? { ...n, data: { ...n.data, muted: !n.data.muted } } : n
      );
      commitGraph(next, edges);
    },
    [nodes, edges, commitGraph]
  );

  const handlePreviewNode = useCallback((nodeId: string) => {
    setPreviewNodeId((cur) => (cur === nodeId ? null : nodeId));
  }, []);

  const handleAddNode = useCallback(
    (nodeType: string, group?: GeoGroupDef) => {
      const pos = addMenu?.flowPos || rf.screenToFlowPosition({ x: window.innerWidth * 0.35, y: window.innerHeight * 0.45 });
      const created = createGeoNode(nodeType, pos, group ? { label: group.name, group: JSON.parse(JSON.stringify(group)) } : {});
      const fn = fromGraphNodes([created])[0];
      const nextNodes = [...nodes, fn];
      commitGraph(nextNodes, edges);
      setSelectedNodeId(fn.id);
      setAddMenu(null);
      setAddSearch('');
    },
    [addMenu, rf, nodes, edges, commitGraph]
  );

  const handleDuplicateNode = useCallback(
    (nodeId: string) => {
      const src = nodes.find((n) => n.id === nodeId);
      if (!src || src.data.nodeType === 'group_output') return;
      const copy = createGeoNode(
        src.data.nodeType,
        { x: src.position.x + 36, y: src.position.y + 36 },
        {
          label: src.data.label,
          params: JSON.parse(JSON.stringify(src.data.params || {})),
          group: src.data.group ? JSON.parse(JSON.stringify(src.data.group)) : undefined,
        }
      );
      const fn = fromGraphNodes([copy])[0];
      commitGraph([...nodes, fn], edges);
      setSelectedNodeId(fn.id);
      setCtxMenu(null);
    },
    [nodes, edges, commitGraph]
  );

  const handleGroupSelection = useCallback(() => {
    const selectedIds = new Set(nodes.filter((n) => n.selected).map((n) => n.id));
    if (selectedIds.size === 0 && ctxMenu?.nodeId) selectedIds.add(ctxMenu.nodeId);
    const res = buildGeoGroupFromSelection('Node Group', toGraphNodes(nodes), toGraphEdges(edges), selectedIds);
    if (!res) {
      showInfo('Select one or more non-Output nodes to group');
      return;
    }
    const fn = fromGraphNodes(res.nextNodes);
    saveGeoGroupToLibrary(res.groupNode.data.group!);
    setGroupLib(loadGeoGroupLibrary());
    commitGraph(fn, res.nextEdges.map((e) => ({ ...e })));
    setSelectedNodeId(res.groupNode.id);
    setCtxMenu(null);
    showInfo('<b>Grouped selection</b> (saved to Add menu)');
  }, [nodes, edges, ctxMenu, commitGraph]);

  const handleUngroupNode = useCallback(
    (nodeId: string) => {
      const gn = nodes.find((n) => n.id === nodeId);
      const grp = gn?.data.group;
      if (!gn || !grp) return;
      const inner = fromGraphNodes(grp.nodes);
      const innerEdges: Edge[] = grp.edges.map((e) => ({ ...e }));
      const outerRewired: Edge[] = [];
      for (const e of edges) {
        if (e.target === nodeId) {
          const gi = grp.inputs.find((x) => x.id === e.targetHandle);
          if (gi) outerRewired.push({ ...e, target: gi.nodeId, targetHandle: gi.port });
        } else if (e.source === nodeId) {
          const go = grp.outputs.find((x) => x.id === e.sourceHandle);
          if (go) outerRewired.push({ ...e, source: go.nodeId, sourceHandle: go.port });
        } else {
          outerRewired.push(e);
        }
      }
      commitGraph([...nodes.filter((n) => n.id !== nodeId), ...inner], [...outerRewired, ...innerEdges]);
      setCtxMenu(null);
    },
    [nodes, edges, commitGraph]
  );

  const handleApplyTemplate = useCallback(
    (key: string) => {
      const fn = GEO_TEMPLATES[key];
      if (!fn) return;
      uiState.geoPreset = key;
      setTemplateKey(key);
      const g = fn();
      const flowNodes = fromGraphNodes(g.nodes);
      const exp = g.exposedInputs || [];
      setPreviewNodeId(null);
      setSelectedNodeId(null);
      P.geoInputs = {};
      commitGraph(flowNodes, g.edges.map((e) => ({ ...e })), exp);
      window.setTimeout(() => rf.fitView({ padding: 0.16 }), 60);
    },
    [commitGraph, rf]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (e.key === 'Escape') {
        setAddMenu(null);
        setCtxMenu(null);
        return;
      }
      if (typing) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        const rect = flowWrapRef.current?.getBoundingClientRect();
        const cx = rect ? rect.left + rect.width * 0.45 : window.innerWidth * 0.4;
        const cy = rect ? rect.top + rect.height * 0.4 : window.innerHeight * 0.4;
        setAddMenu({ x: cx, y: cy, flowPos: rf.screenToFlowPosition({ x: cx, y: cy }) });
        setAddSearch('');
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && selectedNodeId) {
        e.preventDefault();
        handleDuplicateNode(selectedNodeId);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        handleGroupSelection();
      } else if (e.key.toLowerCase() === 'm' && selectedNodeId) {
        handleToggleMute(selectedNodeId);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleUndo, handleRedo, handleDuplicateNode, handleGroupSelection, handleToggleMute, rf, selectedNodeId]);

  // Right pane resize drag
  useEffect(() => {
    if (!resizing) return;
    const onMove = (e: PointerEvent) => {
      const w = Math.max(280, Math.min(window.innerWidth - 360, window.innerWidth - e.clientX));
      setPaneWidth(w);
    };
    const onUp = () => setResizing(false);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [resizing]);

  // Inject runtime metadata (stats, errors, connected handles, exposedInputs) into React Flow nodes
  const decoratedNodes = useMemo<GeoFlowNode[]>(() => {
    const connByTarget = new Map<string, Set<string>>();
    for (const e of edges) {
      if (!e.targetHandle) continue;
      let set = connByTarget.get(e.target);
      if (!set) {
        set = new Set();
        connByTarget.set(e.target, set);
      }
      set.add(e.targetHandle);
    }
    return nodes.map((n) => ({
      ...n,
      data: {
        ...n.data,
        stats: evalResult?.nodeStats[n.id],
        error: evalResult?.errors[n.id],
        isPreviewed: evalResult?.previewNodeId === n.id || previewNodeId === n.id,
        connectedInputs: connByTarget.has(n.id) ? [...connByTarget.get(n.id)!] : [],
        exposedInputs: n.data.nodeType === 'group_input' ? exposedInputs : undefined,
      },
    }));
  }, [nodes, edges, evalResult, previewNodeId, exposedInputs]);

  const actionsCtx = useMemo(
    () => ({
      onParamChange: handleParamChange,
      onPreviewNode: handlePreviewNode,
      onToggleMute: handleToggleMute,
    }),
    [handleParamChange, handlePreviewNode, handleToggleMute]
  );

  const selectedNode = useMemo(() => nodes.find((n) => n.id === selectedNodeId) || null, [nodes, selectedNodeId]);
  const selectedDef = selectedNode ? getGeoNodeDef(selectedNode.data) : null;
  const activeGeo = evalResult?.preview || evalResult?.output || null;
  const previewNodeLabel = useMemo(() => {
    if (!evalResult?.previewNodeId) return null;
    const n = nodes.find((x) => x.id === evalResult.previewNodeId);
    return n?.data.label || (n ? getGeoNodeDef(n.data)?.label : null) || 'Node';
  }, [evalResult?.previewNodeId, nodes]);

  const spreadsheet = useMemo(
    () => extractGeoSpreadsheet(activeGeo, sheetDomain, 60),
    [activeGeo, sheetDomain]
  );

  const filteredAddNodes = useMemo(() => {
    const q = addSearch.trim().toLowerCase();
    return GEO_NODE_LIST.filter((d) => {
      if (addCat !== 'All' && d.category !== addCat) return false;
      if (!q) return true;
      return d.label.toLowerCase().includes(q) || d.category.toLowerCase().includes(q) || d.type.toLowerCase().includes(q);
    });
  }, [addSearch, addCat]);

  const handleAddExposedInput = () => {
    const id = `input_${exposedInputs.length + 1}_${Date.now().toString(36).slice(-3)}`;
    const next: GeoExposedInput[] = [
      ...exposedInputs,
      { id, label: `Input ${exposedInputs.length + 1}`, type: 'float', default: 1, min: 0, max: 10, step: 0.1 },
    ];
    commitGraph(nodes, edges, next);
  };

  const handleUpdateExposedInput = (id: string, patch: Partial<GeoExposedInput>) => {
    const next = exposedInputs.map((inp) => (inp.id === id ? { ...inp, ...patch } : inp));
    commitGraph(nodes, edges, next);
  };

  const handleDeleteExposedInput = (id: string) => {
    const nextExp = exposedInputs.filter((inp) => inp.id !== id);
    const nextEdges = edges.filter((e) => !(e.source === 'gi' || nodes.find((n) => n.id === e.source)?.data.nodeType === 'group_input') || e.sourceHandle !== id);
    commitGraph(nodes, nextEdges, nextExp);
  };

  const backToStudio = () => {
    P.seed = seed;
    P.previewLod = lod;
    setGeoGraph(
      { nodes: toGraphNodes(nodes), edges: toGraphEdges(edges), exposedInputs },
      { record: false, rebuild: true }
    );
    setScreen('studio');
  };

  const backToProject = () => {
    P.seed = seed;
    setGeoGraph(
      { nodes: toGraphNodes(nodes), edges: toGraphEdges(edges), exposedInputs },
      { record: false, rebuild: false }
    );
    setScreen('project');
  };

  return (
    <div className="geo-view">
      <header className="geo-top">
        <button type="button" className="btn sm ghost" onClick={backToStudio}>
          ← Studio
        </button>
        <button type="button" className="btn sm ghost" onClick={backToProject}>
          ← Project
        </button>
        <div className="geo-title-dot" />
        <input
          type="text"
          className="tex-name-input"
          aria-label="Geometry Nodes asset name"
          value={nameDraft}
          onChange={(e) => {
            setNameDraft(e.target.value);
            P.name = e.target.value;
            if (ed.id) {
              const a = lib.assets.get(ed.id);
              if (a) a.name = e.target.value;
            }
            notify();
          }}
        />
        <div className="tex-top-group">
          <span className="tex-top-lbl">Template</span>
          <div className="sel-wrap">
            <select
              aria-label="Geometry Nodes template"
              value={templateKey}
              onChange={(e) => handleApplyTemplate(e.target.value)}
            >
              {GEO_TEMPLATE_NAMES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="tex-top-group">
          <span className="tex-top-lbl">Seed</span>
          <input
            type="number"
            className="geo-seed-input"
            aria-label="Seed"
            value={seed}
            onChange={(e) => {
              const v = Math.floor(Number(e.target.value) || 0);
              setSeed(v);
              P.seed = v;
            }}
          />
          <button
            type="button"
            className="btn sm ghost"
            title="Randomize seed"
            onClick={() => {
              const v = Math.floor(Math.random() * 9999) + 1;
              setSeed(v);
              P.seed = v;
            }}
          >
            Dice
          </button>
        </div>

        <div className="grow" />

        <button type="button" className="btn sm ghost" disabled={!histMeta.canUndo} onClick={handleUndo} title="Undo (Ctrl+Z)">
          ↶
        </button>
        <button type="button" className="btn sm ghost" disabled={!histMeta.canRedo} onClick={handleRedo} title="Redo (Ctrl+Shift+Z)">
          ↷
        </button>
        <button
          type="button"
          className="btn sm"
          onClick={() => {
            const rect = flowWrapRef.current?.getBoundingClientRect();
            const x = rect ? rect.left + 120 : 180;
            const y = rect ? rect.top + 100 : 140;
            setAddMenu({ x, y, flowPos: rf.screenToFlowPosition({ x: x + 80, y: y + 60 }) });
            setAddSearch('');
          }}
        >
          + Add Node
        </button>
        <button
          type="button"
          className="btn sm"
          onClick={() => {
            P.seed = seed;
            setGeoGraph({ nodes: toGraphNodes(nodes), edges: toGraphEdges(edges), exposedInputs }, { record: false, rebuild: true });
            saveExplicit();
            showInfo('<b>Saved Geometry Nodes asset</b>', 2200);
          }}
        >
          Save
        </button>
        <button
          type="button"
          className="btn sm accent"
          onClick={() => {
            P.seed = seed;
            setGeoGraph({ nodes: toGraphNodes(nodes), edges: toGraphEdges(edges), exposedInputs }, { record: false, rebuild: true });
            void exportGLB();
          }}
        >
          Export GLB
        </button>
      </header>

      <div className="geo-main">
        <div
          ref={flowWrapRef}
          className="geo-canvas-wrap tex-canvas-wrap"
          onContextMenu={(e) => {
            if ((e.target as HTMLElement).closest('.react-flow__node')) return;
            e.preventDefault();
            setCtxMenu(null);
            setAddMenu({
              x: e.clientX,
              y: e.clientY,
              flowPos: rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }),
            });
            setAddSearch('');
          }}
          onPointerDown={() => {
            setCtxMenu(null);
          }}
        >
          <GeoNodeActionsContext.Provider value={actionsCtx}>
            <ReactFlow
              nodes={decoratedNodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onBeforeDelete={onBeforeDelete}
              onConnect={onConnect}
              isValidConnection={isValidConnection}
              onSelectionChange={({ nodes: sel }) => {
                setSelectedNodeId(sel.length === 1 ? sel[0].id : null);
              }}
              onNodeContextMenu={(e, node) => {
                e.preventDefault();
                setAddMenu(null);
                setSelectedNodeId(node.id);
                setCtxMenu({ x: e.clientX, y: e.clientY, nodeId: node.id });
              }}
              onPaneClick={() => {
                setAddMenu(null);
                setCtxMenu(null);
              }}
              fitView
              fitViewOptions={{ padding: 0.16 }}
              minZoom={0.18}
              maxZoom={2.2}
              deleteKeyCode={['Backspace', 'Delete']}
            >
              <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} color="#262b33" />
              <Controls position="bottom-left" />
              <MiniMap
                position="bottom-right"
                nodeColor={(n) => {
                  const def = getGeoNodeDef((n as GeoFlowNode).data);
                  return def ? GEO_CATEGORY_COLORS[def.category] : '#64748b';
                }}
              />
            </ReactFlow>
          </GeoNodeActionsContext.Provider>

          {addMenu && (
            <div
              className="geo-add-menu"
              style={{
                left: Math.max(8, Math.min(window.innerWidth - 280, addMenu.x)),
                top: Math.max(8, Math.min(window.innerHeight - 360, addMenu.y)),
              }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <input
                type="search"
                autoFocus
                className="tex-ctx-search"
                placeholder="Search nodes… (Shift+A)"
                value={addSearch}
                onChange={(e) => setAddSearch(e.target.value)}
              />
              <div className="geo-add-cats">
                {(['All', ...GEO_CATEGORIES] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={addCat === c ? 'on' : ''}
                    onClick={() => setAddCat(c)}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <div className="geo-add-list">
                {filteredAddNodes.map((def) => (
                  <button
                    key={def.type}
                    type="button"
                    className="tex-ctx-item"
                    onClick={() => handleAddNode(def.type)}
                  >
                    <span className="tex-ctx-dot" style={{ background: GEO_CATEGORY_COLORS[def.category] }} />
                    <span className="tex-ctx-item-lbl">{def.label}</span>
                    <span className="tex-ctx-badge" style={{ color: GEO_CATEGORY_COLORS[def.category] }}>
                      {def.category}
                    </span>
                  </button>
                ))}
                {groupLib.length > 0 && (addCat === 'All' || addCat === 'Output') && (
                  <>
                    <div className="geo-add-sep">Saved Groups</div>
                    {groupLib
                      .filter((g) => !addSearch.trim() || g.name.toLowerCase().includes(addSearch.trim().toLowerCase()))
                      .map((grp) => (
                        <div key={grp.id} className="geo-add-grp-row">
                          <button type="button" className="tex-ctx-item" onClick={() => handleAddNode('geo_group', grp)}>
                            <span className="tex-ctx-dot" style={{ background: '#B6F36B' }} />
                            <span className="tex-ctx-item-lbl">{grp.name}</span>
                          </button>
                          <button
                            type="button"
                            className="iconbtn"
                            title="Delete saved group"
                            onClick={() => {
                              removeGeoGroupFromLibrary(grp.id);
                              setGroupLib(loadGeoGroupLibrary());
                            }}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                  </>
                )}
                {filteredAddNodes.length === 0 && <div className="tex-ctx-empty">No matching nodes</div>}
              </div>
            </div>
          )}

          {ctxMenu && (
            <div
              className="tex-ctx-menu tex-node-ctx-menu"
              style={{
                left: Math.max(8, Math.min(window.innerWidth - 220, ctxMenu.x)),
                top: Math.max(8, Math.min(window.innerHeight - 240, ctxMenu.y)),
              }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="tex-ctx-item"
                onClick={() => {
                  handlePreviewNode(ctxMenu.nodeId);
                  setCtxMenu(null);
                }}
              >
                <span className="tex-ctx-item-lbl">Preview in 3D</span>
              </button>
              <button
                type="button"
                className="tex-ctx-item"
                onClick={() => handleDuplicateNode(ctxMenu.nodeId)}
              >
                <span className="tex-ctx-item-lbl">Duplicate (Ctrl+D)</span>
              </button>
              <button
                type="button"
                className="tex-ctx-item"
                onClick={() => {
                  handleToggleMute(ctxMenu.nodeId);
                  setCtxMenu(null);
                }}
              >
                <span className="tex-ctx-item-lbl">Mute / Unmute (M)</span>
              </button>
              <button type="button" className="tex-ctx-item" onClick={handleGroupSelection}>
                <span className="tex-ctx-item-lbl">Group Selection (Ctrl+G)</span>
              </button>
              {nodes.find((n) => n.id === ctxMenu.nodeId)?.data.nodeType === 'geo_group' && (
                <button type="button" className="tex-ctx-item" onClick={() => handleUngroupNode(ctxMenu.nodeId)}>
                  <span className="tex-ctx-item-lbl">Ungroup</span>
                </button>
              )}
              <button
                type="button"
                className="tex-ctx-item danger"
                disabled={nodes.find((n) => n.id === ctxMenu.nodeId)?.data.nodeType === 'group_output'}
                onClick={() => {
                  const id = ctxMenu.nodeId;
                  setCtxMenu(null);
                  commitGraph(
                    nodes.filter((n) => n.id !== id),
                    edges.filter((e) => e.source !== id && e.target !== id)
                  );
                }}
              >
                <span className="tex-ctx-item-lbl">Delete</span>
              </button>
            </div>
          )}
        </div>

        <div
          className={`tex-resize-handle${resizing ? ' active' : ''}`}
          onPointerDown={(e) => {
            e.preventDefault();
            setResizing(true);
          }}
        />

        <aside className="geo-side-pane" style={{ width: paneWidth }}>
          <div className="geo-side-preview">
            <GeoPreview3D
              geo={activeGeo}
              previewNodeLabel={previewNodeLabel}
              onResetPreview={previewNodeId ? () => setPreviewNodeId(null) : undefined}
              lod={lod}
              onLodChange={(l) => {
                setLod(l);
                P.previewLod = l;
              }}
              evalMs={evalResult?.totalMs || 0}
              frameKey={templateKey}
            />
          </div>

          <div className="geo-side-tabs">
            {(['inspector', 'inputs', 'spreadsheet'] as SideTab[]).map((t) => (
              <button
                key={t}
                type="button"
                className={sideTab === t ? 'on' : ''}
                onClick={() => setSideTab(t)}
              >
                {t === 'inspector' ? 'Inspector' : t === 'inputs' ? `Group Inputs (${exposedInputs.length})` : 'Spreadsheet'}
              </button>
            ))}
          </div>

          <div className="geo-side-body">
            {sideTab === 'inspector' && (
              <div className="geo-insp-content">
                {!selectedNode || !selectedDef ? (
                  <div className="empty">Select a node to edit its parameters or inspect details.</div>
                ) : (
                  <>
                    <div className="geo-insp-hdr">
                      <span className="geo-node-badge" style={{ '--node-accent': GEO_CATEGORY_COLORS[selectedDef.category] } as React.CSSProperties}>
                        {selectedDef.category}
                      </span>
                      <b>{selectedNode.data.label || selectedDef.label}</b>
                    </div>
                    {selectedDef.description && <p className="geo-insp-desc">{selectedDef.description}</p>}
                    {evalResult?.errors[selectedNode.id] && (
                      <div className="geo-node-error">{evalResult.errors[selectedNode.id]}</div>
                    )}
                    {selectedDef.params.map((p) => {
                      const val = selectedNode.data.params?.[p.key] ?? p.default;
                      if (p.type === 'curve') {
                        return <TexCurveWidget key={p.key} label={p.label} value={String(val)} onChange={(v) => handleParamChange(selectedNode.id, p.key, v)} />;
                      }
                      if (p.type === 'gradient') {
                        return <TexGradientWidget key={p.key} label={p.label} value={String(val)} onChange={(v) => handleParamChange(selectedNode.id, p.key, v)} />;
                      }
                      if (p.type === 'select') {
                        return (
                          <div key={p.key} className="geo-insp-row">
                            <span>{p.label}</span>
                            <select value={String(val)} onChange={(e) => handleParamChange(selectedNode.id, p.key, e.target.value)}>
                              {(p.options || []).map((o) => (
                                <option key={o.value} value={o.value}>{o.label}</option>
                              ))}
                            </select>
                          </div>
                        );
                      }
                      if (p.type === 'bool') {
                        return (
                          <label key={p.key} className="geo-insp-row">
                            <span>{p.label}</span>
                            <input type="checkbox" checked={Boolean(val)} onChange={(e) => handleParamChange(selectedNode.id, p.key, e.target.checked)} />
                          </label>
                        );
                      }
                      if (p.type === 'color') {
                        return (
                          <div key={p.key} className="geo-insp-row">
                            <span>{p.label}</span>
                            <input type="color" value={/^#[0-9a-f]{6}$/i.test(String(val)) ? String(val) : '#778877'} onChange={(e) => handleParamChange(selectedNode.id, p.key, e.target.value)} />
                          </div>
                        );
                      }
                      if (p.type === 'string') {
                        return (
                          <div key={p.key} className="geo-insp-row">
                            <span>{p.label}</span>
                            <input type="text" value={String(val ?? '')} onChange={(e) => handleParamChange(selectedNode.id, p.key, e.target.value)} />
                          </div>
                        );
                      }
                      if (p.type === 'range' || p.type === 'int') {
                        return (
                          <div key={p.key} className="geo-insp-row">
                            <span>{p.label}</span>
                            <input
                              type="number"
                              min={p.min}
                              max={p.max}
                              step={p.step ?? (p.type === 'int' ? 1 : 0.05)}
                              value={Number(val)}
                              onChange={(e) => handleParamChange(selectedNode.id, p.key, p.type === 'int' ? Math.round(Number(e.target.value)) : Number(e.target.value))}
                            />
                          </div>
                        );
                      }
                      return null;
                    })}
                    <div className="geo-insp-sub">Sockets</div>
                    <div className="geo-sock-list">
                      {selectedDef.inputs.map((i) => (
                        <div key={`in-${i.id}`} className="geo-sock-item">
                          <span className="dot" style={{ background: SOCKET_COLORS[i.type] }} />
                          <span>In: {i.label}</span>
                          <small>{i.type}{i.field ? ' field' : ''}{i.multi ? ' multi' : ''}</small>
                        </div>
                      ))}
                      {selectedDef.outputs.map((o) => (
                        <div key={`out-${o.id}`} className="geo-sock-item">
                          <span className="dot" style={{ background: SOCKET_COLORS[o.type] }} />
                          <span>Out: {o.label}</span>
                          <small>{o.type}{o.field ? ' field' : ''}</small>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {sideTab === 'inputs' && (
              <div className="geo-inputs-mgr">
                <p className="geo-insp-desc">
                  Exposed inputs appear on the <b>Group Input</b> node and as live sliders inside the Studio Inspector.
                </p>
                {exposedInputs.map((inp) => (
                  <div key={inp.id} className="geo-exp-card">
                    <div className="geo-exp-top">
                      <input
                        type="text"
                        value={inp.label}
                        aria-label="Input name"
                        onChange={(e) => handleUpdateExposedInput(inp.id, { label: e.target.value })}
                      />
                      <select
                        value={inp.type}
                        aria-label="Input type"
                        onChange={(e) => {
                          const nt = e.target.value as GeoExposedInput['type'];
                          const defVal = nt === 'bool' ? false : nt === 'color' ? '#7aa352' : nt === 'vector' ? ([0, 1, 0] as Vec3) : nt === 'int' ? 1 : 1;
                          handleUpdateExposedInput(inp.id, { type: nt, default: defVal });
                        }}
                      >
                        <option value="float">Float</option>
                        <option value="int">Int</option>
                        <option value="bool">Bool</option>
                        <option value="color">Color</option>
                        <option value="vector">Vector</option>
                      </select>
                      <button type="button" className="iconbtn" onClick={() => handleDeleteExposedInput(inp.id)} title="Remove input">
                        ×
                      </button>
                    </div>
                    {(inp.type === 'float' || inp.type === 'int') && (
                      <div className="geo-exp-grid">
                        <label>Default<input type="number" value={Number(inp.default)} onChange={(e) => {
                          const v = inp.type === 'int' ? Math.round(Number(e.target.value)) : Number(e.target.value);
                          handleUpdateExposedInput(inp.id, { default: v });
                          setGeoInputValue(inp.id, v);
                        }} /></label>
                        <label>Min<input type="number" value={inp.min ?? 0} onChange={(e) => handleUpdateExposedInput(inp.id, { min: Number(e.target.value) })} /></label>
                        <label>Max<input type="number" value={inp.max ?? 10} onChange={(e) => handleUpdateExposedInput(inp.id, { max: Number(e.target.value) })} /></label>
                      </div>
                    )}
                    {inp.type === 'bool' && (
                      <label className="geo-insp-row">
                        <span>Default</span>
                        <input
                          type="checkbox"
                          checked={Boolean(inp.default)}
                          onChange={(e) => {
                            handleUpdateExposedInput(inp.id, { default: e.target.checked });
                            setGeoInputValue(inp.id, e.target.checked);
                          }}
                        />
                      </label>
                    )}
                    {inp.type === 'color' && (
                      <div className="geo-insp-row">
                        <span>Default</span>
                        <input
                          type="color"
                          value={String(inp.default || '#7aa352')}
                          onChange={(e) => {
                            handleUpdateExposedInput(inp.id, { default: e.target.value });
                            setGeoInputValue(inp.id, e.target.value);
                          }}
                        />
                      </div>
                    )}
                  </div>
                ))}
                <button type="button" className="btn sm" onClick={handleAddExposedInput}>
                  + Add Exposed Input
                </button>
              </div>
            )}

            {sideTab === 'spreadsheet' && (
              <div className="geo-sheet-wrap">
                <div className="geo-sheet-bar">
                  <div className="seg sm">
                    {(['vertices', 'points', 'curves', 'instances'] as GeoSpreadsheetDomain[]).map((d) => (
                      <button key={d} type="button" className={sheetDomain === d ? 'on' : ''} onClick={() => setSheetDomain(d)}>
                        {d[0].toUpperCase() + d.slice(1)}
                      </button>
                    ))}
                  </div>
                  <span className="geo-sheet-count">{spreadsheet.totalCount.toLocaleString()} total</span>
                </div>
                <div className="geo-sheet-scroll">
                  {spreadsheet.rows.length === 0 ? (
                    <div className="empty">No {sheetDomain} in previewed geometry.</div>
                  ) : (
                    <table className="geo-sheet-table">
                      <thead>
                        <tr>
                          {spreadsheet.columns.map((c) => (
                            <th key={c}>{c}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {spreadsheet.rows.map((row, ri) => (
                          <tr key={ri}>
                            {row.map((cell, ci) => (
                              <td key={ci}>{cell}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};

export const GeoNodesView: React.FC = () => (
  <ReactFlowProvider>
    <GeoNodesInner />
  </ReactFlowProvider>
);
