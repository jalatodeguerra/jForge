// Run with node agent/test/surfaces.mjs. Uses the same Chromium backend as the CLI.
import { build } from 'vite';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HeadlessSession } from '../src/headless.mjs';

const distDir = mkdtempSync(join(tmpdir(), 'jforge-surfaces-'));
const session = new HeadlessSession({ distDir });
try {
  await build({
    configFile: false,
    logLevel: 'error',
    build: {
      outDir: distDir,
      minify: false,
      lib: { entry: 'agent/test/surfaceChecks.mjs', formats: ['es'], fileName: () => 'checks.js' },
    },
  });
  writeFileSync(join(distDir, 'index.html'), '<script type="module" src="./checks.js"></script>');
  await session.start();
  console.log(await session.cdp.evaluate('window.runChecks()', 180000));
} finally {
  await session.close();
  rmSync(distDir, { recursive: true, force: true });
}
