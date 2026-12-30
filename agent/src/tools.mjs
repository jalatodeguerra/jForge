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
  jforge_load_kit: 'load_kit',
  jforge_list_kits: 'list_kits',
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
      'List projects, saved assets (including node graph kind, without thumbnails), groups, Texture Maker graphs, and reusable nodeGroups in the jForge library.',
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
      'Switch to node-graph mode and apply a template, full GeoGraphData JSON, and/or node-first patches (kind, nodeParams, addNodes, addEdges, removeNodeIds, pinParams, groupSelection). Returns evaluation errors, node list, pinned params, and PBR channels.',
    inputSchema: {
      type: 'object',
      properties: {
        template: { type: 'string', description: 'Geometry Nodes template name from jforge_catalog(section="geo").' },
        graph: {
          type: 'object',
          description: 'Full GeoGraphData object ({ nodes, edges, ... }).',
          additionalProperties: true,
        },
        kind: {
          type: 'string',
          enum: ['asset', 'scene', 'texture'],
          description: 'Optional graph kind override.',
        },
        inputs: {
          type: 'object',
          description: 'Map of exposed Geometry Nodes input IDs to values.',
          additionalProperties: true,
        },
        nodeParams: {
          type: 'object',
          description: 'Map of nodeId (or nodeType) to partial param overrides to merge into matching nodes.',
          additionalProperties: true,
        },
        addNodes: {
          type: 'array',
          description: 'Nodes to append ({ id?, nodeType, label?, position?, params?, groupId? }).',
          items: { type: 'object', additionalProperties: true },
        },
        addEdges: {
          type: 'array',
          description: 'Edges to append ({ source, sourceHandle?, target, targetHandle? }).',
          items: { type: 'object', additionalProperties: true },
        },
        removeNodeIds: {
          type: 'array',
          description: 'Node IDs to delete (group_output is protected).',
          items: { type: 'string' },
        },
        pinParams: {
          type: 'array',
          description: 'Inspector pinned params to add/update ({ nodeId, paramKey, section?, label? }).',
          items: { type: 'object', additionalProperties: true },
        },
        groupSelection: {
          type: 'object',
          description: 'Collapse selected nodeIds into a reusable geo_group node ({ name?, nodeIds, saveToLibrary? }).',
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
          enum: ['bark', 'leaf', 'grass', 'clump', 'rock', 'ground', 'core', 'snow', 'fruit', 'moss'],
          description: 'Optional target slot on the current asset (or scatter ground) to apply the texture to.',
        },
        tileSize: { type: 'number', description: 'Real-world size of one tile in metres (default 2). Sets the tiling in Unreal.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'jforge_create_biome',
    description: 'Create a matching biome group of assets with scatter settings, or a node-first Scene graph asset with linked Library Asset nodes.',
    inputSchema: {
      type: 'object',
      properties: {
        key: { type: 'string', description: 'Biome key from jforge_catalog(section="biomes").' },
        open: { type: 'boolean', description: 'Open the created group in Studio (default false).' },
        asSceneGraph: {
          type: 'boolean',
          description: 'Create a node-first Scene graph asset with linked Library Asset nodes instead of a legacy group (default false).',
        },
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
      'Export the current asset, group, or texture directly to disk as a single LOD0 GLB, LOD bundle zip, Godot zip, skinned GLB, sprite sheet, PBR texture pack zip (also exports PBR channels directly from the active Studio node graph when textureId is omitted), or Godot material zip.',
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
        textureId: { type: 'string', description: 'Texture ID for texture_pack / godot_material exports (optional for Studio PBR node graphs).' },
        textureSize: { type: 'number', description: 'Output resolution for texture exports (default 1024).' },
        namePattern: {
          type: 'string',
          description: 'texture_pack file names, e.g. "T_{name}_{map}" (map: BC, N, ORM, R, AO, H). Default: albedo.png, normal.png …',
        },
        orm: { type: 'boolean', description: 'texture_pack: pack AO, roughness and metalness into one ORM map (R, G, B).' },
        height16: { type: 'boolean', description: 'Export the height channel as a 16-bit grayscale PNG (texture_pack).' },
        normalFormat: {
          type: 'string',
          enum: ['graph', 'opengl', 'directx'],
          description: 'texture_pack: convention of the normal map in the zip (default: as the graph makes it).',
        },
      },
      required: ['format', 'outPath'],
      additionalProperties: false,
    },
  },
  {
    name: 'jforge_send_to_editor',
    description:
      'Push the current asset (or open group) directly to an open Godot, Blender, Unity, or Unreal editor live link. Unreal v3 supports the unreal options for seed variants, wind, collision and foliage. Scene sends place instances in the open level. Unreal also takes texture sets: pass textureId (a saved texture), or textures: true for the maps of the open PBR Material graph; the plugin imports them and creates or updates a material instance.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', enum: ['godot', 'blender', 'unity', 'unreal'] },
        wholeGroup: { type: 'boolean' },
        port: { type: 'number', description: 'Optional port override.' },
        token: { type: 'string', description: 'Optional pairing token override.' },
        scatter: { type: 'boolean', description: 'Send the open scatter scene to the Unreal level as foliage instances.' },
        unreal: {
          type: 'object', additionalProperties: false,
          properties: {
            wind: { type: 'boolean' }, foliage: { type: 'boolean' }, nanite: { type: 'boolean' },
            collision: { type: 'string', enum: ['auto','none','disabled','trunk','capsule','box','convex'], description: 'trunk fits one upright capsule per tree and uses auto for other assets. capsule follows the trunk in segments. none removes simple shapes. disabled excludes simple and complex traces.' },
            shadows: { type: 'string', enum: ['auto','on','off'] },
            variants: { type: 'integer', minimum: 1, maximum: 6 },
            screen: { type: 'array', items: { type: 'number' } },
          },
        },
        textureId: { type: 'string', description: 'Unreal: send this saved texture instead of a mesh.' },
        textures: { type: 'boolean', description: 'Unreal: send the maps of the open PBR Material graph instead of its mesh.' },
        textureSize: { type: 'number', description: 'Unreal texture map size in px (default 1024). Also means "send textures".' },
        tileSize: { type: 'number', description: 'Textures: real-world size of one tile in metres (default 2); saved with the texture.' },
        graphNormal: {
          type: 'string',
          enum: ['auto', 'opengl', 'directx'],
          description: 'Textures: what the graph makes its normal map as, if it cannot be worked out (saved with the texture). Always sent as DirectX.',
        },
        namePattern: { type: 'string', description: 'Textures: asset names, default "T_{name}_{map}".' },
        height: { type: 'boolean', description: 'Textures: also send the height map when one is wired (default true).' },
      },
      required: ['target'],
      additionalProperties: false,
    },
  },
  {
    name: 'jforge_load_kit',
    description:
      'Load a kit GLB from disk into the library (replaces a kit with the same name, retaining the ID and matching piece roles). Its pieces (leaf clumps, fruit, blossoms, grass tufts, flowers, trunk, rocks, moss, palm fronds and bunches, conifer branches, ferns, hanging strands, floating leaves, water flowers, reeds, mushrooms) then dress tree, bush, grass and river rock assets: set params.kit to the kit name (preset "Palm" or "Spruce / Fir", bush preset "Shrub" or "Boxwood hedge"), or apply the tree preset "Apricot", a grass preset "Orchard grass", "Fern patch", "Reed bed", "Lily pads", "Mushroom group" or "Hanging vines", or a "River …" rock preset. Kit plants follow params.tSeason and params.kitHue/kitSat/kitLight/kitVary (leaf colour). Create and set answers carry kitNotice when the asset cannot use its kit.',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Path of the kit .glb file.' },
        name: { type: 'string', description: 'Name in the library (default: the file name).' },
        roles: {
          type: 'object',
          description: 'Optional piece name to role overrides: clump, fruit, blossom, grass, flower, trunk, segment, rock, moss, frond, heart, bunch, conifer, leader, petal, fern, vine, pad, waterflower, reed, mushroom or none.',
          additionalProperties: {
            type: 'string',
            enum: ['clump', 'fruit', 'blossom', 'grass', 'flower', 'trunk', 'segment', 'rock', 'moss', 'frond', 'heart', 'bunch', 'conifer', 'leader', 'petal', 'fern', 'vine', 'pad', 'waterflower', 'reed', 'mushroom', 'none'],
          },
        },
      },
      required: ['path'],
      additionalProperties: false,
    },
  },
  {
    name: 'jforge_list_kits',
    description: 'List the kits in the library with each piece, its role and its triangle count.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
];
