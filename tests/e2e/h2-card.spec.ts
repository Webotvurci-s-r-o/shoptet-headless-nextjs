import { expect, test } from "@playwright/test";

const cookies = () => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 }));

test("category: flat 4:5 photo, material line, no plinth, cone or glass", async ({ page }, testInfo) => {
  await page.addInitScript(cookies);
  await page.goto("/odevy/");
  const card = page.locator("[data-product-card]").first();
  await expect(card).toBeVisible();
  await expect(page.locator("[data-product-card] .case, [data-product-card] .case-plinth, [data-product-card] .case-cone, [data-product-card] .case-glass")).toHaveCount(0);
  const photo = card.locator("[data-photo]");
  const box = await photo.boundingBox();
  expect(box!.height / box!.width).toBeCloseTo(1.25, 1);
  expect(await photo.evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).toBe("0px");
  await expect(page.getByTestId("card-material").first()).toContainText("%");
  await page.screenshot({ caret: "initial", path: `tmp/shots/h2-category-${testInfo.project.name}.png` });
});

test("card: macro fades in on hover and on Tab focus", async ({ page, isMobile }, testInfo) => {
  test.skip(isMobile, "no macro on touch");
  await page.addInitScript(cookies);
  await page.goto("/odevy/");
  const card = page.locator("[data-product-card]").filter({ has: page.locator("[data-macro]") }).first();
  const macro = card.locator(".product-macro");
  await card.scrollIntoViewIfNeeded();
  // PERF-7: the macro is not downloaded before the first hover or focus.
  await expect(macro).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => performance.getEntriesByType("resource").filter((r) => /-2_|-3_/.test(r.name)).length)).toBe(0);
  await card.locator("[data-photo]").hover({ force: true });
  await expect(macro).toHaveCSS("opacity", "1");
  await page.screenshot({ caret: "initial", path: `tmp/shots/h2-macro-hover-${testInfo.project.name}.png` });
  await page.mouse.move(0, 0);
  await expect(macro).toHaveCSS("opacity", "0");
  await card.getByRole("link").first().focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(macro).toHaveCSS("opacity", "1");
  expect((await macro.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)) || 0).toBeGreaterThan(0);
});

test("card: reduced motion swaps the macro without a transition", async ({ page, isMobile }) => {
  test.skip(isMobile, "no macro on touch");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(cookies);
  await page.goto("/odevy/");
  const card = page.locator("[data-product-card]").filter({ has: page.locator("[data-macro]") }).first();
  await card.locator("[data-photo]").hover({ force: true });
  const macro = card.locator(".product-macro");
  await expect(macro).toHaveCSS("transition-duration", /^0(\.001)?s$/);
});

test("card: taška+ sits on the photo (44 px) and the size row has square size buttons", async ({ page }) => {
  await page.addInitScript(cookies);
  await page.goto("/odevy/");
  const card = page.locator("[data-product-card]").filter({ has: page.getByTestId("variant-pill") }).first();
  const photoBox = await card.locator("[data-photo]").boundingBox();
  const pillBox = await card.getByTestId("variant-pill").boundingBox();
  expect(pillBox!.y + pillBox!.height).toBeLessThanOrEqual(photoBox!.y + photoBox!.height);
  expect(pillBox!.x + pillBox!.width).toBeGreaterThan(photoBox!.x + photoBox!.width / 2);
  expect(pillBox!.height).toBeGreaterThanOrEqual(43);
  expect(pillBox!.width).toBeGreaterThanOrEqual(43);
  await card.getByTestId("variant-pill").click();
  const chip = card.getByTestId("variant-chip").first();
  await expect(chip).toBeVisible();
  expect(await chip.evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).toBe("0px");
});

test("home: no plinth, cone or glass on product cards", async ({ page }) => {
  await page.addInitScript(cookies);
  await page.goto("/");
  await expect(page.locator("[data-product-card]").first()).toBeVisible();
  await expect(page.locator("[data-product-card] .case-plinth, [data-product-card] .case-cone, [data-product-card] .case-glass")).toHaveCount(0);
});
