import { expect, test } from "@playwright/test";

// AR3: over the known stock, the delivery promise covers only the pieces in stock; the rest has no date.
test("linen shirt XS, quantity 5: split delivery on PDP and in cart", async ({ page }, info) => {
  await page.goto("/trika-a-kosile/lnena-kosile/");
  await page.waitForLoadState("networkidle");
  await page.locator("[data-axis] button", { hasText: /^XS$/ }).first().click();
  const plus = page.getByRole("button", { name: "Přidat kus", exact: true });
  for (let i = 0; i < 4; i++) await plus.click();
  await expect(page.getByTestId("pdp-qty")).toHaveText("5");
  const re = /^4 ks odešleme .+, doručíme .+\. Zbylý 1 ks doposíláme, termín zatím neznáme\.$/;
  await expect(page.getByTestId("pdp-delivery")).toHaveText(re);
  await page.getByTestId("pdp-add").click();
  await expect(page.getByTestId("cart-added")).toHaveText("Přidáno 5 kusů", { timeout: 15_000 });
  await expect(page.getByTestId("cart-split-delivery").first()).toHaveText(re);
  await page.screenshot({ path: `tmp/shots/ar3-${info.project.name}.png` });
});
