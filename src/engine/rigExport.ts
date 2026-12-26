/*
 * Skinned tree export with a looping wind clip.
 *
 * After ProcThreeTree / TreeGen Studio's skeletal export (MIT, SamG-Coder): bones follow the
 * grown branch graph (trunk first, then the heaviest main limbs, then their branches, within a
 * bone budget). Each vertex is weighted to the bones of the branch it hangs from, blending
 * between the two joints around it. Twigs without bones of their own follow their parent's
 * bone at the point they grow from. Leaf cards take one attachment per card, so a card never
 * tears. The `Wind` clip loops seamlessly: every bone turns on whole-number frequencies of the loop.
 */
import * as THREE from 'three';
import { components, isWood, nearest, SEG, skeleton, type WindBranch } from './windData';

export interface RigBranch extends WindBranch {
  rad: number[];
  par?: RigBranch;
  pt?: number;
}

export interface RigOptions {
  maxBones: number;
  /** Loop length in seconds */
  loop: number;
  /** 0..1 */
  strength: number;
  /** Wind direction around Y, degrees */
  dirDeg: number;
}

interface Joint {
  bone: THREE.Bone;
  pos: THREE.Vector3;
  t: number;
  level: number;
  lim: number;
}

const fract = (v: number) => v - Math.floor(v);
const hash1 = (n: number) => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453);

function at(b: RigBranch, t: number) {
  const n = b.pts.length;
  const f = Math.min(1, Math.max(0, t)) * (n - 1);
  const i = Math.min(Math.floor(f), n - 2);
  return b.pts[i].clone().lerp(b.pts[i + 1], f - i);
}

/**
 * Turns the meshes of `obj` (a built tree, LOD 0) into SkinnedMeshes sharing one skeleton,
 * and returns the wind clip. `branches` is the grown tree the object was built from.
 */
