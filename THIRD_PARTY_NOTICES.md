# Third-Party Notices

yourline's original source code is licensed under GPL-3.0-or-later as described
in the repository-root `LICENSE`. This project also distributes or uses the
following third-party software and model assets under their own licenses.

The immutable source revisions and SHA-256 values below are part of the release
record. Update them whenever a dependency or copied browser asset changes.

## GPL-Covered Chess Runtime Dependencies

### Chessground

- Package: `chessground`
- Version currently locked: `9.2.1`
- License: `GPL-3.0-or-later`
- Exact source revision: `https://github.com/lichess-org/chessground/tree/7179b0e472ffafa397a4a5db7aeffb8fdcdb7ac5`
- npm source archive: `https://registry.npmjs.org/chessground/-/chessground-9.2.1.tgz`
- Bundled license text: `public/licenses/GPL-3.0.txt`
- Local usage:
  - `components/chessboard/chessground-runtime.ts`
  - `components/quick-play/quick-play-client.tsx`
  - `components/analysis-board/analysis-board-client.tsx`
  - `components/train/pgn-training-client.tsx`
  - `lib/chess-engine-helpers.ts`

### Stockfish.js / Stockfish

- Package: `stockfish`
- Version currently locked: `17.1.0`
- License: `GPLv3`
- Exact Stockfish.js source revision: `https://github.com/nmrugg/stockfish.js/tree/602fd7e1a571a2be71f242942db90483731f2a1f`
- Stockfish 17.1 engine source: `https://github.com/official-stockfish/Stockfish/tree/sf_17.1`
- npm source/archive record: `https://registry.npmjs.org/stockfish/-/stockfish-17.1.0.tgz`
- Bundled license text: `public/licenses/GPL-3.0.txt`
- Local distributed assets:
  - `public/stockfish/stockfish.js`
    - SHA-256: `1c8265e52fdaef797684b4979b42c5dcfe0350df3e11a87e48e4ec5f86e0ca5c`
  - `public/stockfish/stockfish.wasm`
    - SHA-256: `7ca31bedd166148931a1cc84dbd8dd9cf001744e9994caf23a3c6ff4988d7086`
- Local usage:
  - `lib/stockfish-runtime.ts`
  - `lib/stockfish-queue.ts`
  - `lib/stockfish-singleton.ts`
  - `lib/quick-play-stockfish.ts`
  - `lib/stockfish-search-drain.ts`
  - `lib/stockfish-reliability.ts`

### ffish-es6

- Package: `ffish-es6`
- Version currently locked: `0.7.9`
- License: `GPL-3.0`
- Exact source revision: `https://github.com/ianfab/Fairy-Stockfish/tree/efb3193d0029c4d125a1b19964667f6ba7454bbc`
- npm source/archive record: `https://registry.npmjs.org/ffish-es6/-/ffish-es6-0.7.9.tgz`
- Bundled license text: `public/licenses/GPL-3.0.txt`
- Local distributed asset:
  - `public/variant-runtime/ffish.wasm`
    - SHA-256: `f524da0ccba29b5cc6e8c9bd0ec0fa1ec6fd887fe019dfc05bc209edb2e34882`
- Local usage:
  - `lib/variants/ffish-runtime.ts`

### Fairy-Stockfish WASM

- Package: `fairy-stockfish-nnue.wasm`
- Version currently locked: `1.1.11`
- License: `GPL-3.0`
- Exact source revision: `https://github.com/fairy-stockfish/fairy-stockfish.wasm/tree/5589ea54f322e8e76c199440e55ae39fe5d3b09c`
- npm source/archive record: `https://registry.npmjs.org/fairy-stockfish-nnue.wasm/-/fairy-stockfish-nnue.wasm-1.1.11.tgz`
- Bundled license text: `public/licenses/GPL-3.0.txt`
- Local distributed assets:
  - `public/fairy-stockfish/stockfish.js`
    - SHA-256: `86f07a252c46e02760562d8bf6d32beb5f4fc5746c5f8233566a7ca3db6a8af4`
  - `public/fairy-stockfish/stockfish.wasm`
    - SHA-256: `91f78f226169ae0e08be3854e0b4de8f5461844d38f08eaae8e3f8ee0833831d`
  - `public/fairy-stockfish/stockfish.worker.js`
    - SHA-256: `067be484ac62f728b0dad28496997e5862f3c61f9091f59bb35d9d1b1ed14573`
  - `public/variant-runtime/networks/atomic-2cf13ff256cc.nnue`
    - SHA-256: `2cf13ff256cc591bea08e18b228533e60dc58af539e57ae7aa20c9050eec2297`
  - `public/variant-runtime/networks/crazyhouse-8ebf84784ad2.nnue`
    - SHA-256: `8ebf84784ad20fa33df403e60211818a7486db7cb8c3decfc86a80238d254f43`
