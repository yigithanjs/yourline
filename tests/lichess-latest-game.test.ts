import { describe, expect, it } from "vitest";
import {
  buildLichessLatestGameUrl,
  buildLichessRecentGamesUrl,
  clampLichessRecentGameLimit,
  isStandardChessPgn,
  looksLikePgn,
  normalizeLichessUsername,
  splitPgnGames,
} from "@/lib/lichess-latest-game";

describe("lichess latest game helpers", () => {
  it("normalizes valid usernames", () => {
    expect(normalizeLichessUsername("  DrNykterstein_1 ")).toBe("DrNykterstein_1");
  });

  it("rejects invalid usernames", () => {
    expect(normalizeLichessUsername("a")).toBeNull();
    expect(normalizeLichessUsername("name with spaces")).toBeNull();
    expect(normalizeLichessUsername("../bad")).toBeNull();
  });

  it("builds a latest-game PGN export URL", () => {
    const url = new URL(buildLichessLatestGameUrl("some-user"));

    expect(url.origin).toBe("https://lichess.org");
    expect(url.pathname).toBe("/api/games/user/some-user");
    expect(url.searchParams.get("max")).toBe("1");
    expect(url.searchParams.get("moves")).toBe("true");
    expect(url.searchParams.get("finished")).toBe("true");
    expect(url.searchParams.get("perfType")).toBe(
      "ultraBullet,bullet,blitz,rapid,classical,correspondence",
    );
  });

  it("builds a recent-games PGN export URL with a safe limit", () => {
    const url = new URL(buildLichessRecentGamesUrl("some-user", 12));

    expect(url.origin).toBe("https://lichess.org");
    expect(url.pathname).toBe("/api/games/user/some-user");
    expect(url.searchParams.get("max")).toBe("12");
    expect(url.searchParams.get("perfType")).toBe(
      "ultraBullet,bullet,blitz,rapid,classical,correspondence",
    );
  });

  it("clamps recent-game limits", () => {
    expect(clampLichessRecentGameLimit(0)).toBe(1);
    expect(clampLichessRecentGameLimit(10)).toBe(10);
    expect(clampLichessRecentGameLimit(99)).toBe(20);
    expect(clampLichessRecentGameLimit(Number.NaN)).toBe(10);
  });

  it("detects PGN-shaped responses", () => {
    expect(looksLikePgn('[Event "Rated game"]\n\n1. e4 e5 1-0')).toBe(true);
    expect(looksLikePgn("not pgn")).toBe(false);
  });

  it("accepts only standard PGNs for import", () => {
    expect(isStandardChessPgn('[Event "Rated blitz game"]\n\n1. e4 e5 1-0')).toBe(true);
    expect(isStandardChessPgn('[Event "Rated game"]\n[Variant "Standard"]\n\n1. e4 e5 1-0')).toBe(true);
    expect(isStandardChessPgn('[Event "Rated Chess960 game"]\n[Variant "Chess960"]\n\n1. e4 e5 1-0')).toBe(false);
    expect(isStandardChessPgn('[Event "Rated Crazyhouse game"]\n[Variant "Crazyhouse"]\n\n1. e4 e5 1-0')).toBe(false);
  });

  it("splits concatenated Lichess PGNs", () => {
    const response = `[Event "Rated blitz game"]
[Site "https://lichess.org/abcdefgh"]

1. e4 e5 1-0

[Event "Rated rapid game"]
[Site "https://lichess.org/hgfedcba"]

1. d4 d5 0-1`;

    const games = splitPgnGames(response);

    expect(games).toHaveLength(2);
    expect(games[0]).toContain("abcdefgh");
    expect(games[1]).toContain("hgfedcba");
  });
});
