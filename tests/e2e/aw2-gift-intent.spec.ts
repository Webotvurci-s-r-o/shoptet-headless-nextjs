import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

test("CS: dárek pro tátu shows gift ideas and the journal link", async ({ page }) => {
  await page.goto("/vyhledavani/?q=d%C3%A1rek+pro+t%C3%A1tu");
  await expect(page.getByTestId("search-gift-title")).toHaveText("Tipy na dárek pro tátu");
  await expect(page.getByTestId("search-empty")).toHaveCount(0);
  expect(await page.getByTestId("search-gift").locator("[data-product-card]").count()).toBeGreaterThanOrEqual(4);
  await expect(page.getByTestId("search-gift-article")).toHaveAttribute("href", "/denik-vylohy/darky-do-1000-kc/");
  await page.screenshot({ path: "tmp/shots/aw2-gift-cs.png", fullPage: true });
});

test("EN: gift for dad shows gift ideas and the journal link", async ({ page }) => {
  await page.goto("/en/vyhledavani/?q=gift+for+dad");
  await expect(page.getByTestId("search-gift-title")).toHaveText("Gift ideas for dad");
  expect(await page.getByTestId("search-gift").locator("[data-product-card]").count()).toBeGreaterThanOrEqual(4);
  await expect(page.getByTestId("search-gift-article")).toHaveAttribute("href", "/en/journal/gifts-under-40-eur/");
  await page.screenshot({ path: "tmp/shots/aw2-gift-en.png", fullPage: true });
});

test("dárek do 500 lists only products up to 500 Kč", async ({ page }) => {
  await page.goto("/vyhledavani/?q=d%C3%A1rek+do+500");
  await expect(page.getByTestId("search-gift-title")).toContainText("do 500");
  const cards = page.getByTestId("search-gift").locator("[data-product-card]");
  expect(await cards.count()).toBeGreaterThanOrEqual(4);
  for (const t of await cards.allInnerTexts()) {
    const amounts = [...t.matchAll(/([\d  ]+)\s*Kč/g)].map((m) => Number(m[1]!.replace(/\D/g, "")));
    expect(Math.min(...amounts)).toBeLessThanOrEqual(500);
  }
});

test("nonsense still gets the empty state", async ({ page }) => {
  await page.goto("/vyhledavani/?q=xyzqq");
  await expect(page.getByTestId("search-empty")).toBeVisible();
  await expect(page.getByTestId("search-gift")).toHaveCount(0);
});
