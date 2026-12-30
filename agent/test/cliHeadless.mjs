// End-to-end recipe tests. Run after npm run build with Chromium available.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'three/addons/libs/fflate.module.js';
import { meshCounts } from '../src/cli/artifacts.mjs';

const root = fs.mkdtempSync(join(tmpdir(), 'jforge cli '));
const bin = fileURLToPath(new URL('../bin/jforge-cli.mjs', import.meta.url));
const recipe = join(root, 'mixed.json');
const out = join(root, 'build');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const write = (file, data) => fs.writeFileSync(file, JSON.stringify(data));
const artifact = (row, name) => fs.readFileSync(join(out, row.paths.find(p => p.endsWith('/' + name))));
function cli(args, status = 0) {
  const started = Date.now();
  const result = spawnSync(process.execPath, [bin, ...args, '--json'], { encoding: 'utf8',
    env: { ...process.env, JFORGE_DATA_DIR: join(root, 'do-not-use') } });
  console.log(args[0], (Date.now() - started) / 1000, 'seconds');
  assert.equal(result.status, status, result.stderr + result.stdout);
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.ok, status === 0);
  assert.ok(!fs.existsSync(join(root, 'do-not-use')));
  return payload.result || payload.error;
}

try {
  for (const name of ['mixed.json', 'box.json']) {
    fs.copyFileSync(new URL('./recipes/' + name, import.meta.url), join(root, name));
  }
  const doc = read(recipe);
  doc.items[0].preview = { size: 256, views: ['front', 'side', 'wireframe'] };
  doc.items[2].preview = { views: ['lod1', 'lod2'] };
  write(recipe, doc);
  const batch = ['batch', recipe, '--out', out, '--resume'];
  const first = cli(batch);
  assert.equal(first.built, 4);
  const [tower, bark, spruce, box] = first.entries;
  assert.deepEqual(meshCounts(artifact(tower, 'model.glb')), [tower.metrics.triangles]);
  assert.equal(bark.metrics.maps.orm.width, 128);
  assert.ok(unzipSync(artifact(bark, 'maps.zip'))[bark.metrics.maps.orm.name]);
  assert.equal(spruce.metrics.lods.length, 3);
  assert.ok(spruce.metrics.bindings.bark);
  assert.deepEqual(box.metrics.bounds.size, [2, 4, 1]);
  assert.equal(box.metrics.triangles, 12);
  for (const row of first.entries) assert.equal(artifact(row, 'preview.png').readUInt32BE(), 0x89504e47);

  assert.equal(artifact(tower, 'preview-wireframe.png').readUInt32BE(16), 256);
  assert.notDeepEqual(artifact(tower, 'preview-wireframe.png'), artifact(tower, 'preview.png'));
  assert.equal(spruce.metrics.views.lod2.triangles, spruce.metrics.lods[2]);
  const sheet = join(root, 'sheet.html');
  const review = cli(['render', first.manifest, '--out', sheet]);
  assert.equal(review.images, 4 + 3 + 2 + 4);
  assert.match(fs.readFileSync(sheet, 'utf8'), /data:image\/png;base64,/);

  const before = join(out, 'before.json');
  fs.copyFileSync(first.manifest, before);
  const revised = join(root, 'revision.json');
  cli(['patch', recipe, '--only', 'tower', '--inputs', '{"twist_angle":0}', '--out', revised]);
  const rebuilt = cli(['batch', revised, '--out', out, '--resume']);
  assert.equal(rebuilt.built, 1);
  assert.deepEqual(rebuilt.entries[1].paths, bark.paths);
  const comparison = cli(['compare', before, rebuilt.manifest, '--only', 'tower']);
  assert.deepEqual(comparison.entries[0].changes, [{ field: 'source.inputs.twist_angle', before: 1.2, after: 0 }]);
  assert.equal(comparison.entries[0].delta.triangles, 0);

  const alone = cli(['generate', recipe, '--only', 'box', '--out', join(root, 'alone')]);
  assert.deepEqual(alone.entries[0].metrics, box.metrics);

  const graph = read(join(root, 'box.json'));
  graph.nodes[0].data.params.size[0] = 3;
  write(join(root, 'box.json'), graph);
  doc.items[1].checks.requiredChannels.push('roughness');
  doc.items[0].checks.maxTrianglesLOD0 = 1;
  write(recipe, doc);
  const changed = cli(batch, 4);
  assert.equal(changed.skipped, 1);
  assert.equal(changed.entries[3].metrics.bounds.size[0], 3);
  assert.deepEqual(changed.entries[2].paths, spruce.paths);
  for (const row of changed.entries.slice(0, 2)) {
    assert.equal(row.status, 'failed');
    assert.ok(row.paths.some(p => p.endsWith('.png')));
    assert.ok(row.paths.every(p => !/\.(glb|zip)$/.test(p)));
  }
  assert.equal(cli(['inspect', first.manifest, '--failed']).entries.length, 2);
  doc.items[0].source.inputs = { twist_angl: 1.2 };
  write(recipe, doc);
  assert.equal(cli(['validate', recipe], 2).suggestion, 'twist_angle');
  // Exercise the same native graph path as ordinary recipe builds and compare a real preview.
  for (const name of ['modeling.json', 'profile.json']) {
    fs.copyFileSync(new URL('./recipes/' + name, import.meta.url), join(root, name));
  }
  const modeling = join(root, 'modeling.json');
  const source = read(modeling);
  source.items[0].preview.views = ['front', 'side'];
  write(modeling, source);
  const flask = cli(['generate', modeling, '--out', join(root, 'flask')]).entries[0];
  assert.deepEqual(flask.metrics.bounds.size, [2, 2, 2]);
  assert.equal(flask.metrics.triangles, 96);
  const saved = read(join(root, 'flask', flask.paths.find(p => p.endsWith('/graph.json'))));
  assert.ok(saved.nodes.every(n => !n.data.nodeType.startsWith('cli_')));
  fs.copyFileSync(join(root, 'flask', flask.paths.find(p => p.endsWith('/preview.png'))), join(root, 'flask.png'));
  for (const suffix of ['-front', '-side']) {
    const preview = flask.paths.find(p => p.endsWith('/preview' + suffix + '.png'));
    fs.copyFileSync(join(root, 'flask', preview), join(root, 'flask' + suffix + '.png'));
  }
  const angles = ['--references', root, '--views', '3/4,front,side', '--edge-weight', '0.25'];
  const report = cli(['score', join(root, 'flask', 'manifest.json'), ...angles, '--maps', join(root, 'maps')]);
  assert.equal(report.results[0].after.edgeF1, 100);
  assert.equal(fs.readdirSync(join(root, 'maps')).length, 3);
  const profile = read(join(root, 'profile.json'));
  const rings = profile.nodes[0].data.params.rings;
  rings[1][1] = 0.8;
  const narrow = join(root, 'narrow.json');
  write(narrow, { ...source, items: [{ ...source.items[0], source: { graphFile: 'profile.json',
    nodeParams: { vessel: { rings } } } }] });
  const parts = join(root, 'parts.json');
  write(parts, { flask: [{ nodes: ['vessel'], candidates: [{ ringScale: [1, 1.25, 1, 1] }] }] });
  const fixed = cli(['refine', narrow, ...angles, '--components', parts, '--out', join(root, 'restored.json')]);
  assert.equal(fixed.results[0].trials[1].views.length, 3);
  assert.equal(fixed.results[0].trials[1].score, 100);
  assert.equal(read(fixed.out).items[0].source.nodeParams.vessel.rings[1][1], 1);
  const stretched = read(modeling);
  stretched.items[0].source.nodeParams = { pose: { scale: [1, 2, 1] } };
  write(modeling, stretched);
  const candidates = join(root, 'candidates.json');
  write(candidates, { flask: [{ scale: [1, 1, 1] }] });
  const result = cli(['refine', modeling, '--references', root, '--candidates', candidates, '--out', join(root, 'fitted.json')]);
  assert.equal(result.results[0].selected, 1);
  assert.equal(result.results[0].trials[1].iou, 100);
  assert.deepEqual(read(result.out).items[0].source.nodeParams.pose.scale, [1, 1, 1]);
  assert.deepEqual(read(modeling), stretched);
  const beveled = read(join(root, 'profile.json'));
  beveled.nodes[0].data = { nodeType: 'cli_bevel_box', params: { size: [2, 3, 1], bevel: 0.1 } };
  write(join(root, 'profile.json'), beveled);
  const boxResult = cli(['generate', result.out, '--out', join(root, 'beveled')]).entries[0];
  assert.deepEqual(boxResult.metrics.bounds.size, [2, 3, 1]);
  assert.equal(boxResult.metrics.triangles, 64);
  console.log('Mixed mesh, material, bindings, isolation, partial rebuild and rejection checks passed');
} finally {
  fs.rmSync(root, { force: true, recursive: true });
}
