import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { deflateSync, crc32 } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { expandModel } from '../src/cli/modeling.mjs';
import { offlineCheck, Catalog } from '../src/cli/catalog.mjs';
import { resolveRecipe } from '../src/cli/recipe.mjs';
import { prepareRefine } from '../src/cli/refine.mjs';
import { silhouette, overlap } from '../src/cli/silhouette.mjs';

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
function png(x, y, w, h, filter = 0) {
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
