import {
  completeBlindRun,
  enableRevealAnalysis,
  extractSummaryNumbers,
  login,
  newPage,
  openDailySet,
  openReveal,
  requireEnv,
  resolveBaseUrl,
  startFirstLesson,
  waitForSummaryReady,
} from "./common.mjs";

const email = requireEnv("PLAYWRIGHT_TEST_EMAIL");
const password = requireEnv("PLAYWRIGHT_TEST_PASSWORD");
const baseUrl = resolveBaseUrl();

const { browser, page } = await newPage();

try {
  console.log(`Using ${baseUrl}`);
  await login(page, baseUrl, email, password);
  console.log("login ok");

  await startFirstLesson(page, baseUrl);
  const lessonMoves = await completeBlindRun(page, 4);
  await waitForSummaryReady(page);
  const lessonSummary = await extractSummaryNumbers(page);
  await openReveal(page);
  await enableRevealAnalysis(page);
  console.log("lesson", { lessonMoves, lessonPercentages: lessonSummary.percentages.slice(0, 4) });

  await openDailySet(page, baseUrl);
  const dailyMoves = await completeBlindRun(page, 4);
  await waitForSummaryReady(page);
  const dailySummary = await extractSummaryNumbers(page);
  await openReveal(page);
  await enableRevealAnalysis(page);
  console.log("daily", { dailyMoves, dailyPercentages: dailySummary.percentages.slice(0, 4) });
} finally {
  await browser.close();
}
