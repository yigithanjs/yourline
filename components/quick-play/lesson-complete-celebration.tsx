"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Star } from "lucide-react";
import {
  closeUnlockedAudioContext,
  getUnlockedAudioContext,
  startAudioUnlockTracking,
} from "@/lib/audio-unlock";

type LessonCompleteCelebrationProps = {
  lessonTitle: string;
  accuracy: number;
  earnedStars: 0 | 1 | 2 | 3;
  bestStars: 0 | 1 | 2 | 3;
  sessionKind?: "lesson" | "quick_play" | "review" | "guest_trial" | "custom_pgn" | "rating_sparring";
  onContinue: () => void;
  onReplay?: () => void;
  modeLabel?: string;
  footerNote?: string;
  sparringPointsEarned?: number | null;
  sparringCurrentScore?: number | null;
  sparringGoal?: number | null;
  scoreLabel?: string;
  scoreUnavailableText?: string;
  showScore?: boolean;
  showStars?: boolean;
};

type ConfettiPiece = {
  id: number;
  left: number;
  delayMs: number;
  durationMs: number;
  rotate: number;
  size: number;
  color: string;
};

const STAR_THRESHOLDS = [60, 75, 85] as const;

function clampPercent(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

function round1(value: number) {
  return Math.round(value * 10) / 10;
}

function formatAccuracyLabel(value: number): string {
  const rounded = round1(value);
  if (Math.abs(rounded - Math.round(rounded)) < 0.05) {
    return `${Math.round(rounded)}%`;
  }
  return `${rounded.toFixed(1)}%`;
}

export function shouldPlayAccuracyTick(params: {
  targetAccuracy: number;
  previousAccuracy: number;
  nextAccuracy: number;
}): boolean {
  if (params.targetAccuracy <= 0) return false;
  return params.nextAccuracy > params.previousAccuracy;
}

export function LessonCompleteCelebration({
  lessonTitle,
  accuracy,
  earnedStars,
  bestStars,
  sessionKind,
  onContinue,
  onReplay,
  modeLabel,
  footerNote,
  sparringPointsEarned,
  sparringCurrentScore,
  sparringGoal,
  scoreLabel = "Accuracy",
  scoreUnavailableText,
  showScore = true,
  showStars = true,
}: LessonCompleteCelebrationProps) {
  const isThreeStarRun = showStars && earnedStars >= 3;
  const normalizedModeLabel = modeLabel?.trim();
  const modeLabelLower = normalizedModeLabel?.toLowerCase() ?? "";
  const isQuickPlayMode = sessionKind === "quick_play" || modeLabelLower === "quick play";
  const isReviewMode = sessionKind === "review" || modeLabelLower === "cleanup";
  const isGuestTrialMode = sessionKind === "guest_trial";
  const isCustomPgnMode = sessionKind === "custom_pgn";
  const isRatingSparringMode = sessionKind === "rating_sparring";
  const topLabel = normalizedModeLabel || (isGuestTrialMode ? "Try yourline" : "Mastery Path");
  const heading = isGuestTrialMode
    ? "Trial complete!"
    : isRatingSparringMode
      ? "Sparring complete!"
    : isCustomPgnMode
      ? "Training complete!"
    : isQuickPlayMode
      ? "Session complete!"
      : "Lesson complete!";
  const continueLabel = isGuestTrialMode
    ? "Sign up"
    : isRatingSparringMode
    ? "Back to Rating Sparring"
    : isCustomPgnMode
    ? "Back to Your Games"
    : isReviewMode
    ? "Run 3 more"
    : isQuickPlayMode
      ? "Back to dashboard"
      : "Continue on path";
  const replayLabel = isGuestTrialMode
    ? "Back to landing page"
    : isRatingSparringMode
    ? "Get another game"
    : isCustomPgnMode
    ? "Train another set"
    : isReviewMode
    ? "Back to Review Lab"
    : isQuickPlayMode
      ? "Play daily set again"
      : "Replay lesson";
  const targetAccuracy = clampPercent(round1(accuracy));
  const [displayAccuracy, setDisplayAccuracy] = useState(0);
  const [revealedStars, setRevealedStars] = useState<0 | 1 | 2 | 3>(0);
  const [confettiActive, setConfettiActive] = useState(false);
  const [animationDone, setAnimationDone] = useState(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const lastTickTimeRef = useRef(0);

  const confettiPieces = useMemo<ConfettiPiece[]>(
    () =>
      Array.from({ length: isThreeStarRun ? 68 : 0 }).map((_, index) => ({
        id: index,
        left: Math.random() * 100,
        delayMs: Math.floor(Math.random() * 180),
        durationMs: 900 + Math.floor(Math.random() * 700),
        rotate: Math.floor(Math.random() * 360),
        size: 6 + Math.floor(Math.random() * 8),
        color: ["#ffd54f", "#4ade80", "#f87171", "#38bdf8", "#f97316"][index % 5] ?? "#ffd54f",
      })),
    [isThreeStarRun],
  );

  useEffect(() => {
    startAudioUnlockTracking();
    return () => {
      closeUnlockedAudioContext(audioContextRef);
    };
  }, []);

  const ensureAudioContext = useCallback(() => {
    return getUnlockedAudioContext(audioContextRef);
  }, []);

  const playTone = useCallback((params: {
    frequency: number;
    durationSec: number;
    volume: number;
    type?: OscillatorType;
  }) => {
    const context = ensureAudioContext();
    if (!context) return;
    try {
      const now = context.currentTime;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = params.type ?? "sine";
      oscillator.frequency.setValueAtTime(params.frequency, now);
      gain.gain.setValueAtTime(Math.max(0.0001, params.volume), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + params.durationSec);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(now);
      oscillator.stop(now + params.durationSec);
    } catch {
      // Ignore audio failures
    }
  }, [ensureAudioContext]);

  const playTick = useCallback((timestamp: number) => {
    if (timestamp - lastTickTimeRef.current < 70) return;
    lastTickTimeRef.current = timestamp;
    playTone({ frequency: 620, durationSec: 0.02, volume: 0.03, type: "triangle" });
  }, [playTone]);

  const playStarPop = useCallback(() => {
    playTone({ frequency: 840, durationSec: 0.08, volume: 0.055, type: "triangle" });
    setTimeout(() => {
      playTone({ frequency: 1120, durationSec: 0.05, volume: 0.04, type: "sine" });
    }, 35);
  }, [playTone]);

  const playCelebration = useCallback(
    (variant: "light" | "premium") => {
      if (variant === "light") {
        playTone({ frequency: 520, durationSec: 0.08, volume: 0.032, type: "triangle" });
        setTimeout(() => {
          playTone({ frequency: 760, durationSec: 0.1, volume: 0.028, type: "triangle" });
        }, 90);
        return;
      }

      playTone({ frequency: 540, durationSec: 0.1, volume: 0.055, type: "triangle" });
      setTimeout(() => {
        playTone({ frequency: 780, durationSec: 0.12, volume: 0.055, type: "triangle" });
      }, 90);
      setTimeout(() => {
        playTone({ frequency: 1020, durationSec: 0.14, volume: 0.055, type: "triangle" });
      }, 180);
      setTimeout(() => {
        playTone({ frequency: 1240, durationSec: 0.16, volume: 0.05, type: "sine" });
      }, 260);
    },
    [playTone],
  );

  useEffect(() => {
    let rafId = 0;
    const startedAt = performance.now();
    const durationMs = 1800;
    let lastStarValue: 0 | 1 | 2 | 3 = 0;
    let lastDisplayedAccuracy = 0;

    const tick = (time: number) => {
      const progress = Math.min(1, (time - startedAt) / durationMs);
      const nextAccuracy = round1(progress * targetAccuracy);
      setDisplayAccuracy(nextAccuracy);
      if (shouldPlayAccuracyTick({
        targetAccuracy,
        previousAccuracy: lastDisplayedAccuracy,
        nextAccuracy,
      })) {
        playTick(time);
      }
      lastDisplayedAccuracy = nextAccuracy;

      let nextStars: 0 | 1 | 2 | 3 = 0;
      if (showStars && nextAccuracy >= STAR_THRESHOLDS[0] && earnedStars >= 1) nextStars = 1;
      if (showStars && nextAccuracy >= STAR_THRESHOLDS[1] && earnedStars >= 2) nextStars = 2;
      if (showStars && nextAccuracy >= STAR_THRESHOLDS[2] && earnedStars >= 3) nextStars = 3;

      if (nextStars > lastStarValue) {
        lastStarValue = nextStars;
        setRevealedStars(nextStars);
        playStarPop();
      }

      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplayAccuracy(targetAccuracy);
        setAnimationDone(true);
        setRevealedStars(earnedStars);
        if (isThreeStarRun) {
          setConfettiActive(true);
          playCelebration("premium");
          window.setTimeout(() => setConfettiActive(false), 2200);
        } else if (earnedStars >= 1) {
          playCelebration("light");
        }
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [earnedStars, isThreeStarRun, showStars, targetAccuracy, playCelebration, playStarPop, playTick]);

  const progressPercent = clampPercent(displayAccuracy);
  const showSparringScore =
    isRatingSparringMode &&
    typeof sparringPointsEarned === "number" &&
    Number.isFinite(sparringPointsEarned);

  return (
    <div className="relative max-w-2xl mx-auto text-white overflow-hidden rounded-3xl border border-red-300/35 bg-[linear-gradient(155deg,rgba(255,75,75,0.24),rgba(34,12,12,0.95)_40%,rgba(18,18,18,1)_100%)] p-6 sm:p-8">
      {confettiActive && (
        <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
          {confettiPieces.map((piece) => (
            <span
              key={`confetti-piece-${piece.id}`}
              className="absolute confetti-piece"
              style={{
                left: `${piece.left}%`,
                top: "-10%",
                width: `${piece.size}px`,
                height: `${piece.size * 1.7}px`,
                backgroundColor: piece.color,
                transform: `rotate(${piece.rotate}deg)`,
                animationDelay: `${piece.delayMs}ms`,
                animationDuration: `${piece.durationMs}ms`,
              }}
            />
          ))}
        </div>
      )}

      <div className="relative z-10">
        <p className="text-[11px] uppercase tracking-[0.12em] text-red-100/80">{topLabel}</p>
        <h1 className="text-3xl sm:text-4xl font-black mt-1 leading-tight">{heading}</h1>
        <p className="text-white/80 mt-2 text-sm sm:text-base">{lessonTitle}</p>

        {showScore ? (
          <div className="mt-6 rounded-2xl border border-white/10 bg-black/25 p-4 sm:p-5">
            <p className="text-xs uppercase tracking-[0.1em] text-white/60">{scoreLabel}</p>
            <p className="text-5xl sm:text-6xl font-black tabular-nums leading-none mt-2">
              {formatAccuracyLabel(displayAccuracy)}
            </p>

            <div className="mt-6">
              <div className="relative h-4 rounded-full bg-white/12 overflow-hidden">
                <div
                  className="h-full w-full rounded-full"
                  style={{
                    backgroundImage: "linear-gradient(90deg,#f97316 0%,#facc15 35%,#4ade80 100%)",
                    transform: `scaleX(${progressPercent / 100})`,
                    transformOrigin: "left center",
                    willChange: "transform",
                  }}
                />

                {showStars ? STAR_THRESHOLDS.map((threshold) => (
                  <div
                    key={`threshold-line-${threshold}`}
                    className="absolute top-0 h-full w-[1px] bg-white/35"
                    style={{ left: `${threshold}%` }}
                  />
                )) : null}
              </div>

              {showStars ? <div className="relative mt-6 h-10">
                {STAR_THRESHOLDS.map((threshold, idx) => {
                  const unlocked = revealedStars >= idx + 1;
                  return (
                    <div
                      key={`threshold-star-${threshold}`}
                      className="absolute -translate-x-1/2 flex flex-col items-center"
                      style={{ left: `${threshold}%` }}
                    >
                      <span
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-full border text-lg ${
                          unlocked
                            ? "border-yellow-200/90 bg-yellow-500/25 text-yellow-100 animate-[starPop_260ms_ease-out]"
                            : "border-white/20 bg-white/8 text-white/35"
                        }`}
                      ><Star size={15} className={unlocked ? "fill-yellow-200 text-yellow-100" : "text-white/35"} /></span>
                      <span className="text-[11px] mt-1 text-white/75">{threshold}</span>
                    </div>
                  );
                })}
              </div> : null}
            </div>
          </div>
        ) : scoreUnavailableText ? (
          <div className="mt-6 rounded-2xl border border-cyan-300/20 bg-cyan-500/10 p-4 text-sm leading-6 text-cyan-50/85 sm:p-5">
            {scoreUnavailableText}
          </div>
        ) : null}

        {showStars ? <div className="mt-5 text-sm text-white/80">
          Best stars on this lesson: <span className="font-semibold text-white">{bestStars} / 3</span>
        </div> : null}
        {isThreeStarRun ? (
          <div className="mt-2 text-sm font-semibold text-emerald-200">
            Perfect run: 3 stars earned.
          </div>
        ) : null}
        {footerNote ? (
          <div className="mt-3 rounded-lg border border-sky-300/25 bg-sky-500/10 px-3 py-2 text-sm text-sky-100">
            {footerNote}
          </div>
        ) : null}
        {showSparringScore ? (
          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="rounded-xl border border-emerald-300/25 bg-emerald-500/12 px-4 py-3">
              <p className="text-[11px] font-black uppercase tracking-[0.1em] text-emerald-100/75">
                Sparring points earned
              </p>
              <p className="mt-1 text-3xl font-black text-emerald-100">+{sparringPointsEarned}</p>
            </div>
            {typeof sparringCurrentScore === "number" &&
            Number.isFinite(sparringCurrentScore) &&
            typeof sparringGoal === "number" &&
            Number.isFinite(sparringGoal) ? (
              <div className="rounded-xl border border-white/10 bg-black/20 px-4 py-3">
                <p className="text-[11px] font-black uppercase tracking-[0.1em] text-white/55">
                  Current score
                </p>
                <p className="mt-1 text-3xl font-black text-white">
                  {sparringCurrentScore} <span className="text-white/45">/ {sparringGoal}</span>
                </p>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className={`mt-6 grid grid-cols-1 gap-2 ${onReplay ? "sm:grid-cols-2" : ""}`}>
          <button
            type="button"
            onClick={onContinue}
            className="rounded-lg border border-emerald-300/35 bg-emerald-500/20 px-4 py-2.5 text-sm font-semibold text-emerald-100 hover:bg-emerald-500/30"
          >
            {continueLabel}
          </button>
          {onReplay ? (
            <button
              type="button"
              onClick={onReplay}
              className="rounded-lg border border-white/15 bg-white/8 px-4 py-2.5 text-sm font-semibold text-white/90 hover:bg-white/12"
            >
              {replayLabel}
            </button>
          ) : null}
        </div>
        {!animationDone && <p className="mt-3 text-xs text-white/50">Scoring your run...</p>}
      </div>

      <style
        dangerouslySetInnerHTML={{
          __html: `
        .confetti-piece {
          opacity: 0.95;
          animation-name: confetti-fall;
          animation-timing-function: cubic-bezier(0.18, 0.7, 0.25, 1);
          animation-fill-mode: forwards;
        }

        @keyframes confetti-fall {
          0% {
            transform: translateY(0) rotate(0deg);
            opacity: 0.95;
          }
          100% {
            transform: translateY(480px) rotate(540deg);
            opacity: 0;
          }
        }

        @keyframes starPop {
          0% {
            transform: scale(0.72);
          }
          60% {
            transform: scale(1.16);
          }
          100% {
            transform: scale(1);
          }
        }
      `,
        }}
      />
    </div>
  );
}
