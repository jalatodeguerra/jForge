import { Euler, Vector3 } from 'three';
import { moveParts } from './components.mjs';
import { canonical } from './recipe.mjs';

const zero = [0, 0, 0];
const unit = [1, 1, 1];
const near = (a,b) => Math.abs(a-b) < 1e-5;
const axisVector = (axis, value) => zero.map((_, i) => axis === i ? value : 0);
const vector = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);

// Stop at the first transform on each branch. Crossing another transform or
// a geometry operation could put apparently adjacent parts in different frames.
function peers(root, nodes, inputs, params) {
  const visited = new Set(), stack = [root], parts = [];
  while (stack.length) {
    const id = stack.pop();
    if (visited.has(id)) continue;
    visited.add(id);
    const node = nodes.get(id);
    if (!node) continue;
    const incoming = inputs.get(id);
    const geo = incoming.filter(e => e.targetHandle === 'geometry');
    if (id !== root && node.data.nodeType === 'transform_geometry') {
      if (geo.length !== 1 || incoming.some(e => ['translation','scale','rotation'].includes(e.targetHandle))) continue;
      const { translation = zero, rotation = zero, scale = unit } = params(node);
      if (![translation, rotation, scale].every(vector) || scale.some(v => v <= 0)) continue;
      const shape = nodes.get(geo[0].source);
      if (shape) parts.push({ id, shape, translation, rotation, scale });
    } else if (id === root || ['join_geometry','set_material','cli_shade'].includes(node.data.nodeType)) {
      for (const edge of geo) stack.push(edge.source);
    }
  }
  return parts;
}

// Look for opposite pairs around a common horizontal shaft. Require multiple
// directions and matching geometry types, so a row of parallel boards won't spin.
function radialGroup(parts) {
  // Bound pair discovery on very large graphs. Other controls still apply.
  if (parts.length > 512) return;
  const centers = new Map();
  for (const axis of [0,2]) {
    const cross = 2-axis;
    const aligned = parts.filter(p => p.rotation.every((v,i) => i === axis || near(v,0)));
    for (let i = 0; i < aligned.length; i++) {
      const a = aligned[i];
      for (let j = 0; j < i; j++) {
        const b = aligned[j];
        if (a.shape.data.nodeType !== b.shape.data.nodeType ||
            !near(a.translation[axis], b.translation[axis]) ||
            !near(Math.abs((a.rotation[axis]-b.rotation[axis]) % 360), 180)) continue;
        const pivot = a.translation.map((v,k) => (v+b.translation[k])/2);
        const dy = a.translation[1]-pivot[1], dx = a.translation[cross]-pivot[cross];
        const radius = Math.hypot(dx, dy);
        if (radius < 1e-5) continue;
        const key = [axis, Math.round(pivot[1]*1e5), Math.round(pivot[cross]*1e5)].join('/');
        if (!centers.has(key)) centers.set(key, { pivot, axis, cross, members: new Set(), radius: 0, directions: new Set() });
        const group = centers.get(key);
        group.members.add(a).add(b);
        group.directions.add(Math.round(Math.atan2(dy,dx) * 180/Math.PI + 180) % 180);
        group.radius = Math.max(group.radius, radius);
      }
    }
  }
  return [...centers.values()].filter(g => g.directions.size >= 2).sort((a,b) => b.members.size-a.members.size)[0];
}