export function rigTree(obj: THREE.Object3D, branches: RigBranch[], o: RigOptions) {
  const budget = Math.max(4, Math.round(o.maxBones));
  // Joints per branch, by branch index
  const joints = new Map<number, Joint[]>();
  const idx = new Map<RigBranch, number>();
  branches.forEach((b, i) => idx.set(b, i));
  let count = 1;
  const root = new THREE.Bone();
  root.name = 'Root';
  const plan: { bi: number; ts: number[] }[] = [];
  // Trunks: 4 joints each; limbs by weight: 2 joints; then level 2: 1 joint
  const trunks = branches.map((b, i) => ({ b, i })).filter((x) => x.b.level === 0);
  for (const { i } of trunks) plan.push({ bi: i, ts: [0.02, 0.3, 0.55, 0.8] });
  const byWeight = (lv: number) =>
    branches
      .map((b, i) => ({ b, i, w: b.length * b.rad[0] * b.rad[0] }))
      .filter((x) => x.b.level === lv)
      .sort((a, b) => b.w - a.w);
  for (const { i } of byWeight(1)) plan.push({ bi: i, ts: [0, 0.5] });
  for (const { i } of byWeight(2)) plan.push({ bi: i, ts: [0] });
  const made: Joint[] = [];
  for (const { bi, ts } of plan) {
    const b = branches[bi];
    // A branch only gets bones when its parent has some, so the hierarchy stays connected.
    if (b.par && !joints.has(idx.get(b.par)!)) continue;
    const list: Joint[] = [];
    for (const t of ts) {
      if (count >= budget) break;
      const bone = new THREE.Bone();
      bone.name = `B${bi}_${Math.round(t * 100)}`;
      list.push({ bone, pos: at(b, t), t, level: b.level, lim: b.lim ?? -1 });
      count++;
    }
    if (!list.length) break;
    joints.set(bi, list);
    made.push(...list);
  }
  // Hierarchy: along a branch, then to the parent's joint just below the attachment.
  const jointBelow = (bi: number, t: number): Joint | null => {
    const l = joints.get(bi);
    if (l) {
      let best: Joint | null = null;
      for (const j of l) if (j.t <= t + 1e-6) best = j;
      if (best) return best;
    }
    const b = branches[bi];
    if (b.par && idx.has(b.par)) return jointBelow(idx.get(b.par)!, b.pt ?? 0);
    return null;
  };
  for (const [bi, l] of joints) {
    l.forEach((j, k) => {
      let parent = k > 0 ? l[k - 1] : branches[bi].par ? jointBelow(idx.get(branches[bi].par!)!, branches[bi].pt ?? 0) : null;
      // The parent's bark at the attachment blends two joints: follow the nearer one.
      if (k === 0 && parent && branches[bi].par) {
        const pl = joints.get(idx.get(branches[bi].par!)!);
        const q = pl ? pl.indexOf(parent) : -1;
        if (pl && q >= 0 && q < pl.length - 1) {
          const pt = branches[bi].pt ?? 0;
          if ((pt - pl[q].t) / Math.max(1e-6, pl[q + 1].t - pl[q].t) > 0.5) parent = pl[q + 1];
        }
      }
      const pb = parent ? parent.bone : root;
      const ppos = parent ? parent.pos : new THREE.Vector3();
      j.bone.position.copy(j.pos).sub(ppos);
      pb.add(j.bone);
    });
  }
  const bones = [root, ...made.map((j) => j.bone)];
  const boneIndex = new Map<THREE.Bone, number>();
  bones.forEach((b, i) => boneIndex.set(b, i));

  // The two joints a point (branch bi, parameter t) hangs between, with weights
  const influence = (bi: number, t: number): [number, number, number] => {
    const l = joints.get(bi);
    if (!l) {
      const b = branches[bi];
      if (b.par && idx.has(b.par)) return influence(idx.get(b.par)!, b.pt ?? 0);
      return [0, 0, 1];
    }
    let k = -1;
    for (let q = 0; q < l.length; q++) if (l[q].t <= t + 1e-6) k = q;
    if (k < 0) {
      const b = branches[bi];
      const below = b.par && idx.has(b.par) ? jointBelow(idx.get(b.par)!, b.pt ?? 0) : null;
      const a = below ? boneIndex.get(below.bone)! : 0;
      const w = l[0].t > 0 ? Math.min(1, t / l[0].t) : 1;
      return [a, boneIndex.get(l[0].bone)!, w];
    }
    if (k === l.length - 1) return [boneIndex.get(l[k].bone)!, boneIndex.get(l[k].bone)!, 1];
    const w = (t - l[k].t) / Math.max(1e-6, l[k + 1].t - l[k].t);
    return [boneIndex.get(l[k].bone)!, boneIndex.get(l[k + 1].bone)!, Math.min(1, Math.max(0, w))];
  };

  const sk = skeleton(branches);
  obj.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  obj.traverse((m: any) => m.isMesh && meshes.push(m));
  const hit = [0, 0, 0];
  const v = new THREE.Vector3();
  for (const m of meshes) {
    const geo = m.geometry.clone();
    geo.applyMatrix4(m.matrixWorld);
    const pos = geo.attributes.position;
    const n = pos.count;
    const P = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, i);
      P[i * 3] = v.x;
      P[i * 3 + 1] = v.y;
      P[i * 3 + 2] = v.z;
    }
    const si = new Uint16Array(n * 4);
    const sw = new Float32Array(n * 4);
    const look = (i: number) => {
      if (!sk) return [0, 0, 1] as [number, number, number];
      nearest(sk, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], hit);
      const o2 = hit[0] * SEG;
      const t = sk.seg[o2 + 12] + (sk.seg[o2 + 13] - sk.seg[o2 + 12]) * hit[1];
      return influence(sk.seg[o2 + 11], t);
    };
    const wood = isWood(m.material as THREE.Material, m.name);
    const comp = wood ? null : components(geo, P);
    const per = new Map<number, [number, number, number]>();
    if (comp) {
      // One attachment per card: the vertex closest to a branch
      const best = new Map<number, { i: number; d: number }>();
      for (let i = 0; i < n; i++) {
        if (!sk) break;
        nearest(sk, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], hit);
        const c = comp[i];
        const e = best.get(c);
        if (!e || hit[2] < e.d) best.set(c, { i, d: hit[2] });
      }
      for (const [c, e] of best) per.set(c, look(e.i));
    }
    for (let i = 0; i < n; i++) {
      const [a, b, w] = comp ? per.get(comp[i]) || [0, 0, 1] : look(i);
      si[i * 4] = a;
      si[i * 4 + 1] = b;
      sw[i * 4] = 1 - w;
      sw[i * 4 + 1] = w;
      if (a === b) {
        sw[i * 4] = 1;
        sw[i * 4 + 1] = 0;
      }
    }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    const sm = new THREE.SkinnedMesh(geo, m.material);
    sm.name = m.name;
    sm.castShadow = m.castShadow;
    sm.receiveShadow = m.receiveShadow;
    m.parent?.remove(m);
    m.geometry.dispose();
    meshes[meshes.indexOf(m)] = sm as any;
  }
  // New root: the bones and the skinned meshes side by side, meshes bound in rest pose
  const out = new THREE.Group();
  out.name = obj.name;
  out.add(root);
  for (const sm of meshes as any as THREE.SkinnedMesh[]) {
    out.add(sm);
  }
  out.updateMatrixWorld(true);
  // Inverse bind matrices from the rest pose, now that the bones have world matrices
  const skel = new THREE.Skeleton(bones);
  for (const sm of meshes as any as THREE.SkinnedMesh[]) sm.bind(skel);

  // Wind loop: each joint turns about the axis across the wind, with a little cross sway.
  const dir = new THREE.Vector3(Math.cos((o.dirDeg * Math.PI) / 180), 0, Math.sin((o.dirDeg * Math.PI) / 180));
  const across = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize();
  const steps = 48;
  const times = new Float32Array(steps + 1);
  for (let k = 0; k <= steps; k++) times[k] = (k / steps) * o.loop;
  const tracks: THREE.KeyframeTrack[] = [];
  const q = new THREE.Quaternion();
  const q2 = new THREE.Quaternion();
  const s = Math.max(0, o.strength);
  for (const j of made) {
    const amp = [0.012, 0.04, 0.07, 0.1][Math.min(3, j.level)] * s * (j.level === 0 ? 0.4 + j.t : 1);
    if (amp <= 0) continue;
    const ph = j.lim >= 0 ? hash1(j.lim + 1) * Math.PI * 2 : 0;
    const f1 = j.level === 0 ? 1 : 2;
    const f2 = j.level === 0 ? 2 : 3;
    const vals = new Float32Array((steps + 1) * 4);
    for (let k = 0; k <= steps; k++) {
      const x = (k / steps) * Math.PI * 2;
      // Leaning with the wind (bias) plus gusts; the bias keeps the tree bent downwind.
      const a = amp * (0.6 + Math.sin(f1 * x + ph) + 0.35 * Math.sin(f2 * x + ph * 1.7));
      const b = amp * 0.35 * Math.sin(f2 * x + ph * 0.6);
      q.setFromAxisAngle(across, a);
      q2.setFromAxisAngle(dir, b);
      q.multiply(q2);
      q.toArray(vals, k * 4);
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${j.bone.name}.quaternion`, times, vals));
  }
  const clip = new THREE.AnimationClip('Wind', o.loop, tracks);
  return { root: out, clip, bones: bones.length };
}
