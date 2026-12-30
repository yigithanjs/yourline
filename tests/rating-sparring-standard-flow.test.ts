import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

import {
  buildStandardRatingSparringPositions,
  RATING_SPARRING_STANDARD_ANALYSIS_OPTIONS,
} from "@/lib/rating-sparring-set";
import { parsePgnTrainingGame, PGN_TRAINING_TARGET_POSITIONS } from "@/lib/pgn-training";

const FIXTURE_PGN_PATH = path.join(
  process.cwd(),
  "tests",
  "fixtures",
  "rating-sparring-standard.pgn",
);

function readFixturePgn(): string {
  return readFileSync(FIXTURE_PGN_PATH, "utf8");
}

describe("Standard Rating Sparring flow", () => {
  it("replays the captured Standard game and preserves its original continuation data", async () => {
    const pgn = readFixturePgn();
    const parsed = parsePgnTrainingGame(pgn);
    const analyzeCandidate = vi.fn(async () => ({ scoreCp: 35, mateIn: null }));

    const generated = await buildStandardRatingSparringPositions({
      analyzeCandidate,
      pgn,
      trainSide: "white",
    });

    expect(parsed.headers.Variant ?? "Standard").toBe("Standard");
    expect(parsed.moves.length).toBeGreaterThan(35);
    expect(generated.positions).toHaveLength(PGN_TRAINING_TARGET_POSITIONS);
    expect(generated.positions.every((position) => position.player_color === "white")).toBe(true);
    expect(generated.positions.every((position) => position.master_line.length > 0)).toBe(true);
    expect(generated.positions.every((position) => position.full_game_pgn === pgn.trim())).toBe(true);
    expect(analyzeCandidate).toHaveBeenCalledTimes(PGN_TRAINING_TARGET_POSITIONS);
    expect(
      generated.positions.map((position) => ({
        fen: position.fen,
        id: position.id,
        masterLine: position.master_line.map((move) => move.uci),
      })),
    ).toMatchInlineSnapshot(`
      [
        {
          "fen": "r2bk2r/pp1nqp2/2p1pn1p/3p2p1/1PPP4/P2BPQ1P/5PPB/RN3RK1 w kq - 1 16",
          "id": "pgn-training:30:2jv3n4",
          "masterLine": [
            "c4c5",
            "e6e5",
            "d3c2",
            "d8c7",
            "f3e2",
            "d7f8",
            "f1e1",
          ],
        },
        {
          "fen": "r3kn1r/1p2qp2/p1p4p/2P3p1/1P1Pp3/P3P2P/2B1Q1P1/R3R1K1 w kq - 0 25",
          "id": "pgn-training:48:1nku40l",
          "masterLine": [
            "e2g4",
            "f7f5",
            "g4h5",
            "e8d7",
            "h5d1",
            "a8d8",
            "c2a4",
          ],
        },
        {
          "fen": "3r1n1r/1pk5/p1p1q2p/2P2pp1/BP1Pp3/PQ2P2P/6P1/R3R1K1 w - - 8 30",
          "id": "pgn-training:58:kon3qi",
          "masterLine": [
            "b3c3",
            "f8g6",
            "a4b3",
            "e6d7",
            "a1d1",
            "g6e7",
            "a3a4",
          ],
        },
        {
          "fen": "3r1r2/1pkq4/7p/1pPn1pp1/3Pp3/1B2P2P/3Q2P1/3RR1K1 w - - 0 37",
          "id": "pgn-training:72:1etxxps",
          "masterLine": [
            "d2a5",
            "c7b8",
            "d1a1",
            "d8e8",
            "a5a8",
            "b8c7",
            "a8a5",
          ],
        },
      ]
    `);
  });

  it("keeps different source games distinct at the same board and ply", async () => {
    const generate = (pgn: string) => buildStandardRatingSparringPositions({
      analyzeCandidate: async () => ({ scoreCp: 0, mateIn: null }), pgn, trainSide: "white",
    });
    const source = readFixturePgn();
    const first = await generate(source);
    const second = await generate(source.replace("HvfU2mai", "testgame"));
    expect(first.positions[0].fen).toBe(second.positions[0].fen);
    expect(first.positions[0].id).not.toBe(second.positions[0].id);
    expect(first.positions[0].difficulty).toBeNull();
  });

  it("keeps the current Standard Stockfish detection settings", () => {
    expect(RATING_SPARRING_STANDARD_ANALYSIS_OPTIONS).toEqual({
      depth: 4,
      movetimeMs: 250,
      multiPv: 1,
    });
  });

  it("does not fall back outside the Standard balanced evaluation range", async () => {
    const pgn = readFixturePgn();
    const analyzeCandidate = vi.fn(async () => ({ scoreCp: 900, mateIn: null }));

    await expect(
      buildStandardRatingSparringPositions({
        analyzeCandidate,
        pgn,
        trainSide: "white",
      }),
    ).rejects.toThrow("-1.2 to +1.2");
  });
});

it("can replace rejected candidates without overlapping accepted lines or exceeding the search budget", async () => {
  const visited: number[] = [];
  const result = await buildStandardRatingSparringPositions({
    pgn: readFixturePgn(),
    trainSide: "white",
    analyzeCandidate: async candidate => {
      visited.push(candidate.ply);
      return { scoreCp: visited.length <= 4 ? 300 : 20, mateIn: null };
    },
  });
  expect(visited.length).toBeLessThanOrEqual(12);
  expect(new Set(visited).size).toBe(visited.length);
  const plies = result.positions.map(row => Number(row.id.split(":")[1]));
  expect(plies).toHaveLength(4);
  for (let i = 1; i < plies.length; i++) expect(plies[i] - plies[i - 1]).toBeGreaterThanOrEqual(10);
});
