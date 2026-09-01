import "client-only";

import { apiRequest } from "@/lib/api/client";

export async function sendClientErrorPayload(payload: string): Promise<void> {
  await apiRequest("/api/errors/client", {
    body: payload,
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    keepalive: true,
    method: "POST",
  });
}
