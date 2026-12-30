"use client";
import { useEffect, useRef, useState } from "react";
import { Chess, type Move } from "chess.js";
import {
  useQuickPlayStockfish,
  type AnalysisResult,
} from "@/lib/quick-play-stockfish";
import { badges, gradeMove, type Verdict } from "@/lib/course/verdict";

export function MoveBadge({
  onBadge,
  before,
  played,
  matched,
  side,
}: {
  onBadge: (verdict: Verdict | null) => void;
  before: string;
  played?: Move;
  matched: boolean;
  side: "white" | "black";
}) {
  const { analyze } = useQuickPlayStockfish();
  const baseline = useRef<Promise<AnalysisResult | null> | null>(null);
  const [grade, set] = useState<Verdict | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    baseline.current = analyze(before, {
      depth: 14,
      movetimeMs: 500,
      signal: controller.signal,
    }).catch(() => null);
    return () => controller.abort();
  }, [before, analyze]);
  const uci = played?.lan,
    after = played?.after;
  useEffect(() => {
    if (!uci || !after || matched) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function check(after: string) {
      const initial = await baseline.current;
      if (signal.aborted || !initial?.bestMoveUci || !initial.ownerMatched)
        return;
      if (initial.bestMoveUci === uci) {
        set("best");
        return;
      }
      const game = new Chess(after);
      let score: number | null;
      if (game.isCheckmate()) score = side === "white" ? 2800 : -2800;
      else if (game.isDraw()) score = 0;
      else {
        const final = await analyze(after, {
          depth: 14,
          movetimeMs: 500,
          signal,
        });
        if (!final.ownerMatched || !final.bestMoveUci) return;
        score = final.scoreCp;
      }
      if (!signal.aborted) set(gradeMove(side, initial.scoreCp, score));
    }
    void check(after).catch(() => {}); // An unavailable engine must never block a lesson.
    return () => controller.abort();
  }, [uci, after, matched, side, analyze]);
  const verdict = matched ? "master" : grade;
  const sounded = useRef(false);
  const notify = useRef(onBadge);
  useEffect(() => {
    notify.current = onBadge;
  });
  useEffect(() => {
    if (!uci || sounded.current) return;
    // Use the badge sound if ready. Otherwise acknowledge the move once
    // without waiting for the engine, even when analysis is unavailable.
    const acknowledge = () => {
      sounded.current = true;
      notify.current(verdict);
    };
    if (verdict) return acknowledge();
    const timer = window.setTimeout(acknowledge, 65);
    return () => window.clearTimeout(timer);
  }, [uci, verdict]);
  if (!played || !verdict) return null;
  const [symbol, label] = badges[verdict];
  const file = played.to.charCodeAt(0) - 97,
    rank = Number(played.to[1]) - 1;
  const col = side === "white" ? file : 7 - file,
    row = side === "white" ? 7 - rank : rank;
  return (
    <span
      className={"courseBadge " + verdict}
      role="img"
      aria-label={label}
      title={label}
      style={{
        left: (col + 0.93) * 12.5 + "%",
        top: (row + 0.08) * 12.5 + "%",
      }}
    >
      {symbol}
    </span>
  );
}
