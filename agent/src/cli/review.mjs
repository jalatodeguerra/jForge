import fs from 'node:fs';
import path from 'node:path';
import { unzipSync } from 'three/addons/libs/fflate.module.js';
import { readManifest } from './batch.mjs';
import { checkPng, verify } from './artifacts.mjs';
import { invalid } from './contract.mjs';
import { canonical, hash, object } from './recipe.mjs';

export function selected(file, only) {
  const rows = new Map();
  for (const e of readManifest(file)) {
    if (only && only !== e.item && only !== e.id) continue;
    if (rows.has(e.id)) invalid('manifest', 'Duplicate variant ID ' + e.id);
    rows.set(e.id, e);
  }
  return rows;
}

// Lists (including vectors) are single values, as in the recipe override rules.
function changes(a, b, field = '') {
  if (canonical(a) === canonical(b)) return [];
  if (object(a) && object(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...keys].sort().flatMap(k => changes(Object.hasOwn(a, k) ? a[k] : undefined,
      Object.hasOwn(b, k) ? b[k] : undefined, field ? field + '.' + k : k));
  }
  return [{ field, before: a, after: b }];
}

function describe(entry) {
  if (!entry) return null;
  return { status: entry.status, metrics: entry.metrics, paths: entry.files?.map(f => f.path) || [] };
}

export function compare(from, to, only) {
  const before = selected(from, only);
  const after = selected(to, only);
  const ids = new Set([...before.keys(), ...after.keys()]);
  if (!ids.size) invalid('--only', 'No matching variants');
  const entries = [];
  for (const id of ids) {
    const a = before.get(id), b = after.get(id);
    const row = { id, before: describe(a), after: describe(b) };
    if (a && b) {
      const first = a.metrics || {}, last = b.metrics || {};
      row.changes = changes(a.recipe, b.recipe);
      row.dependencies = changes(a.dependencies, b.dependencies);
      row.delta = {};
      for (const key of ['triangles', 'vertices', 'materials']) {
        if (Number.isFinite(first[key]) && Number.isFinite(last[key])) row.delta[key] = last[key] - first[key];
      }
      for (const key of ['min', 'max', 'size']) {
        if (first.bounds?.[key] && last.bounds?.[key]) {
          row.delta.bounds ??= {};
          row.delta.bounds[key] = last.bounds[key].map((v, i) => +(v - first.bounds[key][i]).toFixed(6));
        }
      }
      row.delta.lods = changes(first.lods, last.lods, 'lods');
      row.delta.channels = changes(first.channels, last.channels, 'channels');
    }
    entries.push(row);
  }
  return { entries };
}

function escape(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

// Only read regular files under the manifest's own artifact directories.
export function artifact(root, record) {
  const parts = record.path.split('/');
  if (parts.length !== 2 || parts.some(p => !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(p)))
    invalid('manifest', 'Invalid artifact path');
  const target = path.join(root, ...parts);
  verify(fs.lstatSync(path.dirname(target), { throwIfNoEntry: false })?.isDirectory() &&
    fs.lstatSync(target, { throwIfNoEntry: false })?.isFile(), 'Missing or unsafe artifact ' + record.path);
  const data = fs.readFileSync(target);
  verify(hash(data) === record.sha256, 'Artifact changed since build: ' + record.path);
  return data;
}

function figure(label, bytes) {
  verify(bytes.length >= 24 && bytes.readUInt32BE(16) <= 4096, 'Expected a PNG up to 4096 pixels');
  checkPng(bytes, bytes.readUInt32BE(16));
  return '<figure><figcaption>' + escape(label) + '</figcaption><img alt="' +
    escape(label).replaceAll('"', '&quot;') + '" src="data:image/png;base64,' + bytes.toString('base64') + '"></figure>';
}

function frames(file, entry, previous = false) {
  const images = [];
  for (const f of entry?.files || []) {
    const name = path.posix.basename(f.path);
    if (name === 'preview.png') images.unshift(figure(previous ? 'Previous' : entry.recipe?.kind === 'texture' ? 'Albedo' : '3/4', artifact(path.dirname(file), f)));
    else if (!previous && /^preview-[a-z0-9]+\.png$/.test(name)) {
      images.push(figure(name.slice(8, -4), artifact(path.dirname(file), f)));
    } else if (!previous && name === 'maps.zip' && entry.metrics?.maps) {
      const maps = Object.entries(entry.metrics.maps);
      const wanted = new Set(maps.map(([, m]) => m.name));
      const zip = unzipSync(artifact(path.dirname(file), f), {
        filter: info => wanted.has(info.name) && info.originalSize <= 128 * 1024 * 1024,
      });
      for (const [channel, meta] of maps) {
        verify(Object.hasOwn(zip, meta.name), 'Missing texture map ' + channel);
        images.push(figure(channel, Buffer.from(zip[meta.name])));
      }
    }
  }
  return images;
}

export function render(file, flags) {
  const rows = selected(file, flags.only);
  if (!rows.size) invalid('--only', 'No matching variants');
  const prior = flags.before ? selected(flags.before, flags.only) : new Map();
  const out = path.resolve(flags.out);
  if (path.extname(out).toLowerCase() !== '.html') invalid('--out', 'Choose a new .html file');
  const sections = [];
  let images = 0;
  for (const [id, entry] of rows) {
    const tiles = [];
    if (flags.references) {
      if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(entry.item)) invalid('manifest', 'Invalid reference ID');
      const reference = path.join(flags.references, entry.item + '.png');
      if (!fs.lstatSync(reference, { throwIfNoEntry: false })?.isFile()) invalid('--references', 'Missing ' + reference);
      tiles.push(figure('Reference', fs.readFileSync(reference)));
    }
    tiles.push(...frames(flags.before, prior.get(id), true), ...frames(file, entry));
    images += tiles.length;
    const m = entry.metrics || {};
    const detail = m.triangles ? m.triangles + ' triangles' : m.channels?.join(' / ') || '';
    sections.push('<section><h2>' + escape(id) + '</h2><p>' + escape(entry.status) + ' · ' + escape(detail) +
      '</p><div>' + (tiles.join('') || 'No stored preview') + '</div></section>');
  }
  const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>jForge review</title><style>
body{background:#121519;color:#f5f6f7;font:16px system-ui;margin:3vw}section{border-top:1px solid #49515b;margin:2em 0;break-inside:avoid}
h2{margin-bottom:0;overflow-wrap:anywhere}p{color:#b4bdc8;margin:5px 0 16px}
div{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:12px}
figure{margin:0;max-width:640px}img{width:100%;display:block}figcaption{color:#b6e895;margin-bottom:8px}
</style><h1>jForge review</h1>` + sections.join('\n');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html, { flag: 'wx' });
  return { out, variants: rows.size, images };
}
