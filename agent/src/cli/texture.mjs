import fs from 'node:fs';
import { archive, checkMaps, verify } from './artifacts.mjs';
import { decodeRgb, encodeRgb } from './png.mjs';
import { filenames } from './recipe.mjs';

// Sample the actual exported albedo. Both the single tile and the repeated
// view use the same pixels, including any seam at the UV boundary.
export function texturePreview({ width, height, pixels, stride, channels }, size, repeats) {
  const rows = Buffer.alloc((1 + size*3)*size);
  for (let y = 0; y < size; y++) {
    const row = Math.floor((y+0.5)*height*repeats/size) % height;
    for (let x = 0; x < size; x++) {
      const col = Math.floor((x+0.5)*width*repeats/size) % width;
      const src = row*stride + 1 + col*channels;
      const dst = y*(1+size*3) + 1 + x*3;
      for (let i=0; i<3; i++) rows[dst+i] = pixels[src+i];
    }
  }
  return encodeRgb(size, rows);
}

// Both Studio materials and Texture Maker use the exporter's actual tracing
// result. Reconstructing the convention from recipe nodes misses templates,
// group expansion and node overrides.
export async function exportMaps(spec, call, local, entry, textureId) {
  const { metrics, warnings } = entry;
  const pack = spec.outputs.includes('texture_pack');
  const { graphNormal, normalFormat = 'graph', orm = false, height16 = false, namePattern } = spec.texture || {};
  const size = spec.texture?.size ?? (pack ? 1024 : spec.preview?.size ?? 512);
  const outPath = local(filenames.texture_pack);
  const exported = await call('export', { format:'texture_pack', textureId, outPath,
    textureSize:size, graphNormal, normalFormat, orm, height16, namePattern });
  if (textureId) verify(exported.meta?.textureId === textureId, 'Exported a different Texture Maker item');
  else verify(!exported.meta?.textureId, 'Exporter fell back to a different saved texture');
  const zip = archive(outPath);
  const maps = checkMaps(outPath, exported.meta, { size, orm, height16, names:exported.files, zip }, metrics.channels);
  if (pack) {
    metrics.maps = maps;
    const normal = exported.meta?.normal;
    if (maps.normal && normalFormat !== 'graph') {
      verify(normal, 'Missing normal direction metadata. Rebuild jForge before converting normal maps.');
      if (normal.assumed) warnings.push('Normal direction unknown, treated as OpenGL. Set texture.graphNormal to declare the source convention.');
    }
    if (maps.normal && normal) metrics.normal = normal;
  } else fs.unlinkSync(outPath);
  return { maps, zip };
}

export async function buildTexture(job, call, local, save, entry) {
  const { metrics } = entry;
  const { source, outputs, texture = {}, preview, checks } = job.spec;
  const graph = job.files.graph?.graph;
  const nodes = graph?.nodes.map(n => ({ ...n, data: { ...n.data, params: {
    ...n.data.params, ...source.nodeParams[n.id],
  } } }));
  const tileSize = texture.tileSize ?? 2;
  const recipe = { name: job.textureName, template:source.template, nodes, edges:graph?.edges, tileSize };
  const created = await call('create_texture', recipe);
  verify(created.id, 'Texture Maker did not return a texture ID');
  save('texture.json',recipe);
  metrics.tileSize = tileSize;
  // Saved textures always bake the five maps, filling unconnected inputs
  // with defaults. Studio materials have different source channel semantics.
  metrics.channels = ['albedo','normal','roughness','ao','height'];
  const { maps, zip } = await exportMaps(job.spec, call, local, entry, created.id);
  for (const channel of checks?.requiredChannels || []) verify(metrics.channels.includes(channel),
    'Missing Texture Maker channel ' + channel, { actual:metrics.channels, expected:channel });
  if (outputs.includes('preview')) {
    const rgb = decodeRgb(zip[maps.albedo.name]);
    const side = preview?.size ?? 512;
    fs.writeFileSync(local(filenames.preview), texturePreview(rgb,side,1));
    if (preview?.views?.includes('tiled')) {
      fs.writeFileSync(local('preview-tiled.png'), texturePreview(rgb,side,2));
      metrics.views = { tiled: { size:side, repeats:2 } };
    }
  }
}
