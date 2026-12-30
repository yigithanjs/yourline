import { Chess, type Move } from "chess.js";
import { normalizePgnForImport } from "@/lib/pgn-normalization";
import type { MasterLineMove, PlayerColor, PositionPhase, PositionRow } from "@/lib/position-row";

export const PGN_TRAINING_TARGET_POSITIONS = 4;
export const PGN_TRAINING_MAX_DETECTION_CANDIDATES = 12;
export const PGN_TRAINING_DETECTION_DEPTH = 4;
export const PGN_TRAINING_DETECTION_MOVETIME_MS = 250;
export const PGN_TRAINING_REFERENCE_PLIES = 7;
export const PGN_TRAINING_MIN_START_PLY = 12;
export const PGN_TRAINING_MIN_SPACING_PLIES = 10;
export const PGN_TRAINING_BALANCED_CP_LIMIT = 120;

export type PgnTrainingSide = PlayerColor;
export type PgnTrainingPhaseFilter = PositionPhase | "any";

export type PgnTrainingGame = {
  pgn: string;
  headers: Record<string, string>;
  moves: Move[];
};

export type PgnTrainingCandidate = {
  id: string;
  fen: string;
  ply: number;
  moveNumber: number;
  playerColor: PlayerColor;
  phase: PositionPhase;
  materialBalanceCp: number;
  masterLine: MasterLineMove[];
  pgn: string;
  headers: Record<string, string>;
};

export type PgnTrainingSetMeta = {
  title: string;
  side: PgnTrainingSide;
  source: "pgn" | "board";
  checkedCandidates: number;
  rejectedCandidates: number;
};

type CandidateBuildOptions = {
  targetCount?: number;
  maxCandidates?: number;
  referencePlies?: number;
  minStartPly?: number;
  minSpacingPlies?: number;
  allowCheck?: boolean;
  maxMaterialBalanceCp?: number | null;
  minLegalMoves?: number;
  phase?: PgnTrainingPhaseFilter;
};

const PIECE_VALUES_CP: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function cleanHeaderValue(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  if (!normalized || normalized === "?") return null;
  return normalized;
}

function normalizeHeaders(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {};
  const headers: Record<string, string> = {};
  for (const [key, headerValue] of Object.entries(value)) {
    const normalized = cleanHeaderValue(headerValue);
    if (normalized) {
      headers[key] = normalized;
    }
  }
  return headers;
}

function moveToUci(move: Move): string {
  return `${move.from}${move.to}${move.promotion ?? ""}`.toLowerCase();
}

function moveNumberFromPly(ply: number): number {
  return Math.floor(ply / 2) + 1;
}

function computeTotalMaterialCp(fen: string): number {
  const board = fen.split(" ")[0] ?? "";
  let total = 0;
  for (const char of board) {
    const lower = char.toLowerCase();
    total += PIECE_VALUES_CP[lower] ?? 0;
  }
  return total;
}

function phaseFromFen(fen: string, ply: number): PositionPhase {
  const totalMaterial = computeTotalMaterialCp(fen);
  const board = fen.split(" ")[0] ?? "";
  const hasQueens = /[qQ]/.test(board);
  if (ply < 20) return "opening";
  if (!hasQueens || totalMaterial <= 3600) return "endgame";
  return "middlegame";
}

export function parsePgnTrainingGame(pgn: string): PgnTrainingGame {
  const normalized = normalizePgnForImport(pgn);
  if (!normalized) {
    throw new Error("Paste or upload one PGN first.");
  }

  const chess = new Chess();
  try {
    chess.loadPgn(normalized);
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : "The PGN could not be parsed.");
  }

  const moves = chess.history({ verbose: true }) as Move[];
  if (moves.length < PGN_TRAINING_MIN_START_PLY + PGN_TRAINING_REFERENCE_PLIES) {
    throw new Error("This game is too short. Choose one with at least 10 moves per side.");
  }

  return {
    pgn: normalized,
    headers: normalizeHeaders(chess.getHeaders()),
    moves,
  };
}

