import * as THREE from 'three';
import { buildGrassClump, makeFlowerHead, makeGrassBlade } from './geo/natureOps';
import { geoSetToThreeGroup } from './geo/meshOps';
import { mulberry32 } from './geo/fields';
import type { ForgeParams } from './types';
import type { MeshBuilder } from './forgeEngine';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const up = V(0, 1, 0);

/** Share the Studio blade and seed head geometry with the preset renderer. */
export function solidPatch(p: ForgeParams, lod: number, fern: boolean) {
  const height = fern ? p.bRxz * 1.12 : (p.gHMax + p.gHMin) * 0.5;
  const count = fern ? Math.max(4, Math.round(p.bCount / 7)) : p.gCount;
  const blade = makeGrassBlade({
    kind: fern ? 'fern' : 'reed',
    height,
    width: fern ? height * 0.063 : p.gWidth,
    segments: Math.max(2, (fern ? 9 : p.gSegs) - lod * 2),
    bend: fern ? 76 : p.gBend * 0.45,
    twist: 7,
    taper: fern ? 0.88 : p.gTaper,
    fold: fern ? p.bFold : 0.4,
    leaflets: [9, 6, 4][lod],
    colorBase: fern ? p.tLeafColor : p.gColor,
    colorTip: fern ? p.tLeafColor2 : p.gColor2,
  });
  const accent = fern
    ? null
    : makeFlowerHead({
        kind: 'cattail',
        size: height * 0.088,
        petals: 5,
        droop: 0,
        centerColor: '#743e23',
        petalColor: '#d3b16c',
        seed: p.seed,
      });
  if (accent) {
    const tip = blade.tip.points!;
    const rot = new THREE.Quaternion().setFromUnitVectors(up, V().fromArray(tip.normals));
    const at = V().fromArray(tip.positions);
    for (const mesh of accent.meshes) {
      for (let i = 0; i < mesh.positions.length; i += 3)
        V().fromArray(mesh.positions, i).applyQuaternion(rot).add(at).toArray(mesh.positions, i);
    }
    accent.meshes.push(...blade.geometry.meshes);
  }
  const patch = buildGrassClump(blade.geometry, accent, null, {
    count: Math.max(1, Math.round(count * [1, 0.72, 0.45][lod])),
    radius: fern ? p.bRxz * 0.12 : p.gRadius,
    splay: fern ? 41 : p.gLean,
    heightVar: fern ? 0.16 : (p.gHMax - p.gHMin) / (2 * height),
    accentRatio: 0.32,
    edgeFalloff: 0.16,
    colorJitter: 0.12,
    realize: true,
    seed: p.seed,
  });
  const group = geoSetToThreeGroup(patch.geometry);
  const meshes = group.children.slice() as THREE.Mesh[];
  group.clear();
  meshes.forEach((m, i) => {
    m.name = fern ? 'FernFronds' : i ? 'ReedHeads' : 'Reeds';
  });
  return meshes;
}

function face(mb: MeshBuilder, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: THREE.Color, both = false) {
  const n = V().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
  const start = mb.count;
  mb.vert(a, n, 0, 0, color);
  mb.vert(b, n, 1, 0, color);
  mb.vert(c, n, 0.5, 1, color);
  mb.tri(start, start + 1, start + 2);
  if (both) face(mb, c, b, a, color);
}

function leaf(mb: MeshBuilder, a: THREE.Vector3, tip: THREE.Vector3, width: THREE.Vector3, color: THREE.Color) {
  const mid = a.clone().lerp(tip, 0.42);
  face(mb, a, mid.clone().add(width), tip, color, true);
  face(mb, tip, mid.sub(width), a, color, true);
}

function tones(p: ForgeParams) {
  const dark = new THREE.Color(p.tLeafColor),
    light = new THREE.Color(p.tLeafColor2);
  return [dark, dark.clone().lerp(light, 0.43), light];
}

