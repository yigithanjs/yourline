import { describe, expect, it } from "vitest";
import {
  buildLegacyTrainSetLessonHref,
  LEGACY_TRAIN_SET_FALLBACK_HREF,
  parseLessonIdFromLegacySetId,
} from "@/lib/train-legacy-set-route";

describe("train set route cache-components guard", () => {
  it("keeps legacy set route as a redirect compatibility shell", () => {
    expect(parseLessonIdFromLegacySetId("tp-lesson-a")).toBe("lesson-a");
    expect(parseLessonIdFromLegacySetId(" lesson:lesson-b ")).toBe("lesson-b");
    expect(parseLessonIdFromLegacySetId("tp-")).toBeNull();
    expect(parseLessonIdFromLegacySetId("set-lesson-a")).toBeNull();
    expect(buildLegacyTrainSetLessonHref("lesson-a")).toBe(
      "/train/lesson/lesson-a",
    );
    expect(LEGACY_TRAIN_SET_FALLBACK_HREF).toBe("/dashboard");
  });
});
