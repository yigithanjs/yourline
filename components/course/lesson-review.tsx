"use client";
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, RotateCcw, X } from "lucide-react";
import { Chess } from "chess.js";
import { type Lesson, position } from "@/lib/course/model";
import { useQuickPlayStockfish } from "@/lib/quick-play-stockfish";
import { Board } from "./board";

type Props = {
  lesson: Lesson;
  attempts: Record<number, string[]>;
  close: () => void;
};
type Line = { label: string; moves: string[] };
function gamesOf(lesson: Lesson, attempts: Props["attempts"]) {
  return lesson.scenes.flatMap((scene, index) => {
    if (scene.mode !== "play") return [];
    const lines: Line[] = [{ label: "Game", moves: scene.line }];
    const seen = new Map<string, string[]>();
    function record(moves: string[]) {
      const game = new Chess(scene.fen);
      seen.set(scene.fen, []);
      for (const move of moves) {
        game.move(move);
        seen.set(game.fen(), game.history());
      }
    }
    record(scene.line);
    const start =
      lesson.scenes
        .slice(0, index)
        .findLastIndex((item) => item.mode === "play") + 1;
    for (const step of lesson.scenes.slice(start, index)) {
      if (step.mode === "show" && step.variation && step.fen === scene.fen)
        lines.push({ label: step.label, moves: step.line });
    }
    for (const step of lesson.scenes.slice(index + 1)) {
      if (step.mode === "play") break;
      if (step.mode !== "show") continue;
      const prefix = seen.get(step.fen);
      if (!prefix) continue;
      const moves = [...prefix, ...step.line];
      record(moves);
      if (step.variation) lines.push({ label: step.label, moves });
    }
    const attempt = attempts[index];
    if (attempt?.length && attempt.join() !== scene.line.join())
      lines.push({ label: "Your line", moves: attempt });
    return [{ scene, lines, index }];
  });
}
function evaluateLine(fen: string, moves: string[]) {
  const game = new Chess(fen),
    san = [];
  for (const uci of moves.slice(0, 5)) {
    const move = game.moves({ verbose: true }).find((m) => m.lan === uci);
    if (!move) break;
    san.push(game.move(move.san).san);
  }
  return san;
}
function Engine({ fen }: { fen: string }) {
  const { analyze } = useQuickPlayStockfish();
  const [value, set] = useState<{ score: string; moves: string[] } | null>(
    null,
  );
  useEffect(() => {
    const controller = new AbortController();
    const game = new Chess(fen);
    const id = setTimeout(async () => {
      if (game.isGameOver()) {
        set({ score: game.isCheckmate() ? "Checkmate" : "Draw", moves: [] });
        return;
      }
      try {
        const result = await analyze(fen, {
          depth: 17,
          movetimeMs: 1200,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (!result.ownerMatched || !result.bestMoveUci) throw Error();
        const pv = result.multiPv[0]?.pvUci;
        const score =
          result.mateIn != null
            ? "Mate in " + Math.abs(result.mateIn)
            : result.scoreCp == null
              ? "—"
              : (result.scoreCp > 0 ? "+" : "") +
                (result.scoreCp / 100).toFixed(2);
        set({
          score,
          moves: evaluateLine(
            fen,
            pv?.[0] === result.bestMoveUci ? pv : [result.bestMoveUci],
          ),
        });
      } catch {
        if (!controller.signal.aborted)
          set({ score: "Unavailable", moves: [] });
      }
    }, 170);
    return () => {
      clearTimeout(id);
      controller.abort();
    };
  }, [analyze, fen]);
  return (
    <div className="reviewEngine" role="status">
      <span>Stockfish</span>
      <strong>{value?.score ?? "…"}</strong>
      <span>{value?.moves.join(" ")}</span>
    </div>
  );
}
export function LessonReview({ lesson, attempts, close }: Props) {
  const games = useMemo(() => gamesOf(lesson, attempts), [lesson, attempts]);
  const final = lesson.scenes.at(-1)!;
  const finalFen = position(final.fen, final.line).fen();
  const lastGame = games.length - 1;
  const lastLine = games[lastGame].lines.findIndex(
    (l) => position(games[lastGame].scene.fen, l.moves).fen() === finalFen,
  );
  const [game, pick] = useState(lastGame),
    [choice, select] = useState(Math.max(0, lastLine));
  const { scene, lines } = games[game],
    source = lines[choice].moves;
  const [custom, edit] = useState<string[] | null>(null);
  const moves = custom ?? source;
  const [ply, seek] = useState(lastLine < 0 ? 0 : source.length);
  const board = position(scene.fen, moves.slice(0, ply)),
    last = board.history({ verbose: true }).at(-1);
  const history = position(scene.fen, moves).history({ verbose: true });
  function change(g: number, c: number) {
    pick(g);
    select(c);
    edit(null);
    seek(0);
  }
  return (
    <div className="course review">
      <header>
        <button aria-label="Leave lesson" onClick={close}>
          <X />
        </button>
        <span>{lesson.title}</span>
      </header>
      <div className="courseStage">
        <Board
          side={scene.side}
          marks={[]}
          fen={board.fen()}
          last={last && last.from + last.to}
          onMove={
            board.isGameOver()
              ? undefined
              : (san) => {
                  if (moves[ply] !== san) edit([...moves.slice(0, ply), san]);
                  seek(ply + 1);
                }
          }
        />
        <section className="scoreSheet">
          <div className="reviewTabs">
            {games.map(({ scene, index }, i) => (
              <button
                key={index}
                aria-pressed={game === i}
                onClick={() => change(i, 0)}
              >
                {scene.label.split("·")[0].trim()}
              </button>
            ))}
          </div>
          <select
            aria-label="Line"
            value={choice}
            onChange={(e) => change(game, Number(e.target.value))}
          >
            {lines.map((l, i) => (
              <option value={i} key={i}>
                {l.label}
              </option>
            ))}
          </select>
          <div className="reviewMoves">
            {history.map((m, i) => (
              <button
                key={i}
                aria-current={i + 1 === ply}
                onClick={() => seek(i + 1)}
              >
                {(m.color === "w" || i === 0) && (
                  <small>
                    {m.before.split(" ")[5]}
                    {m.color === "w" ? "." : "…"}
                  </small>
                )}
                {m.san}
              </button>
            ))}
          </div>
          <div className="reviewNav">
            <button
              aria-label="Previous move"
              disabled={!ply}
              onClick={() => seek(ply - 1)}
            >
              <ChevronLeft />
            </button>
            <button
              aria-label="Next move"
              disabled={ply === moves.length}
              onClick={() => seek(ply + 1)}
            >
              <ChevronRight />
            </button>
            <button onClick={() => change(game, choice)}>
              <RotateCcw /> {custom ? "Restore line" : "Start position"}
            </button>
          </div>
          <Engine key={board.fen()} fen={board.fen()} />
          <button className="go" onClick={close}>
            Back to path
          </button>
        </section>
      </div>
    </div>
  );
}
