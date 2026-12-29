import * as THREE from 'three';
import { emit, halfWidth, piecesOf, pieceCost, plantBudget, omissionNote, patchLodShare, rand, tintOf, type KitPiece, type PlantKit, type Inst, type KitRole } from '../plantKit';
import { climberSizes } from './kitNodes';
import type { GeoField, GeoSet } from './types';
import type { ForgeParams } from '../types';

export interface Support {
  name: string;
  positions: number[];
  indices: number[];
}

export interface ClimberOptions {
  kitParams: Partial<ForgeParams>;
  target?: GeoSet;
  support?: Support;
  starts: GeoSet;
  mask: GeoField<number>;
  count: number;
  length: number;
  branching: number;
  upward: number;
  gravity: number;
  cover: number;
  clearance: number;
  seed: number;
  lod: number;
  report?: (message: string) => void;
}

const V = THREE.Vector3;
type Point = THREE.Vector3;
type Sample = { p: Point; n: Point };
const up = new V(0,1,0);
const front = new V(0,0,1);
const clamp = THREE.MathUtils.clamp;
const wall = { positions: [-1.5,0,0, 1.5,0,0, 1.5,2.4,0, -1.5,2.4,0], indices: [0,1,2, 0,2,3] };

/** A bounding box tree keeps projection local, even on a large imported building. */
function spatial<T extends { box: THREE.Box3 }>(items: T[]) {
  const box = new THREE.Box3();
  for (const it of items) box.union(it.box);
  const size = box.getSize(new V());
  const axis = size.x > size.y && size.x > size.z ? 'x' : size.y > size.z ? 'y' : 'z';
  const visit = (p: Point, radius: () => number, fn: (item:T) => void) => {
    if (box.distanceToPoint(p) > radius()) return;
    if (left) {
      const first = left.box.distanceToPoint(p) < right.box.distanceToPoint(p);
      (first ? left : right).visit(p, radius, fn);
      (first ? right : left).visit(p, radius, fn);
    } else for (const it of items) fn(it);
  };
  type Tree = { box: THREE.Box3; visit: typeof visit };
  let left: Tree, right: Tree;
  if (items.length > 12) {
    items.sort((a,b) => a.box.min[axis]+a.box.max[axis]-b.box.min[axis]-b.box.max[axis]);
    const mid = Math.floor(items.length/2);
    left = spatial(items.slice(0,mid));
    right = spatial(items.slice(mid));
  }
  return {box, visit};
}

function surface(meshes: { positions: ArrayLike<number>; indices: ArrayLike<number> }[]) {
  let area = 0;
  const faces: { tri: THREE.Triangle; n: Point; box: THREE.Box3 }[] = [];
  const edges = new Map<string,{ line: THREE.Line3; n: Point; boundary: boolean; sharp: boolean; box: THREE.Box3 }>();
  const key = (v: Point) => v.toArray().map(a => Math.round(a*1e5)).join(',');
  for (const m of meshes) {
    const read = (i: number) => new V().fromArray(m.positions, 3 * m.indices[i]);
    for (let i=0; i+2<m.indices.length; i+=3) {
      const a=read(i), b=read(i+1), c=read(i+2);
      const tri = new THREE.Triangle(a,b,c);
      const n = tri.getNormal(new V());
      if (!n.lengthSq()) continue;
      area += tri.getArea();
      faces.push({tri, n, box: new THREE.Box3().setFromPoints([a,b,c])});
      for (const [u,v] of [[a,b],[b,c],[c,a]]) {
        const id = [key(u), key(v)].sort().join('|');
        const edge = edges.get(id);
        if (edge) {
          edge.boundary = false;
          edge.sharp ||= Math.abs(n.dot(edge.n)) < 0.5;
        } else edges.set(id,{line:new THREE.Line3(u,v),n,boundary:true,sharp:false,box:new THREE.Box3().setFromPoints([u,v])});
      }
    }
  }
  const tree = spatial(faces);
  const box = tree.box;
  // Weld UV seams and include the returns around openings on a solid wall.
  const borders = spatial([...edges.values()].filter(e => (e.boundary || e.sharp) &&
    e.box.min.y < box.max.y-1e-5 && e.box.max.y > box.min.y+1e-5));
  const tmp = new V();
  function project(p: Point, limit: number, normal?: Point): Sample | undefined {
    let hit: Sample;
    tree.visit(p, () => limit, ({tri,n}) => {
      if (normal && normal.dot(n) < -0.05) return;
      tri.closestPointToPoint(p,tmp);
      const d = p.distanceTo(tmp);
      if (d <= limit) { limit = d; hit = {p:tmp.clone(), n}; }
    });
    return hit;
  }
  function room(p: Point, limit: number) {
    borders.visit(p, () => limit, e => {
      limit = Math.min(limit, e.line.closestPointToPoint(p,true,tmp).distanceTo(p));
    });
    return limit;
  }
  const clear = (p: Point, gap: number) => gap <= 0 || room(p,gap) >= gap;
  return {box, area, project, clear, room};
}

