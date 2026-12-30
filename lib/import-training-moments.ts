import {
  buildPgnTrainingCandidates, buildPgnTrainingFallbackCandidatePool,
  isBalancedTrainingEval, selectPgnTrainingDetectionCandidates,
  selectPgnTrainingFallbackCandidates, PGN_TRAINING_MAX_DETECTION_CANDIDATES,
  PGN_TRAINING_TARGET_POSITIONS, PGN_TRAINING_MIN_SPACING_PLIES,
  type PgnTrainingCandidate, type PgnTrainingGame, type PgnTrainingPhaseFilter, type PgnTrainingSide,
} from "./pgn-training";

type Score = { scoreCp: number | null; mateIn: number | null; completionReason?: string };
type Moment = { candidate: PgnTrainingCandidate; scoreCp: number; balanced: boolean };
const target = PGN_TRAINING_TARGET_POSITIONS;
const budget = PGN_TRAINING_MAX_DETECTION_CANDIDATES;

// An imported game can be much shorter than a sampled Lichess game. Relax
// spacing last, and never bring back a rejected position as an unchecked one.
export async function findImportMoments(
  game: PgnTrainingGame,
  side: PgnTrainingSide,
  phase: PgnTrainingPhaseFilter,
  signal: AbortSignal,
  evaluate: (fen: string) => Promise<Score>,
  progress: (checked: number, accepted: number) => void,
) {
  const seen = new Set<string>();
  const usable: Moment[] = [];
  let checked = 0;
  const select = () => {
    const picked: Moment[] = [];
    for (const spaced of [true, false]) {
      for (const moment of usable) {
        if (picked.includes(moment)) continue;
        if (spaced && picked.some(other =>
          Math.abs(other.candidate.ply - moment.candidate.ply) < PGN_TRAINING_MIN_SPACING_PLIES)) continue;
        picked.push(moment);
        if (picked.length === target) break;
      }
      if (picked.length === target) break;
    }
    return picked.sort((a, b) => a.candidate.ply - b.candidate.ply);
  };
  async function check(pool: PgnTrainingCandidate[]) {
    for (const candidate of pool) {
      signal.throwIfAborted();
      const key = candidate.fen.split(" ").slice(0, 4).join(" ");
      if (seen.has(key)) continue;
      if (checked >= budget) break;
      seen.add(key);
      const result = await evaluate(candidate.fen).catch(() => null);
      signal.throwIfAborted();
      if (!result || result.completionReason === "error" || result.completionReason === "no_worker" ||
          (result.mateIn === null && !Number.isFinite(result.scoreCp))) {
        throw Error("Stockfish couldn’t check this game. Try again or reload the page.");
      }
      checked++;
      const { scoreCp, mateIn } = result;
      if (mateIn === null && scoreCp !== null && Math.abs(scoreCp) <= 350) {
        usable.push({ candidate, scoreCp, balanced: isBalancedTrainingEval(scoreCp, mateIn) });
        usable.sort((a, b) => Number(b.balanced) - Number(a.balanced));
      }
      const chosen = select();
      progress(checked, chosen.length);
      if (chosen.length === target && chosen.every(item => item.balanced)) break;
    }
  }

  signal.throwIfAborted();
  const candidates = buildPgnTrainingCandidates(game, side, { phase });
  await check(selectPgnTrainingDetectionCandidates(candidates, game.moves.length));
  if (usable.length < target && checked < budget) {
    const fallback = buildPgnTrainingFallbackCandidatePool(game, side, target, { phase });
    await check(selectPgnTrainingFallbackCandidates(fallback, { targetCount: budget }));
  }
  return { selected: select(), checked };
}
