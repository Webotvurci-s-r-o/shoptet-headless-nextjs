import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

test("footer is compact, shop contact is fictional, agency strip is last", async ({ page, isMobile }, testInfo) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/kosik/");
  await page.waitForLoadState("networkidle");
  const footer = page.getByRole("contentinfo");
  await footer.screenshot({ path: `tmp/review-k1/after-${testInfo.project.name}.png` });
  const height = await footer.evaluate((el) => el.getBoundingClientRect().height);
  // v5 footer: four text columns plus the big wordmark (V5-11), still bounded.
  expect(height).toBeLessThanOrEqual(isMobile ? 844 * 2.2 : 1100);

  // Shop contact is the fictional one, never the agency's.
  await expect(footer.getByRole("link", { name: "hello@vitrina.webotvurci.cz" })).toHaveAttribute("href", "mailto:hello@vitrina.webotvurci.cz");
  await expect(footer.getByRole("link", { name: "Časté dotazy" })).toHaveAttribute("href", "/caste-dotazy/");
  await expect(footer.locator('a[href^="tel:"]')).toHaveCount(0);
  const shopPart = await footer.locator(":scope > div").first().innerText();
  expect(shopPart).not.toMatch(/728\s?089/);

  // Agency strip: last element, CTA in a new tab with utm.
  const strip = page.getByTestId("agency-strip");
  await expect(strip).toContainText("Webotvůrci");
  const cta = strip.getByTestId("agency-cta");
  await expect(cta).toHaveText(/Chci takový e-shop/);
  await expect(cta).toHaveAttribute("target", "_blank");
  await expect(cta).toHaveAttribute("rel", /noopener/);
  await expect(cta).toHaveAttribute("href", /^https:\/\/www\.webotvurci\.cz\/sluzby\/shoptet\/shoptet-premium-e-shop-bez-limitu\/\?utm_source=vitrina-demo&utm_medium=footer$/);
  // Signature next to the copyright: Shoptet Premium + Webotvůrci.
  const sig = strip.getByTestId("signature");
  const premium = sig.getByRole("link", { name: /Vytvořil Shoptet Premium/ });
  await expect(premium).toBeVisible();
  await expect(premium).toHaveAttribute("href", "https://www.shoptetpremium.cz/?utm_source=footer&utm_medium=link&utm_campaign=create_by_shoptet");
  await expect(premium).toHaveAttribute("target", "_blank");
  await expect(premium).toHaveAttribute("rel", /noopener/);
  const agency = sig.getByTestId("signature-agency");
  await expect(agency).toBeVisible();
  await expect(agency).toContainText("Webotvůrci");
  await expect(agency).toHaveAttribute("href", /^https:\/\/www\.webotvurci\.cz\/\?utm_source=vitrina-demo&utm_medium=footer-signature$/);
  await expect(agency).toHaveAttribute("target", "_blank");
  await expect(agency).toHaveAttribute("rel", /noopener/);
  expect(await footer.evaluate((el) => el.lastElementChild?.getAttribute("data-testid"))).toBe("agency-strip");

  await footer.screenshot({ path: `tmp/shots/footer-${testInfo.project.name}.png` });
  await footer.screenshot({ path: `tmp/review-k1/after-${testInfo.project.name}.png` });
  expect(errors).toEqual([]);
});

test("every internal footer link answers 200", async ({ page, request, isMobile }) => {
  test.skip(isMobile, "same links on both layouts");
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const hrefs = await page
    .getByRole("contentinfo")
    .locator("a[href^='/']")
    .evaluateAll((els) => [...new Set(els.map((a) => a.getAttribute("href") ?? ""))]);
  expect(hrefs.length).toBeGreaterThan(3);
  for (const href of hrefs) {
    const res = await request.get(href);
    expect(res.status(), href).toBe(200);
  }
});

test("footer links to the public source code (cs, en)", async ({ page }, testInfo) => {
  for (const [path, name, tag] of [["/", "Zdrojový kód na GitHubu", "cs"], ["/en/", "Source code on GitHub", "en"]] as const) {
    await page.goto(path);
    const link = page.getByRole("contentinfo").getByTestId("footer-source");
    await expect(link).toContainText(name);
    await expect(link).toHaveAttribute("href", "https://github.com/Webotvurci-s-r-o/shoptet-headless-nextjs");
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", /noopener/);
    await link.scrollIntoViewIfNeeded();
    await page.getByRole("contentinfo").screenshot({ path: `tmp/shots/foot-1-${tag}-${testInfo.project.name}.png` });
  }
});

test("footer: O nas is not under Nakup", async ({ page }) => {
  for (const [path, shopping, about] of [["/", "Nákup", /^O nás/], ["/en/", "Shopping", /^About us/]] as const) {
    await page.goto(path);
    const col = page.locator("footer").getByRole("heading", { name: shopping, exact: true }).locator("xpath=..");
    await expect(col.getByRole("link", { name: about })).toHaveCount(0);
    await expect(page.locator("footer").getByRole("link", { name: about })).toHaveCount(1);
  }
});
