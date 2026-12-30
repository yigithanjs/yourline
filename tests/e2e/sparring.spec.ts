import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import standard from "../fixtures/rating-sparring-standard.json";

test.use({ hasTouch: true });

for (const mode of ["standard", "atomic", "crazyhouse"]) {
  const isStandard = mode === "standard";
  const path = "/train/rating-sparring" + (isStandard ? "" : "/" + mode);
  const endpoint = "**/api/lichess" + path.slice(6) + "?*";
  const start = isStandard ? "Start sparring" : "Get a game";

  test(mode + " can cancel a pending search", async ({page}) => {
    let release!: () => void;
    const delay = new Promise<void>(resolve => { release = resolve; });
    await page.route(endpoint, async route => {
      await delay;
      await route.fulfill({ status: 502, json: { error: "Late error" } }).catch(() => {});
    });
    await page.goto(path);
    const button = page.getByRole("button", { name: start });
    const pending = page.waitForRequest(endpoint);
    await button.click();
    await pending;
    await page.getByRole("button", { name: "Cancel search" }).click();
    release();
    await expect(button).toBeEnabled();
    await expect(page.getByText("Late error")).toHaveCount(0);
  });

  test(mode + " prepares four positions before sign-in", async ({ page }) => {
    test.setTimeout(60000);
    await page.addInitScript(() => {
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (when, offset, duration) {
        if (this.buffer?.duration === 3) {
          const root = document.documentElement;
          root.dataset.impacts = String(Number(root.dataset.impacts ?? 0) + 1);
        }
        start.call(this, when, offset, duration);
      };
    });
    const pgn = await readFile(isStandard ? "tests/fixtures/sparring-balanced.pgn" : "tests/fixtures/rating-sparring-" + mode + ".pgn", "utf8");
    const metadata = { ...standard, variant: mode };
    let requests = 0;
    await page.route(endpoint, route => {
      requests++;
      return route.fulfill({ json: isStandard
        ? { sampledUsername: standard.sampledUsername, candidates: [{ pgn, metadata }] }
        : { pgn, metadata } });
    });
    await page.goto(path);
    await page.getByRole("button", { name: start }).click();
    if (!isStandard) {
      await page.getByRole("button", { name: "Start sparring" }).click();
    }
    await expect(page).toHaveURL(/auth\/login/, {timeout: 24000});
    expect(new URL(page.url()).searchParams.get("next")).toBe(path + "?prepared=1");
    const pending = await page.evaluate(mode => JSON.parse(sessionStorage.getItem("yourline.sparring.pending." + mode) ?? "null"), mode);
    expect(pending.set.positions ?? pending.set.moments).toHaveLength(4);
    expect(requests).toBe(1);
    if (isStandard) {
      await page.evaluate(async set => {
        const request = indexedDB.open("yourline-pgn-training", 1);
        await new Promise<void>((resolve, reject) => {
          request.onsuccess = () => {
            const db = request.result;
            const tx = db.transaction("sets", "readwrite");
            const sets = tx.objectStore("sets");
            sets.put(set);
            for (let i = 1; i <= 25; i++) {
              sets.put({ ...set, id: "import-" + i, title: "Import " + i, ratingSparring: null, updatedAt: set.updatedAt + i });
            }
            tx.oncomplete = () => { db.close(); resolve(); };
            tx.onabort = () => reject(tx.error);
          };
          request.onerror = () => reject(request.error);
        });
      }, pending.set);
      await page.goto(path);
      await page.getByRole("button", { name: "Recent games" }).click();
      await page.getByRole("button", { name: pending.set.title }).click();
      const board = page.locator("cg-board").first();
      await expect(board.locator("piece").first()).toBeVisible();
      const line = pending.set.positions[0].master_line;
      const size = await board.evaluate(el => el.getBoundingClientRect().width / 8);
      for (const offset of [0, 2]) {
        const move = line[0].uci;
        await board.click({position: {
          x: (move.charCodeAt(offset) - 96.5) * size,
          y: (8.5 - Number(move[offset + 1])) * size,
        }});
      }
      await expect(page.getByText("Game reply: " + line[1].san).first()).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("data-impacts", "2");
      const started = await page.evaluate(() => performance.timeOrigin);
      await page.getByRole("button", { name: "Leave session" }).click();
      await expect(page.getByRole("button", { name: "Recent games" })).toBeVisible();
      expect(await page.evaluate(() => performance.timeOrigin)).toBe(started);
      expect(requests).toBe(1);
    } else {
      // Use the same four decisions in a disposable guest library to exercise the
      // final review and exit path. No account or remote score writes.
      const startPly = mode === "crazyhouse" ? 18 : 0;
      await page.evaluate(async ({mode, set, startPly}) => {
        const request = indexedDB.open("yourline-variant-rating-sparring", 1);
        await new Promise<void>((resolve, reject) => {
          request.onsuccess = () => {
            const db = request.result;
            const tx = db.transaction("sets", "readwrite");
            const sets = tx.objectStore("sets");
            const record = { schemaVersion: 1, updatedAt: Date.now(), variant: mode,
              set: { ...set, moments: [{
                ply: startPly, fen: set.fullGameFens[startPly],
                masterLineUci: set.fullGameMoves.map((m: { uci: string }) => m.uci).slice(startPly, startPly + 8),
              }] } };
            sets.put(record);
            sets.put({ ...record, ownerId: "other", set: { ...record.set, id: "other", title: "Other account" } });
            tx.oncomplete = () => { db.close(); resolve(); };
            tx.onabort = () => reject(tx.error);
          };
          request.onerror = () => reject(request.error);
        });
      }, { mode, set: pending.set, startPly });
      await page.goto(path);
      await page.getByRole("button", { name: "Recent games" }).click();
      await expect(page.getByText("Other account")).toHaveCount(0);
      await page.getByRole("button", { name: pending.set.title }).click();
      await expect(page.locator("cg-board piece").first()).toBeVisible();
      const finish = page.getByRole("button", { name: /finish now/i });
      await expect(finish).toBeEnabled({timeout: 14000});
      const board = page.locator("cg-board").first();
      await expect.poll(() => board.evaluate(el => {
        const rect = el.getBoundingClientRect();
        return Math.abs(rect.width - rect.height);
      })).toBeLessThan(1);
      // Complete the actual four-move exercise. Once play starts early
      // finish is disabled so partial lines cannot earn comparison credit.
      for (const ply of [0, 2, 4, 6]) {
        const move = pending.set.fullGameMoves[startPly + ply].uci;
        if (move.includes("@")) {
          const pawn = page.getByRole("button", { name: /^white pawn,/ });
          await expect(pawn).toBeEnabled();
          await page.setViewportSize({ width: 390, height: 844 });
          await expect(page.locator('[data-crazyhouse-pocket-row="bottom"]')).toBeVisible();
          await pawn.tap();
          await expect(pawn).toHaveAttribute("aria-pressed", "true");
        }
        const size = await board.evaluate(el => el.getBoundingClientRect().width / 8);
        for (const offset of move.includes("@") ? [2] : [0, 2]) {
          await board.tap({ position: {
            x: (move.charCodeAt(offset) - 96.5) * size,
            y: (8.5 - Number(move[offset + 1])) * size,
          } });
        }
        await expect(page.locator("html")).toHaveAttribute(
          "data-impacts", String(Math.min(7, ply + 2)), { timeout: 10000 },
        );
      }
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await page.getByRole("button", { name: /finish set/i }).first().click();
      await expect(page.getByText(/scoring is still being calibrated/)).toBeVisible();
      await page.getByRole("button", { name: "Back to Rating Sparring" }).click();
      const saved = await page.evaluate(() => localStorage.getItem("yourline.ratingSparring.variantProgress.v1"));
      expect(Object.keys(JSON.parse(saved ?? "{}"))).toHaveLength(0);
      expect(requests).toBe(1);
    }
  });
}
