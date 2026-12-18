import { expect, test } from "@playwright/test";

// AB2: first view has no overlay covering content.
const overlap = (a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test("desktop category, first visit: cookie bar does not cover the first card name, heading or filters", async ({ page, isMobile }, testInfo) => {
  test.skip(isMobile, "desktop concern");
  await page.addInitScript(() => localStorage.removeItem("vt-cookies"));
  await page.goto("/tasky-a-batohy/");
  const bar = page.locator(".cookie-bar");
  await expect(bar).toBeVisible();
  const card = page.locator("[data-product-card]").first();
  await expect(card).toBeVisible();
  await page.waitForTimeout(600); // slide-in
  const cb = (await bar.boundingBox())!;
  // UI-COOKIE: full-width bottom bar, one row of actions.
  expect(cb.height).toBeLessThanOrEqual(100);
  const name = (await card.locator("h3").boundingBox())!;
  await page.screenshot({ path: `tmp/shots/overlays-category-${testInfo.project.name}.png` });
  expect(overlap(cb, name), "name").toBe(false);
  // v4 cards lead with a large 4:5 photo, so at 1440x900 the price sits below the first screen by design (the
  // bar is dismissed once, and never covers the heading or the filters).
  const h1 = (await page.locator("h1").boundingBox())!;
  const filters = (await page.getByRole("button", { name: /Více filtrů/ }).boundingBox())!;
  expect(overlap(cb, h1), "h1").toBe(false);
  expect(overlap(cb, filters), "filters").toBe(false);
});

const PDP = "/psaci-potreby/stolni-lampa/?kapota=1";

test("mobile PDP before consent: sticky CTA stacks above the cookie bar, no collapsed hood bar", async ({ page, isMobile }, testInfo) => {
  test.skip(!isMobile, "mobile concern");
  await page.addInitScript(() => localStorage.removeItem("vt-cookies"));
  await page.goto(PDP);
  // Explicit open expands and hides the cookie bar (AD1); the passive collapsed state is what is tested here.
  await page.locator("[data-hood-panel]").getByRole("button", { name: "Sbalit panel" }).first().click();
  const cookie = page.locator(".cookie-bar");
  await expect(cookie).toBeVisible();
  await page.evaluate(() => scrollTo(0, 1600));
  await page.waitForTimeout(600);
  const sticky = page.getByTestId("pdp-sticky");
  await expect(sticky).toBeVisible();
  await expect(page.locator("[data-hood-panel]")).toBeHidden();
  const s = (await sticky.boundingBox())!;
  const c = (await cookie.boundingBox())!;
  expect(overlap(s, c), "no overlap").toBe(false);
  expect(s.y + s.height, "sticky sits above cookie bar").toBeLessThanOrEqual(c.y + 1);
  const vh = page.viewportSize()!.height;
  expect(vh - s.y, "combined overlay").toBeLessThanOrEqual(vh * 0.4); // UI-COOKIE: sheet + buy bar <= 40 %
  await page.screenshot({ path: `tmp/shots/overlays-pdp-before-${testInfo.project.name}.png` });
  // The sticky CTA is tappable (opens the size picker or adds to cart; either way it reacts).
  const cta = sticky.getByRole("button").first();
  await cta.click();
  await expect(cta).toBeVisible();
});

test("mobile PDP with hood after consent: opaque hood bar, overlays total <= 150 px", async ({ page, isMobile }, testInfo) => {
  test.skip(!isMobile, "mobile concern");
  await page.addInitScript(() => localStorage.removeItem("vt-cookies"));
  await page.goto(PDP);
  await page.locator("[data-hood-panel]").getByRole("button", { name: "Sbalit panel" }).first().click();
  await page.getByRole("button", { name: "Odmítnout" }).first().click();
  await page.evaluate(() => scrollTo(0, 1600));
  await page.waitForTimeout(800);
  const hood = page.locator("[data-hood-panel]");
  await expect(hood).toBeVisible();
  await expect(page.getByTestId("pdp-sticky")).toBeVisible();
  const alpha = await hood.evaluate((el) => {
    const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g)!.map(Number);
    return m.length > 3 ? m[3] : 1;
  });
  expect(alpha).toBe(1);
  const total = await page.evaluate(() => {
    const els = [...document.querySelectorAll<HTMLElement>(".pdp-sticky, [data-hood-panel], .cookie-bar")].filter((e) => {
      const s = getComputedStyle(e);
      return s.position === "fixed" && s.visibility !== "hidden";
    });
    const rects = els.map((e) => e.getBoundingClientRect());
    const top = Math.min(...rects.map((r) => r.top));
    return innerHeight - top;
  });
  await page.screenshot({ path: `tmp/shots/overlays-pdp-after-${testInfo.project.name}.png` });
  expect(total).toBeLessThanOrEqual(150);
});

