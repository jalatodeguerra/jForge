# jForge for AI Agents (MCP & CLI)

jForge exposes its asset generator, Geometry Nodes, Texture Maker, biomes, offscreen preview renderer, exporters, and live editor links through a shared API that works in two modes:

- **Desktop mode:** connects over `127.0.0.1` (default port `47657`, token-authenticated via `agent-api.json`) to the running Tauri desktop app so you can watch the agent build assets live in the viewport and share your desktop library.
- **Headless mode:** serves the built `dist/` bundle and drives a headless Chromium instance via WebGL (SwiftShader) over CDP using Node 22's built-in `WebSocket` — no GUI or extra npm packages required.
- **Auto mode (default):** attaches to the running desktop app if open, and falls back to headless Chromium otherwise.

Make sure `npm run build` has produced `dist/` if using headless mode.

## MCP Setup

### Claude Code / Cursor / Antigravity / Codex

Add `jforge` as a stdio MCP server pointing at `agent/bin/jforge-mcp.mjs` (replace `/path/to/jForge` with your checkout path):

```json
{
  "mcpServers": {
    "jforge": {
      "command": "node",
      "args": ["/path/to/jForge/agent/bin/jforge-mcp.mjs"]
    }
  }
}
```

For Codex CLI (`~/.codex/config.toml`):

```toml
[mcp_servers.jforge]
command = "node"
args = ["/path/to/jForge/agent/bin/jforge-mcp.mjs"]
```

Optional flags:
- `--mode auto|desktop|headless` (or env `JFORGE_AGENT_MODE`)
- `--data-dir <dir>` (or env `JFORGE_DATA_DIR`) to persist headless IndexedDB library state across runs

Optional environment variables:
- `JFORGE_CHROME`: path to a Chrome/Chromium executable for headless mode
- `JFORGE_DIST`: path to a built `dist/` directory for headless mode
- `JFORGE_AGENT_PORT`: override the desktop API's preferred port (default `47657`)
- `JFORGE_AGENT_URL` / `JFORGE_AGENT_TOKEN`: override desktop discovery (`agent-api.json`)

## Available MCP Tools

| Tool | Purpose |
| --- | --- |
| `jforge_status` | Active backend (`desktop` / `headless`), open asset, and live-link reachability |
| `jforge_catalog` | Browse presets, biomes, Geometry Nodes & Texture Maker schemas, and `ForgeParams` specs |
| `jforge_get_state` | Current asset metadata, triangle/LOD stats, params, geo inputs/graph, and group info |
| `jforge_list_library` | Projects, saved assets (no thumbnails), groups, and textures |
| `jforge_create_asset` | Create a grass/bush/tree/rock/nodes asset with preset, seed, and param overrides |
| `jforge_load_asset` | Load a saved asset by ID or name |
| `jforge_set_params` | Update the open asset's mode, style, preset, seed, or params |
| `jforge_set_geo_graph` | Apply a Geometry Nodes template, full graph JSON, and/or exposed inputs |
| `jforge_create_texture` | Create a Texture Maker graph from a template and optionally link/apply it to a slot |
| `jforge_create_biome` | Create a biome group with matching assets and scatter settings |
| `jforge_render_preview` | Render a PNG preview (`3/4`, `front`, `side`, `top`, `back`; `shaded`/`wireframe`/`overdraw`/`uv`) |
| `jforge_export` | Write `glb`, `lod_bundle`, `godot_zip`, `skinned_glb`, `sprites`, `texture_pack`, or `godot_material` to disk |
| `jforge_send_to_editor` | Push the current asset or group to Godot, Blender, Unity, or Unreal live links |
| `jforge_load_kit` | Load a kit GLB from a file path into the library (stored once), with optional piece role overrides |
| `jforge_list_kits` | List the kits with each piece, its role and triangle count |

## CLI Examples

```bash
# Check active backend and editor live links
npm run cli -- status

# Discover available presets and biomes
npm run cli -- catalog --section overview
npm run cli -- catalog --section biomes

# Force headless mode with a persistent library directory
node agent/bin/jforge-cli.mjs --mode headless --data-dir ./.jforge-agent create --mode tree --preset Oak --seed 7 --params '{"lodCount":1}'
node agent/bin/jforge-cli.mjs --mode headless --data-dir ./.jforge-agent preview --angle 3/4 --size 512 --out oak.png
node agent/bin/jforge-cli.mjs --mode headless --data-dir ./.jforge-agent export --format godot_zip --out oak_godot.zip

# Push active desktop asset to Godot
node agent/bin/jforge-cli.mjs --mode desktop send --target godot
```

