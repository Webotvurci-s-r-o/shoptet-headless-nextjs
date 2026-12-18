import { expect, test } from "@playwright/test";

test("suggest shows a 3-row skeleton while loading and one Vymazat button", async ({ page }) => {
  await page.route("**/api/search/suggest/**", async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  await page.goto("/");
  await page.getByRole("button", { name: /^(Hledat|Search)/ }).first().click();
  const dialog = page.locator("dialog[data-search-dialog]");
  const input = dialog.getByRole("combobox");
  await expect(dialog.getByRole("button", { name: "Vymazat" })).toHaveCount(0);
  await input.fill("merino");
  const sk = dialog.getByTestId("suggest-skeleton");
  await expect(sk).toBeVisible();
  expect(await sk.locator("> div").count()).toBe(3);
  await expect(dialog.getByText("Hledám…")).toBeHidden();
  await dialog.screenshot({ path: "tmp/shots/d2-suggest-skeleton.png" });
  const clear = dialog.getByRole("button", { name: "Vymazat" });
  await expect(clear).toBeVisible();
  // Only one text-clear control; the close button stays.
  await expect(dialog.getByRole("button", { name: /Zavřít/ })).toHaveCount(1);
  await expect(sk).toBeHidden({ timeout: 10_000 });
  await dialog.screenshot({ path: "tmp/shots/d2-suggest-results.png" });
  await clear.click();
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
});
