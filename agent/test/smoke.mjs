import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import zlib from 'node:zlib';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { JForgeClient } from '../src/client.mjs';
import { makeKitGlb, makeRiverKitGlb } from './kitFixture.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');
const mcpBin = path.join(repoRoot, 'agent', 'bin', 'jforge-mcp.mjs');
const cliBin = path.join(repoRoot, 'agent', 'bin', 'jforge-cli.mjs');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jforge-smoke-'));

function assertMagic(buf, expected, label) {
  for (let i = 0; i < expected.length; i++) {
    assert.equal(buf[i], expected[i], `${label}: byte ${i} expected 0x${expected[i].toString(16)}, got 0x${buf[i]?.toString(16)}`);
  }
}

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47];
const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04];
const GLB_MAGIC = [0x67, 0x6c, 0x54, 0x46];

async function testDesktopDiscoveryAndFallback() {
  process.stdout.write('[1/7] Testing desktop discovery, token auth, and fallback...\n');
  const token = 'smoke-desktop-token';
  let seenAuth = null;
  const server = http.createServer((req, res) => {
    const auth = req.headers['x-jforge-token'];
    if (req.method === 'GET' && req.url === '/ping') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, name: 'jforge-desktop', version: 1, auth: auth === token, ready: true }));
      return;
    }
    if (req.method === 'POST' && req.url === '/rpc') {
      seenAuth = auth;
      if (auth !== token) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'unauthorized' }));
        return;
      }
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        const body = JSON.parse(raw);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, result: { via: 'mock-desktop', method: body.method, params: body.params } }));
      });
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const discoveryFile = path.join(tmpDir, 'agent-api.json');
  fs.writeFileSync(discoveryFile, JSON.stringify({ port, token, pid: process.pid, version: 1 }));

  const viaFile = new JForgeClient({ mode: 'auto', discoveryFile });
  try {
    const st = await viaFile.callTool('jforge_status', { checkEditors: false });
    assert.equal(st.backend, 'desktop');
    assert.equal(st.via, 'mock-desktop');
    assert.equal(st.desktop.reachable, true);
    assert.equal(st.desktop.port, port);
    assert.equal(seenAuth, token);
  } finally {
    await viaFile.close();
  }

  const viaEnv = new JForgeClient({ mode: 'desktop', desktopUrl: `http://127.0.0.1:${port}`, desktopToken: token });
  try {
    const out = await viaEnv.rpc('status', { checkEditors: false });
    assert.equal(out.backend, 'desktop');
    assert.equal(out.result.via, 'mock-desktop');
  } finally {
    await viaEnv.close();
  }

  await new Promise((resolve) => server.close(resolve));

  const fallback = new JForgeClient({ mode: 'auto', discoveryFile });
  try {
    const st = await fallback.callTool('jforge_status', { checkEditors: false });
    assert.equal(st.backend, 'headless');
    assert.equal(st.desktop.reachable, false);
  } finally {
    await fallback.close();
  }
}

