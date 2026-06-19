// @vitest-environment node

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

import { selectAtomicRatingSparringGame } from "@/lib/atomic-rating-sparring";
import {
  compareAtomicLineAccuracies,
  scoreAtomicDecision,
  scoreAtomicLine,
  scoreAtomicMove,
} from "@/lib/variants/atomic-rating-sparring-score";
import { createEmptyAtomicRatingSparringProgress } from "@/lib/variants/atomic-rating-sparring-progress";
import { resolvePreferredRatingSparringSide } from "@/lib/rating-sparring-train-side";
import {
  buildAtomicMoveRows,
  resolveAtomicReplyDelayMs,
  resolveAtomicMoveSound,
  resolveAtomicSummaryEndedEarly,
} from "@/lib/variants/atomic-rating-sparring-presentation";

const fixturePgn = readFileSync(
  path.join(process.cwd(), "tests/fixtures/rating-sparring-atomic.pgn"),
  "utf8",
);

describe("Atomic Rating Sparring", () => {
  it("selects a fixed real Atomic game through injected private-pool dependencies", async () => {
    const getPool = vi.fn(async () => ["AtomicFixtureBlack"]);
    const fetchRecentGames = vi.fn(async () => fixturePgn);
    const selection = await selectAtomicRatingSparringGame(
      { bucket: 2200, trainAs: "black" },
      { fetchRecentGames, getPool, random: () => 0 },
    );

    expect(getPool).toHaveBeenCalledWith(2200);
    expect(fetchRecentGames).toHaveBeenCalledWith("AtomicFixtureBlack");
    expect(selection?.metadata).toMatchObject({
      variant: "atomic",
      sampledBucket: 2200,
      sampledRating: 2276,
      sampledUsername: "AtomicFixtureBlack",
      trainSide: "black",
    });
  });

  it("skips games with fewer than 20 plies using cheap PGN text validation", async () => {
    const shortPgn = fixturePgn.replace(
      /1\. Nh3[\s\S]*$/,
      "1. Nh3 h6 2. d4 e6 3. Bg5 f6 4. Bf4 e5 5. e4 d5 6. c3 Bg4 7. Qb3 Nc6 8. Qxb7 Rb8 9. Qa6 h5 0-1",
    );

    const selection = await selectAtomicRatingSparringGame(
      { bucket: 2200, trainAs: "black" },
      {
        fetchRecentGames: async () => `${shortPgn}\n\n${fixturePgn}`,
        getPool: async () => ["AtomicFixtureBlack"],
        random: () => 0,
      },
    );

    expect(selection?.metadata.sampledUsername).toBe("AtomicFixtureBlack");
    expect(selection?.pgn).toBe(fixturePgn.trim());
  });

  it("accepts a finished game even when the sampled player did not win", async () => {
    const lossPgn = fixturePgn.replace('[Result "0-1"]', '[Result "1-0"]').replace(/0-1\s*$/, "1-0");

    const selection = await selectAtomicRatingSparringGame(
      { bucket: 2200, trainAs: "black" },
      {
        fetchRecentGames: async () => lossPgn,
        getPool: async () => ["AtomicFixtureBlack"],
        random: () => 0,
      },
    );

    expect(selection?.metadata).toMatchObject({
      result: "1-0",
      sampledUsername: "AtomicFixtureBlack",
      trainSide: "black",
    });
  });

  it("accepts current games after a pooled player's rating moves outside the original band if opponent matches the band", async () => {
    const ratingDriftPgn = fixturePgn
      .replace('[BlackElo "2276"]', '[BlackElo "2350"]')
      .replace('[WhiteElo "2190"]', '[WhiteElo "2210"]');

    const selection = await selectAtomicRatingSparringGame(
      { bucket: 2200, trainAs: "black" },
      {
        fetchRecentGames: async () => ratingDriftPgn,
        getPool: async () => ["AtomicFixtureBlack"],
        random: () => 0,
      },
    );

    expect(selection?.metadata).toMatchObject({
      sampledBucket: 2200,
      sampledRating: 2350,
      sampledUsername: "AtomicFixtureBlack",
    });
  });

  it("keeps Atomic decision scoring independent and requires a two-point outplay margin", () => {
    const better = scoreAtomicDecision({
      originalChildScoreCp: 200,
      startingScoreCp: 20,
      userChildScoreCp: 50,
    });
    const tied = scoreAtomicDecision({
      originalChildScoreCp: 80,
      startingScoreCp: 20,
      userChildScoreCp: 80,
    });

    expect(better.userAccuracy).toBeGreaterThan(better.originalAccuracy);
    expect(better.outplayedOriginal).toBe(true);
    expect(tied.userAccuracy).toBe(tied.originalAccuracy);
    expect(tied.outplayedOriginal).toBe(false);
  });

  it("scores a complete Atomic line from all player decisions", () => {
    const moves = [
      scoreAtomicMove({ childScoreCp: -20, startingScoreCp: 20 }),
      scoreAtomicMove({ childScoreCp: 10, startingScoreCp: -10 }),
      scoreAtomicMove({ childScoreCp: 90, startingScoreCp: 40 }),
      scoreAtomicMove({ childScoreCp: -50, startingScoreCp: 30 }),
    ];

    const line = scoreAtomicLine(moves);

    expect(line.moves).toHaveLength(4);
    expect(line.accuracy).toBe(
      Math.round((moves.reduce((sum, move) => sum + move.accuracy, 0) / 4) * 10) / 10,
    );
  });

  it("provides deterministic empty progress for server and first client render", () => {
    expect(createEmptyAtomicRatingSparringProgress(1800)).toEqual({
      attempts: 0,
      bucket: 1800,
      outplayed: 0,
      updatedAt: 0,
    });
  });

  it("does not award an outplay point when reference analysis is unavailable", () => {
    expect(
      compareAtomicLineAccuracies({
        originalAccuracy: null,
        userAccuracy: 100,
      }),
    ).toEqual({
      originalAccuracy: null,
      outplayedOriginal: false,
      userAccuracy: 100,
    });
  });

  it("presents Atomic decisions as training rows 1 through 4", () => {
    expect(
      buildAtomicMoveRows(
        "black",
        [
          { san: "Nf6", side: "user", uci: "g8f6" },
          { san: "e4", side: "opponent", uci: "e2e4" },
          { san: "Nxe4", side: "user", uci: "f6e4" },
        ],
        4,
      ),
    ).toEqual([
      { moveNumber: 1, black: "Nf6" },
      { moveNumber: 2, black: "Nxe4", white: "e4" },
      { moveNumber: 3 },
      { moveNumber: 4 },
    ]);
  });

  it("prefers the winner's side while preserving the fallback for draws", () => {
    expect(resolvePreferredRatingSparringSide("1-0", "black")).toBe("white");
    expect(resolvePreferredRatingSparringSide("0-1", "white")).toBe("black");
    expect(resolvePreferredRatingSparringSide("1/2-1/2", "black")).toBe("black");
    expect(resolvePreferredRatingSparringSide(null, "white")).toBe("white");
  });

  it("treats a terminal Atomic line as complete instead of partial", () => {
    expect(resolveAtomicSummaryEndedEarly({ endedByUser: false, terminalPosition: true })).toBe(false);
    expect(resolveAtomicSummaryEndedEarly({ endedByUser: true, terminalPosition: false })).toBe(true);
  });

  it("uses the Atomic explosion sound for captures", () => {
    expect(resolveAtomicMoveSound("Qxg7#")).toBe("explosion");
    expect(resolveAtomicMoveSound("exd8=Q+")).toBe("explosion");
    expect(resolveAtomicMoveSound("Qh7+")).toBe("check");
    expect(resolveAtomicMoveSound("Nf3")).toBe("move");
  });

  it("keeps fast Fairy replies visibly separated from the user move", () => {
    expect(resolveAtomicReplyDelayMs(0)).toBe(800);
    expect(resolveAtomicReplyDelayMs(250)).toBe(550);
    expect(resolveAtomicReplyDelayMs(800)).toBe(0);
    expect(resolveAtomicReplyDelayMs(1200)).toBe(0);
  });
});
