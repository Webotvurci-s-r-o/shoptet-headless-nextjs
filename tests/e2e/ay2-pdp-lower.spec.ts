import { expect, test } from "@playwright/test";

// AY2: lower half of the PDP: description + reviews in one two-column section, no empty histogram, recent cards like listing cards.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

const PDP = "/tasky-a-batohy/mestsky-batoh/";

for (const [name, width, height] of [["desktop", 1440, 900], ["narrow", 1280, 800], ["wide", 1920, 1080], ["mobile", 390, 844]] as const) {
  test(`PDP lower half layout (${name})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => localStorage.setItem("vitrina:recent", JSON.stringify(["stolni-lampa", "vlneny-kabat", "mestsky-batoh-2", "sojova-svicka-ve-skle", "x-5"])));
    await page.goto(PDP);
    const section = page.getByTestId("pdp-desc-reviews");
    await expect(section).toBeVisible();
    const desc = page.getByTestId("pdp-description-col");
    const rev = page.getByTestId("pdp-reviews-col");
    if ((await desc.count()) && (await rev.count())) {
      const d = (await desc.boundingBox())!;
      const r = (await rev.boundingBox())!;
      if (width >= 1024) {
        // Side by side, description left, both start at the same height.
        expect(r.x).toBeGreaterThan(d.x + d.width - 1);
        expect(Math.abs(r.y - d.y)).toBeLessThan(2);
      } else {
        expect(r.y).toBeGreaterThan(d.y + d.height - 1);
      }
    }
    const grid = page.getByTestId("pdp-recent-grid");
    await grid.scrollIntoViewIfNeeded();
    await expect(grid.locator("[data-product-card]:visible").first()).toBeVisible();
    const cards = await grid.locator("[data-product-card]:visible").evaluateAll((els) => els.map((e) => e.getBoundingClientRect()));
    expect(cards.length).toBeGreaterThan(0);
    // One row, same size as a listing card (>= 150 px wide, not the old 9.5 rem tiles on a wide screen).
    expect(new Set(cards.map((c) => Math.round(c.y))).size).toBe(1);
    if (width >= 1280) expect(cards[0]!.width).toBeGreaterThan(220);
    await page.screenshot({ path: `tmp/shots/ay2-${name}.png`, fullPage: true });
  });
}

test("reviews with fewer than 5 ratings have no histogram, average and texts stay", async ({ page }) => {
  await page.goto(PDP);
  const col = page.getByTestId("pdp-reviews-col");
  await expect(col).toContainText("4,5");
  await expect(col.locator("li")).not.toHaveCount(0);
  await expect(page.getByTestId("pdp-histogram")).toHaveCount(0);
});
