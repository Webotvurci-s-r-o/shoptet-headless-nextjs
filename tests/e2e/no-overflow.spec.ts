import { expect, test } from "@playwright/test";

// Global guard: no page scrolls sideways and the bag icon stays fully inside the window.
const WIDTHS = [390, 1024, 1280, 1440, 1920];
const PAGES = [
  "/",
  "/odevy/",
  "/odevy/?max=2000",
  "/bundy-a-kabaty/vlneny-kabat/",
  "/kosik/",
  "/vyhledavani?q=len",
  "/denik-vylohy/",
  "/denik-vylohy/pece-o-len/",
  "/o-nas/",
  "/kontakt/",
  "/caste-dotazy/",
  "/doprava-a-platba/",
  "/neexistujici-stranka/",
  "/en/",
  "/en/odevy/",
  "/en/odevy/?max=80",
  "/en/bundy-a-kabaty/vlneny-kabat/",
  "/en/kosik/",
  "/en/vyhledavani?q=linen",
  "/en/about-us/",
  "/en/contact/",
  "/en/faq/",
  "/en/shipping-and-payment/",
  "/en/neexistujici-stranka/",
];

test.describe("no horizontal overflow", () => {
  for (const width of WIDTHS) {
    for (const path of PAGES) {
      test(`${path} @ ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        expect(await page.evaluate(() => document.documentElement.scrollWidth), "scrollWidth").toBeLessThanOrEqual(width);
        const bag = page.locator("header [data-cart-trigger]").first();
        if (await bag.count()) {
          const box = (await bag.boundingBox())!;
          expect(box.x, "bag left").toBeGreaterThanOrEqual(0);
          expect(box.x + box.width, "bag right").toBeLessThanOrEqual(width);
        }
      });
    }
  }
});
