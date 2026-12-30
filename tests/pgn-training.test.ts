import { findImportMoments } from "@/lib/import-training-moments";
import { describe, expect, it, vi } from "vitest";
import {
  buildPgnTrainingCandidates,
  buildPgnTrainingFallbackCandidatePool,
  candidateToPositionRow,
  isBalancedTrainingEval,
  parsePgnTrainingGame,
  selectPgnTrainingDetectionCandidates,
  selectPgnTrainingFallbackCandidates,
  PGN_TRAINING_REFERENCE_PLIES,
} from "@/lib/pgn-training";

const SAMPLE_PGN = `[Event "Casual Game"]
[Site "yourline"]
[Date "2026.04.24"]
[Round "?"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]
[ECO "C60"]
[Opening "Ruy Lopez"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5
7. Bb3 d6 8. c3 O-O 9. h3 Nb8 10. d4 Nbd7 11. Nbd2 Bb7 12. Bc2 Re8
13. Nf1 Bf8 14. Ng3 g6 15. a4 c5 16. d5 c4 17. Be3 Qc7 18. Qd2 Nc5
19. Nh2 Bg7 20. Ng4 Nxg4 21. hxg4 Qd7 22. f3 Rec8 23. Kf2 Qe7
24. Rh1 Nd3+ 25. Bxd3 cxd3 26. Qxd3 bxa4 27. Rxa4 a5 28. c4 Ba6
29. b3 Rcb8 30. Rha1 Qc7 31. Rxa5 Bb7 32. Rxa8 Rxa8 33. Rxa8+ Bxa8
34. b4 Bb7 35. c5 Bf8 36. c6 Bc8 37. b5 Be7 38. b6 Qb8 39. Qa3 Bd8
40. Qa7 1-0`;

const SHORT_PLAYABLE_PGN = `[Event "Short Game"]
[Site "yourline"]
[Date "2026.04.24"]
[Round "?"]
[White "Alice"]
[Black "Bob"]
[Result "*"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5
7. Bb3 d6 8. c3 O-O 9. h3 Nb8 10. d4 Nbd7 *`;

const EN_PASSANT_SUFFIX_PGN = `[Event "En Passant Test"]
[Site "yourline Test"]
[Date "2026.05.03"]
[Round "1"]
[White "EPWhite"]
[Black "EPBlack"]
[Result "*"]

1. e4 c5 2. e5 d5 3. exd6 e.p. Nf6 4. Nf3 e6 5. Bb5+ Bd7
6. Bxd7+ Nbxd7 7. O-O Bxd6 8. d4 O-O 9. c4 Rc8 10. b3 Re8
11. Nc3 *`;

