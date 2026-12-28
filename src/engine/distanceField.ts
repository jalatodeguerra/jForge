/** Exact squared Euclidean distance on a repeating image. Each axis is the lower
 * envelope of parabolas. Include both neighbouring periods and keep the middle
 * one, so even a one-pixel feature across a seam participates. O(size²). */
function transform(mask: Uint8Array, size: number, feature: number) {
  const d = new Float32Array(size * size);
  // A finite sentinel keeps intersections well-defined on empty lines.
  for (let i = 0; i < d.length; ++i) d[i] = mask[i] === feature ? 0 : 4 * size * size;
  const sites = new Int32Array(3 * size);
  const starts = new Float64Array(3 * size);
  const costs = new Float32Array(3 * size);
  for (const stride of [1, size]) {
    for (let line = 0; line < size; line++) {
      const base = stride === 1 ? line * size : line;
      for (let i = 0; i < size; i++) costs[i] = costs[i + size] = costs[i + 2 * size] = d[base + i * stride];
      let k = 0;
      sites[0] = 0;
      starts[0] = -Infinity;
      for (let q = 1; q < costs.length; q++) {
        let start: number;
        for (;;) {
          const p = sites[k];
          start = (costs[q] - costs[p]) / (2 * (q - p)) + (q + p) * 0.5;
          if (start > starts[k]) break;
          k--;
        }
        sites[++k] = q;
        starts[k] = start;
      }
      const last = k;
      k = 0;
      for (let i = 0; i < size; i++) {
        const q = size + i;
        while (k < last && starts[k + 1] <= q) k++;
        const p = sites[k];
        d[base + i * stride] = costs[p] + (q - p) ** 2;
      }
    }
  }
  return d;
}

export function classifyMask(
  mask: Uint8Array,
  offset: number,
  rgba: Float32Array | Uint8Array,
  p: Record<string, number | string>
) {
  const threshold = Number(p.threshold) * (rgba instanceof Uint8Array ? 255 : 1);
  const alpha = p.source === 'alpha';
  for (let i = 0; i < rgba.length; i += 4) {
    const v = alpha ? rgba[i + 3] : rgba[i] * 0.299 + rgba[i + 1] * 0.587 + rgba[i + 2] * 0.114;
    mask[offset++] = Number(v >= threshold);
  }
}

export function distanceField(mask: Uint8Array, size: number, p: Record<string, number | string>, bevel: boolean) {
  const mode = bevel ? 'inside' : p.mode;
  const radius = Math.max(1, (Number(bevel ? p.radius : p.maxDist) * size) / 256);
  const exponent = bevel ? 1 / Math.max(0.2, Number(p.curve)) : 1;
  const d = transform(mask, size, mode === 'outside' ? 1 : 0);
  const other = mode === 'signed' ? transform(mask, size, 1) : null;
  for (let i = 0; i < d.length; ++i) {
    const value = Math.min(1, Math.sqrt(other && !mask[i] ? other[i] : d[i]) / radius);
    d[i] = other ? 0.5 + (mask[i] ? 0.5 : -0.5) * value : value ** exponent;
  }
  return d;
}
