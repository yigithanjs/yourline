import { afterEach } from "vitest";

// React 19 act() guard for DOM-based component tests.
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

if (typeof window !== "undefined") {
  window.matchMedia =
    window.matchMedia ||
    (() => ({
      matches: false,
      media: "",
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }));

  window.ResizeObserver =
    window.ResizeObserver ||
    class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
}

afterEach(() => {
  if (typeof window !== "undefined") {
    const storage = window.localStorage as Storage | undefined;
    if (storage && typeof storage.clear === "function") {
      storage.clear();
    }
  }
});

