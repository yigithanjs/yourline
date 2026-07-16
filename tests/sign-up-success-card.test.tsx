import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SignUpSuccessCard } from "@/components/auth/sign-up-success-card";

const authMocks = vi.hoisted(() => ({
  resend: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      resend: authMocks.resend,
    },
  }),
}));

describe("SignUpSuccessCard", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-16T12:00:00.000Z"));
    window.sessionStorage.setItem(
      "yourline.pending-signup-email.v1",
      "player@example.com",
    );
    authMocks.resend.mockReset();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    window.sessionStorage.clear();
    vi.useRealTimers();
  });

  it("starts and persists the cooldown even when Supabase reports an error", async () => {
    authMocks.resend.mockResolvedValue({
      error: new Error("Email rate limit exceeded"),
    });

    await act(async () => {
      root.render(<SignUpSuccessCard />);
    });

    const button = host.querySelector("button");
    expect(button?.textContent).toBe("Resend email");

    await act(async () => {
      button?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(authMocks.resend).toHaveBeenCalledOnce();
    expect(button?.textContent).toBe("Resend in 60s");
    expect(button?.disabled).toBe(true);
    expect(
      Number(window.localStorage.getItem("yourline.signup-resend-available-at.v1")),
    ).toBe(Date.now() + 60_000);
    expect(host.textContent).toContain("Check your inbox");

    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(button?.textContent).toBe("Resend in 59s");
  });
});