async function testHeadlessBackend() {
  process.stdout.write('[2/7] Testing real headless Chromium backend...\n');
  const client = new JForgeClient({ mode: 'headless' });
  try {
    const overview = await client.callTool('jforge_catalog', { section: 'overview' });
    assert.ok(overview.modes.includes('tree'));
    assert.ok(overview.presets.tree.includes('Oak'));
    assert.ok(overview.geoTemplates.includes('Mossy Rock'));

    const geoCat = await client.callTool('jforge_catalog', { section: 'geo' });
    assert.ok(Array.isArray(geoCat.nodes) && geoCat.nodes.length > 0);

    const paramCat = await client.callTool('jforge_catalog', { section: 'params', mode: 'tree' });
    assert.ok(Array.isArray(paramCat.params) && paramCat.params.length > 0);

    const created = await client.callTool('jforge_create_asset', {
      mode: 'tree',
      preset: 'Oak',
      seed: 7,
      params: { lodCount: 1 },
    });
    assert.equal(created.mode, 'tree');
    assert.ok(created.stats.tris > 0, `Expected Oak tris > 0, got ${created.stats.tris}`);

    const previewPath = path.join(tmpDir, 'oak_preview.png');
    const preview = await client.callTool('jforge_render_preview', {
      angle: '3/4',
      size: 256,
      outPath: previewPath,
    });
    assert.equal(preview.mimeType, 'image/png');
    assert.equal(preview.width, 256);
    assertMagic(Buffer.from(preview.base64, 'base64'), PNG_MAGIC, 'preview base64');
    assertMagic(fs.readFileSync(previewPath), PNG_MAGIC, 'preview file');

    const glbPath = path.join(tmpDir, 'oak.glb');
    const glbRes = await client.callTool('jforge_export', { format: 'glb', outPath: glbPath });
    assert.equal(glbRes.mimeType, 'model/gltf-binary');
    assert.equal('base64' in glbRes, false);
    assertMagic(fs.readFileSync(glbPath), GLB_MAGIC, 'oak.glb');

    const godotPath = path.join(tmpDir, 'oak_godot.zip');
    const godotRes = await client.callTool('jforge_export', { format: 'godot_zip', outPath: godotPath });
    assert.equal(godotRes.mimeType, 'application/zip');
    assertMagic(fs.readFileSync(godotPath), ZIP_MAGIC, 'oak_godot.zip');

    const geoRes = await client.callTool('jforge_set_geo_graph', { template: 'Mossy Rock' });
    assert.equal(geoRes.geoEval.ok, true, `geoEval errors: ${JSON.stringify(geoRes.geoEval.errors)}`);
    assert.ok(geoRes.stats.tris > 0, `Expected Mossy Rock tris > 0, got ${geoRes.stats.tris}`);

    const tex = await client.callTool('jforge_create_texture', { template: 'Oak Bark', applyTo: 'bark' });
    assert.ok(tex.id);

    const texZipPath = path.join(tmpDir, 'oak_bark_textures.zip');
    const texRes = await client.callTool('jforge_export', {
      format: 'texture_pack',
      textureId: tex.id,
      textureSize: 128,
      outPath: texZipPath,
    });
    assert.equal(texRes.mimeType, 'application/zip');
    assertMagic(fs.readFileSync(texZipPath), ZIP_MAGIC, 'texture_pack.zip');

    // Slice 8: node-first biome scene graph
    const biomeScene = await client.callTool('jforge_create_biome', { key: 'forest', asSceneGraph: true });
    assert.equal(biomeScene.kind, 'scene');
    assert.equal(biomeScene.geoEval.ok, true, `biomeScene errors: ${JSON.stringify(biomeScene.geoEval.errors)}`);
    assert.ok(biomeScene.stats.tris > 0, `Expected biome scene tris > 0, got ${biomeScene.stats.tris}`);

    // Slice 8: unified Studio PBR texture graph, node param patch, and direct PBR zip export
    const pbrGraph = await client.callTool('jforge_set_geo_graph', {
      template: 'Oak Bark Material',
      nodeParams: { material_preview: { shape: 'plane' } },
    });
    assert.equal(pbrGraph.geoEval.ok, true, `pbrGraph errors: ${JSON.stringify(pbrGraph.geoEval.errors)}`);
    assert.equal(pbrGraph.geoEval.kind, 'texture');
    assert.ok(pbrGraph.geoEval.pbrChannels.includes('albedo'), 'Expected albedo channel in pbrChannels');

    const studioTexZipPath = path.join(tmpDir, 'studio_pbr.zip');
    const studioTexRes = await client.callTool('jforge_export', {
      format: 'texture_pack',
      textureSize: 128,
      outPath: studioTexZipPath,
    });
    assert.equal(studioTexRes.mimeType, 'application/zip');
    assert.ok(Array.isArray(studioTexRes.meta?.channels) && studioTexRes.meta.channels.includes('albedo'));
    assertMagic(fs.readFileSync(studioTexZipPath), ZIP_MAGIC, 'studio_pbr.zip');

    // Slice 8: subgraph grouping & library discovery
    const barkIds = pbrGraph.geoEval.nodes
      .filter((n) => n.nodeType === 'tex_bark' || n.nodeType === 'tex_color_ramp')
      .map((n) => n.id);
    assert.ok(barkIds.length >= 2, `Expected bark generator + ramp nodes, got ${JSON.stringify(barkIds)}`);
    const grouped = await client.callTool('jforge_set_geo_graph', {
      groupSelection: { name: 'Bark Subgraph', nodeIds: barkIds },
    });
    assert.equal(grouped.geoEval.ok, true, `grouped errors: ${JSON.stringify(grouped.geoEval.errors)}`);
    assert.ok(grouped.geoEval.nodes.some((n) => n.nodeType === 'geo_group' && n.label === 'Bark Subgraph'));

    const libList = await client.callTool('jforge_list_library', {});
    assert.ok(
      Array.isArray(libList.nodeGroups) && libList.nodeGroups.some((g) => g.name === 'Bark Subgraph'),
      'Expected Bark Subgraph in list_library.nodeGroups'
    );
  } finally {
    await client.close();
  }
}

