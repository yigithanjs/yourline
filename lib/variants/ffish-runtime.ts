import type {
  FairyStockfish,
  ModuleOptions,
} from "ffish-es6";

import type {
  SupportedVariant,
  VariantLegalMove,
  VariantLegalDropDestinations,
  VariantLineReplayResult,
  VariantPocket,
  VariantPocketRole,
  VariantPocketState,
  VariantReplayResult,
  VariantReplayMove,
  VariantRulesSession,
  VariantSide,
  VariantSquare,
} from "@/lib/variants/variant-runtime-types";
import { joinAssetUrl, VARIANT_ASSET_BASE_URL } from "@/lib/asset-urls";
import { parseVariantMove } from "@/lib/variants/variant-move";

export const FFISH_WASM_URL = joinAssetUrl(VARIANT_ASSET_BASE_URL, "ffish.wasm");

type FfishModuleOptions = ModuleOptions & {
  wasmBinary?: Uint8Array;
};

type LoadFfishOptions = {
  wasmBinary?: Uint8Array;
  wasmUrl?: string;
};

let browserRuntimePromise: Promise<FairyStockfish> | null = null;

function normalizeVariant(value: string): SupportedVariant {
  const normalized = value.trim().toLowerCase();
  if (normalized === "atomic" || normalized === "crazyhouse") return normalized;
  throw new Error(`Unsupported variant: ${value || "unknown"}`);
}

function parseSideToMove(fen: string): VariantSide {
  return fen.split(/\s+/)[1] === "b" ? "black" : "white";
}

function parsePgnHeaders(pgn: string): Record<string, string> {
  return Object.fromEntries(
    [...pgn.matchAll(/^\[([^\s]+)\s+"(.*)"\]$/gm)].map((match) => [match[1], match[2]]),
  );
}

function stripPgnVariations(value: string): string {
  let depth = 0;
  let result = "";
  for (const character of value) {
    if (character === "(") {
      depth += 1;
    } else if (character === ")") {
      depth = Math.max(0, depth - 1);
    } else if (depth === 0) {
      result += character;
    }
  }
  return result;
}

function parsePgnMainlineSan(pgn: string): string[] {
  const moveText = pgn
    .replace(/^\[[^\]]+\]\s*$/gm, " ")
    .replace(/\{[^}]*\}/g, " ")
    .replace(/;[^\n]*/g, " ");
  return stripPgnVariations(moveText)
    .replace(/\$\d+/g, " ")
    .replace(/\d+\.(?:\.\.)?/g, " ")
    .split(/\s+/)
    .map((move) => move.trim())
    .filter((move) => move && !["1-0", "0-1", "1/2-1/2", "*"].includes(move));
}

