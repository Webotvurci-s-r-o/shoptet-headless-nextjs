import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

test("quick-add chips: only the picked one pulses while pending, others are dimmed not struck through", async ({ page }) => {
  await page.goto("/bundy-a-kabaty/");
  const card = page
    .locator("[data-product-card]")
    .filter({ has: page.getByRole("heading", { name: "Vlněný kabát", exact: true }) })
    .first();
  await card.getByTestId("variant-pill").scrollIntoViewIfNeeded();
  await card.getByTestId("variant-pill").click();
  const chips = card.getByTestId("variant-chip");
  await expect(chips.first()).toBeVisible();
  const m = chips.filter({ hasText: /^M$/ });
  await expect(m).toBeVisible();

  await page.route("**/*", async (route) => {
    const req = route.request();
    if (req.method() === "POST" && req.headers()["next-action"]) await new Promise((r) => setTimeout(r, 1000));
    await route.continue();
  });
  await m.click();
  await expect(m).toHaveAttribute("aria-busy", "true");
  const n = await chips.count();
  for (let i = 0; i < n; i++) {
    const chip = chips.nth(i);
    if ((await chip.getAttribute("aria-busy")) === "true") continue;
    const deco = await chip.evaluate((el) => getComputedStyle(el).textDecorationLine);
    const sold = /nedostupn|vyprod/i.test((await chip.getAttribute("aria-label")) ?? "");
    if (!sold) expect(deco).not.toContain("line-through");
  }
  await expect(page.getByRole("dialog")).toBeVisible({ timeout: 10_000 });
});
