# jForge (Foliage Forge)

A single-file, browser-based generator for game-ready vegetation and rocks: grass clumps, bushes, many tree types (broadleaf, oak, birch, willow, pine, spruce, cypress, acacia, palm and more) and rocks, in Realistic (image cards), Low poly and Stylized styles.

- Load an image or sprite sheet; it is split into pieces used as variations (or exported one asset per piece).
- Leaf clumps for fuller foliage cards.
- GLB export with LODs and a texture optimizer; engine-agnostic.

## River rocks

The rock presets **River boulder**, **River stones**, **River rock cluster** and **River ledge** make rounded, faceted rocks with patches of moss, generated from the seed. They are three **Form** choices of the Rock type (boulder / stones, cluster, ledge), so size, seed, LODs, scatter, node graphs, exports and colliders work as for any rock.

- **Rocks** is the number of stones, of rocks in a cluster, or of small rocks at the foot of a ledge. **Width** makes a ledge longer. **Cut planes** sets how many facets a rock has.
- **Moss / lichen** is the amount (0 = none), with **Moss patches** (per large rock), **Moss patch size** and **Moss spread** (how far down the shoulders). The moss is real geometry that follows the facets.
- The colours go by the direction a facet faces and its height: the three rock colours, **Per-face shade** and **Moss colour** apply without a kit. A kit with rock pieces replaces them.
- On a node graph these are settings of the **Rock Shape** node, in the Inspector's **Node** tab: **Pile Count**, **Scale X**, **Cut Planes** and **Moss (river forms)**.
- These rocks are made for the Low poly and Stylized styles. Realistic keeps the same shape and, without a kit, draws the ordinary rock texture over it.

## Kits

A kit is your own set of low poly models that jForge builds new trees, bushes and hedges, palms, conifers, patches of small plants and river rocks from. It is loaded from disk and stays in your library; nothing of it is part of jForge.

**Using a kit**

1. Open jForge and click a project.
2. In the **Kits** section, click **+ Load kit** and pick one or more `.glb` files, or drop them on the section. It is on the project page under **Assets**, and in the editor's left sidebar above **Scenes**.
3. The kit gets a card with a **Make** button for each thing its pieces allow: **Tree**, **Bush** and **Hedge** (leaf clumps), **Palm** (palm fronds), **Conifer** (conifer branches or tiers), **Grass patch** (grass tufts), **Fern patch**, **Reed bed**, **Lily pads**, **Mushrooms** and **Hanging vines** (the pieces of those names), **Boulder**, **Stones**, **Rock cluster** and **Ledge** (rocks). Click one. The new asset opens as a node graph and is saved to the project.
4. Change it under **Kit settings**, at the top of the Inspector's **Asset** tab: which kit (or None), then the settings of that plant (sizes, amounts, patch radius, fruit and blossoms, a bush as a **Straight hedge**, the width and height of vines, moss for a rock), and for plants the **Leaf colour** sliders. **Randomize** under the 3D view gives another variation.
5. **Export GLB**, top right.

**In a node graph** you built yourself, choose the preset **Apricot** (Tree Skeleton or jForge Tree node), **Orchard grass**, **Fern patch**, **Reed bed**, **Lily pads**, **Mushroom group** or **Hanging vines** (jForge Grass) or a **River** preset (Rock Shape or jForge Rock): the node takes the last used (or only) kit that has the pieces; plants and rocks remember their kit separately. **Kit Bush / Hedge** (jForge Bush), and the Palm and Spruce / Fir presets, take the kit picked in their **Kit** list. Its **Kit** list changes it. Picking another preset starts the kit settings over, and going into or out of a kit preset also sets the trunk or rock size to the preset's.

**Pieces** on a kit's card changes what each piece is used as. **Remove**, clicked twice, takes the kit out of the library.

A tree keeps jForge's trunk and branches and gets the kit's leaf clumps, fruit and blossoms; grass becomes a patch of the kit's tufts and flowers. Also:

- **Bush** and **hedge**: overlapping leaf clumps over a dark heart, with optional blossoms, fruit and flowers. A hedge is a straight box that tiles end to end along X (**Hedge length**).
- **Palm**: a crown of fronds, the old ones drooping, fruit bunches under it, and a ringed trunk coloured from the kit's trunk piece.
- **Conifer** (Spruce / Fir and other pine shapes): branches or whole tiers, shrinking to the top. A kit with only leaf clumps dresses it like any tree.
- **Fern patch**, **Reed bed**, **Lily pads** (flat at height 0, with water flowers), **Mushroom group**, and **Hanging vines**: strands along a line, hanging from a height, for walls and pergolas.

