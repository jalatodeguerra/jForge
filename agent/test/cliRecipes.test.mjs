import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { assetArgs, parseArgs } from '../src/cli/args.mjs';
import { Catalog, offlineCheck } from '../src/cli/catalog.mjs';
import { encode } from '../src/cli/contract.mjs';
import { readRecipe, canonical } from '../src/cli/recipe.mjs';
import { runBatch, inspect } from '../src/cli/batch.mjs';

const bin = fileURLToPath(new URL('../bin/jforge-cli.mjs', import.meta.url));
const fixture = fileURLToPath(new URL('./recipes/mixed.json', import.meta.url));
const recipe = () => JSON.parse(readFileSync(fixture, 'utf8'));
const temp = t => {
  const dir = mkdtempSync(join(tmpdir(), 'jforge recipes '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};
const invoke = (args, code, input) => {
  const r = spawnSync(process.execPath, [bin, '--json', ...args], { encoding: 'utf8', input,
    env: { ...process.env, JFORGE_CHROME: '/missing-jforge-chrome' } });
  assert.equal(r.status, code, r.stderr + r.stdout);
  assert.equal(r.stdout.trim().split('\n').length, 1);
  const payload = JSON.parse(r.stdout);
  assert.equal(payload.version, 1);
  assert.equal(payload.ok, code === 0);
  return payload;
};

test('file options survive absent flags, including false and zero', t => {
  const file = join(temp(t), 'tree.json');
  const spec = { mode: 'tree', style: 'cards', preset: 'Pine', name: 'Test', seed: 0, save: false,
    params: { lodCount: 3, arr: [1, 2], nested: { a: 1 } } };
  writeFileSync(file, JSON.stringify(spec));
  for (const verb of ['create', 'set']) {
    const { flags, agentMode } = parseArgs(['--mode', 'headless', verb, '--file', file]);
    assert.equal(agentMode, 'headless');
    assert.deepEqual(assetArgs(flags), spec);
    assert.deepEqual(assetArgs({ ...flags, seed: '1', params: '{"arr":[5]}' }),
      { ...spec, seed: 1, params: { ...spec.params, arr: [5] } });
  }
});

test('one JSON document, help and offline checks need no runtime', () => {
  invoke(['--help'], 0);
  invoke(['validate', '--offline', fixture], 0);
  invoke(['validate', '-', '--offline'], 0, JSON.stringify({ schemaVersion: 1, items: recipe().items.slice(0, 1) }));
  invoke(['validate', '-', '--offline'], 2, '{');
  invoke(['doctor'], 3);
  invoke(['set', '--params', '{'], 2);
  invoke(['unknown'], 2);
  assert.equal(encode({ desktop: { token: 'secret' }, base64: 'data', geoGraph: {}, ok: true }), '{"desktop":{},"ok":true}');
});

test('bad recipes fail before output or browser startup', t => {
  const out = join(temp(t), 'unwritten');
  for (const change of [
    i => { i.id = '../escape'; }, i => { i.outputs = ['texture_pack']; },
    i => { i.source.graphFile = 'missing'; }, i => { i.seeds = [1]; },
    i => { i.kind = 'typo'; }, i => { i.unknown = true; },
  ]) {
    const item = recipe().items[0];
    change(item);
    invoke(['batch', '-', '--out', out], 2, JSON.stringify({ schemaVersion: 1, items: [item] }));
    assert.equal(existsSync(out), false);
  }
  const item = recipe().items[0];
  invoke(['validate', '-', '--offline'], 2, JSON.stringify({ schemaVersion: 1, items: [item, item] }));
});

test('catalog errors include suggestions, port alternatives and missing endpoints', async () => {
  const jobs = readRecipe(fixture);
  const catalog = new Catalog({
    async callTool() {
      return { nodes: [
        { type: 'mesh_cube', outputs: [{ id: 'geometry' }] },
        { type: 'transform_geometry', inputs: [{ id: 'geometry' }], outputs: [{ id: 'geometry' }] },
        { type: 'group_output', inputs: [{ id: 'geometry' }] },
      ] };
    },
  });
  catalog.cache.set('template:Twisted Tower', { kind: 'asset', inputs: [{ id: 'twist_angle' }], nodes: [] });
  jobs[0].spec.source.inputs = { twist_angl: 2 };
  await assert.rejects(catalog.validate([jobs[0]]), e => e.details.suggestion === 'twist_angle');
  const box = jobs.at(-1);
  await catalog.validate([box]);
  box.files.graph.graph.edges[0].sourceHandle = 'mesh';
  await assert.rejects(catalog.validate([box]), e => e.details.expected[0] === 'geometry' && e.message.includes('box'));
  box.files.graph.graph.edges[0].source = 'missing';
  assert.throws(() => offlineCheck([box]), /Missing source/);
});

test('output lock, failure checkpoints, inspect and fail-fast work offline', async t => {
  const out = temp(t);
  const dir = temp(t);
  const jobs = readRecipe(fixture).slice(0, 2);
  const client = { async callTool() { throw new Error('test failure'); } };
  const manifest = join(out, 'manifest.json');
  const result = await runBatch(client, dir, jobs, { out, 'fail-fast': true });
  assert.equal(result.exitCode, 5);
  assert.equal(result.built, 1);
  assert.deepEqual(inspect(manifest, { failed: true, fields: 'id' }).entries, [{ id: 'tower.default' }]);
  assert.equal(inspect(manifest, { only: 'bark' }).entries[0].status, 'pending');
  invoke(['inspect', manifest, '--failed'], 0);
  writeFileSync(join(out, '.jforge.lock'), 'busy');
  await assert.rejects(runBatch(client, dir, jobs, { out }), /locked/);
  assert.equal(canonical({ x: [1, 2], a: false }), canonical({ a: false, x: [1, 2] }));
});

test('embedded groups use instance ports and graph input overrides use exact node IDs', async t => {
  const box = readRecipe(fixture).at(-1);
  const graph = box.files.graph.graph;
  graph.nodes[0].data = {
    nodeType: 'geo_group', params: {},
    group: { inputs: [], outputs: [{ id: 'groupMesh', nodeId: 'n', port: 'geometry' }],
      nodes: [{ id: 'n', data: { nodeType: 'mesh_cube', params: {} } }], edges: [] },
  };
  graph.edges[0].sourceHandle = 'groupMesh';
  const catalog = new Catalog({ async callTool() {
    return { nodes: [
      { type: 'mesh_cube', outputs: [{ id: 'geometry' }] },
      { type: 'transform_geometry', inputs: [{ id: 'geometry' }], outputs: [{ id: 'geometry' }] },
      { type: 'group_output', inputs: [{ id: 'geometry' }] },
    ] };
  } });
  await catalog.validate([box]);
  graph.edges[0].sourceHandle = 'missing';
  await assert.rejects(catalog.validate([box]), e => e.details.suggestion === 'groupMesh');
  const file = join(temp(t), 'variants.json');
  const item = recipe().items[0];
  item.variants = [{ id: 'low', inputs: { twist_angle: 0 } }, { id: 'high', nodeParams: { cube: { segs: 3 } } }];
  writeFileSync(file, JSON.stringify({ schemaVersion: 1, items: [item] }));
  assert.equal(readRecipe(file, 'tower.low')[0].spec.source.inputs.twist_angle, 0);
  assert.equal(readRecipe(file, 'tower.high')[0].spec.source.nodeParams.cube.segs, 3);
  assert.throws(() => readRecipe(file, 'tower.bad'), /No matching item/);
});

test('failed graph evaluation is a failed check and stops export', async t => {
  const out = temp(t);
  const dir = temp(t);
  const client = {
    async callTool(tool) {
      if (tool === 'jforge_create_asset') return {};
      if (tool === 'jforge_set_geo_graph') return { geoEval: { ok: false, errors: { lift: 'invalid transform' } } };
      assert.fail('Unexpected tool ' + tool);
    },
  };
  const result = await runBatch(client, dir, readRecipe(fixture, 'box'), { out });
  assert.equal(result.exitCode, 4);
  assert.equal(result.entries[0].error.nodes.lift, 'invalid transform');
  assert.deepEqual(result.entries[0].paths, []);
});

test('review compares variants offline, escapes text and rejects unsafe artifact paths', t => {
  const dir = temp(t);
  const a = join(dir, 'a.json'), b = join(dir, 'b.json');
  const save = (f, entries) => writeFileSync(f, JSON.stringify({ schemaVersion: 1, entries }));
  const old = { id: 'a.low', item: 'a', status: 'passed', metrics: { triangles: 12, bounds: { size: [1,2,3] } },
    recipe: { source: { inputs: { twist: 1 } } }, files: [] };
  const next = { ...old, metrics: { triangles: 16, bounds: { size: [1,3,3] } },
    recipe: { source: { inputs: { twist: 0 } } } };
  save(a, [old, { ...old, id: 'removed.default', item: 'removed' }]);
  save(b, [next, { ...next, id: '<script>', item: 'added' }]);
  const rows = invoke(['compare', a, b], 0).result.entries;
  assert.equal(rows[0].delta.triangles, 4);
  assert.deepEqual(rows[0].delta.bounds.size, [0,1,0]);
  assert.equal(rows[0].changes[0].after, 0);
  assert.equal(rows[1].after, null);
  assert.equal(rows[2].before, null);
  const out = join(dir, 'review.html');
  invoke(['render', b, '--out', out, '--before', a], 0);
  assert.match(readFileSync(out, 'utf8'), /&lt;script&gt;/);
  save(b, [{ ...next, files: [{ path: '../preview.png' }] }]);
  invoke(['render', b, '--out', join(dir, 'bad.html')], 2);
  assert.equal(existsSync(join(dir, 'bad.html')), false);
});

test('patches preserve references, arrays, siblings and the source file', async t => {
  const { preparePatch } = await import('../src/cli/patch.mjs');
  const out = join(temp(t), 'nested', 'new.json');
  const original = readFileSync(fixture, 'utf8');
  const flags = { only: 'box', out, 'node-params': '{"box":{"size":[1,1,1]}}' };
  const patch = preparePatch(fixture, flags);
  assert.equal(existsSync(out), false);
  patch.write();
  const jobs = readRecipe(out);
  assert.deepEqual(jobs.at(-1).spec.source.nodeParams.box.size, [1,1,1]);
  assert.deepEqual(jobs[0].spec, readRecipe(fixture)[0].spec);
  assert.equal(readFileSync(fixture, 'utf8'), original);
  assert.throws(() => preparePatch(fixture, flags), /new recipe path/);
  const bad = { ...flags, out: out + '.new', 'node-params': '{"Box":{"size":[1,1,1]}}' };
  assert.throws(() => preparePatch(fixture, bad), /node ID/);
  invoke(['patch', fixture, '--only', 'box', '--out', bad.out, '--texture', '{"size":256}'], 2);
  assert.equal(existsSync(bad.out), false);
});

test('preview settings, LOD verification and unknown controls fail early', async () => {
  for (const preview of [{ size: 96 }, { views: ['side','side'] }, { views: ['lod2'] }, { views: ['../x'] }]) {
    const item = { ...recipe().items[0], preview };
    invoke(['validate', '-', '--offline'], 2, JSON.stringify({ schemaVersion: 1, items: [item] }));
  }
  const catalog = new Catalog({ async callTool() { return { nodes: [
    { type: 'mesh_cube', inputs: [{ id: 'segs', type: 'int' }] },
  ] }; } });
  const tower = readRecipe(fixture)[0];
  catalog.cache.set('template:Twisted Tower', { kind: 'asset', inputs: [{ id: 'twist_angle' }],
    nodes: [{ id: 'cube', nodeType: 'mesh_cube', params: {} }] });
  tower.spec.source.nodeParams = { cube: { seg: 2 } };
  await assert.rejects(catalog.validate([tower]), e => e.details.suggestion === 'segs');
});

test('distance triangle budgets require exported levels', t => {
  const file = join(temp(t),'lod.json');
  const item = { id:'tree',kind:'asset',source:{mode:'tree'},outputs:['glb'],checks:{maxTrianglesLOD1:64,maxTrianglesLOD2:32} };
  const write = () => writeFileSync(file, JSON.stringify({schemaVersion:1,items:[item]}));
  write();
  assert.throws(()=>readRecipe(file), /LOD checks require/);
  item.outputs=['lod_bundle'];
  write();
  assert.equal(readRecipe(file)[0].spec.checks.maxTrianglesLOD2,32);
});

test('Texture Maker recipes separate graph dialects and reject invalid preview and tile settings', t => {
  const dir = temp(t);
  const fixture = readFileSync(new URL('./recipes/texture.json', import.meta.url),'utf8');
  const doc = JSON.parse(fixture);
  const file = join(dir,'test.json');
  const run = () => { writeFileSync(file, JSON.stringify(doc)); offlineCheck(readRecipe(file)); };
  run();
  const item = doc.items[0];
  for(const size of [0,-5,1001,'20']) {
    item.texture.tileSize=size;
    assert.throws(run, {code:'INVALID_INPUT'});
  }
  item.texture.tileSize=0.25;
  item.preview.views=['front'];
  assert.throws(run,/tiled/);
  item.preview.views=['tiled'];
  item.source={graphFile:'graph.json'};
  writeFileSync(join(dir,'graph.json'),JSON.stringify({
    nodes:[{id:'color',data:{nodeType:'solid_color',params:{}}},{id:'out',data:{nodeType:'output',params:{}}}],
    edges:[{source:'color',target:'out',targetHandle:'albedo'}],
  }));
  run();
  item.kind='material';
  delete item.preview;
  delete item.texture;
  assert.throws(run,/Use kind "texture"/);
});

test('texture sources and targets have distinct conventions, and only explicit variants affect map names', t => {
  const dir = temp(t);
  const file = join(dir,'recipe.json');
  writeFileSync(join(dir,'graph.json'), JSON.stringify({
    nodes:[{id:'node',data:{nodeType:'voronoi',params:{}}},{id:'out',data:{nodeType:'output',params:{}}}],
    edges:[{source:'node',target:'out',targetHandle:'albedo'}],
  }));
  const item = { id:'Slate', kind:'texture', source:{graphFile:'graph.json'}, outputs:['texture_pack'],
    texture:{normalFormat:'directx',namePattern:'T_{name}_{map}'} };
  const resolve = () => {
    writeFileSync(file, JSON.stringify({schemaVersion:1,items:[item]}));
    return readRecipe(file);
  };
  for (const graphNormal of ['auto','opengl','directx']) {
    item.texture.graphNormal = graphNormal;
    const [job] = resolve();
    assert.equal(job.spec.texture.graphNormal,graphNormal);
    assert.equal(job.id,'Slate.default');
    assert.equal(job.textureName,'Slate');
  }
  for (const bad of ['graph','dx',false,null]) {
    item.texture.graphNormal = bad;
    assert.throws(resolve, e => e.code === 'INVALID_INPUT' && e.details.field === '$.items[0].texture.graphNormal');
  }
  item.texture.graphNormal='directx';
  item.texture.normalFormat='auto';
  assert.throws(resolve, {code:'INVALID_INPUT'});
  item.texture.normalFormat='graph';
  item.variants=[{id:'wet',nodeParams:{node:{seed:2}}},{id:'default',nodeParams:{node:{seed:1}}}];
  assert.deepEqual(resolve().map(job=>job.textureName),['Slate.wet','Slate.default']);
});
