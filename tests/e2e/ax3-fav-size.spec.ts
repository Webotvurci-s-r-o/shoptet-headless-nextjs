import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

// Live dev shop: with size XS filtered the card says "XS vyprodáno"; the heart must save that variant.
test("heart on a size-filtered sold-out card saves the size variant", async ({ page }, testInfo) => {
  await page.goto("/trika-a-kosile/");
  await page.getByTestId("more-filters").click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("checkbox", { name: /^XS/ }).check();
  await page.getByTestId("filters-apply").click();
  await expect(sheet).toBeHidden();
  await expect(page.locator("[data-listing-query]:not([data-listing-pending])")).toHaveCount(1);
  const card = page.locator("[data-product-card]").filter({ has: page.getByTestId("size-sold-out") }).first();
  await expect(card).toBeVisible();
  await card.getByTestId("favorite-toggle").click();
  const saved = await page.evaluate(() => localStorage.getItem("vitrina:favorites"));
  expect(saved).toMatch(/XS/);

  await page.goto("/oblibene/");
  const item = page.locator("[data-testid='card-variant']").first();
  await expect(item).toContainText("XS");
  await expect(page.getByText("XS vyprodáno").or(page.getByText(/vyprodáno/i)).first()).toBeVisible();
  const href = await page.locator("[data-product-card] a[href*='variant=']").first().getAttribute("href");
  expect(href).toContain("?variant=");
  await page.screenshot({ path: `tmp/shots/ax3-fav-${testInfo.project.name}.png` });
});
