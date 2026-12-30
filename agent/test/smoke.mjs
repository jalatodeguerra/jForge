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
import { makeCardKitGlb, makeGardenKitGlb, makeKitGlb, makeRiverKitGlb, makeTierKitGlb } from './kitFixture.mjs';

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
  process.stdout.write('[1/10] Testing desktop discovery, token auth, and fallback...\n');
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
  process.stdout.write('[2/10] Testing real headless Chromium backend...\n');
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
  process.stdout.write('[3/10] Testing MCP stdio server...\n');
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
  process.stdout.write('[4/10] Testing jforge-cli...\n');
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
  process.stdout.write('[5/10] Testing plant kits...\n');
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
        const out = path.join(tmpDir, `${mode}_${seed}.glb`);
        const meta = await client.callTool('jforge_export', { format: 'glb', outPath: out });
        assert.equal(meta.mimeType, 'model/gltf-binary');
        assert.match(meta.filename, /\.glb$/);
        assertMagic(fs.readFileSync(out), GLB_MAGIC, 'multi-LOD asset');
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
  process.stdout.write('[6/10] Testing river rocks...\n');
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
      SM_Waterlily_Flower: 'waterflower',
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

/** The other plants of a kit: bushes, palms, conifers and patches; seasons and leaf colour; old kits. */
async function testKitPlants() {
  process.stdout.write('[7/10] Testing kit bushes, palms, conifers, patches and seasons...\n');
  const file = (name, bytes) => {
    const out = path.join(tmpDir, `${name}_kit.glb`);
    fs.writeFileSync(out, bytes);
    return out;
  };
  const dataDir = path.join(tmpDir, 'plant-data');
  const client = new JForgeClient({ mode: 'headless', dataDir });
  const call = (tool, args) => client.callTool(tool, args);
  const glbPath = path.join(tmpDir, 'plants.glb');
  const exported = async () => {
    await call('jforge_export', { format: 'glb', outPath: glbPath });
    return fs.readFileSync(glbPath);
  };
  const lodTris = async () => (await call('jforge_export', { format: 'lod_bundle', outPath: path.join(tmpDir, 'plant_lods.zip') })).meta.tris;
  const make = (mode, preset, kit, params = {}) => call('jforge_create_asset', { mode, preset, seed: 5, params: { kit, lodCount: 1, ...params }, save: false });
  const nodeNames = (buf) => glbJson(buf).nodes.map((n) => n.name).join();
  /** Lowest and highest corner of everything in a GLB (its meshes are not moved by their nodes). */
  const bounds = (buf) => {
    const json = glbJson(buf);
    const acc = json.meshes.flatMap((m) => m.primitives.map((p) => json.accessors[p.attributes.POSITION]));
    return [0, 1, 2].map((i) => [Math.min(...acc.map((a) => a.min[i])), Math.max(...acc.map((a) => a.max[i]))]);
  };
  try {
    const garden = await call('jforge_load_kit', { path: file('garden', makeGardenKitGlb()) });
    const roles = Object.fromEntries(garden.pieces.map((p) => [p.name, p.role]));
    for (const [piece, role] of Object.entries({
      SM_PalmFrond_A: 'frond',
      SM_Date_Bunch: 'bunch',
      SM_Pine_Branch_A: 'conifer',
      SM_Fern_Frond_A: 'fern',
      SM_Ivy_Strand_A: 'vine',
      SM_Wisteria_Vine: 'vine',
      SM_LilyPad_A: 'pad',
      SM_Lotus_Flower: 'waterflower',
      SM_Cattail_A: 'reed',
      SM_Reed_Stalk_B: 'reed',
      SM_Mushroom_A: 'mushroom',
      SM_Toadstool_B: 'mushroom',
      SM_ApricotTree_Clump_A: 'clump',
    }))
      assert.equal(roles[piece], role, piece);
    const tiers = await call('jforge_load_kit', { path: file('tiers', makeTierKitGlb()) });

    // Every new plant: its parts, one material, lighter levels of detail
    for (const [mode, preset, part, kit] of [
      ['bush', 'Shrub', 'KitClumps', garden],
      ['bush', 'Boxwood hedge', 'KitClumps', garden],
      ['tree', 'Palm', 'KitFronds', garden],
      ['tree', 'Spruce / Fir', 'KitConifer', garden],
      ['tree', 'Spruce / Fir', 'KitConifer', tiers],
      ['grass', 'Fern patch', 'Kit', garden],
      ['grass', 'Reed bed', 'Kit', garden],
      ['grass', 'Lily pads', 'Kit', garden],
      ['grass', 'Mushroom group', 'Kit', garden],
      ['grass', 'Hanging vines', 'Kit', garden],
    ]) {
      const what = `${preset} (${kit.name})`;
      const made = await make(mode, preset, kit.id);
      assert.equal(made.kitNotice, undefined, what);
      // (the tier kit has no trunk piece, so that stem keeps its bark)
      const mats = kit === tiers ? 2 : 1;
      assert.equal(made.stats.mats, mats, `${what}: materials`);
      assert.ok(made.stats.tris > 50 && made.stats.tris < 15000, `${what}: ${made.stats.tris} triangles`);
      const file = await exported();
      assert.ok(nodeNames(file).includes(part), `${what}: ${part} in ${nodeNames(file)}`);
      assert.equal(glbJson(file).materials.length, mats, `${what}: materials in the file`);
      assert.ok(glbJson(file).materials.some((m) => m.name === 'PlantKit'), `${what}: the kit atlas`);
      assert.ok(!JSON.stringify(glbJson(file)).includes('"shade"'), `${what}: no working data in the file`);
      assert.equal(Buffer.compare(file, await exported()), 0, `${what}: same settings, same file`);
      await call('jforge_set_params', { params: { lodCount: 3 }, save: false });
      const lods = await lodTris();
      assert.ok(lods[1] <= lods[0] && lods[2] < lods[0], `${what}: triangles fall by LOD: ${lods}`);
    }

    // Shapes: the hedge follows its length, pads lie flat, vines hang from the height asked
    const boundsOf = async (mode, preset, params) => {
      await make(mode, preset, garden.id, params);
      return bounds(await exported());
    };
    const short = await boundsOf('bush', 'Boxwood hedge', { kitLength: 2 });
    const long = await boundsOf('bush', 'Boxwood hedge', { kitLength: 4 });
    assert.ok(Math.abs(long[0][1] - long[0][0] - (short[0][1] - short[0][0]) - 2) < 0.6, `hedge length: ${short[0]} then ${long[0]}`);
    const pads = await boundsOf('grass', 'Lily pads');
    assert.ok(pads[1][0] > -0.05 && pads[1][1] < 0.3, `pads lie on the water: ${pads[1]}`);
    const vines = await boundsOf('grass', 'Hanging vines', { kitHeight: 3 });
    assert.ok(Math.abs(vines[1][1] - 3) < 0.15 && vines[1][0] > 0.2, `vines hang from 3 m: ${vines[1]}`);

    // Seasons and leaf colour: a second copy of the atlas, leaves only; summer as it was
    const atlasBytes = (buf) => glbJson(buf).bufferViews[glbJson(buf).images[0].bufferView].byteLength;
    await make('bush', 'Shrub', garden.id);
    const summer = await exported();
    await call('jforge_set_params', { params: { tSeason: 'summer', kitHue: 0, kitSat: 1, kitLight: 1, kitVary: 0 }, save: false });
    assert.equal(Buffer.compare(summer, await exported()), 0, 'summer with untouched colours changes nothing');
    for (const params of [{ tSeason: 'autumn' }, { tSeason: 'spring' }, { tSeason: 'blossom' }, { tSeason: 'winter' }, { kitHue: 40 }, { kitSat: 0.5 }, { kitLight: 1.3 }, { kitVary: 0.7 }]) {
      const what = JSON.stringify(params);
      await make('bush', 'Shrub', garden.id, params);
      const changed = await exported();
      assert.deepEqual(glbJson(changed).materials.map((m) => m.name), ['PlantKit'], `${what}: still one material`);
      assert.equal(glbJson(changed).images.length, 1, `${what}: one base colour texture`);
      assert.notEqual(atlasBytes(changed), atlasBytes(summer), `${what}: recoloured atlas`);
    }
    await make('tree', 'Apricot', garden.id);
    const inSummer = (await call('jforge_get_state')).stats;
    const winter = await make('tree', 'Apricot', garden.id, { tSeason: 'winter' });
    assert.ok(!nodeNames(await exported()).match(/KitFruit|KitBlossoms/), 'no fruit or blossoms in winter');
    assert.ok(winter.stats.tris < inSummer.tris, 'a winter tree is lighter');
    // Needles and leaves of the other plants follow the season too
    for (const [mode, preset] of [['grass', 'Fern patch'], ['grass', 'Hanging vines'], ['grass', 'Orchard grass'], ['tree', 'Spruce / Fir']]) {
      await make(mode, preset, garden.id);
      const a = await exported();
      await make(mode, preset, garden.id, { tSeason: 'autumn' });
      assert.notEqual(atlasBytes(await exported()), atlasBytes(a), `${preset}: autumn recolours`);
    }

    // A kit that lacks the piece says so, in the answer of the tool
    for (const [mode, preset, piece] of [['bush', 'Shrub', /leaf clump/i], ['tree', 'Palm', /frond/i], ['grass', 'Lily pads', /floating leaf/i]]) {
      const made = await make(mode, preset, tiers.id);
      assert.match(made.kitNotice || '', piece, `${preset} with a tier kit`);
      const set = await call('jforge_set_params', { seed: 6, save: false });
      assert.match(set.kitNotice || '', piece, `${preset}: after a change too`);
      await call('jforge_set_params', { params: { kit: garden.id }, save: false });
      assert.equal((await call('jforge_get_state')).kitNotice, undefined, `${preset}: gone with a kit that has it`);
    }

    // A kit saved before the new roles (no version on its record) keeps the roles it had
    const page = (js) => client._getHeadless().cdp.evaluate(js);
    await page(`new Promise((done, fail) => { const open = indexedDB.open('foliage-forge'); open.onerror = fail; open.onsuccess = () => {
      const tx = open.result.transaction('kits', 'readwrite'); const store = tx.objectStore('kits');
      store.getAll().onsuccess = (e) => e.target.result.forEach((r) => { delete r.v; store.put(r); });
      tx.oncomplete = () => done(true); }; })`);
    await page(`(() => { window.__old = true; location.reload(); })()`);
    let old;
    for (let i = 0; i < 150 && !old; i++) {
      await new Promise((r) => setTimeout(r, 200));
      try {
        if (await page(`!window.__old && !!window.__jforgeAgent`)) old = (await call('jforge_list_kits')).kits.find((k) => k.id === garden.id);
      } catch {
        /* still loading */
      }
    }
    const was = Object.fromEntries(old.pieces.map((p) => [p.name, p.role]));
    assert.equal(was.SM_Fern_Frond_A, 'grass', 'an old kit keeps its ferns as grass');
    assert.equal(was.SM_Lotus_Flower, 'flower', 'and its water flowers as flowers');
    assert.equal(was.SM_PalmFrond_A, 'frond', 'pieces that had no role get the new one');
  } finally {
    await client.close();
  }
}

