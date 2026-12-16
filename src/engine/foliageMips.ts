/*
 * Mipmaps for alpha-tested foliage that keep their coverage.
 *
 * Ported and generalised from ProcThreeTree / TreeGen Studio's foliage-mips.js
 * (MIT, SamG-Coder). Plain mipmaps average alpha, so with an alpha cutoff the
 * leaves thin out and vanish with distance. Here each level is filtered from the
 * unscaled level above (colour weighted by alpha, in linear space), then the alpha
 * of every atlas piece is scaled so the same share of texels passes the cutoff as
 * in the full-size image. Pieces are corrected on their own, so a dense piece
 * cannot hide a sparse one next to it.
 */

const linear = Float32Array.from({ length: 256 }, (_, i) => {
  const x = i / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
});
const srgb = Uint8Array.from({ length: 4097 }, (_, i) => {
  const x = i / 4096;
  return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));
});

export interface Mip {
  data: Uint8Array;
  width: number;
  height: number;
}
/** A region in texture space, u and v in 0..1 with v going up (rows as uploaded). */
export interface MipRegion {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

function half(src: Uint8Array, w: number, h: number): Mip {
  const W = Math.max(1, w >> 1);
  const H = Math.max(1, h >> 1);
  const out = new Uint8Array(W * H * 4);
  for (let y = 0, k = 0; y < H; y++) {
    const y0 = Math.min(h - 1, y * 2);
    const y1 = Math.min(h - 1, y * 2 + 1);
    for (let x = 0; x < W; x++, k += 4) {
      const x0 = Math.min(w - 1, x * 2);
      const x1 = Math.min(w - 1, x * 2 + 1);
      const i = [(y0 * w + x0) * 4, (y0 * w + x1) * 4, (y1 * w + x0) * 4, (y1 * w + x1) * 4];
      const a0 = src[i[0] + 3], a1 = src[i[1] + 3], a2 = src[i[2] + 3], a3 = src[i[3] + 3];
      const wt = a0 + a1 + a2 + a3;
      for (let c = 0; c < 3; c++) {
        if (!wt) out[k + c] = (src[i[0] + c] + src[i[1] + c] + src[i[2] + c] + src[i[3] + c] + 2) >> 2;
        else {
          const s = linear[src[i[0] + c]] * a0 + linear[src[i[1] + c]] * a1 + linear[src[i[2] + c]] * a2 + linear[src[i[3] + c]] * a3;
          out[k + c] = srgb[Math.min(4096, Math.round((s * 4096) / wt))];
        }
      }
      out[k + 3] = (wt + 2) >> 2;
    }
  }
  return { data: out, width: W, height: H };
}

function rect(r: MipRegion, w: number, h: number) {
  const x0 = Math.max(0, Math.floor(Math.min(r.u0, r.u1) * w));
  const x1 = Math.min(w, Math.ceil(Math.max(r.u0, r.u1) * w));
  const y0 = Math.max(0, Math.floor(Math.min(r.v0, r.v1) * h));
  const y1 = Math.min(h, Math.ceil(Math.max(r.v0, r.v1) * h));
  return { x0, x1, y0, y1 };
}

function count(m: Mip, r: MipRegion, cut: number) {
  const { x0, x1, y0, y1 } = rect(r, m.width, m.height);
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (m.data[(y * m.width + x) * 4 + 3] >= cut) n++;
  return { n, area: Math.max(1, (x1 - x0) * (y1 - y0)) };
}

/** Scale alpha in r so about `coverage` of its texels reach the cutoff. Never lowers alpha. */
function preserve(m: Mip, r: MipRegion, cut: number, coverage: number) {
  const { x0, x1, y0, y1 } = rect(r, m.width, m.height);
  const area = (x1 - x0) * (y1 - y0);
  const target = Math.round(coverage * area);
  if (!target || area <= 0) return;
  const hist = new Uint32Array(256);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) hist[m.data[(y * m.width + x) * 4 + 3]]++;
  let total = 0;
  let thr = cut;
  for (let i = 255; i > 0; i--) {
    total += hist[i];
    if (total >= target) {
      thr = total - target > target - (total - hist[i]) ? i + 1 : i;
      break;
    }
  }
  const scale = Math.min(2.6, cut / Math.max(1, Math.min(cut, thr)));
  if (scale <= 1) return;
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = (y * m.width + x) * 4 + 3;
      m.data[i] = Math.min(255, Math.round(m.data[i] * scale));
    }
}

/**
 * Full mip chain (level 0 first, down to 1×1) for RGBA8 rows as uploaded.
 * cutoff: the material's alpha test, 0..1. regions: atlas pieces; empty means the whole image.
 */
export function foliageMips(data: Uint8Array, width: number, height: number, cutoff: number, regions: MipRegion[] = []): Mip[] {
  const cut = Math.max(1, Math.min(255, Math.ceil(cutoff * 255)));
  const regs = regions.length ? regions : [{ u0: 0, u1: 1, v0: 0, v1: 1 }];
  const base: Mip = { data, width, height };
  const cov = regs.map((r) => {
    const c = count(base, r, cut);
    return c.n / c.area;
  });
  const whole = { u0: 0, u1: 1, v0: 0, v1: 1 };
  const all = count(base, whole, cut);
  const covAll = all.n / all.area;
  const out: Mip[] = [base];
  let raw = base;
  while (raw.width > 1 || raw.height > 1) {
    raw = half(raw.data, raw.width, raw.height);
    const fixed: Mip = { data: raw.data.slice(), width: raw.width, height: raw.height };
    // Once pieces shrink to a few texels their rectangles overlap: correct the whole image instead.
    const small = regs.some((r) => {
      const q = rect(r, raw.width, raw.height);
      return (q.x1 - q.x0) * (q.y1 - q.y0) < 16;
    });
    if (small) {
      if (covAll > 0) preserve(fixed, whole, cut, covAll);
    } else regs.forEach((r, i) => cov[i] > 0 && preserve(fixed, r, cut, cov[i]));
    out.push(fixed);
  }
  return out;
}
