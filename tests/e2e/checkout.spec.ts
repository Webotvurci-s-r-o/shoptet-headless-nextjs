import { expect, test } from "@playwright/test";

// Variant "Nike The Next XL" (in stock on the dev shop). The helper route /e2e-add needs E2E=1 (set by playwright.config).
const VARIANT_ID = "398";
// "Kožený náramek" (simple product, in stock).
const BRACELET = "7482";

test.describe("checkout handoff", () => {
  test.skip(({ isMobile }) => isMobile, "shared dev-shop cart, desktop project only");

  test("empty cart goes back to the cart page", async ({ page }) => {
    const res = await page.request.get("/checkout/", { maxRedirects: 0 });
    expect(res.status()).toBe(303);
    expect(res.headers()["location"]).toContain("/kosik/");
    expect(res.headers()["cache-control"]).toBe("no-store");
  });

  test("full cart lands in the Shoptet checkout with the item and price", async ({ page }) => {
    const add = await page.request.get(`/e2e-add?variantId=${VARIANT_ID}`);
    expect(await add.text()).toBe("ok");

    await page.goto("/checkout");
    await expect(page).toHaveURL(/^https:\/\/656562\.myshoptet\.com\/objednavka\/krok-1\/?/);
    await expect(page.getByText("Nike The Next").first()).toBeVisible();
    await expect(page.locator("body")).toContainText(/\d[\d\s ]*Kč/);

    await page.screenshot({ caret: "initial", path: "tmp/shots/checkout-desktop.png" });
  });

  test("quantity changed right before the click reaches Shoptet (checkout waits for the cart queue)", async ({ page }) => {
    const add = await page.request.get(`/e2e-add?variantId=${BRACELET}`);
    expect(await add.text()).toBe("ok");
    await page.goto("/kosik/");
    const line = page.locator("main").getByTestId("cart-line");
    await expect(line).toHaveCount(1);
    await line.getByRole("button", { name: /Přidat kus/ }).click();
    // No wait for the mutation: the click must show the loader at once and hold the redirect.
    await page.locator("main").getByTestId("checkout-link").click();
    await expect(page.locator("main").getByTestId("checkout-preparing")).toBeVisible();
    await expect(page).toHaveURL(/^https:\/\/656562\.myshoptet\.com\/objednavka\/krok-1\/?/);
    await expect(page.getByTestId("recapItemAmount").first()).toContainText(/^\s*2\s*ks/);
  });

  test("every Shoptet cart link in the checkout goes back to the vitrína cart", async ({ page }) => {
    const add = await page.request.get(`/e2e-add?variantId=${BRACELET}`);
    expect(await add.text()).toBe("ok");
    await page.goto("/checkout");
    await expect(page).toHaveURL(/objednavka\/krok-1/);
    // Checkout branding in Shoptet carries the public demo URL, not localhost.
    const site = /^https:\/\/headless\.webotvurci\.com\/kosik\/$/;
    await expect(page.locator(".vt-co-back")).toHaveAttribute("href", site);
    await expect(page.getByTestId("step1").locator("a")).toHaveAttribute("href", site);
    const back = page.locator("a.next-step-back");
    await expect(back).toHaveAttribute("href", site);
    // Do not follow it to a server that may not run: check where the click would go.
    await page.route(/headless\.webotvurci\.com\/kosik\//, (r) => r.fulfill({ status: 200, contentType: "text/html", body: "vitrina cart" }));
    await back.click();
    await expect(page).toHaveURL(site);
  });
});
