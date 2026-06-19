import { describe, expect, it } from "vitest";
import {
  buildGuessTheMoveCandidateGames,
  didGuessTheMoveTargetSideWin,
  filterFacingChampionGuessTheMoveGames,
  getGuessTheMoveTargetMoves,
  isSameGuessTheMoveMove,
  parseGuessTheMovePgn,
  resolveGuessTheMoveUnlockedLessons,
} from "@/lib/guess-the-move";
import type { PositionRow } from "@/lib/position-row";
import type { TrainingPathUnit } from "@/lib/training-path-lessons";

const SAMPLE_PGN = `[Event "Training Game"]
[Site "yourline"]
[Date "2024.05.01"]
[Round "?"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]

1. e4 { central control } e5 $1 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 1-0`;

const FEN_HEADER_PGN = `[Event "FEN Start"]
[Site "yourline"]
[Date "2023.04.02"]
[Round "?"]
[White "Alice"]
[Black "Bob"]
[Result "*"]
[SetUp "1"]
[FEN "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 1"]

1... e5 2. Nf3 Nc6 *`;

const SHORT_PGN = `[Event "Short"]
[White "Mini"]
[Black "Tiny"]
[Result "*"]

1. e4 e5 *`;

const STEINITZ_LOSS_PGN = `[Event "Facing Test"]
[Site "yourline"]
[Date "1885.01.01"]
[Round "?"]
[White "Alice"]
[Black "Wilhelm Steinitz"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 1-0`;

const STEINITZ_WIN_PGN = `[Event "Facing Test"]
[Site "yourline"]
[Date "1885.01.01"]
[Round "?"]
[White "Wilhelm Steinitz"]
[Black "Alice"]
[Result "0-1"]

1. e4 e5 2. Nf3 Nc6 0-1`;

const STEINITZ_UNKNOWN_RESULT_PGN = `[Event "Facing Test"]
[Site "yourline"]
[Date "1885.01.01"]
[Round "?"]
[White "Alice"]
[Black "Wilhelm Steinitz"]
[Result "*"]

1. e4 e5 2. Nf3 Nc6 *`;

const WRONG_OPPONENT_WIN_PGN = `[Event "Facing Test"]
[Site "yourline"]
[Date "1885.01.01"]
[Round "?"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 1-0`;

function makePosition(overrides: Partial<PositionRow>): PositionRow {
  return {
    id: "position-1",
    fen: "8/8/8/8/8/8/8/8 w - - 0 1",
    starting_eval: null,
    difficulty: null,
    tags: null,
    opponent_name: "Bob",
    master_name: "Alice",
    player_color: "white",
    phase: "middlegame",
    result: "1-0",
    master_line: [],
    full_game_pgn: SAMPLE_PGN,
    ...overrides,
  };
}

function makeUnit(id: string, lessonIds: string[]): TrainingPathUnit {
  return {
    id,
    title: id,
    subtitle: id,
    description: id,
    color: "#000000",
    releaseState: "launch",
    lessons: lessonIds.map((lessonId) => ({
      id: lessonId,
      title: lessonId,
      summary: lessonId,
      type: "lesson",
      estimatedMinutes: 8,
      targetCount: 5,
      defaultStatus: "locked",
      filters: { phase: "middlegame" },
    })),
  };
}