export function computeMaterialBalanceCp(fen: string): number {
  const board = fen.split(" ")[0] ?? "";
  let total = 0;
  for (const char of board) {
    const lower = char.toLowerCase();
    const value = PIECE_VALUES_CP[lower] ?? 0;
    if (!value) continue;
    total += char === lower ? -value : value;
  }
  return total;
}

export function isBalancedTrainingEval(scoreCp: number | null, mateIn: number | null): boolean {
  if (mateIn !== null) return false;
  if (scoreCp === null || !Number.isFinite(scoreCp)) return false;
  return Math.abs(scoreCp) <= PGN_TRAINING_BALANCED_CP_LIMIT;
}

export function buildMasterLineFromMoves(moves: Move[], startPly: number, referencePlies: number): MasterLineMove[] {
  return moves.slice(startPly, startPly + referencePlies).map((move, offset) => ({
    move_num: moveNumberFromPly(startPly + offset),
    san: move.san,
    uci: moveToUci(move),
    annotation: null,
  }));
}

export function buildPgnTrainingCandidates(
  game: PgnTrainingGame,
  side: PgnTrainingSide,
  options?: CandidateBuildOptions,
): PgnTrainingCandidate[] {
  const referencePlies = options?.referencePlies ?? PGN_TRAINING_REFERENCE_PLIES;
  const minStartPly = options?.minStartPly ?? PGN_TRAINING_MIN_START_PLY;
  const allowCheck = options?.allowCheck ?? false;
  const maxMaterialBalanceCp = options?.maxMaterialBalanceCp ?? 1600;
  const minLegalMoves = options?.minLegalMoves ?? 2;
  const phaseFilter = options?.phase ?? "any";
  const targetColor = side === "white" ? "w" : "b";
  const candidates: PgnTrainingCandidate[] = [];

  for (let ply = 0; ply < game.moves.length; ply += 1) {
    const move = game.moves[ply];
    if (!move) continue;
    if (ply < minStartPly) continue;
    if (move.color !== targetColor) continue;
    if (ply + referencePlies > game.moves.length) continue;

    const fen = move.before;
    const chess = new Chess(fen);
    if (chess.isGameOver()) continue;
    if (!allowCheck && chess.isCheck()) continue;
    if (chess.moves().length < minLegalMoves) continue;

    const materialBalanceCp = computeMaterialBalanceCp(fen);
    if (maxMaterialBalanceCp !== null && Math.abs(materialBalanceCp) > maxMaterialBalanceCp) {
      continue;
    }

    const moveNumber = moveNumberFromPly(ply);
    const phase = phaseFromFen(fen, ply);
    if (phaseFilter !== "any" && phase !== phaseFilter) continue;

    candidates.push({
      id: `candidate-${ply}`,
      fen,
      ply,
      moveNumber,
      playerColor: side,
      phase,
      materialBalanceCp,
      masterLine: buildMasterLineFromMoves(game.moves, ply, referencePlies),
      pgn: game.pgn,
      headers: game.headers,
    });
  }

  return candidates;
}

export function buildPgnTrainingFallbackCandidatePool(
  game: PgnTrainingGame,
  side: PgnTrainingSide,
  targetCount = PGN_TRAINING_TARGET_POSITIONS,
  options?: { phase?: PgnTrainingPhaseFilter },
): PgnTrainingCandidate[] {
  const phase = options?.phase ?? "any";
  const attempts: CandidateBuildOptions[] = [
    {
      minStartPly: 4,
      referencePlies: PGN_TRAINING_REFERENCE_PLIES,
      allowCheck: true,
      maxMaterialBalanceCp: null,
      minLegalMoves: 1,
      phase,
    },
    {
      minStartPly: 0,
      referencePlies: PGN_TRAINING_REFERENCE_PLIES,
      allowCheck: true,
      maxMaterialBalanceCp: null,
      minLegalMoves: 1,
      phase,
    },
    {
      minStartPly: 0,
      referencePlies: 5,
      allowCheck: true,
      maxMaterialBalanceCp: null,
      minLegalMoves: 1,
      phase,
    },
    {
      minStartPly: 0,
      referencePlies: 3,
      allowCheck: true,
      maxMaterialBalanceCp: null,
      minLegalMoves: 1,
      phase,
    },
  ];

  let best: PgnTrainingCandidate[] = [];
  for (const options of attempts) {
    const candidates = buildPgnTrainingCandidates(game, side, options);
    if (candidates.length > best.length) {
      best = candidates;
    }
    if (candidates.length >= targetCount) {
      return candidates;
    }
  }

  return best;
}

