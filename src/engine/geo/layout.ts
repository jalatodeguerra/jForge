import type { GeoGraphEdge, GeoGraphNode } from './types';
import { getGeoNodeDef } from './nodes';

/**
 * Estimates node card height from its category/ports/params so Auto-Layout avoids vertical overlap.
 */
function estimateNodeHeight(node: GeoGraphNode): number {
  const def = getGeoNodeDef(node.data);
  if (!def) return 140;
  let rows = def.inputs.length + def.outputs.length + def.params.filter((p) => !p.inspectorOnly).length;
  const hasCurveOrGrad = def.params.some((p) => p.type === 'curve' || p.type === 'gradient');
  if (hasCurveOrGrad) rows += 5;
  return Math.max(96, 56 + rows * 25);
}

/**
 * Longest-path topological layered auto-layout (left = inputs, right = group_output).
 */
export function autoLayoutGeoGraph(nodes: GeoGraphNode[], edges: GeoGraphEdge[]): GeoGraphNode[] {
  if (nodes.length === 0) return nodes;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const indeg = new Map<string, number>();
  const outAdj = new Map<string, string[]>();
  const inAdj = new Map<string, string[]>();

  for (const n of nodes) {
    indeg.set(n.id, 0);
    outAdj.set(n.id, []);
    inAdj.set(n.id, []);
  }
  for (const e of edges) {
    if (!byId.has(e.source) || !byId.has(e.target) || e.source === e.target) continue;
    outAdj.get(e.source)!.push(e.target);
    inAdj.get(e.target)!.push(e.source);
    indeg.set(e.target, (indeg.get(e.target) || 0) + 1);
  }

  // Kahn's order for longest-path column computation
  const q: string[] = [];
  for (const n of nodes) {
    if ((indeg.get(n.id) || 0) === 0) q.push(n.id);
  }
  const order: string[] = [];
  while (q.length > 0) {
    const id = q.shift()!;
    order.push(id);
    for (const nxt of outAdj.get(id) || []) {
      const d = (indeg.get(nxt) || 0) - 1;
      indeg.set(nxt, d);
      if (d === 0) q.push(nxt);
    }
  }
  if (order.length < nodes.length) {
    const seen = new Set(order);
    for (const n of nodes) {
      if (!seen.has(n.id)) order.push(n.id);
    }
  }

  const col = new Map<string, number>();
  let maxCol = 0;
  for (const id of order) {
    const parents = inAdj.get(id) || [];
    const c = parents.length === 0 ? 0 : Math.max(...parents.map((p) => (col.get(p) ?? 0) + 1));
    col.set(id, c);
    if (c > maxCol) maxCol = c;
  }

  // Pin group_output / viewer to rightmost column
  for (const n of nodes) {
    if (n.data.nodeType === 'group_output') col.set(n.id, maxCol);
  }

  // Group nodes by column and sort vertically by average parent Y to reduce wire crossings
  const buckets = new Map<number, GeoGraphNode[]>();
  for (const n of nodes) {
    const c = col.get(n.id) ?? 0;
    let list = buckets.get(c);
    if (!list) {
      list = [];
      buckets.set(c, list);
    }
    list.push(n);
  }

  const posMap = new Map<string, { x: number; y: number }>();
  const colGap = 310;
  const rowGap = 48;

  const sortedCols = [...buckets.keys()].sort((a, b) => a - b);
  for (const c of sortedCols) {
    const list = buckets.get(c)!;
    list.sort((a, b) => {
      const pa = inAdj.get(a.id) || [];
      const pb = inAdj.get(b.id) || [];
      const ya = pa.length > 0 ? pa.reduce((s, pid) => s + (posMap.get(pid)?.y ?? 0), 0) / pa.length : a.position.y;
      const yb = pb.length > 0 ? pb.reduce((s, pid) => s + (posMap.get(pid)?.y ?? 0), 0) / pb.length : b.position.y;
      return ya !== yb ? ya - yb : a.id.localeCompare(b.id);
    });

    const totalH = list.reduce((s, n) => s + estimateNodeHeight(n), 0) + Math.max(0, list.length - 1) * rowGap;
    let y = -totalH * 0.5;
    for (const n of list) {
      posMap.set(n.id, { x: c * colGap, y: Math.round(y) });
      y += estimateNodeHeight(n) + rowGap;
    }
  }

  return nodes.map((n) => ({
    ...n,
    position: posMap.get(n.id) || n.position,
  }));
}
