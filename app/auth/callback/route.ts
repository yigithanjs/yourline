import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { sanitizeNextPath } from "@/lib/auth-next-path";
import { supabaseAuthCookieOptions } from "@/lib/supabase/cookie-options";

function buildLoginRedirect(
  request: NextRequest,
  nextPath: string,
  errorCode: string,
) {
  const loginUrl = new URL("/auth/login", request.url);
  loginUrl.searchParams.set("next", nextPath);
  loginUrl.searchParams.set("error", errorCode);
  return loginUrl;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const providerError =
    request.nextUrl.searchParams.get("error") ??
    request.nextUrl.searchParams.get("error_description");
  const nextPath = sanitizeNextPath(request.nextUrl.searchParams.get("next"), "/dashboard");

  if (providerError) {
    return NextResponse.redirect(buildLoginRedirect(request, nextPath, providerError));
  }

  if (!code) {
    return NextResponse.redirect(buildLoginRedirect(request, nextPath, "oauth_missing_code"));
  }

  const successResponse = NextResponse.redirect(new URL(nextPath, request.url));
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

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    const { data } = await supabase.auth.getSession();
    if (data.session) {
      return successResponse;
    }
    return NextResponse.redirect(
      buildLoginRedirect(request, nextPath, "oauth_exchange_failed"),
    );
  }

  return successResponse;
}
