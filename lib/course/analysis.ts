import { Chess, DEFAULT_POSITION } from "chess.js";
import type { Lesson } from "./model";
import type {
  AnalysisMove,
  AnalysisCursorState,
  AnalysisVariationGroup,
} from "@/lib/analysis-board-storage";
import { analysisBoardAnchorKey } from "@/lib/analysis-board-notation";

export type Study = {
  title: string;
  rootFen: string;
  mainlineMoves: AnalysisMove[];
  variationGroups: Record<string, AnalysisVariationGroup>;
  cursor: AnalysisCursorState;
  orientation: "black" | "white";
  headers: Record<string, string>;
  annotations: Record<string, string>;
  engineEnabled: boolean;
};
export function lessonStudies(
  lesson: Lesson,
  attempts: Record<number, string[]>,
) {
  return lesson.scenes.flatMap((scene, index) => {
    if (scene.mode !== "play") return [];
    const rootFen = scene.game ? scene.game.root ?? DEFAULT_POSITION : scene.fen;
    const start = scene.game?.startPly ?? 0;
    const main = scene.game?.moves ?? scene.line;
    const principal = main.slice(start);
    const base = scene.label.split("·")[0].trim();
    const paths = new Map<string, string[]>();
    function record(fen: string, moves: string[], prefix: string[]) {
      const game = new Chess(fen);
      const result: AnalysisMove[] = [];
      paths.set(fen, prefix);
      for (const san of moves) {
        const { from, to, promotion } = game.move(san);
        result.push({ san, from, to, promotion: promotion ?? null });
        paths.set(game.fen(), [...prefix, ...moves.slice(0, result.length)]);
      }
      return result;
    }
    const mainlineMoves = record(rootFen, main, []);
    paths.clear();
    record(scene.fen, scene.line, []);
    const variationGroups: Study["variationGroups"] = {};
    let cursor: AnalysisCursorState = { kind: "mainline", ply: start };
    function add(moves: string[], student = false, focus = false) {
      const split = moves.findIndex((m, i) => principal[i] !== m);
      if (split === -1) {
        if (focus) cursor = { kind: "mainline", ply: start + moves.length };
        return;
      }
      const anchorPly = start + split,
        key = analysisBoardAnchorKey(anchorPly);
      const group = (variationGroups[key] ??= { anchorPly, lines: [] });
      const tail = moves.slice(split);
      let line = group.lines.find(
        (l) =>
          tail.length <= l.moves.length &&
          tail.every((m, j) => m === l.moves[j].san),
      );
      if (!line) {
        const game = new Chess(scene.fen);
        for (const san of moves.slice(0, split)) game.move(san);
        const data = tail.map((san) => {
          const { from, to, promotion } = game.move(san);
          return { from, to, promotion: promotion ?? null, san };
        });
        line = {
          id: "lesson-" + index + "-" + anchorPly + "-" + group.lines.length,
          moves: data,
          studentSteps: student ? tail.length : undefined,
        };
        group.lines.push(line);
      }
      if (focus)
        cursor = {
          kind: "variation",
          anchorPly,
          lineId: line.id,
          step: tail.length,
        };
    }
    if (attempts[index]?.length) add(attempts[index], true);
    const from =
      lesson.scenes.slice(0, index).findLastIndex((s) => s.mode === "play") + 1;
    for (let i = from; i < lesson.scenes.length; i++) {
      const step = lesson.scenes[i];
      if (i > index && step.mode === "play") break;
      if (step.mode === "show" && paths.has(step.fen)) {
        const prefix = paths.get(step.fen)!;
        record(step.fen, step.line, prefix);
        add([...prefix, ...step.line]);
      }
      if (i === lesson.scenes.length - 1 && paths.has(step.fen))
        add([...paths.get(step.fen)!, ...step.line], false, true);
    }
    const headers = scene.game?.headers ?? {};
    const title = headers.White
      ? [base, headers.Black?.split(" ").at(-1)].join(" – ")
      : base;
    const study: Study = {
      title,
      rootFen,
      mainlineMoves,
      variationGroups,
      cursor,
      orientation: scene.side,
      headers,
      annotations: {},
      engineEnabled: true,
    };
    return [{ base, study, start }];
  });
}
