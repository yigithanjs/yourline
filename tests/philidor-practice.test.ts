import { expect, test } from "vitest";
import { lessonStudies } from "@/lib/course/analysis";
import { validate } from "@/lib/course/model";
import {
  practiceLesson,
  practiceBoard,
  compare,
  takeaway,
} from "@/lib/course/philidor-practice";

test("the three games replay from their actual roots and illustrate the three ideas", () => {
  const { scenes } = validate(practiceLesson);
  expect(scenes.map((s) => s.line)).toEqual([
    ["c4", "b4", "b5"],
    ["Nf6", "h3", "d5", "exd5", "Nxd5"],
    ["f5", "d3", "Nf6", "exf5", "Bxf5"],
  ]);
  const first = practiceBoard(0, [...scenes[0].line, "Bb1"]);
  expect(first.get("b1")?.type).toBe("b");
  expect(first.get("c4")?.type).toBe("p");
  const second = practiceBoard(1, scenes[1].line);
  expect(second.get("f7")).toBeUndefined();
  expect(second.attackers("e3", "b")).toContain("d5");
  const third = practiceBoard(2, scenes[2].line);
  expect(third.get("e5")?.type).toBe("p");
  expect(third.get("d6")?.type).toBe("p");
  expect(third.get("f5")?.type).toBe("b");
});

test("recognize the shared plan and branch only where the student diverged", () => {
  const attempt = ["f5", "d3", "Nf6", "exf5", "Qe7"];
  expect(compare(2, attempt)).toContain("both played Nf6");
  expect(takeaway(2, attempt)).toContain("your f-pawn");
  const studies = lessonStudies(practiceLesson, { 2: attempt });
  expect(studies[1].study.rootFen).toBe(practiceLesson.scenes[1].game!.root);
  expect(Object.values(studies[2].study.variationGroups)).toMatchObject([
    { anchorPly: 11, lines: [{ studentSteps: 1, moves: [{ san: "Qe7" }] }] },
  ]);
});
