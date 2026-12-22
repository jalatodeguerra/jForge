import { TexAssetSelect, TexCurveWidget, TexGradientWidget } from './TexWidgets';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  reconnectEdge,
  useReactFlow,
  type Connection,
  type Edge,
  type FinalConnectionState,
  type HandleType,
  type NodeTypes,
  type OnBeforeDelete,
  type OnEdgesChange,
  type OnNodesChange,
  type OnReconnect,
  type ReactFlowInstance,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  applyTextureToAsset,
  bakeQuadGrabNode,
  clamp,
  collectStudioImages,
  buildGroupFromSelection,
  createTextureNode,
  DEFAULT_QUAD_PARAMS,
  evaluateTextureGraph,
  loadGroupLibrary,
  removeGroupFromLibrary,
  saveGroupToLibrary,
  exportTexturePack,
  exportGodotMaterial,
  getDefaultParams,
  lib,
  NODE_DEFS,
  renameTexture,
  saveTexture,
  scatterMode,
  splitDataUrlIntoPieces,
  TEXTURE_TEMPLATES,
  schedule,
  ed,
} from '../engine/forgeEngine';
import { clearGeoEvalCache } from '../engine/geo/evaluator';
import type {
  StudioImageItem,
  TextureApplyTarget,
  TextureEvalResult,
  TextureGraphEdge,
  TextureGraphNode,
  TextureGraphRecord,
  TextureNodeCategory,
  TextureNodeType,
  TextureParamDef,
} from '../engine/types';
import { leaveStudioModes, useForgeStore } from '../store/useForgeStore';
import {
  ImageSliceRow,
  TextureNode,
  TextureNodeActionsContext,
  TextureRefSelect,
  type TextureFlowNode,
} from './TextureNode';
import { TexturePreview3D } from './TexturePreview3D';
import { parseCloneStrokes, serializeCloneStrokes } from '../engine/textureGraph';

/** Smallest Image-node crop (fraction of the sheet). Matches the shader and CPU clamps. */
const IMG_MIN_CROP = 0.002;

const nodeTypes: NodeTypes = {
  textureNode: TextureNode,
};

const PALETTE_CATEGORIES: TextureNodeCategory[] = [
  'Foliage',
  'Generator',
  'Filter',
  'Tiling',
  'PBR',
  'Output',
];
const TEMPLATE_NAMES = Object.keys(TEXTURE_TEMPLATES);

type StudioPickerFilter = 'all' | 'pieces' | 'sheets' | 'renders';

function classifyStudioImage(item: StudioImageItem): Exclude<StudioPickerFilter, 'all'> {
  if (item.isPiece || item.category === 'Sprite Pieces') return 'pieces';
  if (item.category === 'Asset Render' || item.id === 'live:render') return 'renders';
  if (
    item.id === 'live:bark' ||
    item.id === 'live:rock' ||
    item.id.includes(':bark') ||
    item.id.includes(':rock') ||
    (item.category === 'Asset Map' &&
      !item.id.endsWith(':grass') &&
      !item.id.endsWith(':leaf') &&
      !item.id.includes(':grass-') &&
      !item.id.includes(':leaf-'))
  ) {
    return 'renders';
  }
  return 'sheets';
}

function decimalsOf(step = 0.01): number {
  const s = String(step);
  const dot = s.indexOf('.');
  return dot >= 0 ? s.length - dot - 1 : 0;
}

function readImageFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        reject(new Error('Empty image data'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Failed to decode image'));
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const maxDim = Math.max(w, h);
        if (maxDim > 2048) {
          const scale = 2048 / maxDim;
          const cw = Math.max(1, Math.round(w * scale));
          const ch = Math.max(1, Math.round(h * scale));
          const canvas = document.createElement('canvas');
          canvas.width = cw;
          canvas.height = ch;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, cw, ch);
            resolve(canvas.toDataURL('image/png'));
            return;
          }
        }
        resolve(rawUrl);
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

function toGraphNodes(nodes: TextureFlowNode[]): TextureGraphNode[] {
  return nodes.map((n) => ({
    id: n.id,
    type: n.type || 'textureNode',
    position: { x: n.position.x, y: n.position.y },
    data: {
      nodeType: n.data.nodeType,
      label: n.data.label,
      params: { ...n.data.params },
      ...(n.data.group ? { group: n.data.group } : {}),
    },
  }));
}

function toGraphEdges(edges: Edge[]): TextureGraphEdge[] {
  return edges.map((e) => ({
    id: e.id,
    source: e.source,
    sourceHandle: e.sourceHandle ?? null,
    target: e.target,
    targetHandle: e.targetHandle ?? null,
  }));
}

