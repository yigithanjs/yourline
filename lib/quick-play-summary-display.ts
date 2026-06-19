import { formatMasterPerformanceBandLabel } from "@/lib/quick-play-feedback";
import type { UiLocale } from "@/lib/ui-locale";

export type MasterReferenceStatus = "ready" | "calculating" | "unavailable";
export type MasterReferenceDisplayStatus = MasterReferenceStatus | "refining";

export type SummaryMasterReferenceDisplayState = {
  accuracy: number | null;
  comparableMoveCount: number;
  effectiveStatus: MasterReferenceStatus;
  displayStatus: MasterReferenceDisplayStatus;
};

export function resolveSummaryMasterReferenceDisplay(params: {
  activeSnapshot: {
    accuracy: number | null;
    comparableMoveCount: number;
    status: MasterReferenceStatus;
  } | null;
  canonicalPending: boolean;
  directAccuracy: number | null;
  directComparableMoveCount: number;
  estimateAccuracy: number | null;
  status: MasterReferenceStatus;
}): SummaryMasterReferenceDisplayState {
  if (params.activeSnapshot) {
    return {
      accuracy: params.activeSnapshot.accuracy,
      comparableMoveCount: params.activeSnapshot.comparableMoveCount,
      effectiveStatus: params.activeSnapshot.status,
      displayStatus: params.activeSnapshot.status,
    };
  }

  if (params.canonicalPending) {
    return {
      accuracy: null,
      comparableMoveCount: 0,
      effectiveStatus: params.status,
      displayStatus: params.directAccuracy !== null ? "refining" : params.status,
    };
  }

  if (params.directAccuracy !== null) {
    return {
      accuracy: params.directAccuracy,
      comparableMoveCount: params.directComparableMoveCount,
      effectiveStatus: "ready",
      displayStatus: "ready",
    };
  }

  return {
    accuracy: params.estimateAccuracy,
    comparableMoveCount: params.directComparableMoveCount,
    effectiveStatus: params.status,
    displayStatus: params.status,
  };
}

export function formatSummaryAccuracyLabel(
  accuracy: number | null,
  locale: UiLocale,
): string | null {
  if (accuracy === null) return null;
  const roundedAccuracy = Number(accuracy.toFixed(1));
  if (roundedAccuracy !== 59) {
    return `${roundedAccuracy.toFixed(1)}%`;
  }
  if (locale === "tr") return "Dusuk";
  if (locale === "fr") return "Faible";
  return "Low";
}

export function formatSummaryMasterAccuracyLabel(params: {
  accuracy: number | null;
  status: MasterReferenceDisplayStatus;
  locale: UiLocale;
}): string {
  const accuracyLabel = formatSummaryAccuracyLabel(params.accuracy, params.locale);
  if (accuracyLabel !== null) return accuracyLabel;
  return formatMasterPerformanceBandLabel({
    masterAccuracy: params.accuracy,
    masterReferenceStatus: params.status,
    locale: params.locale,
  });
}

export function formatMasterReferenceStatusLine(params: {
  status: MasterReferenceDisplayStatus;
  unavailableReason: string | null;
  locale: UiLocale;
}): string {
  const { status, unavailableReason, locale } = params;
  if (status === "ready") {
    if (locale === "tr") return "Usta referansı: hazır";
    if (locale === "fr") return "Référence maître : prête";
    if (locale === "hi") return "मास्टर रेफरेंस: तैयार";
    return "Game reference: ready";
  }
  if (status === "refining") {
    if (locale === "tr") return "Usta referansı: netleştiriliyor";
    if (locale === "fr") return "Référence maître : affinage";
    if (locale === "hi") return "मास्टर रेफरेंस: refine हो रहा है";
    return "Game reference: refining";
  }
  if (status === "calculating") {
    if (locale === "tr") return "Usta referansı: hesaplanıyor";
    if (locale === "fr") return "Référence maître : en calcul";
    if (locale === "hi") return "मास्टर रेफरेंस: कैलकुलेट हो रहा है";
    return "Game reference: calculating";
  }
  if (unavailableReason) {
    if (locale === "tr") return `Usta referansı: kullanılamıyor - ${unavailableReason}`;
    if (locale === "fr") return `Référence maître : indisponible - ${unavailableReason}`;
    if (locale === "hi") return `मास्टर रेफरेंस: उपलब्ध नहीं - ${unavailableReason}`;
    return `Game reference: unavailable - ${unavailableReason}`;
  }
  if (locale === "tr") return "Usta referansı: kullanılamıyor";
  if (locale === "fr") return "Référence maître : indisponible";
  if (locale === "hi") return "मास्टर रेफरेंस: उपलब्ध नहीं";
  return "Game reference: unavailable";
}

export function resolveMasterReferenceStatusClass(
  status: MasterReferenceDisplayStatus,
): string {
  if (status === "ready") {
    return "border-emerald-300/35 bg-emerald-500/15 text-emerald-100";
  }
  if (status === "refining") {
    return "border-cyan-300/25 bg-cyan-500/10 text-cyan-50/85";
  }
  if (status === "calculating") {
    return "border-cyan-300/35 bg-cyan-500/15 text-cyan-100";
  }
  return "border-white/20 bg-white/10 text-white/70";
}
