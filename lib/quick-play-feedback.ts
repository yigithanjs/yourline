export type SummaryTier =
  | "exact_match"
  | "better_than_game"
  | "acceptable"
  | "slightly_worse"
  | "significantly_worse";

export type FeedbackLocale = "en" | "tr" | "fr" | "hi";

export type MasterComparisonVerdict = "better" | "similar" | "worse";
export type MasterReferenceConfidence = "high" | "medium" | "low";

export type SeverityTier = "neutral" | "inaccuracy" | "mistake" | "blunder";

export type ReviewColorTone = "neutral" | "yellow" | "orange" | "red";

export type SummaryFeedback = {
  tier: SummaryTier;
  title: string;
  subtitle: string;
  coachLine: string;
};

export type EngineContextText = {
  comparisonLine: string;
};

export type MoveAccuracyDetail = {
  ply: number;
  san: string;
  bestMoveSan?: string | null;
  bestMoveUci?: string | null;
  masterMoveSan?: string | null;
  masterMoveUci?: string | null;
  lossCp: number;
  moveAccuracy: number;
  weight: number;
  precisionDemandCp: number;
  winPercentBefore: number;
  winPercentAfter: number;
  winPercentBest: number;
  winPercentLoss: number;
  winPercentAfterMaster: number | null;
  vsMasterWinDelta: number | null;
  isExactGameMove: boolean;
};

export type MoveJudgementTag =
  | "exact_game_move"
  | "best_or_equal"
  | "better_than_game_move"
  | "close_to_game_move"
  | "small_drop"
  | "clear_mistake"
  | "blunder"
  | "drift_move"
  | "recovery_move"
  | "practical_hold"
  | "resourceful_defense";

export type MasterPerformanceBand = "strong" | "solid" | "shaky" | "unknown";

export type MoveJudgement = {
  ply: number;
  san: string;
  winBefore: number;
  winAfterUser: number;
  winAfterMaster: number | null;
  winDrop: number;
  vsMasterWinDelta: number | null;
  tag: MoveJudgementTag;
  text: string;
};

export type LinePatternTag =
  | "immediate_collapse"
  | "single_blunder"
  | "gradual_drift"
  | "mixed_with_recovery"
  | "stable_line"
  | "strong_line"
  | "exact_match";

export type PersonalizedSummaryV2 = {
  headline: string;
  subtitle: string;
  coachLine: string;
  keyInsight: string;
  moveComments: MoveJudgement[];
  pattern: LinePatternTag;
};

export type PuzzleAccuracyCapLevel = "none" | "major" | "catastrophic";

export type PuzzleAccuracyResult = {
  puzzleAccuracy: number;
  rawPuzzleAccuracy: number;
  capLevel: PuzzleAccuracyCapLevel;
  capCeiling: number | null;
  weightedLossCp: number;
  moveDetails: MoveAccuracyDetail[];
};

export type PuzzleAccuracyDiagnostics = {
  rawPuzzleAccuracy: number;
  finalPuzzleAccuracy: number;
  capLevel: PuzzleAccuracyCapLevel;
  capCeiling: number | null;
  weightedLossCp: number;
  maxLossCp: number;
  maxWinPercentLoss: number;
  moveBreakdown: Array<{
    ply: number;
    san: string;
    moveAccuracy: number;
    lossCp: number;
    winPercentLoss: number;
    vsMasterWinDelta: number | null;
    isExactGameMove: boolean;
  }>;
};

export type MasterReferenceAccuracyDiagnostics = {
  accuracy: number | null;
  comparableMoveCount: number;
  diagnostics: PuzzleAccuracyDiagnostics | null;
};

export type GameAccuracyByColor = {
  white: number | null;
  black: number | null;
};

export type QuickPlayPuzzleRecord = {
  positionId: string;
  puzzleIndex: number;
  tier: SummaryTier;
  comparisonMode?: "master_relative" | "engine_only";
  startCp: number | null;
  endCp: number | null;
  gapVsMasterCp: number | null;
  puzzleAccuracy: number;
  masterReferenceAccuracy?: number | null;
  worstMove?: MoveAccuracyDetail;
};

export type QuickPlaySetSummary = {
  totalPuzzles: number;
  completedPuzzles: number;
  setAccuracy: number;
  trendDelta: number;
  trend?: SessionTrend;
  tierCounts: Record<SummaryTier, number>;
  topCriticalMoments: Array<{ puzzleIndex: number; san: string; lossCp: number }>;
  nextFocus: string;
};

export type SessionTrend = {
  direction: "improving" | "declining" | "stable";
  slope: number;
  magnitude: number;
};

function normalizeFeedbackLocale(locale: FeedbackLocale | null | undefined): FeedbackLocale {
  if (locale === "en") return "en";
  return "en";
}

type BuildSummaryFeedbackParams = {
  masterName: string;
  userDeltaCp: number;
  masterDeltaCp: number | null;
  userMovesUci: string[];
  masterMovesUci: string[];
  requiredPlies: number;
  locale?: FeedbackLocale;
};

type BuildPersonalizedSummaryParams = {
  positionId: string;
  masterName: string;
  moveDetails: MoveAccuracyDetail[];
  exactMatch: boolean;
  locale?: FeedbackLocale;
};

// Calibration constants for backward-compatible accuracy output.
// These values were tuned against historical training distributions to keep:
// - roughly 100cp advantage near ~59-60% win probability
// - roughly 300cp advantage near ~75% win probability
// Do not retune these numbers without updating fixture-based mapping tests.
const WIN_PERCENT_CP_FACTOR = 0.00368208;
const ACCURACY_DROP_FACTOR = 0.04354415386753951;
const ACCURACY_SCALE = 103.1668100711649;
const ACCURACY_OFFSET = -3.166924740191411;
const ACCURACY_UNCERTAINTY_BONUS = 1;
const CP_CEILING = 1000;
const CP_INITIAL = 15;
export const INACCURACY_WIN_DROP = 5;
export const MISTAKE_WIN_DROP = 10;
export const BLUNDER_WIN_DROP = 15;
const HIGH_ACCURACY_GRACE_PCT = 85;
const DECISIVE_WIN_BEFORE_PCT = 81;
const DECISIVE_WIN_AFTER_PCT = 75;
const DECISIVE_PRESERVED_MAX_DROP = 3;

export function classifySeverityFromWinDrop(winDrop: number): SeverityTier {
  const safeDrop = Number.isFinite(winDrop) ? Math.max(0, winDrop) : 0;
  if (safeDrop >= BLUNDER_WIN_DROP) return "blunder";
  if (safeDrop >= MISTAKE_WIN_DROP) return "mistake";
  if (safeDrop >= INACCURACY_WIN_DROP) return "inaccuracy";
  return "neutral";
}

export function severityToReviewColor(severity: SeverityTier): ReviewColorTone {
  if (severity === "inaccuracy") return "yellow";
  if (severity === "mistake") return "orange";
  if (severity === "blunder") return "red";
  return "neutral";
}

export function moveJudgementTagToSeverity(tag: MoveJudgementTag): SeverityTier {
  if (tag === "blunder") return "blunder";
  if (tag === "clear_mistake") return "mistake";
  if (tag === "small_drop" || tag === "drift_move") return "inaccuracy";
  return "neutral";
}

export function resolveMasterComparisonVerdict(params: {
  userAccuracy: number | null;
  masterAccuracy: number | null;
  fallbackTier: SummaryTier;
  similarBandPct?: number;
  gapVsMasterCp?: number | null;
}): MasterComparisonVerdict {
  const safeBand = clamp(params.similarBandPct ?? 5, 0, 20);
  const hasComparableAccuracies =
    params.userAccuracy !== null &&
    params.masterAccuracy !== null &&
    Number.isFinite(params.userAccuracy) &&
    Number.isFinite(params.masterAccuracy);

  if (hasComparableAccuracies) {
    const userAccuracy = params.userAccuracy ?? 0;
    const masterAccuracy = params.masterAccuracy ?? 0;
    if (userAccuracy > masterAccuracy) {
      return "better";
    }
    const masterLead = masterAccuracy - userAccuracy;
    if (masterLead > safeBand) {
      if (userAccuracy >= HIGH_ACCURACY_GRACE_PCT) return "similar";
      return "worse";
    }
    return "similar";
  }

  if (params.fallbackTier === "better_than_game" || params.fallbackTier === "exact_match") {
    return "better";
  }
  if (params.fallbackTier === "acceptable") return "similar";
  return "worse";
}

