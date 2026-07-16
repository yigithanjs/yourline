import { describe, expect, it } from "vitest";
import {
  POSITION_GAMEPLAY_COLUMNS,
  POSITION_GUESS_THE_MOVE_COLUMNS,
  POSITION_ID_COLUMNS,
  POSITION_REVEAL_COLUMNS,
} from "@/lib/position-projections";

describe("position projections", () => {
  it("keeps unrevealed gameplay payloads free of source-game context", () => {
    const gameplayColumns = POSITION_GAMEPLAY_COLUMNS.split(",").map((column) => column.trim());

    expect(gameplayColumns).toContain("id");
    expect(gameplayColumns).toContain("fen");
    expect(gameplayColumns).toContain("master_line");
    expect(gameplayColumns).not.toContain("full_game_pgn");
    expect(gameplayColumns).not.toContain("position_context");
    expect(gameplayColumns).not.toContain("conclusion");
  });

  it("includes full-game PGN only for traditional guess-the-move lessons", () => {
    const lessonColumns = POSITION_GUESS_THE_MOVE_COLUMNS.split(",").map((column) =>
      column.trim(),
    );

    expect(lessonColumns).toContain("full_game_pgn");
  });

  it("keeps reveal payload focused on full-game context", () => {
    const revealColumns = POSITION_REVEAL_COLUMNS.split(",").map((column) => column.trim());

    expect(POSITION_ID_COLUMNS).toBe("id");
    expect(revealColumns).toContain("id");
    expect(revealColumns).toContain("full_game_pgn");
    expect(revealColumns).toContain("event");
    expect(revealColumns).toContain("master_name");
  });
});