describe("guess the move helpers", () => {
  it("parses a full PGN into replayable mainline moves", () => {
    const game = parseGuessTheMovePgn(SAMPLE_PGN);

    expect(game.headers.White).toBe("Alice");
    expect(game.headers.Black).toBe("Bob");
    expect(game.startsFromFen).toBe(false);
    expect(game.moves[0]).toMatchObject({
      ply: 0,
      moveNumber: 1,
      side: "white",
      san: "e4",
      uci: "e2e4",
    });
    expect(game.moves[1]).toMatchObject({
      ply: 1,
      moveNumber: 1,
      side: "black",
      san: "e5",
      uci: "e7e5",
    });
    expect(game.moves.every((move) => move.beforeFen && move.afterFen)).toBe(true);
  });

  it("handles FEN-header games where black moves first", () => {
    const game = parseGuessTheMovePgn(FEN_HEADER_PGN);

    expect(game.startsFromFen).toBe(true);
    expect(game.moves[0]).toMatchObject({
      ply: 0,
      moveNumber: 1,
      side: "black",
      san: "e5",
      uci: "e7e5",
    });
    expect(getGuessTheMoveTargetMoves(game, "black")[0]?.uci).toBe("e7e5");
  });

  it("builds candidate games from position rows, rejects bad PGNs, and dedupes repeated games", () => {
    const candidates = buildGuessTheMoveCandidateGames([
      makePosition({ id: "same-game-a", full_game_pgn: SAMPLE_PGN, player_color: "white" }),
      makePosition({ id: "same-game-b", full_game_pgn: SAMPLE_PGN, player_color: "white" }),
      makePosition({ id: "bad", full_game_pgn: "not a pgn", player_color: "white" }),
      makePosition({ id: "missing", full_game_pgn: null, player_color: "white" }),
      makePosition({ id: "fen-game", full_game_pgn: FEN_HEADER_PGN, player_color: "black" }),
      makePosition({ id: "short", full_game_pgn: SHORT_PGN, player_color: "white" }),
    ]);

    expect(candidates).toHaveLength(3);
    expect(candidates.map((candidate) => candidate.sourcePositionId)).toEqual([
      "same-game-a",
      "fen-game",
      "short",
    ]);
    expect(candidates[0]?.targetPlayerName).toBe("Alice");
    expect(candidates[0]?.opponentName).toBe("Bob");
    expect(candidates[1]?.targetSide).toBe("black");
    expect(candidates[1]?.targetMoves[0]?.uci).toBe("e7e5");
  });

  it("filters Facing the Champion candidates to winning games against the named opponent", () => {
    const candidates = buildGuessTheMoveCandidateGames([
      makePosition({
        id: "winner-vs-steinitz",
        full_game_pgn: STEINITZ_LOSS_PGN,
        opponent_name: "Wilhelm Steinitz",
      }),
      makePosition({
        id: "black-winner-vs-steinitz",
        full_game_pgn: STEINITZ_WIN_PGN,
        opponent_name: "Wilhelm Steinitz",
      }),
      makePosition({
        id: "unknown-result-vs-steinitz",
        full_game_pgn: STEINITZ_UNKNOWN_RESULT_PGN,
        opponent_name: "Wilhelm Steinitz",
        result: "*",
      }),
      makePosition({
        id: "wrong-opponent",
        full_game_pgn: WRONG_OPPONENT_WIN_PGN,
        opponent_name: "Bob",
      }),
    ]);

    const facingSteinitz = filterFacingChampionGuessTheMoveGames(candidates, "Steinitz");

    expect(facingSteinitz.map((candidate) => candidate.sourcePositionId)).toEqual([
      "winner-vs-steinitz",
      "black-winner-vs-steinitz",
    ]);
    expect(facingSteinitz.every(didGuessTheMoveTargetSideWin)).toBe(true);
    expect(facingSteinitz.every((candidate) => candidate.opponentName?.includes("Steinitz"))).toBe(
      true,
    );
  });

  it("compares moves by normalized UCI", () => {
    expect(isSameGuessTheMoveMove(" E2E4 ", "e2e4")).toBe(true);
    expect(isSameGuessTheMoveMove("e7e8q", "e7e8n")).toBe(false);
  });

  it("resolves completed lessons plus the current available lesson", () => {
    const units = [makeUnit("unit-a", ["a1", "a2"]), makeUnit("unit-b", ["b1"])];
    const unlocked = resolveGuessTheMoveUnlockedLessons(
      {
        lessons: {
          a1: {
            lessonId: "a1",
            attempts: 1,
            bestAccuracy: 80,
            lastAccuracy: 80,
            bestStars: 2,
            updatedAt: 1,
          },
        },
      },
      units,
    );

    expect(unlocked.map((lesson) => lesson.lessonId)).toEqual(["a1", "a2"]);
    expect(unlocked[0]).toMatchObject({ isCompleted: true, isCurrent: false });
    expect(unlocked[1]).toMatchObject({ isCompleted: false, isCurrent: true });
  });
});
