export type PlayerColor = "white" | "black";
export type PositionPhase = "opening" | "middlegame" | "endgame";

export type MasterLineMove = {
  move_num: number;
  san: string;
  uci: string;
  annotation?: string | null;
};

export type PositionRow = {
  id: string;
  fen: string;
  position_context?: string | null;
  starting_eval: number | null;
  year?: number | null;
  event?: string | null;
  difficulty: number | null;
  tags: string[] | null;
  opponent_name: string | null;
  master_name: string | null;
  master_title?: string | null;
  player_color: PlayerColor;
  phase: PositionPhase;
  result?: string | null;
  opening_eco?: string | null;
  opening_name?: string | null;
  master_line: MasterLineMove[];
  full_game_pgn?: string | null;
  conclusion?: string | null;
};

export function isSerializableMasterLineMove(value: unknown): value is MasterLineMove {
  if (!value || typeof value !== "object") return false;
  const move = value as Partial<MasterLineMove>;
  if (typeof move.move_num !== "number" || !Number.isFinite(move.move_num)) return false;
  if (typeof move.san !== "string" || !move.san.trim()) return false;
  if (typeof move.uci !== "string" || !move.uci.trim()) return false;
  return true;
}

export function parsePositionRow(value: unknown): PositionRow | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<PositionRow>;
  if (typeof row.id !== "string" || !row.id.trim()) return null;
  if (typeof row.fen !== "string" || !row.fen.trim()) return null;
  if (row.player_color !== "white" && row.player_color !== "black") return null;
  if (row.phase !== "opening" && row.phase !== "middlegame" && row.phase !== "endgame") {
    return null;
  }
  if (!Array.isArray(row.master_line) || !row.master_line.every(isSerializableMasterLineMove)) {
    return null;
  }

  return {
    id: row.id,
    fen: row.fen,
    position_context: row.position_context ?? null,
    starting_eval:
      typeof row.starting_eval === "number" && Number.isFinite(row.starting_eval)
        ? row.starting_eval
        : null,
    year: typeof row.year === "number" && Number.isFinite(row.year) ? row.year : null,
    event: row.event ?? null,
    difficulty:
      typeof row.difficulty === "number" && Number.isFinite(row.difficulty)
        ? row.difficulty
        : null,
    tags: Array.isArray(row.tags)
      ? row.tags.filter((tag): tag is string => typeof tag === "string")
      : null,
    opponent_name: row.opponent_name ?? null,
    master_name: row.master_name ?? null,
    master_title: row.master_title ?? null,
    player_color: row.player_color,
    phase: row.phase,
    result: row.result ?? null,
    opening_eco: row.opening_eco ?? null,
    opening_name: row.opening_name ?? null,
    master_line: row.master_line.map((move) => ({
      move_num: move.move_num,
      san: move.san,
      uci: move.uci,
      annotation: move.annotation ?? null,
    })),
    full_game_pgn: row.full_game_pgn ?? null,
    conclusion: row.conclusion ?? null,
  };
}
