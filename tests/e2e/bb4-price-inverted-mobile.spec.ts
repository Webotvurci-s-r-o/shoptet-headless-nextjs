import { expect, test } from "@playwright/test";

// Inverted price bounds in the mobile filter sheet: the apply button must not close it or apply a partial range.

test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

test("bb4: inverted price keeps the sheet open, focuses Do and blocks apply", async ({ page }) => {
  await page.goto("/odevy/");
  await page.getByTestId("more-filters").click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  // The sheet slides in (280 ms); a forced tap while it is still off-screen is "outside of the viewport" on a slow machine.
  await expect.poll(() => sheet.evaluate((el) => el.getAnimations().length)).toBe(0);
  const from = sheet.getByLabel("Od", { exact: true });
  const to = sheet.getByLabel("Do", { exact: true });
  await from.fill("1200");
  await from.press("Enter");
  await to.fill("600");
  const apply = page.getByTestId("filters-apply");
  await expect(sheet.getByText("Musí být vyšší než Od")).toBeVisible();
  await expect(apply).toHaveText("Opravte cenu");
  await expect(apply).toHaveAttribute("aria-disabled", "true");
  // aria-disabled buttons are not "enabled" for Playwright; a real tap still reaches the handler.
  await apply.click({ force: true });
  await expect(sheet).toBeVisible();
  await expect(to).toBeFocused();
  await page.screenshot({ path: "tmp/shots/bb4-price-inverted-mobile.png" });

  // Fixing the bound re-enables apply, which then closes the sheet with the full range applied.
  await to.fill("3000");
  await expect(apply).toHaveText(/Zobrazit \d+ /);
  await apply.click();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/min=1200/);
  await expect(page).toHaveURL(/max=3000/);
});
