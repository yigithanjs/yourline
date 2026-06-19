import { describe, expect, it } from "vitest";
import {
  defaultAnalysisEngineSettings,
  resolveAnalysisEngineSettings,
  sanitizeAnalysisEngineSettings,
} from "@/lib/analysis-engine-settings";
import { resolveIsMobileAnalysisProfile } from "@/lib/analysis-device-profile";

describe("analysis engine settings", () => {
  it("uses fast defaults on every device", () => {
    expect(resolveAnalysisEngineSettings(defaultAnalysisEngineSettings, true)).toMatchObject({
      profile: "fast",
      depth: 10,
      moveTimeMs: 250,
      multiPv: 1,
      computerReviewDepth: 14,
    });

    expect(resolveAnalysisEngineSettings(defaultAnalysisEngineSettings, false)).toMatchObject({
      profile: "fast",
      depth: 10,
      moveTimeMs: 250,
      multiPv: 1,
      computerReviewDepth: 14,
    });
  });

  it("detects phone-like devices as mobile analysis profiles", () => {
    const matchMedia = (query: string) => ({
      matches:
        query === "(max-width: 767px)" ||
        query === "(max-width: 900px)" ||
        query === "(pointer: coarse)",
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    });
    const win = {
      matchMedia,
      navigator: {
        hardwareConcurrency: 8,
      },
    } as unknown as Window;

    expect(resolveIsMobileAnalysisProfile(win)).toBe(true);
    expect(resolveAnalysisEngineSettings(defaultAnalysisEngineSettings, true).profile).toBe(
      "fast",
    );
  });

  it("migrates legacy auto settings to fast", () => {
    const sanitized = sanitizeAnalysisEngineSettings({ profile: "auto" });

    expect(sanitized).toMatchObject({
      profile: "fast",
      depth: 10,
      moveTimeMs: 250,
      computerReviewDepth: 14,
    });
  });

  it("preserves deep profile values independent of device", () => {
    expect(
      resolveAnalysisEngineSettings(
        sanitizeAnalysisEngineSettings({ profile: "deep" }),
        true,
      ),
    ).toMatchObject({
      profile: "deep",
      depth: 18,
      moveTimeMs: 900,
      multiPv: 3,
      computerReviewDepth: 20,
    });
  });

  it("sanitizes custom raw values into safe Stockfish bounds", () => {
    const sanitized = sanitizeAnalysisEngineSettings({
      profile: "custom",
      depth: 99,
      moveTimeMs: 10,
      computerReviewDepth: 1,
      computerReviewTimeoutMs: 999,
    });

    expect(sanitized).toMatchObject({
      profile: "custom",
      depth: 30,
      moveTimeMs: 250,
      computerReviewDepth: 12,
      computerReviewTimeoutMs: 3000,
    });
    expect(sanitized).not.toHaveProperty("multiPv");
    expect(resolveAnalysisEngineSettings(sanitized, false).multiPv).toBe(2);
  });
});
