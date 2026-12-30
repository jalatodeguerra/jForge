import fs from 'node:fs';
import path from 'node:path';
import { verify, checkMaps, checkPng, meshCounts, checkLods } from './artifacts.mjs';
import { buildTexture } from './texture.mjs';
import { filenames } from './recipe.mjs';

// All calls below operate on the same active asset. Never overlap two builds.
export async function buildItem(client, job, dir, entry) {
  const { spec, files } = job;
  const { source, bindings, outputs, checks = {} } = spec;
  const { metrics } = entry;
  const call = (name, args) => client.callTool('jforge_' + name, args);
  const local = name => path.join(dir, name);
  const save = (name, data) => fs.writeFileSync(local(name), JSON.stringify(data, null, 2) + '\n');
  if (spec.kind === 'texture') return buildTexture(job, call, local, save, metrics);
  const material = spec.kind === 'material';
  const base = { name: job.id, save: false };
  if (spec.kind === 'asset') {
    const { kitFile, params, ...options } = source;
    let kit = '';
    if (kitFile) {
      fs.writeFileSync(local('kit.glb'), files.kit.data);
      const loaded = await call('load_kit', { path: local('kit.glb'), name: 'kit-' + files.kit.digest });
      kit = loaded.id;
      entry.warnings.push(...(loaded.warnings || []));
    }
    const asset = await call('create_asset', { ...base, ...options, params: { ...params, kit } });
    verify(!asset.kitNotice, asset.kitNotice);
    for (const { slot, texture } of bindings) {
      const graph = files[slot]?.graph;
      if (graph) save(slot + '.json', graph);
      const created = await call('create_texture', {
        name: job.id + '-' + slot, applyTo: slot, template: texture.template,
        nodes: graph?.nodes, edges: graph?.edges,
      });
      verify(created.id && created.appliedTo === slot, 'Texture binding failed', { expected: slot, actual: created.appliedTo });
      if (created.warning) entry.warnings.push(created.warning);
      metrics.bindings = { ...metrics.bindings, [slot]: created.id };
    }
  } else {
    await call('create_asset', { mode: 'nodes', seed: 1, save: false });
    const { template, inputs, nodeParams } = source;
    const { geoEval, kitNotice } = await call('set_geo_graph', {
      ...base, template, graph: files.graph?.graph, inputs, nodeParams,
    });
    verify(geoEval?.ok, 'Graph evaluation failed', { nodes: geoEval?.errors });
    verify(!kitNotice, kitNotice);
    verify(geoEval.kind === (material ? 'texture' : 'asset'), 'Unexpected evaluated graph kind');
    if (material) {
      metrics.channels = geoEval.pbrChannels;
      verify(metrics.channels.length, 'Material has no connected PBR channels');
    }
    entry.warnings.push(...(geoEval.warnings || []));
  }

  const state = await call('get_state', { includeGeoGraph: spec.kind !== 'asset' });
  verify(!state.kitNotice, state.kitNotice);
  if (spec.kind === 'asset') {
    verify(state.asset.mode === source.mode && state.asset.seed === source.seed, 'Asset mode or seed changed during generation');
    save('params.json', state.params);
  } else {
    save('graph.json', state.geoGraph);
    entry.inputs = state.geoInputs;
  }

  // A preview gives measured bounds even when the caller only wants a mesh.
  if (!material || outputs.includes('preview')) {
    const size = outputs.includes('preview') ? (spec.preview?.size ?? 512) : 128;
    const preview = await call('render_preview', { angle: '3/4', lod: 0, size,
      outPath: local(filenames.preview) });
    checkPng(fs.readFileSync(local(filenames.preview)), size);
    if (!material) {
      const bounds = preview.bounds;
      verify(['min','max','size'].every(key => bounds?.[key]?.length === 3 && bounds[key].every(Number.isFinite)) &&
        bounds.size.some(n => n > 0) && preview.stats.tris > 0, 'Empty geometry or non-finite bounds');
      Object.assign(metrics, { bounds, triangles: preview.stats.tris, vertices: preview.stats.verts, materials: state.stats.mats });
    }
    // Keep the original three-quarter image and measurements as the baseline.
    for (const view of spec.preview?.views || []) {
      const angle = ['front', 'side', 'top', 'back'].includes(view) ? view : '3/4';
      const viewMode = ['wireframe', 'overdraw', 'uv'].includes(view) ? view : 'shaded';
      const lod = view.startsWith('lod') ? Number(view.slice(3)) : 0;
      const outPath = local('preview-' + view + '.png');
      const frame = await call('render_preview', { angle, viewMode, lod, size, outPath });
      checkPng(fs.readFileSync(outPath), size);
      metrics.views ??= {};
      metrics.views[view] = { angle, viewMode, lod, size, triangles: frame.stats.tris };
    }
  }
  if (material) {
    for (const channel of checks.requiredChannels || []) verify(metrics.channels.includes(channel),
      'Missing material source channel ' + channel, { actual: metrics.channels, expected: channel });
    if (outputs.includes('texture_pack')) {
      const { size = 1024, normalFormat = 'graph', orm = false, height16 = false } = spec.texture || {};
      const outPath = local(filenames.texture_pack);
      const exported = await call('export', { format: 'texture_pack', outPath, textureSize: size, normalFormat, orm, height16, namePattern: spec.texture?.namePattern });
      verify(!exported.meta?.textureId, 'Exporter fell back to a different saved texture');
      metrics.maps = checkMaps(outPath, exported.meta, { size, orm, height16, names: exported.files }, metrics.channels);
    }
    return;
  }
  for (const format of ['glb', 'lod_bundle']) {
    if (!outputs.includes(format)) continue;
    const outPath = local(filenames[format]);
    const exported = await call('export', { format, outPath });
    const counts = format === 'glb' ? meshCounts(fs.readFileSync(outPath)) : checkLods(outPath, exported.meta?.tris);
    if (format === 'glb') verify(counts.length === 1, 'Expected one GLB scene');
    if (format === 'lod_bundle') {
      metrics.lods = counts;
      for (let i = 1; i < counts.length; i++) {
        if (counts[i] >= counts[i-1]) entry.warnings.push('LOD' + i + ' does not reduce the triangle count (' + counts[i] + ')');
      }
      for (const { lod, triangles } of Object.values(metrics.views || {})) {
        if (lod) verify(lod < counts.length && counts[lod] === triangles, 'Missing or inconsistent preview LOD', {
          lod, actual: triangles, levels: counts,
        });
      }
    }
    verify(counts[0] === metrics.triangles, 'Preview and exported LOD0 differ', { expected: metrics.triangles, actual: counts[0] });
  }
  for (const [field, actual, pass] of [
    ['minTriangles', metrics.triangles, metrics.triangles >= checks.minTriangles],
    ['maxTrianglesLOD0', metrics.triangles, metrics.triangles <= checks.maxTrianglesLOD0],
    ['maxTrianglesLOD1', metrics.lods?.[1], metrics.lods?.[1] <= checks.maxTrianglesLOD1],
    ['maxTrianglesLOD2', metrics.lods?.[2], metrics.lods?.[2] <= checks.maxTrianglesLOD2],
    ['lodCount', metrics.lods?.length, metrics.lods?.length === checks.lodCount],
  ]) {
    if (checks[field] !== undefined) verify(pass, 'Failed ' + field, { field, actual, expected: checks[field] });
  }
  if (!outputs.includes('preview')) fs.unlinkSync(local(filenames.preview));
}
