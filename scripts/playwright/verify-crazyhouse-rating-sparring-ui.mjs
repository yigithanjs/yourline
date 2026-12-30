#!/usr/bin/env node

import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";

import { chromium } from "@playwright/test";

const baseUrl = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000";
const artifactDir = path.join(process.cwd(), ".codex-artifacts");
const fixturePgn = await readFile(
  path.join(process.cwd(), "tests", "fixtures", "rating-sparring-crazyhouse.pgn"),
  "utf8",
);
const metadata = {
  black: "CrazyhouseFixtureBlack",
  blackRating: 1634,
  date: "2026.05.01",
  event: "Rated Crazyhouse game",
  gameUrl: null,
  result: "0-1",
  sampledBucket: 1600,
  sampledRating: 1634,
  sampledUsername: "CrazyhouseFixtureBlack",
  speed: "rapid",
  trainSide: "black",
  variant: "crazyhouse",
  white: "CrazyhouseFixtureWhite",
  whiteRating: 1549,
};

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const setupNetworkRequests = [];
page.on("request", (request) => {
  if (request.url().includes("/variant-runtime/networks/crazyhouse-")) {
    setupNetworkRequests.push(request.url());
  }
});
await page.route("**/api/lichess/rating-sparring/crazyhouse*", async (route) => {
  await route.fulfill({
    contentType: "application/json",
    body: JSON.stringify({ metadata, pgn: fixturePgn }),
  });
});
await page.goto(`${baseUrl}/train/rating-sparring/crazyhouse`, { waitUntil: "networkidle" });
if (!(await page.evaluate(() => window.crossOriginIsolated))) {
  throw new Error("Crazyhouse Rating Sparring is not cross-origin isolated.");
}
const ratingBand = page.getByLabel("Lichess rating");
await ratingBand.fill("1600");
await page.reload({ waitUntil: "networkidle" });
if ((await page.getByLabel("Lichess rating").inputValue()) !== "1600") {
  throw new Error("Crazyhouse did not restore its latest selected rating band.");
}
await page.evaluate((fixtureMetadata) => {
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
          id: "crazyhouse-browser-recent-probe",
          metadata: fixtureMetadata,
          moments: [],
          title: "Crazyhouse recent-set probe",
        },
        updatedAt: Date.now(),
        variant: "crazyhouse",
      });
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
  });
}, metadata);
await page.reload({ waitUntil: "networkidle" });
await page.getByRole("button", { name: "Recent games" }).click();
await page.getByText("Crazyhouse recent-set probe", { exact: true }).waitFor();
await page.getByRole("button", { name: "Delete" }).click();
await page.getByText("No saved Crazyhouse sets yet.", { exact: true }).waitFor();
await page.getByRole("button", { name: /^black$/i }).click();
const setupPreloadRequest = page.waitForRequest(
  (request) => request.url().includes("/variant-runtime/networks/crazyhouse-"),
  { timeout: 30000 },
);
await page.getByRole("button", { name: "Get a game" }).click();
await page.getByText(/CrazyhouseFixtureBlack/).first().waitFor();
await setupPreloadRequest;
if (setupNetworkRequests.length !== 1) {
  throw new Error(`Crazyhouse setup preload requested ${setupNetworkRequests.length} NNUE networks.`);
}
await mkdir(artifactDir, { recursive: true });
await page.screenshot({
  path: path.join(artifactDir, "crazyhouse-rating-sparring-setup.png"),
  fullPage: true,
});