function normalizeSanForMatching(value: string): string {
  return value
    .replace(/0/g, "O")
    .replace(/[+#]+$/g, "")
    .replace(/e\.p\.$/i, "");
}

function resolveUciMove(
  board: InstanceType<FairyStockfish["Board"]>,
  sanMove: string,
): string | null {
  const legalUci = board.legalMoves().split(/\s+/).filter(Boolean);
  const legalSan = board.legalMovesSan().split(/\s+/).filter(Boolean);
  const normalizedTarget = normalizeSanForMatching(sanMove);
  const index = legalSan.findIndex(
    (candidate) => normalizeSanForMatching(candidate) === normalizedTarget,
  );
  return index >= 0 ? legalUci[index] ?? null : null;
}

async function createFfishRuntime(options: LoadFfishOptions): Promise<FairyStockfish> {
  const { default: createModule } = await import("ffish-es6");
  const moduleOptions: FfishModuleOptions = {
    locateFile: (file) => (file === "ffish.wasm" ? options.wasmUrl ?? FFISH_WASM_URL : file),
  };
  if (options.wasmBinary) {
    moduleOptions.wasmBinary = options.wasmBinary;
  }
  return createModule(moduleOptions);
}

export function loadFfishRuntime(options: LoadFfishOptions = {}): Promise<FairyStockfish> {
  if (options.wasmBinary || options.wasmUrl) {
    return createFfishRuntime(options);
  }
  browserRuntimePromise ??= createFfishRuntime({});
  return browserRuntimePromise;
}

function parseLegalMoves(
  board: InstanceType<FairyStockfish["Board"]>,
): VariantLegalMove[] {
  const legalUci = board.legalMoves().split(/\s+/).filter(Boolean);
  const legalSan = board.legalMovesSan().split(/\s+/).filter(Boolean);
  return legalUci.flatMap((uci, index) => {
    const move = parseVariantMove(uci);
    return move ? [{ ...move, san: legalSan[index] ?? move.uci }] : [];
  });
}

function readLegalDropDestinations(
  board: InstanceType<FairyStockfish["Board"]>,
): VariantLegalDropDestinations {
  const destinations: Record<VariantPocketRole, VariantSquare[]> = {
    pawn: [],
    knight: [],
    bishop: [],
    rook: [],
    queen: [],
  };
  for (const move of parseLegalMoves(board)) {
    if (move.kind === "drop") destinations[move.role].push(move.to);
  }
  return destinations;
}

const POCKET_ROLE_BY_PIECE = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
} as const satisfies Record<string, VariantPocketRole>;

function emptyPocket(): VariantPocket {
  return { pawn: 0, knight: 0, bishop: 0, rook: 0, queen: 0 };
}

function parsePocket(value: string): VariantPocket {
  const pocket = emptyPocket();
  for (const piece of value.toLowerCase()) {
    const role = POCKET_ROLE_BY_PIECE[piece as keyof typeof POCKET_ROLE_BY_PIECE];
    if (role) pocket[role] += 1;
  }
  return pocket;
}

function readPocketState(
  board: InstanceType<FairyStockfish["Board"]>,
): VariantPocketState {
  return {
    white: parsePocket(board.pocket(true)),
    black: parsePocket(board.pocket(false)),
  };
}

function buildReplayMove({
  fenAfter,
  fenBefore,
  ply,
  san,
  side,
  uci,
}: {
  fenAfter: string;
  fenBefore: string;
  ply: number;
  san: string;
  side: VariantSide;
  uci: string;
}): VariantReplayMove {
  const move = parseVariantMove(uci);
  if (!move) {
    throw new Error(`Could not parse variant move ${uci} at ply ${ply}.`);
  }
  return { ...move, fenAfter, fenBefore, ply, san, side };
}

export async function createVariantRulesSession({
  fen,
  variant,
  wasmBinary,
}: {
  fen: string;
  variant: SupportedVariant;
  wasmBinary?: Uint8Array;
}): Promise<VariantRulesSession> {
  const ffish = await loadFfishRuntime({ wasmBinary });
  const board = new ffish.Board(variant, fen);
  return {
    applyMove: (uci) => board.push(uci),
    dispose: () => board.delete(),
    fen: () => board.fen(),
    isGameOver: () => board.isGameOver(),
    legalDrops: () => readLegalDropDestinations(board),
    legalMoves: () => parseLegalMoves(board),
    pockets: () => readPocketState(board),
    result: () => board.result(),
    sanForMove: (uci) => {
      try {
        return board.sanMove(uci) || null;
      } catch {
        return null;
      }
    },
    sideToMove: () => parseSideToMove(board.fen()),
  };
}

export async function replayVariantPgn({
  pgn,
  variant,
  wasmBinary,
}: {
  pgn: string;
  variant: SupportedVariant;
  wasmBinary?: Uint8Array;
}): Promise<VariantReplayResult> {
  const ffish = await loadFfishRuntime({ wasmBinary });
  const headers = parsePgnHeaders(pgn);
  const pgnVariant = normalizeVariant(headers.Variant ?? variant);
  if (pgnVariant !== variant) {
    throw new Error(`Expected ${variant} PGN, received ${pgnVariant}.`);
  }
  const movesSan = parsePgnMainlineSan(pgn);
  const board = new ffish.Board(variant);
  try {
    const movesUci: string[] = [];
    const moves: VariantReplayMove[] = [];
    const fens = [board.fen()];
    const moments = movesSan.map((moveSan, ply) => {
      const fen = board.fen();
      const moveUci = resolveUciMove(board, moveSan);
      if (!moveUci) {
        throw new Error(`Could not resolve ${variant} SAN move ${moveSan} at ply ${ply}.`);
      }
      const moment = {
        fen,
        gameOver: board.isGameOver(),
        legalMoveCount: board.numberLegalMoves(),
        masterLineUci: [] as string[],
        ply,
        sideToMove: parseSideToMove(fen),
      };
      movesUci.push(moveUci);
      if (!board.push(moveUci)) {
        throw new Error(`Could not apply ${variant} move ${moveUci} at ply ${ply}.`);
      }
      const fenAfter = board.fen();
      moves.push(buildReplayMove({
        fenAfter,
        fenBefore: fen,
        ply: ply + 1,
        san: moveSan,
        side: parseSideToMove(fen),
        uci: moveUci,
      }));
      fens.push(fenAfter);
      return moment;
    });
    for (const moment of moments) {
      moment.masterLineUci = movesUci.slice(moment.ply, moment.ply + 7);
    }

    return {
      finalFen: board.fen(),
      fens,
      headers,
      moments,
      moves,
      movesUci,
      variant,
    };
  } finally {
    board.delete();
  }
}

export async function replayVariantLine({
  fen,
  movesUci,
  variant,
  wasmBinary,
}: {
  fen: string;
  movesUci: string[];
  variant: SupportedVariant;
  wasmBinary?: Uint8Array;
}): Promise<VariantLineReplayResult> {
  const ffish = await loadFfishRuntime({ wasmBinary });
  const board = new ffish.Board(variant, fen);
  const fens = [fen];
  const moves: VariantReplayMove[] = [];
  try {
    for (const [index, uci] of movesUci.entries()) {
      const fenBefore = board.fen();
      const san = board.sanMove(uci);
      if (!san || !board.push(uci)) {
        throw new Error(`Could not replay ${variant} move ${uci} at line step ${index + 1}.`);
      }
      const fenAfter = board.fen();
      moves.push(buildReplayMove({
        fenAfter,
        fenBefore,
        ply: index + 1,
        san,
        side: parseSideToMove(fenBefore),
        uci,
      }));
      fens.push(fenAfter);
    }
    return { finalFen: board.fen(), fens, moves };
  } finally {
    board.delete();
  }
}
