#!/usr/bin/env node

import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";

import { chromium } from "playwright";

const baseUrl = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000";
const artifactDir = path.join(process.cwd(), ".codex-artifacts");
const fixturePgn = await readFile(
  path.join(process.cwd(), "tests", "fixtures", "rating-sparring-atomic.pgn"),
  "utf8",
);
const fixtureMetadata = JSON.parse(
  await readFile(
    path.join(process.cwd(), "tests", "fixtures", "rating-sparring-atomic.json"),
    "utf8",
  ),
);
const atomicMetadata = {
  ...fixtureMetadata,
  date: "2026.06.05",
  event: "rated variant:atomic game",
  sampledBucket: 2200,
  sampledRating: fixtureMetadata.blackRating,
  sampledUsername: fixtureMetadata.black,
  speed: "bullet",
  trainSide: "black",
  variant: "atomic",
};
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const variantAssetRequests = [];
const criticalBrowserErrors = [];
const recordCriticalError = (message) => {
  if (/hydration|script tag while rendering|notsameoriginafterdefaultedtosameoriginbycoep/i.test(message)) {
    criticalBrowserErrors.push(message);
  }
};

page.on("request", (request) => {
  const url = request.url();
  if (url.includes("/fairy-stockfish/") || url.includes("/variant-runtime/")) {
    variantAssetRequests.push(url);
  }
});
page.on("console", (message) => {
  if (message.type() === "error") recordCriticalError(message.text());
});
page.on("pageerror", (error) => recordCriticalError(error.message));

await page.goto(`${baseUrl}/train/rating-sparring`, { waitUntil: "networkidle" });
await page.getByRole("link", { name: "Atomic" }).waitFor();
if (variantAssetRequests.length !== 0) {
  throw new Error(`Standard Rating Sparring requested variant assets: ${variantAssetRequests.join(", ")}`);
}

await page.getByRole("link", { name: "Atomic" }).click();
await page.waitForURL("**/train/rating-sparring/atomic");
await page.getByRole("heading", { name: "Rating Sparring", exact: true }).waitFor();
const isolated = await page.evaluate(() => window.crossOriginIsolated);
if (!isolated) {
  throw new Error("Atomic Rating Sparring is not cross-origin isolated.");
}
if (variantAssetRequests.length !== 0) {
  throw new Error("Atomic setup downloaded variant assets before the user started a session.");
}

await page.route("**/api/lichess/rating-sparring/atomic*", async (route) => {
  await route.fulfill({
    contentType: "application/json",
    body: JSON.stringify({ metadata: atomicMetadata, pgn: fixturePgn }),
  });
});
const atomicRatingBand = page.getByLabel("Atomic Rating Sparring rating band");
await atomicRatingBand.selectOption("2200");
await page.reload({ waitUntil: "networkidle" });
await page.getByLabel("Atomic Rating Sparring rating band").waitFor();
await page.getByText(/Atomic scores are currently unavailable/).waitFor();
if (await page.getByText("Score", { exact: true }).isVisible()) {
  throw new Error("Atomic setup still displayed a numerical score.");
}
if ((await page.getByLabel("Atomic Rating Sparring rating band").inputValue()) !== "2200") {
  throw new Error("Atomic Rating Sparring did not restore the latest selected rating band.");
}
await page.evaluate((metadata) => {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open("yourline-variant-rating-sparring", 1);
    request.onerror = () => reject(request.error);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("sets")) {
        const store = db.createObjectStore("sets", { keyPath: "set.id" });
        store.createIndex("updatedAt", "updatedAt", { unique: false });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction("sets", "readwrite");
      tx.objectStore("sets").put({
        schemaVersion: 1,
        set: {
          fullGameFens: [],
          fullGameMoves: [],
          id: "atomic-browser-recent-probe",
          metadata,
          moments: [],
          title: "Atomic recent-set probe",
        },
        updatedAt: Date.now(),
        variant: "atomic",
      });
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
  });
}, atomicMetadata);
await page.reload({ waitUntil: "networkidle" });
await page.getByRole("button", { name: "Recent sets" }).click();
await page.getByText("Atomic recent-set probe", { exact: true }).waitFor();
await page.getByRole("button", { name: "Delete" }).click();
await page.getByText("No saved Atomic sets yet.", { exact: true }).waitFor();
await page.getByRole("button", { name: "Black" }).click();
await page.getByRole("button", { name: "Get a game" }).click();
await page.getByText("AtomicFixtureBlack", { exact: true }).waitFor();
await page.getByRole("button", { name: "White" }).click();
await page.getByText("AtomicFixtureBlack", { exact: true }).waitFor();
await page.getByRole("button", { name: "Black" }).click();

await mkdir(artifactDir, { recursive: true });
await page.screenshot({
  path: path.join(artifactDir, "atomic-rating-sparring-setup.png"),
  fullPage: true,
});

await page.getByRole("button", { name: "Start sparring" }).click();
await page.waitForURL("**/auth/login?next=%2Ftrain%2Frating-sparring%2Fatomic");

