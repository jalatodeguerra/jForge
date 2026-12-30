import fs from 'node:fs';
import { invalid } from './contract.mjs';

function parseCli(argv) {
  const flags = Object.create(null);
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') {
      positional.push(...argv.slice(i + 1));
      break;
    }
    if (['--auto', '--offline', '--resume', '--failed', '--fail-fast', '--help'].includes(a)) {
      flags[a.slice(2)] = true;
    } else if (a.startsWith('--no-')) {
      flags[a.slice(5)] = false;
    } else if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq >= 0) {
        flags[a.slice(2, eq)] = a.slice(eq + 1);
      } else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
        flags[a.slice(2)] = argv[++i];
      } else {
        flags[a.slice(2)] = true;
      }
    } else if (a === '-h') {
      flags.help = true;
    } else {
      positional.push(a);
    }
  }
  return { command: positional[0] || '', positional: positional.slice(1), flags };
}

export function parseJsonFlag(val, label) {
  if (val === undefined) return undefined;
  try {
    return JSON.parse(String(val));
  } catch (err) {
    const position = err.message.match(/position \d+/)?.[0];
    invalid(label, 'Invalid JSON for ' + label + (position ? ' at ' + position : ''));
  }
}

export function readJsonFile(filePath) {
  if (typeof filePath !== 'string') invalid('--file', 'Expected a JSON file path');
  return parseJsonFlag(fs.readFileSync(filePath === '-' ? 0 : filePath, 'utf8'), filePath);
}

export function toNum(val, label) {
  if (val === undefined) return undefined;
  const n = Number(val);
  if (typeof val === 'boolean' || val === '' || !Number.isFinite(n)) invalid(label, 'Invalid number for ' + label);
  return n;
}

export function cleanDefined(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

export function parseArgs(argv) {
  const rawArgv = argv.filter(arg => arg !== '--json');
  let agentMode;
  let dataDir;
  let restStart = 0;
  while (restStart < rawArgv.length) {
    const a = rawArgv[restStart];
    if (a === '--mode' && restStart + 1 < rawArgv.length && ['auto', 'desktop', 'headless'].includes(rawArgv[restStart + 1])) {
      agentMode = rawArgv[restStart + 1];
      restStart += 2;
    } else if (a.startsWith('--mode=') && ['auto', 'desktop', 'headless'].includes(a.slice(7))) {
      agentMode = a.slice(7);
      restStart += 1;
    } else if (a === '--backend' && restStart + 1 < rawArgv.length) {
      agentMode = rawArgv[restStart + 1];
      restStart += 2;
    } else if (a.startsWith('--backend=')) {
      agentMode = a.slice(10);
      restStart += 1;
    } else if (a === '--data-dir' && restStart + 1 < rawArgv.length) {
      dataDir = rawArgv[restStart + 1];
      restStart += 2;
    } else if (a.startsWith('--data-dir=')) {
      dataDir = a.slice(11);
      restStart += 1;
    } else {
      break;
    }
  }

  const { command, positional, flags } = parseCli(rawArgv.slice(restStart));
  if (typeof flags.backend === 'string') agentMode = flags.backend;
  if (typeof flags['data-dir'] === 'string') dataDir = flags['data-dir'];

  if (flags.backend === true || (agentMode !== undefined && !['headless', 'desktop', 'auto'].includes(agentMode)))
    invalid('--backend', 'Use auto, desktop or headless');
  if (flags['data-dir'] === true) invalid('--data-dir', 'Expected a directory');
  return { command, positional, flags, agentMode, dataDir };
}

export function assetArgs(flags) {
  const file = flags.file ? readJsonFile(flags.file) : {};
  const params = parseJsonFlag(flags.params, '--params');
  for (const [field, value] of [['--file', file], ['params', file?.params], ['--params', params]]) {
    if (value !== undefined && (!value || Array.isArray(value) || typeof value !== 'object'))
      invalid(field, field + ' must contain a JSON object');
  }
  if (flags.save !== undefined && ![true, false, 'true', 'false'].includes(flags.save))
    invalid('--save', 'Expected true or false');
  return {
    ...file,
    ...cleanDefined({
      mode: flags.mode, style: flags.style, preset: flags.preset,
      name: flags.name, seed: toNum(flags.seed, '--seed'),
      save: flags.save === undefined ? undefined : String(flags.save) === 'true',
    }),
    ...(params === undefined ? {} : { params: { ...file.params, ...params } }),
  };
}
