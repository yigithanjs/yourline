import { Chess } from "chess.js";
import { chromium } from "playwright";

export function requireEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function resolveBaseUrl() {
  return process.env.PLAYWRIGHT_BASE_URL?.trim() || "http://127.0.0.1:3000";
}

export async function launchBrowser() {
  try {
    return await chromium.launch({ channel: "chrome", headless: true });
  } catch {
    return chromium.launch({ headless: true });
  }
}

export async function newPage() {
  const browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1080 } });
  page.setDefaultTimeout(20_000);
  return { browser, page };
}

function normalizeUiText(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .trim();
}

function isAnalysisToggleLabel(label) {
  const normalized = normalizeUiText(label);
  return [
    "show analysis",
    "hide analysis",
    "analizi goster",
    "analizi gizle",
    "afficher l'analyse",
    "masquer l'analyse",
    "विश्लेषण दिखाएँ",
    "विश्लेषण छिपाएँ",
  ].some((token) => normalized.includes(normalizeUiText(token)));
}

export async function login(page, baseUrl, email, password) {
  await page.goto(`${baseUrl}/auth/login?next=%2Fdashboard`, { waitUntil: "domcontentloaded" });
  const emailField = page.getByLabel(/email/i);
  const passwordField = page.getByLabel(/password/i);
  const submitButton = page.locator("form button[type='submit']").first();
  await emailField.waitFor({ state: "visible" });
  await submitButton.waitFor({ state: "visible" });
  await page.waitForTimeout(800);
  await emailField.fill(email);
  await passwordField.fill(password);
  await submitButton.click();
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (new URL(page.url()).pathname === "/dashboard") {
      return;
    }
    await page.waitForTimeout(500);
  }
  throw new Error(`Login did not reach /dashboard. Last URL: ${page.url()}`);
}

