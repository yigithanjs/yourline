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
  await page
    .getByRole("button", { name: "Save position", exact: true })
    .click();
  const saved = page.locator('.clubSidebar button[title^="e4"]');
  await expect(saved).toBeVisible();
  await saved.click();
  await expect(page).toHaveURL(/snapshot=/);
  await page.reload();
  await expect(page.locator(".analysis-notation-tview")).toContainText("e4");
});

test("mobile imported game starts without placeholder scores", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/train/your-games");
  await page.getByRole("button", { name: /find the move/i }).click();
  await page.getByRole("button", { name: "Load a game" }).click();
  await page.getByRole("button", { name: "PGN", exact: true }).click();
  await page
    .locator("textarea")
    .fill(
      await readFile("tests/fixtures/rating-sparring-standard.pgn", "utf8"),
    );
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByText("Lichess account", { exact: true })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Start guessing" }).click();
  await expect(page.locator("cg-board").first()).toBeVisible();
  await expect(page.getByText("Evaluations", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Leave game" }).click();
  await expect(page.locator("cg-board")).toHaveCount(0);
});

test("navigation stays quiet for quick changes and clears the line on arrival", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await expect(page.locator(".stop .opening")).toHaveCount(0);
  const bar = page.locator(".navigation-loading-bar");
  const start = () =>
    page.evaluate(() =>
      window.dispatchEvent(new Event("yourline:navigation-loading-start")),
    );
  await page.waitForLoadState("networkidle");
  await start();
  await page.waitForTimeout(80);
  await expect(bar).toHaveCount(0);
  await expect(bar).toBeVisible();
  await expect(
    page.getByText("Loading next page", { exact: true }),
  ).toHaveCount(0);
  await page.locator('a.clubLink[href="/train/your-games"]').first().click();
  await expect(page.getByRole("button", { name: "Load a game" })).toBeVisible();
  await expect(bar).toHaveCount(0);
});

test("nested notation merges shared moves, supports five alternatives and restores the cursor", async ({
  page,
}) => {
  test.setTimeout(80000);
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto("/analysis-board");
  const board = page.locator("cg-board").first();
  await expect(board.locator("piece.white.pawn").first()).toBeVisible();
  const tree = page.locator(".analysis-notation-tview:visible");
  const active = tree.locator('[aria-current="step"]');
  async function play(uci: string, san: string) {
    const size = (await board.boundingBox())!.width / 8;
    for (const sq of [uci.slice(0, 2), uci.slice(2)])
      await board.click({
        position: {
          x: (sq.charCodeAt(0) - 96.5) * size,
          y: (8.5 - Number(sq[1])) * size,
        },
      });
    await expect(active.locator("[data-part=san]")).toHaveText(san);
  }
  const jump = async (san: string) => {
    await tree.getByText(san, { exact: true }).first().click({ timeout: 2000 });
  };
  await play("e2e4", "e4");
  await play("e7e5", "e5");
  for (const [uci, san] of [
    ["c7c5", "c5"],
    ["c7c6", "c6"],
    ["e7e6", "e6"],
    ["d7d5", "d5"],
    ["g7g6", "g6"],
  ]) {
    await jump("e4");
    await play(uci, san);
  }
  await jump("c5");
  await play("g1f3", "Nf3");
  await play("d7d6", "d6");
  await jump("c5");
  await play("b1c3", "Nc3");
  await play("b8c6", "Nc6");
  await jump("Nc3");
  await play("e7e6", "e6");
  await play("g2g3", "g3");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(active).toContainText("Nc3");
  await page.keyboard.press("ArrowRight");
  await expect(active).toContainText("e6");
  await jump("Nc3");
  await play("e7e6", "e6");
  await page.keyboard.press("ArrowRight");
  await expect(active).toContainText("g3");
  await expect(tree.locator("[data-part=san]")).toHaveCount(13);
  await page.getByRole("button", { name: "Save position" }).click();
  const saved = page.locator('.clubSidebar button[title*="g3"]').first();
  await saved.click();
  await expect(page).toHaveURL(/snapshot=/);
  await page.reload();
  await expect(active).toContainText("g3");
  await expect(tree.locator("[data-part=san]")).toHaveCount(13);
  expect(
    errors.filter((e) =>
      /unrecognized|key prop|same key|hydration|cannot be a descendant|maximum update depth/i.test(
        e,
      ),
    ),
  ).toEqual([]);
});

test("engine line updates keep the notation anchored", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 850 });
  await page.goto("/analysis-board");
  const board = page.locator("cg-board").first();
  await expect(board.locator("piece.white.pawn").first()).toBeVisible();
  const toggle = page.locator(".stockPanel button[aria-pressed]").first();
  if ((await toggle.getAttribute("aria-pressed")) === "false")
    await toggle.click();
  const gear = page.getByRole("button", { name: "Analysis settings" });
  const lines = page.getByRole("button", { name: "3 engine lines" });
  await expect(lines).toBeHidden();
  await gear.click();
  await lines.click();
  const rating = page.getByRole("slider", { name: "Maia rating" });
  await rating.press("End");
  await expect(rating).toHaveAttribute("aria-valuetext", "2000+");
  await page.keyboard.press("Escape");
  await expect(rating).toBeHidden();
  await expect(page.locator(".maiaStrip summary")).toContainText("2000+");
  const size = await board.evaluate(
    (el) => el.getBoundingClientRect().width / 8,
  );
  const move = async (file: number, from: number, to: number) => {
    for (const row of [from, to])
      await board.click({
        position: { x: (file + 0.5) * size, y: (row + 0.5) * size },
      });
  };
  await move(4, 6, 4);
  const moves = page.locator(".analysis-notation-tview");
  await expect(moves).toContainText("e4");
  await expect(page.locator(".engineVariations button")).toHaveCount(3, {
    timeout: 15000,
  });
  const positions = moves.evaluate(
    (el) =>
      new Promise<number[]>((resolve) => {
        const tops: number[] = [];
        const frame = () => {
          tops.push(el.getBoundingClientRect().top);
          if (
            el.textContent?.includes("e5") &&
            document.querySelectorAll(".engineVariations button").length === 3
          )
            resolve(tops);
          else requestAnimationFrame(frame);
        };
        frame();
      }),
  );
  await move(4, 1, 3);
  await expect(moves).toContainText("e5");
  const tops = await positions;
  expect(tops.length).toBeGreaterThan(1);
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(1);
  await expect(
    page
      .locator(".studyToolbar")
      .getByRole("button", { name: "Save position" }),
  ).toBeVisible();
});

