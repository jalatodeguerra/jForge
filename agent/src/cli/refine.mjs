import fs from 'node:fs';
import path from 'node:path';
import { readJsonFile } from './args.mjs';
import { invalid } from './contract.mjs';
import { verify } from './artifacts.mjs';
import { canonical, mergeNodes, object, resolveRecipe } from './recipe.mjs';
import { rebase } from './patch.mjs';
import { offlineCheck } from './catalog.mjs';
import { silhouette, overlap } from './silhouette.mjs';

function pose(value, field) {
  if (!object(value) || !Object.keys(value).length ||
      !Object.entries(value).every(([key, v]) => ['rotation', 'scale'].includes(key) &&
        Array.isArray(v) && v.length === 3 && v.every(n => Number.isFinite(n) && (key !== 'scale' || n > 0))))
    invalid(field, 'Use rotation in degrees or positive scale, each with three numbers');
  return value;
}

export function prepareRefine(file, flags) {
  if (!flags.references) invalid('--references', 'Provide a directory of item PNGs');
  const out = path.resolve(flags.out);
  if (fs.existsSync(out)) invalid('--out', 'Use a new recipe path');
  const doc = readJsonFile(file);
  const jobs = resolveRecipe(doc, file, flags.only);
  offlineCheck(jobs);
  const node = flags.node || 'pose';
  const hints = flags.candidates ? readJsonFile(flags.candidates) : {};
  if (!object(hints) || Object.keys(hints).some(id => !doc.items.some(i => i.id === id)))
    invalid('--candidates', 'Expected candidate arrays keyed by item ID');
  const plans = jobs.map(job => {
    const { spec, files } = job;
    const item = doc.items.find(i => i.id === spec.id);
    if (spec.kind !== 'geometry' || !files.graph || item.variants)
      invalid(job.field, 'Refine one graphFile per geometry item without variants. Use --only for a mixed recipe.');
    const graph = files.graph.graph;
    const transform = graph.nodes.find(n => n.id === node);
    if (transform?.data.nodeType !== 'transform_geometry' ||
        graph.edges.some(e => e.target === node && ['rotation', 'scale'].includes(e.targetHandle)))
      invalid('--node', 'Expected a transform_geometry node with unconnected rotation and scale', { item: spec.id, node });
    const params = { ...transform.data.params, ...spec.source.nodeParams[node] };
    const base = pose({ rotation: params.rotation ?? [0,0,0], scale: params.scale ?? [1,1,1] }, node);
    const candidates = Object.hasOwn(hints, spec.id) ? hints[spec.id] : [];
    if (!Array.isArray(candidates) || candidates.length > 32) invalid('--candidates', 'Use at most 32 candidates per item');
    for (const patch of candidates) pose(patch, '--candidates.' + spec.id);
    const ref = path.join(flags.references, spec.id + '.png');
    if (!fs.statSync(ref, { throwIfNoEntry: false })?.isFile()) invalid('--references', 'Missing ' + ref);
    return { job, item, base, candidates, ref };
  });
  return {
    jobs,
    async run(client) {
      const results = [];
      for (const plan of plans) {
        const { item } = plan;
        const entry = await refineItem(client, node, plan);
        if (entry.selected) item.source.nodeParams = mergeNodes(item.source.nodeParams, { [node]: entry.trials[entry.selected].params });
        results.push(entry);
        process.stderr.write(item.id + ' ' + entry.trials[0].iou + ' -> ' + entry.trials[entry.selected].iou + '\n');
      }
      rebase(doc, file === '-' ? process.cwd() : path.dirname(path.resolve(file)), out);
      offlineCheck(resolveRecipe(doc, out, flags.only));
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, JSON.stringify(doc, null, 2) + '\n', { flag: 'wx' });
      return { out, node, angle: '3/4', metric: 'silhouette IoU (%)', results };
    },
  };
}

async function refineItem(client, node, { job, base, candidates, ref }) {
  const { id, source, preview, checks = {} } = job.spec;
  const target = silhouette(fs.readFileSync(ref));
  const size = preview?.size ?? 512;
  const trials = [], seen = new Set();
  let selected = 0;
  await client.callTool('jforge_create_asset', { mode: 'nodes', seed: 1, save: false });
  async function trial(params) {
    const key = canonical(params);
    if (seen.has(key)) return;
    seen.add(key);
    const { geoEval, kitNotice } = await client.callTool('jforge_set_geo_graph', {
      name: job.id, save: false, inputs: source.inputs,
      graph: trials.length ? undefined : job.files.graph.graph,
      nodeParams: mergeNodes(source.nodeParams, { [node]: params }),
    });
    verify(!kitNotice && geoEval?.ok && geoEval.kind === 'asset', 'Graph evaluation failed', { nodes: geoEval?.errors });
    const frame = await client.callTool('jforge_render_preview', { angle: '3/4', lod: 0, size });
    const triangles = frame.stats.tris;
    verify(triangles >= (checks.minTriangles ?? 1) && triangles <= (checks.maxTrianglesLOD0 ?? Infinity),
      'Triangle budget violation', { id, triangles });
    const mask = silhouette(Buffer.from(frame.base64, 'base64'));
    const iou = +overlap(target, mask).toFixed(4);
    trials.push({ params, iou, aspect: mask.aspect, triangles });
    if (iou > trials[selected].iou) selected = trials.length - 1;
  }
  await trial(base);
  if (candidates.length) {
    for (const patch of candidates) await trial({ ...base, ...patch });
  } else {
    // First locate the strongest yaw, then compensate for the measured aspect error.
    const [x, y, z] = base.rotation;
    for (const delta of [-12, -6, 6, 12]) await trial({ ...base, rotation: [x, y + delta, z] });
    const best = trials[selected];
    const factor = Math.min(1.2, Math.max(0.8, target.aspect / best.aspect));
    const [w, h, d] = best.params.scale;
    for (const f of [factor, factor * 0.96, factor * 1.04])
      await trial({ ...best.params, scale: [w * f, h, d * f] });
  }
  return { id, size, selected, trials };
}
