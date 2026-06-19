export type SupportedVariant = "atomic" | "crazyhouse";

export type VariantSide = "white" | "black";

export type VariantSquare = `${"a" | "b" | "c" | "d" | "e" | "f" | "g" | "h"}${
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"}`;

export type VariantPocketRole = "pawn" | "knight" | "bishop" | "rook" | "queen";

export type VariantBoardMove = {
  from: VariantSquare;
  kind: "board";
  promotion: string | null;
  to: VariantSquare;
  uci: string;
};

export type VariantDropMove = {
  kind: "drop";
  role: VariantPocketRole;
  to: VariantSquare;
  uci: string;
};

export type VariantMove = VariantBoardMove | VariantDropMove;

export type VariantPocket = Record<VariantPocketRole, number>;

export type VariantPocketState = Record<VariantSide, VariantPocket>;

export type VariantLegalDropDestinations = Record<VariantPocketRole, readonly VariantSquare[]>;

export type VariantReplayMoment = {
  fen: string;
  gameOver: boolean;
  legalMoveCount: number;
  masterLineUci: string[];
  ply: number;
  sideToMove: VariantSide;
};

export type VariantReplayMove = VariantMove & {
  fenAfter: string;
  fenBefore: string;
  ply: number;
  san: string;
  side: VariantSide;
};

export type VariantBoardReplayMove = VariantReplayMove & VariantBoardMove;
export type VariantDropReplayMove = VariantReplayMove & VariantDropMove;

export type VariantReplayResult = {
  finalFen: string;
  fens: string[];
  headers: Record<string, string>;
  moments: VariantReplayMoment[];
  moves: VariantReplayMove[];
  movesUci: string[];
  variant: SupportedVariant;
};

export type VariantLineReplayResult = {
  finalFen: string;
  fens: string[];
  moves: VariantReplayMove[];
};

export type VariantAnalysisResult = {
  bestMoveUci: string | null;
  depthReached: number;
  mateIn: number | null;
  scoreCp: number | null;
};

export type VariantAnalysisOptions = {
  depth?: number;
  movetimeMs?: number;
  onProgress?: (result: VariantAnalysisResult) => void;
  priority?: "high" | "normal";
  signal?: AbortSignal;
};

export type VariantAnalysisEngine = {
  analyze: (fen: string, options?: VariantAnalysisOptions) => Promise<VariantAnalysisResult>;
  dispose: () => void;
};

export type VariantLegalMove = VariantMove & {
  san: string;
};

export type VariantBoardLegalMove = VariantLegalMove & VariantBoardMove;
export type VariantDropLegalMove = VariantLegalMove & VariantDropMove;

export type VariantRulesSession = {
  applyMove: (uci: string) => boolean;
  dispose: () => void;
  fen: () => string;
  isGameOver: () => boolean;
  legalDrops: () => VariantLegalDropDestinations;
  legalMoves: () => VariantLegalMove[];
  pockets: () => VariantPocketState;
  result: () => string;
  sanForMove: (uci: string) => string | null;
  sideToMove: () => VariantSide;
};
