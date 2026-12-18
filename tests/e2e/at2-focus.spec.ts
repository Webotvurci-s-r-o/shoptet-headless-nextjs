import { expect, test } from "@playwright/test";

// AT2: inverted price bounds never swap or confirm; megamenu Tab leads into the panel; drawer Esc returns focus.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

test("price filter: 1200 / 600 stays inverted after Tab out and Enter, URL unchanged", async ({ page }) => {
  await page.goto("/odevy/");
  await page.getByTestId("more-filters").click();
  const sheet = page.getByRole("dialog");
  const from = sheet.getByLabel("Od", { exact: true });
  const to = sheet.getByLabel("Do", { exact: true });
  await from.fill("1200");
  await to.fill("600");
  await expect(sheet.getByText("Musí být vyšší než Od")).toBeVisible();
  await to.press("Enter");
  await to.press("Tab");
  await page.waitForTimeout(600);
  await expect(from).toHaveValue("1200");
  await expect(to).toHaveValue("600");
  await expect(sheet.getByText("Musí být vyšší než Od")).toBeVisible();
  await expect(page).not.toHaveURL(/min=|max=/);
});

test("megamenu: Enter opens, Tab goes into the panel, Esc returns to the trigger", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop navigation");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const chevron = page.getByRole("button", { name: /^(Rozbalit nabídku|Open the)/ }).first();
  await chevron.focus();
  await page.keyboard.press("Enter");
  await expect(chevron).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest(".mega")))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(chevron).toBeFocused();
  await expect(chevron).toHaveAttribute("aria-expanded", "false");
});

test("cart drawer: Esc returns focus to the opener", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const bag = page.locator("[data-cart-trigger]").first();
  await bag.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("cart-drawer")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("cart-drawer")).toBeHidden();
  await expect(bag).toBeFocused();
});
