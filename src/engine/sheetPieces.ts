/** Eight-connected alpha islands shared by the grass card packer and Sheet Cell.
 * Dilation can join nearby parts, but bounds and area use only original pixels. */
export function labelPieces(solid: Uint8Array, mw: number, mh: number, R: number) {
  let grown = solid;
  if (R > 0) {
    const tmp = new Uint8Array(mw * mh);
    grown = new Uint8Array(mw * mh);
    for (let y = 0; y < mh; y++) {
      let run = 0;
      for (let xx = -R; xx < mw + R; xx++) {
        if (xx + R < mw && solid[y * mw + xx + R]) run++;
        if (xx - R - 1 >= 0 && solid[y * mw + xx - R - 1]) run--;
        if (xx >= 0 && xx < mw) tmp[y * mw + xx] = run > 0 ? 1 : 0;
      }
    }
    for (let xx = 0; xx < mw; xx++) {
      let run = 0;
      for (let y = -R; y < mh + R; y++) {
        if (y + R < mh && tmp[(y + R) * mw + xx]) run++;
        if (y - R - 1 >= 0 && tmp[(y - R - 1) * mw + xx]) run--;
        if (y >= 0 && y < mh) grown[y * mw + xx] = run > 0 ? 1 : 0;
      }
    }
  }

  const lab = new Int32Array(mw * mh).fill(-1);
  const comps: { id: number; x0: number; y0: number; x1: number; y1: number; area: number }[] = [];
  const stack: number[] = [];
  for (let s = 0; s < mw * mh; s++) {
    if (!grown[s] || lab[s] >= 0) continue;
    const id2 = comps.length;
    const cp = { id: id2, x0: 1e9, y0: 1e9, x1: -1, y1: -1, area: 0 };
    comps.push(cp);
    lab[s] = id2;
    stack.push(s);
    while (stack.length) {
      const i = stack.pop()!;
      const px = i % mw;
      const py = (i / mw) | 0;
      if (solid[i]) {
        cp.area++;
        if (px < cp.x0) cp.x0 = px;
        if (py < cp.y0) cp.y0 = py;
        if (px > cp.x1) cp.x1 = px;
        if (py > cp.y1) cp.y1 = py;
      }
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const nx = px + ox;
          const ny = py + oy;
          if (nx < 0 || ny < 0 || nx >= mw || ny >= mh) continue;
          const j = ny * mw + nx;
          if (grown[j] && lab[j] < 0) {
            lab[j] = id2;
            stack.push(j);
          }
        }
      }
    }
  }
  return { lab, comps };
}

type Params = Record<string, number | string>;
type Sheet = { width: number; height: number; rgba: Uint8ClampedArray };
const enabled = (v: string | number) => v === 'on' || Number(v) === 1;
export const needsPieces = (p: Params) => p.mode === 'piece' || enabled(p.expand) ||
  enabled(p.removeCrumbs) || enabled(p.trim) || Number(p.margin) > 0;
const bounded = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n) || lo));
const empty = (): Sheet => ({ width: 1, height: 1, rgba: new Uint8ClampedArray(4) });

// Several cells may use the same 2K sheet. Reuse the labels until the input
// pixels, image crop or merge radius change. Never keep a discarded image alive.
const scans = new WeakMap<Uint8ClampedArray, { key: string; labels: ReturnType<typeof labelPieces> }>();

