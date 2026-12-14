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
  type ReactFlowInstance,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  applyTextureToAsset,
  clamp,
  collectStudioImages,
  createTextureNode,
  evaluateTextureGraph,
  exportTexturePack,
  lib,
  NODE_DEFS,
  renameTexture,
  saveTexture,
  scatterMode,
  splitDataUrlIntoPieces,
  TEXTURE_TEMPLATES,
} from '../engine/forgeEngine';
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
import { useForgeStore } from '../store/useForgeStore';
import { TextureNode, TextureNodeActionsContext, type TextureFlowNode } from './TextureNode';
import { TexturePreview3D } from './TexturePreview3D';

const nodeTypes: NodeTypes = {
  textureNode: TextureNode,
};

const PALETTE_CATEGORIES: TextureNodeCategory[] = [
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

  const [previewWidth, setPreviewWidth] = useState<number>(380);
  const [resizingPreview, setResizingPreview] = useState(false);

  const [addMenu, setAddMenu] = useState<{
    x: number;
    y: number;
    flowPos: { x: number; y: number };
  } | null>(null);
  const [addMenuSearch, setAddMenuSearch] = useState('');
  const [addMenuCategory, setAddMenuCategory] = useState<TextureNodeCategory | null>(null);

  const [nameDraft, setNameDraft] = useState('');
  const [exportRes, setExportRes] = useState<number>(1024);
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
  const loadedIdRef = useRef<string | null>(null);
  const addStaggerRef = useRef(0);
  const studioPickerVersionRef = useRef<number | null>(null);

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
      const res = evaluateTextureGraph(gNodes, gEdges, 256, {
        thumbs: true,
        onImageReady: () => setEvalTick((t) => t + 1),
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
    return !wouldCreateCycle(edgesRef.current, connection.source, connection.target);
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

  const onBeforeDelete: OnBeforeDelete<TextureFlowNode, Edge> = useCallback(
    async ({ nodes: delNodes, edges: delEdges }) => {
      const allowedNodes = delNodes.filter((n) => n.data.nodeType !== 'output');
      if (allowedNodes.length === 0 && delEdges.length === 0) return false;
      return { nodes: allowedNodes, edges: delEdges };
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
      setPreviewNodeId(flowNode.id);
      setEvalTick((t) => t + 1);
    },
    [screenToFlowPosition, flashStatus]
  );

  const openAddMenuAt = useCallback(
    (clientX: number, clientY: number) => {
      const clampedX = clamp(clientX, 8, Math.max(8, window.innerWidth - 236));
      const clampedY = clamp(clientY, 8, Math.max(8, window.innerHeight - 280));
      const flowPos = screenToFlowPosition({ x: clientX, y: clientY });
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
        handleParamChange(nodeId, key, dataUrl);
        flashStatus(`Loaded "${file.name}"`);
      } catch {
        flashStatus('Failed to load image file');
      }
    },
    [handleParamChange, flashStatus]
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
    setPreviewNodeId(firstId);
    setEvalTick((t) => t + 1);
    setStudioPickerTarget(null);
    flashStatus(`Added ${createdFlowNodes.length} Image nodes from split pieces`);
  }, [studioImages, studioPickerTarget, screenToFlowPosition, flashStatus]);

  const handlePickStudioImage = useCallback(
    (item: StudioImageItem) => {
      if (!studioPickerTarget) return;
      if (studioPickerTarget === 'new') {
        addNodeAt('image', undefined, { src: item.dataUrl });
        flashStatus(`Added Image node from "${item.label}"`);
      } else {
        handleParamChange(studioPickerTarget.nodeId, studioPickerTarget.key, item.dataUrl);
        flashStatus(`Loaded "${item.label}"`);
      }
      setStudioPickerTarget(null);
    },
    [studioPickerTarget, addNodeAt, handleParamChange, flashStatus]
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
      onUploadImage: (nodeId: string, key: string, file: File) => {
        void handleUploadImage(nodeId, key, file);
      },
      onOpenStudioImagePicker: openStudioPickerForNode,
      onSplitNodeImage: (nodeId: string, key: string, src: string) => {
        void handleSplitNodeImage(nodeId, key, src);
      },
    }),
    [handleParamChange, handleUploadImage, openStudioPickerForNode, handleSplitNodeImage]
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

  const handleExport = useCallback(async () => {
    const rec = recordRef.current;
    if (!rec || exporting) return;
    setExporting(true);
    try {
      window.clearTimeout(evalTimerRef.current);
      const gNodes = toGraphNodes(nodesRef.current);
      const gEdges = toGraphEdges(edgesRef.current);
      const updatedRec = saveTexture({ ...rec, nodes: gNodes, edges: gEdges });
      await exportTexturePack(updatedRec, exportRes);
      flashStatus(`Exported ${exportRes}px PBR pack`);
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
      Filter: [],
      Tiling: [],
      PBR: [],
      Output: [],
    };
    for (const def of Object.values(NODE_DEFS)) {
      grouped[def.category].push(def);
    }
    return grouped;
  }, []);

  const addMenuSearchMatches = useMemo(() => {
    const q = addMenuSearch.trim().toLowerCase();
    if (!q) return [];
    return Object.values(NODE_DEFS).filter(
      (def) =>
        def.label.toLowerCase().includes(q) ||
        def.type.toLowerCase().includes(q) ||
        def.category.toLowerCase().includes(q)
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
    <div className="screen-texture">
      <header className="tex-top">
        <button type="button" className="btn sm ghost" onClick={handleBackToProject}>
          ← Project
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

        <div className="tex-top-group">
          <div className="sel-wrap tex-res-wrap">
            <select
              aria-label="Export resolution"
              value={exportRes}
              onChange={(e) => setExportRes(Number(e.target.value))}
            >
              <option value={512}>512 px</option>
              <option value={1024}>1024 px</option>
              <option value={2048}>2048 px</option>
            </select>
          </div>
          <button
            type="button"
            className="btn sm accent"
            disabled={exporting}
            onClick={() => void handleExport()}
          >
            {exporting ? 'Exporting…' : 'Export PBR (.zip)'}
          </button>
        </div>
      </header>

      <div
        className="tex-main"
        style={{ '--tex-preview-w': `${previewWidth}px` } as React.CSSProperties}
      >
        <aside className="tex-preview-pane" aria-label="Texture preview">
          <TexturePreview3D evalResult={evalResult} selectedNode={previewNode} />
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
              isValidConnection={isValidConnection}
              onBeforeDelete={onBeforeDelete}
              onNodeClick={(_, node) => {
                setSelectedNodeId(node.id);
                setPreviewNodeId(node.id);
              }}
              onPaneClick={() => {
                setSelectedNodeId(null);
                setAddMenu(null);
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
                onChange={(key, val) => handleParamChange(selectedNode.id, key, val)}
                onUploadImage={(key, file) => void handleUploadImage(selectedNode.id, key, file)}
                onOpenStudioPicker={(key) => openStudioPicker({ nodeId: selectedNode.id, key })}
                onSplitImage={(key, src) => void handleSplitNodeImage(selectedNode.id, key, src)}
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

interface NodeInspectorPanelProps {
  node: TextureFlowNode;
  onChange: (key: string, value: number | string) => void;
  onUploadImage: (key: string, file: File) => void;
  onOpenStudioPicker: (key: string) => void;
  onSplitImage: (key: string, src: string) => void;
}

const NodeInspectorPanel: React.FC<NodeInspectorPanelProps> = ({
  node,
  onChange,
  onUploadImage,
  onOpenStudioPicker,
  onSplitImage,
}) => {
  const def = NODE_DEFS[node.data.nodeType];
  if (!def) return null;

  return (
    <div className="tex-insp-body">
      <div className="tex-insp-hdr">
        <span className="tex-insp-cat" data-cat={def.category}>
          {def.category}
        </span>
        <span className="tex-insp-title">{node.data.label || def.label}</span>
      </div>

      {def.params.length === 0 ? (
        <div className="empty">This node has no editable parameters.</div>
      ) : (
        <div className="tex-insp-params">
          {def.params.map((p) => (
            <TextureParamControl
              key={`${node.id}-${p.key}`}
              param={p}
              value={node.data.params?.[p.key] ?? p.default}
              onChange={(v) => onChange(p.key, v)}
              onUploadImage={(file) => onUploadImage(p.key, file)}
              onOpenStudioPicker={() => onOpenStudioPicker(p.key)}
              onSplitImage={(src) => onSplitImage(p.key, src)}
            />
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
              <button
                type="button"
                className="btn sm"
                title="Split spritesheet into individual pieces like Studio"
                onClick={() => onSplitImage?.(strSrc)}
              >
                Split
              </button>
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