If the chosen kit lacks the piece a plant needs, it is built without the kit and says so (in the Inspector, and as `kitNotice` to agents).

**Seasons and leaf colour.** Autumn, spring, blossom and winter recolour the leaves only (autumn mixes red, orange and yellow from clump to clump; a tree's autumn red setting sets the share of red). Fruit is thinner in autumn and gone in winter, when blossoms are gone too. **Leaf hue shift**, **saturation**, **brightness** and **colour variation** do the same by hand. Trunks, fruit and flowers keep their colours. The GLB then holds a copy of the atlas with the recoloured leaves beside the original, still one material and one base colour texture, so it looks the same in Blender or Unreal. Summer with the sliders untouched leaves the kit exactly as modelled.

A a river rock keeps its generated shape and takes its colours from the kit, also where a material is wired into its Rock Surface node. An older asset that is not a node graph has the same settings in the **Kit** and **Kit pieces** sections of its Inspector.

**What the GLB contains**

- One top-level object per piece (meshes below it belong to it), sharing one texture atlas. Pieces jForge does not use (water, foam) may have textures of their own.
- Each object's origin is the point the piece is attached by: the stem of a leaf clump, palm frond or conifer branch, the top of a fruit's stalk, fruit bunch or hanging strand (which hangs down -Y), the base of a blossom, grass tuft, fern, reed, mushroom or flower, the middle of a floating leaf. Metres, +Y up, and a blossom faces +Y. Rotation and scale are applied; the object's position is ignored, so pieces can stand side by side.

**Naming.** The role of a piece is guessed from words in its name, and can be changed under **Pieces** on the kit's card:

| Role | Words in the name | Example |
| --- | --- | --- |
| Leaf clump | clump, foliage, canopy, crown, leaves | `SM_PlumTree_Clump_A` |
| Fruit | fruit, berry, apple, apricot, cherry, peach, plum, orange, … | `SM_Plum` |
| Blossom | blossom, bloom | `SM_PlumBlossom_A` |
| Grass tuft | grass, tuft, sedge | `SM_Grass_Tuft_A` |
| Flower | flower, daisy, tulip, poppy, clover, … | `SM_Daisy_Cluster` |
| Palm frond | frond, palm leaf | `SM_Palm_Frond_A` |
| Palm fruit bunch | bunch with palm, coconut, date, banana or fruit; dates | `SM_Date_Bunch` |
| Conifer branch or tier | conifer, bough; branch, tier, skirt or whorl with spruce, pine, fir or cedar | `SM_Pine_Branch_A` |
| Fern frond or plant | fern, bracken | `SM_Fern_A` |
| Hanging strand | vine, ivy, wisteria, liana, creeper, strand | `SM_Ivy_Strand_A` |
| Floating leaf | lilypad, pad, lily or lotus leaf | `SM_LilyPad_A` |
| Water flower | waterlily, lotus, water flower | `SM_Lotus_Flower` |
| Reed or seed head | reed, cattail, bulrush, wheat, seed head | `SM_Cattail_A` |
| Mushroom | mushroom, toadstool, fungus | `SM_Mushroom_A` |
| Trunk (colour) | trunk, bark, stump | `SM_PlumTree_Trunk_A` |
| Rock (colour) | rock, boulder, pebble, stone, cliff, ledge | `SM_Creek_Boulder_A` |
| Moss (colour) | moss, lichen (without a rock word) | `SM_Creek_Moss_A` |
| Not used | full, half, stalk, stem, sprig, bank, water, waterfall, foam, anything else | `SM_Plum_Half` |

A grass patch whose kit has no grass tufts uses its ferns and reeds. A kit added before the palm, conifer, fern, vine, water plant, reed and mushroom roles keeps the roles it had (only pieces that had none get a new one): set them under **Pieces**, or remove the kit and load the file again.

Rock and moss pieces are not placed either. Each generated facet takes the atlas point of a kit face that faces a similar way at a similar height on its rock, and moss those of the moss pieces (and of green faces on rock pieces), so rock and moss are one material, `PlantKit`. If the rock and moss pieces use several textures, only the one covering most of them is used, and loading the kit says so. A kit with no moss gives rocks without moss.

A trunk piece is not placed: the generated trunk takes its colours from the atlas points the piece uses (lighter on the facets that face up and to one side, darker on the others), so the whole tree is one material.

**Size and shape.** The **Apricot** preset uses the **Forked dome** habit: a short trunk forks into a few heavy limbs, each ending under a leaf clump, and the clumps overlap into one wide dome. **Branches** on the Tree Skeleton node (**Level 1 count** on an older asset) sets the most clumps (some seeds have one less), and the crown is spaced by the size of the kit's clumps. Here clumps, fruit and blossoms keep the size they were modelled at; on other tree presets clumps are scaled to the preset's clump size.

**Triangle target** in Kit settings starts at 12,000 triangles for a tree. jForge counts the wood and leaf pieces, drops hidden clumps, then spreads larger clumps over the crown. The remaining budget limits fruit and blossom groups. Palm fronds and conifer tiers also adjust to the target. It is a soft limit. The trunk, a single piece, or the minimum number of fronds or tiers can still take more triangles. Check the warning in Kit settings and the triangle count at LOD0.

By default, open leaves in double-sided kits get real backs where they can be seen. Enable **Single layer, two-sided material** to omit generated backs and mark the crown material double-sided. This can save triangles at the cost of a separate material. Check back-face lighting in the target engine.

Without a kit, try **Fern mound**, **Tall reeds**, **Palm** or **Willow** in Stylized or Low poly. Use **Leafy clumps** for a three-tone canopy. **Boxwood hedge**, **Boxwood corner** and **Boxwood end** share a cross section. Align the straight pieces along X and turn the corner towards positive Z.

A kit is stored once, in this browser's (or the desktop app's) library, and assets refer to it. Loading the same file again brings a removed kit back to the assets that used it; until then they are built without it and say so, with a **Load kit** button. Exports contain the pieces and the atlas, so keep them as private as the kit itself.

