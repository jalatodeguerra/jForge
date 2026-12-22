import React, { useCallback, useEffect, useRef, useState } from 'react';
import { registerMaskPixels } from '../engine/geo';

export interface MaskPaintDialogProps {
  title?: string;
  mode: 'include' | 'exclude';
  initialMaskDataUrl?: string;
  onCommitMask: (dataUrl: string) => void;
  onClose: () => void;
}

const MASK_RES = 128;
const DISP_SIZE = 360;

type PaintTool = 'brush' | 'path' | 'eraser';

export const MaskPaintDialog: React.FC<MaskPaintDialogProps> = ({
  title,
  mode,
  initialMaskDataUrl,
  onCommitMask,
  onClose,
}) => {
  const displayRef = useRef<HTMLCanvasElement>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPtRef = useRef<[number, number] | null>(null);

  const [tool, setTool] = useState<PaintTool>('brush');
  const [brushSize, setBrushSize] = useState(14);
  const [softness, setSoftness] = useState(0.45);
  const [strength, setStrength] = useState(0.85);

  const ensureMaskCanvas = useCallback(() => {
    if (!maskCanvasRef.current) {
      const cv = document.createElement('canvas');
      cv.width = MASK_RES;
      cv.height = MASK_RES;
      const ctx = cv.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, MASK_RES, MASK_RES);
      }
      maskCanvasRef.current = cv;
    }
    return maskCanvasRef.current;
  }, []);

  const renderDisplay = useCallback(() => {
    const disp = displayRef.current;
    const mask = ensureMaskCanvas();
    if (!disp) return;
    const ctx = disp.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, DISP_SIZE, DISP_SIZE);
    ctx.fillStyle = '#14171c';
    ctx.fillRect(0, 0, DISP_SIZE, DISP_SIZE);

    // Subtle 4x4 terrain grid
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const p = (i / 4) * DISP_SIZE;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, DISP_SIZE);
      ctx.moveTo(0, p);
      ctx.lineTo(DISP_SIZE, p);
      ctx.stroke();
    }

    // Read grayscale mask and overlay tinted smoothly
    const mctx = mask.getContext('2d');
    if (mctx) {
      const src = mctx.getImageData(0, 0, MASK_RES, MASK_RES).data;
      const ov = document.createElement('canvas');
      ov.width = MASK_RES;
      ov.height = MASK_RES;
      const octx = ov.getContext('2d');
      if (octx) {
        const img = octx.createImageData(MASK_RES, MASK_RES);
        // Exclude (clearing/path) tinted warm sky-cyan; Include (keep painted) tinted lime
        const cr = mode === 'exclude' ? 56 : 182;
        const cg = mode === 'exclude' ? 189 : 243;
        const cb = mode === 'exclude' ? 248 : 107;
        for (let i = 0; i < MASK_RES * MASK_RES; i++) {
          const g = src[i * 4];
          img.data[i * 4] = cr;
          img.data[i * 4 + 1] = cg;
          img.data[i * 4 + 2] = cb;
          img.data[i * 4 + 3] = Math.round(g * 0.85);
        }
        octx.putImageData(img, 0, 0);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(ov, 0, 0, DISP_SIZE, DISP_SIZE);
      }
    }

    // Cardinal direction labels
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = '10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('N (−Z)', DISP_SIZE / 2, 12);
    ctx.fillText('S (+Z)', DISP_SIZE / 2, DISP_SIZE - 6);
    ctx.textAlign = 'left';
    ctx.fillText('W', 6, DISP_SIZE / 2 + 3);
    ctx.textAlign = 'right';
    ctx.fillText('E', DISP_SIZE - 6, DISP_SIZE / 2 + 3);
  }, [ensureMaskCanvas, mode]);

  useEffect(() => {
    const mask = ensureMaskCanvas();
    const ctx = mask.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, MASK_RES, MASK_RES);
    }
    if (initialMaskDataUrl) {
      const img = new Image();
      img.onload = () => {
        const mctx = mask.getContext('2d');
        if (mctx) {
          mctx.drawImage(img, 0, 0, MASK_RES, MASK_RES);
        }
        renderDisplay();
      };
      img.src = initialMaskDataUrl;
    } else {
      renderDisplay();
    }
  }, [ensureMaskCanvas, initialMaskDataUrl, renderDisplay]);

  useEffect(() => {
    renderDisplay();
  }, [mode, renderDisplay]);

  const stampDab = useCallback(
    (mx: number, my: number) => {
      const mask = ensureMaskCanvas();
      const ctx = mask.getContext('2d');
      if (!ctx) return;
      const r = Math.max(1.5, brushSize * (tool === 'path' ? 0.85 : 1));
      const innerR = r * Math.max(0, 1 - softness);
      const val = tool === 'eraser' ? 0 : 255;
      const grad = ctx.createRadialGradient(mx, my, innerR, mx, my, r);
      const alpha = tool === 'path' ? Math.max(0.6, strength) : strength;
      grad.addColorStop(0, `rgba(${val},${val},${val},${alpha})`);
      grad.addColorStop(1, `rgba(${val},${val},${val},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(mx, my, r, 0, Math.PI * 2);
      ctx.fill();
    },
    [ensureMaskCanvas, brushSize, softness, strength, tool]
  );

  const toMaskCoords = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    return [
      ((e.clientX - rect.left) / Math.max(1, rect.width)) * MASK_RES,
      ((e.clientY - rect.top) / Math.max(1, rect.height)) * MASK_RES,
    ];
  };

  const paintTo = (pt: [number, number]) => {
    const prev = lastPtRef.current;
    if (!prev) {
      stampDab(pt[0], pt[1]);
    } else {
      const dx = pt[0] - prev[0];
      const dy = pt[1] - prev[1];
      const dist = Math.hypot(dx, dy);
      const step = Math.max(1, brushSize * (tool === 'path' ? 0.2 : 0.28));
      const count = Math.max(1, Math.ceil(dist / step));
      for (let i = 1; i <= count; i++) {
        const t = i / count;
        stampDab(prev[0] + dx * t, prev[1] + dy * t);
      }
    }
    lastPtRef.current = pt;
    renderDisplay();
  };

  const handleInvert = () => {
    const mask = ensureMaskCanvas();
    const ctx = mask.getContext('2d');
    if (!ctx) return;
    const img = ctx.getImageData(0, 0, MASK_RES, MASK_RES);
    for (let i = 0; i < MASK_RES * MASK_RES; i++) {
      const g = 255 - img.data[i * 4];
      img.data[i * 4] = g;
      img.data[i * 4 + 1] = g;
      img.data[i * 4 + 2] = g;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    renderDisplay();
  };

  const handleFill = (value: 0 | 255) => {
    const mask = ensureMaskCanvas();
    const ctx = mask.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = value === 255 ? '#ffffff' : '#000000';
    ctx.fillRect(0, 0, MASK_RES, MASK_RES);
    renderDisplay();
  };

  const handleSave = () => {
    const mask = ensureMaskCanvas();
    const ctx = mask.getContext('2d');
    if (!ctx) return;
    const px = ctx.getImageData(0, 0, MASK_RES, MASK_RES).data;
    const gray = new Uint8Array(MASK_RES * MASK_RES);
    for (let i = 0; i < MASK_RES * MASK_RES; i++) {
      gray[i] = px[i * 4];
    }
    const dataUrl = mask.toDataURL('image/png');
    registerMaskPixels(dataUrl, MASK_RES, MASK_RES, gray);
    onCommitMask(dataUrl);
    onClose();
  };

  return (
    <div
      className="tex-studio-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Paint Mask / Path'}
      onClick={onClose}
    >
      <div className="tex-studio-modal" style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
        <div className="tex-studio-modal-hdr">
          <span>{title || 'Paint Mask / Path'}</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="btn sm ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="btn sm accent" onClick={handleSave}>
              Save to node
            </button>
          </div>
        </div>
        <div style={{ padding: 16, display: 'flex', gap: 16, fontSize: 12.5, flexWrap: 'wrap' }}>
          <canvas
            ref={displayRef}
            width={DISP_SIZE}
            height={DISP_SIZE}
            data-testid="mask-paint-canvas"
            style={{
              width: DISP_SIZE,
              height: DISP_SIZE,
              borderRadius: 8,
              border: '1px solid var(--line2)',
              touchAction: 'none',
              cursor: 'crosshair',
              flex: 'none',
            }}
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return;
              (e.target as HTMLElement).setPointerCapture(e.pointerId);
              drawingRef.current = true;
              lastPtRef.current = null;
              paintTo(toMaskCoords(e));
            }}
            onPointerMove={(e) => {
              if (!drawingRef.current) return;
              paintTo(toMaskCoords(e));
            }}
            onPointerUp={() => {
              drawingRef.current = false;
              lastPtRef.current = null;
            }}
            onPointerCancel={() => {
              drawingRef.current = false;
              lastPtRef.current = null;
            }}
          />

          <div style={{ display: 'grid', gap: 10, alignContent: 'start', flex: '1 1 200px', minWidth: 200 }}>
            <p style={{ margin: 0, color: 'var(--muted)', lineHeight: 1.4 }}>
              {mode === 'exclude'
                ? 'Paint where Scatter Layers should be cleared (paths, roads, meadows).'
                : 'Paint where Scatter Layers should grow.'}
            </p>

            <div className="seg sm" role="group" aria-label="Paint tool">
              {([
                ['brush', 'Brush'],
                ['path', 'Path'],
                ['eraser', 'Eraser'],
              ] as [PaintTool, string][]).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={tool === id ? 'on' : ''}
                  onClick={() => setTool(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            <label style={{ display: 'grid', gap: 4 }}>
              <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Brush Size</span>
                <span className="mono">{brushSize}</span>
              </span>
              <input
                type="range"
                min={4}
                max={40}
                step={1}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
              />
            </label>

            <label style={{ display: 'grid', gap: 4 }}>
              <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Softness</span>
                <span className="mono">{softness.toFixed(2)}</span>
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={softness}
                onChange={(e) => setSoftness(Number(e.target.value))}
              />
            </label>

            <label style={{ display: 'grid', gap: 4 }}>
              <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Strength</span>
                <span className="mono">{strength.toFixed(2)}</span>
              </span>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={strength}
                onChange={(e) => setStrength(Number(e.target.value))}
              />
            </label>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
              <button type="button" className="btn sm" onClick={handleInvert}>
                Invert
              </button>
              <button type="button" className="btn sm" onClick={() => handleFill(255)}>
                Fill
              </button>
              <button type="button" className="btn sm" onClick={() => handleFill(0)}>
                Clear
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