const sessionPage = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
sessionPage.on("console", (message) => {
  if (message.type() === "error") recordCriticalError(message.text());
});
sessionPage.on("pageerror", (error) => recordCriticalError(error.message));
await sessionPage.goto(`${baseUrl}/dev/atomic-rating-sparring-session`, { waitUntil: "networkidle" });
await sessionPage
  .locator('[data-atomic-session-status="playing"]')
  .waitFor({ timeout: 30000 });
await sessionPage.getByText("Fairy Stockfish", { exact: true }).first().waitFor();
await sessionPage.getByText("You", { exact: true }).waitFor();
await sessionPage.getByRole("button", { name: "Finish now" }).waitFor();
if (!(await sessionPage.getByRole("button", { name: "Finish now" }).isEnabled())) {
  throw new Error("Atomic Finish now should be enabled before the first committed move.");
}
await sessionPage.getByRole("button", { name: "reset position" }).waitFor();
if (await sessionPage.getByText("Loading the Atomic rules runtime...", { exact: true }).isVisible()) {
  throw new Error("Atomic session exposed the removed runtime-loading message.");
}
await sessionPage.getByRole("button", {
  name: "Resize board diagonally. Drag bottom-right to make it larger and top-left to make it smaller.",
}).waitFor();
await sessionPage.getByRole("button", { name: "flip board" }).click();
await sessionPage.getByRole("button", { name: "normal board" }).click();
await sessionPage.getByRole("button", { name: "reset position" }).click();
await sessionPage
  .locator('[data-atomic-session-status="playing"]')
  .waitFor({ timeout: 30000 });
await sessionPage.screenshot({
  path: path.join(artifactDir, "atomic-rating-sparring-play.png"),
  fullPage: true,
});

const finishNowPage = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
finishNowPage.on("console", (message) => {
  if (message.type() === "error") recordCriticalError(message.text());
});
finishNowPage.on("pageerror", (error) => recordCriticalError(error.message));
await finishNowPage.goto(`${baseUrl}/dev/atomic-rating-sparring-session`, { waitUntil: "networkidle" });
await finishNowPage.locator('[data-atomic-session-status="playing"]').waitFor({ timeout: 30000 });
const finishAtStart = finishNowPage.getByRole("button", { name: "Finish now" });
if (!(await finishAtStart.isEnabled())) {
  throw new Error("Atomic Finish now was not enabled at the start of a fresh puzzle.");
}
await finishAtStart.click();
await finishNowPage.getByText("Line reviewed", { exact: true }).waitFor({ timeout: 120000 });
await finishNowPage.getByText("Partial attempt: finished early", { exact: true }).waitFor();
await finishNowPage.close();

const panelHeights = await sessionPage.evaluate(() => {
  const boardStage = document.querySelector("[data-quick-play-board-stage]");
  const sidePanel = document.querySelector("[data-quick-play-side-panel]");
  return {
    board: boardStage?.getBoundingClientRect().height ?? 0,
    panel: sidePanel?.getBoundingClientRect().height ?? 0,
  };
});
if (Math.abs(panelHeights.board - panelHeights.panel) > 2) {
  throw new Error(`Atomic side panel height mismatch: ${JSON.stringify(panelHeights)}`);
}
const resizeHandle = sessionPage.getByRole("button", {
  name: "Resize board diagonally. Drag bottom-right to make it larger and top-left to make it smaller.",
});
const resizeHandleBox = await resizeHandle.boundingBox();
if (!resizeHandleBox) throw new Error("Atomic resize handle has no bounding box.");
await sessionPage.mouse.move(
  resizeHandleBox.x + resizeHandleBox.width / 2,
  resizeHandleBox.y + resizeHandleBox.height / 2,
);
await sessionPage.mouse.down();
await sessionPage.mouse.move(resizeHandleBox.x - 70, resizeHandleBox.y - 70, { steps: 8 });
await sessionPage.mouse.up();
await sessionPage.waitForTimeout(200);
const resizedPanelHeights = await sessionPage.evaluate(() => {
  const boardStage = document.querySelector("[data-quick-play-board-stage]");
  const sidePanel = document.querySelector("[data-quick-play-side-panel]");
  return {
    board: boardStage?.getBoundingClientRect().height ?? 0,
    panel: sidePanel?.getBoundingClientRect().height ?? 0,
  };
});
if (
  Math.abs(resizedPanelHeights.board - panelHeights.board) < 2 ||
  Math.abs(resizedPanelHeights.board - resizedPanelHeights.panel) > 2
) {
  throw new Error(
    `Atomic side panel did not follow board resize: ${JSON.stringify({ panelHeights, resizedPanelHeights })}`,
  );
}
for (const moveNumber of ["1", "2", "3", "4"]) {
  await sessionPage.locator(`[data-quick-play-move-row="${moveNumber}"]`).waitFor();
}
const board = sessionPage.locator("cg-board");
await board.waitFor();
const boardBox = await board.boundingBox();
if (!boardBox) throw new Error("Atomic Chessground board has no bounding box.");
const squareCenter = (square, orientation) => {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  const xIndex = orientation === "white" ? file : 7 - file;
  const yIndex = orientation === "white" ? 7 - rank : rank;
  return {
    x: boardBox.x + ((xIndex + 0.5) * boardBox.width) / 8,
    y: boardBox.y + ((yIndex + 0.5) * boardBox.height) / 8,
  };
};
const playedMoves = [];
const reviewHeading = sessionPage
  .getByText("Line reviewed", { exact: true })
  .or(sessionPage.getByText("Score currently unavailable", { exact: true }))
  .or(sessionPage.getByText("You outplayed the original line", { exact: true }))
  .or(sessionPage.getByText("You played better than the original game", { exact: true }))
  .or(sessionPage.getByText("The original game did better", { exact: true }))
  .or(sessionPage.getByText("You played a similar line", { exact: true }))
  .or(sessionPage.getByText("The original line held up", { exact: true }))
  .or(sessionPage.getByText("Your line is ready", { exact: true }));
