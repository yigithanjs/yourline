import philidor from "../../lib/course/philidor.json";
import { expect, test } from "@playwright/test";

test("Narration keeps the same position still on every frame", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("yourline.course.autoAdvance", "off"));
  await page.goto("/learn/philidor");
  await page.getByRole("button", { name: "Skip intro" }).click();
  const audio = page.locator(".coach audio");
  await expect.poll(()=>audio.evaluate((a: HTMLAudioElement)=>a.duration)).toBeGreaterThan(0);
  const frames = await audio.evaluate(async el => {
    const measure = () => Array.from(document.querySelectorAll(".courseBoard cg-board piece:not(.ghost)"))
      .map(piece => piece.className + ":" + (piece as HTMLElement).style.transform).sort().join("|");
    const results = [measure()];
    (el as HTMLAudioElement).currentTime = (el as HTMLAudioElement).duration - .1;
    const until = performance.now() + 1500;
    do {
      await new Promise(requestAnimationFrame);
      results.push(measure());
    } while (performance.now() < until);
    return [...new Set(results)];
  });
  await expect(page.locator(".chapterTrack [aria-live]")).toContainText("H6");
  expect(frames[0]).toContain("king");
  expect(frames).toHaveLength(1);
});

test("analysis plays one decoded sample per move and a distinct capture", async ({ page }) => {
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (when, offset, duration) {
      if (this.buffer?.duration === 3) {
        const root = document.documentElement;
        root.dataset.hits = (root.dataset.hits ?? "") + offset + ",";
      }
      start.call(this, when, offset, duration);
    };
  });
  await page.goto("/analysis-board");
  const board = page.locator("cg-board").first();
  await expect(board.locator("piece.white.pawn").first()).toBeVisible();
  const size = await board.evaluate(el => el.getBoundingClientRect().width / 8);
  for (const [from, to, expected] of [
    ["e2", "e4", "0,"], ["d7", "d5", "0,0.5,"], ["e4", "d5", "0,0.5,1,"],
  ]) {
    for (const square of [from, to]) {
      await board.click({ position: {
        x: (square.charCodeAt(0) - 96.5) * size, y: (8.5 - Number(square[1])) * size,
      } });
    }
    await expect(page.locator("html")).toHaveAttribute("data-hits", expected);
  }
  expect(await page.evaluate(() => performance.getEntriesByType("resource")
    .filter(entry => entry.name.endsWith("/board-foley.wav")).length)).toBe(1);
});

test("Scrolling back pauses George and resume recentres the current paragraph", async ({page})=>{
  await page.goto("/learn/philidor");
  await page.getByRole("button",{name:"Skip intro"}).click();
  const audio=page.locator(".coach audio");
  await expect.poll(()=>audio.evaluate((a: HTMLAudioElement)=>a.duration)).toBeGreaterThan(0);
  await audio.evaluate((a: HTMLAudioElement)=>a.currentTime=a.duration-.1);
  const window=page.locator(".chapterWindow");
  await expect(window.locator("[aria-live]")).toContainText("H6");
  await window.hover();
  const top=await window.evaluate(e=>e.scrollTop);
  await page.mouse.wheel(0,-200);
  const resume=page.getByRole("button",{name:"Resume lesson"});
  await expect(resume).toBeVisible();
  await expect(audio).toHaveJSProperty("paused",true);
  await expect.poll(()=>window.evaluate(e=>e.scrollTop)).toBeLessThan(top);
  await resume.click();
  await expect.poll(()=>window.evaluate(e=>e.scrollTop)).toBe(top);
});

test("retry after feedback restores the question and replaces the first answer", async ({page}) => {
  const scenes = philidor.scenes.slice(9,13);
  await page.route("**/api/course?id=philidor", route => route.fulfill({
    json: { ...philidor, scenes },
  }));
  await page.goto("/learn/philidor?start=1");
  await page.getByRole("button", {name:"Skip intro"}).click();
  const skipSpeech = async () => {
    const audio = page.locator(".coach audio");
    await expect.poll(() => audio.evaluate((a: HTMLAudioElement) => a.duration)).toBeGreaterThan(0);
    await audio.evaluate((a: HTMLAudioElement) => { a.currentTime = a.duration - .1; });
  };
  await skipSpeech();
  const board = page.locator(".courseBoard cg-board").first();
  const move = async (target: string) => {
    await expect(page.locator(".movePrompt")).toBeVisible();
    const size = await board.evaluate(el => el.getBoundingClientRect().width / 8);
    for (const square of ["d4", target]) {
      await board.click({position: {
        x: (square.charCodeAt(0) - 96.5) * size, y: (8.5 - Number(square[1])) * size,
      }});
    }
  };
  await move("e5");
  const caption = page.locator(".chapterTrack [aria-live]");
  await expect(caption).toContainText("That exchange");
  await skipSpeech();
  await expect(caption).toContainText("try D5");
  await page.getByRole("button", {name:"Try another move"}).click();
  await expect(caption).toContainText("Your turn");
  await expect(page.locator(".chapterHistory")).not.toContainText("That exchange");
  await move("d5");
  await expect(caption).toContainText("Yes!");
});
