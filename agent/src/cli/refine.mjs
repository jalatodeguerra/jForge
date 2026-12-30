import fs from 'node:fs';
import path from 'node:path';
import { readJsonFile } from './args.mjs';
import { invalid } from './contract.mjs';
import { verify } from './artifacts.mjs';
import { canonical, mergeNodes, object, resolveRecipe } from './recipe.mjs';
import { rebase } from './patch.mjs';
import { offlineCheck } from './catalog.mjs';
import { expandModel } from './modeling.mjs';
import { prepareComponents, moveParts } from './components.mjs';
import { discoverShape, optimizeShape } from './autoFit.mjs';
import { scoringOptions, references, loadTargets, evaluate } from './scoring.mjs';

function pose(value, field) {
  if (!object(value) || !Object.keys(value).length ||
      !Object.entries(value).every(([key, v]) => ['rotation', 'scale'].includes(key) &&
        Array.isArray(v) && v.length === 3 && v.every(n => Number.isFinite(n) && (key !== 'scale' || n > 0))))
    invalid(field, 'Use rotation in degrees or positive scale, each with three numbers');
  return value;
}

export function prepareRefine(file, flags) {
  const { views, weight } = scoringOptions(flags);
  const budget = Number(flags.budget ?? 32);
  if (flags.budget !== undefined && (!flags.auto || !Number.isInteger(budget) || budget < 1 || budget > 256))
    invalid('--budget', 'Use --auto with a trial budget of 1 to 256 including the starting shape');
  if (flags.auto && (flags.node || flags.components || flags.candidates))
    invalid('--auto', 'Automatic fitting discovers its own controls. Omit --node, --components and --candidates.');
  if (flags.components && (flags.node || flags.candidates))
    invalid('--components', 'Choose component groups or a single-node pose search');
  const out = path.resolve(flags.out);
  if (fs.existsSync(out)) invalid('--out', 'Use a new recipe path');
  const doc = readJsonFile(file);
  const jobs = resolveRecipe(doc, file, flags.only);
  offlineCheck(jobs);
  const node = flags.node || 'pose';
  const settings = flags.components || flags.candidates;
  const hints = settings ? readJsonFile(settings) : {};
  if (!object(hints) || Object.keys(hints).some(id => !doc.items.some(i => i.id === id)))
    invalid(flags.components ? '--components' : '--candidates', 'Expected arrays keyed by item ID');
  const plans = jobs.map(job => {
    const { spec, files } = job;
    const item = doc.items.find(i => i.id === spec.id);
    if (spec.kind !== 'geometry' || !files.graph || item.variants)
      invalid(job.field, 'Refine one graphFile per geometry item without variants. Use --only for a mixed recipe.');
    const refs = references(flags.references, spec.id, views);
    if (flags.auto) return { job, item, refs, auto: discoverShape(job, item.source.nodeParams), budget };
    if (flags.components) {
      const parts = prepareComponents(Object.hasOwn(hints, spec.id) ? hints[spec.id] : undefined, job, item.source.nodeParams);
      return { job, item, refs, parts };
    }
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
    return { job, item, base, candidates, refs };
  });
  return {
    jobs,
    async run(client) {
      const results = [];
      for (const plan of plans) {
        const { item } = plan;
        const entry = await refineItem(client, node, plan, weight);
        if (entry.selected) {
          const patch = (plan.auto || plan.parts) ? entry.nodeParams : { [node]: entry.trials[entry.selected].params };
          item.source.nodeParams = mergeNodes(item.source.nodeParams, patch);
        }
        results.push(entry);
        process.stderr.write(item.id + ' ' + entry.trials[0].score + ' -> ' + entry.trials[entry.selected].score + '\n');
      }
      rebase(doc, file === '-' ? process.cwd() : path.dirname(path.resolve(file)), out);
      offlineCheck(resolveRecipe(doc, out, flags.only));
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, JSON.stringify(doc, null, 2) + '\n', { flag: 'wx' });
      return { out, node: flags.auto || flags.components ? undefined : node, budget: flags.auto ? budget : undefined, views, angle: views.length === 1 ? views[0] : undefined,
        edgeWeight: weight, metric: weight ? 'weighted silhouette IoU and edge F1 (%)' : 'silhouette IoU (%)', results };
    },
  };
}

