import { expect, test } from "@playwright/test";

test("historical replies, retry and the next game work without installing Maia", async ({
  page,
}) => {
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
  await move("b6b5");
  await expect(page.getByText(/whole line/)).toBeVisible();
  await page
    .getByRole("button", { name: /Next position/ })
    .click({ timeout: 12000 });
  await expect(page.getByText(/without his f-pawn/)).toBeVisible();
});
