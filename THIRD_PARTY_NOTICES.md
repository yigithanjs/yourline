# Third-Party Notices

This project uses third-party open-source software.

## GPL-Covered Chess Runtime Dependencies

### Chessground

- Package: `chessground`
- Version currently locked: `9.2.1`
- License: `GPL-3.0-or-later`
- Upstream source: `https://github.com/lichess-org/chessground`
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
- Local distributed asset:
  - `public/variant-runtime/ffish.wasm`
- Local usage:
  - `lib/variants/ffish-runtime.ts`

### Fairy-Stockfish WASM

- Package: `fairy-stockfish-nnue.wasm`
- Version currently locked: `1.1.11`
- License: `GPL-3.0`
- Upstream source: `https://github.com/fairy-stockfish/fairy-stockfish.wasm`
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
- Local distributed assets:
  - `public/maia2/models/maia2_rapid_policy_value.onnx`
  - `public/maia2/LICENSE-Maia-2.txt`
- Local usage:
  - `lib/maia2/maia2-browser-engine.ts`
  - `components/analysis-board/analysis-board-maia-panel.tsx`
  - `components/quick-play/quick-play-client.tsx`

Note: the upstream Maia-2 `LICENSE` file currently contains placeholder copyright text
(`Copyright (c) [year] [fullname]`). It is included as provided upstream.

### ONNX Runtime Web browser runtime

- Package: `onnxruntime-web`
- Version currently installed: `1.26.0`
- License: MIT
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

This file is not legal advice. It is an engineering inventory for open-source readiness.
