# jForge for AI Agents (MCP & CLI)

jForge exposes its asset generator, Geometry Nodes, Texture Maker, biomes, offscreen preview renderer, exporters, and live editor links through a shared API that works in two modes:

- **Desktop mode:** connects over `127.0.0.1` (default port `47657`, token-authenticated via `agent-api.json`) to the running Tauri desktop app so you can watch the agent build assets live in the viewport and share your desktop library.
- **Headless mode:** serves the built `dist/` bundle and drives a headless Chromium instance via WebGL (SwiftShader) over CDP using Node 22's built-in `WebSocket` — no GUI or extra npm packages required.
- **Auto mode (default):** attaches to the running desktop app if open, and falls back to headless Chromium otherwise.

Make sure `npm run build` has produced `dist/` if using headless mode.

## CLI recipes

Use Node 22 or later. Run `npm ci` and `npm run build` from the repository root. Set `JFORGE_CHROME` to a Chromium executable or `JFORGE_DIST` to another matching app build if needed. The recipe commands use a new temporary headless library per invocation and one browser for the entire job. They ignore `JFORGE_DATA_DIR` and desktop discovery. Omit `--data-dir` and desktop or auto backend flags.

### Try a complete build

The [mixed example](test/recipes/mixed.json) makes a twisted tower, an oak bark material, a winter spruce with bark applied and a [custom box graph](test/recipes/box.json). Run these commands from the repository root.

```sh
node agent/bin/jforge-cli.mjs doctor --json
node agent/bin/jforge-cli.mjs describe geo --node mesh_cube --json
node agent/bin/jforge-cli.mjs describe material --template "Oak Bark Material" --json
node agent/bin/jforge-cli.mjs validate agent/test/recipes/mixed.json --offline --json
node agent/bin/jforge-cli.mjs batch agent/test/recipes/mixed.json --out ./build/forest --resume --json
node agent/bin/jforge-cli.mjs inspect ./build/forest/manifest.json --fields id,status,metrics --json
node agent/bin/jforge-cli.mjs generate agent/test/recipes/mixed.json --only spruce.42 --out ./build/forest --json
```

Use `--json` for one stdout document, including on failure. Progress goes to stderr. The existing commands retain their default output. For example, `--backend headless create --mode tree --file tree.json --seed 0` takes its preset and other settings from the file. Explicit flags win. Keys in `--params` replace the matching file keys, including whole arrays. Use `--no-save` to suppress the explicit save. The older leading `--mode headless` form remains supported.

### Write a recipe

Start with the [v1 JSON Schema](src/cli/recipe-v1.schema.json). A document has `schemaVersion: 1` and an `items` array. Every item requires a unique `id`, `kind`, `source` and list of `outputs`. IDs use ASCII letters, numbers, underscores and hyphens, beginning with a letter or number. Relative files resolve from the recipe directory, or from the working directory when reading stdin with `-`.

| Kind | Source | Outputs |
| --- | --- | --- |
| `asset` | `mode` of `tree`, `rock`, `grass` or `bush` with optional `preset`, `style`, `ps1`, `params` and local GLB `kitFile` | `glb`, `lod_bundle`, `preview` |
| `geometry` | Studio `template` or `graphFile` with an asset graph | `glb`, `lod_bundle`, `preview` |
| `texture` | Texture Maker `template` or `graphFile` with a connected PBR Output | `texture_pack`, `preview` |
| `material` | Studio `template` or `graphFile` with `kind: "texture"` | `texture_pack`, `preview` |

