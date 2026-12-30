import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createPrivateDataClient } from "@/lib/supabase/private-data";
import { getRequestLogMetadata, logServerError } from "@/lib/server/logging";
import { enforceRequestRateLimit } from "@/lib/server/request-security";

export const runtime = "nodejs";

const CLOUD_DATA_TABLES = [
  "user_progress",
  "course_progress",
  "user_lesson_stars",
  "user_weak_queue",
  "user_daily_quest_days",
  "user_rating_sparring_progress",
  "user_atomic_rating_sparring_progress",
  "user_variant_rating_sparring_progress",
  "user_lichess_accounts",
  "user_activation",
] as const;

async function exportTableRows(
  table: (typeof CLOUD_DATA_TABLES)[number],
  userId: string,
): Promise<{ rows: unknown[]; totalRows: number; truncated: boolean }> {
  const supabase = createPrivateDataClient();
  const { count, data, error } = await supabase
    .from(table)
    .select("*", { count: "exact" })
    .eq("user_id", userId)
    .limit(10_000);

  if (error) throw error;
  const rows = data ?? [];
  const totalRows = count ?? rows.length;
  return { rows, totalRows, truncated: totalRows > rows.length };
}

export async function GET(request: Request) {
  const preliminaryLimit = enforceRequestRateLimit(request, {
    limit: 30,
    scope: "account-cloud-export-ip",
    windowMs: 60 * 60_000,
  });
  if (preliminaryLimit) return preliminaryLimit;

  const authClient = await createClient();
  const {
    data: { user },
  } = await authClient.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }

  const accountLimit = enforceRequestRateLimit(request, {
    identifier: user.id,
    limit: 3,
    scope: "account-cloud-export-user",
    windowMs: 24 * 60 * 60_000,
  });
  if (accountLimit) return accountLimit;

  try {
    const tableEntries = await Promise.all(
      CLOUD_DATA_TABLES.map(async (table) => [table, await exportTableRows(table, user.id)] as const),
    );
    const exportedAt = new Date().toISOString();
    const filenameDate = exportedAt.slice(0, 10);

    return NextResponse.json(
      {
        account: {
          appMetadata: user.app_metadata,
          confirmedAt: user.email_confirmed_at ?? null,
          createdAt: user.created_at,
          email: user.email ?? null,
          id: user.id,
          identities: user.identities ?? [],
          lastSignInAt: user.last_sign_in_at ?? null,
          phone: user.phone ?? null,
          updatedAt: user.updated_at ?? null,
          userMetadata: user.user_metadata,
        },
        cloudData: Object.fromEntries(tableEntries),
        exportedAt,
        version: 1,
      },
      {
        headers: {
          "Cache-Control": "no-store",
          "Content-Disposition": `attachment; filename="yourline-cloud-data-${filenameDate}.json"`,
          "X-Content-Type-Options": "nosniff",
        },
      },
    );
  } catch (error) {
    logServerError("account.export", error, {
      ...getRequestLogMetadata(request),
      userId: user.id,
    });
    return NextResponse.json(
      { error: "Could not prepare your cloud data export." },
      { status: 500 },
    );
  }
}
