import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { deflateSync, crc32 } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { expandModel } from '../src/cli/modeling.mjs';
import { offlineCheck, Catalog } from '../src/cli/catalog.mjs';
import { resolveRecipe, hash } from '../src/cli/recipe.mjs';
import { prepareRefine } from '../src/cli/refine.mjs';
import { silhouette, overlap } from '../src/cli/silhouette.mjs';
import { detectEdges, edgeF1, edgeMap } from '../src/cli/edges.mjs';
import { prepareComponents, moveParts } from '../src/cli/components.mjs';
import { score, scoringOptions } from '../src/cli/scoring.mjs';
import { checkPng } from '../src/cli/artifacts.mjs';

const fixture = fileURLToPath(new URL('./recipes/modeling.json', import.meta.url));
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const model = () => read(new URL('./recipes/profile.json', import.meta.url));
const compiled = (nodeType, params) => {
  const graph = model();
  graph.nodes[0].data = { nodeType, params };
  return expandModel(graph, {});
};

test('CLI modeling helpers are discoverable and compile to native nodes', async () => {
  const catalog = new Catalog({ callTool: async () => ({ nodes: [] }) });
  assert.equal((await catalog.describe('geo', { node: 'cli_profile' })).cliOnly, true);
  const doc = read(fixture);
  doc.items[0].variants = [{ id: 'plain', nodeParams: { vessel: { sides: 12 } } }, { id: 'oct', nodeParams: { vessel: { sides: 8 }, pose: { scale: [2,1,1] } } }];
  const [a, b] = resolveRecipe(doc, fixture);
  offlineCheck([a, b]);
  const sides = job => job.files.graph.graph.nodes.find(n => n.data.nodeType === 'mesh_cylinder').data.params.sides;
  assert.equal(sides(a), 12);
  assert.equal(sides(b), 8);
  assert.notEqual(a.dependencies.graph, b.dependencies.graph);
  assert.deepEqual(Object.keys(b.spec.source.nodeParams), ['pose']);
  assert.ok(b.files.graph.graph.nodes.every(n => !n.data.nodeType.startsWith('cli_')));
  assert.equal(b.files.graph.graph.nodes.find(n => n.id === 'finish').data.nodeType, 'set_vertex_color');
  assert.equal(b.dependencies.graph, resolveRecipe(doc, fixture, 'flask.oct')[0].dependencies.graph);
});

test('bevels preserve dimensions and custom sections map ring and cap positions', () => {
  const box = compiled('cli_bevel_box', { size: [1, 2, 3], bevel: 0.1 }).graph;
  const byType = (g, type) => g.nodes.find(n => n.data.nodeType === type).data.params;
  assert.deepEqual(byType(box, 'vector_math').b, [1, 2, 3]);
  assert.deepEqual(byType(box, 'set_position').offset, [-0.5, -1, -1.5]);
  const g = compiled('cli_profile', { rings: [[0, 1, 2], [1, 0.5]], section: [[0,1],[1,0],[0,-1],[-1,0]] }).graph;
  assert.equal(byType(g, 'mesh_cylinder').sides, 4);
  assert.deepEqual(byType(g, 'vector_math').b, [2,1,4]);
  const curves = g.nodes.filter(n => n.data.nodeType === 'float_curve').map(n => JSON.parse(n.data.params.curve));
  assert.deepEqual(curves.map(c => c[0][1]), [0.5, 1, 0.625]);
  assert.deepEqual(curves.map(c => c[10][1]), [0.5, 1, 0.5]);
});

