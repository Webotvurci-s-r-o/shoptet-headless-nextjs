import { expect, test } from "@playwright/test";

// Z1: checkout step 1 polish (CZ + EN): English parameter names and prices, spacing, next-step buttons, card padding.
// Shared dev-shop cart: one worker, so both projects run one after another.
const COAT = "/bundy-a-kabaty/vlneny-kabat/";

test("EN checkout: English parameter name, dot decimals, clean spacing", async ({ page }, testInfo) => {
  await page.goto(`/en${COAT}`);
  await page.getByRole("button", { name: "M", exact: true }).click();
  const cta = page.getByTestId("pdp-add");
  await cta.click();
  await expect(page.getByTestId("bag-count").first()).toBeVisible({ timeout: 15_000 });
  await page.goto("/en/kosik/");
  await page.locator("main").getByTestId("checkout-link").click();
  await expect(page).toHaveURL(/\/en\/order\/step-1\/?/, { timeout: 30_000 });
  await expect(page.locator(".shipping-billing-table .radio-wrapper").first()).toBeVisible();
  await page.waitForTimeout(1000);
  const side = page.locator("#checkoutSidebar");
  await expect(side).toContainText("Size");
  await expect(side).not.toContainText(/Velikost|Barva/);
  await expect(side).not.toContainText(/€\s?\d+,\d\d/);
  await expect(side).toContainText(/€\s?\d+\.\d\d/);
  await expectLayout(page);
  await page.screenshot({ path: `tmp/review-z1/${testInfo.project.name}-en.png`, fullPage: true });
});

test("CZ checkout step 1 layout", async ({ page }, testInfo) => {
  await page.request.get("/e2e-add?variantId=7482");
  await page.goto("/kosik/");
  await page.locator("main").getByTestId("checkout-link").click();
  await expect(page).toHaveURL(/\/objednavka\/krok-1\/?/, { timeout: 30_000 });
  await expect(page.locator(".shipping-billing-table .radio-wrapper").first()).toBeVisible();
  await page.waitForTimeout(1000);
  await expectLayout(page);
  await page.screenshot({ path: `tmp/review-z1/${testInfo.project.name}-cz.png`, fullPage: true });
});

async function expectLayout(page: import("@playwright/test").Page) {
  // AF5: on mobile the sticky bar shows the order total (copied from the recap), visible without scrolling to it.
  const total = page.locator(".next-step .vt-co-total");
  if ((page.viewportSize()?.width ?? 1440) < 768) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(total).toBeInViewport();
    const recap = (await page.getByTestId("recapFullPrice").first().innerText()).trim();
    await expect(total.locator("b")).toHaveText(recap);
  } else {
    await expect(total).toBeHidden();
  }
  // AE6: on mobile the button bar is sticky; at the page bottom it sits at its natural place under the recap.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const m = await page.evaluate(() => {
    const top = (s: string) => document.querySelector(s)!.getBoundingClientRect();
    const cards = [...document.querySelectorAll(".co-delivery-method .radio-wrapper")].filter((e) => (e as HTMLElement).offsetHeight);
    const lastShip = cards.at(-1)!.getBoundingClientRect();
    const payHead = top(".co-payment-method h2");
    const pay = [...document.querySelectorAll(".co-payment-method .radio-wrapper")].filter((e) => (e as HTMLElement).offsetHeight);
    const lab = pay.at(0)!.querySelector("label")!.getBoundingClientRect();
    const wrap = pay.at(0)!.getBoundingClientRect();
    return {
      gap: payHead.top - lastShip.bottom,
      below: top(".next-step").top - top("#checkoutSidebar .order-summary").bottom,
      padTop: lab.top - wrap.top,
      padBottom: wrap.bottom - lab.bottom,
    };
  });
  expect(m.gap).toBeGreaterThan(40);
  expect(m.gap).toBeLessThan(64);
  expect(m.below).toBeGreaterThanOrEqual(12);
  expect(Math.abs(m.padTop - m.padBottom)).toBeLessThanOrEqual(2);
}
