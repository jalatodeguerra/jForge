#!/usr/bin/env node
import fs from 'node:fs';
import { JForgeClient } from '../src/client.mjs';

const USAGE = `Usage: jforge-cli [--mode auto|desktop|headless] [--data-dir <dir>] <command> [options]

Commands:
  status [--no-editors]
  catalog [--section overview|presets|biomes|geo|textures|params] [--mode grass|bush|tree|rock|nodes]
  state [--no-params] [--geo-graph]
  library [--project-id <id>]
  create [--mode <m>] [--style <s>] [--preset <p>] [--name <n>] [--seed <num>] [--params <json>] [--no-save]
  load (--id <id> | --name <name>)
  set [--mode <m>] [--style <s>] [--preset <p>] [--name <n>] [--seed <num>] [--params <json>] [--no-save]
  geo [--template <name>] [--file <graph.json>] [--graph <json>] [--kind asset|scene|texture] [--inputs <json>] [--node-params <json>] [--group-selection <json>] [--name <n>] [--no-save]
  texture [--template <name>] [--name <n>] [--file <spec.json>] [--apply-to bark|leaf|grass|rock|ground] [--tile-size <m>]
  biome --key <key> [--open] [--scene-graph]
  preview [--angle 3/4|front|side|top|back] [--view-mode shaded|wireframe|overdraw|uv] [--lod <n>] [--size <px>] [--bg <hex>] [--out <path>]
  export --format glb|lod_bundle|godot_zip|skinned_glb|sprites|texture_pack|godot_material --out <path> [--group] [--collision none|trunk|limbs] [--texture-id <id>] [--texture-size <px>]
           texture_pack also: [--name-pattern T_{name}_{map}] [--orm] [--height16] [--normal-format graph|opengl|directx]
  send --target godot|blender|unity|unreal [--group] [--port <p>] [--token <t>]
    Unreal: [--variants 1..6] [--collision auto|none|disabled|trunk|capsule|box|convex] [--foliage] [--nanite]
            [--wind true|false] [--shadows auto|on|off] [--screen 0.25,0.08] [--scatter]
       Unreal textures: (--texture-id <id> | --textures) [--texture-size <px>] [--tile-size <m>]
           [--graph-normal auto|opengl|directx] [--name-pattern T_{name}_{map}] [--no-height]
  kit load --file <kit.glb> [--name <n>] [--roles <json>]
  kit list
  rpc --method <name> [--params <json>] [--file <params.json>]
`;

