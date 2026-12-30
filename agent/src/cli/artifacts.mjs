import fs from 'node:fs';
import { inflateSync } from 'node:zlib';
import { unzipSync } from 'three/addons/libs/fflate.module.js';
import { CliError } from './contract.mjs';

export function verify(condition, message, details) {
  if (!condition) throw new CliError(4, 'CHECK_FAILED', message, details);
}

export function archive(file) {
  try {
    const data = unzipSync(fs.readFileSync(file));
    return Object.fromEntries(Object.entries(data).map(([name, bytes]) => [name, Buffer.from(bytes)]));
  } catch (error) {
    throw new CliError(4, 'INVALID_ARCHIVE', error.message);
  }
}

// Count primitives reachable from each scene, including reused mesh instances.
export function meshCounts(buf) {
  verify(buf?.length >= 20 && buf.toString('ascii', 0, 4) === 'glTF' &&
    buf.readUInt32LE(4) === 2 && buf.readUInt32LE(8) === buf.length &&
    buf.toString('ascii', 16, 20) === 'JSON', 'Invalid GLB header');
  const end = 20 + buf.readUInt32LE(12);
  verify(end + 8 < buf.length && buf.toString('ascii', end + 4, end + 7) === 'BIN' &&
    end + 8 + buf.readUInt32LE(end) === buf.length, 'Invalid GLB binary chunk');
  const gltf = JSON.parse(buf.toString('utf8', 20, end));
  const counts = gltf.scenes.map(scene => {
    let count = 0;
    const pending = [...scene.nodes];
    const seen = new Set();
    while (pending.length) {
      const index = pending.pop();
      const node = gltf.nodes[index];
      verify(node && !seen.has(index), 'Invalid scene hierarchy');
      seen.add(index);
      pending.push(...node.children || []);
      if (node.mesh === undefined) continue;
      for (const primitive of gltf.meshes[node.mesh].primitives) {
        const pos = gltf.accessors[primitive.attributes.POSITION];
        verify(pos?.type === 'VEC3' && pos.count > 0 && [pos.min, pos.max].every(a =>
          a?.length === 3 && a.every(Number.isFinite)), 'Invalid mesh positions or bounds');
        const vertices = primitive.indices === undefined ? pos : gltf.accessors[primitive.indices];
        verify((primitive.mode ?? 4) === 4 && vertices.count % 3 === 0, 'Expected triangle primitives');
        count += vertices.count / 3;
      }
    }
    verify(count > 0, 'Empty geometry in exported scene');
    return count;
  });
  verify(counts.length > 0, 'Missing GLB scenes');
  return counts;
}

export function checkLods(file, expected) {
  const zip = archive(file);
  verify(zip['lod.json'], 'Missing lod.json');
  const plan = JSON.parse(zip['lod.json']);
  const actual = meshCounts(zip[plan.file]);
  verify(actual.length === expected?.length && plan.levels.length === actual.length &&
    actual.every((n, i) => n === expected[i] && n === plan.levels[i].tris), 'LOD counts disagree', { actual, expected });
  return actual;
}

export function pngRows(data, size) {
  verify(data?.length >= 33 && data.toString('hex', 0, 8) === '89504e470d0a1a0a', 'Invalid PNG');
  const width = data.readUInt32BE(16);
  const height = data.readUInt32BE(20);
  verify(width > 0 && height > 0 && width <= 4096 && height <= 4096, 'PNG dimensions outside 1..4096');
  if (size !== undefined) verify(width === size && height === size, 'Unexpected image size', { expected: size, actual: [width, height] });
  const channels = { 0: 1, 2: 3, 4: 2, 6: 4 }[data[25]];
  const depth = data[24];
  const parts = [];
  for (let i = 8; i + 12 <= data.length;) {
    const n = data.readUInt32BE(i);
    const type = data.toString('ascii', i + 4, i + 8);
    if (type === 'IDAT') parts.push(data.subarray(i + 8, i + 8 + n));
    i += n + 12;
    if (type === 'IEND') break;
  }
  verify(channels && [8, 16].includes(depth) && data[28] === 0 && parts.length, 'Unsupported or incomplete PNG');
  const expected = (width * channels * depth / 8 + 1) * height;
  const pixels = inflateSync(Buffer.concat(parts), { maxOutputLength: expected });
  verify(pixels.length === expected, 'Truncated PNG');
  return { width, height, channels, depth, pixels };
}

export function checkPng(data, size) {
  const { width, height, channels, depth } = pngRows(data, size);
  return { width, height, channels, depth };
}

export function checkMaps(file, meta, settings, sources) {
  const zip = settings.zip ?? archive(file);
  const required = new Set(sources);
  if (settings.orm) {
    required.delete('roughness');
    required.delete('ao');
    required.add('orm');
  }
  const channels = meta?.channels || [];
  verify(required.size && [...required].every(ch => channels.includes(ch)), 'Missing exported maps', {
    expected: [...required], actual: channels,
  });
  // The exporter emits file names and channel names in the same order.
  // Custom patterns need not end in a channel suffix.
  const names = settings.names;
  if (names) verify(names.length === channels.length && new Set(names).size === names.length, 'Invalid texture file list');
  return Object.fromEntries(channels.map((channel, i) => {
    const name = names ? names[i] : Object.keys(zip).find(n => n === channel + '.png' || n.endsWith('_' + channel + '.png'));
    verify(name && Object.hasOwn(zip, name) && name.endsWith('.png'), 'Missing PNG for ' + channel);
    const info = checkPng(zip[name], settings.size);
    if (channel === 'orm') verify(info.channels >= 3, 'ORM requires RGB channels');
    if (channel === 'height' && settings.height16) verify(info.depth === 16, 'Expected 16-bit height');
    return [channel, { name, ...info }];
  }));
}
