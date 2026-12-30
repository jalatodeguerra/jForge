import { Euler, Quaternion, Vector3 } from 'three';
import { invalid } from './contract.mjs';
import { object } from './recipe.mjs';

const zero = [0, 0, 0];
const unit = [1, 1, 1];
const axes = ['translation', 'rotation', 'scale'];
const rad = Math.PI / 180;
const vector = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);

function validate(value, field) {
  if (!object(value) || !Object.keys(value).length ||
      !Object.entries(value).every(([key, v]) => axes.includes(key) && vector(v) && (key !== 'scale' || v.every(n => n > 0))))
    invalid(field, 'Use three numbers for translation, rotation in degrees or positive scale');
}

function neighborhood(step) {
  const values = [];
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 3; i++) values.push({ translation: zero.map((_, j) => i === j ? step * sign : 0) });
    values.push({ scale: unit.map(n => n + 0.05 * sign) });
  }
  return values;
}

export function prepareComponents(groups, job, overrides = {}) {
  const field = '--components.' + job.spec.id;
  if (!Array.isArray(groups) || !groups.length || groups.length > 32) invalid(field, 'Specify 1 to 32 component groups');
  const graph = job.files.graph.graph;
  const source = job.files.graph.original ?? graph;
  const byId = new Map(source.nodes.map(n => [n.id, n]));
  let profiles = false;
  const base = Object.create(null);
  let count = 0;
  const stages = groups.map((group, i) => {
    const at = field + '[' + i + ']';
    if (!object(group) || Object.keys(group).some(k => !['name', 'nodes', 'pivot', 'step', 'candidates'].includes(k)) ||
        !Array.isArray(group.nodes) || !group.nodes.length || new Set(group.nodes).size !== group.nodes.length ||
        (group.name !== undefined && (typeof group.name !== 'string' || !group.name.trim())) ||
        (group.pivot !== undefined && !vector(group.pivot))) invalid(at, 'Use unique node IDs, an optional name and optional pivot vector');
    const { nodes, pivot, name = nodes.join('+'), step = 0.05 } = group;
    if (!Number.isFinite(step) || step <= 0 || (group.step !== undefined && group.candidates !== undefined))
      invalid(at, 'Choose a positive translation step or explicit candidates');
    const profile = byId.get(nodes[0])?.data.nodeType === 'cli_profile';
    for (const id of nodes) {
      const node = byId.get(id);
      if (profile) {
        if (node?.data.nodeType !== 'cli_profile' || group.pivot !== undefined || group.step !== undefined)
          invalid(at, 'Group profile nodes separately and use ringScale candidates');
        const rings = overrides[id]?.rings ?? node.data.params.rings;
        base[id] = { rings };
        profiles = true;
        continue;
      }
      if (node?.data.nodeType !== 'transform_geometry' ||
          graph.edges.some(e => e.target === id && axes.includes(e.targetHandle)))
        invalid(at, 'Expected transform_geometry with unconnected transform controls', { actual: id });
      const { translation = zero, rotation = zero, scale = unit } = { ...node.data.params, ...job.spec.source.nodeParams[id] };
      base[id] = { translation, rotation, scale };
      validate(base[id], at + '.' + id);
    }
    const candidates = group.candidates === undefined ? neighborhood(step) : group.candidates;
    if (!Array.isArray(candidates) || !candidates.length || candidates.length > 32)
      invalid(at, 'Choose 1 to 32 candidates per stage');
    count += candidates.length;
    if (count > 256) invalid(field, 'Limit the search to 256 candidates per item');
    for (const patch of candidates) {
      if (profile) {
        if (!object(patch) || Object.keys(patch).length !== 1 || !Array.isArray(patch.ringScale) ||
            !nodes.every(id => base[id].rings.length === patch.ringScale.length) ||
            !patch.ringScale.every(n => Number.isFinite(n) && n > 0))
          invalid(at, 'Give one positive ringScale factor per ring in each profile');
        continue;
      }
      validate(patch, at);
      if (nodes.length > 1 && patch.scale && new Set(patch.scale).size !== 1)
        invalid(at, 'Use uniform scale for linked parts to preserve their relative orientations');
    }
    return { nodes, pivot, name, candidates, profile };
  });
  return { base, stages, profiles };
}

// Linked transforms are peers in the same parent space. Scale and rotate their
// origins about a shared pivot before adding the translation. Preserve local XYZ rotations.
export function moveParts(current, { nodes, pivot, profile }, { translation = zero, rotation, scale = unit, ringScale }) {
  if (profile) {
    return Object.fromEntries(nodes.map(id => [id, {
      rings: current[id].rings.map(([y, ...radii], i) => [y, ...radii.map(r => r * ringScale[i])]),
    }]));
  }
  const next = Object.create(null);
  const center = pivot ? new Vector3(...pivot) : nodes.reduce((sum, id) =>
    sum.add(new Vector3(...current[id].translation)), new Vector3()).divideScalar(nodes.length);
  const quaternion = xyz => new Quaternion().setFromEuler(new Euler(...xyz.map(deg => deg * rad), 'XYZ'));
  for (const id of nodes) {
    const before = current[id];
    const position = new Vector3(...before.translation).sub(center).multiply(new Vector3(...scale));
    let angles = before.rotation;
    if (rotation) {
      const turn = quaternion(rotation);
      position.applyQuaternion(turn);
      const euler = new Euler().setFromQuaternion(turn.multiply(quaternion(before.rotation)), 'XYZ');
      angles = [euler.x / rad, euler.y / rad, euler.z / rad];
    }
    next[id] = {
      translation: position.add(center).add(new Vector3(...translation)).toArray(),
      rotation: angles, scale: scale.map((factor, k) => factor * before.scale[k]),
    };
    validate(next[id], id);
  }
  return next;
}
