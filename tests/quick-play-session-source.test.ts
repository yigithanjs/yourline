import { describe, expect, it } from "vitest";
import {
  buildLessonRestartHref,
  resolveLessonRestartId,
  type QuickPlaySessionSource,
} from "@/lib/quick-play-session-source";

describe("quick play session source helpers", () => {
  it("builds lesson restart hrefs with an incremented cycle", () => {
    expect(
      buildLessonRestartHref({
        lessonId: "lesson-42",
        currentHref: "https://yourline.app/train/lesson/lesson-42?cycle=2&foo=bar",
      }),
    ).toBe("/train/lesson/lesson-42?cycle=3&foo=bar");
  });

  it("falls back to cycle 1 without a current href", () => {
    expect(buildLessonRestartHref({ lessonId: "lesson-99" })).toBe(
      "/train/lesson/lesson-99?cycle=1",
    );
  });

  it("resolves lesson restart ids from direct and encoded lesson sources", () => {
    const directLesson: QuickPlaySessionSource = {
      mode: "set",
      lessonId: "lesson-direct",
    };
    const legacySet: QuickPlaySessionSource = {
      mode: "set",
      setId: "lesson:lesson-legacy",
    };
    const trainingPathSet: QuickPlaySessionSource = {
      mode: "set",
      setId: "tp-lesson-training-path",
    };

    expect(resolveLessonRestartId(directLesson)).toBe("lesson-direct");
    expect(resolveLessonRestartId(legacySet)).toBe("lesson-legacy");
    expect(resolveLessonRestartId(trainingPathSet)).toBe("lesson-training-path");
    expect(resolveLessonRestartId({ mode: "focus", setId: "fix-pack" })).toBeNull();
  });
});
