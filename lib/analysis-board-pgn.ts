import { Chess, type Move } from "chess.js";
import {
  areVariationSequencesEqual,
  createVariationLineId,
  validateVariation,
  type VariationMoveLike,
} from "@/lib/variation-id";
import { normalizePgnForImport } from "@/lib/pgn-normalization";

export type AnalysisPgnMove = {
  san: string;
  from: string;
  to: string;
  promotion?: string | null;
};

export type AnalysisPgnVariationLine = {
  id: string;
  moves: AnalysisPgnMove[];
};

export type AnalysisPgnVariationGroup = {
  anchorPly: number;
  lines: AnalysisPgnVariationLine[];
};

export type AnalysisPgnImportResult = {
  mainlineMoves: AnalysisPgnMove[];
  variationGroups: Record<string, AnalysisPgnVariationGroup>;
  annotations: Record<string, string>;
  warnings: string[];
};

const START_FEN = new Chess().fen();

type PgnToken =
  | { kind: "open_paren" }
  | { kind: "close_paren" }
  | { kind: "comment"; value: string }
  | { kind: "symbol"; value: string };

type VariationCandidate = {
  anchorPly: number;
  order: number;
  moves: AnalysisPgnMove[];
  annotationsByStep: Record<number, string>;
};

type ImportParserState = {
  tokens: PgnToken[];
  index: number;
  variationOrder: number;
  warnings: string[];
  mainlineMoves: AnalysisPgnMove[];
  mainlineAnnotations: Record<string, string>;
  variationCandidates: VariationCandidate[];
};

type ParseContext = {
  kind: "mainline" | "variation";
  chess: Chess;
  anchorPly: number;
  lineMoves: AnalysisPgnMove[];
  lineAnnotationsByStep: Record<number, string>;
  lastMoveStartFen: string | null;
  lastMoveStartMainlinePly: number | null;
  lastMovePrefixLength: number;
};

class VariationParseAbort extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VariationParseAbort";
  }
}

function moveNumberFromFen(fen: string): number {
  const parts = fen.trim().split(/\s+/);
  const parsed = Number(parts[5] ?? "1");
  if (!Number.isFinite(parsed) || parsed <= 0) return 1;
  return Math.floor(parsed);
}

function turnFromFen(fen: string): "w" | "b" {
  const parts = fen.trim().split(/\s+/);
  return parts[1] === "b" ? "b" : "w";
}

function advanceNotationContext(turn: "w" | "b", moveNumber: number): {
  turn: "w" | "b";
  moveNumber: number;
} {
  if (turn === "w") {
    return { turn: "b", moveNumber };
  }
  return { turn: "w", moveNumber: moveNumber + 1 };
}

function contextAtPly(rootFen: string, ply: number) {
  let turn = turnFromFen(rootFen);
  let moveNumber = moveNumberFromFen(rootFen);
  for (let i = 0; i < ply; i += 1) {
    const next = advanceNotationContext(turn, moveNumber);
    turn = next.turn;
    moveNumber = next.moveNumber;
  }
  return { turn, moveNumber };
}

function toVariationMoves(moves: AnalysisPgnMove[]): VariationMoveLike[] {
  return moves.map((move) => ({
    from: move.from,
    to: move.to,
    promotion: move.promotion ?? null,
  }));
}

function sanitizeComment(text: string): string {
  return text.replace(/[{}]/g, "").replace(/\s+/g, " ").trim();
}

function mergeComment(existing: string | undefined, next: string): string {
  const sanitized = sanitizeComment(next);
  if (!sanitized) {
    return existing ?? "";
  }
  if (!existing) {
    return sanitized;
  }
  if (existing === sanitized) {
    return existing;
  }
  return `${existing} ${sanitized}`.trim();
}

function anchorKey(anchorPly: number): string {
  return `ply:${anchorPly}`;
}

function mainAnnotationKey(ply: number): string {
  return `main:${ply}`;
}