for (let moveIndex = 0; moveIndex < 4; moveIndex += 1) {
  if (await reviewHeading.isVisible()) break;

  const diagnostics = sessionPage.locator("[data-atomic-session-legal-move]");
  await diagnostics.waitFor();
  await sessionPage
    .waitForFunction(
      () => {
        const diagnostics = document.querySelector("[data-atomic-session-legal-move]");
        const legalMove = diagnostics?.getAttribute("data-atomic-session-legal-move");
        const lineReviewed = [...document.querySelectorAll("*")].some(
          (element) => element.textContent?.trim() === "Line reviewed",
        );
        return (
          Boolean(legalMove) ||
          lineReviewed ||
          diagnostics?.getAttribute("data-variant-session-phase") === "summary"
        );
      },
      null,
      { timeout: 120000 },
    )
    .catch(async () => {
      const diagnostics = await sessionPage.locator("[data-atomic-session-status]").evaluate((node) => ({
        fen: node.getAttribute("data-atomic-session-fen"),
        gameOver: node.getAttribute("data-atomic-session-game-over"),
        legalMove: node.getAttribute("data-atomic-session-legal-move"),
        legalMoveCount: node.getAttribute("data-atomic-session-legal-move-count"),
        phase: node.getAttribute("data-variant-session-phase"),
        sideToMove: node.getAttribute("data-atomic-session-side-to-move"),
        status: node.getAttribute("data-atomic-session-status"),
        userMoves: node.getAttribute("data-atomic-session-user-moves"),
      }));
      throw new Error(`Atomic session stalled before move ${moveIndex + 1}: ${JSON.stringify(diagnostics)}`);
    });
  if (await reviewHeading.isVisible()) break;
  const legalMove = await diagnostics.getAttribute("data-atomic-session-legal-move");
  if (!legalMove || legalMove.length < 4) {
    throw new Error(`Atomic fixture did not expose legal move ${moveIndex + 1}: ${legalMove ?? "missing"}`);
  }
  playedMoves.push(legalMove);
  const from = squareCenter(legalMove.slice(0, 2), "black");
  const to = squareCenter(legalMove.slice(2, 4), "black");
  await sessionPage.mouse.move(from.x, from.y);
  await sessionPage.mouse.down();
  await sessionPage.mouse.move(to.x, to.y, { steps: 8 });
  await sessionPage.mouse.up();
  if (moveIndex === 0) {
    await sessionPage.waitForFunction(() => {
      const button = [...document.querySelectorAll("button")].find(
        (candidate) => candidate.textContent?.trim() === "Finish now",
      );
      return button instanceof HTMLButtonElement && button.disabled;
    }, null, { timeout: 10000 });
  }
  if (moveIndex < 3) {
    await sessionPage.waitForFunction(
      (expected) => {
        const diagnostics = document.querySelector("[data-atomic-session-user-moves]");
        const acceptedMoves = diagnostics?.getAttribute("data-atomic-session-user-moves");
        const status = diagnostics?.getAttribute("data-atomic-session-status");
        return acceptedMoves === String(expected) && (status === "playing" || status === "reviewing");
      },
      moveIndex + 1,
      { timeout: 120000 },
    );
    if (await reviewHeading.isVisible()) break;
  }
}
if (playedMoves.length === 0) {
  throw new Error("Atomic fixture completed without accepting a user move.");
}
await reviewHeading.waitFor({ timeout: 120000 });
await sessionPage.getByText("Score currently unavailable", { exact: true }).waitFor();
await sessionPage.getByText(/Atomic scores are currently unavailable/).waitFor();
await sessionPage.getByRole("button", { name: "Why no score?" }).click();
await sessionPage.getByText("Atomic scoring status", { exact: true }).waitFor();
await sessionPage.getByText(/not reliable enough for a fair score/).waitFor();
if (await sessionPage.getByText("Partial attempt: finished early", { exact: true }).isVisible()) {
  throw new Error("A terminal Atomic line was incorrectly labeled as a partial attempt.");
}
await sessionPage
  .getByText("Original line available", { exact: true })
  .waitFor();
