#!/usr/bin/env node
import { JForgeClient } from '../src/client.mjs';
import { parseArgs, assetArgs, cleanDefined, parseJsonFlag, readJsonFile, toNum } from '../src/cli/args.mjs';
import { diagnostic, failure, encode, invalid } from '../src/cli/contract.mjs';
import { commands, runRecipeCommand } from '../src/cli/commands.mjs';

const USAGE = `Usage: jforge-cli [--json] [--backend auto|desktop|headless] [--data-dir <dir>] <command> [options]

Recipe commands (isolated headless builds):
  doctor
  describe geo|material|textures|tree|grass|rock|bush [--node <type> | --template <name>]
  validate <recipe.json|-> [--offline]
  generate <recipe.json|-> --out <dir> [--only <id>] [--resume]
  batch <recipe.json|-> --out <dir> [--only <id>] [--resume] [--fail-fast]
  inspect <manifest.json> [--failed] [--only <id>] [--fields id,status,metrics]
  render <manifest.json> --out <sheet.html> [--only <id>] [--before <manifest.json>] [--references <png-dir>]
  compare <before.json> <after.json> [--only <id>]
  score <manifest.json> --references <png-dir> [--before <manifest.json>] [--views 3/4,front,side] [--edge-weight <0..1>] [--maps <dir>] [--only <id>]
  refine <recipe.json|-> --references <png-dir> --out <new.json> [--only <id>] [--auto [--budget <1..256>]] [--node <id>] [--candidates <json-file>] [--components <json-file>] [--views 3/4,front,side] [--edge-weight <0..1>]
  patch <recipe.json> --only <id> --out <new.json> [--inputs <json>] [--node-params <json>] [--params <json>] [--texture <json>] [--preview <json>]

Existing commands:
  status [--no-editors]
  catalog [--section overview|presets|biomes|geo|textures|params] [--mode grass|bush|tree|rock|nodes]
  state [--no-params] [--geo-graph]
  library [--project-id <id>]
  create [--file <json>] [--mode <m>] [--style <s>] [--preset <p>] [--name <n>] [--seed <num>] [--params <json>] [--no-save]
  load (--id <id> | --name <name>)
  set [--file <json>] [--mode <m>] [--style <s>] [--preset <p>] [--name <n>] [--seed <num>] [--params <json>] [--no-save]
  geo [--template <name>] [--file <graph.json>] [--graph <json>] [--kind asset|scene|texture] [--inputs <json>] [--node-params <json>] [--group-selection <json>] [--name <n>] [--no-save]
  texture [--template <name>] [--name <n>] [--file <spec.json>] [--apply-to bark|leaf|grass|rock|ground] [--tile-size <m>]
  biome --key <key> [--open] [--scene-graph]
  preview [--angle 3/4|front|side|top|back] [--view-mode shaded|wireframe|overdraw|uv] [--lod <n>] [--size <px>] [--bg <hex>] [--out <path>]
  export --format glb|lod_bundle|godot_zip|skinned_glb|sprites|texture_pack|godot_material --out <path> [--group] [--collision none|trunk|limbs] [--texture-id <id>] [--texture-size <px>]
           texture_pack also: [--name-pattern T_{name}_{map}] [--orm] [--height16] [--graph-normal auto|opengl|directx] [--normal-format graph|opengl|directx]
  send --target godot|blender|unity|unreal [--group] [--port <p>] [--token <t>]
    Unreal: [--variants 1..6] [--collision auto|none|disabled|trunk|capsule|box|convex] [--foliage] [--nanite]
            [--wind true|false] [--shadows auto|on|off] [--screen 0.25,0.08] [--scatter]
       Unreal textures: (--texture-id <id> | --textures) [--texture-size <px>] [--tile-size <m>]
           [--graph-normal auto|opengl|directx] [--name-pattern T_{name}_{map}] [--no-height]
  kit load --file <kit.glb> [--name <n>] [--roles <json>]
  kit list
  rpc --method <name> [--params <json>] [--file <params.json>]
`;

async function legacy({ command, flags, positional, agentMode, dataDir }) {
  const client = new JForgeClient({ mode: agentMode, dataDir });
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
        out = await client.callTool(tool, assetArgs(flags));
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
            graphNormal: flags['graph-normal'],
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
    return out;
  } finally {
    await client.close();
  }
}

const argv = process.argv.slice(2);
const json = argv.includes('--json');
let recipeCommand = false;
try {
  const args = parseArgs(argv);
  recipeCommand = commands.includes(args.command);
  if (args.flags.help || !args.command) {
    if (!args.flags.help && json) invalid('command', 'Expected a command');
    process.stdout.write(json ? encode({ version: 1, ok: true, result: { usage: USAGE } }) + '\n' : USAGE);
    process.exitCode = args.flags.help ? 0 : 1;
  } else {
    const result = recipeCommand ? await runRecipeCommand(args) : await legacy(args);
    const exit = recipeCommand ? result.exitCode ?? 0 : 0;
    process.exitCode = exit;
    const output = json
      ? encode({ version: 1, ok: !exit, result }, args.flags['geo-graph'] === true)
      : JSON.stringify(result, null, 2);
    process.stdout.write(output + '\n');
  }
} catch (error) {
  process.exitCode = json || recipeCommand ? failure(error).exit : 1;
  if (json) process.stdout.write(encode({ version: 1, ok: false, error: diagnostic(error) }) + '\n');
  else process.stderr.write('Error: ' + error.message + '\n');
}
