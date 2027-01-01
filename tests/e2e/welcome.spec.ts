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
    "Come back with me",
  );
  await expect(button("Enable voice")).toBeVisible();
  await expect(page.locator(".courseIndex")).toContainText("Introduction");
  const controls=()=>page.locator(".course header button").evaluateAll(els=>els.map(el=>el.getBoundingClientRect().x));
  const initial=await controls();
  const chapter = page.locator(".chapterIntro audio");
  await expect
    .poll(() => chapter.evaluate((a: HTMLAudioElement) => a.currentTime))
    .toBeGreaterThan(0);
  await chapter.evaluate((a: HTMLAudioElement) => {
    a.currentTime = a.duration - 0.2;
  });
  await expect(page.locator(".coach")).toContainText(
    "Capablanca",
  );
  await expect(button("Enable voice")).toBeVisible();
  expect(await controls()).toEqual(initial);
  await button("Next chapter").click();
  await expect(page.locator(".courseIndex")).toContainText("Why the bishop");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("yourline.course.v2:guest:philidor:2")), {timeout:14000}).toBeTruthy();
  await page.locator(".courseIndex").click();
  await button("1. What the pawns tell us").click();
  await button("Replay introduction").click();
  await expect(page.locator(".chapterIntro")).toContainText("Come back with me");
  await expect(button("Enable voice")).toBeVisible();
  await button("Skip intro").click();
  await expect(page.locator(".courseIndex")).toContainText("What the pawns");
  await page.goto("/");
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/welcome");
  await button("Skip").click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/learn/philidor");
  await expect(page.locator(".courseIndex")).toContainText("Why the bishop");
});
