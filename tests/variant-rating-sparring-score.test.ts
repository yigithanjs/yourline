import { describe, expect, it } from "vitest";

import { scoreVariantMove } from "@/lib/variants/variant-rating-sparring-score";

describe("variant Rating Sparring scoring", () => {
  it("gives a confirmed Fairy best move full move accuracy", () => {
    expect(
      scoreVariantMove({
        bestMoveUci: "n@f7",
        childScoreCp: -1200,
        playedMoveUci: "N@f7",
        startingScoreCp: 2400,
      }).accuracy,
    ).toBe(100);
  });
});
