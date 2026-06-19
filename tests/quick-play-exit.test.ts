import { describe, expect, it } from "vitest";
import {
  isFinalRevealExit,
  LESSON_EXIT_CONFIRMATION_MESSAGE,
  shouldConfirmLessonExit,
} from "@/lib/quick-play-exit";

describe("quick play exit helpers", () => {
  it("keeps the lesson-exit warning copy explicit", () => {
    expect(LESSON_EXIT_CONFIRMATION_MESSAGE).toBe(
      "Leaving this lesson will reset your current attempt and start a new set next time. Continue?",
    );
  });

  it("detects final-reveal exits only on the last reveal position", () => {
    expect(isFinalRevealExit({ phase: "reveal", index: 2, positionsLength: 3 })).toBe(true);
    expect(isFinalRevealExit({ phase: "reveal", index: 1, positionsLength: 3 })).toBe(false);
    expect(isFinalRevealExit({ phase: "summary", index: 2, positionsLength: 3 })).toBe(false);
  });

  it("requires confirmation only for active lesson sessions", () => {
    expect(shouldConfirmLessonExit({ lessonId: "lesson-1", phase: "play" })).toBe(true);
    expect(shouldConfirmLessonExit({ lessonId: "lesson-1", phase: "done" })).toBe(false);
    expect(shouldConfirmLessonExit({ lessonId: null, phase: "play" })).toBe(false);
  });
});
