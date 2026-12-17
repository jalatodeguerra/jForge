/*
 * 2D sprite sheets, after ProcThreeTree / TreeGen Studio's sprite export (MIT, SamG-Coder):
 * the asset rendered with an orthographic camera into one sheet. Rows are view directions
 * (1 for a still, 4/8/16 around it), columns are frames of the wind loop. Every frame shares one
 * camera box, so the ground point (the pivot) sits at the same pixel in every frame.
 */
import * as THREE from 'three';

export interface SpriteOptions {
  /** Directions around the asset: 1, 4, 8 or 16 (the first looks from the front, +Z) */
  views: number;
  /** Camera elevation in degrees: 0 side-on, 30 three-quarter, 60 high */
  elev: number;
  /** Frames of the wind loop per view (1 = still) */
  frames: number;
  /** Longest side of one frame, in pixels */
  size: number;
  /** Supersampling (1-3), ignored for pixel art */
  ss: number;
  /** Hard pixel edges: no smoothing, alpha cut at 50% */
  pixel: boolean;
}

export interface SpriteSheet {
  canvas: HTMLCanvasElement;
  /** The frame size was lowered to keep the sheet within canvas limits */
  shrunk: boolean;
  meta: {
    frameWidth: number;
    frameHeight: number;
    columns: number;
    rows: number;
    views: number;
    frames: number;
    /** Degrees around Y for each row: 0 = seen from the front (+Z), counter-clockwise seen from above */
    directions: number[];
    elevation: number;
    loopSeconds: number;
    /** Milliseconds per frame of the wind loop (0 for a still) */
    frameDuration: number;
    /** The ground point under the asset's origin, in pixels from a frame's top-left */
    pivot: [number, number];
    /** The same pivot as 0..1 from the bottom-left (Unity sprite pivot) */
    pivotNormalized: [number, number];
    /** Offset that puts the pivot on a Godot Sprite2D's origin (centred sprite) */
    godotOffset: [number, number];
    /** Metres per pixel (pixels are square) */
    metersPerPixel: number;
    /** Aseprite/Phaser-style frame list: one entry per frame, row by row */
    frameList: { name: string; frame: { x: number; y: number; w: number; h: number }; duration: number }[];
    /** One tag per direction (row) */
    frameTags: { name: string; from: number; to: number }[];
  };
}

/** Canvas limits that hold in every browser (Safari caps area at ~16.7 Mpx). */
const MAX_SIDE = 16384;
const MAX_AREA = 16_000_000;

/**
 * obj: the asset (already built). pose(t) poses it at t seconds of the loop (wind); loop: its length.
 */
