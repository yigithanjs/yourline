import type { UiLocale } from "@/lib/ui-locale";

type PlayerColor = "white" | "black";

export type QuickPlayPromptTone = "player" | "opponent";

export type QuickPlayPromptSegment = {
  text: string;
  tone?: QuickPlayPromptTone;
};

export function buildQuickPlayPromptSegments(params: {
  locale: UiLocale;
  masterName: string;
  opponentName: string;
  moveNumber: number | string;
}): QuickPlayPromptSegment[] {
  const moveNumber = String(params.moveNumber);
  if (params.locale === "tr") {
    return [
      { text: params.masterName, tone: "player" },
      { text: " tarafındasın, rakibin " },
      { text: params.opponentName, tone: "opponent" },
      { text: `. Hamle ${moveNumber}. Nasıl devam edersin?` },
    ];
  }
  if (params.locale === "fr") {
    return [
      { text: "Vous êtes du côté de " },
      { text: params.masterName, tone: "player" },
      { text: " contre " },
      { text: params.opponentName, tone: "opponent" },
      { text: `. Coup ${moveNumber}. Comment continuez-vous ?` },
    ];
  }
  if (params.locale === "hi") {
    return [
      { text: "आप " },
      { text: params.masterName, tone: "player" },
      { text: " की तरफ से " },
      { text: params.opponentName, tone: "opponent" },
      { text: ` के खिलाफ खेल रहे हैं। चाल ${moveNumber}. कैसे जारी रखेंगे?` },
    ];
  }
  return [
    { text: "You are in " },
    { text: params.masterName, tone: "player" },
    { text: "'s shoes against " },
    { text: params.opponentName, tone: "opponent" },
    { text: `. It's move ${moveNumber}. How do you continue?` },
  ];
}

export type QuickPlayLegendEntry = {
  color: PlayerColor;
  label: string;
};

export function buildQuickPlayLegendEntries(params: {
  revealMode: boolean;
  masterColor: PlayerColor;
  opponentColor: PlayerColor;
  masterName: string;
  opponentName: string;
  youLabel: string;
  stockfishLabel: string;
}): [QuickPlayLegendEntry, QuickPlayLegendEntry] {
  if (params.revealMode) {
    return [
      { color: params.opponentColor, label: params.opponentName },
      { color: params.masterColor, label: params.masterName },
    ];
  }
  return [
    { color: params.opponentColor, label: params.stockfishLabel },
    { color: params.masterColor, label: params.youLabel },
  ];
}
