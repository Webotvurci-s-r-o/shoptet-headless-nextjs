import { expect, test } from "@playwright/test";

// V5-8b: conversion guard. On a first visit (cookie bar + DemoNotice) the first card with its price and quick add
// is above the fold on laptops and on mobile (the cookie bar is dismissed once).
const SIZES = [
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [390, 844],
] as const;

for (const [width, height] of SIZES) {
  test(`category ${width}x${height}: first card price above the fold on a first visit`, async ({ page, isMobile }) => {
    test.skip(isMobile !== width < 768, "viewport is set per project class");
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => localStorage.removeItem("vt-cookies"));
    await page.goto("/odevy/");
    const card = page.locator("[data-product-card]").first();
    await expect(card).toBeVisible();
    await page.waitForTimeout(700);
    const price = (await card.locator("[class*=tabular-nums]").first().boundingBox())!;
    await page.screenshot({ path: `tmp/shots/v5-8b-${width}x${height}.png` });
    expect(price.y + price.height, "price bottom inside the viewport").toBeLessThanOrEqual(height);
  });
}
