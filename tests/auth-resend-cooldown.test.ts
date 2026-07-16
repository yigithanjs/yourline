import { describe, expect, it } from "vitest";
import {
  getRemainingResendCooldownSeconds,
  SIGNUP_RESEND_COOLDOWN_MS,
} from "@/lib/auth-resend-cooldown";

describe("getRemainingResendCooldownSeconds", () => {
  it("starts at the configured cooldown", () => {
    const now = 10_000;
    expect(
      getRemainingResendCooldownSeconds(now + SIGNUP_RESEND_COOLDOWN_MS, now),
    ).toBe(60);
  });

  it("rounds partial seconds up", () => {
    expect(getRemainingResendCooldownSeconds(10_001, 10_000)).toBe(1);
  });

  it("returns zero for expired or invalid timestamps", () => {
    expect(getRemainingResendCooldownSeconds(10_000, 10_000)).toBe(0);
    expect(getRemainingResendCooldownSeconds(9_000, 10_000)).toBe(0);
    expect(getRemainingResendCooldownSeconds(Number.NaN, 10_000)).toBe(0);
  });
});
