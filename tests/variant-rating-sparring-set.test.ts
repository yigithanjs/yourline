// @vitest-environment node

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { isVariantDropMove } from "@/lib/variants/variant-move";
import {
  ATOMIC_RATING_SPARRING_CONFIG,
  CRAZYHOUSE_RATING_SPARRING_CONFIG,
  CRAZYHOUSE_TREND_SCORING_POLICY,
} from "@/lib/variants/variant-rating-sparring-config";
import { buildVariantRatingSparringSet } from "@/lib/variants/variant-rating-sparring-set";

const crazyhousePgn = readFileSync(
  path.join(process.cwd(), "tests/fixtures/rating-sparring-crazyhouse.pgn"),
  "utf8",
);
const wasmBinary = readFileSync(
  path.join(process.cwd(), "node_modules/ffish-es6/ffish.wasm"),
);

describe("shared variant Rating Sparring set builder", () => {
  it("defines explicit capabilities for Atomic and Crazyhouse", () => {
    expect(ATOMIC_RATING_SPARRING_CONFIG.capabilities).toMatchObject({
      drops: false,
      explosionAnimation: true,
      explosionSound: true,
      pockets: false,
    });
    expect(CRAZYHOUSE_RATING_SPARRING_CONFIG.capabilities).toMatchObject({
      drops: true,
      explosionAnimation: false,
      explosionSound: false,
      pockets: true,
    });
    expect(ATOMIC_RATING_SPARRING_CONFIG.reviewAnalysisDepth).toBe(12);
    expect(ATOMIC_RATING_SPARRING_CONFIG.scoring.mode).toBe("unscored");
    expect(CRAZYHOUSE_RATING_SPARRING_CONFIG.reviewAnalysisDepth).toBe(14);
    expect(CRAZYHOUSE_RATING_SPARRING_CONFIG.scoring.mode).toBe("unscored");
    expect(CRAZYHOUSE_TREND_SCORING_POLICY.scoringDepth).toBe(10);
    expect(CRAZYHOUSE_TREND_SCORING_POLICY.verificationDepth).toBe(12);
  });

  it("builds a Crazyhouse set through the shared replay and moment-selection path", async () => {
    const metadata = {
      black: "CrazyhouseFixtureBlack",
      trainSide: "white" as const,
      variant: "crazyhouse" as const,
      white: "CrazyhouseFixtureWhite",
    };
    const set = await buildVariantRatingSparringSet({
      config: CRAZYHOUSE_RATING_SPARRING_CONFIG,
      metadata,
      pgn: crazyhousePgn,
      random: () => 0,
      wasmBinary,
    });

    expect(set.id).toMatch(/^crazyhouse-rating-sparring-/);
    expect(set.title).toBe("Crazyhouse: CrazyhouseFixtureWhite vs CrazyhouseFixtureBlack");
    expect(set.metadata).toBe(metadata);
    expect(set.moments).toHaveLength(4);
    expect(set.moments.every((moment) => moment.ply >= 12)).toBe(true);
    for (let index = 1; index < set.moments.length; index += 1) {
      expect(set.moments[index].ply - set.moments[index - 1].ply).toBeGreaterThanOrEqual(4);
    }
    expect(set.fullGameMoves.some(isVariantDropMove)).toBe(true);
    expect(set.fullGameFens).toHaveLength(set.fullGameMoves.length + 1);
  });
});
