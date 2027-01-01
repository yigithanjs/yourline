import legacy from "../fixtures/philidor-v1.json";
// Exercise the ungrouped player, branch badges and legacy controls using the original lesson.
import { test, expect, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/course?id=philidor", route => route.fulfill({ json: legacy }));
});

test.use({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function visibility(page: Page, hidden: boolean) {
  await page.evaluate(value => {
    Object.defineProperty(document, "hidden", { value, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}

test("Philidor keeps the board and Continue visible when rotated", async ({ page }) => {
  await page.goto("/learn/philidor");
  await page.getByRole("button", { name: "Skip intro" }).click();
  await button(page, "Auto-advance").tap();
  for (const [width, height] of [[375,667], [667,375], [812,375], [844,390], [320,640]]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator("cg-board")).toBeInViewport({ ratio: 0.999 });
    await expect(button(page, "Continue")).toBeInViewport({ ratio: 0.999 });
    await expect.poll(() => page.evaluate(() => document.body.scrollWidth)).toBe(width);
    await expect.poll(() => page.evaluate(() => document.body.scrollHeight)).toBeLessThanOrEqual(height);
  }
});

test("pausing and backgrounding preserve the remaining reflection time", async ({ page }) => {
  await page.goto("/learn/philidor");
  await page.getByRole("button", { name: "Skip intro" }).click();
  await button(page, "Mute voice").tap();
  const voice = page.locator(".coach audio");
  await expect.poll(() => voice.evaluate((el: HTMLAudioElement) => el.duration)).toBeGreaterThan(0);
  await voice.evaluate((el: HTMLAudioElement) => { el.currentTime = el.duration - 0.1; });
  const timer = page.locator('.courseActions[data-flow="next"]');
  await expect(timer).toBeVisible();
  await page.waitForTimeout(900);
  await button(page, "Pause lesson").tap();
  await expect(timer).toHaveAttribute("data-paused","true");
  await visibility(page, true);
  await button(page, "Resume lesson").tap();
  await page.waitForTimeout(5700);
  await expect(timer).toHaveAttribute("data-paused","true");
  await expect(page.locator(".courseIndex")).toContainText("1 /");
  await visibility(page, false);
  await expect(timer).not.toHaveAttribute("data-paused","true");
  await expect(page.locator(".courseIndex")).toContainText("2 /", { timeout: 4800 });
});

test("a pending narration request falls back to reading and never replays late", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = function () {
      this.dataset.tries = String(Number(this.dataset.tries ?? 0) + 1);
      return new Promise<void>(() => {});
    };
  });
  await page.goto("/learn/philidor");
  await page.getByRole("button", { name: "Skip intro" }).click();
  await expect(page.locator(".coach .unread").first()).toBeVisible();
  await expect(page.locator(".coach .unread")).toHaveCount(0, { timeout: 8000 });
  const attempts = await page.locator(".coach audio").getAttribute("data-tries");
  expect(attempts).toBeTruthy();
  await button(page, "Pause lesson").tap();
  await button(page, "Resume lesson").tap();
  await expect(page.locator(".coach audio")).toHaveAttribute("data-tries", attempts!);
  await expect(page.locator('.courseActions[data-flow="next"]')).toBeVisible({ timeout: 16000 });
});

test("touch guessing holds the reply in the background and plays each impact once", async ({ page }) => {
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (when, offset, duration) {
      if (this.buffer?.duration === 3) {
        const root = document.documentElement;
        root.dataset.hits = (root.dataset.hits ?? "") + offset + ",";
      }
      start.call(this, when, offset, duration);
    };
  });
  await page.goto("/train/guess-the-move");
  await button(page, "Play as Morphy").tap();
  const board = page.locator("cg-board").first();
  await expect(board.locator("piece.white.pawn").first()).toBeVisible();
  await expect(button(page, "Leave game")).toBeInViewport({ ratio: 1 });
  await button(page, "Flip board").tap();
  await expect(page.locator(".orientation-black").first()).toBeVisible();
  await button(page, "Reset view").tap();
  await expect(page.locator(".orientation-white").first()).toBeVisible();
  const size = await board.evaluate(el => el.getBoundingClientRect().width / 8);
  for (const row of [6, 4]) await board.tap({ position: { x: size * 4.5, y: size * (row + 0.5) } });
  await expect(page.locator("html")).toHaveAttribute("data-hits", "0,");
  await visibility(page, true);
  await page.waitForTimeout(1350);
  await expect(page.getByRole("heading", { name: "Exactly." })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-hits", "0,");
  await visibility(page, false);
  await expect(page.getByText(/Move 2 .* White to play/)).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-hits", "0,0.5,");
});