export function buildMasterComparisonCopy(params: {
  verdict: MasterComparisonVerdict;
  userName: string;
  masterName: string;
  userAccuracy: number | null;
  masterAccuracy: number | null;
  gapVsMasterCp?: number | null;
  masterReferenceStatus?: "ready" | "calculating" | "unavailable";
  masterReferenceConfidence?: MasterReferenceConfidence | null;
  unavailableReason?: string | null;
  includeAccuracyLine?: boolean;
  locale?: FeedbackLocale;
}): { headline: string; detail: string } {
  const locale = normalizeFeedbackLocale(params.locale);
  const safeUserName = params.userName.trim() || "You";
  const safeMasterName = params.masterName.trim() || "the master";
  const hasComparableAccuracies =
    params.userAccuracy !== null &&
    params.masterAccuracy !== null &&
    Number.isFinite(params.userAccuracy) &&
    Number.isFinite(params.masterAccuracy);

  const includeAccuracyLine = params.includeAccuracyLine ?? true;
  const accuracyLine =
    hasComparableAccuracies && locale === "tr"
      ? `${safeUserName}: ${(params.userAccuracy ?? 0).toFixed(1)}% | ${safeMasterName}: ${(params.masterAccuracy ?? 0).toFixed(1)}%.`
      : hasComparableAccuracies && locale === "fr"
        ? `${safeUserName} : ${(params.userAccuracy ?? 0).toFixed(1)}% | ${safeMasterName} : ${(params.masterAccuracy ?? 0).toFixed(1)}%.`
        : hasComparableAccuracies && locale === "hi"
          ? `${safeUserName}: ${(params.userAccuracy ?? 0).toFixed(1)}% | ${safeMasterName}: ${(params.masterAccuracy ?? 0).toFixed(1)}%.`
          : hasComparableAccuracies
            ? `${safeUserName}: ${(params.userAccuracy ?? 0).toFixed(1)}% vs ${safeMasterName}: ${(params.masterAccuracy ?? 0).toFixed(1)}%.`
            : null;
  const withAccuracyLine = (detail: string) => {
    if (!includeAccuracyLine || !accuracyLine) return detail;
    return `${accuracyLine} ${detail}`.trim();
  };
  const detailWithoutComparable = (() => {
    if (params.masterReferenceStatus === "calculating") {
      if (locale === "tr") return "Usta referansı oyunun ana hattından hesaplanıyor.";
      if (locale === "fr") return "La référence du maître est en cours de calcul depuis la ligne canonique.";
      if (locale === "hi") return "मास्टर रेफरेंस कैनोनिकल गेम लाइन से कैलकुलेट हो रहा है।";
      return "Game reference is calculating from the original game line.";
    }
    if (params.masterReferenceStatus === "unavailable") {
      if (params.unavailableReason?.trim()) return params.unavailableReason.trim();
      if (locale === "tr") return "Bu pozisyon için usta referansı mevcut değil.";
      if (locale === "fr") return "La référence du maître est indisponible pour cette position.";
      if (locale === "hi") return "इस पोजीशन के लिए मास्टर रेफरेंस उपलब्ध नहीं है।";
      return "Game reference is unavailable for this position.";
    }
    if (locale === "tr") return "Bu pozisyon için usta referansı mevcut değil.";
    if (locale === "fr") return "La référence du maître est indisponible pour cette position.";
    if (locale === "hi") return "इस पोजीशन के लिए मास्टर रेफरेंस उपलब्ध नहीं है।";
    return "Game reference is unavailable for this position.";
  })();

  const masterAccuracyLead =
    hasComparableAccuracies
      ? (params.masterAccuracy ?? 0) - (params.userAccuracy ?? 0)
      : 0;
  const userAccuracyLead =
    hasComparableAccuracies
      ? (params.userAccuracy ?? 0) - (params.masterAccuracy ?? 0)
      : null;
  const gapVsMasterCp =
    typeof params.gapVsMasterCp === "number" && Number.isFinite(params.gapVsMasterCp)
      ? params.gapVsMasterCp
      : null;
  const bothLowQualityBetter =
    hasComparableAccuracies &&
    params.verdict === "better" &&
    (params.userAccuracy ?? 0) < 70 &&
    (params.masterAccuracy ?? 0) < 70;
  const slightAccuracyEdge =
    params.verdict === "better" &&
    userAccuracyLead !== null &&
    userAccuracyLead > 0 &&
    userAccuracyLead < 4;
  const slightCpEdge =
    params.verdict === "better" &&
    userAccuracyLead === null &&
    gapVsMasterCp !== null &&
    gapVsMasterCp >= 0 &&
    gapVsMasterCp < 120;
  const useSlightBetterHeadline = slightAccuracyEdge || slightCpEdge;
  const highAccuracyGraceApplied =
    hasComparableAccuracies &&
    (params.userAccuracy ?? 0) >= HIGH_ACCURACY_GRACE_PCT &&
    masterAccuracyLead > 5;

  if (params.masterReferenceStatus === "calculating" && !hasComparableAccuracies) {
    const headline =
      locale === "tr"
        ? "Usta referansı analiz ediliyor..."
        : locale === "fr"
          ? "Analyse de la référence du maître..."
          : locale === "hi"
            ? "मास्टर रेफरेंस का विश्लेषण हो रहा है..."
            : "Analyzing game reference...";
    const calculatingLine =
      locale === "tr"
        ? "Usta referansı oyunun ana hattından hesaplanıyor."
        : locale === "fr"
          ? "La référence du maître est en cours de calcul depuis la ligne canonique."
          : locale === "hi"
            ? "मास्टर रेफरेंस कैनोनिकल गेम लाइन से कैलकुलेट हो रहा है।"
            : "Game reference is calculating from the original game line.";
    return {
      headline,
      detail: hasComparableAccuracies
        ? withAccuracyLine(calculatingLine)
        : detailWithoutComparable,
    };
  }

  if (params.verdict === "better") {
    const headline =
      locale === "tr"
        ? `${safeMasterName} çizgisinden daha iyi oynadın`
        : locale === "fr"
          ? `Vous avez mieux joué que ${safeMasterName}`
          : locale === "hi"
            ? `आपने ${safeMasterName} से बेहतर खेला`
            : useSlightBetterHeadline
              ? `You played a bit more accurately than ${safeMasterName}`
              : `You played better than ${safeMasterName}`;
    const lowQualityLine =
      locale === "tr"
        ? "İki çizgi de düşük kalitede olsa da daha iyi olan sendin."
        : locale === "fr"
          ? "Vous étiez meilleur, même si les deux lignes étaient de faible qualité."
          : locale === "hi"
            ? "दोनों लाइनें कम गुणवत्ता की थीं, फिर भी आपकी लाइन बेहतर रही।"
            : "You still did better, even though both lines were low-quality.";
    return {
      headline,
      detail: bothLowQualityBetter
        ? withAccuracyLine(lowQualityLine)
        : hasComparableAccuracies
          ? withAccuracyLine("")
          : detailWithoutComparable,
    };
  }
  if (params.verdict === "worse") {
    const headline =
      locale === "tr"
        ? `Çizgin ${safeMasterName} çizgisinden daha zayıftı`
        : locale === "fr"
          ? `Votre ligne était plus faible que celle de ${safeMasterName}`
          : locale === "hi"
            ? `आपकी लाइन ${safeMasterName} से कमजोर रही`
            : `Your line was weaker than ${safeMasterName}`;
    return {
      headline,
      detail: hasComparableAccuracies ? withAccuracyLine("") : detailWithoutComparable,
    };
  }
  if (highAccuracyGraceApplied) {
    const headline =
      locale === "tr"
        ? "Senin oyunun da güçlüydü"
        : locale === "fr"
          ? "Votre jeu était aussi solide"
          : locale === "hi"
            ? "आपकी चालें भी मजबूत थीं"
            : "Your play was strong too";
    const supportiveLine =
      locale === "tr"
        ? "%85 doğruluğun üzerinde kaldın, bu yüzden bu çizgi hâlâ sağlam."
        : locale === "fr"
          ? "Vous êtes resté au-dessus de 85% de précision, la ligne reste solide."
          : locale === "hi"
            ? "आप 85% से ऊपर की accuracy पर रहे, इसलिए यह लाइन अभी भी मजबूत है।"
            : "You stayed above 85% accuracy, so this line is still solid.";
    return {
      headline,
      detail: hasComparableAccuracies
        ? withAccuracyLine(supportiveLine)
        : detailWithoutComparable,
    };
  }
  const headline =
    locale === "tr"
      ? `${safeMasterName} çizgisine yakındın`
      : locale === "fr"
        ? "Votre ligne était proche de celle du maître"
        : locale === "hi"
          ? `आपकी लाइन ${safeMasterName} के काफ़ी करीब थी`
          : `You were similar to ${safeMasterName}`;
  return {
    headline,
    detail: hasComparableAccuracies ? withAccuracyLine("") : detailWithoutComparable,
  };
}

export function buildMasterPerformanceCopy(params: {
  masterName: string;
  masterAccuracy: number | null;
  locale?: FeedbackLocale;
}): { headline: string; detail: string; band: MasterPerformanceBand } {
  const locale = normalizeFeedbackLocale(params.locale);
  const safeMasterName = params.masterName.trim() || "The master";
  const headline =
    locale === "tr"
      ? `${safeMasterName} nasıl oynadı`
      : locale === "fr"
        ? `Performance de ${safeMasterName}`
        : locale === "hi"
          ? `${safeMasterName} ने कैसा खेला`
          : `How ${safeMasterName} performed`;
  const accuracy = params.masterAccuracy;
  if (accuracy === null || !Number.isFinite(accuracy)) {
    return {
      headline,
      detail:
        locale === "tr"
          ? "Bu çizgide referans karşılaştırması sınırlı olduğu için usta performansı kullanılamıyor."
          : locale === "fr"
            ? "La comparaison de référence est limitée dans cette ligne, la performance du maître est indisponible."
            : locale === "hi"
              ? "इस लाइन में रेफरेंस तुलना सीमित है, इसलिए मास्टर प्रदर्शन उपलब्ध नहीं है।"
              : "Reference comparison is limited in this line, so master performance is unavailable.",
      band: "unknown",
    };
  }

  if (accuracy >= 85) {
    return {
      headline,
      detail:
        locale === "tr"
          ? `${safeMasterName} güçlü bir devam yolu oynadı (${accuracy.toFixed(1)}% referans doğruluk).`
          : locale === "fr"
            ? `${safeMasterName} a joué une suite solide (${accuracy.toFixed(1)}% de précision de référence).`
            : locale === "hi"
              ? `${safeMasterName} ने मजबूत continuation खेला (${accuracy.toFixed(1)}% reference accuracy)।`
              : `${safeMasterName} played a strong continuation (${accuracy.toFixed(1)}% reference accuracy).`,
      band: "strong",
    };
  }
  if (accuracy >= 70) {
    return {
      headline,
      detail:
        locale === "tr"
          ? `${safeMasterName} sağlam bir devam yolu oynadı (${accuracy.toFixed(1)}% referans doğruluk).`
          : locale === "fr"
            ? `${safeMasterName} a joué une suite correcte (${accuracy.toFixed(1)}% de précision de référence).`
            : locale === "hi"
              ? `${safeMasterName} ने ठीक continuation खेला (${accuracy.toFixed(1)}% reference accuracy)।`
              : `${safeMasterName} played a solid continuation (${accuracy.toFixed(1)}% reference accuracy).`,
      band: "solid",
    };
  }
  return {
    headline,
    detail:
      locale === "tr"
        ? `${safeMasterName} bu pozisyonda dengesiz bir devam yolu oynadı (${accuracy.toFixed(1)}% referans doğruluk).`
        : locale === "fr"
          ? `La suite jouée par ${safeMasterName} était fragile dans cette position (${accuracy.toFixed(1)}% de précision de référence).`
          : locale === "hi"
            ? `इस पोजीशन में ${safeMasterName} की continuation अस्थिर रही (${accuracy.toFixed(1)}% reference accuracy)।`
            : `${safeMasterName}'s game continuation was shaky in this position (${accuracy.toFixed(1)}% reference accuracy).`,
    band: "shaky",
  };
}

export function formatMasterPerformanceBandLabel(params: {
  masterAccuracy: number | null;
  masterReferenceStatus?: "ready" | "calculating" | "refining" | "unavailable";
  locale?: FeedbackLocale;
}): string {
  const locale = normalizeFeedbackLocale(params.locale);
  const accuracy = params.masterAccuracy;
  if (accuracy !== null && Number.isFinite(accuracy)) {
    const band = buildMasterPerformanceCopy({
      masterName: "master",
      masterAccuracy: accuracy,
      locale,
    }).band;
    if (band === "strong") {
      if (locale === "tr") return "Güçlü";
      if (locale === "fr") return "Fort";
      if (locale === "hi") return "मज़बूत";
      return "Strong";
    }
    if (band === "solid") {
      if (locale === "tr") return "Sağlam";
      if (locale === "fr") return "Solide";
      if (locale === "hi") return "ठीक";
      return "Solid";
    }
    if (locale === "tr") return "Kırılgan";
    if (locale === "fr") return "Fragile";
    if (locale === "hi") return "डगमगाती";
    return "Shaky";
  }

  if (params.masterReferenceStatus === "unavailable") {
    if (locale === "tr") return "Yok";
    if (locale === "fr") return "Indisponible";
    if (locale === "hi") return "उपलब्ध नहीं";
    return "Unavailable";
  }

  if (locale === "tr") return "Kontrol ediliyor...";
  if (locale === "fr") return "Vérification...";
  if (locale === "hi") return "जांच हो रही है...";
  return "Checking...";
}

const MOVE_COMMENT_TEMPLATES: Record<MoveJudgementTag, string[]> = {
  exact_game_move: [
    "You played the exact same move as in the game.",
    "Exact game move found here.",
    "This decision matches the historical continuation move-for-move.",
  ],
  best_or_equal: [
    "This move kept your position fully under control.",
    "You preserved your practical chances with a stable choice.",
    "Clean execution here. No meaningful value was given up.",
  ],
  better_than_game_move: [
    "You found a stronger practical continuation than {name} in this moment.",
    "Your choice outperformed the game move from this position.",
    "Great find. This move held up better than the historical continuation.",
  ],
  close_to_game_move: [
    "Your move stayed very close to the game continuation.",
    "This was in line with {name}'s practical standard here.",
    "Quality stayed near the game path on this move.",
  ],
  small_drop: [
    "A small concession here, but the position stayed playable.",
    "You gave back a little value on this move.",
    "Minor drift on this decision. Recoverable with precise follow-up.",
  ],
  clear_mistake: [
    "This move created a clear drop in line quality.",
    "Important inaccuracy here. The position shifted against your plan.",
    "This was a costly decision and changed the practical balance.",
  ],
  blunder: [
    "Critical error here. This move caused the biggest swing in your line.",
    "Major tactical miss. The position collapsed after this decision.",
    "This was the turning-point blunder in the sequence.",
  ],
  drift_move: [
    "You stayed in the game, but this move was weaker than the game continuation.",
    "This choice continued a slow drift away from the best practical path.",
    "Another small step down versus {name}'s continuation.",
  ],
  recovery_move: [
    "Strong recovery. You stabilized the line after earlier damage.",
    "Good bounce-back move. You regained practical footing here.",
    "You corrected the trajectory with a better practical decision.",
  ],
  practical_hold: [
    "Good practical hold. You kept the position manageable.",
    "You maintained stability and avoided further losses here.",
    "Solid practical defense on this move.",
  ],
  resourceful_defense: [
    "Resourceful defense. You handled pressure well in a difficult spot.",
    "Tough position, good resistance. This move held the line.",
    "You found a resilient defensive move under stress.",
  ],
};

