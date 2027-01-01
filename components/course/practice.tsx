"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useId } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CheckCircle2,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { RotateCcw, Volume2, VolumeX, X } from "lucide-react";
import { DEFAULT_POSITION } from "chess.js";
import { MoveBadge } from "./move-badge";
import { PracticeReview } from "./practice-review";
import type { ChessgroundApi } from "@/components/chessboard/chessground-runtime";
import { useBoardResize } from "@/lib/board-resize";
import { BoardResizeHandle } from "@/components/chess/board-resize-handle";
import { Board } from "./board";
import { Analysis } from "./lesson-review";
import { lessonStudies, type Study } from "@/lib/course/analysis";
import { useTrainingReply } from "@/components/quick-play/use-training-reply";
import { useQuickPlayStockfish } from "@/lib/quick-play-stockfish";
import {
  getMaia2BrowserEngine,
  installMaia2BrowserAssets,
  isMaia2BrowserModelCached,
} from "@/lib/maia2/maia2-browser-engine";
import { precedingPositions } from "@/lib/maia2/maia3-policy";
import {
  closeUnlockedAudioContext,
  getUnlockedAudioContext,
  warmAudioContextOnFirstGesture,
} from "@/lib/audio-unlock";
import {
  playBadgeSound,
  playChessMoveSound,
  standardMoveSound,
} from "@/lib/chess-move-sound";
import { blank, newLesson, position } from "@/lib/course/model";
import {
  drills,
  practiceBoard,
  practiceLesson,
  sharedMoves,
} from "@/lib/course/philidor-practice";
import "./course.css";
import "./practice.css";

const defence = ["e4", "e5", "Nf3", "d6"];

type Phase = "turn" | "waiting" | "reaction" | "analysis" | "review";

export function Practice() {
  const params = useSearchParams();
  const free = params.get("mode") === "maia";
  return (
    <Session
      key={String(free)}
      free={free}
      quiet={params.get("quiet") === "1"}
    />
  );
}

