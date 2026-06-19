import { Chess, type Move } from "chess.js";
import { normalizePgnForImport } from "@/lib/pgn-normalization";
import type { PlayerColor, PositionRow } from "@/lib/position-row";
import { TRAINING_PATH_LAUNCH_UNITS, type TrainingPathUnit } from "@/lib/training-path-lessons";
import type { TrainingPathProgress } from "@/lib/training-path-progress";

export type GuessTheMoveSide = PlayerColor;

export type GuessTheMoveMainlineMove = {
  ply: number;
  moveNumber: number;
  side: GuessTheMoveSide;
  san: string;
  uci: string;
  beforeFen: string;
  afterFen: string;
};

export type GuessTheMoveGame = {
  pgn: string;
  gameHash: string;
  headers: Record<string, string>;
  rootFen: string;
  startsFromFen: boolean;
  moves: GuessTheMoveMainlineMove[];
};

export type GuessTheMoveCandidateGame = {
  id: string;
  sourcePositionId: string;
  gameHash: string;
  pgn: string;
  headers: Record<string, string>;
  rootFen: string;
  startsFromFen: boolean;
  targetSide: GuessTheMoveSide;
  targetPlayerName: string | null;
  opponentName: string | null;
  event: string | null;
  year: number | null;
  result: string | null;
  moveCount: number;
  moves: GuessTheMoveMainlineMove[];
  targetMoves: GuessTheMoveMainlineMove[];
};

export type GuessTheMoveUnlockedLesson = {
  unitId: string;
  unitTitle: string;
  lessonId: string;
  lessonTitle: string;
  isCurrent: boolean;
  isCompleted: boolean;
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
    if (normalized) headers[key] = normalized;
  }
  return headers;
}

function moveToUci(move: Move): string {
  return `${move.from}${move.to}${move.promotion ?? ""}`.toLowerCase();
}

function sideFromTurn(turn: "w" | "b"): GuessTheMoveSide {
  return turn === "w" ? "white" : "black";
}

function moveNumberFromFen(fen: string): number {
  const fullMove = Number.parseInt(fen.split(" ")[5] ?? "", 10);
  return Number.isFinite(fullMove) && fullMove > 0 ? fullMove : 1;
}

function hashPgn(pgn: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < pgn.length; index += 1) {
    hash ^= pgn.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function parseYear(value: number | string | null | undefined): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value !== "string") return null;
  const match = value.match(/\b(1[5-9]\d{2}|20\d{2})\b/);
  if (!match?.[1]) return null;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function parsePlayerColor(value: unknown): GuessTheMoveSide | null {
  return value === "white" || value === "black" ? value : null;
}

export function normalizeGuessTheMoveUci(uci: string): string {
  return uci.trim().toLowerCase();
}

export function isSameGuessTheMoveMove(leftUci: string, rightUci: string): boolean {
  return normalizeGuessTheMoveUci(leftUci) === normalizeGuessTheMoveUci(rightUci);
}

export function parseGuessTheMovePgn(rawPgn: string): GuessTheMoveGame {
  const pgn = normalizePgnForImport(rawPgn);
  if (!pgn) {
    throw new Error("Missing full-game PGN.");
  }

  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : "The full-game PGN could not be parsed.");
  }

  const headers = normalizeHeaders(chess.getHeaders());
  const rootFen = headers.FEN ?? new Chess().fen();
  const replay = new Chess(rootFen);
  const moves = (chess.history({ verbose: true }) as Move[]).map((move, index) => {
    const beforeFen = replay.fen();
    const side = sideFromTurn(replay.turn());
    const moveNumber = moveNumberFromFen(beforeFen);
    const applied = replay.move({
      from: move.from,
      to: move.to,
      promotion: move.promotion,
    });
    if (!applied) {
      throw new Error(`The full-game PGN could not be replayed at ply ${index + 1}.`);
    }
    return {
      ply: index,
      moveNumber,
      side,
      san: move.san,
      uci: moveToUci(move),
      beforeFen,
      afterFen: replay.fen(),
    };
  });

  if (moves.length === 0) {
    throw new Error("The full-game PGN has no moves.");
  }

  return {
    pgn,
    gameHash: hashPgn(pgn),
    headers,
    rootFen,
    startsFromFen: Boolean(headers.FEN),
    moves,
  };
}

