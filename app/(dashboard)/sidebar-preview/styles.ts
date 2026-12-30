export const variants = [
  "club",
  "index",
  "rail",
  "gallery",
  "ledger",
  "tiles",
  "ribbon",
  "library",
  "studio",
  "chronometer",
  "thread",
  "vellum",
  "cameo",
  "folio",
  "vista",
  "dock",
  "notation",
  "cinema",
  "atlas",
  "deck",
] as const;
export type Style = (typeof variants)[number];
export function resolveStyle(value?: string): Style {
  return variants.find((v) => v === value) ?? "club";
}