const MOVE_COMMENT_TEMPLATES_BY_LOCALE: Record<
  Exclude<FeedbackLocale, "en">,
  Record<MoveJudgementTag, string[]>
> = {
  tr: {
    exact_game_move: ["Oyundaki hamlenin aynısını oynadın."],
    best_or_equal: ["Bu hamleyle pozisyonun kontrolünü korudun."],
    better_than_game_move: ["Bu anda {name} hamlesinden daha güçlü bir seçenek buldun."],
    close_to_game_move: ["Hamlen oyun devamına kalite olarak yakındı."],
    small_drop: ["Küçük bir değer kaybı oldu ama pozisyon oynanabilir kaldı."],
    clear_mistake: ["Bu hamle çizgi kalitesinde belirgin bir düşüş yarattı."],
    blunder: ["Kritik hata: bu hamle çizgideki en büyük kırılmayı yarattı."],
    drift_move: ["Oyunda kaldın ama bu hamle {name} çizgisinden daha zayıftı."],
    recovery_move: ["Güçlü toparlanma: önceki hasardan sonra çizgiyi dengeledin."],
    practical_hold: ["İyi pratik savunma: pozisyonu yönetilebilir tuttun."],
    resourceful_defense: ["Baskı altında dirençli bir savunma hamlesi buldun."],
  },
  fr: {
    exact_game_move: ["Vous avez joué exactement le coup de la partie."],
    best_or_equal: ["Ce coup a gardé la position sous contrôle."],
    better_than_game_move: ["Vous avez trouvé une suite plus forte que {name} à ce moment."],
    close_to_game_move: ["Votre coup est resté proche de la continuation de la partie."],
    small_drop: ["Petite concession ici, mais la position reste jouable."],
    clear_mistake: ["Ce coup a provoqué une baisse nette de la qualité de ligne."],
    blunder: ["Erreur critique: ce coup a causé la plus grande bascule."],
    drift_move: ["Vous restiez dans la partie, mais ce coup était plus faible que {name}."],
    recovery_move: ["Bonne récupération: vous avez stabilisé la ligne après la baisse."],
    practical_hold: ["Bon maintien pratique: la position est restée gérable."],
    resourceful_defense: ["Défense ingénieuse: vous avez bien résisté sous pression."],
  },
  hi: {
    exact_game_move: ["आपने गेम में खेली गई वही चाल चली।"],
    best_or_equal: ["इस चाल ने आपकी पोजीशन को नियंत्रण में रखा।"],
    better_than_game_move: ["इस पल में आपने {name} से बेहतर practical continuation खोजा।"],
    close_to_game_move: ["आपकी चाल गेम continuation के काफ़ी करीब रही।"],
    small_drop: ["यहाँ हल्का नुकसान हुआ, लेकिन पोजीशन खेली जा सकती थी।"],
    clear_mistake: ["इस चाल से लाइन क्वालिटी में स्पष्ट गिरावट आई।"],
    blunder: ["गंभीर गलती: इस चाल से सबसे बड़ा swing आया।"],
    drift_move: ["आप खेल में रहे, लेकिन यह चाल {name} की लाइन से कमजोर थी।"],
    recovery_move: ["मजबूत रिकवरी: आपने गिरावट के बाद लाइन स्थिर की।"],
    practical_hold: ["अच्छा practical hold: आपने पोजीशन संभालकर रखी।"],
    resourceful_defense: ["संसाधनपूर्ण बचाव: दबाव में आपने अच्छी resistance दिखाई।"],
  },
};

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function round1(value: number) {
  return Math.round(value * 10) / 10;
}

function normalizeUci(uci: string): string {
  return uci.trim().toLowerCase();
}

function average(values: number[]): number {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function linearRegressionSlope(values: number[]): number {
  const n = values.length;
  if (n <= 1) return 0;
  if (n === 2) return values[1] - values[0];

  const xMean = (n - 1) / 2;
  const yMean = average(values);
  let numerator = 0;
  let denominator = 0;

  for (let i = 0; i < n; i += 1) {
    const xDiff = i - xMean;
    numerator += xDiff * (values[i] - yMean);
    denominator += xDiff * xDiff;
  }
  if (denominator === 0) return 0;
  return numerator / denominator;
}

export function calculateSessionTrend(
  records: Array<{ puzzleAccuracy: number }>,
): SessionTrend {
  if (!records.length) {
    return {
      direction: "stable",
      slope: 0,
      magnitude: 0,
    };
  }

  const accuracies = records.map((record) => record.puzzleAccuracy);
  const slope = linearRegressionSlope(accuracies);
  const rawMagnitude = round1(slope * Math.max(1, accuracies.length - 1));
  const netDelta = round1((accuracies[accuracies.length - 1] ?? 0) - (accuracies[0] ?? 0));
  const minReliableSample = 4;
  const directionThreshold = 2.5;
  
  // Use slope-based trend strength instead of netDelta for more accurate stability detection
  const trendStrength = Math.abs(slope) * accuracies.length;

  if (accuracies.length < minReliableSample) {
    return {
      direction: "stable",
      slope: round1(slope),
      magnitude: round1(trendStrength),
    };
  }
  // Rebound sessions that end near their start point should read as stable, not directional.
  if (Math.abs(netDelta) <= directionThreshold) {
    return {
      direction: "stable",
      slope: round1(slope),
      magnitude: round1(Math.abs(netDelta)),
    };
  }
  
  if (trendStrength <= directionThreshold) {
    return {
      direction: "stable",
      slope: round1(slope),
      magnitude: round1(trendStrength),
    };
  }

  if (rawMagnitude > directionThreshold) {
    return {
      direction: "improving",
      slope: round1(slope),
      magnitude: rawMagnitude,
    };
  }
  if (rawMagnitude < -directionThreshold) {
    return {
      direction: "declining",
      slope: round1(slope),
      magnitude: rawMagnitude,
    };
  }
  return {
    direction: "stable",
    slope: round1(slope),
    magnitude: rawMagnitude,
  };
}

function weightedAverage(values: Array<{ value: number; weight: number }>): number {
  if (!values.length) return 0;
  const totalWeight = values.reduce((sum, entry) => sum + entry.weight, 0);
  if (totalWeight <= 0) return 0;
  return values.reduce((sum, entry) => sum + entry.value * entry.weight, 0) / totalWeight;
}

function standardDeviation(values: number[]): number {
  if (!values.length) return 0;
  const mean = average(values);
  const variance =
    values.reduce((sum, value) => sum + (value - mean) * (value - mean), 0) / values.length;
  return Math.sqrt(Math.max(0, variance));
}

function winPercentToWinningChance(winPercent: number): number {
  return clamp((winPercent - 50) / 50, -1, 1);
}

function harmonicMean(values: number[]): number {
  if (!values.length) return 0;
  const denominator = values.reduce((sum, value) => sum + 1 / Math.max(0.0001, value), 0);
  if (denominator <= 0) return 0;
  return values.length / denominator;
}

function resolveVolatilityWindowSize(moveCount: number): number {
  // Lichess-style window sizing from move count.
  return clamp(Math.floor(moveCount / 10), 2, 8);
}

function createTierCounts(): Record<SummaryTier, number> {
  return {
    exact_match: 0,
    better_than_game: 0,
    acceptable: 0,
    slightly_worse: 0,
    significantly_worse: 0,
  };
}

function moveTierUp(tier: SummaryTier): SummaryTier {
  if (tier === "significantly_worse") return "slightly_worse";
  if (tier === "slightly_worse") return "acceptable";
  if (tier === "acceptable") return "better_than_game";
  return tier;
}

function moveTierDown(tier: SummaryTier): SummaryTier {
  if (tier === "better_than_game") return "acceptable";
  if (tier === "acceptable") return "slightly_worse";
  if (tier === "slightly_worse") return "significantly_worse";
  return tier;
}

const SUMMARY_TIER_RANK: Record<SummaryTier, number> = {
  significantly_worse: 0,
  slightly_worse: 1,
  acceptable: 2,
  better_than_game: 3,
  exact_match: 4,
};

function clampTierToAtMost(baseTier: SummaryTier, maxTier: SummaryTier): SummaryTier {
  if (SUMMARY_TIER_RANK[baseTier] <= SUMMARY_TIER_RANK[maxTier]) return baseTier;
  return maxTier;
}

function clampTierToAtLeast(baseTier: SummaryTier, minTier: SummaryTier): SummaryTier {
  if (SUMMARY_TIER_RANK[baseTier] >= SUMMARY_TIER_RANK[minTier]) return baseTier;
  return minTier;
}

function isNearAdjustmentBoundary(gapVsMasterCp: number): boolean {
  if (gapVsMasterCp >= 35 && gapVsMasterCp <= 85) return true;
  if (gapVsMasterCp >= -65 && gapVsMasterCp <= -15) return true;
  if (gapVsMasterCp >= -165 && gapVsMasterCp <= -115) return true;
  return false;
}

function stableHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash +=
      (hash << 1) +
      (hash << 4) +
      (hash << 7) +
      (hash << 8) +
      (hash << 24);
  }
  return Math.abs(hash >>> 0);
}

function pickTemplate(templates: string[], key: string, rotationOffset = 0): string {
  if (!templates.length) return "";
  const base = stableHash(key) % templates.length;
  const idx = (base + rotationOffset) % templates.length;
  return templates[idx] ?? templates[0] ?? "";
}

function fillTemplate(template: string, vars: Record<string, string>): string {
  return Object.entries(vars).reduce((text, [key, value]) => {
    return text.replace(new RegExp(`\\{${key}\\}`, "g"), value);
  }, template);
}

function describeDropBand(value: number, locale: FeedbackLocale = "en"): string {
  const resolvedLocale = normalizeFeedbackLocale(locale);
  if (resolvedLocale === "tr") {
    if (value >= 8) return "büyük bir düşüş";
    if (value >= 4) return "belirgin bir düşüş";
    if (value >= 1.5) return "küçük bir düşüş";
    return "neredeyse hiç düşüş";
  }
  if (resolvedLocale === "fr") {
    if (value >= 8) return "une grosse baisse";
    if (value >= 4) return "une baisse nette";
    if (value >= 1.5) return "une petite baisse";
    return "presque aucune baisse";
  }
  if (resolvedLocale === "hi") {
    if (value >= 8) return "बड़ी गिरावट";
    if (value >= 4) return "स्पष्ट गिरावट";
    if (value >= 1.5) return "हल्की गिरावट";
    return "लगभग कोई गिरावट नहीं";
  }
  if (value >= 8) return "a major drop";
  if (value >= 4) return "a clear drop";
  if (value >= 1.5) return "a small drop";
  return "almost no drop";
}

