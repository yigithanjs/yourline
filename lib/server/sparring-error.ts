import { NextResponse } from "next/server";
import { isLichessApiError } from "@/lib/server/lichess-api";

export function sparringErrorResponse(error: unknown) {
  if (isLichessApiError(error)) {
    if (error.status === 429) {
      const seconds = error.retryAfterSeconds ?? 60;
      return NextResponse.json(
        { error: `Lichess is busy. Try again in ${seconds} ${seconds === 1 ? "second" : "seconds"}.` },
        { status: 429, headers: { "Retry-After": String(seconds) } },
      );
    }
    if (error.status === 504) {
      return NextResponse.json(
        { error: "Lichess took too long to respond. Please try again." },
        { status: 504 },
      );
    }
  }
  return NextResponse.json(
    { error: "Could not load a sparring game. Please try again later." },
    { status: 502 },
  );
}