- Local usage:
  - `lib/variants/fairy-stockfish-runtime.ts`

The Atomic and Crazyhouse networks are identified by Fairy-Stockfish's official
network index: `https://fairy-stockfish.github.io/nnue/`. That index records the
network filenames, dates, and original contributor attribution. The hashes in
the filenames match the complete SHA-256 values recorded above.

## Browser Model Assets

### Maia-2

- Upstream source: `https://github.com/CSSLab/maia2`
- Official rapid-checkpoint source reference: `https://github.com/CSSLab/maia2/blob/67bee6ce7e2f264344fe6d2026a2e18c76a82efa/maia2/model.py`
- License: MIT, as declared by the upstream repository and package metadata.
- Model SHA-256: `7217027d0fbfd8073b8883cfddb5036d8e30ab422b453498010eefacdf1089b4`
- Local distributed assets:
  - `public/maia2/models/maia2_rapid_policy_value.onnx`
  - `public/maia2/LICENSE-Maia-2.txt`
- Local usage:
  - `lib/maia2/maia2-browser-engine.ts`
  - `components/analysis-board/analysis-board-maia-panel.tsx`
  - `components/quick-play/quick-play-client.tsx`

The bundled license mirrors the corrected upstream MIT notice: `Copyright (c)
2024 CSSLab`. The ONNX file is a browser-format conversion of the official
Rapid checkpoint. The clean public snapshot does not contain the historical
conversion script, so the immutable upstream checkpoint reference and converted
artifact hash above are the reproducibility record for this asset.

### ONNX Runtime Web browser runtime

- Package: `onnxruntime-web`
- Version currently installed: `1.24.3`
- License: MIT
- Upstream source: `https://github.com/microsoft/onnxruntime/tree/v1.24.3`
- npm source/archive record: `https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.24.3.tgz`
- Bundled license text: `public/licenses/MIT-ONNX-Runtime.txt`
- Local distributed assets:
  - `public/maia2/ort/ort-wasm-simd-threaded.mjs`
  - `public/maia2/ort/ort-wasm-simd-threaded.wasm`
  - related `asyncify`, `jsep`, and `jspi` runtime variants under `public/maia2/ort/`
- Local usage:
  - `lib/maia2/maia2-browser-engine.ts`

## Current Compliance Direction

yourline currently keeps Chessground and Stockfish client-side. Stockfish remains a browser Worker/WASM engine powered by the user's device; it should not be moved to a server queue as part of compliance work.

Maintenance notes:

- Keep this notice current with exact package versions.
- Include license texts or links required by the relevant licenses.
- Keep source/build references for the exact Stockfish.js and Stockfish versions used.
- Consider centralizing Chessground usage behind internal board wrapper components.
- Consider centralizing Stockfish usage behind a small runtime API.

These notices do not replace corresponding-source obligations created by
distributed GPL-covered artifacts. The root project license and the immutable
source/archive references above are intended to keep the browser-delivered
application and chess runtimes inspectable from the same public repository.

This file is not legal advice. It is an engineering inventory for open-source readiness.

## chessops 0.15.2

Chess rules and PGN support by Niklas Fiekas. GPL-3.0-or-later. [Source and license](https://github.com/niklasf/chessops/tree/v0.15.2). Includes @badrap/result 0.3.1 (MIT).

MIT License

Copyright (c) 2018 Badrap Oy

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Maia-3 5M

CSSLab, Chessformer (Monroe et al., 2026). Modified ONNX export from bqrio. [AGPLv3](public/licenses/AGPL-3.0.txt). [Source, changes and reproducible conversion](docs/maia3.md). Maia-2 remains available for benchmarks.
