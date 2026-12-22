import type { GeoFrame } from './types';

/** When nodes are replaced (grouped or ungrouped), frames that held them hold the replacements. */
export function remapFrames(frames: GeoFrame[], from: Set<string>, to: string[]): GeoFrame[] {
  return frames.map((f) =>
    f.nodeIds.some((id) => from.has(id))
      ? { ...f, nodeIds: [...f.nodeIds.filter((id) => !from.has(id)), ...to] }
      : f
  );
}