function classifyMoveJudgementTag(
  detail: MoveAccuracyDetail,
  previous: MoveAccuracyDetail | null,
): MoveJudgementTag {
  const drop = detail.winPercentLoss;
  if (detail.isExactGameMove) return "exact_game_move";
  const vsMaster = detail.vsMasterWinDelta;
  const isBetterThanMaster = vsMaster !== null && vsMaster >= 3;
  const isCloseToMaster = vsMaster !== null && vsMaster >= -2 && vsMaster <= 2.9;
  const isClearlyWeakerThanMaster = vsMaster !== null && vsMaster <= -2.1;
  const improved = detail.winPercentAfter + 0.2 >= detail.winPercentBefore;

  if (drop >= BLUNDER_WIN_DROP) return "blunder";
  if (drop >= MISTAKE_WIN_DROP) return "clear_mistake";
  if (previous && previous.winPercentLoss >= MISTAKE_WIN_DROP && isBetterThanMaster) {
    return "recovery_move";
  }
  if (isBetterThanMaster) return "better_than_game_move";
  if (detail.winPercentBefore < 35 && drop <= INACCURACY_WIN_DROP && improved) {
    return "resourceful_defense";
  }
  if (isClearlyWeakerThanMaster && drop <= INACCURACY_WIN_DROP) return "drift_move";
  if (isCloseToMaster && drop <= INACCURACY_WIN_DROP) return "close_to_game_move";
  if (drop <= INACCURACY_WIN_DROP && improved) return "practical_hold";
  if (drop <= INACCURACY_WIN_DROP) return "best_or_equal";
  return "small_drop";
}

function detectLinePattern(
  moveComments: MoveJudgement[],
  exactMatch: boolean,
): LinePatternTag {
  if (exactMatch) return "exact_match";
  if (!moveComments.length) return "stable_line";

  const drops = moveComments.map((move) => move.winDrop);
  const cumulativeDrop = drops.reduce((sum, value) => sum + value, 0);
  const first = drops[0] ?? 0;
  const second = drops[1] ?? 0;
  const hasBigDrop = drops.some((drop) => drop >= 8);
  const bigDropIndices = drops
    .map((drop, idx) => ({ drop, idx }))
    .filter((entry) => entry.drop >= 8)
    .map((entry) => entry.idx);
  const gradualCount = drops.filter((drop) => drop >= 2).length;
  const betterMoves = moveComments.filter((move) => move.tag === "better_than_game_move").length;
  const hasEarlyDrop = (drops[0] ?? 0) >= 6 || (drops[1] ?? 0) >= 6;
  const hasRecovery =
    moveComments.slice(2).some((move) => (move.vsMasterWinDelta ?? -999) >= 3) ||
    moveComments.some((move) => move.tag === "recovery_move");

  if (first >= 8 || first + second >= 12) return "immediate_collapse";
  if (
    bigDropIndices.length === 1 &&
    drops.every((drop, idx) => (idx === bigDropIndices[0] ? true : drop < 4))
  ) {
    return "single_blunder";
  }
  if (!hasBigDrop && gradualCount >= 3 && cumulativeDrop >= 8) return "gradual_drift";
  if (hasEarlyDrop && hasRecovery) return "mixed_with_recovery";
  if (cumulativeDrop < 4 && betterMoves >= 2) return "strong_line";
  return "stable_line";
}

function buildPatternHeadline(
  pattern: LinePatternTag,
  masterName: string,
  locale: FeedbackLocale = "en",
): string {
  const resolvedLocale = normalizeFeedbackLocale(locale);
  if (pattern === "exact_match") {
    if (resolvedLocale === "tr") return `${masterName} ile kusursuz eşleşme`;
    if (resolvedLocale === "fr") return `Correspondance parfaite avec ${masterName}`;
    if (resolvedLocale === "hi") return `${masterName} के साथ परफेक्ट मैच`;
    return `Perfect match with ${masterName}`;
  }
  if (pattern === "immediate_collapse") {
    if (resolvedLocale === "tr") return "Erken dönüm noktası tespit edildi";
    if (resolvedLocale === "fr") return "Tournant précoce détecté";
    if (resolvedLocale === "hi") return "शुरुआती टर्निंग पॉइंट मिला";
    return "Early turning point detected";
  }
  if (pattern === "single_blunder") {
    if (resolvedLocale === "tr") return "Çizgiyi tek kritik hata belirledi";
    if (resolvedLocale === "fr") return "Un seul coup critique a décidé la ligne";
    if (resolvedLocale === "hi") return "एक क्रिटिकल गलती ने लाइन तय कर दी";
    return "One critical move decided the line";
  }
  if (pattern === "gradual_drift") {
    if (resolvedLocale === "tr") return "Dizide kademeli sürüklenme";
    if (resolvedLocale === "fr") return "Dérive progressive sur la séquence";
    if (resolvedLocale === "hi") return "सीक्वेंस में धीरे-धीरे गिरावट";
    return "Gradual drift across the sequence";
  }
  if (pattern === "mixed_with_recovery") {
    if (resolvedLocale === "tr") return "Erken hasardan sonra toparlandın";
    if (resolvedLocale === "fr") return "Vous avez récupéré après la baisse initiale";
    if (resolvedLocale === "hi") return "शुरुआती नुकसान के बाद आपने रिकवरी की";
    return "You recovered after early damage";
  }
  if (pattern === "strong_line") {
    if (resolvedLocale === "tr") return `${masterName} devam yoluna güçlü şekilde karşılık verdin`;
    if (resolvedLocale === "fr") return `Vous avez fortement contesté la continuation de ${masterName}`;
    if (resolvedLocale === "hi") return `आपने ${masterName} की continuation को मजबूती से चुनौती दी`;
    return `You challenged ${masterName}'s continuation strongly`;
  }
  if (resolvedLocale === "tr") return "Dengeli pratik dizi";
  if (resolvedLocale === "fr") return "Séquence pratique stable";
  if (resolvedLocale === "hi") return "स्थिर practical sequence";
  return "Stable practical sequence";
}

function buildPatternSubtitle(pattern: LinePatternTag, locale: FeedbackLocale = "en"): string {
  const resolvedLocale = normalizeFeedbackLocale(locale);
  if (pattern === "exact_match") {
    if (resolvedLocale === "tr") return "Gerçek oyunun devam yolunu hamle hamle takip ettin.";
    if (resolvedLocale === "fr") return "Vous avez suivi la vraie continuation coup par coup.";
    if (resolvedLocale === "hi") return "आपने वास्तविक गेम continuation को चाल-दर-चाल फॉलो किया।";
    return "You followed the real game continuation move-for-move.";
  }
  if (pattern === "immediate_collapse") {
    if (resolvedLocale === "tr") return "Temel sorun ilk kararlarda ortaya çıktı.";
    if (resolvedLocale === "fr") return "Le problème clé est apparu dans les premières décisions.";
    if (resolvedLocale === "hi") return "मुख्य समस्या शुरुआती फैसलों में आई।";
    return "The key issue appeared in the first decisions.";
  }
  if (pattern === "single_blunder") {
    if (resolvedLocale === "tr") return "Çoğu hamle iyiydi, ama tek taktik kaçırma çizgiyi çevirdi.";
    if (resolvedLocale === "fr") return "La plupart des coups tenaient, mais une erreur tactique a tout fait basculer.";
    if (resolvedLocale === "hi") return "ज़्यादातर चालें ठीक थीं, लेकिन एक tactical miss ने लाइन घुमा दी।";
    return "Most moves held up, but one tactical miss swung the line.";
  }
  if (pattern === "gradual_drift") {
    if (resolvedLocale === "tr") return "Küçük hatalar birikerek anlamlı bir düşüşe dönüştü.";
    if (resolvedLocale === "fr") return "De petites imprécisions se sont accumulées en baisse significative.";
    if (resolvedLocale === "hi") return "छोटी inaccuracies जुड़कर meaningful drop बनीं।";
    return "Small inaccuracies accumulated into a meaningful drop.";
  }
  if (pattern === "mixed_with_recovery") {
    if (resolvedLocale === "tr") return "Çizgi erken düştü, sonra daha iyi kararlarla toparlandı.";
    if (resolvedLocale === "fr") return "La ligne a chuté tôt, puis s'est améliorée avec de meilleures décisions.";
    if (resolvedLocale === "hi") return "लाइन पहले गिरी, फिर बेहतर फैसलों से सुधरी।";
    return "The line dipped early, then improved with better decisions.";
  }
  if (pattern === "strong_line") {
    if (resolvedLocale === "tr") return "Birden fazla hamle oyun yoluna göre güçlü kaldı.";
    if (resolvedLocale === "fr") return "Plusieurs coups se comparent bien à la ligne de la partie.";
    if (resolvedLocale === "hi") return "कई चालें गेम पाथ के मुकाबले मजबूत रहीं।";
    return "Multiple moves compared well against the game path.";
  }
  if (resolvedLocale === "tr") return "Büyük bir taktik çöküş yok, ama detaylar hâlâ önemli.";
  if (resolvedLocale === "fr") return "Pas d'effondrement tactique majeur, mais les détails comptent encore.";
  if (resolvedLocale === "hi") return "कोई बड़ा tactical collapse नहीं, लेकिन details अभी भी महत्वपूर्ण हैं।";
  return "No major tactical collapse, but details still matter.";
}

function buildPatternCoachLine(pattern: LinePatternTag, locale: FeedbackLocale = "en"): string {
  const resolvedLocale = normalizeFeedbackLocale(locale);
  if (pattern === "exact_match") {
    if (resolvedLocale === "tr") return "Hatırlama ve uygulama çok iyiydi.";
    if (resolvedLocale === "fr") return "Excellent rappel et excellente exécution.";
    if (resolvedLocale === "hi") return "रिकॉल और execution शानदार रहा।";
    return "Excellent recall and execution.";
  }
  if (pattern === "immediate_collapse") {
    if (resolvedLocale === "tr") return "Sonraki hamlelere geçmeden önce incelemeye ilk hamleden başla.";
    if (resolvedLocale === "fr") return "Commencez la revue dès le premier coup avant les plies suivantes.";
    if (resolvedLocale === "hi") return "बाद की चालों से पहले समीक्षा पहली चाल से शुरू करें।";
    return "Start review from move one before checking later plies.";
  }
  if (pattern === "single_blunder") {
    if (resolvedLocale === "tr") return "Tek taktik hatayı izole et ve aday kontrollerini yeniden kur.";
    if (resolvedLocale === "fr") return "Isolez l'erreur tactique unique et reconstruisez les vérifications candidates.";
    if (resolvedLocale === "hi") return "एक tactical miss अलग करें और candidate checks फिर से बनाएं।";
    return "Isolate the one tactical miss and rebuild candidate checks.";
  }
  if (pattern === "gradual_drift") {
    if (resolvedLocale === "tr") return "Tutarlılığa odaklan: tekrar eden küçük tavizlerden kaçın.";
    if (resolvedLocale === "fr") return "Travaillez la régularité : évitez les petites concessions répétées.";
    if (resolvedLocale === "hi") return "कंसिस्टेंसी पर फोकस रखें: बार-बार छोटी concessions न दें।";
    return "Focus on consistency: avoid repeated small concessions.";
  }
  if (pattern === "mixed_with_recovery") {
    if (resolvedLocale === "tr") return "Toparlanma sürecini koru, erken riski azalt.";
    if (resolvedLocale === "fr") return "Conservez la récupération, réduisez les risques précoces.";
    if (resolvedLocale === "hi") return "रिकवरी प्रक्रिया बनाए रखें, शुरुआती जोखिम कम करें।";
    return "Keep the recovery process, reduce early risk.";
  }
  if (pattern === "strong_line") {
    if (resolvedLocale === "tr") return "Pratik kararlar güçlüydü. Reveal'de nüansları karşılaştır.";
    if (resolvedLocale === "fr") return "Décisions pratiques solides. Comparez les nuances au reveal.";
    if (resolvedLocale === "hi") return "प्रैक्टिकल फैसले मजबूत थे। Reveal में nuances तुलना करें।";
    return "Strong practical decisions. Compare nuances in reveal.";
  }
  if (resolvedLocale === "tr") return "Temel sağlam. Hamle sırası hassasiyetini keskinleştir.";
  if (resolvedLocale === "fr") return "Base solide. Affinez la précision de l'ordre des coups.";
  if (resolvedLocale === "hi") return "बेस मजबूत है। move-order precision और बेहतर करें।";
  return "Solid base. Sharpen move-order precision.";
}

