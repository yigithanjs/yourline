import type { User } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function getAuthenticatedUserOrNull(): Promise<User | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ?? null;
}

export async function requireAuthenticatedUser(redirectTo: string): Promise<User> {
  const user = await getAuthenticatedUserOrNull();
  if (!user) {
    redirect(redirectTo);
  }
  return user;
}

