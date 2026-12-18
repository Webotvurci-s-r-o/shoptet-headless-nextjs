import { expect, test, type Page } from "@playwright/test";

// AD1: an explicit open (CTA, ?kapota=1) expands the panel and the cookie bar steps aside (hidden, not dismissed).
async function fresh(page: Page) {
  await page.addInitScript(() => localStorage.removeItem("vt-cookies"));
}

async function expectExpandedInViewport(page: Page) {
  const panel = page.locator("[data-hood-panel]");
  await expect(panel).toBeVisible();
  await expect(panel).not.toHaveAttribute("data-min", /.*/);
  const box = (await panel.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(vp.height + 1);
  expect(box.height).toBeGreaterThan(120);
  await expect(page.locator(".cookie-bar")).toBeHidden();
}

test("home CTA expands the panel, hides the cookie bar, closing brings it back", async ({ page }, testInfo) => {
  await fresh(page);
  await page.goto("/");
  await expect(page.locator(".cookie-bar")).toBeVisible();
  const cta = page.getByTestId("signature-hood-open");
  await cta.scrollIntoViewIfNeeded();
  await cta.click();
  await expectExpandedInViewport(page);
  await page.screenshot({ path: `tmp/shots/ad1-cta-${testInfo.project.name}.png` });
  await page.locator("[data-hood-panel]").getByRole("button", { name: "Zavřít panel" }).click();
  await expect(page.locator("[data-hood-panel]")).toHaveCount(0);
  await expect(page.locator(".cookie-bar")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("vt-cookies"))).toBeNull();
});

test("collapsing the panel brings the cookie bar back on desktop", async ({ page, isMobile }) => {
  test.skip(isMobile, "collapsed bar stays hidden under the cookie bar on mobile (AB2)");
  await fresh(page);
  await page.goto("/?kapota=1");
  await expectExpandedInViewport(page);
  await page.locator("[data-hood-panel]").getByRole("button", { name: "Sbalit panel" }).first().click();
  await expect(page.locator("[data-hood-panel][data-min]")).toBeVisible();
  await expect(page.locator(".cookie-bar")).toBeVisible();
});

test("?kapota=1 opens expanded without consent", async ({ page }, testInfo) => {
  await fresh(page);
  await page.goto("/?kapota=1");
  await expectExpandedInViewport(page);
  await page.screenshot({ path: `tmp/shots/ad1-param-${testInfo.project.name}.png` });
  expect(await page.evaluate(() => localStorage.getItem("vt-cookies"))).toBeNull();
});
