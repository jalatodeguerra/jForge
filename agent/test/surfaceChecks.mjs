import {
  createTextureNode,
  registerCachedImageData,
  evaluateTextureGraph,
  setTextureResolver,
  TEXTURE_TEMPLATES,
  SURFACE_TEMPLATES,
} from '../../src/engine/textureGraph';
import { composeMixedImage, evalMixedImage } from '../../src/engine/geo/mixedTexture';
import { texturePackFiles } from '../../src/engine/texturePack';
import { foliageFilter } from '../../src/engine/foliageFilters';
import { distanceField } from '../../src/engine/distanceField';

window.__jforgeAgent = { ready: Promise.resolve() };
const check = (v, message) => {
  if (!v) throw Error(message);
};
const node = (id, type, params) => createTextureNode(type, { x: 0, y: 0 }, params, id);
const edge = (source, target, targetHandle, sourceHandle = 'out') => ({
  id: source + target + targetHandle,
  source,
  target,
  targetHandle,
  sourceHandle,
});
const out = node('out', 'output');
const draw = (nodes, edges, size = 128) => {
  const result = evaluateTextureGraph(nodes, edges, size, { thumbs: false, raw: true, height16: true });
  check(!result.usedFallback, 'WebGL failed for ' + nodes.map((n) => n.data.nodeType));
  return result;
};
const render = (type, p, port = 'out', size = 256) =>
  draw([node('a', type, p), out], [edge('a', 'out', 'height', port)], size).channelRaw.height;
const at = (data, x, y, ch = 0, n = 256) => data[(y * n + x) * 4 + ch];
const distinct = (data) => new Set(data.filter((_, i) => i % 4 === 0)).size;

