import type { CookieOptionsWithName } from "@supabase/ssr";

/**
 * Supabase's browser auth client reads and refreshes its own session cookies.
 * Keep this policy explicit and shared across every client that can rotate them.
 * See ADR 0005 before changing `httpOnly`.
 */
export const supabaseAuthCookieOptions: CookieOptionsWithName = {
  path: "/",
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  httpOnly: false,
};