- For presets, `seeds: [0, 7, 42]` produces three variants. The default seed is 1. For a graph, use `inputs` and `nodeParams` keyed by exact IDs. Named `variants` override those settings individually. A graph without variants uses `default`.
- Use `describe tree` for controls, `describe geo --template "Twisted Tower"` for exposed inputs and node IDs, and `describe textures` for Texture Maker nodes and templates. Use `describe material` to list Studio material templates. A graph file contains native `nodes` and `edges` with optional `exposedInputs`. Embed groups and use self-contained graphs. Private library IDs from other sessions do not resolve.
- For a preset, `bindings` applies Texture Maker templates or custom texture graphs to supported slots. Trees accept `bark` and `leaf`, bushes `leaf`, grass `grass` and rocks `rock`. The exported model contains the applied material. Binding IDs are temporary. For a separate set of maps from a Texture Maker graph, create a `texture` item.
- The [Brick Wall recipe](test/recipes/texture.json) exports a Texture Maker template with a single albedo preview and a 2 × 2 repeat. Set `preview.views` to `["tiled"]` to inspect seams in the HTML contact sheet. Use `source.graphFile` for custom nodes and optional `nodeParams` or named variants. Texture Maker exports all five base maps with defaults for unconnected channels. The `texture.json` snapshot includes the template or overridden graph and the tile size in metres.
- Texture Maker accepts `tileSize` (0.01–1000 metres, default 2). Both material types support `namePattern` such as `T_{name}_{map}`. For an item named `Slate`, this pattern produces `T_Slate_BC.png`. A named variant such as `wet` produces `T_Slate_wet_BC.png`. Only the implicit `default` suffix is omitted from file names. Manifest IDs and `--only Slate.default` still work. The map tokens are BC, N, AO, R, H and ORM.
- Material `texture` options include `size` (16–4096, default 1024), `normalFormat` (`graph`, `opengl` or `directx`), `orm` and `height16`. For Studio graphs, `checks.requiredChannels` checks connected source maps before packing. A scalar roughness can supply ORM without being a connected roughness map.
- For both `texture` and `material`, `texture.graphNormal` describes the source. Use `auto` to trace the graph or choose `opengl` or `directx` explicitly. Omitting it honors a saved convention when present and otherwise traces the graph. The setting affects this export only. The destination is `texture.normalFormat`, which defaults to `graph` to preserve the original pixels.
- If a color ramp already encodes DirectX normals, use `"texture": {"graphNormal":"directx","normalFormat":"directx"}` to preserve them. Change only `normalFormat` to `opengl` to invert green. For exported normals, `metrics.normal` reports the inferred convention (`traced`), the source used (`from`) and whether it was assumed (`assumed`). When a target convention is requested and tracing fails without an override, the manifest warns that OpenGL was assumed. Flat and unconnected normals stay unchanged.
- Kit trees recognize matching `Clump_LOD1` and `Clump_LOD2` siblings of `Clump` or `Clump_LOD0`, and the same naming for modelled trunks. Author these pieces around the same local pivot. Without authored clumps, distant levels thin complete alpha-cut cards across the crown, preserving their normals and solid stems. The original modelled trunk remains in use where no lighter sibling is available.
- Mesh checks accept `minTriangles` and `maxTrianglesLOD0`. For `lod_bundle`, use `checks.lodCount`, `maxTrianglesLOD1` and `maxTrianglesLOD2`. A limit also requires that level to exist. The manifest warns when a level has as many triangles as the preceding level or more. The CLI compares actual exported scene counts with the LOD table. A single `glb` holds LOD0. A failed budget preserves the measurements and any completed preview.

For example, build two towers from the same graph with these inputs.

```json
{
  "schemaVersion": 1,
  "items": [{
    "id": "tower",
    "kind": "geometry",
    "source": { "template": "Twisted Tower" },
    "variants": [
      { "id": "straight", "inputs": { "twist_angle": 0 } },
      { "id": "twisted", "inputs": { "twist_angle": 2.5 }, "nodeParams": { "cube": { "segs": 5 } } }
    ],
    "outputs": ["glb", "preview"]
  }]
}
```

### Validate, resume and inspect

`validate --offline` checks the recipe, referenced files and graph endpoints without starting Chromium. Full `validate` also queries the running catalog and probes templates in scratch assets. Check `deferred` for work that still requires evaluation or export. Generation runs preflight automatically before writing a manifest.

`generate` accepts one item, including all its variants. `batch` processes items sequentially and continues after an individual build failure unless given `--fail-fast`. Select one item or variant with `--only tower` or `--only tower.twisted`. Use one output directory per project. A lock excludes concurrent writers. Each variant is staged separately and the manifest is replaced atomically after each result. A normal interrupt leaves pending entries for the next run.

Repeat a command with `--resume` to reuse passed variants whose recipe, dependencies, app build and file checksums match. A fully reusable run needs no browser. A changed graph, corrupt output or failed check causes a rebuild. The current `manifest.json` is authoritative. Paths are relative to its directory. Earlier artifact directories remain available after replacement, so read the manifest instead of scanning the directory.

`inspect manifest.json --failed --json` reads saved diagnostics offline. `--fields` accepts comma-separated `id,item,status,metrics,paths,warnings,error`. The full manifest includes the resolved recipe per variant, fingerprint, engine digest, checksums and paths to the saved graphs or parameters. Use the original recipe and dependencies to rebuild.

| Exit | Meaning for recipe commands and `--json` |
| --- | --- |
| 0 | Success |
| 2 | Invalid input |
| 3 | Runtime unavailable |
| 4 | Graph, binding or artifact check failed |
| 5 | Execution, interruption or I/O failure |

