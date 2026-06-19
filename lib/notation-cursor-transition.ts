export type NotationCursorMode = "mainline" | "variation";

export type NotationCursorTransitionReason =
  | "mainline"
  | "variation"
  | "return_to_mainline"
  | "resume_after_bfcache";

export type NotationCursorTransitionState = {
  mode: NotationCursorMode;
  reason: NotationCursorTransitionReason;
  cursor: number;
  anchorPly: number | null;
  lineId: string | null;
};

export type ResolveNotationCursorTransitionInput = {
  reason: NotationCursorTransitionReason;
  mode: NotationCursorMode;
  cursor?: number;
  lineLength?: number;
  anchorPly?: number | null;
  lineId?: string | null;
};

function toSafeInteger(value: number | undefined, fallback = 0): number {
  if (typeof value !== "number" || Number.isNaN(value)) return fallback;
  return Math.trunc(value);
}

export function clampNotationCursor(cursor: number, lineLength: number): number {
  const safeLineLength = Math.max(0, toSafeInteger(lineLength));
  const safeCursor = toSafeInteger(cursor);
  return Math.max(0, Math.min(safeLineLength, safeCursor));
}

export function createMainlineNotationCursorTransitionState(): NotationCursorTransitionState {
  return {
    mode: "mainline",
    reason: "mainline",
    cursor: 0,
    anchorPly: null,
    lineId: null,
  };
}

export function resolveNotationCursorTransition(
  previous: NotationCursorTransitionState,
  input: ResolveNotationCursorTransitionInput,
): NotationCursorTransitionState {
  if (input.mode === "mainline") {
    return {
      mode: "mainline",
      reason: input.reason,
      cursor: 0,
      anchorPly: null,
      lineId: null,
    };
  }

  const lineLength = Math.max(0, toSafeInteger(input.lineLength));
  const cursor = clampNotationCursor(input.cursor ?? previous.cursor, lineLength);
  const fallbackAnchor = previous.mode === "variation" ? previous.anchorPly : null;
  const fallbackLineId = previous.mode === "variation" ? previous.lineId : null;

  return {
    mode: "variation",
    reason: input.reason,
    cursor,
    anchorPly: input.anchorPly ?? fallbackAnchor,
    lineId: input.lineId ?? fallbackLineId,
  };
}

export function isNotationCursorTransitionEqual(
  first: NotationCursorTransitionState,
  second: NotationCursorTransitionState,
): boolean {
  return (
    first.mode === second.mode &&
    first.reason === second.reason &&
    first.cursor === second.cursor &&
    first.anchorPly === second.anchorPly &&
    first.lineId === second.lineId
  );
}
