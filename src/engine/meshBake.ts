/**
 * Bake from Mesh: renders a 3D asset (a clump, bush, tree, rock...) from one
 * side into card textures: Color (lit, transparent background), Normal
 * (tangent space of the card, so it lights like the mesh), Height (closer =
 * brighter) and Mask. The Texture Maker turns the result into an Image node,
 * so everything downstream works unchanged.
 */
import * as THREE from 'three';

export type BakeView = 'front' | 'side' | 'top' | 'back';
export type BakeOutput = 'color' | 'normal' | 'height' | 'mask';

export interface BakeResult {
  width: number;
  height: number;
  /** One RGBA buffer per output. */
  maps: Record<BakeOutput, Uint8ClampedArray>;
}

let rend: THREE.WebGLRenderer | null = null;
function renderer(res: number) {
  if (!rend) {
    rend = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    rend.setClearColor(0x000000, 0);
    rend.outputColorSpace = THREE.SRGBColorSpace;
  }
  rend.setPixelRatio(1);
  rend.setSize(res, res, false);
  return rend;
}

const VS = /* glsl */ `
varying vec3 vN;
varying vec2 vUv;
varying float vDepth;
uniform float uNear;
uniform float uFar;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vDepth = (-mv.z - uNear) / max(uFar - uNear, 1e-5);
  gl_Position = projectionMatrix * mv;
}
`;
const FS = /* glsl */ `
varying vec3 vN;
varying vec2 vUv;
varying float vDepth;
uniform sampler2D uMap;
uniform bool uHasMap;
uniform float uAlphaTest;
uniform int uMode; // 0 normal, 1 height
void main() {
  if (uHasMap && texture2D(uMap, vUv).a < uAlphaTest) discard;
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  // cards face the camera: flip normals that point away so both sides light like the front
  if (n.z < 0.0) n.z = -n.z;
  if (uMode == 0) gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);
  else gl_FragColor = vec4(vec3(clamp(1.0 - vDepth, 0.0, 1.0)), 1.0);
}
`;

function overrideMaterial(src: THREE.Material, mode: 0 | 1, near: number, far: number): THREE.ShaderMaterial {
  const m = src as THREE.Material & { map?: THREE.Texture | null; alphaTest?: number; transparent?: boolean };
  const map = m.map || null;
  return new THREE.ShaderMaterial({
    vertexShader: VS,
    fragmentShader: FS,
    side: THREE.DoubleSide,
    uniforms: {
      uMap: { value: map },
      uHasMap: { value: !!map },
      uAlphaTest: { value: map ? Math.max(0.3, m.alphaTest || 0.5) : 0 },
      uMode: { value: mode },
      uNear: { value: near },
      uFar: { value: far },
    },
  });
}

/**
 * Renders `obj` (upright, origin at its base). `fill` 0..0.4 is the margin
 * around the object; with `baseAlign` the object's base sits on the bottom edge
 * (what you want for a card that stands on the ground).
 */
