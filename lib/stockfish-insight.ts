import { Chess } from "chess.js";

import { formatEvalScoreCp } from "@/lib/quick-play-eval-display";

export const STOCKFISH_ENGINE_LABEL = "SF 17.1" as const;
export const STOCKFISH_NETWORK_LABEL = "NNUE" as const;
export const STOCKFISH_PANEL_LINE_COUNT = 3 as const;
export const STOCKFISH_PANEL_PREVIEW_PLIES = 8 as const;

export type StockfishMultiPvLine = {
  multipv: number;
  scoreCp: number | null;
  mateIn: number | null;
  bestMoveUci: string | null;
  pvUci: string[];
};

type ParsedUciMove = {
  from: string;
  to: string;
  promotion?: "q" | "r" | "b" | "n";
};

function parseUciMove(uci: string): ParsedUciMove | null {
  const normalized = uci.trim().toLowerCase();
  const match = normalized.match(/^([a-h][1-8])([a-h][1-8])([qrbn])?$/);
  if (!match) return null;
  return {
    from: match[1],
    to: match[2],
    promotion: match[3] as ParsedUciMove["promotion"] | undefined,
  };
}

export function sortStockfishMultiPvLines(
  lines: StockfishMultiPvLine[],
  maxLines = STOCKFISH_PANEL_LINE_COUNT,
): StockfishMultiPvLine[] {
  return [...lines]
    .sort((a, b) => a.multipv - b.multipv)
    .slice(0, maxLines)
    .map((line) => ({
      ...line,
      pvUci: line.pvUci.map((move) => move.toLowerCase()),
    }));
}

export function formatStockfishEval(params: {
  scoreCp: number | null;
  mateIn: number | null;
  terminal: boolean;
}): string {
  if (params.terminal) return "-";
  if (params.mateIn !== null) {
    const sign = params.mateIn > 0 ? "+" : "-";
    return `${sign}M${Math.abs(params.mateIn)}`;
  }
  if (params.scoreCp === null) return "--";
  return formatEvalScoreCp(params.scoreCp);
}

export function buildStockfishPvPreview(
  fen: string,
  pvUci: string[],
  maxPlies = STOCKFISH_PANEL_PREVIEW_PLIES,
): string {
  const chess = new Chess();
  try {
    chess.load(fen);
  } catch {
    return "--";
  }

  const tokens: string[] = [];
  for (let i = 0; i < pvUci.length && i < maxPlies; i += 1) {
    const uci = pvUci[i];
    if (!uci) continue;
    const parsed = parseUciMove(uci);
    if (!parsed) break;
    let pushedPrefix = false;

    if (chess.turn() === "w") {
      tokens.push(`${chess.moveNumber()}.`);
      pushedPrefix = true;
    } else if (tokens.length === 0) {
      tokens.push(`${chess.moveNumber()}...`);
      pushedPrefix = true;
    }

    let applied = null;
    try {
      applied = chess.move({
        from: parsed.from,
        to: parsed.to,
        promotion: parsed.promotion,
      });
    } catch {
      if (pushedPrefix) {
        tokens.pop();
      }
      break;
    }
    if (!applied) {
      if (pushedPrefix) {
        tokens.pop();
      }
      break;
    }
    tokens.push(applied.san);
  }

  return tokens.join(" ").trim() || "--";
}
