import { expect, test } from "@playwright/test";

test("sidebar keeps the icons, logo and path aligned through both transitions", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1060, height: 900 });
  await page.goto("/dashboard");
  await page.locator("#road path[d]").first().waitFor();
  const toggle = page.locator(".clubBrand button[aria-expanded]");
  for (const target of [92, 250]) {
    const samples = await toggle.evaluate(async (button) => {
      const rect = (selector: string) =>
        document.querySelector(selector)!.getBoundingClientRect();
      const measure = () => ({
        width: rect(".clubSidebar").width,
        clearance:
          rect(".clubBrand button svg").left - rect(".clubBrand img").right,
        y: rect('[data-era="2"] h2').top,
        icons: Array.from(
          document.querySelectorAll(".clubLink > svg:first-child"),
          (icon) => {
            const { x, y } = icon.getBoundingClientRect();
            return [x, y];
          },
        ),
      });
      const frames = [measure()];
      (button as HTMLButtonElement).click();
      const start = performance.now();
      do {
        await new Promise(requestAnimationFrame);
        frames.push(measure());
      } while (performance.now() - start < 500);
      return frames;
    });
    expect(samples.at(-1)?.width).toBe(target);
    expect(Math.min(...samples.map((f) => f.clearance))).toBeGreaterThanOrEqual(
      10,
    );
    for (const sample of samples) {
      expect(sample.icons).toEqual(samples[0].icons);
      expect(sample.y).toBeCloseTo(samples[0].y, 0);
    }
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await toggle.click();
  await expect(page.locator(".clubSidebar")).toHaveCSS(
    "transition-duration",
    "0s",
  );
  await page.setViewportSize({ width: 390, height: 800 });
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.locator(".clubBrand span")).toBeVisible();
  await page.locator(".clubBrand button:visible").click();
  await expect(page.getByRole("button", { name: "Open menu" })).toBeVisible();
});

test("mobile navigation keeps focus inside, closes nested menus first and restores focus", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 680 });
  await page.goto("/dashboard");
  const trigger = page.getByRole("button", { name: "Open menu" });
  const panel = page.getByRole("dialog", { name: "Navigation" });
  await expect(trigger).toBeVisible();
  await expect(page.locator(".clubSidebar")).toHaveCSS("visibility", "hidden");
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(panel.locator(".clubBrand button:visible")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(panel.locator(".clubBrand a")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  const profile = panel.locator(".clubProfile button").first();
  await expect(profile).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(profile).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(profile).toHaveAttribute("aria-expanded", "false");
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await page.keyboard.press("Enter");
  await page.setViewportSize({ width: 1200, height: 800 });
  await expect(panel).toHaveCount(0);
  await expect(page.locator(".clubSidebar")).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe("");
});
