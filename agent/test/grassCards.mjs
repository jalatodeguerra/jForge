// Run after npm run build, using the same headless Chromium session as the CLI.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JForgeClient } from '../src/client.mjs';

async function measure() {
  const { P, state, buildObject, setSheet, exportFiles } = window.__ff;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  async function load(count, size = 1024) {
    canvas.width = canvas.height = size;
    ctx.fillStyle = '#45842a';
    for (let i=0; i<count; i++)
      ctx.fillRect(18 + (i%4)*256, 27 + Math.floor(i/4)*512, 220, 458);
    const img = new Image();
    img.src = canvas.toDataURL();
    await img.decode();
    await setSheet(img, 'Test sheet', 'grass');
    const a = state.atlas.grass;
    return [a.pieces.length, a.W, a.H, a.pieces[0].x1-a.pieces[0].x0];
  }
  async function sizes() {
    // Read the PNG headers embedded in the exported GLBs, not the source canvas.
    return (await exportFiles()).map(({data,name})=>{
      const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
      const n = view.getUint32(12,true);
      const doc = JSON.parse(new TextDecoder().decode(data.subarray(20,20+n)));
      if (!doc.materials) throw new Error('Empty grass export at ' + name);
      const mat = doc.materials.find(m=>m.name==='GrassCard');
      const tex = doc.textures[mat.pbrMetallicRoughness.baseColorTexture.index];
      const img = doc.images[tex.source];
      const offset = n + 28 + (doc.bufferViews[img.bufferView].byteOffset || 0);
      if (view.getUint32(offset)!==0x89504e47) throw new Error('Expected PNG');
      return [view.getUint32(offset+16),view.getUint32(offset+20)];
    });
  }
  const five = await load(5);
  const fiveLods = await sizes();
  const eight = await load(8);
  const eightLods = await sizes();
  const label = document.querySelector('[data-grass-size]')?.textContent;
  Object.assign(P,{ lodCount:1, split:false });
  await load(1,1000);
  const rounded = await sizes();
  P.texMax = 512;
  const capped = await sizes();
  Object.assign(P,{texMax:2048,texPOT:false});
  const native = await sizes();

  function cards() {
    const mesh = buildObject(0).children.find(m=>m.isMesh && m.name==='Grass');
    const attr = mesh.geometry.attributes;
    const points = [];
    for (let i=0; i<attr.position.count; i+=4) {
      const centre = j => [0,1,2].map(k=>(attr.position.getComponent(j,k)+attr.position.getComponent(j+1,k))/2);
      const root = centre(i), tip = centre(i+2);
      const [x,y,z] = tip.map((v,k)=>v-root[k]);
      points.push({angle: Math.atan2(z,x), height: y, base:root[1], up:attr.normal.getY(i)});
    }
    mesh.geometry.dispose();
    return points;
  }
  const even = cards();
  Object.assign(P,{gGround:true,gEven:false,gRadius:1,gGroundTilt:4,gGroundLift:0.003});
  const ground = cards();
  const repeat = cards();
  Object.assign(P,{gGround:false,gLeanVar:1});
  return {five,eight,fiveLods,eightLods,label,rounded,capped,native,even,ground,repeat,varied:cards()};
}

const root = mkdtempSync(join(tmpdir(),'jforge-grass-'));
const client = new JForgeClient({mode:'headless',dataDir:root});
try {
  await client.callTool('jforge_create_asset',{mode:'grass',style:'cards',preset:'Meadow tuft',seed:42,save:false,
    params:{gCount:8,gRadius:0,gLean:90,gLeanVar:0,gEven:true,gBend:0,gSegs:1,gHMin:0.5,gHMax:0.5,
      merge:0,backfaces:false,texPOT:true,texMax:2048,texLodScale:true,lodCount:3}});
  const r = await client._getHeadless().cdp.evaluate('(' + measure.toString() + ')()',180000);
  for (const [n,atlas,lods] of [[5,r.five,r.fiveLods],[8,r.eight,r.eightLods]]) {
    assert.deepEqual(atlas.slice(0,3),[n,1024,1024]);
    assert.ok(atlas[3]>=220);
    assert.deepEqual(lods,[[1024,1024],[512,512],[256,256]]);
  }
  assert.match(r.label,/1024 × 1024.*512 × 512.*256 × 256/);
  assert.deepEqual(r.rounded,[[1024,1024]]);
  assert.deepEqual(r.capped,[[512,512]]);
  assert.deepEqual(r.native,[[1000,1000]]);
  assert.equal(r.even.length,8);
  const angles = r.even.map(p=>p.angle).sort((a,b)=>a-b);
  for (let i=1;i<angles.length;i++) assert.ok(Math.abs(angles[i]-angles[i-1]-Math.PI/4)<1e-5);
  assert.ok(r.even.every(p=>Math.abs(p.height)<1e-6 && p.up>0.99));
  assert.deepEqual(r.ground,r.repeat);
  assert.ok(r.ground.every(p=>p.base>0.0029 && p.base<0.004 && p.height>0 && p.height<=0.035 && p.up>0.98));
  assert.ok(r.varied.some(p=>p.height>0.1));
  console.log('Grass sheet GLB sizes, inspector, radial lean and ground scatter passed.');
} finally {
  await client.close();
  rmSync(root,{recursive:true,force:true,maxRetries:5});
}
