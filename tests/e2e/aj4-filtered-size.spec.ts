import { expect, test } from "@playwright/test";

// Live dev shop: Trika a košile has a size filter; Lněná košile is sold in XS.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

test("a size picked in the category filter is preselected on the product page", async ({ page }, testInfo) => {
  await page.goto("/trika-a-kosile/");
  await page.getByTestId("more-filters").click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("checkbox", { name: /^XS/ }).check();
  await page.getByTestId("filters-apply").click();
  await expect(sheet).toBeHidden();
  await expect(page.locator("[data-listing-query]:not([data-listing-pending])")).toHaveCount(1);

  const link = page.locator("[data-product-card]").getByRole("link", { name: "Lněná košile", exact: true }).first();
  await expect(link).toHaveAttribute("href", /\?size=XS$/);
  await link.click();
  await expect(page).toHaveURL(/lnena-kosile.*size=XS/);

  const add = page.getByTestId("pdp-add");
  await expect(page.getByTestId("pdp-availability")).not.toContainText("Vyberte");
  await add.click();
  await expect(page.getByTestId("pdp-msg")).not.toContainText("Vyberte velikost");
  await expect(page.getByRole("radio", { name: /^XS/ }).or(page.getByRole("button", { name: /^XS/ })).first()).toBeVisible();
  await page.screenshot({ path: `tmp/shots/aj4-pdp-${testInfo.project.name}.png` });
});

// Card says "Skladem" (product availability), but XS of this shirt is sold out: the PDP must say so at once.
test("a sold-out filtered size is selected with the stock watch, no extra click", async ({ page }, testInfo) => {
  await page.goto("/trika-a-kosile/");
  await page.getByTestId("more-filters").click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("checkbox", { name: /^XS/ }).check();
  await page.getByTestId("filters-apply").click();
  await expect(sheet).toBeHidden();
  await expect(page.locator("[data-listing-query]:not([data-listing-pending])")).toHaveCount(1);

  const link = page.locator("[data-product-card]").getByRole("link", { name: /Tričko z organické bavlny/ }).first();
  await expect(link).toHaveAttribute("href", /\?size=XS$/);
  await link.click();
  await expect(page).toHaveURL(/size=XS/);

  await expect(page.getByTestId("pdp-availability")).toContainText(/XS: vyprodáno/i);
  await expect(page.getByText("Tahle varianta je teď vyprodaná.")).toBeVisible();
  await expect(page.getByTestId("pdp-add")).toHaveCount(0);
  await page.screenshot({ path: `tmp/shots/am2-pdp-${testInfo.project.name}.png` });
});
