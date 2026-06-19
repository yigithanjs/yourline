import { describe, expect, it } from "vitest";
import { mateToPseudoCp, parseEngineScoreLine } from "@/lib/engine-score";

describe("engine score parsing", () => {
  it("parses cp lines directly", () => {
    const parsed = parseEngineScoreLine("info depth 18 score cp 34 pv e2e4");
    expect(parsed).not.toBeNull();
    expect(parsed?.source).toBe("cp");
    expect(parsed?.normalizedCp).toBe(34);
  });

  it("maps mate lines to bounded pseudo cp", () => {
    const plus = parseEngineScoreLine("info depth 19 score mate 2 pv e2e4");
    const minus = parseEngineScoreLine("info depth 19 score mate -3 pv e7e5");
    expect(plus?.source).toBe("mate");
    expect(minus?.source).toBe("mate");
    expect(plus?.normalizedCp).toBe(mateToPseudoCp(2));
    expect(minus?.normalizedCp).toBe(mateToPseudoCp(-3));
    expect(Math.abs(plus?.normalizedCp ?? 0)).toBeLessThan(3000);
    expect(Math.abs(minus?.normalizedCp ?? 0)).toBeLessThan(3000);
  });

  it("captures multipv, depth, and pv first move from a single parse", () => {
    const parsed = parseEngineScoreLine("info depth 22 multipv 2 score cp -41 pv g8f6 d2d4");
    expect(parsed).not.toBeNull();
    expect(parsed?.depth).toBe(22);
    expect(parsed?.multiPv).toBe(2);
    expect(parsed?.pvFirstMoveUci).toBe("g8f6");
    expect(parsed?.normalizedCp).toBe(-41);
  });

  it("captures Crazyhouse drops from the principal variation", () => {
    const parsed = parseEngineScoreLine("info depth 5 score cp 82 pv P@f7 e8f7");

    expect(parsed?.depth).toBe(5);
    expect(parsed?.pvUci[0]).toBe("p@f7");
  });
});
