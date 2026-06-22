import { describe, expect, it } from "vitest";
import {
  buildLichessAuthorizeUrl,
  createLichessCodeChallenge,
  isLichessAccount,
  LICHESS_AUTHORIZE_URL,
  lichessProfileUrl,
} from "@/lib/lichess-oauth";

describe("Lichess OAuth helpers", () => {
  it("builds the PKCE authorize URL", () => {
    const url = buildLichessAuthorizeUrl({
      clientId: "yourline",
      codeChallenge: "challenge-123",
      redirectUri: "https://www.yourline.app/api/auth/lichess/callback",
      state: "state-123",
    });

    expect(url.origin + url.pathname).toBe(LICHESS_AUTHORIZE_URL);
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("client_id")).toBe("yourline");
    expect(url.searchParams.get("redirect_uri")).toBe(
      "https://www.yourline.app/api/auth/lichess/callback",
    );
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("code_challenge")).toBe("challenge-123");
    expect(url.searchParams.get("state")).toBe("state-123");
  });

  it("creates the documented S256 PKCE challenge", () => {
    expect(
      createLichessCodeChallenge(
        "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk",
      ),
    ).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });

  it("validates account payloads", () => {
    expect(isLichessAccount({ id: "drnykterstein", username: "DrNykterstein" })).toBe(true);
    expect(isLichessAccount({ id: "missing-username" })).toBe(false);
    expect(isLichessAccount(null)).toBe(false);
  });

  it("builds profile URLs", () => {
    expect(lichessProfileUrl("DrNykterstein")).toBe("https://lichess.org/@/DrNykterstein");
  });
});
