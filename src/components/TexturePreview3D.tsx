import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { TextureEvalResult, TextureOutputChannel } from '../engine/types';
import { NODE_DEFS } from '../engine/textureGraph';
import { CATEGORY_COLORS, type TextureFlowNode } from './TextureNode';

type PreviewTab = '3d' | '2d';
type PreviewShape = 'sphere' | 'cylinder' | 'plane';

const CHANNELS: { key: TextureOutputChannel; label: string }[] = [
  { key: 'albedo', label: 'Albedo' },
  { key: 'normal', label: 'Normal' },
  { key: 'roughness', label: 'Roughness' },
  { key: 'ao', label: 'AO' },
  { key: 'height', label: 'Height' },
];

interface TexturePreview3DProps {
  evalResult: TextureEvalResult | null;
  selectedNode: TextureFlowNode | null;
}

interface ThreeBundle {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  geometries: Record<PreviewShape, THREE.BufferGeometry>;
  textures: {
    map: THREE.CanvasTexture | null;
    normalMap: THREE.CanvasTexture | null;
    roughnessMap: THREE.CanvasTexture | null;
    aoMap: THREE.CanvasTexture | null;
  };
}

function withUv2(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const uv = geo.getAttribute('uv');
  if (uv) {
    geo.setAttribute('uv2', uv.clone());
  }
  return geo;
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

export const TexturePreview3D: React.FC<TexturePreview3DProps> = ({
  evalResult,
  selectedNode,
}) => {
  const [tab, setTab] = useState<PreviewTab>('3d');
  const [shape, setShape] = useState<PreviewShape>('sphere');
  const [channel, setChannel] = useState<TextureOutputChannel>('albedo');

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bundleRef = useRef<ThreeBundle | null>(null);
  const tabRef = useRef<PreviewTab>(tab);
  tabRef.current = tab;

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
    controls.target.set(0, 0, 0);
    controls.update();

    const hemi = new THREE.HemisphereLight(0xf0f4ff, 0x262a30, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffaf0, 2.25);
    keyLight.position.set(3.2, 4.2, 3.6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x9ec5ff, 0.85);
    rimLight.position.set(-3.2, 1.8, -3.0);
    scene.add(rimLight);

    const ambient = new THREE.AmbientLight(0xffffff, 0.15);
    scene.add(ambient);

    const geometries: Record<PreviewShape, THREE.BufferGeometry> = {
      sphere: withUv2(new THREE.SphereGeometry(0.92, 64, 48)),
      cylinder: withUv2(new THREE.CylinderGeometry(0.62, 0.62, 1.75, 64, 1, false)),
      plane: withUv2(new THREE.PlaneGeometry(1.95, 1.95, 1, 1)),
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
      textures: {
        map: null,
        normalMap: null,
        roughnessMap: null,
        aoMap: null,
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
      material.dispose();
      geometries.sphere.dispose();
      geometries.cylinder.dispose();
      geometries.plane.dispose();
      renderer.dispose();
      bundleRef.current = null;
    };
  }, []);

  // Update geometry and texture repeat when shape changes
  useEffect(() => {
    const b = bundleRef.current;
    if (!b) return;
    b.mesh.geometry = b.geometries[shape];
    const rep = shape === 'plane' ? 2 : 1;
    for (const tex of [
      b.textures.map,
      b.textures.normalMap,
      b.textures.roughnessMap,
      b.textures.aoMap,
    ]) {
      if (tex) {
        tex.repeat.set(rep, rep);
        tex.needsUpdate = true;
      }
    }
    if (tab === '3d') {
      b.renderer.render(b.scene, b.camera);
    }
  }, [shape, tab]);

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

  // Apply evaluated PBR channels or selected node canvas to material
  useEffect(() => {
    const b = bundleRef.current;
    if (!b || !evalResult) return;

    const rep = shape === 'plane' ? 2 : 1;
    const makeTex = (canvas: HTMLCanvasElement, srgb: boolean) => {
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(rep, rep);
      tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.anisotropy = 8;
      tex.needsUpdate = true;
      return tex;
    };

    const mat = b.mesh.material;

    // Dispose old textures cleanly before setting new ones
    b.textures.map?.dispose();
    b.textures.normalMap?.dispose();
    b.textures.roughnessMap?.dispose();
    b.textures.aoMap?.dispose();
    b.textures.map = null;
    b.textures.normalMap = null;
    b.textures.roughnessMap = null;
    b.textures.aoMap = null;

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
  }, [evalResult, shape, selectedNodeId, selectedNodeType, isOutputPreview]);

  const activeDataUrl = isOutputPreview
    ? evalResult?.channelDataUrls[channel] || ''
    : evalResult?.nodeDataUrls?.[selectedNode.id] || '';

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

        {tab === '3d' ? (
          <div className="seg sm" role="group" aria-label="3D preview mesh">
            <button
              type="button"
              className={shape === 'sphere' ? 'on' : ''}
              onClick={() => setShape('sphere')}
            >
              Sphere
            </button>
            <button
              type="button"
              className={shape === 'cylinder' ? 'on' : ''}
              onClick={() => setShape('cylinder')}
            >
              Cylinder
            </button>
            <button
              type="button"
              className={shape === 'plane' ? 'on' : ''}
              onClick={() => setShape('plane')}
            >
              Plane
            </button>
          </div>
        ) : (
          <span className="tex-preview-res mono">
            {evalResult ? `${evalResult.size}×${evalResult.size}` : '—'}
          </span>
        )}
      </div>

      <div className="tex-preview-target">
        <span className="dot" style={{ background: targetColor }} />
        <span>Preview: {previewLabel}</span>
      </div>

      <div ref={stageRef} className="tex-preview-stage">
        <canvas
          ref={canvasRef}
          className="tex-preview-canvas"
          style={{ display: tab === '3d' ? 'block' : 'none' }}
        />

        {tab === '2d' && (
          <div className="tex-preview-2d">
            {activeDataUrl ? (
              <img
                src={activeDataUrl}
                alt={isOutputPreview ? `${channel} channel` : `${previewLabel} output`}
                draggable={false}
              />
            ) : (
              <div className="tex-preview-empty">Evaluating…</div>
            )}
          </div>
        )}
      </div>

      {tab === '2d' &&
        (isOutputPreview ? (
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
        ))}
    </div>
  );
};
