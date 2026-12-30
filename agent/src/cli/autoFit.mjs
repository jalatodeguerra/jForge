import { invalid } from './contract.mjs';
import { canonical, mergeNodes } from './recipe.mjs';

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const vector = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);

// Walk backwards from the geometry output. Only a transform downstream of
// every join can change the entire shape without moving separate parts apart.
export function discoverShape(job, overrides = {}) {
  const graph = job.files.graph.original ?? job.files.graph.graph;
  const nodes = new Map(graph.nodes.map(n => [n.id, n]));
  const inputs = new Map(graph.nodes.map(n => [n.id, []]));
  for (const e of graph.edges) inputs.get(e.target)?.push(e);
  const outputs = graph.nodes.filter(n => n.data.nodeType === 'group_output');
  const reachable = new Set();
  const stack = outputs.map(n => n.id);
  while (stack.length) {
    const id = stack.pop();
    if (reachable.has(id)) continue;
    reachable.add(id);
    for (const edge of inputs.get(id) ?? []) stack.push(edge.source);
  }
  const base = Object.create(null);
  const params = n => ({ ...n.data.params, ...overrides[n.id] });
  let root = outputs.length === 1 ? outputs[0] : null;
  const visited = new Set();
  while (root && !visited.has(root.id)) {
    visited.add(root.id);
    const incoming = inputs.get(root.id);
    if (root.data.nodeType === 'transform_geometry') {
      const { scale = [1,1,1], rotation = [0,0,0] } = params(root);
      const editable = key => !incoming.some(e => e.targetHandle === key);
      const controls = {};
      if (editable('scale') && vector(scale) && scale.every(n => n > 0)) controls.scale = scale;
      if (editable('rotation') && vector(rotation)) controls.rotation = rotation;
      if (Object.keys(controls).length) { base[root.id] = controls; break; }
    }
    const geo = incoming.filter(e => e.targetHandle === 'geometry');
    root = geo.length === 1 ? nodes.get(geo[0].source) : null;
  }
  const pose = Object.keys(base)[0];
  const profiles = [], boxes = new Map();
  for (const n of graph.nodes) {
    if (!reachable.has(n.id)) continue;
    if (n.data.nodeType === 'cli_profile') {
      const { rings } = params(n);
      base[n.id] = { rings };
      profiles.push(n.id);
    }
    if (n.data.nodeType === 'cli_bevel_box') {
      const { size, bevel } = params(n);
      // Adjust equal-sized repeated pieces together, keeping their centers
      // fixed. Leave clearance for the bevel even at the smallest scale.
      if (Math.min(...size) * 0.9 <= 2 * bevel) continue;
      const key = canonical(size);
      if (!boxes.has(key)) boxes.set(key, { ids: [], size, area: 0 });
      const group = boxes.get(key);
      group.ids.push(n.id);
      const [x,y,z] = size;
      group.area += x*y + x*z + y*z;
    }
  }
  const groups = [...boxes.values()].sort((a,b) => b.area - a.area).slice(0, 4);
  for (const { ids, size } of groups) for (const id of ids) base[id] = { size };
  if (!Object.keys(base).length) invalid(job.field, 'Automatic fitting needs an output transform, cli_profile or adjustable cli_bevel_box');
  return { base, pose, profiles, groups };
}

// Small, bounded coordinate search. The reference determines the initial
// aspect correction. Subsequent sweeps use the best measured state and
// progressively smaller steps. Both signs always start at the same state.
export async function optimizeShape(plan, targets, budget, trials, trial) {
  const { base, pose, profiles, groups } = plan;
  let current = base, best = 0;
  await trial({}, base);
  const stages = [];
  const done = () => trials.length >= budget || trials[best].score === 100;
  const probe = async (control, steps, update) => {
    if (done()) return;
    const origin = current, start = best;
    for (const step of steps) {
      if (done()) break;
      const patch = mergeNodes(origin, update(origin, step));
      if (await trial({ control, step }, patch)) {
        current = patch;
        best = trials.length - 1;
      }
    }
    stages.push({ control, start, selected: best });
  };
  const scale = base[pose]?.scale;
  const rotation = base[pose]?.rotation;
  const stretch = axes => (state, step) => ({ [pose]: {
    scale: state[pose].scale.map((v, i) => axes.includes(i) ? clamp(v * (1 + step), scale[i] * 0.8, scale[i] * 1.2) : v),
  } });
  if (scale) {
    const ratios = targets.flatMap(({ angle, target }, i) => angle === 'top' ? [] : [target.aspect / trials[0].views[i].aspect]);
    if (ratios.length) {
      const step = clamp(ratios.reduce((a,b) => a+b, 0) / ratios.length - 1, -0.2, 0.2);
      if (Math.abs(step) > 0.002) await probe('aspect', [step, step/2], stretch([0,2]));
    }
  }
  for (let pass = 0; pass < 6 && !done(); pass++) {
    const factor = 0.5 ** pass;
    const pair = n => [-n * factor, n * factor];
    if (rotation) await probe('yaw', pair(4), (state, step) => {
      const [x,y,z] = state[pose].rotation;
      return { [pose]: { rotation: [x,y+step,z] } };
    });
    if (scale) for (const i of [0,2]) await probe('scale.' + 'xyz'[i], pair(0.055), stretch([i]));
    // Smooth overlapping radial controls preserve ring order and elliptical sections.
    for (const center of [0.5, 0.2, 0.8]) {
      for (const id of profiles) {
        if (done()) break;
        const rings = base[id].rings;
        await probe(id + '.radius@' + center, pair(0.12), (state, step) => ({
          [id]: { rings: state[id].rings.map(([y,...radii], i) => {
            const t = (y-rings[0][0]) / (rings.at(-1)[0]-rings[0][0]);
            const amount = step * Math.max(0, 1 - Math.abs(t-center)/0.45);
            return [y, ...radii.map((r,j) => clamp(r*(1+amount), rings[i][j+1]*0.75, rings[i][j+1]*1.25))];
          }) },
        }));
      }
    }
    for (const { ids, size } of groups) {
      const axis = size.indexOf(Math.min(...size));
      await probe(ids[0] + '.thickness', pair(0.06), (state, step) => Object.fromEntries(ids.map(id =>
        [id, { size: state[id].size.map((v,i) => i === axis ? clamp(v*(1+step), size[i]*0.9, size[i]*1.1) : v) }])));
    }
  }
  const nodeParams = Object.fromEntries(Object.entries(current).filter(([id, value]) => canonical(value) !== canonical(base[id])));
  return { stages, nodeParams };
}
