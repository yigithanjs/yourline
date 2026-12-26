"use client";

import type { ReactNode } from "react";
import {
  CalendarDays,
  Clock3,
  History,
  Loader2,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Swords,
  Trophy,
  User,
  Zap,
} from "lucide-react";

import { ModeBrief, ModeBriefRestoreBubble } from "@/components/mode-brief";
import { RatingSparringVariantSelector } from "@/components/train/rating-sparring-variant-selector";
import { RATING_SPARRING_BUCKETS } from "@/lib/rating-sparring-progress";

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
  activeVariant: "standard" | "atomic" | "crazyhouse";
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

function formatMonthYear(date: string | null): string {
  if (!date) return "Unknown";
  const [year, month] = date.split(".");
  if (!year || !month) return date;
  const parsed = new Date(Number(year), Number(month) - 1, 1);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString("en", { month: "short", year: "numeric" });
}

function winnerFromResult(result: string | null): "white" | "black" | null {
  if (result === "1-0") return "white";
  if (result === "0-1") return "black";
  return null;
}

function resultLabel(result: string | null): string {
  return result && result !== "*" ? result : "-";
}

export function RatingSparringSetupView(props: RatingSparringSetupViewProps) {
  const winner = winnerFromResult(props.game?.result ?? null);

  return (
    <div className="mx-auto flex w-full max-w-7xl min-w-0 flex-col gap-5 text-white sm:gap-6">
      <header className="flex flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[2rem] font-black tracking-tight sm:text-5xl">Rating Sparring</h1>
            <ModeBriefRestoreBubble
              title={props.briefTitle}
              dismissed={props.briefDismissed}
              onRestore={props.onRestoreBrief}
              className="mt-1"
            />
          </div>
          <RatingSparringVariantSelector active={props.activeVariant} />
        </div>
        <ModeBrief
          title={props.briefTitle}
          dismissed={props.briefDismissed}
          onDismiss={props.onDismissBrief}
          showRestoreBubble={false}
          collapsedClassName="-my-5"
        >
          {props.briefText}
        </ModeBrief>
        <div className="grid min-w-0 grid-cols-2 gap-3 sm:flex sm:flex-wrap">
          <label className="col-span-2 flex h-[4.5rem] min-w-0 items-center gap-3 rounded-lg border border-white/15 bg-[#10171a] px-4 sm:min-w-[290px] sm:gap-4 sm:px-5">
            <SlidersHorizontal className="text-white/75" size={22} />
            <span className="min-w-0 flex-1 text-base text-white/90 sm:text-lg">Rating band</span>
            <select
              aria-label={`${props.briefTitle} rating band`}
              value={props.bucket}
              onChange={(event) => props.onBucketChange(Number(event.target.value))}
              disabled={props.busy}
              className="min-w-0 bg-transparent text-xl font-black text-emerald-400 outline-none sm:text-2xl"
            >
              {RATING_SPARRING_BUCKETS.map((item) => (
                <option key={item} value={item} className="bg-[#10171a] text-white">
                  {item === 2500 ? "2500+" : item}
                </option>
              ))}
            </select>
          </label>

          {props.progressUnavailableText ? (
            <div className="flex h-[4.5rem] min-w-0 items-center justify-center overflow-hidden rounded-lg border border-cyan-300/20 bg-cyan-500/10 px-3 text-center text-[11px] font-semibold leading-4 text-cyan-50/85 break-words sm:min-w-[230px] sm:px-4 sm:text-xs sm:leading-5">
              {props.progressUnavailableText}
            </div>
          ) : (
            <div className="flex h-[4.5rem] min-w-0 items-center justify-center gap-3 rounded-lg border border-white/15 bg-[#10171a] px-3 sm:min-w-[150px] sm:px-5">
              <div
                className="group relative flex items-center gap-3"
                tabIndex={0}
                aria-label={props.progressTooltip}
              >
                <div
                  className="grid h-9 w-9 place-items-center rounded-full"
                  style={{
                    background: `conic-gradient(rgb(16 185 129) ${props.progressPercent}%, rgba(255,255,255,0.14) 0)`,
                  }}
                >
                  <div className="h-6 w-6 rounded-full bg-[#10171a]" />
                </div>
                <span className="text-xl">
                  <span className="mr-2 text-xs font-black uppercase tracking-[0.12em] text-white/45">
                    Milestone
                  </span>
                  <span className="text-emerald-400">{props.progressCurrent}</span>
                  <span className="text-white/55"> / {props.progressGoal}</span>
                  {props.progressAttempts !== undefined && (
                    <span className="block text-xs text-white/70">{props.progressAttempts} lifetime attempts</span>
                  )}
                </span>
                <span className="pointer-events-none absolute left-1/2 top-[calc(100%+0.7rem)] z-20 hidden w-[min(18rem,calc(100vw-2rem))] -translate-x-1/2 rounded-lg border border-white/10 bg-[#0b1114] px-3 py-2 text-center text-xs font-semibold leading-5 text-white/80 shadow-xl group-hover:block group-focus:block">
                  {props.progressTooltip}
                </span>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={props.onToggleRecent}
            className="inline-flex h-[4.5rem] min-w-0 items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#10171a] px-3 text-base text-white/90 hover:bg-white/[0.06] sm:gap-3 sm:px-6 sm:text-lg"
          >
            <History size={25} />
            <span className="truncate">Recent sets</span>
          </button>
        </div>
      </header>

      {props.recentOpen ? (
        <section className="rounded-lg border border-white/10 bg-[#10171a] p-4">
          {props.recentContent}
        </section>
      ) : null}

      <section className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div
          className="min-w-0 overflow-hidden rounded-[1.4rem] border border-white/15 bg-[#071012] p-4 shadow-[0_24px_90px_rgba(0,0,0,0.35)] sm:p-6"
          translate="no"
        >
          <div className="mb-6 flex min-w-0 items-center justify-center gap-3 text-emerald-400 sm:mb-7 sm:gap-6">
            <div className="h-px min-w-6 flex-1 bg-emerald-400/20 sm:max-w-28" />
            <div className="flex min-w-0 items-center justify-center gap-2 text-center text-xs font-semibold uppercase tracking-[0.22em] sm:gap-3 sm:text-sm sm:tracking-[0.28em]">
              <Swords className="shrink-0" size={16} />
              <span>Random Game Preview</span>
            </div>
            <div className="h-px min-w-6 flex-1 bg-emerald-400/20 sm:max-w-28" />
          </div>

          {!props.game ? (
            <div className="grid min-h-[360px] place-items-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] text-center">
              <div>
                <p className="text-xl font-semibold text-white/80">No sparring game loaded yet.</p>
                <p className="mt-2 text-sm text-white/45">
                  Choose your rating band, then get a game to preview your opponent.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="grid min-w-0 items-stretch overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025] md:grid-cols-[1fr_240px_1fr]">
                <PlayerCard
                  color="white"
                  name={props.game.white}
                  rating={props.game.whiteRating}
                  active={props.trainAs === "white"}
                />
                <div className="grid place-items-center border-y border-white/10 bg-emerald-500/10 p-4 sm:p-5 md:border-x md:border-y-0">
                  <Trophy className="mb-3 text-emerald-400" size={32} />
                  <div className="text-sm uppercase tracking-[0.18em] text-white/55">Result</div>
                  <div className="mt-2 text-5xl font-black sm:text-6xl">
                    {resultLabel(props.game.result)}
                  </div>
                  <div className="mt-4 text-sm uppercase tracking-[0.18em] text-white/55">Winner</div>
                  <div className="mt-1 text-2xl font-black capitalize text-emerald-400">
                    {winner ?? "Unknown"}
                  </div>
                </div>
                <PlayerCard
                  color="black"
                  name={props.game.black}
                  rating={props.game.blackRating}
                  active={props.trainAs === "black"}
                />
              </div>

              <div className="grid gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 sm:grid-cols-3">
                <InfoPill icon={<Clock3 size={27} />} label="Time control" value={props.game.speed} />
                <InfoPill
                  icon={<CalendarDays size={27} />}
                  label="Played"
                  value={formatMonthYear(props.game.date)}
                />
                <InfoPill
                  icon={<Zap size={27} />}
                  label={props.activeVariant === "standard" ? "Source" : "Variant"}
                  value={props.sourceLabel}
                />
              </div>
            </div>
          )}
        </div>

        <aside className="rounded-[1.4rem] border border-white/15 bg-[#101314] p-6" translate="no">
          <div className="space-y-7">
            <div>
              <div className="mb-4 text-lg uppercase tracking-wide text-white/55">Play as</div>
              <div className="grid grid-cols-2 gap-3">
                {(["white", "black"] as const).map((side) => (
                  <button
                    key={side}
                    type="button"
                    aria-pressed={props.trainAs === side}
                    onClick={() => props.onTrainAsChange(side)}
                    disabled={props.busy}
                    className={`inline-flex h-14 items-center justify-center gap-2 rounded-lg border text-lg font-semibold capitalize ${
                      props.trainAs === side
                        ? "border-emerald-300/25 bg-emerald-500 text-white"
                        : "border-white/10 bg-white/[0.04] text-white/55 hover:text-white"
                    }`}
                  >
                    <User size={20} />
                    {side}
                  </button>
                ))}
              </div>
            </div>

            {props.extraControls}

            <div className="border-t border-white/10 pt-7">
              <button
                type="button"
                onClick={props.onGetGame}
                disabled={props.busy}
                className="inline-flex h-16 w-full items-center justify-center gap-3 rounded-lg border border-white/15 bg-white/[0.04] text-lg font-bold text-white hover:bg-white/[0.07] disabled:opacity-50"
              >
                {props.getGamePending ? (
                  <Loader2 className="animate-spin" size={24} />
                ) : (
                  <RefreshCw size={24} />
                )}
                Get a game
              </button>
              <button
                type="button"
                onClick={props.onStart}
                disabled={props.busy || !props.game}
                className="mt-5 inline-flex h-16 w-full items-center justify-center gap-3 rounded-lg bg-amber-400 text-lg font-black text-black shadow-[0_8px_0_rgba(180,83,9,0.35)] hover:bg-amber-300 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/35 disabled:shadow-none"
              >
                {props.startPending ? (
                  <Loader2 className="animate-spin" size={24} />
                ) : (
                  <Play fill="black" size={24} />
                )}
                Start sparring
              </button>
              {props.message ? (
                <p className="mt-4 rounded-lg border border-red-300/20 bg-red-500/10 px-3 py-2 text-sm text-red-100">
                  {props.message}
                </p>
              ) : null}
            </div>
          </div>
        </aside>
      </section>
    </div>
  );
}

function PlayerCard({
  active,
  color,
  name,
  rating,
}: {
  active: boolean;
  color: "white" | "black";
  name: string;
  rating: number;
}) {
  return (
    <div className={`min-w-0 p-5 text-center sm:p-7 ${active ? "ring-1 ring-inset ring-emerald-400/60" : ""}`}>
      <div className="mx-auto grid h-16 w-16 place-items-center rounded-full border border-white/20 bg-black/20 text-5xl sm:h-20 sm:w-20">
        <span aria-hidden="true">{color === "white" ? "\u2659" : "\u265F"}</span>
      </div>
      <div className="mx-auto mt-3 w-fit rounded-full border border-white/15 px-4 py-1 text-sm capitalize text-white/90">
        {color}
      </div>
      <div className="mt-4 min-w-0 break-words text-xl font-black sm:text-2xl">{name}</div>
      <div className="mt-4 text-xl font-black text-emerald-400 sm:text-2xl">{rating}</div>
    </div>
  );
}

function InfoPill({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center justify-center gap-3 border-white/10 py-2 text-center sm:border-r sm:last:border-r-0">
      <div className="text-emerald-400">{icon}</div>
      <div>
        <div className="text-sm text-white/70">{label}</div>
        <div className="text-xl font-semibold capitalize text-emerald-400">{value}</div>
      </div>
    </div>
  );
}
