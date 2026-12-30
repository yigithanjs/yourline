import { expect, test } from "@playwright/test";

test("health endpoint and global security headers are present", async ({
  request,
}) => {
  const response = await request.get("/api/health");

  expect(response.status()).toBe(200);
  await expect(response.json()).resolves.toMatchObject({
    service: "yourline-web",
    status: "ok",
  });
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(response.headers()["content-security-policy"]).toContain(
    "default-src 'self'",
  );
  expect(response.headers()["referrer-policy"]).toBe(
    "strict-origin-when-cross-origin",
  );
  expect(response.headers()["x-content-type-options"]).toBe("nosniff");
  expect(response.headers()["x-frame-options"]).toBe("DENY");
});

test("guest can reach the mastery path and authentication form", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://www.yourline.app/dashboard");
  await expect(
    page.getByRole("heading", { name: "Pre-Romantic era" }),
  ).toBeVisible();
  await expect(page.locator("[data-player]")).toHaveCount(15);
  await expect(page.locator("[data-era]")).toHaveCount(7);
  await expect(
    page.getByText(/daily quests|training method|day streak/i),
  ).toHaveCount(0);
  await page.locator(".play .entryButton").click();
  await page.getByRole("button", { name: "Play as Philidor" }).click();
  await expect(page).toHaveURL(/\/learn\/philidor$/);
  await page.getByRole("button", { name: "Skip intro" }).click();
  await expect(page.locator(".coach p")).toContainText(/How much is a bishop worth/);
  await page.getByRole("button", { name: "Mute voice" }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.locator(".coach p")).toContainText("White’s bishop");
  await page.getByRole("button", { name: "Previous scene" }).click();
  await page.getByRole("button", { name: "Leave lesson" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/auth/login");
  await expect(
    page.getByRole("heading", {
      name: "Welcome back",
    }),
  ).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByLabel("Password")).toBeVisible();
  await expect(page.locator('button[type="submit"]')).toBeEnabled();
});

test("anonymous account export is denied without leaking account data", async ({
  request,
}) => {
  const response = await request.get("/api/account/export");

  expect(response.status()).toBe(401);
  await expect(response.json()).resolves.toEqual({ error: "Sign in first." });
  expect(response.headers()["content-type"]).toContain("application/json");
});

test("cross-origin client error reports are rejected", async ({ request }) => {
  const response = await request.post("/api/errors/client", {
    headers: {
      "Content-Type": "application/json",
      Origin: "https://attacker.example",
    },
    data: {
      boundary: "global",
      errorName: "Error",
      pathname: "/dashboard",
    },
  });

  expect(response.status()).toBe(403);
  await expect(response.json()).resolves.toEqual({
    error: "Invalid request origin.",
  });
});

test("public discovery files and custom not-found page remain available", async ({
  page,
  request,
}) => {
  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toContain("Sitemap:");

  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  expect(await sitemap.text()).toContain("https://www.yourline.app");

  const response = await page.goto("/public-release-missing-page");
  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { name: "This line ends here" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Back to Mastery Path" }),
  ).toBeVisible();
});
