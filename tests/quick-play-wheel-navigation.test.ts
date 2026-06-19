import { describe, expect, it } from "vitest";
import {
  resolveWheelDirection,
  WHEEL_NAVIGATION_COOLDOWN_MS,
} from "@/lib/quick-play-wheel-navigation";

describe("quick play reveal wheel navigation", () => {
  it("maps wheel input to direction only", () => {
    expect(resolveWheelDirection(0)).toBe(0);
    expect(resolveWheelDirection(0.5)).toBe(1);
    expect(resolveWheelDirection(12)).toBe(1);
    expect(resolveWheelDirection(-0.5)).toBe(-1);
    expect(resolveWheelDirection(-8)).toBe(-1);
  });

  it("uses a fixed cooldown to suppress trackpad bursts", () => {
    expect(WHEEL_NAVIGATION_COOLDOWN_MS).toBe(80);
  });
});
