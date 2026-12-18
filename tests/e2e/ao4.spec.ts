import { expect, test } from "@playwright/test";

const COOKIES = () => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 }));

for (const vp of [
  { width: 1280, height: 720 },
  { width: 1366, height: 768 },
]) {
  test(`suggest: all-results button fully visible at ${vp.width}x${vp.height}`, async ({ page, isMobile }) => {
    test.skip(!!isMobile, "desktop viewports only");
    await page.setViewportSize(vp);
    await page.addInitScript(COOKIES);
    await page.goto("/");
    await page.locator("header").getByRole("button", { name: /^Hledat/ }).locator("visible=true").first().click();
    await page.getByRole("dialog").getByRole("combobox").fill("len");
    const all = page.getByRole("dialog").locator('[role="option"]').last();
    await expect(all).toContainText(/výsledk/i, { timeout: 15_000 });
    const b = await all.boundingBox();
    const list = await page.getByRole("listbox").boundingBox();
    expect(b && list).toBeTruthy();
    expect(b!.y + b!.height).toBeLessThanOrEqual(vp.height);
    expect(b!.y + b!.height).toBeLessThanOrEqual(list!.y + list!.height + 0.5);
  });
}

for (const w of [1440, 1920]) {
  test(`newsletter on home at ${w}`, async ({ page, isMobile }) => {
    test.skip(!!isMobile, "desktop viewports only");
    await page.setViewportSize({ width: w, height: 1000 });
    await page.addInitScript(COOKIES);
    await page.goto("/");
    const f = page.getByTestId("newsletter-home");
    await f.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await page.screenshot({ caret: "initial", path: `tmp/shots/ao4-newsletter-${w}.png` });
    await expect(f).toBeVisible();
  });
}
