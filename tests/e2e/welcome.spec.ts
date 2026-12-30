import { test, expect } from "@playwright/test";

test("George introduces Philidor once, with replay and a muted handoff", async ({
  page,
}) => {
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Mute").click();
  await button("Begin").click();
  const audio = page.locator(".firstVisit audio");
  await expect
    .poll(() => audio.evaluate((a: HTMLAudioElement) => a.currentTime))
    .toBeGreaterThan(0);
  await button("Pause").click();
  await expect(audio).toHaveJSProperty("paused", true);
  await button("Resume").click();
  await audio.evaluate((a: HTMLAudioElement) => {
    a.currentTime = 43;
  });
  await expect(page.locator(".dateRoll")).toHaveText("1749");
  await expect(
    page.getByText("François-André Philidor", { exact: true }),
  ).toBeVisible();
  await audio.evaluate((a: HTMLAudioElement) => {
    a.currentTime = a.duration - 0.3;
  });
  await button("Meet Philidor").click();
  await expect(page.locator(".chapterIntro .dateRoll")).toHaveText("1749");
  await expect(page.locator(".chapterIntro")).toContainText(
    "When you look at a chess position",
  );
  await expect(button("Enable voice")).toBeVisible();
  const chapter = page.locator(".chapterIntro audio");
  await expect
    .poll(() => chapter.evaluate((a: HTMLAudioElement) => a.currentTime))
    .toBeGreaterThan(8);
  for (const [at, focus] of [
    [22, "pawn"],
    [32, "knight"],
    [39, "bishop"],
    [46, "rook"],
    [50, "all"],
  ] as const) {
    await chapter.evaluate((a: HTMLAudioElement, t) => {
      a.currentTime = t;
    }, at);
    await expect(page.locator(".revealPosition")).toHaveAttribute(
      "data-focus",
      focus,
    );
  }
  await chapter.evaluate((a: HTMLAudioElement) => {
    a.currentTime = a.duration - 0.2;
  });
  await expect(page.locator(".coach")).toContainText(
    "How much is a bishop worth?",
  );
  await expect(button("Enable voice")).toBeVisible();
  await button("Continue").click();
  await expect(page.locator(".courseIndex")).toContainText("2 /");
  await button("Previous scene").click();
  await button("Replay introduction").click();
  await expect(page.locator(".chapterIntro")).toContainText("Let’s go back to seventeen forty-nine");
  await expect(button("Enable voice")).toBeVisible();
  await button("Skip intro").click();
  await expect(page.locator(".courseIndex")).toContainText("1 /");
  await page.goto("/");
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/welcome");
  await button("Skip").click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/learn/philidor");
  await expect(page.locator(".courseIndex")).toContainText("2 /");
});
