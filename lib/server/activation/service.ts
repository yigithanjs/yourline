import "server-only";

import {
  MARKETING_CONSENT_VERSION,
  type ActivationSyncRequest,
} from "@/lib/api/contracts/activation";
import type {
  ActivationRepository,
  ActivationRow,
} from "@/lib/server/activation/repository";

const DAY_MS = 24 * 60 * 60 * 1_000;

function toIso(timestamp: number | undefined): string | null {
  return timestamp ? new Date(timestamp).toISOString() : null;
}

function earliestIso(current: string | null | undefined, candidate: string | null): string | null {
  if (!current) return candidate;
  if (!candidate) return current;
  return Date.parse(candidate) < Date.parse(current) ? candidate : current;
}

function rowsMatch(left: ActivationRow, right: ActivationRow): boolean {
  return (Object.keys(right) as Array<keyof ActivationRow>).every(
    (key) => left[key] === right[key],
  );
}

export function isMarketingEnabled(row: ActivationRow | null): boolean {
  return Boolean(row?.marketing_consent_at) && !row?.marketing_consent_withdrawn_at;
}

export async function readActivationPreference(
  repository: ActivationRepository,
  userId: string,
): Promise<{ marketingEnabled: boolean }> {
  return { marketingEnabled: isMarketingEnabled(await repository.load(userId)) };
}

export async function syncActivationState(
  repository: ActivationRepository,
  user: { createdAt: string; id: string },
  request: ActivationSyncRequest,
  options: { consented?: boolean; now?: number } = {},
): Promise<{ marketingEnabled: boolean }> {
  const existing = await repository.load(user.id);
  const now = options.now ?? Date.now();
  const accountCreatedAt = existing?.account_created_at ?? user.createdAt;
  const accountCreatedMs = Date.parse(accountCreatedAt);
  const localConsent = request.marketingConsent;
  const localConsentAt = localConsent?.consented
    ? new Date(localConsent.capturedAt).toISOString()
    : null;

  const next: ActivationRow = {
    account_created_at: accountCreatedAt,
    first_authenticated_at: existing?.first_authenticated_at ?? new Date(now).toISOString(),
    marketing_consent_at: earliestIso(existing?.marketing_consent_at, localConsentAt),
    marketing_consent_source:
      existing?.marketing_consent_source ??
      (localConsent?.consented ? localConsent.source : null),
    marketing_consent_version:
      existing?.marketing_consent_version ??
      (localConsent?.consented ? localConsent.version : null),
    marketing_consent_withdrawn_at: existing?.marketing_consent_withdrawn_at ?? null,
    position_completed_at: earliestIso(
      existing?.position_completed_at,
      toIso(request.milestones.position_completed),
    ),
    returned_day_1_at:
      existing?.returned_day_1_at ??
      (Number.isFinite(accountCreatedMs) && now - accountCreatedMs >= DAY_MS
        ? new Date(now).toISOString()
        : null),
    signup_started_at: earliestIso(
      existing?.signup_started_at,
      toIso(request.milestones.signup_started),
    ),
    try_started_at: earliestIso(
      existing?.try_started_at,
      toIso(request.milestones.try_started),
    ),
    user_id: user.id,
  };

  if (options.consented === true) {
    next.marketing_consent_at = new Date(now).toISOString();
    next.marketing_consent_source = "settings";
    next.marketing_consent_version = MARKETING_CONSENT_VERSION;
    next.marketing_consent_withdrawn_at = null;
  } else if (options.consented === false) {
    next.marketing_consent_withdrawn_at = new Date(now).toISOString();
  }

  if (!existing || !rowsMatch(existing, next)) {
    await repository.upsert(next);
  }
  return { marketingEnabled: isMarketingEnabled(next) };
}
