import legacy from "../fixtures/philidor-v1.json";
// Exercise the ungrouped player, branch badges and legacy controls using the original lesson.
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/course?id=philidor", route => route.fulfill({ json: legacy }));
});

test("only student moves get badges and the main game resumes automatically", async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.goto("/learn/philidor");
  await page.getByRole("button", { name: "Skip intro" }).click();
  await page.getByRole("button", { name: "Mute voice" }).click();
  await page.locator(".courseIndex").click();
  await page
    .locator(".chapters button")
    .filter({ hasText: "Brühl · Your line" })
    .click();
  await expect(page.locator(".coach small, .coach strong")).toHaveCount(0);
  await expect(page.locator(".coach button")).toHaveCount(0);
  const board = page.locator("cg-board");
  async function play(from: string, to: string) {
    const square = await board.evaluate(
      (el) => el.getBoundingClientRect().width / 8,
    );
    for (const sq of [from, to])
      await board.click({
        position: {
          x: (104.5 - sq.charCodeAt(0)) * square,
          y: (Number(sq[1]) - 0.5) * square,
        },
      });
  }
  await page.waitForTimeout(1200);
  const cue = page.locator(".courseBoard[data-your-turn]");
  await expect(cue).toBeVisible();
  await play("d6", "d5");
  await expect(cue).toHaveCount(0);
  await expect(page.locator(".courseBadge")).toBeVisible();
  await expect(page.locator(".coach")).toContainText("there’s a catch");
  await expect(page.locator(".courseBoard")).toHaveClass(/alternate/);
  await expect(page.locator(".courseBadge")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Continue", exact: true }),
  ).toBeVisible();
  await expect(page.locator('.courseActions[data-flow="next"]')).toBeVisible({
    timeout: 11000,
  });
  await expect(page.locator(".coach")).toContainText(
    "how Philidor approached it",
    {
      timeout: 13500,
    },
  );
  await expect(page.locator(".courseBoard")).not.toHaveClass(/alternate/);
  await expect(page.locator(".courseBadge")).toHaveCount(0);
  await expect(page.locator(".coach")).toContainText(
    "Philidor’s first decision",
    { timeout: 13500 },
  );
  await page.getByRole("button", { name: "Previous scene" }).click();
  for (const [a, b] of [
    ["e5", "e4"],
    ["d6", "d5"],
    ["f8", "d6"],
  ]) {
    await expect(page.locator(".coach [role=status]")).toHaveText("Your line");
    await expect(cue).toBeVisible();
    await play(a, b);
    await expect(cue).toHaveCount(0);
    await expect(
      page.getByRole("img", { name: "Matched the master" }),
    ).toBeVisible();
    if (a !== "f8")
      await expect(page.locator(".coach [role=status]")).toHaveText(
        "Opponent’s reply",
      );
  }
  await expect(page.locator(".coach")).toContainText("exactly as Philidor did");
  await expect(page.locator('.courseActions[data-flow="next"]')).toBeVisible({
    timeout: 10000,
  });
  await expect(page.locator(".coach")).toContainText(
    "Philidor’s first decision",
    { timeout: 7500 },
  );
});

test("anonymous users cannot view staff data or write drafts", async ({
  request,
  baseURL,
}) => {
  expect((await request.get("/api/course/admin?users=1")).status()).toBe(403);
  expect(
    (
      await request.post("/api/course/admin", {
        headers: { Origin: new URL(baseURL!).origin },
        data: { action: "draft" },
      })
    ).status(),
  ).toBe(403);
});

test("pause holds narration, header pauses auto-advance and manual mode persists", async ({
  page,
}) => {
  await page.goto("/learn/philidor");
  await page.getByRole("button", { name: "Skip intro" }).click();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const audio = page.locator(".coach audio");
  await button("Pause lesson").click();
  await expect
    .poll(() => audio.evaluate((a: HTMLAudioElement) => a.paused))
    .toBe(true);
  const at = await audio.evaluate((a: HTMLAudioElement) => a.currentTime);
  await button("Resume lesson").click();
  await expect
    .poll(() => audio.evaluate((a: HTMLAudioElement) => a.currentTime))
    .toBeGreaterThan(at + 0.15);
  const finish = () =>
    audio.evaluate((a: HTMLAudioElement) => {
      a.currentTime = a.duration - 0.15;
    });
  await finish();
  const timer = page.locator('.courseActions[data-flow="next"]');
  await expect(timer).toBeVisible();
  await expect(button("Stay on this scene")).toHaveCount(0);
  await button("Pause lesson").click();
  await expect(timer).toHaveAttribute("data-paused", "true");
  await page.waitForTimeout(5700);
  await expect(page.locator(".courseIndex")).toContainText("1 /");
  await button("Continue").click();
  await expect(button("Auto-advance")).toHaveAttribute("aria-pressed", "true");
  await expect
    .poll(() => audio.evaluate((a: HTMLAudioElement) => a.currentTime))
    .toBeGreaterThan(0);
  await finish();
  await expect(timer).toBeVisible();
  await expect(page.locator(".courseActions")).toHaveAttribute(
    "data-flow",
    "next",
  );
  await button("Auto-advance").click();
  await expect(timer).toHaveCount(0);
  await page.reload();
  await expect(button("Auto-advance")).toHaveAttribute("aria-pressed", "false");
  await expect(button("Continue")).toBeVisible();
});

