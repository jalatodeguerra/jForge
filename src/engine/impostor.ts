/* Octahedral impostors: bake an object from a grid of view directions into one atlas, and the shader that picks frames. */
import * as THREE from 'three';

export interface ImpostorBake {
  canvas: HTMLCanvasElement;
  frames: number;
  res: number;
  /** Radius of the bounding sphere the frames are fitted to, in object units. */
  radius: number;
  /** Height of the sphere centre above the object origin. */
  cy: number;
}

/** Hemi-octahedral decode: u,v in [-1,1] to a unit direction with y >= 0. */
export function octDecode(u: number, v: number, out = new THREE.Vector3()) {
  const px = (u + v) / 2;
  const pz = (u - v) / 2;
  return out.set(px, 1 - Math.abs(px) - Math.abs(pz), pz).normalize();
}

let rend: THREE.WebGLRenderer | null = null;

/**
 * Capture presets, after ProcThreeTree's impostor presets (MIT, SamG-Coder).
 * ss = supersampling: each frame is rendered at ss x the frame size, then scaled down.
 */
export const IMPOSTOR_PRESETS: Record<string, { frames: number; res: number; ss: number; note: string }> = {
  mobile: { frames: 4, res: 64, ss: 1, note: 'small, distant props' },
  balanced: { frames: 8, res: 128, ss: 1, note: 'good default' },
  dense: { frames: 10, res: 192, ss: 2, note: 'fine leaves, smoother edges' },
  high: { frames: 12, res: 256, ss: 2, note: 'quality checks, big hero trees' },
};
/** Atlas side in pixels and its RGBA size in MiB. */
export const impostorAtlasInfo = (frames: number, res: number) => {
  const side = frames * res;
  return { side, mib: (side * side * 4) / (1024 * 1024) };
};

/** Renders `obj` (upright, origin at its base) from frames x frames directions. */
export function bakeImpostor(obj: THREE.Object3D, frames: number, res: number, ss = 1): ImpostorBake {
  ss = Math.max(1, Math.min(3, Math.round(ss)));
  if (!rend) {
    rend = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    rend.setClearColor(0x000000, 0);
  }
  rend.setPixelRatio(1);
  rend.setSize(res * ss, res * ss, false);
  const sc = new THREE.Scene();
  const hemi = new THREE.HemisphereLight('#ffffff', '#9a9a9a', 1.1);
  const key = new THREE.DirectionalLight('#ffffff', 1.3);
  sc.add(hemi, key, key.target, obj);
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const ctr = box.getCenter(new THREE.Vector3());
  const radius = Math.max(0.05, box.getSize(new THREE.Vector3()).length() / 2);
  const cam = new THREE.OrthographicCamera(-radius, radius, radius, -radius, 0.01, radius * 6);
  const atlas = document.createElement('canvas');
  atlas.width = atlas.height = frames * res;
  const ctx = atlas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const dir = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const m = new THREE.Matrix4();
  const worldUp = new THREE.Vector3(0, 1, 0);
  for (let j = 0; j < frames; j++) {
    for (let i = 0; i < frames; i++) {
      octDecode((i / (frames - 1)) * 2 - 1, (j / (frames - 1)) * 2 - 1, dir);
      if (Math.abs(dir.y) > 0.999) right.set(1, 0, 0);
      else right.crossVectors(worldUp, dir).normalize();
      up.crossVectors(dir, right);
      m.makeBasis(right, up, dir);
      cam.quaternion.setFromRotationMatrix(m);
      cam.position.copy(ctr).addScaledVector(dir, radius * 3);
      cam.updateMatrixWorld(true);
      key.position.copy(cam.position).addScaledVector(up, radius).addScaledVector(right, -radius * 0.6);
      key.target.position.copy(ctr);
      rend.render(sc, cam);
      ctx.drawImage(rend.domElement, i * res, j * res, res, res);
    }
  }
  sc.remove(obj);
  return { canvas: atlas, frames, res, radius, cy: ctr.y };
}

/** Shared GLSL: frame selection from the view direction. `uFrames` is the grid size. */
const FRAME_GLSL = /* glsl */ `
vec2 ffOct(vec3 d){ d.y = max(d.y, 0.0); d /= (abs(d.x)+abs(d.y)+abs(d.z)); return vec2(d.x+d.z, d.x-d.z)*0.5+0.5; }
`;

