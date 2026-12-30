"use client";
import { useState, useMemo, useEffect } from "react";
import { Chess } from "chess.js";
import Image from "next/image";
import { ArrowRight, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { Board } from "../sparring-preview/board";
import "@/components/train/match-sparring.css";
import "@/components/train/guess.css";
type Game = {
  id: string;
  name: string;
  year: string;
  opponent: string;
  moves: string;
};
const styles = ["portrait", "sheet", "seat"] as const;
type Style = (typeof styles)[number];
export default function Guess({
  games,
  initial,
}: {
  games: Game[];
  initial: Style;
}) {
  const [style, choose] = useState(initial),
    [index, pick] = useState(0),
    [started, start] = useState(false),
    [ply, advance] = useState(0),
    [guess, setGuess] = useState(""),
    [hits, score] = useState(0);
  const game = games[index],
    moves = useMemo(() => {
      const b = new Chess();
      return game.moves
        .trim()
        .split(/\s+/)
        .map((m) => b.move(m));
    }, [game]);
  const current = moves[ply],
    done = !current,
    playing = started || style === "seat",
    waiting = !!guess || ply % 2 === 1;
  const attempt = useMemo(
    () => (guess ? new Chess(current.before).move(guess) : null),
    [current, guess],
  );
  const match = attempt?.lan === current?.lan;
  useEffect(() => {
    if (done || !waiting) return;
    const timer = setTimeout(
      () => {
        setGuess("");
        advance(ply + 1);
      },
      attempt ? (match ? 850 : 1400) : 950,
    );
    return () => clearTimeout(timer);
  }, [done, waiting, ply, attempt, match]);
  function reset(i: number) {
    pick(i);
    start(false);
    advance(0);
    setGuess("");
    score(0);
  }
  function play(uci: string) {
    start(true);
    setGuess(uci);
    if (current.lan === uci) score((n) => n + 1);
  }
  const name = game.name.split(" ")[1];
  const portrait = (
    <Image
      width={410}
      height={480}
      priority
      src={"/journey/" + game.id + ".webp"}
      alt={game.name}
    />
  );
  const stepper = (
    <div className="gtStep">
      <button
        aria-label="Previous game"
        onClick={() => reset((index + games.length - 1) % games.length)}
      >
        <ChevronLeft size={18} />
      </button>
      <span>
        {index + 1} / {games.length}
      </span>
      <button
        aria-label="Next game"
        onClick={() => reset((index + 1) % games.length)}
      >
        <ChevronRight size={18} />
      </button>
    </div>
  );
  const launch = (
    <button className="rsStart" onClick={() => start(true)}>
      Play as {name}
      <ArrowRight size={17} />
    </button>
  );
  const shown = attempt ? current : moves[ply - 1];
  const turn = Math.floor(ply / 2) + 1;
  return (
    <main className={"rs gt gt-" + style}>
      {playing ? (
        <div className="rsSession">
          <div>
            <Board
              key={index}
              side="white"
              fen={shown?.after ?? moves[0].before}
              last={shown?.lan}
              onPlay={!done && !waiting ? play : undefined}
            />
          </div>
          <div className="setupCopy">
            <div className="gtPlayer">
              {portrait}
              <div>
                {game.name}
                <small>
                  vs. {game.opponent} · {game.year}
                </small>
              </div>
            </div>
            <h2 aria-live="polite">
              {done
                ? hits + " of " + Math.ceil(moves.length / 2) + " moves"
                : attempt
                  ? match
                    ? "Exactly."
                    : name + " played " + current.san + "."
                  : waiting
                    ? game.opponent + " to play."
                    : ply === 0
                      ? "Guess the Move"
                      : "What did " + name + " play?"}
            </h2>
            <p>
              {done
                ? "You’ve reached the end of the game."
                : attempt
                  ? match
                    ? "You both chose " + current.san + "."
                    : "You chose " +
                      attempt.san +
                      ". The board follows the game."
                  : waiting
                    ? "Black’s reply follows automatically."
                    : ply === 0
                      ? "Make the first move as White."
                      : "Move " + turn + " · White to play"}
            </p>
            {!started ? (
              stepper
            ) : done ? (
              <button
                className="rsStart"
                onClick={() => reset((index + 1) % games.length)}
              >
                Next game <ArrowRight size={17} />
              </button>
            ) : (
              <button className="gtBack" onClick={() => reset(index)}>
                <RotateCcw size={14} /> Restart
              </button>
            )}
          </div>
        </div>
      ) : style === "portrait" ? (
        <div className="rsSetup">
          <div className="gtPrint">
            {portrait}
            <em>{game.year}</em>
          </div>
          <div className="setupCopy">
            <div className="gtTitle">Guess the Move</div>
            <h1>{game.name}</h1>
            <p>
              Against {game.opponent}, {game.year}.
            </p>
            <p>Guess each move he played, starting with White’s first turn.</p>
            {launch}
            {stepper}
          </div>
        </div>
      ) : (
        <div className="rsSetup">
          <div className="setupCopy">
            <h1>Guess the Move</h1>
            <p>Take White. See how many of {name}’s moves you can find.</p>
            {launch}
            {stepper}
          </div>
          <div className="gtPaper">
            <header>
              {portrait}
              <div>
                <b>{game.name}</b>
                <br />
                vs. {game.opponent}
              </div>
            </header>
            <strong>{game.year}</strong>
            <div className="gtRows">
              {["White", "Black"].map((s) => (
                <b key={s}>{s}</b>
              ))}
              {Array.from({ length: 10 }, (_, i) => (
                <span key={i}>
                  {i === 0 ? "1.  ?" : i % 2 === 0 ? i / 2 + 1 + "." : ""}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
      <div className="rsSwitcher">
        {styles.map((s) => (
          <button
            key={s}
            aria-pressed={style === s}
            onClick={() => {
              choose(s);
              window.history.replaceState(null, "", "?style=" + s);
              if (!started) reset(index);
            }}
          >
            {s}
          </button>
        ))}
      </div>
    </main>
  );
}
