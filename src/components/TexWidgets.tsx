/**
 * Inline editor widgets for Texture Maker params, reusable by any node:
 *  - TexCurveWidget: drag points, click to add, double-click / right-click to remove.
 *  - TexGradientWidget: click the bar to add a stop, drag stops, pick a color,
 *    drag a stop down off the bar (or press Delete) to remove it.
 * Both edit a JSON string param (see engine/rampCurve.ts) and work in a node
 * (inside React Flow: nodrag/nopan/nowheel) and in the inspector.
 */
import React, { useMemo, useRef, useState } from 'react';
import {
  CURVE_PRESETS,
  GRADIENT_PRESETS,
  gradientCss,
  makeCurveFn,
  parseCurve,
  parseGradient,
  rgbToHex,
  sampleGradientRgba,
  serializeCurve,
  serializeGradient,
  stopAlpha,
  stopToCssRgba,
  type CurvePoint,
  type GradientStop,
} from '../engine/rampCurve';
import { ed, lib } from '../engine/forgeEngine';
import { assetReaches } from '../engine/geo/assetRefs';
import { useForgeStore } from '../store/useForgeStore';

const NF = 'nodrag nopan nowheel';
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

interface WidgetProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  /** Smaller layout for use inside a graph node. */
  compact?: boolean;
}

/* ------------------------------------------------------------------- curve */

export const TexCurveWidget: React.FC<WidgetProps> = ({ label, value, onChange, compact }) => {
  const pts = useMemo(() => parseCurve(value), [value]);
  const [sel, setSel] = useState(-1);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{ idx: number; pts: CurvePoint[] } | null>(null);

  const W = 200;
  const H = compact ? 110 : 150;
  const P = 6;
  const toX = (x: number) => P + x * (W - 2 * P);
  const toY = (y: number) => H - P - y * (H - 2 * P);

  const path = useMemo(() => {
    const f = makeCurveFn(pts);
    let d = '';
    for (let i = 0; i <= 64; i++) {
      const x = i / 64;
      d += `${i ? 'L' : 'M'}${toX(x).toFixed(1)},${toY(f(x)).toFixed(1)}`;
    }
    return d;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pts, H]);

  const local = (e: React.PointerEvent | React.MouseEvent): [number, number] => {
    const r = svgRef.current!.getBoundingClientRect();
    const sx = r.width / W;
    const sy = r.height / H;
    return [clamp01(((e.clientX - r.left) / sx - P) / (W - 2 * P)), clamp01((H - P - (e.clientY - r.top) / sy) / (H - 2 * P))];
  };
  const hit = (x: number, y: number) => {
    const r = svgRef.current!.getBoundingClientRect();
    const tolX = 9 / r.width;
    const tolY = 9 / r.height;
    let best = -1;
    let bd = 1e9;
    pts.forEach(([px, py], i) => {
      const dx = (px - x) / tolX;
      const dy = (py - y) / tolY;
      const d = dx * dx + dy * dy;
      if (d < 1 && d < bd) {
        bd = d;
        best = i;
      }
    });
    return best;
  };

  const remove = (i: number) => {
    if (i < 0 || pts.length <= 2) return;
    const next = pts.filter((_, k) => k !== i);
    setSel(-1);
    onChange(serializeCurve(next));
  };

  const onDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const [x, y] = local(e);
    let idx = hit(x, y);
    let next = pts.map((p) => [...p] as CurvePoint);
    if (idx < 0) {
      next.push([x, y]);
      next.sort((a, b) => a[0] - b[0]);
      idx = next.findIndex((p) => p[0] === x && p[1] === y);
      onChange(serializeCurve(next));
    }
    setSel(idx);
    dragRef.current = { idx, pts: next };
    svgRef.current.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const dr = dragRef.current;
    if (!dr) return;
    e.stopPropagation();
    const [x, y] = local(e);
    const next = dr.pts.map((p) => [...p] as CurvePoint);
    const i = dr.idx;
    const lo = i > 0 ? next[i - 1][0] + 0.005 : 0;
    const hi = i < next.length - 1 ? next[i + 1][0] - 0.005 : 1;
    next[i] = [Math.min(hi, Math.max(lo, x)), y];
    dr.pts = next;
    onChange(serializeCurve(next));
  };
  const onUp = (e: React.PointerEvent) => {
    dragRef.current = null;
    svgRef.current.releasePointerCapture?.(e.pointerId);
  };

  return (
    <div className={`texw texw-curve${compact ? ' compact' : ''}`}>
      <div className="texw-hdr">
        <span className="texw-lbl">{label}</span>
        <select
          className={`texw-preset ${NF}`}
          aria-label={`${label} preset`}
          value=""
          onChange={(e) => {
            const pr = CURVE_PRESETS.find((p) => p.id === e.target.value);
            if (pr) {
              setSel(-1);
              onChange(pr.value);
            }
          }}
        >
          <option value="">Presets…</option>
          {CURVE_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </div>
      <svg
        ref={svgRef}
        className={`texw-curve-svg ${NF}`}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`${label} curve editor`}
        tabIndex={0}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onDoubleClick={(e) => {
          e.stopPropagation();
          const [x, y] = local(e);
          remove(hit(x, y));
        }}
        onContextMenu={(e) => {
          const [x, y] = local(e);
          const i = hit(x, y);
          if (i >= 0) {
            e.preventDefault();
            e.stopPropagation();
            remove(i);
          }
        }}
        onKeyDown={(e) => {
          if ((e.key === 'Delete' || e.key === 'Backspace') && sel >= 0) {
            e.preventDefault();
            e.stopPropagation();
            remove(sel);
          }
        }}
      >
        <rect x={P} y={P} width={W - 2 * P} height={H - 2 * P} className="texw-curve-bg" />
        {[0.25, 0.5, 0.75].map((g) => (
          <g key={g} className="texw-curve-grid">
            <line x1={toX(g)} y1={P} x2={toX(g)} y2={H - P} />
            <line x1={P} y1={toY(g)} x2={W - P} y2={toY(g)} />
          </g>
        ))}
        <line x1={toX(0)} y1={toY(0)} x2={toX(1)} y2={toY(1)} className="texw-curve-diag" />
        <path d={path} className="texw-curve-line" vectorEffect="non-scaling-stroke" />
        {pts.map(([x, y], i) => (
          <rect
            key={i}
            x={toX(x) - 3.5}
            y={toY(y) - 3.5}
            width={7}
            height={7}
            rx={1.5}
            className={`texw-curve-pt${i === sel ? ' sel' : ''}`}
          />
        ))}
      </svg>
      {!compact && <div className="texw-hint">Click to add a point · drag to move · double-click to remove</div>}
    </div>
  );
};

