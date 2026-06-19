import { Chess } from "chess.js";

export type ValidFen = string & { readonly __brand: "ValidFen" };

export type FenValidationError = {
  code: "INVALID_FEN";
  message: string;
  fen: string;
};

type FenValidationResult =
  | { ok: true; value: ValidFen }
  | { ok: false; error: FenValidationError };

function compressFenEmptySquareRuns(fen: string): string {
  const parts = fen.trim().split(/\s+/);
  const placement = parts[0];
  if (!placement) return fen.trim();

  const normalizedPlacement = placement
    .split("/")
    .map((rank) =>
      rank.replace(/\d+/g, (digits) => {
        const sum = [...digits].reduce((total, digit) => total + Number(digit), 0);
        return sum > 0 && sum <= 8 ? String(sum) : digits;
      }),
    )
    .join("/");

  return [normalizedPlacement, ...parts.slice(1)].join(" ");
}

export function validateFen(fen: string): FenValidationResult {
  const normalized = compressFenEmptySquareRuns(fen);
  if (!normalized) {
    return {
      ok: false,
      error: {
        code: "INVALID_FEN",
        message: "FEN is empty.",
        fen,
      },
    };
  }

  const chess = new Chess();
  try {
    chess.load(normalized);
    return { ok: true, value: normalized as ValidFen };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid FEN.";
    return {
      ok: false,
      error: {
        code: "INVALID_FEN",
        message,
        fen,
      },
    };
  }
}

export function safeLoadFen(chess: Chess, fen: string): boolean {
  const parsed = validateFen(fen);
  if (!parsed.ok) return false;
  try {
    chess.load(parsed.value);
    return true;
  } catch {
    return false;
  }
}
