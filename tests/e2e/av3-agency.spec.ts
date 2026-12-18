import { expect, test } from "@playwright/test";

// No cookie consent stored: the cookie bar is shown, the agency CTA must still be fully visible above it.
for (const [path, name, host, hrefPart] of [
  ["/kontakty/", "cs", "www.webotvurci.cz", "/sluzby/shoptet/shoptet-premium-e-shop-bez-limitu/"],
  ["/en/contact/", "en", "www.webmakeria.com", "/services/shoptet/shoptet-premium/"],
] as const) {
  test(`contact ${name}: agency CTA is first and above the cookie bar`, async ({ page }, testInfo) => {
    await page.goto(path);
    const cta = page.getByTestId("contact-agency-cta");
    await expect(cta).toBeVisible();
    const href = new URL((await cta.getAttribute("href"))!);
    expect(href.host).toBe(host);
    expect(href.pathname).toBe(hrefPart);

    // The agency card comes before the shop's demo details.
    const agencyY = (await page.getByTestId("contact-agency").boundingBox())!.y;
    const cardY = (await page.getByTestId("contact-card").boundingBox())!.y;
    expect(agencyY).toBeLessThan(cardY);

    if (testInfo.project.name === "mobile") {
      const bar = page.locator(".cookie-bar");
      await expect(bar).toBeVisible();
      const barTop = (await bar.boundingBox())!.y;
      const box = (await cta.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(barTop);
      await page.screenshot({ path: `tmp/shots/av3-contact-${name}-m.png` });
    }
  });
}
