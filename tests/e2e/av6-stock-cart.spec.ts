import { expect, test } from "@playwright/test";

const COOKIES = () => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 }));

// AV6: stock is shared by what is already in the cart and what the PDP is about to add.
test("linen shirt XS (4 in stock), 1 already in cart: 4 more are promised as 3 + 1", async ({ page }, info) => {
  await page.addInitScript(COOKIES);
  await page.goto("/trika-a-kosile/lnena-kosile/");
  await page.waitForLoadState("networkidle");
  await page.locator("[data-axis] button", { hasText: /^XS$/ }).first().click();
  await page.getByTestId("pdp-add").click();
  await expect(page.getByTestId("cart-added")).toHaveText("Přidáno 1 kus", { timeout: 15_000 });

  await page.goto("/trika-a-kosile/lnena-kosile/");
  await expect(page.locator("[data-ready]").first()).toBeAttached();
  await page.locator("[data-axis] button", { hasText: /^XS$/ }).first().click();
  const plus = page.getByRole("button", { name: "Přidat kus", exact: true });
  for (let i = 0; i < 3; i++) await plus.click();
  await expect(page.getByTestId("pdp-qty")).toHaveText("4");
  await expect(page.getByTestId("pdp-beyond-stock")).toContainText("Skladem máme 4 kusy");
  await expect(page.getByTestId("pdp-delivery")).toContainText("3 ks");
  await expect(page.getByTestId("pdp-delivery")).toContainText("Zbylý 1 ks doposíláme");
  await page.screenshot({ path: `tmp/shots/av6-pdp-${info.project.name}.png` });

  // cart: the line is split (5 > 4), the free-shipping band does not promise one common date
  await page.getByTestId("pdp-add").click();
  await expect(page.getByTestId("cart-added")).toHaveText("Přidáno 4 kusy", { timeout: 15_000 });
  await expect(page.getByTestId("cart-split-delivery")).toBeVisible();
  const meter = page.getByTestId("ship-meter").first();
  await expect(meter).not.toContainText("Objednávky do 14:00");
  await page.screenshot({ path: `tmp/shots/av6-cart-${info.project.name}.png` });
});

// AV6: the on-model caption sits below the photo, never under the zoom button, and is repeated in the lightbox.
test("coat on-model caption: below the photo, clear of the zoom button, in the lightbox (390x844)", async ({ page }, info) => {
  await page.addInitScript(COOKIES);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/bundy-a-kabaty/vlneny-kabat/");
  await page.waitForLoadState("networkidle");
  const slides = page.locator('figure[aria-roledescription="slide"]');
  const second = slides.last();
  await second.scrollIntoViewIfNeeded();
  const caption = page.getByTestId("model-caption");
  await expect(caption).toHaveText("Modelka měří 172 cm a má na sobě M");
  const zoom = page.getByRole("button", { name: "Zvětšit" }).first();
  const [c, z, f] = await Promise.all([caption.boundingBox(), zoom.boundingBox(), second.boundingBox()]);
  expect(c && z && f).toBeTruthy();
  const hit = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  expect(hit(c!, z!)).toBe(false);
  expect(c!.y).toBeGreaterThanOrEqual(f!.y + f!.height - 1);
  await page.screenshot({ path: `tmp/shots/av6-caption-${info.project.name}.png` });
  await zoom.click();
  await expect(page.getByTestId("model-caption-lightbox")).toHaveText("Modelka měří 172 cm a má na sobě M");
});
