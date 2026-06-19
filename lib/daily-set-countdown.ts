export function getNextUtcMidnightTimestamp(nowMs: number = Date.now()): number {
  const now = new Date(nowMs);
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0);
}

export function getMsUntilNextUtcMidnight(nowMs: number = Date.now()): number {
  return Math.max(0, getNextUtcMidnightTimestamp(nowMs) - nowMs);
}

export function formatClockCountdown(msRemaining: number): string {
  const totalSeconds = Math.max(0, Math.floor(msRemaining / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function formatDailySetCountdown(nowMs: number = Date.now()): string {
  return formatClockCountdown(getMsUntilNextUtcMidnight(nowMs));
}