await sessionPage.screenshot({
  path: path.join(artifactDir, "atomic-rating-sparring-session.png"),
  fullPage: true,
});
await sessionPage.evaluate(() => {
  window.__variantObservedDepths = [];
  const recordDepth = () => {
    const match = document.querySelector("[data-quick-play-side-panel]")?.textContent?.match(/DEPTH\s+(\d+)/i);
    const depth = Number(match?.[1] ?? 0);
    if (depth > 0 && !window.__variantObservedDepths.includes(depth)) {
      window.__variantObservedDepths.push(depth);
    }
  };
  new MutationObserver(recordDepth).observe(document.body, {
    characterData: true,
    childList: true,
    subtree: true,
  });
});
await sessionPage.getByRole("button", { name: "Continue" }).click();
const deeperAnalysisButton = sessionPage.getByRole("button", {
  name: "Increase target Atomic analysis depth by 1",
});
await deeperAnalysisButton.waitFor();
await sessionPage.waitForFunction(() => {
  const button = document.querySelector(
    'button[aria-label="Increase target Atomic analysis depth by 1"]',
  );
  return button instanceof HTMLButtonElement && !button.disabled;
}, null, { timeout: 30000 });
const atomicDepthBeforeDeeper = await sessionPage.evaluate(() => {
  const match = document.querySelector("[data-quick-play-side-panel]")?.textContent?.match(/DEPTH\s+(\d+)/i);
  return Number(match?.[1] ?? 0);
});
if (atomicDepthBeforeDeeper > 20) {
  throw new Error(`Atomic review displayed an impossible configured depth: ${atomicDepthBeforeDeeper}`);
}
if (atomicDepthBeforeDeeper < 12) {
  throw new Error(`Atomic review did not reach the configured initial depth: ${atomicDepthBeforeDeeper}`);
}
const atomicObservedDepths = await sessionPage.evaluate(() => window.__variantObservedDepths);
if (!atomicObservedDepths.some((depth) => depth > 0 && depth < atomicDepthBeforeDeeper)) {
  throw new Error(`Atomic review did not show intermediate Fairy depths: ${atomicObservedDepths.join(", ")}`);
}
await sessionPage.getByText("NNUE", { exact: true }).waitFor();
await deeperAnalysisButton.click();
const atomicDepthImmediatelyAfterDeeper = await sessionPage.evaluate(() => {
  const match = document.querySelector("[data-quick-play-side-panel]")?.textContent?.match(/DEPTH\s+(\d+)/i);
  return Number(match?.[1] ?? 0);
});
if (atomicDepthImmediatelyAfterDeeper < atomicDepthBeforeDeeper) {
  throw new Error("Atomic deeper analysis cleared the visible completed depth while loading.");
}
if (await sessionPage.locator('[aria-label="Fairy Stockfish is analyzing"]').isVisible()) {
  throw new Error("Atomic deeper analysis covered the existing evaluation with loading dots.");
}
await sessionPage.waitForFunction(
  (previousDepth) => {
    const match = document.querySelector("[data-quick-play-side-panel]")?.textContent?.match(/DEPTH\s+(\d+)/i);
    return Number(match?.[1] ?? 0) > previousDepth;
  },
  atomicDepthBeforeDeeper,
  { timeout: 30000 },
);
const atomicNotation = sessionPage.locator(".quick-play-notation-tview");
await atomicNotation.waitFor();
const atomicMainlineMoves = atomicNotation.locator("move[data-ply]");
if ((await atomicMainlineMoves.count()) < 20) {
  throw new Error("Atomic reveal did not render the full-game notation mainline.");
}
await atomicNotation.locator("move.active[data-ply]").waitFor();
if (await sessionPage.getByRole("button", { name: "Return to original game" }).isVisible()) {
  throw new Error("Atomic review opened on the user branch instead of the selected game position.");
}
const activeMainlineBeforeWheel = await atomicNotation.locator("move.active[data-ply]").getAttribute("data-ply");
await board.hover();
await sessionPage.mouse.wheel(0, 180);
await sessionPage.waitForFunction(
  (previousPly) =>
    document.querySelector(".quick-play-notation-tview move.active[data-ply]")?.getAttribute("data-ply") !==
    previousPly,
  activeMainlineBeforeWheel,
);
const activeMainlineAfterWheel = await atomicNotation.locator("move.active[data-ply]").getAttribute("data-ply");
await sessionPage.waitForTimeout(100);
await sessionPage.mouse.wheel(0, -180);
await sessionPage.waitForFunction(
  (nextPly) =>
    document.querySelector(".quick-play-notation-tview move.active[data-ply]")?.getAttribute("data-ply") !==
    nextPly,
  activeMainlineAfterWheel,
);
const activeMainlineBeforeKeyboard = await atomicNotation
  .locator("move.active[data-ply]")
  .getAttribute("data-ply");
await sessionPage.keyboard.press("ArrowRight");
await sessionPage.waitForFunction(
  (previousPly) =>
    document.querySelector(".quick-play-notation-tview move.active[data-ply]")?.getAttribute("data-ply") !==
    previousPly,
  activeMainlineBeforeKeyboard,
);
const activeMainlineAfterArrowRight = await atomicNotation
  .locator("move.active[data-ply]")
  .getAttribute("data-ply");
