# Third-party notices

## ProcThreeTree / TreeGen Studio

`src/engine/foliageMips.ts` is ported from `src/foliage-mips.js`, and `src/engine/colliders.ts`
(tree capsules) follows `src/colliders.js`, of [ProcThreeTree](https://github.com/SamG-Coder/ProcThreeTree).
The per-vertex wind data (`src/engine/windData.ts`) and the one-GLB LOD bundle with `lod.json`
follow ideas from the same project, as do the branch collars (`collarRing` in
`src/engine/forgeEngine.ts`, after `src/junction.js`), the skinned export with a wind loop
(`src/engine/rigExport.ts`, after `src/rig.js`) and the impostor capture presets
(`IMPOSTOR_PRESETS` in `src/engine/impostor.ts`).

```
MIT License

Copyright (c) 2026 SamG-Coder and contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```
