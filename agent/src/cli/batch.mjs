import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { readJsonFile } from './args.mjs';
import { canonical, hash, filenames } from './recipe.mjs';
import { CliError, diagnostic, failure, invalid } from './contract.mjs';

export function buildId(dist) {
  const sums = fs.readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter(d => d.isFile()).map(d => path.join(d.parentPath, d.name)).sort()
    .map(file => [path.relative(dist, file).split(path.sep).join('/'), hash(fs.readFileSync(file))]);
  return hash(canonical(sums));
}

function lock(dir) {
  const marker = path.join(dir, '.jforge.lock');
  const owner = path.join(marker, process.pid + '-' + randomUUID());
  try {
    try {
      fs.mkdirSync(marker);
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      // Only remove the exact stale owner's marker. A racing replacement has
      // a different UUID and cannot be removed by this process.
      const stat = fs.lstatSync(marker);
      const names = stat.isDirectory() ? fs.readdirSync(marker) : [];
      const match = names.length === 1 && /^(\d+)-[0-9a-f-]{36}$/.exec(names[0]);
      if (!match) throw error;
      try {
        process.kill(Number(match[1]), 0);
        throw error;
      } catch (probe) {
        if (probe.code !== 'ESRCH') throw error;
      }
      fs.unlinkSync(path.join(marker, names[0]));
      fs.rmdirSync(marker);
      fs.mkdirSync(marker);
    }
    fs.writeFileSync(owner, '', { flag: 'wx' });
  } catch (error) {
    if (!['EEXIST', 'ENOENT', 'ENOTEMPTY'].includes(error.code)) throw error;
    throw new CliError(5, 'OUTPUT_LOCKED', 'Output directory is locked', {
      suggestion: 'Wait for the other build or choose a separate --out directory.',
    });
  }
  const release = () => {
    fs.unlinkSync(owner);
    fs.rmdirSync(marker);
  };
  process.once('exit', release);
  return () => {
    process.off('exit', release);
    release();
  };
}

