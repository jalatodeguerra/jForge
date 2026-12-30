import { pngRows, verify } from './artifacts.mjs';

// PNG filters use the already reconstructed bytes to the left, above and upper left.
function paeth(a, b, c) {
  const x = Math.abs(b - c), y = Math.abs(a - c), z = Math.abs(a + b - 2 * c);
  return x <= y && x <= z ? a : y <= z ? b : c;
}

export function silhouette(data, withLuma = false) {
  const { width, height, pixels, channels, depth } = pngRows(data);
  verify(depth === 8 && [3, 4].includes(channels), 'Expected RGB or RGBA 8-bit PNG');
  const stride = 1 + width * channels;
  const mask = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const row = y * stride, filter = pixels[row];
    verify(filter <= 4, 'Invalid PNG row filter');
    for (let i = row + 1; i < row + stride; i++) {
      const left = i > row + channels ? pixels[i - channels] : 0;
      const up = y ? pixels[i - stride] : 0;
      const diag = y && i > row + channels ? pixels[i - stride - channels] : 0;
      if (filter === 1) pixels[i] += left;
      if (filter === 2) pixels[i] += up;
      if (filter === 3) pixels[i] += (left + up) >> 1;
      if (filter === 4) pixels[i] += paeth(left, up, diag);
    }
    for (let x = 0; x < width; x++) {
      const i = row + 1 + x * channels;
      const delta = Math.max(Math.abs(pixels[i] - pixels[1]), Math.abs(pixels[i+1] - pixels[2]), Math.abs(pixels[i+2] - pixels[3]));
      mask[y * width + x] = channels === 4 && pixels[4] === 0 ? Number(pixels[i+3] > 13) : Number(delta > 13);
    }
  }
  return normalize(mask, width, height, withLuma && { pixels, stride, channels });
}

// Keep only the largest four-connected object, center its bounds and scale uniformly.
function normalize(mask, w, h, color) {
  const queue = new Int32Array(mask.length);
  let length, winner = new Int32Array();
  function enqueue(i) {
    if (mask[i] === 1) {
      mask[i] = 0;
      queue[length++] = i;
    }
  }
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    length = 0;
    enqueue(i);
    for (let j = 0; j < length; j++) {
      const k = queue[j];
      if (k % w) enqueue(k-1);
      if (k % w !== w-1) enqueue(k+1);
      enqueue(k-w);
      enqueue(k+w);
    }
    if (length > winner.length) winner = queue.slice(0, length);
  }
  verify(winner.length > 0, 'No foreground silhouette detected');
  let x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (const k of winner) {
    const x = k % w, y = Math.floor(k / w);
    mask[k] = 1;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const width = x1 - x0 + 1, height = y1 - y0 + 1, d = Math.max(width, height);
  const cx = (x0 + x1 + 1) / 2, cy = (y0 + y1 + 1) / 2;
  const norm = new Uint8Array(512 * 512);
  const luma = color ? new Uint8Array(norm.length) : undefined;
  for (let i = 0; i < norm.length; i++) {
    const x = Math.floor(cx + ((i % 512 + 0.5) / 512 - 0.5) * d);
    const y = Math.floor(cy + ((Math.floor(i / 512) + 0.5) / 512 - 0.5) * d);
    if (x < 0 || y < 0 || x >= w || y >= h || !mask[y * w + x]) continue;
    norm[i] = 1;
    if (color) {
      const { pixels, stride, channels } = color;
      const p = y * stride + 1 + x * channels;
      luma[i] = (54 * pixels[p] + 183 * pixels[p+1] + 19 * pixels[p+2]) >> 8;
    }
  }
  return { norm, aspect: width / height, luma };
}

export function overlap(a, b) {
  let intersection = 0, union = 0;
  for (let i = 0; i < a.norm.length; i++) {
    intersection += a.norm[i] & b.norm[i];
    union += a.norm[i] | b.norm[i];
  }
  verify(union > 0, 'Foreground too small to compare');
  return 100 * intersection / union;
}
