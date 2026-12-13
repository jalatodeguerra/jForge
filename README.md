# jForge (Foliage Forge)

A single-file, browser-based generator for game-ready vegetation and rocks: grass clumps, bushes, many tree types (broadleaf, oak, birch, willow, pine, spruce, cypress, acacia, palm and more) and rocks, in Realistic (image cards), Low poly and Stylized styles.

- Load an image or sprite sheet; it is split into pieces used as variations (or exported one asset per piece).
- Leaf clumps for fuller foliage cards.
- GLB export with LODs and a texture optimizer; engine-agnostic.

## Run

Open `index.html` in a modern browser, or serve the folder (`python3 -m http.server`) and open it. three.js loads from unpkg via an importmap, so it needs an internet connection.