A JSON response contains `version: 1`, `ok` and either `result` or `error`. A partial batch returns `ok: false` with per-item errors in `result.entries` and the highest applicable exit code. The CLI omits credentials, binary data and full graphs from the JSON response by default. To explicitly fetch the active graph, use `state --geo-graph`.

### Review and revise a build

Add `"preview": { "size": 768, "views": ["front", "side", "wireframe"] }` to an item with `preview` in its outputs. The standard three-quarter image remains `preview.png`. Extra files use names such as `preview-front.png`. Size is 128–1024 pixels, with 512 as the default. Also available are `top`, `back`, `uv`, `overdraw`, `lod1` and `lod2`. LOD views require a bundle. The CLI checks the requested level and triangle count against the exported scenes.

The following example assumes the mixed build above exists. Save the original manifest beside the current one so its relative paths keep working. Artifact folders survive selective rebuilds.

```sh
cp build/forest/manifest.json build/forest/before.json
node agent/bin/jforge-cli.mjs patch agent/test/recipes/mixed.json --only tower --inputs '{"twist_angle":0}' --preview '{"views":["front","side","wireframe"]}' --out agent/test/recipes/revision.json
node agent/bin/jforge-cli.mjs batch agent/test/recipes/revision.json --out build/forest --resume
node agent/bin/jforge-cli.mjs compare build/forest/before.json build/forest/manifest.json --json
node agent/bin/jforge-cli.mjs render build/forest/manifest.json --before build/forest/before.json --out build/review.html
```

- `patch` writes a new JSON recipe after local and headless catalog checks. Choose an exact item ID, or a named graph variant for `--inputs` and `--node-params`. Node overrides are keyed by ID, for example `--node-params '{"box":{"size":[3,4,1]}}'`. Use `--params` for preset controls and `--texture` for map export settings. Arrays replace whole values. Graph and kit files stay untouched. Keep the revision beside the original for maximum reuse. Moving it can change relative paths and build fingerprints.
- `compare` matches variant IDs and reports before/after paths, input changes, dependency hashes, triangle and material deltas, bounds, LODs and channels. A missing side is `null`. It reads stored measurements without assessing visual similarity.
- `render` creates a standalone HTML contact sheet from saved PNGs and material maps. Add `--references ./targets` for a square PNG named after each selected item, e.g. `targets/tower.png`. The limit is 4096 pixels per side. Use `--before` for an earlier preview. Rerun the recipe with `batch --resume` to replace missing views. The sheet embeds the selected images, so use `--only` for large map sets.
- Both review commands work offline and accept `--only`. Use a new output file for each revision and sheet. Existing files are never overwritten.

### Shape and shade geometry from the CLI

Use the [flask recipe](test/recipes/modeling.json) and its [profile graph](test/recipes/profile.json) as a starting point. Run these commands from the repository root.

```sh
node agent/bin/jforge-cli.mjs describe geo --node cli_profile --json
node agent/bin/jforge-cli.mjs generate agent/test/recipes/modeling.json --out build/flask --json
```

These three recipe nodes work at the top level of a geometry `graphFile`. Set `data.nodeType` and `data.params` as shown below. All three expose a `geometry` output. The CLI expands each variant into native nodes before evaluation. The exported `graph.json` contains that expanded graph. Keep the original file to edit parameters or apply `source.nodeParams` and variant overrides.

| Node | Example parameters | Behavior |
| --- | --- | --- |
| `cli_bevel_box` | `{"size":[2,1,1],"bevel":0.06}` | Centered solid with one chamfer per edge and 64 triangles. Use a positive inset smaller than half the shortest side. |
| `cli_profile` | `{"rings":[[0,0.8],[0.7,1],[1,0.4]],"sides":12}` | Capped solid through 2–25 increasing Y levels. Each row is `[y,radiusX]` or `[y,radiusX,radiusZ]`. Both radii must be positive. The default section is a 12-sided circle. |
| `cli_shade` | `{"smooth":false,"range":[0,1],"ramp":[[0,"#8899aa"],[1,"#ffffff"]]}` | Connect one `geometry` input after assigning the material. Select smooth or flat normals. Optionally multiply vertex colors by a tint gradient along Y in the incoming geometry's coordinates. |

