"use client";

import {createPortal} from "react-dom";
import type {Study} from "@/lib/course/analysis";
import { Bookmark, Check } from "lucide-react";
import "./workspace.css";
import { MAIA2_RATING_OPTIONS } from "@/lib/maia2/maia2-ratings";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Chess, Move } from "chess.js";
import {
  Chessground,
  type ChessgroundApi,
  type ChessgroundConfig,
  type ChessgroundKey as Key,
} from "@/components/chessboard/chessground-runtime";
import {
  defaultQuickPlaySettings,
  readQuickPlaySettings,
  type QuickPlaySettings,
} from "@/lib/quick-play-settings";
import {
  defaultAnalysisEngineSettings,
  readAnalysisEngineSettings,
  resolveAnalysisEngineSettings,
  type AnalysisEngineSettings,
} from "@/lib/analysis-engine-settings";
import { resolveIsMobileAnalysisProfile } from "@/lib/analysis-device-profile";
import {
  computeMoveAccuracy,
  computePrecisionWeight,
  computeWinPercentFromCp,
} from "@/lib/quick-play-feedback";
import { chessBoardLayout } from "@/lib/chess-board-layout";
import {
  getAnalysisSnapshot,
  saveAnalysisSnapshot,
  type AnalysisSnapshot,
  type ComputerReviewEntry,
} from "@/lib/analysis-board-storage";
import { parseEngineScoreLine } from "@/lib/engine-score";
import {
  resolveSearchTimeoutMs,
  shouldEarlyStopFromMate,
} from "@/lib/stockfish-policy";
import {
  cloneStockfishReliabilityDiagnostics,
  createSearchRequestMeta,
  createStockfishReliabilityDiagnostics,
  incrementStockfishDiagnostic,
  type StockfishCompletionReason,
  type StockfishReliabilityDiagnostics,
} from "@/lib/stockfish-reliability";
import {
  enqueueGlobalStockfishTask,
  getGlobalStockfishManager,
  releaseGlobalStockfishManager,
} from "@/lib/stockfish-singleton";
import { stopAndDrainStockfishSearch } from "@/lib/stockfish-search-drain";
import { LruCache } from "@/lib/lru-cache";
import {
  readPersistedAnalysis,
  writePersistedAnalysis,
} from "@/lib/analysis-engine-cache";
import {
  ANALYSIS_TRANSITION_FALLBACK_MS,
  hasUsableInteractiveAnalysisPayload,
  INTERACTIVE_ANALYSIS_EMPTY_RETRY_DELAY_MS,
  INTERACTIVE_ANALYSIS_EMPTY_RETRY_LIMIT,
  INTERACTIVE_ANALYSIS_DEEPEN_STEP,
  INTERACTIVE_ANALYSIS_DESKTOP_MIN_DEPTH,
  INTERACTIVE_ANALYSIS_MAX_DEPTH,
  resolveInteractiveAnalysisBaselineDepth,
  resolveInteractiveAnalysisTargetDepth,
} from "@/lib/analysis-board-contract";
import {
  resolveAnalysisDisplayDepth,
  resolveAnalysisDisplayScore,
  resolveTransientAnalysisFallback,
} from "@/lib/analysis-display";
import {
  normalizePromotionPiece,
  resolvePromotionDecision,
  requiresPromotion,
  type PromotionPiece,
} from "@/lib/promotion";
import {
  mateToWhitePerspective,
  scoreToWhitePerspective,
  turnFromFen,
} from "@/lib/eval-orientation";
import { mapAnalysisScoreToEvalBarWhitePercent } from "@/lib/analysis-eval-bar";
import {
  bestMoveSanFromFen,
  createSnapshotId as makeSnapshotId,
  isGameOverFen,
  keepDeeperAnalysisFrame as keepDeeperFrame,
  moveEquals,
  parseDepth,
  resolveCheckmateEvalBarWhitePercent,
  toVariationMoves,
} from "@/lib/chess-analysis-primitives";
import {
  areVariationSequencesEqual,
  createVariationLineId,
  validateVariation,
} from "@/lib/variation-id";
import { safeLoadFen, validateFen } from "@/lib/fen-validation";
import {
  exportAnalysisBoardPgn,
  extractRootFenFromPgn,
  importAnalysisBoardPgn,
} from "@/lib/analysis-board-pgn";
import { analysisFenInput, studyComment } from "@/lib/pgn-display";
import { extractPgnHeaders, normalizePgnForImport } from "@/lib/pgn-normalization";
import {
  isEditableWheelTarget,
  resolveWheelDirection,
  WHEEL_NAVIGATION_COOLDOWN_MS,
} from "@/lib/quick-play-wheel-navigation";
import { PromotionPicker } from "@/components/chess/promotion-picker";
import { StockfishInsightPanel } from "@/components/chess/stockfish-insight-panel";
import { AnalysisBoardFenPgnPanel } from "@/components/analysis-board/analysis-board-fen-pgn-panel";
import {
  AnalysisBoardMaiaPanel,
  type AnalysisBoardMaiaMove,
} from "@/components/analysis-board/analysis-board-maia-panel";
import { AnalysisBoardNavigationControls } from "@/components/analysis-board/analysis-board-navigation-controls";
import { AnalysisBoardNotationPanel } from "@/components/analysis-board/analysis-board-notation-panel";
import { AnalysisSettings } from "./analysis-settings";
import { AnalysisBoardStage } from "@/components/analysis-board/analysis-board-stage";
import {
  STOCKFISH_BEST_MOVE_BRUSH,
  STOCKFISH_BEST_MOVE_DRAWABLE,
} from "@/lib/chessground-best-move-arrow";
import { useBoardResize } from "@/lib/board-resize";
import { useChessgroundLayoutSync } from "@/lib/chessground-layout-sync";
import { useUiLocale } from "@/components/ui-locale-provider";
import {
  buildStockfishPvPreview,
  formatStockfishEval,
  sortStockfishMultiPvLines,
  type StockfishMultiPvLine,
} from "@/lib/stockfish-insight";
import {
  closeUnlockedAudioContext,
  getUnlockedAudioContext,
  startAudioUnlockTracking,
  warmAudioContextOnFirstGesture,
} from "@/lib/audio-unlock";
import {
  playChessMoveSound,
  type ChessMoveSoundType,
} from "@/lib/chess-move-sound";
import type { UiLocale } from "@/lib/ui-locale";
import {
  buildLegalUciSetForFen,
  isUciLegalForFen,
  parseBestMove,
  parseUciMove as uciToMove,
  toDests,
} from "@/lib/chess-engine-helpers";
import {
  areMaia2BrowserAssetsAvailable,
  getMaia2BrowserEngine,
  installMaia2BrowserAssets,
  isMaia2BrowserModelCached,
  type Maia2InstallProgress,
} from "@/lib/maia2/maia2-browser-engine";
import {
  analysisBoardAnchorKey as anchorKey,
  analysisBoardMainAnnotationKey as mainAnnotationKey,
  analysisBoardVariationAnnotationKey as variationAnnotationKey,
  buildAnalysisBoardNotationTree,
  type AnalysisBoardMove,
  type AnalysisBoardNotationTree,
  type AnalysisBoardVariationGroup,
  type AnalysisBoardVariationLine,
} from "@/lib/analysis-board-notation";
import {
  buildAnalysisBoardComputerAnnotation,
  classifyAnalysisBoardComputerReviewLabel,
  computeAnalysisBoardReviewSummary,
  isAnalysisBoardBadReviewLabel,
  mergeAnalysisBoardComputerAnnotation,
  stripAnalysisBoardComputerAnnotation,
} from "@/lib/analysis-board-review";

type FullGameMove = AnalysisBoardMove;
type VariationLine = AnalysisBoardVariationLine;
type VariationGroup = AnalysisBoardVariationGroup;

type MainlineCursor = { kind: "mainline"; ply: number };
type VariationCursor = {
  kind: "variation";
  anchorPly: number;
  lineId: string;
  step: number;
};

type CursorState = MainlineCursor | VariationCursor;

type NotationTree = AnalysisBoardNotationTree;

type PromotionRequestState = {
  from: Key;
  to: Key;
  cursor: CursorState;
};

type DeepAnalysisResult = {
  bestMoveUci: string | null;
  scoreCp: number | null;
  depthReached: number;
  pvUci: string[];
  elapsedMs: number;
  searchId: string;
  completionReason: StockfishCompletionReason;
  ownerMatched: boolean;
  diagnostics: StockfishReliabilityDiagnostics;
};

type LiveAnalysisResult = {
  bestMoveUci: string | null;
  scoreCp: number | null;
  mateIn: number | null;
  depthReached: number;
  multiPv: StockfishMultiPvLine[];
  searchId: string;
  completionReason: StockfishCompletionReason;
  ownerMatched: boolean;
  diagnostics: StockfishReliabilityDiagnostics;
};

type CachedAnalysis = {
  scoreCp: number | null;
  mateIn: number | null;
  bestMoveUci: string | null;
  depthReached: number;
  targetDepth: number;
  multiPv: StockfishMultiPvLine[];
  updatedAt: number;
};

type AnalysisDisplayScoreSnapshot = {
  fen: string;
  previousFen?: string | null;
  score: number | null;
  depth: number | null;
  mateIn: number | null;
  multiPv: StockfishMultiPvLine[];
};

type AnalysisFrame = {
  fen: string;
  scoreCp: number | null;
  mateIn: number | null;
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  depth: number | null;
  multiPv: StockfishMultiPvLine[];
};

type AnalysisProgressSnapshot = {
  depth: number;
  scoreCp: number | null;
  mateIn: number | null;
  bestMoveUci: string | null;
  multiPv: StockfishMultiPvLine[];
};

type MoveSoundType = ChessMoveSoundType;

type ReviewProgress = {
  total: number;
  completed: number;
  currentPly: number;
  startedAt: number;
  etaMs: number | null;
};

const START_FEN = new Chess().fen();
// Stop as soon as target depth is reached.
const COMPUTER_REVIEW_MIN_THINK_MS = 0;
const COMPUTER_REVIEW_PV_LIMIT = 6;

const MAIA_PREDICTION_DEBOUNCE_MS = 180;

type MaiaPredictionStatus =
  | "idle"
  | "checking"
  | "install_required"
  | "installing"
  | "loading"
  | "ready"
  | "opening_unavailable"
  | "error";

type AnalysisBoardCopy = {
  stockfishLoading: string;
  eval: string;
  best: string;
  loadingShort: string;
  showAnalysis: string;
  hideAnalysis: string;
  runComputerAnalysis: string;
  cancel: string;
  analysisComplete: string;
  dismiss: string;
  analyzingProgress: string;
  moveProgress: string;
  elapsed: string;
  eta: string;
  returnToMainline: string;
  noMovesYet: string;
  rightClickToAnnotate: string;
  first: string;
  prev: string;
  next: string;
  last: string;
  flipBoard: string;
  computerAnalysisSummary: string;
  computerAnalysisSummaryHint: string;
  maiaPrediction: string;
  maiaPredictionSubtitle: string;
  maiaRating: string;
  maiaInstallRequired: string;
  maiaInstall: string;
  maiaInstalling: string;
  maiaLoading: string;
  maiaOpeningUnavailable: string;
  maiaNoMoves: string;
  maiaUnavailable: string;
  maiaRefresh: string;
  maiaPromote: string;
  maiaRestore: string;
  reset: string;
  addOrEditAnnotation: string;
  goToMoveFirst: string;
  editAnnotation: string;
  addAnnotation: string;
  saveAnalysis: string;
  showFenAndPgn: string;
  hideFenAndPgn: string;
  fen: string;
  pgn: string;
  applyFen: string;
  applyPgn: string;
  copyPgn: string;
  copied: string;
  copyPgnFailed: string;
  pgnImportedWithWarnings: string;
  pgnImportHint: string;
  loadingSavedAnalysis: string;
  annotation: string;
  annotationPlaceholder: string;
  delete: string;
  save: string;
  accuracy: string;
  avgCpl: string;
  inaccuracy: string;
  mistake: string;
  blunder: string;
  noAnalyzedMovesForSide: string;
  white: string;
  black: string;
  savedAnalysisNotFound: string;
  savedAnalysisInvalidRootFen: string;
  failedToLoadSavedAnalysis: string;
  moveFirstThenAnnotate: string;
  variationMoveInvalid: string;
  noMainlineMovesToAnalyze: string;
  computerAnalysisFailedTryAgain: string;
  fenEmpty: string;
  invalidFenCheckFormat: string;
  analysisSavedSuccess: string;
  analysisSaveFailed: string;
  pgnEmpty: string;
  pgnInvalidFenHeader: string;
  invalidPgnMainlineCommentsExpected: string;
  loadedLabel: string;
  computerAnalysisCancelled: string;
};

