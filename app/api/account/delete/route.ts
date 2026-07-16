import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createPrivateDataClient } from "@/lib/supabase/private-data";
import { logServerError } from "@/lib/server/logging";
import {
  enforceRequestRateLimit,
  isSameOriginMutation,
  readJsonBody,
} from "@/lib/server/request-security";

export const runtime = "nodejs";

type DeleteAccountRequest = {
  confirmation?: unknown;
};

export async function POST(request: Request) {
  const preliminaryLimit = enforceRequestRateLimit(request, {
    limit: 20,
    scope: "account-delete-ip",
    windowMs: 60 * 60_000,
  });
  if (preliminaryLimit) return preliminaryLimit;
  if (!isSameOriginMutation(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const body = await readJsonBody<DeleteAccountRequest>(request, 1_024);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }

  const authClient = await createClient();
  const {
    data: { user },
  } = await authClient.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }

  const accountLimit = enforceRequestRateLimit(request, {
    identifier: user.id,
    limit: 5,
    scope: "account-delete-user",
    windowMs: 60 * 60_000,
  });
  if (accountLimit) return accountLimit;

  const expectedConfirmation = user.email?.trim().toLowerCase() ?? "delete";
  const providedConfirmation =
    typeof body.value.confirmation === "string"
      ? body.value.confirmation.trim().toLowerCase()
      : "";
  if (providedConfirmation !== expectedConfirmation) {
    return NextResponse.json(
      { error: user.email ? "Enter your full email address to confirm." : "Enter DELETE to confirm." },
      { status: 400 },
    );
  }

  try {
    const adminClient = createPrivateDataClient();
    const { error } = await adminClient.auth.admin.deleteUser(user.id);
    if (error) throw error;
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    logServerError("account.delete", error, { userId: user.id });
    return NextResponse.json(
      { error: "Could not delete the account right now." },
      { status: 500 },
    );
  }
}
