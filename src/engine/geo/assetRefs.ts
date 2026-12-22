import { lib } from '../forgeEngine';

/** True when `fromId` is `targetId`, or its graph imports it directly or through other assets. */
export function assetReaches(fromId: string, targetId: string | null): boolean {
  if (!targetId) return false;
  const seen = new Set<string>();
  const walk = (id: string): boolean => {
    if (id === targetId) return true;
    if (!id || seen.has(id)) return false;
    seen.add(id);
    const visit = (nodes: any[]): boolean =>
      nodes.some((n) =>
        n.data?.nodeType === 'jforge_asset'
          ? walk(String(n.data.params?.assetId || ''))
          : n.data?.group
            ? visit(n.data.group.nodes || [])
            : false
      );
    return visit((lib.assets.get(id)?.params as any)?.geoGraph?.nodes || []);
  };
  return walk(fromId);
}
