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

## Omitted Browser Model Assets

### Maia-2

Maia-2 browser model assets are not included in this public repository because the local
license file available during export was a placeholder template, not verified upstream
license text. Do not publish Maia-2 model weights from this repository until the exact
source, license, and required copyright notice are verified.

## Current Compliance Direction

yourline currently keeps Chessground and Stockfish client-side. Stockfish remains a browser Worker/WASM engine powered by the user's device; it should not be moved to a server queue as part of compliance work.

Maintenance notes:

- Keep this notice current with exact package versions.
- Include license texts or links required by the relevant licenses.
- Keep source/build references for the exact Stockfish.js and Stockfish versions used.
- Consider centralizing Chessground usage behind internal board wrapper components.
- Consider centralizing Stockfish usage behind a small runtime API.

This file is not legal advice. It is an engineering inventory for open-source readiness.
