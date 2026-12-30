export const chessBoardLayout = {
  workspaceMaxWidth: "w-full max-w-[1240px] mx-auto",
  boardCard:
    "bg-club-panel border border-white/10 rounded-lg p-4 w-full max-w-[940px] mx-auto",
  mobileEdgeToEdgeBoardCard:
    "max-[499px]:p-0 max-[499px]:border-transparent max-[499px]:bg-transparent",
  boardShell:
    "relative w-full max-w-[700px] max-[767px]:max-w-[620px] max-[700px]:max-w-[700px] md:max-w-[600px] lg:max-w-[650px] xl:max-w-[min(780px,72vh)] mx-auto",
  sidePanelBase:
    "bg-club-panel border border-white/10 rounded-lg p-4 text-white/80 flex flex-col",
  mobilePanelCap: "min-h-[440px] max-h-[58vh] md:max-h-[62vh] xl:min-h-[520px] xl:max-h-none",
  fixedMobileFooterPadding: "pb-20 xl:pb-0",
} as const;