async function testMcpServer() {
  process.stdout.write('[3/7] Testing MCP stdio server...\n');
  const proc = spawn(process.execPath, [mcpBin, '--mode', 'headless'], {
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let stderr = '';
  proc.stderr.on('data', (c) => (stderr += c.toString('utf8')));

  const responses = new Map();
  const waiters = new Map();
  const rl = readline.createInterface({ input: proc.stdout });
  rl.on('line', (line) => {
    const msg = JSON.parse(line);
    if (msg.id !== undefined && msg.id !== null) {
      responses.set(msg.id, msg);
      const w = waiters.get(msg.id);
      if (w) {
        waiters.delete(msg.id);
        w(msg);
      }
    }
  });

  const rpc = (id, method, params) =>
    new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`MCP timeout waiting for ${method}. stderr:\n${stderr}`)), 60000);
      waiters.set(id, (msg) => {
        clearTimeout(t);
        if (msg.error) reject(new Error(`MCP error: ${JSON.stringify(msg.error)}`));
        else resolve(msg.result);
      });
      proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });

  const init = await rpc(1, 'initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'smoke', version: '1' } });
  assert.equal(init.serverInfo.name, 'jforge-mcp');
  proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');

  const toolsList = await rpc(2, 'tools/list', {});
  assert.equal(toolsList.tools.length, 15, `Expected 15 tools, got ${toolsList.tools.length}`);

  const createRes = await rpc(3, 'tools/call', {
    name: 'jforge_create_asset',
    arguments: { mode: 'tree', preset: 'Oak', seed: 7 },
  });
  assert.ok(!createRes.isError, `MCP create failed: ${JSON.stringify(createRes)}`);

  const prevRes = await rpc(4, 'tools/call', {
    name: 'jforge_render_preview',
    arguments: { angle: '3/4', size: 128 },
  });
  assert.ok(!prevRes.isError, `MCP preview failed: ${JSON.stringify(prevRes)}`);
  const imgBlock = prevRes.content.find((c) => c.type === 'image');
  assert.ok(imgBlock, 'Expected MCP image block in jforge_render_preview response');
  assert.equal(imgBlock.mimeType, 'image/png');
  assertMagic(Buffer.from(imgBlock.data, 'base64'), PNG_MAGIC, 'MCP preview image');

  const textBlock = prevRes.content.find((c) => c.type === 'text');
  assert.ok(textBlock);
  const meta = JSON.parse(textBlock.text);
  assert.equal('base64' in meta, false, 'Text block must not duplicate base64');

  const exitCode = await new Promise((resolve) => {
    proc.once('exit', (code) => resolve(code));
    proc.stdin.end();
  });
  rl.close();
  assert.equal(exitCode, 0, `Expected MCP exit 0, got ${exitCode}. stderr:\n${stderr}`);
}

function testCli() {
  process.stdout.write('[4/7] Testing jforge-cli...\n');
  const biomesRaw = execFileSync(process.execPath, [cliBin, '--mode', 'headless', 'catalog', '--section', 'biomes'], {
    encoding: 'utf8',
    timeout: 60000,
  });
  const biomes = JSON.parse(biomesRaw);
  assert.ok(Array.isArray(biomes.biomes) && biomes.biomes.length >= 5);

  const cliDataDir = path.join(tmpDir, 'cli-data');
  const createRaw = execFileSync(
    process.execPath,
    [cliBin, '--mode', 'headless', '--data-dir', cliDataDir, 'create', '--mode', 'rock', '--preset', 'Boulder', '--params', '{"lodCount":1}'],
    { encoding: 'utf8', timeout: 60000 }
  );
  const created = JSON.parse(createRaw);
  assert.equal(created.mode, 'rock');
  assert.ok(created.stats.tris > 0);

  const outGlb = path.join(tmpDir, 'cli_boulder.glb');
  const exportRaw = execFileSync(
    process.execPath,
    [cliBin, '--mode', 'headless', '--data-dir', cliDataDir, 'export', '--format', 'glb', '--out', outGlb],
    { encoding: 'utf8', timeout: 60000 }
  );
  const exported = JSON.parse(exportRaw);
  assert.equal(exported.savedPath, path.resolve(outGlb));
  assertMagic(fs.readFileSync(outGlb), GLB_MAGIC, 'cli_boulder.glb');
}

/** The JSON chunk of a GLB. */
const glbJson = (buf) => JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));

