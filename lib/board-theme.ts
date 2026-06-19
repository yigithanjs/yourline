export const BOARD_THEME_KEY = "yourline.boardTheme" as const;

export const BOARD_THEMES = [
  "classic",
  "tournament_green",
  "blue_gray",
  "slate",
  "wood",
  "golden_wood",
  "walnut",
  "rosewood",
  "graphite",
] as const;
export type BoardTheme = (typeof BOARD_THEMES)[number];

export const defaultBoardTheme: BoardTheme = "classic";

export const BOARD_THEME_SWATCHES: Record<BoardTheme, { light: string; dark: string }> = {
  classic: { light: "#f0d9b5", dark: "#b58863" },
  tournament_green: { light: "#eeeed2", dark: "#769656" },
  blue_gray: { light: "#e7ecef", dark: "#92a8b4" },
  slate: { light: "#d8dee9", dark: "#4c566a" },
  wood: { light: "#e4d9d1", dark: "#773f1a" },
  golden_wood: { light: "#d5b889", dark: "#c17d3f" },
  walnut: { light: "#c6a66b", dark: "#70451f" },
  rosewood: { light: "#f3d5bd", dark: "#9f5f50" },
  graphite: { light: "#c8c8c8", dark: "#5f6772" },
};

export const BOARD_THEME_CLASSES: Record<BoardTheme, string> = {
  classic: "board-theme-classic",
  tournament_green: "board-theme-tournament-green",
  blue_gray: "board-theme-blue-gray",
  slate: "board-theme-slate",
  wood: "board-theme-wood",
  golden_wood: "board-theme-golden-wood",
  walnut: "board-theme-walnut",
  rosewood: "board-theme-rosewood",
  graphite: "board-theme-graphite",
};

function encodeSvgColor(value: string) {
  return value.replace("#", "%23");
}

export function getBoardThemeBackground(theme: BoardTheme) {
  const { light, dark } = BOARD_THEME_SWATCHES[theme] || BOARD_THEME_SWATCHES[defaultBoardTheme];
  const lightFill = encodeSvgColor(light);
  const darkFill = encodeSvgColor(dark);
  return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 8' shape-rendering='crispEdges'%3E%3Crect width='4' height='4' x='0' y='0' fill='${lightFill}'/%3E%3Crect width='4' height='4' x='4' y='0' fill='${darkFill}'/%3E%3Crect width='4' height='4' x='0' y='4' fill='${darkFill}'/%3E%3Crect width='4' height='4' x='4' y='4' fill='${lightFill}'/%3E%3C/svg%3E")`;
}