/** Ends meet on the same cross section at ±length/2. The elbow exits along +Z. */
export function hedge(mb: MeshBuilder, p: ForgeParams, lod: number) {
  const r = p.bRxz,
    h = 2 * p.bRy;
  const half = Math.max(r * 1.1, p.kitLength / 2);
  const border =
    p.bForm === 'corner'
      ? [
          [-half, -r],
          [r, -r],
          [r, half],
          [-r, half],
          [-r, r],
          [-half, r],
        ]
      : p.bForm === 'end'
        ? [
            [-half, -r],
            [half - r * 0.55, -r],
            [half, -r * 0.5],
            [half, r * 0.5],
            [half - r * 0.55, r],
            [-half, r],
          ]
        : [
            [-half, -r],
            [half, -r],
            [half, r],
            [-half, r],
          ];
  const shape = new THREE.Shape(border.map(([x, z]) => new THREE.Vector2(x, -z)));
  const core = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2);
  const pos = core.getAttribute('position');
  const palette = tones(p);
  for (let i = 0; i < pos.count; i += 3) {
    const a = V().fromBufferAttribute(pos, i),
      b = V().fromBufferAttribute(pos, i + 1),
      c = V().fromBufferAttribute(pos, i + 2);
    face(mb, a, b, c, palette[Math.min(a.y, b.y, c.y) > h * 0.99 ? 1 : 0]);
  }
  core.dispose();
  const rng = mulberry32(p.seed);
  const count = Math.round(p.bCount * [1, 0.54, 0.22][lod]);
  for (let i = 0; i < count; i++) {
    const top = rng() < 0.34;
    const returnLeg = p.bForm === 'corner' && rng() < 0.5;
    const side = rng() < 0.5 ? -1 : 1;
    const axis = returnLeg ? V(0, 0, 1) : V(1, 0, 0);
    const across = returnLeg ? V(1, 0, 0) : V(0, 0, 1);
    const from = returnLeg ? r : -half;
    const to = p.bForm === 'corner' && !returnLeg ? r : p.bForm === 'end' ? half - r * 0.55 : half;
    const len = Math.min(p.bSize * (0.33 + 0.37 * rng()), (to - from) * 0.45, r * 0.6, h * 0.3);
    const at = axis
      .clone()
      .multiplyScalar(from + len + rng() * (to - from - 2 * len))
      .addScaledVector(across, top ? (rng() * 2 - 1) * (r - len) : side * (r - 0.01))
      .addScaledVector(up, top ? h - 0.01 : len + rng() * (h - 2 * len));
    const tip = at
      .clone()
      .addScaledVector(up, len * (top ? 0.54 : 0.85))
      .addScaledVector(across, side * len * 0.48)
      .addScaledVector(axis, (rng() - 0.5) * len);
    leaf(mb, at, tip, axis.multiplyScalar(len * 0.45), palette[top ? 2 : 1]);
  }
}

/** Folded leaf silhouettes around a flat, three-tone crown, with optional willow sprays. */
export function crownLeaves(mb: MeshBuilder, p: ForgeParams, center: THREE.Vector3, radius: number, seed: number, lod: number) {
  const palette = tones(p);
  const rng = mulberry32(seed);
  const count = [42, 22, 9][lod];
  for (let i = 0; i < count; i++) {
    const angle = i * 2.39996 + rng() * 0.35;
    const y = ((i + 0.5) * 2) / count - 1;
    const dir = V(Math.cos(angle), 0, Math.sin(angle));
    const side = V(dir.z, 0, -dir.x);
    const at = center
      .clone()
      .addScaledVector(dir, Math.sqrt(1 - y * y) * radius * 0.8)
      .addScaledVector(up, y * radius * 0.66);
    const tip = at
      .clone()
      .addScaledVector(dir, radius * (0.34 + rng() * 0.22))
      .addScaledVector(up, radius * (y - 0.3) * 0.42);
    leaf(mb, at, tip, side.clone().multiplyScalar(radius * 0.16), palette[y > 0.35 ? 2 : y < -0.3 ? 0 : 1]);
    if (!p.tWeep || p.tWeep <= 0 || Math.abs(y) > 0.34) continue;
    const drop = Math.min(tip.y * 0.92, radius * p.tWeep * (1.55 + rng() * 1.8));
    let last = tip;
    const steps = [7, 5, 3][lod];
    for (let j = 1; j <= steps; j++) {
      const t = j / steps;
      const end = tip
        .clone()
        .addScaledVector(up, -drop * t)
        .addScaledVector(dir, radius * (0.23 * t + 0.07 * Math.sin(t * 5)));
      const width = side.clone().multiplyScalar(radius * (1.2 - t) * 0.055);
      face(mb, last, last.clone().add(width), end, palette[0], true);
      face(mb, last.clone().add(width), end.clone().add(width), end, palette[0], true);
      leaf(mb, last, end.clone().addScaledVector(side, (j % 2 ? 1 : -1) * radius * 0.22), width, palette[1 + (j % 2)]);
      last = end;
    }
  }
}

export function palmFruit(mb: MeshBuilder, p: ForgeParams, top: THREE.Vector3, lod: number) {
  const rng = mulberry32(p.seed);
  const color = new THREE.Color(p.tFruitColor);
  const count = Math.round(p.tFruit * [16, 11, 6][lod]);
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996,
      radius = p.tFruitSize * (0.82 + rng() * 0.33);
    const at = top.clone().add(V(Math.cos(a) * radius * 1.35, -radius * (0.5 + i * 0.29), Math.sin(a) * radius * 1.35));
    const geo = new THREE.IcosahedronGeometry(radius, 0).scale(1, 1.22, 1).translate(at.x, at.y, at.z);
    const pos = geo.getAttribute('position');
    for (let j = 0; j < pos.count; j += 3)
      face(mb, V().fromBufferAttribute(pos, j), V().fromBufferAttribute(pos, j + 1), V().fromBufferAttribute(pos, j + 2), color);
    geo.dispose();
  }
}
