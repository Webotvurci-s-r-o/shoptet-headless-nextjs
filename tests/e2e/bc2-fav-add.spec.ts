import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

// BC2: an in-stock saved size variant is a direct "Přidat M" on /oblibene/, not "Vybrat velikost".
test("favourite with saved size M adds that variant directly", async ({ page }, testInfo) => {
  await page.goto("/odevy/?p.5=5:6");
  const src = page.locator("[data-product-card]").filter({ has: page.getByTestId("size-add") }).first();
  await expect(src).toBeVisible();
  await src.getByTestId("favorite-toggle").click();
  expect(await page.evaluate(() => localStorage.getItem("vitrina:favorites"))).toMatch(/"M"|M/);

  await page.goto("/oblibene/");
  const card = page.locator("[data-product-card]").first();
  await expect(card.getByTestId("card-variant")).toHaveText("M");
  await expect(card.getByTestId("variant-pill")).toHaveCount(0);
  const add = card.getByTestId("size-add");
  await expect(add).toHaveText("M");
  await expect(add).toHaveAccessibleName(/^Přidat M/);
  await page.screenshot({ path: `tmp/shots/bc2-fav-${testInfo.project.name}.png`, caret: "initial" });
  await add.click();
  const drawer = page.getByTestId("cart-drawer");
  await expect(drawer.getByTestId("cart-line")).toHaveCount(1);
  await expect(drawer.getByTestId("cart-line")).toContainText(/M/);
  await drawer.getByRole("button", { name: /^Odebrat/ }).first().click();
  await expect(drawer.getByTestId("cart-line")).toHaveCount(0);
});
