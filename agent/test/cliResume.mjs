// Optional longer check. Run after npm run build on a host with Chromium.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../bin/jforge-cli.mjs', import.meta.url));
const root = fs.mkdtempSync(join(tmpdir(), 'jforge-resume-'));
const recipe = join(root, 'spruces.json');
const out = join(root, 'out');
const item = { id: 'winter', kind: 'asset', source: { mode: 'tree', preset: 'Winter spruce' },
  seeds: Array.from({ length: 20 }, (_, i) => i + 1), outputs: ['glb'] };
fs.writeFileSync(recipe, JSON.stringify({ schemaVersion: 1, items: [item] }));

function run(interrupt) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli, 'batch', recipe, '--out', out, '--resume', '--json']);
    const start = Date.now();
    let stdout = '';
    let progress = '';
    let sent = false;
    child.stdout.on('data', data => { stdout += data; });
    child.stderr.on('data', data => {
      process.stderr.write(data);
      progress += data;
      if (interrupt && !sent && progress.includes('passed winter.7\n')) {
        sent = true;
        child.kill('SIGINT');
      }
    });
    child.on('error', reject);
    child.on('close', code => {
      try {
        assert.equal(code, interrupt ? 5 : 0, stdout + progress);
        const { result } = JSON.parse(stdout);
        console.log({ seconds: (Date.now() - start) / 1000, built: result.built, skipped: result.skipped });
        resolve(result);
      } catch (error) { reject(error); }
    });
  });
}

try {
  if (process.platform !== 'win32') {
    const first = await run(true);
    assert.equal(first.built, 7);
    assert.equal(first.interrupted, true);
  }
  const next = await run(false);
  assert.equal(next.built, process.platform === 'win32' ? 20 : 13);
  assert.equal(next.entries.filter(e => e.status === 'passed').length, 20);
  fs.writeFileSync(join(out, next.entries[3].paths.find(p => p.endsWith('.glb'))), 'corrupt');
  const repair = await run(false);
  assert.equal(repair.built, 1);
  assert.equal(repair.skipped, 19);
  assert.deepEqual(next.entries[0], repair.entries[0]);
  assert.notDeepEqual(next.entries[3].paths, repair.entries[3].paths);
} finally {
  fs.rmSync(root, { force: true, recursive: true });
}
