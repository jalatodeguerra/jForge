import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { computeGeoStats, geoSetToThreeGroup, type GeoSet } from '../engine/geo';

export interface GeoPreview3DProps {
  geo: GeoSet | null;
  previewNodeLabel?: string | null;
  onResetPreview?: () => void;
  lod: number;
  onLodChange: (lod: number) => void;
  evalMs?: number;
  frameKey?: string;
}

type GeoViewMode = 'shaded' | 'wireframe' | 'normals';

function disposeObjectTree(obj: THREE.Object3D | null) {
  if (!obj) return;
  obj.traverse((x: any) => {
    if (x.geometry && typeof x.geometry.dispose === 'function') x.geometry.dispose();
    const m = x.material;
    if (m) {
      const list = Array.isArray(m) ? m : [m];
      for (const mat of list) {
        if (mat?.userData?.own && typeof mat.dispose === 'function') mat.dispose();
      }
    }
  });
}

export const GeoPreview3D: React.FC<GeoPreview3DProps> = ({
  geo,
  previewNodeLabel,
  onResetPreview,
  lod,
  onLodChange,
  evalMs = 0,
  frameKey,
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [viewMode, setViewMode] = useState<GeoViewMode>('shaded');
  const [env, setEnv] = useState<'studio' | 'sky'>('studio');
  const [showGrid, setShowGrid] = useState(true);
  const lastFramedKeyRef = useRef<string | null>(null);

  const threeRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    hemi: THREE.HemisphereLight;
    sun: THREE.DirectionalLight;
    rim: THREE.DirectionalLight;
    grid: THREE.GridHelper;
    holder: THREE.Group;
    normalMat: THREE.MeshNormalMaterial;
    wireMat: THREE.MeshBasicMaterial;
    raf: number;
  } | null>(null);

  const frameObject = useCallback(() => {
    const t = threeRef.current;
    if (!t) return;
    const box = new THREE.Box3().setFromObject(t.holder);
    if (box.isEmpty()) {
      t.controls.target.set(0, 0.8, 0);
      t.camera.position.set(3.2, 2.4, 3.8);
      t.controls.update();
      return;
    }
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(0.5, size.x, size.y, size.z);
    const dist = maxDim / (2 * Math.tan((t.camera.fov * Math.PI) / 360)) * 1.45;
    t.controls.target.copy(center);
    t.camera.position.copy(center).add(new THREE.Vector3(dist * 0.72, dist * 0.5, dist * 0.82));
    t.camera.near = Math.max(0.01, dist * 0.01);
    t.camera.far = Math.max(200, dist * 20);
    t.camera.updateProjectionMatrix();
    t.controls.update();
  }, []);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#171a1f');
    const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 300);
    camera.position.set(3.5, 2.5, 4.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, 0.8, 0);

    const hemi = new THREE.HemisphereLight(0xe6ecf3, 0x3a4048, 1.3);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff4e0, 2.2);
    sun.position.set(6, 10, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0x88b4ff, 0.65);
    rim.position.set(-5, 3, -4);
    scene.add(rim);

    const grid = new THREE.GridHelper(12, 12, 0x343a44, 0x252a32);
    scene.add(grid);

    const holder = new THREE.Group();
    scene.add(holder);

    const normalMat = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
    const wireMat = new THREE.MeshBasicMaterial({ color: 0xb6f36b, wireframe: true });

    const resize = () => {
      const w = Math.max(1, el.clientWidth);
      const h = Math.max(1, el.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      controls.update();
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);

    threeRef.current = { renderer, scene, camera, controls, hemi, sun, rim, grid, holder, normalMat, wireMat, raf };

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      while (holder.children.length > 0) {
        const ch = holder.children[0];
        holder.remove(ch);
        disposeObjectTree(ch);
      }
      normalMat.dispose();
      wireMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === el) el.removeChild(renderer.domElement);
      threeRef.current = null;
    };
  }, []);

  useEffect(() => {
    const t = threeRef.current;
    if (!t) return;
    t.grid.visible = showGrid;
    if (env === 'sky') {
      t.scene.background = new THREE.Color('#8ea7be');
      t.hemi.color.set('#e8f3ff');
      t.hemi.groundColor.set('#4c5c3d');
      t.sun.intensity = 2.6;
    } else {
      t.scene.background = new THREE.Color('#171a1f');
      t.hemi.color.set('#e6ecf3');
      t.hemi.groundColor.set('#3a4048');
      t.sun.intensity = 2.2;
    }
  }, [env, showGrid]);

  useEffect(() => {
    const t = threeRef.current;
    if (!t) return;
    while (t.holder.children.length > 0) {
      const ch = t.holder.children[0];
      t.holder.remove(ch);
      disposeObjectTree(ch);
    }
    if (geo) {
      const built = geoSetToThreeGroup(geo, { includeDebugCurvesAndPoints: true });
      built.traverse((obj: any) => {
        if (obj.isMesh) {
          obj.userData.origMat = obj.material;
          if (viewMode === 'normals') obj.material = t.normalMat;
          else if (viewMode === 'wireframe') obj.material = t.wireMat;
        }
      });
      t.holder.add(built);
      const fk = frameKey ?? '__default__';
      if (lastFramedKeyRef.current !== fk) {
        lastFramedKeyRef.current = fk;
        frameObject();
      }
    }
  }, [geo, viewMode, frameObject, frameKey]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'f') return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      frameObject();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [frameObject]);

  const stats = computeGeoStats(geo, evalMs);

  return (
    <div className="geo-preview-wrap">
      <div className="geo-preview-toolbar">
        <div className="seg sm">
          {(['shaded', 'wireframe', 'normals'] as GeoViewMode[]).map((m) => (
            <button
              key={m}
              type="button"
              className={viewMode === m ? 'on' : ''}
              onClick={() => setViewMode(m)}
            >
              {m === 'shaded' ? 'Shaded' : m === 'wireframe' ? 'Wire' : 'Normals'}
            </button>
          ))}
        </div>
        <div className="seg sm">
          {[0, 1, 2].map((l) => (
            <button key={l} type="button" className={lod === l ? 'on' : ''} onClick={() => onLodChange(l)}>
              L{l}
            </button>
          ))}
        </div>
        <button type="button" className={`btn sm ghost${env === 'sky' ? ' on' : ''}`} onClick={() => setEnv((v) => (v === 'studio' ? 'sky' : 'studio'))}>
          {env === 'studio' ? 'Studio' : 'Sky'}
        </button>
        <button type="button" className={`btn sm ghost${showGrid ? ' on' : ''}`} onClick={() => setShowGrid((v) => !v)}>
          Grid
        </button>
        <button type="button" className="btn sm ghost" title="Frame object (F)" onClick={frameObject}>
          Frame
        </button>
      </div>

      {previewNodeLabel && (
        <div className="geo-preview-banner">
          <span>Viewing: <b>{previewNodeLabel}</b></span>
          {onResetPreview && (
            <button type="button" className="btn sm" onClick={onResetPreview}>
              Reset to Output
            </button>
          )}
        </div>
      )}

      <div ref={wrapRef} className="geo-preview-canvas" />

      <div className="geo-preview-stats">
        <span><b>{stats.tris.toLocaleString()}</b> tris</span>
        <span><b>{stats.verts.toLocaleString()}</b> verts</span>
        {stats.curves > 0 && <span><b>{stats.curves}</b> crv</span>}
        {stats.points > 0 && <span><b>{stats.points}</b> pts</span>}
        {stats.instances > 0 && <span><b>{stats.instances}</b> inst</span>}
        <span className="grow" />
        <span>{evalMs.toFixed(1)} ms</span>
      </div>
    </div>
  );
};