## Stone and ground materials

- **Brick** accepts any row count with zero offset. Staggered rows use pairs so the pattern repeats. The **Cell ID** socket gives each brick one grey value.
- **PBR Tile Grid** uses texture-space joints and bevels. Adjust **Corner Roundness** and **Roundness Rand** on rounded bricks.
- **Masonry** varies course heights, stone widths, offsets and corners. Increase **Double Courses** for taller blocks. **Cut Size**, **Chipped Stones** and **Facet Depth** shape the surface. Its outputs are Color, Height, Normal, Cell ID and Edge Dist.
- Start with **Packed Dirt Path**, **Short Grass**, **Tilled Soil**, **Sand**, **Pebbles**, **Flagstone Paving**, **Plaster** or **Thatch**. All use the same 0.2–0.8 height range. Pick **Tile Variant** A through D on the generator to break up repeats.
- Export **Grass to Dirt** for a path edge that repeats along Y. For other pairs, open **Transition Strip**, pick two saved materials on **Material Mix** and export the texture pack. The strip runs from the first material at left to the second at right.
- **Distance Field** reads luma on new nodes. Select **Alpha** for cutouts. Distances and bevels wrap across the texture edges. WebGL2 uses half-float buffers when supported and falls back to 8-bit buffers otherwise. The new surface generators require WebGL2.
- Choose OpenGL or DirectX under **Normal map in the zip**. The exporter checks the graph convention before converting. Enable **16-bit grayscale height PNG** to retain finer height steps in the zip.

## Wood planks

The **Wood Planks** node makes tiling boards for floors and walls in a hand-painted style.

- In the Studio, pick **Wood Floor Material** or **Wood Wall Material** under **Templates…**, or press **+ Add Node** and search for "planks".
- Settings (Inspector, **Node** tab): number of boards and width variation, boards per row with random end joints (or none), joint width, bevel, corner rounding, chips, painted grain and knots, three board colours, worn edge, seed, and **Direction** (flat or upright).
- Joint width, bevel and edge width are fractions of the texture, so joints are equally wide along the boards and at their ends, and the look does not change with the export size.
- Outputs: **Color**, **Height**, **Normal** (with its own OpenGL / DirectX choice), **Board ID** (one grey value per board, for tinting single boards), **Edge Dist** and **Mask** (0 in the joints). The node needs WebGL2.

## Run

`npm ci`, then `npm run dev` and open the URL it prints. `npm run build` writes a static site to `dist/`.

## Desktop app

