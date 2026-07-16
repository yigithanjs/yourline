import { describe, expect, it } from "vitest";

import { parsePositionFilters } from "@/lib/position-filters";

describe("position filter parsing", () => {
  it("normalizes supported filters and removes duplicate list entries", () => {
    expect(
      parsePositionFilters({
        difficulty: { min: 2, max: 5 },
        masterNameIn: [" Carlsen ", "Carlsen"],
        phase: "middlegame",
        tagsOverlap: ["attack"],
      }),
    ).toEqual({
      difficulty: { min: 2, max: 5 },
      masterNameIn: ["Carlsen"],
      phase: "middlegame",
      tagsOverlap: ["attack"],
    });
  });

  it("rejects unknown keys, inverted ranges, and oversized lists", () => {
    expect(parsePositionFilters({ unexpected: true })).toBeNull();
    expect(parsePositionFilters({ year: { min: 2025, max: 1990 } })).toBeNull();
    expect(
      parsePositionFilters({ masterNameIn: Array.from({ length: 51 }, (_, index) => `${index}`) }),
    ).toBeNull();
  });
});
