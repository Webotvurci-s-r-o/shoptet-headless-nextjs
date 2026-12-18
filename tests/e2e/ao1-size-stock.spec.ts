import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

// Live dev shop: in Trika a košile XS is sold out for three of the five products that have it.
test("size XS filter: sold-out cards say so and go last", async ({ page }, testInfo) => {
  await page.goto("/trika-a-kosile/");
  await page.getByTestId("more-filters").click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("checkbox", { name: /^XS/ }).check();
  await page.getByTestId("filters-apply").click();
  await expect(sheet).toBeHidden();
  await expect(page.locator("[data-listing-query]:not([data-listing-pending])")).toHaveCount(1);
  const cards = page.locator("[data-product-card]");
  await expect(cards.first()).toBeVisible();
  const out = page.getByTestId("size-sold-out");
  await expect(out).toHaveCount(3);
  await expect(out.first()).toHaveText("XS vyprodáno");
  const flags = await cards.evaluateAll((els) => els.map((el) => Boolean(el.querySelector('[data-testid="size-sold-out"]'))));
  expect(flags.slice(0, 2)).toEqual([false, false]);
  expect(flags.slice(2)).toEqual([true, true, true]);
  await page.screenshot({ path: `tmp/shots/ao1-xs-${testInfo.project.name}.png` });
});

test("mobile size M filter: quick add adds M at once", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "mobile quick add");
  await page.goto("/odevy/?p.5=5:6");
  const add = page.getByTestId("size-add").first();
  // v5: icon + size label; the "Přidat M" wording lives in the accessible name.
  await expect(add).toHaveText("M");
  await expect(add).toHaveAttribute("aria-label", /^Přidat M/);
  await add.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("dialog")).toContainText(/tílko\s*M\s*Skladem/);
  await page.screenshot({ path: `tmp/shots/ao1-m-${testInfo.project.name}.png` });
});