window.checkSheet = (cpu = false) => {
  const c=document.createElement('canvas');
  c.width=c.height=64;
  const x=c.getContext('2d');
  // The left leaf reaches into the right cell and vice versa.
  x.fillStyle='lime'; x.fillRect(5,10,33,10);
  x.fillStyle='yellow'; x.fillRect(34,10,4,10);
  x.fillStyle='red'; x.fillRect(29,23,30,8);
  x.fillStyle='blue'; x.fillRect(4,25,1,1);
  registerCachedImageData('uneven',64,64,x.getImageData(0,0,64,64).data,c);
  const cell = (params,processed=false)=>{
    const nodes = [node('src','image',{src:'uneven'})];
    const edges = [edge('sel','out','albedo')];
    if (processed) {
      nodes.push(node('pass','edge_bleed',{radius:1}));
      edges.push(edge('src','pass','in'));
    }
    nodes.push(node('sel','sheet_cell',{rows:1,columns:2,cell:1,...params}),out);
    edges.push(edge(processed?'pass':'src','sel','in'));
    const res = evaluateTextureGraph(nodes,edges,64,{thumbs:false,raw:true});
    check(!!res.usedFallback===cpu,'wrong sheet backend');
    return res.channelRaw.albedo;
  };
  for (const processed of [false,true]) {
    const leaf=cell({removeCrumbs:'on',expand:'on',trim:'on'},processed);
    check(at(leaf,60,32,0,64)>240 && at(leaf,60,32,1,64)>240,'lost yellow tip across cell border');
    check(at(leaf,32,32,1,64)>240 && at(leaf,32,16,3,64)===0,'trim did not centre or preserve aspect');
    for(let i=0;i<leaf.length;i+=4) if (leaf[i+3]>128)
      check(leaf[i+1]>200 && leaf[i+2]<10,'neighbour or crumb leaked');
    const other=cell({mode:'piece',cell:2,margin:3},processed);
    check(at(other,32,32,0,64)>240 && at(other,32,32,1,64)<5 && !at(other,1,32,3,64),'detected red piece and padding');
    check(cell({mode:'piece',cell:3},processed).every(v=>!v),'missing piece should be transparent');
  }
  const clipped=cell({removeCrumbs:'on'});
  check(!at(clipped,62,24,3,64) && !at(clipped,8,25,3,64),'foreign tip or speck retained');
  check(at(clipped,60,15,1,64)>200 && at(clipped,60,15,0,64)<5,'unexpected expansion');
  check(at(cell({removeCrumbs:'on',minSize:0}),8,25,2,64)>100,'min piece setting ignored');
  const many=new Uint8ClampedArray(80*64*4);
  for(let i=0;i<80;i++) {
    const j=4*(Math.floor(i/10)*8*80 + (i%10)*8);
    many[j]=i+1; many[j+3]=255;
  }
  registerCachedImageData('uneven',80,64,many);
  check(at(cell({mode:'piece',cell:80}),32,32,0,64)===80,'detected pieces capped or stale');
};
window.runChecks = async () => {
  window.checkSheet();
  const canvas = document.createElement('canvas');
  canvas.width=80;
  canvas.height=64;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='red';
  ctx.fillRect(0,0,80,64);
  ctx.fillStyle='lime';
  ctx.fillRect(64,48,8,8);
  registerCachedImageData('sheet',80,64,ctx.getImageData(0,0,80,64).data,canvas);
  const input=node('src','image',{src:'sheet'});
  const select=node('cell','sheet_cell',{rows:8,columns:10,cell:69});
  const sheet = draw([input,select,out],[edge('src','cell','in'),edge('cell','out','albedo')],64).channelRaw.albedo;
  check(sheet.every((v,i)=>Math.abs(v-[0,255,0,255][i%4])<2),'cell 69, no neighbour bleed');
  // A processed sheet uses the graph sampling path instead of the native Image crop.
  const quad = node('quad','quad_grab',{src:'sheet',p0x:0,p0y:0,p1x:1,p1y:0,p2x:1,p2y:1,p3x:0,p3y:1});
  const sampled = draw([quad,select,out],[edge('quad','cell','in'),edge('cell','out','albedo')],128).channelRaw.albedo;
  check(at(sampled,64,64,1,128)>250 && at(sampled,64,64,0,128)<5,'cell 69 after Quad Grab');
  canvas.width=64;
  ctx.clearRect(0,0,64,64);
  ctx.fillStyle='#206020';
  ctx.fillRect(0,8,32,48);
  ctx.fillStyle='#e0f0b0';
  ctx.fillRect(32,8,32,48);
  ctx.fillStyle='#ffffff';
  ctx.fillRect(16,16,1,1);
  ctx.clearRect(0,0,5,12);
  const raw=ctx.getImageData(0,0,64,64).data;
  registerCachedImageData('leaf',64,64,raw,canvas);
  for (const type of ['simplify','smooth_outline']) {
    const gpu=draw([node('leaf','image',{src:'leaf'}),node('filter',type,{radius:3}),out],
      [edge('leaf','filter','in'),edge('filter','out','albedo')],64).channelRaw.albedo;
    const cpu=new Float32Array(raw.length);
    foliageFilter(Float32Array.from(raw,x=>x/255),cpu,64,3,type==='smooth_outline');
    for (const data of [gpu,Uint8ClampedArray.from(cpu,x=>255*x)]) {
      if (type==='simplify') {
        check(data.every((v,i)=>i%4!==3 || v===raw[i]),'simplify changed alpha');
        check(at(data,16,16,0,64)<65 && at(data,31,16,0,64)<45 && at(data,32,16,0,64)>210,'noise or blurred edge');
      } else {
        check(data.some((v,i)=>i%4===3 && v>0 && v<255),'outline lacks a smooth transition');
        check(at(data,0,0,3,64)===0 && at(data,12,16,3,64)===255,'outline filled exterior or lost interior');
      }
    }
  }
  const mask = new Uint8Array(32 * 32);
  mask[0] = 1;
  const d = distanceField(mask, 32, { mode: 'outside', maxDist: 96 }, false);
  check(Math.abs(d[29 * 32 + 28] - 5 / 12) < 1e-6, 'wrapped 3-4-5 distance');
  const brick = render('brick', { rows: 5, cols: 2, offset: 0 }, 'id');
  check(new Set(Array.from({ length: 256 }, (_, i) => at(brick, 37, i))).size === 5, 'five brick courses');
  const flat = { scale: 1, scaleRand: 0, tiltRand: 0, posRand: 0, rotRand: 0, lumRand: 0, gap: 0.05, bevel: 0.14, seed: 3 };
  const grid = render('tile_grid', { ...flat, tileX: 4, tileY: 8, stagger: 0.5 }, 'height');
  for (let y = 0; y < 8; ++y)
    for (let x = 0; x < 4; ++x) check(at(grid, x * 64 + (y % 2 ? 32 : 0), y * 32 + 16) === 255, 'rounded brick plateau');
  const normals = render('tile_grid', { ...flat, tileX: 2, tileY: 2, stagger: 0 }, 'normal');
  check(at(normals, 7, 64) < 100 && at(normals, 120, 64) > 155 && at(normals, 64, 7, 1) > 155, 'outward normals');
  for (const type of ['brick', 'tile_grid']) {
    const img = render(
      type,
      { ...flat, rows: 12, cols: 1, offset: 0, variation: 0, tileX: 1, tileY: 12, stagger: 0 },
      type === 'brick' ? 'out' : 'height',
      384
    );
    for (let i = 0; i < 10; i++) check(Math.abs(at(img, i, 16, 0, 384) - at(img, 192, i, 0, 384)) < 2, 'joint width ' + type);
  }
  for (const type of ['bevel', 'distance_field']) {
    const r = draw(
      [
        node('s', 'brick', { rows: 1, cols: 1, offset: 0, mortarSize: 0.15, variation: 0 }),
        node('d', type, { source: 'luma', radius: 16, maxDist: 16 }),
        out,
      ],
      [edge('s', 'd', 'in'), edge('d', 'out', 'height')],
      type === 'bevel' ? 2048 : 1024
    );
    check(distinct(r.channelRaw.height) > 50, type + ' distances are coarsely quantized');
  }
  const ref = { ...TEXTURE_TEMPLATES['Short Grass'](), id: 'grass' };
  const dirt = { ...TEXTURE_TEMPLATES['Packed Dirt Path'](), id: 'dirt' };
  setTextureResolver((id) => (id === 'grass' ? ref : dirt));
  const a = draw(ref.nodes, ref.edges);
  const b = draw(dirt.nodes, dirt.edges);
  check(new Set(a.height16).size > 256, 'height quantized before export');
  const pack = await texturePackFiles(ref, { size: 128, height16: true, normal: 'directx' });
  const png = pack.files.find((f) => f.name === 'height.png').data;
  check(png[24] === 16 && png[25] === 0, '16-bit grayscale PNG');
  // Read the actual zip payload. Both export choices must work without changing a DirectX graph.
  const planks = {
    nodes: [node('wood', 'planks', { normalFormat: 'directx' }), out],
    edges: [edge('wood', 'out', 'normal', 'normal')],
  };
  for (const normal of ['opengl', 'directx']) {
    const { files, baked } = await texturePackFiles(planks, { size: 128, normal });
    const data = files.find((f) => f.name === 'normal.png').data;
    const bitmap = await createImageBitmap(new Blob([data], { type: 'image/png' }));
    const ctx = new OffscreenCanvas(128, 128).getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    const pixels = ctx.getImageData(0, 0, 128, 128).data;
    check(baked.traced === 'directx', 'pre-flipped graph was misidentified');
    check(
      pixels.every((x, i) => x === (i % 4 === 1 && normal === 'opengl' ? 255 - baked.maps.normal[i] : baked.maps.normal[i])),
      'incorrect normal conversion for ' + normal
    );
  }
  // Compare coarse cell averages so that fine grain and individual blades
  // can't hide a repeating low-frequency patch.
  function contrast(data, reference) {
    const means = Array(64).fill(0);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++)
      means[(y >> 5) * 8 + (x >> 5)] += (at(data, x, y) - at(reference, x, y)) / 1024;
    const mean = means.reduce((a,b) => a+b, 0) / means.length;
    return Math.sqrt(means.reduce((a,b) => a+(b-mean)**2, 0) / means.length);
  }
  for (const kind of ['Packed Dirt Path', 'Short Grass', 'Tilled Soil', 'Pebbles']) {
    const regular = render('ground', { kind });
    const strong = render('ground', { kind, largeVariation: 1 });
    const off = render('ground', { kind, largeVariation: 0 });
    // Subtract the same seed at zero so pebble shadows and furrows don't count as variation.
    const ratio = contrast(regular, off) / contrast(strong, off);
    check(ratio > .05 && ratio < .4, kind + ' variation ratio ' + ratio);
  }
  const variation = render('ground', { largeVariation: 0 }, 'variation');
  const full = render('ground', { largeVariation: 1 }, 'variation');
  check(distinct(variation) > 40 && variation.every((v, i) => v === full[i]), 'independent variation map');
  let dx = 0, dy = 0, seam = 0;
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const vx = Math.abs(at(variation,x,y) - at(variation,(x+1)%256,y));
    const vy = Math.abs(at(variation,x,y) - at(variation,x,(y+1)%256));
    dx += vx;
    dy += vy;
    if (x === 255) seam += vx;
    if (y === 255) seam += vy;
  }
  check(dx / dy > .75 && dx / dy < 1.33 && seam * 256 < 1.5 * (dx + dy), 'variation direction or seam');
  for (const finish of ['paint2', 'paint3', 'paint4']) {
    check(distinct(render('ground', { finish }, 'height')) === 1, finish + ' should have flat height');
    check(distinct(render('ground', { finish })) > 4, finish + ' needs soft colour transitions');
  }
  for (const port of ['out', 'height', 'normal', 'id', 'edge']) {
    const masonry = render('masonry', { rows: 7, cols: 4, span: 0.55 }, port);
    check(distinct(masonry) > 5, 'flat masonry ' + port);
  }
  for (const name of SURFACE_TEMPLATES) {
    const { nodes, edges } = TEXTURE_TEMPLATES[name]();
    if (name === 'Transition Strip')
      Object.assign(nodes.find((n) => n.id === 'mix').data.params, { matA: 'grass', matB: 'dirt' });
    const { channelRaw, height16 } = draw(nodes, edges);
    for (const [channel, data] of Object.entries(channelRaw)) {
      check(distinct(data) > 2, name + ' flat ' + channel);
      if (name === 'Transition Strip' || name === 'Grass to Dirt') {
        for (let y = 0; y < 128; y += 7)
          for (const x of [0, 127]) {
            const refMap = (x === 0 ? a : b).channelRaw[channel];
            check(Math.abs(at(data, x, y, 0, 128) - at(refMap, x, y, 0, 128)) < 3, name + ' mismatched edge ' + channel);
          }
      }
    }
    check(
      height16.every((x) => x >= 13000 && x <= 52500),
      name + ' height out of range'
    );
  }
  for (const type of ['tex_ref', 'material_mix']) {
    for (const channel of Object.keys(a.channelRaw)) {
      const img = composeMixedImage('src', type, { tex: 'grass', matA: 'grass', matB: 'dirt', mix: 0 }, {}, channel);
      const data = evalMixedImage(img, 128).rgba;
      check(
        data.every((x, i) => Math.abs(x - a.channelRaw[channel][i]) < 3),
        type + ' socket ' + channel
      );
    }
  }
  return 'Surface checks passed';
};

