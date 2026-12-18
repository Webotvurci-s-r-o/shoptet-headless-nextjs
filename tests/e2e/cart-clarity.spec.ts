import { expect, test } from "@playwright/test";

// AD2: cart clarity. Shared dev-shop cart: run with --workers=1.
const NIKE_XL = "398";

test.describe("checkout bar vs cookie bar (mobile)", () => {
  test.skip(({ isMobile }) => !isMobile, "mobile only");

  test("cookie bar up: inline CTA in the flow, fixed bar hidden; after consent the fixed bar is back", async ({ page }, testInfo) => {
    await page.addInitScript(() => localStorage.removeItem("vt-cookies"));
    await page.request.get(`/e2e-add?variantId=${NIKE_XL}`);
    await page.goto("/kosik/");
    await expect(page.locator(".cookie-bar")).toBeVisible();
    await expect(page.getByTestId("cart-sticky")).toBeHidden();
    const inline = page.getByTestId("checkout-link-inline");
    await expect(inline).toBeVisible();
    await inline.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `tmp/shots/ad2-cookie-${testInfo.project.name}.png` });
    await page.locator(".cookie-bar").getByRole("button").last().click();
    await expect(page.getByTestId("cart-sticky")).toBeVisible();
    await expect(page.getByTestId("cart-inline-cta")).toBeHidden();
  });

  test("the fixed bar says Goods plus a shipping hint, not Total", async ({ page }, testInfo) => {
    await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
    await page.request.get(`/e2e-add?variantId=${NIKE_XL}`);
    for (const [path, goods, ship] of [
      ["/kosik/", "Zboží", /Doprava (od|zdarma)/],
      ["/en/kosik/", "Goods", /Shipping (from|free)/],
    ] as const) {
      await page.goto(path);
      await expect(page.getByTestId("cart-sticky-label")).toHaveText(goods);
      await expect(page.getByTestId("cart-sticky-shipping")).toHaveText(ship);
      await page.screenshot({ path: `tmp/shots/ad2-bar-${path.includes("/en/") ? "en" : "cs"}-${testInfo.project.name}.png` });
    }
  });
});

test.describe("cart lines link to the PDP with the variant", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
  });
  for (const [prefix, cart] of [["", "/kosik/"], ["/en", "/en/kosik/"]] as const) {
    test(`${cart}: name link keeps the chosen variant`, async ({ page }, testInfo) => {
      await page.goto(`${prefix}/bundy-a-kabaty/vlneny-kabat/`);
      await page.locator("[data-ready]").waitFor();
      await page.getByRole("button", { name: "M", exact: true }).click();
      await expect(page).toHaveURL(/variant=\d+/);
      const id = new URL(page.url()).searchParams.get("variant") ?? "";
      const code = (await page.getByTestId("pdp-code").textContent()) ?? "";
      expect((await page.request.get(`/e2e-add?variantId=${id}`)).ok()).toBe(true);
      await page.goto(cart);
      const link = page.locator("main").getByTestId("cart-line").first().getByRole("link").last();
      await expect(link).toHaveAttribute("href", new RegExp(`\\?variant=${id}$`));
      await link.click();
      await expect(page).toHaveURL(new RegExp(`variant=${id}`));
      await page.locator("[data-ready]").waitFor();
      await expect(page.getByTestId("pdp-code")).toHaveText(code);
      await expect(page.getByRole("button", { name: "M", exact: true })).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByTestId("pdp-add")).not.toHaveText(/Vyberte velikost|Choose a size/i);
      await page.screenshot({ path: `tmp/shots/ad2-pdp-${prefix ? "en" : "cs"}-${testInfo.project.name}.png` });
    });
  }
});
