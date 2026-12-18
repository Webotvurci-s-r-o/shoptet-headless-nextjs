import { expect, test } from "@playwright/test";

// AM1: the shop sells beyond stock, so over the exact stock the PDP and the cart say the rest follows later,
// and the drawer confirms the real added count.
test("linen shirt XS (4 in stock): hint over stock, drawer says 5 pieces, cart repeats the hint", async ({ page }, info) => {
  await page.goto("/trika-a-kosile/lnena-kosile/");
  await page.waitForLoadState("networkidle");
  await page.locator('[data-axis] button', { hasText: /^XS$/ }).first().click();
  await expect(page.getByTestId("pdp-beyond-stock")).toHaveCount(0);
  const plus = page.getByRole("button", { name: "Přidat kus", exact: true });
  for (let i = 0; i < 4; i++) await plus.click();
  await expect(page.getByTestId("pdp-qty")).toHaveText("5");
  await expect(page.getByTestId("pdp-beyond-stock")).toContainText("Skladem máme 4 kusy");
  await page.getByTestId("pdp-add").click();
  await expect(page.getByTestId("cart-added")).toHaveText("Přidáno 5 kusů", { timeout: 15_000 });
  await expect(page.getByTestId("cart-beyond-stock")).toContainText("Skladem máme 4 kusy");
  await page.screenshot({ path: `tmp/shots/am1-${info.project.name}.png` });
});
