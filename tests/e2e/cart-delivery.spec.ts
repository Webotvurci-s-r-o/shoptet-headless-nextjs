import { expect, test, type Page } from "@playwright/test";

// L2: delivery and payment prices in the cart, one coupon message, instant "preparing checkout" state.
// "Kožený náramek" (simple product, 590 Kč). The helper route /e2e-add needs E2E=1 (set by playwright.config).
const BRACELET = "7482";

async function add(page: Page, variantId: string): Promise<void> {
  const res = await page.request.get(`/e2e-add?variantId=${variantId}`);
  expect(await res.text()).toBe("ok");
}

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

test("cart page shows delivery prices, payment prices and goods without checkout extras", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await add(page, BRACELET);
  await page.goto("/kosik/");
  const main = page.locator("main");
  await expect(main.getByTestId("cart-total")).toContainText("590");
  await expect(main.getByTestId("cart-shipping")).toHaveText(/od\s+79\s+Kč/);
  await expect(main.getByTestId("checkout-extras")).toHaveCount(0);
  const prices = main.getByTestId("shipping-price");
  await expect(prices).toHaveCount(2);
  await expect(prices.first()).toHaveText(/79\s+Kč/);
  // Card is free since L3 (admin); a surcharge in src/config/delivery.ts would show as "+N Kč" on its chip.
  await expect(main.getByTestId("payment-option")).toHaveCount(3);
  await expect(main.getByTestId("payment-surcharge")).toHaveCount(0);
  await page.locator("[data-testid=checkout-options]").scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `tmp/shots/cart-delivery-${testInfo.project.name}.png`, fullPage: true, caret: "initial" });
  expect(errors).toEqual([]);
});

test("a bad coupon says so exactly once", async ({ page }) => {
  await add(page, BRACELET);
  await page.goto("/kosik/");
  const main = page.locator("main");
  await main.getByTestId("coupon-toggle").click();
  await main.getByTestId("coupon-input").fill("NEEXISTUJE-123");
  await main.getByTestId("coupon-apply").click();
  await expect(main.getByTestId("coupon-message")).toBeVisible();
  const text = (await main.getByTestId("coupon-message").innerText()).trim();
  await expect(page.getByText(text, { exact: true })).toHaveCount(1);
  // Screen readers get it once too: one alert, no nested live regions.
  expect(await page.locator('[role="alert"]').filter({ hasText: text }).count()).toBe(1);
});

test("checkout button switches to the preparing state at once, failure lands back with a message", async ({ page, isMobile }, testInfo) => {
  await add(page, BRACELET);
  await page.goto("/kosik/");
  await page.waitForLoadState("networkidle");
  // Keep the page here (a pending navigation freezes Playwright's reads): the button's own handler still runs first.
  await page.evaluate(() => addEventListener("click", (e) => e.preventDefault()));
  const button = page.getByTestId(isMobile ? "checkout-link-sticky" : "checkout-link");
  await button.click();
  await expect(button).toHaveAttribute("aria-busy", "true");
  await expect(button).toContainText("Připravujeme pokladnu");
  await page.screenshot({ path: `tmp/shots/cart-checkout-preparing-${testInfo.project.name}.png`, caret: "initial" });
  // Still here after 8 s (held navigation): offer a retry.
  await expect(page.getByText("Pokladna se načítá déle než obvykle.")).toBeVisible({ timeout: 12_000 });

  await page.goto("/kosik/?pokladna=chyba");
  await expect(page.getByTestId("checkout-failed")).toContainText("nepodařilo");
});

test("drawer shows the delivery price line", async ({ page, isMobile }) => {
  test.skip(isMobile, "drawer runs on desktop");
  await add(page, BRACELET);
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.locator("[data-cart-trigger]").click();
  const drawer = page.getByTestId("cart-drawer");
  await expect(drawer.getByTestId("drawer-delivery")).toHaveText(/Doprava od\s+79\s+Kč, zdarma od\s+1\s500\s+Kč/);
});