function fromRecordNodes(nodes: TextureGraphNode[]): TextureFlowNode[] {
  return nodes.map((n) => ({
    id: n.id,
    type: n.type || 'textureNode',
    position: { x: n.position.x, y: n.position.y },
    data: {
      nodeType: n.data.nodeType,
      label: n.data.label,
      params: { ...n.data.params },
      ...(n.data.group ? { group: n.data.group } : {}),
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

const TextureMakerInner: React.FC = () => {
  const version = useForgeStore((s) => s.version);
  const activeTextureId = useForgeStore((s) => s.activeTextureId);
  const setScreen = useForgeStore((s) => s.setScreen);
  const textureReturn = useForgeStore((s) => s.textureReturn);
  const openNewTextureInMaker = useForgeStore((s) => s.openNewTextureInMaker);

  const rf = useReactFlow<TextureFlowNode, Edge>();
  const { screenToFlowPosition } = rf;
  const rfInstanceRef = useRef<ReactFlowInstance<TextureFlowNode, Edge> | null>(null);
  const flowWrapRef = useRef<HTMLDivElement>(null);

  const record: TextureGraphRecord | undefined = useMemo(() => {
    void version;
    if (activeTextureId && lib.textures.has(activeTextureId)) {
      return lib.textures.get(activeTextureId);
    }
    const first = [...lib.textures.values()].find(
      (t) => (t.projectId || 'default') === lib.projectId
    );
    return first;
  }, [activeTextureId, version]);

  const [nodes, setNodes] = useState<TextureFlowNode[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [evalResult, setEvalResult] = useState<TextureEvalResult | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [previewNodeId, setPreviewNodeId] = useState<string | null>(null);
  const [previewPinned, setPreviewPinned] = useState(false);
  const [compareNodeId, setCompareNodeId] = useState<string | null>(null);
  const [quadEditMode, setQuadEditMode] = useState(false);
  const [quadDrawArmToken, setQuadDrawArmToken] = useState(0);
  const [cloneEditMode, setCloneEditMode] = useState(false);

  const [previewWidth, setPreviewWidth] = useState<number>(380);
  const [resizingPreview, setResizingPreview] = useState(false);

  const [addMenu, setAddMenu] = useState<{
    x: number;
    y: number;
    flowPos: { x: number; y: number };
  } | null>(null);
  const [addMenuSearch, setAddMenuSearch] = useState('');
  const [addMenuCategory, setAddMenuCategory] = useState<TextureNodeCategory | null>(null);
  const [nodeCtxMenu, setNodeCtxMenu] = useState<{
    x: number;
    y: number;
    nodeId: string;
  } | null>(null);

  const [nameDraft, setNameDraft] = useState('');
  // Export resolution and filtering are stored on the texture record
  const exportRes = record?.exportRes ?? 1024;
  const texFilter = record?.filter ?? 'linear';
  const exportResRef = useRef(exportRes);
  exportResRef.current = exportRes;
  const [exporting, setExporting] = useState(false);
  const [applyMenuOpen, setApplyMenuOpen] = useState(false);
  const [applyUseSelected, setApplyUseSelected] = useState(true);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [studioPickerTarget, setStudioPickerTarget] = useState<{
    nodeId: string;
    key: string;
  } | 'new' | null>(null);
  const [studioPickerMode, setStudioPickerMode] = useState<'studio' | 'split'>('studio');
  const [studioPickerFilter, setStudioPickerFilter] = useState<StudioPickerFilter>('all');
  const [studioImages, setStudioImages] = useState<StudioImageItem[]>([]);

  // Revision counters to decouple graph evaluation/saving from UI selection/drag updates
  const [evalTick, setEvalTick] = useState(0);
  const [saveOnlyTick, setSaveOnlyTick] = useState(0);

  const nodesRef = useRef<TextureFlowNode[]>(nodes);
  nodesRef.current = nodes;
  const edgesRef = useRef<Edge[]>(edges);
  edgesRef.current = edges;
  const recordRef = useRef<TextureGraphRecord | undefined>(record);
  recordRef.current = record;

  const evalTimerRef = useRef<number>(0);
  const statusTimerRef = useRef<number>(0);
  const applyMenuRef = useRef<HTMLDivElement>(null);
  const addMenuRef = useRef<HTMLDivElement>(null);
  const addMenuSearchRef = useRef<HTMLInputElement>(null);
  const nodeCtxMenuRef = useRef<HTMLDivElement>(null);
  const loadedIdRef = useRef<string | null>(null);
  const addStaggerRef = useRef(0);
  const studioPickerVersionRef = useRef<number | null>(null);
  const reconnectingEdgeIdRef = useRef<string | null>(null);
  const reconnectSucceededRef = useRef<boolean>(false);

  const flashStatus = useCallback((msg: string) => {
    window.clearTimeout(statusTimerRef.current);
    setStatusText(msg);
    statusTimerRef.current = window.setTimeout(() => {
      setStatusText(null);
    }, 2600);
  }, []);

  // Close Apply dropdown on outside click / Escape
  useEffect(() => {
    if (!applyMenuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (applyMenuRef.current && !applyMenuRef.current.contains(e.target as Node)) {
        setApplyMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setApplyMenuOpen(false);
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [applyMenuOpen]);

  // Close Add Node context menu on outside pointerdown / Escape & auto-focus search
  useEffect(() => {
    if (!addMenu) return;
    window.requestAnimationFrame(() => {
      addMenuSearchRef.current?.focus();
    });
    const onDown = (e: PointerEvent) => {
      if (addMenuRef.current && !addMenuRef.current.contains(e.target as Node)) {
        setAddMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setAddMenu(null);
      }
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [addMenu]);

  // Close Node right-click context menu on outside pointerdown / Escape
  useEffect(() => {
    if (!nodeCtxMenu) return;
    const onDown = (e: PointerEvent) => {
      if (nodeCtxMenuRef.current && !nodeCtxMenuRef.current.contains(e.target as Node)) {
        setNodeCtxMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setNodeCtxMenu(null);
      }
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [nodeCtxMenu]);

  // Close Studio Image Picker on Escape
  useEffect(() => {
    if (!studioPickerTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setStudioPickerTarget(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [studioPickerTarget]);

  // Keep Studio images refreshed if engine version updates while picker modal is open
  useEffect(() => {
    if (!studioPickerTarget) {
      studioPickerVersionRef.current = null;
      return;
    }
    if (studioPickerMode === 'split') return;
    if (studioPickerVersionRef.current === version) return;
    studioPickerVersionRef.current = version;
    setStudioImages((prev) => {
      const next = collectStudioImages({ includeRender: false });
      const existingRender = prev.find((it) => it.id === 'live:render');
      if (existingRender && !next.some((it) => it.id === 'live:render')) {
        const lastLiveIdx = next.reduce(
          (acc, it, i) => (it.category === 'Studio Live' ? i : acc),
          -1
        );
        if (lastLiveIdx >= 0) {
          next.splice(lastLiveIdx + 1, 0, existingRender);
        } else {
          next.unshift(existingRender);
        }
      }
      return next;
    });
  }, [studioPickerTarget, studioPickerMode, version]);

  // Run evaluation + persist helper
  const evaluateAndSaveNow = useCallback(
    (nextNodes: TextureFlowNode[], nextEdges: Edge[], rec: TextureGraphRecord | undefined, persist: boolean) => {
      const gNodes = toGraphNodes(nextNodes);
      const gEdges = toGraphEdges(nextEdges);
      const res = evaluateTextureGraph(gNodes, gEdges, Math.min(256, exportResRef.current), {
        thumbs: true,
        onImageReady: () => setEvalTick((t) => t + 1),
        selfId: rec?.id,
      });
      setEvalResult(res);

      if (persist && rec) {
        const thumb = res.channelDataUrls.albedo || res.channelDataUrls.normal || null;
        saveTexture({
          ...rec,
          nodes: gNodes,
          edges: gEdges,
          thumb,
        });
      }
    },
    []
  );

  const scheduleFitView = useCallback(() => {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const instance = rfInstanceRef.current ?? rf;
        void instance.fitView({ padding: 0.22, duration: 150 });
      });
    });
  }, [rf]);

  // Load texture record when active record changes
  useEffect(() => {
    if (!record) {
      window.clearTimeout(evalTimerRef.current);
      loadedIdRef.current = null;
      setNodes([]);
      setEdges([]);
      setEvalResult(null);
      setNameDraft('');
      setSelectedNodeId(null);
      setPreviewNodeId(null);
      setPreviewPinned(false);
      setCompareNodeId(null);
      setQuadEditMode(false);
      return;
    }

    if (loadedIdRef.current === record.id) {
      return;
    }

    window.clearTimeout(evalTimerRef.current);
    loadedIdRef.current = record.id;
    const initialNodes = fromRecordNodes(record.nodes || []);
    const initialEdges: Edge[] = (record.edges || []).map((e) => ({ ...e }));
    setNodes(initialNodes);
    setEdges(initialEdges);
    setNameDraft(record.name);
    const outNode = initialNodes.find((n) => n.data.nodeType === 'output');
    const initialId = outNode?.id || initialNodes[0]?.id || null;
    setSelectedNodeId(initialId);
    setPreviewNodeId(initialId);
    setPreviewPinned(false);
    setCompareNodeId(null);
    setQuadEditMode(false);

    evaluateAndSaveNow(initialNodes, initialEdges, record, false);
    scheduleFitView();
  }, [record, activeTextureId, evaluateAndSaveNow, scheduleFitView]);

  // Keep nameDraft synced if renamed externally
  useEffect(() => {
    if (record) {
      setNameDraft(record.name);
    }
  }, [record?.name]);

  // Debounced graph evaluation & auto-save on structural / param edits
  useEffect(() => {
    if (evalTick === 0) return;
    window.clearTimeout(evalTimerRef.current);
    evalTimerRef.current = window.setTimeout(() => {
      evaluateAndSaveNow(nodesRef.current, edgesRef.current, recordRef.current, true);
    }, 120);
    return () => {
      window.clearTimeout(evalTimerRef.current);
    };
  }, [evalTick, evaluateAndSaveNow]);

  // Auto-save node positions after drag completes without re-evaluating shaders
  useEffect(() => {
    if (saveOnlyTick === 0) return;
    const rec = recordRef.current;
    if (!rec) return;
    const gNodes = toGraphNodes(nodesRef.current);
    const gEdges = toGraphEdges(edgesRef.current);
    saveTexture({
      ...rec,
      nodes: gNodes,
      edges: gEdges,
    });
  }, [saveOnlyTick]);

  // Flush pending timer on unmount
  useEffect(() => {
    return () => {
      window.clearTimeout(evalTimerRef.current);
      window.clearTimeout(statusTimerRef.current);
    };
  }, []);

  const commitName = useCallback(() => {
    const rec = recordRef.current;
    if (!rec) return;
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      setNameDraft(rec.name);
      return;
    }
    if (trimmed !== rec.name) {
      renameTexture(rec.id, trimmed);
    }
  }, [nameDraft]);

  const onNodesChange: OnNodesChange<TextureFlowNode> = useCallback((changes) => {
    // Protect output node from removal
    const outputIds = new Set(
      nodesRef.current.filter((n) => n.data.nodeType === 'output').map((n) => n.id)
    );
    for (const id of outputIds) {
      const nodeChanges = changes.getForNode(id);
      if (nodeChanges.some((c) => c.type === 'remove')) {
        const filtered = nodeChanges.filter((c) => c.type !== 'remove');
        changes.removeForNode(id);
        for (const c of filtered) changes.add(c);
      }
    }

    const hasStructural =
      changes.getByType('remove').length > 0 || changes.getByType('add').length > 0;
    const hasDragEnd = changes.getByType('position').some((p) => p.dragging === false);

    setNodes((nds) => changes.applyTo(nds));

    if (hasStructural) {
      setEvalTick((t) => t + 1);
    } else if (hasDragEnd) {
      setSaveOnlyTick((t) => t + 1);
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

  const isValidConnection = useCallback((connection: Edge | Connection) => {
    if (!connection.source || !connection.target) return false;
    const activeEdges = reconnectingEdgeIdRef.current
      ? edgesRef.current.filter((e) => e.id !== reconnectingEdgeIdRef.current)
      : edgesRef.current;
    return !wouldCreateCycle(activeEdges, connection.source, connection.target);
  }, []);

  const onConnect = useCallback((connection: Connection) => {
    if (
      !connection.source ||
      !connection.target ||
      wouldCreateCycle(edgesRef.current, connection.source, connection.target)
    ) {
      return;
    }
    setEdges((eds) => {
      if (wouldCreateCycle(eds, connection.source!, connection.target!)) {
        return eds;
      }
      const targetHandle = connection.targetHandle || 'in';
      const cleaned = eds.filter(
        (e) => !(e.target === connection.target && (e.targetHandle || 'in') === targetHandle)
      );
      return addEdge(connection, cleaned);
    });
    setEvalTick((t) => t + 1);
  }, []);

  const onReconnectStart = useCallback((_: React.MouseEvent, edge: Edge) => {
    reconnectingEdgeIdRef.current = edge.id;
    reconnectSucceededRef.current = false;
  }, []);

  const onReconnect: OnReconnect<Edge> = useCallback((oldEdge, newConnection) => {
    if (!newConnection.source || !newConnection.target) return;
    reconnectSucceededRef.current = true;
    setEdges((eds) => {
      const others = eds.filter((e) => e.id !== oldEdge.id);
      if (wouldCreateCycle(others, newConnection.source!, newConnection.target!)) {
        return eds;
      }
      const targetHandle = newConnection.targetHandle || 'in';
      const cleaned = eds.filter(
        (e) =>
          e.id === oldEdge.id ||
          !(e.target === newConnection.target && (e.targetHandle || 'in') === targetHandle)
      );
      return reconnectEdge(oldEdge, newConnection, cleaned);
    });
    setEvalTick((t) => t + 1);
  }, []);

  const onReconnectEnd = useCallback(
    (
      _: MouseEvent | TouchEvent,
      edge: Edge,
      _handleType: HandleType,
      connectionState: FinalConnectionState
    ) => {
      const didReconnect = reconnectSucceededRef.current || Boolean(connectionState?.isValid);
      // isValid is false when the drop landed on a handle that refused the edge (e.g. a cycle):
      // keep the edge then. Only a drop on empty canvas (isValid null) removes it.
      const droppedOnRejectedHandle = connectionState?.isValid === false;
      reconnectingEdgeIdRef.current = null;
      reconnectSucceededRef.current = false;
      if (!didReconnect && !droppedOnRejectedHandle) {
        setEdges((eds) => eds.filter((e) => e.id !== edge.id));
        setEvalTick((t) => t + 1);
      }
    },
    []
  );

  const onBeforeDelete: OnBeforeDelete<TextureFlowNode, Edge> = useCallback(
    async ({ nodes: delNodes, edges: delEdges }) => {
      const outputIds = new Set(delNodes.filter((n) => n.data.nodeType === 'output').map((n) => n.id));
      const allowedNodes = delNodes.filter((n) => !outputIds.has(n.id));
      const goingIds = new Set(allowedNodes.map((n) => n.id));
      // The output node is never deleted, so React Flow's "connected edges" of it must not go either,
      // unless the edge itself was selected or its other end is being deleted.
      const allowedEdges = delEdges.filter((e) => {
        const toOut = outputIds.has(e.target);
        const fromOut = outputIds.has(e.source);
        if (!toOut && !fromOut) return true;
        if (e.selected) return true;
        return goingIds.has(toOut ? e.source : e.target);
      });
      if (allowedNodes.length === 0 && allowedEdges.length === 0) return false;
      return { nodes: allowedNodes, edges: allowedEdges };
    },
    []
  );

  const hasOutputNode = useMemo(
    () => nodes.some((n) => n.data.nodeType === 'output'),
    [nodes]
  );

  const addNodeAt = useCallback(
    (
      nodeType: TextureNodeType,
      flowPos?: { x: number; y: number },
      paramOverrides?: Record<string, number | string>
    ) => {
      if (nodeType === 'output' && nodesRef.current.some((n) => n.data.nodeType === 'output')) {
        flashStatus('PBR Output node is already in the graph');
        return;
      }

      let pos = flowPos;
      if (!pos) {
        const rect = flowWrapRef.current?.getBoundingClientRect();
        if (rect) {
          const offset = (addStaggerRef.current % 6) * 22;
          addStaggerRef.current += 1;
          pos = screenToFlowPosition({
            x: rect.left + rect.width * 0.5 - 80 + offset,
            y: rect.top + rect.height * 0.5 - 60 + offset,
          });
        } else {
          pos = { x: 240, y: 180 };
        }
      }

      const created = createTextureNode(nodeType, pos, paramOverrides);
      const flowNode: TextureFlowNode = {
        id: created.id,
        type: 'textureNode',
        position: created.position,
        data: { ...created.data },
        selected: true,
      };
      setNodes((nds) => [...nds.map((n) => ({ ...n, selected: false })), flowNode]);
      setSelectedNodeId(flowNode.id);
      if (!previewPinned) {
        setPreviewNodeId(flowNode.id);
      }
      setEvalTick((t) => t + 1);
    },
    [screenToFlowPosition, flashStatus, previewPinned]
  );

  const openAddMenuAt = useCallback(
    (clientX: number, clientY: number) => {
      const clampedX = clamp(clientX, 8, Math.max(8, window.innerWidth - 236));
      const clampedY = clamp(clientY, 8, Math.max(8, window.innerHeight - 280));
      const flowPos = screenToFlowPosition({ x: clientX, y: clientY });
      setNodeCtxMenu(null);
      setAddMenu({ x: clampedX, y: clampedY, flowPos });
      setAddMenuSearch('');
      setAddMenuCategory(null);
    },
    [screenToFlowPosition]
  );

  const openAddMenuCentered = useCallback(() => {
    const rect = flowWrapRef.current?.getBoundingClientRect();
    const cx = rect ? rect.left + rect.width * 0.5 : window.innerWidth * 0.5;
    const cy = rect ? rect.top + rect.height * 0.5 : window.innerHeight * 0.5;
    openAddMenuAt(cx, cy);
  }, [openAddMenuAt]);

  // Open Add Node menu on Shift+A when not typing in a form field
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!recordRef.current || studioPickerTarget) return;
      if (e.key.toLowerCase() !== 'a' || !e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      openAddMenuCentered();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openAddMenuCentered, studioPickerTarget]);

  const handlePreviewResizeStart = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      const startX = e.clientX;
      const startW = previewWidth;
      setResizingPreview(true);
      const prevCursor = document.body.style.cursor;
      const prevUserSelect = document.body.style.userSelect;
      document.body.style.cursor = 'ew-resize';
      document.body.style.userSelect = 'none';

      const onMove = (ev: PointerEvent) => {
        const nextW = clamp(startW + (ev.clientX - startX), 260, 720);
        setPreviewWidth(nextW);
      };
      const onUp = () => {
        setResizingPreview(false);
        document.body.style.cursor = prevCursor;
        document.body.style.userSelect = prevUserSelect;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [previewWidth]
  );

  /* ---- node groups */
  const [groupLib, setGroupLib] = useState(loadGroupLibrary);
  const [groupMenuOpen, setGroupMenuOpen] = useState(false);
  const selectedGroupNode = nodes.find((n) => n.selected && n.data.nodeType === 'group' && n.data.group);
  const selectedInnerCount = nodes.filter((n) => n.selected && n.data.nodeType !== 'output').length;

  const commitGraph = useCallback(
    (nextNodes: TextureFlowNode[], nextEdges: Edge[]) => {
      window.clearTimeout(evalTimerRef.current);
      setNodes(nextNodes);
      setEdges(nextEdges);
      const rec = recordRef.current;
      if (rec) evaluateAndSaveNow(nextNodes, nextEdges, rec, true);
    },
    [evaluateAndSaveNow]
  );

  const handleGroupSelected = useCallback(() => {
    const cur = nodesRef.current;
    const sel = new Set(cur.filter((n) => n.selected && n.data.nodeType !== 'output').map((n) => n.id));
    if (!sel.size) return;
    const built = buildGroupFromSelection(toGraphNodes(cur), toGraphEdges(edgesRef.current), sel, 'Group ' + (cur.filter((n) => n.data.nodeType === 'group').length + 1));
    if (!built) return;
    const pts = cur.filter((n) => sel.has(n.id));
    const cx = pts.reduce((a, n) => a + n.position.x, 0) / pts.length;
    const cy = pts.reduce((a, n) => a + n.position.y, 0) / pts.length;
    const gn = createTextureNode('group', { x: cx, y: cy });
    const flowNode: TextureFlowNode = {
      id: gn.id,
      type: 'textureNode',
      position: gn.position,
      selected: true,
      data: { nodeType: 'group', label: built.def.name, params: {}, group: built.def },
    };
    const keptEdges = edgesRef.current.filter((e) => !sel.has(e.source) && !sel.has(e.target));
    const rewired: Edge[] = [
      ...built.inEdges.map((e) => ({ id: `e_${e.source}_${e.sourceHandle || 'out'}__${gn.id}_in${e.slot}`, source: e.source, sourceHandle: e.sourceHandle ?? null, target: gn.id, targetHandle: `in${e.slot}` })),
      ...built.outEdges.map((e) => ({ id: `e_${gn.id}_out${e.slot}__${e.target}_${e.targetHandle || 'in'}`, source: gn.id, sourceHandle: `out${e.slot}`, target: e.target, targetHandle: e.targetHandle ?? null })),
    ];
    commitGraph([...cur.filter((n) => !sel.has(n.id)).map((n) => ({ ...n, selected: false })), flowNode], [...keptEdges, ...rewired]);
    setSelectedNodeId(gn.id);
    flashStatus(`Grouped ${sel.size} nodes`);
  }, [commitGraph, flashStatus]);

  const handleUngroup = useCallback(() => {
    const cur = nodesRef.current;
    const gnode = cur.find((n) => n.selected && n.data.nodeType === 'group' && n.data.group);
    const g = gnode?.data.group;
    if (!gnode || !g) return;
    const pre = gnode.id + '~';
    const mx = g.nodes.reduce((a, n) => a + n.position.x, 0) / g.nodes.length;
    const my = g.nodes.reduce((a, n) => a + n.position.y, 0) / g.nodes.length;
    const inner: TextureFlowNode[] = g.nodes.map((n) => ({
      id: pre + n.id,
      type: 'textureNode',
      position: { x: gnode.position.x + n.position.x - mx, y: gnode.position.y + n.position.y - my },
      data: { nodeType: n.data.nodeType, label: n.data.label, params: { ...n.data.params }, ...(n.data.group ? { group: n.data.group } : {}) },
    }));
    const innerEdges: Edge[] = g.edges.map((e) => ({ ...e, id: pre + e.id, source: pre + e.source, target: pre + e.target }));
    const outer: Edge[] = [];
    for (const e of edgesRef.current) {
      if (e.target === gnode.id) {
        const inp = g.inputs[parseInt(String(e.targetHandle || '').replace(/^in/, ''), 10)];
        if (inp) outer.push({ ...e, id: e.id + '@u', target: pre + inp.nodeId, targetHandle: inp.port });
      } else if (e.source === gnode.id) {
        const o = g.outputs[parseInt(String(e.sourceHandle || 'out0').replace(/^out/, ''), 10) || 0] || g.outputs[0];
        if (o) outer.push({ ...e, id: e.id + '@u', source: pre + o.nodeId, sourceHandle: o.port });
      } else outer.push(e);
    }
    commitGraph([...cur.filter((n) => n.id !== gnode.id).map((n) => ({ ...n, selected: false })), ...inner.map((n) => ({ ...n, selected: true }))], [...outer, ...innerEdges]);
    flashStatus(`Ungrouped "${g.name}"`);
  }, [commitGraph, flashStatus]);

  const handleSaveGroupToLibrary = useCallback(() => {
    const g = nodesRef.current.find((n) => n.selected && n.data.nodeType === 'group')?.data.group;
    if (!g) return;
    saveGroupToLibrary(g);
    setGroupLib(loadGroupLibrary());
    flashStatus(`Saved "${g.name}" to your group library`);
  }, [flashStatus]);

  const handleInsertGroup = useCallback(
    (defId: string) => {
      const def = groupLib.find((g) => g.id === defId);
      if (!def) return;
      setGroupMenuOpen(false);
      const copy = JSON.parse(JSON.stringify(def));
      copy.id = 'grp_' + Math.random().toString(36).slice(2, 9);
      const rect = flowWrapRef.current?.getBoundingClientRect();
      const pos = rect ? screenToFlowPosition({ x: rect.left + rect.width * 0.5 - 80, y: rect.top + rect.height * 0.5 - 60 }) : { x: 240, y: 180 };
      const gn = createTextureNode('group', pos);
      const flowNode: TextureFlowNode = { id: gn.id, type: 'textureNode', position: pos, selected: true, data: { nodeType: 'group', label: copy.name, params: {}, group: copy } };
      commitGraph([...nodesRef.current.map((n) => ({ ...n, selected: false })), flowNode], edgesRef.current);
      setSelectedNodeId(gn.id);
    },
    [groupLib, commitGraph, screenToFlowPosition]
  );

  const handleLoadTemplate = useCallback(
    (templateKey: string) => {
      const tpl = TEXTURE_TEMPLATES[templateKey];
      const rec = recordRef.current;
      if (!tpl || !rec) return;
      const { nodes: tplNodes, edges: tplEdges } = tpl();
      const nextNodes = fromRecordNodes(tplNodes);
      const nextEdges: Edge[] = tplEdges.map((e) => ({ ...e }));

      window.clearTimeout(evalTimerRef.current);
      setNodes(nextNodes);
      setEdges(nextEdges);
      const outNode = nextNodes.find((n) => n.data.nodeType === 'output');
      const initialId = outNode?.id || nextNodes[0]?.id || null;
      setSelectedNodeId(initialId);
      setPreviewNodeId(initialId);
      setPreviewPinned(false);
      setCompareNodeId(null);
      setQuadEditMode(false);

      const currentName = (rec.name || '').trim();
      const shouldAutoRename =
        currentName === '' ||
        currentName === 'New Texture' ||
        currentName === 'New texture' ||
        TEMPLATE_NAMES.includes(currentName);
      const nextRec = shouldAutoRename ? { ...rec, name: templateKey } : rec;
      if (shouldAutoRename) {
        setNameDraft(templateKey);
      }

      evaluateAndSaveNow(nextNodes, nextEdges, nextRec, true);
      flashStatus(`Loaded "${templateKey}" template`);
      scheduleFitView();
    },
    [evaluateAndSaveNow, flashStatus, scheduleFitView]
  );

  const handleParamChange = useCallback(
    (nodeId: string, key: string, value: number | string) => {
      setNodes((nds) =>
        nds.map((n) => {
          if (n.id !== nodeId) return n;
          const nextParams: Record<string, number | string> = {
            ...n.data.params,
            [key]: value,
          };
          if (n.data.nodeType === 'levels' && typeof value === 'number') {
            if (key === 'inMin') {
              const inMax = Number(nextParams.inMax ?? 1);
              nextParams.inMin = Number(clamp(Math.min(value, inMax - 0.01), 0, 0.95).toFixed(2));
            } else if (key === 'inMax') {
              const inMin = Number(nextParams.inMin ?? 0);
              nextParams.inMax = Number(clamp(Math.max(value, inMin + 0.01), 0.05, 1).toFixed(2));
            }
          } else if (n.data.nodeType === 'image') {
            if (key === 'src') {
              const prevSrc = String(n.data.params?.src ?? '');
              if (String(value) === '' || String(value) !== prevSrc) {
                nextParams.cropX = 0;
                nextParams.cropY = 0;
                nextParams.cropW = 1;
                nextParams.cropH = 1;
              }
            } else if (typeof value === 'number') {
              if (key === 'cropX') {
                const cx = clamp(value, 0, 1 - IMG_MIN_CROP);
                const rawCw = Number(nextParams.cropW ?? 1);
                nextParams.cropX = cx;
                nextParams.cropW = clamp(Number.isFinite(rawCw) ? rawCw : 1, IMG_MIN_CROP, 1 - cx);
              } else if (key === 'cropY') {
                const cy = clamp(value, 0, 1 - IMG_MIN_CROP);
                const rawCh = Number(nextParams.cropH ?? 1);
                nextParams.cropY = cy;
                nextParams.cropH = clamp(Number.isFinite(rawCh) ? rawCh : 1, IMG_MIN_CROP, 1 - cy);
              } else if (key === 'cropW') {
                const rawCx = Number(nextParams.cropX ?? 0);
                const cx = clamp(Number.isFinite(rawCx) ? rawCx : 0, 0, 1 - IMG_MIN_CROP);
                nextParams.cropX = cx;
                nextParams.cropW = clamp(value, IMG_MIN_CROP, 1 - cx);
              } else if (key === 'cropH') {
                const rawCy = Number(nextParams.cropY ?? 0);
                const cy = clamp(Number.isFinite(rawCy) ? rawCy : 0, 0, 1 - IMG_MIN_CROP);
                nextParams.cropY = cy;
                nextParams.cropH = clamp(value, IMG_MIN_CROP, 1 - cy);
              }
            }
          } else if (n.data.nodeType === 'quad_grab') {
            if (key === 'src') {
              const prevSrc = String(n.data.params?.src ?? '');
              if (String(value) === '' || String(value) !== prevSrc) {
                Object.assign(nextParams, DEFAULT_QUAD_PARAMS);
              }
            } else if (
              typeof value === 'number' &&
              ['p0x', 'p0y', 'p1x', 'p1y', 'p2x', 'p2y', 'p3x', 'p3y'].includes(key)
            ) {
              nextParams[key] = clamp(Number.isFinite(value) ? value : 0, 0, 1);
            }
          }
          return {
            ...n,
            data: {
              ...n.data,
              params: nextParams,
            },
          };
        })
      );
      setEvalTick((t) => t + 1);
    },
    []
  );

  const handleBatchParamChange = useCallback(
    (nodeId: string, patch: Record<string, number | string>) => {
      setNodes((nds) =>
        nds.map((n) => {
          if (n.id !== nodeId) return n;
          const nextParams: Record<string, number | string> = {
            ...n.data.params,
            ...patch,
          };
          if (n.data.nodeType === 'image') {
            const rawCx = Number(nextParams.cropX ?? 0);
            const rawCy = Number(nextParams.cropY ?? 0);
            const rawCw = Number(nextParams.cropW ?? 1);
            const rawCh = Number(nextParams.cropH ?? 1);
            // Slices can be a few pixels wide on a big sheet; keep them exact so the piece list matches.
            const cx = clamp(Number.isFinite(rawCx) ? rawCx : 0, 0, 1 - IMG_MIN_CROP);
            const cy = clamp(Number.isFinite(rawCy) ? rawCy : 0, 0, 1 - IMG_MIN_CROP);
            const cw = clamp(Number.isFinite(rawCw) ? rawCw : 1, IMG_MIN_CROP, 1 - cx);
            const ch = clamp(Number.isFinite(rawCh) ? rawCh : 1, IMG_MIN_CROP, 1 - cy);
            nextParams.cropX = cx;
            nextParams.cropY = cy;
            nextParams.cropW = cw;
            nextParams.cropH = ch;
          } else if (n.data.nodeType === 'quad_grab') {
            for (const pk of ['p0x', 'p0y', 'p1x', 'p1y', 'p2x', 'p2y', 'p3x', 'p3y'] as const) {
              if (pk in patch) {
                const raw = Number(nextParams[pk]);
                nextParams[pk] = clamp(Number.isFinite(raw) ? raw : DEFAULT_QUAD_PARAMS[pk], 0, 1);
              }
            }
          }
          return {
            ...n,
            data: {
              ...n.data,
              params: nextParams,
            },
          };
        })
      );
      setEvalTick((t) => t + 1);
    },
    []
  );

  const handleUploadImage = useCallback(
    async (nodeId: string, key: string, file: File) => {
      try {
        const dataUrl = await readImageFileAsDataUrl(file);
        const target = nodesRef.current.find((n) => n.id === nodeId);
        if (target?.data.nodeType === 'quad_grab') {
          handleBatchParamChange(nodeId, {
            [key]: dataUrl,
            ...DEFAULT_QUAD_PARAMS,
          });
          setSelectedNodeId(nodeId);
          setPreviewNodeId(nodeId);
          setPreviewPinned(false);
          setQuadEditMode(true);
          setQuadDrawArmToken((v) => v + 1);
          flashStatus(`Loaded "${file.name}" — click 4 corners in Preview`);
        } else {
          handleBatchParamChange(nodeId, {
            [key]: dataUrl,
            cropX: 0,
            cropY: 0,
            cropW: 1,
            cropH: 1,
          });
          flashStatus(`Loaded "${file.name}"`);
        }
      } catch {
        flashStatus('Failed to load image file');
      }
    },
    [handleBatchParamChange, flashStatus]
  );

  const openStudioPicker = useCallback((target: { nodeId: string; key: string } | 'new') => {
    studioPickerVersionRef.current = useForgeStore.getState().version;
    setStudioPickerMode('studio');
    setStudioPickerFilter('all');
    setStudioImages(collectStudioImages({ includeRender: true }));
    setStudioPickerTarget(target);
  }, []);

  const handleSplitNodeImage = useCallback(
    async (nodeId: string, key: string, src: string) => {
      if (!src) return;
      try {
        const pieces = await splitDataUrlIntoPieces(src);
        if (pieces.length === 0) {
          flashStatus('No sprite pieces detected in image');
          return;
        }
        setStudioPickerMode('split');
        setStudioPickerFilter('all');
        setStudioImages(pieces);
        setStudioPickerTarget({ nodeId, key });
        flashStatus(
          pieces.length === 1
            ? 'Detected 1 sprite piece'
            : `Split into ${pieces.length} sprite pieces`
        );
      } catch {
        flashStatus('Failed to split spritesheet');
      }
    },
    [flashStatus]
  );

  const handleAddAllSplitPieces = useCallback(() => {
    const pieces = studioImages.filter((it) => it.category === 'Sprite Pieces');
    if (pieces.length === 0) return;
    const targetNodeId =
      studioPickerTarget && studioPickerTarget !== 'new' ? studioPickerTarget.nodeId : null;
    const sourceNode = targetNodeId
      ? nodesRef.current.find((n) => n.id === targetNodeId)
      : undefined;
    let basePos: { x: number; y: number };
    if (sourceNode) {
      basePos = { x: sourceNode.position.x + 240, y: sourceNode.position.y };
    } else {
      const rect = flowWrapRef.current?.getBoundingClientRect();
      basePos = rect
        ? screenToFlowPosition({
            x: rect.left + rect.width * 0.5 - 80,
            y: rect.top + rect.height * 0.5 - 60,
          })
        : { x: 240, y: 180 };
    }
    const cols = Math.min(4, Math.max(1, Math.ceil(Math.sqrt(pieces.length))));
    const createdFlowNodes: TextureFlowNode[] = pieces.map((piece, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const pos = { x: basePos.x + col * 220, y: basePos.y + row * 240 };
      const created = createTextureNode('image', pos, { src: piece.dataUrl });
      return {
        id: created.id,
        type: 'textureNode',
        position: created.position,
        data: {
          ...created.data,
          label: piece.label,
        },
        selected: idx === 0,
      };
    });
    setNodes((nds) => [
      ...nds.map((n) => ({ ...n, selected: false })),
      ...createdFlowNodes,
    ]);
    const firstId = createdFlowNodes[0]?.id ?? null;
    setSelectedNodeId(firstId);
    if (!previewPinned) {
      setPreviewNodeId(firstId);
    }
    setEvalTick((t) => t + 1);
    setStudioPickerTarget(null);
    flashStatus(`Added ${createdFlowNodes.length} Image nodes from split pieces`);
  }, [studioImages, studioPickerTarget, screenToFlowPosition, flashStatus, previewPinned]);

  const handlePickStudioImage = useCallback(
    (item: StudioImageItem) => {
      if (!studioPickerTarget) return;
      if (studioPickerTarget === 'new') {
        addNodeAt('image', undefined, { src: item.dataUrl });
        flashStatus(`Added Image node from "${item.label}"`);
      } else {
        const target = nodesRef.current.find((n) => n.id === studioPickerTarget.nodeId);
        if (target?.data.nodeType === 'quad_grab') {
          handleBatchParamChange(studioPickerTarget.nodeId, {
            [studioPickerTarget.key]: item.dataUrl,
            ...DEFAULT_QUAD_PARAMS,
          });
          setSelectedNodeId(studioPickerTarget.nodeId);
          setPreviewNodeId(studioPickerTarget.nodeId);
          setPreviewPinned(false);
          setQuadEditMode(true);
          setQuadDrawArmToken((v) => v + 1);
          flashStatus(`Loaded "${item.label}" — click 4 corners in Preview`);
        } else {
          handleBatchParamChange(studioPickerTarget.nodeId, {
            [studioPickerTarget.key]: item.dataUrl,
            cropX: 0,
            cropY: 0,
            cropW: 1,
            cropH: 1,
          });
          flashStatus(`Loaded "${item.label}"`);
        }
      }
      setStudioPickerTarget(null);
    },
    [studioPickerTarget, addNodeAt, handleBatchParamChange, flashStatus]
  );

  const handlePickQuad = useCallback((nodeId: string, draw = false) => {
    setSelectedNodeId(nodeId);
    setPreviewNodeId(nodeId);
    setPreviewPinned(false);
    setQuadEditMode(true);
    if (draw) {
      setQuadDrawArmToken((v) => v + 1);
    }
  }, []);

  const handleBakeQuadGrab = useCallback(
    async (nodeId: string, replace = false) => {
      const node = nodesRef.current.find((n) => n.id === nodeId);
      if (!node || node.data.nodeType !== 'quad_grab') return;
      const src = String(node.data.params?.src ?? '');
      if (!src) {
        flashStatus('Load an image before baking');
        return;
      }
      const bakeSize = Math.max(64, exportResRef.current);
      try {
        const dataUrl = await bakeQuadGrabNode(toGraphNodes([node])[0], bakeSize);
        if (!dataUrl) {
          flashStatus('Failed to bake Quad Grab');
          return;
        }
        const baseLabel = node.data.label || 'Quad Grab';
        if (replace) {
          setNodes((nds) =>
            nds.map((n) =>
              n.id !== nodeId
                ? n
                : {
                    ...n,
                    data: {
                      nodeType: 'image',
                      label: baseLabel === 'Quad Grab' ? 'Image (Baked)' : baseLabel,
                      params: {
                        ...getDefaultParams('image'),
                        src: dataUrl,
                        fit: 'stretch',
                        channel: 'rgb',
                      },
                    },
                  }
            )
          );
          setQuadEditMode(false);
          setEvalTick((t) => t + 1);
          flashStatus(`Baked & replaced (${bakeSize}×${bakeSize})`);
        } else {
          const created = createTextureNode(
            'image',
            { x: node.position.x + 240, y: node.position.y },
            { src: dataUrl, fit: 'stretch', channel: 'rgb' }
          );
          const flowNode: TextureFlowNode = {
            id: created.id,
            type: 'textureNode',
            position: created.position,
            data: {
              ...created.data,
              label: `${baseLabel} (Baked)`,
            },
            selected: true,
          };
          setNodes((nds) => [...nds.map((n) => ({ ...n, selected: false })), flowNode]);
          setSelectedNodeId(flowNode.id);
          if (!previewPinned) {
            setPreviewNodeId(flowNode.id);
          }
          setQuadEditMode(false);
          setEvalTick((t) => t + 1);
          flashStatus(`Baked ${bakeSize}×${bakeSize} Image node`);
        }
      } catch {
        flashStatus('Failed to bake Quad Grab');
      }
    },
    [flashStatus, previewPinned]
  );

  const openStudioPickerForNode = useCallback(
    (nodeId: string, key: string) => {
      openStudioPicker({ nodeId, key });
    },
    [openStudioPicker]
  );

  const nodeActions = useMemo(
    () => ({
      onParamChange: handleParamChange,
      onBatchParamChange: handleBatchParamChange,
      onUploadImage: (nodeId: string, key: string, file: File) => {
        void handleUploadImage(nodeId, key, file);
      },
      onOpenStudioImagePicker: openStudioPickerForNode,
      onSplitNodeImage: (nodeId: string, key: string, src: string) => {
        void handleSplitNodeImage(nodeId, key, src);
      },
      onPickQuad: handlePickQuad,
      onBakeQuadGrab: (nodeId: string, replace = false) => {
        void handleBakeQuadGrab(nodeId, replace);
      },
    }),
    [
      handleParamChange,
      handleBatchParamChange,
      handleUploadImage,
      openStudioPickerForNode,
      handleSplitNodeImage,
      handlePickQuad,
      handleBakeQuadGrab,
    ]
  );

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) || null,
    [nodes, selectedNodeId]
  );

  const previewNode = useMemo(() => {
    if (previewNodeId) {
      const found = nodes.find((n) => n.id === previewNodeId);
      if (found) return found;
    }
    return nodes.find((n) => n.data.nodeType === 'output') || nodes[0] || null;
  }, [nodes, previewNodeId]);

  const compareNode = useMemo(() => {
    if (!compareNodeId) return null;
    const direct = nodes.find((n) => n.id === compareNodeId);
    if (direct) return direct;
    if (compareNodeId === 'output') {
      return nodes.find((n) => n.data.nodeType === 'output') || null;
    }
    return null;
  }, [nodes, compareNodeId]);

  useEffect(() => {
    if (compareNodeId && !compareNode) {
      setCompareNodeId(null);
    }
  }, [compareNodeId, compareNode]);

  useEffect(() => {
    if (
      quadEditMode &&
      (!previewNode ||
        previewNode.data.nodeType !== 'quad_grab' ||
        !previewNode.data.params?.src)
    ) {
      setQuadEditMode(false);
    }
  }, [quadEditMode, previewNode]);

  useEffect(() => {
    if (cloneEditMode && (!previewNode || previewNode.data.nodeType !== 'clone_stamp')) {
      setCloneEditMode(false);
    }
  }, [cloneEditMode, previewNode]);

  const handleApplyToAsset = useCallback(
    async (target: TextureApplyTarget) => {
      setApplyMenuOpen(false);
      const rec = recordRef.current;
      if (!rec) return;
      window.clearTimeout(evalTimerRef.current);
      evaluateAndSaveNow(nodesRef.current, edgesRef.current, rec, true);
      const useSelected =
        applyUseSelected && previewNode && previewNode.data.nodeType !== 'output';
      const opts = useSelected ? { nodeId: previewNode.id } : undefined;
      const ok = await applyTextureToAsset(rec.id, target, opts);
      if (ok) {
        const labels: Record<TextureApplyTarget, string> = {
          leaf: 'Foliage / Leaf Sheet',
          grass: 'Grass Sheet',
          clump: 'Clump Source',
          card: 'Single Card',
          bark: 'Bark (PBR)',
          rock: 'Rock (PBR)',
          ground: 'Scatter Ground (PBR)',
          core: 'Canopy Core (PBR)',
          snow: 'Snow (PBR)',
          fruit: 'Fruit / Blossom (PBR)',
          moss: 'Rock Moss (PBR)',
        };
        flashStatus(
          target === 'ground'
            ? `Applied as ${labels[target]}`
            : `Applied as ${labels[target]} to active asset`
        );
      }
    },
    [applyUseSelected, previewNode, evaluateAndSaveNow, flashStatus]
  );

  const updateTexSettings = useCallback((patch: Partial<Pick<TextureGraphRecord, 'exportRes' | 'filter'>>) => {
    const rec = recordRef.current;
    if (!rec) return;
    window.clearTimeout(evalTimerRef.current);
    const next = saveTexture({ ...rec, ...patch, nodes: toGraphNodes(nodesRef.current), edges: toGraphEdges(edgesRef.current) });
    recordRef.current = next;
    if (patch.exportRes != null) {
      exportResRef.current = patch.exportRes;
      setEvalTick((t) => t + 1);
    }
  }, []);

  const handleExport = useCallback(async (godot = false) => {
    const rec = recordRef.current;
    if (!rec || exporting) return;
    setExporting(true);
    try {
      window.clearTimeout(evalTimerRef.current);
      const gNodes = toGraphNodes(nodesRef.current);
      const gEdges = toGraphEdges(edgesRef.current);
      const updatedRec = saveTexture({ ...rec, nodes: gNodes, edges: gEdges });
      if (godot) {
        await exportGodotMaterial(updatedRec, exportRes);
        flashStatus(`Exported ${exportRes}px Godot material`);
      } else {
        await exportTexturePack(updatedRec, exportRes);
        flashStatus(`Exported ${exportRes}px PBR pack`);
      }
    } catch (err) {
      console.error('Texture export failed', err);
      flashStatus(`Export failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setExporting(false);
    }
  }, [exporting, exportRes, flashStatus]);

  const handleBackToProject = useCallback(() => {
    const rec = recordRef.current;
    if (rec) {
      window.clearTimeout(evalTimerRef.current);
      evaluateAndSaveNow(nodesRef.current, edgesRef.current, rec, true);
    }
    const back = useForgeStore.getState().textureReturn;
    if (back && back.assetId === (ed.id || '')) {
      // The asset is still loaded; only its material changed
      clearGeoEvalCache();
      setScreen('studio');
      // Saves, so the thumbnail and live sync pick up the new material
      schedule();
      return;
    }
    leaveStudioModes();
    setScreen('project');
  }, [evaluateAndSaveNow, setScreen]);

  const displayNodes = useMemo(
    () =>
      nodes.map((n) => ({
        ...n,
        data: { ...n.data, thumb: evalResult?.nodeThumbs?.[n.id] },
      })),
    [nodes, evalResult]
  );

  const visibleStudioImages = useMemo(() => {
    if (studioPickerFilter === 'all') return studioImages;
    return studioImages.filter((it) => classifyStudioImage(it) === studioPickerFilter);
  }, [studioImages, studioPickerFilter]);

  const splitPieceCount = useMemo(
    () => studioImages.filter((it) => it.category === 'Sprite Pieces').length,
    [studioImages]
  );

  const nodesByCategory = useMemo(() => {
    const grouped: Record<TextureNodeCategory, typeof NODE_DEFS[TextureNodeType][]> = {
      Generator: [],
      Foliage: [],
      Filter: [],
      Tiling: [],
      PBR: [],
      Output: [],
    };
    for (const def of Object.values(NODE_DEFS)) {
      if (def.type === 'group') continue;
      grouped[def.category].push(def);
    }
    return grouped;
  }, []);

  const addMenuSearchMatches = useMemo(() => {
    const q = addMenuSearch.trim().toLowerCase();
    if (!q) return [];
    return Object.values(NODE_DEFS).filter(
      (def) =>
        def.type !== 'group' &&
        (def.label.toLowerCase().includes(q) ||
        def.type.toLowerCase().includes(q) ||
        def.category.toLowerCase().includes(q))
    );
  }, [addMenuSearch]);

  if (!record) {
    return (
      <div className="screen-texture-empty">
        <div className="empty">
          <p>No texture graph selected.</p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 12 }}>
            <button type="button" className="btn sm" onClick={() => setScreen('project')}>
              ← Project
            </button>
            <button
              type="button"
              className="btn sm accent"
              onClick={() => openNewTextureInMaker('Oak Bark')}
            >
              + New Texture
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`screen-texture${texFilter === 'nearest' ? ' tex-nearest' : ''}`}>
      <header className="tex-top">
        <button type="button" className="btn sm ghost" onClick={handleBackToProject}>
          ← {textureReturn?.name || 'Project'}
        </button>

        <input
          type="text"
          className="tex-name-input"
          aria-label="Texture name"
          value={nameDraft}
          spellCheck={false}
          onChange={(e) => setNameDraft(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.currentTarget.blur();
            } else if (e.key === 'Escape') {
              setNameDraft(record.name);
              e.currentTarget.blur();
            }
          }}
        />

        {statusText && <span className="tex-status">{statusText}</span>}

        <div className="grow" />

        <button
          type="button"
          className="btn sm"
          title="Add a node at canvas center (or right-click / Shift+A)"
          onClick={openAddMenuCentered}
        >
          + Add Node
        </button>

        <button
          type="button"
          className="btn sm"
          title="Import a Studio render or asset map into a new Image node"
          onClick={() => openStudioPicker('new')}
        >
          From Studio
        </button>

        <div className="tex-top-group">
          <label className="tex-top-lbl" htmlFor="tex-template-select">
            Template
          </label>
          <div className="sel-wrap tex-sel-wrap">
            <select
              id="tex-template-select"
              value=""
              aria-label="Load texture template"
              onChange={(e) => {
                if (e.target.value) {
                  handleLoadTemplate(e.target.value);
                }
              }}
            >
              <option value="" disabled>
                Load template…
              </option>
              {TEMPLATE_NAMES.map((tpl) => (
                <option key={tpl} value={tpl}>
                  {tpl}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="tex-apply-wrap" ref={applyMenuRef}>
          <button
            type="button"
            className="btn sm"
            aria-haspopup="menu"
            aria-expanded={applyMenuOpen}
            onClick={() => setApplyMenuOpen((v) => !v)}
          >
            Apply to Asset ▾
          </button>
          {applyMenuOpen && (
            <div className="menu tex-apply-menu" role="menu">
              {previewNode && previewNode.data.nodeType !== 'output' && (
                <div className="tex-apply-source">
                  <span className="tex-apply-source-lbl">Use:</span>
                  <div className="seg sm" role="group" aria-label="Texture source">
                    <button
                      type="button"
                      className={applyUseSelected ? 'on' : ''}
                      title={`Use node: ${previewNode.data.label || NODE_DEFS[previewNode.data.nodeType]?.label}`}
                      onClick={() => setApplyUseSelected(true)}
                    >
                      Node: {previewNode.data.label || NODE_DEFS[previewNode.data.nodeType]?.label}
                    </button>
                    <button
                      type="button"
                      className={!applyUseSelected ? 'on' : ''}
                      onClick={() => setApplyUseSelected(false)}
                    >
                      PBR Output
                    </button>
                  </div>
                </div>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleApplyToAsset('leaf')}
              >
                Apply as Foliage / Leaf Sheet
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleApplyToAsset('grass')}
              >
                Apply as Grass Sheet
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleApplyToAsset('clump')}
              >
                Apply as Clump Source
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleApplyToAsset('card')}
              >
                Apply as Single Card
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleApplyToAsset('core')}
              >
                Apply as Canopy Core (PBR)
              </button>
              <div className="tex-menu-sep" />
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleApplyToAsset('bark')}
              >
                Apply as Bark (PBR)
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleApplyToAsset('rock')}
              >
                Apply as Rock (PBR)
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleApplyToAsset('moss')}
              >
                Apply as Rock Moss (PBR)
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleApplyToAsset('snow')}
              >
                Apply as Snow (PBR)
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleApplyToAsset('fruit')}
              >
                Apply as Fruit / Blossom (PBR)
              </button>
              {scatterMode && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleApplyToAsset('ground')}
                >
                  Apply as Scatter Ground (PBR)
                </button>
              )}
            </div>
          )}
        </div>

        <div className="tex-top-group" id="texGroupTools">
          <button type="button" className="btn sm" id="btnGroup" disabled={selectedInnerCount < 1} title="Turn the selected nodes into one reusable group node" onClick={handleGroupSelected}>
            Group
          </button>
          <button type="button" className="btn sm" id="btnUngroup" disabled={!selectedGroupNode} onClick={handleUngroup}>
            Ungroup
          </button>
          <div className="tb-menu">
            <button type="button" className="btn sm" id="btnGroupLib" aria-expanded={groupMenuOpen} onClick={() => setGroupMenuOpen((v) => !v)}>
              Groups ▾
            </button>
            {groupMenuOpen && (
              <div className="menu tb-pop" id="groupLibMenu" role="menu">
                <button type="button" role="menuitem" disabled={!selectedGroupNode} onClick={() => { handleSaveGroupToLibrary(); setGroupMenuOpen(false); }}>
                  <span>Save selected group to library</span>
                </button>
                {groupLib.length === 0 && <div className="empty" style={{ padding: 8 }}>No saved groups yet.</div>}
                {groupLib.map((g) => (
                  <div key={g.id} style={{ display: 'flex', alignItems: 'center' }}>
                    <button type="button" role="menuitem" style={{ flex: 1 }} onClick={() => handleInsertGroup(g.id)}>
                      <span>
                        Insert "{g.name}"
                        <small>{g.nodes.length} nodes, {g.inputs.length} in, {g.outputs.length} out</small>
                      </span>
                    </button>
                    <button type="button" className="iconbtn" aria-label={`Remove ${g.name} from library`} onClick={() => { removeGroupFromLibrary(g.id); setGroupLib(loadGroupLibrary()); }}>
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="tex-top-group">
          <div className="sel-wrap tex-res-wrap">
            <select
              aria-label="Export resolution"
              value={exportRes}
              onChange={(e) => updateTexSettings({ exportRes: Number(e.target.value) })}
            >
              <option value={16}>16 px</option>
              <option value={32}>32 px</option>
              <option value={64}>64 px</option>
              <option value={128}>128 px</option>
              <option value={256}>256 px</option>
              <option value={512}>512 px</option>
              <option value={1024}>1024 px</option>
              <option value={2048}>2048 px</option>
            </select>
          </div>
          <button
            type="button"
            className={`btn sm${texFilter === 'nearest' ? ' on' : ''}`}
            aria-pressed={texFilter === 'nearest'}
            title="Texture filtering: pixelated (nearest) or smooth (linear). Used by the previews, applied ground textures and the Godot material."
            onClick={() => updateTexSettings({ filter: texFilter === 'nearest' ? 'linear' : 'nearest' })}
          >
            {texFilter === 'nearest' ? 'Pixelated' : 'Smooth'}
          </button>
          <button
            type="button"
            className="btn sm accent"
            disabled={exporting}
            onClick={() => void handleExport()}
          >
            {exporting ? 'Exporting…' : 'Export PBR (.zip)'}
          </button>
          <button
            type="button"
            className="btn sm"
            disabled={exporting}
            title="PNG maps plus a StandardMaterial3D .tres for Godot 4"
            onClick={() => void handleExport(true)}
          >
            Godot material (.zip)
          </button>
        </div>
      </header>

      <div
        className="tex-main"
        style={{ '--tex-preview-w': `${previewWidth}px` } as React.CSSProperties}
      >
        <aside className="tex-preview-pane" aria-label="Texture preview">
          <TexturePreview3D
            evalResult={evalResult}
            selectedNode={previewNode}
            allNodes={nodes}
            isPinned={previewPinned}
            onTogglePin={() => setPreviewPinned((v) => !v)}
            compareNode={compareNode}
            onSetCompareNodeId={setCompareNodeId}
            nearest={texFilter === 'nearest'}
            quadEditMode={quadEditMode}
            quadDrawArmToken={quadDrawArmToken}
            onToggleQuadEditMode={(next) => {
              setQuadEditMode(next);
              if (next) setCloneEditMode(false);
            }}
            cloneEditMode={cloneEditMode}
            onToggleCloneEditMode={(next) => {
              setCloneEditMode(next);
              if (next) setQuadEditMode(false);
            }}
            onUpdateNodeParams={handleBatchParamChange}
            onBakeQuadGrab={(id, replace = false) => void handleBakeQuadGrab(id, replace)}
          />
        </aside>

        <div
          className={`tex-resize-handle${resizingPreview ? ' active' : ''}`}
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize preview panel"
          onPointerDown={handlePreviewResizeStart}
        />

        <div
          ref={flowWrapRef}
          className="tex-canvas-wrap"
          onDragOver={(e) => {
            if (
              e.dataTransfer.types.includes('application/jforge-node') ||
              e.dataTransfer.types.includes('Files')
            ) {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
            }
          }}
          onDrop={(e) => {
            const nodeType = e.dataTransfer.getData('application/jforge-node') as TextureNodeType;
            if (nodeType && NODE_DEFS[nodeType]) {
              e.preventDefault();
              const pos = screenToFlowPosition({ x: e.clientX, y: e.clientY });
              addNodeAt(nodeType, pos);
              return;
            }
            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
              const imgFile = Array.from(e.dataTransfer.files).find(
                (f) =>
                  f.type.startsWith('image/') ||
                  (!f.type && /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(f.name))
              );
              if (imgFile) {
                e.preventDefault();
                const pos = screenToFlowPosition({ x: e.clientX, y: e.clientY });
                void readImageFileAsDataUrl(imgFile)
                  .then((dataUrl) => {
                    addNodeAt('image', pos, { src: dataUrl });
                    flashStatus(`Added Image node from "${imgFile.name}"`);
                  })
                  .catch(() => {
                    flashStatus('Failed to load dropped image');
                  });
              }
            }
          }}
        >
          <TextureNodeActionsContext.Provider value={nodeActions}>
            <ReactFlow
              nodes={displayNodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onInit={(instance) => {
                rfInstanceRef.current = instance;
              }}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              edgesReconnectable
              reconnectRadius={18}
              onReconnectStart={onReconnectStart}
              onReconnect={onReconnect}
              onReconnectEnd={onReconnectEnd}
              isValidConnection={isValidConnection}
              onBeforeDelete={onBeforeDelete}
              onNodeClick={(_, node) => {
                setSelectedNodeId(node.id);
                if (!previewPinned) {
                  setPreviewNodeId(node.id);
                }
              }}
              onNodeContextMenu={(e, node) => {
                e.preventDefault();
                setAddMenu(null);
                setApplyMenuOpen(false);
                const x = Math.min(e.clientX, Math.max(8, window.innerWidth - 224));
                const y = Math.min(e.clientY, Math.max(8, window.innerHeight - 280));
                setNodeCtxMenu({ x, y, nodeId: node.id });
              }}
              onPaneClick={() => {
                setSelectedNodeId(null);
                setAddMenu(null);
                setNodeCtxMenu(null);
              }}
              onPaneContextMenu={(e) => {
                e.preventDefault();
                openAddMenuAt(e.clientX, e.clientY);
              }}
              className="dark"
              minZoom={0.2}
              fitView
              fitViewOptions={{ padding: 0.22 }}
              deleteKeyCode={['Backspace', 'Delete']}
              defaultEdgeOptions={{
                style: { stroke: '#7c8490', strokeWidth: 2 },
              }}
            >
              <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#282c32" />
              <Controls showInteractive={false} />
              <MiniMap
                pannable
                zoomable
                nodeColor={(n) => {
                  const nt = (n as TextureFlowNode).data?.nodeType;
                  const cat = nt ? NODE_DEFS[nt]?.category : undefined;
                  if (cat === 'Generator') return '#6BC2F3';
                  if (cat === 'Foliage') return '#5FD38D';
                  if (cat === 'Filter') return '#F3B66B';
                  if (cat === 'Tiling') return '#4FD1C5';
                  if (cat === 'PBR') return '#C084FC';
                  return '#B6F36B';
                }}
                maskColor="rgba(14, 15, 17, 0.72)"
              />
            </ReactFlow>
          </TextureNodeActionsContext.Provider>
        </div>

        <aside className="tex-sidebar" aria-label="Node inspector">
          <div className="tex-node-insp">
            <div className="sechd">Node Inspector</div>
            {selectedNode ? (
              <NodeInspectorPanel
                node={selectedNode}
                exportRes={exportRes}
                onChange={(key, val) => handleParamChange(selectedNode.id, key, val)}
                onBatchChange={(patch) => handleBatchParamChange(selectedNode.id, patch)}
                onUploadImage={(key, file) => void handleUploadImage(selectedNode.id, key, file)}
                onOpenStudioPicker={(key) => openStudioPicker({ nodeId: selectedNode.id, key })}
                onSplitImage={(key, src) => void handleSplitNodeImage(selectedNode.id, key, src)}
                onPickQuad={(draw) => handlePickQuad(selectedNode.id, draw)}
                onBakeQuadGrab={(replace) => void handleBakeQuadGrab(selectedNode.id, replace)}
                cloneEditMode={cloneEditMode && previewNode?.id === selectedNode.id}
                onToggleCloneEdit={(next) => {
                  if (next) {
                    setPreviewPinned(false);
                    setPreviewNodeId(selectedNode.id);
                    setQuadEditMode(false);
                  }
                  setCloneEditMode(next);
                }}
              />
            ) : (
              <div className="empty">
                Select a node in the graph to inspect and edit its parameters.
              </div>
            )}
          </div>
        </aside>
      </div>

      {addMenu && (
        <div
          ref={addMenuRef}
          className="tex-ctx-menu"
          role="menu"
          aria-label="Add node"
          style={{ left: addMenu.x, top: addMenu.y }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <input
            ref={addMenuSearchRef}
            type="text"
            className="tex-ctx-search"
            placeholder="Search nodes…"
            aria-label="Search nodes"
            value={addMenuSearch}
            onChange={(e) => {
              setAddMenuSearch(e.target.value);
              if (e.target.value.trim() !== '') setAddMenuCategory(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && addMenuSearchMatches.length > 0) {
                e.preventDefault();
                const first = addMenuSearchMatches[0];
                if (!(first.type === 'output' && hasOutputNode)) {
                  addNodeAt(first.type, addMenu.flowPos);
                  setAddMenu(null);
                }
              }
            }}
          />

          {addMenuSearch.trim() === '' ? (
            <div className="tex-ctx-list">
              {PALETTE_CATEGORIES.map((cat) => {
                const isOpen = addMenuCategory === cat;
                const flipLeft =
                  typeof window !== 'undefined' && addMenu.x + 380 > window.innerWidth;
                return (
                  <div
                    key={cat}
                    className={`tex-ctx-cat${isOpen ? ' open' : ''}${flipLeft ? ' flip-left' : ''}`}
                    data-cat={cat}
                    onMouseEnter={() => setAddMenuCategory(cat)}
                  >
                    <button
                      type="button"
                      className="tex-ctx-cat-btn"
                      onClick={() => setAddMenuCategory(cat)}
                    >
                      <span className="tex-ctx-dot" data-cat={cat} />
                      <span className="tex-ctx-cat-lbl">{cat}</span>
                      <span className="tex-ctx-arrow">›</span>
                    </button>
                    {isOpen && (
                      <div className={`tex-ctx-submenu${flipLeft ? ' flip-left' : ''}`}>
                        {nodesByCategory[cat].map((def) => {
                          const disabled = def.type === 'output' && hasOutputNode;
                          return (
                            <button
                              key={def.type}
                              type="button"
                              className="tex-ctx-item"
                              disabled={disabled}
                              onClick={() => {
                                addNodeAt(def.type, addMenu.flowPos);
                                setAddMenu(null);
                              }}
                            >
                              <span className="tex-ctx-dot" data-cat={cat} />
                              <span className="tex-ctx-item-lbl">{def.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="tex-ctx-list tex-ctx-search-list">
              {addMenuSearchMatches.length === 0 ? (
                <div className="tex-ctx-empty">No matching nodes</div>
              ) : (
                addMenuSearchMatches.map((def) => {
                  const disabled = def.type === 'output' && hasOutputNode;
                  return (
                    <button
                      key={def.type}
                      type="button"
                      className="tex-ctx-item"
                      disabled={disabled}
                      onClick={() => {
                        addNodeAt(def.type, addMenu.flowPos);
                        setAddMenu(null);
                      }}
                    >
                      <span className="tex-ctx-badge" data-cat={def.category}>
                        {def.category}
                      </span>
                      <span className="tex-ctx-item-lbl">{def.label}</span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}

      {nodeCtxMenu && (() => {
        const ctxNode = nodes.find((n) => n.id === nodeCtxMenu.nodeId);
        if (!ctxNode) return null;
        const ctxDef = NODE_DEFS[ctxNode.data.nodeType];
        const ctxTitle = ctxNode.data.label || ctxDef?.label || ctxNode.data.nodeType;
        const isOutput = ctxNode.data.nodeType === 'output';
        const hasInputs = edges.some((e) => e.target === ctxNode.id);
        const hasOutputs = edges.some((e) => e.source === ctxNode.id);
        const hasAnyEdges = hasInputs || hasOutputs;
        const imgSrc =
          ctxNode.data.nodeType === 'image' && ctxNode.data.params?.src
            ? String(ctxNode.data.params.src)
            : '';
        const quadSrc =
          ctxNode.data.nodeType === 'quad_grab' && ctxNode.data.params?.src
            ? String(ctxNode.data.params.src)
            : '';

        return (
          <div
            ref={nodeCtxMenuRef}
            className="tex-ctx-menu tex-node-ctx-menu"
            role="menu"
            aria-label={`Actions for ${ctxTitle}`}
            style={{ left: nodeCtxMenu.x, top: nodeCtxMenu.y }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <div className="tex-node-ctx-hdr">
              <span className="tex-ctx-dot" data-cat={ctxDef?.category} />
              <span className="tex-node-ctx-title">{ctxTitle}</span>
            </div>

            <button
              type="button"
              role="menuitem"
              className="tex-ctx-item"
              onClick={() => {
                setNodes((nds) => nds.map((n) => ({ ...n, selected: n.id === ctxNode.id })));
                setSelectedNodeId(ctxNode.id);
                setPreviewNodeId(ctxNode.id);
                setNodeCtxMenu(null);
              }}
            >
              <span className="tex-ctx-item-lbl">Preview Node</span>
            </button>

            <button
              type="button"
              role="menuitem"
              className="tex-ctx-item"
              disabled={isOutput}
              onClick={() => {
                const created = createTextureNode(
                  ctxNode.data.nodeType,
                  { x: ctxNode.position.x + 32, y: ctxNode.position.y + 32 },
                  { ...ctxNode.data.params }
                );
                const customLabel =
                  ctxNode.data.label && ctxNode.data.label !== created.data.label
                    ? ctxNode.data.label
                    : created.data.label;
                const flowNode: TextureFlowNode = {
                  id: created.id,
                  type: 'textureNode',
                  position: created.position,
                  data: {
                    ...created.data,
                    label: customLabel,
                    ...(ctxNode.data.group
                      ? { group: { ...JSON.parse(JSON.stringify(ctxNode.data.group)), id: 'grp_' + Math.random().toString(36).slice(2, 9) } }
                      : {}),
                  },
                  selected: true,
                };
                setNodes((nds) => [...nds.map((n) => ({ ...n, selected: false })), flowNode]);
                setSelectedNodeId(flowNode.id);
                if (!previewPinned) {
                  setPreviewNodeId(flowNode.id);
                }
                setEvalTick((t) => t + 1);
                setNodeCtxMenu(null);
              }}
            >
              <span className="tex-ctx-item-lbl">Duplicate Node</span>
            </button>

            <button
              type="button"
              role="menuitem"
              className="tex-ctx-item"
              onClick={() => {
                const defaults = getDefaultParams(ctxNode.data.nodeType);
                // An Image node keeps its picture (and crop): resetting should not throw away an upload.
                const keepKeys = ctxNode.data.nodeType === 'image' ? ['src', 'name', 'cropX', 'cropY', 'cropW', 'cropH'] : [];
                setNodes((nds) =>
                  nds.map((n) => {
                    if (n.id !== ctxNode.id) return n;
                    const params = { ...defaults };
                    for (const k of keepKeys) {
                      if (n.data.params?.[k] !== undefined) params[k] = n.data.params[k];
                    }
                    return { ...n, data: { ...n.data, params } };
                  })
                );
                setEvalTick((t) => t + 1);
                setNodeCtxMenu(null);
              }}
            >
              <span className="tex-ctx-item-lbl">Reset Parameters</span>
            </button>

            {Boolean(imgSrc) && (
              <button
                type="button"
                role="menuitem"
                className="tex-ctx-item"
                onClick={() => {
                  setNodeCtxMenu(null);
                  void handleSplitNodeImage(ctxNode.id, 'src', imgSrc);
                }}
              >
                <span className="tex-ctx-item-lbl">Split Spritesheet…</span>
              </button>
            )}

            {Boolean(quadSrc) && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  className="tex-ctx-item"
                  onClick={() => {
                    setNodeCtxMenu(null);
                    handlePickQuad(ctxNode.id, false);
                  }}
                >
                  <span className="tex-ctx-item-lbl">Pick Quad in Preview</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="tex-ctx-item"
                  onClick={() => {
                    setNodeCtxMenu(null);
                    handlePickQuad(ctxNode.id, true);
                  }}
                >
                  <span className="tex-ctx-item-lbl">Draw 4 Points</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="tex-ctx-item"
                  onClick={() => {
                    setNodeCtxMenu(null);
                    void handleBakeQuadGrab(ctxNode.id, false);
                  }}
                >
                  <span className="tex-ctx-item-lbl">Bake to Image Node</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="tex-ctx-item"
                  onClick={() => {
                    setNodeCtxMenu(null);
                    void handleBakeQuadGrab(ctxNode.id, true);
                  }}
                >
                  <span className="tex-ctx-item-lbl">Bake &amp; Replace with Image</span>
                </button>
              </>
            )}

            <div className="tex-menu-sep" />

            <button
              type="button"
              role="menuitem"
              className="tex-ctx-item"
              disabled={!hasInputs}
              onClick={() => {
                setEdges((eds) => eds.filter((e) => e.target !== ctxNode.id));
                setEvalTick((t) => t + 1);
                setNodeCtxMenu(null);
              }}
            >
              <span className="tex-ctx-item-lbl">Disconnect Inputs</span>
            </button>

            <button
              type="button"
              role="menuitem"
              className="tex-ctx-item"
              disabled={!hasOutputs}
              onClick={() => {
                setEdges((eds) => eds.filter((e) => e.source !== ctxNode.id));
                setEvalTick((t) => t + 1);
                setNodeCtxMenu(null);
              }}
            >
              <span className="tex-ctx-item-lbl">Disconnect Outputs</span>
            </button>

            <button
              type="button"
              role="menuitem"
              className="tex-ctx-item"
              disabled={!hasAnyEdges}
              onClick={() => {
                setEdges((eds) =>
                  eds.filter((e) => e.source !== ctxNode.id && e.target !== ctxNode.id)
                );
                setEvalTick((t) => t + 1);
                setNodeCtxMenu(null);
              }}
            >
              <span className="tex-ctx-item-lbl">Disconnect All</span>
            </button>

            <div className="tex-menu-sep" />

            <button
              type="button"
              role="menuitem"
              className="tex-ctx-item danger"
              disabled={isOutput}
              onClick={() => {
                setNodes((nds) => nds.filter((n) => n.id !== ctxNode.id));
                setEdges((eds) =>
                  eds.filter((e) => e.source !== ctxNode.id && e.target !== ctxNode.id)
                );
                setSelectedNodeId((prev) => (prev === ctxNode.id ? null : prev));
                setPreviewNodeId((prev) => (prev === ctxNode.id ? null : prev));
                setCompareNodeId((prev) => (prev === ctxNode.id ? null : prev));
                setEvalTick((t) => t + 1);
                setNodeCtxMenu(null);
              }}
            >
              <span className="tex-ctx-item-lbl">Delete Node</span>
            </button>
          </div>
        );
      })()}

      {studioPickerTarget && (
        <div
          className="tex-studio-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={studioPickerMode === 'split' ? 'Split Spritesheet Pieces' : 'Pick Studio Image'}
          onClick={() => setStudioPickerTarget(null)}
        >
          <div className="tex-studio-modal" onClick={(e) => e.stopPropagation()}>
            <div className="tex-studio-modal-hdr">
              <span>
                {studioPickerMode === 'split'
                  ? 'Split Spritesheet Pieces'
                  : 'Pick Image from Studio'}
              </span>
              {studioPickerMode === 'split' && splitPieceCount > 0 && (
                <button
                  type="button"
                  className="btn sm accent tex-studio-add-all"
                  onClick={handleAddAllSplitPieces}
                >
                  Add All as Nodes ({splitPieceCount})
                </button>
              )}
              {studioPickerMode === 'studio' && (
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => setStudioImages(collectStudioImages({ includeRender: true }))}
                >
                  Refresh
                </button>
              )}
              <button
                type="button"
                className="btn sm"
                onClick={() => setStudioPickerTarget(null)}
              >
                Close
              </button>
            </div>
            {studioPickerMode === 'studio' && (
              <div className="tex-studio-filters" role="tablist" aria-label="Filter studio images">
                {(
                  [
                    ['all', 'All'],
                    ['pieces', 'Split Pieces'],
                    ['sheets', 'Full Sheets'],
                    ['renders', 'Renders & Maps'],
                  ] as const
                ).map(([filterKey, filterLabel]) => (
                  <button
                    key={filterKey}
                    type="button"
                    role="tab"
                    aria-selected={studioPickerFilter === filterKey}
                    className={`tex-studio-filter-btn${studioPickerFilter === filterKey ? ' active' : ''}`}
                    onClick={() => setStudioPickerFilter(filterKey)}
                  >
                    {filterLabel}
                  </button>
                ))}
              </div>
            )}
            <div className="tex-studio-modal-body">
              {visibleStudioImages.length === 0 ? (
                <div className="empty">
                  {studioImages.length === 0
                    ? 'No Studio images or asset maps available yet. Build or save an asset in Studio first, or upload an image file directly.'
                    : 'No images match the selected filter.'}
                </div>
              ) : (
                (
                  ['Sprite Pieces', 'Studio Live', 'Asset Render', 'Asset Map', 'Built-in'] as const
                ).map((cat) => {
                  const items = visibleStudioImages.filter((it) => it.category === cat);
                  if (items.length === 0) return null;
                  return (
                    <section key={cat}>
                      <div className="tex-studio-sec-hdr">{cat}</div>
                      <div className="tex-studio-grid">
                        {items.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            className="tex-studio-item"
                            onClick={() => handlePickStudioImage(item)}
                          >
                            <div className="tex-studio-thumb">
                              <img src={item.dataUrl} alt={item.label} draggable={false} />
                              {item.isPiece && <span className="tex-studio-badge">PIECE</span>}
                            </div>
                            <div className="tex-studio-meta">
                              <span title={item.label}>{item.label}</span>
                              {item.sublabel && <small>{item.sublabel}</small>}
                            </div>
                          </button>
                        ))}
                      </div>
                    </section>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface ImageCropOverlayProps {
  src: string;
  cropX: number;
  cropY: number;
  cropW: number;
  cropH: number;
  onChangeCrop: (patch: Record<string, number>) => void;
}

const ImageCropOverlay: React.FC<ImageCropOverlayProps> = ({
  src,
  cropX,
  cropY,
  cropW,
  cropH,
  onChangeCrop,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgSize, setImgSize] = useState<{ w: number; h: number }>({ w: 1, h: 1 });
  const dragCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      setImgSize({ w: img.naturalWidth, h: img.naturalHeight });
    } else {
      setImgSize({ w: 1, h: 1 });
    }
  }, [src]);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
    };
  }, []);

  const startDrag = useCallback(
    (mode: 'move' | 'resize', e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      const stage = stageRef.current;
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      dragCleanupRef.current?.();
      const startClientX = e.clientX;
      const startClientY = e.clientY;
      const startX = cropX;
      const startY = cropY;
      const startW = cropW;
      const startH = cropH;

      const prevCursor = document.body.style.cursor;
      const prevUserSelect = document.body.style.userSelect;
      document.body.style.cursor = mode === 'move' ? 'grabbing' : 'nwse-resize';
      document.body.style.userSelect = 'none';

      const onMove = (ev: PointerEvent) => {
        const dx = (ev.clientX - startClientX) / rect.width;
        const dy = (ev.clientY - startClientY) / rect.height;
        if (mode === 'move') {
          const maxX = Math.max(0, Math.min(0.95, 1 - startW));
          const maxY = Math.max(0, Math.min(0.95, 1 - startH));
          const nx = Math.min(maxX, Math.max(0, Math.round((startX + dx) * 1000) / 1000));
          const ny = Math.min(maxY, Math.max(0, Math.round((startY + dy) * 1000) / 1000));
          onChangeCrop({ cropX: nx, cropY: ny });
        } else {
          const maxW = Math.max(0.05, 1 - startX);
          const maxH = Math.max(0.05, 1 - startY);
          const nw = Math.min(maxW, Math.max(0.05, Math.round((startW + dx) * 1000) / 1000));
          const nh = Math.min(maxH, Math.max(0.05, Math.round((startH + dy) * 1000) / 1000));
          onChangeCrop({ cropW: nw, cropH: nh });
        }
      };

      const cleanup = () => {
        document.body.style.cursor = prevCursor;
        document.body.style.userSelect = prevUserSelect;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', cleanup);
        window.removeEventListener('pointercancel', cleanup);
        if (dragCleanupRef.current === cleanup) {
          dragCleanupRef.current = null;
        }
      };

      dragCleanupRef.current = cleanup;
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', cleanup);
      window.addEventListener('pointercancel', cleanup);
    },
    [cropX, cropY, cropW, cropH, onChangeCrop]
  );

  const stageStyle: React.CSSProperties = {
    width: `min(100%, calc(200px * ${imgSize.w} / ${Math.max(1, imgSize.h)}))`,
    aspectRatio: `${imgSize.w} / ${Math.max(1, imgSize.h)}`,
  };

  return (
    <div className="tex-crop-preview" aria-label="Interactive crop preview">
      <div ref={stageRef} className="tex-crop-stage" style={stageStyle}>
        <img
          ref={imgRef}
          src={src}
          alt="Crop region preview"
          draggable={false}
          onLoad={(e) => {
            const img = e.currentTarget;
            if (img.naturalWidth > 0 && img.naturalHeight > 0) {
              setImgSize({ w: img.naturalWidth, h: img.naturalHeight });
            }
          }}
        />
        <div
          className="tex-crop-box"
          style={{
            left: `${cropX * 100}%`,
            top: `${cropY * 100}%`,
            width: `${cropW * 100}%`,
            height: `${cropH * 100}%`,
          }}
          title="Drag to move crop region"
          onPointerDown={(e) => startDrag('move', e)}
        >
          <div
            className="tex-crop-handle"
            title="Drag to resize crop region"
            onPointerDown={(e) => startDrag('resize', e)}
          />
        </div>
      </div>
    </div>
  );
};

interface NodeInspectorPanelProps {
  node: TextureFlowNode;
  exportRes: number;
  onChange: (key: string, value: number | string) => void;
  onBatchChange: (patch: Record<string, number | string>) => void;
  onUploadImage: (key: string, file: File) => void;
  onOpenStudioPicker: (key: string) => void;
  onSplitImage: (key: string, src: string) => void;
  onPickQuad: (draw?: boolean) => void;
  onBakeQuadGrab: (replace?: boolean) => void;
  cloneEditMode?: boolean;
  onToggleCloneEdit?: (next: boolean) => void;
}

const NodeInspectorPanel: React.FC<NodeInspectorPanelProps> = ({
  node,
  exportRes,
  onChange,
  onBatchChange,
  onUploadImage,
  onOpenStudioPicker,
  onSplitImage,
  onPickQuad,
  onBakeQuadGrab,
  cloneEditMode = false,
  onToggleCloneEdit,
}) => {
  const def = NODE_DEFS[node.data.nodeType];
  if (!def) return null;

  const isImageNode = node.data.nodeType === 'image';
  const isQuadGrabNode = node.data.nodeType === 'quad_grab';
  const isCloneStampNode = node.data.nodeType === 'clone_stamp';
  const cloneStrokes = isCloneStampNode ? parseCloneStrokes(node.data.params?.strokes) : [];
  const imgSrc = isImageNode || isQuadGrabNode ? String(node.data.params?.src ?? '') : '';
  const hasImgSrc = Boolean(imgSrc);
  const rawCx = Number(node.data.params?.cropX ?? 0);
  const rawCy = Number(node.data.params?.cropY ?? 0);
  const rawCw = Number(node.data.params?.cropW ?? 1);
  const rawCh = Number(node.data.params?.cropH ?? 1);
  const cropX = clamp(Number.isFinite(rawCx) ? rawCx : 0, 0, 1 - IMG_MIN_CROP);
  const cropY = clamp(Number.isFinite(rawCy) ? rawCy : 0, 0, 1 - IMG_MIN_CROP);
  const cropW = clamp(Number.isFinite(rawCw) ? rawCw : 1, IMG_MIN_CROP, 1 - cropX);
  const cropH = clamp(Number.isFinite(rawCh) ? rawCh : 1, IMG_MIN_CROP, 1 - cropY);
  const bakeSize = Math.max(64, exportRes);

  return (
    <div className="tex-insp-body">
      <div className="tex-insp-hdr">
        <span className="tex-insp-cat" data-cat={def.category}>
          {def.category}
        </span>
        <span className="tex-insp-title">{node.data.label || def.label}</span>
      </div>

      {isCloneStampNode && (
        <div className="tex-insp-quad-actions" style={{ marginBottom: 8 }}>
          <div className="tex-insp-img-row">
            <button
              type="button"
              className={`btn sm${cloneEditMode ? ' accent' : ''}`}
              onClick={() => onToggleCloneEdit?.(!cloneEditMode)}
            >
              {cloneEditMode ? 'Done Painting' : 'Paint in 2D Preview'}
            </button>
            <button
              type="button"
              className="btn sm"
              disabled={!cloneStrokes.length}
              onClick={() =>
                onBatchChange({ strokes: serializeCloneStrokes(cloneStrokes.slice(0, -1)) })
              }
            >
              Undo
            </button>
            <button
              type="button"
              className="btn sm"
              disabled={!cloneStrokes.length}
              onClick={() => onBatchChange({ strokes: '[]' })}
            >
              Clear ({cloneStrokes.length})
            </button>
          </div>
          <div className="texw-hint">
            Alt+Click in 2D preview to set source · Drag to paint · Shift+Scroll for size
          </div>
        </div>
      )}

      {def.params.length === 0 ? (
        <div className="empty">This node has no editable parameters.</div>
      ) : (
        <div className="tex-insp-params">
          {def.params.map((p) => (
            <React.Fragment key={`${node.id}-${p.key}`}>
              <TextureParamControl
                param={p}
                value={node.data.params?.[p.key] ?? p.fallback?.(node.data.params || {}) ?? p.default}
                onChange={(v) => onChange(p.key, v)}
                onUploadImage={(file) => onUploadImage(p.key, file)}
                onOpenStudioPicker={() => onOpenStudioPicker(p.key)}
                onSplitImage={isImageNode ? (src) => onSplitImage(p.key, src) : undefined}
              />
              {isImageNode && p.key === 'src' && hasImgSrc && (
                <>
                  <ImageSliceRow
                    nodeId={node.id}
                    src={imgSrc}
                    cropX={cropX}
                    cropY={cropY}
                    cropW={cropW}
                    cropH={cropH}
                    onBatchParamChange={(_, patch) => onBatchChange(patch)}
                  />
                  <ImageCropOverlay
                    src={imgSrc}
                    cropX={cropX}
                    cropY={cropY}
                    cropW={cropW}
                    cropH={cropH}
                    onChangeCrop={(patch) => onBatchChange(patch)}
                  />
                </>
              )}
              {isQuadGrabNode && p.key === 'src' && hasImgSrc && (
                <div className="tex-insp-quad-actions">
                  <div className="tex-insp-img-row">
                    <button
                      type="button"
                      className="btn sm accent"
                      onClick={() => onPickQuad(false)}
                    >
                      Pick Quad in Preview
                    </button>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => onPickQuad(true)}
                    >
                      Draw 4 Points
                    </button>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => onBatchChange({ ...DEFAULT_QUAD_PARAMS })}
                    >
                      Reset Quad
                    </button>
                  </div>
                  <div className="tex-insp-img-row">
                    <button
                      type="button"
                      className="btn sm"
                      title={`Bake grabbed texture to a new ${bakeSize}×${bakeSize} Image node`}
                      onClick={() => onBakeQuadGrab(false)}
                    >
                      Bake → Image ({bakeSize}px)
                    </button>
                    <button
                      type="button"
                      className="btn sm"
                      title={`Replace this node with a baked ${bakeSize}×${bakeSize} Image node`}
                      onClick={() => onBakeQuadGrab(true)}
                    >
                      Bake &amp; Replace
                    </button>
                  </div>
                </div>
              )}
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
};

interface TextureParamControlProps {
  param: TextureParamDef;
  value: number | string;
  onChange: (value: number | string) => void;
  onUploadImage?: (file: File) => void;
  onOpenStudioPicker?: () => void;
  onSplitImage?: (src: string) => void;
}

const TextureParamControl: React.FC<TextureParamControlProps> = ({
  param,
  value,
  onChange,
  onUploadImage,
  onOpenStudioPicker,
  onSplitImage,
}) => {
  if (param.type === 'asset') {
    return (
      <div className="row">
        <div className="lbl">
          <span>{param.label}</span>
        </div>
        <div className="sel-wrap">
          <TexAssetSelect label={param.label} value={String(value || '')} onChange={(v) => onChange(v)} />
        </div>
      </div>
    );
  }

  if (param.type === 'curve' || param.type === 'gradient') {
    const W = param.type === 'curve' ? TexCurveWidget : TexGradientWidget;
    return (
      <div className="row">
        <W label={param.label} value={String(value)} onChange={(v) => onChange(v)} />
      </div>
    );
  }

  if (param.type === 'range') {
    const min = param.min ?? 0;
    const max = param.max ?? 1;
    const step = param.step ?? 0.01;
    const dec = decimalsOf(step);
    const num = typeof value === 'number' ? value : Number(value);
    const safeVal = clamp(Number.isFinite(num) ? num : Number(param.default), min, max);
    const pct = max > min ? ((safeVal - min) / (max - min)) * 100 : 0;

    return (
      <div className="row">
        <div className="lbl">
          <span>{param.label}</span>
          <span className="val">{safeVal.toFixed(dec)}</span>
        </div>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={safeVal}
          aria-label={param.label}
          style={{ '--p': `${pct}%` } as React.CSSProperties}
          onChange={(e) => {
            const v = clamp(Number(Number(e.target.value).toFixed(dec)), min, max);
            onChange(v);
          }}
        />
      </div>
    );
  }

  if (param.type === 'select') {
    const strVal = String(value ?? param.default);
    return (
      <div className="row">
        <div className="lbl">
          <span>{param.label}</span>
        </div>
        <div className="sel-wrap">
          <select
            aria-label={param.label}
            value={strVal}
            onChange={(e) => onChange(e.target.value)}
          >
            {(param.options || []).map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>
    );
  }

  if (param.type === 'texture') {
    return (
      <div className="row">
        <div className="lbl">
          <span>{param.label}</span>
        </div>
        <div className="sel-wrap">
          <TextureRefSelect label={param.label} value={String(value || '')} onChange={(v) => onChange(v)} />
        </div>
      </div>
    );
  }

  if (param.type === 'image') {
    const strSrc = String(value || '');
    const hasSrc = Boolean(strSrc);
    return (
      <div className="row">
        <div className="lbl">
          <span>{param.label}</span>
          <span className="val">{hasSrc ? 'Loaded' : 'Empty'}</span>
        </div>
        <div className="tex-insp-img-row">
          <label className="btn sm">
            Upload
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onUploadImage?.(f);
                e.target.value = '';
              }}
            />
          </label>
          <button
            type="button"
            className="btn sm"
            onClick={() => onOpenStudioPicker?.()}
          >
            From Studio
          </button>
          {hasSrc && (
            <>
              {onSplitImage && (
                <button
                  type="button"
                  className="btn sm"
                  title="Split spritesheet into individual pieces like Studio"
                  onClick={() => onSplitImage(strSrc)}
                >
                  Split
                </button>
              )}
              <button
                type="button"
                className="btn sm"
                title="Clear image"
                onClick={() => onChange('')}
              >
                Clear
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  // color
  const colorVal = String(value ?? param.default);
  return (
    <div className="row inl">
      <div className="lbl">{param.label}</div>
      <div className="sw">
        <label style={{ background: colorVal }}>
          <input
            type="color"
            aria-label={param.label}
            value={colorVal}
            onChange={(e) => onChange(e.target.value)}
          />
        </label>
        <span className="hex">{colorVal}</span>
      </div>
    </div>
  );
};

export const TextureMakerView: React.FC = () => (
  <ReactFlowProvider>
    <TextureMakerInner />
  </ReactFlowProvider>
);
