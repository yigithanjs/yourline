import { beforeEach, describe, expect, it, vi } from "vitest";

const authMocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  resend: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  signInWithOAuth: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  signUp: vi.fn(),
  updateUser: vi.fn(),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: authMocks }),
}));

vi.mock("@/lib/utils", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/utils")>();
  return { ...actual, hasEnvVars: true };
});

import {
  readBrowserSessionUser,
  resendAuthMessage,
  resetPasswordForEmail,
  signInWithOAuth,
  signInWithPassword,
  signOut,
  signOutLocally,
  signUp,
  subscribeToAuthState,
  updatePassword,
} from "@/lib/auth/browser-client";

describe("browser auth boundary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("delegates auth commands without exposing the Supabase client", async () => {
    const success = { data: {}, error: null };
    for (const mock of [
      authMocks.signInWithPassword,
      authMocks.signInWithOAuth,
      authMocks.signUp,
      authMocks.resetPasswordForEmail,
      authMocks.updateUser,
      authMocks.resend,
      authMocks.signOut,
    ]) {
      mock.mockResolvedValue(success);
    }

    await signInWithPassword({ email: "player@example.com", password: "secret" });
    await signInWithOAuth({ provider: "google" });
    await signUp({ email: "player@example.com", password: "secret" });
    await resetPasswordForEmail("player@example.com", { redirectTo: "/reset" });
    await updatePassword("replacement");
    await resendAuthMessage({ type: "signup", email: "player@example.com" });
    await signOut();
    await signOutLocally();

    expect(authMocks.signInWithPassword).toHaveBeenCalledWith({
      email: "player@example.com",
      password: "secret",
    });
    expect(authMocks.signInWithOAuth).toHaveBeenCalledWith({ provider: "google" });
    expect(authMocks.signUp).toHaveBeenCalledWith({
      email: "player@example.com",
      password: "secret",
    });
    expect(authMocks.resetPasswordForEmail).toHaveBeenCalledWith(
      "player@example.com",
      { redirectTo: "/reset" },
    );
    expect(authMocks.updateUser).toHaveBeenCalledWith({ password: "replacement" });
    expect(authMocks.resend).toHaveBeenCalledWith({
      type: "signup",
      email: "player@example.com",
    });
    expect(authMocks.signOut).toHaveBeenNthCalledWith(1);
    expect(authMocks.signOut).toHaveBeenNthCalledWith(2, { scope: "local" });
  });

  it("returns advisory session state and owns auth subscriptions", async () => {
    const user = { id: "user-123" };
    const unsubscribe = vi.fn();
    const callback = vi.fn();
    authMocks.getSession.mockResolvedValue({
      data: { session: { user } },
      error: null,
    });
    authMocks.onAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe } },
    });

    await expect(readBrowserSessionUser()).resolves.toEqual(user);
    expect(subscribeToAuthState(callback).unsubscribe).toBe(unsubscribe);
    expect(authMocks.onAuthStateChange).toHaveBeenCalledWith(callback);
  });

  it("fails closed when an advisory session read fails", async () => {
    authMocks.getSession.mockResolvedValue({
      data: { session: null },
      error: new Error("storage unavailable"),
    });

    await expect(readBrowserSessionUser()).resolves.toBeNull();
  });
});
