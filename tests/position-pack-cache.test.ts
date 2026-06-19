import { describe, expect, it } from "vitest";
import type { PositionRow } from "@/lib/position-row";
import { resolveOrderedExactItemsById } from "@/lib/exact-id-set";

function makePosition(id: string): PositionRow {
  return {
    id,
    fen: "8/8/8/8/8/8/8/K6k w - - 0 1",
    position_context: null,
    starting_eval: 0,
    year: null,
    event: null,
    difficulty: 1,
    tags: null,
    opponent_name: null,
    master_name: null,
    master_title: null,
    player_color: "white",
    phase: "middlegame",
    result: null,
    opening_eco: null,
    opening_name: null,
    master_line: [],
    full_game_pgn: null,
    conclusion: null,
  };
}

describe("position pack exact-id resolution", () => {
  it("returns positions in requested order", () => {
    const resolved = resolveOrderedExactItemsById(
      ["morphy", "steinitz", "lasker"],
      [makePosition("steinitz"), makePosition("lasker"), makePosition("morphy")],
    );

    expect(resolved.map((position) => position.id)).toEqual(["morphy", "steinitz", "lasker"]);
  });

  it("fails closed when any requested id is missing", () => {
    const resolved = resolveOrderedExactItemsById(
      ["morphy", "steinitz", "lasker"],
      [makePosition("steinitz"), makePosition("morphy")],
    );

    expect(resolved).toEqual([]);
  });
});
