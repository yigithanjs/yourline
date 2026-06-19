import { describe, expect, it } from "vitest";
import { shouldFinalizeWithoutOpponentReply } from "@/lib/quick-play-move-flow";

describe("quick play move flow", () => {
  it("finalizes immediately when the user reaches the target move count", () => {
    expect(
      shouldFinalizeWithoutOpponentReply({
        isPlayerToMove: false,
        userMoveCount: 4,
        requiredUserMoves: 4,
        isGameOver: false,
      }),
    ).toBe(true);
  });

  it("keeps the opponent reply while more user moves are still required", () => {
    expect(
      shouldFinalizeWithoutOpponentReply({
        isPlayerToMove: false,
        userMoveCount: 3,
        requiredUserMoves: 4,
        isGameOver: false,
      }),
    ).toBe(false);
  });

  it("leaves game-over handling to the terminal summary path", () => {
    expect(
      shouldFinalizeWithoutOpponentReply({
        isPlayerToMove: false,
        userMoveCount: 4,
        requiredUserMoves: 4,
        isGameOver: true,
      }),
    ).toBe(false);
  });
});
