import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  enforceRequestRateLimit,
  isSameOriginMutation,
} from "@/lib/server/request-security";
import type {
  DisconnectLichessAccountResponse,
  LichessAccountResponse,
} from "@/lib/api/contracts/lichess";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const limited = enforceRequestRateLimit(request, {
    limit: 60,
    scope: "lichess-linked-account-read",
    windowMs: 60_000,
  });
  if (limited) return limited;

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();

  if (!userData.user) {
    return NextResponse.json<LichessAccountResponse>({ account: null }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("user_lichess_accounts")
    .select("lichess_id, username, profile_url, connected_at")
    .eq("user_id", userData.user.id)
    .maybeSingle();

  if (error) {
    return NextResponse.json<LichessAccountResponse>(
      { error: "Could not load linked Lichess account." },
      { status: 500 },
    );
  }

  return NextResponse.json<LichessAccountResponse>(
    { account: data ?? null },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function DELETE(request: Request) {
  const limited = enforceRequestRateLimit(request, {
    limit: 10,
    scope: "lichess-linked-account-delete",
    windowMs: 60 * 60_000,
  });
  if (limited) return limited;
  if (!isSameOriginMutation(request)) {
    return NextResponse.json<DisconnectLichessAccountResponse>(
      { error: "Invalid request origin." },
      { status: 403 },
    );
  }

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();

  if (!userData.user) {
    return NextResponse.json<DisconnectLichessAccountResponse>(
      { error: "Sign in first." },
      { status: 401 },
    );
  }

  const { error } = await supabase
    .from("user_lichess_accounts")
    .delete()
    .eq("user_id", userData.user.id);

  if (error) {
    return NextResponse.json<DisconnectLichessAccountResponse>(
      { error: "Could not disconnect Lichess account." },
      { status: 500 },
    );
  }

  return NextResponse.json<DisconnectLichessAccountResponse>(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
