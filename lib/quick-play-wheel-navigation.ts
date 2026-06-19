export type WheelDirection = -1 | 0 | 1;

export const WHEEL_NAVIGATION_COOLDOWN_MS = 80;

export function resolveWheelDirection(deltaY: number): WheelDirection {
  if (deltaY > 0) return 1;
  if (deltaY < 0) return -1;
  return 0;
}

export function isEditableWheelTarget(target: EventTarget | null): boolean {
  if (typeof HTMLElement === "undefined") return false;
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
}
