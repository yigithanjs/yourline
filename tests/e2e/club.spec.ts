import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("featured portraits start the selected game and continue after a miss", async ({
  page,
}) => {
  await page.goto("/train/guess-the-move");
  await expect(
    page.getByRole("heading", { name: "Paul Morphy" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Next game" }).click();
  await expect(
    page.getByRole("heading", { name: "Adolf Anderssen" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Previous game" }).click();
  await page.getByRole("button", { name: "Play as Morphy" }).click();
  const board = page.locator("cg-board").first();
  await expect(board.locator("piece.white.pawn").first()).toBeVisible();
  for (const [file, reply] of [
    [4, "Exactly."],
    [3, "Morphy played Nf3."],
  ] as const) {
    const size = await board.evaluate(
      (el) => el.getBoundingClientRect().width / 8,
    );
    for (const row of [6, 4])
      await board.click({
        position: { x: (file + 0.5) * size, y: (row + 0.5) * size },
      });
    await expect(
      page.getByRole("heading", { name: reply, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(
        file === 4 ? "Move 2 · White to play" : "Move 3 · White to play",
      ),
    ).toBeVisible();
  }
  await page.getByRole("button", { name: "Leave game" }).click();
  await expect(
    page.getByRole("button", { name: "Play as Morphy" }),
  ).toBeVisible();
});
test("mobile library opens the PGN importer without a horizontal scrollbar", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/train/your-games");
  await page.getByRole("button", { name: "Load a game" }).click();
  await page.getByRole("button", { name: "PGN", exact: true }).click();
  await expect(page.locator("textarea").first()).toBeVisible();
  expect(
    await page
      .locator("main")
      .evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
});

test("the analysis board replaces the empty state with playable notation", async ({
  page,
}) => {
  await page.goto("/analysis-board");
  const board = page.locator("cg-board").first();
  await expect(page.locator(".clubNotationEmpty")).toBeVisible();
  await expect(board.locator("piece.white.pawn").first()).toBeVisible();
  const size = await board.evaluate(
    (el) => el.getBoundingClientRect().width / 8,
  );
  for (const row of [6, 4])
    await board.click({ position: { x: 4.5 * size, y: (row + 0.5) * size } });
  await expect(page.locator(".clubNotationEmpty")).toHaveCount(0);
  await expect(page.locator(".analysis-notation-tview")).toContainText("e4");
  await page.getByRole("button", { name: "Save analysis", exact: true }).click();
  const saved = page.locator('.clubSidebar button[title="e4"]');
  await expect(saved).toBeVisible();
  await saved.click();
  await expect(page).toHaveURL(/snapshot=/);
  await page.reload();
  await expect(page.locator(".analysis-notation-tview")).toContainText("e4");
});

test("mobile imported game starts without placeholder scores", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/train/your-games");
  await page.getByRole("button", { name: /find the move/i }).click();
  await page.getByRole("button", { name: "Load a game" }).click();
  await page.getByRole("button", { name: "PGN", exact: true }).click();
  await page.locator("textarea").fill(await readFile("tests/fixtures/rating-sparring-standard.pgn", "utf8"));
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByText("Lichess account", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Start guessing" }).click();
  await expect(page.locator("cg-board").first()).toBeVisible();
  await expect(page.getByText("Evaluations", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Leave game" }).click();
  await expect(page.locator("cg-board")).toHaveCount(0);
});

test("navigation stays quiet for quick changes and clears the line on arrival", async ({page}) => {
  await page.goto("/dashboard");
  await expect(page.locator(".stop .opening")).toHaveCount(0);
  const bar = page.locator(".navigation-loading-bar");
  const start = () => page.evaluate(() => window.dispatchEvent(new Event("yourline:navigation-loading-start")));
  await page.waitForLoadState("networkidle");
  await start();
  await page.waitForTimeout(80);
  await expect(bar).toHaveCount(0);
  await expect(bar).toBeVisible();
  await expect(page.getByText("Loading next page", { exact: true })).toHaveCount(0);
  await page.locator('a.clubLink[href="/train/your-games"]').first().click();
  await expect(page.getByRole("button", {name: "Load a game"})).toBeVisible();
  await expect(bar).toHaveCount(0);
});