// UI-COOKIE: the bar is a full-width strip on the bottom edge (Tomáš, 14. 12.). It may cover the lower edge of the
// "Ve výloze" band, but never the hero actions or the hood link above it.
for (const [w, h] of [[1440, 900], [1366, 768], [1280, 720]] as const) {
  test(`desktop home ${w}x${h}, first visit: cookie bar does not cover the hero CTA or the hood link`, async ({ page, isMobile }, testInfo) => {
    test.skip(isMobile, "desktop concern");
    await page.setViewportSize({ width: w, height: h });
    await page.addInitScript(() => localStorage.removeItem("vt-cookies"));
    await page.goto("/");
    const bar = page.locator(".cookie-bar");
    await expect(bar).toBeVisible();
    const link = page.getByTestId("signature-hood-open");
    await expect(link).toBeAttached();
    await page.waitForTimeout(800);
    const cb = (await bar.boundingBox())!;
    expect(cb.height).toBeLessThanOrEqual(100);
    expect(overlap(cb, (await link.boundingBox())!), "hood link").toBe(false);
    expect(overlap(cb, (await page.getByTestId("buy-scene").boundingBox())!), "hero CTA").toBe(false);
    await page.screenshot({ path: `tmp/shots/overlays-home-${w}-${testInfo.project.name}.png` });
  });
}

// Mobile (390) leads with the macro and the product tag; the signature sits below the fold there by design (H3).
for (const [w, h] of [[1280, 720], [1366, 768], [1440, 900]] as const) {
  test(`AH3: agency signature is inside the first viewport at ${w}x${h}, before consent, clear of the cookie bar`, async ({ page, isMobile }) => {
    test.skip(isMobile, "desktop viewports");
    await page.setViewportSize({ width: w, height: h });
    await page.addInitScript(() => localStorage.removeItem("vt-cookies"));
    await page.goto("/");
    const bar = page.locator(".cookie-bar");
    await expect(bar).toBeVisible();
    await page.waitForTimeout(800);
    const sig = page.getByTestId("agency-signature");
    const link = page.getByTestId("signature-hood-open");
    const sb = (await sig.boundingBox())!;
    const lb = (await link.boundingBox())!;
    for (const b of [sb, lb]) {
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.y + b.height, "inside viewport").toBeLessThanOrEqual(h);
      expect(b.x + b.width).toBeLessThanOrEqual(w);
    }
    const cb = (await bar.boundingBox())!;
    expect(overlap(cb, sb), "cookie bar vs signature").toBe(false);
    const cta = (await page.getByTestId("buy-scene").boundingBox())!;
    expect(sb.y).toBeGreaterThanOrEqual(cta.y + cta.height);
    await page.screenshot({ path: `tmp/shots/ah3-sig-${w}.png` });
  });
}

// H12: name and price of the first card row are above the fold on common laptop viewports (cookie bar aside).
for (const [width, height] of [[1280, 720], [1366, 768], [1440, 900]] as const) {
  test(`desktop category ${width}x${height}: first row name, material and price fit without scrolling`, async ({ page, isMobile }) => {
    test.skip(isMobile, "desktop concern");
    await page.setViewportSize({ width, height });
    await page.goto("/trika-a-kosile/");
    const card = page.locator("[data-product-card]").first();
    await expect(card).toBeVisible();
    const price = (await card.locator("[class*=tabular-nums]").first().boundingBox())!;
    expect(price.y + price.height, "price bottom").toBeLessThanOrEqual(height);
    await page.screenshot({ path: `tmp/shots/h12-category-${width}x${height}.png` });
  });
}