async function refineItem(client, node, { job, item, base, candidates, parts, refs, auto, budget }, weight) {
  const { id, source, preview, checks = {} } = job.spec;
  const targets = loadTargets(refs);
  const size = preview?.size ?? 512;
  const trials = [], seen = new Set();
  let selected = 0;
  await client.callTool('jforge_create_asset', { mode: 'nodes', seed: 1, save: false });
  async function trial(params, patch = { [node]: params }) {
    const key = canonical(patch);
    if (seen.has(key)) return;
    seen.add(key);
    // Profiles require rebuilding the native field curves. Transform-only trials
    // can reuse the loaded graph and change just their node controls.
    const expanded = (parts?.profiles || (auto && job.files.graph.original)) && expandModel(job.files.graph.original, mergeNodes(item.source.nodeParams, patch));
    const { geoEval, kitNotice } = await client.callTool('jforge_set_geo_graph', {
      name: job.id, save: false, inputs: source.inputs,
      graph: expanded ? expanded.graph : trials.length ? undefined : job.files.graph.graph,
      nodeParams: expanded ? expanded.nodeParams : mergeNodes(source.nodeParams, patch),
    });
    verify(!kitNotice && geoEval?.ok && geoEval.kind === 'asset', 'Graph evaluation failed', { nodes: geoEval?.errors });
    let triangles;
    const metrics = await evaluate(targets, async angle => {
      const frame = await client.callTool('jforge_render_preview', { angle, lod: 0, size });
      triangles = frame.stats.tris;
      verify(triangles >= (checks.minTriangles ?? 1) && triangles <= (checks.maxTrianglesLOD0 ?? Infinity),
        'Triangle budget violation', { id, triangles });
      return Buffer.from(frame.base64, 'base64');
    }, weight);
    trials.push({ params, ...metrics, triangles });
    if (metrics.score > trials[selected].score) {
      selected = trials.length - 1;
      return true;
    }
    return false;
  }
  if (auto) {
    const result = await optimizeShape(auto, targets, budget, trials, trial);
    return { id, size, selected, trials, ...result };
  }
  if (parts) {
    let current = parts.base;
    const stages = [];
    await trial({}, current);
    for (const stage of parts.stages) {
      const start = selected;
      let best = current;
      for (const candidate of stage.candidates) {
        const updated = moveParts(current, stage, candidate);
        // Replay the complete state, including groups from earlier rejected trials.
        const patch = mergeNodes(current, updated);
        if (await trial({ stage: stage.name, ...candidate }, patch)) best = patch;
      }
      current = best;
      stages.push({ name: stage.name, nodes: stage.nodes, start, selected });
    }
    const nodeParams = Object.fromEntries(Object.entries(current).filter(([id, value]) =>
      canonical(value) !== canonical(parts.base[id])));
    return { id, size, selected, trials, stages, nodeParams };
  }
  await trial(base);
  if (candidates.length) {
    for (const patch of candidates) await trial({ ...base, ...patch });
  } else {
    // First locate the strongest yaw, then compensate for the measured aspect error.
    const [x, y, z] = base.rotation;
    for (const delta of [-12, -6, 6, 12]) await trial({ ...base, rotation: [x, y + delta, z] });
    const best = trials[selected];
    // Top-down aspect is invariant under joint X/Z scaling. Estimate the
    // proportional correction from every other view, independent of order.
    const ratios = targets.flatMap(({ angle, target }, i) =>
      angle === 'top' ? [] : [target.aspect / best.views[i].aspect]);
    const ratio = ratios.length ? ratios.reduce((a, b) => a + b) / ratios.length : 1;
    const factor = Math.min(1.2, Math.max(0.8, ratio));
    const [w, h, d] = best.params.scale;
    for (const f of [factor, factor * 0.96, factor * 1.04])
      await trial({ ...best.params, scale: [w * f, h, d * f] });
  }
  return { id, size, selected, trials };
}