jForge also runs as a native desktop app for Windows, macOS and Linux, built with [Tauri](https://tauri.app) around the same web code.

- **Download:** push a version tag (for example `git tag v0.1.0 && git push origin v0.1.0`) and the "Desktop app" workflow attaches installers to a draft GitHub Release: `.msi`/`.exe` for Windows, a universal `.dmg` for macOS, `.AppImage`/`.deb`/`.rpm` for Linux. Running the workflow by hand (Actions > Desktop app > Run workflow) gives the same installers as workflow artifacts. The builds are not code-signed yet, so Windows SmartScreen and macOS Gatekeeper warn on first launch (macOS: right-click the app > Open).
- **Run from source:** install [Rust](https://rustup.rs) and the [Tauri prerequisites](https://tauri.app/start/prerequisites/) for your OS, then `npm ci` and `npm run desktop`. `npm run desktop:build` makes installers for your own OS in `src-tauri/target/release/bundle/`.
- **Differences from the browser version:** exports open a native Save dialog instead of downloading. The library is stored inside the app, separate from the library in your browser. Godot sync works the same way (the app talks to the plugin on `127.0.0.1`), and the desktop app registers the `jforge://` URL scheme and focuses the running window so the Godot plugin's "Open jForge" button opens it directly.
- The version comes from `package.json`; bump it before tagging a release.

## AI agents (MCP & CLI)

AI agents (Claude Code, Antigravity, Cursor, Codex, etc.) can create, inspect, preview (PNG), export, and push jForge assets over MCP or CLI. By default the tools attach to the running desktop app over a token-authenticated `127.0.0.1` API, and fall back to headless Chromium against `dist/` when no GUI is running. See [agent/README.md](agent/README.md) for setup and examples.

## Godot 4

Export > "Export for Godot (.zip)" gives a scene per asset (`res://jforge/<Asset>/<Asset>.tscn`) with LODs switched by distance, alpha-cutout leaf materials and wind. Texture Maker has "Godot material (.zip)". For one-click delivery, download the editor plugin from Export > "Godot connection…", enable it in Godot, paste its pairing token, then "Send to Godot" (optionally with live sync). Details in [godot/README.md](godot/README.md).

## More tools

- **Undo / redo:** Ctrl+Z, Ctrl+Shift+Z and a History panel in the Studio bar; each burst of edits is one entry.
- **Wind and seasons:** a Wind toggle in the viewport animates all foliage. In a group, the Season slider (summer, autumn, winter) shifts leaf colour, drops leaves, thins grass in scatter and adds fallen leaves.
- **Biomes:** Project view > "+ Biome" creates a matching set of assets in a group (forest floor, desert, alpine, meadow, autumn woodland) with scatter settings.
- **Paint scatter:** in a scatter scene, "Paint scatter" brushes the selected layer onto the terrain (slope and altitude limits still apply). "Export Godot scene" writes the terrain and every instance as a .tscn.
- **Impostors:** Export section > "Impostor as farthest LOD" bakes an octahedral billboard atlas used by scatter and exported to Godot.
- **Texture slots:** drag a texture from the Textures list onto a Bark, Leaf, Grass or Rock slot in the Inspector. The slot stays linked and updates when the texture graph changes.
- **Textures to Unreal:** "Send to Unreal" on a texture or PBR material graph imports base colour, DirectX normal and a packed ORM map and creates or updates a material instance, tiled from the texture's real size (metres per tile). The same dialog downloads a zip with your own file name pattern, optional ORM packing and either normal convention. Details in [plugins/README.md](plugins/README.md).
- **Node groups:** in Texture Maker select nodes and press Group to make one reusable node; save groups to your library and insert them in other textures.
- **Low resolution and pixelated textures:** Texture optimizer > Max resolution goes down to 16 px, and "Preview export resolution in viewport" shows the textures at that size. "Texture filtering" switches between smooth (linear) and pixelated (nearest) in the viewport, the GLB samplers and the Godot export. In Texture Maker the export resolution goes down to 16 px and the Smooth / Pixelated button sets the filtering for the previews, applied ground textures and the Godot material.
- **Batch export:** Project view > "Export project" writes every asset as GLB or as a Godot zip.

## Interface

A dark three-pane "Studio" layout:

- **Top bar:** asset type (Grass, Bush, Tree, Rock), style, Save to library, Export GLB (menu: one per piece, check export size, export group).
- **Library (left):** saved assets with thumbnails and groups, stored in the browser's IndexedDB. Assets in the library autosave as you edit.
- **Viewport (centre):** Shaded / Wireframe / Overdraw / UV checker views, Studio or Sky backdrop, LOD0–2 preview, triangle and LOD stats, seed.
- **Inspector (right):** every generator setting, in collapsible sections.
- **Groups:** open a group to see several assets together in one scene (Row, Grid or Scatter). Click one to edit it while the others stay in place; export the whole group as one zip.

Shortcuts: `F` frame, `W` cycle view mode, `1`/`2`/`3` preview LOD, `R` new seed.

![Editor](docs/previews/studio-editor.png)
![Group](docs/previews/studio-group.png)