const session = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const sessionNetworkRequests = [];
session.on("request", (request) => {
  if (request.url().includes("/variant-runtime/networks/crazyhouse-")) {
    sessionNetworkRequests.push(request.url());
  }
});
await session.goto(`${baseUrl}/dev/crazyhouse-rating-sparring-session`, { waitUntil: "networkidle" });
await session.locator('[data-atomic-session-status="playing"]').waitFor({ timeout: 30000 });
if (sessionNetworkRequests.length !== 1) {
  throw new Error(`Crazyhouse session requested ${sessionNetworkRequests.length} NNUE networks.`);
}
await session.locator("[data-crazyhouse-pocket-rail]").waitFor();
const board = session.locator("cg-board");
const boardBox = await board.boundingBox();
if (!boardBox) throw new Error("Crazyhouse Chessground board has no bounding box.");
const squareCenter = (square) => {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  return {
    x: boardBox.x + ((7 - file + 0.5) * boardBox.width) / 8,
    y: boardBox.y + ((rank + 0.5) * boardBox.height) / 8,
  };
};
for (let moveIndex = 0; moveIndex < 4; moveIndex += 1) {
  const diagnostics = session.locator("[data-atomic-session-legal-move]");
  await session.waitForFunction(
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
  );
  if ((await diagnostics.getAttribute("data-variant-session-phase")) === "summary") break;
  const legalMove = await diagnostics.getAttribute("data-atomic-session-legal-move");
  if (!legalMove) throw new Error(`Crazyhouse session did not expose move ${moveIndex + 1}.`);
  if (legalMove.includes("@")) {
    const roleByPiece = { P: "pawn", N: "knight", B: "bishop", R: "rook", Q: "queen" };
    const role = roleByPiece[legalMove[0]];
    const pocket = session.locator(`[data-crazyhouse-pocket-rail] button:not([disabled])[aria-label*="${role}"]`);
    await pocket.first().click();
    const target = squareCenter(legalMove.slice(2));
    await session.mouse.click(target.x, target.y);
  } else {
    const from = squareCenter(legalMove.slice(0, 2));
    const to = squareCenter(legalMove.slice(2, 4));
    await session.mouse.move(from.x, from.y);
    await session.mouse.down();
    await session.mouse.move(to.x, to.y, { steps: 8 });
    await session.mouse.up();
  }
  await session.waitForFunction(
    (expected) => {
      const diagnostics = document.querySelector("[data-atomic-session-user-moves]");
      const accepted = diagnostics?.getAttribute("data-atomic-session-user-moves") === String(expected);
      const lineReviewed = [...document.querySelectorAll("*")].some(
        (element) => element.textContent?.trim() === "Line reviewed",
      );
      return accepted && (
        diagnostics?.getAttribute("data-atomic-session-status") === "playing" ||
        diagnostics?.getAttribute("data-variant-session-phase") === "summary" ||
        lineReviewed
      );
    },
    moveIndex + 1,
    { timeout: 120000 },
  );
  if ((await diagnostics.getAttribute("data-variant-session-phase")) === "summary") break;
}
const reviewHeading = session
  .getByText("Line reviewed", { exact: true })
  .or(session.getByText("You played better than the original game", { exact: true }))
  .or(session.getByText("The original game did better", { exact: true }))
  .or(session.getByText("You played a similar line", { exact: true }))
  .or(session.getByText("Your line is ready", { exact: true }))
  .or(session.getByText("Your line held up better", { exact: true }))
  .or(session.getByText("The original line held up better", { exact: true }))
  .or(session.getByText("Dead even", { exact: true }))
  .or(session.getByText("Too close to call", { exact: true }))
  .or(session.getByText("Score currently unavailable", { exact: true }));
