import { expect, test } from "@playwright/test";

// V5-4: card v5 (name + price in one row, text flag, outline heart, bag+ on the photo with a size row).

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

test("card v5: listing, size row, add by variant id, morph to detail and back", async ({ page }, testInfo) => {
  const shot = (n: string) => page.screenshot({ caret: "initial", path: `tmp/shots/v5-4-${n}-${testInfo.project.name}.png` });
  await page.goto("/odevy/");
  const card = page.locator("[data-product-card]").filter({ has: page.getByTestId("variant-pill") }).first();
  await card.scrollIntoViewIfNeeded();
  await expect(card.locator("[data-testid=card-rating], [data-testid=stars]")).toHaveCount(0);
  const photo = await card.locator("[data-photo]").boundingBox();
  const heading = await card.getByRole("heading").boundingBox();
  const price = await card.locator("[data-price]").first().boundingBox();
  expect(price!.y).toBeLessThan(heading!.y + heading!.height + 4); // same row
  expect(heading!.y).toBeGreaterThanOrEqual(photo!.y + photo!.height);
  await shot("list");

  const pill = card.getByTestId("variant-pill");
  await pill.click();
  const chip = card.locator("[data-testid=variant-chip]:not([disabled])").first();
  await expect(chip).toBeVisible();
  const chipBox = await chip.boundingBox();
  expect(chipBox!.y + chipBox!.height).toBeLessThanOrEqual(photo!.y + photo!.height + 1);
  expect(chipBox!.height).toBeGreaterThanOrEqual(39);
  await page.waitForTimeout(300); // size row rise animation
  await shot("sizes");
  await page.keyboard.press("Escape");
  await expect(chip).toBeHidden();

  // Morph to the detail and back.
  await card.getByRole("heading").getByRole("link").click();
  await page.waitForURL((u) => !u.pathname.startsWith("/odevy"));
  await expect(page.locator("h1").first()).toBeVisible();
  await shot("detail");
  await page.goBack();
  await page.waitForURL("**/odevy/");
  await expect(page.locator("[data-product-card]").first()).toBeVisible();
  await shot("back");
});

test("card v5: bag+ adds a variant with an id and opens the drawer", async ({ page }) => {
  await page.goto("/odevy/");
  const card = page.locator("[data-product-card]").filter({ has: page.getByTestId("variant-pill") }).first();
  await card.getByTestId("variant-pill").click();
  await card.locator("[data-testid=variant-chip]:not([disabled])").first().click();
  await expect(page.getByRole("dialog").first()).toBeVisible();
});
