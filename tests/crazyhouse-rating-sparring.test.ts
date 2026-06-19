// @vitest-environment node

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

import { selectCrazyhouseRatingSparringGame } from "@/lib/crazyhouse-rating-sparring";

const fixturePgn = readFileSync(
  path.join(process.cwd(), "tests/fixtures/rating-sparring-crazyhouse.pgn"),
  "utf8",
);

describe("Crazyhouse Rating Sparring fetching", () => {
  it("selects a Crazyhouse game through the shared variant fetcher", async () => {
    const headers = Object.fromEntries(
      [...fixturePgn.matchAll(/^\[([^\s]+)\s+"(.*)"\]$/gm)].map((match) => [match[1], match[2]]),
    );
    const username = headers.White;
    const getPool = vi.fn(async () => [username]);
    const fetchRecentGames = vi.fn(async () => fixturePgn);

    const selection = await selectCrazyhouseRatingSparringGame(
      { bucket: 1500, trainAs: "white" },
      { fetchRecentGames, getPool, random: () => 0 },
    );

    expect(getPool).toHaveBeenCalledWith(1500);
    expect(fetchRecentGames).toHaveBeenCalledWith(username);
    expect(selection?.metadata).toMatchObject({
      variant: "crazyhouse",
      sampledBucket: 1500,
      sampledUsername: username,
      trainSide: "white",
    });
  });

  it("rejects a Crazyhouse fixture when requested as Atomic", async () => {
    const { selectAtomicRatingSparringGame } = await import("@/lib/atomic-rating-sparring");
    const headers = Object.fromEntries(
      [...fixturePgn.matchAll(/^\[([^\s]+)\s+"(.*)"\]$/gm)].map((match) => [match[1], match[2]]),
    );
    const selection = await selectAtomicRatingSparringGame(
      { bucket: 1500, trainAs: "either" },
      {
        fetchRecentGames: async () => fixturePgn,
        getPool: async () => [headers.White],
        random: () => 0,
      },
    );

    expect(selection).toBeNull();
  });
});
