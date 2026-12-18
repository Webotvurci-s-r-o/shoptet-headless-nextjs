import { expect, test } from "@playwright/test";

// V5-14: on mobile 390x844 the photo, H1 and price sit above the fold (cookie bar may cover only the bottom edge),
// the sticky bar reads "Přidat do košíku" and the category headings go h1 -> h2 -> h3.
test.use({ viewport: { width: 390, height: 844 } });

for (const consent of [false, true]) {
  test(`PDP mobile H1 and price above the fold (${consent ? "cookies accepted" : "cookie bar shown"})`, async ({ page }) => {
    if (!consent) await page.addInitScript(() => localStorage.removeItem("vt-cookies"));
    await page.goto("/trika-a-kosile/halenka-s-volanem/");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(600);
    const h1 = (await page.locator("[data-pdp-title]").boundingBox())!;
    const price = (await page.getByTestId("pdp-price").boundingBox())!;
    const photo = (await page.locator("[data-photo]").first().boundingBox())!;
    const cookie = consent ? 844 : (await page.locator(".cookie-bar").boundingBox())!.y;
    await page.screenshot({ path: `tmp/shots/v5-14-pdp-${consent ? "accepted" : "cookie"}.png` });
    expect(photo.y, "photo starts in view").toBeLessThan(300);
    expect(h1.y + h1.height, "H1 above the fold").toBeLessThanOrEqual(844);
    expect(price.y + price.height, "price above the fold").toBeLessThanOrEqual(844);
    // The cookie bar and the sticky bar above it (65px) must not cover the price.
    const sticky = await page.getByTestId("pdp-sticky").boundingBox();
    expect(price.y + price.height, "price clear of cookie and sticky bars").toBeLessThanOrEqual(Math.min(cookie, sticky?.y ?? 844));
    await page.getByRole("button", { name: "S", exact: true }).click();
    await expect(page.getByTestId("pdp-sticky").getByRole("button")).toContainText("Přidat do košíku");
  });
}

test("category grid has a visually hidden h2 between h1 and card h3", async ({ page }) => {
  await page.goto("/odevy/");
  await expect(page.locator("[data-product-card]").first()).toBeVisible();
  const levels = await page.locator("main h1, main h2, main h3").evaluateAll((els) => els.map((e) => Number(e.tagName[1])));
  expect(levels[0]).toBe(1);
  for (let i = 1; i < levels.length; i++) expect(levels[i]! - levels[i - 1]!, `heading ${i}: ${levels.join("")}`).toBeLessThanOrEqual(1);
});