await sessionPage.keyboard.press("ArrowLeft");
await sessionPage.waitForFunction(
  (nextPly) =>
    document.querySelector(".quick-play-notation-tview move.active[data-ply]")?.getAttribute("data-ply") !==
    nextPly,
  activeMainlineAfterArrowRight,
);
const activeMainlineBeforeGreaterThan = await atomicNotation
  .locator("move.active[data-ply]")
  .getAttribute("data-ply");
await sessionPage.keyboard.press("Shift+Period");
await sessionPage.waitForFunction(
  (previousPly) =>
    document.querySelector(".quick-play-notation-tview move.active[data-ply]")?.getAttribute("data-ply") !==
    previousPly,
  activeMainlineBeforeGreaterThan,
);
const activeMainlineAfterGreaterThan = await atomicNotation
  .locator("move.active[data-ply]")
  .getAttribute("data-ply");
await sessionPage.keyboard.press("Shift+Comma");
await sessionPage.waitForFunction(
  (nextPly) =>
    document.querySelector(".quick-play-notation-tview move.active[data-ply]")?.getAttribute("data-ply") !==
    nextPly,
  activeMainlineAfterGreaterThan,
);
await sessionPage.keyboard.press("ArrowDown");
await sessionPage.waitForFunction(() => {
  const active = document.querySelector(".quick-play-notation-tview move.active[data-ply]");
  const moves = [...document.querySelectorAll(".quick-play-notation-tview move[data-ply]")];
  return active?.getAttribute("data-ply") === moves.at(-1)?.getAttribute("data-ply");
});
await sessionPage.waitForTimeout(300);
if (
  (await sessionPage.getByText("M0", { exact: true }).isVisible()) ||
  (await sessionPage.getByText("Depth 0", { exact: true }).isVisible())
) {
  throw new Error("Terminal Atomic reveal displayed M0 or Depth 0.");
}
await sessionPage.keyboard.press("ArrowUp");
await sessionPage.waitForFunction(
  () => !document.querySelector(".quick-play-notation-tview move.active[data-ply]"),
);
await sessionPage.keyboard.press("ArrowRight");
await atomicNotation.locator("move.active[data-ply]").waitFor();
await sessionPage.getByText(atomicMetadata.white, { exact: true }).waitFor();
await sessionPage.getByText(atomicMetadata.black, { exact: true }).waitFor();
const notationScroll = await atomicNotation.evaluate((element) => ({
  clientHeight: element.clientHeight,
  scrollHeight: element.scrollHeight,
  scrollTop: element.scrollTop,
}));
if (notationScroll.scrollHeight <= notationScroll.clientHeight) {
  throw new Error(`Atomic notation does not expose a scrollable viewport: ${JSON.stringify(notationScroll)}`);
}
await atomicNotation.evaluate((element) => {
  element.scrollTop = element.scrollHeight;
});
const notationScrollAfter = await atomicNotation.evaluate((element) => element.scrollTop);
if (notationScrollAfter <= notationScroll.scrollTop) {
  throw new Error("Atomic notation could not scroll to later moves.");
}
const userVariationMove = atomicNotation.locator("line.quick-play-user-line move");
if ((await userVariationMove.count()) === 0) {
  throw new Error("Atomic reveal did not render the user line variation.");
}
const userVariationLineId = await userVariationMove.first().getAttribute("data-variation-line-id");
const userVariationMoveCount = await userVariationMove.count();
await userVariationMove.first().click();
await sessionPage.getByRole("button", { name: "Return to original game" }).waitFor();
const activeVariationBefore = await atomicNotation.locator("move.active").getAttribute("p");
const previousButton = sessionPage.locator("aside").getByRole("button", { name: "Previous" });
if (await previousButton.isEnabled()) {
  await previousButton.click();
  const activeVariationAfter = await atomicNotation.locator("move.active").getAttribute("p");
  if (activeVariationAfter === activeVariationBefore) {
    throw new Error("Atomic notation Previous control did not move the active cursor.");
  }
}
const returnToOriginalAfterVariation = sessionPage.getByRole("button", {
  name: "Return to original game",
});
if (await returnToOriginalAfterVariation.isVisible()) {
  await returnToOriginalAfterVariation.click();
}
await atomicNotation.locator("move.active[data-ply]").waitFor();
await sessionPage.waitForFunction(() => {
  const diagnostics = document.querySelector("[data-atomic-reveal-user-line-move]");
  return Boolean(diagnostics?.getAttribute("data-atomic-reveal-user-line-move"));
});
const userLineDiagnostics = sessionPage.locator("[data-atomic-reveal-user-line-move]");
const userLineBoardMove =
  (await userLineDiagnostics.getAttribute("data-atomic-reveal-user-line-move")) ?? "";
