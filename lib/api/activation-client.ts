import "client-only";

import { apiJson } from "@/lib/api/client";
import type {
  ActivationPreferenceResponse,
  ActivationSyncRequest,
  MarketingConsentRequest,
} from "@/lib/api/contracts/activation";

const ACTIVATION_PATH = "/api/activation";

function requirePreference(payload: ActivationPreferenceResponse): { marketingEnabled: boolean } {
  if ("error" in payload) throw new Error(payload.error);
  return payload;
}

export async function readMarketingPreference(signal?: AbortSignal) {
  return requirePreference(
    await apiJson<ActivationPreferenceResponse>(ACTIVATION_PATH, {
      cache: "no-store",
      fallbackMessage: "Could not load email preferences.",
      signal,
    }),
  );
}

export async function syncActivationState(
  request: ActivationSyncRequest,
  signal?: AbortSignal,
) {
  return requirePreference(
    await apiJson<ActivationPreferenceResponse>(ACTIVATION_PATH, {
      fallbackMessage: "Could not synchronize activation milestones.",
      json: request,
      method: "POST",
      signal,
    }),
  );
}

export async function saveMarketingPreference(
  request: MarketingConsentRequest,
  signal?: AbortSignal,
) {
  return requirePreference(
    await apiJson<ActivationPreferenceResponse>(ACTIVATION_PATH, {
      fallbackMessage: "Could not update email preferences.",
      json: request,
      method: "PUT",
      signal,
    }),
  );
}
