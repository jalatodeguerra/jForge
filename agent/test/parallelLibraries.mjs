import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JForgeClient } from '../src/client.mjs';

const root = mkdtempSync(join(tmpdir(), 'jforge-parallel-'));
const profiles = ['a', 'b', 'c', 'd'];
async function run(profile, tool, args) {
  const client = new JForgeClient({ mode: 'headless', dataDir: join(root, profile) });
  try {
    return await client.callTool(tool, args);
  } finally {
    await client.close();
  }
}
try {
  const saved = await Promise.all(profiles.map((name) => run(name, 'jforge_create_texture', { name, template: 'Moss' })));
  // Reopen sequentially, so each session has a chance to take the default port.
  for (const [i, name] of profiles.entries()) {
    const { textures } = await run(name, 'jforge_list_library', {});
    assert.ok(
      textures.some((t) => t.id === saved[i].id && t.name === name),
      'missing texture in ' + name
    );
    assert.ok(!textures.some((t) => saved.some((s, j) => i !== j && s.id === t.id)), 'shared library');
  }
  console.log('Four concurrent libraries persisted independently');
} finally {
  rmSync(root, { recursive: true, force: true });
}
