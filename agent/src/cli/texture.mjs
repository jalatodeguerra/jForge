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

export async function buildTexture(job, call, local, save, metrics) {
  const { source, outputs, texture = {}, preview, checks } = job.spec;
  const graph = job.files.graph?.graph;
  const nodes = graph?.nodes.map(n => ({ ...n, data: { ...n.data, params: {
    ...n.data.params, ...source.nodeParams[n.id],
  } } }));
  const tileSize = texture.tileSize ?? 2;
  const recipe = { name: job.id, template:source.template, nodes, edges:graph?.edges, tileSize };
  const created = await call('create_texture', recipe);
  verify(created.id, 'Texture Maker did not return a texture ID');
  save('texture.json',recipe);
  metrics.tileSize = tileSize;
  const pack = outputs.includes('texture_pack');
  const { normalFormat = 'graph', orm = false, height16 = false, namePattern } = texture;
  const size = texture.size ?? (pack ? 1024 : preview?.size ?? 512);
  const outPath = local(filenames.texture_pack);
  const exported = await call('export', { format:'texture_pack', textureId:created.id, outPath,
    textureSize:size, normalFormat, orm, height16, namePattern });
  verify(exported.meta?.textureId === created.id, 'Exported a different Texture Maker item');
  const zip = archive(outPath);
  // Saved textures always bake the five maps, filling unconnected inputs
  // with defaults. Studio materials have different source channel semantics.
  metrics.channels = ['albedo','normal','roughness','ao','height'];
  const maps = checkMaps(outPath, exported.meta, { size, orm, height16, names:exported.files, zip }, metrics.channels);
  if (pack) metrics.maps = maps;
  else fs.unlinkSync(outPath);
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
