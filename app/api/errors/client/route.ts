import { NextResponse } from "next/server";

import { parseClientErrorReport } from "@/lib/client-error-report";
import { getRequestLogMetadata, logClientError } from "@/lib/server/logging";
import {
  enforceRequestRateLimit,
  isSameOriginMutation,
  readJsonBody,
} from "@/lib/server/request-security";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!request.headers.get("origin") || !isSameOriginMutation(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const limited = enforceRequestRateLimit(request, {
    limit: 20,
    scope: "client-errors",
    windowMs: 60_000,
  });
  if (limited) return limited;

  const body = await readJsonBody<unknown>(request, 1_024);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }

  const report = parseClientErrorReport(body.value);
  if (!report) {
    return NextResponse.json({ error: "Invalid client error report." }, { status: 400 });
  }

  logClientError(report, getRequestLogMetadata(request));
  return NextResponse.json(
    { accepted: true },
    { status: 202, headers: { "Cache-Control": "no-store" } },
  );
}
