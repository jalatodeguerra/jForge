// Fast geometry tests. Run with node agent/test/plantGrowth.mjs.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createServer } from 'vite';
import { Shape, writeGlb } from './kitFixture.mjs';

const vite = await createServer({configFile:false,server:{middlewareMode:true},appType:'custom',optimizeDeps:{noDiscovery:true}});
const load = name => vite.ssrLoadModule('/src/engine/'+name+'.ts');
const V = THREE.Vector3;
try {
  const {guessRole,emit,buildKitCanopy} = await load('plantKit');
  const {kitTrunks,buildKitPatch,buildKitConifer,buildKitPalm,buildKitBush} = await load('kitPlants');
  const {climb} = await load('geo/climber');
  const {modelledTrunk} = await load('modelledTrunk');
  const {readSupport} = await load('geo/supportGlb');
  const {unrealTransform,unrealOptions,unrealLayers,unrealSetup,fitUnrealCollision} = await load('unrealLink');
  const {addWindData} = await load('windData');
  const {buildBiomeSceneGraph,upgradeBiomeSource} = await load('geo/modularGraphs');
  const forest = buildBiomeSceneGraph('forest');
  for (const [id,kind,preset] of [['src_0','tree','Oak'],['src_5','rock','Mossy boulder']]) {
    const source = forest.nodes.find(n=>n.id===id);
    const legacy = {...source,data:{nodeType:'jforge_'+kind,muted:true,label:source.data.label,
      params:{preset,style:'lowpoly',seed:11}}};
    const upgraded = upgradeBiomeSource(legacy);
    assert.equal(upgraded.id,id);
    assert.ok(upgraded.data.muted);
    assert.equal(upgraded.data.group.outputs[0].id,'geometry');
    assert.equal(upgraded.data.group.nodes[0].data.params.preset,preset);
    assert.equal(upgradeBiomeSource(upgraded),upgraded,'only migrate once');
    assert.equal(upgradeBiomeSource(source),source,'current templates need no migration');
  }
  for (const [name,role] of Object.entries({
    Wisteria_Leaves_Clump_A:'clump', SM_Palm_Trunk_Segment_A:'segment', SM_Lotus_Petal_B:'petal',
    SM_Pine_Top_A:'leader', Fir_Tip:'leader', Spruce_Leader:'leader',
  })) assert.equal(guessRole(name),role,name);

  function piece(guess,pos,idx=[0,1,2],uv=0) {
    const box=new THREE.Box3().setFromArray(pos);
    const nor = new Float32Array(pos.length);
    for(let i=2;i<nor.length;i+=3) nor[i]=1;
    return {name:guess,guess,pos:Float32Array.from(pos),nor,idx:Uint32Array.from(idx),min:box.min,max:box.max,mid:box.getCenter(new V()),
      uv:new Float32Array(pos.length/3*2).fill(uv),maps:new Uint8Array(idx.length/3),tris:idx.length/3,col:new Float32Array(pos.length).fill(1)};
  }
  const leaf = role=>piece(role,[-.04,0,0,.04,0,0,0,.1,0]);
  const trunk = role=>piece(role,[-.1,0,0,.1,0,0,-.1,.5,0,.1,.5,0,-.1,1,0,.1,1,0],[0,1,2,2,1,3,2,3,4,4,3,5]);
  const kit={rev:1,record:{roles:{}},material:new THREE.MeshStandardMaterial(),maps:[],twoSided:true,
    pieces:[leaf('clump'),leaf('blossom'),leaf('leader'),trunk('trunk'),trunk('segment'),
      piece('pad',[-.1,0,0,0,0,.1,.1,0,0]),piece('waterflower',[0,-.4,0,.06,.03,0,-.06,.03,0]),
      leaf('petal'),piece('vine',[-.02,0,0,.02,0,0,0,-1,0]),leaf('reed')]};
  const solo = role=>emit(kit,role,[{piece:kit.pieces.find(p=>p.guess===role),m:new THREE.Matrix4(),scale:1,tint:[1,1,1]}],role)[0].geometry;
  assert.equal(solo('pad').index.count,3);
  const reed = solo('reed');
  assert.equal(reed.index.count,6);
  assert.equal(reed.attributes.normal.getZ(reed.index.getX(3)),-1);
  const common = {target:6000,count:12,radius:1,flowers:1,tint:0,size:1,seed:12,lod:0};
  assert.equal(guessRole('Palm_Heart'), 'heart');
  const authored = {...leaf('clump'),cards:true};
  const cards = emit(kit,'clump',[{piece:authored,m:new THREE.Matrix4(),scale:1,tint:[1,1,1]}],'cards');
  assert.deepEqual(cards[0].geometry.attributes.normal.array,authored.nor,'preserve authored card normals');
  const palm = {...kit,twoSided:false,pieces:[piece('frond',[0,0,0,1,0,-.1,1,0,.1]),leaf('bunch')]};
  const palmOpts = {...common, crowns:[{top:new V(0,3,0),rad:.1}],length:1,upper:0,lower:0,
    droop:0,roll:0,around:true,bunch:1,bunchSize:1};
  for (const count of [5,7,9]) {
    const meshes = buildKitPalm(palm,{...palmOpts,count});
    const geo = name => meshes.find(m=>m.name===name).geometry;
    assert.equal(geo('KitFronds').index.count,count*3);
    const pos = geo('KitFronds').attributes.position;
    for (let i=0;i<pos.count;i+=3) {
      assert.equal(pos.getY(i),pos.getY(i+1),'no extra bend');
      assert.ok(geo('KitHearts').boundingBox.containsPoint(new V().fromBufferAttribute(pos,i)));
    }
    assert.equal(geo('KitBunches').index.count,3);
    assert.ok(geo('KitBunches').boundingBox.getCenter(new V()).distanceTo(new V(0,3.05,0))<1e-5);
  }
  assert.equal(buildKitPalm({...palm,pieces:[...palm.pieces,leaf('heart')]},palmOpts)
    .find(m=>m.name==='KitHearts').geometry.index.count,3);
  const extra = modelledTrunk(kit,21,3,4).tips;
  assert.equal(extra.length,modelledTrunk(kit,21,3).tips.length+4);
  assert.deepEqual(extra,modelledTrunk(kit,21,3,4).tips);
  assert.notDeepEqual(extra,modelledTrunk(kit,25,3,4).tips);
  const canopy = strength=>buildKitCanopy({...kit,twoSided:false},{...common,anchors:extra,native:1,
    fruit:0,blossom:0,vary:0,clumpSize:1,wood:[],crownNormals:strength}).clumps[0].geometry;
  const bent=canopy(1), original=canopy(0);
  assert.deepEqual(bent.attributes.position.array,original.attributes.position.array);
  assert.notDeepEqual(bent.attributes.normal.array,original.attributes.normal.array);
  const centre=bent.boundingBox.getCenter(new V());
  for(let i=0;i<bent.attributes.position.count;i++) {
    const radial=new V().fromBufferAttribute(bent.attributes.position,i).sub(centre).normalize();
    assert.ok(radial.dot(new V().fromBufferAttribute(bent.attributes.normal,i))>0.999);
  }
  const ball = new THREE.IcosahedronGeometry(.25,1);
  const shrub = {...kit,twoSided:false,pieces:[piece('clump',ball.attributes.position.array,
    Array.from({length:ball.attributes.position.count},(_,i)=>i)),leaf('flower')]};
  const bushOpts={...common,rx:1,ry:.8,lift:.75,length:2,hedge:false,density:1,fruit:0,blossom:0,
    blossomSize:.6,flowerSides:1,flowerDepth:0};
  for(const lod of [0,1,2]) {
    let note='';
    const shrubMeshes=buildKitBush(shrub,{...bushOpts,target:500,lod,report:s=>note=s});
    assert.ok(shrubMeshes.some(m=>m.name==='KitFlowers'),'flowers at LOD '+lod);
    assert.ok(shrubMeshes.reduce((n,m)=>n+m.geometry.index.count/3,0)<=500);
    if(!lod) assert.match(note,/target/);
  }
  const pads = buildKitPatch(kit,'pads',{...common,petals:1});
  assert.ok(pads.find(m=>m.name==='KitWaterFlowers').geometry.boundingBox.min.y<-.3);
  assert.ok(pads.some(m=>m.name==='KitPetals'));
  const vines = buildKitPatch(kit,'vines',{...common,width:2,height:2,density:1,drop:1,arch:1,topLeaves:1});
  assert.ok(vines.find(m=>m.name==='KitVineLeaves').geometry.boundingBox.max.y>2.9);
  const stems = [{pts:[new V(),new V(.6,1,0),new V(0,2,0)],rad:[.1,.1,.1]}];
  for (const mode of ['kit','segments']) {
    const g = kitTrunks(kit,stems,mode,12,0,6000)[0].geometry;
    assert.ok(g.boundingBox.max.x>.55);
    assert.ok(g.boundingBox.max.y>1.92);
    assert.equal(g.index.count,mode==='kit'?12:24);
  }
  const sparse = piece('trunk',[-.1,0,0,.1,0,0,-.1,1,0,.1,1,0],[0,1,2,2,1,3]);
  const curved = kitTrunks({...kit,pieces:[sparse]},stems,'kit',12,0,6000)[0].geometry;
  assert.ok(curved.boundingBox.max.x>.55,'two end rings follow the middle of the bend');
  assert.ok(curved.index.count > 6);
  // A 3 m trunk with 0.8 m lean and a wide root flare, bent onto a straight path.
  const rings = [0,.3,1.5,3], xyz = [], faces = [];
  for (const [k,y] of rings.entries()) for (let i=0;i<8;i++) {
    const radius = k ? .2 : .55, angle = i*Math.PI/4;
    xyz.push(.8*y/3+radius*Math.cos(angle),y,radius*Math.sin(angle));
    const a=8*k+i, b=8*k+(i+1)%8;
    if (k) faces.push(a-8,b-8,a,b-8,b,a);
  }
  const leaning=piece('trunk',xyz,faces);
  for (const factor of [1,1.5]) {
    const [mesh] = kitTrunks({...kit,pieces:[leaning]},[{pts:[new V(),new V(0,3,0)],rad:[.2,.2]}],'kit',5,0,5000,factor);
    const pos = mesh.geometry.attributes.position;
    for (let i=0;i<pos.count;i++) {
      const expected = (pos.getY(i)===0 ? .55 : .2)*factor;
      assert.ok(Math.abs(Math.hypot(pos.getX(i),pos.getZ(i))-expected)<1e-5,'straight centreline, correct thickness');
    }
  }
  // Separate peaks at different heights, sharing a root. No markers required.
  const fork = piece('trunk',[-.2,0,0,.2,0,0,-1,2,0,0,3,0,1,1.8,0],[0,1,2,0,1,3,0,1,4]);
  const model = () => modelledTrunk({...kit,pieces:[fork]},1,6);
  assert.deepEqual(model().tips.map(v=>v.x).sort((a,b)=>a-b),[-2,0,2]);
  fork.crowns=[new V(0.5,2,0)];
  assert.deepEqual(model().tips.map(v=>v.toArray()),[[1,4,0]],'artist markers win');
  const branch = len=>piece('conifer',[0,0,0,len,0,.1,len,0,-.1],[0,1,2],len);
  kit.pieces.push(branch(.4),branch(1.6));
  const conifer=buildKitConifer(kit,{...common,triangleTarget:9000,tiers:6,path:stems[0].pts,rad:stems[0].rad,from:.3,top:2,density:1,radius:1.6});
  assert.ok(conifer.some(m=>m.name==='KitConiferTop'));
  const geo=conifer[0].geometry;
  const lengths=new Set(Array.from(geo.attributes.uv.array,x=>x.toFixed(1)));
  assert.ok(lengths.has('0.4') && lengths.has('1.6'),'short and long branches both chosen');

  const opts={kitParams:{},length:4,cover:1,mask:{eval:()=>1},branching:0,upward:1,gravity:.2,
    count:3,clearance:.07,lod:0,seed:7};
  // Seven parallel stems with costly pieces. Even at 4k every stem gets a turn.
  const expensive={...leaf('clump'),idx:Uint32Array.from({length:900},(_,i)=>i%3),tris:300};
  const costly={...kit,twoSided:false,pieces:[expensive]};
  const strands={...costly,pieces:[expensive,{...expensive,guess:'vine',min:new V(-.04,-.7,0)}]};
  let note='';
  const arch = (target,topLeaves=.7)=>buildKitPatch(strands,'vines',{...common,width:2,height:2,density:1,drop:1,arch:1,
    topLeaves,target,report:text=>note=text});
  const sparseVines=arch(4000);
  assert.deepEqual(sparseVines.map(m=>m.name),['KitVines','KitVineLeaves']);
  assert.ok(sparseVines.reduce((n,m)=>n+m.geometry.index.count/3,0)<=4000);
  const enough=Number(note.match(/target of (.+?) fits/)[1].replace(/[^0-9]/g,''));
  note='';
  assert.ok(arch(enough)[0].geometry.index.count>sparseVines[0].geometry.index.count);
  assert.equal(note,'');
  assert.equal(arch(4000,0).length,1);
  // A local +Y line aims out of the wall on a dome. Flat XY ivy keeps +Z.
  const dome=piece('clump',[0,0,0,0,.1,0,.05,0,.04]);
  const direction = (p,axis='auto')=>{
    const mesh=climb({...costly,pieces:[p]}, {...opts,kitParams:{kitClumpAxis:axis}}, 9000)
      .find(m=>m.name==='Climber_clump');
    const pos=mesh.geometry.attributes.position;
    return new V().fromBufferAttribute(pos,1).sub(new V().fromBufferAttribute(pos,0)).normalize().z;
  };
  assert.ok(direction(dome)>.999);
  assert.ok(Math.abs(direction(dome,'front'))<1e-5);
  assert.ok(Math.abs(direction(piece('clump',[0,0,0,0,.1,0,.05,0,0])))<1e-5);
  // The local Y and Z edges of a shelf must stay vertical and horizontal.
  const shelf=piece('mushroom',[0,0,0,0,.1,0,0,0,.2]);
  const growOn=(angle,pieces=[shelf],params={},budget=4000,extent=3,lod=0)=>{
    const normal=new V(.6*Math.cos(angle),Math.sin(angle),.8*Math.cos(angle));
    const u=new V(.8,0,-.6), v=normal.clone().cross(u);
    const positions=[[-1,-1],[1,-1],[1,1],[-1,1]].flatMap(([x,y])=>
      u.clone().multiplyScalar(x*extent/2).addScaledVector(v,y*extent*.4).toArray());
    const meshes=climb({...costly,pieces},{...opts,kitParams:params,lod,
      starts:{points:{positions:[0,0,0]}},clearance:0,target:{meshes:[{positions,indices:[0,1,2,0,2,3]}]}},budget);
    return Object.fromEntries(meshes.map(m=>[m.name,m.geometry.attributes.position]));
  };
  const edge=(pos,i=0,k=1)=>new V().fromBufferAttribute(pos,i+k).sub(new V().fromBufferAttribute(pos,i));
  for (const angle of [0,.5,-.5]) {
    const caps=growOn(angle).Climber_mushroom;
    assert.ok(caps?.count>=3);
    for(let i=0;i<caps.count;i+=3) {
      assert.ok(edge(caps,i).normalize().y>.99999,'shelf mushroom tilted');
      assert.ok(edge(caps,i,2).normalize().distanceTo(new V(.6,0,.8))<1e-5,'shelf faces away from the wall');
    }
  }
  for(const angle of [1.3,-1.3,Math.PI/2,-Math.PI/2]) {
    const flat=growOn(angle,[shelf,dome]);
    assert.ok(flat.Climber_clump,'growth still reaches horizontal faces');
    assert.equal(flat.Climber_mushroom,undefined,'shelf on top or underside');
  }
  const sizes=[piece('clump',[-.3,0,0,.3,0,0,0,.2,.1]),piece('vine',[0,0,0,0,-.6,0,.04,0,0]),shelf];
  const growSized=(p={},budget=4000,extent=3,lod=0)=>growOn(0,sizes,p,budget,extent,lod);
  const base=growSized();
  const width=pos=>edge(pos).length();
  for(const [key,name] of [['kitStemSize','ClimberStems'],['kitLeafSize','Climber_clump'],['kitStrandSize','Climber_vine'],['kitDetailSize','Climber_mushroom']]) {
    const bigger=growSized({[key]:2});
    for(const role of ['ClimberStems','Climber_clump','Climber_vine','Climber_mushroom']) {
      assert.equal(bigger[role].count,base[role].count);
      assert.ok(Math.abs(width(bigger[role])/width(base[role])-(name===role?2:1))<1e-5,key+' changed the wrong size for '+role);
    }
  }
  // Compare identical samples on each support to cancel the seeded variation.
  const leafWidth=(...args)=>width(growSized(...args).Climber_clump);
  const factor=(...args)=>leafWidth({},...args)/leafWidth({kitAutoLeafSize:false},...args);
  assert.ok(Math.abs(factor()-2)<1e-5);
  assert.ok(factor()>factor(16000));
  assert.ok(factor(4000,6)>factor());
  assert.ok(Math.abs(factor(1600,3,2)-factor())<1e-5);
  assert.ok(Math.abs(leafWidth({kitAutoLeafSize:false},4000)-leafWidth({kitAutoLeafSize:false},16000))<1e-5);
  const legacy=growSized({kitClumpSize:1.75});
  const fixed=growSized({kitAutoLeafSize:false});
  for (const role of Object.keys(fixed)) assert.ok(Math.abs(width(legacy[role])/width(fixed[role])-1.75)<1e-5);
  const {nodeSetting,kitParamsOf}=await load('geo/kitNodes');
  const oldNode={nodeType:'kit_climber',params:{kitClumpSize:1.75,kitLeafSize:2}};
  assert.equal(nodeSetting(oldNode,'kitAutoLeafSize'),false);
  assert.equal(nodeSetting(oldNode,'kitStemSize'),1.75);
  assert.equal(nodeSetting(oldNode,'kitLeafSize'),2);
  assert.deepEqual(kitParamsOf(oldNode.params),oldNode.params);
  // A larger auto clump near a side edge can fill only the space left by Keep clear.
  const border=climb({...costly,pieces:[sizes[0]]},{...opts,starts:{points:{positions:[1.25,0,0]}},
    length:.5,clearance:.07},4000).find(m=>m.name==='Climber_clump');
  assert.ok(border && border.geometry.boundingBox.max.x<=1.43+1e-5);
  const starts={points:{positions:Array.from({length:7},(_,i)=>[(i-3)*.4,0,0]).flat()}};
  let message='';
  const run = budget=>climb(costly,{...opts,starts,count:7,cover:.8,report:m=>message=m},budget);
  const sparseWall=run(4000);
  assert.ok(sparseWall.reduce((n,m)=>n+m.geometry.index.count/3,0)<=4000);
  const coords=sparseWall.find(m=>m.name==='Climber_clump').geometry.attributes.position;
  assert.ok(coords.count>=21 && coords.array.some((x,i)=>i%3===0 && x>1) && coords.array.some((x,i)=>i%3===0 && x< -1));
  assert.deepEqual(run(4000)[1].geometry.attributes.position.array,coords.array);
  assert.match(message,/Left out/);
  const fit=Number(message.match(/target of (.+?) fits/)[1].replace(/[^0-9]/g,''));
  message='';
  assert.ok(run(fit)[1].geometry.attributes.position.count>coords.count);
  assert.equal(message,'');
  const support=await readSupport(new File([writeGlb([{name:'Wall',at:[8,0,0],shape:new Shape()
    .tri([-1,0,0],[1,0,0],[1,2,0],'light').tri([-1,0,0],[1,2,0],[-1,2,0],'light')}])],'wall.glb'));
  const plants=climb(kit,{...opts,support},9000);
  assert.ok(plants.some(m=>m.name==='Climber_vine'));
  assert.ok(plants.every(m=>m.geometry.boundingBox.min.x>6.8 && m.name!=='Wall'));
  assert.deepEqual(climb(kit,{...opts,mask:{eval:()=>0}},9000),[]);
  const hanging=climb(kit,{...opts,upward:0,gravity:1,length:1},9000);
  assert.ok(hanging[0].geometry.boundingBox.max.y>2.3 && hanging[0].geometry.boundingBox.min.y<1.6);
  const masked=climb(kit,{...opts,mask:{eval:({position})=>position[1]<.9?1:0}},9000);
  assert.ok(masked[0].geometry.boundingBox.max.y<.92);
  const target={meshes:[],curves:{splines:[{points:[-2,0,1,0,2,1,2,0,1]}]}};
  const arc=climb(kit,{...opts,target,length:6},9000);
  assert.ok(arc[0].geometry.boundingBox.max.x>1.9 && arc[0].geometry.boundingBox.max.y>1.9);
  const wall=(low,high)=>({positions:[-1,low,0,1,low,0,1,high,0,-1,high,0],indices:[0,1,2,0,2,3]});
  const opening=climb(kit,{...opts,target:{meshes:[wall(0,1),wall(1.3,2)]},starts:{points:{positions:[0,0,0]}}},9000);
  assert.ok(opening[0].geometry.boundingBox.max.y<.95,'keeps clear of the opening');
  const grp = new THREE.Group();
  grp.add(...plants);
  addWindData(grp);
  for(const m of grp.children) for(const key of ['uv2','uv3']) {
    const a=m.geometry.attributes[key];
    assert.equal(a.count,m.geometry.attributes.position.count);
    assert.ok(a.array.every(n=>n>=0 && n<=1));
  }
  assert.equal(unrealOptions({collision:'disabled'}).collision,'disabled');
  const trunkOnly = unrealOptions({collision:'trunk'});
  for (const kind of ['rock','bush','grass','other']) {
    assert.deepEqual(unrealSetup(trunkOnly,kind,1),unrealSetup(unrealOptions(),kind,1));
  }
  const setup = unrealSetup(trunkOnly,'tree',1);
  const stem = {
    level:0, length:8, pts:[new V(1,0,-1),new V(1,2,-1),new V(1,4,-1),new V(3,6,0),new V(5,8,2)],
    rad:[.8,.2,.17,.1,.02],
  };
  const thicker = {...stem,rad:[2,1,.6,.4,.1]};
  fitUnrealCollision(setup,[
    {...thicker,level:1}, {...thicker,root:true}, {...stem,rad:[.9,.1,.1,.1,.1]}, stem,
  ]);
  assert.equal(setup.collision,'capsule');
  assert.equal(setup.trunkOnly,true);
  assert.deepEqual(setup.capsules,[{a:[1,.2,-1],b:[1,5.56,-1],r:.2}], 'ignore roots, limbs, flare and crown lean');
  assert.equal(stem.pts[0].y,0,'fit does not alter the skeleton');
  const fallback = unrealSetup(trunkOnly,'tree',1);
  fitUnrealCollision(fallback,[{...stem,pts:[],rad:[]}]);
  assert.equal(fallback.capsules,undefined,'receiver supplies a centre proxy without a usable stem');
  assert.throws(()=>unrealOptions({variants:7}));
  assert.throws(()=>unrealOptions({screen:[.1,.8]}));
  const proto={meshes:[{}],instances:[]};
  const instance={geo:proto,position:[1,2,3],rotation:[0,0,0],scale:[1,2,3]};
  const layers=unrealLayers({meshes:[],instances:[instance,instance]});
  assert.equal(layers.get(proto).length,2);
  assert.deepEqual(layers.get(proto)[0].slice(0,3),[100,300,200]);
  assert.deepEqual(unrealTransform(new THREE.Matrix4().makeScale(1,2,3)).slice(-3),[1,3,2]);
  console.log('Plant growth and placement checks passed.');
} finally {
  await vite.close();
}
