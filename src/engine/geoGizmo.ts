import * as THREE from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GEO_NODE_DEFS } from './geo/nodes';
import type { GeoGraphData, GeoGraphNode, Vec3 } from './geo/types';

export type GizmoMode = 'translate' | 'rotate' | 'scale';

export interface GizmoPointDef {
  key: string;
  label: string;
}

export interface GizmoDescriptor {
  modes: GizmoMode[];
  points?: GizmoPointDef[];
}

export interface GizmoTargetInfo {
  nodeId: string;
  nodeType: string;
  label: string;
  modes: GizmoMode[];
  mode: GizmoMode;
  points?: GizmoPointDef[];
  activePointKey?: string;
  enabled: boolean;
}

export interface GeoGizmoDeps {
  scene: THREE.Scene;
  getCamera: () => THREE.Camera;
  renderer: THREE.WebGLRenderer;
  orbitControls: { enabled: boolean };
  updateNodeParams: (nodeId: string, patch: Record<string, any>, record: boolean) => void;
}

const GIZMO_DESCRIPTORS: Record<string, GizmoDescriptor> = {
  transform_geometry: { modes: ['translate', 'rotate', 'scale'] },
  array_duplicate: { modes: ['translate', 'rotate'] },
  set_position: { modes: ['translate'] },
  curve_line: {
    modes: ['translate'],
    points: [
      { key: 'start', label: 'Start' },
      { key: 'end', label: 'End' },
    ],
  },
  curve_bezier: {
    modes: ['translate'],
    points: [
      { key: 'p0', label: 'P0' },
      { key: 'p1', label: 'P1' },
      { key: 'p2', label: 'P2' },
      { key: 'p3', label: 'P3' },
    ],
  },
};