function scoreCandidate(candidate: PgnTrainingCandidate, gamePlyCount: number): number {
  const center = gamePlyCount / 2;
  const distanceFromCenter = Math.abs(candidate.ply - center) / Math.max(1, gamePlyCount);
  const materialPenalty = Math.abs(candidate.materialBalanceCp) / 2500;
  const openingPenalty = candidate.phase === "opening" ? 0.2 : 0;
  return distanceFromCenter + materialPenalty + openingPenalty;
}

function buildTimelineBuckets(
  candidates: PgnTrainingCandidate[],
  bucketCount: number,
): PgnTrainingCandidate[][] {
  if (candidates.length === 0) return [];
  const safeBucketCount = Math.max(1, bucketCount);
  const minPly = Math.min(...candidates.map((candidate) => candidate.ply));
  const maxPly = Math.max(...candidates.map((candidate) => candidate.ply));
  const span = Math.max(1, maxPly - minPly + 1);
  const buckets = Array.from({ length: safeBucketCount }, () => [] as PgnTrainingCandidate[]);

  for (const candidate of candidates) {
    const bucketIndex = Math.min(
      safeBucketCount - 1,
      Math.floor(((candidate.ply - minPly) / span) * safeBucketCount),
    );
    buckets[bucketIndex]?.push(candidate);
  }

  return buckets;
}

function sortCandidatesByQuality(
  candidates: PgnTrainingCandidate[],
  gamePlyCount: number,
): PgnTrainingCandidate[] {
  return [...candidates].sort(
    (a, b) => scoreCandidate(a, gamePlyCount) - scoreCandidate(b, gamePlyCount),
  );
}

export function selectPgnTrainingDetectionCandidates(
  candidates: PgnTrainingCandidate[],
  gamePlyCount: number,
  options?: CandidateBuildOptions,
): PgnTrainingCandidate[] {
  if (candidates.length === 0) return [];
  const targetCount = options?.targetCount ?? PGN_TRAINING_TARGET_POSITIONS;
  const maxCandidates = options?.maxCandidates ?? PGN_TRAINING_MAX_DETECTION_CANDIDATES;
  const minSpacingPlies = options?.minSpacingPlies ?? PGN_TRAINING_MIN_SPACING_PLIES;
  const primaryBucketCount = Math.max(1, Math.min(targetCount, maxCandidates));
  const primaryBuckets = buildTimelineBuckets(candidates, primaryBucketCount).map((bucket) =>
    sortCandidatesByQuality(bucket, gamePlyCount),
  );
  const selected: PgnTrainingCandidate[] = [];
  const selectedIds = new Set<string>();

  const tryAddCandidate = (candidate: PgnTrainingCandidate): boolean => {
    if (selected.length >= maxCandidates) return false;
    if (selectedIds.has(candidate.id)) return false;
    const tooClose = selected.some(
      (existing) => Math.abs(existing.ply - candidate.ply) < minSpacingPlies,
    );
    if (tooClose) return false;
    selected.push(candidate);
    selectedIds.add(candidate.id);
    return true;
  };

  for (const bucket of primaryBuckets) {
    for (const candidate of bucket) {
      if (tryAddCandidate(candidate)) break;
    }
  }

  const maxBucketDepth = Math.max(...primaryBuckets.map((bucket) => bucket.length), 0);
  for (let depth = 1; depth < maxBucketDepth; depth += 1) {
    if (selected.length >= maxCandidates) break;
    for (const bucket of primaryBuckets) {
      if (selected.length >= maxCandidates) break;
      const candidate = bucket[depth];
      if (!candidate) continue;
      tryAddCandidate(candidate);
    }
  }

  if (selected.length < maxCandidates) {
    for (const candidate of sortCandidatesByQuality(candidates, gamePlyCount)) {
      if (selected.length >= maxCandidates) break;
      tryAddCandidate(candidate);
    }
  }

  return selected;
}

