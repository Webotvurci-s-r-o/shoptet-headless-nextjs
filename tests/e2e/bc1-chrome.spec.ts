import { expect, test, type Page } from "@playwright/test";

type Box = { x: number; y: number; width: number; height: number };
const overlap = (a: Box, b: Box) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

async function toEnd(page: Page) {
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(500);
}

const cookies = (page: Page) =>
  page.addInitScript(() => {
    localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 }));
  });

test.describe("BC1 chrome", () => {
  test("collapsed hood bulb never covers the footer CTA (1280, 1440)", async ({ page, isMobile }, testInfo) => {
    test.skip(!!isMobile, "desktop bulb");
    await cookies(page);
    for (const width of [1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/?kapota=1");
      await expect(page.locator("[data-hood-panel]")).toBeVisible();
      await page.keyboard.press("Escape");
      const bulb = page.locator("[data-hood-panel] [data-hood-icon]");
      await expect(bulb).toBeVisible();
      await toEnd(page);
      const cta = (await page.getByTestId("agency-cta").boundingBox())!;
      expect(cta).toBeTruthy();
      expect(overlap((await bulb.boundingBox())!, cta)).toBe(false);
      await page.screenshot({ path: `tmp/shots/bc1-bulb-${width}.png` });
      // Still true after a client-side navigation to another page, scrolled to the end.
      await page.goto("/odevy/");
      await expect(bulb).toBeVisible();
      await toEnd(page);
      expect(overlap((await bulb.boundingBox())!, (await page.getByTestId("agency-cta").boundingBox())!)).toBe(false);
    }
    void testInfo;
  });

  test("mobile: bar does not cover footer signature and CTA at the end", async ({ page, isMobile }) => {
    test.skip(!isMobile, "mobile bar");
    await cookies(page);
    await page.goto("/?kapota=1");
    const panel = page.locator("[data-hood-panel]");
    await expect(panel).toBeVisible();
    for (const collapsed of [false, true]) {
      if (collapsed) await page.keyboard.press("Escape");
      await toEnd(page);
      const p = (await panel.boundingBox())!;
      for (const id of ["agency-cta", "signature-agency"]) {
        const b = (await page.getByTestId(id).boundingBox())!;
        expect(b.y + b.height, id).toBeLessThanOrEqual(p.y + 1);
        expect(overlap(b, p), id).toBe(false);
      }
      await page.screenshot({ path: `tmp/shots/bc1-mobile-${collapsed ? "min" : "open"}.png` });
    }
  });
});
