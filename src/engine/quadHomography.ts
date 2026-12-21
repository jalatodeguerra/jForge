export interface QuadPoint {
  x: number;
  y: number;
}

/** Ordered quad corners in top-left normalized image space [0, 1]²: [TL, TR, BR, BL]. */
export type QuadCorners = [QuadPoint, QuadPoint, QuadPoint, QuadPoint];

export const DEFAULT_QUAD_CORNERS: QuadCorners = [
  { x: 0.1, y: 0.1 },
  { x: 0.9, y: 0.1 },
  { x: 0.9, y: 0.9 },
  { x: 0.1, y: 0.9 },
];

export const DEFAULT_QUAD_PARAMS: Record<string, number> = {
  p0x: 0.1,
  p0y: 0.1,
  p1x: 0.9,
  p1y: 0.1,
  p2x: 0.9,
  p2y: 0.9,
  p3x: 0.1,
  p3y: 0.9,
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function parseCoord(raw: number | string | undefined, fallback: number): number {
  const n = typeof raw === 'number' ? raw : Number(raw);
  return clamp01(Number.isFinite(n) ? n : fallback);
}

/** Reads p0x..p3y node params into normalized [TL, TR, BR, BL] corners in [0, 1]². */
export function readQuadCorners(params?: Record<string, number | string>): QuadCorners {
  const d = DEFAULT_QUAD_CORNERS;
  return [
    { x: parseCoord(params?.p0x, d[0].x), y: parseCoord(params?.p0y, d[0].y) },
    { x: parseCoord(params?.p1x, d[1].x), y: parseCoord(params?.p1y, d[1].y) },
    { x: parseCoord(params?.p2x, d[2].x), y: parseCoord(params?.p2y, d[2].y) },
    { x: parseCoord(params?.p3x, d[3].x), y: parseCoord(params?.p3y, d[3].y) },
  ];
}

/** Serializes corners into rounded node params clamped to [0, 1]. */
export function quadCornersToParams(corners: QuadCorners): Record<string, number> {
  const r = (v: number) => Math.round(clamp01(v) * 10000) / 10000;
  return {
    p0x: r(corners[0].x),
    p0y: r(corners[0].y),
    p1x: r(corners[1].x),
    p1y: r(corners[1].y),
    p2x: r(corners[2].x),
    p2y: r(corners[2].y),
    p3x: r(corners[3].x),
    p3y: r(corners[3].y),
  };
}

/** Sorts 4 arbitrary points clockwise around their centroid starting from the top-leftmost corner. */
export function orderQuadPoints(pts: QuadCorners): QuadCorners {
  const cx = (pts[0].x + pts[1].x + pts[2].x + pts[3].x) * 0.25;
  const cy = (pts[0].y + pts[1].y + pts[2].y + pts[3].y) * 0.25;

  const sorted = pts
    .map((p) => ({ x: clamp01(p.x), y: clamp01(p.y) }))
    .sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));

  let i0 = 0;
  let minSum = sorted[0].x + sorted[0].y;
  for (let i = 1; i < 4; i++) {
    const s = sorted[i].x + sorted[i].y;
    if (s < minSum) {
      minSum = s;
      i0 = i;
    }
  }

  return [
    sorted[i0 % 4],
    sorted[(i0 + 1) % 4],
    sorted[(i0 + 2) % 4],
    sorted[(i0 + 3) % 4],
  ];
}

export interface QuadHomography {
  /** Column-major 3x3 projective transform mapping unit square (s, t, 1) -> image (x, y, w). */
  mat3ColMajor: Float32Array;
  degenerate: boolean;
  corners: QuadCorners;
}

/** Computes the 3x3 projective homography from unit square [0,1]² to [TL, TR, BR, BL]. */
export function computeQuadHomography(corners: QuadCorners): QuadHomography {
  const [p0, p1, p2, p3] = corners;
  const x0 = p0.x, y0 = p0.y;
  const x1 = p1.x, y1 = p1.y;
  const x2 = p2.x, y2 = p2.y;
  const x3 = p3.x, y3 = p3.y;

  const dx1 = x1 - x2;
  const dy1 = y1 - y2;
  const dx2 = x3 - x2;
  const dy2 = y3 - y2;
  const sx = x0 - x1 + x2 - x3;
  const sy = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1;

  if (!Number.isFinite(det) || Math.abs(det) < 1e-8) {
    return {
      mat3ColMajor: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]),
      degenerate: true,
      corners,
    };
  }

  const g = (sx * dy2 - sy * dx2) / det;
  const h = (dx1 * sy - dy1 * sx) / det;
  const a = x1 - x0 + g * x1;
  const b = x3 - x0 + h * x3;
  const c = x0;
  const d = y1 - y0 + g * y1;
  const e = y3 - y0 + h * y3;
  const f = y0;

  if (
    !Number.isFinite(a) ||
    !Number.isFinite(b) ||
    !Number.isFinite(c) ||
    !Number.isFinite(d) ||
    !Number.isFinite(e) ||
    !Number.isFinite(f) ||
    !Number.isFinite(g) ||
    !Number.isFinite(h)
  ) {
    return {
      mat3ColMajor: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]),
      degenerate: true,
      corners,
    };
  }

  // Column-major order for GLSL mat3
  return {
    mat3ColMajor: new Float32Array([a, d, g, b, e, h, c, f, 1]),
    degenerate: false,
    corners,
  };
}

function bilinearQuadPoint(corners: QuadCorners, s: number, t: number): QuadPoint {
  const [p0, p1, p2, p3] = corners;
  const tx = p0.x + (p1.x - p0.x) * s;
  const ty = p0.y + (p1.y - p0.y) * s;
  const bx = p3.x + (p2.x - p3.x) * s;
  const by = p3.y + (p2.y - p3.y) * s;
  return {
    x: tx + (bx - tx) * t,
    y: ty + (by - ty) * t,
  };
}

/** Maps a unit-square coordinate (s, t) through the homography, falling back to bilinear if degenerate. */
export function mapQuadPoint(H: QuadHomography, s: number, t: number): QuadPoint {
  if (!H.degenerate) {
    const m = H.mat3ColMajor;
    const w = m[2] * s + m[5] * t + 1;
    if (w > 1e-5) {
      return {
        x: (m[0] * s + m[3] * t + m[6]) / w,
        y: (m[1] * s + m[4] * t + m[7]) / w,
      };
    }
  }
  return bilinearQuadPoint(H.corners, s, t);
}

/** Applies horizontal/vertical flip followed by clockwise rotation (0/90/180/270 deg) to (s, t). */
export function transformQuadST(
  s: number,
  t: number,
  rotateDeg: number,
  flip: string
): { s: number; t: number } {
  let u = s;
  let v = t;
  if (flip === 'h') u = 1 - u;
  else if (flip === 'v') v = 1 - v;

  const rot = ((Math.round(rotateDeg / 90) * 90) % 360 + 360) % 360;
  if (rot === 90) return { s: v, t: 1 - u };
  if (rot === 180) return { s: 1 - u, t: 1 - v };
  if (rot === 270) return { s: 1 - v, t: u };
  return { s: u, t: v };
}
