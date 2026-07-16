function normalizeAssetBaseUrl(value: string | undefined, fallback: string): string {
  const normalized = value?.trim().replace(/\/+$/, "");
  return normalized || fallback;
}

export function joinAssetUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}

export function assetDirectoryUrl(baseUrl: string, path: string): string {
  return `${joinAssetUrl(baseUrl, path)}/`;
}

export const MAIA2_ASSET_BASE_URL = normalizeAssetBaseUrl(
  process.env.NEXT_PUBLIC_MAIA2_ASSET_BASE_URL,
  "/maia2",
);

export const VARIANT_ASSET_BASE_URL = normalizeAssetBaseUrl(
  process.env.NEXT_PUBLIC_VARIANT_ASSET_BASE_URL,
  "/variant-runtime",
);

export const FAIRY_STOCKFISH_ASSET_BASE_URL = normalizeAssetBaseUrl(
  process.env.NEXT_PUBLIC_FAIRY_STOCKFISH_ASSET_BASE_URL,
  "/fairy-stockfish",
);