For a custom profile, replace `sides` with `"section":[[0,1],[1,0],[0,-1],[-1,0]]`. Use 3–48 XZ points in a single turn about the origin from +Z toward +X. Each ray from the origin must meet the perimeter once. The CLI scales this section at each level, with caps only at the two ends. This supports star shapes and tapered or elliptical solids. Vertex-index curves follow the installed Three.js cylinder layout, so build the CLI and engine from the same checkout.

### Refine a silhouette against a reference

Put a reference PNG named after each selected item in a directory such as `targets/flask.png`. Use a clear background with an empty upper-left corner, or a transparent background. References can be up to 4096 pixels per side, non-interlaced, 8-bit RGB or RGBA.

```sh
node agent/bin/jforge-cli.mjs refine agent/test/recipes/modeling.json --references targets --out build/fitted.json --json
node agent/bin/jforge-cli.mjs batch build/fitted.json --out build/fitted --json
```

Use a geometry graph file with a `transform_geometry` node named `pose` near the output, or pass its ID with `--node`. Leave rotation and scale unconnected. Select a single item in a mixed recipe with `--only`. Each selected item needs a single source graph without named variants.

The command renders the starting pose, tries yaw offsets of ±6° and ±12°, then tests three horizontal scale adjustments around the strongest yaw. It uses the recipe preview size or 512 pixels, LOD0 and the three-quarter camera. To try up to 32 explicit alternatives per item, use `--candidates choices.json` with a document such as `{"flask":[{"rotation":[0,10,0]},{"scale":[1.05,1,1.05]}]}`. Each candidate starts from the original transform. Items without a candidate list use the automatic search.

The report includes each trial's transform, score, aspect ratio and triangle count. The first highest score wins. The CLI writes a new recipe with the selected transforms and rebased paths. It preserves the input files and refuses to overwrite an existing recipe.

The score is the percentage intersection over union of the two centered silhouettes. The CLI keeps the largest four-connected area differing from the corner by more than 13 in any RGB channel, or with alpha above 13 for a transparent corner. It uniformly scales the longer side to 512 pixels. Shadows, disconnected parts, low contrast and camera differences can affect the result. Inspect the other views to check proportions, topology and details hidden from this camera.

### Automatic shape optimization

```sh
node agent/bin/jforge-cli.mjs refine agent/test/recipes/modeling.json --auto --budget 36 --references targets --edge-weight 0.25 --out build/optimized.json --json
node agent/bin/jforge-cli.mjs batch build/optimized.json --out build/optimized --json
```

This mode needs a starting geometry graph and reference images. It discovers controls upstream of the geometry output and generates the trials itself. Omit `--node`, `--components` and `--candidates`. It can fit a final transform regardless of its name, bend the radius profile of a `cli_profile`, and vary the thickness of up to four groups of matching `cli_bevel_box` sizes. It leaves connected transform controls and unrelated nodes alone.

The optimizer looks for parts in the same coordinate system. It can turn opposing spokes about a shared pivot, move coaxial assemblies with their hubs, adjust matching profile tiers together, or reposition attachments on a round profile. It also checks for centered caps. These groups are inferred from geometry and wiring. They require no naming convention. Radial pair discovery is skipped above 512 eligible transforms to bound its cost.

For aspect errors above 2%, the CLI first tries horizontal corrections based on the average ratio across non-top views. It then tests positive and negative changes from a common starting point. For primary controls it can use those scores and the starting score to predict an intermediate step or extend the search by up to half a step. Each prediction costs a normal trial. Later sweeps prioritize controls that improved the score and use smaller steps.

Only a strictly better measured score advances the search. Trial limits include the original shape and apply per item (1–256, default 32). Each trial renders every requested view. A perfect score or six completed sweeps can end the search early. The JSON report includes the trials, selected index, stages and winning overrides. Linked stages include node IDs. A trial with `params.predicted` used score interpolation or extrapolation. Steps are requested changes, subject to bounds on dimensions. Use the resulting recipe to replay the exact winning settings.

This is a local fit with fixed topology. It cannot infer missing pieces or test physical contact. Use multiple views to constrain depth and inspect the resulting model before export.

### Fit individual parts

Use `refine --components parts.json` to fit selected parts while keeping the rest of the graph fixed. The [example component file](test/recipes/components.json) adjusts one ring on the [flask](test/recipes/profile.json). A file is keyed by item ID. Each item lists stages in the order to try. For example, the following search moves the axle and both wheels together, then adjusts a single plank.

```json
{
  "cart": [
    {
      "name": "Wheel assembly",
      "nodes": ["axle", "wheel_left", "wheel_right"],
      "pivot": [0, 0.7, 0],
      "candidates": [
        { "translation": [0, 0, -0.08] },
        { "translation": [0, 0, 0.08] },
        { "rotation": [0, 4, 0] }
      ]
    },
    { "name": "Front plank", "nodes": ["plank"], "step": 0.025 }
  ]
}
```

