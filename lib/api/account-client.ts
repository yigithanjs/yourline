import "client-only";

import { apiJson, apiRequest, requireApiResponse } from "@/lib/api/client";
import type {
  DeleteAccountRequest,
  DeleteAccountResponse,
} from "@/lib/api/contracts/account";

export async function downloadCloudData(signal?: AbortSignal): Promise<Response> {
  const response = await apiRequest("/api/account/export", {
    cache: "no-store",
    signal,
  });
  return requireApiResponse(response, "Could not export cloud data.");
}

export async function deleteCloudAccount(
  request: DeleteAccountRequest,
  signal?: AbortSignal,
): Promise<void> {
  const payload = await apiJson<DeleteAccountResponse>("/api/account/delete", {
    fallbackMessage: "Could not delete the account.",
    json: request,
    method: "POST",
    signal,
  });
  if ("error" in payload) throw new Error(payload.error);
  if (!payload.ok) throw new Error("Could not delete the account.");
}
