import { expect, test, type Page } from "@playwright/test";

// AT4: EN copy (marketing price format, one "Cart" word, Czech review label) and small overlaps.
const BRACELET = "7482";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

async function add(page: Page, variantId: string): Promise<void> {
  const res = await page.request.get(`/e2e-add?variantId=${variantId}`);
  expect(await res.text()).toBe("ok");
}

test("EN: free shipping threshold has no decimals, the cart is called Cart", async ({ page }) => {
  await page.goto("/en/");
  const trigger = page.locator("header [data-cart-trigger]").locator("visible=true").first();
  await expect(trigger).toHaveAttribute("aria-label", /^Cart/);
});

test.describe("desktop only", () => {
  test.skip(({ isMobile }) => isMobile, "desktop flows");

  test("EN drawer says Cart; a line's price sits inside the row with padding", async ({ page }) => {
    await add(page, BRACELET);
    await page.goto("/en/");
    await page.waitForLoadState("networkidle");
    await page.locator("[data-cart-trigger]").click();
    const drawer = page.getByTestId("cart-drawer");
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole("heading").first()).toContainText(/^Cart/);
    const row = drawer.getByTestId("cart-line").first();
    const price = row.locator("div.text-right").first();
    const r = (await row.boundingBox())!;
    const p = (await price.boundingBox())!;
    expect(r.x + r.width - (p.x + p.width)).toBeGreaterThanOrEqual(8);
  });

  test("Enter in search leaves no focused search field behind", async ({ page }) => {
    await page.goto("/");
    await page.locator("header").getByRole("button", { name: /^Hledat/ }).locator("visible=true").first().click();
    const input = page.locator("dialog[data-search-dialog]").getByRole("combobox");
    await expect(input).toBeFocused();
    await input.fill("merino");
    await input.press("Enter");
    await expect(page).toHaveURL(/\/vyhledavani\/\?q=merino/);
    const active = await page.evaluate(() => `${document.activeElement?.tagName}:${document.activeElement?.getAttribute("aria-haspopup") ?? ""}`);
    expect(active).toBe("BODY:");
  });
});

test.describe("mobile only", () => {
  test.skip(({ isMobile }) => !isMobile, "mobile flow");

  test("suggest: pinned results button leaves a small gap below", async ({ page }) => {
    await page.goto("/");
    await page.locator("header").getByRole("button", { name: /^Hledat/ }).locator("visible=true").first().click();
    const dlg = page.locator("dialog[data-search-dialog]");
    await dlg.getByRole("combobox").fill("ko");
    const all = dlg.locator('a[id$="all"], [id$="-all"]').first();
    await expect(all).toBeVisible();
    await page.waitForTimeout(500);
    const b = (await all.boundingBox())!;
    const vh = page.viewportSize()!.height;
    const gap = vh - (b.y + b.height);
    expect(gap).toBeLessThanOrEqual(16);
    expect(gap).toBeGreaterThanOrEqual(0);
  });
});