// Exercise the same graph with GPU and canvas evaluation.
window.cellChecks = (cpu = false) => {
  const size=128;
  const graph=(nodes,edges,n=size,opts={})=>{
    const r=evaluateTextureGraph([...nodes,out],edges,n,{raw:true,thumbs:false,...opts});
    check(r.usedFallback===cpu,'wrong rendering backend for '+nodes.map(n=>n.data.nodeType));
    return r;
  };
  const cell=node('c','voronoi',{cellsX:4,cellsY:2,jitter:0,seed:42});
  const read=(data,x,y)=>at(data,x,y,0,size);
  const map=graph([cell],['id','edge','x','y','facet'].map((port,i)=>
    edge('c','out',['albedo','ao','roughness','normal','height'][i],port))).channelRaw;
  const count=(alongX)=>{
    let n=1, prev=read(map.albedo,0,0);
    for(let i=1;i<size;i++) {
      const v=read(map.albedo,alongX?i:0,alongX?0:i);
      if(v!==prev) n++;
      prev=v;
    }
    return n;
  };
  check(count(true)===4 && count(false)===2,'anisotropic Voronoi count');
  check(read(map.ao,16,32)>100 && read(map.ao,0,32)<10,'Voronoi edge');
  check(Math.abs(read(map.roughness,16,32)-128)<3 && Math.abs(read(map.normal,16,32)-128)<3,'centre coordinates');
  check(distinct(map.height)>40,'missing facet tilt');
  for(let x=3;x<29;x++) {
    const row=i=>read(map.height,i,26);
    check(Math.abs(row(x-1)+row(x+1)-2*row(x))<=2,'non-planar facet');
  }
  const rect=graph([node('r','shape',{shape:'rectangle',repeat:1,size:.36,height:.36,positionX:.25,
    positionY:.5,softness:0,radius:.16})],[edge('r','out','albedo')]).channelRaw.albedo;
  check(read(rect,32,64)>250 && read(rect,64,64)<5 && read(rect,11,43)<5,'rounded shape position');
  const math=graph([node('c','solid_color',{color:'#bfbfbf'}),node('sum','math'),node('diff','math',{operation:'subtract'}),
      node('abs','math',{operation:'abs'})],
    [edge('c','sum','a'),edge('c','sum','b'),edge('c','diff','a'),edge('sum','diff','b'),
      edge('diff','abs','a'),edge('abs','out','albedo')]).channelRaw.albedo;
  check(Math.abs(math[0]-191)<=1,'clamped math intermediate '+math[0]);
  const mask=new Uint8Array(64*64);
  mask[32*64]=1;
  for(const bevel of [true,false]){
    const image=bevel ? mask.map(v=>1-v) : mask;
    const field=wrap=>distanceField(image,64,{mode:'outside',radius:16,maxDist:16,curve:1,wrap},bevel);
    check(field('off')[33*64-1]===1 && field('on')[33*64-1]===.25,'distance wrap');
  }
  const thumbs=graph([node('a','solid_color',{color:'#7a7a7a'}),node('b','invert')],
    [edge('a','b','in'),edge('a','out','height'),edge('b','out','albedo')],256,{thumbs:true,targetNodeId:'b'});
  check(thumbs.nodeCanvases.a.width===128 && thumbs.nodeCanvases.b.width===256 && thumbs.channels.height.width===256,
    'thumbnail and full resolution outputs');
  check(thumbs.channelRaw.height[0]===122 && Math.abs(thumbs.channelRaw.albedo[0]-133)<=1,'released shared node');
  if(cpu) return;
  for(const name of ['tile_grid','tile_sampler','bark','masonry']) {
    const maps=graph([node('c',name,{})],['id','edge','x','y'].map((port,i)=>
      edge('c','out',['albedo','ao','roughness','height'][i],port))).channelRaw;
    for(const key of ['albedo','ao','roughness','height']) check(distinct(maps[key])>5,name+' flat '+key);
  }
  const layout=render('masonry',{rows:2,heightVar:0,offset:0,rowWidths:'1,3; 3,1'},'id',128);
  check(read(layout,31,96)!==read(layout,32,96) && read(layout,95,32)!==read(layout,96,32),'explicit row joints');
  const shifted=render('masonry',{rows:2,heightVar:0,rowWidths:'0.125: 1,3; -0.125: 3,1'},'id',128);
  for(let x=0;x<128;x++) {
    check(read(shifted,x,96)===read(layout,(x+112)%128,96),'explicit positive offset');
    check(read(shifted,x,32)===read(layout,(x+16)%128,32),'explicit negative offset');
  }
  for(const offset of [0,1]) {
    const bounds=render('masonry',{rows:5,cols:4,minWidth:.2,maxWidth:.425,heightVar:0,span:0,offset},'x',128);
    let wrapped=0;
    for(let y=10;y<128;y+=26) {
      const starts=[];
      for(let x=0;x<128;x++) if(read(bounds,x,y)<read(bounds,(x+127)%128,y)) starts.push(x);
      check(starts.length===4,'exact stone count');
      if(starts[0]!==0) wrapped++;
      starts.forEach((start,i)=>{
        const width=(starts[i+1]??starts[0]+128)-start;
        check(width>=25 && width<=55,'wrapped stone width '+width);
      });
    }
    check(offset ? wrapped>=4 : wrapped===0,'exact rows respect Random Offset');
  }
  for(const type of ['gradient','color_ramp','curves','leaf_shape','leaf_clump']) {
    const n=node('lut',type,{});
    graph([n],[edge('lut','out','height')]);
  }
};

