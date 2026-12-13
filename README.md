# jForge (Foliage Forge)

A single-file, browser-based generator for game-ready vegetation and rocks: grass clumps, bushes, many tree types (broadleaf, oak, birch, willow, pine, spruce, cypress, acacia, palm and more) and rocks, in Realistic (image cards), Low poly and Stylized styles.

- Load an image or sprite sheet; it is split into pieces used as variations (or exported one asset per piece).
- Leaf clumps for fuller foliage cards.
- GLB export with LODs and a texture optimizer; engine-agnostic.

## Run

Open `index.html` in a modern browser, or serve the folder (`python3 -m http.server`) and open it. three.js loads from unpkg via an importmap, so it needs an internet connection.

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
