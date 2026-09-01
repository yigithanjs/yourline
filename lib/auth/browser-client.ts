"use client";

import type { AuthChangeEvent, Session, User } from "@supabase/supabase-js";
import { createClient as createBrowserClient } from "@/lib/supabase/client";
import { hasEnvVars } from "@/lib/utils";

type BrowserAuth = ReturnType<typeof createBrowserClient>["auth"];
type PasswordCredentials = Parameters<BrowserAuth["signInWithPassword"]>[0];
type SignUpCredentials = Parameters<BrowserAuth["signUp"]>[0];
type OAuthCredentials = Parameters<BrowserAuth["signInWithOAuth"]>[0];
type PasswordResetOptions = Parameters<BrowserAuth["resetPasswordForEmail"]>[1];
type ResendCredentials = Parameters<BrowserAuth["resend"]>[0];
type AuthStateCallback = (event: AuthChangeEvent, session: Session | null) => void;

function browserAuth(): BrowserAuth {
  return createBrowserClient().auth;
}

export function signInWithPassword(credentials: PasswordCredentials) {
  return browserAuth().signInWithPassword(credentials);
}

export function signInWithOAuth(credentials: OAuthCredentials) {
  return browserAuth().signInWithOAuth(credentials);
}

export function signUp(credentials: SignUpCredentials) {
  return browserAuth().signUp(credentials);
}

export function resetPasswordForEmail(
  email: string,
  options?: PasswordResetOptions,
) {
  return browserAuth().resetPasswordForEmail(email, options);
}

export function updatePassword(password: string) {
  return browserAuth().updateUser({ password });
}

export function resendAuthMessage(credentials: ResendCredentials) {
  return browserAuth().resend(credentials);
}

export function signOut() {
  return browserAuth().signOut();
}

export function signOutLocally() {
  return browserAuth().signOut({ scope: "local" });
}

export function subscribeToAuthState(callback: AuthStateCallback) {
  const { data } = browserAuth().onAuthStateChange(callback);
  return data.subscription;
}

function canReadBrowserSession(): boolean {
  return Boolean(hasEnvVars) && typeof window !== "undefined";
}

/**
 * Advisory browser state only. Authorization and ownership checks must use a
 * server Supabase client and verified claims/user data.
 */
export async function readBrowserSessionUser(): Promise<User | null> {
  if (!canReadBrowserSession()) return null;

  try {
    const { data, error } = await browserAuth().getSession();
    if (error) {
      if (process.env.NODE_ENV !== "production") {
        console.debug("[browser-auth] getSession failed", error.message);
      }
      return null;
    }
    return data.session?.user ?? null;
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      console.debug("[browser-auth] getSession threw", error);
    }
    return null;
  }
}

export async function readBrowserSessionUserId(): Promise<string | null> {
  const user = await readBrowserSessionUser();
  return user?.id ?? null;
}
