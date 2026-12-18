import { expect, test, type Page } from "@playwright/test";

// Live dev shop: Vlněný kabát has sizes S–XL (clothing).
const COAT = "Vlněný kabát";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

function pillOf(page: Page, name: string) {
  return page
    .locator("[data-product-card]")
    .filter({ has: page.getByRole("heading", { name, exact: true }) })
    .first()
    .getByTestId("variant-pill");
}

test("quick-add label for clothing reads the same in category and search", async ({ page }, testInfo) => {
  await page.goto("/bundy-a-kabaty/");
  const cat = pillOf(page, COAT);
  await cat.scrollIntoViewIfNeeded();
  await expect(cat).toHaveAccessibleName("Vybrat velikost");
  await page.screenshot({ caret: "initial", path: `tmp/shots/ab4-category-${testInfo.project.name}.png` });

  await page.goto(`/vyhledavani/?q=${encodeURIComponent(COAT)}`);
  const search = pillOf(page, COAT);
  await search.scrollIntoViewIfNeeded();
  await expect(search).toHaveAccessibleName("Vybrat velikost");
  await page.screenshot({ caret: "initial", path: `tmp/shots/ab4-search-${testInfo.project.name}.png` });
});

test("a product on the homepage keeps the label it has in search", async ({ page }, testInfo) => {
  await page.goto("/");
  const card = page.locator("[data-product-card]").filter({ has: page.getByTestId("variant-pill") }).first();
  const pill = card.getByTestId("variant-pill");
  await pill.scrollIntoViewIfNeeded();
  const name = (await card.getByRole("heading").first().innerText()).trim();
  const label = await pill.getAttribute("aria-label");
  expect(label).toMatch(/^Vybrat (velikost|variantu|barvu)$/);
  await page.screenshot({ caret: "initial", path: `tmp/shots/ab4-home-${testInfo.project.name}.png` });

  await page.goto(`/vyhledavani/?q=${encodeURIComponent(name)}`);
  await expect(pillOf(page, name)).toHaveAttribute("aria-label", label!);
});
