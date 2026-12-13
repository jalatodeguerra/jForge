import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  clamp,
  commitControl,
  crv,
  finishControl,
  getObj,
  P0,
} from '../engine/forgeEngine';
import type { ControlDef, CurvePoint } from '../engine/types';

interface CurveEditorProps {
  control: ControlDef;
}

const GAP = 0.02;
const PAD = 8;

export const CurveEditor: React.FC<CurveEditorProps> = ({ control }) => {
  const ymin = control.ymin ?? 0;
  const ymax = control.ymax ?? 1;

  const rawPoints = (getObj(control)?.[control.key] ?? P0[control.key]) as CurvePoint[];
  const points: CurvePoint[] = Array.isArray(rawPoints) && rawPoints.length >= 2
    ? rawPoints
    : (P0[control.key] as CurvePoint[]);

  const [sel, setSel] = useState(1);
  const [focused, setFocused] = useState(false);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 280, h: 112 });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);
  const finishTimerRef = useRef<number>(0);

  const safeSel = Math.max(0, Math.min(sel, points.length - 1));

  useEffect(() => {
    if (sel !== safeSel) {
      setSel(safeSel);
    }
  }, [sel, safeSel]);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const measure = () => {
      const w = Math.max(120, cv.clientWidth || 280);
      const h = Math.max(80, cv.clientHeight || 112);
      setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(cv);
    return () => {
      ro.disconnect();
      window.clearTimeout(finishTimerRef.current);
    };
  }, []);

  const toCanvasX = useCallback((x: number, w: number) => PAD + x * (w - 2 * PAD), []);
  const toCanvasY = useCallback(
    (y: number, h: number) => h - PAD - ((y - ymin) / Math.max(1e-6, ymax - ymin)) * (h - 2 * PAD),
    [ymin, ymax]
  );

  const paint = useCallback(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const g = cv.getContext('2d');
    if (!g) return;

    const { w, h } = size;
    const dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (cv.width !== pw || cv.height !== ph) {
      cv.width = pw;
      cv.height = ph;
    }

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.lineWidth = 1;
    g.font = '9px "JetBrains Mono", monospace';

    const X = (x: number) => toCanvasX(x, w);
    const Y = (y: number) => toCanvasY(y, h);

    // 4x4 grid
    for (let i = 0; i <= 4; i++) {
      g.strokeStyle = i % 2 ? '#1b1e22' : '#23262B';
      g.beginPath();
      g.moveTo(X(i / 4), PAD);
      g.lineTo(X(i / 4), h - PAD);
      g.stroke();

      const yy = PAD + (i / 4) * (h - 2 * PAD);
      g.beginPath();
      g.moveTo(PAD, yy);
      g.lineTo(w - PAD, yy);
      g.stroke();
    }

    // Default curve dashed preview
    const def = P0[control.key] as CurvePoint[] | undefined;
    if (Array.isArray(def) && def.length >= 2) {
      g.strokeStyle = '#3a3f47';
      g.lineWidth = 1;
      g.setLineDash([4, 4]);
      g.beginPath();
      for (let i = 0; i <= 60; i++) {
        const x = i / 60;
        const y = crv(def, x);
        if (i === 0) g.moveTo(X(x), Y(y));
        else g.lineTo(X(x), Y(y));
      }
      g.stroke();
      g.setLineDash([]);
    }

    // Active monotone cubic curve
    g.strokeStyle = '#B6F36B';
    g.lineWidth = 1.75;
    g.beginPath();
    for (let i = 0; i <= 80; i++) {
      const x = i / 80;
      const y = clamp(crv(points, x), ymin, ymax);
      if (i === 0) g.moveTo(X(x), Y(y));
      else g.lineTo(X(x), Y(y));
    }
    g.stroke();

    // Control points
    points.forEach((p, i) => {
      const cx = X(p[0]);
      const cy = Y(p[1]);
      g.beginPath();
      g.arc(cx, cy, i === safeSel ? 4.5 : 3.2, 0, Math.PI * 2);
      g.fillStyle = i === safeSel ? '#B6F36B' : '#E7E9EC';
      g.fill();
      if (i === safeSel && focused) {
        g.strokeStyle = '#E7E9EC';
        g.lineWidth = 1.25;
        g.beginPath();
        g.arc(cx, cy, 7, 0, Math.PI * 2);
        g.stroke();
      }
    });

    // Axis labels
    g.fillStyle = '#6b717a';
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillText(String(ymax), PAD + 2, PAD + 1);
    g.textBaseline = 'bottom';
    g.fillText(String(ymin), PAD + 2, h - PAD - 1);
    g.textAlign = 'right';
    g.fillText(control.xl || 'base → tip', w - PAD - 2, h - PAD - 1);
    g.textAlign = 'left';
  }, [control.key, control.xl, focused, points, safeSel, size, toCanvasX, toCanvasY, ymax, ymin]);

  useEffect(() => {
    paint();
  }, [paint]);

  const evPos = (e: React.PointerEvent<HTMLCanvasElement> | React.MouseEvent<HTMLCanvasElement>): [number, number] => {
    const cv = canvasRef.current!;
    const r = cv.getBoundingClientRect();
    return [((e.clientX - r.left) * size.w) / Math.max(1, r.width), ((e.clientY - r.top) * size.h) / Math.max(1, r.height)];
  };

  const toVal = (px: number, py: number): [number, number] => [
    clamp((px - PAD) / Math.max(1, size.w - 2 * PAD), 0, 1),
    clamp(ymin + ((size.h - PAD - py) / Math.max(1, size.h - 2 * PAD)) * (ymax - ymin), ymin, ymax),
  ];

  const putPoints = (next: CurvePoint[], finish = false) => {
    const rounded: CurvePoint[] = next.map((p) => [+p[0].toFixed(3), +p[1].toFixed(3)]);
    commitControl(control, rounded);
    if (finish) finishControl(control, rounded);
    return rounded;
  };

  const movePoint = (idx: number, x: number, y: number, finish = false) => {
    const next = points.map((p) => [...p] as CurvePoint);
    if (idx > 0 && idx < next.length - 1) {
      next[idx][0] = clamp(x, next[idx - 1][0] + GAP, next[idx + 1][0] - GAP);
    }
    next[idx][1] = clamp(y, ymin, ymax);
    return putPoints(next, finish);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cv = canvasRef.current;
    if (!cv) return;
    cv.focus();
    const [px, py] = evPos(e);
    let best = -1;
    let bd = 12 * 12;
    points.forEach((p, i) => {
      const dx = toCanvasX(p[0], size.w) - px;
      const dy = toCanvasY(p[1], size.h) - py;
      const d = dx * dx + dy * dy;
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    if (best >= 0) {
      setSel(best);
      draggingRef.current = true;
      cv.setPointerCapture(e.pointerId);
      e.preventDefault();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current) return;
    const [px, py] = evPos(e);
    const [x, y] = toVal(px, py);
    movePoint(safeSel, x, y, false);
  };

  const handlePointerUp = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    finishControl(control, points);
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (points.length >= 6) return;
    const [px, py] = evPos(e);
    const [x, y] = toVal(px, py);
    let insertAt = 1;
    while (insertAt < points.length - 1 && points[insertAt][0] < x) insertAt++;
    if (x > points[insertAt - 1][0] + GAP && x < points[insertAt][0] - GAP) {
      const next = points.map((p) => [...p] as CurvePoint);
      next.splice(insertAt, 0, [x, y]);
      setSel(insertAt);
      putPoints(next, true);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const k = e.key;
    const st = e.shiftKey ? 0.05 : 0.01;
    const dy = (ymax - ymin) * st;
    const cur = points[safeSel];
    if (!cur) return;

    let handled = true;
    let edited = false;

    if (k === 'ArrowLeft') {
      movePoint(safeSel, cur[0] - st, cur[1], false);
      edited = true;
    } else if (k === 'ArrowRight') {
      movePoint(safeSel, cur[0] + st, cur[1], false);
      edited = true;
    } else if (k === 'ArrowUp') {
      movePoint(safeSel, cur[0], cur[1] + dy, false);
      edited = true;
    } else if (k === 'ArrowDown') {
      movePoint(safeSel, cur[0], cur[1] - dy, false);
      edited = true;
    } else if (k === '[' || k === 'PageUp') {
      setSel(Math.max(0, safeSel - 1));
    } else if (k === ']' || k === 'PageDown') {
      setSel(Math.min(points.length - 1, safeSel + 1));
    } else if (k === 'Insert' || k === '+' || k === '=') {
      if (points.length < 6) {
        const i = Math.min(safeSel, points.length - 2);
        const mx = (points[i][0] + points[i + 1][0]) / 2;
        const my = clamp(crv(points, mx), ymin, ymax);
        const next = points.map((p) => [...p] as CurvePoint);
        next.splice(i + 1, 0, [mx, my]);
        setSel(i + 1);
        putPoints(next, false);
        edited = true;
      }
    } else if (k === 'Delete' || k === 'Backspace') {
      if (points.length > 3 && safeSel > 0 && safeSel < points.length - 1) {
        const next = points.map((p) => [...p] as CurvePoint);
        next.splice(safeSel, 1);
        setSel(Math.min(safeSel, Math.max(1, next.length - 2)));
        putPoints(next, false);
        edited = true;
      }
    } else {
      handled = false;
    }

    if (handled) {
      e.preventDefault();
      e.stopPropagation();
      if (edited) {
        window.clearTimeout(finishTimerRef.current);
        finishTimerRef.current = window.setTimeout(() => {
          const latest = (getObj(control)?.[control.key] ?? points) as CurvePoint[];
          finishControl(control, latest);
        }, 300);
      }
    }
  };

  const handleReset = () => {
    const def = ((P0[control.key] as CurvePoint[]) || points).map((p) => [...p] as CurvePoint);
    setSel((prev) => Math.min(prev, def.length - 1));
    putPoints(def, true);
  };

  const activePoint = points[safeSel];

  return (
    <div className="row crv">
      <div className="ch">
        <div className="lbl">{control.label}</div>
        <button
          type="button"
          className="mini"
          title="Reset this curve to its default"
          onClick={handleReset}
        >
          Reset
        </button>
      </div>
      <canvas
        ref={canvasRef}
        tabIndex={0}
        role="application"
        aria-label={`${control.label} curve editor. Double-click to add a point, drag points, arrow keys nudge selected point, Delete removes point.`}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        onKeyDown={handleKeyDown}
      />
      <div className="rd" aria-live="polite">
        {activePoint
          ? `point ${safeSel + 1}/${points.length}   x ${activePoint[0].toFixed(2)}   y ${activePoint[1].toFixed(2)}`
          : ''}
      </div>
    </div>
  );
};

export default CurveEditor;
