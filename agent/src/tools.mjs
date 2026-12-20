export const TOOL_TO_METHOD = {
  jforge_status: 'status',
  jforge_catalog: 'catalog',
  jforge_get_state: 'get_state',
  jforge_list_library: 'list_library',
  jforge_create_asset: 'create_asset',
  jforge_load_asset: 'load_asset',
  jforge_set_params: 'set_params',
  jforge_set_geo_graph: 'set_geo_graph',
  jforge_create_texture: 'create_texture',
  jforge_create_biome: 'create_biome',
  jforge_render_preview: 'render_preview',
  jforge_export: 'export_asset',
  jforge_send_to_editor: 'send_to_editor',
};

export const TOOLS = [
  {
    name: 'jforge_status',
    description:
      'Report which jForge backend is active (desktop or headless), the current screen/project/asset, and whether Godot, Blender, Unity, or Unreal live-link plugins are reachable.',
    inputSchema: {
      type: 'object',
      properties: {
        checkEditors: {
          type: 'boolean',
          description: 'Ping Godot, Blender, Unity, and Unreal live links (default true).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'jforge_catalog',
    description:
      'Discover available jForge modes, styles, presets, biomes, Geometry Nodes templates/node schemas, Texture Maker templates/node schemas, or ForgeParams control specs.',
    inputSchema: {
      type: 'object',
      properties: {
        section: {
          type: 'string',
          enum: ['overview', 'presets', 'biomes', 'geo', 'textures', 'params'],
          description: 'Catalog section to inspect (default overview).',
        },
        mode: {
          type: 'string',
          enum: ['grass', 'bush', 'tree', 'rock', 'nodes'],
          description: 'Optional mode filter when section is params.',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'jforge_get_state',
    description:
      'Get the currently open jForge asset, live triangle/LOD stats, parameters, Geometry Nodes inputs/graph, texture links, and active group info.',
    inputSchema: {
      type: 'object',
      properties: {
        includeParams: {
          type: 'boolean',
          description: 'Include ForgeParams (default true).',
        },
        includeGeoGraph: {
          type: 'boolean',
          description: 'Include the full Geometry Nodes graph JSON (default false).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'jforge_list_library',
    description:
      'List projects, saved assets (without thumbnails), groups, and Texture Maker graphs in the jForge library.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: {
          type: 'string',
          description: 'Optional project ID filter.',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'jforge_create_asset',
    description:
      'Create a new grass, bush, tree, rock, or Geometry Nodes asset, optionally applying a style, preset, seed, name, and ForgeParams overrides.',
    inputSchema: {
      type: 'object',
      properties: {
        mode: { type: 'string', enum: ['grass', 'bush', 'tree', 'rock', 'nodes'] },
        style: { type: 'string', enum: ['cards', 'lowpoly', 'stylized'] },
        preset: { type: 'string', description: 'Preset or Geometry Nodes template name from jforge_catalog.' },
        name: { type: 'string' },
        seed: { type: 'number' },
        params: {
          type: 'object',
          description: 'Partial ForgeParams overrides (keys must exist in P0).',
          additionalProperties: true,
        },
        save: { type: 'boolean', description: 'Save the created asset into the library (default true).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'jforge_load_asset',
    description: 'Load an existing asset from the library by exact id or case-insensitive name.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        name: { type: 'string' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'jforge_set_params',
    description:
      'Modify the currently open asset (mode, style, preset, name, seed, or ForgeParams fields) and rebuild immediately.',
    inputSchema: {
      type: 'object',
      properties: {
        mode: { type: 'string', enum: ['grass', 'bush', 'tree', 'rock', 'nodes'] },
        style: { type: 'string', enum: ['cards', 'lowpoly', 'stylized'] },
        preset: { type: 'string' },
        name: { type: 'string' },
        seed: { type: 'number' },
        params: {
          type: 'object',
          description: 'Partial ForgeParams overrides (keys must exist in P0).',
          additionalProperties: true,
        },
        save: { type: 'boolean', description: 'Save the updated asset into the library (default true).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'jforge_set_geo_graph',
    description:
      'Switch to Geometry Nodes mode and apply a template, a full GeoGraphData JSON graph, and/or exposed input values. Returns evaluation errors/warnings and stats.',
    inputSchema: {
      type: 'object',
      properties: {
        template: { type: 'string', description: 'Geometry Nodes template name from jforge_catalog(section="geo").' },
        graph: {
          type: 'object',
          description: 'Full GeoGraphData object ({ nodes, edges, ... }).',
          additionalProperties: true,
        },
        inputs: {
          type: 'object',
          description: 'Map of exposed Geometry Nodes input IDs to values.',
          additionalProperties: true,
        },
        name: { type: 'string' },
        save: { type: 'boolean', description: 'Save the updated asset into the library (default true).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'jforge_create_texture',
    description:
      'Create a procedural Texture Maker graph from a template (optionally replacing nodes/edges) and optionally apply and link it to the current asset slot.',
    inputSchema: {
      type: 'object',
      properties: {
        template: { type: 'string', description: 'Texture template name from jforge_catalog(section="textures").' },
        name: { type: 'string' },
        nodes: { type: 'array', items: { type: 'object', additionalProperties: true } },
        edges: { type: 'array', items: { type: 'object', additionalProperties: true } },
        applyTo: {
          type: 'string',
          enum: ['bark', 'leaf', 'grass', 'rock', 'ground', 'core', 'snow', 'fruit', 'moss'],
          description: 'Optional target slot on the current asset (or scatter ground) to apply the texture to.',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'jforge_create_biome',
    description: 'Create a matching biome group of assets with scatter settings.',
    inputSchema: {
      type: 'object',
      properties: {
        key: { type: 'string', description: 'Biome key from jforge_catalog(section="biomes").' },
        open: { type: 'boolean', description: 'Open the created group in Studio (default false).' },
      },
      required: ['key'],
      additionalProperties: false,
    },
  },
  {
    name: 'jforge_render_preview',
    description:
      'Render a PNG preview of the current asset from an angle and view mode so multimodal agents can visually inspect it. Returns stats, bounds, and an image block in MCP.',
    inputSchema: {
      type: 'object',
      properties: {
        angle: { type: 'string', enum: ['3/4', 'front', 'side', 'top', 'back'], description: 'Camera angle (default 3/4).' },
        viewMode: {
          type: 'string',
          enum: ['shaded', 'wireframe', 'overdraw', 'uv'],
          description: 'Preview shading mode (default shaded).',
        },
        lod: { type: 'number', description: 'LOD index to render (default 0).' },
        size: { type: 'number', description: 'Square image size in px, 128..1024 (default 512).' },
        background: { type: 'string', description: 'CSS hex background color (default #1A1D21).' },
        outPath: { type: 'string', description: 'Optional file path or directory to save the PNG to.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'jforge_export',
    description:
      'Export the current asset, group, or texture directly to disk as GLB, LOD bundle zip, Godot zip, skinned GLB, sprite sheet, PBR texture pack zip, or Godot material zip.',
    inputSchema: {
      type: 'object',
      properties: {
        format: {
          type: 'string',
          enum: ['glb', 'lod_bundle', 'godot_zip', 'skinned_glb', 'sprites', 'texture_pack', 'godot_material'],
        },
        outPath: {
          type: 'string',
          description: 'Destination file path or existing directory (if a directory, the default filename is appended).',
        },
        wholeGroup: { type: 'boolean', description: 'Export the open group instead of just the active asset.' },
        collision: {
          type: 'string',
          enum: ['none', 'trunk', 'limbs'],
          description: 'Optional Godot collision mode override.',
        },
        textureId: { type: 'string', description: 'Texture ID for texture_pack / godot_material exports.' },
        textureSize: { type: 'number', description: 'Output resolution for texture exports (default 1024).' },
      },
      required: ['format', 'outPath'],
      additionalProperties: false,
    },
  },
  {
    name: 'jforge_send_to_editor',
    description: 'Push the current asset (or open group) directly to an open Godot, Blender, Unity, or Unreal editor live link.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', enum: ['godot', 'blender', 'unity', 'unreal'] },
        wholeGroup: { type: 'boolean' },
        port: { type: 'number', description: 'Optional port override.' },
        token: { type: 'string', description: 'Optional pairing token override.' },
      },
      required: ['target'],
      additionalProperties: false,
    },
  },
];
