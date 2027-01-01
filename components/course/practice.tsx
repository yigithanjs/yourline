"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { RotateCcw, Volume2, VolumeX, X, Pause, Play } from "lucide-react";
import { DEFAULT_POSITION } from "chess.js";
import { MoveBadge } from "./move-badge";
import {
  practiceStudies,
  Comparison,
  PracticeReview,
  type Focus,
} from "./practice-review";
import { Board } from "./board";
import { lessonStudies } from "@/lib/course/analysis";
import { LessonReview } from "./lesson-review";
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
  compare,
  drills,
  practiceBoard,
  practiceLesson,
  sharedMoves,
  takeaway,
} from "@/lib/course/philidor-practice";
import "./course.css";
import "./practice.css";

const defence = ["e4", "e5", "Nf3", "d6"];

const voices = "/journey/philidor/practice-";
type Phase =
  | "turn"
  | "waiting"
  | "reaction"
  | "replay"
  | "explain"
  | "summary"
  | "review";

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
  const [attempts, save] = useState<Record<number, string[]>>({});
  const [line, setLine] = useState<string[]>([]);
  const [phase, setPhase] = useState<Phase>(free ? "waiting" : "turn");
  const [studies] = useState(practiceStudies);
  const [focus, open] = useState<Focus | null>(null);
  const [ply, seek] = useState(0);
  const [paused, pause] = useState(false);
  const [hidden, hide] = useState(false);
  const [muted, mute] = useState(quiet);
  const [error, fail] = useState(false);
  const [status, say] = useState("");
  const [replyName, source] = useState("");
  const [retry, refresh] = useState(0);
  const { requestReply, cancelReply, replyDialog } = useTrainingReply();
  const { analyze } = useQuickPlayStockfish();
  const effects = useRef<AudioContext | null>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const drill = drills[index];
  const main = practiceLesson.scenes[index].line;
  const shared = sharedMoves(index, line);
  const same = shared === main.length;
  const historical = phase === "replay" || phase === "explain";
  const stopped = paused || hidden || !!focus;
  const shown = useMemo(() => {
    if (free) return position(DEFAULT_POSITION, [...defence, ...line]);
    if (!historical) return practiceBoard(index, line);
    // Bowdler's retreat is the consequence of the last student decision.
    return practiceBoard(
      index,
      practiceLesson.scenes[index].game!.moves.slice(
        drill.start,
        drill.start + ply,
      ),
    );
  }, [free, historical, index, line, ply, drill]);
  const last = shown.history({ verbose: true }).at(-1);
  const ended = shown.isGameOver();
  const voice = focus
    ? undefined
    : phase === "explain"
      ? voices + (index + 1) + ".mp3"
      : phase === "reaction" && same
        ? "/journey/reactions/" +
          ["exactly-a", "move-for-move-b", "yourself-a"][index] +
          ".mp3"
        : undefined;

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
  useEffect(() => {
    const a = audio.current;
    if (!a || !voice) return;
    if (stopped || muted) a.pause();
    else void a.play().catch(() => {});
    return () => a.pause();
  }, [stopped, muted, voice]);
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

  const lastPly = main.length + (index === 0 ? 1 : 0);
  useEffect(() => {
    if (stopped || phase !== "replay") return;
    const t = setTimeout(() => {
      if (ply === lastPly) {
        setPhase("explain");
        return;
      }
      soundRef.current(
        practiceLesson.scenes[index].game!.moves[drill.start + ply],
      );
      seek(ply + 1);
    }, 1250);
    return () => clearTimeout(t);
  }, [phase, stopped, ply, lastPly, index, drill]);

  function showOriginal() {
    pause(false);
    const start = phase === "reaction" ? shared : 0;
    seek(start);
    setPhase(start === lastPly ? "explain" : "replay");
  }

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
    if (!free && next === index)
      studies.set(index, practiceStudies().get(index)!);
    cancelReply();
    pause(false);
    fail(false);
    source("");
    say("");
    select(next);
    setLine(moves);
    seek(0);
    setPhase(free && moves.length % 2 === 0 ? "waiting" : "turn");
  }
  function advance() {
    open(null);
    pause(false);
    const study = studies.get(index)!;
    if (!Object.keys(study.variationGroups).length) {
      const original = lessonStudies(practiceLesson, { [index]: line })[index]
        .study;
      studies.set(index, {
        ...study,
        variationGroups: original.variationGroups,
      });
    }
    save((old) => ({ ...old, [index]: line }));
    if (index === drills.length - 1) setPhase("summary");
    else reset(index + 1);
  }
  if (focus)
    return (
      <PracticeReview
        index={index}
        line={line}
        studies={studies}
        focus={focus}
        advance={advance}
        back={() => open(null)}
      />
    );
  if (phase === "review") {
    const moves = [...defence, ...line];
    const game = {
      ...newLesson("philidor"),
      scenes: [
        {
          ...blank(),
          label: "Philidor Defence",
          mode: "play" as const,
          fen: shown.fen(),
          line: [],
          game: {
            moves,
            startPly: moves.length,
            headers: { White: "Maia", Black: "You" },
          },
          side: "black" as const,
        },
      ],
    };
    return (
      <LessonReview
        studies={free ? undefined : studies}
        lesson={free ? game : practiceLesson}
        attempts={free ? {} : attempts}
        close={exit}
      />
    );
  }
  const summary = phase === "summary";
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
  const canPlay =
    phase === "turn" && !ended && !stopped && shown.turn() === "b";
  const studentMove = line.length % 2 === 1 ? last : undefined;
  const before = studentMove?.before ?? shown.fen();
  return (
    <main className="course practice">
      <header>
        <button aria-label="Back to path" onClick={exit}>
          <X />
        </button>
        {!summary && (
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
        )}
        <span className="practiceTitle">
          {free ? "The Philidor Defence" : "Think like Philidor"}
        </span>
        {!free && (historical || voice) && (
          <button
            aria-label={paused ? "Resume" : "Pause"}
            onClick={() => pause(!paused)}
          >
            {paused ? <Play /> : <Pause />}
          </button>
        )}
        <button
          aria-label={muted ? "Enable sound" : "Mute sound"}
          onClick={() => mute(!muted)}
        >
          {muted ? <VolumeX /> : <Volume2 />}
        </button>
      </header>
      {voice && <audio key={voice} ref={audio} src={voice} muted={muted} />}
      {summary ? (
        <section className="practiceDone">
          <Image
            unoptimized
            alt=""
            src="/journey/philidor.webp"
            width="86"
            height="86"
          />
          <h1>Three games with Philidor</h1>
          {drills.map((d, i) => (
            <p key={i}>{takeaway(i, attempts[i] ?? [])}</p>
          ))}
          <button className="go" onClick={() => setPhase("review")}>
            Analyze your lines →
          </button>
          <button onClick={exit}>Back to path</button>
        </section>
      ) : (
        <section className="courseStage">
          <Board
            key={index}
            fen={shown.fen()}
            last={last?.lan}
            side="black"
            cueTurn={canPlay}
            onMove={canPlay ? move : undefined}
            marks={
              phase === "explain"
                ? drill.marks
                : phase === "replay" && index === 1 && ply === 3
                  ? [
                      { orig: "d5", brush: "green" },
                      { orig: "e5", brush: "green" },
                    ]
                  : []
            }
            dim={!free && !historical && line.length > shared}
          >
            {!free && !historical && (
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
          <div className="coach">
            <small>
              {free
                ? "Maia · 1800"
                : drill.opponent +
                  " · London, " +
                  drill.year +
                  "  /  " +
                  (index + 1) +
                  " of 3"}
            </small>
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
              ) : historical || phase === "reaction" ? (
                <>
                  <p>
                    {phase === "reaction"
                      ? compare(index, line)
                      : phase === "replay"
                        ? "Philidor’s line"
                        : drill.explanation}
                  </p>
                  <Comparison
                    index={index}
                    line={line}
                    open={open}
                    ply={historical ? ply : undefined}
                  />
                  <div className="courseActions">
                    {phase === "reaction" && (
                      <button className="go" onClick={showOriginal}>
                        {same ? "See the idea" : "Watch Philidor"} →
                      </button>
                    )}
                    {phase === "explain" && (
                      <button className="go" onClick={advance}>
                        {index === 2 ? "Finish practice" : "Next position"} →
                      </button>
                    )}
                    <button
                      onClick={() =>
                        open({
                          student: true,
                          count:
                            shared < line.length ? shared + 1 : line.length,
                        })
                      }
                    >
                      Analyze
                    </button>
                    {phase === "explain" && (
                      <button onClick={showOriginal}>Replay</button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <p>
                    {!line.length
                      ? drill.prompt
                      : phase === "waiting"
                        ? "Waiting for White…"
                        : replyName +
                          " played " +
                          last?.san +
                          ". How would you continue?"}
                  </p>
                  {canPlay && (
                    <div className="movePrompt">
                      <span>Your line</span>
                      <span>
                        Move {1 + Math.floor(line.length / 2)} of{" "}
                        {Math.ceil(main.length / 2)}
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </section>
      )}
      {replyDialog}
    </main>
  );
}
