import type { PositionFilters } from "@/lib/position-filters";
import type { PositionRow } from "@/lib/position-row";

export type PositionRevealContextRow = {
  id: string;
  full_game_pgn: string | null;
  event: string | null;
  year: number | null;
  result: string | null;
  master_name: string | null;
  opponent_name: string | null;
  position_context: string | null;
  conclusion: string | null;
};

export type PositionSearchRequest = {
  filters: PositionFilters;
  targetCount: number;
  seed: number;
};

export type PositionSearchResponse =
  | { positions: PositionRow[] }
  | { error: string };

export type PositionsByIdsRequest = {
  ids: string[];
};

export type PositionsByIdsResponse =
  | { positions: PositionRow[] }
  | { error: string };

export type PositionRevealResponse =
  | { position: PositionRevealContextRow | null }
  | { error: string };
