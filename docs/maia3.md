# Maia-3 in Yourline

Yourline uses [Maia-3 5M](https://huggingface.co/UofTCSSLab/Maia3-5M) from Daniel Monroe, George Eilender, Philip Chalmers, Zhenwei Tang and Ashton Anderson. The [community ONNX conversion by bqrio](https://huggingface.co/bqrio/maia3-onnx) and our modified model are distributed under [AGPLv3](../public/licenses/AGPL-3.0.txt). The network-interaction provisions apply to the combination with Yourline. [Download the full source](https://github.com/yigithanjs/yourline/archive/refs/heads/main.zip).

On December 31, 2026 Yourline modified the FP16 graph to receive the actual eight-board history in place of its internal repetition operation. See the [conversion and benchmark script](../scripts/benchmark-maia.py), [position encoder](../lib/maia2/maia3-policy.ts), [runtime](../lib/maia2/maia2-browser-engine.ts) and [model](../public/maia2/models/maia3-5m-4caa48ca.onnx). Positions stay in the browser.

## Reproduction

Use Node 24 and Python 3.13 in a fresh virtual environment from the repository root. Install chess==2.1.0, numpy==2.6.0, onnx==1.24.0, onnxruntime==1.32.0 and zstandard. Run `python scripts/benchmark-maia.py --verify-model` to rebuild and byte-compare the model. Omit the flag for the full benchmark. The script checks the hashes of both upstream artifacts and the game sample.

## Results

The sample uses the first 15,000,000 compressed bytes of the [November 2025 Lichess standard game archive](https://database.lichess.org/), released under CC0. We shuffled with seed 75 and took one position per selected completed rated blitz or rapid game, from ply 16 through 79, excluding known bots, forced replies and repeated piece placements. Players can occur more than once. We capped each rating and speed combination at 350. Only 65 rapid positions qualified in the highest band.

| Moving player rating | Positions | Maia-2 rapid | Maia-3 5M | Maia-3 23M |
|---|---:|---:|---:|---:|
| Below 1300 | 700 | 47.0% | 51.7% | 51.0% |
| 1300–1599 | 700 | 53.6% | 56.0% | 58.0% |
| 1600–1899 | 700 | 52.3% | 55.6% | 56.9% |
| 1900–2199 | 700 | 53.3% | 58.6% | 59.1% |
| 2200+ | 415 | 52.5% | 56.4% | 59.0% |
| Overall | 3215 | 51.7% | 55.6% | 56.6% |

Top prediction matching the human reply, with the recorded ratings and legal moves only. Top-three recall rose from 79.7% to 82.6% on 5M. Mean negative log likelihood fell from 1.505 to 1.390. With only one board repeated, 5M scored 52.8% and 23M scored 54.2%. Short lines pad the earliest available board. The actual sparring opponent samples among leading candidates. These results measure human move prediction on a limited archive slice, not playing strength or training effectiveness.