function parseCli(argv) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') {
      positional.push(...argv.slice(i + 1));
      break;
    }
    if (a.startsWith('--no-')) {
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

function parseJsonFlag(val, label) {
  if (val === undefined) return undefined;
  try {
    return JSON.parse(String(val));
  } catch (err) {
    throw new Error(`Invalid JSON for ${label}: ${err?.message || err}`);
  }
}

function readJsonFile(filePath) {
  const text = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(text);
}

function toNum(val, label) {
  if (val === undefined) return undefined;
  const n = Number(val);
  if (!Number.isFinite(n)) throw new Error(`Invalid number for ${label}: ${val}`);
  return n;
}

function cleanDefined(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

async function main() {
  const rawArgv = process.argv.slice(2);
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
  if (flags.help || !command) {
    process.stdout.write(USAGE);
    process.exit(flags.help ? 0 : 1);
  }

  if (typeof flags.backend === 'string') agentMode = flags.backend;
  if (typeof flags['data-dir'] === 'string') dataDir = flags['data-dir'];

  const client = new JForgeClient({
    mode: agentMode,
    dataDir,
  });

  try {
    let out;
    switch (command) {
      case 'status':
        out = await client.callTool('jforge_status', cleanDefined({ checkEditors: flags.editors }));
        break;
      case 'catalog':
        out = await client.callTool(
          'jforge_catalog',
          cleanDefined({
            section: flags.section,
            mode: flags.mode,
          })
        );
        break;
      case 'state':
        out = await client.callTool(
          'jforge_get_state',
          cleanDefined({
            includeParams: flags.params,
            includeGeoGraph: flags['geo-graph'] === true ? true : undefined,
          })
        );
        break;
      case 'library':
        out = await client.callTool('jforge_list_library', cleanDefined({ projectId: flags['project-id'] }));
        break;
      case 'create':
      case 'set': {
        const tool = command === 'create' ? 'jforge_create_asset' : 'jforge_set_params';
        const extra = flags.file ? readJsonFile(flags.file) : {};
        const paramsObj = parseJsonFlag(flags.params, '--params');
        out = await client.callTool(
          tool,
          cleanDefined({
            ...extra,
            mode: flags.mode,
            style: flags.style,
            preset: flags.preset,
            name: flags.name,
            seed: toNum(flags.seed, '--seed'),
            params: paramsObj || extra.params,
            save: flags.save,
          })
        );
        break;
      }
      case 'load':
        out = await client.callTool('jforge_load_asset', cleanDefined({ id: flags.id, name: flags.name }));
        break;
      case 'geo': {
        const graphFromFile = flags.file ? readJsonFile(flags.file) : undefined;
        out = await client.callTool(
          'jforge_set_geo_graph',
          cleanDefined({
            template: flags.template,
            graph: parseJsonFlag(flags.graph, '--graph') || graphFromFile,
            kind: flags.kind,
            inputs: parseJsonFlag(flags.inputs, '--inputs'),
            nodeParams: parseJsonFlag(flags['node-params'], '--node-params'),
            groupSelection: parseJsonFlag(flags['group-selection'], '--group-selection'),
            name: flags.name,
            save: flags.save,
          })
        );
        break;
      }
      case 'texture': {
        const spec = flags.file ? readJsonFile(flags.file) : {};
        out = await client.callTool(
          'jforge_create_texture',
          cleanDefined({
            ...spec,
            template: flags.template ?? spec.template,
            name: flags.name ?? spec.name,
            applyTo: flags['apply-to'] ?? spec.applyTo,
            tileSize: toNum(flags['tile-size'], '--tile-size') ?? spec.tileSize,
          })
        );
        break;
      }
      case 'biome':
        if (!flags.key) throw new Error('biome requires --key <key>');
        out = await client.callTool(
          'jforge_create_biome',
          cleanDefined({
            key: flags.key,
            open: flags.open === true ? true : undefined,
            asSceneGraph: flags['scene-graph'] === true ? true : undefined,
          })
        );
        break;
      case 'preview': {
        const res = await client.callTool(
          'jforge_render_preview',
          cleanDefined({
            angle: flags.angle,
            viewMode: flags['view-mode'],
            lod: toNum(flags.lod, '--lod'),
            size: toNum(flags.size, '--size'),
            background: flags.bg,
            outPath: flags.out || flags['out-path'] || './jforge_preview.png',
          })
        );
        const { base64: _drop, ...meta } = res;
        out = meta;
        break;
      }
      case 'export':
        if (!flags.format) throw new Error('export requires --format');
        if (!flags.out && !flags['out-path']) throw new Error('export requires --out <path>');
        out = await client.callTool(
          'jforge_export',
          cleanDefined({
            format: flags.format,
            outPath: flags.out || flags['out-path'],
            wholeGroup: flags.group === true ? true : undefined,
            collision: flags.collision,
            textureId: flags['texture-id'],
            textureSize: toNum(flags['texture-size'], '--texture-size'),
            namePattern: flags['name-pattern'],
            height16: flags.height16 ? true : undefined,
            orm: flags.orm ? true : undefined,
            normalFormat: flags['normal-format'],
          })
        );
        break;
      case 'send':
        if (!flags.target) throw new Error('send requires --target godot|blender|unity|unreal');
        out = await client.callTool(
          'jforge_send_to_editor',
          cleanDefined({
            target: flags.target,
            wholeGroup: flags.group === true ? true : undefined,
            scatter: flags.scatter === true ? true : undefined,
            unreal: flags.target === 'unreal' ? cleanDefined({
              variants: toNum(flags.variants, '--variants'), collision: flags.collision, shadows: flags.shadows,
              screen: flags.screen ? String(flags.screen).split(',').map(Number) : undefined,
              ...Object.fromEntries(['wind','foliage','nanite'].filter(k => flags[k] !== undefined).map(k => [k, String(flags[k]) !== 'false'])),
            }) : undefined,
            port: toNum(flags.port, '--port'),
            token: flags.token,
            textureId: flags['texture-id'],
            textures: flags.textures ? true : undefined,
            textureSize: toNum(flags['texture-size'], '--texture-size'),
            tileSize: toNum(flags['tile-size'], '--tile-size'),
            graphNormal: flags['graph-normal'],
            namePattern: flags['name-pattern'],
            height: flags.height === undefined ? undefined : flags.height !== false && flags.height !== 'false',
          })
        );
        break;
      case 'kit':
        if (positional[0] === 'load') {
          if (!flags.file) throw new Error('kit load requires --file <kit.glb>');
          out = await client.callTool(
            'jforge_load_kit',
            cleanDefined({ path: flags.file, name: flags.name, roles: parseJsonFlag(flags.roles, '--roles') })
          );
        } else if (positional[0] === 'list') out = await client.callTool('jforge_list_kits');
        else throw new Error('Use: kit load --file <kit.glb> | kit list');
        break;
      case 'rpc':
        if (!flags.method) throw new Error('rpc requires --method <name>');
        out = await client.rpc(
          flags.method,
          flags.file ? readJsonFile(flags.file) : parseJsonFlag(flags.params, '--params') || {}
        );
        break;
      default:
        throw new Error(`Unknown command: ${command}\n\n${USAGE}`);
    }
    process.stdout.write(JSON.stringify(out, null, 2) + '\n');
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  process.stderr.write(`Error: ${err?.message || err}\n`);
  process.exit(1);
});
