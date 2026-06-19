import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { newPage, resolveBaseUrl } from "./common.mjs";

const baseUrl = resolveBaseUrl();
const fixtureDir = path.join(process.cwd(), "tests", "fixtures");
const pgnPath = path.join(fixtureDir, "rating-sparring-standard.pgn");
const metadataPath = path.join(fixtureDir, "rating-sparring-standard.json");
const { browser, page } = await newPage();

try {
  page.on("request", (request) => {
    if (request.url().includes("/api/lichess/rating-sparring")) {
      console.log(`Request: ${request.url()}`);
    }
  });
  page.on("pageerror", (error) => console.error(`Page error: ${error.message}`));
  await page.goto(`${baseUrl}/train/rating-sparring`, { waitUntil: "domcontentloaded" });
  const getGameButton = page.getByRole("button", { name: "Get a game", exact: true });
  await getGameButton.waitFor({ state: "visible" });
  await page.waitForTimeout(1_500);
  if (!(await getGameButton.isEnabled())) {
    throw new Error("The Rating Sparring game button did not become interactive.");
  }
  console.log(`Get game buttons: ${await getGameButton.count()}`);

  const responsePromise = page.waitForResponse(
    (response) => response.url().includes("/api/lichess/rating-sparring?"),
    { timeout: 5_000 },
  );
  await getGameButton.click();
  const response = await responsePromise.catch(() => null);
  const payload = response
    ? await response.json()
    : await page.evaluate(async () => {
        const routeResponse = await fetch(
          "/api/lichess/rating-sparring?bucket=1500&speeds=rapid%2Cblitz%2Cclassical&trainAs=white",
        );
        return {
          body: await routeResponse.json(),
          ok: routeResponse.ok,
        };
      });
  const body = response ? payload : payload.body;
  const responseOk = response ? response.ok() : payload.ok;

  if (!responseOk || typeof body.pgn !== "string" || !body.metadata) {
    throw new Error(
      typeof body.error === "string" ? body.error : "Rating Sparring did not return a game.",
    );
  }

  await mkdir(fixtureDir, { recursive: true });
  await writeFile(pgnPath, `${body.pgn.trim()}\n`, "utf8");
  await writeFile(metadataPath, `${JSON.stringify(body.metadata, null, 2)}\n`, "utf8");

  console.log(`Captured ${body.metadata.white} vs ${body.metadata.black}`);
  console.log(`PGN: ${pgnPath}`);
  console.log(`Metadata: ${metadataPath}`);
} finally {
  await browser.close();
}
