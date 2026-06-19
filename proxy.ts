import { updateSession } from "@/lib/supabase/proxy";
import { type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    "/",
    "/dashboard/:path*",
    "/train/:path*",
    "/analysis-board/:path*",
    "/stats/:path*",
    "/review-lab/:path*",
    "/sets/:path*",
    "/settings/:path*",
  ],
};