export function bakeMesh(obj: THREE.Object3D, view: BakeView, res: number, margin = 0.04, baseAlign = true): BakeResult {
  const r = renderer(res);
  const sc = new THREE.Scene();
  const hemi = new THREE.HemisphereLight('#ffffff', '#8a8a8a', 1.15);
  const key = new THREE.DirectionalLight('#ffffff', 1.25);
  sc.add(hemi, key, key.target, obj);
  obj.updateMatrixWorld(true);

  const dir = new THREE.Vector3(
    view === 'side' ? 1 : 0,
    view === 'top' ? 1 : 0,
    view === 'front' ? 1 : view === 'back' ? -1 : 0
  );
  const up = view === 'top' ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(up, dir).normalize();

  // extents in the camera plane, from the bounding box corners
  const box = new THREE.Box3().setFromObject(obj);
  if (box.isEmpty()) box.set(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5));
  const ctr = box.getCenter(new THREE.Vector3());
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const c = new THREE.Vector3();
  for (let i = 0; i < 8; i++) {
    c.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(ctr);
    const x = c.dot(right), y = c.dot(up), z = c.dot(dir);
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
  }
  const half = (Math.max(maxX - minX, maxY - minY) / 2) * (1 + margin * 2);
  const cx = (minX + maxX) / 2;
  let cy = (minY + maxY) / 2;
  if (baseAlign && view !== 'top') cy = minY + half - (maxY - minY) * margin * 0.25;
  const depth = maxZ - minZ;
  const camDist = maxZ + depth + 1;
  const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.01, camDist - minZ + 1);
  cam.up.copy(up);
  const look = ctr.clone().addScaledVector(right, cx).addScaledVector(up, cy);
  cam.position.copy(look).addScaledVector(dir, camDist);
  cam.lookAt(look);
  cam.updateMatrixWorld(true);
  key.position.copy(cam.position).addScaledVector(up, half).addScaledVector(right, -half * 0.6);
  key.target.position.copy(look);

  const read = (): Uint8ClampedArray => {
    const gl = r.getContext();
    const px = new Uint8Array(res * res * 4);
    gl.readPixels(0, 0, res, res, gl.RGBA, gl.UNSIGNED_BYTE, px);
    // flip to top-down rows like a canvas
    const out = new Uint8ClampedArray(res * res * 4);
    const row = res * 4;
    for (let y = 0; y < res; y++) out.set(px.subarray((res - 1 - y) * row, (res - y) * row), y * row);
    return out;
  };

  r.setRenderTarget(null);
  r.setClearColor(0x000000, 0);
  r.render(sc, cam);
  const color = read();

  // normal + height passes with per-mesh override materials (keep leaf alpha cut-outs)
  const near = camDist - maxZ;
  const far = camDist - minZ;
  const swaps: Array<[THREE.Mesh, THREE.Material | THREE.Material[]]> = [];
  const made: THREE.Material[] = [];
  const pass = (mode: 0 | 1) => {
    obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const orig = swaps.find((s) => s[0] === m)?.[1] ?? m.material;
      if (!swaps.find((s) => s[0] === m)) swaps.push([m, orig]);
      const mk = (mt: THREE.Material) => {
        const om = overrideMaterial(mt, mode, near, far);
        made.push(om);
        return om;
      };
      m.material = Array.isArray(orig) ? orig.map(mk) : mk(orig);
    });
    r.render(sc, cam);
    return read();
  };
  let normal: Uint8ClampedArray;
  let height: Uint8ClampedArray;
  try {
    normal = pass(0);
    height = pass(1);
  } finally {
    for (const [m, orig] of swaps) m.material = orig;
    for (const m of made) m.dispose();
    sc.remove(obj);
  }

  const mask = new Uint8ClampedArray(res * res * 4);
  for (let i = 0; i < res * res * 4; i += 4) {
    const a = color[i + 3];
    // un-premultiply the colour pass (the canvas is premultiplied alpha)
    if (a > 0 && a < 255) {
      color[i] = Math.min(255, (color[i] * 255) / a);
      color[i + 1] = Math.min(255, (color[i + 1] * 255) / a);
      color[i + 2] = Math.min(255, (color[i + 2] * 255) / a);
    }
    mask[i] = mask[i + 1] = mask[i + 2] = a;
    mask[i + 3] = 255;
    // edges are premultiplied by the MSAA resolve: composite normals over flat,
    // and un-premultiply height (black outside the object)
    const na = normal[i + 3] / 255;
    normal[i] = normal[i] + (1 - na) * 128;
    normal[i + 1] = normal[i + 1] + (1 - na) * 128;
    normal[i + 2] = normal[i + 2] + (1 - na) * 255;
    normal[i + 3] = 255;
    const ha = height[i + 3];
    if (ha > 0 && ha < 255) {
      const k = 255 / ha;
      height[i] = Math.min(255, height[i] * k);
      height[i + 1] = Math.min(255, height[i + 1] * k);
      height[i + 2] = Math.min(255, height[i + 2] * k);
    }
    height[i + 3] = 255;
  }
  return { width: res, height: res, maps: { color, normal, height, mask } };
}
