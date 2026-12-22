import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { setDrawnSheet, setLeafMeshFrom, P } from '../engine/forgeEngine';
import { bladeFromHalf, bladeFromOutline } from '../engine/leafMesh';

/*
 * Draw a leaf or grass blade (after ProcThreeTree / TreeGen Studio's leaf editor, MIT, SamG-Coder).
 * Drag along the right edge from the stem to the tip; the left half is mirrored. The outline
 * becomes a leaf texture, or a small folded 3D blade placed on every leaf card.
 */

type Pt = [number, number];
const DW = 360;
const DH = 450;
const K = 410; // display pixels per leaf length
const toLeaf = (px: number, py: number): Pt => [(px - DW / 2) / K, (DH - 20 - py) / K];
const toDisp = ([x, y]: Pt): Pt => [DW / 2 + x * K, DH - 20 - y * K];

/** Fewer points, at least `step` apart, ending on the last one. */
function thin(pts: Pt[], step: number): Pt[] {
  const out: Pt[] = [];
  for (const p of pts) {
    const q = out[out.length - 1];
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) >= step) out.push(p);
  }
  const last = pts[pts.length - 1];
  if (last && out[out.length - 1] !== last) out.push(last);
  return out;
}

/** Closed outline in leaf space (stem at y=0, tip at y=1) and, when mirrored, how many points the right half has. */
function outline(stroke: Pt[], mirror: boolean): { pts: Pt[]; half: number } | null {
  if (stroke.length < 3) return null;
  // Drawn from the tip down: turn it around so the stem comes first
  const s0 = stroke[0][1] > stroke[stroke.length - 1][1] ? stroke.slice().reverse() : stroke;
  let pts = thin(s0, 0.012);
  let halfN = 0;
  if (mirror) {
    const half = pts.map(([x, y]) => [Math.abs(x), y] as Pt);
    // Start and end on the midrib so the halves join cleanly
    half[0] = [0, half[0][1]];
    half[half.length - 1] = [0, half[half.length - 1][1]];
    halfN = half.length;
    pts = half.concat(
      half
        .slice(1, -1)
        .reverse()
        .map(([x, y]) => [-x, y] as Pt)
    );
  }
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const [, y] of pts) (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
  if (y1 - y0 < 0.05) return null;
  const s = 1 / (y1 - y0);
  return { pts: pts.map(([x, y]) => [x * s, (y - y0) * s] as Pt), half: halfN };
}

interface Look {
  base: string;
  tip: string;
  vein: string;
  veins: boolean;
}

/** The filled leaf, tight around its outline (x from -hw to hw, y from 0 to 1). */
function paint(pts: Pt[], look: Look, H = 1024): HTMLCanvasElement {
  let hw = 1e-3;
  for (const [x] of pts) hw = Math.max(hw, Math.abs(x));
  const W = Math.max(16, Math.min(2048, Math.round(H * 2 * hw)));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const at = ([x, y]: Pt): Pt => [((x + hw) / (2 * hw)) * W, (1 - y) * H];
  g.beginPath();
  pts.forEach((p, i) => (i ? g.lineTo(...at(p)) : g.moveTo(...at(p))));
  g.closePath();
  const grd = g.createLinearGradient(0, H, 0, 0);
  grd.addColorStop(0, look.base);
  grd.addColorStop(1, look.tip);
  g.fillStyle = grd;
  g.fill();
  g.save();
  g.clip();
  // Darker rim
  g.lineWidth = Math.max(2, W * 0.025);
  g.strokeStyle = 'rgba(0,0,0,0.18)';
  g.stroke();
  if (look.veins) {
    g.strokeStyle = look.vein;
    g.lineCap = 'round';
    g.lineWidth = Math.max(2, H * 0.012);
    g.beginPath();
    g.moveTo(...at([0, 0]));
    g.lineTo(...at([0, 0.97]));
    g.stroke();
    g.lineWidth = Math.max(1, H * 0.005);
    for (let t = 0.12; t < 0.9; t += 0.09) {
      for (const sd of [-1, 1]) {
        g.beginPath();
        g.moveTo(...at([0, t]));
        g.quadraticCurveTo(...at([sd * hw * 0.5, t + 0.04]), ...at([sd * hw * 1.1, t + 0.12]));
        g.stroke();
      }
    }
  }
  g.restore();
  return c;
}

export interface LeafDrawDialogProps {
  onClose: () => void;
  onCommitImage?: (dataUrl: string) => void;
}

