import test from 'node:test';
import assert from 'node:assert/strict';
import { discoverShape, optimizeShape } from '../src/cli/autoFit.mjs';

function assembly() {
  const graph = { nodes: [], edges: [] };
  function add(id, nodeType, params = {}, target) {
    graph.nodes.push({ id, data: { nodeType, params } });
    if (target) graph.edges.push({ source: id, target, targetHandle: 'geometry' });
  }
  add('out', 'group_output');
  add('last', 'transform_geometry', {}, 'out');
  add('union', 'join_geometry', {}, 'last');
  function part(id, transform, type = 'mesh_cube', shape = {}) {
    add(id, 'transform_geometry', transform, 'union');
    add(id+'-mesh', type, shape, id);
  }
  return { graph, part, discover: overrides => discoverShape({ files: { graph: { original: graph } } }, overrides) };
}

const close = (x,y) => assert(Math.abs(x-y) < 1e-8, x+' does not match '+y);

test('opposing pairs rotate around their shared center and exclude unrelated and driven nodes', () => {
  const { graph, part, discover } = assembly();
  for (const [i,[x,y]] of [[2,0],[0,2],[-2,0],[0,-2]].entries())
    part('p'+i, { translation:[3+x,4+y,7], rotation:[0,0,i*90] });
  part('other', { translation:[2,1,7] });
  const { base, linked } = discover();
  const spin = linked.find(c => c.name === 'axis.spin');
  assert.deepEqual(spin.nodes.slice().sort(), ['p0','p1','p2','p3']);
  const patch = spin.update(base,90);
  close(patch.p0.translation[0],3);
  close(patch.p0.translation[1],6);
  assert(!('other' in base));
  graph.edges.push({ source:'driver',target:'p0',targetHandle:'rotation' });
  assert.equal(discover().linked.length,0);
});

test('stack fitting locks the top and adjusts all matching profiles with their own radii', () => {
  const { part, discover } = assembly();
  for (const [i,y] of [1,2].entries()) part('tier'+i, { translation:[0,y,0] }, 'cli_profile',
    { rings:[[0,2],[0.5,1.2],[1,0.2]], sides:8 });
  const { base, linked } = discover({ 'tier1-mesh': { rings:[[0,1],[0.5,0.7],[1,0.1]] } });
  const patch = linked.find(c => c.name === 'stack.height').update(base,-0.1);
  close(patch.tier1.translation[1]+patch.tier1.scale[1],3);
  close(patch.tier0.translation[1]+patch.tier0.scale[1],patch.tier1.translation[1]);
  assert.equal(linked.find(c => c.name === 'stack.radius').profiles.length,2);
  assert.equal(base['tier1-mesh'].rings[1][1],0.7);
});

test('an attachment orbits a round profile without moving the profile or its cap', () => {
  const { part, discover } = assembly();
  part('body', {}, 'cli_profile', { rings:[[0,1],[3,1]], sides:10 });
  part('detail', { translation:[1,2,0] });
  part('lid', { translation:[0,3.2,0] });
  part('ring', { translation:[0,4,0], rotation:[90,0,0] }, 'mesh_torus');
  const { base, linked } = discover();
  const patch = linked.find(c => c.name === 'attachment.orbit').update(base,90);
  assert.deepEqual(Object.keys(patch),['detail']);
  close(patch.detail.translation[2],-1);
  const height = linked.find(c => c.name === 'cap.height').update(base,0.1);
  assert.deepEqual(height.ring.scale,[1,1,1.1]);
  close(height.ring.translation[1],4.1);
  assert.equal(discover({ detail: { translation:[0,2,0] } }).linked.some(c => c.name === 'attachment.orbit'), false);
});

test('a measured bracket can recover an intermediate maximum within the budget', async () => {
  const plan = assembly().discover();
  const targets = [{ angle:'front', target:{ aspect:1.005 } }];
  for (const budget of [1,3,4]) {
    const trials = [];
    let best = -Infinity;
    const result = await optimizeShape(plan, targets, budget, trials, async (params,patch) => {
      const yaw = patch.last.rotation[1];
      const score = 96-(yaw-2)**2;
      trials.push({ params, score, views:[{ aspect:1 }] });
      if (score > best) { best = score; return true; }
      return false;
    });
    assert.equal(trials.length,budget);
    if (budget === 4) {
      assert.equal(trials.at(-1).params.predicted,true);
      assert.equal(result.nodeParams.last.rotation[1],2);
      assert.equal(result.stages[0].selected,3);
    } else assert.deepEqual(result.nodeParams,{});
  }
});

test('coaxial sets slide with their hubs and leave unrelated beams in place', () => {
  const { part, discover } = assembly();
  for (const x of [-3,3]) {
    part('hub'+x, { translation:[x,1,1] });
    for (const [i,[y,z]] of [[2,0],[0,2],[-2,0],[0,-2]].entries())
      part('p'+x+i, { translation:[x,1+y,1+z], rotation:[90*i,0,0] });
  }
  part('beam', { translation:[1,3,5] });
  const { base, linked } = discover();
  const slide = linked.find(c => c.name === 'axis.slide');
  const moved = slide.update(base,0.2);
  assert.equal(slide.nodes.length,10);
  assert(!('beam' in moved));
  assert.deepEqual(moved['hub-3'].translation,[-3,1,1.2]);
  assert.deepEqual(moved.hub3.translation,[3,1,1.2]);
  const spin = linked.find(c => c.name === 'axis.spin');
  assert.equal(spin.nodes.length,8);
  const turned = spin.update(moved,90);
  for (const x of [-3,3]) {
    const [a,b] = [0,2].map(i => turned['p'+x+i].translation);
    close((a[1]+b[1])/2,1);
    close((a[2]+b[2])/2,1.2);
  }
});

test('automatic links stop at nested transforms, reject non-round bodies and avoid shearing a tilted cap', () => {
  const { graph, part, discover } = assembly();
  part('body', { scale:[2,1,1] }, 'cli_profile', { rings:[[0,1],[1,1]], sides:8 });
  part('detail', { translation:[1,0,0] });
  part('button', { translation:[0,1.5,0] });
  part('lid', { translation:[0,1.2,0], rotation:[20,0,0] });
  graph.nodes.push({ id:'nested',data:{ nodeType:'transform_geometry',params:{ translation:[1,2,0] } } });
  graph.edges.find(e => e.target === 'button').target = 'nested';
  graph.edges.push({ source:'nested',target:'button',targetHandle:'geometry' });
  assert.equal(discover().linked.length,0);
  const links = discover({ body:{ scale:[1,1,1] } }).linked;
  assert.deepEqual(links.find(c => c.name === 'attachment.orbit').nodes,['detail']);
});
