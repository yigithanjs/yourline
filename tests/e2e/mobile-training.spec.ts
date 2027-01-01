import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

test.use({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });

const button = (page: Page, name: string) => page.getByRole("button", {name, exact: true});

test("narrow sparring controls keep points and filters independent", async ({page}) => {
  await page.goto("/train/rating-sparring");
  const filters = page.locator(".rsDetail");
  const points = page.getByRole("button", {name: /points$/});
  await filters.tap();
  await expect(points).toHaveAttribute("aria-expanded", "false");
  await expect(button(page,"Start sparring")).toBeInViewport({ ratio: 1 });
  await filters.tap();
  await points.tap();
  await expect(page.getByText(/Lifetime points/)).toBeVisible();
  await expect(filters).toHaveAttribute("aria-expanded", "false");
});

test("a late Lichess search cannot switch sources or overwrite pasted PGN", async ({page}) => {
  const pgn = await readFile("tests/fixtures/sparring-balanced.pgn", "utf8");
  let finish!: () => void;
  const wait = new Promise<void>(resolve => {finish = resolve;});
  const endpoint = "**/api/lichess/recent-games?*";
  await page.route(endpoint, async route => {
    await wait;
    await route.fulfill({ json: {username:"FixtureWhite",games:[{
      id:"x",pgn,white:"FixtureWhite",black:"FixtureBlack",event:null,site:null,date:null,
      whiteRating:null,blackRating:null,result:null,opening:null,eco:null,timeControl:null,
    }]}}).catch(() => {});
  });
  await page.goto("/train/your-games");
  await button(page,"Load a game").tap();
  const username = page.getByPlaceholder(/DrNykterstein/);
  await username.fill("FixtureWhite");
  const pending = page.waitForRequest(endpoint);
  await button(page,"Load games").tap();
  await pending;
  await button(page,"PGN").tap();
  const pasted = page.getByLabel("PGN moves");
  await pasted.fill("1. d4 d5");
  finish();
  await expect(pasted).toHaveValue("1. d4 d5");
  await button(page,"Lichess").tap();
  await button(page,"Load games").tap();
  await expect(button(page,"Continue")).toBeEnabled();
  await username.fill("AnotherPlayer");
  await expect(button(page,"Continue")).toBeDisabled();
  await button(page,"PGN").tap();
  await expect(pasted).toHaveValue("1. d4 d5");
});

test("manual input keeps its line and starts Find the Move for the chosen side", async ({page}) => {
  await page.goto("/train/your-games");
  await button(page,"Find the Move").tap();
  await button(page,"Load a game").tap();
  await button(page,"Board").tap();
  const board = page.locator("cg-board").first();
  await expect(board.locator("piece.white.pawn").first()).toBeVisible();
  await board.scrollIntoViewIfNeeded();
  const original = await board.elementHandle();
  const initialWidth = await board.evaluate(el => el.clientWidth);
  await page.setViewportSize({ width: 360, height: 680 });
  await expect.poll(() => board.evaluate(el => el.clientWidth)).toBeGreaterThan(initialWidth);
  await page.setViewportSize({ width: 320, height: 640 });
  await expect.poll(() => board.evaluate(el => el.clientWidth)).toBe(initialWidth);
  expect(await original!.evaluate(el => el.isConnected)).toBe(true);
  const size = await board.evaluate(el => el.getBoundingClientRect().width / 8);
  for (const row of [6,4,1,3]) await board.tap({position:{x:size*4.5,y:size*(row+0.5)}});
  const use = button(page,"Use this line");
  await expect(use).toBeEnabled();
  await use.tap();
  await button(page,"Change").tap();
  await expect(use).toBeEnabled();
  await use.tap();
  await button(page,"black").tap();
  await button(page,"Start guessing").tap();
  await expect(button(page,"Leave game")).toBeVisible();
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(320);
});

test("a first-time visitor can open, leave and resume Philidor by touch", async ({ page }) => {
  const fits = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  };
  await page.goto("/");
  await button(page, "Skip").tap();
  const portrait = page.locator('[data-player="philidor"] .entryButton');
  await expect(portrait).toBeVisible();
  await fits();
  await portrait.tap();
  const start = button(page, "Play as Philidor");
  await expect(start).toBeInViewport();
  await fits();
  await start.tap();
  await button(page, "Skip intro").tap();
  await button(page, "Mute voice").tap();
  await expect(page.locator(".chapterWindow")).toBeInViewport();
  await button(page, "Next chapter").tap();
  await expect(page.locator(".courseIndex")).toContainText("Why the bishop");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("yourline.course.v2:guest:philidor:2")), {timeout:14000}).toBeTruthy();
  await fits();
  await button(page, "Leave lesson").tap();
  await portrait.tap();
  await button(page, "Continue lesson").tap();
  await expect(page.locator(".courseIndex")).toContainText("Why the bishop");
  await fits();
});

test("cancelled imports can restart and save one chronological set without exposing another account", async ({ page }) => {
  test.setTimeout(60000);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/stockfish/stockfish.js*", async route => {
    await gate;
    await route.continue().catch(() => {});
  });
  await page.goto("/train/your-games");
  await button(page, "Load a game").tap();
  await button(page, "PGN").tap();
  await page.getByLabel("PGN moves").fill(await readFile("tests/fixtures/sparring-balanced.pgn", "utf8"));
  await button(page, "Continue").tap();
  const start = button(page, "Find 4 moments");
  await start.tap();
  try {
    await button(page, "Cancel search").tap();
    await expect(start).toBeEnabled();
  } finally { release(); }
  await start.tap();
  await expect(page.locator("cg-board piece").first()).toBeVisible({ timeout: 30000 });
  const games = await page.evaluate(() => new Promise<{ownerId: string | null; positions: {id:string}[]}[]>((resolve,reject) => {
    const req = indexedDB.open("yourline-pgn-training", 1);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction("sets", "readwrite");
      const store = tx.objectStore("sets");
      const read = store.getAll();
      read.onsuccess = () => {
        const set = read.result[0];
        store.put({ ...set, id: "other", title: "Another account", ownerId: "other", updatedAt: Date.now() + 1 });
      };
      tx.oncomplete = () => { db.close(); resolve(read.result); };
      tx.onabort = () => reject(tx.error);
    };
  }));
  expect(games).toHaveLength(1);
  expect(games[0].ownerId).toBeNull();
  const moves = games[0].positions.map(position => Number(position.id.split(":")[1]));
  expect(new Set(moves).size).toBe(4);
  expect(moves).toEqual([...moves].sort((a,b) => a-b));
  await page.goto("/train/your-games");
  await expect(button(page, "Open set")).toHaveCount(1);
  await expect(page.getByText("Another account")).toHaveCount(0);
  await button(page, "Open set").tap();
  await expect(page.locator("cg-board piece").first()).toBeVisible();
  const started = await page.evaluate(() => performance.timeOrigin);
  await button(page, "Leave session").tap();
  await expect(button(page, "Open set")).toBeVisible();
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(started);
});
