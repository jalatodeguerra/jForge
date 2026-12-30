import { invalid } from './contract.mjs';
import { object } from './recipe.mjs';
import { modelingNodes } from './modeling.mjs';

function distance(a, b) {
  let row = [...Array(b.length + 1).keys()];
  for (const ch of a.slice(0, 100)) {
    const next = [row[0] + 1];
    for (let j = 0; j < b.length; j++)
      next.push(Math.min(next[j] + 1, row[j + 1] + 1, row[j] + Number(ch !== b[j])));
    row = next;
  }
  return row[b.length];
}

function known(field, key, choices, label = 'value') {
  if (choices.includes(key)) return;
  const ranked = choices.map(k => [k, distance(String(key), String(k))]).sort((a, b) => a[1] - b[1]);
  invalid(field, 'Unknown ' + label + ' "' + key + '"', {
    actual: key, expected: ranked.slice(0, 12).map(([v]) => v), suggestion: ranked[0]?.[0],
  });
}

function paramValue(field, value, def) {
  if (!def) return;
  const numeric = ['int', 'float'].includes(def.type) || typeof def.default === 'number';
  if ((def.type === 'vector' && (!Array.isArray(value) || value.length !== 3 || !value.every(Number.isFinite))) ||
      (def.type === 'bool' && typeof value !== 'boolean') ||
      (numeric && !Number.isFinite(value)) || (def.type === 'int' && !Number.isInteger(value)) ||
      (typeof value === 'number' && (value < def.min || value > def.max)) ||
      (typeof def.default === 'boolean' && typeof value !== 'boolean')) {
    invalid(field, 'Invalid parameter value', { actual: value, expected: { type: def.type, min: def.min, max: def.max } });
  }
}

function validateInputs(source, inputs, nodes, field) {
  for (const [key, val] of Object.entries(source.inputs)) {
    known(field + '.inputs.' + key, key, inputs.map(i => i.id), 'exposed input');
    paramValue(field + '.inputs.' + key, val, inputs.find(i => i.id === key));
  }
  for (const [id, patch] of Object.entries(source.nodeParams)) {
    known(field + '.nodeParams.' + id, id, nodes.map(n => n.id), 'node ID');
    if (!object(patch)) invalid(field + '.nodeParams.' + id, 'Expected a parameter object');
  }
}

function validateOverrides(source, nodes, catalog, field) {
  for (const [id, patch] of Object.entries(source.nodeParams)) {
    const node = nodes.find(n => n.id === id);
    const data = node.data || node;
    const def = catalog.get(data.nodeType);
    if (!def) continue; // Group ports are defined by the instance.
    const controls = new Map((def.inputs || []).map(p => [p.id, p]));
    for (const p of def.params || []) controls.set(p.key, p);
    for (const [key, value] of Object.entries(patch)) {
      const at = field + '.nodeParams.' + id + '.' + key;
      if (!Object.hasOwn(data.params || {}, key)) known(at, key, [...controls.keys()], 'node parameter');
      paramValue(at, value, controls.get(key));
    }
  }
}

// Static port lists come from the runtime. Groups have instance-specific ports.
function graphCheck(graph, field, catalog, outer) {
  if (!Array.isArray(graph?.nodes) || !Array.isArray(graph?.edges) ||
      (graph.exposedInputs !== undefined && !Array.isArray(graph.exposedInputs)))
    invalid(field, 'Expected graph nodes, edges and optional exposedInputs arrays');
  for (const input of graph.exposedInputs || []) {
    if (!input || typeof input.id !== 'string') invalid(field + '.exposedInputs', 'Expected input IDs');
  }
  const nodes = new Map();
  for (const [i, node] of graph.nodes.entries()) {
    const at = field + '.nodes[' + i + ']';
    const type = node?.data?.nodeType;
    if (!node?.id || typeof node.id !== 'string' || nodes.has(node.id) || !type || !object(node.data.params))
      invalid(at, 'Expected a unique node ID, data.nodeType and data.params');
    const dynamic = type === 'geo_group' || (outer && ['subgraph_in', 'subgraph_out'].includes(type));
    if (catalog && !dynamic && !catalog.has(type)) known(at + '.data.nodeType', type, [...catalog.keys()], 'node type');
    const def = catalog?.get(type);
    const group = node.data.group;
    let inputs = def?.inputs;
    let outputs = def?.outputs;
    if (type === 'group_input') outputs = graph.exposedInputs || [];
    if (type === 'geo_group') {
      if (!Array.isArray(group?.inputs) || !Array.isArray(group.outputs)) invalid(at, 'Embed the group and its ports in data.group');
      if (![...group.inputs, ...group.outputs].every(p => p && typeof p.id === 'string'))
        invalid(at, 'Group ports require IDs');
      inputs = group.inputs;
      outputs = group.outputs;
      graphCheck(group, at + '.data.group', catalog, group);
    }
    if (type === 'subgraph_in') outputs = (outer || group)?.inputs;
    if (type === 'subgraph_out') inputs = (outer || group)?.outputs;
    nodes.set(node.id, { inputs, outputs });
  }
  for (const [i, edge] of graph.edges.entries()) {
    for (const side of ['source', 'target']) {
      const fieldPath = field + '.edges[' + i + '].' + side;
      const id = edge?.[side];
      if (!nodes.has(id)) invalid(fieldPath, 'Missing ' + side + ' node', { actual: id, expected: [...nodes.keys()] });
      const handle = edge[side + 'Handle'];
      const ports = nodes.get(id)[side === 'source' ? 'outputs' : 'inputs'];
      if (ports && handle != null) known(fieldPath + 'Handle', handle, ports.map(p => p.id), 'port on ' + id);
    }
  }
}

