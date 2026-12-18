import { expect, test } from "@playwright/test";

const COOKIES = () => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 }));

test.beforeEach(async ({ page }) => {
  await page.addInitScript(COOKIES);
});

test("header is sober: demo notice above, bag link, no utility bar, lamp or dots", async ({ page }, testInfo) => {
  await page.goto("/");
  await expect(page.getByTestId("perk-bar")).toHaveCount(0);
  const notice = page.getByTestId("demo-notice");
  await expect(notice).toBeVisible();
  const header = page.locator("header").first();
  const [nb, hb] = [await notice.boundingBox(), await header.boundingBox()];
  expect(nb!.y).toBeLessThan(hb!.y);
  await expect(header.getByRole("link", { name: /^Košík/ })).toBeVisible();
  await expect(page.locator("[data-logo-lamp]")).toHaveCount(0);
  await expect(page.getByTestId("lamp-hint")).toHaveCount(0);
  await page.screenshot({ clip: { x: 0, y: 0, width: testInfo.project.name === "mobile" ? 390 : 1440, height: 160 }, path: `tmp/shots/h6-header-${testInfo.project.name}.png` });
});

test("footer has colophon, signature and agency CTA, no night surface", async ({ page }, testInfo) => {
  await page.goto("/kontakt/");
  const footer = page.getByRole("contentinfo");
  await footer.scrollIntoViewIfNeeded();
  await expect(footer.getByTestId("colophon")).toContainText("Newsreader");
  await expect(footer.getByTestId("signature")).toBeVisible();
  await expect(footer.getByTestId("agency-cta")).toBeVisible();
  await expect(footer.getByRole("button", { name: "Tmavý režim" })).toBeVisible();
  await footer.screenshot({ path: `tmp/shots/h6-footer-${testInfo.project.name}.png` });
});

test("dark mode toggles from the footer", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("button", { name: "Tmavý režim" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.getByRole("contentinfo").getByRole("button", { name: "Světlý režim" })).toBeVisible();
});

test("cart drawer is flat with a thin shipping line", async ({ page }, testInfo) => {
  await page.goto("/");
  await page.locator("[data-cart-trigger]:visible").first().click();
  const drawer = page.getByTestId("cart-drawer");
  await expect(drawer).toBeVisible();
  expect(await drawer.evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).toBe("0px");
  await expect(page.locator(".ship__van, .ship__road")).toHaveCount(0);
  await page.screenshot({ path: `tmp/shots/h6-drawer-${testInfo.project.name}.png` });
});
