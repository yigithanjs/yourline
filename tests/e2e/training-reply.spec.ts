import { expect, test, type Page } from "@playwright/test";
import { Chess } from "chess.js";

async function openFixture(page: Page) {
  const game = new Chess();
  const master_line = ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4"].map((san, index) => ({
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
    event: "Test", tags: [], difficulty: null, master_line });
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