function variationAnnotationKey(lineId: string, step: number): string {
  return `var:${lineId}:${step}`;
}

function serializeVariationLine(params: {
  rootFen: string;
  anchorPly: number;
  line: AnalysisPgnVariationLine;
  annotations: Record<string, string>;
}): string {
  const { rootFen, anchorPly, line, annotations } = params;
  const tokens: string[] = [];
  let { turn, moveNumber } = contextAtPly(rootFen, anchorPly);

  for (let i = 0; i < line.moves.length; i += 1) {
    const move = line.moves[i];
    if (!move) continue;
    const includePrefix = i === 0 || turn === "w";
    const prefix = turn === "w" ? `${moveNumber}.` : `${moveNumber}...`;
    tokens.push(includePrefix ? `${prefix} ${move.san}` : move.san);

    const note = sanitizeComment(annotations[variationAnnotationKey(line.id, i + 1)] ?? "");
    if (note) {
      tokens.push(`{${note}}`);
    }

    const next = advanceNotationContext(turn, moveNumber);
    turn = next.turn;
    moveNumber = next.moveNumber;
  }

  return tokens.join(" ").trim();
}

function sortedLinesAtAnchor(
  variationGroups: Record<string, AnalysisPgnVariationGroup>,
  anchorPly: number,
): AnalysisPgnVariationLine[] {
  return [...(variationGroups[anchorKey(anchorPly)]?.lines ?? [])];
}

function stripHeaders(text: string): string {
  return normalizePgnForImport(text).replace(/^\s*\[[^\]]*]\s*$/gm, " ");
}

function tokenizeMovetext(text: string): PgnToken[] {
  const tokens: PgnToken[] = [];
  const source = stripHeaders(text);
  let index = 0;

  while (index < source.length) {
    const char = source[index];
    if (!char) break;

    if (/\s/.test(char)) {
      index += 1;
      continue;
    }

    if (char === "{") {
      const closeIndex = source.indexOf("}", index + 1);
      const value =
        closeIndex === -1
          ? source.slice(index + 1)
          : source.slice(index + 1, closeIndex);
      tokens.push({ kind: "comment", value });
      index = closeIndex === -1 ? source.length : closeIndex + 1;
      continue;
    }

    if (char === ";") {
      const nextLineIndex = source.indexOf("\n", index + 1);
      const value =
        nextLineIndex === -1
          ? source.slice(index + 1)
          : source.slice(index + 1, nextLineIndex);
      tokens.push({ kind: "comment", value });
      index = nextLineIndex === -1 ? source.length : nextLineIndex + 1;
      continue;
    }

    if (char === "(") {
      tokens.push({ kind: "open_paren" });
      index += 1;
      continue;
    }

    if (char === ")") {
      tokens.push({ kind: "close_paren" });
      index += 1;
      continue;
    }

    let end = index + 1;
    while (end < source.length) {
      const current = source[end];
      if (!current || /\s/.test(current) || current === "(" || current === ")" || current === "{") {
        break;
      }
      end += 1;
    }
    tokens.push({ kind: "symbol", value: source.slice(index, end) });
    index = end;
  }

  return tokens;
}

function normalizeSymbolToSan(symbol: string): string | null {
  let value = symbol.trim();
  if (!value) return null;

  if (value.startsWith("$")) return null;
  if (value === "1-0" || value === "0-1" || value === "1/2-1/2" || value === "*") return null;

  value = value.replace(/^\d+\.(\.\.)?/, "");
  value = value.replace(/^\.\.\./, "");

  if (!value) return null;
  if (/^\d+\.(\.\.)?$/.test(value)) return null;

  value = value.replace(/[!?]+$/g, "");
  if (!value) return null;

  if (value === "1-0" || value === "0-1" || value === "1/2-1/2" || value === "*") return null;
  return value;
}