test("a guest resumes a newly published master from the path and starts fresh after revision", async ({
  page,
}) => {
  let revision = 100;
  await page.route("**/api/course?*", (route) => {
    const params = new URL(route.request().url()).searchParams;
    const scene = {
      label: "Fixture",
      fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      side: "white",
      mode: "talk",
      variation: false,
      line: [],
      branches: [],
      success: "",
      auto: false,
      pace: 1600,
      text: "Fixture",
      audio: "",
      times: [],
      cues: [],
    };
    return route.fulfill({
      headers: { "X-Lesson-Revision": String(revision) },
      json: params.has("catalog")
        ? { morphy: revision }
        : {
            id: "morphy",
            version: 1,
            title: "Fixture",
            sources: "",
            scenes: [scene, scene],
          },
    });
  });
  const continueButton = page.getByRole("button", {
    name: "Continue",
    exact: true,
  });
  await page.goto("/learn/morphy");
  await continueButton.click();
  await expect(page.locator(".courseIndex")).toContainText("2 /");
  await page.getByRole("button", { name: "Leave lesson" }).click();
  const portrait = page.locator('[data-player="morphy"] .entryButton');
  await portrait.click();
  const bar = page.getByRole("progressbar", { name: "Lesson progress" });
  const restart = page.getByRole("button", { name: "Start over" });
  await expect(bar).toHaveJSProperty("position", 0.5);
  await restart.click();
  await expect(page.locator(".courseIndex")).toContainText("1 /");
  await expect(page.locator(".courseBoard[data-your-turn]")).toHaveCount(0);
  await expect(page).toHaveURL(/learn\/morphy$/);
  await page.getByRole("button", { name: "Leave lesson" }).click();
  await portrait.click();
  await expect(bar).toHaveJSProperty("position", 0.5);
  await page.getByRole("button", { name: "Continue lesson" }).click();
  await expect(page.locator(".courseIndex")).toContainText("2 /");
  await page.getByRole("button", { name: "Finish lesson" }).click();
  await portrait.click();
  await expect(page.getByRole("button", { name: "Play again" })).toBeVisible();
  await expect(restart).toHaveCount(0);
  await expect(bar).toHaveCount(0);
  revision++;
  await page.goto("/learn/morphy");
  await expect(page.locator(".courseIndex")).toContainText("1 /");
});

test("scene navigation can be dismissed by keyboard or touch without advancing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/learn/philidor");
  await page.getByRole("button", { name: "Skip intro" }).click();
  const toggle = page.locator(".courseIndex");
  await toggle.focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("dialog", { name: "Scenes and sources" });
  await expect(menu.locator('[aria-current="true"]')).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(toggle).toBeFocused();
  await toggle.click();
  await page.mouse.click(15, 18);
  await expect(menu).toHaveCount(0);
  await expect(toggle).toContainText("1 /");
  await expect(page).toHaveURL(/learn\/philidor/);
});

test("a real question waits for a move with no auto-advance", async ({
  page,
}) => {
  await page.goto("/learn/philidor");
  await page.getByRole("button", { name: "Skip intro" }).click();
  await page.locator(".courseIndex").click();
  await page
    .locator(".chapters button")
    .filter({ hasText: "Brühl · Your line" })
    .click();
  await expect(page.locator(".movePrompt")).toContainText("Move a piece");
  const audio = page.locator(".coach audio");
  await expect
    .poll(() => audio.evaluate((a: HTMLAudioElement) => a.duration))
    .toBeGreaterThan(0);
  await audio.evaluate((a: HTMLAudioElement) => {
    a.currentTime = a.duration - 0.1;
  });
  await expect
    .poll(() => audio.evaluate((a: HTMLAudioElement) => a.ended))
    .toBe(true);
  await expect(page.locator(".courseActions")).toHaveCount(0);
  await page.waitForTimeout(5800);
  await expect(page.locator(".courseBoard[data-your-turn]")).toBeVisible();
  await expect(page.locator(".movePrompt")).toContainText("Your line");
});

test("Philidor keeps the controls fixed and narration advances past a rhetorical question", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/learn/philidor");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const pause = button("Pause lesson");
  const location = async () =>
    page.locator(".course header button").nth(4).boundingBox();
  await expect(page.locator(".courseIndex")).toContainText("0 /");
  const initial = await location();
  await button("Skip intro").click();
  await expect(pause).toBeVisible();
  expect(await location()).toEqual(initial);
  await button("Next scene").click();
  await expect(page.locator(".courseIndex")).toContainText("2 /");
  await page.locator(".courseIndex").click();
  await page.getByText("Philidor’s question", { exact: false }).click();
  const audio = page.locator(".coach audio");
  await expect
    .poll(() => audio.evaluate((a: HTMLAudioElement) => a.duration))
    .toBeGreaterThan(0);
  await audio.evaluate((a: HTMLAudioElement) => {
    a.currentTime = a.duration - 0.2;
  });
  await expect(page.locator(".coach p")).toContainText("useful?");
  await expect(page.locator(".courseIndex")).toContainText("10 /");
  expect(await location()).toEqual(initial);
});