export const ANALYSIS_BOARD_COPY: Record<UiLocale, AnalysisBoardCopy> = {
  en: {
    stockfishLoading: "Stockfish loading...",
    eval: "Eval",
    best: "Best",
    loadingShort: "loading...",
    showAnalysis: "Show analysis",
    hideAnalysis: "Hide analysis",
    runComputerAnalysis: "Run computer analysis",
    cancel: "Cancel",
    analysisComplete: "Computer analysis complete",
    dismiss: "Dismiss",
    analyzingProgress: "analyzing",
    moveProgress: "move",
    elapsed: "elapsed",
    eta: "eta",
    returnToMainline: "return to mainline",
    noMovesYet: "No moves yet.",
    rightClickToAnnotate: "Right-click to annotate",
    first: "first",
    prev: "prev",
    next: "next",
    last: "last",
    flipBoard: "flip board",
    computerAnalysisSummary: "Computer analysis summary",
    computerAnalysisSummaryHint:
      "Run computer analysis to see White and Black summaries.",
    maiaPrediction: "Maia's prediction",
    maiaPredictionSubtitle: "Moves people at this rating are likely to play.",
    maiaRating: "Rating",
    maiaInstallRequired: "Install Maia-3 once to see predictions on the analysis board.",
    maiaInstall: "Install Maia",
    maiaInstalling: "Installing Maia...",
    maiaLoading: "Maia is thinking...",
    maiaOpeningUnavailable:
      "After White's 6th move",
    maiaNoMoves: "No legal moves from this position.",
    maiaUnavailable: "Maia prediction is unavailable for this position.",
    maiaRefresh: "Refresh Maia prediction",
    maiaPromote: "Move Maia panel to the top",
    maiaRestore: "Move Stockfish and notation back to the top",
    reset: "Reset",
    addOrEditAnnotation: "Add or edit annotation on current move",
    goToMoveFirst: "Go to a move first",
    editAnnotation: "Edit annotation",
    addAnnotation: "Add annotation",
    saveAnalysis: "Save analysis",
    showFenAndPgn: "Show FEN and PGN",
    hideFenAndPgn: "Hide FEN and PGN",
    fen: "FEN",
    pgn: "PGN",
    applyFen: "Apply FEN",
    applyPgn: "Apply PGN",
    copyPgn: "Copy PGN",
    copied: "Copied",
    copyPgnFailed: "Could not copy PGN.",
    pgnImportedWithWarnings:
      "PGN imported with warnings. Some malformed variation branches were skipped.",
    pgnImportHint:
      "Paste one standard game, including comments and variations.",
    loadingSavedAnalysis: "Loading saved analysis...",
    annotation: "Annotation",
    annotationPlaceholder: "Write your note for this move...",
    delete: "Delete",
    save: "Save",
    accuracy: "Accuracy",
    avgCpl: "Avg CPL",
    inaccuracy: "Inaccuracy",
    mistake: "Mistake",
    blunder: "Blunder",
    noAnalyzedMovesForSide: "No analyzed moves for this side yet.",
    white: "White",
    black: "Black",
    savedAnalysisNotFound: "Saved analysis was not found.",
    savedAnalysisInvalidRootFen: "Saved analysis has an invalid root FEN.",
    failedToLoadSavedAnalysis: "Failed to load saved analysis.",
    moveFirstThenAnnotate:
      "Move to a played move first, then add an annotation.",
    variationMoveInvalid:
      "Variation move is invalid from this anchor position.",
    noMainlineMovesToAnalyze: "No mainline moves to analyze.",
    computerAnalysisFailedTryAgain:
      "Computer analysis failed. Please try again.",
    fenEmpty: "FEN is empty.",
    invalidFenCheckFormat: "Invalid FEN. Please check the format.",
    analysisSavedSuccess:
      "Analysis saved successfully. You can find it in the sidebar under Analysis Board.",
    analysisSaveFailed: "Could not save analysis locally.",
    pgnEmpty: "PGN is empty.",
    pgnInvalidFenHeader: "PGN has an invalid FEN header.",
    invalidPgnMainlineCommentsExpected:
      "Could not load this PGN. Check the moves and paste one standard game at a time.",
    loadedLabel: "Loaded",
    computerAnalysisCancelled: "Computer analysis cancelled.",
  },
  tr: {
    stockfishLoading: "Stockfish y\u00fckleniyor...",
    eval: "De\u011fer",
    best: "En iyi",
    loadingShort: "y\u00fckleniyor...",
    showAnalysis: "Analizi g\u00f6ster",
    hideAnalysis: "Analizi gizle",
    runComputerAnalysis: "Bilgisayar analizi \u00e7al\u0131\u015ft\u0131r",
    cancel: "\u0130ptal",
    analysisComplete: "Bilgisayar analizi tamamland\u0131",
    dismiss: "Kapat",
    analyzingProgress: "analiz ediliyor",
    moveProgress: "hamle",
    elapsed: "ge\u00e7en",
    eta: "kalan",
    returnToMainline: "ana hatta d\u00f6n",
    noMovesYet: "Hen\u00fcz hamle yok.",
    rightClickToAnnotate: "Not eklemek i\u00e7in sa\u011f t\u0131kla",
    first: "ilk",
    prev: "\u00f6nceki",
    next: "sonraki",
    last: "son",
    flipBoard: "tahtay\u0131 \u00e7evir",
    computerAnalysisSummary: "Bilgisayar analiz \u00f6zeti",
    computerAnalysisSummaryHint:
      "Beyaz ve Siyah \u00f6zetlerini g\u00f6rmek i\u00e7in bilgisayar analizi \u00e7al\u0131\u015ft\u0131r.",
    maiaPrediction: "Maia tahmini",
    maiaPredictionSubtitle: "Ge\u00e7erli pozisyon i\u00e7in insan benzeri hamleler.",
    maiaRating: "Rating",
    maiaInstallRequired: "Analiz tahtasinda tahminleri gormek icin Maia-3'yi bir kez kur.",
    maiaInstall: "Maia'yi kur",
    maiaInstalling: "Maia kuruluyor...",
    maiaLoading: "Maia dusunuyor...",
    maiaOpeningUnavailable:
      "Maia-3 tahminleri ilk 10 ply icinde gizlenir; bu model acilis sonrasi pozisyonlar icin egitildi.",
    maiaNoMoves: "Bu pozisyonda yasal hamle yok.",
    maiaUnavailable: "Bu pozisyon icin Maia tahmini kullanilamiyor.",
    maiaRefresh: "Maia tahminini yenile",
    maiaPromote: "Maia panelini uste tasi",
    maiaRestore: "Stockfish ve notasyonu tekrar uste tasi",
    reset: "S\u0131f\u0131rla",
    addOrEditAnnotation: "Ge\u00e7erli hamleye not ekle veya d\u00fczenle",
    goToMoveFirst: "\u00d6nce bir hamleye git",
    editAnnotation: "Notu d\u00fczenle",
    addAnnotation: "Not ekle",
    saveAnalysis: "Analizi kaydet",
    showFenAndPgn: "FEN ve PGN g\u00f6ster",
    hideFenAndPgn: "FEN ve PGN gizle",
    fen: "FEN",
    pgn: "PGN",
    applyFen: "FEN uygula",
    applyPgn: "PGN uygula",
    copyPgn: "PGN kopyala",
    copied: "Kopyalandi",
    copyPgnFailed: "PGN kopyalanamadi.",
    pgnImportedWithWarnings:
      "PGN uyarilarla ice aktarildi. Bazi bozuk varyant dallari atlandi.",
    pgnImportHint:
      "PGN ice aktarimi ana varyant, yorumlar ve ic ice varyantlari destekler.",
    loadingSavedAnalysis: "Kaydedilen analiz y\u00fckleniyor...",
    annotation: "Not",
    annotationPlaceholder: "Bu hamle i\u00e7in notunu yaz...",
    delete: "Sil",
    save: "Kaydet",
    accuracy: "Do\u011fruluk",
    avgCpl: "Ort CPL",
    inaccuracy: "Tutars\u0131zl\u0131k",
    mistake: "Hata",
    blunder: "B\u00fcy\u00fck hata",
    noAnalyzedMovesForSide: "Bu taraf i\u00e7in hen\u00fcz analizli hamle yok.",
    white: "Beyaz",
    black: "Siyah",
    savedAnalysisNotFound: "Kayitli analiz bulunamadi.",
    savedAnalysisInvalidRootFen:
      "Kayitli analiz gecersiz bir kok FEN iceriyor.",
    failedToLoadSavedAnalysis: "Kayitli analiz yuklenemedi.",
    moveFirstThenAnnotate: "Once oynanmis bir hamleye git, sonra not ekle.",
    variationMoveInvalid: "Varyant hamlesi bu baglama noktasinda gecersiz.",
    noMainlineMovesToAnalyze: "Analiz edilecek ana hat hamlesi yok.",
    computerAnalysisFailedTryAgain:
      "Bilgisayar analizi basarisiz oldu. Lutfen tekrar dene.",
    fenEmpty: "FEN bos.",
    invalidFenCheckFormat: "Gecersiz FEN. Formati kontrol et.",
    analysisSavedSuccess:
      "Analiz basariyla kaydedildi. Sidebar'da Analiz Tahtasi altinda bulabilirsin.",
    analysisSaveFailed: "Analiz yerel olarak kaydedilemedi.",
    pgnEmpty: "PGN bos.",
    pgnInvalidFenHeader: "PGN gecersiz bir FEN basligi iceriyor.",
    invalidPgnMainlineCommentsExpected:
      "Gecersiz PGN. Ana hat ve yorumlar bekleniyor.",
    loadedLabel: "Yuklendi",
    computerAnalysisCancelled: "Bilgisayar analizi iptal edildi.",
  },
  fr: {
    stockfishLoading: "Chargement de Stockfish...",
    eval: "\u00c9val",
    best: "Meilleur",
    loadingShort: "chargement...",
    showAnalysis: "Afficher l'analyse",
    hideAnalysis: "Masquer l'analyse",
    runComputerAnalysis: "Lancer l'analyse ordinateur",
    cancel: "Annuler",
    analysisComplete: "Analyse ordinateur termin\u00e9e",
    dismiss: "Fermer",
    analyzingProgress: "analyse",
    moveProgress: "coup",
    elapsed: "\u00e9coul\u00e9",
    eta: "reste",
    returnToMainline: "retour \u00e0 la ligne principale",
    noMovesYet: "Aucun coup pour l'instant.",
    rightClickToAnnotate: "Clic droit pour annoter",
    first: "premier",
    prev: "pr\u00e9c",
    next: "suiv",
    last: "dernier",
    flipBoard: "retourner l'\u00e9chiquier",
    computerAnalysisSummary: "R\u00e9sum\u00e9 de l'analyse ordinateur",
    computerAnalysisSummaryHint:
      "Lancez l'analyse pour voir les r\u00e9sum\u00e9s Blanc et Noir.",
    maiaPrediction: "Pr\u00e9diction de Maia",
    maiaPredictionSubtitle: "Coups probables humains pour la position actuelle.",
    maiaRating: "Niveau",
    maiaInstallRequired: "Installez Maia-3 une fois pour voir les pr\u00e9dictions sur l'\u00e9chiquier d'analyse.",
    maiaInstall: "Installer Maia",
    maiaInstalling: "Installation de Maia...",
    maiaLoading: "Maia r\u00e9fl\u00e9chit...",
    maiaOpeningUnavailable:
      "Les pr\u00e9dictions Maia-3 sont masqu\u00e9es pendant les 10 premiers demi-coups, car ce mod\u00e8le a \u00e9t\u00e9 entra\u00een\u00e9 pour les positions apr\u00e8s l'ouverture.",
    maiaNoMoves: "Aucun coup l\u00e9gal dans cette position.",
    maiaUnavailable: "La pr\u00e9diction Maia est indisponible pour cette position.",
    maiaRefresh: "Actualiser la pr\u00e9diction Maia",
    maiaPromote: "Placer le panneau Maia en haut",
    maiaRestore: "Remettre Stockfish et la notation en haut",
    reset: "R\u00e9initialiser",
    addOrEditAnnotation: "Ajouter ou modifier l'annotation du coup actuel",
    goToMoveFirst: "Allez d'abord sur un coup",
    editAnnotation: "Modifier l'annotation",
    addAnnotation: "Ajouter une annotation",
    saveAnalysis: "Sauvegarder l'analyse",
    showFenAndPgn: "Afficher FEN et PGN",
    hideFenAndPgn: "Masquer FEN et PGN",
    fen: "FEN",
    pgn: "PGN",
    applyFen: "Appliquer FEN",
    applyPgn: "Appliquer PGN",
    copyPgn: "Copier le PGN",
    copied: "Copie",
    copyPgnFailed: "Impossible de copier le PGN.",
    pgnImportedWithWarnings:
      "PGN importe avec avertissements. Certaines variantes mal formees ont ete ignorees.",
    pgnImportHint:
      "L'import PGN prend en charge la ligne principale, les commentaires et les variantes imbriquees.",
    loadingSavedAnalysis: "Chargement de l'analyse sauvegard\u00e9e...",
    annotation: "Annotation",
    annotationPlaceholder: "\u00c9crivez votre note pour ce coup...",
    delete: "Supprimer",
    save: "Enregistrer",
    accuracy: "Pr\u00e9cision",
    avgCpl: "CPL moy",
    inaccuracy: "Impr\u00e9cision",
    mistake: "Erreur",
    blunder: "Gaffe",
    noAnalyzedMovesForSide: "Aucun coup analys\u00e9 pour ce camp.",
    white: "Blanc",
    black: "Noir",
    savedAnalysisNotFound: "Analyse sauvegardee introuvable.",
    savedAnalysisInvalidRootFen:
      "L'analyse sauvegardee contient un FEN racine invalide.",
    failedToLoadSavedAnalysis: "Impossible de charger l'analyse sauvegardee.",
    moveFirstThenAnnotate:
      "Allez d'abord sur un coup joue, puis ajoutez une annotation.",
    variationMoveInvalid:
      "Le coup de variante est invalide depuis ce point d'ancrage.",
    noMainlineMovesToAnalyze: "Aucun coup de ligne principale a analyser.",
    computerAnalysisFailedTryAgain:
      "L'analyse ordinateur a echoue. Veuillez reessayer.",
    fenEmpty: "Le FEN est vide.",
    invalidFenCheckFormat: "FEN invalide. Verifiez le format.",
    analysisSavedSuccess:
      "Analyse sauvegardee avec succes. Retrouvez-la dans la barre laterale sous Echiquier d'analyse.",
    analysisSaveFailed: "Impossible de sauvegarder l'analyse en local.",
    pgnEmpty: "Le PGN est vide.",
    pgnInvalidFenHeader: "Le PGN contient un en-tete FEN invalide.",
    invalidPgnMainlineCommentsExpected:
      "PGN invalide. Ligne principale et commentaires attendus.",
    loadedLabel: "Charge",
    computerAnalysisCancelled: "Analyse ordinateur annulee.",
  },
  hi: {
    stockfishLoading:
      "Stockfish \u0932\u094b\u0921 \u0939\u094b \u0930\u0939\u093e \u0939\u0948...",
    eval: "\u090f\u0935\u093e\u0932",
    best: "\u0938\u0930\u094d\u0935\u0936\u094d\u0930\u0947\u0937\u094d\u0920",
    loadingShort:
      "\u0932\u094b\u0921 \u0939\u094b \u0930\u0939\u093e \u0939\u0948...",
    showAnalysis:
      "\u0935\u093f\u0936\u094d\u0932\u0947\u0937\u0923 \u0926\u093f\u0916\u093e\u090f\u0902",
    hideAnalysis:
      "\u0935\u093f\u0936\u094d\u0932\u0947\u0937\u0923 \u091b\u093f\u092a\u093e\u090f\u0902",
    runComputerAnalysis:
      "\u0915\u0902\u092a\u094d\u092f\u0942\u091f\u0930 \u0935\u093f\u0936\u094d\u0932\u0947\u0937\u0923 \u091a\u0932\u093e\u090f\u0902",
    cancel: "\u0930\u0926\u094d\u0926 \u0915\u0930\u0947\u0902",
    analysisComplete:
      "\u0915\u0902\u092a\u094d\u092f\u0942\u091f\u0930 \u0935\u093f\u0936\u094d\u0932\u0947\u0937\u0923 \u092a\u0942\u0930\u093e",
    dismiss: "\u092c\u0902\u0926",
    analyzingProgress: "\u0935\u093f\u0936\u094d\u0932\u0947\u0937\u0923",
    moveProgress: "\u091a\u093e\u0932",
    elapsed: "\u0938\u092e\u092f",
    eta: "\u092c\u091a\u093e",
    returnToMainline:
      "\u092e\u0947\u0928\u0932\u093e\u0907\u0928 \u092a\u0930 \u0932\u094c\u091f\u0947\u0902",
    noMovesYet:
      "\u0905\u092d\u0940 \u0915\u094b\u0908 \u091a\u093e\u0932 \u0928\u0939\u0940\u0902\u0964",
    rightClickToAnnotate:
      "\u0928\u094b\u091f \u0915\u0947 \u0932\u093f\u090f \u0930\u093e\u0907\u091f-\u0915\u094d\u0932\u093f\u0915 \u0915\u0930\u0947\u0902",
    first: "\u092a\u0939\u0932\u093e",
    prev: "\u092a\u093f\u091b\u0932\u093e",
    next: "\u0905\u0917\u0932\u093e",
    last: "\u0905\u0902\u0924\u093f\u092e",
    flipBoard: "\u092c\u094b\u0930\u094d\u0921 \u092a\u0932\u091f\u0947\u0902",
    computerAnalysisSummary:
      "\u0915\u0902\u092a\u094d\u092f\u0942\u091f\u0930 \u0935\u093f\u0936\u094d\u0932\u0947\u0937\u0923 \u0938\u093e\u0930",
    computerAnalysisSummaryHint:
      "\u0938\u092b\u0947\u0926 \u0914\u0930 \u0915\u093e\u0932\u0947 \u0915\u093e \u0938\u093e\u0930 \u0926\u0947\u0916\u0928\u0947 \u0915\u0947 \u0932\u093f\u090f \u0915\u0902\u092a\u094d\u092f\u0942\u091f\u0930 \u0935\u093f\u0936\u094d\u0932\u0947\u0937\u0923 \u091a\u0932\u093e\u090f\u0902\u0964",
    maiaPrediction: "Maia prediction",
    maiaPredictionSubtitle: "Current position ke human-likely moves.",
    maiaRating: "Rating",
    maiaInstallRequired: "Analysis board par predictions dekhne ke liye Maia-3 ek baar install karein.",
    maiaInstall: "Maia install karein",
    maiaInstalling: "Maia install ho raha hai...",
    maiaLoading: "Maia soch raha hai...",
    maiaOpeningUnavailable:
      "Maia-3 predictions first 10 plies me hidden hain, kyunki model post-opening positions ke liye trained hai.",
    maiaNoMoves: "Is position se koi legal move nahi hai.",
    maiaUnavailable: "Is position ke liye Maia prediction unavailable hai.",
    maiaRefresh: "Maia prediction refresh karein",
    maiaPromote: "Maia panel ko upar le jayein",
    maiaRestore: "Stockfish aur notation ko wapas upar le jayein",
    reset: "\u0930\u0940\u0938\u0947\u091f",
    addOrEditAnnotation:
      "\u0935\u0930\u094d\u0924\u092e\u093e\u0928 \u091a\u093e\u0932 \u092a\u0930 \u0928\u094b\u091f \u091c\u094b\u0921\u093c\u0947\u0902 \u092f\u093e \u0938\u0902\u092a\u093e\u0926\u093f\u0924 \u0915\u0930\u0947\u0902",
    goToMoveFirst:
      "\u092a\u0939\u0932\u0947 \u0915\u093f\u0938\u0940 \u091a\u093e\u0932 \u092a\u0930 \u091c\u093e\u090f\u0902",
    editAnnotation:
      "\u0928\u094b\u091f \u0938\u0902\u092a\u093e\u0926\u093f\u0924 \u0915\u0930\u0947\u0902",
    addAnnotation: "\u0928\u094b\u091f \u091c\u094b\u0921\u093c\u0947\u0902",
    saveAnalysis:
      "\u0935\u093f\u0936\u094d\u0932\u0947\u0937\u0923 \u0938\u0947\u0935 \u0915\u0930\u0947\u0902",
    showFenAndPgn: "FEN \u0914\u0930 PGN \u0926\u093f\u0916\u093e\u090f\u0902",
    hideFenAndPgn: "FEN \u0914\u0930 PGN \u091b\u093f\u092a\u093e\u090f\u0902",
    fen: "FEN",
    pgn: "PGN",
    applyFen: "FEN \u0932\u093e\u0917\u0942 \u0915\u0930\u0947\u0902",
    applyPgn: "PGN \u0932\u093e\u0917\u0942 \u0915\u0930\u0947\u0902",
    copyPgn: "PGN copy karein",
    copied: "Copy ho gaya",
    copyPgnFailed: "PGN copy nahi ho saka.",
    pgnImportedWithWarnings:
      "PGN warnings ke saath import hua. Kuch malformed variation branches skip kar diye gaye.",
    pgnImportHint:
      "PGN import mainline, comments aur nested variations ko support karta hai.",
    loadingSavedAnalysis:
      "\u0938\u0947\u0935 \u0915\u093f\u092f\u093e \u0939\u0941\u0906 \u0935\u093f\u0936\u094d\u0932\u0947\u0937\u0923 \u0932\u094b\u0921 \u0939\u094b \u0930\u0939\u093e \u0939\u0948...",
    annotation: "\u0928\u094b\u091f",
    annotationPlaceholder:
      "\u0907\u0938 \u091a\u093e\u0932 \u0915\u0947 \u0932\u093f\u090f \u0905\u092a\u0928\u093e \u0928\u094b\u091f \u0932\u093f\u0916\u0947\u0902...",
    delete: "\u0939\u091f\u093e\u090f\u0902",
    save: "\u0938\u0947\u0935 \u0915\u0930\u0947\u0902",
    accuracy: "\u090f\u0915\u094d\u092f\u0941\u0930\u0947\u0938\u0940",
    avgCpl: "\u0914\u0938\u0924 CPL",
    inaccuracy:
      "\u0907\u0928\u090f\u0915\u094d\u092f\u0941\u0930\u0947\u0938\u0940",
    mistake: "\u0917\u0932\u0924\u0940",
    blunder: "\u092c\u094d\u0932\u0902\u0921\u0930",
    noAnalyzedMovesForSide:
      "\u0907\u0938 \u0938\u093e\u0907\u0921 \u0915\u0947 \u0932\u093f\u090f \u0905\u092d\u0940 \u0915\u094b\u0908 \u090f\u0928\u093e\u0932\u093e\u0907\u091c\u094d\u0921 \u091a\u093e\u0932 \u0928\u0939\u0940\u0902 \u0939\u0948\u0964",
    white: "\u0938\u092b\u0947\u0926",
    black: "\u0915\u093e\u0932\u093e",
    savedAnalysisNotFound:
      "\u0938\u0947\u0935 \u0915\u093f\u092f\u093e \u0939\u0941\u0906 analysis \u0928\u0939\u0940\u0902 \u092e\u093f\u0932\u093e\u0964",
    savedAnalysisInvalidRootFen:
      "\u0938\u0947\u0935 \u0915\u093f\u090f \u0939\u0941\u090f analysis \u0915\u093e root FEN \u0905\u092e\u093e\u0928\u094d\u092f \u0939\u0948\u0964",
    failedToLoadSavedAnalysis:
      "\u0938\u0947\u0935 \u0915\u093f\u092f\u093e \u0939\u0941\u0906 analysis \u0932\u094b\u0921 \u0928\u0939\u0940\u0902 \u0939\u094b \u0938\u0915\u093e\u0964",
    moveFirstThenAnnotate:
      "\u092a\u0939\u0932\u0947 \u0916\u0947\u0932\u0940 \u0917\u0908 \u091a\u093e\u0932 \u092a\u0930 \u091c\u093e\u090f\u0902, \u092b\u093f\u0930 annotation \u091c\u094b\u0921\u093c\u0947\u0902\u0964",
    variationMoveInvalid:
      "\u092f\u0939 variation move \u0907\u0938 anchor position \u0938\u0947 \u0905\u092e\u093e\u0928\u094d\u092f \u0939\u0948\u0964",
    noMainlineMovesToAnalyze:
      "Analyze \u0915\u0930\u0928\u0947 \u0915\u0947 \u0932\u093f\u090f \u0915\u094b\u0908 mainline move \u0928\u0939\u0940\u0902 \u0939\u0948\u0964",
    computerAnalysisFailedTryAgain:
      "Computer analysis \u0935\u093f\u092b\u0932 \u0930\u0939\u093e\u0964 \u0915\u0943\u092a\u092f\u093e \u092b\u093f\u0930 \u092a\u094d\u0930\u092f\u093e\u0938 \u0915\u0930\u0947\u0902\u0964",
    fenEmpty: "FEN \u0916\u093e\u0932\u0940 \u0939\u0948\u0964",
    invalidFenCheckFormat:
      "FEN \u0905\u092e\u093e\u0928\u094d\u092f \u0939\u0948\u0964 \u0915\u0943\u092a\u092f\u093e format \u091c\u093e\u0901\u091a\u0947\u0902\u0964",
    analysisSavedSuccess:
      "Analysis \u0938\u092b\u0932\u0924\u093e\u092a\u0942\u0930\u094d\u0935\u0915 \u0938\u0947\u0935 \u0939\u0941\u0906\u0964 \u0907\u0938\u0947 sidebar \u092e\u0947\u0902 Analysis Board \u0915\u0947 \u0928\u0940\u091a\u0947 \u092a\u093e\u090f\u0901\u0964",
    analysisSaveFailed:
      "Analysis \u0915\u094b local \u092e\u0947\u0902 \u0938\u0947\u0935 \u0928\u0939\u0940\u0902 \u0915\u093f\u092f\u093e \u091c\u093e \u0938\u0915\u093e\u0964",
    pgnEmpty: "PGN \u0916\u093e\u0932\u0940 \u0939\u0948\u0964",
    pgnInvalidFenHeader:
      "PGN \u092e\u0947\u0902 \u0905\u092e\u093e\u0928\u094d\u092f FEN header \u0939\u0948\u0964",
    invalidPgnMainlineCommentsExpected:
      "PGN \u0905\u092e\u093e\u0928\u094d\u092f \u0939\u0948\u0964 Mainline \u0914\u0930 comments \u0905\u092a\u0947\u0915\u094d\u0937\u093f\u0924 \u0939\u0948\u0902\u0964",
    loadedLabel: "\u0932\u094b\u0921 \u0939\u0941\u0906",
    computerAnalysisCancelled:
      "Computer analysis \u0930\u0926\u094d\u0926 \u0915\u093f\u092f\u093e \u0917\u092f\u093e\u0964",
  },
};
function parsePvMoves(line: string): string[] {
  const match = line.match(/\spv\s+(.+)$/i);
  if (!match?.[1]) return [];
  return match[1]
    .trim()
    .split(/\s+/)
    .map((move) => move.toLowerCase())
    .filter((move) => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move));
}

