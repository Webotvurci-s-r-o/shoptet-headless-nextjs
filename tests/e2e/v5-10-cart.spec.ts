import { expect, test, type Page } from "@playwright/test";

// V5-10: "Complete the look" as a scene mosaic and the mini cart (drawer) with the free-shipping strip.
const LAMP = "/psaci-potreby/stolni-lampa/";
const BAG = "/tasky-a-batohy/mestsky-batoh/";
const BRACELET = "7482";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

test("Complete the look: scene beside three packshot tiles, no overflow", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto(LAMP);
  await page.locator("[data-ready]").waitFor();
  const section = page.locator("section", { has: page.getByRole("heading", { name: "Hodí se k tomu" }) });
  await section.scrollIntoViewIfNeeded();
  const scene = section.getByTestId("pair-scene");
  await expect(scene).toBeVisible();
  await expect(section.getByTestId("pair-tile").first()).toBeVisible();
  expect(await section.getByTestId("pair-tile").count()).toBeGreaterThan(0);
  if (!testInfo.project.name.includes("mobile")) {
    const s = await scene.boundingBox();
    const t = await section.getByTestId("pair-tile").first().boundingBox();
    expect(t!.x).toBeGreaterThan(s!.x + s!.width - 1); // tiles sit to the right of the scene on desktop
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await section.screenshot({ path: `tmp/shots/v5-10-pair-${testInfo.project.name}.png`, caret: "initial" });
  expect(errors).toEqual([]);
});

test("PDP add opens the drawer: 4:5 photo, text stepper, shipping strip, demo note, checkout link", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto(BAG);
  await page.locator("[data-ready]").waitFor();
  await page.locator("fieldset [data-available='true']").first().click();
  await page.waitForLoadState("networkidle");
  if (testInfo.project.name.includes("mobile")) {
    await page.evaluate(() => scrollTo(0, innerHeight * 1.5));
    await page.getByTestId("pdp-sticky").getByRole("button").click();
  } else {
    await page.getByTestId("pdp-add").click();
  }
  const drawer = page.getByTestId("cart-drawer");
  await expect(drawer).toBeVisible({ timeout: 20_000 });
  const line = drawer.getByTestId("cart-line").first();
  await expect(line).toBeVisible();
  const thumb = await line.locator("[data-line-thumb]").boundingBox();
  expect(Math.round(thumb!.width)).toBe(64);
  expect(thumb!.height / thumb!.width).toBeCloseTo(1.25, 1);
  await expect(drawer.getByTestId("ship-meter")).toBeVisible();
  await expect(drawer.getByTestId("demo-checkout-note")).toBeVisible();
  await expect(drawer.getByTestId("checkout-link")).toHaveAttribute("href", "/checkout/");
  const dw = (await drawer.boundingBox())!.width;
  expect(dw).toBeLessThanOrEqual(416.5);

  // Stepper: plain "−  1  +".
  await line.getByRole("button", { name: /Přidat kus/ }).click();
  await expect(line.getByTestId("cart-qty")).toHaveText("2");
  await page.waitForTimeout(700);
  await page.screenshot({ path: `tmp/shots/v5-10-drawer-${testInfo.project.name}.png`, caret: "initial" });

  await line.getByTestId("cart-remove").click();
  await expect(drawer.getByTestId("cart-empty")).toBeVisible();
  expect(errors).toEqual([]);
});

test("drawer strip: below the threshold counts down, above it says free; bad coupon; checkout leaves for Shoptet", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.includes("mobile"), "stepper loop runs on desktop; the strip is the same on mobile");
  test.setTimeout(120_000);
  const res = await page.request.get(`/e2e-add?variantId=${BRACELET}`);
  expect(await res.text()).toBe("ok");
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.locator("[data-cart-trigger]").click();
  const drawer = page.getByTestId("cart-drawer");
  const meter = drawer.getByTestId("ship-meter");
  await expect(meter).toContainText("Do dopravy zdarma zbývá");
  await expect(meter).toHaveAttribute("data-free", "false");
  await page.screenshot({ path: `tmp/shots/v5-10-strip-below-${testInfo.project.name}.png`, caret: "initial" });

  const line = drawer.getByTestId("cart-line").first();
  for (let i = 0; i < 12 && (await meter.getAttribute("data-free")) !== "true"; i++) {
    const qty = Number(await line.getByTestId("cart-qty").innerText());
    await line.getByRole("button", { name: /Přidat kus/ }).click();
    await expect(line.getByTestId("cart-qty")).toHaveText(String(qty + 1));
    await page.waitForTimeout(400);
  }
  await expect(meter).toHaveAttribute("data-free", "true", { timeout: 15_000 });
  await expect(meter).toContainText(/zdarma/);
  await page.screenshot({ path: `tmp/shots/v5-10-strip-above-${testInfo.project.name}.png`, caret: "initial" });

  await drawer.getByTestId("coupon-toggle").click();
  await drawer.getByTestId("coupon-input").fill("NEEXISTUJE-123");
  await drawer.getByTestId("coupon-apply").click();
  await expect(drawer.getByTestId("coupon-message")).toBeVisible();

  await drawer.getByTestId("checkout-link").click();
  await expect(page).toHaveURL(/^https:\/\/656562\.myshoptet\.com\/objednavka\/krok-1\/?/, { timeout: 40_000 });
});

test("EN drawer shows EUR and the English strip", async ({ page }, testInfo) => {
  await page.goto("/en/doplnky/");
  const add = page.getByTestId("quick-add").first();
  await expect(add).toBeVisible();
  await page.waitForLoadState("networkidle");
  await add.click();
  const drawer = page.getByTestId("cart-drawer");
  await expect(drawer).toBeVisible({ timeout: 20_000 });
  await expect(drawer.getByTestId("cart-total")).toContainText("€");
  await expect(drawer.getByTestId("ship-meter")).toContainText(/free shipping|Free shipping/i);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `tmp/shots/v5-10-drawer-en-${testInfo.project.name}.png`, caret: "initial" });
  await page.goto("/en/kosik/");
  await expect(page.locator("main")).toContainText("€");
  await page.screenshot({ path: `tmp/shots/v5-10-page-en-${testInfo.project.name}.png`, fullPage: true, caret: "initial" });
});

test("cart page in the style of the drawer", async ({ page }, testInfo) => {
  const res = await page.request.get(`/e2e-add?variantId=${BRACELET}`);
  expect(await res.text()).toBe("ok");
  await page.goto("/kosik/");
  await expect(page.getByTestId("cart-line").first()).toBeVisible();
  await expect(page.locator("main").getByTestId("demo-checkout-note")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: `tmp/shots/v5-10-page-${testInfo.project.name}.png`, fullPage: true, caret: "initial" });
});
