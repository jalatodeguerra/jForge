import type { GeoGraphData, GeoNodeCategory, GeoNodeDef } from './types';

export const WORKSPACES = {
  geometry: { label: 'Geometry', starter: 'Modular Tree', primary: 'jForge' },
  materials: { label: 'Materials', starter: 'Oak Bark Material', primary: 'Texture' },
  scenes: { label: 'Scenes', starter: 'Grove Scene', primary: 'Scene' },
} as const;

export type Workspace = keyof typeof WORKSPACES;

/** Use the document kind, never the nodes it contains. A tree can have an inline PBR graph. */
export function graphWorkspace(graph?: Pick<GeoGraphData, 'kind' | 'linkedTextureId'> | null): Workspace {
  if (graph?.linkedTextureId || graph?.kind === 'texture') return 'materials';
  return graph?.kind === 'scene' ? 'scenes' : 'geometry';
}

const sceneTools = new Set([
  'jforge_asset', 'jforge_texture', 'mesh_grid', 'points_grid', 'join_geometry',
  'transform_geometry', 'set_position', 'set_material', 'set_wind', 'delete_geometry',
  'geometry_proximity', 'sample_nearest_surface', 'raycast', 'bounding_box',
  'curve_line', 'curve_bezier', 'curve_to_points', 'curve_to_mesh', 'resample_curve',
]);
const sceneCategories = new Set<GeoNodeCategory>(['Scene', 'Field', 'Math', 'Instances']);

/** Only filters discovery. Loading, evaluating and saving use the full registry. */
export function workspaceNode(workspace: Workspace, node: Pick<GeoNodeDef, 'type' | 'category'>): boolean {
  const { type, category } = node;
  if (type === 'reroute' || type === 'group_input' || type === 'viewer') return true;
  const texture = category === 'Texture' || category === 'Tex Filter';
  switch (workspace) {
    case 'materials':
      return texture || type === 'export_pbr';
    case 'scenes':
      return sceneCategories.has(category) || sceneTools.has(type) ||
        (category === 'Output' && ['export_glb', 'export_godot', 'export_live_link'].includes(type));
    case 'geometry':
      return type === 'image_sample' || (category !== 'Scene' && !texture && type !== 'export_pbr');
  }
}
