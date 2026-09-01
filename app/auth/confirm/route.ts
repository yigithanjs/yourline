import { createServerClient } from "@supabase/ssr";
import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { classifyConfirmationError } from "@/lib/auth-confirmation";
import { sanitizeNextPath } from "@/lib/auth-next-path";
import { supabaseAuthCookieOptions } from "@/lib/supabase/cookie-options";

function createErrorUrl(
  request: NextRequest,
  error: string,
  nextPath: string,
) {
  const errorUrl = new URL("/auth/error", request.url);
  errorUrl.searchParams.set("error", error);
  errorUrl.searchParams.set("next", nextPath);
  return errorUrl;
}

export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type") as EmailOtpType | null;
  const code = request.nextUrl.searchParams.get("code");
  const nextPath = sanitizeNextPath(request.nextUrl.searchParams.get("next"), "/dashboard");

  if (code) {
    const callbackUrl = new URL("/auth/callback", request.url);
    callbackUrl.searchParams.set("code", code);
    callbackUrl.searchParams.set("next", nextPath);
    return NextResponse.redirect(callbackUrl);
  }

  if (!tokenHash || !type) {
    return NextResponse.redirect(createErrorUrl(request, "confirmation_invalid", nextPath));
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

  const { error } = await supabase.auth.verifyOtp({
    type,
    token_hash: tokenHash,
  });
  if (error) {
    return NextResponse.redirect(
      createErrorUrl(
        request,
        classifyConfirmationError(error.code, error.message),
        nextPath,
      ),
    );
  }

  return successResponse;
}
