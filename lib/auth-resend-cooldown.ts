export const SIGNUP_RESEND_COOLDOWN_MS = 60_000;

export function getRemainingResendCooldownSeconds(
  availableAt: number,
  now: number,
) {
  if (!Number.isFinite(availableAt) || !Number.isFinite(now) || availableAt <= now) {
    return 0;
  }

  return Math.ceil((availableAt - now) / 1_000);
}
