import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { TextureEvalResult, TextureOutputChannel } from '../engine/types';
import { NODE_DEFS } from '../engine/textureGraph';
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

export const TexturePreview3D: React.FC<TexturePreview3DProps> = ({
  evalResult,
  selectedNode,
  allNodes,
  isPinned = false,
  onTogglePin,
  compareNode = null,
  onSetCompareNodeId,
  nearest = false,
}) => {
  const [tab, setTab] = useState<PreviewTab>('3d');
  const [shape, setShape] = useState<PreviewShape>('sphere');
  const [channel, setChannel] = useState<TextureOutputChannel>('albedo');
  const [tileRepeat, setTileRepeat] = useState<1 | 2 | 3>(1);
  const [lightPreset, setLightPreset] = useState<LightPreset>('studio');
  const [autoRotate, setAutoRotate] = useState(false);
  const [relief, setRelief] = useState(0);

  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('rgba');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [splitRatio, setSplitRatio] = useState(0.5);
  const [hoverInfo, setHoverInfo] = useState<HoverPixelInfo | null>(null);
  const [stage2dSize, setStage2dSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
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

  // Initialize Three.js scene once
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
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
      renderer.dispose();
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
  ]);

  // Non-passive wheel zoom on 2D stage
  useEffect(() => {
    if (tab !== '2d') return;
    const el = stage2dRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      const prevZoom = zoomRef.current;
      const prevPan = panRef.current;
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      const nextZoom = clampVal(prevZoom * factor, 1, 8);

      if (nextZoom <= 1.005) {
        setZoom(1);
        setPan({ x: 0, y: 0 });
        return;
      }

      const k = nextZoom / prevZoom;
      const relX = mx - (w * 0.5 + prevPan.x);
      const relY = my - (h * 0.5 + prevPan.y);
      const baseSize = Math.min(w, h);
      const maxPanX = Math.max(0, (baseSize * nextZoom - w) * 0.5 + baseSize * 0.35);
      const maxPanY = Math.max(0, (baseSize * nextZoom - h) * 0.5 + baseSize * 0.35);

      const nextPanX = clampVal(mx - w * 0.5 - relX * k, -maxPanX, maxPanX);
      const nextPanY = clampVal(my - h * 0.5 - relY * k, -maxPanY, maxPanY);

      setZoom(nextZoom);
      setPan({ x: nextPanX, y: nextPanY });
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [tab]);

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
      if (e.button !== 0 || isDraggingSplitRef.current) return;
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
        const baseSize = Math.min(w, h);
        const z = zoomRef.current;
        const maxPanX = Math.max(baseSize * 0.25, (baseSize * z - w) * 0.5 + baseSize * 0.35);
        const maxPanY = Math.max(baseSize * 0.25, (baseSize * z - h) * 0.5 + baseSize * 0.35);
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
    const outputNode = allNodes?.find((n) => n.data.nodeType === 'output') ?? null;
    const nextCompareId = isOutputPreview
      ? selectedNode?.id ?? outputNode?.id ?? 'output'
      : outputNode?.id ?? 'output';
    onSetCompareNodeId(nextCompareId);
    setTab('2d');
  }, [onSetCompareNodeId, isComparing, allNodes, isOutputPreview, selectedNode]);

  const handleSetAsA = useCallback(() => {
    if (!onSetCompareNodeId) return;
    const outputNode = allNodes?.find((n) => n.data.nodeType === 'output') ?? null;
    onSetCompareNodeId(selectedNode?.id ?? outputNode?.id ?? 'output');
  }, [onSetCompareNodeId, allNodes, selectedNode]);

  const hasTransform2d = zoom > 1.001 || Math.abs(pan.x) > 0.5 || Math.abs(pan.y) > 0.5;
  const showChannelTabs = isOutputPreview || (isComparing && compareIsOutput);

  return (
    <div className="tex-preview-card">
      <div className="tex-preview-bar">
        <div className="seg sm" role="tablist" aria-label="Preview dimension">
          <button
            type="button"
            role="tab"
            aria-selected={tab === '3d'}
            className={tab === '3d' ? 'on' : ''}
            onClick={() => setTab('3d')}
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
          {tab === '2d' && (
            <span className="tex-preview-res mono">
              {evalResult ? `${evalResult.size}×${evalResult.size}` : '—'}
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
          {isComparing ? `A: ${compareLabel} • B: ${previewLabel}` : `Preview: ${previewLabel}`}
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
        <canvas
          ref={canvasRef}
          className="tex-preview-canvas"
          style={{ display: tab === '3d' ? 'block' : 'none' }}
        />

        {tab === '2d' && (
          <div
            ref={stage2dRef}
            className="tex-preview-2d"
            onPointerDown={handle2dPointerDown}
            onPointerMove={(e) => {
              if (!isPanningRef.current && !isDraggingSplitRef.current) {
                updateHoverFromClient(e.clientX, e.clientY);
              }
            }}
            onPointerLeave={() => setHoverInfo(null)}
            onDoubleClick={handleResetView2d}
          >
            <canvas ref={canvas2dRef} className="tex-preview-2d-canvas" />

            {!sourceCanvasB && <div className="tex-preview-empty">Evaluating…</div>}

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
            {hoverInfo
              ? `UV ${hoverInfo.u.toFixed(2)}, ${hoverInfo.v.toFixed(2)} • RGBA ${hoverInfo.r}, ${hoverInfo.g}, ${hoverInfo.b}, ${hoverInfo.a}`
              : 'UV —, — • RGBA —, —, —, —'}
          </div>

          {showChannelTabs ? (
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