function buildFactualKeyInsight({
  pattern,
  moveComments,
  locale = "en",
}: {
  pattern: LinePatternTag;
  moveComments: MoveJudgement[];
  locale?: FeedbackLocale;
}): string {
  const resolvedLocale = normalizeFeedbackLocale(locale);
  const worstMove = moveComments.reduce<MoveJudgement | null>((worst, current) => {
    if (!worst) return current;
    return current.winDrop > worst.winDrop ? current : worst;
  }, null);
  if (!worstMove) {
    if (resolvedLocale === "tr") return "Değerlendirilecek kullanıcı hamlesi yok.";
    if (resolvedLocale === "fr") return "Aucun coup utilisateur à évaluer.";
    if (resolvedLocale === "hi") return "मूल्यांकन के लिए कोई यूज़र चाल नहीं है।";
    return "No user move to evaluate.";
  }

  if (pattern === "exact_match") {
    if (resolvedLocale === "tr") return "Oyun devam yoluyla birebir eşleştin.";
    if (resolvedLocale === "fr") return "Vous avez exactement reproduit la continuation de la partie.";
    if (resolvedLocale === "hi") return "आपने गेम continuation को ठीक-ठीक मैच किया।";
    return "You matched the game continuation exactly.";
  }
  if (pattern === "immediate_collapse") {
    if (resolvedLocale === "tr") {
      return `Başlangıç zayıftı. En büyük düşüş ${worstMove.ply}. hamlede (${worstMove.san}) geldi.`;
    }
    if (resolvedLocale === "fr") {
      return `Le départ était faible. La plus forte chute est venue au coup ${worstMove.ply} (${worstMove.san}).`;
    }
    if (resolvedLocale === "hi") {
      return `शुरुआत कमजोर रही। सबसे बड़ा drop चाल ${worstMove.ply} (${worstMove.san}) पर आया।`;
    }
    return `You started poorly. The biggest drop came on move ${worstMove.ply} (${worstMove.san}).`;
  }
  if (pattern === "single_blunder") {
    if (resolvedLocale === "tr") {
      return `${worstMove.ply}. hamleye (${worstMove.san}) kadar dengeliydin; kilit hata orada geldi.`;
    }
    if (resolvedLocale === "fr") {
      return `Vous étiez globalement stable jusqu'au coup ${worstMove.ply} (${worstMove.san}), puis l'erreur clé est arrivée.`;
    }
    if (resolvedLocale === "hi") {
      return `आप चाल ${worstMove.ply} (${worstMove.san}) तक स्थिर थे, वही key error रही।`;
    }
    return `You were mostly stable until move ${worstMove.ply} (${worstMove.san}), which was the key error.`;
  }
  if (pattern === "gradual_drift") {
    if (resolvedLocale === "tr") return "Tek bir çöküş yoktu, ama küçük tavizler birikerek çizgiyi düşürdü.";
    if (resolvedLocale === "fr") return "Pas d'effondrement unique, mais des petites concessions répétées se sont accumulées.";
    if (resolvedLocale === "hi") return "एकल collapse नहीं था, लेकिन छोटी concessions जुड़ती गईं।";
    return "No single collapse, but repeated small concessions accumulated across the line.";
  }
  if (pattern === "mixed_with_recovery") {
    if (resolvedLocale === "tr") return "Erken düştün, sonra daha iyi hamlelerle toparladın.";
    if (resolvedLocale === "fr") return "Vous avez chuté tôt puis récupéré avec de meilleurs coups.";
    if (resolvedLocale === "hi") return "आप पहले गिरे, फिर बाद में बेहतर चालों से रिकवरी की।";
    return "You dropped early, then recovered with better moves later.";
  }
  if (pattern === "strong_line") {
    if (resolvedLocale === "tr") return "Çizgin genel olarak güçlü kaldı ve tavizler sınırlıydı.";
    if (resolvedLocale === "fr") return "Votre ligne est restée globalement solide avec peu de concessions.";
    if (resolvedLocale === "hi") return "आपकी लाइन कुल मिलाकर मजबूत रही और concessions सीमित रहीं।";
    return "Your line stayed strong overall with only limited concessions.";
  }
  if (resolvedLocale === "tr") {
    return `Çizgi kalitesi çoğunlukla dengeliydi. En büyük an ${worstMove.ply}. hamlede (${worstMove.san}) ${describeDropBand(worstMove.winDrop, resolvedLocale)} oldu.`;
  }
  if (resolvedLocale === "fr") {
    return `La qualité de ligne est restée globalement stable. Le plus grand moment fut ${describeDropBand(worstMove.winDrop, resolvedLocale)} au coup ${worstMove.ply} (${worstMove.san}).`;
  }
  if (resolvedLocale === "hi") {
    return `लाइन क्वालिटी अधिकतर स्थिर रही। सबसे बड़ा पल चाल ${worstMove.ply} (${worstMove.san}) पर ${describeDropBand(worstMove.winDrop, resolvedLocale)} था।`;
  }
  return `Line quality stayed mostly stable. The largest moment was ${describeDropBand(worstMove.winDrop, resolvedLocale)} on move ${worstMove.ply} (${worstMove.san}).`;
}

function recommendSetFocus({
  setAccuracy,
  trend,
  averageCriticalDrop,
}: {
  setAccuracy: number;
  trend: SessionTrend;
  averageCriticalDrop: number;
}): string {
  if (averageCriticalDrop >= 8) {
    return "Your largest accuracy drops came from individual moves. Use the reveal to compare those moments with the game continuation.";
  }
  if (setAccuracy < 70 && trend.direction === "stable") {
    return "Your set accuracy finished below 70%. Compare your line with the original game continuation in the reveal.";
  }
  if (trend.direction === "declining" && trend.magnitude <= -4) {
    return "Your later puzzles scored lower than your earlier puzzles. Review where the accuracy gap changed.";
  }
  if (setAccuracy >= 80 && trend.direction !== "declining") {
    return "Your set accuracy was strong. Compare the reveal with the game line for move-order details.";
  }
  return "Keep refining practical choices by comparing your line with the game continuation.";
}

export function toShortDisplayName(raw: string | null | undefined): string {
  const source = (raw ?? "").trim();
  if (!source) return "Master";
  if (source.includes(",")) {
    const left = source.split(",")[0]?.trim() ?? "";
    const cleaned = left.replace(/[.,\s]+$/g, "");
    return cleaned || "Master";
  }
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length > 1) {
    const last = parts[parts.length - 1]?.replace(/[.,\s]+$/g, "") ?? "";
    return last || "Master";
  }
  const single = source.replace(/[.,\s]+$/g, "");
  return single || "Master";
}

export function toNaturalDisplayName(raw: string | null | undefined): string {
  const source = (raw ?? "").trim();
  if (!source) return "Master";

  if (!source.includes(",")) {
    return source.replace(/\s+/g, " ").trim();
  }

  const parts = source
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length < 2) {
    return source.replace(/\s+/g, " ").trim();
  }

  const family = (parts[0] ?? "").replace(/[.,\s]+$/g, "");
  const given = parts
    .slice(1)
    .join(" ")
    .replace(/[.,\s]+$/g, "");

  const combined = `${given} ${family}`.replace(/\s+/g, " ").trim();
  return combined || "Master";
}

export function toUci(move: { from: string; to: string; promotion?: string | null }): string {
  return `${move.from}${move.to}${move.promotion ?? ""}`.toLowerCase();
}

export function isExactMasterMatch(
  userMovesUci: string[],
  masterMovesUci: string[],
  requiredPlies: number,
): boolean {
  if (requiredPlies <= 0) return false;
  if (userMovesUci.length < requiredPlies) return false;
  if (masterMovesUci.length < requiredPlies) return false;
  for (let i = 0; i < requiredPlies; i += 1) {
    if (normalizeUci(userMovesUci[i] ?? "") !== normalizeUci(masterMovesUci[i] ?? "")) {
      return false;
    }
  }
  return true;
}

export function computeGapVsMaster(
  userDeltaCp: number,
  masterDeltaCp: number | null,
): number | null {
  if (masterDeltaCp === null) return null;
  return userDeltaCp - masterDeltaCp;
}

export function buildSummaryFeedbackFromTier(
  tier: SummaryTier,
  masterName: string,
  locale?: FeedbackLocale,
): SummaryFeedback {
  const resolvedLocale = normalizeFeedbackLocale(locale);
  const safeMasterName = masterName.trim() || "the master";
  if (tier === "exact_match") {
    return {
      tier,
      title:
        resolvedLocale === "tr"
          ? `${safeMasterName} ile aynı çizgi`
          : resolvedLocale === "fr"
            ? `Même ligne que ${safeMasterName}`
            : resolvedLocale === "hi"
              ? `${safeMasterName} के साथ वही लाइन`
              : `Same line as ${safeMasterName}`,
      subtitle:
        resolvedLocale === "tr"
          ? "Tarihi devam yolunu hamle hamle takip ettin."
          : resolvedLocale === "fr"
            ? "Vous avez suivi la continuation historique coup par coup."
            : resolvedLocale === "hi"
              ? "आपने ऐतिहासिक continuation को चाल-दर-चाल फॉलो किया।"
              : "You followed the historical continuation move for move.",
      coachLine:
        resolvedLocale === "tr"
          ? "Baştan sona temiz uygulama."
          : resolvedLocale === "fr"
            ? "Exécution propre du début à la fin."
            : resolvedLocale === "hi"
              ? "शुरू से अंत तक साफ execution।"
              : "Clean execution from start to finish.",
    };
  }
  if (tier === "better_than_game") {
    return {
      tier,
      title:
        resolvedLocale === "tr"
          ? "Oyun çizgisini geliştirdin"
          : resolvedLocale === "fr"
            ? "Vous avez amélioré la ligne de la partie"
            : resolvedLocale === "hi"
              ? "आपने गेम लाइन से बेहतर खेला"
              : "You improved on the game line",
      subtitle:
        resolvedLocale === "tr"
          ? `Devam yolun pozisyonu ${safeMasterName} çizgisine göre daha etkili tuttu.`
          : resolvedLocale === "fr"
            ? `Votre continuation a mieux tenu la position que celle de ${safeMasterName}.`
            : resolvedLocale === "hi"
              ? `आपकी continuation ने पोजीशन को ${safeMasterName} की लाइन से बेहतर संभाला।`
              : `Your continuation held the position more effectively than ${safeMasterName}'s game continuation.`,
      coachLine:
        resolvedLocale === "tr"
          ? "Bu pozisyonda çok iyi bir pratik tercihti."
          : resolvedLocale === "fr"
            ? "Excellent choix pratique dans cette position."
            : resolvedLocale === "hi"
              ? "इस पोजीशन में यह शानदार practical choice था।"
              : "Excellent practical choice in this position.",
    };
  }
  if (tier === "acceptable") {
    return {
      tier,
      title:
        resolvedLocale === "tr"
          ? "Oynanabilir devam"
          : resolvedLocale === "fr"
            ? "Continuation jouable"
            : resolvedLocale === "hi"
              ? "खेलने योग्य continuation"
              : "Playable continuation",
      subtitle:
        resolvedLocale === "tr"
          ? "Çizgin iş gördü, ama daha keskin kararlar mümkündü."
          : resolvedLocale === "fr"
            ? "Votre ligne reste correcte, mais des décisions plus précises étaient possibles."
            : resolvedLocale === "hi"
              ? "आपकी लाइन चलने लायक थी, लेकिन और तेज़ फैसले उपलब्ध थे।"
              : "Your line was serviceable, but sharper decisions were available.",
      coachLine:
        resolvedLocale === "tr"
          ? "Pozisyonu nerede iyileştirebileceğini görmek için reveal'i incele."
          : resolvedLocale === "fr"
            ? "Revoir le reveal pour voir où la position pouvait être améliorée."
            : resolvedLocale === "hi"
              ? "Reveal देखकर पता करें कि पोजीशन कहाँ बेहतर हो सकती थी।"
              : "Review the reveal to see where the position could be improved.",
    };
  }
  if (tier === "slightly_worse") {
    return {
      tier,
      title:
        resolvedLocale === "tr"
          ? "Çizgin momentumu kaybetti"
          : resolvedLocale === "fr"
            ? "Votre ligne a perdu l'initiative"
            : resolvedLocale === "hi"
              ? "आपकी लाइन ने momentum खो दिया"
              : "Your line gave up momentum",
      subtitle:
        resolvedLocale === "tr"
          ? `${safeMasterName} çizgisine göre planın bir miktar pratik değer kaybetti.`
          : resolvedLocale === "fr"
            ? `Par rapport à ${safeMasterName}, votre plan a perdu un peu de valeur pratique.`
            : resolvedLocale === "hi"
              ? `${safeMasterName} की लाइन की तुलना में आपके प्लान ने कुछ practical value खो दी।`
              : `Compared with ${safeMasterName}'s continuation, your plan lost some practical value.`,
      coachLine:
        resolvedLocale === "tr"
          ? "Pozisyonun sürüklenmeye başladığı ilk hamleyi bul."
          : resolvedLocale === "fr"
            ? "Repérez le premier coup où la position a commencé à dériver."
            : resolvedLocale === "hi"
              ? "वह पहली चाल पहचानें जहाँ से पोजीशन फिसलनी शुरू हुई।"
              : "Track the first move where the position started drifting.",
    };
  }
  return {
    tier,
    title:
      resolvedLocale === "tr"
        ? "Bu çizgi çöktü"
        : resolvedLocale === "fr"
          ? "Cette ligne s'est effondrée"
          : resolvedLocale === "hi"
            ? "यह लाइन ढह गई"
            : "This line collapsed",
    subtitle:
      resolvedLocale === "tr"
        ? `${safeMasterName} çizgisine göre çok fazla değer kaybedildi.`
        : resolvedLocale === "fr"
          ? `Comparée à la ligne de ${safeMasterName}, la perte de valeur est trop importante.`
          : resolvedLocale === "hi"
            ? `${safeMasterName} की लाइन की तुलना में बहुत ज़्यादा value खो गई।`
            : `Compared with ${safeMasterName}'s continuation, too much value was lost.`,
    coachLine:
      resolvedLocale === "tr"
        ? "Dönüm noktasını bulmak ve planı yeniden kurmak için reveal'i kullan."
        : resolvedLocale === "fr"
          ? "Utilisez le reveal pour trouver le tournant et reconstruire le plan."
          : resolvedLocale === "hi"
            ? "टर्निंग पॉइंट ढूँढने और प्लान फिर से बनाने के लिए reveal का उपयोग करें।"
            : "Use the reveal to locate the turning point and rebuild the plan.",
  };
}

