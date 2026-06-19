export const QUICK_PLAY_MAX_RESETS = 3;

export function getInitialResetsRemaining(): number {
  return QUICK_PLAY_MAX_RESETS;
}

export function consumeResetChance(current: number): number {
  if (current <= 0) return 0;
  return current - 1;
}