test("partial matches get voiced credit and the final board opens in place", async ({
  page,
}) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/learn/philidor");
  await button("Skip intro").click();
  await button("Auto-advance").click();
  await page.locator(".courseIndex").click();
  await page.getByText("Brühl · Your line").click();
  const board = page.locator("cg-board");
  for (const pair of [
    ["e5", "e4"],
    ["d6", "d5"],
    ["b8", "d7"],
  ]) {
    await expect(page.locator(".courseBoard[data-your-turn]")).toBeVisible();
    await page.waitForTimeout(300);
    const size = (await board.boundingBox())!.width / 8;
    for (const q of pair)
      await board.click({
        position: {
          x: (104.5 - q.charCodeAt(0)) * size,
          y: (Number(q[1]) - 0.5) * size,
        },
      });
    await expect(page.locator(".courseBoard[data-your-turn]")).toHaveCount(0);
  }
  await expect(page.locator(".coach")).toContainText("both pawn moves");
  await expect(page.locator(".coach audio")).toHaveAttribute("src", /line-68/);
  await button("Continue").click();
  const audio = page.locator(".coach audio");
  await expect(audio).toHaveAttribute("src", /line-69/);
  await expect(board.locator("square.last-move")).toHaveCount(0);
  await expect(board.locator("square.last-move")).toHaveCount(2);
  await page.locator(".courseIndex").click();
  await page.getByText("Philidor’s principle").click();
  await expect
    .poll(() => audio.evaluate((a: HTMLAudioElement) => a.duration))
    .toBeGreaterThan(0);
  await audio.evaluate(
    (a: HTMLAudioElement) => (a.currentTime = a.duration - 0.1),
  );
  await button("Analyze positions").click();
  const tree = page.locator(".analysis-notation-tview:visible");
  const active = tree.locator('[aria-current="step"]');
  await expect(active).toHaveText(/Bb1/, { timeout: 15000 });
  await expect(tree.locator('[data-path^="main."]')).toHaveCount(79);
  await page.locator(".reviewTitle").click();
  await page.locator(".positionList button").filter({hasText: "Brühl"}).click();
  await expect(tree.locator('[data-path^="main."]')).toHaveCount(94);
  await expect(tree).toContainText("Your line");
  await expect(tree).toContainText("Nf3");
  const attempt = tree
    .locator("[data-student=true]")
    .filter({ hasText: "Nbd7" });
  await attempt.click();
  await expect(active).toContainText("Nbd7");
  await button("Next position").click();
  await expect(active).toContainText("Bb1");
  await button("Previous position").click();
  await expect(active).toContainText("Nbd7");
  await button("Save position").click();
  await expect(button("Saved")).toBeVisible();
  await page.goto("/analysis-board");
  await page.locator('.clubSidebar button[title*="Nbd7"]').first().click();
  await expect(active).toContainText("Nbd7");
  await expect(tree).toContainText("Your line");
});

test("Atwood advances past the space assessment and remembers an improvement", async ({
  page,
}) => {
  await page.goto("/learn/philidor");
  await page.getByRole("button", { name: "Skip intro" }).click();
  await page.locator(".courseIndex").click();
  await page.getByText("Atwood · The position").click();
  const audio = page.locator(".coach audio");
  await expect
    .poll(() => audio.evaluate((a: HTMLAudioElement) => a.duration))
    .toBeGreaterThan(0);
  await audio.evaluate((a: HTMLAudioElement) => (a.currentTime = 12.4));
  await expect(page.locator(".coach")).toContainText("a lot of space");
  await expect(page.locator(".courseIndex")).toContainText("11 /", {
    timeout: 13000,
  });
  await page.getByRole("button", { name: "Next scene" }).click();
  const board = page.locator("cg-board");
  for (const [a, b] of [
    ["c5", "c4"],
    ["b5", "b4"],
    ["b4", "b3"],
  ]) {
    await expect(page.locator(".courseBoard[data-your-turn]")).toBeVisible();
    await page.waitForTimeout(300);
    const size = (await board.boundingBox())!.width / 8;
    for (const q of [a, b])
      await board.click({
        position: {
          x: (104.5 - q.charCodeAt(0)) * size,
          y: (Number(q[1]) - 0.5) * size,
        },
      });
    await expect(page.locator(".courseBoard[data-your-turn]")).toHaveCount(0);
  }
  await expect(page.locator(".coach")).toContainText("stronger than");
  await page.getByRole("button", { name: "Next scene" }).click();
  await expect(page.locator(".coach audio")).toHaveAttribute("src", /line-71/);
  await page.getByRole("button", { name: "Next scene" }).click();
  await expect(page.locator(".coach")).toContainText(
    "You spotted the improvement",
  );
  await expect(audio).toHaveAttribute("src", /line-72/);
});
