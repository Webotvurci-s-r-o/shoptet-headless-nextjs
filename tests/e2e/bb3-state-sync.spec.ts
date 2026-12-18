import { expect, test } from "@playwright/test";

// BB3: recent-viewed card keeps the viewed variant, the PDP heart says when it would overwrite, the pairing block follows the cart.
const MUG = "/nadobi/hrnek-z-kameniny/";
const LAMP = "/psaci-potreby/stolni-lampa/";
const BAG = "/tasky-a-batohy/mestsky-batoh/";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 }));
  });
});

test("recent card keeps the sold-out variant viewed", async ({ page }, testInfo) => {
  await page.goto(`${MUG}?variant=NAD-02-ENAMEL`);
  await page.locator("[data-ready]").first().waitFor({ state: "attached" });
  // The hero first stores the default (in stock) variant and the requested one a frame later: wait for the sold-out one (7590).
  await expect.poll(() => page.evaluate(() => localStorage.getItem("vitrina:recent"))).toContain('"v":"7590"');
  await page.goto(LAMP);
  const grid = page.getByTestId("pdp-recent-grid");
  await grid.scrollIntoViewIfNeeded();
  const card = grid.locator("article, li, div").filter({ has: page.locator(`a[href^="${MUG}"]`) }).first();
  await expect(card).toBeVisible();
  await expect(grid.locator(`a[href*="${MUG}?variant="]`).first()).toBeVisible();
  await expect(card).not.toContainText("Skladem");
  await page.screenshot({ path: `tmp/shots/bb3-recent-${testInfo.project.name}.png`, caret: "initial" });
});

test("heart on PDP flags that another variant would replace the saved one", async ({ page }) => {
  await page.goto(`${BAG}?variant=TAS-03-BLACK`);
  const heart = page.getByTestId("favorite-toggle").last();
  await expect(heart).toHaveAttribute("data-state", "off");
  await heart.click();
  await expect(heart).toHaveAttribute("data-state", "saved");
  await expect(heart).toHaveAttribute("aria-label", /^Odebrat z oblíbených/);
  await page.locator("[data-ready]").waitFor();
  await page.locator("fieldset").getByRole("button", { name: /Kobaltová/ }).click();
  const h2 = page.getByTestId("favorite-toggle").last();
  await expect(h2).toHaveAttribute("data-state", "replace");
  await expect(h2).toHaveAttribute("aria-label", /^Uložit místo .+: .+/);
  await expect(h2).toHaveAttribute("aria-pressed", "false");
});

test("complete the look returns to 'add' after the piece is removed in the drawer", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "drawer flow runs on desktop");
  await page.goto(LAMP);
  const section = page.getByRole("heading", { name: "Hodí se k tomu" }).locator("xpath=ancestor::section");
  await section.scrollIntoViewIfNeeded();
  await section.locator('input[type="checkbox"]').first().check();
  const button = section.getByRole("button", { name: /Přidat|Vše v košíku/ });
  await expect(button).toBeEnabled();
  await button.click();
  await expect(section.getByRole("button", { name: "Vše v košíku" })).toBeVisible();
  const drawer = page.getByTestId("cart-drawer");
  await expect(drawer.getByTestId("cart-line")).toHaveCount(1);
  await drawer.getByRole("button", { name: /^Odebrat/ }).first().click();
  await expect(drawer.getByTestId("cart-line")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(section.getByRole("button", { name: "Vše v košíku" })).toHaveCount(0);
  await expect(section.getByRole("button", { name: /^Přidat/ })).toBeEnabled();
  await page.screenshot({ path: `tmp/shots/bb3-pairing-${testInfo.project.name}.png`, caret: "initial" });
});