async function testPlantKit() {
  process.stdout.write('[5/7] Testing plant kits...\n');
  const kitPath = path.join(tmpDir, 'fixture_kit.glb');
  fs.writeFileSync(kitPath, makeKitGlb());
  const dataDir = path.join(tmpDir, 'kit-data');

  // Through the CLI first: the kit has to survive into the next process
  const cli = (...args) => JSON.parse(execFileSync(process.execPath, [cliBin, '--mode', 'headless', '--data-dir', dataDir, ...args], { encoding: 'utf8', timeout: 60000 }));
  const loaded = cli('kit', 'load', '--file', kitPath);
  const roles = Object.fromEntries(loaded.pieces.map((p) => [p.name, p.role]));
  assert.deepEqual(roles, {
    SM_Apricot: 'fruit',
    SM_Apricot_Half: 'none',
    SM_Apricot_Stalk: 'none',
    SM_ApricotBlossom_A: 'blossom',
    SM_ApricotBlossom_Cluster: 'blossom',
    SM_ApricotLeaf_Sprig: 'none',
    SM_ApricotTree_Clump_A: 'clump',
    SM_ApricotTree_Clump_B: 'clump',
    SM_ApricotTree_Clump_C: 'clump',
    SM_ApricotTree_Full_A: 'none',
    SM_ApricotTree_Trunk_A: 'trunk',
    SM_Daisy_Cluster: 'flower',
    SM_Grass_Tuft_A: 'grass',
    SM_Grass_Tuft_B: 'grass',
    SM_Grass_Tuft_C: 'grass',
    SM_OrangeFlower: 'flower',
  });
  assert.deepEqual(cli('kit', 'list').kits.map((k) => k.id), [loaded.id]);

  const client = new JForgeClient({ mode: 'headless', dataDir });
  try {
    // The same file again is the same kit
    assert.equal((await client.callTool('jforge_load_kit', { path: kitPath })).id, loaded.id);
    assert.equal((await client.callTool('jforge_list_kits')).kits.length, 1);
    await assert.rejects(client.callTool('jforge_create_asset', { mode: 'tree', params: { kit: 'no such kit' } }), /Unknown kit/);

    for (const [mode, preset] of [['tree', 'Apricot'], ['grass', 'Orchard grass']]) {
      const made = await client.callTool('jforge_create_asset', { mode, preset, seed: 11 });
      assert.equal((await client.callTool('jforge_get_state')).params.kit, loaded.id, `${preset} takes the only kit`);
      assert.equal(made.stats.mats, 1, `${preset}: one material`);
      const lods = made.stats.lods;
      if (lods) assert.ok(lods[0] > lods[1] && lods[1] > lods[2], `${preset}: triangles fall by LOD: ${lods}`);

      const bytes = async (seed) => {
        await client.callTool('jforge_set_params', { seed, save: false });
        const out = path.join(tmpDir, `${mode}_${seed}.zip`);
        await client.callTool('jforge_export', { format: 'glb', outPath: out });
        return fs.readFileSync(out);
      };
      const a = await bytes(11);
      const b = await bytes(12);
      const again = await bytes(11);
      assert.equal(a.length, again.length, `${preset}: same seed, same size`);
      assert.notEqual(Buffer.compare(a, b), 0, `${preset}: another seed differs`);

      const skinOrBundle = path.join(tmpDir, `${mode}_bundle.zip`);
      const bundle = await client.callTool('jforge_export', { format: 'godot_zip', outPath: skinOrBundle });
      assert.ok(bundle.files.some((f) => f.endsWith('_LOD0.glb')));
    }

    await client.callTool('jforge_create_asset', { mode: 'tree', preset: 'Apricot', seed: 3, params: { lodCount: 1 } });
    const glbPath = path.join(tmpDir, 'kit_tree.glb');
    await client.callTool('jforge_export', { format: 'glb', outPath: glbPath });
    const json = glbJson(fs.readFileSync(glbPath));
    assert.equal(json.images.length, 1, 'the atlas is stored once');
    assert.equal(json.images[0].mimeType, 'image/png', 'the atlas stays lossless');
    assert.deepEqual(json.materials.map((m) => m.name), ['PlantKit']);
    // The kit file is double sided: the export is one sided, with real back faces
    assert.ok(!json.materials[0].doubleSided, 'the kit material is exported one sided');
    const names = json.nodes.map((n) => n.name).join();
    for (const part of ['KitTrunk', 'KitClumps', 'KitFruit', 'KitBlossoms']) assert.ok(names.includes(part), `${part} in ${names}`);
  } finally {
    await client.close();
  }
}

/** The vertices' texture coordinates of the first mesh of a GLB. */
function glbUvs(buf) {
  const json = glbJson(buf);
  const start = 28 + buf.readUInt32LE(12);
  const acc = json.accessors[json.meshes[0].primitives[0].attributes.TEXCOORD_0];
  const view = json.bufferViews[acc.bufferView];
  const stride = view.byteStride || 8;
  const at = start + (view.byteOffset || 0) + (acc.byteOffset || 0);
  return Array.from({ length: acc.count }, (_, i) => [buf.readFloatLE(at + i * stride), buf.readFloatLE(at + i * stride + 4)]);
}

