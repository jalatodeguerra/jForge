import { CylinderGeometry } from 'three';
import { invalid } from './contract.mjs';

export const modelingNodes = {
  cli_bevel_box: { size: [2, 1, 1], bevel: 0.06 },
  cli_profile: { rings: [[0, 0.8], [0.7, 1], [1, 0.4]], sides: 12 },
  cli_shade: { smooth: false, range: [0, 1], ramp: [[0, '#acb7bd'], [1, '#ffffff']] },
};

const types = {
  cli_bevel_box: ['size', 'bevel'],
  cli_profile: ['rings', 'sides', 'section'],
  cli_shade: ['smooth', 'range', 'ramp'],
};

function box({ size, bevel: b }, field) {
  if (!Array.isArray(size) || size.length !== 3 || !size.every(Number.isFinite) ||
      !Number.isFinite(b) || b <= 0 || 2 * b >= Math.min(...size))
    invalid(field, 'Use three positive dimensions and a bevel below half the smallest dimension');
  const [w, h, d] = size.map(v => v / 2);
  // A short diagonal at each cap corner keeps all eight edges non-degenerate.
  return [[-h, b], [b - h, 0], [h - b, 0], [h, b]].map(([y, inset]) => {
    const x = w - inset, z = d - inset, c = Math.min(b - inset * 0.9, x / 2, z / 2);
    return { y, rim: [[-x+c,z],[x-c,z],[x,z-c],[x,-z+c],[x-c,-z],[-x+c,-z],[-x,-z+c],[-x,z-c]] };
  });
}

function profile({ rings, sides = 12, section }, field) {
  if (!Array.isArray(rings) || rings.length < 2 || rings.length > 25)
    invalid(field + '.rings', 'Use 2 to 25 rings from bottom to top');
  if (section === undefined) {
    if (!Number.isInteger(sides) || sides < 3 || sides > 48) invalid(field + '.sides', 'Use 3 to 48 sides');
    section = Array.from({ length: sides }, (_, i) => {
      const angle = 2 * Math.PI * i / sides;
      return [Math.sin(angle), Math.cos(angle)];
    });
  }
  if (!Array.isArray(section) || section.length < 3 || section.length > 48 ||
      !section.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)))
    invalid(field + '.section', 'Use 3 to 48 [x,z] points');
  // Caps are triangle fans. Every sector must face outward and wind around the origin once.
  let turn = 0;
  for (const [i, [x, z]] of section.entries()) {
    const [u, v] = section[(i + 1) % section.length];
    const angle = Math.atan2(z * u - x * v, x * u + z * v);
    if (!(angle > 0 && angle < Math.PI)) invalid(field + '.section', 'Order points from +Z towards +X about the origin');
    turn += angle;
  }
  if (Math.abs(turn - Math.PI * 2) > 1e-6) invalid(field + '.section', 'Section must make exactly one turn');
  return rings.map((r, i) => {
    if (!Array.isArray(r) || ![2, 3].includes(r.length) || !r.every(Number.isFinite) ||
        r[1] <= 0 || r[2] <= 0 || (i && r[0] <= rings[i-1][0]))
      invalid(field + '.rings[' + i + ']', 'Expected [y, radiusX, optional radiusZ] with increasing y and positive radii');
    return { y: r[0], rim: section.map(([x, z]) => [x * r[1], z * (r[2] ?? r[1])]) };
  });
}

// Sample the same indexed primitive as jForge, including UV seams and separate cap vertices.
// Evaluating the three curves at vertex indices hits their knots exactly.
function solid(rows, emit, link, field) {
  const sides = rows[0].rim.length, heightSegs = rows.length - 1;
  const mesh = emit('mesh_cylinder', { radiusTop: 1, radiusBottom: 1, height: 1, sides, heightSegs }, -1, -1);
  const cylinder = new CylinderGeometry(1, 1, 1, sides, heightSegs);
  const attr = cylinder.getAttribute('position');
  const points = Array.from({ length: attr.count }, (_, i) => {
    const row = rows[Math.round((attr.getY(i) + 0.5) * heightSegs)];
    const x = attr.getX(i), z = attr.getZ(i);
    if (x === 0 && z === 0) return [0, row.y, 0];
    const index = Math.round(Math.atan2(x, z) * sides / (2 * Math.PI));
    const [u, v] = row.rim[(index + sides) % sides];
    return [u, row.y, v];
  });
  cylinder.dispose();
  const last = points.length - 1;
  const index = emit('input_index', {}, -5);
  const unit = emit('map_range', { fromMin: 0, fromMax: last, toMin: 0, toMax: 1 }, -4);
  link(index, 'index', unit, 'value');
  const xyz = emit('combine_xyz', {}, -2);
  const offset = [], span = [];
  for (const [i, name] of ['x','y','z'].entries()) {
    const values = points.map(p => p[i]);
    const lo = Math.min(...values), extent = Math.max(...values) - lo;
    if (!Number.isFinite(Math.fround(extent)) || !(Math.fround(extent) > 0)) invalid(field, 'Invalid profile bounds');
    offset.push(lo);
    span.push(extent);
    const curve = JSON.stringify(values.map((v, j) => [j / last, (v - lo) / extent]));
    const axis = emit('float_curve', { curve }, -3, i - 1);
    link(unit, 'result', axis, 'value');
    link(axis, 'value', xyz, name);
  }
  const scale = emit('vector_math', { op: 'mul', b: span }, -1);
  const out = emit('set_position', { offset }, 0);
  link(xyz, 'vector', scale, 'a');
  link(scale, 'vector', out, 'position');
  link(mesh, 'geometry', out, 'geometry');
}

