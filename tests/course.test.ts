import { expect, test } from "vitest";
import seed from "./fixtures/philidor-v1.json";
import {
  newLesson,
  parseOpening,
  validate,
  resolveLine,
  marksAt,
  position,
} from "@/lib/course/model";

test("a chapter opening travels with a lesson and preserves its scene numbers", () => {
  const second = newLesson("anderssen");
  expect(parseOpening(seed.intro).year).toBe(1749);
  second.scenes[0].text = "Another master.";
  const { intro } = validate({ ...second, intro: seed.intro });
  expect(intro?.frames[intro.joinAt].text).toMatch(/^When you look/);
  expect(validate({ ...second, intro }).scenes).toEqual(second.scenes);
  expect(validate(second).intro).toBeUndefined();
  expect(() =>
    validate({ ...second, intro: { ...intro, joinAt: 100 } }),
  ).toThrow(/starts past/);
  expect(() =>
    validate({
      ...second,
      intro: {
        ...intro,
        frames: [{ ...seed.intro.frames[0], times: [0] }],
        joinAt: 0,
      },
    }),
  ).toThrow(/timestamp/);
});

test("the full Philidor script and replies replay legally", () => {
  const l = validate(seed);
  expect(l.scenes.length).toBeGreaterThan(10);
  const s = l.scenes.find((x) => x.replyBook === "bruhl")!;
  expect(resolveLine(s, ["d5"])).toEqual({ kind: "reply", move: "Qxe5+" });
  expect(resolveLine(s, ["d5", "Qxe5+"]).kind).toBe("branch");
  expect(resolveLine(s, s.line).kind).toBe("match");
  expect(resolveLine(s, ["a6"]).kind).toBe("other");
  expect(position(s.fen, s.line).get("d6")?.type).toBe("b");
  const cues = l.scenes[1].cues;
  expect(marksAt(cues, 2)[0].orig).toBe("d4");
  expect(marksAt(cues, 23)[0]).toEqual({ orig: "e2", dest:"e8", brush: "red" });
  expect(s.reactions?.blunder.audio).toBeTruthy();
  l.scenes[2].moveWords=[1,2,2,3];
  expect(()=>validate(l)).toThrow(/successive word/);
});
test("a second master uses identical rules and rejects conflicting alternatives", () => {
  const l = newLesson("anderssen"),
    s = l.scenes[0];
  s.mode = "play";
  s.line = ["e4", "e5", "Nf3"];
  expect(validate(l)).toEqual(l);
  s.branches.push({
    text: "Alternative",
    audio: "",
    times: [],
    cues: [],
    line: ["e4", "c5"],
    retry: true,
  });
  expect(() => validate(l)).toThrow(/student move/);
  s.branches[0].line = ["d4", "d5"];
  expect(resolveLine(validate(l).scenes[0], ["d4"])).toEqual({
    kind: "reply",
    move: "d5",
  });
  s.line = ["e5"];
  expect(() => validate(l)).toThrow(/Scene 1/);
});
test("only internal audio paths and typed drawings are accepted", () => {
  const l = newLesson("morphy");
  l.scenes[0].text = "Intro";
  expect(() => validate({ ...l, id: "../bad" })).toThrow();
  l.scenes[0].audio = "https://example.org/voice.mp3";
  expect(() => validate(l)).toThrow();
  l.scenes[0].audio = "";
  l.scenes[0].cues = [{ word: 0, marks: [{ orig: "a9", brush: "red" }] }];
  expect(() => validate(l)).toThrow();
});

import { gradeMove } from "@/lib/course/verdict";
test("course grading respects side to move and missing analysis", () => {
  expect(gradeMove("black", 0, 0)).toBe("okay");
  expect(gradeMove("black", 0, 70)).toBe("inaccuracy");
  expect(gradeMove("black", 0, 130)).toBe("mistake");
  expect(gradeMove("black", 0, 240)).toBe("blunder");
  expect(gradeMove("white", 0, 240)).toBe("okay");
  expect(gradeMove("white", 0, -240)).toBe("blunder");
  expect(gradeMove("black", null, 0)).toBeNull();
});
