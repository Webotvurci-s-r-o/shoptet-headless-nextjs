import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

test("replaced query never opens a suggestion of the old one (down + Enter)", async ({ page }) => {
  await page.goto("/");
  // Slow the answer for the new term so the stale window is wide.
  await page.route("**/api/search/suggest/?q=lampa*", async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  await page.locator("header").getByRole("button", { name: /^Hledat/ }).locator("visible=true").first().click();
  const input = page.locator("dialog[data-search-dialog]").getByRole("combobox");
  await expect(input).toBeFocused();
  await input.fill("len");
  await expect(page.locator("dialog[data-search-dialog] [role=option]").first()).toBeVisible();
  await input.fill("lampa");
  await input.press("ArrowDown");
  await input.press("Enter");
  await page.waitForURL(/vyhledavani|lamp/i);
  expect(page.url()).not.toMatch(/sortk|lnen|len-/i);
  expect(page.url()).toMatch(/q=lampa|lamp/i);
});
