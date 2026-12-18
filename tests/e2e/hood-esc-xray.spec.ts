import { expect, test } from "@playwright/test";

// AK5: Esc (or the collapse button) collapses the panel and switches Rentgen off.
test("Esc collapses the panel and switches Rentgen off", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop layout");
  await page.addInitScript(() => localStorage.setItem("vt-cookies", "{}"));
  await page.goto("/?kapota=1");
  const panel = page.locator("[data-hood-panel]");
  await expect(panel).toBeVisible();
  await page.locator("[data-hood-xray-toggle]").click();
  await expect(page.locator("[data-hood-xray-toggle]")).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("[data-hood-frame]").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-hood-panel][data-min]")).toBeVisible();
  await expect(page.locator("[data-hood-frame]")).toHaveCount(0);
});
