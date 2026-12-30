import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JForgeClient } from '../client.mjs';
import { findChromeExecutable } from '../headless.mjs';
import { Catalog, offlineCheck } from './catalog.mjs';
import { CliError, invalid } from './contract.mjs';
import { readRecipe } from './recipe.mjs';

const options = {
  doctor: [],
  describe: ['node', 'template'],
  validate: ['offline'],
  generate: ['out', 'only', 'resume'],
  batch: ['out', 'only', 'resume', 'fail-fast'],
  inspect: ['failed', 'only', 'fields'],
};
export const commands = Object.keys(options);

function checkOptions({ command, positional, flags, agentMode, dataDir }) {
  if (positional.length !== (command === 'doctor' ? 0 : 1)) invalid('args', 'See jforge-cli --help for ' + command + ' usage');
  if (dataDir || (agentMode && agentMode !== 'headless'))
    invalid('--backend', 'Recipe commands use an isolated headless library. Omit --data-dir and --backend.');
  for (const [key, value] of Object.entries(flags)) {
    if (key === 'backend' && value === 'headless') continue;
    if (!options[command].includes(key)) invalid('--' + key, 'Unknown option for ' + command, { expected: options[command] });
    if (['offline', 'failed', 'fail-fast', 'resume'].includes(key) ? value !== true : typeof value !== 'string' || !value)
      invalid('--' + key, 'Invalid or missing option value');
  }
  if (options[command].includes('out') && !flags.out) invalid('--out', 'Provide an output directory');
  if (flags.node && flags.template) invalid('--node', 'Choose either --template or --node');
}

async function start(client, dist) {
  const checks = { node: process.version, dist, chromium: null, startup: false };
  try {
    if (Number(process.versions.node.split('.')[0]) < 22) throw new Error('Node 22 or later required');
    if (!fs.existsSync(path.join(dist, 'index.html'))) throw new Error('Missing dist/index.html. Run npm run build or set JFORGE_DIST.');
    checks.chromium = findChromeExecutable();
    if (!checks.chromium) throw new Error('Set JFORGE_CHROME to a Chromium executable');
    await client.rpc('status', { checkEditors: false });
    checks.startup = true;
    return checks;
  } catch (error) {
    throw new CliError(3, 'RUNTIME_UNAVAILABLE', error.message.slice(0, 1000), { checks, suggestion: 'Check Node 22+, JFORGE_DIST and JFORGE_CHROME' });
  }
}

export async function runRecipeCommand(args) {
  checkOptions(args);
  const { command, flags, positional: [file] } = args;
  if (command === 'inspect') return (await import('./batch.mjs')).inspect(file, flags);
  let jobs;
  if (command !== 'doctor' && command !== 'describe') {
    jobs = readRecipe(file, flags.only);
    offlineCheck(jobs);
    if (command === 'generate' && new Set(jobs.map(j => j.spec.id)).size !== 1)
      invalid('--only', 'Select one item with --only or use batch');
    if (flags.offline) return { valid: true, variants: jobs.length, deferred: ['catalog', 'evaluation', 'artifacts'] };
  }
  const client = new JForgeClient({ mode: 'headless' });
  // JForgeClient otherwise falls back to the user's persistent JFORGE_DATA_DIR.
  client.dataDir = '';
  try {
    const dist = path.resolve(client.distDir || fileURLToPath(new URL('../../../dist/', import.meta.url)));
    if (command === 'batch' || command === 'generate') {
      if (!fs.existsSync(path.join(dist, 'index.html'))) throw new CliError(3, 'RUNTIME_UNAVAILABLE', 'Run npm run build or set JFORGE_DIST');
      const { runBatch } = await import('./batch.mjs');
      return await runBatch(client, dist, jobs, flags, async pending => {
        await start(client, dist);
        await new Catalog(client).validate(pending);
      });
    }
    const runtime = await start(client, dist);
    if (command === 'doctor') return runtime;
    const catalog = new Catalog(client);
    if (command === 'describe') return await catalog.describe(file, flags);
    await catalog.validate(jobs);
    return { valid: true, variants: jobs.length, deferred: ['evaluation', 'artifacts'] };
  } finally {
    await client.close();
  }
}
