/* Bounded LRU cache for painted terrain masks (grayscale [0..255] sampled in [0..1]^2 UV space). */

interface MaskEntry {
  w: number;
  h: number;
  data: Uint8Array;
}

const MAX_MASKS = 32;
const maskCache = new Map<string, MaskEntry>();
const pendingDecode = new Set<string>();
let onMaskReadyCb: (() => void) | null = null;

export function setMaskOnReady(cb: (() => void) | null): void {
  onMaskReadyCb = cb;
}

export function registerMaskPixels(dataUrl: string, w: number, h: number, data: Uint8Array): void {
  if (!dataUrl || w <= 0 || h <= 0 || data.length < w * h) return;
  if (maskCache.has(dataUrl)) maskCache.delete(dataUrl);
  maskCache.set(dataUrl, { w, h, data: new Uint8Array(data) });
  while (maskCache.size > MAX_MASKS) {
    const first = maskCache.keys().next().value;
    if (first === undefined) break;
    maskCache.delete(first);
  }
}

export function clearMaskCache(): void {
  maskCache.clear();
  pendingDecode.clear();
}

function scheduleDecode(dataUrl: string): void {
  if (pendingDecode.has(dataUrl) || typeof Image === 'undefined' || typeof document === 'undefined') {
    return;
  }
  pendingDecode.add(dataUrl);
  const img = new Image();
  img.onload = () => {
    pendingDecode.delete(dataUrl);
    try {
      const size = 128;
      const cv = document.createElement('canvas');
      cv.width = size;
      cv.height = size;
      const ctx = cv.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, size, size);
      const px = ctx.getImageData(0, 0, size, size).data;
      const gray = new Uint8Array(size * size);
      for (let i = 0; i < size * size; i++) {
        gray[i] = px[i * 4];
      }
      registerMaskPixels(dataUrl, size, size, gray);
      onMaskReadyCb?.();
    } catch {
      /* ignore decode errors */
    }
  };
  img.onerror = () => {
    pendingDecode.delete(dataUrl);
  };
  img.src = dataUrl;
}

/** Clamped bilinear sample of a mask data URL at UV in [0, 1]^2; returns 0 while decoding or outside bounds. */
export function sampleMaskDataUrl(dataUrl: string, u: number, v: number): number {
  if (!dataUrl || u < 0 || u > 1 || v < 0 || v > 1) return 0;
  const entry = maskCache.get(dataUrl);
  if (!entry) {
    scheduleDecode(dataUrl);
    return 0;
  }
  // Refresh LRU order
  maskCache.delete(dataUrl);
  maskCache.set(dataUrl, entry);

  const fx = Math.max(0, Math.min(entry.w - 1, u * (entry.w - 1)));
  const fy = Math.max(0, Math.min(entry.h - 1, v * (entry.h - 1)));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(entry.w - 1, x0 + 1);
  const y1 = Math.min(entry.h - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;

  const a = entry.data[y0 * entry.w + x0];
  const b = entry.data[y0 * entry.w + x1];
  const c = entry.data[y1 * entry.w + x0];
  const d = entry.data[y1 * entry.w + x1];

  const top = a + (b - a) * tx;
  const bot = c + (d - c) * tx;
  return (top + (bot - top) * ty) / 255;
}

/** Deterministically paints a soft S-shaped winding forest trail mask and registers it synchronously. */
export function buildDefaultPathMaskDataUrl(size = 128): string {
  const n = Math.max(32, Math.min(256, Math.round(size)));
  const gray = new Uint8Array(n * n);
  const halfWidth = 0.115;
  const feather = 0.09;

  for (let y = 0; y < n; y++) {
    const v = y / (n - 1);
    const centerU = 0.5 + Math.sin((v - 0.5) * Math.PI * 1.45) * 0.22;
    for (let x = 0; x < n; x++) {
      const u = x / (n - 1);
      const dist = Math.abs(u - centerU);
      const t = Math.max(0, Math.min(1, 1 - (dist - halfWidth) / feather));
      const smooth = t * t * (3 - 2 * t);
      gray[y * n + x] = Math.round(smooth * 255);
    }
  }

  if (typeof document === 'undefined') return '';
  try {
    const cv = document.createElement('canvas');
    cv.width = n;
    cv.height = n;
    const ctx = cv.getContext('2d');
    if (!ctx) return '';
    const img = ctx.createImageData(n, n);
    for (let i = 0; i < n * n; i++) {
      const g = gray[i];
      img.data[i * 4] = g;
      img.data[i * 4 + 1] = g;
      img.data[i * 4 + 2] = g;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const url = cv.toDataURL('image/png');
    registerMaskPixels(url, n, n, gray);
    return url;
  } catch {
    return '';
  }
}
