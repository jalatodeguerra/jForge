import React, { useEffect, useMemo, useRef, useState } from 'react';
import { P, setSketch, sketchReference } from '../engine/forgeEngine';

/*
 * Draw branches with a pen (after ProcThreeTree / TreeGen Studio's sketch mode, MIT, SamG-Coder).
 * Strokes are drawn on the front view: one starting at the ground is a trunk, any other grows from
 * the branch it starts on. Generated branches and leaves grow on the drawn ones.
 */

type Pt = [number, number];
const W = 520;
const H = 560;
const GROUND = H - 24;

export interface SketchDialogProps {
  onClose: () => void;
  initialStrokes?: number[][];
  onCommitStrokes?: (strokes: number[][]) => void;
  title?: string;
}

export function SketchDialog({ onClose, initialStrokes, onCommitStrokes, title }: SketchDialogProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [strokes, setStrokes] = useState<number[][]>(() =>
    ((onCommitStrokes ? initialStrokes : P.tSketch) || []).map((f) => f.slice())
  );
  const [cur, setCur] = useState<Pt[] | null>(null);
  // The stroke being drawn, kept in a ref so fast pointer events never see a stale copy
  const live = useRef<Pt[] | null>(null);
  const strokesRef = useRef(strokes);
  strokesRef.current = strokes;
  const [rev, setRev] = useState(0);
  const refTree = useMemo(() => sketchReference(), [rev]);

  // World scale: fits the tree and the strokes, with room to draw above
  const view = useMemo(() => {
    let top = Math.max(4, P.tTrunkLen * 1.6);
    let wide = 2;
    for (const b of refTree) for (const [x, y] of b.pts) (top = Math.max(top, y)), (wide = Math.max(wide, Math.abs(x)));
    for (const f of strokes) for (let j = 0; j + 1 < f.length; j += 2) (top = Math.max(top, f[j + 1])), (wide = Math.max(wide, Math.abs(f[j])));
    const k = Math.min((GROUND - 20) / (top * 1.15), (W / 2 - 16) / (wide * 1.15));
    return { k };
    // Fixed while the dialog is open, so strokes don't move under the pen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const toPx = (x: number, y: number): Pt => [W / 2 + x * view.k, GROUND - y * view.k];
  const toM = (px: number, py: number): Pt => [(px - W / 2) / view.k, (GROUND - py) / view.k];

  useEffect(() => {
    const g = ref.current?.getContext('2d');
    if (!g) return;
    g.fillStyle = '#15171a';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#2b2f35';
    g.setLineDash([4, 4]);
    g.beginPath();
    g.moveTo(0, GROUND);
    g.lineTo(W, GROUND);
    g.moveTo(W / 2, 0);
    g.lineTo(W / 2, H);
    g.stroke();
    g.setLineDash([]);
    // The tree as it is now, faint
    g.lineCap = 'round';
    for (const b of refTree) {
      g.strokeStyle = b.level === 0 ? '#6b5a4a' : '#4a4f57';
      g.lineWidth = Math.max(1, Math.min(10, b.r * view.k * 1.5));
      g.beginPath();
      b.pts.forEach(([x, y], i) => (i ? g.lineTo(...toPx(x, y)) : g.moveTo(...toPx(x, y))));
      g.stroke();
    }
    const line = (f: Pt[], c: string) => {
      g.strokeStyle = c;
      g.lineWidth = 2.5;
      g.beginPath();
      f.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
      g.stroke();
    };
    for (const f of strokes) {
      const pts: Pt[] = [];
      for (let j = 0; j + 1 < f.length; j += 2) pts.push(toPx(f[j], f[j + 1]));
      line(pts, '#B6F36B');
    }
    if (cur) line(cur, '#e8ffcf');
  }, [refTree, strokes, cur, view]);

  const pos = (e: React.PointerEvent): Pt => {
    const r = ref.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
  };
  const commit = (next: number[][]) => {
    setStrokes(next);
    if (onCommitStrokes) {
      onCommitStrokes(next.map((f) => f.map((v) => Math.round(v * 1000) / 1000)));
    } else {
      setSketch(next);
    }
    setRev((v) => v + 1);
  };
  // Ctrl/Cmd+Z here undoes the last stroke (instead of the app's undo, which would leave this canvas out of date)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k !== 'z' && k !== 'y') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (k === 'z' && !e.shiftKey && strokesRef.current.length) commit(strokesRef.current.slice(0, -1));
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const endStroke = () => {
    const f = live.current;
    live.current = null;
    setCur(null);
    if (f && f.length > 2) commit(strokesRef.current.concat([f.flatMap(([x, y]) => toM(x, y))]));
  };
  const traceTrunk = () => {
    const trunks = refTree.filter((b) => b.level === 0);
    commit(trunks.map((b) => b.pts.flatMap(([x, y]) => [x, y])));
  };

  return (
    <div className="tex-studio-modal-backdrop" role="dialog" aria-modal="true" aria-label={title || 'Draw branches'} onClick={onClose}>
      <div className="tex-studio-modal" style={{ maxWidth: 840 }} onClick={(e) => e.stopPropagation()}>
        <div className="tex-studio-modal-hdr">
          <span>{title || 'Draw branches'}</span>
          <button type="button" className="btn sm" onClick={onClose}>
            Done
          </button>
        </div>
        <div style={{ padding: 16, display: 'flex', gap: 16, fontSize: 13, flexWrap: 'wrap', maxHeight: '82vh', overflow: 'auto' }}>
          <canvas
            ref={ref}
            width={W}
            height={H}
            data-testid="sketch-canvas"
            style={{ width: W, height: H, borderRadius: 8, touchAction: 'none', cursor: 'crosshair' }}
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return;
              (e.target as HTMLElement).setPointerCapture(e.pointerId);
              live.current = [pos(e)];
              setCur(live.current);
            }}
            onPointerMove={(e) => {
              const f = live.current;
              if (!f) return;
              const p = pos(e);
              const q = f[f.length - 1];
              if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= 3) {
                f.push(p);
                setCur(f.slice());
              }
            }}
            onPointerUp={endStroke}
            onPointerCancel={endStroke}
          />
          <div style={{ display: 'grid', gap: 10, alignContent: 'start', flex: '1 1 200px', maxWidth: 260 }}>
            <p style={{ margin: 0, opacity: 0.8 }}>
              Draw on the front view. A stroke that starts at the ground line is a trunk; any other grows from the branch it starts on.
              Leaves and smaller branches grow on what you draw.
            </p>
            {P.tKind === 'palm' && <p style={{ margin: 0, color: '#f3c86b' }}>Palms: draw trunks only (from the ground line).</p>}
            <p style={{ margin: 0, opacity: 0.6 }}>The faint tree is how it looks now. "Depth swing" in the Inspector spreads the branches front to back.</p>
            <button type="button" className="btn sm" onClick={traceTrunk} disabled={strokes.length > 0}>
              Start from the current trunk
            </button>
            <button type="button" className="btn sm" disabled={!strokes.length} onClick={() => commit(strokes.slice(0, -1))}>
              Undo last stroke
            </button>
            <button type="button" className="btn sm" disabled={!strokes.length} onClick={() => commit([])}>
              Clear all
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
