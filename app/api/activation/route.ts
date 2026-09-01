import { NextResponse } from "next/server";

import type { ActivationPreferenceResponse } from "@/lib/api/contracts/activation";
import { createActivationRepository } from "@/lib/server/activation/repository";
import {
  readActivationPreference,
  syncActivationState,
} from "@/lib/server/activation/service";
import {
  parseActivationSyncRequest,
  parseMarketingConsentRequest,
} from "@/lib/server/activation/validation";
import { getRequestLogMetadata, logServerError } from "@/lib/server/logging";
import {
  enforceRequestRateLimit,
  isSameOriginMutation,
  readJsonBody,
} from "@/lib/server/request-security";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

async function authenticatedContext() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return { repository: createActivationRepository(supabase), user: data.user };
}

function unauthorized() {
  return NextResponse.json<ActivationPreferenceResponse>(
    { error: "Sign in first." },
    { status: 401 },
  );
}

export async function GET(request: Request) {
  const limited = enforceRequestRateLimit(request, {
    limit: 60,
    scope: "activation-read",
    windowMs: 60_000,
  });
  if (limited) return limited;
  const context = await authenticatedContext();
  if (!context) return unauthorized();
  const accountLimited = enforceRequestRateLimit(request, {
    identifier: context.user.id,
    limit: 120,
    scope: "activation-read-account",
    windowMs: 60_000,
  });
  if (accountLimited) return accountLimited;
  try {
    const result = await readActivationPreference(context.repository, context.user.id);
    return NextResponse.json<ActivationPreferenceResponse>(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    logServerError("activation.read", error, {
      ...getRequestLogMetadata(request),
      userId: context.user.id,
    });
    return NextResponse.json<ActivationPreferenceResponse>(
      { error: "Could not load email preferences." },
      { status: 500 },
    );
  }
}

async function mutate(request: Request, method: "sync" | "consent") {
  const limited = enforceRequestRateLimit(request, {
    limit: 40,
    scope: `activation-${method}`,
    windowMs: 60_000,
  });
  if (limited) return limited;
  if (!isSameOriginMutation(request)) {
    return NextResponse.json<ActivationPreferenceResponse>(
      { error: "Invalid request origin." },
      { status: 403 },
    );
  }
  const body = await readJsonBody<unknown>(request, 8 * 1_024);
  if (!body.ok) {
    return NextResponse.json<ActivationPreferenceResponse>(
      { error: body.error },
      { status: body.status },
    );
  }
  const parsedConsent = method === "consent"
    ? parseMarketingConsentRequest(body.value)
    : null;
  const parsed = parsedConsent ?? (method === "sync"
    ? parseActivationSyncRequest(body.value)
    : null);
  if (!parsed) {
    return NextResponse.json<ActivationPreferenceResponse>(
      { error: "Invalid activation state." },
      { status: 400 },
    );
  }
  const context = await authenticatedContext();
  if (!context) return unauthorized();
  const accountLimited = enforceRequestRateLimit(request, {
    identifier: context.user.id,
    limit: 80,
    scope: `activation-${method}-account`,
    windowMs: 60_000,
  });
  if (accountLimited) return accountLimited;
  try {
    const result = await syncActivationState(
      context.repository,
      { createdAt: context.user.created_at, id: context.user.id },
      parsed,
      parsedConsent ? { consented: parsedConsent.consented } : undefined,
    );
    return NextResponse.json<ActivationPreferenceResponse>(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    logServerError(`activation.${method}`, error, {
      ...getRequestLogMetadata(request),
      userId: context.user.id,
    });
    return NextResponse.json<ActivationPreferenceResponse>(
      { error: method === "consent" ? "Could not update email preferences." : "Could not synchronize activation milestones." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  return mutate(request, "sync");
}

export async function PUT(request: Request) {
  return mutate(request, "consent");
}
