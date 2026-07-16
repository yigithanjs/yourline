import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { sanitizeNextPath } from "@/lib/auth-next-path";
import {
  buildLichessAuthorizeUrl,
  createLichessCodeChallenge,
  generateLichessCodeVerifier,
  generateLichessOauthState,
  LICHESS_OAUTH_NEXT_COOKIE,
  LICHESS_OAUTH_STATE_COOKIE,
  LICHESS_OAUTH_VERIFIER_COOKIE,
  resolveLichessClientId,
  resolveLichessRedirectUri,
} from "@/lib/lichess-oauth";
import { enforceRequestRateLimit } from "@/lib/server/request-security";

export const runtime = "nodejs";

const COOKIE_MAX_AGE_SECONDS = 10 * 60;

export async function GET(request: NextRequest) {
  const limited = enforceRequestRateLimit(request, {
    limit: 10,
    scope: "lichess-oauth-start",
    windowMs: 10 * 60_000,
  });
  if (limited) return limited;

  const nextPath = sanitizeNextPath(request.nextUrl.searchParams.get("next"), "/settings");
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();

  if (!data.user) {
    const loginUrl = new URL("/auth/login", request.url);
    loginUrl.searchParams.set(
      "next",
      `/api/auth/lichess/start?next=${encodeURIComponent(nextPath)}`,
    );
    return NextResponse.redirect(loginUrl);
  }

  const state = generateLichessOauthState();
  const verifier = generateLichessCodeVerifier();
  const redirectUri = resolveLichessRedirectUri(request.url);
  const authorizeUrl = buildLichessAuthorizeUrl({
    clientId: resolveLichessClientId(),
    codeChallenge: createLichessCodeChallenge(verifier),
    redirectUri,
    state,
  });

  const response = NextResponse.redirect(authorizeUrl);
  const cookieOptions = {
    httpOnly: true,
    maxAge: COOKIE_MAX_AGE_SECONDS,
    path: "/api/auth/lichess",
    sameSite: "lax" as const,
    secure: request.nextUrl.protocol === "https:",
  };

  response.cookies.set(LICHESS_OAUTH_STATE_COOKIE, state, cookieOptions);
  response.cookies.set(LICHESS_OAUTH_VERIFIER_COOKIE, verifier, cookieOptions);
  response.cookies.set(LICHESS_OAUTH_NEXT_COOKIE, nextPath, cookieOptions);
  return response;
}
