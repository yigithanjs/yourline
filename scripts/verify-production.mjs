const DEFAULT_BASE_URL = "https://www.yourline.app";
const REQUEST_TIMEOUT_MS = 15_000;

function normalizeBaseUrl(value) {
  const url = new URL(value || DEFAULT_BASE_URL);
  if (url.protocol !== "https:" && url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
    throw new Error("YOUR_LINE_BASE_URL must use HTTPS unless it points to localhost.");
  }
  return url.origin;
}

const baseUrl = normalizeBaseUrl(process.env.YOUR_LINE_BASE_URL);
const checks = [];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function request(pathOrUrl, init = {}) {
  return fetch(new URL(pathOrUrl, baseUrl), {
    ...init,
    headers: {
      "User-Agent": "yourline-production-smoke/1.0",
      ...init.headers,
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
}

function record(name, check) {
  checks.push({ check, name });
}

record("health endpoint", async () => {
  const response = await request("/api/health", { cache: "no-store" });
  assert(response.status === 200, `expected 200, received ${response.status}`);
  assert(response.headers.get("cache-control")?.includes("no-store"), "health response must not be cached");
  const payload = await response.json();
  assert(payload?.service === "yourline-web", "unexpected health service name");
  assert(payload?.status === "ok", "health status is not ok");
  assert(!Number.isNaN(Date.parse(payload?.timestamp)), "health timestamp is invalid");
});

record("Classic and Journey", async () => {
  for (const path of ["/classic", "/learn/philidor"]) {
    const page = await request(path, { redirect: "manual" });
    assert(page.status === 200, `${path} returned ${page.status}`);
  }
  const catalog = await request("/api/course?catalog");
  assert(catalog.ok && (await catalog.json()).philidor > 0, "Philidor missing from catalog");
  assert(catalog.headers.has("x-lesson-revision"), "Course storage unavailable, serving only the embedded copy");
  const lesson = await request("/api/course?id=philidor");
  assert(lesson.ok && (await lesson.json()).scenes?.length > 0, "Philidor could not be loaded");
});

record("security headers", async () => {
  const response = await request("/dashboard", { cache: "no-store" });
  assert(response.status === 200, `dashboard returned ${response.status}`);
  assert(response.headers.get("x-content-type-options") === "nosniff", "missing nosniff header");
  assert(response.headers.get("x-frame-options") === "DENY", "missing frame denial header");
  assert(
    response.headers.get("content-security-policy")?.includes("default-src 'self'"),
    "missing baseline content security policy",
  );
});

record("canonical and social metadata", async () => {
  const response = await request("/dashboard", { cache: "no-store" });
  assert(response.status === 200, `dashboard returned ${response.status}`);
  const html = await response.text();
  assert(
    html.includes('rel="canonical" href="https://www.yourline.app/dashboard"'),
    "dashboard canonical URL is missing or not using www.yourline.app",
  );
  assert(html.includes('property="og:image"'), "Open Graph image metadata is missing");
  assert(html.includes('name="twitter:card" content="summary_large_image"'), "Twitter card metadata is missing");

  const imageMatch = html.match(/property="og:image" content="([^"]+)"/);
  assert(imageMatch?.[1], "Open Graph image URL could not be parsed");
  const image = new URL(imageMatch[1], baseUrl);
  assert(image.origin === DEFAULT_BASE_URL || image.origin === baseUrl, "Unexpected Open Graph image host");
  // Preview builds advertise the canonical host. Test the actual build under review.
  const imageResponse = await request(image.pathname + image.search, { cache: "no-store" });
  assert(imageResponse.status === 200, `Open Graph image returned ${imageResponse.status}`);
  assert(imageResponse.headers.get("content-type")?.startsWith("image/"), "Open Graph response is not an image");
  assert((await imageResponse.arrayBuffer()).byteLength > 10_000, "Open Graph image is unexpectedly small");
});

record("robots and sitemap", async () => {
  const robotsResponse = await request("/robots.txt", { cache: "no-store" });
  assert(robotsResponse.status === 200, `robots.txt returned ${robotsResponse.status}`);
  const robots = await robotsResponse.text();
  assert(robots.includes("Sitemap: https://www.yourline.app/sitemap.xml"), "robots.txt has the wrong sitemap URL");

  const sitemapResponse = await request("/sitemap.xml", { cache: "no-store" });
  assert(sitemapResponse.status === 200, `sitemap.xml returned ${sitemapResponse.status}`);
  const sitemap = await sitemapResponse.text();
  assert(sitemap.includes("https://www.yourline.app/dashboard"), "dashboard is absent from the sitemap");
  assert(!sitemap.includes("localhost"), "sitemap contains a localhost URL");
});

record("custom not-found page", async () => {
  const missingPath = `/__production-smoke-missing-${Date.now()}`;
  const response = await request(missingPath, { cache: "no-store" });
  assert(response.status === 404, `missing route returned ${response.status}`);
  const html = await response.text();
  assert(html.includes("This line ends here"), "custom 404 content was not rendered");
});

console.log(`Running ${checks.length} production checks against ${baseUrl}`);

let failures = 0;
for (const { check, name } of checks) {
  try {
    await check();
    console.log(`PASS ${name}`);
  } catch (error) {
    failures += 1;
    const message = error instanceof Error ? error.message : String(error);
    console.error(`FAIL ${name}: ${message}`);
  }
}

if (failures > 0) {
  console.error(`${failures} production check${failures === 1 ? "" : "s"} failed.`);
  process.exitCode = 1;
} else {
  console.log("All production checks passed.");
}
