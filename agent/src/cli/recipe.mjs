import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { readJsonFile, parseJsonFlag } from './args.mjs';
import { invalid } from './contract.mjs';
import { expandModel } from './modeling.mjs';

export const filenames = {
  glb: 'model.glb', preview: 'preview.png', lod_bundle: 'lods.zip', texture_pack: 'maps.zip',
};

export const schema = JSON.parse(fs.readFileSync(new URL('./recipe-v1.schema.json', import.meta.url), 'utf8'));
export const hash = data => createHash('sha256').update(data).digest('hex');
export const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export const canonical = value => JSON.stringify(value, (_, v) => object(v)
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);

// Only the vocabulary used by the bundled schema. Cross-field checks follow below.
function check(value, rule, field) {
  if (rule.$ref) return check(value, schema.$defs[rule.$ref.split('/').pop()], field);
  const fail = expected => invalid(field, field + ' expected ' + expected, {
    expected, actual: typeof value === 'object' ? (Array.isArray(value) ? 'array' : 'object') : value,
  });
  if (rule.const !== undefined && value !== rule.const) fail(rule.const);
  if (rule.enum && !rule.enum.includes(value)) fail(rule.enum);
  if (rule.type === 'object') {
    if (!object(value)) fail('object');
    for (const key of rule.required || []) if (!Object.hasOwn(value, key)) invalid(field + '.' + key, 'Missing ' + key);
    if (rule.oneOf) {
      const keys = rule.oneOf.map(branch => branch.required[0]);
      if (keys.filter(key => Object.hasOwn(value, key)).length !== 1) fail('exactly one of ' + keys.join(', '));
    }
    for (const [key, v] of Object.entries(value)) {
      if (rule.properties && Object.hasOwn(rule.properties, key)) check(v, rule.properties[key], field + '.' + key);
      else if (rule.additionalProperties === false) invalid(field + '.' + key, 'Unknown field ' + key, { expected: Object.keys(rule.properties) });
    }
  } else if (rule.type === 'array') {
    if (!Array.isArray(value) || value.length < rule.minItems) fail('non-empty array');
    if (rule.uniqueItems && new Set(value).size !== value.length) fail('unique entries');
    value.forEach((v, i) => check(v, rule.items, field + '[' + i + ']'));
  } else if (rule.type === 'number') {
    if (!Number.isFinite(value) || value < rule.minimum || value > rule.maximum) fail('number between ' + rule.minimum + ' and ' + rule.maximum);
  } else if (rule.type === 'integer') {
    if (!Number.isSafeInteger(value) || value < rule.minimum || value > rule.maximum) fail('integer >= ' + rule.minimum + (rule.maximum ? ' and <= ' + rule.maximum : ''));
  } else if (rule.type === 'string') {
    if (typeof value !== 'string' || value.length < rule.minLength || (rule.pattern && !new RegExp(rule.pattern).test(value))) fail(rule.pattern || 'non-empty string');
  } else if (rule.type === 'boolean' && typeof value !== 'boolean') fail('boolean');
}

function unique(values, field) {
  if (new Set(values.map(k => k.toLowerCase())).size !== values.length) invalid(field, 'Duplicate ID or slot in ' + field);
}

function checkItem(item, field) {
  const { kind, source, outputs, variants, bindings, checks = {} } = item;
  const isAsset = kind === 'asset';
  const maker = kind === 'texture';
  const isMaterial = kind === 'material' || maker;
  const reject = (key, message) => invalid(field + '.' + key, message);
  if (isAsset !== !!source.mode) reject('source', isAsset ? 'Asset requires mode' : 'Specify template or graphFile');
  const keys = isAsset ? ['inputs', 'nodeParams'] : ['params', 'kitFile', 'ps1', 'style', 'preset'];
  for (const key of keys) if (key in source) reject('source.' + key, key + ' is incompatible with ' + kind);
  if (isAsset && variants) reject('variants', 'Use seeds for assets');
  if (!isAsset && (item.seeds || bindings)) reject('source', 'Use graph inputs or nodeParams for graph variants and material links');
  if (maker && (source.inputs || variants?.some(v => v.inputs)))
    reject('source.inputs', 'Texture Maker graphs use nodeParams instead of exposed inputs');
  if (maker && source.template && (source.nodeParams || variants))
    reject('source.template', 'Use a Texture Maker graphFile to override node parameters');
  if (!maker && item.texture?.tileSize !== undefined)
    reject('texture.tileSize', 'Real-world tile size requires a Texture Maker item');
  if (item.texture && !isMaterial) reject('texture', 'Texture settings require a material or texture item');
  if (item.texture && !maker && !outputs.includes('texture_pack')) reject('texture', 'texture settings require texture_pack');
  if (item.preview && !outputs.includes('preview')) reject('preview', 'Preview settings require preview output');
  for (const view of item.preview?.views || []) {
    if ((view === 'tiled') !== maker) reject('preview.views', 'Only Texture Maker items support tiled previews. Use tiled as their only extra view.');
    if (view.startsWith('lod') && !outputs.includes('lod_bundle'))
      reject('preview.views', 'LOD views require lod_bundle so the actual level can be verified');
  }
  if (outputs.some(o => o !== 'preview' && (o === 'texture_pack') !== isMaterial)) reject('outputs', 'Incompatible format for ' + kind);
  if (Object.keys(checks).some(k => (k === 'requiredChannels') !== isMaterial)) reject('checks', 'Incompatible checks for ' + kind);
  if (isAsset && source.params?.lodCount !== undefined &&
      ![1, 2, 3].includes(source.params.lodCount)) reject('source.params.lodCount', 'Expected 1, 2 or 3');
  for (const key of ['lodCount', 'maxTrianglesLOD1', 'maxTrianglesLOD2'])
    if (checks[key] && !outputs.includes('lod_bundle')) reject('checks.' + key, 'LOD checks require lod_bundle');
  for (const key of ['mode','style','seed','name','kit','geoGraph','geoInputs']) {
    if (Object.hasOwn(source.params || {}, key)) reject('source.params.' + key, 'Reserved setting ' + key + '. Use source fields, kitFile or seeds.');
  }
  if (bindings) {
    unique(bindings.map(b => b.slot), field + '.bindings');
    const slots = { tree: ['bark','leaf'], bush: ['leaf'], grass: ['grass'], rock: ['rock'] };
    for (const b of bindings) if (!slots[source.mode].includes(b.slot)) reject('bindings', 'Incompatible slot ' + b.slot + ' for ' + source.mode);
  }
  if (variants) {
    unique(variants.map(v => v.id), field + '.variants');
    for (const v of variants) if (!Object.keys(v.inputs || {}).length && !Object.keys(v.nodeParams || {}).length)
      reject('variants', 'Each graph variant needs inputs or nodeParams');
  }
}