function skipUntilVariationClose(state: ImportParserState): void {
  let nestedDepth = 0;
  while (state.index < state.tokens.length) {
    const token = state.tokens[state.index];
    state.index += 1;
    if (!token) continue;
    if (token.kind === "open_paren") {
      nestedDepth += 1;
      continue;
    }
    if (token.kind === "close_paren") {
      if (nestedDepth === 0) {
        return;
      }
      nestedDepth -= 1;
    }
  }
}

function cloneChessFromFen(fen: string): Chess | null {
  const chess = new Chess();
  try {
    chess.load(fen);
    return chess;
  } catch {
    return null;
  }
}

function toAnalysisMove(move: Move): AnalysisPgnMove {
  return {
    san: move.san,
    from: move.from,
    to: move.to,
    promotion: move.promotion ?? null,
  };
}

function appendCommentToContext(
  state: ImportParserState,
  context: ParseContext,
  comment: string,
): void {
  if (context.kind === "mainline") {
    const ply = state.mainlineMoves.length;
    if (ply <= 0) return;
    const key = mainAnnotationKey(ply);
    state.mainlineAnnotations[key] = mergeComment(state.mainlineAnnotations[key], comment);
    return;
  }

  const step = context.lineMoves.length;
  if (step <= 0) return;
  context.lineAnnotationsByStep[step] = mergeComment(context.lineAnnotationsByStep[step], comment);
}

function applySanToContext(
  state: ImportParserState,
  context: ParseContext,
  san: string,
): void {
  const beforeFen = context.chess.fen();
  let applied: Move | null = null;
  try {
    applied = context.chess.move(san);
  } catch {
    applied = null;
  }

  if (!applied) {
    if (context.kind === "mainline") {
      throw new Error(`Invalid mainline move: ${san}`);
    }
    throw new VariationParseAbort(`Invalid variation move: ${san}`);
  }

  const normalized = toAnalysisMove(applied);
  if (context.kind === "mainline") {
    const plyBeforeMove = state.mainlineMoves.length;
    state.mainlineMoves.push(normalized);
    context.lastMoveStartFen = beforeFen;
    context.lastMoveStartMainlinePly = plyBeforeMove;
    return;
  }

  const prefixLengthBeforeMove = context.lineMoves.length;
  context.lineMoves.push(normalized);
  context.lastMoveStartFen = beforeFen;
  context.lastMovePrefixLength = prefixLengthBeforeMove;
}

function buildVariationContext(parent: ParseContext): {
  context: ParseContext;
  prefixLength: number;
} | null {
  const startFen = parent.lastMoveStartFen;
  if (!startFen) {
    return null;
  }

  if (parent.kind === "mainline") {
    const anchorPly = parent.lastMoveStartMainlinePly;
    if (anchorPly === null || anchorPly < 0) {
      return null;
    }
    const chess = cloneChessFromFen(startFen);
    if (!chess) return null;
    return {
      context: {
        kind: "variation",
        chess,
        anchorPly,
        lineMoves: [],
        lineAnnotationsByStep: {},
        lastMoveStartFen: null,
        lastMoveStartMainlinePly: null,
        lastMovePrefixLength: 0,
      },
      prefixLength: 0,
    };
  }

  const chess = cloneChessFromFen(startFen);
  if (!chess) return null;

  const prefixLength = parent.lastMovePrefixLength;
  const prefixMoves = parent.lineMoves.slice(0, prefixLength);
  const prefixAnnotationsByStep: Record<number, string> = {};
  for (const [stepKey, comment] of Object.entries(parent.lineAnnotationsByStep)) {
    const step = Number(stepKey);
    if (!Number.isFinite(step)) continue;
    if (step <= 0 || step > prefixLength) continue;
    prefixAnnotationsByStep[step] = comment;
  }

  return {
    context: {
      kind: "variation",
      chess,
      anchorPly: parent.anchorPly,
      lineMoves: prefixMoves,
      lineAnnotationsByStep: prefixAnnotationsByStep,
      lastMoveStartFen: null,
      lastMoveStartMainlinePly: null,
      lastMovePrefixLength: prefixLength,
    },
    prefixLength,
  };
}

