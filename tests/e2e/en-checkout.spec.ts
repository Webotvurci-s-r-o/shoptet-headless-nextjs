import { expect, test } from "@playwright/test";

// W1: an EUR cart from /en/ continues in Shoptet's English checkout (/en/order/step-1/), branded.
// Shared dev-shop cart: one worker, so both projects run one after another.
test("EN cart lands in the English checkout in EUR with the vitrína branding", async ({ page }, testInfo) => {
  const shot = (n: string) => `tmp/review-w1/${testInfo.project.name}-${n}.png`;
  await page.goto("/en/doplnky/");
  const add = page.getByTestId("quick-add").first();
  await expect(add).toBeVisible();
  await add.click();
  await expect(add).toHaveAttribute("data-status", "done");
  await page.goto("/en/kosik/");
  await expect(page.locator("main")).toContainText("€");
  await page.locator("main").getByTestId("checkout-link").click();
  await expect(page).toHaveURL(/^https:\/\/656562\.myshoptet\.com\/en\/order\/step-1\/?/, { timeout: 30_000 });
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("html")).toHaveClass(/vt-co/);
  await expect(page.locator(".vt-co-bar")).toBeVisible();
  await expect(page.locator(".vt-co-back")).toHaveAttribute("href", /^https:\/\/headless\.webotvurci\.com\/en\/kosik\/$/);
  await expect(page.locator("body")).toContainText("€");
  await expect(page.locator("body")).not.toContainText("Kč");
  await expect(page.locator(".shipping-billing-table .radio-wrapper").first()).toBeVisible();
  await expect(page.locator(".vt-co-help")).toHaveAttribute("href", /\/en\/faq\/$/);
  await expect(page.locator(".vt-co-help")).toHaveText("Shipping and payment answers");
  await expect(page.locator(".contact-box ul")).toBeHidden();
  await page.locator("#checkoutSidebar .toggle-contacts").click();
  await expect(page.locator(".vt-co-help")).toBeVisible();
  await page.screenshot({ path: shot("en-step1"), fullPage: true });
  // AM5: the logo returns to the English showroom, not the Czech one.
  await expect(page.locator(".vt-co-logo")).toHaveAttribute("href", /\/en\/$/);
  await page.locator(".vt-co-logo").click();
  await expect(page).toHaveURL(/\/en\/$/, { timeout: 30_000 });
});

test("Czech cart stays in the Czech checkout", async ({ page }, testInfo) => {
  await page.request.get("/e2e-add?variantId=7482");
  await page.goto("/kosik/");
  await page.locator("main").getByTestId("checkout-link").click();
  await expect(page).toHaveURL(/^https:\/\/656562\.myshoptet\.com\/objednavka\/krok-1\/?/, { timeout: 30_000 });
  await expect(page.locator("html")).toHaveAttribute("lang", "cs");
  await expect(page.locator("body")).toContainText("Kč");
  await expect(page.locator(".vt-co-back")).toHaveAttribute("href", /\/kosik\/$/);
  await expect(page.locator(".vt-co-help")).toHaveAttribute("href", /\/caste-dotazy\/$/);
  await expect(page.locator(".contact-box ul")).toBeHidden();
  await expect(page.locator(".toggle-contacts span")).toBeHidden();
  await page.screenshot({ path: `tmp/review-w1/${testInfo.project.name}-cs-step1.png`, fullPage: true });
});
