import type { ChessMoveSoundType } from "@/lib/chess-move-sound";
import type { VariantRatingSparringPresentationHooks } from "@/lib/variants/variant-rating-sparring-presentation";

const MIN_REPLY_DELAY_MS = 800;

function resolveCrazyhouseMoveSound(san: string): ChessMoveSoundType {
  if (/[+#]$/.test(san)) return "check";
  if (san.includes("x")) return "capture";
  return "move";
}

export const CRAZYHOUSE_RATING_SPARRING_PRESENTATION = {
  resolveMoveSound: resolveCrazyhouseMoveSound,
  resolveReplyDelayMs: (elapsedMs) => Math.max(0, MIN_REPLY_DELAY_MS - Math.max(0, elapsedMs)),
} satisfies VariantRatingSparringPresentationHooks;