function parseSequence(
  state: ImportParserState,
  context: ParseContext,
  stopAtCloseParen: boolean,
): void {
  while (state.index < state.tokens.length) {
    const token = state.tokens[state.index];
    state.index += 1;
    if (!token) continue;

    if (token.kind === "close_paren") {
      if (stopAtCloseParen) {
        return;
      }
      continue;
    }

    if (token.kind === "open_paren") {
      const variationOrder = state.variationOrder;
      state.variationOrder += 1;
      const variationBuild = buildVariationContext(context);
      if (!variationBuild) {
        state.warnings.push("Skipped malformed variation branch.");
        skipUntilVariationClose(state);
        continue;
      }

      try {
        parseSequence(state, variationBuild.context, true);
      } catch (error) {
        if (error instanceof VariationParseAbort) {
          state.warnings.push("Skipped malformed variation branch.");
          skipUntilVariationClose(state);
          continue;
        }
        throw error;
      }

      if (variationBuild.context.lineMoves.length <= variationBuild.prefixLength) {
        continue;
      }

      state.variationCandidates.push({
        anchorPly: variationBuild.context.anchorPly,
        order: variationOrder,
        moves: variationBuild.context.lineMoves,
        annotationsByStep: variationBuild.context.lineAnnotationsByStep,
      });
      continue;
    }

    if (token.kind === "comment") {
      appendCommentToContext(state, context, token.value);
      continue;
    }

    const san = normalizeSymbolToSan(token.value);
    if (!san) continue;
    applySanToContext(state, context, san);
  }

  if (stopAtCloseParen) {
    throw new VariationParseAbort("Unclosed variation branch.");
  }
}

function buildMainlineFens(rootFen: string, moves: AnalysisPgnMove[]): string[] {
  const replay = cloneChessFromFen(rootFen);
  if (!replay) return [];

  const fens: string[] = [replay.fen()];
  for (const move of moves) {
    const applied = replay.move({
      from: move.from,
      to: move.to,
      promotion: move.promotion ?? undefined,
    });
    if (!applied) break;
    fens.push(replay.fen());
  }
  return fens;
}

export function extractRootFenFromPgn(text: string, fallbackFen = START_FEN): string {
  const fenMatch = normalizePgnForImport(text).match(/\[FEN\s+"([^"]+)"\]/i);
  if (!fenMatch?.[1]) return fallbackFen;
  return fenMatch[1].trim();
}

function escapePgnHeaderValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
}

function serializePgnHeaders(headers: Record<string, string>): string[] {
  const preferredOrder = [
    "Event",
    "Site",
    "Date",
    "Round",
    "White",
    "Black",
    "Result",
    "SetUp",
    "FEN",
  ];
  const keys = [
    ...preferredOrder.filter((key) => headers[key] !== undefined),
    ...Object.keys(headers)
      .filter((key) => !preferredOrder.includes(key))
      .sort((a, b) => a.localeCompare(b)),
  ];
  return keys.map((key) => `[${key} "${escapePgnHeaderValue(headers[key] ?? "")}"]`);
}

