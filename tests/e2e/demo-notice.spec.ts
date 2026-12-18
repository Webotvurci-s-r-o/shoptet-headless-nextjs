import { expect, test } from "@playwright/test";

// DEMO-1: the demo notice band above the header on every page (cs + en), scrolls away, header stays sticky.
const TEXT = {
  cs: { text: "Ukázkový e-shop Webotvůrců. Objednávky se nevyřizují a zboží se neodesílá.", cta: "Chci takový e-shop", base: "" },
  en: { text: "Demo store by Webotvůrci. Orders are not processed or shipped.", cta: "I want a store like this", base: "/en" },
} as const;

for (const loc of ["cs", "en"] as const) {
  test(`notice on home, category, product and cart (${loc})`, async ({ page }, testInfo) => {
    const t = TEXT[loc];
    const check = async () => {
      const notice = page.getByTestId("demo-notice");
      await expect(notice).toBeVisible();
      await expect(notice).toContainText(t.text);
      await expect(notice.getByRole("link", { name: t.cta })).toHaveAttribute("href", /\/shoptet\/(shoptet-premium|shoptet-premium-e-shop-bez-limitu)\//);
      const box = (await notice.boundingBox())!;
      expect(box.y).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    };
    await page.goto(`${t.base}/`);
    await check();
    await page.screenshot({ path: `tmp/shots/demo-notice-${loc}-${testInfo.project.name}.png` });
    await page.goto(`${t.base}/doplnky/`);
    await check();
    const href = await page.locator("main a[href]").evaluateAll((as) => (as as HTMLAnchorElement[]).map((a) => a.getAttribute("href") ?? "").find((h) => /\/doplnky\/[^/]+\/$/.test(h)) ?? "");
    if (href) {
      await page.goto(href);
      await check();
    }
    await page.goto(`${t.base}/kosik/`);
    await check();
  });
}

test("notice scrolls away, the sticky header stays at the top", async ({ page }) => {
  await page.goto("/");
  const header = page.locator("header").first();
  const before = (await header.boundingBox())!;
  expect(before.y).toBeGreaterThan(20);
  await page.evaluate(() => window.scrollTo(0, 600));
  await page.waitForTimeout(300);
  expect((await header.boundingBox())!.y).toBeLessThanOrEqual(1);
  expect((await page.getByTestId("demo-notice").boundingBox())!.y).toBeLessThan(0);
});

test("cart explains the checkout is a test one", async ({ page }) => {
  await page.request.get("/e2e-add?variantId=7482");
  await page.goto("/kosik/");
  const note = page.locator("main").getByTestId("demo-checkout-note");
  await expect(note).toContainText("skutečná pokladna Shoptetu v testovacím obchodě");
});
