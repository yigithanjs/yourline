import { test, expect } from "@playwright/test";

test("chapter menu opens practice without waiting or playing through the lesson", async ({
  page,
}) => {
  await page.goto("/learn/philidor?start=beginning&quiet=1");
  await page.locator(".courseIndex").click();
  await page.locator(".jumpPractice").click();
  await expect(
    page.getByRole("progressbar", { name: "Practice progress" }),
  ).toHaveAttribute("max", "3");
  await page.getByRole("button", { name: "Next position" }).click();
  await expect(page.locator(".coach")).toContainText("Leycester");
  await page.locator(".courseIndex").click();
  await page.locator(".positionList").getByText("Brühl").click();
  await expect(page.locator(".coach")).toContainText("Brühl");
  await page.getByRole("button", { name: "Previous position" }).click();
  await expect(page.locator(".coach")).toContainText("Leycester");
});

for (const black of [false, true])
  test(
    "promotion stays on the destination file " + (black ? "black" : "white"),
    async ({ page }) => {
      await page.goto("/analysis-board");
      await page.getByRole("button", { name: "Show FEN and PGN" }).click();
      const fen = page.getByRole("textbox", { name: "FEN", exact: true });
      await fen.fill(
        black
          ? "7k/8/8/8/8/8/1p6/7K b - - 0 1"
          : "7k/1P6/8/8/8/8/8/7K w - - 0 1",
      );
      await fen.press("Enter");
      const board = page.locator("cg-board").first();
      await expect(board.locator("piece.pawn")).toHaveCount(1);
      const play = async () => {
        const b = (await board.boundingBox())!;
        for (const rank of black ? [6, 7] : [1, 0])
          await board.click({
            position: {
              x: (b.width * 1.5) / 8,
              y: (b.height * (rank + 0.5)) / 8,
            },
          });
      };
      await play();
      const dialog = page.getByRole("dialog", { name: "Promote pawn" });
      await expect(dialog.getByRole("button")).toHaveCount(4);
      const q = dialog.getByRole("button", { name: "Promote to Queen" });
      const b = (await board.boundingBox())!,
        box = (await q.boundingBox())!;
      expect(Math.abs(box.x - b.x - b.width / 8)).toBeLessThan(2);
      expect(
        Math.abs(box.y - b.y - ((black ? 7 : 0) * b.height) / 8),
      ).toBeLessThan(2);
      await expect(q.locator("piece")).not.toHaveCSS(
        "background-image",
        "none",
      );
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await play();
      await dialog.getByRole("button", { name: "Promote to Knight" }).click();
      await expect(board.locator("piece.knight")).toHaveCount(1);
      await expect(
        page.locator(".analysis-notation-tview:visible"),
      ).toContainText("=N");
    },
  );
