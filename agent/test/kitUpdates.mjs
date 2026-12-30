// Run after npm run build with Chrome or Chromium available.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TOOLS } from '../src/tools.mjs';
import { JForgeClient } from '../src/client.mjs';
import { makeGardenKitGlb, Shape, writeGlb } from './kitFixture.mjs';

const root = mkdtempSync(join(tmpdir(), 'jforge-kit-updates-'));
const client = new JForgeClient({ mode: 'headless', dataDir: join(root, 'profile') });
const call = (name, args) => client.callTool('jforge_' + name, args);
const create = (mode, preset, params) => call('create_asset', { mode, preset, params, seed: 5, save: false });
const load = (name, data, roles) => {
  const path = join(root, name + '.glb');
  writeFileSync(path, data);
  return call('load_kit', { path, roles });
};

async function exportModel() {
  const outPath = join(root, 'test.glb');
  const result = await call('export', { format: 'glb', outPath });
  const file = readFileSync(outPath);
  assert.equal(result.mimeType, 'model/gltf-binary');
  assert.equal(file.toString('ascii', 0, 4), 'glTF');
  assert.equal(file.readUInt32LE(8), file.length);
  const end = 20 + file.readUInt32LE(12);
  const json = JSON.parse(file.subarray(20, end).toString('utf8'));
  const part = name => json.meshes[json.nodes.find(n => n.name === name).mesh].primitives[0];
  const positions = name => {
    const acc = json.accessors[part(name).attributes.POSITION];
    const view = json.bufferViews[acc.bufferView];
    const base = end + 8 + (view.byteOffset || 0) + (acc.byteOffset || 0);
    return Array.from({ length: acc.count }, (_, i) =>
      [0, 1, 2].map(k => file.readFloatLE(base + i * (view.byteStride || 12) + k * 4)));
  };
  return { file, json, part, positions };
}

// A smooth quad exported as two triangles with duplicated corners.
function leaf(length) {
  const a = [0, 0, -.05], b = [0, 0, .05], c = [length, 0, .05], d = [length, 0, -.05];
  return new Shape().tri(a, b, c, 'light').tri(a, c, d, 'light');
}
const palm = length => writeGlb([
  { name: 'SM_Palm_Frond_A', shape: leaf(1) },
  { name: 'MyPiece', shape: leaf(length) },
  { name: 'SM_Trunk', shape: new Shape().ball([0, .4, 0], [.2, .4, .2], 6, 3, 'bark') },
]);

