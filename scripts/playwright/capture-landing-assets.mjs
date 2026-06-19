import { mkdir } from "node:fs/promises";
import path from "node:path";
import {
  completeBlindRun,
  enableRevealAnalysis,
  login,
  newPage,
  openReveal,
  requireEnv,
  resolveBaseUrl,
  startFirstLesson,
  waitForSummaryReady,
} from "./common.mjs";

const email = requireEnv("PLAYWRIGHT_TEST_EMAIL");
const password = requireEnv("PLAYWRIGHT_TEST_PASSWORD");
const baseUrl = resolveBaseUrl();
const outputDir = path.resolve(process.cwd(), "public", "landing");
const BOARD_SIZE_PREF_KEY = "yourline.board.resize.max-width.v1";

async function setMaxBoardSizePreference(page) {
  await page.evaluate((storageKey) => {
    window.localStorage.setItem(storageKey, "920");
  }, BOARD_SIZE_PREF_KEY);
}

async function hideDevBadges(page) {
  await page.addStyleTag({
    content: `
      nextjs-portal,
      [data-next-badge-root],
      [data-nextjs-toast],
      [data-next-mark],
      [data-next-route-announcer] {
        display: none !important;
        visibility: hidden !important;
      }
    `,
  }).catch(() => undefined);
}

await mkdir(outputDir, { recursive: true });

const { browser, page } = await newPage();

try {
  await login(page, baseUrl, email, password);

  await page.goto(`${baseUrl}/dashboard`, { waitUntil: "domcontentloaded" });
  await setMaxBoardSizePreference(page);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.setViewportSize({ width: 1456, height: 1108 });
  await hideDevBadges(page);
  await page.screenshot({ path: path.join(outputDir, "editorial-mastery-path-current.png") });

  await startFirstLesson(page, baseUrl);
  await completeBlindRun(page, 4);
  await waitForSummaryReady(page);
  await page.setViewportSize({ width: 1440, height: 1002 });
  await hideDevBadges(page);
  await page.locator("main").screenshot({ path: path.join(outputDir, "editorial-summary-compare.png") });

  await openReveal(page);
  await enableRevealAnalysis(page);
  await hideDevBadges(page);
  await page.locator("main").screenshot({ path: path.join(outputDir, "editorial-reveal-analysis.png") });

  console.log("landing screenshots refreshed");
} finally {
  await browser.close();
}
