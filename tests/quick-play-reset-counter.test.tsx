import { describe, expect, it } from "vitest";
import {
  consumeResetChance,
  getInitialResetsRemaining,
  QUICK_PLAY_MAX_RESETS,
} from "@/lib/quick-play-reset-counter";

describe("quick play reset counter", () => {
  it("starts at 3", () => {
    expect(QUICK_PLAY_MAX_RESETS).toBe(3);
    expect(getInitialResetsRemaining()).toBe(3);
  });

  it("decrements by one per reset until zero", () => {
    let remaining = getInitialResetsRemaining();
    remaining = consumeResetChance(remaining);
    expect(remaining).toBe(2);
    remaining = consumeResetChance(remaining);
    expect(remaining).toBe(1);
    remaining = consumeResetChance(remaining);
    expect(remaining).toBe(0);
  });

  it("stays at zero once exhausted (button disabled behavior)", () => {
    expect(consumeResetChance(0)).toBe(0);
    expect(consumeResetChance(-2)).toBe(0);
  });

  it("resets back to 3 on a new puzzle", () => {
    let remaining = 0;
    remaining = getInitialResetsRemaining();
    expect(remaining).toBe(3);
  });
});

