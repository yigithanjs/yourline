export const MARKETING_CONSENT_VERSION = "2026-07-16";

export type ActivationMilestoneName =
  | "position_completed"
  | "signup_started"
  | "try_started";

export type ActivationSyncRequest = {
  marketingConsent: {
    capturedAt: number;
    consented: boolean;
    source: string;
    version: string;
  } | null;
  milestones: Partial<Record<ActivationMilestoneName, number>>;
};

export type ActivationPreferenceResponse =
  | { marketingEnabled: boolean }
  | { error: string };

export type MarketingConsentRequest = ActivationSyncRequest & {
  consented: boolean;
};
