import { expect, test } from "@playwright/test";

// AJ6: product cards on English pages format price and review count in English (no "23,60 €", no "recenz").

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

const PAGES = ["/en/", "/en/odevy/", "/en/trika-a-kosile/lnena-kosile/"];

for (const path of PAGES) {
  test(`EN cards have English price and rating: ${path}`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await page.locator("[data-price]").first().waitFor({ state: "attached" });
    const data = await page.evaluate(() => {
      const root = document.body;
      const prices = [...root.querySelectorAll("[data-price]")].map((e) => e.textContent ?? "");
      const labels = [...root.querySelectorAll("[data-testid=card-rating]")].map((e) => e.textContent ?? "");
      return { prices, labels };
    });
    expect(data.prices.length).toBeGreaterThan(0);
    for (const t of data.prices) expect(t, "price text").not.toMatch(/,\d|\d[\s\u00a0]+€/);
    for (const t of data.labels) expect(t.toLowerCase()).not.toContain("recenz");
    const html = await page.content();
    expect(html).not.toMatch(/\d recenz/i);
  });
}
