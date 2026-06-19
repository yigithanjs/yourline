import { NextResponse, type NextRequest } from "next/server";

export function GET(request: NextRequest) {
  const callbackUrl = new URL("/auth/callback", request.url);
  callbackUrl.search = request.nextUrl.search;
  return NextResponse.redirect(callbackUrl);
}
