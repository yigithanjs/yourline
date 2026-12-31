"use client";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { chessgroundDests, chessgroundMove } from "chessops/compat";
import { makeFen } from "chessops/fen";
import { makePgn, ChildNode } from "chessops/pgn";
import { makeSan } from "chessops/san";
import { parseUci, parseSquare } from "chessops/util";
import { isDrop, type Move, type Role, type Color } from "chessops/types";
import {
  Chessground,
  type ChessgroundApi,
} from "@/components/chessboard/chessground-runtime";
import {
  addMove,
  indexGame,
  variantName,
  type RecordGame,
} from "@/lib/analysis-book";
import { useBoardResize } from "@/lib/board-resize";
import { useChessgroundLayoutSync } from "@/lib/chessground-layout-sync";
import { saveAnalysisSnapshot } from "@/lib/analysis-board-storage";
import { createSnapshotId } from "@/lib/chess-analysis-primitives";
import { studyComment } from "@/lib/pgn-display";
import {
  createFairyStockfishAnalysisEngine,
  type FairyRules,
} from "@/lib/variants/fairy-stockfish-runtime";
import type { VariantAnalysisResult } from "@/lib/variants/variant-runtime-types";
import { AnalysisBoardStage } from "./analysis-board-stage";
import { AnalysisBoardNotationPanel } from "./analysis-board-notation-panel";
import { AnalysisBoardNavigationControls } from "./analysis-board-navigation-controls";
import { ANALYSIS_BOARD_COPY } from "./analysis-board-client";

const roles: Role[] = ["queen", "rook", "bishop", "knight", "king"];
const labels = ANALYSIS_BOARD_COPY.en;
function useFairy(fen: string, rules: FairyRules, enabled: boolean) {
  const [result, setResult] = useState<{
    fen: string;
    score?: VariantAnalysisResult;
    failed?: boolean;
  }>();
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const signal = controller.signal;
    let release: (() => void) | undefined;
    createFairyStockfishAnalysisEngine(rules)
      .then(async (engine) => {
        if (signal.aborted) {
          engine.dispose();
          return;
        }
        release = engine.dispose;
        const score = await engine.analyze(fen, {
          signal,
          movetimeMs: 650,
          depth: 20,
        });
        if (!signal.aborted) setResult({ fen, score });
      })
      .catch(() => {
        if (!signal.aborted) setResult({ fen, failed: true });
      });
    return () => {
      controller.abort();
      release?.();
    };
  }, [fen, rules, enabled]);
  return enabled && result?.fen === fen ? result : undefined;
}