function loadFile(base, file, field) {
  const full = path.resolve(base, file);
  if (!fs.statSync(full, { throwIfNoEntry: false })?.isFile()) invalid(field, 'Missing file ' + file);
  const data = fs.readFileSync(full);
  const digest = hash(data);
  if (field.endsWith('kitFile')) {
    if (data.toString('ascii', 0, 4) !== 'glTF') invalid(field, 'Expected a GLB kit');
    return { data, digest };
  }
  const graph = parseJsonFlag(data.toString('utf8'), file);
  if (!Array.isArray(graph?.nodes) || !Array.isArray(graph?.edges)) invalid(field, 'Graph requires nodes and edges');
  return { graph, digest };
}

export function mergeNodes(base, patches) {
  const result = Object.assign(Object.create(null), base);
  for (const [id, params] of Object.entries(patches || {})) {
    if (!object(params)) invalid('nodeParams.' + id, 'Expected an object');
    result[id] = { ...result[id], ...params };
  }
  return result;
}

export function readRecipe(file, only) {
  return resolveRecipe(readJsonFile(file), file, only);
}

export function resolveRecipe(doc, file, only) {
  check(doc, schema, '$');
  unique(doc.items.map(i => i.id), 'items');
  const base = file === '-' ? process.cwd() : path.dirname(path.resolve(file));
  const jobs = [];
  for (const [index, item] of doc.items.entries()) {
    const field = 'items[' + index + ']';
    checkItem(item, field);
    if (only && item.id !== only && !only.startsWith(item.id + '.')) continue;
    const { seeds, variants, source, bindings = [], ...spec } = item;
    for (const [id, patch] of Object.entries(source.nodeParams || {}))
      if (!object(patch)) invalid(field + '.source.nodeParams.' + id, 'Expected a parameter object');
    const files = {};
    if (source.graphFile) files.graph = loadFile(base, source.graphFile, field + '.source.graphFile');
    if (source.kitFile) files.kit = loadFile(base, source.kitFile, field + '.source.kitFile');
    for (const b of bindings) if (b.texture.graphFile)
      files[b.slot] = loadFile(base, b.texture.graphFile, field + '.bindings.' + b.slot);
    const dependencies = Object.fromEntries(Object.entries(files).map(([k, f]) => [k, f.digest]));
    const options = item.kind === 'asset' ? (seeds || [1]).map(seed => ({ seed, id: String(seed) })) : variants || [{ id: 'default' }];
    for (const variant of options) {
      const id = item.id + '.' + variant.id;
      if (only && item.id !== only && id !== only) continue;
      const resolved = item.kind === 'asset' ? { ...source, seed: variant.seed } : {
        ...source, inputs: { ...source.inputs, ...variant.inputs }, nodeParams: mergeNodes(source.nodeParams, variant.nodeParams),
      };
      const job = { id, field, spec: { ...spec, source: resolved, bindings }, files, dependencies };
      // The synthetic default is a manifest key, not part of the asset name.
      // A variant explicitly named "default" still needs its suffix.
      if (item.kind === 'texture' || item.kind === 'material') job.textureName = variants ? id : item.id;
      if (item.kind === 'geometry' && files.graph) {
        const model = expandModel(files.graph.graph, resolved.nodeParams);
        if (model) {
          resolved.nodeParams = model.nodeParams;
          // A variant can override the macro itself. Fingerprint what the engine will receive.
          const digest = hash(canonical(model.graph));
          job.files = { ...files, graph: { graph: model.graph, digest, original: files.graph.graph } };
          job.dependencies = { ...dependencies, graph: digest };
        }
      }
      jobs.push(job);
    }
  }
  if (!jobs.length) invalid('--only', 'No matching item', { actual: only, expected: doc.items.map(i => i.id) });
  return jobs;
}