function checkpoint(file, entries) {
  const tmp = file + '.' + randomUUID();
  try {
    fs.writeFileSync(tmp, JSON.stringify({ schemaVersion: 1, entries }, null, 2) + '\n', { flag: 'wx' });
    fs.renameSync(tmp, file);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

export function readManifest(file) {
  const doc = readJsonFile(file);
  if (doc?.schemaVersion !== 1 || !Array.isArray(doc.entries) ||
      doc.entries.some(e => !e?.id || !e.item || !['passed','failed','pending'].includes(e.status)))
    invalid('manifest', 'Expected a v1 jForge manifest');
  return doc.entries;
}

function reusable(dir, old, next) {
  if (old?.status !== 'passed' || old.fingerprint !== next.fingerprint || !Array.isArray(old.files)) return false;
  const names = new Set(old.files.map(f => path.posix.basename(f.path)));
  const expected = next.recipe.outputs.map(format => filenames[format]);
  for (const view of next.recipe.preview?.views || []) expected.push('preview-' + view + '.png');
  expected.push(next.recipe.kind === 'asset' ? 'params.json' : next.recipe.kind === 'texture' ? 'texture.json' : 'graph.json');
  if (next.dependencies.kit) expected.push('kit.glb');
  for (const binding of next.recipe.bindings) if (binding.texture.graphFile) expected.push(binding.slot + '.json');
  if (expected.some(name => !names.has(name))) return false;
  return old.files.every(f => {
    const parts = f.path.split('/');
    if (parts.length !== 2 || parts.some(p => !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(p))) return false;
    const full = path.join(dir, f.path);
    if (!fs.lstatSync(path.dirname(full), { throwIfNoEntry: false })?.isDirectory() ||
        !fs.lstatSync(full, { throwIfNoEntry: false })?.isFile()) return false;
    return hash(fs.readFileSync(full)) === f.sha256;
  });
}

function summary({ id, item, status, metrics, files, warnings, error }) {
  return { id, item, status, metrics, paths: files?.map(f => f.path), warnings: warnings?.length ? warnings : undefined, error };
}

export function inspect(file, flags) {
  const fields = flags.fields?.split(',');
  for (const key of fields || []) if (!['id','item','status','metrics','paths','warnings','error'].includes(key))
    invalid('--fields', 'Unknown summary field ' + key);
  let rows = readManifest(file).map(summary);
  if (flags.only) rows = rows.filter(r => r.item === flags.only || r.id === flags.only);
  if (flags.failed) rows = rows.filter(r => r.status === 'failed');
  if (fields) rows = rows.map(r => Object.fromEntries(fields.map(k => [k, r[k]])));
  return { entries: rows };
}

async function publish(client, job, entry, root, stopped) {
  const staging = fs.mkdtempSync(path.join(root, '.staging-'));
  try {
    try {
      const { buildItem } = await import('./build.mjs');
      await buildItem(client, job, staging, entry);
      entry.status = 'passed';
    } catch (error) {
      entry.status = 'failed';
      entry.error = diagnostic(error);
      entry.exitCode = failure(error).exit;
      // Only diagnostic files from a rejected item may escape staging.
      for (const name of fs.readdirSync(staging))
        if (name !== 'preview.png' && !name.endsWith('.json')) fs.unlinkSync(path.join(staging, name));
    }
    if (stopped()) return false;
    const folder = 'asset-' + entry.id + '-' + randomUUID();
    entry.files = fs.readdirSync(staging).sort().map(name => ({
      path: folder + '/' + name, sha256: hash(fs.readFileSync(path.join(staging, name))),
    }));
    if (entry.files.length) fs.renameSync(staging, path.join(root, folder));
    return true;
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
}

export async function runBatch(client, dist, jobs, flags, preflight) {
  const root = path.resolve(flags.out);
  const manifest = path.join(root, 'manifest.json');
  const engine = buildId(dist);
  fs.mkdirSync(root, { recursive: true });
  const release = lock(root);
  let interrupted = false;
  const interrupt = () => { interrupted = true; };
  process.on('SIGINT', interrupt);
  process.on('SIGTERM', interrupt);
  try {
    const previous = fs.existsSync(manifest) ? readManifest(manifest) : [];
    const old = new Map(previous.map(e => [e.id, e]));
    let skipped = 0;
    const requested = jobs.map(({ id, spec, dependencies, textureName }) => {
      const fingerprint = hash(canonical({ version: 1, id, spec, dependencies, engine, textureName }));
      const entry = { id, item: spec.id, recipe: spec, dependencies, engine, fingerprint, status: 'pending', metrics: {}, warnings: [] };
      if (flags.resume && reusable(root, old.get(id), entry)) {
        skipped++;
        return old.get(id);
      }
      return entry;
    });
    const pending = jobs.filter((_, i) => requested[i].status === 'pending');
    // Only the missing or stale jobs require a browser. Do not write a manifest
    // until the complete preflight succeeds.
    if (pending.length && preflight) await preflight(pending);
    // A variant selector must leave the other seeds of the same item untouched.
    const selectingVariant = flags.only?.includes('.');
    const replaced = new Set(requested.map(e => selectingVariant ? e.id : e.item));
    const entries = [...requested, ...previous.filter(e => !replaced.has(selectingVariant ? e.id : e.item))];
    if (pending.length || entries.length !== previous.length) checkpoint(manifest, entries);
    let built = 0;
    let exitCode = 0;
    for (const [index, entry] of requested.entries()) {
      if (interrupted) break;
      if (entry.status !== 'pending') continue;
      const result = { ...entry, metrics: {}, warnings: [] };
      if (!await publish(client, jobs[index], result, root, () => interrupted)) break;
      Object.assign(entry, result);
      checkpoint(manifest, entries);
      built++;
      process.stderr.write(entry.status + ' ' + entry.id + '\n');
      exitCode = Math.max(exitCode, entry.exitCode || 0);
      if (exitCode && flags['fail-fast']) break;
    }
    return { manifest, built, skipped, interrupted, exitCode: interrupted ? 5 : exitCode, entries: requested.map(summary) };
  } finally {
    process.off('SIGINT', interrupt);
    process.off('SIGTERM', interrupt);
    release();
  }
}
