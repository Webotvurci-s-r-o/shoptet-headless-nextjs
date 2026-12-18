import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

test("EN: cobalt backpack under 20 has no main results, alternatives only", async ({ page }) => {
  await page.goto("/en/vyhledavani/?q=cobalt+backpack+under+20");
  await expect(page.getByTestId("search-price-cap")).toContainText("Under");
  await expect(page.getByTestId("search-no-exact")).toContainText(/cobalt backpack under/i);
  await expect(page.getByTestId("search-related")).toBeVisible();
  await page.screenshot({ path: "tmp/shots/av5-cobalt-cap.png", fullPage: true });
});

test("switching language converts the price cap in the query and chip", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "language switch lives in the menu on mobile");
  await page.goto("/vyhledavani/?q=sv%C3%AD%C4%8Dka+do+500");
  await expect(page.getByTestId("search-price-cap")).toContainText("500");
  await page.locator('[data-testid$="lang-switch"]:visible a[data-lang="en"]').first().click();
  await expect(page).toHaveURL(/\/en\/vyhledavani\/\?q=.*under\+20/);
  await expect(page.getByTestId("search-price-cap")).toContainText(/Under\s*€\s*20(?!\.)/);
  await expect(page.getByTestId("search-price-cap")).not.toContainText(".00");
  const cards = page.locator("[data-product-card]");
  await expect(cards.first()).toBeVisible();
  const texts = await cards.allInnerTexts();
  expect(texts.length).toBeLessThan(100);
  for (const t of texts) {
    const amounts = [...t.matchAll(/€\s*([\d.,]+)|([\d.,]+)\s*€/g)].map((m) => Number((m[1] ?? m[2]!).replace(",", ".")));
    expect(Math.min(...amounts)).toBeLessThanOrEqual(20);
  }
  await page.screenshot({ path: "tmp/shots/av5-cap-en.png", fullPage: true });
});