export function getGuessTheMoveTargetMoves(
  game: Pick<GuessTheMoveGame, "moves">,
  targetSide: GuessTheMoveSide,
): GuessTheMoveMainlineMove[] {
  return game.moves.filter((move) => move.side === targetSide);
}

export function resolveGuessTheMoveTargetSide(
  position: Pick<PositionRow, "player_color" | "result">,
  gameHeaders?: Record<string, string>,
): GuessTheMoveSide {
  const result = cleanHeaderValue(gameHeaders?.Result) ?? position.result ?? null;
  if (result === "1-0") return "white";
  if (result === "0-1") return "black";
  return parsePlayerColor(position.player_color) ?? "white";
}

export function buildGuessTheMoveCandidateGames(
  positions: readonly PositionRow[],
): GuessTheMoveCandidateGame[] {
  const byGameHash = new Map<string, GuessTheMoveCandidateGame>();

  for (const position of positions) {
    const rawPgn = position.full_game_pgn?.trim();
    if (!rawPgn) continue;

    let game: GuessTheMoveGame;
    try {
      game = parseGuessTheMovePgn(rawPgn);
    } catch {
      continue;
    }

    if (byGameHash.has(game.gameHash)) continue;

    const targetSide = resolveGuessTheMoveTargetSide(position, game.headers);
    const targetMoves = getGuessTheMoveTargetMoves(game, targetSide);
    if (targetMoves.length === 0) continue;

    const targetPlayerName =
      targetSide === "white"
        ? cleanHeaderValue(game.headers.White) ?? position.master_name
        : cleanHeaderValue(game.headers.Black) ?? position.master_name;
    const opponentName =
      targetSide === "white"
        ? cleanHeaderValue(game.headers.Black) ?? position.opponent_name
        : cleanHeaderValue(game.headers.White) ?? position.opponent_name;

    byGameHash.set(game.gameHash, {
      id: `gtm:${game.gameHash}`,
      sourcePositionId: position.id,
      gameHash: game.gameHash,
      pgn: game.pgn,
      headers: game.headers,
      rootFen: game.rootFen,
      startsFromFen: game.startsFromFen,
      targetSide,
      targetPlayerName,
      opponentName,
      event: cleanHeaderValue(game.headers.Event) ?? position.event ?? null,
      year: position.year ?? parseYear(game.headers.Date),
      result: cleanHeaderValue(game.headers.Result) ?? position.result ?? null,
      moveCount: game.moves.length,
      moves: game.moves,
      targetMoves,
    });
  }

  return Array.from(byGameHash.values());
}

export function didGuessTheMoveTargetSideWin(
  game: Pick<GuessTheMoveCandidateGame, "targetSide" | "result">,
): boolean {
  if (game.result === "1-0") return game.targetSide === "white";
  if (game.result === "0-1") return game.targetSide === "black";
  return false;
}

export function filterFacingChampionGuessTheMoveGames(
  games: readonly GuessTheMoveCandidateGame[],
  expectedOpponentName: string | null | undefined,
): GuessTheMoveCandidateGame[] {
  const normalizedOpponent = expectedOpponentName?.trim().toLowerCase();
  if (!normalizedOpponent) return [...games];

  return games.filter((game) => {
    const opponentName = game.opponentName?.toLowerCase() ?? "";
    return opponentName.includes(normalizedOpponent) && didGuessTheMoveTargetSideWin(game);
  });
}

export function resolveGuessTheMoveUnlockedLessons(
  progress: Pick<TrainingPathProgress, "lessons">,
  units: readonly TrainingPathUnit[] = TRAINING_PATH_LAUNCH_UNITS,
): GuessTheMoveUnlockedLesson[] {
  const completedLessonIds = new Set(Object.keys(progress.lessons));
  const unlocked: GuessTheMoveUnlockedLesson[] = [];
  let currentLessonSeen = false;

  for (const unit of units) {
    for (const lesson of unit.lessons) {
      const isCompleted = completedLessonIds.has(lesson.id);
      const isCurrent = !isCompleted && !currentLessonSeen;

      if (isCompleted || isCurrent) {
        unlocked.push({
          unitId: unit.id,
          unitTitle: unit.title,
          lessonId: lesson.id,
          lessonTitle: lesson.title,
          isCurrent,
          isCompleted,
        });
      }

      if (isCurrent) currentLessonSeen = true;
    }
  }

  return unlocked;
}