export function offlineCheck(jobs) {
  for (const { spec, files, field } of jobs) {
    for (const [key, file] of Object.entries(files)) if (file.graph) graphCheck(file.graph, field + '.' + key);
    const g = files.graph?.graph;
    if (g) {
      const output = g.nodes.find(n => n.data.nodeType === 'output');
      if (spec.kind === 'texture') {
        if (!output || (g.kind && g.kind !== 'texture') || !g.edges.some(e => e.target === output.id))
          invalid(field + '.source.graphFile', 'Expected a Texture Maker graph with a connected PBR Output');
      } else if (spec.kind === 'material' && output) {
        invalid(field + '.kind', 'Use kind "texture" for a Texture Maker graph');
      } else if ((g.kind || 'asset') !== (spec.kind === 'material' ? 'texture' : 'asset'))
        invalid(field + '.source.graphFile', 'Graph kind does not match ' + spec.kind);
      validateInputs(spec.source, g.exposedInputs || [], g.nodes, field + '.source');
    }
  }
}

export class Catalog {
  constructor(client) {
    this.client = client;
    this.cache = new Map();
  }

  async get(section, mode) {
    const key = section + ':' + (mode || '');
    if (!this.cache.has(key)) this.cache.set(key, await this.client.callTool('jforge_catalog', { section, mode }));
    return this.cache.get(key);
  }

  async template(name) {
    const key = 'template:' + name;
    if (!this.cache.has(key)) {
      known('template', name, (await this.get('geo')).templates, 'template');
      await this.client.callTool('jforge_create_asset', { mode: 'nodes', save: false });
      const { geoEval } = await this.client.callTool('jforge_set_geo_graph', { template: name, save: false });
      this.cache.set(key, geoEval);
    }
    return this.cache.get(key);
  }

  async describe(section, flags) {
    if (['tree', 'rock', 'grass', 'bush'].includes(section)) {
      if (flags.template || flags.node) invalid('section', 'Use geo, textures or material to filter by node or template');
      return { mode: section, presets: (await this.get('presets'))[section], ...(await this.get('params', section)) };
    }
    known('section', section, ['geo', 'textures', 'material', 'tree', 'rock', 'grass', 'bush']);
    const data = await this.get(section === 'textures' ? 'textures' : 'geo');
    if (flags.node) {
      if (section === 'geo' && Object.hasOwn(modelingNodes, flags.node)) {
        const type = flags.node;
        return { type, cliOnly: true, example: modelingNodes[type], inputs: type === 'cli_shade' ? ['geometry'] : [],
          outputs: ['geometry'], ...(type === 'cli_profile' ? { section: 'Replace sides with [x,z] points ordered from +Z towards +X' } : {}) };
      }
      known('--node', flags.node, data.nodes.map(n => n.type), 'node');
      return data.nodes.find(n => n.type === flags.node);
    }
    if (flags.template) {
      if (section === 'textures') invalid('--template', 'Use describe textures for Texture Maker templates');
      const info = await this.template(flags.template);
      if (section === 'material' && info.kind !== 'texture') invalid('--template', 'Expected a material graph');
      const { kind, inputs, pbrChannels, nodes, pinnedParams } = info;
      return { template: flags.template, kind, inputs, pbrChannels, pinnedParams,
        nodes: nodes.map(({ id, nodeType, label }) => ({ id, nodeType, label })) };
    }
    if (section === 'material') return {
      templates: data.templates.filter(name => name.endsWith(' Material')),
      nodes: data.nodes.filter(n => n.type.startsWith('tex_') || n.type.includes('material')).map(n => n.type),
    };
    return { templates: data.templates, nodes: data.nodes.map(n => n.type),
      ...(section === 'geo' ? { recipeNodes: Object.keys(modelingNodes) } : {}) };
  }

  async validate(jobs) {
    for (const { spec, field, files } of jobs) {
      const s = spec.source;
      const at = field + '.source';
      if (spec.kind === 'asset') {
        const presets = await this.get('presets');
        if (s.preset) known(at + '.preset', s.preset, presets[s.mode], 'preset');
        const { params } = await this.get('params', s.mode);
        for (const [key, value] of Object.entries(s.params || {})) {
          known(at + '.params.' + key, key, Object.keys(presets.defaults), 'parameter');
          const control = params.find(p => p.key === key);
          paramValue(at + '.params.' + key, value, control || { default: presets.defaults[key] });
        }
        for (const b of spec.bindings) {
          const textures = await this.get('textures');
          if (b.texture.template) known(field + '.bindings', b.texture.template, textures.templates, 'texture');
          else graphCheck(files[b.slot].graph, field + '.bindings.' + b.slot, byType(textures));
        }
      } else if (spec.kind === 'texture') {
        const textures = await this.get('textures');
        if (s.template) known(at + '.template', s.template, textures.templates, 'Texture Maker template');
        else {
          const catalog = byType(textures);
          graphCheck(files.graph.graph, at + '.graphFile', catalog);
          validateOverrides(s, files.graph.graph.nodes, catalog, at);
        }
      } else if (s.template) {
        const info = await this.template(s.template);
        if (info.kind !== (spec.kind === 'material' ? 'texture' : 'asset')) invalid(at + '.template', 'Template kind does not match ' + spec.kind);
        validateInputs(s, info.inputs, info.nodes, at);
        if (Object.keys(s.nodeParams).length) validateOverrides(s, info.nodes, byType(await this.get('geo')), at);
      } else {
        const catalog = byType(await this.get('geo'));
        graphCheck(files.graph.graph, at + '.graphFile', catalog);
        validateOverrides(s, files.graph.graph.nodes, catalog, at);
      }
    }
  }
}

function byType(catalog) {
  return new Map(catalog.nodes.map(n => [n.type, n]));
}
