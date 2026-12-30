import fs from 'node:fs';
import path from 'node:path';
import { invalid } from './contract.mjs';
import { silhouette, overlap } from './silhouette.mjs';
import { detectEdges, edgeF1, edgeMap } from './edges.mjs';
import { selected, artifact } from './review.mjs';

const suffix = { '3/4': '', front: '-front', side: '-side', back: '-back', top: '-top' };
const round = value => +value.toFixed(4);

export function scoringOptions(flags) {
  if (!flags.references) invalid('--references', 'Provide a directory of item PNGs');
  const views = (flags.views ?? '3/4').split(',').map(s => s.trim());
  if (new Set(views).size !== views.length || !views.every(v => Object.hasOwn(suffix, v)))
    invalid('--views', 'Choose distinct views from 3/4,front,side,back,top');
  const weight = Number(flags['edge-weight'] ?? 0);
  if (!Number.isFinite(weight) || weight < 0 || weight > 1 || String(flags['edge-weight']).trim() === '')
    invalid('--edge-weight', 'Use a number between 0 and 1');
  return { views, weight };
}

export function references(dir, item, views) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(item)) invalid('item', 'Invalid reference ID');
  return views.map(angle => {
    const file = path.join(dir, item + suffix[angle] + '.png');
    if (!fs.lstatSync(file, { throwIfNoEntry: false })?.isFile()) invalid('--references', 'Missing ' + file);
    return { angle, file };
  });
}

function extract(bytes) {
  const mask = silhouette(bytes, true);
  return { norm: mask.norm, aspect: mask.aspect, edges: detectEdges(mask) };
}

export function loadTargets(refs) {
  return refs.map(({ angle, file }) => ({ angle, target: extract(fs.readFileSync(file)) }));
}

export async function evaluate(targets, render, weight, saveMap) {
  const views = [];
  for (const { angle, target } of targets) {
    const model = extract(await render(angle));
    const iou = overlap(target, model), edge = edgeF1(target.edges, model.edges);
    const score = (1 - weight) * iou + weight * edge;
    const map = saveMap?.(angle, edgeMap(target.edges, model.edges));
    views.push({ angle, iou: round(iou), edgeF1: round(edge), score: round(score), aspect: model.aspect, map });
  }
  const mean = key => round(views.reduce((sum, view) => sum + view[key], 0) / views.length);
  return { iou: mean('iou'), edgeF1: mean('edgeF1'), score: mean('score'), aspect: views[0].aspect, views };
}

export async function score(file, flags) {
  const { views, weight } = scoringOptions(flags);
  const current = selected(file, flags.only);
  if (!current.size) invalid('--only', 'No matching variants');
  const previous = flags.before && selected(flags.before, flags.only);
  if (flags.maps && fs.existsSync(flags.maps)) invalid('--maps', 'Use a new directory for the edge maps');
  const results = [];
  const maps = new Map();
  for (const [id, entry] of current) {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(id)) invalid('manifest', 'Invalid variant ID');
    const targets = loadTargets(references(flags.references, entry.item, views));
    function measure(manifest, row, label) {
      if (!row || row.status !== 'passed' || row.item !== entry.item || row.recipe?.kind !== 'geometry')
        invalid('manifest', 'Expected a successful geometry build for ' + id);
      return evaluate(targets, angle => {
        const name = 'preview' + suffix[angle] + '.png';
        const frame = row.files?.find(f => typeof f?.path === 'string' && path.posix.basename(f.path) === name);
        if (!frame) invalid('--views', 'Missing ' + name + ' for ' + id + '. Rebuild with the requested preview views.');
        return artifact(path.dirname(manifest), frame);
      }, weight, flags.maps ? (angle, png) => {
        const name = id + '-' + label + '-' + angle.replace('/', 'q') + '.png';
        maps.set(name, png);
        return name;
      } : undefined);
    }
    const after = await measure(file, entry, 'after');
    const before = previous ? await measure(flags.before, previous.get(id), 'before') : undefined;
    const delta = before && Object.fromEntries(['iou', 'edgeF1', 'score'].map(k => [k, round(after[k] - before[k])]));
    results.push({ id, before, after, delta });
  }
  if (flags.maps) {
    fs.mkdirSync(path.dirname(flags.maps), { recursive: true });
    fs.mkdirSync(flags.maps);
    for (const [name, data] of maps) fs.writeFileSync(path.join(flags.maps, name), data, { flag: 'wx' });
  }
  const average = label => Object.fromEntries(['iou', 'edgeF1', 'score'].map(k =>
    [k, round(results.reduce((sum, row) => sum + row[label][k], 0) / results.length)]));
  const means = { after: average('after') };
  if (previous) {
    means.before = average('before');
    means.delta = average('delta');
  }
  return { views, edgeWeight: weight, maps: flags.maps, means, results };
}
