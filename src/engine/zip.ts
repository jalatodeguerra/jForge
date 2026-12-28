const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(buf: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function makeZip(files: { name: string; data: Uint8Array }[]) {
  const parts: BlobPart[] = [];
  const cd: BlobPart[] = [];
  let off = 0;
  const enc = new TextEncoder();
  for (const f of files) {
    const nm = enc.encode(f.name);
    const crc = crc32(f.data);
    const n = f.data.length;
    const h = new Uint8Array(30 + nm.length);
    const v = new DataView(h.buffer);
    v.setUint32(0, 0x04034b50, true);
    v.setUint16(4, 20, true);
    v.setUint16(6, 0x0800, true);
    v.setUint16(12, 0x21, true);
    v.setUint32(14, crc, true);
    v.setUint32(18, n, true);
    v.setUint32(22, n, true);
    v.setUint16(26, nm.length, true);
    h.set(nm, 30);
    parts.push(h, f.data as Uint8Array<ArrayBuffer>);
    const c = new Uint8Array(46 + nm.length);
    const w = new DataView(c.buffer);
    w.setUint32(0, 0x02014b50, true);
    w.setUint16(4, 20, true);
    w.setUint16(6, 20, true);
    w.setUint16(8, 0x0800, true);
    w.setUint16(14, 0x21, true);
    w.setUint32(16, crc, true);
    w.setUint32(20, n, true);
    w.setUint32(24, n, true);
    w.setUint16(28, nm.length, true);
    w.setUint32(42, off, true);
    c.set(nm, 46);
    cd.push(c);
    off += h.length + n;
  }
  let cdLen = 0;
  for (const c of cd) cdLen += (c as Uint8Array).length;
  const e = new Uint8Array(22);
  const ev = new DataView(e.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdLen, true);
  ev.setUint32(16, off, true);
  return new Blob([...parts, ...cd, e], { type: 'application/zip' });
}

/** Minimal RGBA8 PNG encoder (straight alpha, no filtering). */
export async function encodePNG(W: number, H: number, rgba: Uint8Array) {
  const stride = W * 4 + 1;
  const raw = new Uint8Array(stride * H);
  for (let y = 0; y < H; y++) raw.set(rgba.subarray(y * W * 4, (y + 1) * W * 4), y * stride + 1);
  return pngRows(W, H, raw, 8, 6);
}

/** PNG stores each grayscale sample most significant byte first. */
export function encodeHeightPNG(size: number, height: Uint16Array) {
  const stride = 2 * size + 1;
  const raw = new Uint8Array(size * stride);
  const view = new DataView(raw.buffer);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) view.setUint16(y * stride + 1 + x * 2, height[y * size + x]);
  }
  return pngRows(size, size, raw, 16, 0);
}

async function pngRows(W: number, H: number, raw: Uint8Array<ArrayBuffer>, depth: number, color: number) {
  const z = new Uint8Array(
    await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()
  );
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])];
  const chunk = (type: string, data: Uint8Array) => {
    const b = new Uint8Array(12 + data.length);
    const v = new DataView(b.buffer);
    v.setUint32(0, data.length);
    for (let i = 0; i < 4; i++) b[4 + i] = type.charCodeAt(i);
    b.set(data, 8);
    v.setUint32(8 + data.length, crc32(b.subarray(4, 8 + data.length)));
    parts.push(b);
  };
  const ih = new Uint8Array(13);
  const v = new DataView(ih.buffer);
  v.setUint32(0, W);
  v.setUint32(4, H);
  ih[8] = depth;
  ih[9] = color;
  chunk('IHDR', ih);
  chunk('IDAT', z);
  chunk('IEND', new Uint8Array(0));
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}
