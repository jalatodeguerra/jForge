import { crc32, deflateSync } from 'node:zlib';
import { pngRows, verify } from './artifacts.mjs';

// PNG filters use the already reconstructed bytes to the left, above and upper left.
function paeth(a, b, c) {
  const x = Math.abs(b - c), y = Math.abs(a - c), z = Math.abs(a + b - 2 * c);
  return x <= y && x <= z ? a : y <= z ? b : c;
}

export function decodeRgb(data) {
  const { width, height, pixels, channels, depth } = pngRows(data);
  verify(depth === 8 && [3, 4].includes(channels), 'Expected RGB or RGBA 8-bit PNG');
  const stride = 1 + width * channels;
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
  }
  return { width, height, pixels, stride, channels };
}

function chunk(type, data) {
  const bytes = Buffer.alloc(data.length + 12);
  bytes.writeUInt32BE(data.length);
  bytes.write(type, 4);
  data.copy(bytes, 8);
  bytes.writeUInt32BE(crc32(bytes.subarray(4, -4)), bytes.length - 4);
  return bytes;
}

export function encodeRgb(size, rows) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size);
  header.writeUInt32BE(size, 4);
  header.set([8, 2], 8);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