export async function startFirstLesson(page, baseUrl) {
  await page.goto(`${baseUrl}/dashboard`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2_000);
  const currentLessonNode = page
    .locator("[data-path-lesson-node='true'][data-current-lesson='true']")
    .first();
  const lessonNode =
    (await currentLessonNode.count()) > 0
      ? currentLessonNode
      : page.locator("[data-path-lesson-node='true']").first();
  await lessonNode.waitFor({ state: "visible", timeout: 20_000 });
  await lessonNode.click();
  await page.waitForTimeout(800);
  if (!/\/train\/lesson\//.test(page.url())) {
    const previewStartButton = page.locator("[data-path-lesson-preview='true'] button").first();
    await previewStartButton.waitFor({ state: "visible", timeout: 20_000 });
    await previewStartButton.click();
  }
  await page.waitForURL(/\/train\/lesson\//, { timeout: 20_000 });
  await page.waitForSelector("cg-board", { timeout: 20_000 });
}

export async function openDailySet(page, baseUrl) {
  await page.goto(`${baseUrl}/train/quick-play`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("cg-board", { timeout: 20_000 });
}

function pieceToFenSymbol(className) {
  const parts = className.split(" ");
  const color = parts[0];
  const type = parts[1];
  const map = { pawn: "p", rook: "r", knight: "n", bishop: "b", queen: "q", king: "k" };
  const base = map[type];
  return color === "white" ? base.toUpperCase() : base;
}

export async function getBoardState(page) {
  return page.evaluate(() => {
    const wrap = document.querySelector(".cg-wrap");
    const board = document.querySelector("cg-board");
    if (!(wrap instanceof HTMLElement) || !(board instanceof HTMLElement)) {
      return null;
    }
    const rect = board.getBoundingClientRect();
    const orientation = wrap.className.includes("orientation-black") ? "black" : "white";
    const pieces = Array.from(board.querySelectorAll("piece")).map((piece) => ({
      className: piece.className,
      style: piece.getAttribute("style") || "",
    }));
    return {
      orientation,
      width: rect.width,
      height: rect.height,
      pieces,
    };
  });
}

export async function waitForBoardState(page, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const boardState = await getBoardState(page);
    if (
      boardState &&
      boardState.width > 0 &&
      boardState.height > 0 &&
      Array.isArray(boardState.pieces) &&
      boardState.pieces.length > 0
    ) {
      return boardState;
    }
    await page.waitForTimeout(250);
  }
  return null;
}

export function boardStateToFen(boardState) {
  if (!boardState) {
    throw new Error("Board state not found");
  }

  const board = Array.from({ length: 8 }, () => Array(8).fill(""));
  const squareSize = boardState.width / 8;

  for (const piece of boardState.pieces) {
    const match = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(piece.style);
    if (!match) continue;
    const x = Number(match[1]);
    const y = Number(match[2]);
    const screenCol = Math.round(x / squareSize);
    const screenRow = Math.round(y / squareSize);
    const fileIndex = boardState.orientation === "black" ? 7 - screenCol : screenCol;
    const rankIndex = boardState.orientation === "black" ? 7 - screenRow : screenRow;
    if (fileIndex < 0 || fileIndex > 7 || rankIndex < 0 || rankIndex > 7) continue;
    board[rankIndex][fileIndex] = pieceToFenSymbol(piece.className);
  }

  const fenPlacement = board
    .map((row) => {
      let empty = 0;
      let result = "";
      for (const cell of row) {
        if (!cell) {
          empty += 1;
        } else {
          if (empty > 0) result += String(empty);
          empty = 0;
          result += cell;
        }
      }
      if (empty > 0) result += String(empty);
      return result;
    })
    .join("/");

  const turn = boardState.orientation === "black" ? "b" : "w";
  return `${fenPlacement} ${turn} - - 0 1`;
}

export function squareToPosition(square, boardState) {
  const files = "abcdefgh";
  const fileIndex = files.indexOf(square[0]);
  const rank = Number(square[1]);
  const screenCol = boardState.orientation === "black" ? 7 - fileIndex : fileIndex;
  const screenRow = boardState.orientation === "black" ? rank - 1 : 8 - rank;
  const squareSize = boardState.width / 8;
  return {
    x: Math.round((screenCol + 0.5) * squareSize),
    y: Math.round((screenRow + 0.5) * squareSize),
  };
}

export async function playOneLegalMove(page) {
  const boardState = await waitForBoardState(page);
  const fen = boardStateToFen(boardState);
  const chess = new Chess(fen);
  const move =
    chess.moves({ verbose: true }).find((candidate) => !candidate.promotion) ||
    chess.moves({ verbose: true })[0];

  if (!move) {
    throw new Error(`No legal move found for ${fen}`);
  }

  const board = page.locator("cg-board");
  const from = squareToPosition(move.from, boardState);
  const to = squareToPosition(move.to, boardState);
  await board.click({ position: from });
  await page.waitForTimeout(100);
  await board.click({ position: to });
  await page.waitForTimeout(1400);
  return move;
}

export async function completeBlindRun(page, moveCount = 4) {
  const played = [];
  for (let index = 0; index < moveCount; index += 1) {
    if (await isSummaryVisible(page)) break;
    const move = await playOneLegalMove(page);
    played.push(move.san);
    const stockfish = page.getByRole("button", { name: "Use Stockfish for this set" });
    if (await stockfish.waitFor({ state: "visible", timeout: 700 }).then(() => true, () => false)) {
      await stockfish.click();
    }
    if (await isSummaryVisible(page)) break;
    await page.waitForTimeout(1000);
  }
  await page.waitForFunction(() => {
    const main = document.querySelector("main");
    if (!(main instanceof HTMLElement)) return false;
    const text = main.innerText || "";
    const hasPercent = /(\d+(?:\.\d+)?)%/.test(text);
    const hasContinueAction = Array.from(main.querySelectorAll("button")).some((button) => {
      const label = (button.textContent || "").trim().toLowerCase();
      return (
        label.includes("continue") ||
        label.includes("calculating") ||
        label.includes("devam") ||
        label.includes("hesaplan") ||
        label.includes("continuer") ||
        label.includes("calcul") ||
        label.includes("जारी") ||
        label.includes("कैलकुलेट")
      );
    });
    return hasPercent && hasContinueAction;
  }, null, { timeout: 25_000 });
  return played;
}

export async function isSummaryVisible(page) {
  return page.evaluate(() => {
    const main = document.querySelector("main");
    if (!(main instanceof HTMLElement)) return false;
    const text = main.innerText || "";
    const hasPercent = /(\d+(?:\.\d+)?)%/.test(text);
    const hasContinueAction = Array.from(main.querySelectorAll("button")).some((button) => {
      const label = (button.textContent || "").trim().toLowerCase();
      return (
        label.includes("continue") ||
        label.includes("calculating") ||
        label.includes("devam") ||
        label.includes("hesaplan") ||
        label.includes("continuer") ||
        label.includes("calcul") ||
        label.includes("जारी") ||
        label.includes("कैलकुलेट")
      );
    });
    return hasPercent && hasContinueAction;
  });
}

export async function waitForSummaryReady(page) {
  await page.waitForFunction(() => {
    const buttons = Array.from(document.querySelectorAll("main button"));
    return buttons.some((button) => {
      const label = (button.textContent || "").trim().toLowerCase();
      const isContinueButton =
        label.includes("continue") ||
        label.includes("devam") ||
        label.includes("continuer") ||
        label.includes("जारी");
      return isContinueButton && !(button instanceof HTMLButtonElement && button.disabled);
    });
  }, null, { timeout: 30_000 });
}

export async function openReveal(page) {
  await page.locator("button").evaluateAll((buttons) => {
    const continueButton = buttons.find((button) => {
      if (!(button instanceof HTMLButtonElement) || button.disabled) return false;
      const label = (button.textContent || "").trim().toLowerCase();
      return (
        label === "continue" ||
        label.includes("devam") ||
        label.includes("continuer") ||
        label.includes("जारी")
      );
    });
    if (!continueButton || !(continueButton instanceof HTMLButtonElement)) {
      throw new Error("Continue button not found");
    }
    continueButton.click();
  });
  await page.waitForFunction(() => {
    const text = document.body.innerText || "";
    return [
      "show analysis",
      "hide analysis",
      "analizi goster",
      "analizi gizle",
      "afficher l'analyse",
      "masquer l'analyse",
      "विश्लेषण दिखाएँ",
      "विश्लेषण छिपाएँ",
    ].some((token) =>
      text
        .toLowerCase()
        .normalize("NFKD")
        .replace(/\p{Diacritic}/gu, "")
        .includes(token.toLowerCase().normalize("NFKD").replace(/\p{Diacritic}/gu, "")),
    );
  }, null, { timeout: 20_000 });
}

export async function enableRevealAnalysis(page) {
  const toggleButtons = await page.locator("button").all();
  for (const button of toggleButtons) {
    const label = await button.textContent();
    if (!isAnalysisToggleLabel(label)) continue;
    if (normalizeUiText(label).includes(normalizeUiText("show analysis")) ||
        normalizeUiText(label).includes(normalizeUiText("analizi goster")) ||
        normalizeUiText(label).includes(normalizeUiText("afficher l'analyse")) ||
        normalizeUiText(label).includes(normalizeUiText("विश्लेषण दिखाएँ"))) {
      await button.click();
    }
    break;
  }
  await page.waitForFunction(() => {
    const text = document.body.innerText || "";
    return [
      "eval",
      "degerlendirme",
      "éval",
      "एवाल",
    ].some((token) =>
      text
        .toLowerCase()
        .normalize("NFKD")
        .replace(/\p{Diacritic}/gu, "")
        .includes(token.toLowerCase().normalize("NFKD").replace(/\p{Diacritic}/gu, "")),
    );
  }, null, { timeout: 20_000 });
}

export async function extractSummaryNumbers(page) {
  const text = await page.locator("main").innerText();
  const percentages = [...text.matchAll(/(\d+(?:\.\d+)?)%/g)].map((match) => Number(match[1]));
  return {
    text,
    percentages,
  };
}
