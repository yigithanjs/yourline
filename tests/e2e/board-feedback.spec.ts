import { expect, test } from "@playwright/test";

test("Continue keeps the same position still on every frame", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("yourline.course.autoAdvance", "off"));
  await page.goto("/learn/philidor");
  await page.getByRole("button", { name: "Skip intro" }).click();
  await expect(page.locator(".courseIndex")).toContainText("1 /");
  const button = page.getByRole("button", { name: "Continue", exact: true });
  await expect(button).toBeVisible();
  await page.waitForTimeout(350);
  const frames = await button.evaluate(async el => {
    const measure = () => Array.from(document.querySelectorAll(".courseBoard cg-board piece:not(.ghost)"))
      .map(piece => piece.className + ":" + (piece as HTMLElement).style.transform).sort().join("|");
    const results = [measure()];
    (el as HTMLElement).click();
    const until = performance.now() + 400;
    do {
      await new Promise(requestAnimationFrame);
      results.push(measure());
    } while (performance.now() < until);
    return [...new Set(results)];
  });
  await expect(page.locator(".courseIndex")).toContainText("2 /");
  expect(frames[0]).toContain("king");
  expect(frames).toHaveLength(1);
});

test("analysis plays one decoded sample per move and a distinct capture", async ({ page }) => {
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
  await page.goto("/analysis-board");
  const board = page.locator("cg-board").first();
  await expect(board.locator("piece.white.pawn").first()).toBeVisible();
  const size = await board.evaluate(el => el.getBoundingClientRect().width / 8);
  for (const [from, to, expected] of [
    ["e2", "e4", "0,"], ["d7", "d5", "0,0.5,"], ["e4", "d5", "0,0.5,1,"],
  ]) {
    for (const square of [from, to]) {
      await board.click({ position: {
        x: (square.charCodeAt(0) - 96.5) * size, y: (8.5 - Number(square[1])) * size,
      } });
    }
    await expect(page.locator("html")).toHaveAttribute("data-hits", expected);
  }
  expect(await page.evaluate(() => performance.getEntriesByType("resource")
    .filter(entry => entry.name.endsWith("/board-foley.wav")).length)).toBe(1);
});
