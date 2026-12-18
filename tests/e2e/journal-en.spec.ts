import { expect, test } from "@playwright/test";

// AS3: the journal exists in English (`/en/journal/`, `/en/journal/<slug>/`), content from the dev shop.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

const CZECH_CHARS = /[ěščřžýáíéůúňťďó]/i;

test("EN journal list: 200, English h1, six articles across two pages", async ({ page }, testInfo) => {
  const res = await page.goto("/en/journal/");
  expect(res?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toBeVisible();
  expect(await h1.innerText()).not.toMatch(CZECH_CHARS);
  expect(await page.locator("main a[href^='/en/journal/']").count()).toBeGreaterThan(1);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/en\/journal\/$/);
  await expect(page.locator('link[rel="alternate"][hreflang="cs"]')).toHaveAttribute("href", /\/denik-vylohy\/$/);
  await page.screenshot({ path: testInfo.outputPath("journal-en.png") });
  expect((await page.goto("/en/journal/page-2/"))?.status()).toBe(200);
  await expect(page.locator('main nav a[href*="/en/journal/"]').first()).toBeVisible();
  expect(await page.locator('main a[href*="strana-"]').count()).toBe(0);
  await expect(page.locator('main nav a[href="/en/journal/"]').first()).toBeVisible();
  await expect(page.locator('a[hreflang="cs"]').first()).toHaveAttribute("href", "/denik-vylohy/strana-2/");
  await page.goto("/en/journal/strana-2/");
  expect(new URL(page.url()).pathname).toBe("/en/journal/page-2/");
  expect((await page.goto("/en/journal/page-99/"))?.status()).toBe(404);
});

test("EN article: 200, English h1 and lead, CZ <-> EN switch", async ({ page }, testInfo) => {
  const res = await page.goto("/en/journal/caring-for-linen/");
  expect(res?.status()).toBe(200);
  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toContainText("Linen");
  expect(await h1.innerText()).not.toMatch(CZECH_CHARS);
  const lead = page.locator("main p").first();
  expect(await lead.innerText()).not.toMatch(CZECH_CHARS);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/en\/journal\/caring-for-linen\/$/);
  await expect(page.locator('link[rel="alternate"][hreflang="cs"]')).toHaveAttribute("href", /\/denik-vylohy\/pece-o-len\/$/);
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute("href", /\/en\/journal\/caring-for-linen\/$/);
  await page.screenshot({ path: testInfo.outputPath("journal-en-article.png") });

  const cz = page.getByTestId("lang-switch").first().locator('a[data-lang="cs"]');
  await expect(cz).toHaveAttribute("href", "/denik-vylohy/pece-o-len/");
  await page.goto("/denik-vylohy/pece-o-len/");
  await expect(page.getByTestId("lang-switch").first().locator('a[data-lang="en"]')).toHaveAttribute("href", "/en/journal/caring-for-linen/");
  expect((await page.request.get("/denik-vylohy/pece-o-len/")).status()).toBe(200);
});

test("EN article links to more journal posts under /en/journal/", async ({ page }) => {
  await page.goto("/en/journal/caring-for-linen/");
  const hrefs = await page.locator("main a[href*='journal']").evaluateAll((as) => as.map((a) => a.getAttribute("href")!));
  expect(hrefs.length).toBeGreaterThan(0);
  for (const h of hrefs) expect(h.startsWith("/en/journal/"), h).toBe(true);
});

test("Czech slug under /en/ redirects 308 to the English article; unknown EN article is 404", async ({ request }) => {
  const res = await request.get("/en/denik-vylohy/pece-o-len/", { maxRedirects: 0 });
  expect(res.status()).toBe(308);
  expect(new URL(res.headers().location ?? "", "http://x").pathname).toBe("/en/journal/caring-for-linen/");
  expect((await request.get("/en/journal/nope/")).status()).toBe(404);
});

test("EN home has the journal section, sitemap lists English journal URLs", async ({ page, request }) => {
  await page.goto("/en/");
  const section = page.locator("section[aria-labelledby='blog-title']");
  await expect(section.locator('a[href="/en/journal/"]')).toBeVisible();
  expect(await section.locator("a[href^='/en/journal/']").count()).toBeGreaterThan(1);
  const xml = await (await request.get("/sitemap.xml")).text();
  expect(xml).toContain("/en/journal/caring-for-linen/");
  expect(xml).not.toContain("/en/denik-vylohy/");
});

test("EN journal pagination keeps /en: links in main, click 2 -> merino article, Newer back", async ({ page }) => {
  await page.goto("/en/journal/");
  const bad = async () =>
    page.$$eval("main a[href]", (as) => as.map((a) => a.getAttribute("href") ?? "").filter((h) => !/^(\/en\/|https?:|#|mailto:|tel:)/.test(h)));
  expect(await bad()).toEqual([]);
  await expect(page.locator('main nav a[rel="next"]')).toHaveAttribute("href", "/en/journal/page-2/");
  await page.locator('main nav a[href="/en/journal/page-2/"]').first().click();
  await expect(page).toHaveURL(/\/en\/journal\/page-2\/$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("main").getByText(/merino/i).first()).toBeVisible();
  expect(await bad()).toEqual([]);
  await page.locator('main nav a[rel="prev"]').click();
  await expect(page).toHaveURL(/\/en\/journal\/$/);
});

test("EN journal: English dates, no CZK or Kč, gifts article in euros", async ({ page }) => {
  await page.goto("/en/journal/");
  const times = page.locator("main time");
  expect(await times.count()).toBeGreaterThan(0);
  for (const t of await times.allInnerTexts()) expect(t).toMatch(/^\d{1,2} [A-Z][a-z]+ 20\d\d$/);
  expect(await page.locator("main").innerText()).not.toMatch(/CZK|Kč/);
  await page.goto("/en/journal/gifts-under-40-eur/");
  const text = await page.locator("main").innerText();
  expect(text).not.toMatch(/CZK|Kč/);
  expect(text).toContain("€");
});

test("EN cart: free-shipping threshold has no .00", async ({ page }) => {
  await page.goto("/en/kosik/");
  const body = await page.locator("main").innerText();
  expect(body).not.toMatch(/€\s?60\.00/);
});
