"use client";

import { useEffect, useRef, useState, useId } from "react";
import { Settings } from "lucide-react";
import { MAIA2_RATING_OPTIONS as ratings } from "@/lib/maia2/maia2-ratings";
import { ratingLabel } from "./analysis-board-maia-panel";

type Options = {
  lines: number;
  onLines: (n: number) => void;
  time: number;
  onTime: (ms: number) => void;
  arrows: boolean;
  onArrows: (show: boolean) => void;
  bar: boolean;
  onBar: (show: boolean) => void;
  rating: number;
  onRating: (n: number) => void;
};

export function AnalysisSettings({
  lines,
  onLines,
  time,
  onTime,
  arrows,
  onArrows,
  bar,
  onBar,
  rating,
  onRating,
}: Options) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const dismiss = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  const index = ratings.indexOf(rating);
  const times = [...new Set([250, 500, 1000, 2000, time])].sort(
    (a, b) => a - b,
  );
  return (
    <div ref={root} className="analysisOptions">
      <button
        ref={button}
        className="openOptions"
        title="Analysis settings"
        aria-label="Analysis settings"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        type="button"
        onClick={() => setOpen(!open)}
      >
        <Settings size={18} />
      </button>
      {open && (
        <div
          id={id}
          role="group"
          aria-label="Analysis preferences"
          className="optionSheet"
        >
          <div>
            <span>Engine lines</span>
            <div className="engineLines" role="group" aria-label="Engine lines">
              {[1, 2, 3].map((n) => (
                <button
                  type="button"
                  key={n}
                  aria-label={n + (n === 1 ? " engine line" : " engine lines")}
                  aria-pressed={lines === n}
                  onClick={() => onLines(n)}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          <div title="Maximum time per search depth">
            <span>Time per depth</span>
            <div className="engineLines">
              {times.map((ms) => (
                <button
                  type="button"
                  key={ms}
                  aria-pressed={ms === time}
                  onClick={() => onTime(ms)}
                >
                  {ms / 1000}s
                </button>
              ))}
            </div>
          </div>
          <label>
            Move arrows
            <input
              type="checkbox"
              role="switch"
              checked={arrows}
              onChange={(e) => onArrows(e.target.checked)}
            />
          </label>
          <label className="barChoice">
            Evaluation bar
            <input
              type="checkbox"
              role="switch"
              checked={bar}
              onChange={(e) => onBar(e.target.checked)}
            />
          </label>
          <label className="maiaChoice">
            <span>
              Maia rating <strong>{ratingLabel(rating)}</strong>
            </span>
            <input
              type="range"
              min={0}
              max={ratings.length - 1}
              aria-label="Maia rating"
              aria-valuetext={ratingLabel(rating)}
              value={index}
              onChange={(e) => onRating(ratings[Number(e.target.value)])}
              style={{
                backgroundImage:
                  "linear-gradient(to right,#dcad79 " +
                  (index * 100) / (ratings.length - 1) +
                  "%,#514740 0%)",
              }}
            />
            <span aria-hidden="true">
              &lt;1100 <span>2000+</span>
            </span>
          </label>
        </div>
      )}
    </div>
  );
}
