import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JForgeClient } from '../src/client.mjs';
import { makeKitGlb } from './kitFixture.mjs';

function measure(kit) {
  const { P, P0, PRESETS, BUSH_PRESETS, GRASS_PRESETS, buildObject } = window.__ff;
  const previous = structuredClone(P);
  function plant(name, style, params = {}, lod = 0) {
    const mode = PRESETS[name] ? 'tree' : BUSH_PRESETS[name] ? 'bush' : 'grass';
    const preset = PRESETS[name] || BUSH_PRESETS[name] || GRASS_PRESETS[name];
    if (!preset) throw Error(name);
    Object.assign(P, structuredClone(P0), preset, { mode, style, seed: 4, kit: '', tSolidTex: false }, params);
    const group = buildObject(lod);
    let tris = 0,
      double = false;
    const names = [];
    group.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const pos = mesh.geometry.attributes.position;
      if (!pos.array.every(Number.isFinite)) throw Error('Invalid vertex for ' + name);
      tris += (mesh.geometry.index?.count ?? pos.count) / 3;
      double ||= mesh.material.side === 2;
      names.push(mesh.name);
      mesh.geometry.dispose();
    });
    if (!tris) throw Error('Empty ' + name);
    return { tris, double, names };
  }
  try {
    const forms = [],
      trees = [];
    for (const style of ['stylized', 'lowpoly']) {
      const counts = {};
      for (const name of ['Boxwood hedge', 'Boxwood corner', 'Boxwood end', 'Fern mound', 'Tall reeds', 'Willow', 'Palm']) {
        counts[name] = plant(name, style);
      }
      counts.dry = plant('Willow', style, { tWeep: 0 });
      counts.bare = plant('Palm', style, { tFruit: 0 });
      forms.push(counts);
    }
    for (const name of ['Maple', 'Spruce / Fir', 'Apricot']) {
      const tree = (target, lod = 0, single = false) =>
        plant(name, 'stylized', { kit, kitTriangleTarget: target, kitSingleLayer: single }, lod);
      trees.push({
        name,
        small: tree(5000).tris,
        full: tree(200000).tris,
        lods: [0, 1, 2].map((l) => tree(12000, l).tris),
        single: tree(12000, 0, true).double,
      });
    }
    return { forms, trees };
  } finally {
    Object.assign(P, previous);
  }
}
const root = mkdtempSync(join(tmpdir(), 'jforge-solid-'));
const client = new JForgeClient({ mode: 'headless', dataDir: join(root, 'profile') });
try {
  const path = join(root, 'kit.glb');
  writeFileSync(path, makeKitGlb());
  const { id } = await client.callTool('jforge_load_kit', { path });
  const result = await client._getHeadless().cdp.evaluate('(' + measure.toString() + ')(' + JSON.stringify(id) + ')', 120000);
  console.table(result.trees);
  for (const form of result.forms) {
    assert.ok(form.Willow.tris > form.dry.tris);
    assert.ok(form.Palm.tris > form.bare.tris);
    assert.ok(form['Boxwood corner'].tris > form['Boxwood hedge'].tris);
    assert.ok(form['Fern mound'].names.includes('FernFronds'));
    assert.ok(form['Tall reeds'].names.includes('ReedHeads'));
  }
  for (const { name, lods, full, single, small } of result.trees) {
    assert.ok(single && lods[0] > lods[1] && lods[1] > lods[2], name);
    assert.ok(lods[0] <= 12000 && lods[0] <= full && small <= 5000, name);
  }
  await client.callTool('jforge_create_asset', {
    mode: 'tree',
    preset: 'Spruce / Fir',
    seed: 4,
    style: 'stylized',
    params: { kit: id, kitSingleLayer: true, kitTriangleTarget: 5000, lodCount: 1 },
    save: false,
  });
  const outPath = join(root, 'single.glb');
  await client.callTool('jforge_export', { format: 'glb', outPath });
  const glb = readFileSync(outPath);
  const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8'));
  assert.equal(json.materials.length, 2, 'one atlas material each for wood and crown');
  for (const node of json.nodes.filter((n) => n.mesh !== undefined)) {
    const primitive = json.meshes[node.mesh].primitives[0];
    assert.equal(!!json.materials[primitive.material].doubleSided, node.name !== 'KitTrunk', node.name);
  }
  console.log('Solid plant checks passed');
} finally {
  await client.close();
  rmSync(root, { recursive: true, force: true });
}
