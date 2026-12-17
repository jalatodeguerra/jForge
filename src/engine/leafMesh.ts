/*
 * Custom leaves, after ProcThreeTree / TreeGen Studio's leaf editor (MIT, SamG-Coder):
 * a leaf can be a drawn outline (turned into a texture or a small 3D blade) or any GLB,
 * placed on every leaf card instead of the flat quad.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

export type LeafAxis = 'auto' | 'x' | 'y' | 'z';

/** One imported leaf: merged geometry in its own space, plus its material and the GLB it came from. */
export interface LeafMesh {
  geo: THREE.BufferGeometry;
  mat: THREE.MeshStandardMaterial;
  /** The source GLB as a data URL, saved with the asset */
  url: string;
  tris: number;
}

/** Template in leaf space: +Y from stem (0) to tip (1), X across the blade, Z its face normal. */
export interface LeafTemplate {
  pos: Float32Array;
  nor: Float32Array;
  uv: Float32Array;
  idx: Uint32Array;
  /** Width of the blade relative to its length */
  width: number;
}

const toDataURL = (buf: ArrayBuffer, mime: string) => {
  const b = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(s)}`;
};

export const dataURLToBuffer = async (url: string) => (await fetch(url)).arrayBuffer();

/** Every mesh of a GLB merged into one geometry (world transforms baked), keeping position/normal/uv. */
export async function parseLeafGLB(buf: ArrayBuffer, url?: string): Promise<LeafMesh> {
  const gltf = await new GLTFLoader().parseAsync(buf, '');
  const P: number[] = [];
  const N: number[] = [];
  const U: number[] = [];
  const I: number[] = [];
  let mat: THREE.Material | null = null;
  gltf.scene.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  gltf.scene.traverse((o: any) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    const g: THREE.BufferGeometry = o.geometry.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = g.attributes.position;
    const nor = g.attributes.normal;
    const uv = g.attributes.uv;
    const b0 = P.length / 3;
    nm.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      P.push(v.x, v.y, v.z);
      v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      N.push(v.x, v.y, v.z);
      U.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) I.push(b0 + g.index.getX(i));
    else for (let i = 0; i < pos.count; i++) I.push(b0 + i);
    if (!mat) mat = Array.isArray(o.material) ? o.material[0] : o.material;
    g.dispose();
  });
  if (!I.length) throw new Error('No mesh found in that GLB');
  if (I.length / 3 > 2000) throw new Error(`That leaf has ${Math.round(I.length / 3)} triangles; keep it under 2000`);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  geo.setIndex(I);
  const src = mat as any;
  const out = new THREE.MeshStandardMaterial({
    name: 'LeafMesh',
    color: src?.color ? src.color.clone() : new THREE.Color('#ffffff'),
    map: src?.map || null,
    vertexColors: true,
    roughness: src?.roughness ?? 0.8,
    metalness: 0,
    side: THREE.DoubleSide,
    alphaTest: src?.map && (src.alphaTest > 0 || src.transparent) ? Math.max(0.3, src.alphaTest || 0.5) : 0,
  });
  return { geo, mat: out, url: url || toDataURL(buf, 'model/gltf-binary'), tris: I.length / 3 };
}

/** Leaf-space template for a mesh: stem at the origin, length 1 along +Y. */
export function leafTemplate(m: LeafMesh, axis: LeafAxis, flip: boolean): LeafTemplate {
  const g = m.geo;
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  const size = bb.getSize(new THREE.Vector3()).toArray();
  const ctr = bb.getCenter(new THREE.Vector3()).toArray();
  // Length axis: the longest side unless chosen; thickness: the shortest of the other two
  const ax = axis === 'auto' ? size.indexOf(Math.max(...size)) : { x: 0, y: 1, z: 2 }[axis];
  const rest = [0, 1, 2].filter((k) => k !== ax);
  const th = size[rest[0]] <= size[rest[1]] ? rest[0] : rest[1];
  const wd = rest[0] === th ? rest[1] : rest[0];
  const L = Math.max(1e-6, size[ax]);
  const sgn = flip ? -1 : 1;
  const base = flip ? bb.max.getComponent(ax) : bb.min.getComponent(ax);
  const pos = g.attributes.position.array as Float32Array;
  const nor = g.attributes.normal.array as Float32Array;
  const n = pos.length / 3;
  const P = new Float32Array(n * 3);
  const N = new Float32Array(n * 3);
  // The leaf's main face (mean normal along the thin axis) becomes +Z, so it faces outward on the
  // card; mirroring across the width (X) keeps the mapping right-handed so faces don't turn inside out.
  let mean = 0;
  for (let i = 0; i < n; i++) mean += nor[i * 3 + th];
  const zs = mean < 0 ? -1 : 1;
  const det = (wd + 1) % 3 === ax ? 1 : -1;
  const xs = det * sgn * zs;
  for (let i = 0; i < n; i++) {
    P[i * 3] = (xs * (pos[i * 3 + wd] - ctr[wd])) / L;
    P[i * 3 + 1] = (sgn * (pos[i * 3 + ax] - base)) / L;
    P[i * 3 + 2] = (zs * (pos[i * 3 + th] - ctr[th])) / L;
    N[i * 3] = xs * nor[i * 3 + wd];
    N[i * 3 + 1] = sgn * nor[i * 3 + ax];
    N[i * 3 + 2] = zs * nor[i * 3 + th];
  }
  return {
    pos: P,
    nor: N,
    uv: g.attributes.uv.array as Float32Array,
    idx: Uint32Array.from(g.index!.array as ArrayLike<number>),
    width: size[wd] / L,
  };
}

/**
 * A drawn outline as a thin 3D blade: the polygon is triangulated, then folded along the midrib
 * and arched along its length. pts are in leaf space (stem at 0,0, tip near 0,1).
 */
export function bladeFromOutline(pts: [number, number][], tex: THREE.Texture, fold = 0.08, arch = 0.06): THREE.Mesh {
  const contour = pts.map(([x, y]) => new THREE.Vector2(x, y));
  if (THREE.ShapeUtils.isClockWise(contour)) contour.reverse();
  // A few points down the middle give the fold something to bend
  const holes: THREE.Vector2[][] = [];
  const faces = THREE.ShapeUtils.triangulateShape(contour, holes);
  let hw = 1e-6;
  for (const p of contour) hw = Math.max(hw, Math.abs(p.x));
  const P: number[] = [];
  const U: number[] = [];
  // Only boundary points here, so no midrib fold (that needs the mirrored strip); just the arch
  void fold;
  for (const p of contour) {
    const z = arch * Math.sin(Math.PI * Math.min(1, Math.max(0, p.y)));
    P.push(p.x, p.y, z);
    U.push(p.x / (2 * hw) + 0.5, p.y);
  }
  const I: number[] = [];
  for (const [a, b, c] of faces) I.push(a, b, c);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: 'LeafMesh', map: tex, alphaTest: 0.5, side: THREE.DoubleSide }));
  m.name = 'Leaf';
  return m;
}

/**
 * A mirrored leaf as a light strip: the half outline (stem to tip, x >= 0) is resampled into
 * `rows` rows of left edge, midrib and right edge, so the fold runs down the real midrib.
 * Texture coordinates match a texture painted tight around the outline (x from -hw to hw).
 */
export function bladeFromHalf(half: [number, number][], tex: THREE.Texture, fold = 0.08, arch = 0.06, rows = 9): THREE.Mesh {
  const len: number[] = [0];
  for (let i = 1; i < half.length; i++) len.push(len[i - 1] + Math.hypot(half[i][0] - half[i - 1][0], half[i][1] - half[i - 1][1]));
  const L = len[len.length - 1] || 1;
  let hw = 1e-6;
  for (const [x] of half) hw = Math.max(hw, Math.abs(x));
  const P: number[] = [];
  const U: number[] = [];
  let j = 0;
  for (let r = 0; r < rows; r++) {
    const d = (r / (rows - 1)) * L;
    while (j < half.length - 2 && len[j + 1] < d) j++;
    const t = len[j + 1] > len[j] ? (d - len[j]) / (len[j + 1] - len[j]) : 0;
    const x = Math.abs(half[j][0] + (half[j + 1][0] - half[j][0]) * t);
    const y = half[j][1] + (half[j + 1][1] - half[j][1]) * t;
    const z0 = arch * Math.sin(Math.PI * Math.min(1, Math.max(0, y)));
    const zf = fold * (x / hw);
    for (const sx of [-1, 0, 1]) {
      P.push(sx * x, y, z0 + (sx ? 0 : zf));
      U.push((sx * x) / (2 * hw) + 0.5, y);
    }
  }
  const I: number[] = [];
  for (let r = 0; r < rows - 1; r++) {
    const a = r * 3;
    const b = a + 3;
    I.push(a, a + 1, b + 1, a, b + 1, b, a + 1, a + 2, b + 2, a + 1, b + 2, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: 'LeafMesh', map: tex, alphaTest: 0.5, side: THREE.DoubleSide }));
  m.name = 'Leaf';
  return m;
}

/** A mesh as a GLB data URL (for saving with the asset). */
export async function meshToGLB(m: THREE.Object3D): Promise<ArrayBuffer> {
  return (await new GLTFExporter().parseAsync(m, { binary: true })) as ArrayBuffer;
}

export function disposeLeafMesh(m: LeafMesh | null | undefined) {
  if (!m) return;
  m.geo.dispose();
  m.mat.map?.dispose();
  m.mat.dispose();
}