export function buildSummaryFeedback({
  masterName,
  userDeltaCp,
  masterDeltaCp,
  userMovesUci,
  masterMovesUci,
  requiredPlies,
  locale,
}: BuildSummaryFeedbackParams): SummaryFeedback {
  const resolvedLocale = normalizeFeedbackLocale(locale);
  const safeMasterName = masterName.trim() || "the master";
  const isExact = isExactMasterMatch(userMovesUci, masterMovesUci, requiredPlies);
  if (isExact) {
    return buildSummaryFeedbackFromTier("exact_match", safeMasterName, resolvedLocale);
  }

  const gapVsMaster = computeGapVsMaster(userDeltaCp, masterDeltaCp);
  if (gapVsMaster !== null && gapVsMaster >= 60) {
    return buildSummaryFeedbackFromTier("better_than_game", safeMasterName, resolvedLocale);
  }
  if (gapVsMaster !== null) {
    if (gapVsMaster >= -40) {
      return buildSummaryFeedbackFromTier("acceptable", safeMasterName, resolvedLocale);
    }
    if (gapVsMaster >= -140) {
      return buildSummaryFeedbackFromTier("slightly_worse", safeMasterName, resolvedLocale);
    }
    return buildSummaryFeedbackFromTier("significantly_worse", safeMasterName, resolvedLocale);
  }

  if (userDeltaCp >= 80) {
    return {
      tier: "better_than_game",
      title:
        resolvedLocale === "tr"
          ? "Daha güçlü bir devam yolu buldun"
          : resolvedLocale === "fr"
            ? "Vous avez trouvé une continuation plus forte"
            : resolvedLocale === "hi"
              ? "आपने एक और मजबूत continuation पाया"
              : "You found a stronger continuation",
      subtitle:
        resolvedLocale === "tr"
          ? "Çizgin başlangıç pozisyonundan gelen pratik sonucu iyileştirdi."
          : resolvedLocale === "fr"
            ? "Votre ligne a amélioré le résultat pratique depuis la position de départ."
            : resolvedLocale === "hi"
              ? "आपकी लाइन ने शुरुआती पोजीशन से practical outcome बेहतर किया।"
              : "Your line improved the practical outcome from the starting position.",
      coachLine:
        resolvedLocale === "tr"
          ? "Bu dizide güçlü pratik kararlar verdin."
          : resolvedLocale === "fr"
            ? "Décisions pratiques solides dans cette séquence."
            : resolvedLocale === "hi"
              ? "इस सीक्वेंस में practical decision-making मजबूत रही।"
              : "Strong practical decision-making in this sequence.",
    };
  }
  if (userDeltaCp >= -40) {
    return {
      tier: "acceptable",
      title:
        resolvedLocale === "tr"
          ? "Oynanabilir devam"
          : resolvedLocale === "fr"
            ? "Continuation jouable"
            : resolvedLocale === "hi"
              ? "खेलने योग्य continuation"
              : "Playable continuation",
      subtitle:
        resolvedLocale === "tr"
          ? "Çizgin başlangıç pozisyonundan itibaren çoğunlukla dengede kaldı."
          : resolvedLocale === "fr"
            ? "Votre ligne est restée globalement stable depuis la position de départ."
            : resolvedLocale === "hi"
              ? "आपकी लाइन शुरुआती पोजीशन से अधिकतर स्थिर रही।"
              : "Your line stayed mostly stable from the starting position.",
      coachLine:
        resolvedLocale === "tr"
          ? "Hamle sırası ve zamanlamayı keskinleştirmek için oyun çizgisiyle karşılaştır."
          : resolvedLocale === "fr"
            ? "Comparez à la ligne de la partie pour affiner l'ordre des coups et le timing."
            : resolvedLocale === "hi"
              ? "मूव-ऑर्डर और टाइमिंग सुधारने के लिए गेम लाइन से तुलना करें।"
              : "Compare with the game line to refine move order and timing.",
    };
  }
  if (userDeltaCp >= -140) {
    return {
      tier: "slightly_worse",
      title:
        resolvedLocale === "tr"
          ? "Çizgi kaydı"
          : resolvedLocale === "fr"
            ? "La ligne a glissé"
            : resolvedLocale === "hi"
              ? "लाइन फिसल गई"
              : "The line slipped",
      subtitle:
        resolvedLocale === "tr"
          ? "Bu devam yolu başlangıçtaki üstünlüğün bir kısmını geri verdi."
          : resolvedLocale === "fr"
            ? "Cette continuation a rendu une partie de l'avantage initial."
            : resolvedLocale === "hi"
              ? "इस continuation ने शुरुआती बढ़त का एक हिस्सा वापस दे दिया।"
              : "This continuation gave back part of the edge from the start position.",
      coachLine:
        resolvedLocale === "tr"
          ? "Kontrolün azalmaya başladığı hamleyi incele."
          : resolvedLocale === "fr"
            ? "Revoir le coup où le contrôle a commencé à baisser."
            : resolvedLocale === "hi"
              ? "वह चाल देखें जहाँ से नियंत्रण कम होना शुरू हुआ।"
              : "Review the move where control started to fade.",
    };
  }
  return {
    tier: "significantly_worse",
    title:
      resolvedLocale === "tr"
        ? "Plan dağıldı"
        : resolvedLocale === "fr"
          ? "Le plan s'est effondré"
          : resolvedLocale === "hi"
            ? "प्लान टूट गया"
            : "The plan broke down",
    subtitle:
      resolvedLocale === "tr"
        ? "Ortaya çıkan pozisyon açık şekilde daha kötü hale geldi."
        : resolvedLocale === "fr"
          ? "La position obtenue est devenue clairement moins favorable."
          : resolvedLocale === "hi"
            ? "नतीजे की पोजीशन स्पष्ट रूप से कम अनुकूल हो गई।"
            : "The resulting position became clearly less favorable.",
    coachLine:
      resolvedLocale === "tr"
        ? "Kritik dönüm noktasını belirlemek için reveal'i kullan."
        : resolvedLocale === "fr"
          ? "Utilisez le reveal pour identifier le tournant critique."
          : resolvedLocale === "hi"
            ? "क्रिटिकल टर्निंग पॉइंट पहचानने के लिए reveal का उपयोग करें।"
            : "Use the reveal to identify the critical turning point.",
  };
}

export function enforceMasterComparableTier(
  tier: SummaryTier,
  comparisonMode: "master_relative" | "engine_only",
): SummaryTier {
  if (comparisonMode === "master_relative") return tier;
  if (tier === "exact_match" || tier === "better_than_game") {
    return "acceptable";
  }
  return tier;
}

export function formatEngineContext({
  gapVsMasterCp,
  masterName,
  locale,
}: {
  gapVsMasterCp: number | null;
  masterName: string;
  locale?: FeedbackLocale;
}): EngineContextText {
  const resolvedLocale = normalizeFeedbackLocale(locale);
  const safeMasterName = masterName.trim() || "the game line";
  const comparisonLine =
    gapVsMasterCp === null && resolvedLocale === "tr"
      ? "Bu pozisyon için usta karşılaştırması yok."
      : gapVsMasterCp === null && resolvedLocale === "fr"
        ? "La comparaison au maître est indisponible pour cette position."
        : gapVsMasterCp === null && resolvedLocale === "hi"
          ? "इस पोजीशन के लिए मास्टर तुलना उपलब्ध नहीं है।"
          : gapVsMasterCp === null
            ? "Master comparison is unavailable for this position."
            : gapVsMasterCp >= 60 && resolvedLocale === "tr"
              ? `${safeMasterName} ile karşılaştırıldığında devam yolun daha iyiydi.`
              : gapVsMasterCp >= 60 && resolvedLocale === "fr"
                ? `Comparée à ${safeMasterName}, votre continuation est meilleure.`
                : gapVsMasterCp >= 60 && resolvedLocale === "hi"
                  ? `${safeMasterName} की तुलना में आपकी continuation बेहतर रही।`
                  : gapVsMasterCp >= 60
                    ? `Compared with ${safeMasterName}, your continuation scored better.`
                    : gapVsMasterCp >= -40 && resolvedLocale === "tr"
                      ? `${safeMasterName} ile karşılaştırıldığında devam yolun kalite olarak yakındı.`
                      : gapVsMasterCp >= -40 && resolvedLocale === "fr"
                        ? `Comparée à ${safeMasterName}, votre continuation est proche en qualité.`
                        : gapVsMasterCp >= -40 && resolvedLocale === "hi"
                          ? `${safeMasterName} की तुलना में आपकी continuation गुणवत्ता में करीब रही।`
                          : gapVsMasterCp >= -40
                            ? `Compared with ${safeMasterName}, your continuation was close in quality.`
                            : gapVsMasterCp >= -140 && resolvedLocale === "tr"
                              ? `${safeMasterName} ile karşılaştırıldığında devam yolun biraz daha zayıftı.`
                              : gapVsMasterCp >= -140 && resolvedLocale === "fr"
                                ? `Comparée à ${safeMasterName}, votre continuation était un peu plus faible.`
                                : gapVsMasterCp >= -140 && resolvedLocale === "hi"
                                  ? `${safeMasterName} की तुलना में आपकी continuation थोड़ा कमजोर रही।`
                                  : gapVsMasterCp >= -140
                                    ? `Compared with ${safeMasterName}, your continuation was a bit weaker.`
                                    : resolvedLocale === "tr"
                                      ? `${safeMasterName} ile karşılaştırıldığında devam yolun çok daha zayıftı.`
                                      : resolvedLocale === "fr"
                                        ? `Comparée à ${safeMasterName}, votre continuation était nettement plus faible.`
                                        : resolvedLocale === "hi"
                                          ? `${safeMasterName} की तुलना में आपकी continuation काफी कमजोर रही।`
                                          : `Compared with ${safeMasterName}, your continuation was much weaker.`;

  return { comparisonLine };
}