export function exportAnalysisBoardPgn(params: {
  rootFen: string;
  mainlineMoves: AnalysisPgnMove[];
  variationGroups: Record<string, AnalysisPgnVariationGroup>;
  annotations: Record<string, string>;
  headers?: Record<string, string>;
}): string {
  const { rootFen, mainlineMoves, variationGroups, annotations } = params;
  const tokens: string[] = [];
  let { turn, moveNumber } = contextAtPly(rootFen, 0);

  for (let i = 0; i < mainlineMoves.length; i += 1) {
    const move = mainlineMoves[i];
    if (!move) continue;

    const ply = i + 1;
    const includePrefix = i === 0 || turn === "w";
    const prefix = turn === "w" ? `${moveNumber}.` : `${moveNumber}...`;
    tokens.push(includePrefix ? `${prefix} ${move.san}` : move.san);

    const mainlineNote = sanitizeComment(annotations[mainAnnotationKey(ply)] ?? "");
    if (mainlineNote) {
      tokens.push(`{${mainlineNote}}`);
    }

    // RAV attaches to the move that reached the anchor position.
    const ravAnchorPly = ply - 1;
    sortedLinesAtAnchor(variationGroups, ravAnchorPly).forEach((line) => {
      const variationText = serializeVariationLine({
        rootFen,
        anchorPly: ravAnchorPly,
        line,
        annotations,
      });
      if (variationText) {
        tokens.push(`(${variationText})`);
      }
    });

    const next = advanceNotationContext(turn, moveNumber);
    turn = next.turn;
    moveNumber = next.moveNumber;
  }

  const movetext = tokens.join(" ").replace(/\s+/g, " ").trim();
  const headers = params.headers ? serializePgnHeaders(params.headers) : [];
  return headers.length > 0 ? `${headers.join("\n")}\n\n${movetext}`.trim() : movetext;
}

export function importAnalysisBoardPgn(params: {
  pgnText: string;
  rootFen: string;
}): AnalysisPgnImportResult {
  const rootFen = params.rootFen.trim() || START_FEN;
  const rootChess = cloneChessFromFen(rootFen);
  if (!rootChess) {
    throw new Error("Invalid root FEN.");
  }

  const state: ImportParserState = {
    tokens: tokenizeMovetext(normalizePgnForImport(params.pgnText)),
    index: 0,
    variationOrder: 0,
    warnings: [],
    mainlineMoves: [],
    mainlineAnnotations: {},
    variationCandidates: [],
  };

  const mainlineContext: ParseContext = {
    kind: "mainline",
    chess: rootChess,
    anchorPly: 0,
    lineMoves: [],
    lineAnnotationsByStep: {},
    lastMoveStartFen: null,
    lastMoveStartMainlinePly: null,
    lastMovePrefixLength: 0,
  };

  parseSequence(state, mainlineContext, false);

  const annotations: Record<string, string> = { ...state.mainlineAnnotations };
  const variationGroups: Record<string, AnalysisPgnVariationGroup> = {};
  const mainlineFens = buildMainlineFens(rootFen, state.mainlineMoves);

  for (const candidate of [...state.variationCandidates].sort((a, b) => a.order - b.order)) {
    if (candidate.anchorPly < 0 || candidate.anchorPly >= state.mainlineMoves.length) {
      state.warnings.push("Skipped variation outside mainline range.");
      continue;
    }

    const baseFen = mainlineFens[candidate.anchorPly];
    if (!baseFen || !validateVariation(baseFen, toVariationMoves(candidate.moves))) {
      state.warnings.push("Skipped invalid variation line.");
      continue;
    }

    const key = anchorKey(candidate.anchorPly);
    const group = variationGroups[key] ?? { anchorPly: candidate.anchorPly, lines: [] };
    const duplicate = group.lines.find((line) =>
      areVariationSequencesEqual(toVariationMoves(line.moves), toVariationMoves(candidate.moves)),
    );

    const lineId = duplicate?.id ?? createVariationLineId(key, toVariationMoves(candidate.moves));
    if (!duplicate) {
      group.lines.push({
        id: lineId,
        moves: candidate.moves,
      });
    }
    variationGroups[key] = group;

    for (const [stepKey, commentValue] of Object.entries(candidate.annotationsByStep)) {
      const step = Number(stepKey);
      if (!Number.isFinite(step) || step <= 0) continue;
      const comment = sanitizeComment(commentValue);
      if (!comment) continue;
      const annotationKey = variationAnnotationKey(lineId, step);
      annotations[annotationKey] = mergeComment(annotations[annotationKey], comment);
    }
  }

  return {
    mainlineMoves: state.mainlineMoves,
    variationGroups,
    annotations,
    warnings: state.warnings,
  };
}