try {
  const original = await load('Plants', palm(1), { MyPiece: 'frond' });
  await create('tree', 'Palm', {
    kit: 'Plants', tBend: 0, tWobbleAmt: 0, tTrunkGnarl: 0, tTrunkSpread: 0,
    tFronds: 7, kitDensity: 2, tFrondDroop: 0, kitSingleLayer: true, lodCount: 3,
  });
  const first = await exportModel();
  const updated = await load('plants', palm(.25));
  assert.equal(updated.id, original.id);
  assert.equal(updated.pieces.find(p => p.name === 'MyPiece').role, 'frond');
  assert.equal((await call('list_kits')).kits.length, 1);
  assert.equal((await call('get_state')).params.kit, updated.id);
  const second = await exportModel();
  assert.notDeepEqual(first.file, second.file, 'an edited kit redraws the existing asset');
  assert.equal((await call('get_state')).params.lodCount, 3);
  assert.equal((await load('Plants', palm(.25))).id, original.id);
  await assert.rejects(load('Plants', Buffer.from('broken')));
  assert.deepEqual((await exportModel()).file, second.file, 'bad replacement must preserve the kit');
  const bundle = await call('export', { format: 'lod_bundle', outPath: join(root, 'lods.zip') });
  assert.equal(bundle.meta.tris.length, 3);

  // The straight trunk has a vertical axis. Ignore the nearly horizontal lips.
  const trunk = second.positions('KitTrunk');
  let sides = 0, outward = 0;
  for (let i = 0; i < trunk.length; i += 3) {
    const [a,b,c] = trunk.slice(i, i + 3);
    const [x,y,z] = b.map((v,k) => v - a[k]);
    const [u,v,w] = c.map((v,k) => v - a[k]);
    const nx = y*w-z*v, ny = z*u-x*w, nz = x*v-y*u;
    if (Math.hypot(nx,nz) <= Math.abs(ny)) continue;
    sides++;
    if (nx * (a[0]+b[0]+c[0]) + nz * (a[2]+b[2]+c[2]) > 0) outward++;
  }
  assert.ok(sides > 20 && outward / sides > .95, 'outward palm sides ' + outward + '/' + sides);
  const fronds = second.positions('KitFronds');
  assert.equal(fronds.length, 7*4, 'kit frond count should override legacy density');
  assert.ok(second.positions('KitHearts').length > 0, 'missing generated palm heart');
  const dim = (i,j) => Math.hypot(...fronds[i].map((x,k) => x - fronds[j][k]));
  assert.equal(fronds.length * 1.5, second.json.accessors[second.part('KitFronds').indices].count);
  const lengths = [dim(0, 3), dim(4, 7)].sort((a, b) => a - b);
  assert.ok(Math.abs(lengths[1] / lengths[0] - 4) < .1, 'relative frond lengths ' + lengths);

  // The short, square whole plant must stay flat. Only the long fronds bend.
  const square = new Shape()
    .tri([-.1,0,-.1], [-.1,0,.1], [.1,0,.1], 'dark')
    .tri([-.1,0,-.1], [.1,0,.1], [.1,0,-.1], 'dark');
  const mixed = await load('Ferns', writeGlb([
    { name: 'SM_Fern_A', shape: leaf(.7) }, { name: 'SM_Fern_B', shape: square },
  ]));
  await create('grass', 'Fern patch', { kit: mixed.id, kitSingleLayer: true, kitRadius: 4, kitTufts: 20 });
  const points = (await exportModel()).positions('KitFerns');
  const length = (i,j) => Math.hypot(...points[i].map((x,k) => x - points[j][k]));
  let whole = 0;
  for (let i = 0; i < points.length; i += 4) {
    if (length(i,i+3) > 2 * length(i,i+1)) continue;
    assert.ok(points.slice(i, i+4).every(p => Math.abs(p[1]) < 1e-5), 'whole fern bent into a frond');
    whole++;
  }
  assert.ok(whole > 0 && whole * 4 < points.length, 'both fern pieces used');

  const { id } = await load('Garden', makeGardenKitGlb());
  for (const [mode, preset] of [['bush','Shrub'], ['bush','Boxwood hedge'], ['grass','Fern patch'], ['grass','Orchard grass']]) {
    const base = await create(mode, preset, { kit: id, kitTufts: 90, kitRadius: 2, kitLength: 5 });
    assert.equal((await call('get_state')).params.kitTriangleTarget, 4000, preset);
    assert.ok(base.stats.tris > 0 && base.stats.tris <= 4000, preset);
    const limited = await call('set_params', { params: { kitTriangleTarget: 1000, kitSingleLayer: true }, save: false });
    assert.ok(limited.stats.tris > 0 && limited.stats.tris <= 1000, preset + ' limited');
    assert.ok((await exportModel()).json.materials.every(m => m.doubleSided), preset + ' two-sided');
    console.log(preset, base.stats.tris, limited.stats.tris);
  }

  // Drive the real inspector with an imported alpha cutout and exercise agent assignment.
  const page = js => client._getHeadless().cdp.evaluate(js,180000);
  await call('create_asset',{mode:'bush',preset:'Shrub',style:'lowpoly',params:{kit:''},save:false});
  const src = await page(`(()=>{
    const c=document.createElement('canvas');
    c.width=c.height=64;
    const x=c.getContext('2d');
    x.fillStyle='green';
    x.fillRect(8,4,48,56);
    return c.toDataURL();
  })()`);
  const nodes=[{id:'i',type:'textureNode',position:{x:0,y:0},data:{nodeType:'image',params:{src,fit:'stretch'}}},
    {id:'o',type:'textureNode',position:{x:100,y:0},data:{nodeType:'output',params:{}}}];
  const edges=[{id:'one',source:'i',sourceHandle:'out',target:'o',targetHandle:'albedo'}];
  const cutout=await call('create_texture',{nodes,edges,applyTo:'leaf',tileSize:128});
  assert.match(cutout.warning,/transparent/);
  const switched = await page(`(async()=>{
    for(let i=0;i<60;i++){
      const button=[...document.querySelectorAll('button')].find(e=>e.textContent.includes('Switch to image cards'));
      if (button) { button.click(); return true; }
      await new Promise(resolve=>setTimeout(resolve,50));
    }
    return false;
  })()`);
  assert.equal(switched,true);
  assert.deepEqual(await page('[window.__ff.P.style,window.__ff.P.bCardShape,window.__ff.P.clumpOn]'),['cards','dome',false]);
  assert.ok(TOOLS.find(t=>t.name==='jforge_create_texture').inputSchema.properties.applyTo.enum.includes('clump'));
  assert.equal((await call('create_texture',{nodes,edges,applyTo:'clump',tileSize:128})).appliedTo,'clump');
  console.log('Kit updates and GLB checks passed');
} finally {
  await client.close();
  rmSync(root, { recursive: true, force: true, maxRetries: 5 });
}
