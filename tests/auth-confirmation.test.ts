import { describe, expect, it } from "vitest";
import {
  classifyConfirmationError,
  getConfirmationErrorDetails,
} from "@/lib/auth-confirmation";

describe("confirmation error handling", () => {
  it("recognizes expired Supabase OTP links", () => {
    expect(classifyConfirmationError("otp_expired", "Email link is invalid"))
      .toBe("confirmation_expired");
  });

  it("recognizes incomplete and invalid confirmation links", () => {
    expect(classifyConfirmationError("No token hash or type"))
      .toBe("confirmation_invalid");
    expect(classifyConfirmationError("access_denied"))
      .toBe("confirmation_invalid");
  });

  it("uses a generic message for unknown failures", () => {
    const details = getConfirmationErrorDetails("service unavailable");
    expect(details.code).toBe("confirmation_failed");
    expect(details.description).not.toContain("service unavailable");
  });
});