if (!userLineBoardMove || !userVariationLineId) {
  throw new Error("Atomic review did not expose the user-line fork for board replay.");
}
const autoShapeCount = await sessionPage.locator("cg-container svg.cg-shapes > g > *").count();
if (autoShapeCount < 2) {
  throw new Error("Atomic review did not show both original-line and user-line fork indicators.");
}
const userLineFrom = squareCenter(userLineBoardMove.slice(0, 2), "black");
const userLineTo = squareCenter(userLineBoardMove.slice(2, 4), "black");
await sessionPage.mouse.move(userLineFrom.x, userLineFrom.y);
await sessionPage.mouse.down();
await sessionPage.mouse.move(userLineTo.x, userLineTo.y, { steps: 8 });
await sessionPage.mouse.up();
await sessionPage.locator('[data-atomic-reveal-branch="true"]').waitFor();
await atomicNotation
  .locator(`move.active[data-variation-line-id="${userVariationLineId}"]`)
  .waitFor();
await sessionPage.waitForFunction(
  () => document.querySelectorAll("cg-container svg.cg-shapes > g > *").length <= 1,
  null,
  { timeout: 10000 },
).catch(() => {
  throw new Error("Atomic review kept fork indicators after entering the user line.");
});
await sessionPage.waitForFunction(
  () => document.querySelectorAll("cg-container svg.cg-shapes > g > *").length === 1,
  null,
  { timeout: 30000 },
).catch(() => {
  throw new Error("Atomic review did not show Fairy Stockfish's best-move arrow.");
});
await sessionPage.evaluate(() => {
  const key = "yourline.quickPlaySettings";
  const envelope = JSON.parse(localStorage.getItem(key) ?? "{}");
  envelope.data = { ...envelope.data, showBestMoveArrow: false };
  localStorage.setItem(key, JSON.stringify(envelope));
  window.dispatchEvent(new Event("quick-play-settings-change"));
});
await sessionPage.waitForFunction(
  () => document.querySelectorAll("cg-container svg.cg-shapes > g > *").length === 0,
);
await sessionPage.evaluate(() => {
  const key = "yourline.quickPlaySettings";
  const envelope = JSON.parse(localStorage.getItem(key) ?? "{}");
  envelope.data = { ...envelope.data, showBestMoveArrow: true };
  localStorage.setItem(key, JSON.stringify(envelope));
  window.dispatchEvent(new Event("quick-play-settings-change"));
});
await sessionPage.waitForFunction(
  () => document.querySelectorAll("cg-container svg.cg-shapes > g > *").length === 1,
);
if ((await atomicNotation.locator(`move[data-variation-line-id="${userVariationLineId}"]`).count()) < userVariationMoveCount) {
  throw new Error("Atomic board replay replaced the saved user line with a shorter branch.");
}
await userVariationMove.first().click();
await sessionPage.locator('[data-atomic-reveal-branch="true"]').waitFor();
await sessionPage.waitForFunction(() => {
  const diagnostics = document.querySelector("[data-atomic-reveal-legal-moves]");
  return Boolean(diagnostics?.getAttribute("data-atomic-reveal-legal-moves"));
});
const userLineForkMoves = (
  (await sessionPage.locator("[data-atomic-reveal-legal-moves]").getAttribute("data-atomic-reveal-legal-moves")) ?? ""
)
  .split(",")
  .filter(Boolean);
const expectedUserLineMove =
  (await sessionPage.locator("[data-atomic-reveal-branch-next-move]").getAttribute("data-atomic-reveal-branch-next-move")) ?? "";
const userLineForkMove = userLineForkMoves.find((move) => move !== expectedUserLineMove);
if (!userLineForkMove) {
  throw new Error("Atomic user line did not expose a divergent legal subvariation move.");
}
const userLineContinuationFrom = squareCenter(userLineForkMove.slice(0, 2), "black");
const userLineContinuationTo = squareCenter(userLineForkMove.slice(2, 4), "black");
await sessionPage.mouse.move(userLineContinuationFrom.x, userLineContinuationFrom.y);
await sessionPage.mouse.down();
await sessionPage.mouse.move(userLineContinuationTo.x, userLineContinuationTo.y, { steps: 8 });
await sessionPage.mouse.up();
await sessionPage.waitForFunction(
  (immutableLineId) => {
    const activeLineId = document
      .querySelector("[data-atomic-reveal-branch-line-id]")
      ?.getAttribute("data-atomic-reveal-branch-line-id");
    return Boolean(activeLineId && activeLineId !== immutableLineId);
  },
  userVariationLineId,
);
const extendedUserLineId =
  (await sessionPage.locator("[data-atomic-reveal-branch-line-id]").getAttribute("data-atomic-reveal-branch-line-id")) ?? "";
await atomicNotation.locator(`move.active[data-variation-line-id="${extendedUserLineId}"]`).waitFor();
await sessionPage.waitForFunction(() => {
  const diagnostics = document.querySelector("[data-atomic-reveal-legal-moves]");
  return Boolean(diagnostics?.getAttribute("data-atomic-reveal-legal-moves"));
});
const subvariationContinuation = (
  (await sessionPage.locator("[data-atomic-reveal-legal-moves]").getAttribute("data-atomic-reveal-legal-moves")) ?? ""
)
  .split(",")
  .filter(Boolean)[0];
