import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { sanitizeNextPath } from "@/lib/auth-next-path";
import { supabaseAuthCookieOptions } from "@/lib/supabase/cookie-options";
import {
  isLichessAccount,
  LICHESS_ACCOUNT_URL,
  lichessProfileUrl,
  LICHESS_OAUTH_NEXT_COOKIE,
  LICHESS_OAUTH_STATE_COOKIE,
  LICHESS_OAUTH_VERIFIER_COOKIE,
  LICHESS_TOKEN_URL,
  resolveLichessClientId,
  resolveLichessRedirectUri,
} from "@/lib/lichess-oauth";

export const runtime = "nodejs";

type LichessTokenResponse = {
  access_token?: string;
  token_type?: string;
};

function redirectWithStatus(request: NextRequest, nextPath: string, status: string) {
  const url = new URL(nextPath, request.url);
  url.searchParams.set("lichess", status);
  return NextResponse.redirect(url);
}

function clearOauthCookies(response: NextResponse) {
  const options = { path: "/api/auth/lichess" };
  response.cookies.delete({ name: LICHESS_OAUTH_STATE_COOKIE, ...options });
  response.cookies.delete({ name: LICHESS_OAUTH_VERIFIER_COOKIE, ...options });
  response.cookies.delete({ name: LICHESS_OAUTH_NEXT_COOKIE, ...options });
}

export async function GET(request: NextRequest) {
  const nextPath = sanitizeNextPath(
    request.cookies.get(LICHESS_OAUTH_NEXT_COOKIE)?.value,
    "/settings",
  );
  const expectedState = request.cookies.get(LICHESS_OAUTH_STATE_COOKIE)?.value;
  const verifier = request.cookies.get(LICHESS_OAUTH_VERIFIER_COOKIE)?.value;
  const state = request.nextUrl.searchParams.get("state");
  const code = request.nextUrl.searchParams.get("code");
  const providerError =
    request.nextUrl.searchParams.get("error") ??
    request.nextUrl.searchParams.get("error_description");

  if (providerError) {
    const response = redirectWithStatus(request, nextPath, "denied");
    clearOauthCookies(response);
    return response;
  }

  if (!code || !state || !expectedState || !verifier || state !== expectedState) {
    const response = redirectWithStatus(request, nextPath, "invalid_state");
    clearOauthCookies(response);
    return response;
  }

  const successResponse = redirectWithStatus(request, nextPath, "connected");
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookieOptions: supabaseAuthCookieOptions,
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            successResponse.cookies.set(name, value, options);
          });
        },
      },
    },
  );

  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) {
    const response = redirectWithStatus(request, nextPath, "signed_out");
    clearOauthCookies(response);
    return response;
  }

  try {
    const tokenResponse = await fetch(LICHESS_TOKEN_URL, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        code_verifier: verifier,
        client_id: resolveLichessClientId(),
        redirect_uri: resolveLichessRedirectUri(request.url),
      }),
      cache: "no-store",
    });

    if (!tokenResponse.ok) {
      const response = redirectWithStatus(request, nextPath, "token_error");
      clearOauthCookies(response);
      return response;
    }

    const tokenPayload = (await tokenResponse.json()) as LichessTokenResponse;
    if (!tokenPayload.access_token) {
      const response = redirectWithStatus(request, nextPath, "token_error");
      clearOauthCookies(response);
      return response;
    }

    const accountResponse = await fetch(LICHESS_ACCOUNT_URL, {
      headers: {
        authorization: `Bearer ${tokenPayload.access_token}`,
      },
      cache: "no-store",
    });

    if (!accountResponse.ok) {
      const response = redirectWithStatus(request, nextPath, "account_error");
      clearOauthCookies(response);
      return response;
    }

    const accountPayload = await accountResponse.json();
    if (!isLichessAccount(accountPayload)) {
      const response = redirectWithStatus(request, nextPath, "account_error");
      clearOauthCookies(response);
      return response;
    }

    const { error } = await supabase.from("user_lichess_accounts").upsert(
      {
        user_id: userData.user.id,
        lichess_id: accountPayload.id,
        username: accountPayload.username,
        profile_url: lichessProfileUrl(accountPayload.username),
      },
      { onConflict: "user_id" },
    );

    if (error) {
      const response = redirectWithStatus(
        request,
        nextPath,
        error.code === "23505" ? "already_linked" : "save_error",
      );
      clearOauthCookies(response);
      return response;
    }

    clearOauthCookies(successResponse);
    return successResponse;
  } catch {
    const response = redirectWithStatus(request, nextPath, "error");
    clearOauthCookies(response);
    return response;
  }
}
