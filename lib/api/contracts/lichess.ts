import type { ApiErrorResponse, ApiOkResponse } from "@/lib/api/contracts/common";

export type LichessLinkedAccount = {
  connected_at: string;
  lichess_id: string;
  profile_url: string;
  username: string;
};

export type LichessAccountResponse =
  | { account: LichessLinkedAccount | null }
  | ApiErrorResponse;

export type DisconnectLichessAccountResponse = ApiOkResponse | ApiErrorResponse;

export type LichessRecentGame = {
  id: string;
  pgn: string;
  event: string | null;
  site: string | null;
  date: string | null;
  white: string;
  black: string;
  whiteRating: number | null;
  blackRating: number | null;
  result: string | null;
  opening: string | null;
  eco: string | null;
  timeControl: string | null;
};

export type LichessRecentGamesResponse =
  | { games: LichessRecentGame[]; username: string }
  | ApiErrorResponse;
