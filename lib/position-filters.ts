export type PositionPhase = "opening" | "middlegame" | "endgame";

export type PositionFilters = {
  phase?: PositionPhase;
  difficulty?: {
    min?: number;
    max?: number;
  };
  year?: {
    min?: number;
    max?: number;
  };
  masterNameIn?: string[];
  opponentNameIn?: string[];
  masterNameContains?: string;
  opponentNameContains?: string;
  openingNameContains?: string;
  eventContains?: string;
  tagsOverlap?: string[];
};