export function makeImpostorMaterial(bake: ImpostorBake, shared: { uTime: { value: number }; uSeason: { value: number } }) {
  const tex = new THREE.CanvasTexture(bake.canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uAtlas: { value: null },
        uFrames: { value: bake.frames },
        uSize: { value: bake.radius * 2 },
        uCy: { value: bake.cy },
        uSeason: { value: 0 },
      },
    ]),
    vertexShader: /* glsl */ `
      uniform float uSize; uniform float uCy;
      varying vec2 vLocal; varying vec3 vDir; varying vec3 vInst; varying vec3 vCol;
      #include <fog_pars_vertex>
      ${FRAME_GLSL}
      void main(){
        mat4 im = instanceMatrix;
        vec3 org = (modelMatrix * vec4(im[3].xyz, 1.0)).xyz;
        float sc = length(im[0].xyz);
        vec3 ctr = org + vec3(0.0, uCy * length(im[1].xyz), 0.0);
        vec3 dir = normalize(cameraPosition - ctr);
        vec3 right = abs(dir.y) > 0.999 ? vec3(1.0,0.0,0.0) : normalize(cross(vec3(0.0,1.0,0.0), dir));
        vec3 up = cross(dir, right);
        vec3 wp = ctr + (right * position.x + up * position.y) * uSize * sc;
        vLocal = vec2(position.x + 0.5, 0.5 - position.y);
        vec3 lx = normalize(im[0].xyz), ly = normalize(im[1].xyz), lz = normalize(im[2].xyz);
        vDir = vec3(dot(dir, lx), dot(dir, ly), dot(dir, lz)); vInst = org;
        #ifdef USE_INSTANCING_COLOR
        vCol = instanceColor;
        #else
        vCol = vec3(1.0);
        #endif
        vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas; uniform float uFrames; uniform float uSeason;
      varying vec2 vLocal; varying vec3 vDir; varying vec3 vInst; varying vec3 vCol;
      #include <fog_pars_fragment>
      ${FRAME_GLSL}
      vec4 ffFrame(vec2 ij){
        vec2 img = (ij + vLocal) / uFrames;
        return texture2D(uAtlas, vec2(img.x, 1.0 - img.y));
      }
      void main(){
        vec2 g = ffOct(vDir) * (uFrames - 1.0);
        vec2 i0 = clamp(floor(g), vec2(0.0), vec2(uFrames - 2.0));
        vec2 f = g - i0;
        vec4 a = ffFrame(i0), b = ffFrame(i0 + vec2(1.0,0.0)), c = ffFrame(i0 + vec2(0.0,1.0)), d = ffFrame(i0 + vec2(1.0,1.0));
        float wa=(1.0-f.x)*(1.0-f.y), wb=f.x*(1.0-f.y), wc=(1.0-f.x)*f.y, wd=f.x*f.y;
        float al = a.a*wa + b.a*wb + c.a*wc + d.a*wd;
        if (al < 0.5) discard;
        vec3 col = (a.rgb*a.a*wa + b.rgb*b.a*wb + c.rgb*c.a*wc + d.rgb*d.a*wd) / max(al, 0.001);
        col *= vCol;
        if (uSeason > 0.002) {
          float leaf = smoothstep(-0.03, 0.06, col.g - max(col.r, col.b) * 0.9);
          float h = fract(sin(dot(floor(vInst * 0.5), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          float lum = dot(col, vec3(0.3, 0.55, 0.15));
          vec3 aut = lum * 3.0 * mix(vec3(1.0, 0.72, 0.12), vec3(0.95, 0.3, 0.08), h);
          vec3 win = lum * vec3(1.9, 1.3, 0.85);
          vec3 tgt = mix(mix(col, aut, smoothstep(0.0, 0.5, uSeason)), win, smoothstep(0.5, 1.0, uSeason));
          col = mix(col, tgt, leaf);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  // merge() clones uniforms, so attach the shared season uniform and the atlas afterwards
  mat.uniforms.uSeason = shared.uSeason;
  mat.uniforms.uAtlas = { value: tex };
  return mat;
}
