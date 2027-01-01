import { expect, test } from "@playwright/test";

test("historical replies, retry and the next game work without installing Maia", async ({
  page,
}) => {
  test.setTimeout(75000);
  await page.goto("/learn/philidor/practice?quiet=1");
  const board = page.locator("cg-board").first();
  await expect(page.getByText(/with his back to the boards/)).toBeVisible();
  await expect(page.locator(".coach small")).toHaveCount(0);
  await expect(board.locator(".last-move")).toHaveCount(2);
  const move = async (uci: string) => {
    await expect(page.locator("[data-your-turn]")).toBeVisible();
    const played = page.locator(".movePrompt [data-filled=true]");
    const count = await played.count();
    const box = (await board.boundingBox())!;
    for (const i of [0, 2]) {
      await board.click({
        position: {
          x: ((104.5 - uci.charCodeAt(i)) * box.width) / 8,
          y: ((Number(uci[i + 1]) - 0.5) * box.height) / 8,
        },
      });
    }
    await expect(played).toHaveCount(count + 1);
  };
  await move("c5c4");
  await expect(page.getByText(/Continue your plan/)).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText(/Play two moves/)).toBeVisible();
  await move("c5c4");
  await expect(page.getByText(/Continue your plan/)).toBeVisible();
  const original = await board.elementHandle();
  const bounds = await board.boundingBox();
  await move("a6a5");
  const notation = page.locator(".analysis-notation-tview:visible");
  await expect(notation.locator(".active")).toContainText("a5");
  expect(
    await board.evaluate((node, initial) => node === initial, original),
  ).toBe(true);
  expect(await board.boundingBox()).toEqual(bounds);
  await expect(
    page.getByRole("button", { name: "Back to path" }),
  ).toBeVisible();
  await expect(notation).toContainText("The pawn on c4");
  await page.locator(".studyBar").getByText("Philidor").click();
  await expect(notation.locator(".active")).toContainText("b5");
  await page.locator(".studyBar").getByText("Your line").click();
  await expect(notation.locator(".active")).toContainText("a5");
  await page.getByRole("button", { name: "Try again" }).click();
  await move("c5c4");
  await expect(page.getByText(/Continue your plan/)).toBeVisible();
  await move("b6b5");
  await expect(
    page.getByRole("img", { name: "Matched the master" }),
  ).toBeVisible();
  const range = notation.locator('[data-part="index"][data-practice]');
  await expect(range).toHaveText(["14", "15"]);
  await board.hover();
  await page.mouse.wheel(0, -120);
  await expect(notation.locator(".active")).toContainText("b4");
  await page.waitForTimeout(100);
  await page.mouse.wheel(0, 120);
  await expect(notation.locator(".active")).toContainText("b5");
  await page.locator(".practiceBar").getByText(/Next/).click();
  await expect(page.getByText(/without his f-pawn/)).toBeVisible();
  await expect(page.locator("cg-board")).toHaveCount(1);
  for (const m of ["g8f6", "d7d5", "f6d5"]) await move(m);
  await expect(range).toHaveText(["5", "6", "7"]);
  await expect(
    notation.locator('[data-part="move"][data-practice]'),
  ).toHaveText(["Nf6", "h3", "d5", "exd5", "Nxd5"]);

  await page.getByRole("button", { name: "Previous position" }).click();
  await expect(range).toHaveText(["14", "15"]);
  await page.getByRole("button", { name: "Next position" }).click();
  await expect(range).toHaveText(["5", "6", "7"]);
  await page.getByRole("button", { name: "Next position" }).click();
  await expect(page.locator("cg-board")).toHaveCount(1);
  for (const m of ["f7f5", "g8f6", "d8e7"]) await move(m);
  await expect(page.locator(".practiceAward")).toBeVisible();
  await expect(notation.locator(".active")).toContainText("Qe7");
  await expect(page.getByText("Analyze your lines")).toHaveCount(0);
  await page.locator(".practiceNext").click();
  await expect(page).toHaveURL(/dashboard/);
});