## Meshes and scenes to Unreal

Run the [version 3 receiver](../plugins/README.md) in Unreal and pair it first. To send four consecutive seeds with custom placement options, call `jforge_send_to_editor` with this payload.

```json
{
  "target": "unreal",
  "unreal": {
    "variants": 4,
    "wind": true,
    "collision": "capsule",
    "foliage": true,
    "nanite": true,
    "shadows": "on",
    "screen": [0.25, 0.08]
  }
}
```

The example assumes three LODs. Omit `screen` for automatic distances. `variants` applies to a single asset and accepts 1–6. For shadows choose `auto`, `on` or `off`. The current Studio biome scene sends as instances. Use `scatter: true` for the open Scatter editor. Both scene operations change the active Unreal level.

Collision accepts `auto`, `none`, `disabled`, `box`, `trunk`, `capsule` or `convex`. For walkable forests, use `--collision trunk` with the updated receiver. It places one upright capsule per tree and uses Auto for other assets. Choose `capsule` for segmented trunks. The `none` setting removes simple shapes, so complex traces can still hit grass cards. Use `--collision disabled` to exclude the mesh from both trace modes. Send options override one send. To save a preset with the asset, set `params.unreal.collision` in `jforge_set_params` or use the Unreal options in the app.

```bash
node agent/bin/jforge-cli.mjs send --target unreal --variants 4 --wind --foliage --nanite --collision capsule --shadows on --screen 0.25,0.08
```

## Textures to Unreal

`jforge_send_to_editor` with `target: "unreal"` sends a texture set instead of a mesh when you
pass `textureId` (a saved texture), `textures: true` (the maps of the open PBR Material graph) or
`textureSize`. Also: `tileSize` (metres per tile, saved with the texture), `graphNormal`
(`auto`, `opengl`, `directx`; what the graph makes, only needed if it cannot be worked out),
`namePattern` (default `T_{name}_{map}`) and `height`. Textures need receiver version 2 or later.

`jforge_export` with `format: "texture_pack"` takes `namePattern`, `orm` and `normalFormat`
(`graph`, `opengl`, `directx`). Without them the zip is as before.

```bash
node agent/bin/jforge-cli.mjs send --target unreal --token <t> --texture-id <id> --texture-size 2048 --tile-size 2
node agent/bin/jforge-cli.mjs export --format texture_pack --texture-id <id> --orm --height16 --name-pattern "T_{name}_{map}" --normal-format directx --out maps.zip
```

### GLB or LOD bundle

In the current source, `jforge_export` with `format: "glb"` writes one binary glTF file containing LOD0, even when the asset has multiple levels. Set `wholeGroup: true` to include the open group's members in one scene. Choose `format: "lod_bundle"` for a ZIP of the active asset's LODs. With the v0.2.0 desktop backend, set `lodCount: 1` before exporting a single GLB.

## Kits