export function LeafDrawDialog({ onClose, onCommitImage }: LeafDrawDialogProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [stroke, setStroke] = useState<Pt[]>([]);
  const [mirror, setMirror] = useState(true);
  const [look, setLook] = useState<Look>({ base: '#3f7a2c', tip: '#7fb83f', vein: '#a9d26a', veins: true });
  const [fold, setFold] = useState(0.06);
  const [busy, setBusy] = useState(false);
  const drawing = useRef(false);
  const shape = outline(stroke, mirror);
  const pts = shape?.pts ?? null;
  const grass = P.mode === 'grass';
  const palm = P.mode === 'tree' && P.tKind === 'palm';

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const g = cv.getContext('2d')!;
    g.clearRect(0, 0, DW, DH);
    g.fillStyle = '#15171a';
    g.fillRect(0, 0, DW, DH);
    // Guides: midrib, stem and tip lines
    g.strokeStyle = '#2b2f35';
    g.setLineDash([4, 4]);
    g.beginPath();
    g.moveTo(DW / 2, 0);
    g.lineTo(DW / 2, DH);
    g.moveTo(0, DH - 20);
    g.lineTo(DW, DH - 20);
    g.moveTo(0, DH - 20 - K);
    g.lineTo(DW, DH - 20 - K);
    g.stroke();
    g.setLineDash([]);
    if (pts) {
      const img = paint(pts, look, 512);
      let hw = 0;
      for (const [x] of pts) hw = Math.max(hw, Math.abs(x));
      // Shown at the size it was drawn (the outline is rescaled to length 1)
      let y0 = Infinity;
      let y1 = -Infinity;
      for (const [, y] of stroke) (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
      const len = (y1 - y0) * K;
      const [ox, oy] = toDisp([0, y0]);
      g.drawImage(img, ox - hw * len, oy - len, 2 * hw * len, len);
    }
    if (stroke.length) {
      g.strokeStyle = '#B6F36B';
      g.lineWidth = 2;
      g.beginPath();
      stroke.forEach((p, i) => (i ? g.lineTo(...toDisp(p)) : g.moveTo(...toDisp(p))));
      g.stroke();
    }
  }, [stroke, mirror, look]);

  const pos = (e: React.PointerEvent): Pt => {
    const r = ref.current!.getBoundingClientRect();
    return toLeaf(((e.clientX - r.left) / r.width) * DW, ((e.clientY - r.top) / r.height) * DH);
  };

  const useTexture = async () => {
    if (!pts) return;
    setBusy(true);
    try {
      if (onCommitImage) {
        const leafCv = paint(pts, look, 512);
        // Center into a square transparent canvas for clean UV cards and thumbnails
        const sq = document.createElement('canvas');
        sq.width = 512;
        sq.height = 512;
        const sctx = sq.getContext('2d');
        if (sctx) {
          const s = Math.min(480 / leafCv.width, 480 / leafCv.height);
          const w = leafCv.width * s;
          const h = leafCv.height * s;
          sctx.drawImage(leafCv, (512 - w) / 2, (512 - h) / 2, w, h);
        }
        onCommitImage(sq.toDataURL('image/png'));
      } else {
        await setDrawnSheet(paint(pts, look).toDataURL('image/png'));
      }
      onClose();
    } finally {
      setBusy(false);
    }
  };
  const use3D = async () => {
    if (!pts) return;
    setBusy(true);
    try {
      const tex = new THREE.CanvasTexture(paint(pts, look, 512));
      tex.colorSpace = THREE.SRGBColorSpace;
      // Mirrored: a light strip folded down the midrib (about 32 triangles); otherwise the outline, triangulated
      const half = pts.slice(0, shape!.half);
      const mesh = mirror && half.length > 2 ? bladeFromHalf(half, tex, fold) : bladeFromOutline(thin(pts, 0.07), tex, fold);
      try {
        await setLeafMeshFrom(mesh);
      } finally {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
        tex.dispose();
      }
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const color = (k: keyof Look, label: string) => (
    <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
      <input type="color" value={look[k] as string} onChange={(e) => setLook({ ...look, [k]: e.target.value })} />
      {label}
    </label>
  );

  return (
    <div className="tex-studio-modal-backdrop" role="dialog" aria-modal="true" aria-label="Draw a leaf" onClick={onClose}>
      <div className="tex-studio-modal" style={{ maxWidth: 720 }} onClick={(e) => e.stopPropagation()}>
        <div className="tex-studio-modal-hdr">
          <span>{grass ? 'Draw a grass blade' : 'Draw a leaf'}</span>
          <button type="button" className="btn sm" onClick={onClose}>
            Close
          </button>
        </div>
        <div style={{ padding: 16, display: 'flex', gap: 16, fontSize: 13, flexWrap: 'wrap', maxHeight: '80vh', overflow: 'auto' }}>
          <canvas
            ref={ref}
            width={DW}
            height={DH}
            data-testid="leaf-draw-canvas"
            style={{ width: DW, height: DH, borderRadius: 8, touchAction: 'none', cursor: 'crosshair' }}
            onPointerDown={(e) => {
              (e.target as HTMLElement).setPointerCapture(e.pointerId);
              drawing.current = true;
              setStroke([pos(e)]);
            }}
            onPointerMove={(e) => {
              if (drawing.current) {
                const p = pos(e);
                setStroke((s) => s.concat([p]));
              }
            }}
            onPointerUp={() => (drawing.current = false)}
          />
          <div style={{ display: 'grid', gap: 10, alignContent: 'start', flex: '1 1 220px', minWidth: 220, maxWidth: 300 }}>
            <p style={{ margin: 0, opacity: 0.8 }}>
              {mirror
                ? 'Drag along the right edge, from the stem (bottom line) up to the tip. The left half is mirrored.'
                : 'Drag the whole outline in one stroke, starting at the stem.'}
            </p>
            <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input type="checkbox" checked={mirror} onChange={(e) => setMirror(e.target.checked)} />
              Mirror (draw one half)
            </label>
            {color('base', 'Base colour')}
            {color('tip', 'Tip colour')}
            <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input type="checkbox" checked={look.veins} onChange={(e) => setLook({ ...look, veins: e.target.checked })} />
              Veins
            </label>
            {look.veins && color('vein', 'Vein colour')}
            <label style={{ display: 'grid', gap: 4 }}>
              3D fold along the midrib
              <input type="range" min={0} max={0.25} step={0.01} value={fold} onChange={(e) => setFold(Number(e.target.value))} />
            </label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn accent" disabled={!pts || busy} onClick={() => void useTexture()}>
                {onCommitImage ? 'Save to node' : 'Use as leaf texture'}
              </button>
              {!onCommitImage && !grass && !palm && (
                <button type="button" className="btn" disabled={!pts || busy} onClick={() => void use3D()}>
                  Use as 3D leaf
                </button>
              )}
              <button type="button" className="btn sm" disabled={!stroke.length} onClick={() => setStroke([])}>
                Clear
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