if (subvariationContinuation) {
  const subvariationFrom = squareCenter(subvariationContinuation.slice(0, 2), "black");
  const subvariationTo = squareCenter(subvariationContinuation.slice(2, 4), "black");
  await sessionPage.mouse.move(subvariationFrom.x, subvariationFrom.y);
  await sessionPage.mouse.down();
  await sessionPage.mouse.move(subvariationTo.x, subvariationTo.y, { steps: 8 });
  await sessionPage.mouse.up();
  await atomicNotation
    .locator(`move.active[data-variation-line-id="${extendedUserLineId}"][data-variation-step="2"]`)
    .waitFor();
}
await sessionPage.getByRole("button", { name: "Return to original game" }).click();
await atomicNotation.locator("move.active[data-ply]").waitFor();
await sessionPage.keyboard.press("ArrowUp");
await sessionPage.keyboard.press("ArrowRight");
await atomicNotation.locator('move.active[data-ply="1"]').waitFor();
const revealDiagnostics = sessionPage.locator("[data-atomic-reveal-legal-moves]");
await sessionPage.waitForFunction(() => {
  const diagnostics = document.querySelector("[data-atomic-reveal-legal-moves]");
  return Boolean(diagnostics?.getAttribute("data-atomic-reveal-legal-moves"));
});
const revealLegalMoves = (
  (await revealDiagnostics.getAttribute("data-atomic-reveal-legal-moves")) ?? ""
)
  .split(",")
  .filter(Boolean);
const revealMainlineMove =
  (await revealDiagnostics.getAttribute("data-atomic-reveal-mainline-move")) ?? "";
const divergentRevealMove = revealLegalMoves.find((move) => move !== revealMainlineMove);
if (!divergentRevealMove) {
  throw new Error("Atomic review fixture did not expose a divergent legal analysis move.");
}
const revealBoardBox = await board.boundingBox();
if (!revealBoardBox) throw new Error("Atomic review board lost its bounding box.");
const revealSquareCenter = (square) => {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  return {
    x: revealBoardBox.x + ((7 - file + 0.5) * revealBoardBox.width) / 8,
    y: revealBoardBox.y + ((rank + 0.5) * revealBoardBox.height) / 8,
  };
};
const revealFrom = revealSquareCenter(divergentRevealMove.slice(0, 2));
const revealTo = revealSquareCenter(divergentRevealMove.slice(2, 4));
await sessionPage.mouse.move(revealFrom.x, revealFrom.y);
await sessionPage.mouse.down();
await sessionPage.mouse.move(revealTo.x, revealTo.y, { steps: 8 });
await sessionPage.mouse.up();
await sessionPage.locator('[data-atomic-reveal-branch="true"]').waitFor();
await atomicNotation.locator("move.active[data-variation-line-id]").waitFor();
await sessionPage.waitForFunction(() => {
  const diagnostics = document.querySelector("[data-atomic-reveal-legal-moves]");
  return Boolean(diagnostics?.getAttribute("data-atomic-reveal-legal-moves"));
});
const branchLegalMoves = (
  (await revealDiagnostics.getAttribute("data-atomic-reveal-legal-moves")) ?? ""
)
  .split(",")
  .filter(Boolean);
const branchContinuation = branchLegalMoves[0];
if (branchContinuation) {
  const branchBoardBox = await board.boundingBox();
  if (!branchBoardBox) throw new Error("Atomic analysis branch board lost its bounding box.");
  const branchSquareCenter = (square) => {
    const file = square.charCodeAt(0) - 97;
    const rank = Number(square[1]) - 1;
    return {
      x: branchBoardBox.x + ((7 - file + 0.5) * branchBoardBox.width) / 8,
      y: branchBoardBox.y + ((rank + 0.5) * branchBoardBox.height) / 8,
    };
  };
  const branchFrom = branchSquareCenter(branchContinuation.slice(0, 2));
  const branchTo = branchSquareCenter(branchContinuation.slice(2, 4));
  await sessionPage.mouse.move(branchFrom.x, branchFrom.y);
  await sessionPage.mouse.down();
  await sessionPage.mouse.move(branchTo.x, branchTo.y, { steps: 8 });
  await sessionPage.mouse.up();
  await atomicNotation
    .locator('move.active[data-variation-line-id][data-variation-step="2"]')
    .waitFor();
}
await sessionPage.getByRole("button", { name: "Return to original game" }).click();
await atomicNotation.locator("move.active[data-ply]").waitFor();
await sessionPage.locator("aside").getByText("Fairy Stockfish", { exact: true }).waitFor();
if (await sessionPage.getByText("ATOMIC", { exact: true }).isVisible()) {
  throw new Error("Atomic reveal still displays the removed engine network suffix.");
}
const fairyLine = sessionPage.locator("aside").locator("button[aria-expanded]").first();
const fairyLineText = (await fairyLine.count()) > 0 ? await fairyLine.textContent() : null;
if (fairyLineText && /\b[a-h][1-8][a-h][1-8][qrbn]?\b/.test(fairyLineText)) {
  throw new Error(`Atomic reveal displayed UCI instead of SAN: ${fairyLineText}`);
}
const desktopNextPuzzle = sessionPage.locator("aside").getByRole("button", { name: "next puzzle" });
await desktopNextPuzzle.waitFor();
await sessionPage.screenshot({
  path: path.join(artifactDir, "atomic-rating-sparring-reveal.png"),
  fullPage: true,
});
await desktopNextPuzzle.click();
await sessionPage.getByText("Puzzle 2 / 4", { exact: true }).waitFor();
await sessionPage
  .locator('[data-atomic-session-status="playing"]')
  .waitFor({ timeout: 30000 });