function stem(path: Sample[], radius: number, source: KitPiece, stride: number): Inst {
  const pts = path.map(a => a.p.clone().addScaledVector(a.n, radius));
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.ceil((pts.length-1)/stride), radius, stride > 1 ? 3 : 4);
  const count = g.attributes.position.count;
  const uv = new Float32Array(count*2), col = new Float32Array(count*3);
  for (let i=0; i<count; i++) {
    uv.set(source.uv.subarray(0,2), i*2);
    col.set(source.col.subarray(0,3), i*3);
  }
  const piece: KitPiece = { ...source, slots: source.slots?.slice(0,1), cards:false, pos:g.attributes.position.array as Float32Array,
    nor:g.attributes.normal.array as Float32Array, uv, col, idx:Uint32Array.from(g.index.array), tris:g.index.count/3 };
  g.dispose();
  return {piece, m:new THREE.Matrix4(), tint:[0.35,0.42,0.22], scale:1};
}

/** Produce only kit geometry, in the coordinates of the support. */
export function climb(kit: PlantKit, o: ClimberOptions, target: number): THREE.Mesh[] {
  const r = rand(o.seed + 467);
  const sizes = climberSizes(o.kitParams);
  const tint = o.kitParams.kitTint ?? 0.1;
  const length = clamp(o.length,0.05,30);
  const step = [0.105,0.16,0.24][o.lod];
  const count = clamp(Math.round(o.count),1,48);
  const gap = clamp(o.clearance,0,5);
  const cover = clamp(o.cover,0,1);
  if (!cover) return [];
  const curves = o.target?.curves?.splines ?? [];
  const support = surface(o.target ? o.target.meshes : [o.support ?? wall]);
  const box = support.box;
  if (box.isEmpty() && !curves.length) return [];
  const paths: Sample[][] = [];
  const parents = new Map<Sample[], Sample[]>();
  const bounds = box.clone();
  for (const spline of curves) {
    for (let i=0; i<spline.points.length; i+=3) bounds.expandByPoint(new V().fromArray(spline.points,i));
  }
  const span = bounds.getSize(new V());
  const mask = ({p,n}: Sample, i: number) => {
    const u = (p.x-bounds.min.x)/(span.x || 1), v = (p.y-bounds.min.y)/(span.y || 1);
    return clamp(o.mask.eval({ position:p.toArray(), normal:n.toArray(), uv:[u,v], index:i, count }),0,1);
  };
  const keep = (path: Sample[]) => { if (path.length > 1) paths.push(path); };
  // Drawn splines retain their shape and direction. A masked gap ends the current tube.
  for (const curve of curves.slice(0,96)) {
    let path: Sample[] = [];
    let left = length;
    for (let i=3; i<curve.points.length+(curve.closed ? 3 : 0) && left>0; i+=3) {
      const a = new V().fromArray(curve.points,i-3), b = new V().fromArray(curve.points,i%curve.points.length);
      const d = a.distanceTo(b);
      if (!d) continue;
      const steps = Math.ceil(Math.min(left,d)/step);
      for (let k=i===3 ? 0 : 1; k<=steps; k++) {
        const pt = {p:a.clone().lerp(b,k/steps*Math.min(1,left/d)), n:front};
        if (mask(pt,k)>0) path.push(pt);
        else { keep(path); path = []; }
      }
      left -= d;
    }
    keep(path);
  }
  const seeds: Point[] = [];
  const positions = o.starts?.points?.positions ?? o.starts?.meshes[0]?.positions;
  if (positions) for (let i=0; i<positions.length && seeds.length<48; i+=3) seeds.push(new V().fromArray(positions,i));
  if (!box.isEmpty()) {
    if (!seeds.length) {
      for (let i=0; i<count; i++) {
        const u=(i+r.range(0.2,0.8))/count;
        const inset = Math.min(span.y*0.15,0.02);
        const y = o.gravity > o.upward ? box.max.y-inset : box.min.y+inset;
        const p = box.getCenter(new V()).setY(y);
        if (span.z > span.x * 0.65) p.add(new V(Math.sin(u*6.28)*span.x,0,Math.cos(u*6.28)*span.z));
        else p.set(THREE.MathUtils.lerp(box.min.x,box.max.x,u),y,box.max.z);
        seeds.push(p);
      }
    }
    const grow = (root: Sample, reach: number, side: number, parent?: Sample[]) => {
      const path = [root];
      if (parent) parents.set(path, parent);
      let dir = up.clone().multiplyScalar(o.upward - o.gravity);
      let cur = root;
      for (let i=0; i<Math.floor(reach/step); i++) {
        const tangent = new V().crossVectors(up, cur.n);
        if (tangent.lengthSq()<0.001) tangent.set(1,0,0);
        dir.multiplyScalar(0.65).addScaledVector(tangent.normalize(), side+r.sym()*0.22);
        dir.y += o.upward - o.gravity;
        dir.projectOnPlane(cur.n).normalize();
        const next = support.project(cur.p.clone().addScaledVector(dir,step),step*0.65,cur.n);
        if (!next || next.p.distanceTo(cur.p)<step*0.4 || !support.clear(next.p,gap) || !mask(next,i)) break;
        // Don't bridge a window or a narrow exclusion even at a coarse LOD.
        const mid = cur.p.clone().lerp(next.p,0.5);
        if (!support.clear(mid,gap) || !support.project(mid,step*0.3,cur.n) || !mask({p:mid,n:cur.n},i)) break;
        path.push(next);
        cur = next;
        if (!parent && paths.length<100 && r.next()<o.branching*step*1.6)
          grow(next, Math.min(1.6,(reach-i*step)*0.55), r.sym()>0 ? 1 : -1,path);
      }
      keep(path);
    };
    for (const p of seeds) {
      const root = support.project(p,Infinity);
      if (root && mask(root,0) && support.clear(root.p,gap)) grow(root,length,r.sym()*0.28);
    }
  }
  const roles: KitRole[] = ['clump','blossom','flower','vine','moss','mushroom'];
  const available = roles.map(role => ({role, pool:piecesOf(kit,role), list:[] as Inst[]})).filter(a=>a.pool.length);
  if (!available.length) return [];
  const radius = 0.012 * sizes.kitStemSize;
  // The reference wall uses double-size clumps at 4k. Use surface area
  // so rotating a wall doesn't change its coverage. For a curve, estimate
  // a strip a quarter as wide as the span. Dampen extreme area/budget ratios.
  const area = support.area || span.lengthSq()/4;
  const fullTarget = o.kitParams.kitTriangleTarget ?? target / patchLodShare(o.lod);
  const leafFactor = sizes.kitAutoLeafSize
    ? clamp(2 * Math.pow((area / 7.2) * (4000 / Math.max(1,fullTarget)), 0.25), 0.6, 3)
    : 1;
  const bark = piecesOf(kit,'trunk')[0] ?? available[0].pool[0];
  const take = plantBudget(kit,target);
  const queues = paths.map(() => available.map(() => [] as Inst[]));
  const wood = paths.reduce((sum, path) => sum + (path.length - 1) * 8, 0);
  let required = wood;
  let requested = 0;
  for (const [j,path] of paths.entries()) {
    for (let i=0; i<path.length; i++) {
      const a = path[i];
      const top = a.p.y >= bounds.max.y - Math.max(step,0.12*span.y);
      for (const [index,{role,pool}] of available.entries()) {
        const strand = role === 'vine';
        const shelf = role === 'mushroom';
        if (shelf && Math.abs(a.n.y) > Math.SQRT1_2) continue;
        const flower = role === 'blossom' || role === 'flower';
        const chance = strand ? (top ? 0.7 : 0.08) : (top ? 1.7 : 0.82)*(flower ? 0.35 : 1);
        if (r.next() > chance*cover*mask(a,i) && !(top && i===path.length-1 && cover>0.5)) continue;
        const piece = pool[Math.floor(r.next()*pool.length)];
        const leaf = role === 'clump';
        const size = strand ? sizes.kitStrandSize : leaf ? sizes.kitLeafSize : sizes.kitDetailSize;
        const half = halfWidth(piece);
        let s = size * r.range(0.7,1.1) * Math.min(1,(strand ? 0.22 : 0.135)/Math.max(0.001,half));
        // Sample before clearance checks so changing size doesn't reroll later pieces.
        const roll = strand || shelf ? 0 : r.sym()*0.55;
        const colour = tintOf(r,tint);
        let factor = leaf ? leafFactor : 1;
        if (gap && half*s > 0) {
          const limit = gap + half*s*factor;
          const room = support.room(a.p,limit);
          if (room < limit) {
            // Automatic growth can use spare space up to an edge. A piece
            // that would not fit at its manual size still respects Keep clear.
            if (factor <= 1 || room < gap + half*s) continue;
            factor = (room-gap)/(half*s);
          }
        }
        s *= factor;
        const width = half*s;
        const at = a.p.clone().addScaledVector(a.n,radius+width*0.65);
        if (strand) {
          const drop = Math.max(0,-piece.min.y*s);
          let safe = true;
          for (let d=step/2; d<=drop; d+=step/2) {
            const p = a.p.clone().addScaledVector(up,-d);
            if ((gap && !support.clear(p,gap+width)) || !mask({p,n:a.n},i)) { safe=false; break; }
          }
          if (!safe) continue;
        }
        // Tree clumps grow along local +Y. Thin XY ivy cards face +Z.
        // Roll about the chosen local axis so the piece stays normal to the support.
        const axis = o.kitParams.kitClumpAxis ?? 'auto';
        const flat = piece.max.z - piece.min.z <= 0.18 * Math.min(piece.max.x-piece.min.x, piece.max.y-piece.min.y);
        const outward = leaf && (axis === 'up' || (axis === 'auto' && !flat)) ? up : front;
        // Shelf caps stay level even on inclined sides. Only yaw towards the support normal.
        const rot = new THREE.Quaternion();
        if (strand || shelf) rot.setFromAxisAngle(up,Math.atan2(a.n.x,a.n.z));
        else rot.setFromUnitVectors(outward,a.n).multiply(new THREE.Quaternion().setFromAxisAngle(outward,roll));
        const m = new THREE.Matrix4().compose(at,rot,new V(s,s,s));
        const it = {piece,m,tint:colour,scale:s};
        queues[j][index].push(it);
        requested++;
        required += pieceCost(kit, it, role);
      }
    }
  }
  // Fit the main stems before offshoots. Keep every growth sample for placing
  // leaves even when the visible tubes need fewer rings.
  const limit = required <= target ? wood : target * 0.30;
  const stride = clamp(Math.ceil(wood / Math.max(1,limit)),1,4);
  const stems = paths.map(path => stem(path,radius,bark,stride));
  const roots = stems.filter((_,i) => !parents.has(paths[i]));
  const select = plantBudget(kit,Math.max(1,limit));
  const visible = new Set(select('trunk',roots,true));
  const branches = stems.filter((_,i) => {
    const parent = parents.get(paths[i]);
    return parent && visible.has(stems[paths.indexOf(parent)]);
  });
  const shown = take('trunk',[...visible,...select('trunk',branches)],true);
  const meshes = emit(kit,'trunk',shown,'ClimberStems');

  // Rotate the starting role between stems. Shuffle positions within each role
  // so the first pass does not put every surviving leaf at the base.
  const order = shown.map(it => stems.indexOf(it));
  function shuffle<T>(list: T[]) {
    for (let i=list.length-1; i>0; i--) {
      const j = Math.floor(r.next()*(i+1));
      [list[i],list[j]] = [list[j],list[i]];
    }
  }
  shuffle(order);
  // When even one piece per stem is too costly, cover the main runs before offshoots.
  order.sort((a,b) => Number(parents.has(paths[a])) - Number(parents.has(paths[b])));
  const active = order.map((j,k) => {
    queues[j].forEach(shuffle);
    return { pools: queues[j], offset: k % available.length };
  });
  let placed = 0;
  for (let more = true; more;) {
    more = false;
    for (const row of active) {
      for (let j=0; j<available.length; j++) {
        const k = row.offset++ % available.length;
        const it = row.pools[k].pop();
        if (!it) continue;
        more = true;
        const group = available[k];
        if (take(group.role,[it]).length) {
          group.list.push(it);
          placed++;
        }
        break;
      }
    }
  }
  if (requested && placed < requested*0.8) {
    o.report?.(omissionNote('climber', requested, placed, required, o.lod));
  }
  for (const {role,list} of available) meshes.push(...emit(kit,role,list,'Climber_'+role));
  return meshes.filter(Boolean);
}