export function selectPgnTrainingFallbackCandidates(
  candidates: PgnTrainingCandidate[],
  options?: {
    targetCount?: number;
    minSpacingPlies?: number;
  },
): PgnTrainingCandidate[] {
  if (candidates.length === 0) return [];
  const targetCount = options?.targetCount ?? PGN_TRAINING_TARGET_POSITIONS;
  const minSpacingPlies = Math.max(1, options?.minSpacingPlies ?? PGN_TRAINING_MIN_SPACING_PLIES);
  const sorted = [...candidates].sort((a, b) => a.ply - b.ply);
  const bucketCount = Math.min(targetCount, sorted.length);
  const selected: PgnTrainingCandidate[] = [];
  const selectedIds = new Set<string>();

  const tryAddCandidate = (candidate: PgnTrainingCandidate, enforceSpacing: boolean): boolean => {
    if (selected.length >= targetCount) return false;
    if (selectedIds.has(candidate.id)) return false;
    if (
      enforceSpacing &&
      selected.some((existing) => Math.abs(existing.ply - candidate.ply) < minSpacingPlies)
    ) {
      return false;
    }
    selected.push(candidate);
    selectedIds.add(candidate.id);
    return true;
  };

  for (let bucketIndex = 0; bucketIndex < bucketCount; bucketIndex += 1) {
    const centeredIndex = Math.min(
      sorted.length - 1,
      Math.round(((bucketIndex + 0.5) * sorted.length) / bucketCount - 0.5),
    );
    const preferred = sorted[centeredIndex];
    if (!preferred) continue;
    if (tryAddCandidate(preferred, true)) continue;

    for (let offset = 1; offset < sorted.length; offset += 1) {
      const right = sorted[centeredIndex + offset];
      if (right && tryAddCandidate(right, true)) break;
      const left = sorted[centeredIndex - offset];
      if (left && tryAddCandidate(left, true)) break;
    }
  }

  if (selected.length < targetCount) {
    for (const candidate of sorted) {
      if (selected.length >= targetCount) break;
      tryAddCandidate(candidate, false);
    }
  }

  return selected.sort((a, b) => a.ply - b.ply);
}

export function candidateToPositionRow(candidate: PgnTrainingCandidate, scoreCp: number | null): PositionRow {
  const sideName =
    candidate.playerColor === "white"
      ? candidate.headers.White ?? "White"
      : candidate.headers.Black ?? "Black";
  const opponentName =
    candidate.playerColor === "white"
      ? candidate.headers.Black ?? "Black"
      : candidate.headers.White ?? "White";
  const year = candidate.headers.Date?.match(/^(\d{4})/)?.[1];

  return {
    id: `pgn-training:${candidate.ply}:${stablePgnTrainingHash([candidate.fen, candidate.pgn].join("|"))}`,
    fen: candidate.fen,
    position_context: `Move ${candidate.moveNumber} from your uploaded game.`,
    starting_eval: scoreCp === null ? null : scoreCp / 100,
    year: year ? Number(year) : null,
    event: candidate.headers.Event ?? "Uploaded PGN",
    difficulty: null,
    tags: ["custom_pgn", candidate.phase],
    opponent_name: opponentName,
    master_name: sideName,
    master_title: null,
    player_color: candidate.playerColor,
    phase: candidate.phase,
    result: candidate.headers.Result ?? null,
    opening_eco: candidate.headers.ECO ?? null,
    opening_name: candidate.headers.Opening ?? null,
    master_line: candidate.masterLine,
    full_game_pgn: candidate.pgn,
    conclusion: "Compare your line with the original game continuation and Stockfish context.",
  };
}

export function buildPgnTrainingTitle(headers: Record<string, string>, fallback: string): string {
  const white = headers.White ?? null;
  const black = headers.Black ?? null;
  if (white && black) return `${white} vs ${black}`;
  return fallback;
}

function stablePgnTrainingHash(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}