async function testRiverRocks() {
  process.stdout.write('[6/7] Testing river rocks...\n');
  const riverPath = path.join(tmpDir, 'river_kit.glb');
  fs.writeFileSync(riverPath, makeRiverKitGlb());
  const plantPath = path.join(tmpDir, 'fixture_kit.glb');
  const presets = ['River boulder', 'River stones', 'River rock cluster', 'River ledge'];
  const glbPath = path.join(tmpDir, 'river.glb');

  const client = new JForgeClient({ mode: 'headless', dataDir: path.join(tmpDir, 'river-data') });
  const exported = async () => {
    await client.callTool('jforge_export', { format: 'glb', outPath: glbPath });
    return fs.readFileSync(glbPath);
  };
  const state = async () => (await client.callTool('jforge_get_state')).params;
  try {
    // Without a kit: built-in colours, triangles falling by level of detail, a new rock per seed
    for (const preset of presets) {
      const made = await client.callTool('jforge_create_asset', { mode: 'rock', preset, seed: 5 });
      assert.equal((await state()).kit, '', `${preset}: no kit loaded`);
      assert.equal(made.stats.mats, 1, `${preset}: one material`);
      assert.ok(made.stats.tris > 100 && made.stats.tris < 2000, `${preset}: ${made.stats.tris} triangles`);
      const lods = (await client.callTool('jforge_export', { format: 'lod_bundle', outPath: path.join(tmpDir, 'lods.zip') })).meta.tris;
      assert.ok(lods[1] < lods[0] * 0.75 && lods[2] < lods[1] * 0.5, `${preset}: triangles fall by LOD: ${lods}`);
      await client.callTool('jforge_set_params', { params: { lodCount: 1 }, save: false });
      const a = await exported();
      await client.callTool('jforge_set_params', { seed: 6, save: false });
      const b = await exported();
      await client.callTool('jforge_set_params', { seed: 5, save: false });
      assert.equal(Buffer.compare(a, await exported()), 0, `${preset}: same seed, same rock`);
      assert.notEqual(Buffer.compare(a, b), 0, `${preset}: another seed differs`);
    }
    const mossy = await client.callTool('jforge_create_asset', { mode: 'rock', preset: 'River boulder', seed: 5 });
    const bare = await client.callTool('jforge_create_asset', { mode: 'rock', preset: 'River boulder', seed: 5, params: { rMossPatches: 0 } });
    assert.ok(bare.stats.tris < mossy.stats.tris, 'no patches, no moss');

    const loaded = await client.callTool('jforge_load_kit', { path: riverPath });
    const roles = Object.fromEntries(loaded.pieces.map((p) => [p.name, p.role]));
    assert.deepEqual(roles, {
      SM_Cliff_A: 'rock',
      SM_Lichen_B: 'moss',
      SM_PebblePile: 'rock',
      SM_Creek_BankEdge: 'none',
      SM_Creek_Boulder_1: 'rock',
      SM_Creek_Foam: 'none',
      SM_Creek_Ledge: 'rock',
      SM_Creek_Moss: 'moss',
      SM_Creek_Ripple: 'none',
      SM_Creek_Rock_Cluster: 'rock',
      SM_Creek_Stone_1: 'rock',
      SM_Creek_Water: 'none',
      SM_Creek_Waterfall: 'none',
      SM_Waterlily_Flower: 'flower',
    });
    const plant = await client.callTool('jforge_load_kit', { path: plantPath });

    // Rocks and plants each keep their own kit, whichever was used last
    const uses = async (mode, preset) => {
      const made = await client.callTool('jforge_create_asset', { mode, preset, seed: 5 });
      return { kit: (await state()).kit, made };
    };
    for (const preset of presets) {
      assert.equal((await uses('tree', 'Apricot')).kit, plant.id, 'the tree takes the plant kit');
      const { kit, made } = await uses('rock', preset);
      assert.equal(kit, loaded.id, `${preset} takes the kit that has rocks`);
      assert.equal(made.stats.mats, 1, `${preset}: one material`);
      await client.callTool('jforge_set_params', { params: { lodCount: 1 }, save: false });
      const file = await exported();
      assert.deepEqual(glbJson(file).materials.map((m) => m.name), ['PlantKit'], `${preset}: the kit atlas`);
      // Every corner takes its colour from a rock or a moss face of the kit (swatches 0, 1 and 6, 7 of 8)
      const swatches = new Set(glbUvs(file).map(([u]) => Math.floor(u * 8)));
      assert.ok([...swatches].every((i) => [0, 1, 6, 7].includes(i)), `${preset}: swatches ${[...swatches]}`);
      assert.ok(swatches.has(6) || swatches.has(7), `${preset}: rock colours`);
      if (preset !== 'River stones') assert.ok(swatches.has(0) || swatches.has(1), `${preset}: moss colours`);
    }
    assert.equal((await uses('grass', 'Orchard grass')).kit, plant.id, 'grass still takes the plant kit');
  } finally {
    await client.close();
  }
}