test("analysis board resize keeps tools aligned and restores larger sizes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/analysis-board");
  const handle = page.getByRole("button", { name: /Resize board diagonally/ });
  await expect(handle).toBeVisible();
  const drag = async (delta: number) => {
    const box = (await handle.boundingBox())!;
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + delta, y + delta, { steps: 10 });
    await page.mouse.up();
  };
  const board = page.locator("cg-board").first();
  const width = async () => (await board.boundingBox())?.width ?? 0;
  const aligned = async () => {
    const tools = (await page.locator(".studyToolbar").boundingBox())!;
    const stage = (await page
      .locator(".deskGrid > section:first-child > div")
      .first()
      .boundingBox())!;
    const notation = (await page
      .locator(".deskGrid > aside")
      .first()
      .boundingBox())!;
    expect(Math.abs(tools.x - stage.x)).toBeLessThan(1);
    expect(Math.abs(tools.width - stage.width)).toBeLessThan(1);
    expect(Math.abs(notation.height - stage.height)).toBeLessThan(1);
    expect(stage.y + stage.height).toBeLessThanOrEqual(1080);
  };
  await drag(-400);
  await expect.poll(width).toBeLessThan(560);
  await aligned();
  await drag(560);
  await expect.poll(width).toBeGreaterThan(990);
  await aligned();
  const large = await width();
  await page.reload();
  await expect.poll(width).toBe(large);
  await aligned();
  await page.setViewportSize({ width: 375, height: 720 });
  await expect(handle).toBeHidden();
  await expect.poll(width).toBeLessThanOrEqual(375);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await expect.poll(width).toBe(large);
});

test("custom positions and annotated PGN stay playable", async ({ page }) => {
  await page.goto("/analysis-board");
  await page.getByRole("button", { name: "Show FEN and PGN" }).click();
  const fen = page.getByRole("textbox", { name: "FEN", exact: true });
  await fen.fill("8/8/2k5/8/8/4K3/8/8_b");
  await fen.press("Enter");
  const pgn = page.getByRole("textbox", { name: "PGN", exact: true });
  await expect(pgn).toHaveValue(/SetUp "1"/);
  await pgn.fill("1.e4!? {[%cal Ge2e4] [%csl Rd4] [%clk 0:05:00]} (1.d4!) *");
  await page.getByRole("button", { name: "Apply PGN" }).click();
  await expect(page.locator(".analysis-notation-tview")).toContainText("e4!?");
  await expect(page.locator(".analysis-notation-tview")).toContainText(
    "Clock 0:05:00",
  );
  await expect(page.locator("cg-container svg line")).toHaveCount(1);
  await expect(page.locator("cg-container svg circle")).toHaveCount(1);
  await expect(pgn).toHaveValue(/e4 \$5/);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PGN" }).click();
  expect((await download).suggestedFilename()).toBe("yourline.pgn");
});

test("variant board keeps a mixed collection and restores a saved branch", async ({
  page,
}) => {
  await page.goto("/analysis-board");
  await page.getByRole("button", { name: "Show FEN and PGN" }).click();
  const pgn = page.getByRole("textbox", { name: "PGN", exact: true });
  await pgn.fill('1.e4 e5 *\n\n[Variant "Antichess"]\n\n1.e4 d5 *');
  await page.getByRole("button", { name: "Apply PGN" }).click();
  await page.getByRole("button", { name: "Next game" }).click();
  await page.getByText("Fairy-Stockfish").click();
  await expect(page.locator(".variantTools").first()).toContainText(/Depth/, {
    timeout: 20000,
  });
  await page.keyboard.press("ArrowLeft");
  const board = page.locator("cg-board").first();
  const unit = await board.evaluate(
    (el) => el.getBoundingClientRect().width / 8,
  );
  for (const y of [1.5, 2.5])
    await board.click({ position: { x: unit * 4.5, y: y * unit } });
  await expect(page.locator(".analysis-notation-tview")).toContainText("e6");
  await page.getByRole("button", { name: "Previous game" }).click();
  await expect(page.locator(".analysis-notation-tview")).toContainText("e5");
  await page.getByRole("button", { name: "Next game" }).click();
  await expect(
    page.locator(".analysis-notation-tview .active").last(),
  ).toContainText("e6");
  await page.getByRole("button", { name: "Save position" }).click();
  await expect(page.getByText("Position saved")).toBeVisible();
  await page.getByText("Antichess · e6", { exact: true }).first().click();
  await expect(page).toHaveURL(/snapshot=/);
  await page.reload();
  await expect(
    page.locator(".analysis-notation-tview .active").last(),
  ).toContainText("e6");
});
