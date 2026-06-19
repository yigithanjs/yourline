import { describe, expect, it } from "vitest";
import {
  defaultMasteryPathConnectorStyle,
  defaultMasteryPathContainerBackgroundVisible,
  sanitizeMasteryPathConnectorStyle,
  sanitizeMasteryPathContainerBackgroundVisible,
} from "@/lib/mastery-path-display";

describe("mastery path display defaults", () => {
  it("defaults connector style to standard", () => {
    expect(defaultMasteryPathConnectorStyle).toBe("standard");
  });

  it("defaults path container background visibility to on", () => {
    expect(defaultMasteryPathContainerBackgroundVisible).toBe(true);
  });

  it("sanitizes all connector values back to standard", () => {
    expect(sanitizeMasteryPathConnectorStyle("wavy")).toBe("standard");
    expect(sanitizeMasteryPathConnectorStyle("curved")).toBe("standard");
    expect(sanitizeMasteryPathConnectorStyle(null)).toBe("standard");
  });

  it("always keeps the container background visible", () => {
    expect(sanitizeMasteryPathContainerBackgroundVisible("0")).toBe(true);
    expect(sanitizeMasteryPathContainerBackgroundVisible("1")).toBe(true);
    expect(sanitizeMasteryPathContainerBackgroundVisible(null)).toBe(true);
  });
});