export function bakeSprites(obj: THREE.Object3D, o: SpriteOptions, pose?: (t: number) => void, loop = 4): SpriteSheet {
  const views = Math.max(1, Math.round(o.views));
  const frames = Math.max(1, Math.round(o.frames));
  const ss = o.pixel ? 1 : Math.max(1, Math.min(3, Math.round(o.ss)));
  const rend = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  try {
    rend.setClearColor(0x000000, 0);
    rend.outputColorSpace = THREE.SRGBColorSpace;
    // Same look as the viewport
    rend.toneMapping = THREE.ACESFilmicToneMapping;
    rend.setPixelRatio(1);
    const sc = new THREE.Scene();
    const hemi = new THREE.HemisphereLight('#ffffff', '#8a8a8a', 1.15);
    const key = new THREE.DirectionalLight('#ffffff', 1.4);
    sc.add(hemi, key, key.target, obj);
    const elevDeg = Math.max(-10, Math.min(89, o.elev));
    const elev = THREE.MathUtils.degToRad(elevDeg);
    const dirs: number[] = [];
    for (let v = 0; v < views; v++) dirs.push((360 * v) / views);
    // One camera box for all views and frames: every pose of the loop, plus a little room
    const box = new THREE.Box3();
    const skinned: THREE.SkinnedMesh[] = [];
    obj.traverse((x: any) => x.isSkinnedMesh && skinned.push(x));
    for (let f = 0; f < frames; f++) {
      if (pose) pose(frames > 1 ? (f / frames) * loop : 0);
      obj.updateMatrixWorld(true);
      for (const m of skinned) m.computeBoundingBox();
      box.expandByObject(obj, true);
    }
    const size = box.getSize(new THREE.Vector3());
    box.expandByVector(new THREE.Vector3(size.x * 0.03, size.y * 0.02, size.z * 0.03));
    const corners: THREE.Vector3[] = [];
    for (let i = 0; i < 8; i++) corners.push(new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z));
    corners.push(new THREE.Vector3(0, 0, 0));
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 1000);
    const R = size.length() * 2 + 1;
    const place = (deg: number) => {
      const az = THREE.MathUtils.degToRad(deg);
      const d = new THREE.Vector3(Math.sin(az) * Math.cos(elev), Math.sin(elev), Math.cos(az) * Math.cos(elev));
      cam.position.copy(d.multiplyScalar(R));
      cam.up.set(0, 1, 0);
      cam.lookAt(0, 0, 0);
      cam.updateMatrixWorld(true);
    };
    let hx = 0;
    let y0 = Infinity;
    let y1 = -Infinity;
    const q = new THREE.Vector3();
    for (const deg of dirs) {
      place(deg);
      for (const c of corners) {
        q.copy(c).applyMatrix4(cam.matrixWorldInverse);
        hx = Math.max(hx, Math.abs(q.x));
        y0 = Math.min(y0, q.y);
        y1 = Math.max(y1, q.y);
      }
    }
    // Square pixels; an even width and whole-pixel edges put the pivot exactly on a pixel corner
    let px = Math.max(8, Math.round(o.size));
    const fit = (n: number) => {
      const mpp = Math.max(2 * hx, y1 - y0) / n;
      const fw = 2 * Math.max(4, Math.ceil(hx / mpp));
      const top = Math.ceil(y1 / mpp);
      const bot = Math.floor(y0 / mpp);
      return { mpp, fw, fh: Math.max(8, top - bot), top, bot };
    };
    let g = fit(px);
    let shrunk = false;
    while (px > 8 && (g.fw * frames > MAX_SIDE || g.fh * views > MAX_SIDE || g.fw * frames * g.fh * views > MAX_AREA)) {
      px = Math.floor(px * 0.85);
      g = fit(px);
      shrunk = true;
    }
    const { mpp, fw, fh, top, bot } = g;
    cam.left = -(fw / 2) * mpp;
    cam.right = (fw / 2) * mpp;
    cam.top = top * mpp;
    cam.bottom = bot * mpp;
    cam.far = R * 3;
    cam.updateProjectionMatrix();
    rend.setSize(fw * ss, fh * ss, false);
    const sheet = document.createElement('canvas');
    sheet.width = fw * frames;
    sheet.height = fh * views;
    const ctx = sheet.getContext('2d');
    if (!ctx) throw new Error(`sheet too large (${sheet.width}×${sheet.height})`);
    ctx.imageSmoothingEnabled = !o.pixel;
    ctx.imageSmoothingQuality = 'high';
    for (let v = 0; v < views; v++) {
      place(dirs[v]);
      // Light from the upper left of the picture, the same in every view
      const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
      key.position.copy(cam.position).addScaledVector(up, R * 0.6).addScaledVector(right, -R * 0.45);
      key.target.position.set(0, size.y * 0.4, 0);
      key.target.updateMatrixWorld();
      for (let f = 0; f < frames; f++) {
        if (pose) pose(frames > 1 ? (f / frames) * loop : 0);
        obj.updateMatrixWorld(true);
        rend.render(sc, cam);
        ctx.drawImage(rend.domElement, f * fw, v * fh, fw, fh);
      }
    }
    if (pose) pose(0);
    sc.remove(obj);
    if (o.pixel) {
      const img = ctx.getImageData(0, 0, sheet.width, sheet.height);
      const d = img.data;
      for (let i = 3; i < d.length; i += 4) d[i] = d[i] >= 128 ? 255 : 0;
      ctx.putImageData(img, 0, 0);
    }
    // The world origin (ground point) in a frame: x is the centre, y is `top` pixels down
    const pivot: [number, number] = [fw / 2, top];
    const dur = frames > 1 ? Math.round((loop * 1000) / frames) : 0;
    const frameList: SpriteSheet['meta']['frameList'] = [];
    const frameTags: SpriteSheet['meta']['frameTags'] = [];
    for (let v = 0; v < views; v++) {
      const name = 'dir_' + String(Math.round(dirs[v])).padStart(3, '0');
      frameTags.push({ name, from: v * frames, to: v * frames + frames - 1 });
      for (let f = 0; f < frames; f++) frameList.push({ name: `${name}_${f}`, frame: { x: f * fw, y: v * fh, w: fw, h: fh }, duration: dur });
    }
    return {
      canvas: sheet,
      shrunk,
      meta: {
        frameWidth: fw,
        frameHeight: fh,
        columns: frames,
        rows: views,
        views,
        frames,
        directions: dirs,
        elevation: elevDeg,
        loopSeconds: frames > 1 ? loop : 0,
        frameDuration: dur,
        pivot,
        pivotNormalized: [0.5, (fh - top) / fh],
        godotOffset: [0, fh / 2 - top],
        metersPerPixel: mpp,
        frameList,
        frameTags,
      },
    };
  } finally {
    // A context per bake, freed right away: it holds copies of every texture it drew
    rend.dispose();
    rend.forceContextLoss();
  }
}
