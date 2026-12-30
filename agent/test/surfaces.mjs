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
  console.log(await session.cdp.evaluate("window.cellChecks(); 'Cell checks passed'", 120000));
  if (process.env.JFORGE_STRESS) console.log(await session.cdp.evaluate('window.wideBlurCheck()', 300000));
  if (process.env.JFORGE_STRESS) console.log(await session.cdp.evaluate('window.largeGraphCheck()', 300000));
  console.log(await session.cdp.evaluate('window.runChecks()', 180000));
  // A fresh module runs the same extraction through the canvas fallback.
  await session.cdp.evaluate(`(async () => {
    const get = HTMLCanvasElement.prototype.getContext;
    try {
      HTMLCanvasElement.prototype.getContext = function(kind,...args) {
        return kind==='webgl2' ? null : get.call(this,kind,...args);
      };
      await import('./checks.js?cpu');
      window.checkSheet(true);
      window.cellChecks(true);
    } finally { HTMLCanvasElement.prototype.getContext = get; }
  })()`, 120000);
  console.log('Sheet checks passed on CPU');
} finally {
  await session.close();
  rmSync(distDir, { recursive: true, force: true });
}