/** The Kits section and kit node settings, driven through the page's own controls. */
async function testKitUi() {
  process.stdout.write('[8/10] Testing kits in the interface...\n');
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
    assert.deepEqual(await makes('plants'), ['Tree', 'Bush', 'Hedge', 'Grass patch', 'Climbing plants']);
    assert.deepEqual(await makes('river'), ['Climbing plants', 'Boulder', 'Stones', 'Rock cluster', 'Ledge']);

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

    // A kit with every kind of piece offers every plant, each a node graph that uses it
    await page(`(() => { const dt = new DataTransfer(); dt.items.add(new File([Uint8Array.from(atob('${Buffer.from(makeGardenKitGlb()).toString('base64')}'), (c) => c.charCodeAt(0))], 'garden.glb'));
      document.querySelector('.kits-sec').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); })()`);
    await until(`!!document.querySelector('.kit-card[data-kit="garden"]')`, 'garden.glb');
    const plants = {
      Bush: 'jforge_bush',
      Hedge: 'jforge_bush',
      Palm: 'tree_skeleton',
      Conifer: 'tree_skeleton',
      'Fern patch': 'jforge_grass',
      'Reed bed': 'jforge_grass',
      'Lily pads': 'jforge_grass',
      Mushrooms: 'jforge_grass',
      'Hanging vines': 'jforge_grass',
      'Climbing plants': 'kit_climber',
    };
    assert.deepEqual(await makes('garden'), ['Tree', 'Bush', 'Hedge', 'Palm', 'Conifer', 'Grass patch', ...Object.keys(plants).slice(4)]);
    for (const [label, node] of Object.entries(plants)) {
      assert.ok(await click('.kit-card[data-kit="garden"] .kit-make', label), label);
      await until(`${kit}?.selectedOptions[0].text === 'garden' && document.getElementById('nameInp')?.value === '${label}'`, label);
      const st = await state();
      assert.ok(st.geoGraph.nodes.find((n) => n.data.nodeType === node)?.data.params.kit, `${label}: the node holds the kit`);
      assert.equal(st.stats.mats, 1, `${label}: one material`);
      assert.equal(st.kitNotice, undefined, label);
      if (node === 'kit_climber') {
        const control = label => `document.querySelector('.insp-kit [aria-label="${label}"]')`;
        const auto = control('Auto leaf size');
        assert.equal(await page(`${auto}?.getAttribute('aria-checked')`), 'true');
        await page(`${auto}.click()`);
        await until(`${auto}?.getAttribute('aria-checked') === 'false'`, 'manual leaf size');
        for (const [label, value] of [['Stem thickness', 0.5], ['Leaf size', 2], ['Strand size', 1.5]]) {
          await page(`(() => {
            const slider = ${control(label)};
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(slider, ${value});
            slider.dispatchEvent(new Event('input', { bubbles: true }));
          })()`);
          await until(`Number(${control(label)}?.getAttribute('aria-valuetext')) === ${value}`, label);
        }
        const { params } = (await state()).geoGraph.nodes.find(n => n.data.nodeType === node).data;
        assert.deepEqual([params.kitAutoLeafSize, params.kitStemSize, params.kitLeafSize, params.kitStrandSize], [false, 0.5, 2, 1.5]);
      }
      if (label === 'Palm') {
        assert.ok(await choose('.insp-kit select[aria-label="Trunk"]', 'From kit'));
        await until(`document.querySelector('.insp-kit select[aria-label="Trunk"]')?.value === 'kit'`, 'modelled trunk');
        assert.ok((await state()).stats.tris > 0);
      }
      assert.ok(await page(`!!document.querySelector('.insp-kit input[type=range]')`), `${label}: settings`);
    }

    // A kit tree takes its season in the same place (kept on its Tree Canopy node)
    assert.ok(await click('.kit-card[data-kit="garden"] .kit-make', 'Tree'));
    await until(`document.getElementById('nameInp')?.value === 'Tree' && !!document.querySelector('.insp-kit select[aria-label="Season"]')`, 'tree settings');
    const green = await tris();
    assert.ok(await choose('.insp-kit select[aria-label="Season"]', 'Winter'));
    await until(`document.querySelector('.insp-kit select[aria-label="Season"]')?.value === 'winter'`, 'winter tree');
    assert.ok((await tris()) < green, 'no fruit or blossoms on the winter tree');

    // The bush node's own settings: the hedge switch and the season
    assert.ok(await click('.kit-card[data-kit="garden"] .kit-make', 'Bush'));
    await until(`document.getElementById('nameInp')?.value === 'Bush' && !!document.querySelector('.insp-kit select[aria-label="Season"]')`, 'bush settings');
    const bush = await tris();
    assert.ok(await choose('.insp-kit select[aria-label="Season"]', 'Winter'));
    await until(`document.querySelector('.insp-kit select[aria-label="Season"]')?.value === 'winter'`, 'winter');
    assert.ok((await tris()) < bush, 'no fruit or blossoms on the winter bush');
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
  const height = buf.readUInt32BE(20);
  const px = Buffer.alloc(height * row);
  for (let y = 0; y < height; y++) {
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
  return { size, height, rgba:px, at: (x, y, c = 0) => px[(((y % height) + height) % height) * row + (((x % size) + size) % size) * bpp + c] };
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
  process.stdout.write('[9/10] Testing the Wood Planks node...\n');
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

/** RGBA of a PNG written by jForge's encoder (8 bit RGBA, rows unfiltered). */
function pixels(png) {
  const width = png.readUInt32BE(16);
  const idat = [];
  for (let o = 8; o < png.length; o += 12 + png.readUInt32BE(o)) {
    if (png.toString('latin1', o + 4, o + 8) === 'IDAT') idat.push(png.subarray(o + 8, o + 8 + png.readUInt32BE(o)));
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const rgba = Buffer.alloc(width * width * 4);
  for (let y = 0; y < width; y++) {
    assert.equal(raw[y * (width * 4 + 1)], 0, 'unfiltered PNG rows');
    raw.copy(rgba, y * width * 4, y * (width * 4 + 1) + 1, (y + 1) * (width * 4 + 1));
  }
  return { width, rgba };
}

const channel = (img, c) => img.rgba.filter((_, i) => i % 4 === c);

/** The Unreal plugin, running on the fake `unreal` module. */
async function startUnrealHarness(savedDir) {
  const proc = spawn(
    process.env.PYTHON || 'python3',
    [path.join(__dirname, 'unrealHarness.py'), path.join(repoRoot, 'plugins', 'unreal', 'jforge_unreal.py'), savedDir],
    { stdio: ['pipe', 'pipe', 'inherit'] }
  );
  const lines = readline.createInterface({ input: proc.stdout })[Symbol.asyncIterator]();
  const read = async () => {
    const { value, done } = await lines.next();
    assert.ok(!done, 'the Unreal harness stopped');
    return JSON.parse(value);
  };
  const { port, token } = await read();
  return {
    port,
    token,
    ask: async (cmd) => {
      proc.stdin.write(JSON.stringify(cmd) + '\n');
      return read();
    },
    stop: () => proc.stdin.end(),
  };
}

async function testTrunkCollision(client, link, made) {
  const tree = await client.callTool('jforge_create_asset', {
    mode: 'tree', preset: 'Pine', name: 'Forest Pine', seed: 123,
    params: { lodCount: 2, tTrunkRad: 0.334, tFlare: 1.6, tTaper: 1, tSegs: 12, unreal: { foliage: true } },
  });
  const send = async (unreal) => {
    const [name] = (await client.callTool('jforge_send_to_editor', { ...link, unreal })).imported;
    const { assets } = await made();
    const base = '/Game/jForge/' + name + '/';
    return { mesh: assets[base + 'SM_' + name], foliage: assets[base + 'FT_' + name] };
  };
  const original = await send();
  assert.equal(original.mesh.collision.sphyl_elems.length, 6);

  // Select the preset in the same control that schedules the asset autosave.
  const page = js => client._getHeadless().cdp.evaluate(js);
  await page('document.querySelector("#menuExport [data-k=bridges]").click()');
  await page(`(() => {
    const select = document.querySelector('[data-bridge=unreal] option[value=trunk]').parentElement;
    select.value = 'trunk';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  for (let i = 0; ; i++) {
    const state = await client.callTool('jforge_get_state');
    if (state.asset.saveState === 'saved' && state.params.unreal.collision === 'trunk') break;
    if (i >= 50) assert.fail('timeout waiting for the trunk preset autosave');
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  const { mesh, foliage } = await send();
  assert.equal(mesh.trace, 'CollisionTraceFlag.CTF_USE_SIMPLE_AS_COMPLEX');
  assert.equal(foliage.body.collision_profile_name, 'BlockAll');
  assert.equal(foliage.body.collision_enabled, 'CollisionEnabled.QUERY_AND_PHYSICS');
  assert.equal(mesh.collision.sphyl_elems.length, 1);
  const cap = mesh.collision.sphyl_elems[0];
  assert.ok(Math.abs(cap.radius - 33.4) < 0.01, 'radius in cm excludes the root flare');
  assert.ok(Math.abs(cap.center[2] - cap.length / 2 - cap.radius) < 0.01, 'rounded base touches ground');
  assert.ok(cap.length > 180 && cap.rotation[0] === 0 && cap.rotation[1] === 0);
  // A 34 cm radius player sweeping past this upright capsule at ground level.
  const blocked = offset => Math.hypot(offset - cap.center[0], cap.center[1]) < cap.radius + 34;
  assert.ok(blocked(0) && blocked(65) && !blocked(75), 'blocks at the trunk and clears under the boughs');

  await client.close();
  await client.callTool('jforge_load_asset', { id: tree.id });
  assert.equal((await client.callTool('jforge_get_state')).params.unreal.collision, 'trunk');
  assert.deepEqual(await send(), { mesh, foliage }, 'reload and resend keep one identical capsule');
  assert.deepEqual(await send({ collision: 'capsule', foliage: false }), original, 'also restore an existing brush type');
}

async function testUnrealTextures() {
  process.stdout.write('[10/10] Testing Unreal textures, meshes, trunk collision and foliage layers...\n');
  const dataDir = path.join(tmpDir, 'unreal-data');
  const ue = await startUnrealHarness(path.join(tmpDir, 'ue-saved'));
  const client = new JForgeClient({ mode: 'headless', dataDir });
  const link = { target: 'unreal', port: ue.port, token: ue.token };
  const send = (more) => client.callTool('jforge_send_to_editor', { ...link, textureSize: 64, ...more });
  const zipOf = async (more) => {
    const out = path.join(tmpDir, 'tex.zip');
    await client.callTool('jforge_export', { format: 'texture_pack', textureSize: 64, outPath: out, ...more });
    return readZip(fs.readFileSync(out));
  };
  const fileOf = async (asset) => pixels(Buffer.from((await ue.ask({ cmd: 'file', asset })).data, 'base64'));
  const made = async () => {
    const st = await ue.ask({ cmd: 'state' });
    assert.deepEqual(st.log.error, [], 'plugin errors ' + JSON.stringify(st.log.error));
    return st;
  };
  try {
    /** A small graph whose normal map passes through a blur and a transform on its way out. */
    const graph = (invertY) => ({
      nodes: [
        { id: 'h', type: 'textureNode', position: { x: 0, y: 0 }, data: { nodeType: 'brick', params: {} } },
        { id: 'n', type: 'textureNode', position: { x: 1, y: 0 }, data: { nodeType: 'normal', params: { invertY } } },
        { id: 'b', type: 'textureNode', position: { x: 2, y: 0 }, data: { nodeType: 'blur', params: {} } },
        { id: 't', type: 'textureNode', position: { x: 3, y: 0 }, data: { nodeType: 'transform', params: {} } },
        { id: 'o', type: 'textureNode', position: { x: 4, y: 0 }, data: { nodeType: 'output', params: {} } },
      ],
      edges: [
        ['h', 'n', 'in'],
        ['n', 'b', 'in'],
        ['b', 't', 'in'],
        ['t', 'o', 'normal'],
        ['h', 'o', 'albedo'],
        ['h', 'o', 'height'],
      ].map(([source, target, targetHandle], i) => ({ id: 'e' + i, source, sourceHandle: 'out', target, targetHandle })),
    });
    const gl = await client.callTool('jforge_create_texture', { name: 'Smoke Wall', tileSize: 3, ...graph('no') });
    const dx = await client.callTool('jforge_create_texture', { name: 'Smoke Wall DX', ...graph('yes') });

    // An older plugin would swallow a texture zip: ask for an update instead
    const old = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' });
      res.end(JSON.stringify({ ok: true, name: 'jforge-unreal', version: 1, auth: true }));
    });
    await new Promise((resolve) => old.listen(0, '127.0.0.1', resolve));
    await assert.rejects(send({ textureId: gl.id, port: old.address().port }), /update the plugin/i);
    old.close();
    await assert.rejects(send({ textureId: gl.id, token: 'wrong' }), /token/i);

    const res = await send({ textureId: gl.id });
    assert.deepEqual(res.imported, ['Smoke_Wall']);
    assert.deepEqual(res.textures.normal, { from: 'opengl', traced: 'opengl', assumed: false });
    assert.equal(res.textures.tileSize, 3);
    let st = await made();
    const dir = '/Game/jForge/Smoke_Wall';
    const master = '/Game/jForge/Materials/M_jForge_Surface';
    const settings = (name) => {
      const a = st.assets[`${dir}/${name}`];
      return [a.compression_settings, a.srgb, a.width];
    };
    assert.deepEqual(settings('T_Smoke_Wall_BC'), ['TC_DEFAULT', true, 64]);
    assert.deepEqual(settings('T_Smoke_Wall_N'), ['TC_NORMALMAP', false, 64]);
    assert.deepEqual(settings('T_Smoke_Wall_ORM'), ['TC_MASKS', false, 64]);
    assert.deepEqual(settings('T_Smoke_Wall_H'), ['TC_GRAYSCALE', false, 64]);
    assert.equal(st.assets[master].compiled, true);
    assert.deepEqual(st.assets[master].parameters, [
      'BaseColor', 'Normal', 'NormalStrength', 'ORM', 'RoughnessScale', 'TileSize', 'Tint', 'UseVertexColor',
    ]);
    assert.deepEqual(st.assets[master].outputs, {
      MP_BASE_COLOR: 'UseVertexColor.',
      MP_NORMAL: 'Multiply.',
      MP_ROUGHNESS: 'Multiply.',
      MP_AMBIENT_OCCLUSION: 'ORM.R',
      MP_METALLIC: 'ORM.B',
    });
    const mi = `${dir}/MI_Smoke_Wall`;
    assert.equal(st.assets[mi].parent, master);
    assert.deepEqual(st.assets[mi].textures, {
      BaseColor: `${dir}/T_Smoke_Wall_BC`,
      Normal: `${dir}/T_Smoke_Wall_N`,
      ORM: `${dir}/T_Smoke_Wall_ORM`,
    });
    assert.deepEqual(st.assets[mi].scalars, { TileSize: 3 });

    // OpenGL in the graph: green is flipped once. ORM is AO, roughness, metalness.
    const plain = await zipOf({ textureId: gl.id });
    assert.deepEqual(Object.keys(plain), ['albedo.png', 'normal.png', 'roughness.png', 'ao.png', 'height.png'], 'zip names as before');
    const source = pixels(plain['normal.png']);
    const sent = await fileOf(`${dir}/T_Smoke_Wall_N`);
    assert.ok(channel(source, 1).some((v) => v < 110 || v > 145), 'the test normal map has slopes');
    assert.deepEqual(channel(sent, 1), Buffer.from(channel(source, 1).map((v) => 255 - v)));
    assert.deepEqual(channel(sent, 0), channel(source, 0));
    const orm = await fileOf(`${dir}/T_Smoke_Wall_ORM`);
    assert.deepEqual(channel(orm, 0), channel(pixels(plain['ao.png']), 0));
    assert.deepEqual(channel(orm, 1), channel(pixels(plain['roughness.png']), 1));
    assert.ok(channel(orm, 2).every((v) => v === 0));

    // DirectX in the graph: traced through blur and transform, and not flipped again
    const resDx = await send({ textureId: dx.id });
    assert.deepEqual(resDx.textures.normal, { from: 'directx', traced: 'directx', assumed: false });
    await made();
    assert.deepEqual(channel(await fileOf('/Game/jForge/Smoke_Wall_DX/T_Smoke_Wall_DX_N'), 1), channel(pixels((await zipOf({ textureId: dx.id }))['normal.png']), 1));

    // Sent again: updated in place, edits kept, the master left alone
    await ue.ask({ cmd: 'edit', asset: mi, vector: 'Tint', value: [1, 0.5, 0.5, 1] });
    await ue.ask({ cmd: 'edit', asset: mi, scalar: 'RoughnessScale', value: 0.4 });
    await ue.ask({ cmd: 'edit', asset: mi, scalar: 'TileSize', value: 7 });
    const before = await made();
    await send({ textureId: gl.id });
    st = await made();
    assert.ok(st.imports.length > before.imports.length, 'imported again');
    assert.deepEqual(st.created, before.created, 'nothing new was made');
    assert.equal(st.assets[master].edits, before.assets[master].edits);
    assert.deepEqual(st.assets[mi].vectors, { Tint: [1, 0.5, 0.5, 1] });
    assert.deepEqual(st.assets[mi].scalars, { TileSize: 7, RoughnessScale: 0.4 }, 'a TileSize typed in Unreal stays');
    await send({ textureId: gl.id, tileSize: 4 });
    st = await made();
    assert.equal(st.assets[mi].scalars.TileSize, 4, 'a new size in jForge wins');
    assert.equal(st.assets[mi].scalars.RoughnessScale, 0.4);
    const listed = await client.callTool('jforge_list_library', {});
    assert.equal(listed.textures.find((t) => t.id === gl.id).tileSize, 4, 'saved with the texture');

    // Recoloured normals cannot be traced: OpenGL is assumed, and can be overridden
    const odd = graph('yes');
    odd.nodes.push({ id: 'c', type: 'textureNode', position: { x: 2, y: 1 }, data: { nodeType: 'levels', params: {} } });
    odd.edges.find((e) => e.target === 'o' && e.targetHandle === 'normal').source = 'c';
    odd.edges.push({ id: 'ec', source: 't', sourceHandle: 'out', target: 'c', targetHandle: 'in' });
    const unk = await client.callTool('jforge_create_texture', { name: 'Smoke Odd', ...odd });
    assert.deepEqual((await send({ textureId: unk.id })).textures.normal, { from: 'opengl', traced: 'unknown', assumed: true });
    assert.deepEqual((await send({ textureId: unk.id, graphNormal: 'directx' })).textures.normal, { from: 'directx', traced: 'unknown', assumed: false });
    assert.deepEqual((await send({ textureId: unk.id })).textures.normal.from, 'directx', 'the override is remembered');

    // Zip options: pattern, ORM, DirectX
    const packed = await zipOf({ textureId: gl.id, namePattern: 'TX_{name}_{map}', orm: true, normalFormat: 'directx' });
    assert.deepEqual(Object.keys(packed), ['TX_Smoke_Wall_BC.png', 'TX_Smoke_Wall_N.png', 'TX_Smoke_Wall_ORM.png', 'TX_Smoke_Wall_H.png']);
    assert.deepEqual(channel(pixels(packed['TX_Smoke_Wall_N.png']), 1), channel(sent, 1));

    // The open Studio PBR graph, with its metalness
    await client.callTool('jforge_set_geo_graph', { template: 'Oak Bark Material', nodeParams: { pbr_material: { metalness: 1 } } });
    await client.callTool('jforge_set_params', { name: 'Studio Bark', save: false });
    const studio = await send({ textures: true });
    assert.deepEqual(studio.imported, ['Studio_Bark']);
    assert.equal(studio.textures.normal.traced, 'opengl');
    st = await made();
    assert.equal(st.assets['/Game/jForge/Studio_Bark/MI_Studio_Bark'].scalars.TileSize, 2, 'default size');
    const studioOrm = await fileOf('/Game/jForge/Studio_Bark/T_Studio_Bark_ORM');
    assert.ok(channel(studioOrm, 2).every((v) => v === 255), 'metalness in blue');
    assert.equal(new Set(channel(studioOrm, 1)).size, 1, 'no roughness map: the material\'s own value');
    const studioZip = await zipOf({});
    assert.ok(Object.keys(studioZip).includes('Studio Bark_albedo.png'), 'Studio zip names as before');

    // Meshes go as they always did
    await client.callTool('jforge_create_asset', { mode: 'rock', preset: 'Boulder', name: 'Smoke Rock', params: { lodCount: 3 } });
    const mesh = await client.callTool('jforge_send_to_editor', link);
    st = await made();
    const sm = st.assets[`/Game/jForge/${mesh.imported[0]}/SM_${mesh.imported[0]}`];
    assert.equal(sm.class, 'StaticMesh');
    assert.equal(sm.lods.length, 3);

    assert.equal(sm.collision, 'convex');
    assert.equal(Object.keys(sm.materials).length, new Set(sm.sections.flat()).size, 'no unused rock slots');
    assert.ok(sm.sections.every(row => row.every(slot => sm.sections[0].includes(slot))), 'rock slots shared across LODs');

    {
      // End-to-end mesh sends through the paired Python receiver.
      await client.callTool('jforge_create_asset', {mode:'tree',preset:'Palm',name:'Wind Palm',seed:123,params:{lodCount:2}});
      const batch = { ...link, unreal: {variants:4, wind:true, collision:'box', nanite:true, foliage:true, screen:[0.18]} };
      const sent = await client.callTool('jforge_send_to_editor', batch);
      assert.equal(new Set(sent.imported).size,4);
      st = await made();
      const master = '/Game/jForge/Materials/M_jForge_Foliage';
      assert.ok(st.assets[master].outputs.MP_WORLD_POSITION_OFFSET);
      assert.ok(st.assets[master].outputs.MP_SUBSURFACE_COLOR);
      assert.deepEqual(st.assets['/Game/jForge/Materials/MPC_jForge_Wind'].parameters,['Strength','Speed','Direction']);
      const first = sent.imported[0];
      const base = '/Game/jForge/'+first+'/';
      const palm = st.assets[base+'SM_'+first];
      assert.deepEqual(palm.screen,[1,0.18]);
      assert.ok(palm.collision.box_elems.length>1);
      assert.equal(palm.nanite.preserve_area,true);
      assert.equal(st.assets[base+'FT_'+first].mesh,base+'SM_'+first);
      const checkWind = mesh => {
        assert.equal(Object.keys(mesh.materials).length, new Set(mesh.sections.flat()).size);
        for (const slot of mesh.sections.flat()) {
          const material = st.assets[mesh.materials[slot]];
          assert.ok(material && [master, master+'_Card'].includes(material.parent), 'wind on every section');
        }
      };
      checkWind(palm);
      const mi = palm.materials[0];
      assert.equal(st.assets[mi].parent,master);
      await ue.ask({cmd:'edit',asset:mi,scalar:'WindAmplitude',value:13});
      await ue.ask({cmd:'edit',asset:mi,vector:'SeasonTint',value:[1,0.4,0.1,1]});
      await client.callTool('jforge_send_to_editor',batch);
      st = await made();
      checkWind(st.assets[base+'SM_'+first]);
      assert.deepEqual(st.assets[base+'SM_'+first].sections, palm.sections);
      assert.equal(st.assets[mi].scalars.WindAmplitude,13);
      assert.deepEqual(st.assets[mi].vectors.SeasonTint,[1,0.4,0.1,1]);
      assert.equal(st.created.filter(x=>x===master).length,1);
      assert.equal((await client.callTool('jforge_get_state',{})).params.seed,123);
      await testTrunkCollision(client, link, made);
      await client.callTool('jforge_create_asset',{mode:'grass',preset:'Orchard grass',name:'Low grass',params:{lodCount:1}});
      const grassId = (await client.callTool('jforge_send_to_editor',link)).imported[0];
      st = await made();
      const grass = st.assets['/Game/jForge/'+grassId+'/SM_'+grassId];
      assert.deepEqual(grass.collision,{});
      assert.ok(Object.values(grass.shadows).every(x=>!x));
      assert.equal(grass.trace, 'CollisionTraceFlag.CTF_USE_DEFAULT');
      await client.callTool('jforge_send_to_editor', {...link, unreal:{collision:'disabled'}});
      const disabled = (await made()).assets['/Game/jForge/'+grassId+'/SM_'+grassId];
      assert.deepEqual(disabled.collision, {});
      assert.equal(disabled.trace, 'CollisionTraceFlag.CTF_USE_SIMPLE_AS_COMPLEX');

      const cardPath = path.join(tmpDir,'plumes.glb');
      fs.writeFileSync(cardPath, makeCardKitGlb());
      const kit = await client.callTool('jforge_load_kit',{path:cardPath});
      assert.ok(!kit.warnings?.length);
      await client.callTool('jforge_create_asset',{mode:'grass',preset:'Reed bed',name:'Plumes',params:{kit:kit.id,lodCount:3}});
      const zip = path.join(tmpDir,'plumes.zip');
      await client.callTool('jforge_export',{format:'lod_bundle',outPath:zip});
      const files = Object.entries(readZip(fs.readFileSync(zip))).filter(([key]) => key.endsWith('.glb'));
      assert.equal(files.length,1);
      for (const [,file] of files) {
        const doc = glbJson(file);
        assert.equal(doc.scenes.length,3);
        const slots = i => {
          const n = doc.nodes[i];
          return [...(n.children || []).flatMap(slots), ...(doc.meshes[n.mesh]?.primitives || []).map(p=>p.material)];
        };
        for (const scene of doc.scenes) assert.deepEqual(scene.nodes.flatMap(slots).sort(),[0,1]);
        assert.equal(doc.materials.length,2);
        assert.equal(new Set(doc.materials.map(m=>m.name)).size,2);
        const card = doc.materials.find(m=>m.alphaMode==='MASK');
        assert.equal(card.alphaCutoff,.67);
        assert.equal(card.doubleSided,true);
        assert.deepEqual(card.emissiveFactor,[.2,.1,0]);
        assert.deepEqual(card.pbrMetallicRoughness.baseColorFactor,[.4,.8,.5,1]);
        const opaque = doc.materials.find(m=>m!==card);
        assert.ok(!opaque.doubleSided);
        const image = m=>doc.textures[m.pbrMetallicRoughness.baseColorTexture.index].source;
        assert.notEqual(image(card),image(opaque));
        const view = doc.bufferViews[doc.images[image(card)].bufferView];
        const start = 28+file.readUInt32LE(12)+(view.byteOffset || 0);
        const {rgba} = readPng(file.subarray(start,start+view.byteLength));
        assert.ok(rgba.some((v,i)=>i%4===3 && !v) && rgba.some((v,i)=>i%4===3 && v===255));
      }
      const reeds = (await client.callTool('jforge_send_to_editor',link)).imported[0];
      st = await made();
      const meshPath = '/Game/jForge/'+reeds+'/SM_'+reeds;
      checkWind(st.assets[meshPath]);
      assert.deepEqual(st.assets[meshPath].sections, [[0, 1], [0, 1], [0, 1]]);
      const instances = Object.values(st.assets[meshPath].materials).map(id=>st.assets[id]);
      assert.equal(instances.length,2);
      const plume = instances.find(m=>m.parent===master+'_Card');
      assert.equal(plume.scalars.AlphaCutoff,0.67);
      assert.deepEqual(plume.vectors.Emission,[0.2,0.1,0,1]);
      assert.ok(st.assets[plume.parent].outputs.MP_OPACITY_MASK);
      assert.notEqual(instances[0].textures.BaseColor,instances[1].textures.BaseColor);

      await client.callTool('jforge_set_geo_graph',{template:'Forest Scene'});
      const forest = { ...link, unreal: { collision: 'trunk' } };
      await client.callTool('jforge_send_to_editor',forest);
      st = await made();
      const layers = state => Object.entries(state.assets).filter(([id])=>id.includes('/FT_Scene_')).map(([,a])=>a.instances.length);
      assert.ok(layers(st).some(n=>n>1),'biome instances');
      const types = Object.entries(st.assets).filter(([id]) => id.includes('/FT_Scene_')).map(([,ft]) => ft);
      const trees = types.filter(ft => ft.body.collision_profile_name === 'BlockAll');
      assert.equal(trees.length, 2, 'only oak and birch block in the forest');
      for (const ft of trees) assert.equal(st.assets[ft.mesh].collision.sphyl_elems.length, 1);
      assert.ok(types.some(ft => st.assets[ft.mesh].collision === 'convex'), 'rocks retain convex collision');
      await client.callTool('jforge_send_to_editor',forest);
      assert.deepEqual(layers(await made()),layers(st),'resending the biome replaces its layers');


    }
    // The plugin still refuses other files and paths that climb out
    for (const name of ['A/run.py', '../A/x.png']) {
      const zip = makeZipNode(name);
      const r = await fetch(`http://127.0.0.1:${ue.port}/import`, { method: 'POST', headers: { 'X-JForge-Token': ue.token }, body: zip });
      assert.equal(r.status, 400, name);
    }

    // From the command line
    await client.close();
    const cli = (...args) =>
      JSON.parse(execFileSync(process.execPath, [cliBin, '--mode', 'headless', '--data-dir', dataDir, ...args], { encoding: 'utf8', timeout: 90000 }));
    const sentCli = cli('send', '--target', 'unreal', '--port', String(ue.port), '--token', ue.token, '--texture-id', dx.id, '--texture-size', '32', '--tile-size', '1.5', '--no-height', '--name-pattern', '{name}_{map}');
    assert.deepEqual(sentCli.textures.files, ['Smoke_Wall_DX_BC.png', 'Smoke_Wall_DX_N.png', 'Smoke_Wall_DX_ORM.png']);
    assert.equal((await made()).assets['/Game/jForge/Smoke_Wall_DX/MI_Smoke_Wall_DX'].scalars.TileSize, 1.5);
  } finally {
    ue.stop();
    await client.close();
  }
}

/** A one-file stored zip, enough to probe the plugin's path checks. */
function makeZipNode(name) {
  const n = Buffer.from(name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(n.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(n.length, 28);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(46 + n.length, 12);
  end.writeUInt32LE(30 + n.length, 16);
  return Buffer.concat([local, n, central, n, end]);
}

async function run() {
  try {
    await testDesktopDiscoveryAndFallback();
    await testHeadlessBackend();
    await testMcpServer();
    testCli();
    await testPlantKit();
    await testRiverRocks();
    await testKitPlants();
    await testKitUi();
    await testPlanks();
    await testUnrealTextures();
    process.stdout.write('All agent smoke tests passed!\n');
  } finally {
    // (the browser may still be writing its profile for a moment after closing)
    fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

run().catch((err) => {
  process.stderr.write(`Smoke test failed: ${err?.stack || err}\n`);
  process.exit(1);
});
