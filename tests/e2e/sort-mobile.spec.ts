import { expect, test } from "@playwright/test";

// 390 px: the sort control is fully visible (not clipped by the chip row) and works; newsletter is not doubled on home.
for (const [lang, category, home] of [
  ["cs", "/odevy/", "/"],
  ["en", "/en/odevy/", "/en/"],
] as const) {
  test(`sort control is whole and works on mobile (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(category);
    const label = page.getByTestId("sort-label");
    await expect(label).toBeVisible();
    const box = await label.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    expect(await label.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    const sel = await page.getByTestId("sort").boundingBox();
    expect(sel!.x + sel!.width).toBeLessThanOrEqual(390);
    await page.getByTestId("sort").selectOption("price");
    await expect(page).toHaveURL(/sort=price$/);
    await expect(page.getByTestId("sort")).toHaveValue("price");
    await expect(page.locator("form[data-testid^='newsletter']")).toHaveCount(1);
    await page.screenshot({ path: `tmp/shots/sort-mobile-${lang}.png` });
  });

  test(`home has a single newsletter form (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(home);
    await expect(page.locator("form[data-testid^='newsletter']")).toHaveCount(1);
    await expect(page.getByTestId("newsletter-home")).toHaveCount(1);
  });
}