export function sheetPiece(image: Sheet, p: Params, crop: Params = {}): Sheet {
  const {width: W, height: H, rgba} = image;
  const left = bounded(Number(crop.cropX)*W, 0, W-1);
  const top = bounded(Number(crop.cropY)*H, 0, H-1);
  const w = bounded(Number(crop.cropW ?? 1)*W, 1, W-left);
  const h = bounded(Number(crop.cropH ?? 1)*H, 1, H-top);
  const merge = bounded(Number(p.merge),0,32);
  const key = [W,H,left,top,w,h,merge].join('/');
  let hit = scans.get(rgba);
  if (hit?.key !== key) {
    const solid = new Uint8Array(w*h);
    for (let y=0;y<h;y++) for (let x=0;x<w;x++)
      solid[y*w+x] = rgba[((top+y)*W+left+x)*4+3] > 0 ? 1 : 0;
    hit = { key, labels: labelPieces(solid,w,h,merge) };
    scans.set(rgba,hit);
  }
  const {lab,comps} = hit.labels;
  const detected = p.mode === 'piece';
  const trim = enabled(p.trim);
  const expand = enabled(p.expand);
  const remove = enabled(p.removeCrumbs);
  const cols = bounded(Number(p.columns ?? 2),1,64), rows = bounded(Number(p.rows ?? 2),1,64);
  const index = bounded(Number(p.cell),1,detected ? 4096 : cols*rows)-1;
  const col = index % cols, row = Math.floor(index / cols);
  let x0 = Math.round(col*w/cols), x1 = Math.round((col+1)*w/cols);
  let y0 = Math.round(row*h/rows), y1 = Math.round((row+1)*h/rows);
  const margin = bounded(Number(p.margin),0,128);
  let candidates = comps;
  if (!detected) {
    // Count actual pixels, not bounding-box overlap. A narrow tip can enter
    // this cell while the rest of the leaf belongs to a neighbouring one.
    candidates = comps.filter(c => {
      if (c.x1 < x0 || c.x0 >= x1 || c.y1 < y0 || c.y0 >= y1) return false;
      if ((!remove && !expand) || (c.x0>=x0 && c.x1<x1 && c.y0>=y0 && c.y1<y1)) return true;
      const votes = new Map<number, number>();
      for (let y=c.y0;y<=c.y1;y++) for (let x=c.x0;x<=c.x1;x++) {
        if (lab[y*w+x] !== c.id || !rgba[((top+y)*W+left+x)*4+3]) continue;
        const id = Math.floor((y+0.5)*rows/h)*cols + Math.floor((x+0.5)*cols/w);
        votes.set(id,(votes.get(id) ?? 0)+1);
      }
      const n = votes.get(index) ?? 0;
      for (const [id,count] of votes) if (count > n || (count === n && id < index)) return false;
      return n > 0;
    });
  }
  if (remove || detected) {
    const max = candidates.reduce((m,c)=>Math.max(c.area,m),0);
    const min = max * bounded(Number(p.minSize ?? 3),0,100) / 100;
    candidates = candidates.filter(c=>c.area >= min);
  }
  if (detected) {
    // Row order matches grass sheets. Do not apply the card packer's 64-piece cap.
    const band = candidates.reduce((n,c)=>Math.max(n,(c.y1-c.y0+1)/2),1);
    candidates.sort((a,b)=>Math.abs(a.y0-b.y0)<band ? a.x0-b.x0 : a.y0-b.y0);
    candidates = candidates.slice(index,index+1);
  }
  if (!candidates.length) return empty();
  const ids = new Set(candidates.map(c=>c.id));
  if (detected || expand) {
    if (detected) { x0=w; y0=h; x1=y1=0; }
    for (const c of candidates) {
      x0=Math.min(x0,c.x0); y0=Math.min(y0,c.y0);
      x1=Math.max(x1,c.x1+1); y1=Math.max(y1,c.y1+1);
    }
  }
  if (trim) {
    let l=w, r=0, t=h, b=0;
    for (let y=y0;y<y1;y++) for (let x=x0;x<x1;x++) {
      if (!ids.has(lab[y*w+x]) || !rgba[((top+y)*W+left+x)*4+3]) continue;
      l=Math.min(l,x); r=Math.max(r,x+1); t=Math.min(t,y); b=Math.max(b,y+1);
    }
    if (r<=l || b<=t) return empty();
    x0=l; x1=r; y0=t; y1=b;
  }
  // Transparent padding never reads into a neighbour, even on an outer edge.
  const width = Math.max(1,x1-x0+2*margin), height = Math.max(1,y1-y0+2*margin);
  const pixels = new Uint8ClampedArray(width*height*4);
  for (let y=y0;y<y1;y++) for (let x=x0;x<x1;x++) {
    if (!ids.has(lab[y*w+x])) continue;
    const i = ((y+top)*W+x+left)*4;
    const j = ((y-y0+margin)*width+x-x0+margin)*4;
    pixels[j]=rgba[i]; pixels[j+1]=rgba[i+1]; pixels[j+2]=rgba[i+2]; pixels[j+3]=rgba[i+3];
  }
  return {width,height,rgba:pixels};
}