window.largeGraphCheck = () => {
  const nodes=[node('c0','solid_color',{color:'#808080'})], edges=[];
  let prev='c0';
  for(let i=1;i<220;i++) {
    nodes.push(node('c'+i,'solid_color',{color:'#808080'}),node('m'+i,'blend',{mode:'mix',opacity:.5}));
    edges.push(edge(prev,'m'+i,'a'),edge('c'+i,'m'+i,'b'));
    prev='m'+i;
  }
  const result=draw([...nodes,out],[...edges,edge(prev,'out','height')],2048);
  check(Math.abs(result.channelRaw.height[0]-128)<=1,'large graph lost its result');
  return '440 nodes at 2048 passed';
};

window.wideBlurCheck = () => {
  // At 2048, the radius of 8 used to skip every second input texel.
  const source=node('s','shape',{shape:'stripes',repeat:1,size:.002,softness:0});
  const result=draw([source,node('b','blur',{radius:8}),out],
    [edge('s','b','in'),edge('b','out','height')],2048);
  const a=result.height16, start=2048*1024+1024;
  check(a[start]>1000 && a[start+75]===0,'blur width');
  for(let i=1;i<58;i++) {
    const j=start+i;
    check(a[j]<=a[j-1]+2 && Math.abs(2*a[j]-a[j-1]-a[j+1])<24,'blur ripple '+i);
  }
  return '2048 wide blur passed';
};
