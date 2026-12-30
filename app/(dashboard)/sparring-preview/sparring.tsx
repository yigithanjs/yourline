"use client";
import { requestStandardRatingSparring } from "@/lib/api/lichess-client";
import { useState, useRef, useEffect, useMemo } from "react";
import { Chess, type Move } from "chess.js";
import {
  ArrowRight,
  SlidersHorizontal,
  X,
  RotateCcw,
  ArrowUpRight,
  Clock3,
} from "lucide-react";
import { Board } from "./board";
import { Duel } from "@/components/train/match-illustration";
import { RatingPicker } from "@/components/train/rating-picker";
import {
  useQuickPlayStockfish,
  type AnalysisResult,
} from "@/lib/quick-play-stockfish";
import {
  parsePgnTrainingGame,
  buildPgnTrainingCandidates,
  selectPgnTrainingDetectionCandidates,
  isBalancedTrainingEval,
  type PgnTrainingCandidate,
} from "@/lib/pgn-training";
import { RATING_SPARRING_BUCKETS as buckets } from "@/lib/rating-sparring-progress";
import "@/components/train/match-sparring.css";

type Side = "white" | "black";
type Style = "match" | "dial" | "board";
type Phase = "setup" | "loading" | "play" | "reply" | "review" | "done";
const styles: Style[] = ["match", "dial", "board"];
function candidates(pgn: string, side: Side) {
  const g = parsePgnTrainingGame(pgn);
  return selectPgnTrainingDetectionCandidates(
    buildPgnTrainingCandidates(g, side, { maxMaterialBalanceCp: 160 }),
    g.moves.length,
  );
}
function move(fen: string, uci: string) {
  const b = new Chess(fen);
  return b.move({
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    promotion: uci[4],
  });
}
function evaluation(r: AnalysisResult, side: Side) {
  const color = side === "white" ? 1 : -1;
  if (r.mateIn != null)
    return (r.mateIn * color > 0 ? "+" : "−") + "M" + Math.abs(r.mateIn);
  if (r.scoreCp == null) return "—";
  return (
    (r.scoreCp * color > 0 ? "+" : "") + ((color * r.scoreCp) / 100).toFixed(1)
  );
}
export default function Sparring({
  sample,
  initial,
}: {
  sample: string;
  initial: Style;
}) {
  const [style, choose] = useState(initial),
    [side, setSide] = useState<Side>("white"),
    [rating, rate] = useState(1500),
    [speed, setSpeed] = useState("any"),
    [settings, show] = useState(false);
  const [phase, setPhase] = useState<Phase>("setup"),
    [message, notice] = useState(""),
    [round, setRound] = useState(0),
    [set, positions] = useState<PgnTrainingCandidate[]>([]),
    [line, update] = useState<Move[]>([]),
    [replyFrom, source] = useState("");
  const [scores, compare] = useState<string[]>([]),
    [view, watch] = useState(0),
    [history, record] = useState<string[]>([]);
  const { analyze } = useQuickPlayStockfish();
  const run = useRef<AbortController | null>(null);
  useEffect(() => () => run.current?.abort(), []);
  const manual = useRef(false);
  function selectMove(index: number) {
    manual.current = true;
    watch(index);
  }
  const example = useMemo(() => {
    const batch = candidates(sample, side);
    return (
      batch.find((c) => side === "white" && c.fen.endsWith(" 30")) ?? batch[0]
    );
  }, [sample, side]);
  const current = set[round] ?? example;
  const player = side === "white" ? "White" : "Black";
  const ratingOf = current.headers[player + "Elo"];
  const base = current.fen,
    ref = current.masterLine;
  const diff = line.findIndex((m, i) => m.lan !== ref[i]?.uci);
  const same = diff === -1;
  const selected = diff < 0 ? Math.max(0, line.length - 1) : diff;
  const mine = line[selected],
    their = mine ? move(mine.before, ref[selected].uci) : undefined;
  const useSample = rating === 1500 && (speed === "any" || speed === "blitz");
  const fen =
    phase === "review" && mine
      ? [mine.before, mine.after, their!.after][view]
      : (line.at(-1)?.after ?? base);
  const last =
    phase === "review"
      ? [undefined, mine?.lan, their?.lan][view]
      : line.at(-1)?.lan;
  function reset() {
    run.current?.abort();
    positions([]);
    setRound(0);
    update([]);
    compare([]);
    notice("");
    source("");
    record([]);
    setPhase("setup");
  }
  function switchStyle(v: Style) {
    choose(v);
    window.history.replaceState(null, "", "?style=" + v);
  }
  function begin(n: number) {
    setRound(n);
    update([]);
    notice("");
    source("");
    compare([]);
    setPhase("play");
  }
  async function start(forceLive = false, saved = false) {
    run.current?.abort();
    const ctrl = new AbortController();
    run.current = ctrl;
    const signal = ctrl.signal;
    show(false);
    setPhase("loading");
    notice("Finding a game…");
    try {
      let games = [sample];
      if (!saved && (!useSample || forceLive)) {
        const params = new URLSearchParams({
          bucket: String(rating),
          trainAs: side,
          speeds: speed === "any" ? "rapid,blitz,classical" : speed,
        });
        const { payload } = await requestStandardRatingSparring(
          params, AbortSignal.any([signal, AbortSignal.timeout(18000)]),
        );
        if (!Array.isArray(payload?.candidates)) throw Error();
        games = payload.candidates.map((g: { pgn: string }) => g.pgn);
      }
      if (!forceLive && (saved || useSample) && side === "white") {
        positions([example]);
        record([]);
        begin(0);
        return;
      }
      let best: PgnTrainingCandidate[] = [];
      for (const pgn of games.slice(0, 3)) {
        const batch: PgnTrainingCandidate[] = [];
        for (const candidate of candidates(pgn, side)) {
          if (signal.aborted) return;
          notice("Checking positions…");
          const result = await analyze(candidate.fen, {
            depth: 7,
            movetimeMs: 300,
            signal,
          });
          if (isBalancedTrainingEval(result.scoreCp, result.mateIn))
            batch.push(candidate);
          if (batch.length === 3) break;
        }
        if (batch.length > best.length) best = batch;
        if (best.length === 3) break;
      }
      if (signal.aborted) return;
      if (!best.length) throw Error();
      positions(best.sort((a, b) => a.ply - b.ply));
      record([]);
      begin(0);
    } catch {
      if (!signal.aborted) {
        reset();
        notice("No game available. Try again or play the saved 1500 game.");
      }
    }
  }
  async function reveal(played: Move[], signal: AbortSignal) {
    const n = played.findIndex((m, i) => m.lan !== ref[i].uci);
    const decision = played[n < 0 ? played.length - 1 : n];
    const reference = move(
      decision.before,
      ref[n < 0 ? played.length - 1 : n].uci,
    );
    manual.current = n < 0;
    watch(n < 0 ? 1 : 0);
    setPhase("review");
    record((h) => [
      ...h,
      n === -1 ? "Same line" : decision.san + " / " + reference.san,
    ]);
    if (n < 0) return;
    const score = async (m: Move) => {
      const b = new Chess(m.after);
      if (b.isCheckmate()) return "Mate";
      if (b.isDraw()) return "0.0";
      return evaluation(
        await analyze(m.after, { depth: 13, movetimeMs: 900, signal }),
        side,
      );
    };
    try {
      const a = await score(decision);
      const b = await score(reference);
      if (!signal.aborted) compare([a, b]);
    } catch {
      if (!signal.aborted) compare(["—", "—"]);
    }
  }
  async function play(uci: string) {
    if (phase !== "play" || !run.current) return;
    const signal = run.current.signal;
    const played = [...line, move(fen, uci)];
    update(played);
    notice("");
    setPhase("reply");
    source("");
    const after = played.at(-1)!.after;
    await new Promise((r) => setTimeout(r, 500));
    if (signal.aborted) return;
    if (played.length === 5 || new Chess(after).isGameOver())
      return reveal(played, signal);
    try {
      let next: string | undefined,
        label = "Game reply";
      if (played.every((m, i) => m.lan === ref[i].uci))
        next = ref[played.length].uci;
      else {
        try {
          const maia = await import("@/lib/maia2/maia2-browser-engine");
          if (await maia.isMaia2BrowserModelCached()) {
            next = (
              await maia.getMaia2BrowserEngine().play({
                fen: after,
                eloSelf: rating,
                eloOppo: rating,
                sampling: "topK",
                topK: 3,
              })
            )?.uci;
            label = "Maia reply";
          }
        } catch {
          /* Engine fallback is labelled below. */
        }
        if (!next) {
          next =
            (await analyze(after, { depth: 9, movetimeMs: 380, signal }))
              .bestMoveUci ?? undefined;
          label = "Stockfish reply";
        }
      }
      if (signal.aborted) return;
      if (!next) throw Error();
      const full = [...played, move(after, next)];
      update(full);
      source(label);
      if (new Chess(full.at(-1)!.after).isGameOver())
        return reveal(full, signal);
      setPhase("play");
    } catch {
      if (!signal.aborted) {
        update(line);
        setPhase("play");
        notice("Reply unavailable. Please try your move again.");
      }
    }
  }
  useEffect(() => {
    if (phase !== "review") return;
    const timer = setTimeout(() => !manual.current && watch(1), 750),
      other = setTimeout(() => !manual.current && watch(2), 2400);
    return () => {
      clearTimeout(timer);
      clearTimeout(other);
    };
  }, [phase]);
  const config = (
    <div className="rsPrefs">
      <button
        className="rsDetail"
        aria-expanded={settings}
        onClick={() => show(!settings)}
      >
        <SlidersHorizontal size={15} />
        {player} <i /> {speed === "any" ? "All speeds" : speed}
      </button>
      {settings && (
        <div className="rsChoices">
          <div>
            {(["white", "black"] as const).map((s) => (
              <button
                key={s}
                aria-pressed={side === s}
                onClick={() => setSide(s)}
              >
                {s}
              </button>
            ))}
          </div>
          <div>
            {["any", "blitz", "rapid", "classical"].map((s) => (
              <button
                key={s}
                aria-pressed={speed === s}
                onClick={() => setSpeed(s)}
              >
                {s === "any" ? "All" : s}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
  const picker = <RatingPicker rating={rating} rate={rate} />;
  const launch = (
    <>
      <button className="rsStart" onClick={() => start()}>
        Start sparring <ArrowRight size={19} />
      </button>
      {message ? (
        <button
          className="rsError"
          onClick={() => {
            rate(1500);
            setSpeed("any");
            void start(false, true);
          }}
        >
          {message}
        </button>
      ) : useSample ? (
        <small>Saved Lichess game · 5 + 3 blitz</small>
      ) : (
        <small>Find a Lichess game near {rating}</small>
      )}
    </>
  );
  const heading = (
    <>
      <h1>Rating Sparring</h1>
      <p>
        Play three moves. See where your line differs from a real Lichess
        player’s.
      </p>
    </>
  );
  const setup = phase === "setup";
  return (
    <main className={"rs " + style + (setup ? " setting" : " playing")}>
      {setup ? (
        <div className="rsSetup">
          {style === "match" ? (
            <>
              <Duel />
              <div className="setupCopy">
                {heading}
                {picker}
                {config}
                {launch}
              </div>
            </>
          ) : style === "dial" ? (
            <>
              <div className="setupCopy">
                {heading}
                {config}
                {launch}
              </div>
              <div className="wheel">
                <div className="ticks">
                  {buckets.map((n, i) => (
                    <button
                      key={n}
                      aria-label={"Choose " + n}
                      aria-pressed={rating === n}
                      style={{
                        transform:
                          "rotate(" +
                          (i - 9) * 15 +
                          "deg) translateY(-44cqw) rotate(" +
                          -(i - 9) * 15 +
                          "deg)",
                      }}
                      onClick={() => rate(n)}
                    >
                      {n}
                    </button>
                  ))}
                </div>
                <div
                  className="needle"
                  style={{
                    transform: "rotate(" + (rating - 1600) * 0.15 + "deg)",
                  }}
                />
                <small>Lichess rating</small>
                {picker}
                <div className="crest">♞</div>
              </div>
            </>
          ) : (
            <>
              <div className="sampleBoard">
                <Board fen={example.fen} side={side} />
                <span>Sample position · {player} to move</span>
              </div>
              <div className="setupCopy">
                {heading}
                {picker}
                {config}
                {launch}
              </div>
            </>
          )}
        </div>
      ) : phase === "loading" ? (
        <div className="rsCenter">
          <div className="spinner" />
          <h2>{message}</h2>
          <button onClick={reset}>Cancel</button>
        </div>
      ) : phase === "done" ? (
        <div className="rsCenter">
          <Duel />
          <h2>Session complete</h2>
          <p>
            {history.filter((v) => v === "Same line").length} of {set.length}{" "}
            lines matched the game.
          </p>
          <button className="rsStart" onClick={() => start(true)}>
            New game <ArrowRight />
          </button>
          <button onClick={reset}>Change rating</button>
        </div>
      ) : (
        <div className="rsSession">
          <div className="rsPosition">
            <div className="rsCap">
              <span>
                {current.headers[side === "white" ? "Black" : "White"]}
              </span>
              <span>Move {current.moveNumber}</span>
            </div>
            <Board
              fen={fen}
              last={last}
              side={side}
              onPlay={phase === "play" ? play : undefined}
            />
            <div className="rsCap">
              <span>
                {phase === "review" && view === 2
                  ? current.headers[player]
                  : "You"}{" "}
                · {player}
              </span>
              <span>
                {phase === "review"
                  ? same
                    ? "Same line"
                    : ["Same position", "Your move", "Game move"][view]
                  : replyFrom}
              </span>
            </div>
          </div>
          <article>
            <div className="rsKicker">
              Position {round + 1} / {set.length}
              <button aria-label="Leave session" onClick={reset}>
                <X size={19} />
              </button>
            </div>
            {phase === "review" ? (
              <>
                <h2>
                  {same
                    ? "You played the same line."
                    : "Here’s where you differed."}
                </h2>
                <p>
                  {same
                    ? current.headers[player] +
                      " (" +
                      ratingOf +
                      ") chose the same moves."
                    : "Compare both moves from the same position."}
                </p>
                {same ? (
                  <div className="rsCompare">
                    <strong>
                      {line
                        .filter((_, i) => i % 2 === 0)
                        .map((m) => m.san)
                        .join("  ·  ")}
                    </strong>
                  </div>
                ) : (
                  <>
                    <div className="rsCompare">
                      {[mine, their].map((m, i) => (
                        <button
                          key={i}
                          aria-pressed={view === i + 1}
                          onClick={() => selectMove(i + 1)}
                        >
                          <span>
                            {i === 0
                              ? "You"
                              : current.headers[player] + " · " + ratingOf}
                          </span>
                          <strong>{m?.san}</strong>
                          <b>{scores[i] ?? "…"}</b>
                        </button>
                      ))}
                    </div>
                    <small>
                      Stockfish · {player}’s perspective · higher is better
                    </small>
                    <button className="rsRewind" onClick={() => selectMove(0)}>
                      <RotateCcw size={14} /> Original position
                    </button>
                  </>
                )}
                <button
                  className="rsStart"
                  onClick={() =>
                    round + 1 < set.length ? begin(round + 1) : setPhase("done")
                  }
                >
                  {round + 1 < set.length ? "Next position" : "Finish"}
                  <ArrowRight size={18} />
                </button>
                {current.headers.Site?.startsWith("https://lichess.org/") && (
                  <a
                    target="_blank"
                    rel="noreferrer"
                    href={current.headers.Site}
                  >
                    Full game <ArrowUpRight size={15} />
                  </a>
                )}
              </>
            ) : (
              <>
                <h2>Your line</h2>
                <p>
                  {phase === "reply"
                    ? "Waiting for the reply…"
                    : !line.length
                      ? "How would you continue as " + player + "?"
                      : new Chess(fen).inCheck()
                        ? "You’re in check."
                        : "Continue your plan."}
                </p>
                <div className="rsMoves">
                  {[0, 2, 4].map((i) => (
                    <b key={i} className={i === line.length ? "active" : ""}>
                      {line[i]?.san}
                    </b>
                  ))}
                </div>
                <small>
                  <Clock3 size={14} /> {ratingOf} Lichess ·{" "}
                  {current.headers.Opening || "Standard"}
                </small>
                {message && <p>{message}</p>}
              </>
            )}
          </article>
        </div>
      )}
      <div className="rsSwitcher">
        {styles.map((s) => (
          <button
            key={s}
            aria-pressed={style === s}
            onClick={() => switchStyle(s)}
          >
            {s}
          </button>
        ))}
      </div>
    </main>
  );
}
