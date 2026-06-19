import type { MoveAccuracyDetail } from "@/lib/quick-play-feedback";

const FAST_MOVE_MS = 5000;
const SLOW_MOVE_MS = 20000;

export type PuzzleTimingRecord = {
  positionId: string;
  puzzleIndex: number;
  thinkTimesMs: number[];
  moveDetails: MoveAccuracyDetail[];
};

export type SessionTimingStats = {
  sampleCount: number;
  averageThinkTimeMs: number;
  fastMoveRate: number;
  slowMoveRate: number;
  fastMistakeRate: number;
};

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function summarizeSessionTiming(records: PuzzleTimingRecord[]): SessionTimingStats | null {
  let moveCount = 0;
  let totalThinkTimeMs = 0;
  let fastMoves = 0;
  let slowMoves = 0;
  let mistakes = 0;
  let fastMistakes = 0;

  records.forEach((record) => {
    const details = record.moveDetails;
    record.thinkTimesMs.forEach((thinkTime, idx) => {
      if (!Number.isFinite(thinkTime) || thinkTime < 0) return;
      moveCount += 1;
      totalThinkTimeMs += thinkTime;
      if (thinkTime < FAST_MOVE_MS) {
        fastMoves += 1;
      } else if (thinkTime >= SLOW_MOVE_MS) {
        slowMoves += 1;
      }
      const detail = details[idx];
      if (!detail) return;
      if (detail.winPercentLoss > 8) {
        mistakes += 1;
        if (thinkTime < FAST_MOVE_MS) {
          fastMistakes += 1;
        }
      }
    });
  });

  if (moveCount <= 0) return null;

  return {
    sampleCount: moveCount,
    averageThinkTimeMs: Math.round(totalThinkTimeMs / moveCount),
    fastMoveRate: round1((fastMoves / moveCount) * 100),
    slowMoveRate: round1((slowMoves / moveCount) * 100),
    fastMistakeRate: mistakes > 0 ? round1((fastMistakes / mistakes) * 100) : 0,
  };
}

export function formatThinkTime(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0s";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.floor((ms % 60_000) / 1000);
  return `${minutes}m ${seconds}s`;
}
