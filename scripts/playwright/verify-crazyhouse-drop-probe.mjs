#!/usr/bin/env node

import { chromium } from "playwright";

const baseUrl = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });

function squarePoint(box, file, rank, orientation = "white") {
  const fileIndex = file.charCodeAt(0) - 97;
  const rankIndex = Number(rank) - 1;
  const xIndex = orientation === "white" ? fileIndex : 7 - fileIndex;
  const yIndex = orientation === "white" ? 7 - rankIndex : rankIndex;
  return {
    x: box.x + ((xIndex + 0.5) * box.width) / 8,
    y: box.y + ((yIndex + 0.5) * box.height) / 8,
  };
}

try {
  await page.goto(`${baseUrl}/dev/crazyhouse-drop-probe`, { waitUntil: "networkidle" });
  if (!(await page.evaluate(() => window.crossOriginIsolated))) {
    throw new Error("Crazyhouse drop probe is not cross-origin isolated.");
  }

  const board = page.locator("cg-board");
  await board.waitFor();
  const boardBox = await board.boundingBox();
  if (!boardBox) throw new Error("Crazyhouse board did not render.");

  await page.getByRole("button", { name: /^white knight/ }).click();
  await page.waitForFunction(() => document.querySelectorAll("square.move-dest").length > 0);
  const highlightedDestinations = await page.locator("square.move-dest").count();
  if (highlightedDestinations === 0) {
    throw new Error("Selecting a pocket piece did not highlight legal drop destinations.");
  }
  await page.mouse.click(...Object.values(squarePoint(boardBox, "e", "2")));
  if (!(await page.getByText("Last drop: none").isVisible())) {
    throw new Error("An invalid occupied-square drop changed the Crazyhouse position.");
  }
  await page.mouse.click(...Object.values(squarePoint(boardBox, "d", "4")));
  await page.getByText("Last drop: N@d4").waitFor();

  const blackQueen = page.getByRole("button", { name: /^black queen/ });
  const queenBox = await blackQueen.boundingBox();
  if (!queenBox) throw new Error("Black queen pocket piece did not render after White's drop.");
  const d5 = squarePoint(boardBox, "d", "5");
  await page.mouse.move(queenBox.x + queenBox.width / 2, queenBox.y + queenBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(d5.x, d5.y, { steps: 8 });
  await page.mouse.up();
  await page.getByText("Last drop: Q@d5").waitFor();

  await page.getByRole("button", { name: "Flip board" }).click();
  const firstPocketSide = await page
    .locator("[data-crazyhouse-pocket-rail] [data-crazyhouse-pocket-side]")
    .first()
    .getAttribute("data-crazyhouse-pocket-side");
  if (firstPocketSide !== "white") {
    throw new Error(`Expected White pocket above a flipped board, received ${firstPocketSide}.`);
  }

  console.log("Crazyhouse click drop: N@d4");
  console.log("Crazyhouse drag drop: Q@d5");
  console.log(`Crazyhouse legal drop highlights: ${highlightedDestinations}`);
  console.log("Crazyhouse invalid-drop recovery verified.");
  console.log("Crazyhouse pocket orientation flip verified.");
} finally {
  await browser.close();
}
