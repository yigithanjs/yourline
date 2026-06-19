import { describe, expect, it } from "vitest";
import { countCanonicalMasterReplayPlies } from "@/lib/quick-play-master-reference";

describe("countCanonicalMasterReplayPlies", () => {
  it("counts plies until white has made the required number of moves", () => {
    const replayPlies = countCanonicalMasterReplayPlies({
      baseFen: "rn1qkbnr/pppb1ppp/3pp3/8/3PP3/2N2N2/PPP2PPP/R1BQKB1R w KQkq - 2 4",
      masterLineUci: ["f1d3", "g8f6", "e1g1", "f8e7", "d1e2"],
      playerColor: "white",
      requiredUserMoves: 2,
    });

    expect(replayPlies).toBe(3);
  });

  it("counts plies until black has made the required number of moves", () => {
    const replayPlies = countCanonicalMasterReplayPlies({
      baseFen: "r1bqkbnr/pppp1ppp/2n5/4p3/3PP3/5N2/PPP2PPP/RNBQKB1R b KQkq - 2 3",
      masterLineUci: ["e5d4", "f3d4", "g8f6", "b1c3", "f8b4"],
      playerColor: "black",
      requiredUserMoves: 2,
    });

    expect(replayPlies).toBe(3);
  });

  it("returns the full valid prefix when the master line ends first", () => {
    const replayPlies = countCanonicalMasterReplayPlies({
      baseFen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
      masterLineUci: ["c7c5"],
      playerColor: "black",
      requiredUserMoves: 3,
    });

    expect(replayPlies).toBe(1);
  });

  it("fails closed on invalid base fen", () => {
    const replayPlies = countCanonicalMasterReplayPlies({
      baseFen: "invalid fen",
      masterLineUci: ["e2e4", "e7e5"],
      playerColor: "white",
      requiredUserMoves: 1,
    });

    expect(replayPlies).toBe(0);
  });

  it("stops at the valid prefix when a later UCI move is malformed", () => {
    const replayPlies = countCanonicalMasterReplayPlies({
      baseFen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
      masterLineUci: ["c7c5", "badmove", "g1f3"],
      playerColor: "black",
      requiredUserMoves: 2,
    });

    expect(replayPlies).toBe(1);
  });
});
