import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { TextureEvalResult, TextureOutputChannel } from '../engine/types';
import {
  DEFAULT_QUAD_PARAMS,
  NODE_DEFS,
  appendSpacedClonePoints,
  computeQuadHomography,
  mapQuadPoint,
  orderQuadPoints,
  parseCloneStrokes,
  quadCornersToParams,
  readQuadCorners,
  serializeCloneStrokes,
  type CloneStroke,
  type QuadCorners,
  type QuadPoint,
} from '../engine/textureGraph';
import { CATEGORY_COLORS, type TextureFlowNode } from './TextureNode';

type PreviewTab = '3d' | '2d';
type PreviewShape = 'sphere' | 'cylinder' | 'plane' | 'cube' | 'card';
type LightPreset = 'studio' | 'sun' | 'overcast' | 'rim';
type ChannelFilter = 'rgba' | 'rgb' | 'alpha' | 'luma' | 'r' | 'g' | 'b';

interface HoverPixelInfo {
  u: number;
  v: number;
  r: number;
  g: number;
  b: number;
  a: number;
}

const CHANNELS: { key: TextureOutputChannel; label: string }[] = [
  { key: 'albedo', label: 'Albedo' },
  { key: 'normal', label: 'Normal' },
  { key: 'roughness', label: 'Roughness' },
  { key: 'ao', label: 'AO' },
  { key: 'height', label: 'Height' },
];

const SHAPES: { key: PreviewShape; label: string }[] = [
  { key: 'sphere', label: 'Sphere' },
  { key: 'cylinder', label: 'Cylinder' },
  { key: 'plane', label: 'Plane' },
  { key: 'cube', label: 'Cube' },
  { key: 'card', label: 'Card' },
];

const LIGHT_PRESETS: Record<
  LightPreset,
  {
    label: string;
    hemi: { sky: number; ground: number; intensity: number };
    key: { color: number; intensity: number; pos: [number, number, number] };
    rim: { color: number; intensity: number; pos: [number, number, number] };
    ambient: { color: number; intensity: number };
  }
> = {
  studio: {
    label: 'Studio',
    hemi: { sky: 0xf0f4ff, ground: 0x262a30, intensity: 0.85 },
    key: { color: 0xfffaf0, intensity: 2.25, pos: [3.2, 4.2, 3.6] },
    rim: { color: 0x9ec5ff, intensity: 0.85, pos: [-3.2, 1.8, -3.0] },
    ambient: { color: 0xffffff, intensity: 0.15 },
  },
  sun: {
    label: 'Sun',
    hemi: { sky: 0xdbeafe, ground: 0x3a2e22, intensity: 0.7 },
    key: { color: 0xfff1d6, intensity: 3.1, pos: [4.8, 5.2, 2.2] },
    rim: { color: 0x7dd3fc, intensity: 0.45, pos: [-3.0, 2.0, -3.5] },
    ambient: { color: 0xfff7ed, intensity: 0.12 },
  },
  overcast: {
    label: 'Overcast',
    hemi: { sky: 0xe2e8f0, ground: 0x333840, intensity: 1.45 },
    key: { color: 0xf1f5f9, intensity: 1.05, pos: [1.8, 5.0, 2.5] },
    rim: { color: 0xcbd5e1, intensity: 0.75, pos: [-2.5, 3.0, -2.5] },
    ambient: { color: 0xf8fafc, intensity: 0.35 },
  },
  rim: {
    label: 'Rim',
    hemi: { sky: 0x93c5fd, ground: 0x111318, intensity: 0.35 },
    key: { color: 0xfef3c7, intensity: 1.1, pos: [2.8, 2.2, 3.8] },
    rim: { color: 0x60a5fa, intensity: 3.0, pos: [-3.2, 2.6, -3.6] },
    ambient: { color: 0xffffff, intensity: 0.06 },
  },
};

const CHANNEL_FILTERS: { key: ChannelFilter; label: string }[] = [
  { key: 'rgba', label: 'RGBA' },
  { key: 'rgb', label: 'RGB' },
  { key: 'alpha', label: 'Alpha' },
  { key: 'luma', label: 'Luma' },
  { key: 'r', label: 'R' },
  { key: 'g', label: 'G' },
  { key: 'b', label: 'B' },
];

export interface TexturePreview3DProps {
  evalResult: TextureEvalResult | null;
  selectedNode: TextureFlowNode | null;
  allNodes?: TextureFlowNode[];
  isPinned?: boolean;
  onTogglePin?: () => void;
  compareNode?: TextureFlowNode | null;
  onSetCompareNodeId?: (id: string | null) => void;
  /** Nearest (pixelated) sampling instead of smooth filtering. */
  nearest?: boolean;
  quadEditMode?: boolean;
  quadDrawArmToken?: number;
  onToggleQuadEditMode?: (next: boolean) => void;
  cloneEditMode?: boolean;
  onToggleCloneEditMode?: (next: boolean) => void;
  onUpdateNodeParams?: (nodeId: string, patch: Record<string, number | string>) => void;
  onBakeQuadGrab?: (nodeId: string, replace?: boolean) => void;
}

const filterTex = (tex: THREE.Texture, nearest: boolean) => {
  tex.magFilter = nearest ? THREE.NearestFilter : THREE.LinearFilter;
  tex.minFilter = nearest ? THREE.NearestMipmapNearestFilter : THREE.LinearMipmapLinearFilter;
};

interface ThreeBundle {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  geometries: Record<PreviewShape, THREE.BufferGeometry>;
  lights: {
    hemi: THREE.HemisphereLight;
    key: THREE.DirectionalLight;
    rim: THREE.DirectionalLight;
    ambient: THREE.AmbientLight;
  };
  textures: {
    map: THREE.CanvasTexture | null;
    normalMap: THREE.CanvasTexture | null;
    roughnessMap: THREE.CanvasTexture | null;
    aoMap: THREE.CanvasTexture | null;
    displacementMap: THREE.CanvasTexture | null;
  };
}

function clampVal(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function withUv2(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const uv = geo.getAttribute('uv');
  if (uv) {
    geo.setAttribute('uv2', uv.clone());
  }
  return geo;
}

function createCrossedCardGeometry(): THREE.BufferGeometry {
  const p1 = new THREE.PlaneGeometry(1.75, 1.75, 24, 24);
  p1.rotateY(Math.PI / 4);
  const p2 = new THREE.PlaneGeometry(1.75, 1.75, 24, 24);
  p2.rotateY(-Math.PI / 4);

  const pos1 = p1.getAttribute('position') as THREE.BufferAttribute;
  const norm1 = p1.getAttribute('normal') as THREE.BufferAttribute;
  const uv1 = p1.getAttribute('uv') as THREE.BufferAttribute;
  const idx1 = p1.getIndex()!;

  const pos2 = p2.getAttribute('position') as THREE.BufferAttribute;
  const norm2 = p2.getAttribute('normal') as THREE.BufferAttribute;
  const uv2 = p2.getAttribute('uv') as THREE.BufferAttribute;
  const idx2 = p2.getIndex()!;

  const vCount1 = pos1.count;
  const totalVerts = vCount1 + pos2.count;

  const positions = new Float32Array(totalVerts * 3);
  positions.set(pos1.array as Float32Array, 0);
  positions.set(pos2.array as Float32Array, vCount1 * 3);

  const normals = new Float32Array(totalVerts * 3);
  normals.set(norm1.array as Float32Array, 0);
  normals.set(norm2.array as Float32Array, vCount1 * 3);

  const uvs = new Float32Array(totalVerts * 2);
  uvs.set(uv1.array as Float32Array, 0);
  uvs.set(uv2.array as Float32Array, vCount1 * 2);

  const indices = new Uint32Array(idx1.count + idx2.count);
  for (let i = 0; i < idx1.count; i++) {
    indices[i] = idx1.getX(i);
  }
  for (let i = 0; i < idx2.count; i++) {
    indices[idx1.count + i] = idx2.getX(i) + vCount1;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.setAttribute('uv2', new THREE.BufferAttribute(uvs.slice(), 2));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));

  p1.dispose();
  p2.dispose();
  return merged;
}

function canvasHasTransparency(canvas: HTMLCanvasElement): boolean {
  const w = canvas.width;
  const h = canvas.height;
  if (w <= 0 || h <= 0) return false;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  const data = ctx.getImageData(0, 0, w, h).data;
  for (let i = 3; i < data.length; i += 16) {
    if (data[i] < 250) return true;
  }
  return false;
}

