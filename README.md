# jForge (Foliage Forge)

A single-file, browser-based generator for game-ready vegetation and rocks: grass clumps, bushes, many tree types (broadleaf, oak, birch, willow, pine, spruce, cypress, acacia, palm and more) and rocks, in Realistic (image cards), Low poly and Stylized styles.

- Load an image or sprite sheet; it is split into pieces used as variations (or exported one asset per piece).
- Leaf clumps for fuller foliage cards.
- GLB export with LODs and a texture optimizer; engine-agnostic.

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