export function getGizmoDescriptor(node: GeoGraphNode): GizmoDescriptor | null {
  return GIZMO_DESCRIPTORS[node.data.nodeType] || null;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function readVec3(raw: any, fallback: Vec3): Vec3 {
  if (Array.isArray(raw) && raw.length >= 3) {
    const x = Number(raw[0]);
    const y = Number(raw[1]);
    const z = Number(raw[2]);
    return [
      Number.isFinite(x) ? x : fallback[0],
      Number.isFinite(y) ? y : fallback[1],
      Number.isFinite(z) ? z : fallback[2],
    ];
  }
  return [fallback[0], fallback[1], fallback[2]];
}

function inputDefaultVec3(nodeType: string, portId: string, fallback: Vec3): Vec3 {
  const def = GEO_NODE_DEFS[nodeType];
  const port = def?.inputs.find((p) => p.id === portId);
  return readVec3(port?.default, fallback);
}

let deps: GeoGizmoDeps | null = null;
let tc: TransformControls | null = null;
let tcHelper: THREE.Object3D | null = null;
let proxy: THREE.Object3D | null = null;
let curveGroup: THREE.Group | null = null;
let sphereGeo: THREE.SphereGeometry | null = null;
let activeSphereMat: THREE.MeshBasicMaterial | null = null;
let inactiveSphereMat: THREE.MeshBasicMaterial | null = null;
let polyLine: THREE.Line | null = null;
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

let enabled = true;
let activeMode: GizmoMode = 'translate';
let activePointKey = '';
let activeNodeId: string | null = null;
let activeNodeType: string | null = null;
let lastGraph: GeoGraphData | null = null;
let lastActive = false;

let isDragging = false;
let syncingProxy = false;
let dirtyDuringDrag = false;
let lastPatch: Record<string, any> | null = null;

let currentInfo: GizmoTargetInfo | null = null;
let lastInfoSig = '';
const listeners = new Set<() => void>();

function notifyGizmo() {
  const sig = currentInfo ? JSON.stringify(currentInfo) : '';
  if (sig === lastInfoSig) return;
  lastInfoSig = sig;
  for (const fn of listeners) fn();
}

export function subscribeGeoGizmo(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function getGeoGizmoState(): GizmoTargetInfo | null {
  return currentInfo;
}

function clearCurveHandles() {
  if (!curveGroup) return;
  curveGroup.visible = false;
  while (curveGroup.children.length > 0) {
    const ch = curveGroup.children[0];
    curveGroup.remove(ch);
  }
  if (polyLine) {
    polyLine.geometry.dispose();
    polyLine = null;
  }
}

function updateCurveHandles(node: GeoGraphNode, desc: GizmoDescriptor, activeKey: string) {
  if (!curveGroup || !desc.points || !sphereGeo || !activeSphereMat || !inactiveSphereMat) {
    clearCurveHandles();
    return;
  }
  clearCurveHandles();
  const pts: THREE.Vector3[] = [];
  for (const pt of desc.points) {
    const defVec = inputDefaultVec3(node.data.nodeType, pt.key, [0, 0, 0]);
    const v = readVec3(node.data.params?.[pt.key], defVec);
    const vec = new THREE.Vector3(v[0], v[1], v[2]);
    pts.push(vec);
    const isAct = pt.key === activeKey;
    const mesh = new THREE.Mesh(sphereGeo, isAct ? activeSphereMat : inactiveSphereMat);
    mesh.position.copy(vec);
    mesh.renderOrder = 998;
    mesh.userData = { gizmoPointKey: pt.key };
    curveGroup.add(mesh);
  }
  if (pts.length >= 2) {
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const lineMat = new THREE.LineBasicMaterial({
      color: '#4FD1C5',
      depthTest: false,
      transparent: true,
      opacity: 0.72,
    });
    polyLine = new THREE.Line(lineGeo, lineMat);
    polyLine.renderOrder = 997;
    curveGroup.add(polyLine);
  }
  curveGroup.visible = true;
}

function liveUpdateCurveHandlePosition(activeKey: string, pos: THREE.Vector3) {
  if (!curveGroup || !curveGroup.visible) return;
  const pts: THREE.Vector3[] = [];
  for (const ch of curveGroup.children) {
    if ((ch as THREE.Mesh).isMesh && ch.userData?.gizmoPointKey) {
      if (ch.userData.gizmoPointKey === activeKey) ch.position.copy(pos);
      pts.push(ch.position.clone());
    }
  }
  if (polyLine && pts.length >= 2) {
    polyLine.geometry.setFromPoints(pts);
  }
}

export function initGeoGizmo(d: GeoGizmoDeps): void {
  if (tc) return;
  deps = d;
  tc = new TransformControls(d.getCamera(), d.renderer.domElement);
  tc.setSize(0.85);
  tcHelper = tc.getHelper();
  tcHelper.visible = false;
  d.scene.add(tcHelper);

  proxy = new THREE.Object3D();
  proxy.name = '__geoGizmoProxy';
  proxy.rotation.order = 'XYZ';
  d.scene.add(proxy);

  curveGroup = new THREE.Group();
  curveGroup.name = '__geoGizmoCurveHandles';
  curveGroup.visible = false;
  d.scene.add(curveGroup);

  sphereGeo = new THREE.SphereGeometry(0.085, 12, 10);
  activeSphereMat = new THREE.MeshBasicMaterial({ color: '#B6F36B', depthTest: false, transparent: true, opacity: 0.95 });
  inactiveSphereMat = new THREE.MeshBasicMaterial({ color: '#4FD1C5', depthTest: false, transparent: true, opacity: 0.85 });

  tc.addEventListener('dragging-changed', (ev: any) => {
    isDragging = Boolean(ev?.value);
    if (deps) deps.orbitControls.enabled = !isDragging;
    if (!isDragging && dirtyDuringDrag && activeNodeId && lastPatch && deps) {
      const nodeId = activeNodeId;
      const patch = lastPatch;
      dirtyDuringDrag = false;
      lastPatch = null;
      deps.updateNodeParams(nodeId, patch, true);
    }
  });

  tc.addEventListener('objectChange', () => {
    if (!isDragging || syncingProxy || !activeNodeId || !activeNodeType || !proxy || !deps) return;
    let patch: Record<string, any> | null = null;
    if (activeNodeType === 'transform_geometry') {
      patch = {
        translation: [round3(proxy.position.x), round3(proxy.position.y), round3(proxy.position.z)],
        rotation: [
          round2(THREE.MathUtils.radToDeg(proxy.rotation.x)),
          round2(THREE.MathUtils.radToDeg(proxy.rotation.y)),
          round2(THREE.MathUtils.radToDeg(proxy.rotation.z)),
        ],
        scale: [round3(proxy.scale.x), round3(proxy.scale.y), round3(proxy.scale.z)],
      };
    } else if (activeNodeType === 'array_duplicate') {
      patch = {
        offset: [round3(proxy.position.x), round3(proxy.position.y), round3(proxy.position.z)],
        rotDeg: [
          round2(THREE.MathUtils.radToDeg(proxy.rotation.x)),
          round2(THREE.MathUtils.radToDeg(proxy.rotation.y)),
          round2(THREE.MathUtils.radToDeg(proxy.rotation.z)),
        ],
      };
    } else if (activeNodeType === 'set_position') {
      patch = {
        offset: [round3(proxy.position.x), round3(proxy.position.y), round3(proxy.position.z)],
      };
    } else if ((activeNodeType === 'curve_line' || activeNodeType === 'curve_bezier') && activePointKey) {
      patch = {
        [activePointKey]: [round3(proxy.position.x), round3(proxy.position.y), round3(proxy.position.z)],
      };
      liveUpdateCurveHandlePosition(activePointKey, proxy.position);
    }
    if (patch) {
      lastPatch = patch;
      dirtyDuringDrag = true;
      deps.updateNodeParams(activeNodeId, patch, false);
    }
  });

  d.renderer.domElement.addEventListener('pointerdown', (e: PointerEvent) => {
    if (!curveGroup || !curveGroup.visible || isDragging || !deps || e.button !== 0) return;
    const rect = d.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, d.getCamera());
    const spheres = curveGroup.children.filter((ch) => (ch as THREE.Mesh).isMesh && ch.userData?.gizmoPointKey);
    const hits = raycaster.intersectObjects(spheres, false);
    if (hits.length > 0) {
      const hitKey = String(hits[0].object.userData.gizmoPointKey || '');
      if (hitKey && hitKey !== activePointKey) {
        setGeoGizmoPoint(hitKey);
      }
    }
  });
}

export function setGeoGizmoCamera(cam: THREE.Camera): void {
  if (tc) tc.camera = cam;
}

export function syncGeoGizmo(nodeId: string | null, graph: GeoGraphData | null, active: boolean): void {
  lastGraph = graph;
  lastActive = active;
  const node = active && nodeId && graph ? graph.nodes.find((n) => n.id === nodeId) || null : null;
  const desc = node ? getGizmoDescriptor(node) : null;

  if (!active || !node || !desc) {
    activeNodeId = null;
    activeNodeType = null;
    if (tc && tcHelper) {
      if (!isDragging) tc.detach();
      tcHelper.visible = false;
    }
    clearCurveHandles();
    currentInfo = null;
    notifyGizmo();
    return;
  }

  activeNodeId = node.id;
  activeNodeType = node.data.nodeType;
  if (!desc.modes.includes(activeMode)) activeMode = desc.modes[0];
  if (desc.points && desc.points.length > 0) {
    if (!desc.points.some((p) => p.key === activePointKey)) activePointKey = desc.points[0].key;
  } else {
    activePointKey = '';
  }

  const def = GEO_NODE_DEFS[node.data.nodeType];
  currentInfo = {
    nodeId: node.id,
    nodeType: node.data.nodeType,
    label: node.data.label || def?.label || node.data.nodeType,
    modes: desc.modes,
    mode: activeMode,
    ...(desc.points ? { points: desc.points, activePointKey } : {}),
    enabled,
  };
  notifyGizmo();

  if (!tc || !tcHelper || !proxy) return;

  if (!enabled) {
    if (!isDragging) tc.detach();
    tcHelper.visible = false;
    clearCurveHandles();
    return;
  }

  if (!isDragging) {
    syncingProxy = true;
    const p = node.data.params || {};
    proxy.rotation.order = 'XYZ';
    if (node.data.nodeType === 'transform_geometry') {
      const tr = readVec3(p.translation, inputDefaultVec3('transform_geometry', 'translation', [0, 0, 0]));
      const rt = readVec3(p.rotation, inputDefaultVec3('transform_geometry', 'rotation', [0, 0, 0]));
      const sc = readVec3(p.scale, inputDefaultVec3('transform_geometry', 'scale', [1, 1, 1]));
      proxy.position.set(tr[0], tr[1], tr[2]);
      proxy.rotation.set(
        THREE.MathUtils.degToRad(rt[0]),
        THREE.MathUtils.degToRad(rt[1]),
        THREE.MathUtils.degToRad(rt[2])
      );
      proxy.scale.set(sc[0], sc[1], sc[2]);
    } else if (node.data.nodeType === 'array_duplicate') {
      const off = readVec3(p.offset, inputDefaultVec3('array_duplicate', 'offset', [1.5, 0, 0]));
      const rt = readVec3(p.rotDeg, inputDefaultVec3('array_duplicate', 'rotDeg', [0, 0, 0]));
      proxy.position.set(off[0], off[1], off[2]);
      proxy.rotation.set(
        THREE.MathUtils.degToRad(rt[0]),
        THREE.MathUtils.degToRad(rt[1]),
        THREE.MathUtils.degToRad(rt[2])
      );
      proxy.scale.set(1, 1, 1);
    } else if (node.data.nodeType === 'set_position') {
      const off = readVec3(p.offset, inputDefaultVec3('set_position', 'offset', [0, 0, 0]));
      proxy.position.set(off[0], off[1], off[2]);
      proxy.rotation.set(0, 0, 0);
      proxy.scale.set(1, 1, 1);
    } else if (desc.points && activePointKey) {
      const pt = readVec3(p[activePointKey], inputDefaultVec3(node.data.nodeType, activePointKey, [0, 0, 0]));
      proxy.position.set(pt[0], pt[1], pt[2]);
      proxy.rotation.set(0, 0, 0);
      proxy.scale.set(1, 1, 1);
    }
    proxy.updateMatrixWorld(true);
    syncingProxy = false;
  }

  tc.setMode(activeMode);
  tc.attach(proxy);
  tcHelper.visible = true;

  if (desc.points) {
    updateCurveHandles(node, desc, activePointKey);
  } else {
    clearCurveHandles();
  }
}

export function setGeoGizmoMode(mode: GizmoMode): void {
  if (currentInfo && !currentInfo.modes.includes(mode)) return;
  activeMode = mode;
  syncGeoGizmo(activeNodeId, lastGraph, lastActive);
}

export function setGeoGizmoPoint(pointKey: string): void {
  activePointKey = pointKey;
  syncGeoGizmo(activeNodeId, lastGraph, lastActive);
}

export function setGeoGizmoEnabled(next: boolean): void {
  enabled = next;
  syncGeoGizmo(activeNodeId, lastGraph, lastActive);
}
