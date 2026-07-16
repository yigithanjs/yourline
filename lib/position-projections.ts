export const POSITION_ID_COLUMNS = "id";

export const POSITION_GAMEPLAY_COLUMNS = [
  "id",
  "fen",
  "starting_eval",
  "difficulty",
  "year",
  "event",
  "result",
  "phase",
  "opening_eco",
  "opening_name",
  "master_name",
  "master_title",
  "opponent_name",
  "player_color",
  "tags",
  "master_line",
].join(",");

export const POSITION_GUESS_THE_MOVE_COLUMNS = [
  POSITION_GAMEPLAY_COLUMNS,
  "full_game_pgn",
].join(",");

export const POSITION_REVEAL_COLUMNS = [
  "id",
  "full_game_pgn",
  "event",
  "year",
  "result",
  "master_name",
  "opponent_name",
  "position_context",
  "conclusion",
].join(",");
