import { Box3, Triangle, Vector3 } from 'three';
import type { KitPiece } from './plantKit';

type Card = { faces: number[]; center: Vector3; area: number; score: number };
const cache = new WeakMap<KitPiece, KitPiece>();

/** One representative per spatial partition. Use the larger, more exposed
 * sheets within a region, without stripping out the interior of the clump. */
function representatives(cards: Card[], count: number): Card[] {
  if (count === 1) return [cards.reduce((a,b) => a.score >= b.score ? a : b)];
  const bounds = new Box3();
  for (const card of cards) bounds.expandByPoint(card.center);
  const size = bounds.getSize(new Vector3()).toArray();
  const axis = size.indexOf(Math.max(...size));
  cards.sort((a,b) => a.center.getComponent(axis) - b.center.getComponent(axis));
  const half = Math.floor(count / 2);
  const cut = Math.round(cards.length * half / count);
  return representatives(cards.slice(0,cut),half).concat(representatives(cards.slice(cut),count-half));
}

/** Weld matching edges even in unindexed exports. Cards touching at one corner
 * remain separate. Only alpha-cut faces participate, so solid stems survive. */
export function thinCards(p: KitPiece): KitPiece {
  const cached = cache.get(p);
  if (cached) return cached;
  const masked = new Set(p.cutoutSlots);
  const parent = Int32Array.from({ length:p.tris }, (_,i) => i);
  const root = (i: number) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  const ids = new Map<string,number>(), edges = new Map<string,number>();
  const points = Uint32Array.from({ length:p.pos.length/3 }, (_,i) => {
    const key = [0,1,2].map(j=>Math.round(p.pos[i*3+j]*1e5)).join(',');
    if (!ids.has(key)) ids.set(key,ids.size);
    return ids.get(key)!;
  });
  const sheets: number[] = [], solid: number[] = [];
  for (let t=0;t<p.tris;t++) {
    const slot = p.slots?.[t] ?? 0;
    if (!masked.has(slot)) { solid.push(t); continue; }
    sheets.push(t);
    for (let k=0;k<3;k++) {
      const a = points[p.idx[t*3+k]], b = points[p.idx[t*3+(k+1)%3]];
      const key = [slot,Math.min(a,b),Math.max(a,b)].join(':');
      const other = edges.get(key);
      if (other === undefined) edges.set(key,t);
      else parent[root(t)] = root(other);
    }
  }
  const byId = new Map<number,Card>(), tri = new Triangle(), v = new Vector3();
  for (const t of sheets) {
    const key = root(t);
    let card = byId.get(key);
    if (!card) byId.set(key,card = { faces:[], center:new Vector3(), area:0, score:0 });
    tri.a.fromArray(p.pos,p.idx[t*3]*3);
    tri.b.fromArray(p.pos,p.idx[t*3+1]*3);
    tri.c.fromArray(p.pos,p.idx[t*3+2]*3);
    const area = tri.getArea();
    card.faces.push(t);
    card.area += area;
    card.center.addScaledVector(tri.getMidpoint(v),area);
  }
  if (byId.size < 2) { cache.set(p,p); return p; }
  const span = p.max.distanceTo(p.min) || 1;
  for (const card of byId.values()) {
    card.center.divideScalar(card.area || 1);
    card.score = card.area * (1 + card.center.distanceTo(p.mid)/span);
  }
  const keep = representatives([...byId.values()],Math.ceil(byId.size/2));
  const pos:number[] = [], nor:number[] = [], uv:number[] = [], col:number[] = [];
  const maps:number[] = [], slots:number[] = [];
  function copy(t: number, center?: Vector3) {
    for (let j=0;j<3;j++) {
      const i = p.idx[t*3+j];
      v.fromArray(p.pos,i*3);
      if (center) v.sub(center).multiplyScalar(1.16).add(center);
      pos.push(v.x,v.y,v.z);
      nor.push(p.nor[i*3],p.nor[i*3+1],p.nor[i*3+2]);
      col.push(p.col[i*3],p.col[i*3+1],p.col[i*3+2]);
      uv.push(p.uv[i*2],p.uv[i*2+1]);
    }
    maps.push(p.maps[t]);
    slots.push(p.slots?.[t] ?? 0);
  }
  for (const t of solid) copy(t);
  for (const card of keep) for (const t of card.faces) copy(t,card.center);
  const result = { ...p, lods:undefined, tris:maps.length,
    pos:Float32Array.from(pos), nor:Float32Array.from(nor), uv:Float32Array.from(uv), col:Float32Array.from(col),
    idx:Uint32Array.from({ length:pos.length/3 },(_,i)=>i), maps:Uint16Array.from(maps), slots:Uint16Array.from(slots) };
  cache.set(p,result);
  return result;
}
