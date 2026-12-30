import { expect, test } from "@playwright/test";

test("Classic opens the original Greco lesson and preserves the sign-in destination", async ({ page }) => {
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Yourline Classic" }).click();
  await expect(page).toHaveURL(/\/classic$/);
  const greco = page.locator('button[data-lesson-id="origins-greco-manuscripts"]');
  await greco.click();
  await page.getByRole("button", { name: /^Start$/i }).click();
  await expect(page).toHaveURL(/\/auth\/login\?/);
  expect(new URL(page.url()).searchParams.get("next")).toBe("/train/lesson/origins-greco-manuscripts");
});

test("the Classic path fits a phone without horizontal scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/classic");
  await expect(page.locator("[data-path-lesson-node]").first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