function readCanvasImageData(canvas: HTMLCanvasElement | undefined): ImageData | null {
  if (!canvas || canvas.width <= 0 || canvas.height <= 0) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function createFilteredCanvas(
  source: HTMLCanvasElement | undefined,
  imgData: ImageData | null,
  filter: ChannelFilter
): HTMLCanvasElement | null {
  if (!source) return null;
  if (filter === 'rgba' || !imgData) return source;
  const w = imgData.width;
  const h = imgData.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return source;
  const dst = ctx.createImageData(w, h);
  const srcData = imgData.data;
  const dstData = dst.data;

  for (let i = 0; i < srcData.length; i += 4) {
    const r = srcData[i];
    const g = srcData[i + 1];
    const b = srcData[i + 2];
    const a = srcData[i + 3];
    if (filter === 'rgb') {
      dstData[i] = r;
      dstData[i + 1] = g;
      dstData[i + 2] = b;
      dstData[i + 3] = 255;
    } else {
      let v = 0;
      if (filter === 'alpha') v = a;
      else if (filter === 'luma') v = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
      else if (filter === 'r') v = r;
      else if (filter === 'g') v = g;
      else if (filter === 'b') v = b;
      dstData[i] = v;
      dstData[i + 1] = v;
      dstData[i + 2] = v;
      dstData[i + 3] = 255;
    }
  }
  ctx.putImageData(dst, 0, 0);
  return out;
}

function get2dLayout(stageW: number, stageH: number, zoom: number, pan: { x: number; y: number }) {
  const baseSize = Math.max(1, Math.min(stageW, stageH));
  const drawSize = baseSize * zoom;
  const drawX = stageW * 0.5 - drawSize * 0.5 + pan.x;
  const drawY = stageH * 0.5 - drawSize * 0.5 + pan.y;
  return { baseSize, drawSize, drawX, drawY };
}

function getQuad2dLayout(
  stageW: number,
  stageH: number,
  imgW: number,
  imgH: number,
  zoom: number,
  pan: { x: number; y: number }
) {
  const safeW = Math.max(1, imgW);
  const safeH = Math.max(1, imgH);
  const fitScale = Math.min(stageW / safeW, stageH / safeH);
  const drawW = safeW * fitScale * zoom;
  const drawH = safeH * fitScale * zoom;
  const drawX = stageW * 0.5 - drawW * 0.5 + pan.x;
  const drawY = stageH * 0.5 - drawH * 0.5 + pan.y;
  return { drawW, drawH, drawX, drawY, fitW: safeW * fitScale, fitH: safeH * fitScale };
}

export const TexturePreview3D: React.FC<TexturePreview3DProps> = ({
  evalResult,
  selectedNode,
  allNodes,
  isPinned = false,
  onTogglePin,
  compareNode = null,
  onSetCompareNodeId,
  nearest = false,
  quadEditMode = false,
  quadDrawArmToken = 0,
  onToggleQuadEditMode,
  cloneEditMode = false,
  onToggleCloneEditMode,
  onUpdateNodeParams,
  onBakeQuadGrab,
}) => {
  const [tab, setTab] = useState<PreviewTab>('3d');
  const [shape, setShape] = useState<PreviewShape>('sphere');
  const [channel, setChannel] = useState<TextureOutputChannel>('albedo');
  const [tileRepeat, setTileRepeat] = useState<1 | 2 | 3>(1);
  const [lightPreset, setLightPreset] = useState<LightPreset>('studio');
  const [autoRotate, setAutoRotate] = useState(false);
  const [relief, setRelief] = useState(0);
  const [clonePickSource, setClonePickSource] = useState(false);
  const [cloneHoverUv, setCloneHoverUv] = useState<{ u: number; v: number } | null>(null);
  const [cloneLiveSrcUv, setCloneLiveSrcUv] = useState<{ u: number; v: number } | null>(null);
  const isPaintingCloneRef = useRef(false);

  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('rgba');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [splitRatio, setSplitRatio] = useState(0.5);
  const [hoverInfo, setHoverInfo] = useState<HoverPixelInfo | null>(null);
  const [stage2dSize, setStage2dSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  const [quadImage, setQuadImage] = useState<{ img: HTMLImageElement; w: number; h: number } | null>(null);
  const [localCorners, setLocalCorners] = useState<QuadCorners | null>(null);
  const [drawPoints, setDrawPoints] = useState<QuadPoint[] | null>(null);
  const [hoverImgPt, setHoverImgPt] = useState<QuadPoint | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const stage2dRef = useRef<HTMLDivElement>(null);
  const canvas2dRef = useRef<HTMLCanvasElement>(null);
  const bundleRef = useRef<ThreeBundle | null>(null);

  const tabRef = useRef<PreviewTab>(tab);
  tabRef.current = tab;
  const autoRotateRef = useRef<boolean>(autoRotate);
  autoRotateRef.current = autoRotate;
  const tileRepeatRef = useRef<1 | 2 | 3>(tileRepeat);
  tileRepeatRef.current = tileRepeat;

  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const panRef = useRef(pan);
  panRef.current = pan;
  const isPanningRef = useRef(false);
  const isDraggingSplitRef = useRef(false);
  const isDraggingQuadRef = useRef(false);
  const lastDrawTokenRef = useRef(quadDrawArmToken);

  // Initialize Three.js scene once
  useEffect(() => {
    const host = canvasHostRef.current;
    const stage = stageRef.current;
    if (!host || !stage) return;

    // The renderer owns its canvas: after forceContextLoss() below, a remount (StrictMode, or
    // reopening the Texture Maker) must not try to get a new context from the dead canvas.
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    const canvas = renderer.domElement;
    canvas.className = 'tex-preview-canvas';
    host.appendChild(canvas);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#121417');

    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
    camera.position.set(1.5, 1.05, 2.35);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.2;
    controls.maxDistance = 6.5;
    controls.autoRotate = autoRotateRef.current;
    controls.autoRotateSpeed = 2.0;
    controls.target.set(0, 0, 0);
    controls.update();

    const preset = LIGHT_PRESETS.studio;
    const hemi = new THREE.HemisphereLight(
      preset.hemi.sky,
      preset.hemi.ground,
      preset.hemi.intensity
    );
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(preset.key.color, preset.key.intensity);
    keyLight.position.set(...preset.key.pos);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(preset.rim.color, preset.rim.intensity);
    rimLight.position.set(...preset.rim.pos);
    scene.add(rimLight);

    const ambient = new THREE.AmbientLight(preset.ambient.color, preset.ambient.intensity);
    scene.add(ambient);

    const geometries: Record<PreviewShape, THREE.BufferGeometry> = {
      sphere: withUv2(new THREE.SphereGeometry(0.92, 96, 64)),
      cylinder: withUv2(new THREE.CylinderGeometry(0.62, 0.62, 1.75, 64, 32, false)),
      plane: withUv2(new THREE.PlaneGeometry(1.95, 1.95, 128, 128)),
      cube: withUv2(new THREE.BoxGeometry(1.36, 1.36, 1.36, 24, 24, 24)),
      card: createCrossedCardGeometry(),
    };

    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 1.0,
      metalness: 0.0,
      aoMapIntensity: 1.0,
      normalScale: new THREE.Vector2(1, 1),
      side: THREE.DoubleSide,
    });

    const mesh = new THREE.Mesh(geometries.sphere, material);
    scene.add(mesh);

    const bundle: ThreeBundle = {
      renderer,
      scene,
      camera,
      controls,
      mesh,
      geometries,
      lights: { hemi, key: keyLight, rim: rimLight, ambient },
      textures: {
        map: null,
        normalMap: null,
        roughnessMap: null,
        aoMap: null,
        displacementMap: null,
      },
    };
    bundleRef.current = bundle;

    const resize = () => {
      const w = Math.max(1, stage.clientWidth);
      const h = Math.max(1, stage.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (tabRef.current === '3d') renderer.render(scene, camera);
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(stage);

    let rafId = 0;
    const renderLoop = () => {
      rafId = requestAnimationFrame(renderLoop);
      if (tabRef.current !== '3d') return;
      controls.autoRotate = autoRotateRef.current;
      controls.autoRotateSpeed = 2.0;
      controls.update();
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(renderLoop);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
      bundle.textures.map?.dispose();
      bundle.textures.normalMap?.dispose();
      bundle.textures.roughnessMap?.dispose();
      bundle.textures.aoMap?.dispose();
      bundle.textures.displacementMap?.dispose();
      material.dispose();
      geometries.sphere.dispose();
      geometries.cylinder.dispose();
      geometries.plane.dispose();
      geometries.cube.dispose();
      geometries.card.dispose();
      // dispose() alone keeps the WebGL context alive until GC; after enough Texture Maker visits the
      // browser would drop the oldest context, which can be the Studio viewport.
      renderer.forceContextLoss();
      renderer.dispose();
      canvas.remove();
      bundleRef.current = null;
    };
  }, []);

  // Update geometry when shape changes
  useEffect(() => {
    const b = bundleRef.current;
    if (!b) return;
    b.mesh.geometry = b.geometries[shape];
    if (tab === '3d') {
      b.renderer.render(b.scene, b.camera);
    }
  }, [shape, tab]);

  // Update lighting preset
  useEffect(() => {
    const b = bundleRef.current;
    if (!b) return;
    const p = LIGHT_PRESETS[lightPreset];
    b.lights.hemi.color.setHex(p.hemi.sky);
    b.lights.hemi.groundColor.setHex(p.hemi.ground);
    b.lights.hemi.intensity = p.hemi.intensity;

    b.lights.key.color.setHex(p.key.color);
    b.lights.key.intensity = p.key.intensity;
    b.lights.key.position.set(...p.key.pos);

    b.lights.rim.color.setHex(p.rim.color);
    b.lights.rim.intensity = p.rim.intensity;
    b.lights.rim.position.set(...p.rim.pos);

    b.lights.ambient.color.setHex(p.ambient.color);
    b.lights.ambient.intensity = p.ambient.intensity;

    if (tabRef.current === '3d') {
      b.renderer.render(b.scene, b.camera);
    }
  }, [lightPreset]);

  // Update autoRotate state immediately on OrbitControls
  useEffect(() => {
    const b = bundleRef.current;
    if (!b) return;
    b.controls.autoRotate = autoRotate;
    b.controls.autoRotateSpeed = 2.0;
  }, [autoRotate]);

  // Update texture repeat across all active Three.js textures when tileRepeat changes
  useEffect(() => {
    const b = bundleRef.current;
    if (!b) return;
    for (const tex of [
      b.textures.map,
      b.textures.normalMap,
      b.textures.roughnessMap,
      b.textures.aoMap,
      b.textures.displacementMap,
    ]) {
      if (tex) {
        tex.repeat.set(tileRepeat, tileRepeat);
        tex.needsUpdate = true;
      }
    }
    if (tabRef.current === '3d') {
      b.renderer.render(b.scene, b.camera);
    }
  }, [tileRepeat]);

  const selectedNodeId = selectedNode?.id ?? null;
  const selectedNodeType = selectedNode?.data.nodeType ?? null;
  const isOutputPreview = !selectedNode || selectedNode.data.nodeType === 'output';
  const selectedDef = selectedNode ? NODE_DEFS[selectedNode.data.nodeType] : null;
  const previewLabel = isOutputPreview
    ? 'PBR Output'
    : selectedNode.data.label || selectedDef?.label || 'Node';
  const targetColor = isOutputPreview
    ? CATEGORY_COLORS.Output
    : (selectedDef ? CATEGORY_COLORS[selectedDef.category] : undefined) || '#B6F36B';

  const compareIsOutput = compareNode?.data.nodeType === 'output';
  const compareDef = compareNode ? NODE_DEFS[compareNode.data.nodeType] : null;
  const compareLabel = compareIsOutput
    ? 'PBR Output'
    : compareNode?.data.label || compareDef?.label || 'Node';
  const isComparing = Boolean(compareNode);

  const isQuadGrabNode = selectedNodeType === 'quad_grab';
  const quadSrc = isQuadGrabNode ? String(selectedNode?.data.params?.src ?? '') : '';
  const canQuadEdit = isQuadGrabNode && Boolean(quadSrc);
  const activeQuadEdit = Boolean(quadEditMode && canQuadEdit);
  const activeQuadEditRef = useRef(activeQuadEdit);
  activeQuadEditRef.current = activeQuadEdit;
  const isCloneNode = selectedNodeType === 'clone_stamp';
  const activeCloneEdit = Boolean(cloneEditMode && isCloneNode);
  const activeCloneEditRef = useRef(activeCloneEdit);
  activeCloneEditRef.current = activeCloneEdit;
  const cloneStrokes = useMemo(
    () => (isCloneNode ? parseCloneStrokes(selectedNode?.data.params?.strokes) : []),
    [isCloneNode, selectedNode?.data.params?.strokes]
  );
  const cloneStrokesRef = useRef<CloneStroke[]>(cloneStrokes);
  cloneStrokesRef.current = cloneStrokes;
  const cloneBrushRadius = isCloneNode ? Math.max(0.01, Math.min(0.35, Number(selectedNode?.data.params?.brushRadius ?? 0.08))) : 0.08;
  const cloneHardness = isCloneNode ? Math.max(0, Math.min(1, Number(selectedNode?.data.params?.hardness ?? 0.45))) : 0.45;
  const cloneOpacity = isCloneNode ? Math.max(0.05, Math.min(1, Number(selectedNode?.data.params?.opacity ?? 1))) : 1;
  const cloneMode = isCloneNode && String(selectedNode?.data.params?.mode ?? 'clone') === 'heal' ? 'heal' : 'clone';
  const cloneSourceX = isCloneNode ? Math.max(0, Math.min(1, Number(selectedNode?.data.params?.sourceX ?? 0.25))) : 0.25;
  const cloneSourceY = isCloneNode ? Math.max(0, Math.min(1, Number(selectedNode?.data.params?.sourceY ?? 0.5))) : 0.5;
  const cloneTileWrap = !isCloneNode || String(selectedNode?.data.params?.tileWrap ?? 'yes') === 'yes';

  useEffect(() => {
    if (activeCloneEdit) setTab('2d');
    else {
      setClonePickSource(false);
      setCloneHoverUv(null);
      setCloneLiveSrcUv(null);
    }
  }, [activeCloneEdit]);

  const quadImageRef = useRef(quadImage);
  quadImageRef.current = quadImage;
  const drawPointsRef = useRef(drawPoints);
  drawPointsRef.current = drawPoints;

  const propCorners = useMemo(
    () => (isQuadGrabNode ? readQuadCorners(selectedNode?.data.params) : null),
    [isQuadGrabNode, selectedNode?.data.params]
  );
  const corners = localCorners ?? propCorners;
  const cornersRef = useRef(corners);
  cornersRef.current = corners;

  // Decode source image for interactive Quad Grab preview
  useEffect(() => {
    if (!quadSrc) {
      setQuadImage(null);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      setQuadImage({
        img,
        w: Math.max(1, img.naturalWidth || img.width || 1),
        h: Math.max(1, img.naturalHeight || img.height || 1),
      });
    };
    img.onerror = () => {
      if (!cancelled) setQuadImage(null);
    };
    img.src = quadSrc;
    return () => {
      cancelled = true;
    };
  }, [quadSrc]);

  // Clear local drag/draw state when node or source image changes
  useEffect(() => {
    setLocalCorners(null);
    setHoverImgPt(null);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    if (lastDrawTokenRef.current === quadDrawArmToken) {
      setDrawPoints(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedNodeId, quadSrc]);

  // Switch to 2D stage & exit A/B compare whenever quad edit mode activates
  useEffect(() => {
    if (!activeQuadEdit) return;
    setTab('2d');
    setZoom(1);
    setPan({ x: 0, y: 0 });
    if (isComparing && onSetCompareNodeId) {
      onSetCompareNodeId(null);
    }
  }, [activeQuadEdit, isComparing, onSetCompareNodeId]);

  // Arm click-to-place 4-point mode when parent increments quadDrawArmToken
  useEffect(() => {
    if (quadDrawArmToken <= 0 || quadDrawArmToken === lastDrawTokenRef.current) return;
    lastDrawTokenRef.current = quadDrawArmToken;
    if (canQuadEdit) {
      setTab('2d');
      setDrawPoints([]);
      setHoverImgPt(null);
    }
  }, [quadDrawArmToken, canQuadEdit]);

  // Escape cancels click-to-place 4-point draw mode
  useEffect(() => {
    if (drawPoints === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setDrawPoints(null);
        setHoverImgPt(null);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [drawPoints]);

  // Apply evaluated PBR channels or selected node canvas to Three.js material
  useEffect(() => {
    const b = bundleRef.current;
    if (!b || !evalResult) return;

    const rep = tileRepeatRef.current;
    const makeTex = (canvas: HTMLCanvasElement, srgb: boolean) => {
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(rep, rep);
      tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.anisotropy = 8;
      filterTex(tex, nearest);
      tex.needsUpdate = true;
      return tex;
    };

    const mat = b.mesh.material;

    // Dispose old textures cleanly before setting new ones
    b.textures.map?.dispose();
    b.textures.normalMap?.dispose();
    b.textures.roughnessMap?.dispose();
    b.textures.aoMap?.dispose();
    b.textures.displacementMap?.dispose();
    b.textures.map = null;
    b.textures.normalMap = null;
    b.textures.roughnessMap = null;
    b.textures.aoMap = null;
    b.textures.displacementMap = null;
    mat.displacementMap = null;
    mat.displacementScale = 0;
    mat.displacementBias = 0;

    if (isOutputPreview) {
      const nextMap = makeTex(evalResult.channels.albedo, true);
      const nextNormal = makeTex(evalResult.channels.normal, false);
      const nextRoughness = makeTex(evalResult.channels.roughness, false);
      const nextAo = makeTex(evalResult.channels.ao, false);

      b.textures.map = nextMap;
      b.textures.normalMap = nextNormal;
      b.textures.roughnessMap = nextRoughness;
      b.textures.aoMap = nextAo;

      const hasAlpha = canvasHasTransparency(evalResult.channels.albedo);
      mat.map = nextMap;
      mat.normalMap = nextNormal;
      mat.roughnessMap = nextRoughness;
      mat.aoMap = nextAo;
      mat.color.set('#ffffff');
      mat.roughness = 1.0;
      mat.normalScale.set(1, 1);
      mat.transparent = hasAlpha;
      mat.alphaTest = hasAlpha ? 0.02 : 0;
      mat.needsUpdate = true;
    } else {
      const nodeCanvas = selectedNodeId ? evalResult.nodeCanvases?.[selectedNodeId] : undefined;
      if (selectedNodeType === 'normal' && nodeCanvas) {
        const normalTex = makeTex(nodeCanvas, false);
        b.textures.normalMap = normalTex;
        mat.map = null;
        mat.normalMap = normalTex;
        mat.roughnessMap = null;
        mat.aoMap = null;
        mat.color.set('#9a9d9f');
        mat.roughness = 0.55;
        mat.normalScale.set(1, 1);
        mat.transparent = false;
        mat.alphaTest = 0;
        mat.needsUpdate = true;
      } else if (nodeCanvas) {
        const colorTex = makeTex(nodeCanvas, true);
        const hasAlpha = canvasHasTransparency(nodeCanvas);
        b.textures.map = colorTex;
        mat.map = colorTex;
        mat.normalMap = null;
        mat.roughnessMap = null;
        mat.aoMap = null;
        mat.color.set('#ffffff');
        mat.roughness = 0.85;
        mat.transparent = hasAlpha;
        mat.alphaTest = hasAlpha ? 0.02 : 0;
        mat.needsUpdate = true;
      } else {
        mat.map = null;
        mat.normalMap = null;
        mat.roughnessMap = null;
        mat.aoMap = null;
        mat.color.set('#ffffff');
        mat.roughness = 0.85;
        mat.transparent = false;
        mat.alphaTest = 0;
        mat.needsUpdate = true;
      }
    }

    if (tabRef.current === '3d') {
      b.renderer.render(b.scene, b.camera);
    }
  }, [evalResult, selectedNodeId, selectedNodeType, isOutputPreview, nearest]);

  // Bind / clear displacementMap independently when relief or source changes
  useEffect(() => {
    const b = bundleRef.current;
    if (!b) return;
    const mat = b.mesh.material;

    const dispCanvas = !evalResult
      ? undefined
      : isOutputPreview
        ? evalResult.channels.height
        : selectedNodeType !== 'normal' && selectedNodeId
          ? evalResult.nodeCanvases?.[selectedNodeId]
          : undefined;

    if (relief > 0 && dispCanvas) {
      if (!b.textures.displacementMap || b.textures.displacementMap.image !== dispCanvas) {
        b.textures.displacementMap?.dispose();
        const tex = new THREE.CanvasTexture(dispCanvas);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(tileRepeatRef.current, tileRepeatRef.current);
        tex.colorSpace = THREE.NoColorSpace;
        tex.anisotropy = 8;
        filterTex(tex, nearest);
        tex.needsUpdate = true;
        b.textures.displacementMap = tex;
        mat.needsUpdate = true;
      }
      const dm = b.textures.displacementMap;
      if (dm.magFilter !== (nearest ? THREE.NearestFilter : THREE.LinearFilter)) {
        filterTex(dm, nearest);
        dm.needsUpdate = true;
      }
      if (mat.displacementMap !== b.textures.displacementMap) {
        mat.displacementMap = b.textures.displacementMap;
        mat.needsUpdate = true;
      }
      mat.displacementScale = relief;
      mat.displacementBias = -relief * 0.5;
    } else {
      const hadDisp = mat.displacementMap !== null || b.textures.displacementMap !== null;
      b.textures.displacementMap?.dispose();
      b.textures.displacementMap = null;
      mat.displacementMap = null;
      mat.displacementScale = 0;
      mat.displacementBias = 0;
      if (hadDisp) {
        mat.needsUpdate = true;
      }
    }

    if (tabRef.current === '3d') {
      b.renderer.render(b.scene, b.camera);
    }
  }, [evalResult, relief, isOutputPreview, selectedNodeId, selectedNodeType, nearest]);

  // 2D Stage source canvases & ImageData caches
  const sourceCanvasB = useMemo(() => {
    if (!evalResult) return undefined;
    return isOutputPreview
      ? evalResult.channels[channel]
      : selectedNodeId
        ? evalResult.nodeCanvases?.[selectedNodeId]
        : undefined;
  }, [evalResult, isOutputPreview, channel, selectedNodeId]);

  const sourceCanvasA = useMemo(() => {
    if (!evalResult || !compareNode) return undefined;
    return compareNode.data.nodeType === 'output'
      ? evalResult.channels[channel]
      : evalResult.nodeCanvases?.[compareNode.id];
  }, [evalResult, compareNode, channel]);

  const sourceImgDataB = useMemo(() => readCanvasImageData(sourceCanvasB), [sourceCanvasB]);
  const sourceImgDataA = useMemo(() => readCanvasImageData(sourceCanvasA), [sourceCanvasA]);

  const filteredCanvasB = useMemo(
    () => createFilteredCanvas(sourceCanvasB, sourceImgDataB, channelFilter),
    [sourceCanvasB, sourceImgDataB, channelFilter]
  );
  const filteredCanvasA = useMemo(
    () => createFilteredCanvas(sourceCanvasA, sourceImgDataA, channelFilter),
    [sourceCanvasA, sourceImgDataA, channelFilter]
  );

  // Observe 2D stage size
  useEffect(() => {
    if (tab !== '2d') return;
    const el = stage2dRef.current;
    if (!el) return;
    const measure = () => {
      const w = Math.max(1, el.clientWidth);
      const h = Math.max(1, el.clientHeight);
      setStage2dSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [tab]);

  // Render 2D canvas stage
  useEffect(() => {
    if (tab !== '2d') return;
    const canvas = canvas2dRef.current;
    if (!canvas) return;
    const w = stage2dSize.w;
    const h = stage2dSize.h;
    if (w <= 0 || h <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    if (activeQuadEdit) {
      if (quadImage) {
        const { drawW, drawH, drawX, drawY } = getQuad2dLayout(
          w,
          h,
          quadImage.w,
          quadImage.h,
          zoom,
          pan
        );
        ctx.imageSmoothingEnabled = zoom < 4;
        ctx.drawImage(quadImage.img, drawX, drawY, drawW, drawH);
      }
      return;
    }

    const { drawSize, drawX, drawY } = get2dLayout(w, h, zoom, pan);
    const tileSize = drawSize / tileRepeat;
    ctx.imageSmoothingEnabled = !nearest && zoom < 3;

    const drawTiled = (img: HTMLCanvasElement | null) => {
      if (!img) return;
      for (let ty = 0; ty < tileRepeat; ty++) {
        for (let tx = 0; tx < tileRepeat; tx++) {
          ctx.drawImage(img, drawX + tx * tileSize, drawY + ty * tileSize, tileSize, tileSize);
        }
      }
    };

    if (isComparing && filteredCanvasA) {
      const splitX = w * splitRatio;

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, splitX, h);
      ctx.clip();
      drawTiled(filteredCanvasA);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.rect(splitX, 0, Math.max(0, w - splitX), h);
      ctx.clip();
      drawTiled(filteredCanvasB);
      ctx.restore();
    } else {
      drawTiled(filteredCanvasB);
    }
  }, [
    tab,
    stage2dSize,
    zoom,
    pan,
    tileRepeat,
    isComparing,
    splitRatio,
    filteredCanvasA,
    filteredCanvasB,
    nearest,
    activeQuadEdit,
    quadImage,
  ]);

  // Non-passive wheel zoom on 2D stage
  useEffect(() => {
    if (tab !== '2d') return;
    const el = stage2dRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (activeCloneEditRef.current && e.shiftKey && selectedNodeId && onUpdateNodeParams) {
        const step = e.deltaY < 0 ? 0.01 : -0.01;
        const nextR = clampVal(Math.round((cloneBrushRadius + step) * 200) / 200, 0.01, 0.35);
        onUpdateNodeParams(selectedNodeId, { brushRadius: nextR });
        return;
      }
      const rect = el.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      const prevZoom = zoomRef.current;
      const prevPan = panRef.current;
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      const maxZoom = activeQuadEditRef.current ? 12 : 8;
      const nextZoom = clampVal(prevZoom * factor, 1, maxZoom);

      if (nextZoom <= 1.005) {
        setZoom(1);
        setPan({ x: 0, y: 0 });
        return;
      }

      const k = nextZoom / prevZoom;
      const relX = mx - (w * 0.5 + prevPan.x);
      const relY = my - (h * 0.5 + prevPan.y);
      const qImg = quadImageRef.current;
      let maxPanX: number;
      let maxPanY: number;
      if (activeQuadEditRef.current && qImg) {
        const lay = getQuad2dLayout(w, h, qImg.w, qImg.h, nextZoom, { x: 0, y: 0 });
        maxPanX = Math.max(0, (lay.drawW - w) * 0.5 + lay.fitW * 0.35);
        maxPanY = Math.max(0, (lay.drawH - h) * 0.5 + lay.fitH * 0.35);
      } else {
        const baseSize = Math.min(w, h);
        maxPanX = Math.max(0, (baseSize * nextZoom - w) * 0.5 + baseSize * 0.35);
        maxPanY = Math.max(0, (baseSize * nextZoom - h) * 0.5 + baseSize * 0.35);
      }

      const nextPanX = clampVal(mx - w * 0.5 - relX * k, -maxPanX, maxPanX);
      const nextPanY = clampVal(my - h * 0.5 - relY * k, -maxPanY, maxPanY);

      setZoom(nextZoom);
      setPan({ x: nextPanX, y: nextPanY });
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [tab, selectedNodeId, onUpdateNodeParams, cloneBrushRadius]);

  const clientToCloneUv = useCallback((clientX: number, clientY: number): { u: number; v: number } | null => {
    const el = stage2dRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const mx = clientX - rect.left;
    const my = clientY - rect.top;
    const { drawSize, drawX, drawY } = get2dLayout(w, h, zoomRef.current, panRef.current);
    const nx = (mx - drawX) / drawSize;
    const ny = (my - drawY) / drawSize;
    if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return null;
    const rep = tileRepeatRef.current;
    const u = (((nx * rep) % 1) + 1) % 1;
    const vCanvas = (((ny * rep) % 1) + 1) % 1;
    // Flip Y so UV matches WebGL2 bottom-up v_uv
    return { u, v: 1 - vCanvas };
  }, []);

  const handleCloneUndo = useCallback(() => {
    if (!selectedNodeId || !onUpdateNodeParams || !cloneStrokesRef.current.length) return;
    const next = cloneStrokesRef.current.slice(0, -1);
    onUpdateNodeParams(selectedNodeId, { strokes: serializeCloneStrokes(next) });
  }, [selectedNodeId, onUpdateNodeParams]);

  const handleCloneClear = useCallback(() => {
    if (!selectedNodeId || !onUpdateNodeParams || !cloneStrokesRef.current.length) return;
    onUpdateNodeParams(selectedNodeId, { strokes: '[]' });
  }, [selectedNodeId, onUpdateNodeParams]);

  const handleClonePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!activeCloneEditRef.current || !selectedNodeId || !onUpdateNodeParams) return false;
      if (e.button === 1) return false; // middle-drag pans
      if (e.button !== 0) return false;
      const pt = clientToCloneUv(e.clientX, e.clientY);
      if (!pt) return false;
      e.preventDefault();
      e.stopPropagation();

      if (e.altKey || clonePickSource) {
        onUpdateNodeParams(selectedNodeId, {
          sourceX: Math.round(pt.u * 1000) / 1000,
          sourceY: Math.round(pt.v * 1000) / 1000,
        });
        setClonePickSource(false);
        return true;
      }

      isPaintingCloneRef.current = true;
      const ox = cloneSourceX - pt.u;
      const oy = cloneSourceY - pt.v;
      const baseStrokes = cloneStrokesRef.current;
      let curStroke: CloneStroke = {
        ox,
        oy,
        r: cloneBrushRadius,
        h: cloneHardness,
        o: cloneOpacity,
        m: cloneMode === 'heal' ? 1 : 0,
        pts: [[pt.u, pt.v]],
      };
      setCloneLiveSrcUv({ u: cloneSourceX, v: cloneSourceY });
      onUpdateNodeParams(selectedNodeId, { strokes: serializeCloneStrokes([...baseStrokes, curStroke]) });

      const onMove = (ev: PointerEvent) => {
        const p = clientToCloneUv(ev.clientX, ev.clientY);
        if (!p) return;
        setCloneHoverUv(p);
        const su = cloneTileWrap ? (((p.u + ox) % 1) + 1) % 1 : clampVal(p.u + ox, 0, 1);
        const sv = cloneTileWrap ? (((p.v + oy) % 1) + 1) % 1 : clampVal(p.v + oy, 0, 1);
        setCloneLiveSrcUv({ u: su, v: sv });
        const nextPts = appendSpacedClonePoints(curStroke.pts, p.u, p.v, curStroke.r);
        if (nextPts === curStroke.pts) return;
        curStroke = { ...curStroke, pts: nextPts };
        onUpdateNodeParams(selectedNodeId, { strokes: serializeCloneStrokes([...baseStrokes, curStroke]) });
      };

      const onUp = () => {
        isPaintingCloneRef.current = false;
        setCloneLiveSrcUv(null);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
      return true;
    },
    [
      selectedNodeId,
      onUpdateNodeParams,
      clientToCloneUv,
      clonePickSource,
      cloneSourceX,
      cloneSourceY,
      cloneBrushRadius,
      cloneHardness,
      cloneOpacity,
      cloneMode,
      cloneTileWrap,
    ]
  );

  const cloneOverlayGeom = useMemo(() => {
    if (!activeCloneEdit || tab !== '2d') return null;
    const w = Math.max(1, stage2dSize.w);
    const h = Math.max(1, stage2dSize.h);
    const { drawSize, drawX, drawY } = get2dLayout(w, h, zoom, pan);
    const tilePx = drawSize / tileRepeat;
    const uvToStage = (u: number, v: number) => ({
      x: drawX + u * tilePx,
      y: drawY + (1 - v) * tilePx,
    });
    const srcUv = cloneLiveSrcUv ?? { u: cloneSourceX, v: cloneSourceY };
    return {
      w,
      h,
      radiusPx: cloneBrushRadius * tilePx,
      srcPt: uvToStage(srcUv.u, srcUv.v),
      hoverPt: cloneHoverUv ? uvToStage(cloneHoverUv.u, cloneHoverUv.v) : null,
    };
  }, [activeCloneEdit, tab, stage2dSize, zoom, pan, tileRepeat, cloneLiveSrcUv, cloneSourceX, cloneSourceY, cloneBrushRadius, cloneHoverUv]);

  const updateHoverFromClient = useCallback(
    (clientX: number, clientY: number) => {
      const el = stage2dRef.current;
      if (!el) {
        setHoverInfo(null);
        return;
      }
      const rect = el.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      const mx = clientX - rect.left;
      const my = clientY - rect.top;

      const { drawSize, drawX, drawY } = get2dLayout(w, h, zoomRef.current, panRef.current);
      const nx = (mx - drawX) / drawSize;
      const ny = (my - drawY) / drawSize;
      if (nx < 0 || nx >= 1 || ny < 0 || ny >= 1) {
        setHoverInfo(null);
        return;
      }

      const rep = tileRepeatRef.current;
      const u = (((nx * rep) % 1) + 1) % 1;
      const v = (((ny * rep) % 1) + 1) % 1;

      const activeData =
        isComparing && sourceImgDataA && mx < w * splitRatio ? sourceImgDataA : sourceImgDataB;
      if (!activeData || activeData.width <= 0 || activeData.height <= 0) {
        setHoverInfo(null);
        return;
      }

      const px = Math.min(activeData.width - 1, Math.floor(u * activeData.width));
      const py = Math.min(activeData.height - 1, Math.floor(v * activeData.height));
      const idx = (py * activeData.width + px) * 4;
      setHoverInfo({
        u,
        v,
        r: activeData.data[idx],
        g: activeData.data[idx + 1],
        b: activeData.data[idx + 2],
        a: activeData.data[idx + 3],
      });
    },
    [isComparing, splitRatio, sourceImgDataA, sourceImgDataB]
  );

  const handle2dPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (isDraggingSplitRef.current || isDraggingQuadRef.current || isPaintingCloneRef.current) return;
      if (activeCloneEditRef.current && handleClonePointerDown(e)) return;
      const isAltOrMiddle = e.button === 1 || (e.button === 0 && e.altKey);
      if (activeQuadEditRef.current && drawPointsRef.current !== null && !isAltOrMiddle) {
        return;
      }
      if (e.button !== 0 && !isAltOrMiddle) return;
      e.preventDefault();
      isPanningRef.current = true;
      const startX = e.clientX;
      const startY = e.clientY;
      const startPan = panRef.current;
      const el = stage2dRef.current;
      if (el) el.style.cursor = 'grabbing';

      const onMove = (ev: PointerEvent) => {
        if (!stage2dRef.current) return;
        const rect = stage2dRef.current.getBoundingClientRect();
        const w = Math.max(1, rect.width);
        const h = Math.max(1, rect.height);
        const z = zoomRef.current;
        const qImg = quadImageRef.current;
        let maxPanX: number;
        let maxPanY: number;
        if (activeQuadEditRef.current && qImg) {
          const lay = getQuad2dLayout(w, h, qImg.w, qImg.h, z, { x: 0, y: 0 });
          maxPanX = Math.max(lay.fitW * 0.25, (lay.drawW - w) * 0.5 + lay.fitW * 0.35);
          maxPanY = Math.max(lay.fitH * 0.25, (lay.drawH - h) * 0.5 + lay.fitH * 0.35);
        } else {
          const baseSize = Math.min(w, h);
          maxPanX = Math.max(baseSize * 0.25, (baseSize * z - w) * 0.5 + baseSize * 0.35);
          maxPanY = Math.max(baseSize * 0.25, (baseSize * z - h) * 0.5 + baseSize * 0.35);
        }
        setPan({
          x: clampVal(startPan.x + (ev.clientX - startX), -maxPanX, maxPanX),
          y: clampVal(startPan.y + (ev.clientY - startY), -maxPanY, maxPanY),
        });
      };

      const onUp = () => {
        isPanningRef.current = false;
        if (stage2dRef.current) stage2dRef.current.style.cursor = '';
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    []
  );

  const clientToQuadImagePt = useCallback((clientX: number, clientY: number): QuadPoint | null => {
    const el = stage2dRef.current;
    const qImg = quadImageRef.current;
    if (!el || !qImg) return null;
    const rect = el.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const lay = getQuad2dLayout(w, h, qImg.w, qImg.h, zoomRef.current, panRef.current);
    return {
      x: clampVal((clientX - rect.left - lay.drawX) / Math.max(1, lay.drawW), 0, 1),
      y: clampVal((clientY - rect.top - lay.drawY) / Math.max(1, lay.drawH), 0, 1),
    };
  }, []);

  const handleQuadHandleDown = useCallback(
    (cornerIdx: 0 | 1 | 2 | 3, e: React.PointerEvent<SVGElement>) => {
      if (e.button !== 0 || e.altKey || !selectedNodeId || !onUpdateNodeParams) return;
      e.stopPropagation();
      e.preventDefault();
      const base = cornersRef.current;
      if (!base) return;
      isDraggingQuadRef.current = true;
      const nodeId = selectedNodeId;

      const onMove = (ev: PointerEvent) => {
        const pt = clientToQuadImagePt(ev.clientX, ev.clientY);
        if (!pt) return;
        const cur = cornersRef.current ?? base;
        const next: QuadCorners = [
          { ...cur[0] },
          { ...cur[1] },
          { ...cur[2] },
          { ...cur[3] },
        ];
        next[cornerIdx] = pt;
        setLocalCorners(next);
        onUpdateNodeParams(nodeId, quadCornersToParams(next));
      };

      const onUp = () => {
        isDraggingQuadRef.current = false;
        setLocalCorners(null);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [selectedNodeId, onUpdateNodeParams, clientToQuadImagePt]
  );

  const handleQuadInteriorDown = useCallback(
    (e: React.PointerEvent<SVGPolygonElement>) => {
      if (e.button !== 0 || e.altKey || !selectedNodeId || !onUpdateNodeParams) return;
      e.stopPropagation();
      e.preventDefault();
      const startCorners = cornersRef.current;
      const startPt = clientToQuadImagePt(e.clientX, e.clientY);
      if (!startCorners || !startPt) return;
      isDraggingQuadRef.current = true;
      const nodeId = selectedNodeId;
      const snapshot: QuadCorners = [
        { ...startCorners[0] },
        { ...startCorners[1] },
        { ...startCorners[2] },
        { ...startCorners[3] },
      ];
      const minX = Math.min(snapshot[0].x, snapshot[1].x, snapshot[2].x, snapshot[3].x);
      const maxX = Math.max(snapshot[0].x, snapshot[1].x, snapshot[2].x, snapshot[3].x);
      const minY = Math.min(snapshot[0].y, snapshot[1].y, snapshot[2].y, snapshot[3].y);
      const maxY = Math.max(snapshot[0].y, snapshot[1].y, snapshot[2].y, snapshot[3].y);

      const onMove = (ev: PointerEvent) => {
        const pt = clientToQuadImagePt(ev.clientX, ev.clientY);
        if (!pt) return;
        const dx = clampVal(pt.x - startPt.x, -minX, 1 - maxX);
        const dy = clampVal(pt.y - startPt.y, -minY, 1 - maxY);
        const next: QuadCorners = [
          { x: snapshot[0].x + dx, y: snapshot[0].y + dy },
          { x: snapshot[1].x + dx, y: snapshot[1].y + dy },
          { x: snapshot[2].x + dx, y: snapshot[2].y + dy },
          { x: snapshot[3].x + dx, y: snapshot[3].y + dy },
        ];
        setLocalCorners(next);
        onUpdateNodeParams(nodeId, quadCornersToParams(next));
      };

      const onUp = () => {
        isDraggingQuadRef.current = false;
        setLocalCorners(null);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [selectedNodeId, onUpdateNodeParams, clientToQuadImagePt]
  );

  const handleQuadDrawPointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (e.button !== 0 || e.altKey || !selectedNodeId || !onUpdateNodeParams) return;
      e.stopPropagation();
      e.preventDefault();
      const pt = clientToQuadImagePt(e.clientX, e.clientY);
      if (!pt) return;
      setDrawPoints((prev) => {
        const list = prev ? [...prev, pt] : [pt];
        if (list.length >= 4) {
          const ordered = orderQuadPoints([list[0], list[1], list[2], list[3]]);
          onUpdateNodeParams(selectedNodeId, quadCornersToParams(ordered));
          setHoverImgPt(null);
          return null;
        }
        return list;
      });
    },
    [selectedNodeId, onUpdateNodeParams, clientToQuadImagePt]
  );

  const handleQuadRotate90 = useCallback(() => {
    if (!selectedNodeId || !onUpdateNodeParams) return;
    const cur = String(selectedNode?.data.params?.rotate ?? '0');
    const next = cur === '0' ? '90' : cur === '90' ? '180' : cur === '180' ? '270' : '0';
    onUpdateNodeParams(selectedNodeId, { rotate: next });
  }, [selectedNodeId, selectedNode?.data.params?.rotate, onUpdateNodeParams]);

  const handleQuadReset = useCallback(() => {
    if (!selectedNodeId || !onUpdateNodeParams) return;
    setLocalCorners(null);
    setDrawPoints(null);
    setHoverImgPt(null);
    onUpdateNodeParams(selectedNodeId, { ...DEFAULT_QUAD_PARAMS });
  }, [selectedNodeId, onUpdateNodeParams]);

  const handleSplitDragStart = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    isDraggingSplitRef.current = true;

    const onMove = (ev: PointerEvent) => {
      const el = stage2dRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const ratio = clampVal((ev.clientX - rect.left) / Math.max(1, rect.width), 0.05, 0.95);
      setSplitRatio(ratio);
    };

    const onUp = () => {
      isDraggingSplitRef.current = false;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }, []);

  const handleResetView2d = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const handleToggleCompare = useCallback(() => {
    if (!onSetCompareNodeId) return;
    if (isComparing) {
      onSetCompareNodeId(null);
      return;
    }
    if (activeQuadEdit) {
      onToggleQuadEditMode?.(false);
    }
    const outputNode = allNodes?.find((n) => n.data.nodeType === 'output') ?? null;
    const nextCompareId = isOutputPreview
      ? selectedNode?.id ?? outputNode?.id ?? 'output'
      : outputNode?.id ?? 'output';
    onSetCompareNodeId(nextCompareId);
    setTab('2d');
  }, [onSetCompareNodeId, isComparing, activeQuadEdit, onToggleQuadEditMode, allNodes, isOutputPreview, selectedNode]);

  const handleSetAsA = useCallback(() => {
    if (!onSetCompareNodeId) return;
    const outputNode = allNodes?.find((n) => n.data.nodeType === 'output') ?? null;
    onSetCompareNodeId(selectedNode?.id ?? outputNode?.id ?? 'output');
  }, [onSetCompareNodeId, allNodes, selectedNode]);

  const hasTransform2d = zoom > 1.001 || Math.abs(pan.x) > 0.5 || Math.abs(pan.y) > 0.5;
  const showChannelTabs = isOutputPreview || (isComparing && compareIsOutput);

  const quadOverlayGeom = (() => {
    if (!activeQuadEdit || !quadImage || !corners || stage2dSize.w <= 0 || stage2dSize.h <= 0) {
      return null;
    }
    const { w, h } = stage2dSize;
    const lay = getQuad2dLayout(w, h, quadImage.w, quadImage.h, zoom, pan);
    const toStage = (p: QuadPoint) => ({
      x: lay.drawX + p.x * lay.drawW,
      y: lay.drawY + p.y * lay.drawH,
    });
    const pts = corners.map(toStage) as [
      { x: number; y: number },
      { x: number; y: number },
      { x: number; y: number },
      { x: number; y: number },
    ];
    const polyStr = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const maskPath = `M 0 0 H ${w} V ${h} H 0 Z M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} L ${pts[1].x.toFixed(1)} ${pts[1].y.toFixed(1)} L ${pts[2].x.toFixed(1)} ${pts[2].y.toFixed(1)} L ${pts[3].x.toFixed(1)} ${pts[3].y.toFixed(1)} Z`;

    const H = computeQuadHomography(corners);
    const gridLines: { x1: number; y1: number; x2: number; y2: number }[] = [];
    for (const frac of [0.25, 0.5, 0.75]) {
      const a = toStage(mapQuadPoint(H, frac, 0));
      const b = toStage(mapQuadPoint(H, frac, 1));
      gridLines.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
      const c = toStage(mapQuadPoint(H, 0, frac));
      const d = toStage(mapQuadPoint(H, 1, frac));
      gridLines.push({ x1: c.x, y1: c.y, x2: d.x, y2: d.y });
    }

    const drawStagePts = drawPoints ? drawPoints.map(toStage) : [];
    const hoverStagePt = hoverImgPt ? toStage(hoverImgPt) : null;
    return { w, h, pts, polyStr, maskPath, gridLines, drawStagePts, hoverStagePt };
  })();

  const cornerLabels = ['TL', 'TR', 'BR', 'BL'] as const;

  return (
    <div className="tex-preview-card">
      <div className="tex-preview-bar">
        <div className="seg sm" role="tablist" aria-label="Preview dimension">
          <button
            type="button"
            role="tab"
            aria-selected={tab === '3d'}
            className={tab === '3d' ? 'on' : ''}
            onClick={() => {
              if (activeQuadEdit) onToggleQuadEditMode?.(false);
              setTab('3d');
            }}
          >
            3D
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === '2d'}
            className={tab === '2d' ? 'on' : ''}
            onClick={() => setTab('2d')}
          >
            2D
          </button>
        </div>

        <div className="tex-preview-row">
          {canQuadEdit && (
            <button
              type="button"
              className={`tex-preview-icon-btn${activeQuadEdit ? ' on' : ''}`}
              aria-pressed={activeQuadEdit}
              title={activeQuadEdit ? 'Exit quad picker and view straightened output' : 'Pick 4 corners on source image'}
              onClick={() => onToggleQuadEditMode?.(!activeQuadEdit)}
            >
              Pick Quad
            </button>
          )}
          {isCloneNode && (
            <button
              type="button"
              className={`tex-preview-icon-btn${activeCloneEdit ? ' on' : ''}`}
              aria-pressed={activeCloneEdit}
              title={activeCloneEdit ? 'Exit Clone Stamp paint mode' : 'Paint Clone Stamp strokes in 2D preview'}
              onClick={() => onToggleCloneEditMode?.(!activeCloneEdit)}
            >
              {activeCloneEdit ? 'Done Clone' : 'Paint Clone'}
            </button>
          )}
          {tab === '2d' && (
            <span className="tex-preview-res mono">
              {activeQuadEdit && quadImage
                ? `${quadImage.w}×${quadImage.h}`
                : evalResult
                  ? `${evalResult.size}×${evalResult.size}`
                  : '—'}
            </span>
          )}
          <button
            type="button"
            className={`tex-preview-icon-btn${isComparing ? ' on' : ''}`}
            aria-pressed={isComparing}
            title={isComparing ? 'Exit A/B split compare' : 'Compare A/B in 2D'}
            disabled={!onSetCompareNodeId}
            onClick={handleToggleCompare}
          >
            A/B
          </button>
          <button
            type="button"
            className={`tex-preview-icon-btn${isPinned ? ' on' : ''}`}
            aria-pressed={isPinned}
            title={isPinned ? 'Unpin preview (follow selection)' : 'Pin current preview node'}
            disabled={!onTogglePin}
            onClick={() => onTogglePin?.()}
          >
            📌 Pin
          </button>
        </div>
      </div>

      {tab === '3d' ? (
        <>
          <div className="tex-preview-row">
            <div className="seg sm tex-preview-mesh-seg" role="group" aria-label="3D preview mesh">
              {SHAPES.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  className={shape === s.key ? 'on' : ''}
                  onClick={() => setShape(s.key)}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="tex-preview-subbar">
            <select
              className="tex-preview-select"
              aria-label="3D lighting preset"
              value={lightPreset}
              onChange={(e) => setLightPreset(e.target.value as LightPreset)}
            >
              {(Object.keys(LIGHT_PRESETS) as LightPreset[]).map((k) => (
                <option key={k} value={k}>
                  {LIGHT_PRESETS[k].label}
                </option>
              ))}
            </select>

            <button
              type="button"
              className={`tex-preview-icon-btn${autoRotate ? ' on' : ''}`}
              aria-pressed={autoRotate}
              title="Toggle 3D auto-rotation"
              onClick={() => setAutoRotate((v) => !v)}
            >
              ↻ Auto
            </button>

            <div className="seg sm" role="group" aria-label="Texture tiling repeat">
              {([1, 2, 3] as const).map((rep) => (
                <button
                  key={rep}
                  type="button"
                  className={tileRepeat === rep ? 'on' : ''}
                  onClick={() => setTileRepeat(rep)}
                >
                  {rep}×
                </button>
              ))}
            </div>
          </div>

          <div className="tex-preview-relief-row">
            <label className="tex-preview-relief-lbl" htmlFor="tex-preview-relief">
              Relief
            </label>
            <input
              id="tex-preview-relief"
              type="range"
              min={0}
              max={0.25}
              step={0.01}
              value={relief}
              style={{ '--p': `${(relief / 0.25) * 100}%` } as React.CSSProperties}
              onChange={(e) => setRelief(Number(e.target.value))}
            />
            <span className="tex-preview-relief-val mono">{relief.toFixed(2)}</span>
          </div>
        </>
      ) : activeQuadEdit ? (
        <div className="tex-preview-subbar tex-quad-toolbar">
          <button
            type="button"
            className={`tex-preview-icon-btn${drawPoints !== null ? ' on' : ''}`}
            aria-pressed={drawPoints !== null}
            title="Click 4 corners on the image to place the quad"
            onClick={() => {
              setHoverImgPt(null);
              setDrawPoints((prev) => (prev !== null ? null : []));
            }}
          >
            {drawPoints !== null ? `Cancel (${drawPoints.length}/4)` : 'Draw 4 Pts'}
          </button>

          <button
            type="button"
            className="tex-preview-icon-btn"
            title="Reset corners to default inset rectangle"
            onClick={handleQuadReset}
          >
            Reset
          </button>

          <button
            type="button"
            className="tex-preview-icon-btn"
            title="Rotate grabbed texture 90° clockwise"
            onClick={handleQuadRotate90}
          >
            ↻ 90°
          </button>

          <button
            type="button"
            className="tex-preview-icon-btn"
            title="View straightened output texture"
            onClick={() => onToggleQuadEditMode?.(false)}
          >
            View Result
          </button>

          {selectedNodeId && onBakeQuadGrab && (
            <button
              type="button"
              className="tex-preview-icon-btn"
              title="Bake grabbed texture to an Image node"
              onClick={() => onBakeQuadGrab(selectedNodeId, false)}
            >
              Bake
            </button>
          )}

          {hasTransform2d && (
            <button
              type="button"
              className="tex-preview-icon-btn"
              title="Reset 2D zoom & pan"
              onClick={handleResetView2d}
            >
              Reset Zoom ({zoom.toFixed(1)}×)
            </button>
          )}
        </div>
      ) : activeCloneEdit ? (
        <div className="tex-preview-subbar tex-quad-toolbar">
          <button
            type="button"
            className={`tex-preview-icon-btn${clonePickSource ? ' on' : ''}`}
            aria-pressed={clonePickSource}
            title="Click on the 2D preview to set clone source (or Alt+Click anytime)"
            onClick={() => setClonePickSource((v) => !v)}
          >
            {clonePickSource ? 'Click Source…' : 'Set Source'}
          </button>

          <button
            type="button"
            className={`tex-preview-icon-btn${cloneMode === 'heal' ? ' on' : ''}`}
            aria-pressed={cloneMode === 'heal'}
            title="Toggle between Clone Stamp and Healing Brush (luminance/tone matched)"
            onClick={() => {
              if (selectedNodeId && onUpdateNodeParams) {
                onUpdateNodeParams(selectedNodeId, { mode: cloneMode === 'heal' ? 'clone' : 'heal' });
              }
            }}
          >
            {cloneMode === 'heal' ? 'Heal' : 'Clone'}
          </button>

          <button
            type="button"
            className="tex-preview-icon-btn"
            disabled={!cloneStrokes.length}
            title="Undo last clone stroke"
            onClick={handleCloneUndo}
          >
            Undo
          </button>

          <button
            type="button"
            className="tex-preview-icon-btn"
            disabled={!cloneStrokes.length}
            title="Clear all clone strokes"
            onClick={handleCloneClear}
          >
            Clear ({cloneStrokes.length})
          </button>

          <div className="seg sm" role="group" aria-label="Texture tiling repeat">
            {([1, 2, 3] as const).map((rep) => (
              <button
                key={rep}
                type="button"
                className={tileRepeat === rep ? 'on' : ''}
                onClick={() => setTileRepeat(rep)}
              >
                {rep}×
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="tex-preview-subbar">
          <div className="seg sm" role="group" aria-label="Texture tiling repeat">
            {([1, 2, 3] as const).map((rep) => (
              <button
                key={rep}
                type="button"
                className={tileRepeat === rep ? 'on' : ''}
                onClick={() => setTileRepeat(rep)}
              >
                {rep}×
              </button>
            ))}
          </div>

          <select
            className="tex-preview-select"
            aria-label="Channel filter"
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value as ChannelFilter)}
          >
            {CHANNEL_FILTERS.map((f) => (
              <option key={f.key} value={f.key}>
                {f.label}
              </option>
            ))}
          </select>

          {hasTransform2d && (
            <button
              type="button"
              className="tex-preview-icon-btn"
              title="Reset 2D zoom & pan"
              onClick={handleResetView2d}
            >
              Reset ({zoom.toFixed(1)}×)
            </button>
          )}
        </div>
      )}

      <div className="tex-preview-target">
        <span className="dot" style={{ background: targetColor }} />
        <span className="tex-preview-target-lbl">
          {activeQuadEdit
            ? `Quad Picker: ${previewLabel}`
            : activeCloneEdit
              ? `Clone Paint: ${previewLabel}`
              : isComparing
                ? `A: ${compareLabel} • B: ${previewLabel}`
                : `Preview: ${previewLabel}`}
        </span>
        {isComparing && onSetCompareNodeId && (
          <button
            type="button"
            className="tex-preview-icon-btn"
            title="Set currently previewed node as A"
            onClick={handleSetAsA}
          >
            Set A
          </button>
        )}
      </div>

      <div ref={stageRef} className="tex-preview-stage">
        <div ref={canvasHostRef} style={{ display: tab === '3d' ? 'contents' : 'none' }} />

        {tab === '2d' && (
          <div
            ref={stage2dRef}
            className={`tex-preview-2d${activeCloneEdit ? ' clone-mode' : ''}`}
            onPointerDown={handle2dPointerDown}
            onPointerMove={(e) => {
              if (activeQuadEdit && drawPoints !== null) {
                setHoverImgPt(clientToQuadImagePt(e.clientX, e.clientY));
                return;
              }
              if (activeCloneEdit) {
                setCloneHoverUv(clientToCloneUv(e.clientX, e.clientY));
              }
              if (!activeQuadEdit && !isPanningRef.current && !isDraggingSplitRef.current) {
                updateHoverFromClient(e.clientX, e.clientY);
              }
            }}
            onPointerLeave={() => {
              setHoverInfo(null);
              if (activeQuadEdit) setHoverImgPt(null);
              if (activeCloneEdit) setCloneHoverUv(null);
            }}
            onDoubleClick={activeCloneEdit ? undefined : handleResetView2d}
          >
            <canvas ref={canvas2dRef} className="tex-preview-2d-canvas" />

            {activeQuadEdit && !quadImage && (
              <div className="tex-preview-empty">Loading source image…</div>
            )}

            {!activeQuadEdit && !sourceCanvasB && (
              <div className="tex-preview-empty">Evaluating…</div>
            )}

            {cloneOverlayGeom && (
              <svg
                className="tex-clone-svg"
                viewBox={`0 0 ${cloneOverlayGeom.w} ${cloneOverlayGeom.h}`}
                width={cloneOverlayGeom.w}
                height={cloneOverlayGeom.h}
                aria-label="Clone Stamp brush overlay"
              >
                {cloneOverlayGeom.hoverPt && (
                  <line
                    className="tex-clone-link"
                    x1={cloneOverlayGeom.srcPt.x}
                    y1={cloneOverlayGeom.srcPt.y}
                    x2={cloneOverlayGeom.hoverPt.x}
                    y2={cloneOverlayGeom.hoverPt.y}
                  />
                )}
                <g transform={`translate(${cloneOverlayGeom.srcPt.x}, ${cloneOverlayGeom.srcPt.y})`}>
                  <circle className="tex-clone-src-ring" r={Math.max(5, cloneOverlayGeom.radiusPx * 0.35)} />
                  <line className="tex-clone-src-cross" x1={-7} y1={0} x2={7} y2={0} />
                  <line className="tex-clone-src-cross" x1={0} y1={-7} x2={0} y2={7} />
                </g>
                {cloneOverlayGeom.hoverPt && (
                  <circle
                    className={`tex-clone-brush${clonePickSource ? ' pick' : ''}`}
                    cx={cloneOverlayGeom.hoverPt.x}
                    cy={cloneOverlayGeom.hoverPt.y}
                    r={Math.max(3, cloneOverlayGeom.radiusPx)}
                  />
                )}
              </svg>
            )}

            {quadOverlayGeom && drawPoints === null && (
              <svg
                className="tex-quad-svg"
                viewBox={`0 0 ${quadOverlayGeom.w} ${quadOverlayGeom.h}`}
                width={quadOverlayGeom.w}
                height={quadOverlayGeom.h}
                aria-label="Quad corner editor"
              >
                <path
                  className="tex-quad-mask"
                  d={quadOverlayGeom.maskPath}
                  fillRule="evenodd"
                />
                {quadOverlayGeom.gridLines.map((ln, idx) => (
                  <line
                    key={idx}
                    className="tex-quad-grid"
                    x1={ln.x1}
                    y1={ln.y1}
                    x2={ln.x2}
                    y2={ln.y2}
                  />
                ))}
                <polygon
                  className="tex-quad-poly"
                  points={quadOverlayGeom.polyStr}
                  onPointerDown={handleQuadInteriorDown}
                />
                <line
                  className="tex-quad-top-edge"
                  x1={quadOverlayGeom.pts[0].x}
                  y1={quadOverlayGeom.pts[0].y}
                  x2={quadOverlayGeom.pts[1].x}
                  y2={quadOverlayGeom.pts[1].y}
                />
                {quadOverlayGeom.pts.map((pt, i) => (
                  <g
                    key={cornerLabels[i]}
                    className={`tex-quad-handle-group${i === 0 ? ' tl' : ''}`}
                    transform={`translate(${pt.x}, ${pt.y})`}
                    onPointerDown={(e) => handleQuadHandleDown(i as 0 | 1 | 2 | 3, e)}
                  >
                    <circle className="tex-quad-handle-hit" r={14} />
                    <circle className={`tex-quad-handle${i === 0 ? ' tl' : ''}`} r={6} />
                    <text
                      className="tex-quad-handle-lbl"
                      x={0}
                      y={-11}
                      textAnchor="middle"
                    >
                      {cornerLabels[i]}
                    </text>
                  </g>
                ))}
              </svg>
            )}

            {quadOverlayGeom && drawPoints !== null && (
              <svg
                className="tex-quad-svg tex-quad-draw-overlay"
                viewBox={`0 0 ${quadOverlayGeom.w} ${quadOverlayGeom.h}`}
                width={quadOverlayGeom.w}
                height={quadOverlayGeom.h}
                aria-label="Click 4 corners on image"
                onPointerDown={handleQuadDrawPointerDown}
                onPointerMove={(e) => setHoverImgPt(clientToQuadImagePt(e.clientX, e.clientY))}
              >
                {quadOverlayGeom.drawStagePts.length > 1 && (
                  <polyline
                    className="tex-quad-draw-line"
                    points={quadOverlayGeom.drawStagePts
                      .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
                      .join(' ')}
                  />
                )}
                {quadOverlayGeom.drawStagePts.length > 0 && quadOverlayGeom.hoverStagePt && (
                  <>
                    <line
                      className="tex-quad-draw-rubber"
                      x1={quadOverlayGeom.drawStagePts[quadOverlayGeom.drawStagePts.length - 1].x}
                      y1={quadOverlayGeom.drawStagePts[quadOverlayGeom.drawStagePts.length - 1].y}
                      x2={quadOverlayGeom.hoverStagePt.x}
                      y2={quadOverlayGeom.hoverStagePt.y}
                    />
                    {quadOverlayGeom.drawStagePts.length === 3 && (
                      <line
                        className="tex-quad-draw-rubber"
                        x1={quadOverlayGeom.hoverStagePt.x}
                        y1={quadOverlayGeom.hoverStagePt.y}
                        x2={quadOverlayGeom.drawStagePts[0].x}
                        y2={quadOverlayGeom.drawStagePts[0].y}
                      />
                    )}
                  </>
                )}
                {quadOverlayGeom.drawStagePts.map((pt, i) => (
                  <g key={i} transform={`translate(${pt.x}, ${pt.y})`}>
                    <circle className={`tex-quad-handle${i === 0 ? ' tl' : ''}`} r={6} />
                    <text className="tex-quad-handle-lbl" x={0} y={-11} textAnchor="middle">
                      {i + 1}
                    </text>
                  </g>
                ))}
              </svg>
            )}

            {isComparing && compareNode && (
              <>
                <div className="tex-preview-ab-badge left">A: {compareLabel}</div>
                <div className="tex-preview-ab-badge right">B: {previewLabel}</div>
                <div
                  className="tex-preview-ab-divider"
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="A/B split divider"
                  style={{ left: `${splitRatio * 100}%` }}
                  onPointerDown={handleSplitDragStart}
                />
              </>
            )}
          </div>
        )}
      </div>

      {tab === '2d' && (
        <>
          <div className="tex-preview-pixel-bar mono">
            {activeQuadEdit
              ? drawPoints !== null
                ? `Click 4 corners on image (${drawPoints.length}/4) • Esc to cancel • Scroll to zoom`
                : 'Drag corners or quad • Scroll to zoom • Drag outside to pan'
              : activeCloneEdit
                ? clonePickSource
                  ? 'Click anywhere on texture to set Clone Source'
                  : `Alt+Click: set source • Drag: ${cloneMode === 'heal' ? 'heal' : 'clone'} • Shift+Scroll: size (${Math.round(cloneBrushRadius * 100)}%)`
                : hoverInfo
                  ? `UV ${hoverInfo.u.toFixed(2)}, ${hoverInfo.v.toFixed(2)} • RGBA ${hoverInfo.r}, ${hoverInfo.g}, ${hoverInfo.b}, ${hoverInfo.a}`
                  : 'UV —, — • RGBA —, —, —, —'}
          </div>

          {activeQuadEdit ? (
            <div className="tex-preview-node-note">
              Quad Grab • Source image ({quadImage ? `${quadImage.w}×${quadImage.h}` : '…'})
            </div>
          ) : activeCloneEdit ? (
            <div className="tex-preview-node-note">
              Clone Stamp • {cloneStrokes.length} stroke{cloneStrokes.length === 1 ? '' : 's'} • Source ({cloneSourceX.toFixed(2)}, {cloneSourceY.toFixed(2)})
            </div>
          ) : showChannelTabs ? (
            <div className="tex-ch-tabs" role="tablist" aria-label="2D output channel">
              {CHANNELS.map((ch) => (
                <button
                  key={ch.key}
                  type="button"
                  role="tab"
                  aria-selected={channel === ch.key}
                  className={channel === ch.key ? 'on' : ''}
                  onClick={() => setChannel(ch.key)}
                >
                  {ch.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="tex-preview-node-note">Single node output • {previewLabel}</div>
          )}
        </>
      )}
    </div>
  );
};
