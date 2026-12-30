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
  console.log('Mixed mesh, material, bindings, isolation, partial rebuild and rejection checks passed');
} finally {
  fs.rmSync(root, { force: true, recursive: true });
}
