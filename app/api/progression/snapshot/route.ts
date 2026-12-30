import { NextResponse } from "next/server";

import type {
  ProgressionPushResponse,
  ProgressionSnapshotResponse,
} from "@/lib/api/contracts/progression";
import { getRequestLogMetadata, logServerError } from "@/lib/server/logging";
import { createProgressionRepository } from "@/lib/server/progression/repository";
import {
  loadProgressionSnapshot,
  pushProgressionSnapshot,
} from "@/lib/server/progression/service";
import {
  parseProgressionPushRequest,
  parseProgressionSnapshotQuery,
} from "@/lib/server/progression/validation";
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
  return {
    repository: createProgressionRepository(supabase),
    user: data.user,
  };
}

export async function GET(request: Request) {
  const limited = enforceRequestRateLimit(request, {
    limit: 60,
    scope: "progression-snapshot-read",
    windowMs: 60_000,
  });
  if (limited) return limited;

  const query = parseProgressionSnapshotQuery(new URL(request.url));
  if (!query) {
    return NextResponse.json<ProgressionSnapshotResponse>(
      { error: "Invalid progression snapshot cursor." },
      { status: 400 },
    );
  }

  const context = await authenticatedContext();
  if (!context) {
    return NextResponse.json<ProgressionSnapshotResponse>(
      { error: "Sign in first." },
      { status: 401 },
    );
  }
  const expectedOwner = request.headers.get("X-Progression-Owner");
  if (expectedOwner && expectedOwner !== context.user.id) {
    return NextResponse.json({ error: "Account changed during sync." }, { status: 409 });
  }
  const accountLimited = enforceRequestRateLimit(request, {
    identifier: context.user.id,
    limit: 120,
    scope: "progression-snapshot-read-account",
    windowMs: 60_000,
  });
  if (accountLimited) return accountLimited;

  try {
    const result = await loadProgressionSnapshot(
      context.repository,
      context.user.id,
      query,
    );
    return NextResponse.json<ProgressionSnapshotResponse>(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    logServerError("progression.snapshot", error, {
      ...getRequestLogMetadata(request),
      userId: context.user.id,
    });
    return NextResponse.json<ProgressionSnapshotResponse>(
      { error: "Could not load progression data." },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request) {
  const limited = enforceRequestRateLimit(request, {
    limit: 40,
    scope: "progression-snapshot-write",
    windowMs: 60_000,
  });
  if (limited) return limited;
  if (!isSameOriginMutation(request)) {
    return NextResponse.json<ProgressionPushResponse>(
      { error: "Invalid request origin." },
      { status: 403 },
    );
  }

  const body = await readJsonBody<unknown>(request, 512 * 1_024);
  if (!body.ok) {
    return NextResponse.json<ProgressionPushResponse>(
      { error: body.error },
      { status: body.status },
    );
  }
  const parsed = parseProgressionPushRequest(body.value);
  if (!parsed) {
    return NextResponse.json<ProgressionPushResponse>(
      { error: "Invalid progression snapshot." },
      { status: 400 },
    );
  }

  const context = await authenticatedContext();
  if (!context) {
    return NextResponse.json<ProgressionPushResponse>(
      { error: "Sign in first." },
      { status: 401 },
    );
  }
  const expectedOwner = request.headers.get("X-Progression-Owner");
  if (expectedOwner && expectedOwner !== context.user.id) {
    return NextResponse.json({ error: "Account changed during sync." }, { status: 409 });
  }
  const accountLimited = enforceRequestRateLimit(request, {
    identifier: context.user.id,
    limit: 80,
    scope: "progression-snapshot-write-account",
    windowMs: 60_000,
  });
  if (accountLimited) return accountLimited;

  try {
    const result = await pushProgressionSnapshot(
      context.repository,
      context.user.id,
      parsed,
    );
    return NextResponse.json<ProgressionPushResponse>(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    logServerError("progression.snapshot", error, {
      ...getRequestLogMetadata(request),
      userId: context.user.id,
    });
    return NextResponse.json<ProgressionPushResponse>(
      { error: "Could not save progression data." },
      { status: 500 },
    );
  }
}
