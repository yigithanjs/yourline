import { test, expect } from "@playwright/test";

test("a disconnected lesson reopens on reconnect without abandoning the current path", async ({ page }) => {
  let online = false;
  let reads = 0;
  await page.route("**/api/course?id=philidor", route => {
    reads++;
    return online ? route.fulfill({ json: {
      id: "philidor", version: 1, title: "Fixture", sources: "",
      scenes: [{ label: "Test", mode: "talk", side: "white", variation: false, line: [], branches: [],
        fen: "7k/8/8/8/8/8/8/K7 w - - 0 1", pace: 1500, text: "Recovered", audio: "", times: [], cues: [] }],
    } }) : route.abort("internetdisconnected");
  });
  await page.goto("/learn/philidor");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect.poll(() => reads).toBe(2);
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  online = true;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.locator(".coach")).toContainText("Recovered");
  expect(reads).toBe(3);
});

test("an open dashboard reflects a second tab's guest lesson without a refresh", async ({ page, context }) => {
  await page.route("**/api/course?catalog", route => route.fulfill({ json: { philidor: 1 } }));
  await page.goto("/dashboard");
  await page.locator('[data-player="philidor"] .entryButton').click();
  await expect(page.getByRole("button", { name: "Play as Philidor" })).toBeVisible();
  const lesson = await context.newPage();
  await lesson.goto("/learn/philidor");
  await lesson.getByRole("button", { name: "Skip intro" }).click();
  await lesson.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("button", { name: "Continue lesson" })).toBeVisible();
  await lesson.close();
});

test("a Lichess wait survives variant changes and expires without locking the next search", async ({ page }) => {
  let calls = 0;
  await page.clock.install();
  await page.route("**/api/lichess/rating-sparring**", route => {
    calls++;
    return route.fulfill({status: 429, headers: { "Retry-After": "78" }, json: {error: "Lichess is busy. Try again in 78 seconds."}});
  });
  await page.goto("/train/rating-sparring");
  await page.getByRole("button", { name: "Start sparring" }).click();
  await expect(page.getByText(/Lichess is busy/)).toBeVisible();
  await page.goto("/train/rating-sparring/atomic");
  const search = page.getByRole("button", { name: "Get a game" });
  await search.click();
  await expect(page.getByText(/Lichess is busy/)).toBeVisible();
  expect(calls).toBe(1);
  await page.clock.fastForward(80000);
  await search.click();
  await expect.poll(() => calls).toBe(2);
});

test("a stalled game body times out and the next search can run", async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => {
    const original = window.fetch.bind(window);
    let first = true;
    window.fetch = async (input, init) => {
      if (!String(input).includes("/api/lichess/rating-sparring")) return original(input, init);
      if (!first) return Response.json({ error: "Second search reached the server" }, { status: 503 });
      first = false;
      return new Response(new ReadableStream({
        start(stream) {
          stream.enqueue(new TextEncoder().encode('{"pgn":'));
          init?.signal?.addEventListener("abort", () => stream.error(init.signal?.reason), { once: true });
          document.body.dataset.streaming = "yes";
        },
      }));
    };
  });
  await page.goto("/train/rating-sparring");
  const search = page.getByRole("button", { name: "Start sparring" });
  await search.click();
  await expect(page.locator("body")).toHaveAttribute("data-streaming", "yes");
  await page.clock.fastForward(31000);
  await expect(page.getByText(/game search timed out/i)).toBeVisible();
  await search.click();
  await expect(page.getByText("Second search reached the server")).toBeVisible();
});