test('reject invalid profiles, disconnected shading and misspelled controls', () => {
  const rings = [[0,1],[1,1]];
  for (const patch of [{ sides: 2 }, { sides: 49 }, { rings: [[1,1],[1,2]] }, { rings: [[0,0],[2,1]] },
    { section: [[0,1],[-1,0],[0,-1],[1,0]] }, { section: [[1,0],[1,0],[1,0]] }, { raduis: 3 }])
    assert.throws(() => compiled('cli_profile', { rings, ...patch }), { code: 'INVALID_INPUT' });
  assert.throws(() => compiled('cli_bevel_box', { size: [1,2,3], bevel: 0.5 }), /bevel/);
  const g = model();
  assert.throws(() => expandModel(g, { finish: { range: [1,0] } }), /height range/);
  g.edges.shift();
  assert.throws(() => expandModel(g, {}), /geometry input/);
});

// Small 8-bit RGB fixtures with real PNG filters and checksums.
function png(x, y, w, h, filter = 0, stripe = -1) {
  function chunk(name, body) {
    const data = Buffer.alloc(body.length + 12);
    data.writeUInt32BE(body.length);
    data.write(name, 4);
    body.copy(data, 8);
    data.writeUInt32BE(crc32(data.subarray(4, -4)), body.length + 8);
    return data;
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(32);
  header.writeUInt32BE(32, 4);
  header.set([8,2], 8);
  const rows = Buffer.alloc(32 * 97);
  for (let j = 0; j < 32; j++) {
    rows[97*j] = filter;
    if (j >= y && j < y+h) rows.fill(211, 97*j+1+3*x, 97*j+1+3*(x+w));
    if (stripe >= x && stripe < x+w && j >= y && j < y+h) rows.fill(60, 97*j+1+3*stripe, 97*j+1+3*(stripe+1));
  }
  if (filter === 1) for (let j = 0; j < 32; j++)
    for (let k = 96; k > 3; k--) rows[j*97+k] -= rows[j*97+k-3];
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

test('score is translation and uniform-scale invariant and penalizes aspect changes', () => {
  const a = silhouette(png(3,3,6,12));
  assert.equal(overlap(a, silhouette(png(14,4,12,24,1))), 100);
  assert.equal(overlap(a, silhouette(png(6,7,10,10))), 50);
  assert.throws(() => silhouette(png(1,1,0,0)), /foreground/);
  assert.throws(() => silhouette(png(1,1,1,1,5)), /filter/);
});

test('refinement tries independent poses, preserves ties, rebases paths and refuses overwrite', async t => {
  const dir = fs.mkdtempSync(join(tmpdir(), 'jforge-fit-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const flags = { references: dir, out: join(dir, 'sub', 'fit.json'), candidates: join(dir, 'tests.json') };
  fs.writeFileSync(join(dir, 'flask.png'), png(1,1,12,12));
  fs.writeFileSync(flags.candidates, JSON.stringify({ flask: [{ scale: [2,1,1] }, { rotation: [0,5,0] }] }));
  const plan = prepareRefine(fixture, flags);
  const sent = [];
  const result = await plan.run({ async callTool(name, args) {
    if (name === 'jforge_set_geo_graph') {
      sent.push(args.nodeParams.pose);
      return { geoEval: { ok: true, kind: 'asset' } };
    }
    if (name === 'jforge_render_preview')
      return { stats: { tris: 96 }, base64: png(1,1,sent.length === 1 ? 6 : 12,12).toString('base64') };
  } });
  assert.equal(result.results[0].selected, 1);
  assert.deepEqual(sent[2].scale, [1,1,1]);
  const updated = read(flags.out);
  assert.deepEqual(updated.items[0].source.nodeParams.pose.scale, [2,1,1]);
  assert.equal(resolveRecipe(updated, flags.out).length, 1);
  assert.throws(() => prepareRefine(fixture, flags), /new recipe path/);
});

test('edge matching sees internal detail hidden by identical silhouettes', () => {
  const a = silhouette(png(4,4,24,24,0,10), true);
  const b = silhouette(png(4,4,24,24,1,20), true);
  assert.equal(overlap(a, b), 100);
  const left = detectEdges(a), right = detectEdges(b);
  assert.equal(edgeF1(left, left), 100);
  assert.ok(edgeF1(left, right) < 90);
  assert.equal(edgeF1(left, right), edgeF1(right, left));
  checkPng(edgeMap(left, right), 260);
  for (const views of ['', 'front,front', 'front,unknown', '../foo'])
    assert.throws(() => scoringOptions({ references: '.', views }), /distinct views/);
  for (const w of ['-1', 'NaN', '1.25'])
    assert.throws(() => scoringOptions({ references: '.', 'edge-weight': w }), /between 0 and 1/);
});

test('linked nodes orbit a shared pivot and keep local orientations', () => {
  const [job] = resolveRecipe(read(fixture), fixture);
  const g = job.files.graph.original;
  const transform = g.nodes.find(n => n.id === 'pose');
  transform.data.params.translation = [1,0,0];
  g.nodes.push({ id: 'peer', data: { nodeType: 'transform_geometry', params: { translation: [-1,0,0] } } });
  const group = { nodes: ['pose', 'peer'], pivot: [0,0,0], candidates: [{ rotation: [0,0,90], scale: [2,2,2] }] };
  const { base, stages } = prepareComponents([group], job);
  const next = moveParts(base, stages[0], group.candidates[0]);
  assert.ok(Math.abs(next.pose.translation[1] - 2) < 1e-8);
  assert.ok(Math.abs(next.peer.translation[1] + 2) < 1e-8);
  assert.ok(Math.abs(next.peer.rotation[2] - 90) < 1e-8);
  assert.deepEqual(base.pose.translation, [1,0,0]);
  assert.throws(() => prepareComponents([{ ...group, candidates: [{ scale: [2,1,1] }] }], job), /uniform/);
  assert.throws(() => prepareComponents([{ nodes: ['missing'] }], job), /transform_geometry/);
  assert.throws(() => prepareComponents([{ nodes: ['pose', 'pose'] }], job), /unique/);
  assert.throws(() => prepareComponents([{ nodes: ['vessel'], candidates: [{ ringScale: [1,0] }] }], job), /ringScale/);
  assert.equal(prepareComponents([{ nodes: ['peer'], step: 0.1 }], job).stages[0].candidates.length, 8);
});

function folder(t) {
  const dir = fs.mkdtempSync(join(tmpdir(), 'jforge-vision-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('multiple stages restore rejected changes and recompile profile knots against the winning state', async t => {
  const dir = folder(t);
  const flags = { references: dir, out: join(dir, 'fit.json'), components: join(dir, 'parts.json'),
    views: 'front,side', 'edge-weight': '0.25' };
  const write = (name, data) => fs.writeFileSync(join(dir, name), data);
  const target = png(1,1,16,16);
  write('flask-front.png', target);
  write('parts.json', JSON.stringify({ flask: [
    { nodes: ['pose'], candidates: [{ translation: [0.1,0,0] }, { translation: [-0.1,0,0] }] },
    { nodes: ['vessel'], candidates: [{ ringScale: [1,1.08,1,1] }] },
  ] }));
  assert.throws(() => prepareRefine(fixture, flags), /flask-side.png/);
  write('flask-side.png', target);
  const plan = prepareRefine(fixture, flags);
  const sent = [], angles = [];
  const result = await plan.run({ async callTool(name, args) {
    if (name === 'jforge_set_geo_graph') {
      sent.push(args);
      return { geoEval: { ok: true, kind: 'asset' } };
    }
    if (name === 'jforge_render_preview') {
      angles.push(args.angle);
      const width = [4,12,8,16][sent.length-1];
      return { stats: { tris: 96 }, base64: png(1,1,width,16).toString('base64') };
    }
  } });
  assert.deepEqual(angles, Array(4).fill(['front','side']).flat());
  assert.deepEqual(sent.map(args => args.nodeParams.pose.translation[0]), [0,0.1,-0.1,0.1]);
  assert.notDeepEqual(sent[2].graph, sent[3].graph);
  assert.deepEqual(result.results[0].stages.map(s => s.selected), [1,3]);
  assert.equal(result.results[0].trials[3].score, 100);
  const params = read(flags.out).items[0].source.nodeParams;
  assert.equal(params.vessel.rings[1][1], 1.08);
  assert.deepEqual(params.pose.translation, [0.1,0,0]);
  assert.deepEqual(resolveRecipe(read(flags.out), flags.out)[0].files.graph.graph, sent[3].graph);
});

test('offline scoring checks digests, averages the views and writes one overlay per input view', async t => {
  const dir = folder(t);
  const flags = { references: dir, views: '3/4,front', maps: join(dir, 'maps') };
  const file = join(dir, 'manifest.json');
  fs.mkdirSync(join(dir, 'build'));
  const entry = { id: 'flask.default', item: 'flask', recipe: { kind: 'geometry' }, status: 'passed', files: [] };
  for (const suffix of ['', '-front']) {
    const data = png(2,2,suffix ? 8 : 16,16);
    const path = 'build/preview' + suffix + '.png';
    fs.writeFileSync(join(dir, 'flask' + suffix + '.png'), png(2,2,16,16));
    fs.writeFileSync(join(dir, path), data);
    entry.files.push({ path, sha256: hash(data) });
  }
  fs.writeFileSync(file, JSON.stringify({ schemaVersion: 1, entries: [entry] }));
  const { means, results } = await score(file, { ...flags, before: file });
  assert.equal(means.after.iou, 75);
  assert.equal(means.delta.score, 0);
  assert.equal(results[0].after.iou, 75);
  assert.equal(results[0].delta.edgeF1, 0);
  assert.equal(fs.readdirSync(flags.maps).length, 4);
  await assert.rejects(score(file, flags), /new directory/);
  fs.writeFileSync(join(dir, 'build/preview.png'), 'changed');
  await assert.rejects(score(file, { ...flags, maps: undefined }), /changed since build/);
});

test('all requested views contribute to a decision even if the front view alone gets better', async t => {
  const dir = folder(t);
  const flags = { references: dir, out: join(dir, 'revised.json'), components: join(dir, 'choices.json'),
    views: 'front,side' };
  fs.writeFileSync(flags.components, JSON.stringify({ flask: [
    { nodes: ['pose'], candidates: [{ scale: [1.25,1,1] }] },
  ] }));
  for (const view of ['front', 'side']) fs.writeFileSync(join(dir, 'flask-' + view + '.png'), png(2,2,20,20));
  const plan = prepareRefine(fixture, flags);
  const widths = [16,20,20,8];
  const result = await plan.run({ async callTool(name) {
    if (name === 'jforge_set_geo_graph') return { geoEval: { ok: true, kind: 'asset' } };
    if (name === 'jforge_render_preview')
      return { stats: { tris: 96 }, base64: png(2,2,widths.shift(),20).toString('base64') };
  } });
  const row = result.results[0];
  assert.ok(row.trials[1].views[0].iou > row.trials[0].views[0].iou);
  assert.ok(row.trials[1].score < row.trials[0].score);
  assert.equal(row.selected, 0);
  assert.equal(read(flags.out).items[0].source.nodeParams, undefined);
});

test('auto discovers shape controls, respects the trial budget and replays the winning state', async t => {
  const dir = fs.mkdtempSync(join(tmpdir(), 'jforge-auto-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const flags = { references: dir, out: join(dir, 'best.json'), auto: true, budget: '9', views: 'front,side' };
  const doc = read(fixture);
  const input = join(dir, 'input.json');
  const g = model();
  g.nodes[2].id = 'last';
  g.edges[1].target = g.edges[2].source = 'last';
  doc.items[0].source.nodeParams = { last: { translation: [0,1,0] }, vessel: { sides: 8 } };
  fs.writeFileSync(input, JSON.stringify(doc));
  fs.writeFileSync(join(dir,'profile.json'), JSON.stringify(g));
  for (const view of ['front','side']) fs.writeFileSync(join(dir,'flask-'+view+'.png'), png(1,1,12,12));
  for (const extra of [{ components: 'parts' }, { node: 'last' }, { budget:'0' }, { budget:'1.5' }, { budget:'257' }, { auto:false }])
    assert.throws(() => prepareRefine(input, { ...flags, ...extra }), { code: 'INVALID_INPUT' });
  const calls = [];
  let renders = 0;
  const report = await prepareRefine(input, flags).run({ async callTool(name, args) {
    if (name === 'jforge_set_geo_graph') {
      calls.push(args);
      return { geoEval: { ok: true, kind: 'asset' } };
    }
    if (name === 'jforge_render_preview') {
      renders++;
      const width = calls.length === 8 ? 12 : 10;
      return { stats: { tris: 64 }, base64: png(1,1,width,12).toString('base64') };
    }
  } });
  const [result] = report.results;
  assert.equal(result.trials.length, 8); // Perfect fit stops early
  assert.equal(renders, 16);
  assert.equal(result.selected, 7);
  assert.deepEqual(calls[2].nodeParams.last.scale, [1.1,1,1.1]);
  assert.deepEqual(calls[3].nodeParams.last.scale, [1,1,1]);
  const [winner] = resolveRecipe(read(flags.out), flags.out);
  assert.deepEqual(winner.spec.source.nodeParams.last.translation, [0,1,0]);
  assert.deepEqual(winner.spec.source.nodeParams.last.rotation, calls.at(-1).nodeParams.last.rotation);
  assert.deepEqual(read(input), doc);
});

test('auto fits a profile without a named pose and preserves ties', async t => {
  const dir = fs.mkdtempSync(join(tmpdir(), 'jforge-profile-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const g = model(), input = join(dir,'input.json');
  g.nodes.splice(2,1);
  g.edges.splice(2,1);
  g.edges[1].target = 'out';
  fs.writeFileSync(join(dir,'profile.json'), JSON.stringify(g));
  fs.writeFileSync(input, JSON.stringify(read(fixture)));
  fs.writeFileSync(join(dir,'flask.png'), png(1,1,12,12));
  for (const tie of [true,false]) {
    const flags = { references: dir, auto: true, budget:'3', out: join(dir, String(tie)+'.json') };
    const seen = [];
    const { results: [r] } = await prepareRefine(input, flags).run({ async callTool(name, args) {
      if (name === 'jforge_set_geo_graph') {
        seen.push(args.graph);
        return { geoEval: { ok:true, kind:'asset' } };
      }
      if (name === 'jforge_render_preview')
        return { stats: { tris: 96 }, base64: png(1,1,!tie && seen.length===2 ? 11 : 9,12).toString('base64') };
    } });
    assert.equal(r.trials.length, 3);
    assert.equal(r.selected, tie ? 0 : 1);
    const [replay] = resolveRecipe(read(flags.out), flags.out);
    assert.deepEqual(replay.files.graph.graph, seen[r.selected]);
    assert.equal(!!read(flags.out).items[0].source.nodeParams, !tie);
  }
});

test('auto discovery ignores disconnected shapes and leaves wired transform inputs alone', async () => {
  const { discoverShape } = await import('../src/cli/autoFit.mjs');
  const [job] = resolveRecipe(read(fixture), fixture);
  const g = job.files.graph.original;
  g.nodes.push({ ...g.nodes[0], id:'orphan' });
  g.edges.push({ source:'driver', target:'pose', targetHandle:'scale' });
  const control = discoverShape(job);
  assert.deepEqual(Object.keys(control.base).sort(), ['pose','vessel']);
  assert.deepEqual(control.base.pose, { rotation:[0,0,0] });
  g.edges.push({ source:'driver', target:'pose', targetHandle:'rotation' });
  assert.equal(discoverShape(job).pose, undefined);
});