function Session({ free, quiet }: { free: boolean; quiet: boolean }) {
  const router = useRouter();
  const exit = () => router.push("/dashboard");
  const [index, select] = useState(0);
  const listId = useId();
  const menu = useRef<HTMLDivElement>(null);
  const [sessions, save] = useState<
    Record<number, { line: string[]; phase: Phase; replyName: string }>
  >({});
  const [line, setLine] = useState<string[]>([]);
  const [phase, setPhase] = useState<Phase>(free ? "waiting" : "turn");
  const [studies] = useState(() => new Map<number, Study>());
  const [hidden, hide] = useState(false);
  const [muted, mute] = useState(quiet);
  const [error, fail] = useState(false);
  const [status, say] = useState("");
  const [replyName, source] = useState("");
  const [retry, refresh] = useState(0);
  const { requestReply, cancelReply, replyDialog } = useTrainingReply();
  const { analyze } = useQuickPlayStockfish();
  const shell = useRef<HTMLDivElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  const resize = useBoardResize({
    enabled: true,
    workspace: true,
    boardElementRef: shell,
  });
  const ground = useRef<ChessgroundApi | null>(null);
  const meter = useRef<HTMLDivElement>(null);
  const reviewing = phase === "analysis" || phase === "review";
  const effects = useRef<AudioContext | null>(null);
  const drill = drills[index];
  const main = practiceLesson.scenes[index].line;
  const shared = sharedMoves(index, line);
  const shown = useMemo(
    () =>
      free
        ? position(DEFAULT_POSITION, [...defence, ...line])
        : practiceBoard(index, line),
    [free, index, line],
  );
  const last = shown.history({ verbose: true }).at(-1);
  const ended = shown.isGameOver();
  useEffect(() => {
    const onVisibility = () => hide(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    const stop = warmAudioContextOnFirstGesture(effects);
    return () => {
      stop();
      closeUnlockedAudioContext(effects);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);
  const sound = useCallback(
    (san: string) => {
      if (muted) return;
      const ctx = getUnlockedAudioContext(effects);
      if (ctx) playChessMoveSound(ctx, standardMoveSound(san));
    },
    [muted],
  );
  const soundRef = useRef(sound);
  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);

  useEffect(() => {
    if (phase !== "waiting" || error) return;
    let active = true;
    async function reply() {
      const fen = shown.fen();
      const options = {
        fen,
        previous: precedingPositions(shown),
        eloSelf: 1800,
        eloOppo: 1800,
      };
      let uci: string | undefined;
      let name = "Maia";
      if (free) {
        if (!(await isMaia2BrowserModelCached())) {
          if (!active) return;
          say("Preparing Maia…");
          await installMaia2BrowserAssets((p) => {
            if (active)
              say(
                p.phase === "downloading-model"
                  ? "Downloading Maia · " +
                      Math.round(p.loadedBytes / 1e6) +
                      " MB"
                  : "Preparing Maia…",
              );
          });
        }
        if (!active) return;
        say("Maia is thinking…");
        uci = (
          await getMaia2BrowserEngine().play({
            ...options,
            sampling: "topK",
            topK: 3,
            temperature: 0.8,
          })
        )?.uci;
      } else {
        const original =
          shared === line.length
            ? practiceBoard(index, line).move(main[line.length]).lan
            : null;
        const result = await requestReply({
          position: options,
          seed: "philidor:" + index + ":" + fen,
          historical: original,
          canReview: true,
          playStockfish: async () =>
            (await analyze(fen, { depth: 12, movetimeMs: 650 })).bestMoveUci ??
            null,
        });
        if (!active || result.source === "cancel") return;
        if (!result.uci) {
          setPhase("reaction");
          return;
        }
        uci = result.uci;
        name =
          result.source === "historical"
            ? drill.opponent
            : result.source === "stockfish"
              ? "Stockfish"
              : "Maia";
      }
      if (!active) return;
      const move = shown.moves({ verbose: true }).find((m) => m.lan === uci);
      if (!move) throw Error("No legal reply");
      source(name);
      soundRef.current(move.san);
      const updated = [...line, move.san];
      setLine(updated);
      setPhase(
        !free && practiceBoard(index, updated).isGameOver()
          ? "reaction"
          : "turn",
      );
    }
    const timer = setTimeout(
      () =>
        void reply().catch(() => {
          if (active) fail(true);
        }),
      free ? 520 : shared === line.length ? 1050 : 1750,
    );
    return () => {
      active = false;
      clearTimeout(timer);
      cancelReply();
    };
  }, [
    phase,
    error,
    shown,
    free,
    shared,
    line,
    index,
    main,
    drill,
    requestReply,
    cancelReply,
    analyze,
    retry,
  ]);

  // Keep the final move on screen just long enough for the badge.
  useEffect(() => {
    if (phase !== "reaction" || hidden) return;
    const timer = setTimeout(
      () => setPhase("analysis"),
      shared === line.length ? 1000 : 1750,
    );
    return () => clearTimeout(timer);
  }, [phase, hidden, shared, line.length]);

  function move(san: string) {
    const moves = [...line, san];
    sound(san);
    setLine(moves);
    say("");
    const board = free
      ? position(DEFAULT_POSITION, [...defence, ...moves])
      : practiceBoard(index, moves);
    setPhase(
      board.isGameOver()
        ? free
          ? "turn"
          : "reaction"
        : !free && moves.length >= main.length
          ? "reaction"
          : "waiting",
    );
  }
  function reset(next: number, moves: string[] = []) {
    if (!free && next === index) studies.delete(index);
    cancelReply();
    fail(false);
    source("");
    say("");
    select(next);
    setLine(moves);
    setPhase(free && moves.length % 2 === 0 ? "waiting" : "turn");
  }
  const done = (i: number) =>
    (i === index ? phase : sessions[i]?.phase) === "analysis";
  const complete = !free && drills.every((_, i) => done(i));
  function visit(next: number) {
    menu.current?.hidePopover();
    if (next === index || next < 0 || next >= drills.length) return;
    const saved = sessions[next];
    save((old) => ({ ...old, [index]: { line, phase, replyName } }));
    cancelReply();
    fail(false);
    say("");
    select(next);
    source(saved?.replyName ?? "");
    setLine(saved?.line ?? []);
    setPhase(saved?.phase ?? "turn");
  }
  function advance() {
    if (complete && index === drills.length - 1) {
      exit();
      return;
    }
    visit(
      index < drills.length - 1
        ? index + 1
        : drills.findIndex((_, i) => !done(i)),
    );
  }
  const freeStudy = useMemo(() => {
    if (phase !== "review") return;
    const moves = [...defence, ...line];
    return lessonStudies(
      {
        ...newLesson("philidor"),
        scenes: [
          {
            ...blank(),
            label: "Philidor Defence",
            mode: "play",
            fen: shown.fen(),
            line: [],
            game: {
              moves,
              startPly: moves.length,
              headers: { White: "Maia", Black: "You" },
            },
            side: "black",
          },
        ],
      },
      {},
    )[0].study;
  }, [phase, line, shown]);
  const gameResult = shown.isCheckmate()
    ? shown.turn() === "w"
      ? "You won by checkmate."
      : "Maia won by checkmate."
    : shown.isStalemate()
      ? "Draw by stalemate."
      : shown.isThreefoldRepetition()
        ? "Draw by repetition."
        : shown.isInsufficientMaterial()
          ? "Draw by insufficient material."
          : "Draw by the fifty-move rule.";
  const canPlay = phase === "turn" && !ended && !hidden && shown.turn() === "b";
  const studentMove = line.length % 2 === 1 ? last : undefined;
  const before = studentMove?.before ?? shown.fen();
  return (
    <main className="course practice">
      <header className="courseNav">
        <div className="navStart">
          <button aria-label="Back to path" onClick={exit}>
            <X />
          </button>
          <button
            aria-label={free ? "Take back move" : "Try again"}
            disabled={free ? line.length < 2 : !line.length}
            onClick={() =>
              reset(
                index,
                free
                  ? line.slice(0, line.length - (line.length % 2 ? 2 : 1))
                  : [],
              )
            }
          >
            <RotateCcw />
          </button>
        </div>
        {free ? (
          <span className="practiceTitle">The Philidor Defence</span>
        ) : (
          <nav aria-label="Practice positions">
            <button
              aria-label="Previous position"
              disabled={!index}
              onClick={() => visit(index - 1)}
            >
              <ChevronLeft />
            </button>
            <button
              className="courseIndex"
              popoverTarget={listId}
              aria-label={
                drill.opponent + " " + (index + 1) + " / " + drills.length
              }
            >
              <span>{drill.opponent}</span>
              <small>
                {index + 1} / {drills.length}
              </small>
              <ChevronDown />
            </button>
            <button
              aria-label="Next position"
              disabled={index === drills.length - 1}
              onClick={() => visit(index + 1)}
            >
              <ChevronRight />
            </button>
            <div className="positionList" ref={menu} popover="auto" id={listId}>
              {drills.map((d, i) => (
                <button
                  key={d.opponent}
                  aria-current={i === index}
                  onClick={() => visit(i)}
                >
                  <small>{i + 1}</small>
                  {d.opponent}
                  {done(i) && <CheckCircle2 size={15} />}
                </button>
              ))}
              <button onClick={() => router.push("/learn/philidor")}>
                Philidor lesson
              </button>
            </div>
          </nav>
        )}
        <div className="navEnd">
          <div ref={controls} />
          <button
            aria-label={muted ? "Enable sound" : "Mute sound"}
            onClick={() => mute(!muted)}
          >
            {muted ? <VolumeX /> : <Volume2 />}
          </button>
        </div>
      </header>
      {!free && (
        <progress
          aria-label="Practice progress"
          value={index + 1}
          max={drills.length}
        />
      )}
      <section
        className="courseStage"
        style={
          {
            "--preferred": resize.boardShellStyle?.maxWidth,
          } as React.CSSProperties
        }
      >
        <Board
          shell={shell}
          ground={ground}
          key={index}
          fen={shown.fen()}
          last={last?.lan}
          side="black"
          cueTurn={canPlay}
          onMove={canPlay ? move : undefined}
          marks={[]}
          dim={!reviewing && !free && line.length > shared}
        >
          <BoardResizeHandle
            visible={resize.showResizeHandle}
            dragging={resize.isResizing}
            onPointerDown={resize.onResizeHandlePointerDown}
          />
          <div className="practiceMeter" ref={meter} />
          {!free && !reviewing && (
            <MoveBadge
              key={before}
              side="black"
              before={before}
              played={studentMove}
              matched={!!studentMove && shared === line.length}
              onBadge={(kind) => {
                const ctx = !muted && getUnlockedAudioContext(effects);
                if (ctx) playBadgeSound(ctx, kind);
              }}
            />
          )}
        </Board>
        {freeStudy ? (
          <div className="practiceAnalysis">
            <Analysis
              initial={freeStudy}
              embeddedGround={ground}
              muted={muted}
              meter={meter}
              reviewHeader={() => (
                <div className="practiceBar">
                  <span>Maia</span>
                  <button
                    className="practiceNext"
                    onClick={() => reset(index, line)}
                  >
                    Resume game
                  </button>
                </div>
              )}
            />
          </div>
        ) : reviewing ? (
          <PracticeReview
            key={"review-" + index}
            index={index}
            line={line}
            studies={studies}
            complete={complete}
            advance={advance}
            ground={ground}
            controls={controls}
            meter={meter}
            muted={muted}
          />
        ) : (
          <div className="coach">
            {free && <small>Maia · 1800</small>}
            <div aria-live="polite">
              {error ? (
                <>
                  <p>We couldn’t get a reply. Your position is still here.</p>
                  <button
                    className="go"
                    onClick={() => {
                      fail(false);
                      refresh(retry + 1);
                    }}
                  >
                    Retry
                  </button>
                </>
              ) : free ? (
                <>
                  <p>
                    {ended
                      ? gameResult
                      : phase === "waiting"
                        ? status || "Maia is thinking…"
                        : shown.inCheck()
                          ? "You’re in check."
                          : "Your move as Black."}
                  </p>
                  {drills.map((d) => (
                    <div className="reminder" key={d.year + d.opponent}>
                      {d.principle}
                    </div>
                  ))}
                  <div className="courseActions">
                    {ended && (
                      <button className="go" onClick={() => reset(0)}>
                        Play again
                      </button>
                    )}
                    <button onClick={() => setPhase("review")}>
                      Analyze game
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p>{drill.prompt}</p>
                  <div className="practiceGuide">
                    {!line.length
                      ? `How would you continue as Black? Play ${index === 0 ? "two" : "three"} moves, then compare your plan with Philidor’s.`
                      : phase === "reaction"
                        ? "Your line is ready."
                        : phase === "waiting"
                          ? "Waiting for White…"
                          : replyName === drill.opponent
                            ? "Continue your plan as Black."
                            : replyName +
                              " replied. Continue your plan as Black."}
                  </div>
                  <div className="movePrompt" aria-label="Your moves">
                    {Array.from(
                      { length: Math.ceil(main.length / 2) },
                      (_, i) => (
                        <i key={i} data-filled={i * 2 < line.length} />
                      ),
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </section>
      {replyDialog}
    </main>
  );
}