describe("pgn training", () => {
  it("parses PGN headers and move history", () => {
    const game = parsePgnTrainingGame(SAMPLE_PGN);

    expect(game.headers.White).toBe("Alice");
    expect(game.headers.Black).toBe("Bob");
    expect(game.moves.length).toBeGreaterThan(60);
  });

  it("accepts common en-passant e.p. suffixes", () => {
    const game = parsePgnTrainingGame(EN_PASSANT_SUFFIX_PGN);

    expect(game.headers.Event).toBe("En Passant Test");
    expect(game.moves.map((move) => move.san)).toContain("exd6");
    expect(game.moves.length).toBeGreaterThanOrEqual(20);
  });

  it("builds candidate positions only for the requested side", () => {
    const game = parsePgnTrainingGame(SAMPLE_PGN);
    const whiteCandidates = buildPgnTrainingCandidates(game, "white");
    const blackCandidates = buildPgnTrainingCandidates(game, "black");

    expect(whiteCandidates.length).toBeGreaterThan(0);
    expect(blackCandidates.length).toBeGreaterThan(0);
    expect(whiteCandidates.every((candidate) => candidate.playerColor === "white")).toBe(true);
    expect(blackCandidates.every((candidate) => candidate.playerColor === "black")).toBe(true);
    expect(whiteCandidates[0]?.masterLine).toHaveLength(PGN_TRAINING_REFERENCE_PLIES);
  });

  it("filters candidate positions by game phase", () => {
    const game = parsePgnTrainingGame(SAMPLE_PGN);
    const middlegameCandidates = buildPgnTrainingCandidates(game, "white", {
      phase: "middlegame",
      minStartPly: 0,
      maxMaterialBalanceCp: null,
    });

    expect(middlegameCandidates.length).toBeGreaterThan(0);
    expect(middlegameCandidates.every((candidate) => candidate.phase === "middlegame")).toBe(true);
  });

  it("keeps detection candidates spaced out and capped", () => {
    const game = parsePgnTrainingGame(SAMPLE_PGN);
    const candidates = buildPgnTrainingCandidates(game, "white");
    const selected = selectPgnTrainingDetectionCandidates(candidates, game.moves.length, {
      maxCandidates: 4,
      minSpacingPlies: 8,
    });

    expect(selected.length).toBeLessThanOrEqual(4);
    for (let left = 0; left < selected.length; left += 1) {
      for (let right = left + 1; right < selected.length; right += 1) {
        expect(Math.abs((selected[left]?.ply ?? 0) - (selected[right]?.ply ?? 0))).toBeGreaterThanOrEqual(8);
      }
    }
  });

  it("prioritizes timeline spread before backup candidates", () => {
    const game = parsePgnTrainingGame(SAMPLE_PGN);
    const candidates = buildPgnTrainingCandidates(game, "white");
    const selected = selectPgnTrainingDetectionCandidates(candidates, game.moves.length, {
      targetCount: 5,
      maxCandidates: 5,
      minSpacingPlies: 8,
    });
    const plies = selected.map((candidate) => candidate.ply);

    expect(selected).toHaveLength(5);
    expect(Math.max(...plies) - Math.min(...plies)).toBeGreaterThanOrEqual(36);
  });

  it("selects fallback positions across the game timeline", () => {
    const game = parsePgnTrainingGame(SAMPLE_PGN);
    const candidates = buildPgnTrainingCandidates(game, "white");
    const selected = selectPgnTrainingFallbackCandidates(candidates, {
      targetCount: 5,
      minSpacingPlies: 8,
    });
    const plies = selected.map((candidate) => candidate.ply);

    expect(selected).toHaveLength(5);
    expect(plies).toEqual([...plies].sort((a, b) => a - b));
    expect(Math.max(...plies) - Math.min(...plies)).toBeGreaterThanOrEqual(36);
  });

  it("builds a loose fallback pool when strict candidates are too scarce", () => {
    const game = parsePgnTrainingGame(SHORT_PLAYABLE_PGN);
    const strictCandidates = buildPgnTrainingCandidates(game, "white");
    const fallbackPool = buildPgnTrainingFallbackCandidatePool(game, "white");
    const selected = selectPgnTrainingFallbackCandidates(fallbackPool, {
      targetCount: 5,
    });
    const plies = selected.map((candidate) => candidate.ply);

    expect(strictCandidates.length).toBeLessThan(5);
    expect(selected).toHaveLength(5);
    expect(plies).toEqual([...plies].sort((a, b) => a - b));
  });

  it("accepts only balanced non-mate evals", () => {
    expect(isBalancedTrainingEval(0, null)).toBe(true);
    expect(isBalancedTrainingEval(120, null)).toBe(true);
    expect(isBalancedTrainingEval(121, null)).toBe(false);
    expect(isBalancedTrainingEval(0, 3)).toBe(false);
    expect(isBalancedTrainingEval(null, null)).toBe(false);
  });

  it("converts an accepted candidate to a PositionRow for QuickPlayClient", () => {
    const game = parsePgnTrainingGame(SAMPLE_PGN);
    const candidate = buildPgnTrainingCandidates(game, "white")[0];
    expect(candidate).toBeDefined();

    const row = candidateToPositionRow(candidate!, 42);

    expect(row.id.startsWith("pgn-training:")).toBe(true);
    expect(row.player_color).toBe("white");
    expect(row.master_name).toBe("Alice");
    expect(row.opponent_name).toBe("Bob");
    expect(row.starting_eval).toBe(0.42);
    expect(row.full_game_pgn).toContain("Ruy Lopez");
  });
});

describe("import analysis", () => {
  it("checks even short game fallbacks and orders them by game ply", async () => {
    const evaluate = vi.fn(async () => ({ scoreCp: 10, mateIn: null }));
    const result = await findImportMoments(parsePgnTrainingGame(SHORT_PLAYABLE_PGN), "white", "any",
      new AbortController().signal, evaluate, vi.fn());
    expect(result.selected).toHaveLength(4);
    const plies = result.selected.map(item => item.candidate.ply);
    expect(plies).toEqual([...plies].sort((a,b) => a - b));
    expect(result.selected.every(item => item.scoreCp === 10)).toBe(true);
    expect(evaluate).toHaveBeenCalledTimes(result.checked);
  });

  it("does not recycle known mates or lost positions when short of candidates", async () => {
    let n = 0;
    const evaluate = async () => ++n % 2 ? {scoreCp: null, mateIn: 2} : {scoreCp: -850, mateIn: null};
    const result = await findImportMoments(parsePgnTrainingGame(SAMPLE_PGN), "white", "any",
      new AbortController().signal, evaluate, vi.fn());
    expect(n).toBeGreaterThan(3);
    expect(n).toBeLessThanOrEqual(12);
    expect(result.selected).toEqual([]);
  });

  it("reports an engine failure instead of returning unchecked positions", async () => {
    await expect(findImportMoments(parsePgnTrainingGame(SAMPLE_PGN), "black", "any",
      new AbortController().signal, async () => ({scoreCp: null, mateIn: null}), vi.fn())).rejects.toThrow("Stockfish");
  });

  it("stops after cancellation without emitting stale progress", async () => {
    const controller = new AbortController();
    const progress = vi.fn();
    const evaluate = vi.fn(async () => {
      controller.abort();
      return {scoreCp: 0, mateIn: null};
    });
    await expect(findImportMoments(parsePgnTrainingGame(SAMPLE_PGN), "white", "any",
      controller.signal, evaluate, progress)).rejects.toMatchObject({ name: "AbortError" });
    expect(evaluate).toHaveBeenCalledTimes(1);
    expect(progress).not.toHaveBeenCalled();
  });
});
