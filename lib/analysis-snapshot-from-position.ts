import { Chess, Move } from "chess.js";
import {
  type AnalysisMove,
  type AnalysisSnapshot,
} from "@/lib/analysis-board-storage";
import { safeLoadFen } from "@/lib/fen-validation";

type MasterLineMove = {
  move_num?: number;
  san: string;
  uci: string;
  annotation?: string | null;
};

export type AnalysisSnapshotPosition = {
  id: string;
  fen: string;
  master_name: string | null;
  opponent_name: string | null;
  event?: string | null;
  year?: number | null;
  opening_name?: string | null;
  result?: string | null;
  player_color?: "white" | "black" | null;
  full_game_pgn?: string | null;
  master_line?: MasterLineMove[] | null;
};

export type BuildAnalysisSnapshotResult = {
  snapshot: AnalysisSnapshot;
  source: "full_game" | "position_only";
};

const START_FEN = new Chess().fen();

function normalizeFenKey(fen: string): string {
  return fen.trim().split(/\s+/).slice(0, 4).join(" ");
}

function resolveSnapshotTitle(position: AnalysisSnapshotPosition): string {
  const master = position.master_name?.trim() || "Master";
  const opponent = position.opponent_name?.trim() || "Opponent";
  const year = typeof position.year === "number" ? String(position.year) : "";
  if (year) return `${master} vs ${opponent} (${year})`;
  return `${master} vs ${opponent}`;
}

function resolveColorOrientation(position: AnalysisSnapshotPosition): "white" | "black" {
  return position.player_color === "black" ? "black" : "white";
}

function buildSnapshotId(): string {
  return `analysis-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function toAnalysisMoves(history: Move[]): AnalysisMove[] {
  return history.map((move) => ({
    san: move.san,
    from: move.from,
    to: move.to,
    promotion: move.promotion ?? null,
  }));
}

function tryLoadPgn(rawPgn: string): Chess | null {
  try {
    const chess = new Chess();
    chess.loadPgn(rawPgn);
    return chess.history().length > 0 ? chess : null;
  } catch {
    return null;
  }
}

function buildNormalizedPgn(position: AnalysisSnapshotPosition, rawPgn: string): string {
  const resultMatch = rawPgn.match(/\b(1-0|0-1|1\/2-1\/2|\*)\b/);
  const resultValue = (position.result && position.result.trim()) || resultMatch?.[1] || "*";
  const movesOnly = rawPgn.replace(/\b(1-0|0-1|1\/2-1\/2|\*)\b/g, "").trim();
  const year = typeof position.year === "number" ? `${position.year}.??.??` : "????.??.??";
  const headers = [
    `[Event "${position.event ?? ""}"]`,
    `[Site ""]`,
    `[Date "${year}"]`,
    `[Round "?"]`,
    `[White "${position.master_name ?? "White"}"]`,
    `[Black "${position.opponent_name ?? "Black"}"]`,
    `[Result "${resultValue}"]`,
  ].join("\n");
  return `${headers}\n\n${movesOnly} ${resultValue}`.trim();
}

function findAnchorPly(fullMoves: AnalysisMove[], targetFen: string): number {
  const scan = new Chess();
  const targetKey = normalizeFenKey(targetFen);
  if (normalizeFenKey(scan.fen()) === targetKey) return 0;
  for (let i = 0; i < fullMoves.length; i += 1) {
    const move = fullMoves[i];
    scan.move({ from: move.from, to: move.to, promotion: move.promotion ?? undefined });
    if (normalizeFenKey(scan.fen()) === targetKey) {
      return i + 1;
    }
  }
  return -1;
}

function buildPositionOnlySnapshot(position: AnalysisSnapshotPosition): AnalysisSnapshot {
  const now = Date.now();
  const chess = new Chess();
  const validRootFen = safeLoadFen(chess, position.fen) ? position.fen : START_FEN;
  return {
    id: buildSnapshotId(),
    title: resolveSnapshotTitle(position),
    createdAt: now,
    updatedAt: now,
    rootFen: validRootFen,
    mainlineMoves: [],
    variationGroups: {},
    annotations: {},
    cursor: { kind: "mainline", ply: 0 },
    orientation: resolveColorOrientation(position),
    engineEnabled: true,
    analysisTargetDepth: 18,
    analysisMoveTimeMs: 1500,
  };
}

export function buildAnalysisSnapshotFromPosition(
  position: AnalysisSnapshotPosition,
): BuildAnalysisSnapshotResult {
  const rawPgn = position.full_game_pgn?.trim() ?? "";
  if (!rawPgn) {
    return {
      snapshot: buildPositionOnlySnapshot(position),
      source: "position_only",
    };
  }

  const normalizedPgn = buildNormalizedPgn(position, rawPgn);
  const parsedGame = tryLoadPgn(rawPgn) ?? tryLoadPgn(normalizedPgn);
  if (!parsedGame) {
    return {
      snapshot: buildPositionOnlySnapshot(position),
      source: "position_only",
    };
  }

  const history = parsedGame.history({ verbose: true }) as Move[];
  const mainlineMoves = toAnalysisMoves(history);
  const anchorPly = findAnchorPly(mainlineMoves, position.fen);
  if (anchorPly < 0) {
    return {
      snapshot: buildPositionOnlySnapshot(position),
      source: "position_only",
    };
  }

  const now = Date.now();
  return {
    snapshot: {
      id: buildSnapshotId(),
      title: resolveSnapshotTitle(position),
      createdAt: now,
      updatedAt: now,
      rootFen: START_FEN,
      mainlineMoves,
      variationGroups: {},
      annotations: {},
      cursor: { kind: "mainline", ply: anchorPly },
      orientation: resolveColorOrientation(position),
      engineEnabled: true,
      analysisTargetDepth: 18,
      analysisMoveTimeMs: 1500,
    },
    source: "full_game",
  };
}