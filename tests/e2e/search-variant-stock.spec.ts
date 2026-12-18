import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

// AV2: a card for a found variant shows that variant's stock and saves that variant as favourite.
test("EN exact code of a sold-out colour: card says Sold out, heart saves the variant", async ({ page }, testInfo) => {
  await page.goto("/en/vyhledavani/?q=TAS-03-TANGERINE");
  const card = page.locator("[data-product-card]").first();
  await expect(card.getByTestId("card-variant")).toHaveText("Tangerine");
  await expect(card).toContainText("Sold out");
  await expect(card).not.toContainText("In stock");
  await expect(card.getByTestId("card-watch")).toBeVisible();
  await page.screenshot({ path: `tmp/shots/av2-search-${testInfo.project.name}.png` });
  await card.getByTestId("favorite-toggle").click();

  await page.goto("/en/oblibene/");
  const fav = page.getByTestId("favorites-grid").locator("[data-product-card]").first();
  await expect(fav.getByTestId("card-variant")).toHaveText("Tangerine");
  await expect(fav).toContainText("Sold out");
  await expect(fav.getByTestId("card-watch")).toBeVisible();
  await page.screenshot({ path: `tmp/shots/av2-favorites-${testInfo.project.name}.png` });
  await fav.getByRole("link").first().click();
  await expect(page).toHaveURL(/\?variant=\d+/);
  // Colour button (aria-pressed) on every viewport; gallery thumbnail (aria-current) only where thumbnails are shown.
  await expect(page.getByRole("button", { name: /tangerine/i }).and(page.locator("[aria-pressed=true],[aria-current=true]")).first()).toBeVisible();
});
