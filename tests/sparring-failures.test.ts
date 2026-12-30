// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { selectAtomicRatingSparringGame } from "@/lib/atomic-rating-sparring";
import { selectRatingSparringPlayerGames } from "@/lib/lichess-rating-sparring";
import { LichessApiError } from "@/lib/server/lichess-api";
import { sparringErrorResponse } from "@/lib/server/sparring-error";

const game = readFileSync("tests/fixtures/rating-sparring-atomic.pgn", "utf8");
const atomic = (fetchRecentGames: (name: string) => Promise<string>) =>
  selectAtomicRatingSparringGame(
    { bucket: 2200, trainAs: "black" },
    { getPool: async () => ["AtomicFixtureBlack", "B", "C"], fetchRecentGames, random: () => 0 },
  );

it("stops fetching as soon as a game matches", async () => {
  const fetchGames = vi.fn(async () => game);
  expect(await atomic(fetchGames)).toBeTruthy();
  expect(fetchGames).toHaveBeenCalledTimes(1);
});

it("skips missing players and unrated games", async () => {
  const fetchGames = vi.fn(async () => game.replace("AtomicFixtureBlack", "C"))
    .mockRejectedValueOnce(new LichessApiError("missing", 404))
    .mockResolvedValueOnce(game.replace("AtomicFixtureBlack", "B").replace(/rated/i, "unrated"));
  expect(await atomic(fetchGames)).toBeTruthy();
  expect(fetchGames).toHaveBeenCalledTimes(3);
});

it.each([429, 502, 504])("preserves upstream status %i without retry", async (status) => {
  const error = new LichessApiError("internal", status, 78);
  const fetchRecentGames = vi.fn(async (): Promise<string> => { throw error; });
  await expect(atomic(fetchRecentGames)).rejects.toBe(error);
  expect(fetchRecentGames).toHaveBeenCalledTimes(1);
  await expect(selectRatingSparringPlayerGames(
    { bucket: 1500, trainAs: "white", speeds: ["blitz"] },
    { getPool: async () => ["A"], fetchRecentGames },
  )).rejects.toBe(error);
  const response = sparringErrorResponse(error);
  expect(response.status).toBe(status);
  expect(response.headers.get("Retry-After")).toBe(status === 429 ? "78" : null);
  expect(await response.text()).not.toContain("internal");
});