A [kit](../README.md#kits) is loaded once and then used by name:

```bash
node agent/bin/jforge-cli.mjs --mode headless --data-dir ./.jforge-agent kit load --file MyOrchard.glb
node agent/bin/jforge-cli.mjs --mode headless --data-dir ./.jforge-agent kit list
node agent/bin/jforge-cli.mjs --mode headless --data-dir ./.jforge-agent create --mode tree --preset Apricot --seed 7
node agent/bin/jforge-cli.mjs --mode headless --data-dir ./.jforge-agent set --params '{"kit":"MyOrchard","kitFruit":0.5}'
```

- Loading an edited GLB under the same name replaces the kit in place. Matching piece names keep their roles. Use another name to keep a separate version.
- For a trunk that bends along the generated stem set `kitTrunk` to `kit` or `segments` and adjust `kitTrunkThickness` (0.25–3, default 1). Mixed kit materials and masked planes stay separate on export.
- For a flat rosette set `mode: "grass"`, `style: "cards"` and params `{"gRadius":0,"gLean":90,"gLeanVar":0,"gEven":true,"gBend":0}`. For leaf litter use `gGround: true`, `gGroundTilt` in degrees (default 4) and `gGroundLift` in metres (default 0.003).
- Connect `image` → `sheet_cell` (rows, columns, cell starting at 1) → `simplify` → `smooth_outline`. Both filters take a radius of 1–8 pixels. Use `jforge_create_texture` with `applyTo: "clump"` for a clump source. For card bushes, `bCardShape` accepts `auto`, `dome` or `ball`.
- `kit load` takes `--name` and `--roles '{"SM_Thing":"fruit"}'` (roles: `clump`, `fruit`, `blossom`, `grass`, `flower`, `trunk`, `segment`, `leader`, `petal`, `rock`, `moss`, `frond`, `heart`, `bunch`, `conifer`, `fern`, `vine`, `pad`, `waterflower`, `reed`, `mushroom`, `none`).
- `params.kit` accepts the kit's name or id; `""` builds without a kit.
- In a node graph, `tree_skeleton`, `jforge_bush`, `jforge_grass`, `kit_climber` and `rock_shape` nodes take a `kit` param (the kit's id, `""` for none) and the `kit…` settings (`kitFruit`, `kitTufts`, …) as params of the same names. Setting `preset` this way does not pick a kit: set `kit` too.
- The `Apricot` tree, `Orchard grass` and `River …` rock presets pick the last used kit that has the pieces they need, or the only one. Plants and rocks remember theirs separately.
- Bushes (`Shrub`, `Boxwood hedge`), palms (`Palm`), conifers (`Spruce / Fir`) and patches (`Fern patch`, `Reed bed`, `Lily pads`, `Mushroom group`, `Hanging vines`) take a kit too: `create --mode grass --preset "Lily pads" --params '{"kit":"MyGarden"}'`. Their settings are `kitDensity`, `kitHedge`, `kitLength`, `kitBushFlower`, and for vines `kitWidth`, `kitHeight`, `kitDrop`, `kitArch` and `kitTopLeaves`. Set `kitPetals` for pads and `kitWindDirection` in degrees for grass or reeds.
- `kitTrunk` accepts `generated`, `kit`, `segments` or `modelled`. Use `modelled` for uniform scaling and crowns at the trunk's `Crown_*` empties or automatically detected peaks.
- For a modelled trunk, `kitBranchClumps` adds up to 64 seeded clumps on the upper branches. `kitCrownNormals` blends the original leaf normals toward the whole crown from 0 to 1.
- For palms, `tFronds` sets the number per crown (5–48 before budget and LOD reductions). Try `{"tFronds":7,"kitPitchUpper":20,"kitPitchLower":-10,"tFrondDroop":0,"kitFrondRoll":0,"kitBunchAround":true}` for already arched fronds and one axial bunch. Supply a `heart` piece or let jForge generate one.
- On bushes, `kitBushFlower` controls the amount of `flower` pieces. Set `kitFlowerDepth` to 0 for exposed heads or 1 to bury them. Increase `kitFlowerSides` toward 1 to include the lower sides. Flowers get reserved room in the triangle budget and enlarged heads at the last LOD.
- `sheet_cell` accepts `mode: "grid"` (default) or `"piece"` and a one-based `cell`. Set `removeCrumbs`, `expand` and `trim` to `"on"` or `"off"`. `minSize` is a percentage (default 3). `merge` and `margin` are source pixels.
- `kit_climber` accepts a geometry input named `target`, optional `starts` points and a float `mask`. Set `count`, `length`, `branching`, `upward`, `gravity`, `cover` and `clearance`. Use `kitClumpAxis` with `auto`, `up` (+Y) or `front` (+Z). The `geometry` output contains only plants.
- On `kit_climber`, set `kitStemSize` (thickness), `kitLeafSize` (clumps), `kitStrandSize` (hanging vines) and `kitDetailSize` (mushrooms, flowers and moss) independently. Each multiplier defaults to 1. Set `kitAutoLeafSize` to `false` to stop adapting clumps to the support and full-detail triangle target. Older graphs with an explicit `kitClumpSize` use that value for any unset multipliers and default to manual sizing.
- `tSeason` (`spring`, `blossom`, `autumn`, `winter`) recolours the leaves of any kit plant; `kitHue` (degrees), `kitSat`, `kitLight` and `kitVary` change the leaf colour by hand.
- When the kit lacks the piece the asset needs, the answer of `jforge_create_asset`, `jforge_set_params` and `jforge_get_state` has a `kitNotice` saying so.
- [River rocks](../README.md#river-rocks) without a kit: `create --mode rock --preset "River ledge" --seed 3`.
- Keep `--data-dir` between headless commands: without it the library, and the kit in it, is gone when the command ends.
- The desktop app's local API accepts requests up to 32 MB, so a kit file for `jforge_load_kit` there has to stay under about 23 MB.

## Wood planks

The `Wood Floor` and `Wood Wall` texture templates and the `planks` node ([what it does](../README.md#wood-planks)):

```bash
node agent/bin/jforge-cli.mjs --mode headless --data-dir ./.jforge-agent texture --template "Wood Floor"
node agent/bin/jforge-cli.mjs --mode headless --data-dir ./.jforge-agent export --format texture_pack --texture-id <id> --texture-size 2048 --out floor.zip
```

- For your own graph, use a `planks` node; its outputs are the `sourceHandle`s `out`, `height`, `normal`, `id`, `edge` and `mask` (params and defaults: `catalog --section textures`).
- The templates' normal maps are OpenGL. For Unreal set the node's `normalFormat` to `directx`.
- In the Studio graph the templates are `Wood Floor Material` and `Wood Wall Material` (`jforge_set_geo_graph`).

## Security Notes

- The desktop control server binds strictly to `127.0.0.1`, requires a per-launch 32-byte random `X-JForge-Token`, writes `<app_config_dir>/agent-api.json` with `0600` permissions on Unix, removes it on exit, and intentionally omits CORS headers so browser tabs cannot call it.
- Headless mode serves only files inside `dist/` on `127.0.0.1` with strict path traversal protection.

### Texture precision and kit budgets

For `jforge_export` with `format: "texture_pack"`, set `height16: true` to write a 16-bit grayscale height PNG. The CLI switch is `--height16`. Use `--normal-format graph`, `opengl` or `directx` to keep or convert the final normal map. **Grass to Dirt** is a ready-to-export transition strip.

Kit plants accept `kitTriangleTarget` (12,000 for trees and 4,000 for bushes, hedges and patches) and `kitSingleLayer` (default false). The target is approximate when the trunk or the minimum set of pieces is too large. Single-layer mode uses a two-sided material and skips generated back faces.

The `ground` node has a `largeVariation` slider (0–1, default 0.2) and a separate `variation` output. Set the slider to 0 and sample the output at a larger world scale in the engine. Set `finish` to `paint2`, `paint3` or `paint4` for soft painted patches with flat height, or `relief` for the standard surface.

Use a separate `--data-dir` for each simultaneous headless session. Reuse that directory on later commands to open the same library.

### Tiling surfaces

The **Roof shingles** and **Rock facets** templates include albedo, normal, roughness, AO and height. In a graph, use the socket ID as the edge's `sourceHandle`.

- `masonry`, `tile_grid`, `tile_sampler` and `bark` expose `id`, `edge`, `x` and `y`. Local X and Y range from 0 to 1. In overlapping patterns they refer to the visible tile. For continuous birch and fibrous bark they follow the warped texture grid.
- On a two-metre tile, `{"minWidth":0.2,"maxWidth":0.425,"heightVar":0}` gives level courses and 40–85 cm joint spacing. Width bounds are fractions of one repeat. Use a range that can fill one repeat with 1–128 stones. Impossible ranges fall back to equal widths at the selected column count.
- For exact joints use `"rowWidths":"1,2,1; 2,1,1"`. Each row is normalized to one repeat. Rows start at the bottom and repeat upward. Explicit lists take priority over the bounds. Either layout disables horizontal offsets, jitter and double courses. Set `radius` and `radiusVar` for rounded corners, and `overlap` for courses that cover the row below.
- Voronoi accepts integer `cellsX` and `cellsY`. Zero follows the existing `scale`. Its `id`, `edge`, `x`, `y` and `facet` outputs share the same sites. For signed offsets in cell units use `3 * (value - 0.5)`. The `tilt` slider controls the facet slope.
- Set `shape` to `rectangle` with `size`, `height`, `radius` and `radiusVar`. All shapes support `positionX` and `positionY` (0.5 is the default centre). Set `wrap` to `off` on `distance_field` or `bevel` for isolated masks.
- The `math` node accepts `a` and `b` and operations `add`, `subtract` and `abs` (A only). Intermediate RGB values can exceed 0–1. Display and integer export still clamp to that range.

### Focused regression tests

After `npm run build`, run these from the repository root with the same Chromium configuration as `npm run test:agent`.

```sh
node agent/test/surfaces.mjs
node agent/test/plantGrowth.mjs
node agent/test/kitCrowns.mjs
node agent/test/studioTexture.mjs
node agent/test/solidPlants.mjs
node agent/test/kitUpdates.mjs
node agent/test/parallelLibraries.mjs
```

Set `JFORGE_STRESS=1` when running the surface suite to include the 440-node graph at 2048 × 2048.