function shade({ smooth, range, ramp }, emit, link, edge, field) {
  if (typeof smooth !== 'boolean') invalid(field + '.smooth', 'Choose smooth or faceted shading with a boolean');
  const normals = emit('set_shade_smooth', { smooth }, ramp === undefined ? 0 : -1, ramp === undefined ? 0 : -1);
  edge.target = normals;
  if (range === undefined && ramp === undefined) return;
  if (!Array.isArray(range) || range.length !== 2 || !range.every(Number.isFinite) || range[0] >= range[1] ||
      !Array.isArray(ramp) || ramp.length < 2 || !ramp.every((s, i) => Array.isArray(s) && s.length === 2 &&
        Number.isFinite(s[0]) && s[0] >= 0 && s[0] <= 1 && (!i || s[0] > ramp[i-1][0]) && /^#[\da-f]{6}$/i.test(s[1])))
    invalid(field, 'Use a height range [min,max] and increasing [0..1,"#rrggbb"] tint stops');
  const pos = emit('input_position', {}, -4);
  const axes = emit('separate_xyz', {}, -3);
  const unit = emit('map_range', { fromMin: range[0], fromMax: range[1], toMin: 0, toMax: 1, clamp: true }, -2);
  const colors = emit('color_ramp', { ramp: JSON.stringify(ramp) }, -1);
  const out = emit('set_vertex_color', { blendMode: 'multiply' }, 0);
  link(pos, 'position', axes, 'vector');
  link(axes, 'y', unit, 'value');
  link(unit, 'result', colors, 'fac');
  link(colors, 'color', out, 'color');
  link(normals, 'geometry', out, 'geometry');
}

// Expand per variant, leaving both the input graph and native overrides untouched.
export function expandModel(graph, overrides) {
  if (!graph.nodes.some(n => Object.hasOwn(types, n?.data?.nodeType))) return;
  const edges = graph.edges.map(e => ({ ...e })), nodes = [];
  const used = new Set([...graph.nodes, ...edges].map(n => n?.id));
  // Do not accidentally repair a dangling edge or unknown override by generating its ID.
  for (const e of edges) { used.add(e.source); used.add(e.target); }
  for (const id of Object.keys(overrides)) used.add(id);
  const nodeParams = Object.assign(Object.create(null), overrides);
  for (const n of graph.nodes) {
    const type = n?.data?.nodeType;
    if (!Object.hasOwn(types, type)) { nodes.push(n); continue; }
    const field = 'nodes.' + n.id;
    if (!n.data.params || typeof n.data.params !== 'object' || Array.isArray(n.data.params))
      invalid(field, 'Expected data.params');
    const params = { ...n.data.params, ...nodeParams[n.id] };
    delete nodeParams[n.id];
    for (const key of Object.keys(params)) if (!types[type].includes(key)) invalid(field + '.' + key, 'Unknown ' + type + ' parameter');
    const inputs = edges.filter(e => e.target === n.id);
    let seq = 0;
    function next() {
      let id;
      do { id = n.id + '__' + (++seq); } while (used.has(id));
      used.add(id);
      return id;
    }
    function emit(nodeType, params, col, row = 0) {
      const id = col ? next() : n.id;
      const position = { x: (n.position?.x ?? 0) + col * 290, y: (n.position?.y ?? 0) + row * 340 };
      nodes.push({ ...n, id, position, data: { nodeType, params, label: col ? nodeType : n.data.label || id } });
      return id;
    }
    function link(source, sourceHandle, target, targetHandle) {
      edges.push({ id: next(), source, sourceHandle, target, targetHandle });
    }
    if (type === 'cli_shade') {
      if (inputs.length !== 1 || inputs[0].targetHandle !== 'geometry') invalid(field, 'Connect one geometry input');
      shade(params, emit, link, inputs[0], field);
    } else {
      if (inputs.length) invalid(field, 'Profile primitives accept parameters only');
      if (params.sides !== undefined && params.section !== undefined) invalid(field, 'Choose sides or section');
      solid(type === 'cli_bevel_box' ? box(params, field) : profile(params, field), emit, link, field);
    }
  }
  return { graph: { ...graph, nodes, edges }, nodeParams };
}
