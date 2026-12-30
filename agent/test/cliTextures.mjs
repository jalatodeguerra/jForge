// End-to-end Texture Maker recipe and resume checks. Requires a built app and Chromium.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { decodeRgb } from '../src/cli/png.mjs';

const root = fs.mkdtempSync(join(tmpdir(),'jforge-texture-'));
const bin = fileURLToPath(new URL('../bin/jforge-cli.mjs', import.meta.url));
const write = (name,doc) => fs.writeFileSync(join(root,name), JSON.stringify(doc));
const out = join(root,'build');
const read = (row,name) => fs.readFileSync(join(out,row.paths.find(p=>p.endsWith('/'+name))));
function cli(...args) {
  const cmd = spawnSync(process.execPath,[bin,...args,'--json'],{encoding:'utf8'});
  assert.equal(cmd.status,0,cmd.stderr+cmd.stdout);
  return JSON.parse(cmd.stdout).result;
}
try {
  const graph = {kind:'texture', nodes:[
    { id:'source', data:{nodeType:'solid_color',params:{color:'#bb5533',alpha:1}} },
    { id:'output', data:{nodeType:'output',params:{}} },
  ], edges:[{id:'color',source:'source',sourceHandle:'out',target:'output',targetHandle:'albedo'}]};
  write('solid.json',graph);
  write('recipe.json',{schemaVersion:1,items:[
    {id:'wall',kind:'texture',source:{template:'Brick Wall'},outputs:['texture_pack','preview'],
      texture:{size:128,height16:true,normalFormat:'directx',namePattern:'{map}_Wall',tileSize:2.5,orm:true},
      preview:{size:128,views:['tiled']}},
    {id:'paint',kind:'texture',source:{graphFile:'solid.json'},outputs:['texture_pack','preview'],
      texture:{size:128},preview:{size:128}},
    {id:'sample',kind:'texture',source:{graphFile:'solid.json',nodeParams:{source:{color:'#2277bb'}}},
      outputs:['preview'],preview:{size:128,views:['tiled']}},
  ]});
  const args = ['batch',join(root,'recipe.json'),'--out',out,'--resume'];
  const first = cli(...args);
  const [wall,paint,sample] = first.entries;
  assert.equal(first.built,3);
  assert.equal(wall.metrics.maps.height.depth,16);
  assert.equal(wall.metrics.maps.orm.name,'ORM_Wall.png');
  assert.equal(wall.metrics.tileSize,2.5);
  assert.equal(paint.metrics.maps.albedo.name,'albedo.png');
  assert.ok(!sample.paths.some(p=>p.endsWith('maps.zip')));
  assert.notDeepEqual(read(paint,'preview.png'),read(sample,'preview.png'));
  const {pixels,stride} = decodeRgb(read(wall,'preview-tiled.png'));
  for(let y=0;y<64;y++) {
    const row = y*stride+1;
    const left = pixels.subarray(row,row+192);
    assert.deepEqual(left,pixels.subarray(row+192,row+384));
    assert.deepEqual(left,pixels.subarray(row+64*stride,row+64*stride+192));
  }
  const sheet = join(root,'sheet.html');
  cli('render',first.manifest,'--out',sheet);
  assert.match(fs.readFileSync(sheet,'utf8'), /<figcaption>tiled/);
  assert.equal(cli(...args).built,0);
  graph.nodes[0].data.params.color='#123456';
  write('solid.json',graph);
  assert.equal(cli(...args).built,2);
  console.log('Texture Maker templates, graphs, custom names, 16-bit height, tiled previews and selective resume passed');
} finally { fs.rmSync(root,{recursive:true,force:true}); }
