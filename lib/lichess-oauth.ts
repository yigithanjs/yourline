import { createHash, randomBytes } from "crypto";

export const LICHESS_AUTHORIZE_URL = "https://lichess.org/oauth";
export const LICHESS_TOKEN_URL = "https://lichess.org/api/token";
export const LICHESS_ACCOUNT_URL = "https://lichess.org/api/account";

export const LICHESS_OAUTH_STATE_COOKIE = "yourline_lichess_oauth_state";
export const LICHESS_OAUTH_VERIFIER_COOKIE = "yourline_lichess_oauth_verifier";
export const LICHESS_OAUTH_NEXT_COOKIE = "yourline_lichess_oauth_next";

export type LichessAccount = {
  id: string;
  username: string;
};

function base64Url(input: Buffer): string {
  return input
    .toString("base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

export function generateLichessOauthState(): string {
  return base64Url(randomBytes(24));
}

export function generateLichessCodeVerifier(): string {
  return base64Url(randomBytes(48));
}

export function createLichessCodeChallenge(verifier: string): string {
  return base64Url(createHash("sha256").update(verifier).digest());
}

export function resolveLichessClientId(): string {
  return process.env.LICHESS_CLIENT_ID?.trim() || "yourline";
}

export function resolveLichessRedirectUri(requestUrl: string): string {
  const configured = process.env.LICHESS_REDIRECT_URI?.trim();
  if (configured) return configured;

  return new URL("/api/auth/lichess/callback", requestUrl).toString();
}

export function buildLichessAuthorizeUrl({
  clientId,
  codeChallenge,
  redirectUri,
  state,
}: {
  clientId: string;
  codeChallenge: string;
  redirectUri: string;
  state: string;
}): URL {
  const url = new URL(LICHESS_AUTHORIZE_URL);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("code_challenge", codeChallenge);
  url.searchParams.set("state", state);
  return url;
}

export function isLichessAccount(value: unknown): value is LichessAccount {
  if (!value || typeof value !== "object") return false;
  const account = value as Partial<LichessAccount>;
  return typeof account.id === "string" && typeof account.username === "string";
}

export function lichessProfileUrl(username: string): string {
  return `https://lichess.org/@/${encodeURIComponent(username)}`;
}