/** The Kits section and kit node settings, driven through the page's own controls. */
async function testKitUi() {
  process.stdout.write('[7/7] Testing kits in the interface...\n');
  const client = new JForgeClient({ mode: 'headless', dataDir: path.join(tmpDir, 'kit-ui-data') });
  try {
    // Any call that needs the studio brings it up
    await client.callTool('jforge_create_asset', { mode: 'tree', preset: 'Oak', save: false });
    const page = (js) => client._getHeadless().cdp.evaluate(js);
    const until = async (js, what) => {
      for (let i = 0; i < 150; i++) {
        if (await page(js)) return;
        await new Promise((r) => setTimeout(r, 200));
      }
      assert.fail(`timed out: ${what}`);
    };
    const click = (sel, text) =>
      page(`(() => { const el = [...document.querySelectorAll(${JSON.stringify(sel)})].find((e) => e.textContent.trim() === ${JSON.stringify(text)}); el?.click(); return !!el; })()`);
    // React listens for the change event, and only sees a value set through the native setter
    const choose = (sel, label) =>
      page(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); const o = el && [...el.options].find((x) => x.text === ${JSON.stringify(label)}); if (!o) return false;
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, o.value); el.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
    const kit = `document.querySelector('.insp-kit select[aria-label="Kit"]')`;
    const chosen = () => page(`${kit}?.selectedOptions[0].text`);
    const state = () => client.callTool('jforge_get_state', { includeGeoGraph: true });

    assert.ok(await page(`!!document.querySelector('.kits-sec button')`), 'the Kits section is there without any kit');
    for (const [file, bytes] of [['plants.glb', makeKitGlb()], ['river.glb', makeRiverKitGlb()]]) {
      // The file dialog is the browser's own, so the file goes in by drag and drop
      await page(`(() => { const dt = new DataTransfer(); dt.items.add(new File([Uint8Array.from(atob('${Buffer.from(bytes).toString('base64')}'), (c) => c.charCodeAt(0))], '${file}'));
        document.querySelector('.kits-sec').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); })()`);
      await until(`!!document.querySelector('.kit-card[data-kit="${file.slice(0, -4)}"]')`, file);
    }
    const makes = (name) => page(`[...document.querySelectorAll('.kit-card[data-kit="${name}"] .kit-make')].map((b) => b.textContent)`);
    assert.deepEqual(await makes('plants'), ['Tree', 'Grass patch']);
    assert.deepEqual(await makes('river'), ['Boulder', 'Stones', 'Rock cluster', 'Ledge']);

    for (const [name, label, node] of [
      ['river', 'Boulder', 'rock_shape'],
      ['river', 'Ledge', 'rock_shape'],
      ['plants', 'Grass patch', 'jforge_grass'],
      ['plants', 'Tree', 'tree_skeleton'],
    ]) {
      assert.ok(await click(`.kit-card[data-kit="${name}"] .kit-make`, label), label);
      await until(`${kit}?.selectedOptions[0].text === '${name}' && document.getElementById('nameInp')?.value === '${label}'`, label);
      const st = await state();
      assert.equal(st.asset.mode, 'nodes', `${label}: a node graph`);
      assert.ok(st.geoGraph.nodes.find((n) => n.data.nodeType === node).data.params.kit, `${label}: the node holds the kit`);
      assert.equal(st.stats.mats, 1, `${label}: one material`);
    }

    // The tree: None, back again, then the preset changed away and back on the node's card
    const tris = async () => (await state()).stats.tris;
    const withKit = await tris();
    assert.ok(await choose('.insp-kit select[aria-label="Kit"]', 'None'));
    await until(`!document.querySelector('.insp-kit input[type=range]')`, 'no settings without a kit');
    assert.notEqual(await tris(), withKit);
    await choose('.insp-kit select[aria-label="Kit"]', 'plants');
    await until(`!!document.querySelector('.insp-kit input[type=range]')`, 'settings back');
    assert.equal(await tris(), withKit);
    assert.ok(await choose('.react-flow__node select[aria-label="Preset"]', 'Oak'));
    await until(`${kit}?.selectedOptions[0].text === 'None'`, 'Oak drops the kit');
    await choose('.react-flow__node select[aria-label="Preset"]', 'Apricot');
    await until(`${kit}?.selectedOptions[0].text === 'plants'`, 'Apricot takes the kit again');
    assert.equal(await tris(), withKit);

    // Removing asks twice, and the graph says what it lacks
    const remove = 'button[aria-label="Remove kit plants"]';
    await page(`document.querySelector('${remove}').click()`);
    await until(`document.querySelector('${remove}').textContent === 'Click again to remove'`, 'armed');
    await page(`document.querySelector('${remove}').click()`);
    await until(`/not in the library/.test(document.querySelector('.insp-kit .kit-note')?.textContent || '')`, 'missing kit note');
    assert.equal(await chosen(), 'Missing kit');
  } finally {
    await client.close();
  }
}

