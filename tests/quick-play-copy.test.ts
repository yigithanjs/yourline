import { describe, expect, it } from "vitest";
import {
  buildQuickPlayLegendEntries,
  buildQuickPlayPromptSegments,
} from "@/lib/quick-play-copy";

describe("quick play copy helpers", () => {
  it("builds prompt segments with separate player and opponent tones", () => {
    const segments = buildQuickPlayPromptSegments({
      locale: "en",
      masterName: "Capablanca",
      opponentName: "Lasker",
      moveNumber: 18,
    });

    expect(segments).toEqual([
      { text: "You are in " },
      { text: "Capablanca", tone: "player" },
      { text: "'s shoes against " },
      { text: "Lasker", tone: "opponent" },
      { text: ". It's move 18. How do you continue?" },
    ]);
  });

  it("keeps non-reveal legend aligned with player POV", () => {
    const whitePov = buildQuickPlayLegendEntries({
      revealMode: false,
      masterColor: "white",
      opponentColor: "black",
      masterName: "Capablanca",
      opponentName: "Lasker",
      youLabel: "You",
      stockfishLabel: "Stockfish",
    });
    expect(whitePov).toEqual([
      { color: "black", label: "Stockfish" },
      { color: "white", label: "You" },
    ]);

    const blackPov = buildQuickPlayLegendEntries({
      revealMode: false,
      masterColor: "black",
      opponentColor: "white",
      masterName: "Capablanca",
      opponentName: "Lasker",
      youLabel: "You",
      stockfishLabel: "Stockfish",
    });
    expect(blackPov).toEqual([
      { color: "white", label: "Stockfish" },
      { color: "black", label: "You" },
    ]);
  });

  it("keeps reveal legend on real player names", () => {
    const revealLegend = buildQuickPlayLegendEntries({
      revealMode: true,
      masterColor: "black",
      opponentColor: "white",
      masterName: "Capablanca",
      opponentName: "Lasker",
      youLabel: "You",
      stockfishLabel: "Stockfish",
    });

    expect(revealLegend).toEqual([
      { color: "white", label: "Lasker" },
      { color: "black", label: "Capablanca" },
    ]);
  });
});
