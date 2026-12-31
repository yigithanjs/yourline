"use client";
import { useEffect, useRef, useState } from "react";
import { Crown } from "lucide-react";
import { Chess, type Move } from "chess.js";
import {
  useQuickPlayStockfish,
  type AnalysisResult,
} from "@/lib/quick-play-stockfish";
import { badges, gradeMove, type Verdict } from "@/lib/course/verdict";

export function MoveBadge({
  onBlunder,
  onBadge,
  before,
  played,
  matched,
  side,
}: {
  onBlunder?: (moves: string[]) => void;
  onBadge: (verdict: Verdict) => void;
  before: string;
  played?: Move;
  matched: boolean;
  side: "white" | "black";
}) {
  const react = useRef(onBlunder);
  useEffect(() => {
    react.current = onBlunder;
  });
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
      let pv: string[] = [];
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
        const moves = final.multiPv[0]?.pvUci;
        pv = moves?.[0] === final.bestMoveUci ? moves : [final.bestMoveUci];
      }
      if (signal.aborted) return;
      const verdict = gradeMove(side, initial.scoreCp, score);
      set(verdict);
      if (verdict === "blunder" && react.current) {
        const moves: string[] = [];
        for (const uci of pv.slice(0, 3)) {
          const move = game.moves({ verbose: true }).find((m) => m.lan === uci);
          if (!move) break;
          moves.push(move.san);
          game.move(move.san);
          if (game.isGameOver()) break;
          // A hanging piece is already clear. Keep a forcing continuation for exchanges.
          if (
            move.captured &&
            move.captured !== "p" &&
            !game.isCheck() &&
            !game.moves({ verbose: true }).some((m) => m.to === move.to)
          )
            break;
        }
        if (moves.length) react.current(moves);
      }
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
    if (!verdict || verdict === "okay") return;
    const acknowledge = () => {
      sounded.current = true;
      notify.current(verdict);
    };
    const timer = window.setTimeout(acknowledge, 145);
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
      {verdict === "master" ? (
        <Crown size="68%" fill="currentColor" aria-hidden />
      ) : (
        symbol
      )}
    </span>
  );
}