for (let puzzleNumber = 2; puzzleNumber <= 4; puzzleNumber += 1) {
  for (let moveIndex = 0; moveIndex < 4; moveIndex += 1) {
    if (await reviewHeading.isVisible()) break;
    const diagnostics = sessionPage.locator("[data-atomic-session-legal-move]");
    const legalMove = await diagnostics.getAttribute("data-atomic-session-legal-move");
    if (!legalMove || legalMove.length < 4) {
      await reviewHeading.waitFor({ timeout: 120000 });
      break;
    }
    const currentBoardBox = await board.boundingBox();
    if (!currentBoardBox) throw new Error("Atomic Chessground board lost its bounding box.");
    const from = squareCenter(legalMove.slice(0, 2), "black");
    const to = squareCenter(legalMove.slice(2, 4), "black");
    await sessionPage.mouse.move(
      from.x - boardBox.x + currentBoardBox.x,
      from.y - boardBox.y + currentBoardBox.y,
    );
    await sessionPage.mouse.down();
    await sessionPage.mouse.move(
      to.x - boardBox.x + currentBoardBox.x,
      to.y - boardBox.y + currentBoardBox.y,
      { steps: 8 },
    );
    await sessionPage.mouse.up();
    await sessionPage.waitForFunction(
      (expected) => {
        const diagnostics = document.querySelector("[data-atomic-session-user-moves]");
        const acceptedMoves = diagnostics?.getAttribute("data-atomic-session-user-moves");
        return acceptedMoves === String(expected);
      },
      moveIndex + 1,
      { timeout: 120000 },
    );
    await sessionPage
      .locator('[data-atomic-session-status="playing"]')
      .waitFor({ timeout: 120000 });
  }
  await reviewHeading.waitFor({ timeout: 120000 });
  await sessionPage.getByRole("button", { name: "Continue" }).click();
  const nextLabel = puzzleNumber < 4 ? "next puzzle" : "finish set";
  await sessionPage.locator("aside").getByRole("button", { name: nextLabel }).click();
  if (puzzleNumber < 4) {
    await sessionPage.getByText(`Puzzle ${puzzleNumber + 1} / 4`, { exact: true }).waitFor();
    await sessionPage
      .locator('[data-atomic-session-status="playing"]')
      .waitFor({ timeout: 30000 });
  }
}
await sessionPage.getByRole("heading", { name: "Sparring complete!" }).waitFor();
await sessionPage.getByText("Atomic Rating Sparring", { exact: true }).waitFor();
await sessionPage.getByRole("button", { name: "Back to Rating Sparring" }).waitFor();
await sessionPage.screenshot({
  path: path.join(artifactDir, "atomic-rating-sparring-complete.png"),
  fullPage: true,
});

const mobilePage = await browser.newPage({ viewport: { width: 390, height: 844 } });
mobilePage.on("console", (message) => {
  if (message.type() === "error") recordCriticalError(message.text());
});
mobilePage.on("pageerror", (error) => recordCriticalError(error.message));
await mobilePage.goto(`${baseUrl}/dev/atomic-rating-sparring-session`, { waitUntil: "networkidle" });
await mobilePage
  .locator('[data-atomic-session-status="playing"]')
  .waitFor({ timeout: 30000 });
await mobilePage.screenshot({
  path: path.join(artifactDir, "atomic-rating-sparring-mobile.png"),
  fullPage: true,
});

if (criticalBrowserErrors.length > 0) {
  throw new Error(`Atomic browser errors:\n${criticalBrowserErrors.join("\n")}`);
}

console.log(`Standard variant asset requests: 0`);
console.log(`Atomic setup cross-origin isolated: ${isolated}`);
console.log("Atomic latest selected rating band restored after route reload: true");
console.log(`Atomic setup previewed fixture: ${atomicMetadata.black}`);
console.log("Atomic side switching preserved the loaded game: true");
console.log(`Guest Atomic start redirected to login: ${page.url()}`);
console.log(`Atomic fixture line completed after ${playedMoves.length} user moves: ${playedMoves.join(" ")}`);
console.log("Atomic shared play, full-game notation, user and analysis variations, board-wheel and keyboard reveal navigation, resize, reset, flip, completion, next-position, and mobile UI verified.");

await browser.close();
