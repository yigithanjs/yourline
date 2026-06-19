"use client";

import type { User } from "@supabase/supabase-js";
import { createClient as createBrowserClient } from "@/lib/supabase/client";
import { hasEnvVars } from "@/lib/utils";

function canReadBrowserSession(): boolean {
  return Boolean(hasEnvVars) && typeof window !== "undefined";
}

export async function readBrowserSessionUser(): Promise<User | null> {
  if (!canReadBrowserSession()) return null;

  try {
    const supabase = createBrowserClient();
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      if (process.env.NODE_ENV !== "production") {
        console.debug("[browser-auth-session] getSession failed", error.message);
      }
      return null;
    }
    return data.session?.user ?? null;
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      console.debug("[browser-auth-session] getSession threw", error);
    }
    return null;
  }
}

export async function readBrowserSessionUserId(): Promise<string | null> {
  const user = await readBrowserSessionUser();
  return user?.id ?? null;
}
