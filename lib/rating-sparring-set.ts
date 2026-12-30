import {
  buildPgnTrainingCandidates,
  candidateToPositionRow,
  isBalancedTrainingEval,
  parsePgnTrainingGame,
  selectPgnTrainingDetectionCandidates,
  PGN_TRAINING_DETECTION_DEPTH,
  PGN_TRAINING_DETECTION_MOVETIME_MS,
  PGN_TRAINING_TARGET_POSITIONS,
  PGN_TRAINING_MAX_DETECTION_CANDIDATES,
  PGN_TRAINING_MIN_SPACING_PLIES,
  type PgnTrainingCandidate,
  type PgnTrainingSide,
} from "@/lib/pgn-training";
import type { PositionRow } from "@/lib/position-row";

export type RatingSparringCandidateEvaluation = {
  scoreCp: number | null;
  mateIn: number | null;
};

export type RatingSparringCandidateAnalyzer = (
  candidate: PgnTrainingCandidate,
) => Promise<RatingSparringCandidateEvaluation>;

export type RatingSparringGeneratedPositions = {
  headers: Record<string, string>;
  checkedCandidates: number;
  balancedCandidates: number;
  positions: PositionRow[];
};

type CheckedCandidate = RatingSparringCandidateEvaluation & {
  candidate: PgnTrainingCandidate;
};

type SelectedTrainingCandidate = {
  candidate: PgnTrainingCandidate;
  scoreCp: number | null;
};

export const RATING_SPARRING_STANDARD_ANALYSIS_OPTIONS = {
  depth: PGN_TRAINING_DETECTION_DEPTH,
  movetimeMs: PGN_TRAINING_DETECTION_MOVETIME_MS,
  multiPv: 1,
} as const;

export async function buildStandardRatingSparringPositions({
  analyzeCandidate,
  pgn,
  trainSide,
}: {
  analyzeCandidate: RatingSparringCandidateAnalyzer;
  pgn: string;
  trainSide: PgnTrainingSide;
}): Promise<RatingSparringGeneratedPositions> {
  const parsed = parsePgnTrainingGame(pgn);
  const candidatePool = buildPgnTrainingCandidates(parsed, trainSide);
  const candidates = selectPgnTrainingDetectionCandidates(candidatePool, parsed.moves.length);
  const accepted: CheckedCandidate[] = [];
  const checked: CheckedCandidate[] = [];

  // A rejected position should not rule out its neighbours. Keep the original
  // timeline order first, then spend the remaining analysis budget on gaps.
  const remaining = new Set(candidatePool);
  while (checked.length < PGN_TRAINING_MAX_DETECTION_CANDIDATES) {
    const candidate = candidates.shift() ?? selectPgnTrainingDetectionCandidates(
      [...remaining], parsed.moves.length,
    )[0];
    if (!candidate) break;
    remaining.delete(candidate);
    const result = await analyzeCandidate(candidate);
    const checkedCandidate = { candidate, ...result };
    checked.push(checkedCandidate);
    if (isBalancedTrainingEval(result.scoreCp, result.mateIn)) {
      accepted.push(checkedCandidate);
      for (const other of remaining) {
        if (Math.abs(other.ply - candidate.ply) < PGN_TRAINING_MIN_SPACING_PLIES)
          remaining.delete(other);
      }
    }
    if (accepted.length >= PGN_TRAINING_TARGET_POSITIONS) break;
  }

  const selected: SelectedTrainingCandidate[] = accepted
    .slice(0, PGN_TRAINING_TARGET_POSITIONS)
    .sort((a, b) => a.candidate.ply - b.candidate.ply)
    .map((item) => ({
      candidate: item.candidate,
      scoreCp: item.scoreCp,
    }));

  if (selected.length < PGN_TRAINING_TARGET_POSITIONS) {
    throw new Error(
      `This game does not contain ${PGN_TRAINING_TARGET_POSITIONS} playable positions within the -1.2 to +1.2 evaluation range.`,
    );
  }

  return {
    headers: parsed.headers,
    checkedCandidates: checked.length,
    balancedCandidates: accepted.length,
    positions: selected.map((item) => candidateToPositionRow(item.candidate, item.scoreCp)),
  };
}