/* ---------------------------------------------------------------- gradient */

export const TexGradientWidget: React.FC<WidgetProps> = ({ label, value, onChange, compact }) => {
  const stops = useMemo(() => parseGradient(value), [value]);
  const [sel, setSel] = useState(0);
  const barRef = useRef<HTMLDivElement | null>(null);
  const areaRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ idx: number; stops: GradientStop[]; off: boolean } | null>(null);
  const safeSel = Math.min(Math.max(0, sel), stops.length - 1);

  const posOf = (e: React.PointerEvent | React.MouseEvent) => {
    const r = barRef.current!.getBoundingClientRect();
    return { p: clamp01((e.clientX - r.left) / r.width), below: e.clientY - r.bottom };
  };
  const commit = (next: GradientStop[], keepIdx?: number) => {
    const tagged = next.map((s, i) => ({ s, i }));
    tagged.sort((a, b) => a.s[0] - b.s[0]);
    if (keepIdx !== undefined) setSel(tagged.findIndex((t) => t.i === keepIdx));
    onChange(serializeGradient(tagged.map((t) => t.s)));
    return tagged.map((t) => t.s);
  };
  const remove = (i: number) => {
    if (stops.length <= 2) return;
    setSel(Math.max(0, i - 1));
    onChange(serializeGradient(stops.filter((_, k) => k !== i)));
  };

  const onBarDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const { p } = posOf(e);
    const rgba = sampleGradientRgba(stops, p);
    const c = rgbToHex(rgba);
    const a = rgba[3];
    const newStop: GradientStop = a < 0.999 ? [p, c, a] : [p, c];
    const next: GradientStop[] = [...stops, newStop];
    const sorted = commit(next, next.length - 1);
    const idx = sorted.findIndex((s) => s[0] === p && s[1] === c);
    dragRef.current = { idx, stops: sorted, off: false };
    areaRef.current?.setPointerCapture?.(e.pointerId);
  };
  const onStopDown = (e: React.PointerEvent, i: number) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    setSel(i);
    dragRef.current = { idx: i, stops: stops.map((s) => [...s] as GradientStop), off: false };
    areaRef.current?.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const dr = dragRef.current;
    if (!dr) return;
    if (e.buttons === 0) {
      dragRef.current = null;
      return;
    }
    e.stopPropagation();
    const { p, below } = posOf(e);
    dr.off = below > 28 && dr.stops.length > 2;
    const next = dr.stops.map((s) => [...s] as GradientStop);
    const curStop = next[dr.idx];
    const a = stopAlpha(curStop);
    next[dr.idx] = a < 0.999 ? [p, curStop[1], a] : [p, curStop[1]];
    const tagged = next.map((s, i) => ({ s, i }));
    tagged.sort((a, b) => a.s[0] - b.s[0]);
    dr.idx = tagged.findIndex((t) => t.i === dr.idx);
    dr.stops = tagged.map((t) => t.s);
    setSel(dr.idx);
    onChange(serializeGradient(dr.off ? dr.stops.filter((_, k) => k !== dr.idx) : dr.stops));
  };
  const onUp = (e: React.PointerEvent) => {
    const dr = dragRef.current;
    dragRef.current = null;
    areaRef.current?.releasePointerCapture?.(e.pointerId);
    if (dr?.off) setSel(Math.max(0, dr.idx - 1));
  };

  const cur = stops[safeSel];
  const curAlpha = cur ? stopAlpha(cur) : 1;
  return (
    <div className={`texw texw-grad${compact ? ' compact' : ''}`}>
      <div className="texw-hdr">
        <span className="texw-lbl">{label}</span>
        <select
          className={`texw-preset ${NF}`}
          aria-label={`${label} preset`}
          value=""
          onChange={(e) => {
            const pr = GRADIENT_PRESETS.find((p) => p.id === e.target.value);
            if (pr) {
              setSel(0);
              onChange(pr.value);
            }
          }}
        >
          <option value="">Presets…</option>
          {GRADIENT_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </div>
      <div
        ref={areaRef}
        className={`texw-grad-area ${NF}`}
        tabIndex={0}
        onLostPointerCapture={() => (dragRef.current = null)}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={(e) => {
          if (e.key === 'Delete' || e.key === 'Backspace') {
            e.preventDefault();
            e.stopPropagation();
            remove(safeSel);
          }
        }}
      >
        <div
          ref={barRef}
          className="texw-grad-bar"
          role="img"
          aria-label={`${label} gradient, click to add a stop`}
          onPointerDown={onBarDown}
        >
          <div className="texw-grad-bar-fill" style={{ background: gradientCss(value) }} />
        </div>
        <div className="texw-grad-stops">
          {stops.map((s, i) => (
            <div
              key={i}
              className={`texw-grad-stop${i === safeSel ? ' sel' : ''}`}
              style={{ left: `${s[0] * 100}%`, '--c': stopToCssRgba(s) } as React.CSSProperties}
              title={`${s[1]} (${Math.round(stopAlpha(s) * 100)}% alpha) at ${Math.round(s[0] * 100)}%`}
              onPointerDown={(e) => onStopDown(e, i)}
              onDoubleClick={(e) => {
                e.stopPropagation();
                remove(i);
              }}
            />
          ))}
        </div>
      </div>
      {cur && (
        <>
          <div className="texw-grad-edit">
            <label className={`texw-grad-swatch ${NF}`}>
              <span className="texw-grad-swatch-fill" style={{ background: stopToCssRgba(cur) }} />
              <input
                type="color"
                aria-label={`${label} stop color`}
                value={cur[1]}
                onChange={(e) => {
                  const next = stops.map((s) => [...s] as GradientStop);
                  const a = stopAlpha(next[safeSel]);
                  next[safeSel] = a < 0.999 ? [next[safeSel][0], e.target.value, a] : [next[safeSel][0], e.target.value];
                  onChange(serializeGradient(next));
                }}
              />
            </label>
            <span className="texw-grad-hex">{cur[1]}</span>
            <input
              type="number"
              className={`texw-grad-pos ${NF}`}
              aria-label={`${label} stop position`}
              min={0}
              max={100}
              step={1}
              value={Math.round(cur[0] * 100)}
              onChange={(e) => {
                const v = clamp01(Number(e.target.value) / 100);
                if (!Number.isFinite(v)) return;
                const next = stops.map((s) => [...s] as GradientStop);
                const a = stopAlpha(next[safeSel]);
                next[safeSel] = a < 0.999 ? [v, next[safeSel][1], a] : [v, next[safeSel][1]];
                commit(next, safeSel);
              }}
            />
            <span className="texw-grad-pct">%</span>
            <button
              type="button"
              className={`texw-btn ${NF}`}
              title="Distribute stops evenly"
              aria-label="Distribute stops evenly"
              disabled={stops.length <= 2}
              onClick={() => {
                const n = stops.length;
                const next = stops.map((s, i) => {
                  const p = n > 1 ? i / (n - 1) : 0;
                  const a = stopAlpha(s);
                  return (a < 0.999 ? [p, s[1], a] : [p, s[1]]) as GradientStop;
                });
                onChange(serializeGradient(next));
              }}
            >
              ⋯
            </button>
            <button
              type="button"
              className={`texw-btn ${NF}`}
              title="Reverse gradient"
              aria-label="Reverse gradient"
              onClick={() =>
                onChange(
                  serializeGradient(
                    stops.map((s) => {
                      const a = stopAlpha(s);
                      return (a < 0.999 ? [1 - s[0], s[1], a] : [1 - s[0], s[1]]) as GradientStop;
                    })
                  )
                )
              }
            >
              ⇄
            </button>
            <button
              type="button"
              className={`texw-btn ${NF}`}
              title="Remove stop"
              aria-label="Remove stop"
              disabled={stops.length <= 2}
              onClick={() => remove(safeSel)}
            >
              ×
            </button>
          </div>
          <div className="texw-grad-alpha">
            <span className="texw-grad-alpha-lbl">Alpha</span>
            <input
              type="range"
              className={NF}
              aria-label={`${label} stop alpha`}
              min={0}
              max={100}
              step={1}
              value={Math.round(curAlpha * 100)}
              onChange={(e) => {
                const a = clamp01(Number(e.target.value) / 100);
                if (!Number.isFinite(a)) return;
                const next = stops.map((s) => [...s] as GradientStop);
                next[safeSel] = a < 0.999 ? [next[safeSel][0], next[safeSel][1], a] : [next[safeSel][0], next[safeSel][1]];
                onChange(serializeGradient(next));
              }}
            />
            <span className="texw-grad-alpha-val">{Math.round(curAlpha * 100)}%</span>
          </div>
        </>
      )}
    </div>
  );
};

/* ------------------------------------------------------------ asset picker */

/** Library asset for Bake from Mesh; '' = whatever is open in the Studio. */
export const TexAssetSelect: React.FC<{ value: string; onChange: (id: string) => void; className?: string; label: string }> = ({
  value,
  onChange,
  className,
  label,
}) => {
  const version = useForgeStore((s) => s.version);
  void version;
  const list = [...lib.assets.values()]
    .filter((a) => (a.projectId || 'default') === (lib.projectId || 'default'))
    // Importing an asset that already contains this one would leave both empty
    .filter((a) => a.id === value || !assetReaches(a.id, ed.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  const missing = value && !lib.assets.has(value);
  return (
    <select className={className} aria-label={label} value={value || ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">Open in Studio (live)</option>
      {missing && <option value={value}>(missing asset)</option>}
      {list.map((a) => (
        <option key={a.id} value={a.id}>
          {a.name}
        </option>
      ))}
    </select>
  );
};
