"use client";

import { useEffect, useState } from "react";

const LESSON_LOADING_TIPS = [
  "Picking real-game positions",
  "Setting up your training line",
  "Preparing the board and moves",
] as const;

export function LessonLoadingCard() {
  const [tipIndex, setTipIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTipIndex((prev) => (prev + 1) % LESSON_LOADING_TIPS.length);
    }, 1400);

    return () => {
      window.clearInterval(timer);
    };
  }, []);

  return (
    <div className="w-full flex items-center justify-center min-h-[400px] px-4">
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#141414] px-5 py-6 shadow-[0_16px_40px_rgba(0,0,0,0.35)]">
        <div className="flex items-center gap-3">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-300/30 bg-emerald-500/15">
            <span className="text-xl animate-[pulse_1.2s_ease-in-out_infinite]">♟</span>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-[0.12em] text-emerald-200/80">Lesson setup</p>
            <h2 className="text-base font-semibold text-white">Getting your position ready</h2>
          </div>
        </div>

        <p className="mt-4 text-sm text-white/80 min-h-[1.25rem] transition-opacity duration-200">
          {LESSON_LOADING_TIPS[tipIndex]}
        </p>

        <div className="mt-4 flex items-center gap-2">
          {LESSON_LOADING_TIPS.map((_, idx) => (
            <span
              key={`loading-dot-${idx}`}
              className={`h-2.5 w-2.5 rounded-full transition-all ${
                idx === tipIndex ? "bg-emerald-300 scale-105" : "bg-white/20"
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
