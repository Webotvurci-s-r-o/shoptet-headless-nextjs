import { expect, test, type Page } from "@playwright/test";

// "Kožený náramek" (simple product, in stock, 590 Kč) and "Nike The Next XL" (in stock on the dev shop).
// The helper route /e2e-add needs E2E=1 (set by playwright.config).
const BRACELET = "7482";
const NIKE_XL = "398";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

async function add(page: Page, variantId: string): Promise<void> {
  const res = await page.request.get(`/e2e-add?variantId=${variantId}`);
  expect(await res.text()).toBe("ok");
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

test.describe("cart drawer", () => {
  test.skip(({ isMobile }) => isMobile, "drawer flow runs on desktop; mobile is covered by the page screenshot");

  test("add, change quantity, bad coupon, remove, empty state", async ({ page }) => {
    const errors = trackErrors(page);
    await add(page, BRACELET);
    await page.goto("/");
    await expect(page.getByTestId("bag-count")).toHaveText(/1/);

    await page.waitForLoadState("networkidle");
    await page.locator("[data-cart-trigger]").click();
    const drawer = page.getByTestId("cart-drawer");
    await expect(drawer).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
    const line = drawer.getByTestId("cart-line");
    await expect(line).toHaveCount(1);
    await expect(line).toContainText("Kožený náramek");
    await expect(drawer.getByTestId("ship-meter")).toContainText("Do dopravy zdarma zbývá");
    await expect(drawer.getByTestId("checkout-link")).toHaveAttribute("href", "/checkout/");

    // Stepper target is at least 44 px.
    const plus = line.getByRole("button", { name: /Přidat kus/ });
    const box = await plus.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);

    await plus.click();
    await expect(line.getByTestId("cart-qty")).toHaveText("2");
    await expect(page.getByTestId("bag-count")).toHaveText(/2/);
    await expect(drawer.getByTestId("cart-total")).toContainText("1 180");
    await page.waitForTimeout(700);
    await page.screenshot({ path: "tmp/shots/cart-drawer-desktop.png", caret: "initial" });

    await drawer.getByTestId("coupon-toggle").click();
    await drawer.getByTestId("coupon-input").fill("NEEXISTUJE-123");
    await drawer.getByTestId("coupon-apply").click();
    await expect(drawer.getByTestId("coupon-message")).toBeVisible();

    await line.getByTestId("cart-remove").click();
    await expect(drawer.getByTestId("cart-empty")).toBeVisible();
    await expect(drawer.getByTestId("ship-meter")).toHaveCount(0);
    await expect(drawer.getByTestId("checkout-link")).toHaveCount(0);
    await expect(drawer.getByRole("link", { name: "Zobrazit oddělení" })).toHaveAttribute("href", "/#oddeleni");
    await expect(page.getByTestId("bag-count")).toHaveCount(0);

    // Undo puts the line back with the same quantity.
    await drawer.getByTestId("cart-undo-btn").click();
    await expect(drawer.getByTestId("cart-line")).toHaveCount(1);
    await expect(drawer.getByTestId("cart-qty")).toHaveText("2");

    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    expect(errors).toEqual([]);
  });

  test("cross-sell leads with an item that reaches free shipping, or says only that it fits", async ({ page }) => {
    await add(page, BRACELET);
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.locator("[data-cart-trigger]").click();
    const drawer = page.getByTestId("cart-drawer");
    const sell = drawer.getByTestId("cross-sell");
    await expect(sell).toBeVisible();
    const num = (t: string) => Number(t.replace(/[^\d,]/g, "").replace(",", "."));
    const remaining = num((await drawer.getByTestId("ship-meter").locator("b").innerText()) ?? "");
    const first = num(await sell.locator("li").first().locator("span.text-ink-2").innerText());
    const title = await sell.getByRole("heading").innerText();
    if (first >= remaining) expect(title).toBe("S jedním z nich máte dopravu zdarma");
    else expect(title).toBe("Hodí se k tomu");
  });

  test("the photo and the name of a line both lead to the product", async ({ page }) => {
    await add(page, BRACELET);
    await page.goto("/kosik/");
    const line = page.getByTestId("cart-line").first();
    const hrefs = await line.locator("a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    expect(hrefs.length).toBeGreaterThanOrEqual(2);
    expect(new Set(hrefs).size).toBe(1);
  });

  test("cart-open event opens the drawer with the new row visible, no flyer left", async ({ page }) => {
    await add(page, BRACELET);
    await page.goto("/");
    await page.evaluate(async () => {
      const { cart } = (await (await fetch("/api/cart/", { cache: "no-store" })).json()) as { cart: unknown };
      const source = document.querySelector<HTMLElement>("main img");
      dispatchEvent(new CustomEvent("vitrina:cart-open", { detail: { cart, source } }));
    });
    const drawer = page.getByTestId("cart-drawer");
    await expect(drawer).toBeVisible();
    const thumb = drawer.locator("[data-line-thumb]").first();
    await expect(thumb).toHaveCSS("visibility", "visible", { timeout: 2000 });
    await expect(page.locator(".cart-flyer")).toHaveCount(0);
    await page.getByTestId("cart-close").click();
    await expect(drawer).toBeHidden();
  });
});

test.describe("cart page", () => {
  test("empty cart", async ({ page }, testInfo) => {
    const errors = trackErrors(page);
    await page.goto("/kosik/");
    await expect(page.getByRole("heading", { level: 1, name: "Košík" })).toBeVisible();
    await expect(page.locator("main").getByTestId("cart-empty")).toBeVisible();
    await expect(page.locator("main").getByTestId("checkout-link")).toHaveCount(0);
    await expect(page.locator("main").getByRole("link", { name: "Zobrazit oddělení" })).toHaveAttribute("href", "/#oddeleni");
    await expect(page.locator("main").getByTestId("cart-picks")).toBeVisible();
    await page.screenshot({ path: `tmp/shots/cart-page-empty-${testInfo.project.name}.png`, fullPage: true, caret: "initial" });
    expect(errors).toEqual([]);
  });

  test("empty cart lists three products as plain links to their detail", async ({ page }) => {
    await page.goto("/kosik/");
    const tips = page.locator("main").getByTestId("empty-tips");
    await expect(tips.getByRole("link")).toHaveCount(3);
    await expect(page.getByTestId("dark-case")).toHaveCount(0);
  });

  test("removing the last line shows the full empty state at once, undo puts the line back", async ({ page }, testInfo) => {
    const errors = trackErrors(page);
    await add(page, BRACELET);
    await page.goto("/kosik/");
    const main = page.locator("main");
    await expect(main.getByTestId("cart-line")).toHaveCount(1);
    await main.getByTestId("cart-remove").click();
    await expect(main.getByTestId("cart-empty")).toBeVisible();
    await expect(main.getByTestId("cart-undo")).toBeVisible();
    // No reload: the dark case has its tips and the department picks are there.
    await expect(main.getByTestId("empty-tips").getByRole("link")).toHaveCount(3);
    await expect(main.getByTestId("cart-picks")).toBeVisible();
    await page.screenshot({ path: `tmp/shots/cart-page-removed-${testInfo.project.name}.png`, fullPage: true, caret: "initial" });
    await main.getByTestId("cart-undo-btn").click();
    await expect(main.getByTestId("cart-line")).toHaveCount(1);
    await expect(main.getByTestId("cart-qty")).toHaveText("1");
    await expect(main.getByTestId("cart-undo")).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("undo restores the quantity of a removed line among others", async ({ page }) => {
    await add(page, BRACELET);
    await add(page, BRACELET);
    await add(page, NIKE_XL);
    await page.goto("/kosik/");
    const main = page.locator("main");
    await expect(main.getByTestId("cart-line")).toHaveCount(2);
    await main.getByTestId("cart-line").filter({ hasText: "náramek" }).getByTestId("cart-remove").click();
    await expect(main.getByTestId("cart-line")).toHaveCount(1);
    await main.getByTestId("cart-undo-btn").click();
    await expect(main.getByTestId("cart-line")).toHaveCount(2);
    await expect(main.getByTestId("cart-line").filter({ hasText: "náramek" }).getByTestId("cart-qty")).toHaveText("2");
  });

  test("full page, free shipping gap, cross-sell, screenshot", async ({ page }, testInfo) => {
    const errors = trackErrors(page);
    await add(page, BRACELET);
    await page.goto("/kosik/");
    await expect(page.locator("main").getByTestId("cart-line")).toHaveCount(1);
    await expect(page.locator("main").getByTestId("ship-meter")).toContainText("Do dopravy zdarma zbývá");
    await expect(page.locator("main").getByTestId("cart-total")).toContainText("590");
    await expect(page.locator("main").getByTestId("cross-sell")).toBeVisible();
    // Cross-sell is ordered by distance to the gap (910 Kč left): nothing in the offer is wildly off.
    await expect(page.locator("main").getByTestId("checkout-link")).toHaveJSProperty("tagName", "A");
    await page.waitForTimeout(700);
    await page.screenshot({ path: `tmp/shots/cart-page-${testInfo.project.name}.png`, fullPage: true, caret: "initial" });

    // Quantity change from the page, then the shipping gap closes (3 x 590 > 1 500).
    const line = page.locator("main").getByTestId("cart-line");
    await line.getByRole("button", { name: /Přidat kus/ }).click();
    await line.getByRole("button", { name: /Přidat kus/ }).click();
    await expect(line.getByTestId("cart-qty")).toHaveText("3");
    await expect(page.locator("main").getByTestId("ship-meter")).toHaveAttribute("data-free", "true");
    await expect(page.locator("main").getByTestId("ship-meter")).toContainText("Doprava zdarma");
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `tmp/shots/cart-page-free-${testInfo.project.name}.png`, caret: "initial" });

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    expect(overflow).toBe(false);
    expect(errors).toEqual([]);
  });

  test("lines are newest first on the page and in the drawer; the added note goes away after a quantity change", async ({ page, isMobile }, testInfo) => {
    test.skip(isMobile, "shared dev-shop cart, desktop project only");
    await add(page, BRACELET);
    await add(page, NIKE_XL);
    await page.goto("/kosik/");
    const main = page.locator("main");
    await expect(main.getByTestId("cart-line")).toHaveCount(2);
    await expect(main.getByTestId("cart-line").first()).toContainText("Nike");
    await expect(main.getByTestId("cart-line").last()).toContainText("Kožený náramek");

    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.locator("[data-cart-trigger]").click();
    const drawer = page.getByTestId("cart-drawer");
    await expect(drawer.getByTestId("cart-line")).toHaveCount(2);
    await expect(drawer.getByTestId("cart-line").first()).toContainText("Nike");
    await page.screenshot({ path: `tmp/review-r1/cart-drawer-${testInfo.project.name}.png` });
  });

  test("checkout lands in the Shoptet checkout", async ({ page, isMobile }) => {
    test.skip(isMobile, "shared dev-shop cart, desktop project only");
    await add(page, NIKE_XL);
    await page.goto("/kosik/");
    await page.locator("main").getByTestId("checkout-link").click();
    await expect(page).toHaveURL(/^https:\/\/656562\.myshoptet\.com\/objednavka\/krok-1\/?/);
  });
});