function isSameCursor(a: CursorState, b: CursorState) {
  if (a.kind !== b.kind) return false;
  if (a.kind === "mainline" && b.kind === "mainline") {
    return a.ply === b.ply;
  }
  if (a.kind === "variation" && b.kind === "variation") {
    return (
      a.anchorPly === b.anchorPly && a.lineId === b.lineId && a.step === b.step
    );
  }
  return false;
}

function toMoveSoundType(move: Move): MoveSoundType {
  if (move.san.includes("+") || move.san.includes("#")) return "check";
  if (move.captured) return "capture";
  return "move";
}

function toMoveSoundTypeFromSan(san: string): MoveSoundType {
  if (san.includes("+") || san.includes("#")) return "check";
  if (san.includes("x")) return "capture";
  return "move";
}

function formatScore(scoreCp: number | null) {
  if (scoreCp === null) return "0.0";
  const rounded = Number((scoreCp / 100).toFixed(1));
  if (Object.is(rounded, -0) || rounded === 0) return "0.0";
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${rounded.toFixed(1)}`;
}

export function formatAnalysisScore(params: {
  scoreCp: number | null;
  mateIn: number | null;
  terminal: boolean;
}) {
  if (params.terminal) return "-";
  if (params.mateIn !== null) {
    return `#${Math.abs(params.mateIn)}`;
  }
  if (params.scoreCp === null) return "--";
  return formatScore(params.scoreCp);
}

function sanitizeComment(text: string): string {
  return text.replace(/[{}]/g, "").replace(/\s+/g, " ").trim();
}

function moveToUci(move: FullGameMove): string {
  const promotion = move.promotion ? move.promotion.toLowerCase() : "";
  return `${move.from}${move.to}${promotion}`.toLowerCase();
}

function maiaMoveSanFromFen(fen: string, uci: string): string {
  const parsed = uciToMove(uci);
  if (!parsed) return uci;
  const chess = new Chess();
  try {
    chess.load(fen);
    const move = chess.move({
      from: parsed.from,
      to: parsed.to,
      promotion: parsed.promotion,
    });
    return move?.san ?? uci;
  } catch {
    return uci;
  }
}

function formatMaiaInstallProgress(progress: Maia2InstallProgress | null): string | null {
  if (!progress) return null;
  if (progress.phase === "downloading-model" && progress.totalBytes) {
    const percent = Math.min(100, Math.round((progress.loadedBytes / progress.totalBytes) * 100));
    return `Installing Maia... ${percent}%`;
  }
  if (progress.phase === "checking") return "Checking Maia install...";
  if (progress.phase === "downloading-model") return "Downloading Maia model...";
  if (progress.phase === "caching-model") return "Caching Maia model...";
  if (progress.phase === "warming-runtime") return "Warming Maia runtime...";
  if (progress.phase === "verifying") return "Verifying Maia...";
  if (progress.phase === "ready") return "Maia is ready.";
  return null;
}

function plyCountFromFen(fen: string): number {
  const parts = fen.trim().split(/\s+/);
  const turn = parts[1] === "b" ? "b" : "w";
  const fullmove = Number.parseInt(parts[5] ?? "1", 10);
  const safeFullmove = Number.isFinite(fullmove) && fullmove > 0 ? fullmove : 1;
  return (safeFullmove - 1) * 2 + (turn === "b" ? 1 : 0);
}

function buildSnapshotTitle(moves: FullGameMove[]) {
  const first = moves[0]?.san;
  const second = moves[1]?.san;
  if (first && second) return `${first} ${second}`;
  if (first) return first;
  return "Analysis snapshot";
}

function positionTitle(study:Study,fen:string){
 const {cursor,mainlineMoves,variationGroups,headers}=study;
 const last=cursor.kind==="variation"?variationGroups[anchorKey(cursor.anchorPly)]?.lines.find(l=>l.id===cursor.lineId)?.moves[cursor.step-1]:mainlineMoves[cursor.ply-1];
 const title=headers.White&&headers.Black?headers.White.split(" ").at(-1)+" – "+headers.Black.split(" ").at(-1):buildSnapshotTitle(mainlineMoves);
 const black=turnFromFen(fen)==="w";
 return last?title+" · "+(Number(fen.split(" ")[5])-(black?1:0))+(black?"…":".")+last.san:title
}
function buildPvLineFromFen(
  fen: string,
  pvUci: string[],
  maxMoves: number,
): FullGameMove[] {
  const chess = new Chess();
  try {
    chess.load(fen);
  } catch {
    return [];
  }

  const moves: FullGameMove[] = [];
  for (let i = 0; i < pvUci.length && moves.length < maxMoves; i += 1) {
    const uci = pvUci[i];
    if (!uci) continue;
    const parsed = uciToMove(uci);
    if (!parsed) break;
    const applied = chess.move({
      from: parsed.from,
      to: parsed.to,
      promotion: parsed.promotion,
    });
    if (!applied) break;
    moves.push({
      san: applied.san,
      from: applied.from,
      to: applied.to,
      promotion: applied.promotion ?? null,
    });
  }
  return moves;
}

function cloneVariationGroups(
  source: Record<string, VariationGroup>,
): Record<string, VariationGroup> {
  const next: Record<string, VariationGroup> = {};
  Object.entries(source).forEach(([key, group]) => {
    next[key] = {
      anchorPly: group.anchorPly,
      lines: group.lines.map((line) => ({
        id: line.id,
        moves: line.moves.map((move) => ({ ...move })),
      })),
    };
  });
  return next;
}

function useStockfish() {
  const managerRef = useRef<ReturnType<
    typeof getGlobalStockfishManager
  > | null>(null);
  const isMountedRef = useRef(true);
  const activeSearchIdRef = useRef<string | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const manager = getGlobalStockfishManager("analysis");
    managerRef.current = manager;

    return () => {
      releaseGlobalStockfishManager("analysis");
      managerRef.current = null;
    };
  }, []);

  const analyze = useCallback(
    (
      fen: string,
      depth: number,
      movetimeMs: number,
      options?: {
        signal?: AbortSignal;
        onInfo?: (snapshot: AnalysisProgressSnapshot) => void;
        multiPv?: number;
      },
    ) => {
      const signal = options?.signal;
      const onInfo = options?.onInfo;
      const multiPv = Math.max(1, Math.min(5, Math.round(options?.multiPv ?? 3)));
      const legalMovesForFen = buildLegalUciSetForFen(fen);
      const requestMeta = createSearchRequestMeta({
        channel: "analysis",
        fen,
        mode: "interactive",
      });
      const diagnostics = createStockfishReliabilityDiagnostics();
      const enqueue = (): Promise<LiveAnalysisResult> =>
        new Promise((resolve) => {
          const manager = managerRef.current;
          const engine = manager?.getWorker() ?? null;
          if (!engine) {
            resolve({
              bestMoveUci: null,
              scoreCp: null,
              mateIn: null,
              depthReached: 0,
              multiPv: [],
              searchId: requestMeta.searchId,
              completionReason: "no_worker",
              ownerMatched: false,
              diagnostics: cloneStockfishReliabilityDiagnostics(diagnostics),
            });
            return;
          }
          if (signal?.aborted) {
            resolve({
              bestMoveUci: null,
              scoreCp: null,
              mateIn: null,
              depthReached: 0,
              multiPv: [],
              searchId: requestMeta.searchId,
              completionReason: "aborted",
              ownerMatched: true,
              diagnostics: cloneStockfishReliabilityDiagnostics(diagnostics),
            });
            return;
          }

          activeSearchIdRef.current = requestMeta.searchId;
          let latestScore: number | null = null;
          let latestMateIn: number | null = null;
          let latestDepth = 0;
          let sawCurrentFenInfo = false;
          const multiPvInfo = new Map<number, StockfishMultiPvLine>();
          let settled = false;
          let draining = false;
          const timeoutMs = resolveSearchTimeoutMs(movetimeMs);

          const cleanup = () => {
            engine.removeEventListener("message", handleMessage);
            clearTimeout(timeoutId);
            signal?.removeEventListener("abort", handleAbort);
            if (activeSearchIdRef.current === requestMeta.searchId) {
              activeSearchIdRef.current = null;
            }
          };

          const settle = (result: LiveAnalysisResult) => {
            if (settled) return;
            settled = true;
            cleanup();
            resolve(result);
          };

          const resolveSnapshot = (
            completionReason: StockfishCompletionReason,
            ownerMatched: boolean,
            bestMoveUci: string | null,
          ): LiveAnalysisResult => ({
            bestMoveUci: bestMoveUci ?? multiPvInfo.get(1)?.bestMoveUci ?? null,
            scoreCp: scoreToWhitePerspective(latestScore, fen),
            mateIn: mateToWhitePerspective(latestMateIn, fen),
            depthReached: latestDepth,
            multiPv: sortStockfishMultiPvLines([...multiPvInfo.values()]),
            searchId: requestMeta.searchId,
            completionReason,
            ownerMatched,
            diagnostics: cloneStockfishReliabilityDiagnostics(diagnostics),
          });

          const handleMessage = (event: MessageEvent) => {
            if (!isMountedRef.current) return;
            if (draining) return;
            if (activeSearchIdRef.current !== requestMeta.searchId) {
              incrementStockfishDiagnostic(diagnostics, "staleLineRejectCount");
              return;
            }
            const line = typeof event.data === "string" ? event.data : "";
            const parsedScore = parseEngineScoreLine(line);
            const lineMultiPv = parsedScore?.multiPv ?? 1;
            const isPrimaryPv = lineMultiPv === 1;
            const parsedPvMove = parsedScore?.pvFirstMoveUci ?? null;
            const scoreBelongsToFen =
              parsedScore !== null &&
              (legalMovesForFen.size === 0
                ? parsedPvMove === null
                : isUciLegalForFen(parsedPvMove, legalMovesForFen));
            if (parsedScore && !scoreBelongsToFen) {
              incrementStockfishDiagnostic(diagnostics, "staleLineRejectCount");
            }
            const score =
              scoreBelongsToFen && isPrimaryPv
                ? (parsedScore?.normalizedCp ?? null)
                : null;
            if (scoreBelongsToFen && parsedScore) {
              const scoreWhite = scoreToWhitePerspective(
                parsedScore.normalizedCp,
                fen,
              );
              multiPvInfo.set(lineMultiPv, {
                multipv: lineMultiPv,
                scoreCp: scoreWhite,
                mateIn:
                  parsedScore.source === "mate"
                    ? mateToWhitePerspective(parsedScore.mateIn, fen)
                    : null,
                bestMoveUci: parsedPvMove,
                pvUci: parsedScore.pvUci,
              });
            }
            if (scoreBelongsToFen && isPrimaryPv) {
              sawCurrentFenInfo = true;
              if (score !== null && parsedScore) {
                latestScore = score;
                if (parsedScore.source === "mate") {
                  latestMateIn = parsedScore.mateIn;
                } else if (latestMateIn !== null && Math.abs(score) < 1000) {
                  latestMateIn = null;
                }
              }
            }
            const parsedDepth = parsedScore?.depth ?? parseDepth(line);
            if (
              parsedDepth !== null &&
              parsedDepth > latestDepth &&
              scoreBelongsToFen &&
              // Wait for the last PV so we never mix rankings from two depths.
              lineMultiPv === Math.min(multiPv, legalMovesForFen.size || multiPv)
            ) {
              latestDepth = parsedDepth;
              const scoreWhite = scoreToWhitePerspective(latestScore, fen);
              const mateWhite = mateToWhitePerspective(latestMateIn, fen);
              if (scoreWhite !== null || mateWhite !== null) {
                onInfo?.({
                  depth: parsedDepth,
                  scoreCp: scoreWhite,
                  mateIn: mateWhite,
                  bestMoveUci: multiPvInfo.get(1)?.bestMoveUci ?? null,
                  multiPv: sortStockfishMultiPvLines([...multiPvInfo.values()]),
                });
              }
            }
            const bestMove = parseBestMove(line);
            if (bestMove) {
              if (
                !sawCurrentFenInfo ||
                !isUciLegalForFen(bestMove, legalMovesForFen)
              ) {
                incrementStockfishDiagnostic(
                  diagnostics,
                  "staleLineRejectCount",
                );
                return;
              }
              settle(resolveSnapshot("bestmove", true, bestMove));
            }
          };

          const handleAbort = () => {
            if (settled || draining) return;
            draining = true;
            void stopAndDrainStockfishSearch(engine, {
              mode: "interactive",
              diagnostics,
            }).finally(() => {
              settle(resolveSnapshot("aborted", true, null));
            });
          };

          const timeoutId = setTimeout(() => {
            if (settled || draining) return;
            draining = true;
            incrementStockfishDiagnostic(diagnostics, "timeoutFallbackCount");
            void stopAndDrainStockfishSearch(engine, {
              mode: "interactive",
              diagnostics,
            }).finally(() => {
              settle(resolveSnapshot("timeout", true, null));
            });
          }, timeoutMs);

          signal?.addEventListener("abort", handleAbort, { once: true });
          engine.addEventListener("message", handleMessage);
          engine.postMessage("setoption name UCI_LimitStrength value false");
          engine.postMessage("setoption name Skill Level value 20");
          engine.postMessage(`setoption name MultiPV value ${multiPv}`);
          engine.postMessage(`position fen ${fen}`);
          engine.postMessage(`go depth ${depth} movetime ${movetimeMs}`);
        });

      return enqueueGlobalStockfishTask(
        async () => {
          try {
            return await enqueue();
          } catch {
            incrementStockfishDiagnostic(diagnostics, "restartCount");
            managerRef.current?.restart();
            activeSearchIdRef.current = null;
            return {
              bestMoveUci: null,
              scoreCp: null,
              mateIn: null,
              depthReached: 0,
              multiPv: [],
              searchId: requestMeta.searchId,
              completionReason: "error",
              ownerMatched: false,
              diagnostics: cloneStockfishReliabilityDiagnostics(diagnostics),
            };
          }
        },
        {
          channel: "analysis",
          priority: "normal",
          requestMeta,
        },
      );
    },
    [],
  );

  const analyzeDeep = useCallback(
    (
      fen: string,
      params: {
        targetDepth: number;
        minThinkMs: number;
        safetyTimeoutMs: number;
        signal?: AbortSignal;
      },
    ) => {
      const signal = params.signal;
      const legalMovesForFen = buildLegalUciSetForFen(fen);
      const requestMeta = createSearchRequestMeta({
        channel: "analysis",
        fen,
        mode: "computer_review",
      });
      const diagnostics = createStockfishReliabilityDiagnostics();
      const enqueue = (): Promise<DeepAnalysisResult> =>
        new Promise((resolve) => {
          const manager = managerRef.current;
          const engine = manager?.getWorker() ?? null;
          if (!engine) {
            resolve({
              bestMoveUci: null,
              scoreCp: null,
              depthReached: 0,
              pvUci: [],
              elapsedMs: 0,
              searchId: requestMeta.searchId,
              completionReason: "no_worker",
              ownerMatched: false,
              diagnostics: cloneStockfishReliabilityDiagnostics(diagnostics),
            });
            return;
          }
          if (signal?.aborted) {
            resolve({
              bestMoveUci: null,
              scoreCp: null,
              depthReached: 0,
              pvUci: [],
              elapsedMs: 0,
              searchId: requestMeta.searchId,
              completionReason: "aborted",
              ownerMatched: true,
              diagnostics: cloneStockfishReliabilityDiagnostics(diagnostics),
            });
            return;
          }

          activeSearchIdRef.current = requestMeta.searchId;
          let completionReason: StockfishCompletionReason = "bestmove";
          let latestScore: number | null = null;
          let latestMateIn: number | null = null;
          let latestDepth = 0;
          let latestPv: string[] = [];
          let sawCurrentFenInfo = false;
          let settled = false;
          let stopRequested = false;
          let draining = false;
          const startedAt = Date.now();
          const safetyTimeoutMs = Math.max(
            1_000,
            Math.round(params.safetyTimeoutMs),
          );

          const cleanup = () => {
            engine.removeEventListener("message", handleMessage);
            clearTimeout(timeoutId);
            signal?.removeEventListener("abort", handleAbort);
            if (activeSearchIdRef.current === requestMeta.searchId) {
              activeSearchIdRef.current = null;
            }
          };

          const settle = (bestMoveOverride?: string | null) => {
            if (settled) return;
            settled = true;
            cleanup();
            resolve({
              bestMoveUci: bestMoveOverride ?? latestPv[0] ?? null,
              scoreCp: scoreToWhitePerspective(latestScore, fen),
              depthReached: latestDepth,
              pvUci: latestPv,
              elapsedMs: Date.now() - startedAt,
              searchId: requestMeta.searchId,
              completionReason,
              ownerMatched: true,
              diagnostics: cloneStockfishReliabilityDiagnostics(diagnostics),
            });
          };

          const requestStop = () => {
            if (stopRequested) return;
            stopRequested = true;
            try {
              engine.postMessage("stop");
            } catch {
              // ignore stop failures
            }
          };

          const maybeRequestStop = () => {
            if (shouldEarlyStopFromMate(latestMateIn, latestDepth)) {
              requestStop();
              return;
            }

            const elapsed = Date.now() - startedAt;
            if (
              latestDepth >= params.targetDepth &&
              elapsed >= params.minThinkMs
            ) {
              requestStop();
            }
          };

          const handleMessage = (event: MessageEvent) => {
            if (!isMountedRef.current) return;
            if (draining) return;
            if (activeSearchIdRef.current !== requestMeta.searchId) {
              incrementStockfishDiagnostic(diagnostics, "staleLineRejectCount");
              return;
            }
            const line = typeof event.data === "string" ? event.data : "";
            const parsedScore = parseEngineScoreLine(line);
            const lineMultiPv = parsedScore?.multiPv ?? 1;
            const isPrimaryPv = lineMultiPv === 1;
            const parsedPvMove = parsedScore?.pvFirstMoveUci ?? null;
            const scoreBelongsToFen =
              parsedScore !== null &&
              (legalMovesForFen.size === 0
                ? parsedPvMove === null
                : isUciLegalForFen(parsedPvMove, legalMovesForFen));
            if (parsedScore && !scoreBelongsToFen) {
              incrementStockfishDiagnostic(diagnostics, "staleLineRejectCount");
            }
            if (
              isPrimaryPv &&
              scoreBelongsToFen &&
              parsedScore?.normalizedCp !== null &&
              parsedScore?.normalizedCp !== undefined
            ) {
              sawCurrentFenInfo = true;
              latestScore = parsedScore.normalizedCp;
              if (parsedScore.source === "mate") {
                latestMateIn = parsedScore.mateIn;
              } else if (
                latestMateIn !== null &&
                Math.abs(parsedScore.normalizedCp) < 1000
              ) {
                latestMateIn = null;
              }
            }

            const pvMoves = parsePvMoves(line);
            const pvBelongsToFen =
              pvMoves.length > 0 &&
              legalMovesForFen.size > 0 &&
              isUciLegalForFen(pvMoves[0] ?? null, legalMovesForFen);

            const depth = parsedScore?.depth ?? parseDepth(line);
            if (
              depth !== null &&
              ((scoreBelongsToFen && isPrimaryPv) || pvBelongsToFen)
            ) {
              latestDepth = Math.max(latestDepth, depth);
            }

            if (pvBelongsToFen) {
              sawCurrentFenInfo = true;
              latestPv = pvMoves;
            }

            if (line.startsWith("info ")) {
              maybeRequestStop();
              return;
            }

            const bestMove = parseBestMove(line);
            if (bestMove) {
              if (
                !sawCurrentFenInfo ||
                !isUciLegalForFen(bestMove, legalMovesForFen)
              ) {
                incrementStockfishDiagnostic(
                  diagnostics,
                  "staleLineRejectCount",
                );
                return;
              }
              completionReason = "bestmove";
              settle(bestMove);
            }
          };

          const handleAbort = () => {
            if (settled || draining) return;
            draining = true;
            completionReason = "aborted";
            void stopAndDrainStockfishSearch(engine, {
              mode: "computer_review",
              diagnostics,
            }).finally(() => {
              settle();
            });
          };

          const timeoutId = setTimeout(() => {
            if (settled || draining) return;
            draining = true;
            completionReason = "timeout";
            incrementStockfishDiagnostic(diagnostics, "timeoutFallbackCount");
            void stopAndDrainStockfishSearch(engine, {
              mode: "computer_review",
              diagnostics,
            }).finally(() => {
              settle();
            });
          }, safetyTimeoutMs);

          signal?.addEventListener("abort", handleAbort, { once: true });
          engine.addEventListener("message", handleMessage);
          engine.postMessage("setoption name UCI_LimitStrength value false");
          engine.postMessage("setoption name Skill Level value 20");
          engine.postMessage("setoption name MultiPV value 1");
          engine.postMessage(`position fen ${fen}`);
          engine.postMessage("go infinite");
        });

      return enqueueGlobalStockfishTask(
        async () => {
          try {
            return await enqueue();
          } catch {
            incrementStockfishDiagnostic(diagnostics, "restartCount");
            managerRef.current?.restart();
            activeSearchIdRef.current = null;
            return {
              bestMoveUci: null,
              scoreCp: null,
              depthReached: 0,
              pvUci: [],
              elapsedMs: 0,
              searchId: requestMeta.searchId,
              completionReason: "error",
              ownerMatched: false,
              diagnostics: cloneStockfishReliabilityDiagnostics(diagnostics),
            };
          }
        },
        {
          channel: "analysis",
          priority: "normal",
          requestMeta,
        },
      );
    },
    [],
  );

  const requestReady = useCallback(() => {
    managerRef.current?.requestReady();
  }, []);

  return { analyze, analyzeDeep, requestReady };
}