- List peer `transform_geometry` IDs in a common parent space. Keep the three transform inputs unconnected. Candidates are relative to the pose at the start of the stage. Use positive scale multipliers, XYZ rotation in degrees and translation in graph units. The pivot defaults to the mean of the node origins. Linked parts require uniform scale. Use a single node for nonuniform scaling.
- Omit `candidates` to try eight alternatives. The CLI moves in both directions along each axis by `step` (default 0.05 units) and tries ±5% uniform scale. Explicit candidates replace that search.
- For `cli_profile` nodes, use a separate stage with candidates such as `{"ringScale":[1,1.1,0.95,1]}`. Supply a positive multiplier per ring, bottom to top. This changes both radii and preserves height, cross section and triangle count. Group profiles only if they have the same number of rings. The CLI rebuilds the native curves for each trial.
- Each stage starts with the best settings so far. A trial must improve the score to replace the winner. The search is greedy and order can affect the result. Review gaps, intersections and ground contact after fitting. A higher image score does not guarantee a mechanically valid assembly.
- A search supports up to 32 stages per item, 32 candidates per stage and 256 total candidates per item. One render per requested view is needed for each distinct trial. Use `--only` to limit the cost. Run the single-pose search separately from `--components`.

### Compare edges and multiple camera views

`score` reads verified previews from saved manifests offline. It reports silhouette IoU, edge F1 and a weighted score per view, plus equal-weight means across the requested views and variants. Add `--before` to report changes per variant and `--maps` to write PNG overlays into a new directory. Pink marks unmatched reference edges, cyan marks unmatched model edges and white marks matched edges.

```sh
node agent/bin/jforge-cli.mjs refine agent/test/recipes/modeling.json --components agent/test/recipes/components.json --references targets --edge-weight 0.25 --out build/parts.json --json
node agent/bin/jforge-cli.mjs batch build/parts.json --out build/parts --json
node agent/bin/jforge-cli.mjs score build/parts/manifest.json --before build/flask/manifest.json --references targets --edge-weight 0.25 --maps build/edges --json
```

Both commands accept `--views 3/4,front,side` and `--edge-weight` between 0 and 1. The default uses the original three-quarter silhouette alone for selection. A weight of 0.25 gives IoU 75% and edge F1 25%. Supply a PNG for every requested angle and item. For offline scoring both builds need the corresponding shaded previews. Set `preview.views` to include additional views and request `preview` in the recipe outputs.

| CLI angle | Reference for flask | Manifest artifact |
| --- | --- | --- |
| `3/4` | `flask.png` | `preview.png` |
| `front` | `flask-front.png` | `preview-front.png` |
| `side` | `flask-side.png` | `preview-side.png` |
| `back` | `flask-back.png` | `preview-back.png` |
| `top` | `flask-top.png` | `preview-top.png` |

Edge detection uses luminance within the same normalized foreground as the silhouette. It downsamples to 256 pixels, applies a Sobel filter and thins the response. A model edge counts toward precision when a reference edge is within four pixels. The reverse gives recall. Edge F1 is their harmonic mean. Texture and lighting can create edges, so compare under similar lighting and inspect the overlays. Each view is centered and scaled independently.

### CLI tests

Run `node --test agent/test/cliRecipes.test.mjs agent/test/cliModeling.test.mjs agent/test/cliAutoFit.test.mjs` for fast offline checks. After building, run `node agent/test/cliHeadless.mjs` for mixed recipes and `node agent/test/cliResume.mjs` for the longer 20-seed interruption and recovery test. Windows runs the corruption and recovery portion without sending a Unix interrupt.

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
(`graph`, `opengl`, `directx`). The CLI also accepts `--graph-normal auto|opengl|directx` on `export` to specify the source for this ZIP.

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
- For exact joints use `"rowWidths":"1,2,1; 2,1,1"`. Each row is normalized to one repeat. Rows start at the bottom and repeat upward. Explicit lists take priority over the bounds. Random Offset shifts each course horizontally, wrapping the stones across the tile. Use `"offset":0` for aligned rows. Prefix a row with a fixed UV origin such as `"0.12: 63,62,75; 1,2,1"` to override that row’s offset. Exact layouts disable jitter and double courses. Set `radius` and `radiusVar` for rounded corners, and `overlap` for courses that cover the row below.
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
