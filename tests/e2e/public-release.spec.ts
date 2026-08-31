import { expect, test } from "@playwright/test";

test("health endpoint and global security headers are present", async ({ request }) => {
  const response = await request.get("/api/health");

  expect(response.status()).toBe(200);
  await expect(response.json()).resolves.toMatchObject({
    service: "yourline-web",
    status: "ok",
  });
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(response.headers()["content-security-policy"]).toContain("default-src 'self'");
  expect(response.headers()["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(response.headers()["x-content-type-options"]).toBe("nosniff");
  expect(response.headers()["x-frame-options"]).toBe("DENY");
});

test("guest can reach the mastery path and authentication form", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText("Mastery Path", { exact: true }).first()).toBeVisible();

  await page.goto("/auth/login");
  await expect(
    page.getByRole("heading", {
      name: "Train from real master games, one decision at a time.",
    }),
  ).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByLabel("Password")).toBeVisible();
  await expect(page.locator('button[type="submit"]')).toBeEnabled();
});

test("anonymous account export is denied without leaking account data", async ({ request }) => {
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
  await expect(response.json()).resolves.toEqual({ error: "Invalid request origin." });
});

test("public discovery files and custom not-found page remain available", async ({ page, request }) => {
  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toContain("Sitemap:");

  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  expect(await sitemap.text()).toContain("https://www.yourline.app");

  const response = await page.goto("/public-release-missing-page");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "This line ends here" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to Mastery Path" })).toBeVisible();
});