export function AnalysisBoardClient({initial,retain,lessonPly,lessonEnd,book,reviewHeader,embeddedGround,meter,muted}:{embeddedGround?:React.RefObject<ChessgroundApi|null>;meter?:React.RefObject<HTMLDivElement|null>;muted?:boolean;reviewHeader?:(cursor:CursorState, jump:(target:CursorState)=>void)=>React.ReactNode;book?:{open:(text:string)=>boolean;controls:React.ReactNode;restore:(snapshot:AnalysisSnapshot)=>void};initial?:Study; retain?:(state:Study)=>void;lessonPly?:number;lessonEnd?:number}={}) {
  const { locale } = useUiLocale();
  const analysisText = useMemo(
    () => ANALYSIS_BOARD_COPY[locale] ?? ANALYSIS_BOARD_COPY.en,
    [locale],
  );
  const { analyze, analyzeDeep, requestReady } = useStockfish();
  const searchParams = useSearchParams();
  const snapshotId = initial?null:searchParams.get("snapshot");
  const newAnalysisKey = initial?null:searchParams.get("new");

  const [quickPlaySettings, setQuickPlaySettings] = useState<QuickPlaySettings>(
    defaultQuickPlaySettings,
  );
  const [analysisEngineSettings, setAnalysisEngineSettings] =
    useState<AnalysisEngineSettings>(defaultAnalysisEngineSettings);
  const [orientation, setOrientation] = useState<"white" | "black">(
    initial?.orientation ?? (defaultQuickPlaySettings.boardFlipped ? "black" : "white"),
  );

  const [rootFen, setRootFen] = useState(initial?.rootFen??START_FEN);
  const [mainlineMoves, setMainlineMoves] = useState<FullGameMove[]>(initial?.mainlineMoves??[]);
  const [variationGroups, setVariationGroups] = useState<
    Record<string, VariationGroup>
  >(initial?.variationGroups??{});
  const [annotations, setAnnotations] = useState<Record<string, string>>(initial?.annotations??{});
  const [cursor, setCursor] = useState<CursorState>(initial?.cursor??{
    kind: "mainline",
    ply: 0,
  });

  const [engineEnabled, setEngineEnabled] = useState(initial?.engineEnabled??false);
  const [analysisHasLoadedOnce, setAnalysisHasLoadedOnce] = useState(false);
  const [analysisSearchPending, setAnalysisSearchPending] = useState(false);
  const [analysisUnavailable, setAnalysisUnavailable] = useState(false);
  const [analysisRetryNonce, setAnalysisRetryNonce] = useState(0);
  const [analysisFrame, setAnalysisFrame] = useState<AnalysisFrame | null>(
    null,
  );
  const [analysisTargetDepth, setAnalysisTargetDepth] = useState(
    resolveInteractiveAnalysisBaselineDepth({
      preferredDepth: defaultAnalysisEngineSettings.depth,
      isMobileProfile: false,
    }),
  );
  const [analysisTargetDepthByFen, setAnalysisTargetDepthByFen] = useState<
    Record<string, number>
  >({});
  const [computerReviewByPly, setComputerReviewByPly] = useState<
    Record<string, ComputerReviewEntry>
  >({});
  const [computerReviewRunning, setComputerReviewRunning] = useState(false);
  const [isMobileAnalysisProfile, setIsMobileAnalysisProfile] =
    useState(false);
  const [timeOverride,setTimeOverride]=useState<number|null>(null);
  const [arrowOverride,setArrowOverride]=useState<boolean|null>(null);
  const [showBar,setShowBar]=useState(true);
  const showArrows=arrowOverride ?? quickPlaySettings.showBestMoveArrow;
  const [linesOverride,setLinesOverride]=useState<number|null>(null);
  const resolvedAnalysisEngineSettings = useMemo(()=>{
    const defaults=resolveAnalysisEngineSettings(analysisEngineSettings,isMobileAnalysisProfile);
    return {...defaults,moveTimeMs:timeOverride??defaults.moveTimeMs,multiPv:linesOverride??(initial && !isMobileAnalysisProfile?3:defaults.multiPv)};
  },[timeOverride,linesOverride,initial,analysisEngineSettings,isMobileAnalysisProfile]);
  const [computerReviewProgress, setComputerReviewProgress] =
    useState<ReviewProgress | null>(null);
  const [hideAnalysisCompleteBadge, setHideAnalysisCompleteBadge] =
    useState(false);
  const [promotionRequest, setPromotionRequest] =
    useState<PromotionRequestState | null>(null);
  const [maiaRating, setMaiaRating] = useState(1500);
  const [maiaPredictionStatus, setMaiaPredictionStatus] =
    useState<MaiaPredictionStatus>("idle");
  const [maiaPredictionMoves, setMaiaPredictionMoves] = useState<
    AnalysisBoardMaiaMove[]
  >([]);
  const [maiaPredictionError, setMaiaPredictionError] = useState<string | null>(
    null,
  );
  const [maiaInstallProgress, setMaiaInstallProgress] =
    useState<Maia2InstallProgress | null>(null);
  const [maiaRefreshNonce, setMaiaRefreshNonce] = useState(0);

  const [fenInput, setFenInput] = useState(rootFen);
  const [pgnInput, setPgnInput] = useState("");
  const [pgnHeaders, setPgnHeaders] = useState<Record<string, string>>(initial?.headers??{});
 const [saving,setSaving]=useState(false);
 const [saved,setSaved]=useState<Study|null>(null);
 const study=useMemo<Study>(()=>({rootFen,mainlineMoves,variationGroups,cursor,orientation,engineEnabled,annotations,headers:pgnHeaders,title:initial?.title??buildSnapshotTitle(mainlineMoves)}),[rootFen,mainlineMoves,variationGroups,cursor,orientation,engineEnabled,annotations,pgnHeaders,initial?.title]);
 useEffect(()=>{retain?.(study)},[study,retain]);
  const [pgnImportWarning, setPgnImportWarning] = useState<string | null>(null);
  const [pgnCopyStatus, setPgnCopyStatus] = useState<
    "idle" | "copied" | "error"
  >("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [loadingSnapshot, setLoadingSnapshot] = useState(false);
  const [annotationModalOpen, setAnnotationModalOpen] = useState(false);
  const [annotationDraft, setAnnotationDraft] = useState("");
  const [annotationTarget, setAnnotationTarget] = useState<string | null>(null);
  const [annotationModalPosition, setAnnotationModalPosition] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [fenPgnCollapsed, setFenPgnCollapsed] = useState(true);
  const [maiaPanelPromoted, setMaiaPanelPromoted] = useState(false);
  const [isResizeHandleViewportUp, setIsResizeHandleViewportUp] =
    useState(false);

  const boardShellRef = useRef<HTMLDivElement | null>(null);
  const boardRef = useRef<HTMLDivElement | null>(null);
  const notationScrollRef = useRef<HTMLDivElement | null>(null);
  const cgRef = useRef<ChessgroundApi | null>(null);
  const lastWheelStepAtRef = useRef(0);
  const suppressNextCursorSoundRef = useRef(false);
  const previousCursorRef = useRef<CursorState>({ kind: "mainline", ply: 0 });
  const audioRef = useRef<AudioContext | null>(null);
  const analysisScoreDisplayRef = useRef<AnalysisDisplayScoreSnapshot | null>(
    null,
  );
  const analysisCacheRef = useRef<LruCache<string, CachedAnalysis>>(
    new LruCache(200),
  );
  const previousSnapshotIdRef = useRef<string | null>(null);
  const previousNewAnalysisKeyRef = useRef<string | null>(null);
  const computerReviewCancelRef = useRef(false);
  const computerReviewAbortRef = useRef<AbortController | null>(null);
  const maiaPredictionTokenRef = useRef(0);
  const analysisEmptyRetryByFenRef = useRef<Record<string, number>>({});
  const analysisRetryTimeoutRef = useRef<number | null>(null);
  const computerReviewFenCacheRef = useRef<
    Map<
      string,
      Pick<
        DeepAnalysisResult,
        "bestMoveUci" | "scoreCp" | "depthReached" | "pvUci"
      >
    >
  >(new Map());
  const isMountedRef = useRef(true);
  const annotationDragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const evalBarLastPercentRef = useRef(50);
  const {
    boardShellStyle: resizableBoardShellStyle,
    showResizeHandle: showBoardResizeHandle,
    isResizing: isBoardResizing,
    onResizeHandlePointerDown: handleBoardResizePointerDown,
  } = useBoardResize({
    enabled: isResizeHandleViewportUp,
    boardElementRef: boardShellRef,
    workspace: true,
  });
  useChessgroundLayoutSync({ boardRef, cgRef });

  const mainlineFens = useMemo(() => {
    const chess = new Chess();
    try {
      chess.load(rootFen);
    } catch {
      return [START_FEN];
    }
    const fens = [chess.fen()];
    for (let i = 0; i < mainlineMoves.length; i += 1) {
      const move = mainlineMoves[i];
      if (!move) continue;
      const applied = chess.move({
        from: move.from,
        to: move.to,
        promotion: move.promotion ?? undefined,
      });
      if (!applied) break;
      fens.push(chess.fen());
    }
    return fens;
  }, [rootFen, mainlineMoves]);

  const resolveVariationLine = useCallback(
    (anchorPly: number, lineId: string): VariationLine | null => {
      return (
        variationGroups[anchorKey(anchorPly)]?.lines.find(
          (line) => line.id === lineId,
        ) ?? null
      );
    },
    [variationGroups],
  );

  const resolveFenFromCursor = useCallback(
    (target: CursorState): string => {
      if (target.kind === "mainline") {
        return (
          mainlineFens[target.ply] ??
          mainlineFens[mainlineFens.length - 1] ??
          rootFen
        );
      }

      const anchorFen = mainlineFens[target.anchorPly] ?? rootFen;
      const line = resolveVariationLine(target.anchorPly, target.lineId);
      if (!line) return anchorFen;

      const chess = new Chess();
      try {
        chess.load(anchorFen);
      } catch {
        return anchorFen;
      }

      const cappedStep = Math.min(Math.max(target.step, 0), line.moves.length);
      for (let i = 0; i < cappedStep; i += 1) {
        const move = line.moves[i];
        if (!move) continue;
        const applied = chess.move({
          from: move.from,
          to: move.to,
          promotion: move.promotion ?? undefined,
        });
        if (!applied) break;
      }
      return chess.fen();
    },
    [mainlineFens, rootFen, resolveVariationLine],
  );

  const getMoveAtCursor = useCallback(
    (target: CursorState): FullGameMove | null => {
      if (target.kind === "mainline") {
        if (target.ply <= 0) return null;
        return mainlineMoves[target.ply - 1] ?? null;
      }
      if (target.step <= 0) {
        if (target.anchorPly <= 0) return null;
        return mainlineMoves[target.anchorPly - 1] ?? null;
      }
      const line = resolveVariationLine(target.anchorPly, target.lineId);
      if (!line) return null;
      return line.moves[target.step - 1] ?? null;
    },
    [mainlineMoves, resolveVariationLine],
  );

  const currentFen = useMemo(
    () => resolveFenFromCursor(cursor),
    [resolveFenFromCursor, cursor],
  );
  const maiaHistory=useMemo(()=>{
    const at=cursor.kind==="mainline"?cursor.ply:cursor.anchorPly;
    const history=mainlineFens.slice(Math.max(0,at-7),at);
    if(cursor.kind==="variation"){
      for(let step=Math.max(0,cursor.step-7);step<cursor.step;step++)
        history.push(resolveFenFromCursor({...cursor,step}));
    }
    return history.slice(-7);
  },[cursor,mainlineFens,resolveFenFromCursor]);
  const currentFenRef = useRef(currentFen);
  const previousCurrentFenRef = useRef<string | null>(null);
  const staleScoreFallbackExpiresAtRef = useRef(0);

  useEffect(() => {
    if (currentFenRef.current !== currentFen) {
      previousCurrentFenRef.current = currentFenRef.current || null;
      currentFenRef.current = currentFen;
      staleScoreFallbackExpiresAtRef.current =
        performance.now() + ANALYSIS_TRANSITION_FALLBACK_MS;
      setAnalysisHasLoadedOnce(false);
      setAnalysisUnavailable(false);
    }
  }, [currentFen]);

  useEffect(() => {
    const token = maiaPredictionTokenRef.current + 1;
    maiaPredictionTokenRef.current = token;
    setMaiaPredictionError(null);

    if (isGameOverFen(currentFen)) {
      setMaiaPredictionMoves([]);
      setMaiaPredictionStatus("ready");
      return;
    }

    if (rootFen === START_FEN && plyCountFromFen(currentFen) <= 10) {
      setMaiaPredictionMoves([]);
      setMaiaPredictionStatus("opening_unavailable");
      return;
    }

    setMaiaPredictionStatus((previous) =>
      previous === "installing" ? previous : "checking",
    );

    const timeoutId = window.setTimeout(() => {
      void (async () => {
        try {
          const cached = await isMaia2BrowserModelCached();
          if (maiaPredictionTokenRef.current !== token) return;
          if (!cached) {
            setMaiaPredictionMoves([]);
            setMaiaPredictionStatus("install_required");
            return;
          }

          setMaiaPredictionStatus("loading");
          const prediction = await getMaia2BrowserEngine().predict({
            fen: currentFen,
            previous:maiaHistory,
            eloSelf: maiaRating,
            eloOppo: maiaRating,
          });
          if (maiaPredictionTokenRef.current !== token) return;
          setMaiaPredictionMoves(
            prediction.moves.slice(0, 5).map((move) => ({
              uci: move.uci,
              san: maiaMoveSanFromFen(currentFen, move.uci),
              probability: move.probability,
            })),
          );
          setMaiaPredictionStatus("ready");
        } catch (error) {
          if (maiaPredictionTokenRef.current !== token) return;
          setMaiaPredictionMoves([]);
          setMaiaPredictionError(
            error instanceof Error ? error.message : analysisText.maiaUnavailable,
          );
          setMaiaPredictionStatus("error");
        }
      })();
    }, MAIA_PREDICTION_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [analysisText.maiaUnavailable, currentFen, maiaHistory, maiaRating, maiaRefreshNonce, rootFen]);

  const handleInstallMaia = useCallback(async () => {
    const token = maiaPredictionTokenRef.current + 1;
    maiaPredictionTokenRef.current = token;
    setMaiaPredictionError(null);
    setMaiaInstallProgress(null);
    setMaiaPredictionStatus("installing");
    try {
      await installMaia2BrowserAssets((progress) => {
        if (maiaPredictionTokenRef.current !== token) return;
        setMaiaInstallProgress(progress);
      });
      if (maiaPredictionTokenRef.current !== token) return;
      setMaiaInstallProgress(null);
      setMaiaRefreshNonce((previous) => previous + 1);
    } catch (error) {
      if (maiaPredictionTokenRef.current !== token) return;
      setMaiaPredictionError(
        error instanceof Error ? error.message : analysisText.maiaUnavailable,
      );
      setMaiaPredictionStatus("error");
    }
  }, [analysisText.maiaUnavailable]);

  useEffect(() => {
    const liveFen = currentFenRef.current;
    if (!analysisFrame || analysisFrame.fen !== liveFen) return;
    const previous = analysisScoreDisplayRef.current;
    analysisScoreDisplayRef.current = {
      fen: liveFen,
      previousFen: previousCurrentFenRef.current,
      score:
        analysisFrame.scoreCp !== null && analysisFrame.scoreCp !== undefined
          ? analysisFrame.scoreCp
          : (previous?.score ?? null),
      depth: analysisFrame.depth ?? previous?.depth ?? null,
      mateIn:
        analysisFrame.mateIn !== null || analysisFrame.scoreCp !== null
          ? analysisFrame.mateIn
          : (previous?.mateIn ?? null),
      multiPv:
        analysisFrame.multiPv.length > 0
          ? analysisFrame.multiPv.slice(0, resolvedAnalysisEngineSettings.multiPv)
          : (previous?.multiPv ?? []).slice(0, resolvedAnalysisEngineSettings.multiPv),
    };
  }, [analysisFrame, currentFen, resolvedAnalysisEngineSettings.multiPv]);
  const analysisPositionTerminal = useMemo(
    () => isGameOverFen(currentFen),
    [currentFen],
  );

  const currentAnnotationTargetKey = useMemo(() => {
    if (cursor.kind === "mainline") {
      return cursor.ply > 0 ? mainAnnotationKey(cursor.ply) : null;
    }
    if(cursor.step>0){
      const moves=resolveVariationLine(cursor.anchorPly,cursor.lineId)?.moves.slice(0,cursor.step);
      const first=moves&&variationGroups[anchorKey(cursor.anchorPly)]?.lines.find(l=>moves.every((m,i)=>moveEquals(l.moves[i],m)));
      return variationAnnotationKey(first?.id??cursor.lineId,cursor.step)
    }
    return cursor.anchorPly > 0 ? mainAnnotationKey(cursor.anchorPly) : null;
  }, [cursor,resolveVariationLine,variationGroups]);

  const baselineDepthTarget = useMemo(
    () =>
      resolveInteractiveAnalysisBaselineDepth({
        preferredDepth: resolvedAnalysisEngineSettings.depth,
        isMobileProfile: isMobileAnalysisProfile,
      }),
    [isMobileAnalysisProfile, resolvedAnalysisEngineSettings.depth],
  );
  const analysisTargetDepthForCurrentFen = useMemo(() => {
    const override = analysisTargetDepthByFen[currentFen];
    return resolveInteractiveAnalysisTargetDepth({
      preferredDepth: resolvedAnalysisEngineSettings.depth,
      requestedDepth: analysisTargetDepth,
      overrideDepth: override,
      isMobileProfile: isMobileAnalysisProfile,
    });
  }, [
    analysisTargetDepth,
    analysisTargetDepthByFen,
    currentFen,
    isMobileAnalysisProfile,
    resolvedAnalysisEngineSettings.depth,
  ]);

  const currentLastMove = useMemo<[Key, Key] | undefined>(() => {
    if (cursor.kind === "mainline") {
      const prev = mainlineMoves[cursor.ply - 1];
      if (!prev) return undefined;
      return [prev.from as Key, prev.to as Key];
    }
    if (cursor.step <= 0) {
      const prev = mainlineMoves[cursor.anchorPly - 1];
      if (!prev) return undefined;
      return [prev.from as Key, prev.to as Key];
    }
    const line = resolveVariationLine(cursor.anchorPly, cursor.lineId);
    const prev = line?.moves[cursor.step - 1];
    if (!prev) return undefined;
    return [prev.from as Key, prev.to as Key];
  }, [cursor, mainlineMoves, resolveVariationLine]);

  const notationTree = useMemo<NotationTree>(
    () =>
      buildAnalysisBoardNotationTree({
        rootFen,
        mainlineMoves,
        variationGroups,
      }),
    [rootFen, mainlineMoves, variationGroups],
  );

  const exportedPgn = useMemo(
    () =>
      exportAnalysisBoardPgn({
        rootFen,
        mainlineMoves,
        variationGroups,
        annotations,
        headers: pgnHeaders,
      }),
    [rootFen, mainlineMoves, variationGroups, annotations, pgnHeaders],
  );

  useEffect(() => {
    setPgnInput(exportedPgn);
  }, [exportedPgn]);

  useEffect(() => {
    setPgnCopyStatus("idle");
  }, [pgnInput]);

  useEffect(() => {
    setFenInput(currentFen);
  }, [currentFen]);

  useEffect(() => {
    const sync = () => {
      const settings = readQuickPlaySettings();
      setQuickPlaySettings(settings);
      if(!initial && !snapshotId)setOrientation(settings.boardFlipped ? "black" : "white");
    };
    sync();
    window.addEventListener("quick-play-settings-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("quick-play-settings-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, [initial,snapshotId]);

  useEffect(() => {
    const sync = () => {
      setAnalysisEngineSettings(readAnalysisEngineSettings());
    };
    sync();
    window.addEventListener("analysis-engine-settings-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("analysis-engine-settings-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    setAnalysisTargetDepth((prev) =>
      prev < baselineDepthTarget ? baselineDepthTarget : prev,
    );
  }, [baselineDepthTarget]);

  useEffect(() => {
    const prevSnapshotId = previousSnapshotIdRef.current;
    const prevNewAnalysisKey = previousNewAnalysisKeyRef.current;
    const requestedNewBlankBoard =
      !snapshotId &&
      newAnalysisKey !== null &&
      newAnalysisKey !== prevNewAnalysisKey;

    if ((!snapshotId && prevSnapshotId) || requestedNewBlankBoard) {
      suppressNextCursorSoundRef.current = true;
      computerReviewCancelRef.current = true;
      computerReviewAbortRef.current?.abort();
      computerReviewAbortRef.current = null;
      setRootFen(START_FEN);
      setPgnHeaders({});
      setMainlineMoves([]);
      setVariationGroups({});
      setAnnotations({});
      setComputerReviewByPly({});
      computerReviewFenCacheRef.current.clear();
      setComputerReviewRunning(false);
      setComputerReviewProgress(null);
      setCursor({ kind: "mainline", ply: 0 });
      setOrientation(defaultQuickPlaySettings.boardFlipped ? "black" : "white");
      setEngineEnabled(false);
      setAnalysisTargetDepth(baselineDepthTarget);
      setAnalysisTargetDepthByFen({});
      setErrorMessage(null);
    }
    previousSnapshotIdRef.current = snapshotId;
    previousNewAnalysisKeyRef.current = newAnalysisKey;
  }, [baselineDepthTarget, newAnalysisKey, snapshotId]);

  useEffect(() => {
    if (!snapshotId) return;
    let cancelled = false;

    const loadSnapshot = async () => {
      computerReviewCancelRef.current = true;
      computerReviewAbortRef.current?.abort();
      computerReviewAbortRef.current = null;
      computerReviewFenCacheRef.current.clear();
      setComputerReviewRunning(false);
      setComputerReviewProgress(null);
      setLoadingSnapshot(true);
      setErrorMessage(null);
      try {
        const snapshot = await getAnalysisSnapshot(snapshotId);
        if (cancelled) return;
        if (!snapshot) {
          setErrorMessage(analysisText.savedAnalysisNotFound);
          return;
        }
        if(snapshot.variantStudy && book){book.restore(snapshot);return;}
        const rootFenCheck = validateFen(snapshot.rootFen);
        if (!rootFenCheck.ok) {
          setErrorMessage(analysisText.savedAnalysisInvalidRootFen);
          return;
        }

        setRootFen(rootFenCheck.value);
        setMainlineMoves(snapshot.mainlineMoves);
        setVariationGroups(snapshot.variationGroups);
        setAnnotations(snapshot.annotations);
        setComputerReviewByPly(snapshot.computerReviewByPly ?? {});
        const at=snapshot.cursor;
        const valid=at?.kind==="variation"?snapshot.variationGroups[anchorKey(at.anchorPly)]?.lines.some(l=>l.id===at.lineId && at.step>=1 && at.step<=l.moves.length):at?.kind==="mainline"&&at.ply>=0&&at.ply<=snapshot.mainlineMoves.length;
        setCursor(valid?at:{kind:"mainline",ply:0});
        setPgnHeaders(snapshot.headers??{});
        setOrientation(snapshot.orientation);
        setEngineEnabled(snapshot.engineEnabled);
        setAnalysisTargetDepth(
          Math.max(
            INTERACTIVE_ANALYSIS_DESKTOP_MIN_DEPTH,
            Math.min(
              INTERACTIVE_ANALYSIS_MAX_DEPTH,
              snapshot.analysisTargetDepth,
            ),
          ),
        );
        setAnalysisTargetDepthByFen({});
        setAnalysisEngineSettings((prev) => ({
          ...prev,
          profile: "custom",
          moveTimeMs: snapshot.analysisMoveTimeMs,
        }));
        suppressNextCursorSoundRef.current = true;
        setSaveMessage(`${analysisText.loadedLabel}: ${snapshot.title}`);
      } catch {
        if (!cancelled) {
          setErrorMessage(analysisText.failedToLoadSavedAnalysis);
        }
      } finally {
        if (!cancelled) {
          setLoadingSnapshot(false);
        }
      }
    };

    void loadSnapshot();
    return () => {
      cancelled = true;
    };
  }, [
    analysisText.failedToLoadSavedAnalysis,
    analysisText.loadedLabel,
    analysisText.savedAnalysisInvalidRootFen,
    book,
    analysisText.savedAnalysisNotFound,
    snapshotId,
  ]);

  useLayoutEffect(() => {
    if (typeof window === "undefined") return;
    const resizeHandleMedia = window.matchMedia("(min-width: 768px)");
    const mobileReviewMedia = window.matchMedia("(max-width: 900px)");
    const coarsePointerMedia = window.matchMedia("(pointer: coarse)");
    const sync = () => {
      setIsResizeHandleViewportUp(resizeHandleMedia.matches);
      setIsMobileAnalysisProfile(resolveIsMobileAnalysisProfile(window));
    };
    sync();

    const legacyResizeHandle = resizeHandleMedia as MediaQueryList & {
      addListener?: (listener: (event: MediaQueryListEvent) => void) => void;
      removeListener?: (listener: (event: MediaQueryListEvent) => void) => void;
    };
    const legacyMobileReview = mobileReviewMedia as MediaQueryList & {
      addListener?: (listener: (event: MediaQueryListEvent) => void) => void;
      removeListener?: (listener: (event: MediaQueryListEvent) => void) => void;
    };
    const legacyCoarsePointer = coarsePointerMedia as MediaQueryList & {
      addListener?: (listener: (event: MediaQueryListEvent) => void) => void;
      removeListener?: (listener: (event: MediaQueryListEvent) => void) => void;
    };

    if (
      typeof resizeHandleMedia.addEventListener === "function" &&
      typeof mobileReviewMedia.addEventListener === "function" &&
      typeof coarsePointerMedia.addEventListener === "function"
    ) {
      resizeHandleMedia.addEventListener("change", sync);
      mobileReviewMedia.addEventListener("change", sync);
      coarsePointerMedia.addEventListener("change", sync);
      return () => {
        resizeHandleMedia.removeEventListener("change", sync);
        mobileReviewMedia.removeEventListener("change", sync);
        coarsePointerMedia.removeEventListener("change", sync);
      };
    }

    legacyResizeHandle.addListener?.(sync);
    legacyMobileReview.addListener?.(sync);
    legacyCoarsePointer.addListener?.(sync);
    return () => {
      legacyResizeHandle.removeListener?.(sync);
      legacyMobileReview.removeListener?.(sync);
      legacyCoarsePointer.removeListener?.(sync);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handlePageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      requestReady();
      analysisScoreDisplayRef.current = null;
      setAnalysisHasLoadedOnce(false);
      setAnalysisUnavailable(false);
      setAnalysisFrame(null);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      requestReady();
    };
    window.addEventListener("pageshow", handlePageShow);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("pageshow", handlePageShow);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [requestReady]);



  useEffect(() => {
    if (!saveMessage) return;
    const timeoutId = window.setTimeout(() => setSaveMessage(null), 2600);
    return () => window.clearTimeout(timeoutId);
  }, [saveMessage]);

  useEffect(() => {
    startAudioUnlockTracking();
    const stopWarmup = warmAudioContextOnFirstGesture(audioRef);
    return () => {
      stopWarmup();
      closeUnlockedAudioContext(audioRef);
    };
  }, []);

  const ensureAudioContext = useCallback(() => {
    return getUnlockedAudioContext(audioRef);
  }, []);

  const playMoveSound = useCallback(
    (type: MoveSoundType) => {
      if(muted)return;
      try {
        const context = ensureAudioContext();
        if (!context) return;
        playChessMoveSound(context, type);
      } catch {
        // Best-effort UX only; ignore sound errors.
      }
    },
    [ensureAudioContext,muted],
  );

  const handleOpenAnnotationPrompt = useCallback(
    (key: string) => {
      setAnnotationTarget(key);
      setAnnotationDraft(annotations[key] ?? "");
      setAnnotationModalOpen(true);
      const initialX = Math.max(16, Math.floor(window.innerWidth / 2 - 280));
      const initialY = Math.max(16, Math.floor(window.innerHeight / 2 - 180));
      setAnnotationModalPosition({ x: initialX, y: initialY });
      setErrorMessage(null);
      setSaveMessage(null);
    },
    [annotations],
  );

  const handleOpenCurrentAnnotation = useCallback(() => {
    if (!currentAnnotationTargetKey) {
      setErrorMessage(analysisText.moveFirstThenAnnotate);
      return;
    }
    handleOpenAnnotationPrompt(currentAnnotationTargetKey);
  }, [
    analysisText.moveFirstThenAnnotate,
    currentAnnotationTargetKey,
    handleOpenAnnotationPrompt,
  ]);

  const handleSaveAnnotation = useCallback(() => {
    if (!annotationTarget) return;
    const normalized = sanitizeComment(annotationDraft);
    setAnnotations((prev) => {
      const updated = { ...prev };
      if (normalized) {
        updated[annotationTarget] = normalized;
      } else {
        delete updated[annotationTarget];
      }
      return updated;
    });
    setAnnotationModalOpen(false);
    setAnnotationTarget(null);
    setAnnotationDraft("");
    setAnnotationModalPosition(null);
    setErrorMessage(null);
  }, [annotationDraft, annotationTarget]);

  const handleDeleteAnnotation = useCallback(() => {
    if (!annotationTarget) return;
    setAnnotations((prev) => {
      if (!(annotationTarget in prev)) return prev;
      const updated = { ...prev };
      delete updated[annotationTarget];
      return updated;
    });
    setAnnotationModalOpen(false);
    setAnnotationTarget(null);
    setAnnotationDraft("");
    setAnnotationModalPosition(null);
    setErrorMessage(null);
  }, [annotationTarget]);

  const handleAnnotationHeaderPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!annotationModalPosition) return;
      if (event.button !== 0) return;
      annotationDragRef.current = {
        startX: event.clientX,
        startY: event.clientY,
        originX: annotationModalPosition.x,
        originY: annotationModalPosition.y,
      };
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    },
    [annotationModalPosition],
  );

  const handleAnnotationHeaderPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const drag = annotationDragRef.current;
      if (!drag) return;
      const nextX = drag.originX + (event.clientX - drag.startX);
      const nextY = drag.originY + (event.clientY - drag.startY);
      setAnnotationModalPosition({
        x: Math.max(8, nextX),
        y: Math.max(8, nextY),
      });
    },
    [],
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const handleAnnotationHeaderPointerUp = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      annotationDragRef.current = null;
      (event.currentTarget as HTMLElement).releasePointerCapture(
        event.pointerId,
      );
    },
    [],
  );

  const openMainlineMove = useCallback((ply: number) => {
    setCursor({ kind: "mainline", ply });
  }, []);

  const openVariationMove = useCallback(
    (anchorPly: number, lineId: string, step: number) => {
      setCursor({ kind: "variation", anchorPly, lineId, step });
    },
    [],
  );

  const handleBoardAfter = useCallback(
    (
      orig: Key,
      dest: Key,
      forcedPromotion?: PromotionPiece | null,
      moveOptions?: { ctrlKey?: boolean },
    ) => {
      setErrorMessage(null);
      const normalizedPromotion = normalizePromotionPiece(
        forcedPromotion ?? null,
      );
      const fenAtCursor = resolveFenFromCursor(cursor);
      const checkChess = new Chess();
      let needsPromotion = false;
      try {
        checkChess.load(fenAtCursor);
        needsPromotion = requiresPromotion(checkChess, orig, dest);
      } catch {
        return;
      }
      const promotionDecision = resolvePromotionDecision({
        explicitPromotion: normalizedPromotion,
        requiresPromotion: needsPromotion,
        autoQueenEnabled: quickPlaySettings.autoQueenPromotion,
        ctrlKey: Boolean(moveOptions?.ctrlKey),
      });
      if (promotionDecision.shouldPrompt) {
        setPromotionRequest({ from: orig, to: dest, cursor });
        return;
      }

      const moveFromCursor = (target: CursorState): Move | null => {
        const chess = new Chess();
        try {
          chess.load(resolveFenFromCursor(target));
        } catch {
          return null;
        }
        const move = chess.move({
          from: orig,
          to: dest,
          promotion: promotionDecision.promotion ?? "q",
        });
        return move ?? null;
      };

      const playedMove = moveFromCursor(cursor);
      if (!playedMove) return;
      setPromotionRequest(null);

      playMoveSound(toMoveSoundType(playedMove));
      suppressNextCursorSoundRef.current = true;

      const nextMove: FullGameMove = {
        san: playedMove.san,
        from: playedMove.from,
        to: playedMove.to,
        promotion: playedMove.promotion ?? null,
      };

      if (cursor.kind === "mainline") {
        const currentPly = cursor.ply;
        const expected = mainlineMoves[currentPly];

        if (moveEquals(expected, nextMove)) {
          setCursor({ kind: "mainline", ply: currentPly + 1 });
          return;
        }

        if (!expected && currentPly === mainlineMoves.length) {
          setComputerReviewByPly({});
          computerReviewFenCacheRef.current.clear();
          setMainlineMoves((prev) => [...prev, nextMove]);
          setCursor({ kind: "mainline", ply: currentPly + 1 });
          return;
        }

        const key = anchorKey(currentPly);
        const baseFen = mainlineFens[currentPly] ?? rootFen;
        const initialMoves: FullGameMove[] = [nextMove];
        if (!validateVariation(baseFen, toVariationMoves(initialMoves))) {
          setErrorMessage(analysisText.variationMoveInvalid);
          return;
        }
        const existingGroup = variationGroups[key] ?? {
          anchorPly: currentPly,
          lines: [],
        };
        const existingLine = existingGroup.lines.find((line) =>
          moveEquals(line.moves[0], nextMove),
        );
        const lineId =
          existingLine?.id ??
          createVariationLineId(key, toVariationMoves(initialMoves));

        setVariationGroups((prev) => {
          const group = prev[key] ?? { anchorPly: currentPly, lines: [] };
          if (existingLine) return prev;
          return {
            ...prev,
            [key]: {
              anchorPly: currentPly,
              lines: [...group.lines, { id: lineId, moves: initialMoves }],
            },
          };
        });
        setCursor({
          kind: "variation",
          anchorPly: currentPly,
          lineId,
          step: 1,
        });
        return;
      }

      const line = resolveVariationLine(cursor.anchorPly, cursor.lineId);
      if (!line) {
        setCursor({
          kind: "mainline",
          ply: Math.min(cursor.anchorPly, mainlineMoves.length),
        });
        return;
      }

      const expectedAtStep = line.moves[cursor.step];

      if (moveEquals(expectedAtStep, nextMove)) {
        setCursor({ ...cursor, step: cursor.step + 1 });
        return;
      }

      const key = anchorKey(cursor.anchorPly);
      const baseFen = mainlineFens[cursor.anchorPly] ?? rootFen;

      if (!expectedAtStep) {
        const nextMoves = [...line.moves, nextMove];
        if (!validateVariation(baseFen, toVariationMoves(nextMoves))) {
          setErrorMessage(analysisText.variationMoveInvalid);
          return;
        }
        const duplicate = variationGroups[key]?.lines.find(
          (candidate) =>
            candidate.id !== cursor.lineId &&
            areVariationSequencesEqual(
              toVariationMoves(candidate.moves.slice(0,nextMoves.length)),
              toVariationMoves(nextMoves),
            ),
        );
        if (duplicate) {
          setCursor({
            kind: "variation",
            anchorPly: cursor.anchorPly,
            lineId: duplicate.id,
            step: nextMoves.length,
          });
          return;
        }
        setVariationGroups((prev) => {
          const group = prev[key];
          if (!group) return prev;
          return {
            ...prev,
            [key]: {
              anchorPly: group.anchorPly,
              lines: group.lines.map((item) =>
                item.id === cursor.lineId
                  ? { ...item, moves: nextMoves }
                  : item,
              ),
            },
          };
        });
        setCursor({ ...cursor, step: cursor.step + 1 });
        return;
      }

      const prefix = line.moves.slice(0, cursor.step);
      const nextMoves = [...prefix, nextMove];
      if (!validateVariation(baseFen, toVariationMoves(nextMoves))) {
        setErrorMessage(analysisText.variationMoveInvalid);
        return;
      }
      const duplicate = variationGroups[key]?.lines.find((candidate) =>
        areVariationSequencesEqual(
          toVariationMoves(candidate.moves.slice(0,nextMoves.length)),
          toVariationMoves(nextMoves),
        ),
      );
      const newLineId =
        duplicate?.id ??
        createVariationLineId(key, toVariationMoves(nextMoves));
      const nextLine: VariationLine = {
        id: newLineId,
        moves: nextMoves,
      };

      if (!duplicate) {
        setVariationGroups((prev) => {
          const group = prev[key] ?? { anchorPly: cursor.anchorPly, lines: [] };
          return {
            ...prev,
            [key]: {
              anchorPly: cursor.anchorPly,
              lines: [...group.lines, nextLine],
            },
          };
        });
      }

      setCursor({
        kind: "variation",
        anchorPly: cursor.anchorPly,
        lineId: newLineId,
        step: cursor.step + 1,
      });
    },
    [
      cursor,
      resolveFenFromCursor,
      mainlineMoves,
      mainlineFens,
      rootFen,
      variationGroups,
      resolveVariationLine,
      playMoveSound,
      analysisText.variationMoveInvalid,
      quickPlaySettings.autoQueenPromotion,
    ],
  );

  const handlePromotionSelect = useCallback(
    (piece: PromotionPiece) => {
      if (!promotionRequest) return;
      const pending = promotionRequest;
      setPromotionRequest(null);
      setCursor(pending.cursor);
      handleBoardAfter(pending.from, pending.to, piece);
    },
    [handleBoardAfter, promotionRequest],
  );

  const handlePromotionCancel = useCallback(() => {
    setPromotionRequest(null);
  }, []);

  const updateBoardState = useCallback(() => {
    const cg = cgRef.current;
    if (!cg) return;

    const chess = new Chess();
    try {
      chess.load(currentFen);
    } catch {
      return;
    }

    cg.set({
      ...(cg.getFen()===currentFen.split(" ")[0]?{}:{fen:currentFen}),
      orientation,
      turnColor: chess.turn() === "w" ? "white" : "black",
      blockTouchScroll: true,
      trustAllEvents: false,
      drawable: STOCKFISH_BEST_MOVE_DRAWABLE,
      movable: {
        free: false,
        color: chess.turn() === "w" ? "white" : "black",
        dests: toDests(chess),
        showDests: true,
        events: {
          after: (orig, dest, metadata) =>
            handleBoardAfter(
              orig,
              dest,
              normalizePromotionPiece(
                (metadata as { promotion?: string } | undefined)?.promotion,
              ),
              {
                ctrlKey: Boolean(
                  (metadata as { ctrlKey?: boolean } | undefined)?.ctrlKey,
                ),
              },
            ),
        },
      },
      premovable: { enabled: false },
      draggable: {
        enabled: true,
        distance: 3,
        autoDistance: true,
        showGhost: true,
      },
      selectable: { enabled: true },
      lastMove: currentLastMove,
    });

    const importedShapes = studyComment(annotations[currentAnnotationTargetKey ?? "main:0"] ?? "").shapes;
    const displayBestMoveUci =
      analysisFrame && analysisFrame.fen === currentFen
        ? analysisFrame.bestMoveUci
        : null;

    if (
      engineEnabled &&
      showArrows &&
      displayBestMoveUci
    ) {
      const parsed = uciToMove(displayBestMoveUci);
      if (parsed) {
        const lines=analysisFrame?.multiPv??[];
        const suggestions=sortStockfishMultiPvLines(lines).slice(0,resolvedAnalysisEngineSettings.multiPv);
        const alternatives=suggestions.flatMap(line=>{
          const move=line.pvUci[0]&&uciToMove(line.pvUci[0]);
          if(!move || (move.from===parsed.from && move.to===parsed.to))return [];
          return [{orig:move.from as Key,dest:move.to as Key,brush:"stockfishAlternative"}];
        });
        cg.setAutoShapes([...importedShapes,...alternatives.slice(0,resolvedAnalysisEngineSettings.multiPv-1),{orig:parsed.from as Key,dest:parsed.to as Key,brush:STOCKFISH_BEST_MOVE_BRUSH}]);
        return;
      }
    }
    cg.setAutoShapes(importedShapes);
  }, [
    annotations,
    currentAnnotationTargetKey,
    currentFen,
    orientation,
    handleBoardAfter,
    currentLastMove,
    engineEnabled,
    showArrows,
    resolvedAnalysisEngineSettings.multiPv,
    analysisFrame,
  ]);

  useEffect(() => {
    if (embeddedGround) {
      cgRef.current = embeddedGround.current;
      return;
    }
    if (!boardRef.current || cgRef.current) return;

    const chess = new Chess();
    chess.load(currentFen);

    const config: ChessgroundConfig = {
      fen: currentFen,
      orientation,
      turnColor: chess.turn() === "w" ? "white" : "black",
      blockTouchScroll: true,
      trustAllEvents: false,
      drawable: STOCKFISH_BEST_MOVE_DRAWABLE,
      movable: {
        free: false,
        color: chess.turn() === "w" ? "white" : "black",
        dests: toDests(chess),
        showDests: true,
        events: {
          after: (orig, dest, metadata) =>
            handleBoardAfter(
              orig,
              dest,
              normalizePromotionPiece(
                (metadata as { promotion?: string } | undefined)?.promotion,
              ),
              {
                ctrlKey: Boolean(
                  (metadata as { ctrlKey?: boolean } | undefined)?.ctrlKey,
                ),
              },
            ),
        },
      },
      premovable: { enabled: false },
      draggable: {
        enabled: true,
        distance: 3,
        autoDistance: true,
        showGhost: true,
      },
      selectable: { enabled: true },
      highlight: { lastMove: true },
      coordinates: true,
    };

    cgRef.current = Chessground(boardRef.current, config);
  }, [currentFen, orientation, handleBoardAfter, embeddedGround]);

  useEffect(() => {
    if (!promotionRequest) updateBoardState();
  }, [updateBoardState,promotionRequest]);

  useEffect(() => {
    if (!engineEnabled) {
      evalBarLastPercentRef.current = 50;
      analysisScoreDisplayRef.current = null;
      setAnalysisHasLoadedOnce(false);
      setAnalysisSearchPending(false);
      setAnalysisUnavailable(false);
      setAnalysisFrame(null);
      return;
    }
    if (computerReviewRunning) return;
    if (analysisPositionTerminal) {
      if (resolveCheckmateEvalBarWhitePercent(currentFen) === null) {
        evalBarLastPercentRef.current = 50;
      }
      analysisScoreDisplayRef.current = null;
      setAnalysisHasLoadedOnce(false);
      setAnalysisSearchPending(false);
      setAnalysisUnavailable(false);
      setAnalysisFrame(null);
      return;
    }

    let cancelled = false;
    const abortController = new AbortController();
    if (analysisRetryTimeoutRef.current !== null) {
      window.clearTimeout(analysisRetryTimeoutRef.current);
      analysisRetryTimeoutRef.current = null;
    }
    setAnalysisSearchPending(true);
    setAnalysisUnavailable(false);

    (async () => {
      let producedUsableFrame = false;
      const commitAnalysisFrame = (incoming: AnalysisFrame) => {
        if (!hasUsableInteractiveAnalysisPayload({
          scoreCp: incoming.scoreCp,
          mateIn: incoming.mateIn,
          multiPv: incoming.multiPv,
        })) {
          return false;
        }
        producedUsableFrame = true;
        analysisEmptyRetryByFenRef.current[currentFen] = 0;
        setAnalysisHasLoadedOnce(true);
        setAnalysisFrame((previous) => {
          const nextFrame = keepDeeperFrame(previous, incoming);
          const liveFen = currentFenRef.current;
          if (nextFrame.fen === liveFen) {
            const previousSnapshot = analysisScoreDisplayRef.current;
            analysisScoreDisplayRef.current = {
              fen: liveFen,
              previousFen: previousCurrentFenRef.current,
              score:
                nextFrame.scoreCp !== null && nextFrame.scoreCp !== undefined
                  ? nextFrame.scoreCp
                  : (previousSnapshot?.score ?? null),
              depth: nextFrame.depth ?? previousSnapshot?.depth ?? null,
              mateIn:
                nextFrame.mateIn !== null || nextFrame.scoreCp !== null
                  ? nextFrame.mateIn
                  : (previousSnapshot?.mateIn ?? null),
              multiPv:
                nextFrame.multiPv.length > 0
                  ? nextFrame.multiPv.slice(0, resolvedAnalysisEngineSettings.multiPv)
                  : (previousSnapshot?.multiPv ?? []).slice(
                      0,
                      resolvedAnalysisEngineSettings.multiPv,
                    ),
            };
          }
          return nextFrame;
        });
        return true;
      };

      try {
        const moveTime = resolvedAnalysisEngineSettings.moveTimeMs;
        const analysisMultiPv = resolvedAnalysisEngineSettings.multiPv;
        const cacheKey = `${currentFen}|t${moveTime}|m${analysisMultiPv}`;
        let cached = analysisCacheRef.current.get(cacheKey);
        if (
          cached &&
          !hasUsableInteractiveAnalysisPayload({
            scoreCp: cached.scoreCp,
            mateIn: cached.mateIn,
            multiPv: cached.multiPv,
          })
        ) {
          analysisCacheRef.current.delete(cacheKey);
          cached = undefined;
        }
        if (!cached) {
          const persisted = readPersistedAnalysis(currentFen, moveTime);
          if (
            persisted && persisted.multiPv.length>=analysisMultiPv &&
            hasUsableInteractiveAnalysisPayload({
              scoreCp: persisted.scoreCp,
              mateIn: persisted.mateIn,
              multiPv: persisted.multiPv.slice(0, analysisMultiPv),
            })
          ) {
            cached = {
              scoreCp: persisted.scoreCp,
              mateIn: persisted.mateIn,
              bestMoveUci: persisted.bestMoveUci,
              depthReached: persisted.depthReached,
              targetDepth: persisted.targetDepth,
              multiPv: persisted.multiPv.slice(0, analysisMultiPv),
              updatedAt: persisted.updatedAt,
            };
            analysisCacheRef.current.set(cacheKey, cached);
          }
        }
        const targetDepth = analysisTargetDepthForCurrentFen;

        if (cached) {
          if (!isMountedRef.current || cancelled) return;
          commitAnalysisFrame({
            fen: currentFen,
            scoreCp: cached.scoreCp,
            mateIn: cached.mateIn ?? null,
            bestMoveUci: cached.bestMoveUci,
            bestMoveSan: bestMoveSanFromFen(currentFen, cached.bestMoveUci),
            depth: cached.depthReached,
            multiPv: cached.multiPv.slice(0, analysisMultiPv),
          });
          const persistedTargetDepth = Math.max(
            cached.depthReached,
            cached.targetDepth,
          );
          if (persistedTargetDepth > targetDepth) {
            setAnalysisTargetDepthByFen((prev) => {
              const nextTargetDepth = Math.min(
                INTERACTIVE_ANALYSIS_MAX_DEPTH,
                persistedTargetDepth,
              );
              if (prev[currentFen] === nextTargetDepth) return prev;
              return { ...prev, [currentFen]: nextTargetDepth };
            });
          }
        } else {
          if (!isMountedRef.current || cancelled) return;
          setAnalysisFrame(null);
        }

        let nextDepth = Math.max(8, (cached?.depthReached ?? 7) + 1);
        if (cached && cached.depthReached >= targetDepth) {
          return;
        }

        while (
          !cancelled &&
          !abortController.signal.aborted &&
          nextDepth <= targetDepth
        ) {
          const result = await analyze(currentFen, nextDepth, moveTime, {
            signal: abortController.signal,
            multiPv: analysisMultiPv,
            onInfo: (snapshot) => {
              if (cancelled || !isMountedRef.current) return;
              commitAnalysisFrame({
                fen: currentFen,
                scoreCp: snapshot.scoreCp,
                mateIn: snapshot.mateIn,
                bestMoveUci: snapshot.bestMoveUci,
                bestMoveSan: bestMoveSanFromFen(
                  currentFen,
                  snapshot.bestMoveUci,
                ),
                depth: snapshot.depth,
                multiPv: snapshot.multiPv.slice(0, analysisMultiPv),
              });
            },
          });
          if (cancelled || !isMountedRef.current) return;
          const resultFrame: AnalysisFrame = {
            fen: currentFen,
            scoreCp: result.scoreCp,
            mateIn: result.mateIn ?? null,
            bestMoveUci: result.bestMoveUci,
            bestMoveSan: bestMoveSanFromFen(currentFen, result.bestMoveUci),
            depth: Math.max(nextDepth, result.depthReached),
            multiPv: result.multiPv.slice(0, analysisMultiPv),
          };
          if (!commitAnalysisFrame(resultFrame)) {
            nextDepth += 1;
            continue;
          }

          analysisCacheRef.current.set(cacheKey, {
            scoreCp: result.scoreCp,
            mateIn: result.mateIn ?? null,
            bestMoveUci: result.bestMoveUci,
            depthReached:
              resultFrame.depth ?? Math.max(nextDepth, result.depthReached),
            targetDepth,
            multiPv: result.multiPv.slice(0, analysisMultiPv),
            updatedAt: Date.now(),
          });
          writePersistedAnalysis({
            fen: currentFen,
            movetimeMs: moveTime,
            scoreCp: result.scoreCp,
            mateIn: result.mateIn ?? null,
            bestMoveUci: result.bestMoveUci,
            depthReached:
              resultFrame.depth ?? Math.max(nextDepth, result.depthReached),
            targetDepth,
            multiPv: result.multiPv.slice(0, analysisMultiPv),
          });

          nextDepth += 1;
        }
      } finally {
        if (cancelled || !isMountedRef.current) return;
        setAnalysisSearchPending(false);
        if (producedUsableFrame) return;
        const previousAttempts =
          analysisEmptyRetryByFenRef.current[currentFen] ?? 0;
        const nextAttempts = previousAttempts + 1;
        analysisEmptyRetryByFenRef.current[currentFen] = nextAttempts;
        if (nextAttempts <= INTERACTIVE_ANALYSIS_EMPTY_RETRY_LIMIT) {
          requestReady();
          analysisRetryTimeoutRef.current = window.setTimeout(() => {
            analysisRetryTimeoutRef.current = null;
            setAnalysisRetryNonce((prev) => prev + 1);
          }, INTERACTIVE_ANALYSIS_EMPTY_RETRY_DELAY_MS);
          return;
        }
        setAnalysisUnavailable(true);
        setAnalysisHasLoadedOnce(true);
      }
    })();

    return () => {
      cancelled = true;
      abortController.abort();
      if (analysisRetryTimeoutRef.current !== null) {
        window.clearTimeout(analysisRetryTimeoutRef.current);
        analysisRetryTimeoutRef.current = null;
      }
    };
  }, [
    analysisTargetDepthForCurrentFen,
    analysisRetryNonce,
    analyze,
    computerReviewRunning,
    currentFen,
    engineEnabled,
    analysisPositionTerminal,
    resolvedAnalysisEngineSettings.moveTimeMs,
    resolvedAnalysisEngineSettings.multiPv,
    requestReady,
  ]);

  useEffect(() => {
    if (cursor.kind === "mainline") {
      if (cursor.ply > mainlineMoves.length) {
        setCursor({ kind: "mainline", ply: mainlineMoves.length });
      }
      return;
    }

    if (cursor.anchorPly > mainlineMoves.length) {
      setCursor({ kind: "mainline", ply: mainlineMoves.length });
      return;
    }

    const line = resolveVariationLine(cursor.anchorPly, cursor.lineId);
    if (!line) {
      setCursor({ kind: "mainline", ply: cursor.anchorPly });
      return;
    }

    if (cursor.step > line.moves.length) {
      setCursor({ ...cursor, step: line.moves.length });
    }
  }, [cursor, mainlineMoves.length, resolveVariationLine]);

  useEffect(() => {
    const prev = previousCursorRef.current;
    if (isSameCursor(prev, cursor)) return;

    const suppress = suppressNextCursorSoundRef.current;
    suppressNextCursorSoundRef.current = false;

    if (!suppress) {
      const move = getMoveAtCursor(cursor);
      if (move) {
        playMoveSound(toMoveSoundTypeFromSan(move.san));
      }
    }

    previousCursorRef.current = cursor;
  }, [cursor, getMoveAtCursor, playMoveSound]);

  const stepCursor = useCallback(
    (state: CursorState, direction: "prev" | "next"): CursorState => {
      if (direction === "prev") {
        if (state.kind === "mainline") {
          if (state.ply <= 0) return state;
          return { kind: "mainline", ply: state.ply - 1 };
        }
        if (state.step <= 1) {
          return { kind: "mainline", ply: state.anchorPly };
        }
        return { ...state, step: state.step - 1 };
      }

      if (state.kind === "mainline") {
        if (state.ply >= mainlineMoves.length) return state;
        return { kind: "mainline", ply: state.ply + 1 };
      }

      const line = resolveVariationLine(state.anchorPly, state.lineId);
      if (!line) {
        return { kind: "mainline", ply: state.anchorPly };
      }
      if (state.step >= line.moves.length){
        const continuation=variationGroups[anchorKey(state.anchorPly)]?.lines.find(candidate=>candidate.moves.length>state.step && line.moves.every((m,i)=>moveEquals(candidate.moves[i],m)));
        return continuation?{...state,lineId:continuation.id,step:state.step+1}:state;
      }
      return { ...state, step: state.step + 1 };
    },
    [mainlineMoves.length, resolveVariationLine,variationGroups],
  );

  const moveCursor = useCallback(
    (direction: "prev" | "next", steps = 1) => {
      setCursor((prev) => {
        let current = prev;
        for (let i = 0; i < steps; i += 1) {
          const next = stepCursor(current, direction);
          if (isSameCursor(current, next)) break;
          current = next;
        }
        return current;
      });
    },
    [stepCursor],
  );

  const handlePrev = useCallback(() => {
    moveCursor("prev", 1);
  }, [moveCursor]);

  const handleNext = useCallback(() => {
    moveCursor("next", 1);
  }, [moveCursor]);

  const handleJumpFirst = useCallback(() => {
    setCursor({ kind: "mainline", ply: 0 });
  }, []);

  const handleJumpLast = useCallback(() => {
    setCursor({ kind: "mainline", ply: mainlineMoves.length });
  }, [mainlineMoves.length]);

  const handleReturnToMainline = useCallback(() => {
    if (cursor.kind !== "variation") return;
    setCursor({ kind: "mainline", ply: cursor.anchorPly });
  }, [cursor]);

  const handleCancelComputerReview = useCallback(() => {
    computerReviewCancelRef.current = true;
    computerReviewAbortRef.current?.abort();
  }, []);

  const handleRunComputerReview = useCallback(async () => {
    if (computerReviewRunning) return;
    if (mainlineMoves.length === 0 || mainlineFens.length < 2) {
      setErrorMessage(analysisText.noMainlineMovesToAnalyze);
      return;
    }

    setErrorMessage(null);
    setSaveMessage(null);
    setHideAnalysisCompleteBadge(false);
    computerReviewCancelRef.current = false;
    const abortController = new AbortController();
    computerReviewAbortRef.current = abortController;
    const reviewTargetDepth = resolvedAnalysisEngineSettings.computerReviewDepth;
    const reviewTimeoutMs = resolvedAnalysisEngineSettings.computerReviewTimeoutMs;

    const startedAt = Date.now();
    const total = mainlineFens.length;
    setComputerReviewRunning(true);
    setComputerReviewProgress({
      total,
      completed: 0,
      currentPly: 0,
      startedAt,
      etaMs: null,
    });

    try {
      const analyses: Array<{
        bestMoveUci: string | null;
        scoreCp: number | null;
        depthReached: number;
        pvUci: string[];
      }> = Array.from({ length: total }, () => ({
        bestMoveUci: null,
        scoreCp: null,
        depthReached: 0,
        pvUci: [],
      }));

      for (let i = 0; i < total; i += 1) {
        if (computerReviewCancelRef.current) {
          setSaveMessage(analysisText.computerAnalysisCancelled);
          return;
        }

        const elapsedBefore = Date.now() - startedAt;
        const etaBefore =
          i === 0
            ? null
            : Math.max(0, Math.round((elapsedBefore / i) * (total - i)));
        setComputerReviewProgress({
          total,
          completed: i,
          currentPly: Math.max(0, i),
          startedAt,
          etaMs: etaBefore,
        });

        const fen = mainlineFens[i] ?? START_FEN;
        const cached = computerReviewFenCacheRef.current.get(fen);
        if (cached && cached.depthReached >= reviewTargetDepth) {
          analyses[i] = {
            bestMoveUci: cached.bestMoveUci?.toLowerCase() ?? null,
            scoreCp: cached.scoreCp ?? null,
            depthReached: cached.depthReached,
            pvUci: cached.pvUci.map((move) => move.toLowerCase()),
          };
        } else {
          const result = await analyzeDeep(fen, {
            targetDepth: reviewTargetDepth,
            minThinkMs: COMPUTER_REVIEW_MIN_THINK_MS,
            safetyTimeoutMs: reviewTimeoutMs,
            signal: abortController.signal,
          });
          analyses[i] = {
            bestMoveUci: result.bestMoveUci?.toLowerCase() ?? null,
            scoreCp: result.scoreCp ?? null,
            depthReached: result.depthReached,
            pvUci: result.pvUci.map((move) => move.toLowerCase()),
          };
          computerReviewFenCacheRef.current.set(fen, {
            bestMoveUci: analyses[i].bestMoveUci,
            scoreCp: analyses[i].scoreCp,
            depthReached: analyses[i].depthReached,
            pvUci: analyses[i].pvUci,
          });
        }

        if (computerReviewCancelRef.current) {
          setSaveMessage(analysisText.computerAnalysisCancelled);
          return;
        }

        const elapsedAfter = Date.now() - startedAt;
        const completed = i + 1;
        const etaAfter =
          completed >= total
            ? 0
            : Math.max(
                0,
                Math.round((elapsedAfter / completed) * (total - completed)),
              );
        setComputerReviewProgress({
          total,
          completed,
          currentPly: Math.min(completed, mainlineMoves.length),
          startedAt,
          etaMs: etaAfter,
        });

        // Yield control between plies so high-priority gameplay tasks can run.
        await new Promise<void>((resolveYield) => {
          window.setTimeout(() => resolveYield(), 0);
        });
      }

      if (computerReviewCancelRef.current) {
        setSaveMessage(analysisText.computerAnalysisCancelled);
        return;
      }

      const nextReviewByPly: Record<string, ComputerReviewEntry> = {};
      const nextVariationGroups = cloneVariationGroups(variationGroups);
      const nextAnnotations = { ...annotations };

      let inaccuracyCount = 0;
      let mistakeCount = 0;
      let blunderCount = 0;

      for (let ply = 1; ply <= mainlineMoves.length; ply += 1) {
        const before = analyses[ply - 1];
        const after = analyses[ply];
        const move = mainlineMoves[ply - 1];
        if (!before || !after || !move) continue;

        const fenBefore = mainlineFens[ply - 1] ?? rootFen;
        const moverTurn = turnFromFen(fenBefore);
        const moverPerspective = (score: number | null) => {
          if (score === null) return null;
          return moverTurn === "w" ? score : -score;
        };

        const bestBefore = moverPerspective(before.scoreCp);
        const afterScore = moverPerspective(after.scoreCp);
        const cpLoss =
          bestBefore === null || afterScore === null
            ? 0
            : Math.max(0, bestBefore - afterScore);
        const winBefore =
          bestBefore === null ? 50 : computeWinPercentFromCp(bestBefore);
        const winAfter =
          afterScore === null ? 50 : computeWinPercentFromCp(afterScore);
        const winDrop =
          bestBefore === null || afterScore === null
            ? 0
            : Math.max(0, winBefore - winAfter);
        const moveAccuracy = computeMoveAccuracy(winBefore, winAfter);
        const precisionWeight = computePrecisionWeight(cpLoss);

        const playedUci = moveToUci(move);
        const bestMoveUci = before.bestMoveUci?.toLowerCase() ?? null;
        const isBest = bestMoveUci !== null && playedUci === bestMoveUci;
        const label = classifyAnalysisBoardComputerReviewLabel({
          isBest,
          winDrop,
        });
        const bestMoveSan = bestMoveSanFromFen(fenBefore, bestMoveUci);

        nextReviewByPly[String(ply)] = {
          ply,
          label,
          cpLoss: Number(cpLoss.toFixed(1)),
          winDrop: Number(winDrop.toFixed(1)),
          moveAccuracy,
          winPercentBefore: Number(winBefore.toFixed(1)),
          winPercentAfter: Number(winAfter.toFixed(1)),
          precisionWeight,
          bestMoveUci,
          bestMoveSan,
          depthBefore: before.depthReached,
          depthAfter: after.depthReached,
          source: "computer_v1",
        };

        const anchorPly = ply - 1;
        const lineId = `ca_best_${ply}`;
        const annotationKey = mainAnnotationKey(ply);
        const anchor = anchorKey(anchorPly);

        if (isAnalysisBoardBadReviewLabel(label)) {
          if (label === "inaccuracy") inaccuracyCount += 1;
          if (label === "mistake") mistakeCount += 1;
          if (label === "blunder") blunderCount += 1;

          const pvMoves = buildPvLineFromFen(
            fenBefore,
            before.pvUci,
            COMPUTER_REVIEW_PV_LIMIT,
          );
          const existingGroup = nextVariationGroups[anchor] ?? {
            anchorPly,
            lines: [],
          };
          const filteredLines = existingGroup.lines.filter(
            (line) => line.id !== lineId,
          );
          const nextLines =
            pvMoves.length > 0
              ? [...filteredLines, { id: lineId, moves: pvMoves }]
              : filteredLines;
          if (nextLines.length > 0) {
            nextVariationGroups[anchor] = {
              anchorPly,
              lines: nextLines,
            };
          } else {
            delete nextVariationGroups[anchor];
          }

          const computerText = buildAnalysisBoardComputerAnnotation({
            rootFen,
            ply,
            label,
            bestMoveSan,
          });
          const merged = sanitizeComment(
            mergeAnalysisBoardComputerAnnotation(
              nextAnnotations[annotationKey],
              computerText,
            ),
          );
          if (merged) {
            nextAnnotations[annotationKey] = merged;
          } else {
            delete nextAnnotations[annotationKey];
          }
          continue;
        }

        const group = nextVariationGroups[anchor];
        if (group) {
          const lines = group.lines.filter((line) => line.id !== lineId);
          if (lines.length > 0) {
            nextVariationGroups[anchor] = { anchorPly: group.anchorPly, lines };
          } else {
            delete nextVariationGroups[anchor];
          }
        }

        const existing = nextAnnotations[annotationKey];
        if (existing !== undefined) {
          const stripped = sanitizeComment(
            stripAnalysisBoardComputerAnnotation(existing),
          );
          if (stripped) {
            nextAnnotations[annotationKey] = stripped;
          } else {
            delete nextAnnotations[annotationKey];
          }
        }
      }

      if (computerReviewCancelRef.current) {
        setSaveMessage(analysisText.computerAnalysisCancelled);
        return;
      }

      setComputerReviewByPly(nextReviewByPly);
      setVariationGroups(nextVariationGroups);
      setAnnotations(nextAnnotations);
      setSaveMessage(
        `${analysisText.analysisComplete}: ${inaccuracyCount} ${analysisText.inaccuracy.toLowerCase()}, ${mistakeCount} ${analysisText.mistake.toLowerCase()}, ${blunderCount} ${analysisText.blunder.toLowerCase()}.`,
      );
    } catch {
      setErrorMessage(analysisText.computerAnalysisFailedTryAgain);
    } finally {
      computerReviewAbortRef.current = null;
      setComputerReviewRunning(false);
      setComputerReviewProgress(null);
      computerReviewCancelRef.current = false;
    }
  }, [
    analyzeDeep,
    analysisText,
    annotations,
    computerReviewRunning,
    mainlineFens,
    mainlineMoves,
    resolvedAnalysisEngineSettings.computerReviewDepth,
    resolvedAnalysisEngineSettings.computerReviewTimeoutMs,
    rootFen,
    variationGroups,
  ]);
  // Kept for saved-analysis compatibility and possible local debugging; the public UI now uses Maia.
  void handleRunComputerReview;

  const handleApplyFen = useCallback(() => {
    const value = fenInput.trim() && analysisFenInput(fenInput);
    if (!value) {
      setErrorMessage(analysisText.fenEmpty);
      return;
    }

    const parsedFen = validateFen(value);
    if (!parsedFen.ok) {
      setErrorMessage(analysisText.invalidFenCheckFormat);
      return;
    }

    const chess = new Chess();
    if (!safeLoadFen(chess, parsedFen.value)) {
      setErrorMessage(analysisText.invalidFenCheckFormat);
      return;
    }

    computerReviewCancelRef.current = true;
    computerReviewAbortRef.current?.abort();
    computerReviewAbortRef.current = null;
    setComputerReviewRunning(false);
    setComputerReviewProgress(null);
    setRootFen(chess.fen());
    setFenInput(chess.fen());
    setPgnHeaders({});
    setMainlineMoves([]);
    setVariationGroups({});
    setAnnotations({});
    setComputerReviewByPly({});
    computerReviewFenCacheRef.current.clear();
    setPromotionRequest(null);
    suppressNextCursorSoundRef.current = true;
    setCursor({ kind: "mainline", ply: 0 });
    setPgnImportWarning(null);
    setPgnCopyStatus("idle");
    setErrorMessage(null);
  }, [analysisText.fenEmpty, analysisText.invalidFenCheckFormat, fenInput]);

  const handleResetBoard = useCallback(() => {
    computerReviewCancelRef.current = true;
    computerReviewAbortRef.current?.abort();
    computerReviewAbortRef.current = null;
    setComputerReviewRunning(false);
    setComputerReviewProgress(null);
    suppressNextCursorSoundRef.current = true;
    setRootFen(START_FEN);
    setPgnHeaders({});
    setMainlineMoves([]);
    setVariationGroups({});
    setAnnotations({});
    setComputerReviewByPly({});
    computerReviewFenCacheRef.current.clear();
    setPromotionRequest(null);
    setCursor({ kind: "mainline", ply: 0 });
    setPgnImportWarning(null);
    setPgnCopyStatus("idle");
    setErrorMessage(null);
  }, []);

  const handleSaveAnalysis = useCallback(async () => {
    const now = Date.now();
    setSaving(true);
    const snapshot: AnalysisSnapshot = {
      id: makeSnapshotId(),
      title:positionTitle(study,currentFen),
      headers:pgnHeaders,
      createdAt: now,
      updatedAt: now,
      rootFen,
      mainlineMoves,
      variationGroups,
      annotations,
      cursor,
      orientation,
      engineEnabled,
      analysisTargetDepth,
      analysisMoveTimeMs: resolvedAnalysisEngineSettings.moveTimeMs,
      computerReviewVersion: 1,
      computerReviewByPly,
    };

    try {
      await saveAnalysisSnapshot(snapshot);setSaved(study);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("analysis-snapshots-updated"));
      }
      setSaveMessage(analysisText.analysisSavedSuccess);
      setErrorMessage(null);
    } catch {
      setErrorMessage(analysisText.analysisSaveFailed);
    }finally{setSaving(false)}
  }, [study,currentFen,pgnHeaders,
    analysisText.analysisSaveFailed,
    analysisText.analysisSavedSuccess,
    analysisTargetDepth,
    annotations,
    cursor,
    engineEnabled,
    mainlineMoves,
    orientation,
    resolvedAnalysisEngineSettings.moveTimeMs,
    rootFen,
    variationGroups,
    computerReviewByPly,
  ]);

  const handleApplyPgn = useCallback(() => {
    const value = normalizePgnForImport(pgnInput);
    if (!value) {
      setPgnImportWarning(null);
      setErrorMessage(analysisText.pgnEmpty);
      return;
    }

    try { if (book?.open(value)) return; } catch(error) {setErrorMessage(error instanceof Error ? error.message : "Could not read the file.");return;}
    const headers=extractPgnHeaders(value);
    if(headers.Variant && !/^(?:standard|chess|from position|normal|classical)$/i.test(headers.Variant)){
      setErrorMessage("This board supports standard chess only.");
      return;
    }
    const parsedRootFen = analysisFenInput(extractRootFenFromPgn(value, START_FEN));
    const parsedFen = validateFen(parsedRootFen);
    if (!parsedFen.ok) {
      setPgnImportWarning(null);
      setErrorMessage(analysisText.pgnInvalidFenHeader);
      return;
    }
    const root = new Chess();
    if (!safeLoadFen(root, parsedFen.value)) {
      setPgnImportWarning(null);
      setErrorMessage(analysisText.pgnInvalidFenHeader);
      return;
    }

    let imported: ReturnType<typeof importAnalysisBoardPgn>;
    try {
      imported = importAnalysisBoardPgn({
        pgnText: value,
        rootFen: root.fen(),
      });
    } catch {
      setPgnImportWarning(null);
      setErrorMessage(analysisText.invalidPgnMainlineCommentsExpected);
      return;
    }

    const importedMoves = imported.mainlineMoves;
    if (!importedMoves.length && !headers.FEN) {
      setErrorMessage("No playable moves found. Paste one game or a position with a FEN header.");
      return;
    }

    computerReviewCancelRef.current = true;
    computerReviewAbortRef.current?.abort();
    computerReviewAbortRef.current = null;
    setComputerReviewRunning(false);
    setComputerReviewProgress(null);
    setRootFen(root.fen());
    setPgnHeaders(imported.result ? {...headers, Result:imported.result} : headers);
    setMainlineMoves(importedMoves);
    setVariationGroups(imported.variationGroups);
    setAnnotations(imported.annotations);
    setComputerReviewByPly({});
    computerReviewFenCacheRef.current.clear();
    setPromotionRequest(null);
    suppressNextCursorSoundRef.current = true;
    setCursor({ kind: "mainline", ply: importedMoves.length });
    setPgnCopyStatus("idle");
    if (imported.warnings.length > 0) {
      setPgnImportWarning(analysisText.pgnImportedWithWarnings);
    } else {
      setPgnImportWarning(null);
    }
    setErrorMessage(null);
  }, [
    book,
    analysisText.invalidPgnMainlineCommentsExpected,
    analysisText.pgnEmpty,
    analysisText.pgnImportedWithWarnings,
    analysisText.pgnInvalidFenHeader,
    pgnInput,
  ]);

  const handleCopyPgn = useCallback(async () => {
    const value = pgnInput.trim();
    if (!value) {
      setPgnCopyStatus("error");
      setErrorMessage(analysisText.pgnEmpty);
      return;
    }
    if (
      typeof navigator === "undefined" ||
      !navigator.clipboard ||
      typeof navigator.clipboard.writeText !== "function"
    ) {
      setPgnCopyStatus("error");
      setErrorMessage(analysisText.copyPgnFailed);
      return;
    }

    try {
      await navigator.clipboard.writeText(value);
      setPgnCopyStatus("copied");
      setErrorMessage(null);
    } catch {
      setPgnCopyStatus("error");
      setErrorMessage(analysisText.copyPgnFailed);
    }
  }, [analysisText.copyPgnFailed, analysisText.pgnEmpty, pgnInput]);

  const canPrev = useMemo(() => {
    return !isSameCursor(cursor, stepCursor(cursor, "prev"));
  }, [cursor, stepCursor]);

  const canNext = useMemo(() => {
    return !isSameCursor(cursor, stepCursor(cursor, "next"));
  }, [cursor, stepCursor]);

  const canJumpFirst = useMemo(() => {
    return cursor.kind !== "mainline" || cursor.ply !== 0;
  }, [cursor]);

  const canJumpLast = useMemo(() => {
    return cursor.kind !== "mainline" || cursor.ply !== mainlineMoves.length;
  }, [cursor, mainlineMoves.length]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (promotionRequest) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']"))
        return;

      const isNextKey =
        event.key === "ArrowRight" ||
        event.key === ">" ||
        (event.key === "." && event.shiftKey);
      const isPrevKey =
        event.key === "ArrowLeft" ||
        event.key === "<" ||
        (event.key === "," && event.shiftKey);
      const isJumpFirstKey = event.key === "ArrowUp";
      const isJumpLastKey = event.key === "ArrowDown";

      if (isJumpFirstKey) {
        event.preventDefault();
        handleJumpFirst();
        return;
      }
      if (isJumpLastKey) {
        event.preventDefault();
        handleJumpLast();
        return;
      }

      if (isNextKey && canNext) {
        event.preventDefault();
        handleNext();
        return;
      }
      if (isPrevKey && canPrev) {
        event.preventDefault();
        handlePrev();
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [
    canNext,
    canPrev,
    promotionRequest,
    handleJumpFirst,
    handleJumpLast,
    handleNext,
    handlePrev,
  ]);

  useEffect(() => {
    const boardShell = embeddedGround?.current?.state.dom.elements.board.closest<HTMLElement>(".cg-wrap") ?? boardShellRef.current;
    if (!boardShell || promotionRequest) return;

    const handler = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey || isEditableWheelTarget(event.target)) return;
      const direction = resolveWheelDirection(event.deltaY);
      if (!direction) return;
      event.preventDefault();

      const now = Date.now();
      if (now - lastWheelStepAtRef.current < WHEEL_NAVIGATION_COOLDOWN_MS)
        return;
      if (direction > 0 && canNext) {
        lastWheelStepAtRef.current = now;
        moveCursor("next", 1);
        return;
      }

      if (direction < 0 && canPrev) {
        lastWheelStepAtRef.current = now;
        moveCursor("prev", 1);
      }
    };

    boardShell.addEventListener("wheel", handler, { passive: false });
    return () => {
      boardShell.removeEventListener("wheel", handler);
    };
  }, [canNext, canPrev, moveCursor,embeddedGround,promotionRequest]);

  const analysisDisplayFrame = useMemo(() => {
    if (!analysisFrame) return null;
    return analysisFrame.fen === currentFen ? analysisFrame : null;
  }, [analysisFrame, currentFen]);
  const analysisFallbackSnapshot = useMemo(() => {
    return resolveTransientAnalysisFallback({
      fallback: analysisScoreDisplayRef.current,
      currentFen,
      previousFen: previousCurrentFenRef.current,
      nowMs: performance.now(),
      expiresAtMs: staleScoreFallbackExpiresAtRef.current,
    });
  }, [currentFen]);
  const analysisPrimaryPvLine = useMemo(() => {
    const lines = analysisDisplayFrame?.multiPv.length
      ? analysisDisplayFrame.multiPv
      : (analysisFallbackSnapshot?.multiPv ?? []);
    return sortStockfishMultiPvLines(lines)[0] ?? null;
  }, [analysisDisplayFrame, analysisFallbackSnapshot]);

  const analysisDisplayScore = useMemo(
    () => {
      if (analysisPrimaryPvLine?.scoreCp !== null && analysisPrimaryPvLine?.scoreCp !== undefined) {
        return analysisPrimaryPvLine.scoreCp;
      }
      return resolveAnalysisDisplayScore({
        frame: analysisDisplayFrame,
        fallback: analysisFallbackSnapshot,
      });
    },
    [analysisDisplayFrame, analysisFallbackSnapshot, analysisPrimaryPvLine],
  );

  const analysisDisplayDepth = useMemo(
    () =>
      resolveAnalysisDisplayDepth({
        frame: analysisDisplayFrame,
        fallback: analysisFallbackSnapshot,
      }),
    [analysisDisplayFrame, analysisFallbackSnapshot],
  );
  const analysisDisplayMateIn =
    analysisPrimaryPvLine &&
    (analysisPrimaryPvLine.mateIn !== null || analysisPrimaryPvLine.scoreCp !== null)
      ? analysisPrimaryPvLine.mateIn
      : (analysisDisplayFrame?.mateIn ?? analysisFallbackSnapshot?.mateIn ?? null);
  const analysisDisplayLines = useMemo(
    () =>
      sortStockfishMultiPvLines(
        analysisDisplayFrame?.multiPv.length
          ? analysisDisplayFrame.multiPv
          : (analysisFallbackSnapshot?.multiPv ?? []),
      )
        .slice(0, resolvedAnalysisEngineSettings.multiPv)
        .map((line) => ({
        multipv: line.multipv,
        evalText: formatStockfishEval({
          scoreCp: line.scoreCp,
          mateIn: line.mateIn,
          terminal: analysisPositionTerminal,
        }),
        pvText: buildStockfishPvPreview(
          analysisDisplayFrame?.fen ??
            analysisFallbackSnapshot?.fen ??
            currentFen,
          line.pvUci,
        ),
      })),
    [
      analysisDisplayFrame,
      analysisFallbackSnapshot,
      analysisPositionTerminal,
      currentFen,
      resolvedAnalysisEngineSettings.multiPv,
    ],
  );
  const analysisDepthLabel =
    analysisDisplayDepth === null ? null : `d${analysisDisplayDepth}`;
  const analysisHasUsableDisplay = useMemo(
    () =>
      hasUsableInteractiveAnalysisPayload({
        scoreCp: analysisDisplayScore,
        mateIn: analysisDisplayMateIn,
        multiPv:
          analysisDisplayFrame?.multiPv ?? analysisFallbackSnapshot?.multiPv,
      }),
    [
      analysisDisplayFrame,
      analysisDisplayMateIn,
      analysisDisplayScore,
      analysisFallbackSnapshot,
    ],
  );

  const analysisIsLoading = useMemo(
    () =>
      engineEnabled &&
      !analysisPositionTerminal &&
      !analysisHasUsableDisplay &&
      !analysisUnavailable &&
      (analysisSearchPending || !analysisHasLoadedOnce),
    [
      analysisHasLoadedOnce,
      analysisHasUsableDisplay,
      analysisPositionTerminal,
      analysisSearchPending,
      analysisUnavailable,
      engineEnabled,
    ],
  );
  const analysisShowLineText =
    analysisDisplayFrame !== null ||
    (!analysisIsLoading && analysisDisplayLines.length > 0);
  const analysisDepthForGoDeeper = useMemo(() => {
    if (
      analysisDisplayFrame?.depth !== null &&
      analysisDisplayFrame?.depth !== undefined
    ) {
      return analysisDisplayFrame.depth;
    }
    const fallback = analysisScoreDisplayRef.current;
    if (!fallback || fallback.fen !== currentFen) return null;
    return fallback.depth ?? null;
  }, [analysisDisplayFrame, currentFen]);
  const canGoDeeperNow =
    analysisDepthForGoDeeper !== null &&
    analysisDepthForGoDeeper >= analysisTargetDepthForCurrentFen &&
    analysisDepthForGoDeeper < INTERACTIVE_ANALYSIS_MAX_DEPTH &&
    analysisTargetDepthForCurrentFen < INTERACTIVE_ANALYSIS_MAX_DEPTH;
  const analysisEvalText = useMemo(
    () =>
      formatStockfishEval({
        scoreCp: analysisDisplayScore,
        mateIn: analysisDisplayMateIn,
        terminal: analysisPositionTerminal,
      }),
    [analysisDisplayMateIn, analysisDisplayScore, analysisPositionTerminal],
  );

  const checkmateEvalBarWhitePercent = useMemo(
    () => resolveCheckmateEvalBarWhitePercent(currentFen),
    [currentFen],
  );

  const evalBarWhitePercent = useMemo(() => {
    if (checkmateEvalBarWhitePercent !== null) {
      evalBarLastPercentRef.current = checkmateEvalBarWhitePercent;
      return checkmateEvalBarWhitePercent;
    }
    if (analysisPositionTerminal) {
      evalBarLastPercentRef.current = 50;
      return 50;
    }
    if (analysisDisplayScore === null) {
      return evalBarLastPercentRef.current;
    }
    const next = mapAnalysisScoreToEvalBarWhitePercent(analysisDisplayScore);
    evalBarLastPercentRef.current = next;
    return next;
  }, [
    analysisDisplayScore,
    analysisPositionTerminal,
    checkmateEvalBarWhitePercent,
  ]);

  const computerReviewPercent = useMemo(() => {
    if (!computerReviewProgress || computerReviewProgress.total <= 0) return 0;
    return Math.max(
      0,
      Math.min(
        100,
        Math.round(
          (computerReviewProgress.completed / computerReviewProgress.total) *
            100,
        ),
      ),
    );
  }, [computerReviewProgress]);

  const computerReviewSummaryBySide = useMemo(
    () =>
      computeAnalysisBoardReviewSummary({
        computerReviewByPly,
        mainlineFens,
        mainlineMoves,
        rootFen,
      }),
    [computerReviewByPly, mainlineFens, mainlineMoves, rootFen],
  );

  const hasComputerReview = computerReviewSummaryBySide.total > 0;

  const maiaPanel = (
    <AnalysisBoardMaiaPanel
      compact
      labels={analysisText}
      rating={maiaRating}
      ratingOptions={MAIA2_RATING_OPTIONS}
      onRatingChange={setMaiaRating}
      moves={maiaPredictionMoves}
      status={maiaPredictionStatus}
      installProgressLabel={formatMaiaInstallProgress(maiaInstallProgress)}
      errorMessage={maiaPredictionError}
      installAvailable={areMaia2BrowserAssetsAvailable()}
      onInstall={() => void handleInstallMaia()}
      onRefresh={() => setMaiaRefreshNonce((previous) => previous + 1)}
      onTogglePlacement={() => setMaiaPanelPromoted((previous) => !previous)}
      promoted={maiaPanelPromoted}
    />
  );

  const stockfishNotationPanel = (
    <div className="flex h-full min-h-[24rem] flex-col overflow-hidden">
      <div className="mb-2 shrink-0">
        <StockfishInsightPanel
          enabled={engineEnabled}
          onToggle={() => setEngineEnabled((prev) => !prev)}
          toggleTitle={
            engineEnabled
              ? analysisText.hideAnalysis
              : analysisText.showAnalysis
          }
          loading={analysisIsLoading}
          loadingLabel={analysisText.stockfishLoading}
          evalText={analysisEvalText}
          depthLabel={analysisDepthLabel}
          canGoDeeper={canGoDeeperNow}
          onGoDeeper={() =>
            setAnalysisTargetDepthByFen((prev) => {
              const nextTargetDepth = Math.min(
                INTERACTIVE_ANALYSIS_MAX_DEPTH,
                analysisTargetDepthForCurrentFen +
                  INTERACTIVE_ANALYSIS_DEEPEN_STEP,
              );
              if (prev[currentFen] === nextTargetDepth) return prev;
              return { ...prev, [currentFen]: nextTargetDepth };
            })
          }
          goDeeperTitle="Increase target analysis depth by 4"
          goDeeperAria="Increase target analysis depth by 4"
          lines={analysisDisplayLines}
          settings={
            <AnalysisSettings
              lines={resolvedAnalysisEngineSettings.multiPv}
              onLines={setLinesOverride}
              time={resolvedAnalysisEngineSettings.moveTimeMs}
              onTime={setTimeOverride}
              arrows={showArrows}
              onArrows={setArrowOverride}
              bar={showBar}
              onBar={setShowBar}
              rating={maiaRating}
              onRating={setMaiaRating}
            />
          }
          lineCount={resolvedAnalysisEngineSettings.multiPv}
          showLineText={analysisShowLineText}
        />
      </div>

      <AnalysisBoardNotationPanel
        practiceRange={lessonPly!==undefined && lessonEnd!==undefined ? [lessonPly+1,lessonEnd] : undefined}
        labels={analysisText}
        notationTree={notationTree}
        notationScrollRef={notationScrollRef}
        cursor={cursor}
        computerReviewByPly={computerReviewByPly}
        annotations={annotations}
        totalMainlineMoves={mainlineMoves.length}
        computerReviewRunning={computerReviewRunning}
        computerReviewProgress={computerReviewProgress}
        computerReviewPercent={computerReviewPercent}
        hasComputerReview={hasComputerReview}
        hideAnalysisCompleteBadge={hideAnalysisCompleteBadge}
        onCancelComputerReview={handleCancelComputerReview}
        onDismissAnalysisComplete={() => setHideAnalysisCompleteBadge(true)}
        onOpenVariationMove={openVariationMove}
        onOpenMainlineMove={openMainlineMove}
        onOpenAnnotationPrompt={handleOpenAnnotationPrompt}
      />

      <AnalysisBoardNavigationControls
        returnLabel={analysisText.returnToMainline}
        onReturn={cursor.kind === "variation" ? handleReturnToMainline : undefined}
        labels={analysisText}
        canJumpFirst={canJumpFirst}
        canPrev={canPrev}
        canNext={canNext}
        canJumpLast={canJumpLast}
        onJumpFirst={handleJumpFirst}
        onPrev={handlePrev}
        onNext={handleNext}
        onJumpLast={handleJumpLast}
        onFlipBoard={() =>
          setOrientation((prev) => (prev === "white" ? "black" : "white"))
        }
      />
    </div>
  );

  useEffect(() => {
    if (!hasComputerReview) {
      setHideAnalysisCompleteBadge(false);
    }
  }, [hasComputerReview]);

  useEffect(() => {
    const container = notationScrollRef.current;
    if (!container) return;

    const frameId = window.requestAnimationFrame(() => {
      const active = container.querySelector<HTMLElement>(
        '[data-notation-active="true"]',
      );
      if (!active) return;

      const containerRect = container.getBoundingClientRect();
      const targetTop = active.getBoundingClientRect().top;
      const targetBottom = active.getBoundingClientRect().bottom;

      // Equal ply numbers can refer to unrelated branches.
      const margin = Math.min(42,container.clientHeight/4);
      const viewTop = containerRect.top + margin;
      const viewBottom = containerRect.bottom - margin;

      if (targetTop < viewTop) {
        container.scrollTop -= viewTop - targetTop;
      } else if (targetBottom > viewBottom) {
        container.scrollTop += targetBottom - viewBottom;
      }
    });

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [cursor, notationTree,engineEnabled,analysisDisplayLines.length]);

  return (
    <div
      className={`analysisDesk w-full ${chessBoardLayout.fixedMobileFooterPadding}`}
    >
      {meter?.current && engineEnabled && showBar && createPortal(
        <div className="practiceEval" style={{height:evalBarWhitePercent+"%"}}/>,meter.current)}

      <div className="deskGrid grid" style={{ "--board-width": resizableBoardShellStyle?.maxWidth } as React.CSSProperties}>
        {!embeddedGround && <section>
          <AnalysisBoardStage
            boardShellRef={boardShellRef}
            boardRef={boardRef}
            engineEnabled={engineEnabled && showBar}
            evalBarWhitePercent={evalBarWhitePercent}
            checkmateEvalBarWhitePercent={checkmateEvalBarWhitePercent}
            showResizeHandle={showBoardResizeHandle}
            isResizing={isBoardResizing}
            onResizePointerDown={handleBoardResizePointerDown}
          />
        </section>}

        <aside
          className={`${chessBoardLayout.sidePanelBase} ${chessBoardLayout.mobilePanelCap} w-full max-w-[940px] mx-auto xl:min-h-0 xl:max-w-none xl:mx-0`}
        >
          {reviewHeader?.(cursor,setCursor)}
          {maiaPanelPromoted ? maiaPanel : stockfishNotationPanel}
        </aside>

        <section className="deskTools">
          <div className={chessBoardLayout.boardCard}>
            <AnalysisBoardFenPgnPanel
              importControls={book?.controls}
              actions={
                <div className="deskActions">
                  <button
                    type="button"
                    className="saveStudy"
                    disabled={saving || saved === study}
                    onClick={() => void handleSaveAnalysis()}
                    title="Save this position and all variations on this device"
                  >
                    {saved === study ? <Check size={16} /> : <Bookmark size={16} />}
                    {saving ? "Saving…" : saved === study ? "Saved" : "Save position"}
                  </button>
                  {lessonPly !== undefined && (
                    <button onClick={() => openMainlineMove(lessonPly)}>
                      Lesson position
                    </button>
                  )}
                </div>
              }
              labels={analysisText}
              collapsed={fenPgnCollapsed}
              onToggleCollapsed={() => setFenPgnCollapsed((prev) => !prev)}
              onResetBoard={handleResetBoard}
              onOpenCurrentAnnotation={handleOpenCurrentAnnotation}
              canAnnotateCurrentMove={Boolean(currentAnnotationTargetKey)}
              hasCurrentAnnotation={Boolean(
                currentAnnotationTargetKey &&
                annotations[currentAnnotationTargetKey],
              )}
              fenInput={fenInput}
              onFenInputChange={setFenInput}
              onApplyFen={handleApplyFen}
              pgnInput={pgnInput}
              onPgnInputChange={(value) => {
                setPgnInput(value);
                setPgnImportWarning(null);
              }}
              onApplyPgn={handleApplyPgn}
              onCopyPgn={() => void handleCopyPgn()}
              pgnCopyStatus={pgnCopyStatus}
              pgnImportWarning={pgnImportWarning}
              errorMessage={errorMessage}
              loadingSnapshot={loadingSnapshot}
            />
          </div>
        </section>

        <aside className="deskMaia">
          <div
            className={
              maiaPanelPromoted
                ? `${chessBoardLayout.boardCard} h-[min(38rem,calc(100vh-7rem))] overflow-hidden`
                : `${chessBoardLayout.boardCard} h-full`
            }
          >
            {maiaPanelPromoted ? stockfishNotationPanel : maiaPanel}
          </div>
        </aside>
      </div>

      {annotationModalOpen && (
        <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-[1px]">
          <div
            className="absolute w-full max-w-lg space-y-3 rounded-lg border border-white/10 bg-club-panel p-4 shadow-[0_18px_50px_rgba(0,0,0,0.28)]"
            style={{
              left: `${annotationModalPosition?.x ?? 24}px`,
              top: `${annotationModalPosition?.y ?? 24}px`,
            }}
          >
            <div
              className="text-sm text-white/90 font-medium cursor-move select-none"
              onPointerDown={handleAnnotationHeaderPointerDown}
              onPointerMove={handleAnnotationHeaderPointerMove}
              onPointerUp={handleAnnotationHeaderPointerUp}
            >
              {analysisText.annotation}
            </div>
            <textarea
              value={annotationDraft}
              onChange={(event) => setAnnotationDraft(event.target.value)}
              placeholder={analysisText.annotationPlaceholder}
              className="min-h-[150px] w-full rounded-md border border-white/10 bg-club-inset px-3 py-2 text-sm text-club-50 outline-none placeholder:text-white/28 focus:border-club-400/70"
            />
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleDeleteAnnotation}
                disabled={
                  !annotationTarget || !(annotationTarget in annotations)
                }
                className="text-xs px-3 py-2 rounded-md border border-red-300/30 bg-red-500/10 text-red-100 hover:bg-red-500/20 disabled:opacity-50 disabled:cursor-default"
              >
                {analysisText.delete}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAnnotationModalOpen(false);
                    setAnnotationTarget(null);
                    setAnnotationDraft("");
                    setAnnotationModalPosition(null);
                  }}
                  className="rounded-md border border-white/15 bg-transparent px-3 py-2 text-xs font-medium text-white/80 transition-colors hover:bg-white/[0.04] hover:text-white"
                >
                  {analysisText.cancel}
                </button>
                <button
                  type="button"
                  onClick={handleSaveAnnotation}
                  className="text-xs px-3 py-2 rounded-md border border-club-300/30 bg-club-500/15 text-club-100 hover:bg-club-500/25"
                >
                  {analysisText.save}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {saveMessage && (
        <div className="fixed right-4 top-4 z-[80] rounded-md border border-club-300/35 bg-club-500/15 px-3 py-2 text-xs text-club-100 shadow-lg">
          {saveMessage}
        </div>
      )}

      <PromotionPicker
        ground={cgRef} to={promotionRequest?.to} orientation={orientation}
        color={turnFromFen(currentFen) === "w" ? "white" : "black"}
        onSelect={handlePromotionSelect}
        onCancel={handlePromotionCancel}
      />

    </div>
  );
}
