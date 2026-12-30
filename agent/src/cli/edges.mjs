import { crc32, deflateSync } from 'node:zlib';

// Downsample the normalized 512px crop with a two-pixel border so an object
// touching its crop still has a visible outline on every side.
const size = 260;
const length = size * size;
const radius = 4;
const offsets = [];
for (let y = -radius; y <= radius; y++) {
  for (let x = -radius; x <= radius; x++) {
    if (x*x + y*y <= radius*radius) offsets.push([x, y]);
  }
}

export function detectEdges({ luma, norm }) {
  const values = new Float32Array(length);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const k = y * 512 + x;
      // Give dark foreground pixels a minimum contrast against the background.
      values[((y >> 1) + 2) * size + (x >> 1) + 2] += (luma[k] + 48 * norm[k]) / 4;
    }
  }
  const gradient = new Float32Array(length);
  const direction = new Int16Array(length);
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const i = y * size + x;
      const a = values[i-size-1], b = values[i-size], c = values[i-size+1];
      const d = values[i-1], f = values[i+1];
      const g = values[i+size-1], h = values[i+size], j = values[i+size+1];
      const dx = c + 2*f + j - a - 2*d - g;
      const dy = g + 2*h + j - a - 2*b - c;
      gradient[i] = Math.sqrt(dx*dx + dy*dy);
      direction[i] = Math.abs(dy) < 0.414 * Math.abs(dx) ? 1 :
        Math.abs(dx) < 0.414 * Math.abs(dy) ? size : dx * dy > 0 ? size + 1 : size - 1;
    }
  }
  const indices = [], near = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    // Thin the Sobel response across the local gradient, breaking ties consistently.
    const v = gradient[i], step = direction[i];
    if (v < 96 || v <= gradient[i-step] || v < gradient[i+step]) continue;
    indices.push(i);
    const x = i % size;
    for (const [dx, dy] of offsets) {
      const pos = i + dx + dy*size;
      if (pos >= 0 && pos < length && x + dx >= 0 && x + dx < size) near[pos] = 1;
    }
  }
  return { indices, near };
}

export function edgeF1(target, model) {
  function fraction(a, b) {
    let count = 0;
    for (const i of a.indices) count += b.near[i];
    return count / a.indices.length;
  }
  if (!target.indices.length || !model.indices.length) return 0;
  const precision = fraction(model, target), recall = fraction(target, model);
  return precision + recall ? 200 * (precision * recall) / (precision + recall) : 0;
}

function chunk(type, data) {
  const bytes = Buffer.alloc(data.length + 12);
  bytes.writeUInt32BE(data.length);
  bytes.write(type, 4);
  data.copy(bytes, 8);
  bytes.writeUInt32BE(crc32(bytes.subarray(4, -4)), bytes.length - 4);
  return bytes;
}

// Matching edges are white. Missed reference features are pink and additional
// model edges are cyan. Each scanline starts with a zero (no PNG filter).
export function edgeMap(target, model) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size);
  header.writeUInt32BE(size, 4);
  header.set([8, 2], 8);
  const stride = 1 + size * 3;
  const rows = Buffer.alloc(stride * size);
  const paint = (index, rgb) => rows.set(rgb, Math.floor(index / size) * stride + 1 + index % size * 3);
  for (let i = 0; i < length; i++) paint(i, [18, 22, 28]);
  for (const i of target.indices) paint(i, model.near[i] ? [240, 244, 249] : [255, 104, 149]);
  for (const i of model.indices) paint(i, target.near[i] ? [240, 244, 249] : [55, 207, 240]);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
