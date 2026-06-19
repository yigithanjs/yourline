import { describe, expect, it } from "vitest";
import { buildTimelinePoints } from "@/components/dashboard/accuracy-timeline-card";
import type { TrainingSessionEntry } from "@/lib/training-session-storage";

function makeSession(id: string, createdAt: number, setAccuracy: number): TrainingSessionEntry {
  return {
    id,
    createdAt,
    mode: "set",
    setId: "demo",
    setTitle: "Demo set",
    setAccuracy,
    completedPuzzles: 8,
    topCriticalCount: 1,
    focus: null,
    openingStats: [],
  };
}

describe("buildTimelinePoints", () => {
  it("centers points when all values are identical", () => {
    const points = buildTimelinePoints([
      makeSession("a", 1, 72),
      makeSession("b", 2, 72),
      makeSession("c", 3, 72),
    ]);
    expect(points).toHaveLength(3);
    points.forEach((point) => {
      expect(point.y).toBe(0.5);
    });
  });

  it("uses absolute percentage scale for narrow ranges", () => {
    const points = buildTimelinePoints([
      makeSession("a", 1, 72),
      makeSession("b", 2, 74),
      makeSession("c", 3, 77),
    ]);
    expect(points).toHaveLength(3);
    expect(points[0]?.y).toBeCloseTo(0.28, 2);
    expect(points[2]?.y).toBeCloseTo(0.23, 2);
    expect(Math.abs((points[0]?.y ?? 0) - (points[2]?.y ?? 0))).toBeLessThan(0.08);
  });
});
