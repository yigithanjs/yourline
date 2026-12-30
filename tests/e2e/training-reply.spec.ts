import { expect, test, type Page } from "@playwright/test";
import { Chess } from "chess.js";

async function openFixture(page: Page, moves = ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4"]) {
  const game = new Chess();
  const master_line = moves.map((san, index) => ({
    san, uci: game.move(san).lan, move_num: Math.floor(index / 2) + 1,
  }));
  await page.goto("/train/your-games");
  await page.evaluate(async (position) => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open("yourline-pgn-training", 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("sets", { keyPath: "id" }).createIndex("updatedAt", "updatedAt");
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const tx = request.result.transaction("sets", "readwrite");
        tx.objectStore("sets").put({
          id: "fixture", title: "Test opening", source: "pgn", side: "white",
          positions: [position], createdAt: Date.now(), updatedAt: Date.now(),
        });
        tx.oncomplete = () => { request.result.close(); resolve(); };
        tx.onabort = () => reject(tx.error);
      };
    });
  }, { id: "pgn-training:0:fixture", fen: new Chess().fen(), player_color: "white",
    master_name: "White", opponent_name: "Black", phase: "opening", starting_eval: 0,
    event: "Test", tags: [], difficulty: null, full_game_pgn: game.pgn(), master_line });
  await page.reload();
  await page.getByRole("button", { name: "Open set" }).click();
  await expect(page.locator("cg-board piece.white.pawn").first()).toBeVisible();
}

async function move(page: Page, file: number) {
  const board = page.locator("cg-board").first();
  const width = await board.evaluate((el) => el.getBoundingClientRect().width);
  for (const row of [6, 4]) {
    await board.click({ position: { x: (file + 0.5) * width / 8, y: (row + 0.5) * width / 8 } });
  }
}

test("new browser can review a divergence without downloading Maia", async ({ page }) => {
  test.setTimeout(60000);
  const models: string[] = [];
  page.on("request", (request) => { if (request.url().includes(".onnx")) models.push(request.url()); });
  await openFixture(page);
  await move(page, 3);
  await expect(page.getByRole("dialog", { name: "Choose a reply" })).toBeVisible();
  await page.getByRole("button", { name: "Review my moves now" }).click();
  await expect(page.getByText("First different move", { exact: true })).toBeVisible({ timeout: 35000 });
  const comparison = page.getByText("First different move", { exact: true }).locator("..");
  await expect(comparison.getByText("d4", { exact: true })).toBeVisible();
  await expect(comparison.getByText("e4", { exact: true })).toBeVisible();
  await expect(comparison.getByText("Line accuracy")).toBeVisible();
  await expect(comparison.getByText("Why these scores?")).toHaveCount(0);
  await expect(page.getByText(/Practice only.*early review/)).toBeVisible();
  expect(models).toEqual([]);
});

test("historical continuation stays intact before explicit Stockfish selection", async ({ page }) => {
  await openFixture(page);
  await move(page, 4);
  await expect(page.getByText(/Game reply: e5/).first()).toBeVisible();
  await move(page, 3);
  await page.getByRole("button", { name: "Use Stockfish for this set" }).click();
  await expect(page.getByText(/Stockfish replied/).first()).toBeVisible({ timeout: 15000 });
});

test("Maia installs once and replays the same reply from the browser cache", async ({ page }) => {
  test.setTimeout(90000);
  const models: string[] = [];
  page.on("request", (request) => { if (request.url().includes(".onnx")) models.push(request.url()); });
  await openFixture(page);
  await move(page, 3);
  await page.getByRole("button", { name: "Install and play Maia" }).click();
  const reply = page.getByText(/Maia replied/).first();
  await expect(reply).toBeVisible({ timeout: 40000 });
  const first = await reply.innerText();
  await page.reload();
  await page.getByRole("button", { name: "Open set" }).click();
  await expect(page.locator("cg-board piece.white.pawn").first()).toBeVisible();
  await move(page, 3);
  await expect(reply).toHaveText(first, { timeout: 25000 });
  expect(models).toHaveLength(1);
});

test("an unavailable local game stays queued and future reviews stay scheduled", async ({ page }) => {
  await openFixture(page);
  const saved = await page.evaluate(() => {
    const now = Date.now();
    const row = { positionId: "pgn-training:0:missing", nextReviewAt: now - 1000, intervalDays: 1,
      easeFactor: 1.7, attempts: 1, lastAccuracy: 42, deletedAt: null, updatedAt: now };
    const payload = JSON.stringify({ version: 1, items: [row, {
      ...row, positionId: "pgn-training:0:fixture", nextReviewAt: now + 86400000,
    }] });
    localStorage.setItem("yourline.trainingSrs.v1", payload);
    return payload;
  });
  await page.goto("/train/review-due?mode=active&limit=3");
  await expect(page.getByRole("heading", { name: "Positions temporarily unavailable" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("yourline.trainingSrs.v1"))).toBe(saved);
});

for (const variant of ["", "/atomic", "/crazyhouse"]) {
  test(`sparring stops on rate limits ${variant || "standard"}`, async ({ page }) => {
    let requests = 0;
    const error = "Lichess is busy. Try again in 78 seconds.";
    await page.route(`**/api/lichess/rating-sparring${variant}?*`, async (route) => {
      requests++;
      await route.fulfill({ status: 429, json: { error } });
    });
    await page.goto(`/train/rating-sparring${variant}`);
    await page.getByRole("button", { name: variant ? "Get a game" : "Start sparring" }).click();
    await expect(page.getByText(error)).toBeVisible();
    expect(requests).toBe(1);
  });

  test(`sparring honors color on every search and retry ${variant || "standard"}`, async ({ page }) => {
    const requests: string[] = [];
    await page.route(`**/api/lichess/rating-sparring${variant}?*`, async (route) => {
      requests.push(new URL(route.request().url()).searchParams.get("trainAs") ?? "");
      await route.fulfill({ json: {} });
    });
    await page.goto(`/train/rating-sparring${variant}`);
    if (!variant) await page.locator(".rsDetail").click();
    for (const side of ["black", "white"]) {
      const choice = page.getByRole("button", { name: new RegExp(`^${side}$`, "i") });
      await choice.click();
      requests.length = 0;
      await page.getByRole("button", { name: variant ? "Get a game" : "Start sparring" }).click();
      await expect.poll(() => requests.length).toBeGreaterThan(0);
      await expect(choice).toBeEnabled();
      await expect(choice).toHaveAttribute("aria-pressed", "true");
      expect([...new Set(requests)]).toEqual([side]);
    }
  });
}

test("rank labels follow board orientation and the reveal explains a historical fork", async ({ page }) => {
  test.setTimeout(60000);
  await openFixture(page, ["e4", "e5", "Nf3", "Nc6", "Bc4", "d6", "Ng5", "h6", "Nxf7"]);
  const rankOne = page.locator("coords.ranks coord").first();
  const flip = page.getByRole("button", { name: "flip board" });
  await expect(rankOne).toHaveCSS("color", "rgb(255, 255, 255)");
  await flip.click();
  await expect(rankOne).toHaveCSS("color", "rgb(36, 36, 36)");
  await page.getByRole("button", { name: "normal board" }).click();
  await expect(rankOne).toHaveCSS("color", "rgb(255, 255, 255)");
  await move(page, 3);
  await page.getByRole("button", { name: "Review my moves now" }).click();
  await page.getByRole("button", { name: "continue", exact: true }).click({ timeout: 35000 });
  await expect(page.getByText(/From f7, the knight attacks both the queen on d8 and the rook on h8/)).toBeVisible();
});
