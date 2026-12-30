// End-to-end Texture Maker recipe and resume checks. Requires a built app and Chromium.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { archive } from '../src/cli/artifacts.mjs';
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
  assert.equal(wall.metrics.normal.assumed,false);

  // The graph uses already encoded DirectX colors, with no normal node to trace.
  write('slate.json',{kind:'texture',nodes:[
    {id:'cells',data:{nodeType:'voronoi',params:{scale:6,seed:47}}},
    {id:'tilt',data:{nodeType:'color_ramp',params:{
      ramp:JSON.stringify([[0,'#8058f8'],[0.5,'#80a8f8'],[1,'#8080ff']]),interpolation:'step'}}},
    {id:'out',data:{nodeType:'output',params:{}}},
  ],edges:[
    {id:'a',source:'cells',sourceHandle:'id',target:'tilt',targetHandle:'in'},
    {id:'b',source:'tilt',sourceHandle:'out',target:'out',targetHandle:'normal'},
  ]});
  const slate = (id,graphNormal,normalFormat) => ({id,kind:'texture',source:{graphFile:'slate.json'},
    outputs:['texture_pack'],texture:{size:64,graphNormal,normalFormat,namePattern:'T_{name}_{map}'}});
  const items = [
    slate('Slate',undefined,'directx'), slate('Raw',undefined,'graph'), slate('Keep','directx','directx'),
    slate('Flip','directx','opengl'), slate('Auto','auto','opengl'), slate('FromGL','opengl','directx'),
    {...slate('Tiles','directx','graph'),variants:[
      {id:'wet',nodeParams:{cells:{seed:21}}},{id:'default',nodeParams:{cells:{seed:22}}}]},
    {...slate('Flat','directx','opengl'),source:{graphFile:'solid.json'}},
    {...slate('Bark','directx','directx'),kind:'material',source:{template:'Oak Bark Material'}},
  ];
  write('normals.json',{schemaVersion:1,items});
  const normalArgs = ['batch',join(root,'normals.json'),'--out',out,'--resume'];
  const run = cli(...normalArgs);
  const [guess,raw,keep,flip,auto,fromGL,wet,named,flat,bark] = run.entries;
  assert.equal(guess.id,'Slate.default');
  assert.equal(guess.metrics.maps.albedo.name,'T_Slate_BC.png');
  assert.equal(guess.metrics.maps.normal.name,'T_Slate_N.png');
  assert.equal(wet.metrics.maps.normal.name,'T_Tiles_wet_N.png');
  assert.equal(named.metrics.maps.normal.name,'T_Tiles_default_N.png');
  assert.equal(bark.metrics.maps.albedo.name,'T_Bark_BC.png');
  assert.equal(bark.metrics.normal.from,'directx');
  assert.equal(flat.metrics.normal.traced,'flat');
  assert.deepEqual(guess.metrics.normal,{from:'opengl',traced:'unknown',assumed:true});
  assert.deepEqual(keep.metrics.normal,{from:'directx',traced:'unknown',assumed:false});
  for (const row of [guess,auto]) assert.match(row.warnings[0],/unknown.*OpenGL.*graphNormal/);
  for (const row of [raw,keep,flip,fromGL,flat,bark]) assert(!row.warnings?.length);
  const manifest = JSON.parse(fs.readFileSync(run.manifest)).entries;
  assert.deepEqual(manifest.find(e=>e.id===guess.id).warnings,guess.warnings);
  const normalPixels = row => {
    const pack = archive(join(out,row.paths.find(p=>p.endsWith('/maps.zip'))));
    return decodeRgb(pack[row.metrics.maps.normal.name]);
  };
  const original = normalPixels(raw);
  assert.deepEqual(normalPixels(keep).pixels,original.pixels);
  assert.deepEqual(normalPixels(auto).pixels,original.pixels);
  const inverted = Buffer.from(original.pixels);
  for(let y=0;y<original.height;y++) for(let x=0;x<original.width;x++) {
    const g = y*original.stride + 2 + x*original.channels;
    inverted[g] = 255-inverted[g];
  }
  for (const row of [guess,flip,fromGL]) assert.deepEqual(normalPixels(row).pixels,inverted);
  const cached = cli(...normalArgs);
  assert.equal(cached.built,0);
  assert.deepEqual(cached.entries[0].warnings,guess.warnings);
  items[0].texture.graphNormal='directx';
  write('normals.json',{schemaVersion:1,items});
  const rerun = cli(...normalArgs);
  assert.equal(rerun.built,1);
  assert(!rerun.entries[0].warnings?.length);
  assert.deepEqual(normalPixels(rerun.entries[0]).pixels,original.pixels);
  // Same resolved parameters and job ID, but the explicit variant is now gone.
  const tiles = items.find(item=>item.id==='Tiles');
  tiles.source.nodeParams = tiles.variants.find(v=>v.id==='default').nodeParams;
  delete tiles.variants;
  write('normals.json',{schemaVersion:1,items});
  const renamed = cli(...normalArgs);
  assert.equal(renamed.built,1);
  assert.equal(renamed.entries.find(row=>row.id===named.id).metrics.maps.normal.name,'T_Tiles_N.png');
  console.log('Normal source overrides, fallback warnings, green channel conversion and named variants passed');
  console.log('Texture Maker templates, graphs, custom names, 16-bit height, tiled previews and selective resume passed');
} finally { fs.rmSync(root,{recursive:true,force:true}); }
