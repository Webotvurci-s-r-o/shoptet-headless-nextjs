import { expect, test } from "@playwright/test";

// AL2: a panel only restored from the tab state shows as the icon on the PDP below 1600 px (stored state untouched).
test("restored panel is an icon on the PDP, expanded again elsewhere, explicit open expands", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop layout");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem("vt-cookies", "{}"));
  await page.goto("/?kapota=1");
  const panel = page.locator("[data-hood-panel]");
  await expect(panel).toBeVisible();
  await expect(page.locator("[data-hood-panel][data-min]")).toHaveCount(0);

  // Soft navigation to a product: only the icon, thumbnails uncovered.
  await page.locator("[data-product-card] a").first().click();
  await expect(page.locator(".pdp-sticky")).toBeAttached();
  await expect(page.locator("[data-hood-panel][data-min]")).toBeVisible();
  const thumb = await page.locator(".pdp-stage [data-tile]").first().boundingBox();
  const box = await panel.boundingBox();
  expect(thumb && box).toBeTruthy();
  const overlap = !(box!.x + box!.width <= thumb!.x || thumb!.x + thumb!.width <= box!.x || box!.y + box!.height <= thumb!.y || thumb!.y + thumb!.height <= box!.y);
  expect(overlap).toBe(false);
  await page.screenshot({ path: "tmp/shots/hood-pdp-hold.png" });

  // Back to a non-PDP page: expanded again.
  await page.goBack();
  await expect(page.locator("[data-hood-panel]")).toBeVisible();
  await expect(page.locator("[data-hood-panel][data-min]")).toHaveCount(0);

  // Explicit open on the PDP expands it.
  const href = await page.locator("[data-product-card] a").first().getAttribute("href");
  await page.goto(`${href}?kapota=1`);
  await expect(page.locator("[data-hood-panel]")).toBeVisible();
  await expect(page.locator("[data-hood-panel][data-min]")).toHaveCount(0);
});
