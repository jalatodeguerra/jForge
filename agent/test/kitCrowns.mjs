import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JForgeClient } from '../src/client.mjs';
import { Shape, writeGlb, makeGardenKitGlb, makeTierKitGlb } from './kitFixture.mjs';

const root = mkdtempSync(join(tmpdir(),'jforge-crowns-'));
const client = new JForgeClient({mode:'headless',dataDir:join(root,'profile')});
const load = async (name,data) => {
  const path = join(root, name + '.glb');
  writeFileSync(path, data);
  return (await client.callTool('jforge_load_kit',{path})).id;
};
const create = async (preset,kit,params={}) => client.callTool('jforge_create_asset',{
  mode:'tree',style:'lowpoly',preset,seed:42,params:{kit,lodCount:3,...params},save:false
});
const page = js => client._getHeadless().cdp.evaluate(js,120000);
try {
  for (const [name,data] of [['branches',makeGardenKitGlb()],['tiers',makeTierKitGlb()]]) {
    const kit = await load(name,data);
    if (name==='branches') {
      await client.callTool('jforge_create_asset',{mode:'grass',style:'lowpoly',preset:'Hanging vines',save:false,
        params:{kit,kitWidth:3,kitArch:1,kitTopLeaves:0.7,kitTriangleTarget:4000}});
      const note = await page(`(async()=>{
        for (let i=0;i<60;i++) {
          const text = document.getElementById('insp')?.textContent || '';
          if (text.includes('fits the full vine patch')) return text.match(/Left out .*?fits the full vine patch/)[0];
          await new Promise(resolve=>setTimeout(resolve,50));
        }
        return '';
      })()`);
      assert.match(note,/triangle target/);
      assert.equal(await page("!!__ff.current.getObjectByName('KitVineLeaves')"),true);
      console.log(note);
    }
    await create('Spruce / Fir',kit);
    const lods = await page(`[0,1,2].map(lod=>{
      const g = __ff.buildObject(lod);
      if (!g.getObjectByName('KitConifer')) throw Error('lost conifer at LOD '+lod);
      const n = __ff.stats(g).tris;
      g.children.forEach(m=>m.geometry.dispose());
      return n;
    })`);
    console.log(name,lods);
    assert.ok(Math.abs(lods[1]/lods[0] - 0.5)<0.10);
    assert.ok(Math.abs(lods[2]/lods[0] - 0.2)<0.08);
  }
  const crowns = [[-1,2,0],[0,2.5,0],[1,1.8,0]];
  const shape = new Shape();
  for (const p of crowns) shape.tri([-.15,0,0],[.15,0,0],p,'bark');
  const markers = crowns.map(([x,y,z])=>[x,y,z+0.2]);
  const trunk = await load('fork',writeGlb([
    {name:'Trunk',shape,crowns:markers,scale:[2,2,2],at:[5,0,3]},
    {name:'Clump',shape:new Shape().tri([-.08,0,0],[.08,0,0],[0,.1,0],'light')},
  ]));
  await create('Maple',trunk,{kitTrunk:'modelled',tTrunkLen:5,tAge:1,tTrunks:5,tRoots:4,kitSingleLayer:true});
  const result = await page(`(()=>{
    const g=__ff.buildObject(0);
    const pos=name=>Array.from(g.getObjectByName(name).geometry.attributes.position.array);
    return {trunk:pos('KitTrunk'),leaves:pos('KitClumps')};
  })()`);
  const near=(a,b)=>a.some((_,i)=>i%3===0 && Math.hypot(a[i]-2*b[0],a[i+1]-2*b[1],a[i+2]-2*b[2])<0.12);
  for (const [i,point] of crowns.entries()) {
    assert.ok(near(result.trunk,point),'trunk changed shape');
    assert.ok(near(result.leaves,markers[i]),'missing crown at '+markers[i]);
  }
  await create('Maple',trunk,{kitTrunk:'modelled',tTrunkLen:5,tAge:1,kitSingleLayer:true,kitBranchClumps:3,kitCrownNormals:1});
  // Inspect the actual GLB accessors for both standalone and merged Unreal wind exports.
  const normals = await page(`(async()=>{
    const g=__ff.buildObject(0).getObjectByName('KitClumps').geometry;
    const expected=Array.from(g.attributes.normal.array);
    const outputs=[];
    for(const merged of [false,true]) {
      const [{data}]=await __ff.exportFiles(null,'',undefined,merged,merged,null,1);
      const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
      const end=20+view.getUint32(12,true);
      const json=JSON.parse(new TextDecoder().decode(data.subarray(20,end)));
      const values=[];
      for(const mesh of json.meshes) for(const prim of mesh.primitives) {
        const attr=json.accessors[prim.attributes.NORMAL], buf=json.bufferViews[attr.bufferView];
        for(let i=0;i<attr.count;i++) {
          const start=end+8+(buf.byteOffset||0)+(attr.byteOffset||0)+i*(buf.byteStride||12);
          values.push([0,4,8].map(k=>view.getFloat32(start+k,true)));
        }
      }
      outputs.push(expected.every((_,i)=>i%3!==0||values.some(v=>v.every((x,k)=>Math.abs(x-expected[i+k])<1e-5))));
    }
    return {count:expected.length,outputs};
  })()`);
  assert.ok(normals.count > result.leaves.length,'no seeded branch clumps');
  assert.deepEqual(normals.outputs,[true,true],'lost crown normals in GLB');
  console.log('Modelled trunk and crown placements passed');
} finally {
  await client.close();
  rmSync(root,{recursive:true,force:true,maxRetries:5});
}
