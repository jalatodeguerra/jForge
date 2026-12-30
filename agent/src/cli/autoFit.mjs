import { linkedControls } from './shapeGroups.mjs';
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
  const linked = outputs.length === 1 ? linkedControls(pose ?? outputs[0].id, nodes, inputs, params, base) : [];
  if (!Object.keys(base).length) invalid(job.field, 'Automatic fitting needs an output transform, cli_profile or adjustable cli_bevel_box');
  return { base, pose, profiles, groups, linked };
}

function radiusChange(base, ids, center) {
  return (state, step) => Object.fromEntries(ids.map(id => {
    const rings = base[id].rings;
    return [id, { rings: state[id].rings.map(([y,...radii], i) => {
      const t = (y-rings[0][0]) / (rings.at(-1)[0]-rings[0][0]);
      const amount = step * Math.max(0, 1 - Math.abs(t-center)/0.45);
      return [y, ...radii.map((r,j) => clamp(r*(1+amount), rings[i][j+1]*0.75, rings[i][j+1]*1.25))];
    }) }];
  }));
}

// Estimate a peak from a bracket of three real scores. Interpolate between
// samples or extend a rising slope by half a step. The estimate must still
// win a full, budgeted render against the best recipe.
function correction(left, middle, right) {
  const curvature = 2*middle - left - right;
  if (curvature <= 0) return left === right ? 0 : Math.sign(right-left)*1.5;
  return clamp((right-left)/(2*curvature), -1.5, 1.5);
}

export async function optimizeShape(plan, targets, budget, trials, trial) {
  const { base, pose, profiles, groups, linked = [] } = plan;
  let current = base, best = 0;
  await trial({}, base);
  const stages = [];
  const done = () => trials.length >= budget || trials[best].score === 100;
  const probe = async ({ name: control, nodes, update }, steps, interpolate = false) => {
    if (done()) return;
    const origin = current, start = best;
    const attempt = async (step, predicted = false) => {
      const patch = mergeNodes(origin, update(origin, step));
      const count = trials.length;
      if (await trial({ control, step, ...(predicted && { predicted }) }, patch)) {
        current = patch;
        best = trials.length - 1;
      }
      if (trials.length > count) return trials.at(-1).score;
    };
    const scores = [];
    for (const step of steps) {
      if (done()) break;
      scores.push(await attempt(step));
    }
    if (interpolate && !done() && scores.length === 2 && scores.every(Number.isFinite)) {
      const t = correction(scores[0], trials[start].score, scores[1]);
      // Skip points within 15% of a step of an existing sample.
      if (Math.abs(t) >= 0.15 && Math.abs(Math.abs(t)-1) >= 0.15) await attempt(t * steps[1], true);
    }
    stages.push({ control, nodes, start, selected: best });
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
      if (Math.abs(step) > 0.02) await probe({ name: 'aspect', update: stretch([0,2]) }, [step, step/2]);
    }
  }

  const primary = linked.map(c => c.profiles ? { ...c, update: radiusChange(base, c.profiles, 0.5) } : c);
  if (rotation) primary.push({ name: 'yaw', step: 4, update: (state, step) => {
    const [x,y,z] = state[pose].rotation;
    return { [pose]: { rotation: [x,y+step,z] } };
  } });
  if (scale) for (const i of [2,0]) primary.push({ name: 'scale.' + 'xyz'[i], step: 0.055, update: stretch([i]) });
  const detail = [];
  for (const center of [0.5, 0.2, 0.8]) for (const id of profiles)
    detail.push({ name: id + '.radius@' + center, step: 0.12, update: radiusChange(base, [id], center) });
  for (const { ids, size } of groups) {
    const axis = size.indexOf(Math.min(...size));
    const box = { name: ids[0] + '.thickness', step: 0.09, update: (state, step) => Object.fromEntries(ids.map(id =>
      [id, { size: state[id].size.map((v,i) => i === axis ? clamp(v*(1+step), size[i]*0.9, size[i]*1.1) : v) }])) };
    // A long thin rail has little area, yet its thickness can dominate the outline.
    if (Math.max(...size) > 20*size[axis]) primary.unshift(box);
    else detail.push(box);
  }
  for (let pass = 0; pass < 6 && !done(); pass++) {
    const factor = 0.5 ** pass;
    if (pass) {
      const gains = new Map(stages.map(s => [s.control, trials[s.selected].score - trials[s.start].score]));
      primary.sort((a,b) => gains.get(b.name)-gains.get(a.name));
    }
    for (const c of primary) {
      if (done()) break;
      await probe(c, [-c.step * factor, c.step * factor], true);
    }
    // Reserve part of a short run for finer probes of productive controls
    // instead of using the entire budget on the first sweep of small details.
    const improved = best !== 0;
    const reserve = improved && primary.length && pass === 0 ? 3 : 0;
    for (const c of detail) {
      if (done() || budget-trials.length <= reserve) break;
      await probe(c, [-c.step * factor, c.step * factor]);
    }
  }
  const nodeParams = Object.fromEntries(Object.entries(current).filter(([id, value]) => canonical(value) !== canonical(base[id])));
  return { stages, nodeParams };
}