/** File name -> bytes of a zip (stored or deflated entries). */
function readZip(buf) {
  const files = {};
  let end = buf.length - 22;
  while (buf.readUInt32LE(end) !== 0x06054b50) end--;
  let at = buf.readUInt32LE(end + 16);
  for (let i = 0; i < buf.readUInt16LE(end + 10); i++) {
    const nameLen = buf.readUInt16LE(at + 28);
    const name = buf.toString('utf8', at + 46, at + 46 + nameLen);
    const local = buf.readUInt32LE(at + 42);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + buf.readUInt32LE(at + 20));
    files[name] = buf.readUInt16LE(at + 10) === 8 ? zlib.inflateRawSync(data) : data;
    at += 46 + nameLen + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
  }
  return files;
}

/** 8 bit RGB(A) PNG -> { size, at(x, y, channel) }; x and y wrap. */
function readPng(buf) {
  const size = buf.readUInt32BE(16);
  const bpp = buf[25] === 6 ? 4 : 3;
  const idat = [];
  for (let at = 8; at < buf.length; at += 12 + buf.readUInt32BE(at)) {
    if (buf.toString('latin1', at + 4, at + 8) === 'IDAT') idat.push(buf.subarray(at + 8, at + 8 + buf.readUInt32BE(at)));
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const row = size * bpp;
  const px = Buffer.alloc(size * row);
  for (let y = 0; y < size; y++) {
    for (let i = 0; i < row; i++) {
      const a = i >= bpp ? px[y * row + i - bpp] : 0;
      const b = y > 0 ? px[(y - 1) * row + i] : 0;
      const c = i >= bpp && y > 0 ? px[(y - 1) * row + i - bpp] : 0;
      const p = a + b - c;
      const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
      const pred = [0, a, b, (a + b) >> 1, paeth][raw[y * (row + 1)]];
      px[y * row + i] = (raw[y * (row + 1) + 1 + i] + pred) & 255;
    }
  }
  return { size, at: (x, y, c = 0) => px[(((y % size) + size) % size) * row + (((x % size) + size) % size) * bpp + c] };
}

/** Share of lines that jump across the wrap edge much more than right beside it, as a cut-off
 *  pattern would. Lines with a joint right on the border are left out: a board edge may lie there. */
function seamShare(img, mask) {
  const { size } = img;
  let bad = 0;
  for (const flip of [false, true]) {
    const at = (im, i, line, c) => (flip ? im.at(line, i, c) : im.at(i, line, c));
    const step = (i, line) => Math.max(...[0, 1, 2].map((c) => Math.abs(at(img, i, line, c) - at(img, i + 1, line, c))));
    for (let line = 0; line < size; line++) {
      if ([-2, -1, 0, 1].some((i) => at(mask, i, line, 0) < 255)) continue;
      if (step(size - 1, line) > 2 * Math.max(step(size - 2, line), step(0, line)) + 8) bad++;
    }
  }
  return bad / (size * 2);
}

async function testPlanks() {
  process.stdout.write('Testing the Wood Planks node...\n');
  const client = new JForgeClient({ mode: 'headless', dataDir: path.join(tmpDir, 'planks-data') });
  try {
    const cat = await client.callTool('jforge_catalog', { section: 'textures' });
    const def = cat.nodes.find((n) => n.type === 'planks');
    assert.deepEqual(def.outputs.map((o) => o.id), ['out', 'height', 'normal', 'id', 'edge', 'mask']);
    assert.ok(cat.templates.includes('Wood Floor') && cat.templates.includes('Wood Wall'));

    const size = 512;
    const zipPath = path.join(tmpDir, 'planks.zip');
    const exportMaps = async (id) => {
      await client.callTool('jforge_export', { format: 'texture_pack', textureId: id, textureSize: size, outPath: zipPath });
      return Object.fromEntries(Object.entries(readZip(fs.readFileSync(zipPath))).filter(([n]) => n.endsWith('.png')).map(([n, b]) => [n.slice(0, -4), readPng(b)]));
    };
    const node = (id, nodeType, params = {}) => ({ id, type: 'textureNode', position: { x: 0, y: 0 }, data: { nodeType, params } });
    // every output into some channel: colour, normal, height, then ID, Mask and Edge Dist in their place
    const render = async (params) => {
      const make = async (ports) => {
        const edges = Object.entries(ports).map(([ch, port]) => ({ id: `e_${ch}`, source: 'p', sourceHandle: port, target: 'o', targetHandle: ch }));
        const tex = await client.callTool('jforge_create_texture', { template: 'Blank Graph', nodes: [node('p', 'planks', params), node('o', 'output')], edges });
        return exportMaps(tex.id);
      };
      const a = await make({ albedo: 'out', normal: 'normal', height: 'height', roughness: 'id', ao: 'mask' });
      const b = await make({ albedo: 'edge' });
      return { color: a.albedo, normal: a.normal, height: a.height, id: a.roughness, mask: a.ao, edge: b.albedo };
    };

    for (const params of [{}, { direction: 'v' }, { joints: 'none', knots: 1 }, { direction: 'v', boards: 9, segments: 4, widthVar: 1, chips: 1, knots: 1 }]) {
      const maps = await render(params);
      const label = JSON.stringify(params);
      for (const [name, img] of Object.entries(maps)) assert.ok(seamShare(img, maps.mask) < 0.02, `planks ${label}: ${name} has a seam (${seamShare(img, maps.mask)})`);
      const ids = new Set();
      let split = 0;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (maps.mask.at(x, y) !== 255) continue;
          ids.add(maps.id.at(x, y));
          if (maps.mask.at(x + 1, y) === 255 && maps.id.at(x + 1, y) !== maps.id.at(x, y)) split++;
          if (maps.mask.at(x, y + 1) === 255 && maps.id.at(x, y + 1) !== maps.id.at(x, y)) split++;
        }
      }
      assert.equal(split, 0, `planks ${label}: Board ID changes inside a board`);
      assert.ok(ids.size >= 4, `planks ${label}: boards have their own IDs`);
    }

    // Joint width in pixels, from the coverage of the mask: the same on long sides and at board ends
    for (const direction of ['u', 'v']) {
      const { mask } = await render({ direction, chips: 0, round: 0, boards: 5, joint: 0.02 });
      const widths = (alongX) => {
        const found = [];
        for (let line = 3; line < size; line += 7) {
          let run = 0;
          let start = -1;
          for (let i = 0; i <= size; i++) {
            const cover = i < size ? 1 - (alongX ? mask.at(i, line) : mask.at(line, i)) / 255 : 0;
            if (cover > 0) {
              if (start < 0) start = i;
              run += cover;
            } else if (start >= 0) {
              // runs on the border are cut in two, and whole lines lie inside a long joint
              if (start > 0 && i < size && run < 2 * 0.02 * size) found.push(run);
              start = -1;
              run = 0;
            }
          }
        }
        found.sort((a, b) => a - b);
        return found[found.length >> 1];
      };
      const [long, ends] = direction === 'u' ? [widths(false), widths(true)] : [widths(true), widths(false)];
      assert.ok(Math.abs(long - 0.02 * size) < 0.6 && Math.abs(ends - long) < 0.6, `planks ${direction}: joints ${long}px at the sides, ${ends}px at the ends`);
    }

    // DirectX flips the green channel only
    const gl = (await render({})).normal;
    const dx = (await render({ normalFormat: 'directx' })).normal;
    for (let i = 0; i < size; i += 5) {
      for (let j = 0; j < size; j += 5) {
        assert.ok(Math.abs(gl.at(i, j, 1) + dx.at(i, j, 1) - 255) <= 1 && gl.at(i, j, 0) === dx.at(i, j, 0), 'planks: DirectX normal');
      }
    }

    for (const template of ['Wood Floor', 'Wood Wall']) {
      const maps = await exportMaps((await client.callTool('jforge_create_texture', { template })).id);
      for (const ch of ['albedo', 'normal', 'roughness', 'ao', 'height']) {
        const seen = new Set();
        for (let i = 0; i < size; i += 3) seen.add(`${maps[ch].at(i, i)},${maps[ch].at(i, i, 1)}`);
        assert.ok(seen.size > 1, `${template}: ${ch} is flat`);
      }
      const studio = await client.callTool('jforge_set_geo_graph', { template: `${template} Material` });
      assert.equal(studio.geoEval.ok, true, `${template} Material: ${JSON.stringify(studio.geoEval.errors)}`);
      assert.ok(studio.geoEval.nodes.some((n) => n.nodeType === 'tex_planks'));
      for (const ch of ['albedo', 'normal', 'height']) assert.ok(studio.geoEval.pbrChannels.includes(ch), `${template} Material: ${ch}`);
    }
  } finally {
    await client.close();
  }
}

async function run() {
  try {
    await testDesktopDiscoveryAndFallback();
    await testHeadlessBackend();
    await testMcpServer();
    testCli();
    await testPlantKit();
    await testRiverRocks();
    await testKitUi();
    await testPlanks();
    process.stdout.write('All agent smoke tests passed!\n');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  process.stderr.write(`Smoke test failed: ${err?.stack || err}\n`);
  process.exit(1);
});
