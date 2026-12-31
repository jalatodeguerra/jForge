# jForge

Build game-ready plants, rocks, tileable PBR materials and terrain scenes in a visual node editor. Start with a preset or your own GLB pieces, generate variations from a seed, and export the result to your engine.

**[Open jForge in your browser](https://jalatodeguerra.github.io/jForge/)** · [Latest release](https://github.com/jalatodeguerra/jForge/releases/latest) · [Quick start](#quick-start) · [Engine plugins](#engine-plugins) · [MCP and CLI](agent/README.md)

## Download jForge v0.2.0

| Platform | Download |
| --- | --- |
| Windows x64 | [Setup (.exe)](https://github.com/jalatodeguerra/jForge/releases/download/v0.2.0/jForge_0.2.0_x64-setup.exe) · [MSI](https://github.com/jalatodeguerra/jForge/releases/download/v0.2.0/jForge_0.2.0_x64_en-US.msi) |
| macOS, Apple silicon and Intel | [Universal DMG](https://github.com/jalatodeguerra/jForge/releases/download/v0.2.0/jForge_0.2.0_universal.dmg) |
| Linux x86-64 | [AppImage](https://github.com/jalatodeguerra/jForge/releases/download/v0.2.0/jForge_0.2.0_amd64.AppImage) · [Debian / Ubuntu (.deb)](https://github.com/jalatodeguerra/jForge/releases/download/v0.2.0/jForge_0.2.0_amd64.deb) · [Fedora / RPM](https://github.com/jalatodeguerra/jForge/releases/download/v0.2.0/jForge-0.2.0-1.x86_64.rpm) |

[SHA-256 checksums](https://github.com/jalatodeguerra/jForge/releases/download/v0.2.0/SHA256SUMS.txt) · [Release notes](https://github.com/jalatodeguerra/jForge/releases/tag/v0.2.0) · [All releases](https://github.com/jalatodeguerra/jForge/releases)

The desktop builds are unsigned. Windows SmartScreen and macOS Gatekeeper may show a warning on first launch. The desktop app and each browser keep separate local libraries.

### Changes since v0.2.0

The following changes are available in the [web app](https://jalatodeguerra.github.io/jForge/) and when [building from source](#run). The desktop downloads above contain v0.2.0.

- **Unreal link v3** shares wind materials across LODs and supports brush-ready Foliage Types, Nanite and shadow settings. Choose **Trunk only (single capsule)** to walk under branches or **No simple or complex collision** to keep grass cards out of both trace modes. Send up to six seeds or place a scatter scene in the open level. [Update the receiver](plugins/README.md) before sending meshes.
- **Climbing plants** follow a wall, an imported support GLB or a curve. Kit trees can use modelled trunks, repeated segments and conifer leaders.
- **Painted foliage** starts with a cell from a sprite sheet. Simplify colours, smooth cutout edges and grow a dome of outward-facing image cards.
- **Kits** can mix an opaque atlas with masked, emissive or two-sided pieces. They keep their asset links and matching piece roles when you reload an edited GLB under the same name. Palm trunks face outwards, fronds keep their relative lengths and whole ferns stay upright.
- **Bushes, hedges and patches** now have a 4,000-triangle target and the same single-layer option as trees. Smooth pieces share vertices across triangles.
- **Ground materials** have a **Large Variation** slider and a separate **Variation** output for tiling the broad colour changes at a different scale. Choose a painted finish for two to four tones with soft edges and flat height.
- **MCP and CLI** export one LOD0 model with `glb`. Choose `lod_bundle` for the ZIP of all levels.

## Quick start

1. Choose **Quick Scratchpad** to open a low-poly oak. To organise several assets, create or open a project and choose **+ New Asset**.
2. In **Graph**, select **Tree Skeleton** to change the branching pattern. Select **Tree Canopy** to change leaf colour, density or snow. Use **Randomize** to try another seed.
3. Switch to **Preview** to inspect the silhouette. Check the triangle count and levels of detail, then choose **Save to library** and **Export GLB**.

![Studio showing the Modular Tree graph, a low-poly oak and the Inspector with trunk, leaf and age controls](docs/previews/studio-v0.2.0.webp)

| To make… | Start here | Try next |
| --- | --- | --- |
| A plant or rock | **+ New Asset** | Choose **Wind-Swept Ancient Tree**, **Wildflower Meadow Patch** or **Stratified Canyon Rock** under **Templates…**. |
| A plant from modelled pieces | **+ Load kit** | Check the [piece names](#kits), then use **Make** on the kit card. |
| A tileable surface | **+ New Texture** | Start with **Oak Bark Material** or switch to **Wood Floor Material**. Choose **Export PBR (.zip)** for the maps. |
| A landscape | **+ New Scene** or **+ Biome** | Edit the forest layers, paint a path or switch to a meadow, desert, alpine or autumn scene. |

## Studio

Use the tabs at the top of Studio to switch between three workspaces in one project. Each has its own templates, node list and Inspector.

| Workspace | First draft in an empty project | Tools |
| --- | --- | --- |
| **Geometry** | Modular Tree | Build meshes, inspect vertex and triangle counts and toggle wireframe. |
| **Materials** | Oak Bark Material | Preview a surface on a sphere, plane, cube or cylinder, inspect channels and export PBR maps. |
| **Scenes** | Grove Scene | Assemble terrain, assets and scatter layers. Click a layer to find its node or use **Top view** to check placement. |

Switching tabs saves pending edits and returns to the last document in that workspace. During the session, Studio remembers its camera, canvas, **Graph** or **Preview** layout and undo history. On first use, a tab opens the most recently edited matching document in the project. If there isn't one, it starts the draft shown above. **+ New Scene** still opens the full Forest Scene.

The **Project** sidebar gives you access to all assets, textures, kits and scenes. Existing mixed graphs keep their nodes. Choose **All nodes** in the **Nodes** sidebar or **+ Add Node** menu to add nodes from any workspace.

- **Build a graph.** Press `Shift+A` or click **+ Add Node**. Insert nodes into existing wires, add reroutes, move selections together and organise related nodes in frames. Use **History**, `Ctrl+Z` and `Ctrl+Shift+Z` to revisit edits.
- **Reuse a setup.** Group nodes into a subgraph, expose inputs and outputs, then save it to the project. Nest groups or pin frequently used settings in the Inspector.
- **Check the result.** Preview an intermediate result with **Viewer**, compare changes side by side and adjust transforms or curves in the viewport. Unchanged sections can reuse cached results.
- **Inspect the mesh.** Switch between shaded, wireframe, overdraw and UV checker views. In the asset viewport, `F` frames the asset, `W` cycles views and `1`, `2` and `3` preview LOD0–2.

## Plants and rocks

Choose **Realistic** for image cards, **Low poly** for faceted shapes or **Stylized** for simplified foliage. Import a sprite sheet for variations, draw a leaf, sketch a branch or use your own [kit](#kits).

- **Trees** start with a skeleton. Prune branches, bend them with wind and gravity, add surface roots and place fruit at branch tips. Bark and canopy have independent controls. Try **Apricot** for a forked dome, **Willow** for drooping branches or **Palm** for a crown of fronds.
- **Shrubs and ground cover** combine stems, blades, fronds, flowers and seed heads into tufts or patches. Add wind and trampling. For a continuous hedge, align **Boxwood hedge** and **Boxwood end** along X and turn **Boxwood corner** towards positive Z.
- **Rocks** combine a base shape with facet cuts, strata, terraces, fractures, water wear, moss or snow. Stack boulders or scatter smaller pieces at the base.
- **Custom geometry** can combine primitives, extrusions, curves, booleans, voxel remeshing, fields, named attributes and instances. Use **Join Geometry** to bring the parts together.

### River rocks

**River boulder**, **River stones**, **River rock cluster** and **River ledge** generate rounded, faceted stones from a seed. In **Rock Shape**, use **Pile Count** for the number of stones, **Scale X** for ledge width and **Cut Planes** for facets. **Moss (river forms)** adds patches of geometry that follow the rock faces.

Low poly and Stylized shade facets by height and orientation. A rock kit supplies its own colours. Realistic uses a rock texture when there is no kit.

## Kits

1. In a project or the Studio sidebar, choose **+ Load kit** or drop a `.glb` onto **Kits**.
2. Open **Pieces** to review the inferred roles. The kit card offers **Make** buttons for the assets those pieces can produce, including climbing plants, hedges, conifers, fern patches, reed beds, lily pads, mushrooms, hanging vines and river rocks.
3. Open **Asset → Kit settings** to adjust size, spacing, fruit, blossoms and leaf colour. Try a season or change hue, saturation, brightness and colour variation. The export includes the recoloured atlas.

Choose **Trunk → From kit** for a single model or **Kit segments** for a repeated section. Model the piece along +Y. jForge measures the typical radius at several heights, removes the original lean and bends the wood along the generated stem. Adjust **Trunk thickness** to keep a broader or narrower profile. Conifers select branches by reach, limit uneven scaling and bring the upper tiers closer together.

Choose **Trunk → As modelled** for a fork or several stems sharing one root. jForge scales the entire piece uniformly to the trunk height and places the crown at the tips. To set the exact locations, parent empty objects named `Crown_Left`, `Crown_Right` and so on to the trunk in your GLB. Without markers, jForge estimates tips from peaks in the mesh. Kit conifers aim for half the LOD0 triangle count at LOD1 and a fifth at LOD2.

**Hanging vines** can follow an arch and carry leaves along the top. With **Leaves along top** above zero and clumps in the kit, jForge reserves space for both leaves and strands. When many pieces are left out, the Inspector shows the target that fits them all. Set **Wind direction** on reed and grass patches to align the tufts. For lily pads, model a water flower with its origin on the waterline and its stem below it. Floating leaves and petals omit generated backs.

### Grow plants on a support

Choose **Climbing plants** on a kit card or add **Kit Climber** to a graph. Load a support GLB in Kit settings, or connect geometry to **Mesh or curve**. A connected input takes priority. With neither, a 3 × 2.4 m wall serves as a guide. To draw an arch, connect the curves from **Branch Sketch**.

On a mesh, use **Roots** or wire a point cloud into **Start points**. Adjust length, branching, upward pull, gravity and cover. **Mask** accepts a field, including the selection of a painted mask. **Keep clear** leaves space near open edges and sharp returns. Drawn paths follow the supplied strokes directly. Export only the plant and place it at the support's origin. The support geometry stays in the project.

Adjust **Stem thickness**, **Leaf size** and **Strand size** independently. **Auto leaf size** starts new climbers with larger clumps on bigger supports or at lower triangle targets. On the preview wall at 4,000 triangles, this doubles the default leaf width. **Leaf size** multiplies that result. Turn off automatic sizing for a fixed scale. A saved **Piece size** carries over to each control with automatic sizing off.

Shelf mushrooms stay level and face out from the side of the support. They skip surfaces that face mostly up or down. Mushrooms, moss and flowers have a separate size control, labelled **Other piece size** when several of these roles are present.

**Clump axis** automatically points +Y outward for domed tree clumps and +Z for flat ivy. Choose an axis explicitly for a thick ivy card or a shallow dome. A tight budget reduces the number of rings and sides on the stems. If many pieces are left out, the Inspector shows the target that fits the full plant.

For kit trees, **Triangle target** starts at 12,000. jForge removes hidden clumps, spreads larger clumps over the crown and limits fruit and blossoms. The trunk or minimum crown can exceed the target, so check the LOD0 count. **Single layer, two-sided material** omits generated leaf backs and can add a separate crown material.

<details>
<summary>Prepare a GLB kit and name the pieces</summary>

Use metres and +Y up. Give each piece a top-level object with its meshes underneath. Pieces can share a texture atlas or use individual materials. For transparent planes, set the glTF alpha mode to `MASK` and choose the cutoff and sidedness in your modelling tool. Apply rotation and scale. Place the origin at the attachment point. Objects can sit side by side in the file.

- Use the stem for clumps, fronds and branches, and the base for ground plants and flowers.
- Use the top of the stalk, bunch or strand for fruit and vines hanging down −Y.
- Centre the origin on a floating leaf. Point blossoms towards +Y.

| Role | Words in the name | Example |
| --- | --- | --- |
| Leaf clump | clump, foliage, canopy, crown, leaves | `SM_PlumTree_Clump_A` |
| Fruit | fruit, berry, apple, apricot, cherry, peach, plum, orange, … | `SM_Plum` |
| Blossom | blossom, bloom | `SM_PlumBlossom_A` |
| Grass tuft | grass, tuft, sedge | `SM_Grass_Tuft_A` |
| Flower | flower, daisy, tulip, poppy, clover, … | `SM_Daisy_Cluster` |
| Palm frond | frond, palm leaf | `SM_Palm_Frond_A` |
| Palm fruit bunch | bunch with palm, coconut, date, banana or fruit, or dates | `SM_Date_Bunch` |
| Conifer branch or tier | conifer or bough, or a branch, tier, skirt or whorl with spruce, pine, fir or cedar | `SM_Pine_Branch_A` |
| Conifer top | tip, top, leader | `SM_Spruce_Leader` |
| Fern frond or plant | fern, bracken | `SM_Fern_A` |
| Hanging strand | vine, ivy, wisteria, liana, creeper, strand | `SM_Ivy_Strand_A` |
| Floating leaf | lilypad, pad, lily or lotus leaf | `SM_LilyPad_A` |
| Floating petal | petal | `SM_Lotus_Petal` |
| Water flower | waterlily, lotus, water flower | `SM_Lotus_Flower` |
| Reed or seed head | reed, cattail, bulrush, wheat, seed head | `SM_Cattail_A` |
| Mushroom | mushroom, toadstool, fungus | `SM_Mushroom_A` |
| Trunk segment | trunk with segment or section | `SM_Palm_Trunk_Segment_A` |
| Trunk | trunk, bark, stump | `SM_PlumTree_Trunk_A` |
| Rock (colour) | rock, boulder, pebble, stone, cliff, ledge | `SM_Creek_Boulder_A` |
| Moss (colour) | moss, lichen (without a rock word) | `SM_Creek_Moss_A` |
| Not used | full, half, stalk, stem, sprig, bank, water, waterfall, foam, anything else | `SM_Plum_Half` |

The generated trunk samples the trunk piece's colours. Rocks sample faces at similar heights and angles. When rock pieces use several textures, jForge uses the one covering the most faces. A grass patch can use ferns and reeds if it has no tufts.

A project references the kit in the local library. If a required piece is missing, the Inspector shows a warning and agents receive `kitNotice`. Reload a removed kit to restore its pieces. Exported models include the pieces and their textures.

</details>

## Materials and textures

Make a material graph in Studio, preview it on a ball, plane, cube or cylinder, then drag the saved texture onto a bark, leaf, grass or rock slot. Edits stay linked to the saved texture. **Saved Texture** and **Material Mix** pass each PBR map through its own socket.

### Painted foliage from a sheet

1. Connect **Image** to **Sheet Cell** and enter rows, columns and cell number. Count from 1 at the top left, moving right. A direct image connection reads the original pixels.
2. Use **Simplify (Kuwahara)** to soften fine veins while preserving alpha. Start at 3 px. Add **Smooth Outline** to round stair-stepped edges, then use **Levels** and **Color Ramp** to recolour the result.
3. Apply the result to a leaf sheet or clump. On a solid bush, choose **Switch to image cards** when the warning appears. **Card shape** lets you switch between a low dome and a ball.

For uneven transparent sheets, choose **By detected piece** to number separate shapes from the top left. In grid mode, **Remove crumbs** drops pieces that mostly belong to a different cell and specks below **Min piece (%)** of the largest local piece. **Expand** recovers tips that cross a grid line. **Trim and centre** keeps the aspect ratio while filling the frame. The node inspector also lets you join nearby parts and add a transparent margin in source pixels. Touching shapes count as one piece.

### Image-card grass

For a flat rosette, set **Clump radius**, **Lean variation** and **Bend** to zero, set **Lean** to 90° and enable **Even around the centre**. A variation of 1 keeps the original random lean and upright centre. For loose leaves or petals, enable **Lying on the ground** and adjust **Ground tilt** and **Ground lift**.

With **Power-of-two sizes** enabled, jForge packs split grass images into a power-of-two sheet at their original pixel size when possible. The Inspector shows the texture sizes for separate GLB exports. A single GLB with multiple LOD scenes shares the first level's texture. **Max resolution** still limits both formats.

### Stone and ground materials

- **Brick** supports any row count with zero offset and paired rows for staggered tiling. Use **Cell ID** to tint bricks individually. **PBR Tile Grid** keeps joints consistent on rectangular cells and preserves flat tops when rounding corners.
- **Masonry** varies course heights, stone widths, offsets and corners. Add double courses, chips and facet cuts. Use the colour, height, normal, cell ID and edge distance outputs separately.
- **Packed Dirt Path**, **Short Grass**, **Tilled Soil**, **Sand**, **Pebbles**, **Flagstone Paving**, **Plaster** and **Thatch** share a 0.2–0.8 height range. Mix **Tile Variant** A–D to break up repeats.
- **Grass to Dirt Material** makes a path edge that repeats along Y. For a different pair, choose **Transition Strip Material** and select two saved materials in **Material Mix**. The first appears on the left and the second on the right.

### Wood planks

Choose **Wood Floor Material** or **Wood Wall Material** under **Templates…**. The **Wood Planks** node controls board widths, random end joints, grain, knots, chips, bevels, worn edges and direction. Joint widths stay consistent as the export resolution changes. Use **Board ID** to tint individual boards, **Edge Dist** for wear and **Mask** to isolate the joints.

### Texture tools and map export

Use **Clone Stamp**, **Quad Grab**, gradients and mesh baking to create inputs. **Distance Field** reads luminance by default or alpha for cutouts. Distances and bevels wrap at tile edges. The new surface generators require WebGL2 and use half-float buffers where supported, with an 8-bit fallback.

Choose OpenGL or DirectX normals and optional **16-bit grayscale height PNG** for PBR packs. The exporter checks the graph's normal convention before flipping the green channel. Set metres per tile, choose a filename pattern and optionally pack occlusion, roughness and metalness into RGB (ORM).

## Scenes and export

- **Scatter** library assets over terrain with GPU instancing. Paint a density mask or path, limit placement by slope and altitude, and override a shared asset for one scene. Use **Season / Climate** for seasonal changes or arrange a group in rows or a grid.
- **Optimise** textures down to 16 px and preview the export resolution. Choose nearest filtering for pixelated assets. Inspect LODs and bake an octahedral impostor for the farthest level in scatter and Godot.
- **Export** a GLB, a file per piece, a sprite sheet or a Godot scene. The **Export Variants / LODs** node creates a ZIP of seeded variations and LODs with a `manifest.json`. **Export project** batches the project's assets as GLBs or Godot packages.

## Engine plugins

Pair the local editor plugin with its token in jForge. **Live sync** resends changes while the editor is connected.

| Editor | What arrives |
| --- | --- |
| [Godot 4.2+](godot/README.md) | Scenes with distance-based LOD cross-fades, cutout leaves, wind, colliders and optional impostors. |
| [Blender 4.0+](plugins/README.md) | A collection per asset with LOD meshes. Resending preserves placement. |
| [Unity 2021.3+](plugins/README.md) | A prefab with an LODGroup, imported through glTFast. |
| [Unreal Engine 5.1+](plugins/README.md) | Static meshes with LODs, shared wind, Foliage Types and instanced scenes. **Send to Unreal** also creates or updates material instances from base colour, DirectX normals and ORM, with optional height. |

### Godot 4

Choose **Export for Godot (.zip)** and extract it at the project root to get `res://jforge/<Asset>/<Asset>.tscn`. For live editing, open **Godot connection**, install and enable the plugin, enter its pairing token and select **Send to Godot**. The desktop app registers `jforge://` for the plugin's **Open jForge** button.

## AI agents (MCP & CLI)

The [agent guide](agent/README.md) covers MCP setup, the CLI, kit loading, graph editing, PNG previews and batch generation. Both tools connect to the running desktop app through a token-authenticated local API, or use headless Chromium with a built `dist/`.

After [building from source](#run), try this in a Bash shell with Chrome or Chromium installed. It creates a seeded oak and exports a single GLB.

```bash
node agent/bin/jforge-cli.mjs --mode headless --data-dir ./.jforge-agent create --mode tree --preset Oak --seed 7 --params '{"lodCount":1}'
node agent/bin/jforge-cli.mjs --mode headless --data-dir ./.jforge-agent export --format glb --out oak.glb
```

Reuse the same `--data-dir` to reopen a library. Give each concurrent session a separate directory.

## Run

From the repository root with Node.js 22 and npm installed, run

```bash
npm ci
npm run dev
```

Open the URL printed by Vite. Run `npm run build` to type-check the project and create the static site in `dist/`. Run `npm run test:agent` for the agent smoke tests. After building, run `node agent/test/studioWorkspaces.mjs` to exercise all three Studio workspaces in headless Chromium.

### Desktop app

Install [Rust](https://rustup.rs) and the [Tauri prerequisites](https://tauri.app/start/prerequisites/) for your platform. After `npm ci`, use `npm run desktop` for development or `npm run desktop:build` to create installers in `src-tauri/target/release/bundle/`.

<details>
<summary>Publishing a desktop release</summary>

Update the version in `package.json` and the lockfile. A `v*` tag triggers the [Desktop app workflow](.github/workflows/desktop.yml) and attaches installers to a draft release. A manual run produces workflow artifacts. Update the versioned download links above after publishing.

</details>
