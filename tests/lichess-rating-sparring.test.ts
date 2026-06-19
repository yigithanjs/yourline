import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

import {
  normalizeRatingSparringSpeeds,
  normalizeRatingSparringTrainAs,
  selectRatingSparringGame,
  selectRatingSparringPlayerGames,
} from "@/lib/lichess-rating-sparring";

const FIXTURE_DIR = path.join(process.cwd(), "tests", "fixtures");
const FIXTURE_PGN = readFileSync(
  path.join(FIXTURE_DIR, "rating-sparring-standard.pgn"),
  "utf8",
);
const FIXTURE_METADATA = JSON.parse(
  readFileSync(path.join(FIXTURE_DIR, "rating-sparring-standard.json"), "utf8"),
) as Record<string, unknown>;

describe("Lichess Rating Sparring selection", () => {
  it("selects the captured Standard game deterministically without live services", async () => {
    const getPool = vi.fn(async () => ["conejo2000"]);
    const fetchRecentGames = vi.fn(async () => FIXTURE_PGN);

    const selection = await selectRatingSparringGame(
      {
        bucket: 1500,
        speeds: ["rapid", "blitz", "classical"],
        trainAs: "white",
      },
      {
        fetchRecentGames,
        getPool,
        random: () => 0,
      },
    );

    expect(getPool).toHaveBeenCalledWith(1500);
    expect(fetchRecentGames).toHaveBeenCalledWith("conejo2000", [
      "rapid",
      "blitz",
      "classical",
    ]);
    expect(selection?.metadata).toEqual(FIXTURE_METADATA);
    expect(selection?.pgn.trim()).toBe(FIXTURE_PGN.trim());
  });

  it("rejects a game when the sampled player's side does not match the requested side", async () => {
    const selection = await selectRatingSparringGame(
      {
        bucket: 1500,
        speeds: ["blitz"],
        trainAs: "black",
      },
      {
        fetchRecentGames: async () => FIXTURE_PGN,
        getPool: async () => ["conejo2000"],
        random: () => 0,
      },
    );

    expect(selection).toBeNull();
  });

  it("accepts a finished game when the sampled player did not win", async () => {
    const losingFixture = FIXTURE_PGN
      .replace('[Result "1-0"]', '[Result "0-1"]')
      .replace(/\s1-0\s*$/, "\n\n0-1\n");

    const selection = await selectRatingSparringGame(
      {
        bucket: 1500,
        speeds: ["blitz"],
        trainAs: "white",
      },
      {
        fetchRecentGames: async () => losingFixture,
        getPool: async () => ["conejo2000"],
        random: () => 0,
      },
    );

    expect(selection?.metadata.trainSide).toBe("white");
    expect(selection?.metadata.result).toBe("0-1");
  });

  it("rejects a pooled player's game when the in-game rating drifted outside the bucket", async () => {
    const driftedFixture = FIXTURE_PGN.replace(
      /\[WhiteElo "\d+"\]/,
      '[WhiteElo "1900"]',
    );

    // The fixture player (conejo2000) played White at 1900, but the selected
    // bucket is 1500. The game should be rejected so that only games within the
    // expected rating range are returned.
    const selection = await selectRatingSparringGame(
      {
        bucket: 1500,
        speeds: ["blitz"],
        trainAs: "white",
      },
      {
        fetchRecentGames: async () => driftedFixture,
        getPool: async () => ["conejo2000"],
        random: () => 0,
      },
    );

    expect(selection).toBeNull();
  });

  it("returns every valid recent game for one sampled player in source order", async () => {
    const secondGame = FIXTURE_PGN
      .replace('[Site "https://lichess.org/HvfU2mai"]', '[Site "https://lichess.org/HvfU2mai2"]')
      .replace('[Date "2026.06.08"]', '[Date "2026.06.07"]');

    const result = await selectRatingSparringPlayerGames(
      {
        bucket: 1500,
        speeds: ["blitz"],
        trainAs: "white",
      },
      {
        fetchRecentGames: async () => `${FIXTURE_PGN.trim()}\n\n${secondGame.trim()}`,
        getPool: async () => ["conejo2000"],
        random: () => 0,
      },
    );

    expect(result?.sampledUsername).toBe("conejo2000");
    expect(result?.candidates).toHaveLength(2);
    expect(result?.candidates.map((candidate) => candidate.metadata.gameUrl)).toEqual([
      "https://lichess.org/HvfU2mai",
      "https://lichess.org/HvfU2mai2",
    ]);
  });

  it("selects another player when the previous player is excluded", async () => {
    const result = await selectRatingSparringPlayerGames(
      {
        bucket: 1500,
        speeds: ["blitz"],
        trainAs: "white",
        excludedUsernames: ["first-player"],
      },
      {
        fetchRecentGames: async () =>
          FIXTURE_PGN.replaceAll("conejo2000", "second-player"),
        getPool: async () => ["first-player", "second-player"],
        random: () => 0,
      },
    );

    expect(result?.sampledUsername).toBe("second-player");
    expect(result?.candidates).toHaveLength(1);
  });

  it("normalizes speed and side query inputs", () => {
    expect(normalizeRatingSparringSpeeds("blitz,rapid,blitz")).toEqual(["blitz", "rapid"]);
    expect(normalizeRatingSparringSpeeds("unsupported")).toEqual([
      "rapid",
      "blitz",
      "classical",
    ]);
    expect(normalizeRatingSparringTrainAs("white")).toBe("white");
    expect(normalizeRatingSparringTrainAs("unsupported")).toBe("either");
  });
});
