"use client";

import { useState, type ReactNode } from "react";
import { Duel } from "./match-illustration";
import { RatingPicker } from "./rating-picker";
import "./match-sparring.css";
import { ArrowRight, SlidersHorizontal } from "lucide-react";
import { ClubPrint } from "./club-print";
export type RatingSparringSetupGame = {
  black: string;
  blackRating: number;
  date: string | null;
  result: string | null;
  speed: string;
  white: string;
  whiteRating: number;
};

type RatingSparringSetupViewProps = {
  activeVariant: "atomic" | "crazyhouse";
  briefDismissed: boolean;
  briefText: string;
  briefTitle: string;
  bucket: number;
  busy: boolean;
  game: RatingSparringSetupGame | null;
  getGamePending: boolean;
  message: string | null;
  onBucketChange: (bucket: number) => void;
  onDismissBrief: () => void;
  onCancel: () => void;
  onGetGame: () => void;
  onRestoreBrief: () => void;
  onStart: () => void;
  onToggleRecent: () => void;
  onTrainAsChange: (side: "white" | "black") => void;
  progressCurrent: number;
  progressAttempts?: number;
  progressGoal: number;
  progressPercent: number;
  progressTooltip: string;
  progressUnavailableText?: string;
  recentContent: ReactNode;
  recentOpen: boolean;
  sourceLabel: string;
  startPending: boolean;
  trainAs: "white" | "black";
  extraControls?: ReactNode;
};

export function RatingSparringSetupView(
  props: RatingSparringSetupViewProps | MatchProps,
) {
  if (props.activeVariant === "standard") return <Match {...props} />;
  const p = props,
    game = p.game;
  return (
    <div className="rs rsLive match">
      <div className="rsSetup">
        <ClubPrint kind={p.activeVariant} />
        <div className="setupCopy">
          <a
            className="text-sm text-[#e8bd88] mb-4"
            href="/train/rating-sparring"
          >
            ← Rating Sparring
          </a>
          <h1 className="capitalize">{p.activeVariant}</h1>
          <p>
            {game
              ? game.white +
                " (" +
                game.whiteRating +
                ") vs. " +
                game.black +
                " (" +
                game.blackRating +
                ")"
              : p.activeVariant === "atomic"
                ? "Play from a real game where captures explode nearby pieces."
                : "Play from a real game where captured pieces can return on your side."}
          </p>
          <fieldset className="min-w-0 w-full" disabled={p.busy}>
            <RatingPicker rating={p.bucket} rate={p.onBucketChange} />
            <div className="rsChoices my-5">
              <div>
                {(["white", "black"] as const).map((side) => (
                  <button
                    key={side}
                    aria-pressed={p.trainAs === side}
                    onClick={() => p.onTrainAsChange(side)}
                  >
                    {side}
                  </button>
                ))}
              </div>
            </div>
            {p.extraControls}
          </fieldset>
          <button
            className="rsStart"
            disabled={p.busy}
            onClick={game ? p.onStart : p.onGetGame}
          >
            {p.busy ? "Preparing…" : game ? "Start sparring" : "Get a game"}
            <ArrowRight size={17} />
          </button>
          {p.message && (
            <div role="alert" className="rsError">
              {p.message}
            </div>
          )}
          <small>
            {p.getGamePending ? (
              <button onClick={p.onCancel}>Cancel search</button>
            ) : !p.busy && <>
            {game && (
              <button disabled={p.busy} onClick={p.onGetGame}>
                Find another
              </button>
            )}
            <button
              disabled={p.busy}
              aria-expanded={p.recentOpen}
              onClick={p.onToggleRecent}
            >
              Recent games
            </button>{" "}
            ·{" "}
            <span title={p.progressTooltip}>
              {p.progressUnavailableText ??
                p.progressCurrent + " / " + p.progressGoal + " points"}
            </span>
            </>}
          </small>
        </div>
      </div>
      {p.recentOpen && !p.busy && (
        <div className="w-full max-w-5xl mt-8">{p.recentContent}</div>
      )}
    </div>
  );
}
type Speed = "rapid" | "blitz" | "classical";
type MatchProps = Pick<
  RatingSparringSetupViewProps,
  | "bucket"
  | "busy"
  | "message"
  | "trainAs"
  | "onBucketChange"
  | "onTrainAsChange"
  | "onStart"
  | "startPending"
  | "progressTooltip"
  | "progressCurrent"
  | "progressGoal"
  | "recentOpen"
  | "onToggleRecent"
  | "recentContent"
> & {
  activeVariant: "standard";
  speeds: Speed[];
  onSpeed: (s: Speed) => void;
  onCancel: () => void;
};
function Match(p: MatchProps) {
  const [open, toggle] = useState(false);
  const [showPoints, setShowPoints] = useState(false);
  return (
    <div className="rs match setting rsLive">
      <div className="rsSetup">
        <Duel />
        <div className="setupCopy">
          <h1>Rating Sparring</h1>
          <p>
            Play your line. See where it differs from a real Lichess player’s.
          </p>
          <fieldset disabled={p.busy} className="min-w-0 w-full">
            <RatingPicker rating={p.bucket} rate={p.onBucketChange} />
            <div className="rsPrefs">
              <button
                className="rsDetail"
                aria-expanded={open}
                onClick={() => toggle(!open)}
              >
                <SlidersHorizontal size={16} />
                {p.trainAs}
                <i />
                {p.speeds.length === 3 ? "All speeds" : p.speeds.join(" + ")}
              </button>
              {open && (
                <div className="rsChoices">
                  <div>
                    {(["white", "black"] as const).map((s) => (
                      <button
                        key={s}
                        aria-pressed={p.trainAs === s}
                        onClick={() => p.onTrainAsChange(s)}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                  <div>
                    {(["rapid", "blitz", "classical"] as const).map((s) => (
                      <button
                        key={s}
                        aria-pressed={p.speeds.includes(s)}
                        onClick={() => p.onSpeed(s)}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                  <div className="gap-4 py-2">
                    <a href="/train/rating-sparring/atomic">Atomic</a>
                    <a href="/train/rating-sparring/crazyhouse">Crazyhouse</a>
                  </div>
                </div>
              )}
            </div>
          </fieldset>
          <button className="rsStart" disabled={p.busy} onClick={p.onStart}>
            {p.startPending
              ? "Saving…"
              : p.busy
                ? "Finding positions…"
                : "Start sparring"}
            {!p.busy && <ArrowRight size={19} />}
          </button>
          {p.message && (
            <div role="alert" className="rsError">
              {p.message}
            </div>
          )}
          <small>
            {p.busy ? (
              !p.startPending && (
                <button onClick={p.onCancel}>Cancel search</button>
              )
            ) : (
              <>
                <button aria-expanded={p.recentOpen} onClick={p.onToggleRecent}>
                  Recent games
                </button>{" "}
                ·{" "}
                <button aria-expanded={showPoints} onClick={() => setShowPoints(!showPoints)}>
                  {p.progressCurrent} / {p.progressGoal} points
                </button>
              </>
            )}
          </small>
          {showPoints && !p.busy && <small>{p.progressTooltip}</small>}
        </div>
      </div>
      {p.recentOpen && !p.busy && (
        <div className="w-full max-w-5xl mt-8">{p.recentContent}</div>
      )}
    </div>
  );
}
