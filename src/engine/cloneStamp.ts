/**
 * Non-destructive Clone Stamp / Healing Brush stroke data in normalized UV space.
 * Stored as compact JSON in `params.strokes` so saved graphs, undo/redo, and
 * resolution changes re-evaluate cleanly without baking pixels.
 */

export interface CloneStroke {
  /** Offset from destination UV to source UV: srcUV = dstUV + [ox, oy]. */
  ox: number;
  oy: number;
  /** Brush radius in normalized UV (0.005..0.45). */
  r: number;
  /** Brush hardness 0..1 (0 = soft feather, 1 = crisp edge). */
  h: number;
  /** Brush opacity 0.02..1. */
  o: number;
  /** 0 = Clone Stamp, 1 = Healing Brush (luminance/tone matched). */
  m: 0 | 1;
  /** Dab centers along the stroke in UV space [u, v]. */
  pts: [number, number][];
}

export interface CloneDab {
  dx: number;
  dy: number;
  ox: number;
  oy: number;
  r: number;
  h: number;
  o: number;
  m: 0 | 1;
}

const MAX_DABS = 2048;
const r4 = (v: number) => Math.round(v * 10000) / 10000;
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

export function parseCloneStrokes(raw: unknown): CloneStroke[] {
  if (!raw || typeof raw !== 'string') return [];
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    const out: CloneStroke[] = [];
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      const ox = Number(item.ox);
      const oy = Number(item.oy);
      const r = clamp(Number(item.r) || 0.08, 0.005, 0.45);
      const h = clamp(Number.isFinite(Number(item.h)) ? Number(item.h) : 0.45, 0, 1);
      const o = clamp(Number.isFinite(Number(item.o)) ? Number(item.o) : 1, 0.02, 1);
      const m: 0 | 1 = Number(item.m) === 1 ? 1 : 0;
      if (!Number.isFinite(ox) || !Number.isFinite(oy) || !Array.isArray(item.pts)) continue;
      const pts: [number, number][] = [];
      for (const p of item.pts) {
        if (Array.isArray(p) && p.length >= 2 && Number.isFinite(+p[0]) && Number.isFinite(+p[1])) {
          pts.push([+p[0], +p[1]]);
        }
      }
      if (pts.length > 0) out.push({ ox, oy, r, h, o, m, pts });
    }
    return out;
  } catch {
    return [];
  }
}

export function serializeCloneStrokes(strokes: CloneStroke[]): string {
  if (!strokes.length) return '[]';
  return JSON.stringify(
    strokes.map((s) => ({
      ox: r4(s.ox),
      oy: r4(s.oy),
      r: r4(s.r),
      h: r4(s.h),
      o: r4(s.o),
      m: s.m,
      pts: s.pts.map(([u, v]) => [r4(u), r4(v)]),
    }))
  );
}

export function flattenCloneDabs(strokes: CloneStroke[]): CloneDab[] {
  const out: CloneDab[] = [];
  for (const s of strokes) {
    for (const [dx, dy] of s.pts) {
      out.push({ dx, dy, ox: s.ox, oy: s.oy, r: s.r, h: s.h, o: s.o, m: s.m });
      if (out.length >= MAX_DABS) return out;
    }
  }
  return out;
}

/**
 * Appends evenly spaced dab points from the last point of `pts` to `(u, v)`
 * so fast drags produce continuous, gap-free brush strokes.
 */
export function appendSpacedClonePoints(
  pts: [number, number][],
  u: number,
  v: number,
  radius: number
): [number, number][] {
  if (!pts.length) return [[u, v]];
  const [lu, lv] = pts[pts.length - 1];
  const dist = Math.hypot(u - lu, v - lv);
  const spacing = Math.max(0.004, radius * 0.26);
  if (dist < spacing * 0.5) return pts;
  const steps = Math.max(1, Math.min(64, Math.ceil(dist / spacing)));
  const next = pts.slice();
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    next.push([lu + (u - lu) * t, lv + (v - lv) * t]);
  }
  return next;
}
