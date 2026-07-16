import { describe, expect, it } from "vitest";

import {
  __testing__,
  MARKETING_CONSENT_VERSION,
  recordActivationMilestone,
  recordLocalMarketingConsent,
} from "@/lib/activation-milestones";

describe("compact activation state", () => {
  it("stores only the first timestamp for each milestone", () => {
    expect(recordActivationMilestone("signup_started", 1_000)).toBe(true);
    expect(recordActivationMilestone("signup_started", 2_000)).toBe(false);
    expect(recordActivationMilestone("position_completed", 3_000)).toBe(true);

    expect(__testing__.readLocalActivationState()).toMatchObject({
      milestones: { position_completed: 3_000, signup_started: 1_000 },
      version: 1,
    });
  });

  it("stores the current marketing consent text version", () => {
    recordLocalMarketingConsent(true, "email_signup", 4_000);

    expect(__testing__.readLocalActivationState().marketingConsent).toEqual({
      capturedAt: 4_000,
      consented: true,
      source: "email_signup",
      version: MARKETING_CONSENT_VERSION,
    });
  });

  it("does not share milestone objects between invalid parsed states", () => {
    const first = __testing__.parseState(null);
    first.milestones.signup_started = 5_000;
    const second = __testing__.parseState(null);

    expect(second.milestones).toEqual({});
  });
});
