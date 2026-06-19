import { newPage, resolveBaseUrl } from "./common.mjs";

const baseUrl = resolveBaseUrl();
const { browser, page } = await newPage();
const variantAssetPattern = /(fairy-stockfish|variant-runtime|ffish)/i;
const browserErrors = [];
const failedRequests = [];

try {
  const standardVariantRequests = [];
  const atomicNetworkRequests = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      browserErrors.push(message.text());
    }
  });
  page.on("pageerror", (error) => browserErrors.push(error.message));
  page.on("requestfailed", (request) => {
    failedRequests.push(`${request.url()}: ${request.failure()?.errorText ?? "unknown error"}`);
  });
  page.on("request", (request) => {
    if (variantAssetPattern.test(request.url())) {
      standardVariantRequests.push(request.url());
    }
    if (request.url().includes("/variant-runtime/networks/atomic-")) {
      atomicNetworkRequests.push(request.url());
    }
  });
  await page.goto(`${baseUrl}/train/rating-sparring`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1_000);
  if (standardVariantRequests.length > 0) {
    throw new Error(
      `Standard Rating Sparring loaded variant assets:\n${standardVariantRequests.join("\n")}`,
    );
  }

  await page.goto(`${baseUrl}/dev/variant-runtime-probe`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(10_000);
  const rulesStatus = await page.locator("[data-probe-rules]").textContent();
  const engineStatus = await page.locator("[data-probe-engine]").textContent();
  const probeError = await page.locator("[data-probe-error]").textContent().catch(() => null);
  if (probeError || !rulesStatus?.includes("ready")) {
    throw new Error(
      [
        `Atomic rules probe failed: ${probeError ?? rulesStatus ?? "unknown state"}`,
        engineStatus ?? "",
        ...failedRequests,
        ...browserErrors,
      ].join("\n"),
    );
  }
  await page.locator("[data-probe-engine]").filter({ hasText: "ready" }).waitFor({
    timeout: 90_000,
  });
  if (atomicNetworkRequests.length !== 1) {
    throw new Error(`Atomic runtime requested ${atomicNetworkRequests.length} NNUE networks.`);
  }
  const isolated = await page.locator("[data-probe-isolated]").innerText();
  const finalFen = await page.locator("[data-probe-fen]").innerText();
  const bestMove = await page.locator("[data-probe-bestmove]").innerText();

  console.log("Standard variant asset requests: 0");
  console.log("Atomic NNUE network requests: 1");
  console.log(isolated);
  console.log(finalFen);
  console.log(bestMove);
} finally {
  await browser.close();
}
