import { NextResponse } from "next/server";

import type {
  RatingProgressIncrementResponse,
  RatingProgressResponse,
  RatingProgressScope,
} from "@/lib/api/contracts/rating-progress";
import { getRequestLogMetadata, logServerError } from "@/lib/server/logging";
import { createRatingProgressRepository } from "@/lib/server/rating-progress/repository";
import {
  incrementRatingProgress,
  loadRatingProgress,
  saveRatingProgress,
} from "@/lib/server/rating-progress/service";
import {
  parseRatingProgressEntries,
  parseRatingProgressIncrement,
  parseRatingProgressScope,
} from "@/lib/server/rating-progress/validation";
import {
  enforceRequestRateLimit,
  isSameOriginMutation,
  readJsonBody,
} from "@/lib/server/request-security";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ scope: string }> };
type RatingMutationContext =
  | { response: Response }
  | { scope: RatingProgressScope };

async function authenticatedContext(request: Request) {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const expected = request.headers.get("X-Rating-Owner");
  if (expected && expected !== data.user.id) return null;
  return { repository: createRatingProgressRepository(supabase), userId: data.user.id };
}

function errorResponse(error: string, status: number) {
  return NextResponse.json<RatingProgressResponse>({ error }, { status });
}

export async function GET(request: Request, context: RouteContext) {
  const limited = enforceRequestRateLimit(request, {
    limit: 90,
    scope: "rating-progress-read",
    windowMs: 60_000,
  });
  if (limited) return limited;
  const scope = parseRatingProgressScope((await context.params).scope);
  if (!scope) return errorResponse("Unknown rating progress scope.", 404);
  const auth = await authenticatedContext(request);
  if (!auth) return errorResponse("Sign in first.", 401);
  const accountLimited = enforceRequestRateLimit(request, {
    identifier: auth.userId,
    limit: 180,
    scope: "rating-progress-read-account",
    windowMs: 60_000,
  });
  if (accountLimited) return accountLimited;
  try {
    return NextResponse.json<RatingProgressResponse>(
      { entries: await loadRatingProgress(auth.repository, auth.userId, scope) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    logServerError("rating-progress.read", error, {
      ...getRequestLogMetadata(request),
      scope,
      userId: auth.userId,
    });
    return errorResponse("Could not load rating progress.", 500);
  }
}

async function mutationContext(
  request: Request,
  context: RouteContext,
  limit: number,
  operation: "increment" | "save",
): Promise<RatingMutationContext> {
  const limited = enforceRequestRateLimit(request, {
    limit,
    scope: `rating-progress-${operation}`,
    windowMs: 60_000,
  });
  if (limited) return { response: limited };
  if (!isSameOriginMutation(request)) {
    return { response: errorResponse("Invalid request origin.", 403) };
  }
  const scope = parseRatingProgressScope((await context.params).scope);
  if (!scope) return { response: errorResponse("Unknown rating progress scope.", 404) };
  return { scope };
}

export async function PUT(request: Request, context: RouteContext) {
  const mutation = await mutationContext(request, context, 40, "save");
  if ("response" in mutation) return mutation.response;
  const body = await readJsonBody<unknown>(request, 32 * 1_024);
  if (!body.ok) return errorResponse(body.error, body.status);
  const entries = parseRatingProgressEntries(body.value);
  if (!entries) return errorResponse("Invalid rating progress snapshot.", 400);
  const auth = await authenticatedContext(request);
  if (!auth) return errorResponse("Sign in first.", 401);
  const accountLimited = enforceRequestRateLimit(request, {
    identifier: auth.userId,
    limit: 80,
    scope: "rating-progress-save-account",
    windowMs: 60_000,
  });
  if (accountLimited) return accountLimited;
  try {
    return NextResponse.json<RatingProgressResponse>(
      { entries: await saveRatingProgress(auth.repository, auth.userId, mutation.scope, entries) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    logServerError("rating-progress.save", error, {
      ...getRequestLogMetadata(request),
      scope: mutation.scope,
      userId: auth.userId,
    });
    return errorResponse("Could not save rating progress.", 500);
  }
}

export async function POST(request: Request, context: RouteContext) {
  const mutation = await mutationContext(request, context, 120, "increment");
  if ("response" in mutation) return mutation.response;
  const body = await readJsonBody<unknown>(request, 2 * 1_024);
  if (!body.ok) {
    return NextResponse.json<RatingProgressIncrementResponse>(
      { error: body.error },
      { status: body.status },
    );
  }
  const increment = parseRatingProgressIncrement(body.value);
  if (!increment) {
    return NextResponse.json<RatingProgressIncrementResponse>(
      { error: "Invalid rating progress increment." },
      { status: 400 },
    );
  }
  const auth = await authenticatedContext(request);
  if (!auth) {
    return NextResponse.json<RatingProgressIncrementResponse>(
      { error: "Sign in first." },
      { status: 401 },
    );
  }
  const accountLimited = enforceRequestRateLimit(request, {
    identifier: auth.userId,
    limit: 240,
    scope: "rating-progress-increment-account",
    windowMs: 60_000,
  });
  if (accountLimited) return accountLimited;
  try {
    return NextResponse.json<RatingProgressIncrementResponse>(
      { entry: await incrementRatingProgress(auth.repository, auth.userId, mutation.scope, increment) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    logServerError("rating-progress.increment", error, {
      ...getRequestLogMetadata(request),
      scope: mutation.scope,
      userId: auth.userId,
    });
    return NextResponse.json<RatingProgressIncrementResponse>(
      { error: "Could not update rating progress." },
      { status: 500 },
    );
  }
}
