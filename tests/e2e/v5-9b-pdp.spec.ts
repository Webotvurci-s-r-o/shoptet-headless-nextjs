import { expect, test } from "@playwright/test";

// V5-9b: one colour per mosaic, accordions in the buy box, heart beside the CTA.
const BACKPACK = "/tasky-a-batohy/mestsky-batoh/";
const SHIRT = "/trika-a-kosile/halenka-s-volanem/";

async function consent(page: import("@playwright/test").Page) {
  await page.addInitScript(() => localStorage.setItem("cookie-consent", "1"));
}

test("colour switch changes the mosaic photos, never mixes colours", async ({ page }, info) => {
  await consent(page);
  await page.goto(BACKPACK);
  const colors = page.locator("[data-axis]").first().locator("button[aria-pressed]");
  await expect(colors.first()).toBeVisible();
  const n = await colors.count();
  expect(n).toBeGreaterThan(2);
  const seen = new Set<string>();
  for (let i = 0; i < n; i++) {
    await colors.nth(i).click();
    await expect(colors.nth(i)).toHaveAttribute("aria-pressed", "true");
    const tiles = page.locator("[data-tile] img");
    const srcs = await tiles.evaluateAll((els) => els.map((e) => (e as HTMLImageElement).currentSrc || (e as HTMLImageElement).src));
    expect(srcs.length).toBeGreaterThan(0);
    // no "in another colour" captions on tiles
    await expect(page.locator("[data-tile] figcaption").filter({ hasText: /v barvě|in colou?r/i })).toHaveCount(0);
    const first = srcs[0]!;
    expect(seen.has(first)).toBe(false);
    seen.add(first);
    await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>("[data-tile] img")].every((im) => im.complete && im.naturalWidth > 0));
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `tmp/shots/v5-9b-${info.project.name}-color-${i}.png` });
  }
});

test("accordions: first open, keyboard toggles, heart sits beside the CTA", async ({ page }, info) => {
  await consent(page);
  await page.goto(SHIRT);
  const acc = page.getByTestId("pdp-accordions");
  await expect(acc).toBeVisible();
  const items = acc.locator("details");
  expect(await items.count()).toBeGreaterThanOrEqual(3);
  await expect(items.first()).toHaveAttribute("open", "");
  const second = items.nth(1).locator("summary");
  await second.focus();
  await page.keyboard.press("Enter");
  await expect(items.nth(1)).toHaveAttribute("open", "");
  await page.keyboard.press("Space");
  await expect(items.nth(1)).not.toHaveAttribute("open", "");
  const add = await page.getByTestId("pdp-add").boundingBox();
  const heart = await page.getByTestId("favorite-toggle").first().boundingBox();
  expect(Math.abs(add!.y - heart!.y)).toBeLessThan(12);
  expect(heart!.x).toBeGreaterThan(add!.x);
  await page.screenshot({ path: `tmp/shots/v5-9b-${info.project.name}-acc.png`, fullPage: true });
});