export function linkedControls(root, nodes, inputs, params, base) {
  const parts = peers(root, nodes, inputs, params);
  const controls = [];
  function register(name, members, step, update) {
    for (const { id, translation, rotation, scale } of members) base[id] = { translation, rotation, scale };
    controls.push({ name, step, nodes: members.map(p => p.id), update });
  }
  function link(name, members, step, change, pivot) {
    const group = { nodes: members.map(p => p.id), pivot };
    register(name, members, step, (state, amount) => moveParts(state, group, change(amount)));
  }
  // Transform scales use local axes. Only stretch a linked assembly when
  // every member maps a local axis to the vertical direction without shear.
  function height(name, members, step, y) {
    const axes = new Map();
    for (const p of members) {
      const rotation = new Euler(...p.rotation.map(a => a*Math.PI/180));
      const axis = [0,1,2].find(i => near(Math.abs(new Vector3(...axisVector(i,1)).applyEuler(rotation).y),1));
      if (axis === undefined) return;
      axes.set(p.id, axis);
    }
    register(name, members, step, (state, v) => {
      const patch = Object.create(null);
      for (const [id,axis] of axes) {
        const { translation: [x,h,z], scale } = state[id];
        patch[id] = {
          translation: [x, y + (h-y)*(1+v), z],
          scale: scale.map((s,i) => i === axis ? s*(1+v) : s),
        };
      }
      return patch;
    });
  }

  const radial = radialGroup(parts);
  if (radial) {
    const { members, pivot, axis, cross, radius } = radial;
    const plane = [...members].map(p => p.translation[axis]);
    const separated = Math.max(...plane) - Math.min(...plane) > radius;
    if (separated) {
      // Widely separated, coaxial sets slide as one, including concentric hubs.
      const linked = parts.filter(p => members.has(p) ||
        (near(p.translation[1], pivot[1]) && near(p.translation[cross], pivot[cross])));
      link('axis.slide', linked, radius * 0.25, v => ({ translation: axisVector(cross, v) }));
    }
    // The centroid of opposing pairs follows the shaft if a slide won.
    // Recompute it from the current state instead of using the original hub.
    link('axis.spin', [...members], 3, v => ({ rotation: axisVector(axis, v) }), separated ? undefined : pivot);
    if (!separated) link('axis.size', [...members], 0.045, v => ({ scale: unit.map(() => 1+v) }), pivot);
  }

  const upright = parts.filter(p => p.shape.data.nodeType === 'cli_profile' && near(p.rotation[0],0) && near(p.rotation[2],0));
  const centered = p => near(p.translation[0],0) && near(p.translation[2],0);
  const stacks = new Map();
  for (const p of upright.filter(centered)) {
    const { section, sides, rings } = params(p.shape);
    const key = canonical([section, sides, rings.length]);
    if (!stacks.has(key)) stacks.set(key, []);
    stacks.get(key).push(p);
  }
  for (const stack of stacks.values()) {
    if (stack.length < 2 || new Set(stack.map(p => p.translation[1])).size < 2) continue;
    // Keep the tip in place and preserve the relative overlap between tiers.
    const tip = Math.max(...stack.map(p => p.translation[1] + p.scale[1]*params(p.shape).rings.at(-1)[0]));
    height('stack.height', stack, 0.06, tip);
    const ids = [...new Set(stack.map(p => p.shape.id))];
    controls.push({ name: 'stack.radius', step: 0.12, nodes: ids, profiles: ids });
  }

  if (upright.length === 1 && centered(upright[0])) {
    const body = upright[0], { rings, section } = params(body.shape);
    const attachments = parts.filter(p => !centered(p));
    if (!section && near(body.scale[0], body.scale[2]) && attachments.length && rings.every(r => r.length === 2)) {
      // A compact cluster on one side of a surface of revolution can orbit
      // its centerline without turning the body or changing its cross-section.
      const [x,,z] = attachments[0].translation;
      if (attachments.every(({ translation: [u,,w] }) => x*u+z*w > 0.94*Math.hypot(x,z)*Math.hypot(u,w))) {
        link('attachment.orbit', attachments, 15, v => ({ rotation: [0,v,0] }), zero);
        const span = body.scale[1]*(rings.at(-1)[0]-rings[0][0]);
        link('attachment.height', attachments, span*0.04, v => ({ translation: [0,v,0] }));
      }
    }
    const top = body.translation[1]+rings.at(-1)[0]*body.scale[1];
    const above = parts.filter(p => p !== body && p.translation[1] > top);
    if (above.length > 1 && above.every(centered)) {
      const high = Math.max(...above.map(p => p.translation[1]));
      height('cap.height', above, 0.06, top);
      const end = above.filter(p => p.translation[1] === high);
      if (end.length === 1 && end[0].shape.data.nodeType === 'mesh_torus')
        link('cap.turn', end, 12, v => ({ rotation: [0,v,0] }));
    }
  }
  return controls;
}
