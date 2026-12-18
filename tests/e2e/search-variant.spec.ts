import { expect, test, type Page } from "@playwright/test";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

test("EN cobalt backpack: card links to the cobalt variant, detail opens with it selected", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto("/en/vyhledavani/?q=cobalt+backpack");
  const card = page.locator("[data-product-card]").first();
  await expect(card).toBeVisible();
  await expect(card.getByTestId("card-variant")).toHaveText("Cobalt");
  await expect(card.getByRole("link").first()).toHaveAttribute("href", /\?variant=\d+/);
  await page.screenshot({ path: `tmp/shots/search-variant-${testInfo.project.name}.png` });
  await card.getByRole("link").first().click();
  await expect(page).toHaveURL(/\?variant=\d+/);
  // Colour button (aria-pressed) on every viewport; gallery thumbnail (aria-current) only where thumbnails are shown.
  await expect(page.getByRole("button", { name: /cobalt/i }).and(page.locator("[aria-pressed=true],[aria-current=true]")).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("variant code is a single result with that variant", async ({ page }) => {
  await page.goto("/en/vyhledavani/?q=TAS-03-COBALT");
  await expect(page.getByTestId("search-count")).toHaveText(/^1 result/);
  await expect(page.locator("[data-product-card]")).toHaveCount(1);
  await expect(page.locator("[data-product-card]").first().getByRole("link").first()).toHaveAttribute("href", /\?variant=\d+/);
});

test("no product with the attribute: message and alternatives under the related heading", async ({ page }, testInfo) => {
  await page.goto("/en/vyhledavani/?q=red+backpack");
  await expect(page.getByTestId("search-no-exact")).toContainText("red backpack");
  await expect(page.getByTestId("search-count")).toHaveText(/^0 result/);
  await expect(page.getByTestId("search-related").locator("[data-product-card]").first()).toBeVisible();
  await page.screenshot({ path: `tmp/shots/search-no-exact-${testInfo.project.name}.png` });
  await page.goto("/vyhledavani/?q=kožená+košile");
  await expect(page.getByTestId("search-no-exact")).toContainText("Kožená košile nemáme");
});