await reviewHeading.waitFor({ timeout: 120000 });
await session.getByText("Crazyhouse scoring is still being calibrated.", { exact: true }).waitFor();
await session.waitForTimeout(1600);
await session.screenshot({
  path: path.join(artifactDir, "crazyhouse-rating-sparring-performance.png"),
  fullPage: true,
});
await session.setViewportSize({ width: 390, height: 844 });
const mobilePerformanceOverflow = await session.evaluate(
  () => document.documentElement.scrollWidth - window.innerWidth,
);
if (mobilePerformanceOverflow > 1) {
  throw new Error(`Crazyhouse performance summary overflows mobile by ${mobilePerformanceOverflow}px.`);
}
await session.screenshot({
  path: path.join(artifactDir, "crazyhouse-rating-sparring-performance-mobile.png"),
  fullPage: true,
});
await session.setViewportSize({ width: 1440, height: 1000 });
await session.screenshot({
  path: path.join(artifactDir, "crazyhouse-rating-sparring-summary.png"),
  fullPage: true,
});
await session.evaluate(() => {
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
await session.getByRole("button", { name: "Continue" }).click();
await session.getByText("P@d2", { exact: true }).waitFor();
await session.waitForFunction(() => {
  const match = document.querySelector("[data-quick-play-side-panel]")?.textContent?.match(/DEPTH\s+(\d+)/i);
  return Number(match?.[1] ?? 0) >= 14;
}, null, { timeout: 30000 }).catch(async () => {
  const state = await session.evaluate(() => ({
    asideText: document.querySelector("[data-quick-play-side-panel]")?.textContent ?? "",
    observedDepths: window.__variantObservedDepths,
  }));
  throw new Error(`Crazyhouse review did not reach depth 14: ${JSON.stringify(state)}`);
});
const crazyhouseReviewDepth = await session.evaluate(() => {
  const match = document.querySelector("[data-quick-play-side-panel]")?.textContent?.match(/DEPTH\s+(\d+)/i);
  return match?.[1] ? Number(match[1]) : null;
});
if (crazyhouseReviewDepth !== null && crazyhouseReviewDepth > 20) {
  throw new Error(`Crazyhouse review displayed an impossible configured depth: ${crazyhouseReviewDepth}`);
}
if (crazyhouseReviewDepth !== null && crazyhouseReviewDepth < 14) {
  throw new Error(`Crazyhouse review did not reach the configured initial depth: ${crazyhouseReviewDepth}`);
}
const crazyhouseObservedDepths = await session.evaluate(() => window.__variantObservedDepths);
if (!crazyhouseObservedDepths.some((depth) => depth > 0 && depth < (crazyhouseReviewDepth ?? 14))) {
  throw new Error(`Crazyhouse review did not show intermediate Fairy depths: ${crazyhouseObservedDepths.join(", ")}`);
}
await session.getByText("NNUE", { exact: true }).waitFor();

let verifiedFairyDropMarker = false;
const analysisDiagnostics = session.locator("[data-variant-analysis-best-move]");
for (let step = 0; step < 30 && !verifiedFairyDropMarker; step += 1) {
  await session.waitForFunction(
    () => Boolean(document.querySelector("[data-variant-analysis-best-move]")?.getAttribute("data-variant-analysis-best-move")),
    null,
    { timeout: 30000 },
  );
  const bestMove = (await analysisDiagnostics.getAttribute("data-variant-analysis-best-move")) ?? "";
  const autoPiece = session.locator("cg-container cg-auto-pieces > piece");
  if (bestMove.includes("@") && (await autoPiece.count()) >= 1) {
    const autoPieceOpacities = await autoPiece.evaluateAll((pieces) =>
      pieces.map((piece) => Number(getComputedStyle(piece).opacity)),
    );
    if (!autoPieceOpacities.some((opacity) => opacity < 1)) {
      throw new Error(
        `Crazyhouse Fairy drop marker is not translucent: ${autoPieceOpacities.join(", ")}`,
      );
    }
    verifiedFairyDropMarker = true;
    break;
  }
  const next = session.getByRole("button", { name: "Next", exact: true });
  if (!(await next.isEnabled())) break;
  await next.click();
}
if (!verifiedFairyDropMarker) {
  throw new Error("Crazyhouse review never rendered a real Fairy drop as a translucent piece.");
}

let enabledPocket = session.locator("[data-crazyhouse-pocket-rail] button:not([disabled])");
for (let step = 0; step < 30 && (await enabledPocket.count()) === 0; step += 1) {
  const next = session.getByRole("button", { name: "Next", exact: true });
  if (!(await next.isEnabled())) break;
  await next.click();
  await session.waitForTimeout(80);
}
if ((await enabledPocket.count()) === 0) {
  throw new Error("Crazyhouse reveal never exposed an interactive pocket piece.");
}
const pocketButton = enabledPocket.first();
const pieceBackground = await pocketButton.locator("piece").evaluate(
  (piece) => getComputedStyle(piece).backgroundImage,
);
if (!pieceBackground || pieceBackground === "none") {
  throw new Error("Crazyhouse pocket did not render the cburnett piece asset.");
}
const blackPocketPiece = session.locator("[data-crazyhouse-pocket-side] piece.black").first();
if (await blackPocketPiece.count()) {
  const blackPocketFilter = await blackPocketPiece.evaluate((piece) => getComputedStyle(piece).filter);
  if (!blackPocketFilter || blackPocketFilter === "none") {
    throw new Error("Crazyhouse black pocket pieces do not have the contrast outline.");
  }
}
await pocketButton.click();
const legalDropDestinations = session.locator("cg-board square.move-dest");
await legalDropDestinations.first().waitFor({ timeout: 10000 });
const ownPiece = session.locator(`cg-board piece.${await pocketButton.getAttribute("aria-label").then((label) => label?.startsWith("white") ? "white" : "black")}`);
const ownPieceBox = await ownPiece.first().boundingBox();
if (!ownPieceBox) throw new Error("Crazyhouse own-piece selection target has no bounding box.");
await session.mouse.click(ownPieceBox.x + ownPieceBox.width / 2, ownPieceBox.y + ownPieceBox.height / 2);
await session.waitForFunction(
  (label) => document.querySelector(`[data-crazyhouse-pocket-rail] button[aria-label="${label}"]`)?.getAttribute("aria-pressed") === "false",
  await pocketButton.getAttribute("aria-label"),
  { timeout: 10000 },
);
await pocketButton.click();
const pocketBox = await pocketButton.boundingBox();
const dropBox = await legalDropDestinations.first().boundingBox();
if (!pocketBox || !dropBox) throw new Error("Crazyhouse drag/drop target has no bounding box.");
if (pocketBox.width < 60 || pocketBox.height < 60) {
  throw new Error(`Crazyhouse desktop pocket piece is still too small: ${JSON.stringify(pocketBox)}`);
}
await session.mouse.move(pocketBox.x + pocketBox.width / 2, pocketBox.y + pocketBox.height / 2);
await session.mouse.down();
await session.mouse.move(dropBox.x + dropBox.width / 2, dropBox.y + dropBox.height / 2, { steps: 5 });
const draggedPieceBox = await session.locator("cg-board piece.dragging").boundingBox();
const revealBoardBox = await board.boundingBox();
if (!draggedPieceBox || !revealBoardBox) {
  throw new Error("Crazyhouse drag did not expose a held board-sized piece.");
}
const boardSquareSize = revealBoardBox.width / 8;
if (Math.abs(draggedPieceBox.width - boardSquareSize) > 1) {
  throw new Error(
    `Crazyhouse held piece is not board-square sized: ${JSON.stringify({ boardSquareSize, draggedPieceBox })}`,
  );
}
await session.mouse.up();
await session.locator('[data-atomic-reveal-branch="true"]').waitFor({ timeout: 30000 });
await session.waitForFunction(
  () =>
    document.querySelectorAll("cg-container svg.cg-shapes > g > *").length +
      document.querySelectorAll("cg-container cg-auto-pieces > piece").length <=
    1,
  null,
  { timeout: 10000 },
).catch(() => {
  throw new Error("Crazyhouse review showed fork indicators after a distant pocket drop.");
});
const returnToOriginalGame = session.getByRole("button", { name: "Return to original game" });
if (await returnToOriginalGame.isVisible()) {
  await returnToOriginalGame.click();
}
const lastMoveButton = session.getByRole("button", { name: "Last", exact: true });
if (await lastMoveButton.isEnabled()) {
  await lastMoveButton.click();
}
await session.waitForTimeout(300);
if (
  (await session.getByText("M0", { exact: true }).isVisible()) ||
  (await session.getByText("Depth 0", { exact: true }).isVisible())
) {
  throw new Error("Terminal Crazyhouse reveal displayed M0 or Depth 0.");
}
await session.screenshot({
  path: path.join(artifactDir, "crazyhouse-rating-sparring-session.png"),
  fullPage: true,
});

const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
await mobile.goto(`${baseUrl}/dev/crazyhouse-rating-sparring-session`, { waitUntil: "networkidle" });
await mobile.locator('[data-atomic-session-status="playing"]').waitFor({ timeout: 30000 });
await mobile.locator('[data-crazyhouse-pocket-row="top"]').waitFor();
await mobile.locator('[data-crazyhouse-pocket-row="bottom"]').waitFor();
const mobilePocketLayout = await mobile.evaluate(() => {
  const top = document.querySelector('[data-crazyhouse-pocket-row="top"]');
  const bottom = document.querySelector('[data-crazyhouse-pocket-row="bottom"]');
  const board = document.querySelector("cg-board");
  return {
    bottomAfterBoard: Boolean(bottom && board && board.compareDocumentPosition(bottom) & Node.DOCUMENT_POSITION_FOLLOWING),
    bottomSide: bottom?.querySelector("[data-crazyhouse-pocket-side]")?.getAttribute("data-crazyhouse-pocket-side"),
    topBeforeBoard: Boolean(top && board && top.compareDocumentPosition(board) & Node.DOCUMENT_POSITION_FOLLOWING),
    topSide: top?.querySelector("[data-crazyhouse-pocket-side]")?.getAttribute("data-crazyhouse-pocket-side"),
  };
});
if (
  !mobilePocketLayout.topBeforeBoard ||
  !mobilePocketLayout.bottomAfterBoard ||
  mobilePocketLayout.topSide !== "white" ||
  mobilePocketLayout.bottomSide !== "black"
) {
  throw new Error(`Crazyhouse mobile pocket ownership/layout is wrong: ${JSON.stringify(mobilePocketLayout)}`);
}
await mobile.screenshot({
  path: path.join(artifactDir, "crazyhouse-rating-sparring-mobile.png"),
  fullPage: true,
});

await browser.close();
console.log("Crazyhouse setup, NNUE network, rating restore, fixed cburnett pockets, selection release, drag/drop, drop notation, reveal branch, and mobile POV layout verified.");
