import { describe, expect, it } from "vitest";
import { classifyPositionFingerprint, computeFingerprintSessionStats } from "@/lib/position-fingerprint";
import type { QuickPlayPuzzleRecord } from "@/lib/quick-play-feedback";

describe("position fingerprinting", () => {
  it("classifies starting position as a stable mixed structure", () => {
    const fingerprint = classifyPositionFingerprint(
      "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    );
    expect(fingerprint.slug).toBe("mixed-structure");
  });

  it("builds aggregated fingerprint stats from records", () => {
    const records: QuickPlayPuzzleRecord[] = [
      {
        positionId: "a",
        puzzleIndex: 1,
        tier: "acceptable",
        startCp: 0,
        endCp: 10,
        gapVsMasterCp: null,
        puzzleAccuracy: 72,
      },
      {
        positionId: "b",
        puzzleIndex: 2,
        tier: "acceptable",
        startCp: 0,
        endCp: 10,
        gapVsMasterCp: null,
        puzzleAccuracy: 88,
      },
    ];

    const stats = computeFingerprintSessionStats({
      positions: [
        { id: "a", fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1" },
        { id: "b", fen: "rnbqkbnr/pppppppp/8/3pP3/8/8/PPP2PPP/RNBQKBNR w KQkq d6 0 3" },
      ],
      puzzleRecords: records,
    });

    expect(stats.length).toBeGreaterThan(0);
    expect(stats[0]?.count).toBeGreaterThan(0);
  });
});
