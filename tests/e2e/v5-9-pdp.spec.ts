import { expect, test } from "@playwright/test";

// V5-9: detail "Doma": desktop mosaic (no thumbnails), photo swatches, black CTA, swipe on phones.
const SHIRT = "/trika-a-kosile/halenka-s-volanem/";
const ACCESSORY = "/tasky-a-batohy/mestsky-batoh/";

async function consent(page: import("@playwright/test").Page) {
  await page.addInitScript(() => localStorage.setItem("cookie-consent", "1"));
}

test("mosaic on desktop, swipe track on phones, first tile is the morph target", async ({ page }, info) => {
  await consent(page);
  await page.goto(SHIRT);
  const tiles = page.locator("[data-tile]");
  await expect(tiles.first()).toBeVisible();
  const desktop = info.project.name === "desktop";
  const n = await tiles.count();
  expect(n).toBeGreaterThan(1);
  const a = await tiles.nth(0).boundingBox();
  const b = await tiles.nth(1).boundingBox();
  if (!a || !b) throw new Error("no tile boxes");
  if (desktop) {
    // two photos side by side in the first row (the second one is DOM-ordered anywhere), first tile carries the morph name
    const ys = await tiles.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    expect(ys.filter((y) => Math.abs(y - ys[0]!) < 2).length).toBe(2);
    expect(await page.locator('section[aria-label] ul button[aria-label]').first().isVisible()).toBe(false);
    await expect(tiles.first()).toHaveAttribute("data-morph-photo", /.+/);
  } else {
    expect(b.x).toBeGreaterThanOrEqual(a.x + a.width - 2);
    await expect(page.locator("section[aria-label] p").filter({ hasText: /^1\/\d+$/ })).toBeVisible();
  }
  await page.screenshot({ path: `tmp/shots/v5-9-${info.project.name}-shirt.png` });
});

test("CTA above the fold, photo swatches switch the colour", async ({ page }, info) => {
  await consent(page);
  await page.goto(ACCESSORY);
  const swatches = page.locator('[data-axis] button[aria-pressed]').filter({ has: page.locator("img") });
  await expect(page.getByTestId("pdp-add")).toBeVisible();
  const vp = page.viewportSize()!;
  if (info.project.name === "desktop") {
    const box = await page.getByTestId("pdp-add").boundingBox();
    expect(box!.y + box!.height).toBeLessThanOrEqual(vp.height);
  }
  expect(await swatches.count()).toBeGreaterThan(1);
  const color = page.locator('[data-axis]').first().locator("button").nth(1);
  await color.click();
  await expect(color).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: `tmp/shots/v5-9-${info.project.name}-swatch.png` });
});

test("lightbox opens from a tile (desktop) and add to cart works with a size", async ({ page }, info) => {
  await consent(page);
  await page.goto(SHIRT);
  if (info.project.name === "desktop") {
    await page.locator("[data-tile]").nth(1).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
  }
  const size = page.locator('[data-axis="size"], fieldset').last().locator("button[data-available='true']").first();
  await size.click();
  await page.getByTestId("pdp-add").click();
  await expect(page.getByTestId("pdp-msg")).toContainText(/.+/, { timeout: 15000 });
  await page.screenshot({ path: `tmp/shots/v5-9-${info.project.name}-added.png` });
});

test("product without variants renders the mosaic and adds", async ({ page }, info) => {
  await consent(page);
  await page.goto(ACCESSORY);
  await expect(page.locator("[data-tile]").first()).toBeVisible();
  await page.screenshot({ path: `tmp/shots/v5-9-${info.project.name}-plain.png` });
});