export function computeWinPercentFromCp(scoreCp: number): number {
  const safeCp = clamp(scoreCp, -CP_CEILING, CP_CEILING);
  const normalized = 2 / (1 + Math.exp(-WIN_PERCENT_CP_FACTOR * safeCp)) - 1;
  return clamp(50 + 50 * normalized, 0, 100);
}

export function computeMoveAccuracy(winPercentBefore: number, winPercentAfter: number): number {
  const safeBefore = clamp(winPercentBefore, 0, 100);
  const safeAfter = clamp(winPercentAfter, 0, 100);
  const rawDrop = Math.max(0, safeBefore - safeAfter);
  const drop =
    safeBefore >= DECISIVE_WIN_BEFORE_PCT && safeAfter >= DECISIVE_WIN_AFTER_PCT
      ? Math.min(rawDrop, DECISIVE_PRESERVED_MAX_DROP)
      : rawDrop;
  const accuracy =
    ACCURACY_SCALE * Math.exp(-ACCURACY_DROP_FACTOR * drop) +
    ACCURACY_OFFSET +
    ACCURACY_UNCERTAINTY_BONUS;
  return round1(clamp(accuracy, 0, 100));
}

function preservesDecisiveAdvantage(detail: MoveAccuracyDetail): boolean {
  return (
    detail.winPercentBefore >= DECISIVE_WIN_BEFORE_PCT &&
    detail.winPercentAfter >= DECISIVE_WIN_AFTER_PCT
  );
}

export function computePrecisionWeight(precisionDemandCp: number): number {
  const safeDemand = Math.max(0, precisionDemandCp);
  return round1(1 + Math.min(1.5, safeDemand / 120));
}

export function computePuzzleAccuracy(details: MoveAccuracyDetail[]): PuzzleAccuracyResult {
  if (!details.length) {
    return {
      puzzleAccuracy: 0,
      rawPuzzleAccuracy: 0,
      capLevel: "none",
      capCeiling: null,
      weightedLossCp: 0,
      moveDetails: [],
    };
  }

  const winPercents: number[] = [
    details[0]?.winPercentBefore ?? 50,
    ...details.map((detail) => detail.winPercentAfter),
  ];
  const windowSize = resolveVolatilityWindowSize(details.length);
  const windowAccuracies: Array<{ value: number; weight: number }> = [];

  for (let start = 0; start + windowSize <= winPercents.length; start += 1) {
    const window = winPercents.slice(start, start + windowSize);
    const windowMoves = details.slice(start, start + windowSize);
    const diffs: number[] = [];
    for (let i = 1; i < window.length; i += 1) {
      const prev = window[i - 1] ?? 50;
      const next = window[i] ?? 50;
      diffs.push(
        Math.abs(winPercentToWinningChance(prev) - winPercentToWinningChance(next)),
      );
    }
    const volatility = standardDeviation(diffs);
    windowAccuracies.push({
      value:
        windowMoves.length > 0
          ? average(windowMoves.map((move) => move.moveAccuracy))
          : 0,
      weight: volatility > 0 ? volatility : 1,
    });
  }

  const volatilityWeightedAccuracy =
    windowAccuracies.length > 0
      ? weightedAverage(windowAccuracies)
      : weightedAverage(details.map((detail) => ({ value: detail.moveAccuracy, weight: 1 })));
  const harmonicAccuracy = harmonicMean(details.map((detail) => detail.moveAccuracy));
  const blendedAccuracy = (volatilityWeightedAccuracy + harmonicAccuracy) / 2;
  const weightedLoss = weightedAverage(
    details.map((detail) => ({ value: detail.lossCp, weight: detail.weight })),
  );
  const hasCatastrophicCollapse = details.some(
    (detail) =>
      !preservesDecisiveAdvantage(detail) &&
      (detail.winPercentLoss >= BLUNDER_WIN_DROP || detail.lossCp >= 500),
  );
  const hasMajorCollapse = details.some(
    (detail) =>
      !preservesDecisiveAdvantage(detail) &&
      (detail.winPercentLoss >= MISTAKE_WIN_DROP || detail.lossCp >= 300),
  );
  const rawPuzzleAccuracy = round1(blendedAccuracy);
  const capLevel: PuzzleAccuracyCapLevel = hasCatastrophicCollapse
    ? "catastrophic"
    : hasMajorCollapse
      ? "major"
      : "none";
  const capCeiling = capLevel === "catastrophic" ? 59 : capLevel === "major" ? 74 : null;
  const cappedPuzzleAccuracy = capCeiling === null ? rawPuzzleAccuracy : Math.min(rawPuzzleAccuracy, capCeiling);

  return {
    puzzleAccuracy: cappedPuzzleAccuracy,
    rawPuzzleAccuracy,
    capLevel,
    capCeiling,
    weightedLossCp: round1(weightedLoss),
    moveDetails: details,
  };
}

export function buildPuzzleAccuracyDiagnostics(result: PuzzleAccuracyResult): PuzzleAccuracyDiagnostics {
  const maxLossCp = result.moveDetails.reduce(
    (max, detail) => Math.max(max, Number.isFinite(detail.lossCp) ? detail.lossCp : 0),
    0,
  );
  const maxWinPercentLoss = result.moveDetails.reduce(
    (max, detail) =>
      Math.max(max, Number.isFinite(detail.winPercentLoss) ? detail.winPercentLoss : 0),
    0,
  );

  return {
    rawPuzzleAccuracy: result.rawPuzzleAccuracy,
    finalPuzzleAccuracy: result.puzzleAccuracy,
    capLevel: result.capLevel,
    capCeiling: result.capCeiling,
    weightedLossCp: result.weightedLossCp,
    maxLossCp: round1(maxLossCp),
    maxWinPercentLoss: round1(maxWinPercentLoss),
    moveBreakdown: result.moveDetails.map((detail) => ({
      ply: detail.ply,
      san: detail.san,
      moveAccuracy: detail.moveAccuracy,
      lossCp: detail.lossCp,
      winPercentLoss: detail.winPercentLoss,
      vsMasterWinDelta: detail.vsMasterWinDelta,
      isExactGameMove: detail.isExactGameMove,
    })),
  };
}

function lichessWindowWeights(winPercents: number[], windowSize: number): number[] {
  const safeWindow = Math.max(2, Math.min(windowSize, winPercents.length));
  const prefixCount = Math.max(0, Math.min(safeWindow, winPercents.length) - 2);
  const firstWindow = winPercents.slice(0, safeWindow);
  const windows: number[][] = [
    ...Array.from({ length: prefixCount }, () => firstWindow),
  ];
  for (let i = 0; i + safeWindow <= winPercents.length; i += 1) {
    windows.push(winPercents.slice(i, i + safeWindow));
  }
  return windows.map((window) => clamp(standardDeviation(window), 0.5, 12));
}

export function computeLichessGameAccuracyByColor(params: {
  startColor: "w" | "b";
  winPercentsWhiteAfterMoves: number[];
}): GameAccuracyByColor {
  const moveCount = params.winPercentsWhiteAfterMoves.length;
  if (moveCount <= 0) {
    return { white: null, black: null };
  }

  const initialWinPercent = computeWinPercentFromCp(CP_INITIAL);
  const allWinPercents = [initialWinPercent, ...params.winPercentsWhiteAfterMoves.map((value) => clamp(value, 0, 100))];
  const windowSize = clamp(Math.floor(moveCount / 10), 2, 8);
  const weights = lichessWindowWeights(allWinPercents, windowSize);

  const whiteWeighted: Array<{ value: number; weight: number }> = [];
  const blackWeighted: Array<{ value: number; weight: number }> = [];
  const whiteAccuracies: number[] = [];
  const blackAccuracies: number[] = [];

  for (let i = 0; i < moveCount; i += 1) {
    const prev = allWinPercents[i];
    const next = allWinPercents[i + 1];
    if (prev === undefined || next === undefined) continue;
    const weight = weights[i] ?? 1;
    const moverIsWhite = ((i % 2 === 0) === (params.startColor === "w"));
    const moverBefore = moverIsWhite ? prev : 100 - prev;
    const moverAfter = moverIsWhite ? next : 100 - next;
    const accuracy = computeMoveAccuracy(moverBefore, moverAfter);
    if (moverIsWhite) {
      whiteWeighted.push({ value: accuracy, weight });
      whiteAccuracies.push(accuracy);
    } else {
      blackWeighted.push({ value: accuracy, weight });
      blackAccuracies.push(accuracy);
    }
  }

  const colorAccuracy = (
    weightedValues: Array<{ value: number; weight: number }>,
    accuracies: number[],
  ): number | null => {
    if (!weightedValues.length || !accuracies.length) return null;
    const weighted = weightedAverage(weightedValues);
    const harmonic = harmonicMean(accuracies);
    return round1((weighted + harmonic) / 2);
  };

  return {
    white: colorAccuracy(whiteWeighted, whiteAccuracies),
    black: colorAccuracy(blackWeighted, blackAccuracies),
  };
}

export function applySecondaryAccuracyAdjustment(
  baseTier: SummaryTier,
  gapVsMasterCp: number | null,
  puzzleAccuracy: number | null,
): SummaryTier {
  if (baseTier === "exact_match") return baseTier;
  if (gapVsMasterCp === null || puzzleAccuracy === null) return baseTier;
  if (!isNearAdjustmentBoundary(gapVsMasterCp)) return baseTier;
  if (puzzleAccuracy >= 85) return moveTierUp(baseTier);
  if (puzzleAccuracy <= 55) return moveTierDown(baseTier);
  return baseTier;
}

function normalizeMasterReferenceMoveDetails(
  moveDetails: MoveAccuracyDetail[],
): MoveAccuracyDetail[] {
  const comparable = moveDetails.filter((detail) => detail.winPercentAfterMaster !== null);
  // Use the same puzzle-accuracy pipeline as user accuracy (volatility + harmonic blend)
  // so exact-match sequences remain numerically identical.
  return comparable
    .map((detail) => {
      const masterAfter = detail.winPercentAfterMaster;
      if (masterAfter === null) return null;

      const safeBefore = clamp(detail.winPercentBefore, 0, 100);
      const safeMasterAfter = clamp(masterAfter, 0, 100);
      const masterMoveAccuracy = computeMoveAccuracy(safeBefore, safeMasterAfter);
      const masterLoss = Math.max(0, detail.winPercentBest - safeMasterAfter);

      return {
        ...detail,
        moveAccuracy: masterMoveAccuracy,
        winPercentAfter: safeMasterAfter,
        winPercentLoss: masterLoss,
      };
    })
    .filter((detail): detail is MoveAccuracyDetail => detail !== null);
}

export function computeMasterReferenceAccuracyDiagnostics(
  moveDetails: MoveAccuracyDetail[],
): MasterReferenceAccuracyDiagnostics {
  const normalizedMasterDetails = normalizeMasterReferenceMoveDetails(moveDetails);
  if (normalizedMasterDetails.length < 2) {
    return {
      accuracy: null,
      comparableMoveCount: normalizedMasterDetails.length,
      diagnostics: null,
    };
  }
  const result = computePuzzleAccuracy(normalizedMasterDetails);
  return {
    accuracy: result.puzzleAccuracy,
    comparableMoveCount: normalizedMasterDetails.length,
    diagnostics: buildPuzzleAccuracyDiagnostics(result),
  };
}