export function VariantBoard({
  chapter,
  controls,
  open,
}: {
  chapter: { game: RecordGame; point?: string; orientation?: Color };
  controls: ReactNode;
  open: (text: string, force: boolean) => boolean;
}) {
  const { game } = chapter;
  const [study, setStudy] = useState(() => indexGame(game));
  const [id, setId] = useState(chapter.point ?? study.end.id);
  const [orientation, setOrientation] = useState<Color>(
    chapter.orientation ??
      (game.headers.get("Orientation")?.toLowerCase() === "black"
        ? "black"
        : "white"),
  );
  const [engine, setEngine] = useState(false);
  const [message, setMessage] = useState("");
  const [drop, setDrop] = useState<Role>();
  const [promotion, setPromotion] = useState<Move[]>([]);
  const [edit, setEdit] = useState<{ id: string; text: string }>();
  const [input, setInput] = useState("");
  const boardShellRef = useRef<HTMLDivElement>(null),
    boardRef = useRef<HTMLDivElement>(null),
    cgRef = useRef<ChessgroundApi | null>(null),
    scrollRef = useRef<HTMLDivElement>(null);
  const resize = useBoardResize({
    enabled: true,
    boardElementRef: boardShellRef,
    workspace: true,
  });
  useChessgroundLayoutSync({ boardRef, cgRef });
  const point = study.points.get(id) ?? study.root;
  const pos = point.pos,
    fen = makeFen(pos.toSetup()),
    name = variantName(game),
    outcome = pos.outcome();
  const result = useFairy(
    fen,
    pos.rules === "chess" ? "chess960" : (pos.rules as FairyRules),
    engine && !outcome,
  );
  const score = result?.score;
  const best = score?.bestMoveUci ? parseUci(score.bestMoveUci) : undefined;
  const hint = best && pos.isLegal(best) ? best : undefined;
  const sign = pos.turn === "white" ? 1 : -1;
  const cp =
    sign *
    (score?.mateIn ? Math.sign(score.mateIn) * 10000 : (score?.scoreCp ?? 0));
  function select(next?: string) {
    if (!next) return;
    chapter.point = next;
    setId(next);
    setDrop(undefined);
    setPromotion([]);
    setMessage("");
    setEdit(undefined);
  }
  function play(move: Move) {
    const before = point.node.children.length;
    try {
      const node = addMove(point, move),
        updated = indexGame(game);
      const next = Array.from(updated.points.values()).find(
        (p) => p.node === node,
      )!;
      setStudy(updated);
      select(next.id);
    } catch (e) {
      point.node.children.length = before;
      setMessage(String(e));
      setPromotion([]);
    }
  }
  function annotate(key: string) {
    const node = study.points.get(key)?.node;
    const comments =
      node instanceof ChildNode ? node.data.comments : game.comments;
    setEdit({ id: key, text: comments?.join(" ") ?? "" });
  }
  useEffect(() => {
    const api = Chessground(boardRef.current!, {
      movable: { free: false },
      premovable: { enabled: false },
    });
    cgRef.current = api;
    return () => {
      api.destroy();
      cgRef.current = null;
    };
  }, []);
  useEffect(() => {
    const api = cgRef.current!;
    const placement = fen.split(/[ \[]/)[0].replaceAll("~", "");
    const shapes = studyComment(study.annotations[point.id]).shapes;
    if (hint) {
      const squares = chessgroundMove(hint);
      shapes.push({ orig: squares[0], dest: squares[1], brush: "blue" });
    }
    api.set({
      fen: placement,
      orientation,
      turnColor: pos.turn,
      lastMove: point.move ? chessgroundMove(point.move) : undefined,
      check: pos.isCheck() ? pos.turn : false,
      autoCastle: pos.rules !== "antichess",
      movable: {
        free: false,
        color: drop || promotion.length || outcome ? undefined : pos.turn,
        dests: chessgroundDests(pos, { chess960: name === "Chess960" }),
        events: {
          after: (from, to) => {
            const move = parseUci(from + to);
            if (move && !isDrop(move)) {
              if (pos.isLegal(move)) {
                play(move);
                return;
              }
              const options = roles
                .map((promotion) => ({ ...move, promotion }))
                .filter((m) => pos.isLegal(m));
              api.set({ fen: placement });
              setPromotion(options);
            }
          },
        },
      },
      events: {
        select: (key) => {
          const to = parseSquare(key);
          if (drop && to !== undefined && pos.isLegal({ role: drop, to }))
            play({ role: drop, to });
        },
      },
    });
    api.setAutoShapes(shapes);

    function keydown(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLElement &&
        e.target.closest("input,textarea,select,[contenteditable]")
      )
        return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        select(e.key === "ArrowLeft" ? point.parent?.id : point.next[0]?.id);
      }
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  });
  useEffect(() => {
    const container = scrollRef.current;
    const active = container?.querySelector(".active");
    if (!container || !active) return;
    const box = container.getBoundingClientRect(),
      move = active.getBoundingClientRect();
    if (move.bottom > box.bottom || move.top < box.top)
      container.scrollTop += move.top - box.top - box.height / 2;
  }, [point]);
  async function save() {
    const now = Date.now();
    try {
      await saveAnalysisSnapshot({
        id: createSnapshotId(),
        title:
          name +
          " · " +
          (point.node instanceof ChildNode ? point.node.data.san : "Start"),
        createdAt: now,
        updatedAt: now,
        headers: Object.fromEntries(game.headers),
        rootFen: study.tree.rootFen,
        mainlineMoves: [],
        variationGroups: {},
        annotations: {},
        cursor: point.cursor,
        orientation,
        engineEnabled: false,
        analysisTargetDepth: 18,
        analysisMoveTimeMs: 500,
        variantStudy: { pgn: makePgn(game), point: point.id },
      });
      window.dispatchEvent(new Event("analysis-snapshots-updated"));
      setMessage("Position saved");
    } catch {
      setMessage("Could not save this position.");
    }
  }
  const last = () => {
    let p = point;
    while (p.next.length) p = p.next[0];
    select(p.id);
  };
  return (
    <div className="analysisDesk w-full">
      <div
        className="deskGrid grid"
        style={
          { "--board-width": resize.boardShellStyle?.maxWidth } as CSSProperties
        }
      >
        <section>
          <AnalysisBoardStage
            boardShellRef={boardShellRef}
            boardRef={boardRef}
            engineEnabled={engine}
            evalBarWhitePercent={100 / (1 + Math.exp(-cp / 180))}
            checkmateEvalBarWhitePercent={null}
            showResizeHandle={resize.showResizeHandle}
            isResizing={resize.isResizing}
            onResizePointerDown={resize.onResizeHandlePointerDown}
          />
        </section>
        <aside>
          <div className="flex h-full flex-col overflow-hidden">
            <div className="variantTools">
              <button aria-pressed={engine} onClick={() => setEngine(!engine)}>
                Fairy-Stockfish
              </button>
              <span>
                {outcome
                  ? outcome.winner
                    ? outcome.winner + " wins"
                    : "Draw"
                  : engine
                    ? result?.failed
                      ? "Engine unavailable"
                      : score
                        ? (score.mateIn
                            ? "#" + sign * score.mateIn
                            : (cp / 100).toFixed(2)) +
                          " · " +
                          (hint ? makeSan(pos, hint) : "") +
                          " · Depth " +
                          score.depthReached
                        : "Analyzing…"
                    : name}
              </span>
              {pos.remainingChecks && (
                <span>
                  Checks left · White {pos.remainingChecks.white} · Black{" "}
                  {pos.remainingChecks.black}
                </span>
              )}
            </div>
            {promotion.length > 0 && (
              <div className="variantTools">
                Promote{" "}
                {promotion.map(
                  (m) =>
                    !isDrop(m) && (
                      <button key={m.promotion} onClick={() => play(m)}>
                        {m.promotion}
                      </button>
                    ),
                )}
                <button onClick={() => setPromotion([])}>Cancel</button>
              </div>
            )}
            {pos.pockets &&
              (["white", "black"] as const).map((color) => (
                <div key={color} className="variantTools">
                  {color} ·{" "}
                  {(["pawn", ...roles] as Role[]).map((role) =>
                    pos.pockets![color][role] > 0 ? (
                      <button
                        key={role}
                        disabled={color !== pos.turn || !!outcome}
                        aria-pressed={drop === role && color === pos.turn}
                        onClick={() =>
                          setDrop(drop === role ? undefined : role)
                        }
                      >
                        {role} ×{pos.pockets![color][role]}
                      </button>
                    ) : null,
                  )}
                  {drop && color === pos.turn ? "Choose a square" : ""}
                </div>
              ))}
            <AnalysisBoardNotationPanel
              labels={labels}
              notationTree={study.tree}
              notationScrollRef={scrollRef}
              cursor={point.cursor}
              annotations={study.annotations}
              computerReviewByPly={{}}
              totalMainlineMoves={Array.from(study.root.node.mainline()).length}
              computerReviewRunning={false}
              computerReviewProgress={null}
              computerReviewPercent={0}
              hasComputerReview={false}
              hideAnalysisCompleteBadge={false}
              onCancelComputerReview={() => {}}
              onDismissAnalysisComplete={() => {}}
              onOpenMainlineMove={(ply) => select("main:" + ply)}
              onOpenVariationMove={(_, line, step) =>
                select("var:" + line + ":" + step)
              }
              onOpenAnnotationPrompt={annotate}
            />
            <AnalysisBoardNavigationControls
              labels={labels}
              canJumpFirst={!!point.parent}
              canPrev={!!point.parent}
              canNext={!!point.next.length}
              canJumpLast={!!point.next.length}
              onJumpFirst={() => select(study.root.id)}
              onPrev={() => select(point.parent?.id)}
              onNext={() => select(point.next[0]?.id)}
              onJumpLast={last}
              onFlipBoard={() => {
                chapter.orientation =
                  orientation === "white" ? "black" : "white";
                setOrientation(chapter.orientation);
              }}
            />
          </div>
        </aside>
        <section className="deskTools">
          <div className="variantTools">
            <button onClick={() => annotate(point.id)}>Add annotation</button>
            <button onClick={save}>Save position</button>
            <details>
              <summary>FEN / PGN</summary>
              <textarea
                aria-label="FEN or PGN"
                value={input}
                onChange={(e) => setInput(e.target.value)}
              />
              <button onClick={() => setInput(fen)}>Show FEN</button>
              <button onClick={() => setInput(makePgn(game))}>Show PGN</button>
              <button
                onClick={() => {
                  try {
                    if (!input.trim() || !/[.\[*]/.test(input))
                      throw Error("Enter a PGN game");
                    open(input, true);
                  } catch (e) {
                    setMessage(String(e));
                  }
                }}
              >
                Apply PGN
              </button>
              <button
                onClick={() => {
                  try {
                    if (!input.trim() || /["\r\n]/.test(input))
                      throw Error("Invalid FEN");
                    open(
                      '[Variant "' + name + '"]\n[FEN "' + input + '"]\n\n*',
                      true,
                    );
                  } catch (e) {
                    setMessage(String(e));
                  }
                }}
              >
                Apply FEN
              </button>
              {controls}
            </details>
            {edit && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const node = study.points.get(edit.id)?.node;
                  const comments = edit.text
                    ? [edit.text.replace(/[{}]/g, "")]
                    : [];
                  if (node instanceof ChildNode) node.data.comments = comments;
                  else game.comments = comments;
                  setStudy(indexGame(game));
                  setEdit(undefined);
                }}
              >
                <textarea
                  aria-label="Annotation"
                  value={edit.text}
                  onChange={(e) => setEdit({ ...edit, text: e.target.value })}
                />
                <button>Save annotation</button>
                <button type="button" onClick={() => setEdit(undefined)}>
                  Cancel
                </button>
              </form>
            )}
            <span role="status">{message}</span>
          </div>
        </section>
      </div>
    </div>
  );
}
