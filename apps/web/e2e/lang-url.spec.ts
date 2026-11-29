import { expect, test } from "@playwright/test";

/**
 * Language in the URL (founder, 29 Nov 2026): /ar/... and /en/... for every route, Arabic by default, the stored choice wins on a bare URL,
 * an explicit prefix always wins, switching keeps the page, query and hash. Needs only the Vite dev server (API calls are stubbed).
 */
test.use({ locale: "en-US" }); // a browser that prefers English must STILL land on Arabic first (no Accept-Language detection)

test.beforeEach(async ({ page }) => {
  await page.route((u) => u.pathname.startsWith("/api/"), (r) => r.fulfill({ status: 200, contentType: "application/json", body: "[]" }));
});

test("first-time visitor on / lands on /ar (rtl), even with an English browser", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/ar$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});

test("unprefixed legacy URL redirects with query and hash kept; history does not loop", async ({ page }) => {
  await page.goto("/search?q=derm#top");
  await expect(page).toHaveURL(/\/ar\/search\?q=derm#top$/);
  await page.goBack().catch(() => undefined); // about:blank or nothing: must not bounce back into the app
  expect(page.url()).not.toMatch(/localhost:5180\/search/);
});

test("explicit /en wins, is remembered, and the next bare visit uses it", async ({ page }) => {
  await page.goto("/en/search");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  expect(await page.evaluate(() => localStorage.getItem("kx-lang"))).toBe("en");
  expect((await page.context().cookies()).find((c) => c.name === "kx-lang")?.value).toBe("en");
  await page.goto("/");
  await expect(page).toHaveURL(/\/en$/);
});

test("the language toggle navigates to the same page in the other language and persists", async ({ page }) => {
  await page.goto("/ar/signin?reason=x#top");
  await page.getByTestId("lang-toggle").first().click();
  await expect(page).toHaveURL(/\/en\/signin\?reason=x#top$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  expect(await page.evaluate(() => localStorage.getItem("kx-lang"))).toBe("en");
  await page.goBack();
  await expect(page).toHaveURL(/\/ar\/signin\?reason=x#top$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
});

test("share tags and canonical follow the language", async ({ page }) => {
  await page.goto("/en/search");
  await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute("content", "en_US");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/en\/search$/);
  await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveAttribute("href", /\/ar\/search$/);
});

test("the OIDC callback path is never prefixed", async ({ page }) => {
  await page.goto("/auth/callback?error=access_denied");
  await expect(page).not.toHaveURL(/\/auth\/callback/); // handed over to the app (signin) under the language prefix
  await expect(page).toHaveURL(/\/ar\/signin\?reason=cancelled/);
});
