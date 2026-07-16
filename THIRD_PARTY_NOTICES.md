# Third-Party Notices

This project uses third-party open-source software.

## GPL-Covered Chess Runtime Dependencies

### Chessground

- Package: `chessground`
- Version currently locked: `9.2.1`
- License: `GPL-3.0-or-later`
- Upstream source: `https://github.com/lichess-org/chessground`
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
- Stockfish.js source: `https://github.com/nmrugg/stockfish.js`
- Stockfish engine source: `https://github.com/official-stockfish/Stockfish`
- Bundled license text: `public/licenses/GPL-3.0.txt`
- Local distributed assets:
  - `public/stockfish/stockfish.js`
  - `public/stockfish/stockfish.wasm`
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
- Upstream source: `https://github.com/ianfab/Fairy-Stockfish`
- Bundled license text: `public/licenses/GPL-3.0.txt`
- Local distributed asset:
  - `public/variant-runtime/ffish.wasm`
- Local usage:
  - `lib/variants/ffish-runtime.ts`

### Fairy-Stockfish WASM

- Package: `fairy-stockfish-nnue.wasm`
- Version currently locked: `1.1.11`
- License: `GPL-3.0`
- Upstream source: `https://github.com/fairy-stockfish/fairy-stockfish.wasm`
- Bundled license text: `public/licenses/GPL-3.0.txt`
- Local distributed assets:
  - `public/fairy-stockfish/stockfish.js`
  - `public/fairy-stockfish/stockfish.wasm`
  - `public/fairy-stockfish/stockfish.worker.js`
  - `public/variant-runtime/networks/atomic-2cf13ff256cc.nnue`
  - `public/variant-runtime/networks/crazyhouse-8ebf84784ad2.nnue`
- Local usage:
  - `lib/variants/fairy-stockfish-runtime.ts`

## Browser Model Assets

### Maia-2

- Upstream source: `https://github.com/CSSLab/maia2`
- License: MIT, as declared by the upstream repository and package metadata.
- Model SHA-256: `7217027d0fbfd8073b8883cfddb5036d8e30ab422b453498010eefacdf1089b4`
- Local distributed assets:
  - `public/maia2/models/maia2_rapid_policy_value.onnx`
  - `public/maia2/LICENSE-Maia-2.txt`
- Local usage:
  - `lib/maia2/maia2-browser-engine.ts`
  - `components/analysis-board/analysis-board-maia-panel.tsx`
  - `components/quick-play/quick-play-client.tsx`

The upstream Maia-2 `LICENSE` file currently contains placeholder copyright text
(`Copyright (c) [year] [fullname]`). The local copy is included verbatim. Do not
replace that placeholder with a guessed owner; confirm provenance with the
upstream maintainers before treating the Maia-2 redistribution review as complete.

### ONNX Runtime Web browser runtime

- Package: `onnxruntime-web`
- Version currently installed: `1.24.3`
- License: MIT
- Upstream source: `https://github.com/microsoft/onnxruntime`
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

These notices do not license yourline's original application code and do not
replace any corresponding-source obligations created by distributed GPL-covered
artifacts. A GPL-compatible top-level project license still requires an explicit
owner decision.

This file is not legal advice. It is an engineering inventory for open-source readiness.