export function computeMasterReferenceAccuracy(moveDetails: MoveAccuracyDetail[]): number | null {
  const diagnostics = computeMasterReferenceAccuracyDiagnostics(moveDetails);
  return diagnostics.accuracy;
}

export function applyMasterReferenceAccuracyAdjustment({
  candidateTier,
  userReferenceAccuracy,
  masterReferenceAccuracy,
}: {
  candidateTier: SummaryTier;
  userReferenceAccuracy: number | null;
  masterReferenceAccuracy: number | null;
}): SummaryTier {
  if (candidateTier === "exact_match") return candidateTier;
  if (userReferenceAccuracy === null || masterReferenceAccuracy === null) return candidateTier;

  let adjustedTier: SummaryTier = candidateTier;
  const bothLowQuality = userReferenceAccuracy <= 63 && masterReferenceAccuracy <= 63;
  if (bothLowQuality) {
    adjustedTier = clampTierToAtMost(adjustedTier, "acceptable");
  }

  const delta = userReferenceAccuracy - masterReferenceAccuracy;
  if (delta >= 5) {
    adjustedTier = moveTierUp(adjustedTier);
  } else if (delta <= -5) {
    adjustedTier = moveTierDown(adjustedTier);
  }

  // High-accuracy user lines should be framed as acceptable at minimum,
  // even when master reference is materially cleaner.
  if (userReferenceAccuracy >= HIGH_ACCURACY_GRACE_PCT) {
    adjustedTier = clampTierToAtLeast(adjustedTier, "acceptable");
  }

  return adjustedTier;
}

export function resolveCoreSummaryTier({
  candidateTier,
  moveDetails,
  gapVsMasterCp,
}: {
  candidateTier: SummaryTier;
  moveDetails: MoveAccuracyDetail[];
  gapVsMasterCp: number | null;
}): SummaryTier {
  if (candidateTier === "exact_match") return candidateTier;
  if (!moveDetails.length) return candidateTier;

  const comparable = moveDetails.filter((detail) => detail.vsMasterWinDelta !== null);
  if (!comparable.length) return candidateTier;

  const lastComparable = comparable[comparable.length - 1];
  const lastDelta = lastComparable?.vsMasterWinDelta ?? 0;
  const avgDelta =
    comparable.reduce((sum, detail) => sum + (detail.vsMasterWinDelta ?? 0), 0) /
    comparable.length;
  const betterCount = comparable.filter((detail) => (detail.vsMasterWinDelta ?? 0) >= 3).length;
  const worseCount = comparable.filter((detail) => (detail.vsMasterWinDelta ?? 0) <= -2.1).length;

  const strongerLine =
    lastDelta >= 3 &&
    avgDelta >= 1.5 &&
    betterCount >= worseCount;

  if (strongerLine) return "better_than_game";

  const weakerLine =
    lastDelta <= -2.1 ||
    (avgDelta <= -1.5 && worseCount > betterCount);

  if (weakerLine) {
    if (gapVsMasterCp !== null) {
      return gapVsMasterCp <= -140 ? "significantly_worse" : "slightly_worse";
    }
    const clearlyWorseByMoveDelta = avgDelta <= -4 || (lastDelta <= -4 && worseCount >= 2);
    return clearlyWorseByMoveDelta ? "significantly_worse" : "slightly_worse";
  }

  return "acceptable";
}

export function applyCriticalOutcomeGuards({
  candidateTier,
  moveDetails,
  userCheckmated,
  opponentCheckmated,
}: {
  candidateTier: SummaryTier;
  moveDetails: MoveAccuracyDetail[];
  userCheckmated: boolean;
  opponentCheckmated: boolean;
}): SummaryTier {
  if (userCheckmated) {
    return "significantly_worse";
  }

  const worstMove = moveDetails.reduce<MoveAccuracyDetail | null>((currentWorst, detail) => {
    if (!currentWorst) return detail;
    if (detail.lossCp > currentWorst.lossCp) return detail;
    if (detail.lossCp === currentWorst.lossCp && detail.winPercentLoss > currentWorst.winPercentLoss) {
      return detail;
    }
    return currentWorst;
  }, null);

  let tier = candidateTier;

  if (worstMove) {
    const decisiveAdvantagePreserved = preservesDecisiveAdvantage(worstMove);
    if (
      !decisiveAdvantagePreserved &&
      (worstMove.lossCp >= 500 || worstMove.winPercentLoss >= 25)
    ) {
      return "significantly_worse";
    }
    if (
      !decisiveAdvantagePreserved &&
      (worstMove.lossCp >= 300 || worstMove.winPercentLoss >= BLUNDER_WIN_DROP)
    ) {
      tier = clampTierToAtMost(tier, "slightly_worse");
    }
  }

  if (opponentCheckmated && tier !== "exact_match") {
    tier = clampTierToAtLeast(tier, "better_than_game");
  }

  return tier;
}

export function buildPersonalizedSummaryV2({
  positionId,
  masterName,
  moveDetails,
  exactMatch,
  locale,
}: BuildPersonalizedSummaryParams): PersonalizedSummaryV2 {
  const resolvedLocale = normalizeFeedbackLocale(locale);
  const safeMasterName = masterName.trim() || "the master";
  if (!moveDetails.length) {
    return {
      headline:
        resolvedLocale === "tr"
          ? "Çizgi oynanmadı"
          : resolvedLocale === "fr"
            ? "Aucune ligne jouée"
            : resolvedLocale === "hi"
              ? "कोई लाइन नहीं खेली गई"
              : "No line played",
      subtitle:
        resolvedLocale === "tr"
          ? "Hamle yapmadan önce çizgiyi bitirdin."
          : resolvedLocale === "fr"
            ? "Vous avez terminé la ligne avant de jouer un coup."
            : resolvedLocale === "hi"
              ? "आपने चाल चलने से पहले लाइन समाप्त कर दी।"
              : "You ended the line before making a move.",
      coachLine:
        resolvedLocale === "tr"
          ? "Anlamlı geri bildirim için en az bir hamle yap."
          : resolvedLocale === "fr"
            ? "Jouez au moins un coup pour obtenir un retour utile."
            : resolvedLocale === "hi"
              ? "अर्थपूर्ण फीडबैक के लिए कम से कम एक चाल चलें।"
              : "Play at least one move to get meaningful feedback.",
      keyInsight:
        resolvedLocale === "tr"
          ? "Değerlendirilecek kullanıcı hamlesi yok."
          : resolvedLocale === "fr"
            ? "Aucun coup utilisateur à évaluer."
            : resolvedLocale === "hi"
              ? "मूल्यांकन के लिए कोई यूज़र चाल नहीं है।"
              : "No user move to evaluate.",
      moveComments: [],
      pattern: "stable_line",
    };
  }
  const tagSeenCount = new Map<MoveJudgementTag, number>();
  const moveComments: MoveJudgement[] = moveDetails.map((detail, idx) => {
    const previous = idx > 0 ? moveDetails[idx - 1] ?? null : null;
    const tag = classifyMoveJudgementTag(detail, previous);
    const seen = tagSeenCount.get(tag) ?? 0;
    tagSeenCount.set(tag, seen + 1);
    const templatesForLocale =
      resolvedLocale === "en"
        ? MOVE_COMMENT_TEMPLATES[tag]
        : (MOVE_COMMENT_TEMPLATES_BY_LOCALE[resolvedLocale]?.[tag] ??
          MOVE_COMMENT_TEMPLATES[tag]);
    const template = pickTemplate(templatesForLocale, `${positionId}:${detail.ply}:${tag}`, seen);
    const baseText = fillTemplate(template, { name: safeMasterName });
    const shouldReferenceAlternative =
      tag === "clear_mistake" || tag === "blunder" || tag === "small_drop";
    const referenceMove = detail.bestMoveSan ?? detail.masterMoveSan ?? null;
    const referenceText = shouldReferenceAlternative && referenceMove
      ? resolvedLocale === "tr"
        ? ` ${detail.san} oynadın; daha iyi hamle ${referenceMove} idi.`
        : resolvedLocale === "fr"
          ? ` Vous avez joué ${detail.san}; meilleur était ${referenceMove}.`
          : resolvedLocale === "hi"
            ? ` आपने ${detail.san} खेला; बेहतर ${referenceMove} था।`
            : ` You played ${detail.san}; better was ${referenceMove}.`
      : "";
    const extraVsMaster =
      detail.vsMasterWinDelta === null
        ? ""
        : detail.vsMasterWinDelta >= 3
          ? resolvedLocale === "tr"
            ? " Oyun hamlesinden daha güçlüydü."
            : resolvedLocale === "fr"
              ? " Plus fort que le coup de la partie."
              : resolvedLocale === "hi"
                ? " गेम चाल से मजबूत था।"
                : " Stronger than the game move."
          : detail.vsMasterWinDelta <= -2.1
            ? resolvedLocale === "tr"
              ? ` Bu pozisyonda ${safeMasterName} hamlesinden daha zayıftı.`
              : resolvedLocale === "fr"
                ? ` Plus faible que le coup de ${safeMasterName} dans cette position.`
                : resolvedLocale === "hi"
                  ? ` इस पोजीशन में ${safeMasterName} की चाल से कमजोर था।`
                  : ` Weaker than ${safeMasterName}'s move from this position.`
            : "";
    return {
      ply: detail.ply,
      san: detail.san,
      winBefore: round1(detail.winPercentBefore),
      winAfterUser: round1(detail.winPercentAfter),
      winAfterMaster: detail.winPercentAfterMaster === null ? null : round1(detail.winPercentAfterMaster),
      winDrop: round1(detail.winPercentLoss),
      vsMasterWinDelta:
        detail.vsMasterWinDelta === null ? null : round1(detail.vsMasterWinDelta),
      tag,
      text: `${baseText}${referenceText}${extraVsMaster}`,
    };
  });

  const pattern = detectLinePattern(moveComments, exactMatch);
  const keyInsight = buildFactualKeyInsight({
    pattern,
    moveComments,
    locale: resolvedLocale,
  });

  return {
    headline: buildPatternHeadline(pattern, safeMasterName, resolvedLocale),
    subtitle: buildPatternSubtitle(pattern, resolvedLocale),
    coachLine: buildPatternCoachLine(pattern, resolvedLocale),
    keyInsight,
    moveComments,
    pattern,
  };
}

export function buildQuickPlaySetSummary(
  records: QuickPlayPuzzleRecord[],
  totalPuzzles: number,
): QuickPlaySetSummary {
  const sorted = [...records].sort((a, b) => a.puzzleIndex - b.puzzleIndex);
  const completedPuzzles = sorted.length;
  const tierCounts = createTierCounts();
  sorted.forEach((record) => {
    tierCounts[record.tier] += 1;
  });

  const setAccuracy = round1(average(sorted.map((record) => record.puzzleAccuracy)));
  const trend = calculateSessionTrend(sorted);
  const trendDelta = trend.magnitude;

  const topCriticalMoments = sorted
    .filter((record) => record.worstMove && record.worstMove.lossCp > 0)
    .map((record) => ({
      puzzleIndex: record.puzzleIndex,
      san: record.worstMove?.san ?? "?",
      lossCp: record.worstMove?.lossCp ?? 0,
    }))
    .sort((a, b) => b.lossCp - a.lossCp)
    .slice(0, 3);

  const averageCriticalDrop = average(
    sorted.map((record) => record.worstMove?.winPercentLoss ?? 0),
  );
  const nextFocus = recommendSetFocus({
    setAccuracy,
    trend,
    averageCriticalDrop,
  });

  return {
    totalPuzzles,
    completedPuzzles,
    setAccuracy,
    trendDelta,
    trend,
    tierCounts,
    topCriticalMoments,
    nextFocus,
  };
}
