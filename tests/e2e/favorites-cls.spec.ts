import { expect, test } from "@playwright/test";

// AT5: the footer must not jump when the favourites cards load client-side.
for (const base of ["", "/en"]) {
  test(`${base || "/cs"} /oblibene/ reload with 2 saved items has CLS < 0.005`, async ({ page }, testInfo) => {
    await page.goto(`${base}/bundy-a-kabaty/`);
    const hearts = page.locator("[data-product-card]").getByTestId("favorite-toggle");
    for (const i of [0, 1]) {
      const heart = hearts.nth(i);
      await expect(async () => {
        await heart.click();
        await expect(heart).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
      }).toPass();
    }
    await page.goto(`${base}/oblibene/`);
    await page.addInitScript(() => {
      (window as unknown as { __cls: number }).__cls = 0;
      new PerformanceObserver((l) => {
        for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[])
          if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.reload();
    await expect(page.getByTestId("favorites-grid").locator("[data-product-card]")).toHaveCount(2);
    await page.waitForTimeout(800);
    const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
    await page.screenshot({ path: `tmp/shots/at5-favorites-${base ? "en" : "cs"}-${testInfo.project.name}.png` });
    expect(cls).toBeLessThan(0.005);
  });
}
