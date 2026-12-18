import { expect, test, type Page } from "@playwright/test";

// Relevant cross-sell (K3): a lamp never gets clothing, a coat gets accessories.
const LAMP = "/psaci-potreby/stolni-lampa/";
const LAMP_VARIANT = "7680";
const COAT = "/bundy-a-kabaty/vlneny-kabat/";
const DESK = /^\/(psaci-potreby|zapisniky-a-papir)\//;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

async function pairingHrefs(page: Page): Promise<{ hrefs: string[] }> {
  const section = page.getByRole("heading", { name: "Hodí se k tomu" }).locator("xpath=ancestor::section");
  await section.scrollIntoViewIfNeeded();
  const hrefs = await section.locator("ul li a").evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
  return { hrefs };
}

test("lamp detail: complete the look stays on the desk", async ({ page }, testInfo) => {
  await page.goto(LAMP);
  const { hrefs } = await pairingHrefs(page);
  expect(hrefs.length).toBeGreaterThan(0);
  for (const h of hrefs) expect(h).toMatch(DESK);
  await page.screenshot({ path: `tmp/review-k3/after-lamp-pdp-${testInfo.project.name}.png`, caret: "initial" });
});

test("coat detail: complete the look offers accessories", async ({ page }) => {
  await page.goto(COAT);
  const { hrefs } = await pairingHrefs(page);
  expect(hrefs.length).toBeGreaterThan(0);
  expect(hrefs.some((h) => h.startsWith("/satky-a-cepice/"))).toBe(true);
  for (const h of hrefs) expect(h).not.toMatch(DESK);
});

test("drawer with a lamp offers only desk pieces", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "drawer flow runs on desktop");
  const res = await page.request.get(`/e2e-add?variantId=${LAMP_VARIANT}`);
  expect(await res.text()).toBe("ok");
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.locator("[data-cart-trigger]").click();
  const drawer = page.getByTestId("cart-drawer");
  const sell = drawer.getByTestId("cross-sell");
  await expect(drawer.getByTestId("cart-line")).toHaveCount(1);
  await page.waitForTimeout(800);
  const count = await sell.count();
  if (count > 0) {
    const hrefs = await sell.locator("li a").evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
    for (const h of hrefs) expect(h).toMatch(DESK);
  }
  await page.screenshot({ path: `tmp/review-k3/after-lamp-drawer-${testInfo.project.name}.png`, caret: "initial" });
});
