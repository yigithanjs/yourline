import { expect, test } from "@playwright/test";

test("historical replies, retry and the next game work without installing Maia", async ({
  page,
}) => {
  test.setTimeout(50000);
  await page.goto("/learn/philidor/practice?quiet=1");
  const board = page.locator("cg-board").first();
  const move = async (uci: string) => {
    await expect(page.locator("[data-your-turn]")).toBeVisible();
    const box = (await board.boundingBox())!;
    for (const i of [0, 2]) {
      await board.click({
        position: {
          x: ((104.5 - uci.charCodeAt(i)) * box.width) / 8,
          y: ((Number(uci[i + 1]) - 0.5) * box.height) / 8,
        },
      });
    }
  };
  await move("c5c4");
  await expect(page.getByText(/Bowdler played b4/)).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Move 1 of 2")).toBeVisible();
  await move("c5c4");
  await expect(page.getByText(/Bowdler played b4/)).toBeVisible();
  await move("a6a5");
  await page.locator(".linePair").getByRole("button", { name: "a5" }).click();
  const notation = page.locator(".analysis-notation-tview:visible");
  await expect(notation.locator(".active")).toContainText("a5");
  await expect(notation).toContainText("The pawn on c4");
  await page.locator(".studyBar").getByText("Philidor").click();
  await expect(notation.locator(".active")).toContainText("b5");
  await page.locator(".studyBar").getByText("Your line").click();
  await expect(notation.locator(".active")).toContainText("a5");
  await page.getByRole("button", { name: "Back to comparison" }).click();
  await page.getByRole("button", { name: "Try again" }).click();
  await move("c5c4");
  await expect(page.getByText(/Bowdler played b4/)).toBeVisible();
  await move("b6b5");
  await expect(
    page.getByRole("img", { name: "Matched the master" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  await expect(page.locator(".analysisDesk")).toBeVisible();
  await page.getByRole("button", { name: "Back to comparison" }).click();
  await expect(page.getByText(/whole line/)).toBeVisible();
  await page.getByRole("button", { name: /See the idea/ }).click();
  await page
    .getByRole("button", { name: /Next position/ })
    .click({ timeout: 12000 });
  await expect(page.getByText(/without his f-pawn/)).toBeVisible();
});
