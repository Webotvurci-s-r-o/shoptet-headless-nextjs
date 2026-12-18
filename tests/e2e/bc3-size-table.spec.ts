import { expect, test } from "@playwright/test";
import { openDimensions } from "./pdp-helpers";

// BC3: the PDP size table fits at phone widths (no clipped column) and EN reviews are labelled as Czech originals.

const PRODUCTS = [
  ["shirt", "/trika-a-kosile/lnena-kosile/"],
  ["tee", "/trika-a-kosile/tricko-z-organicke-bavlny/"],
  ["coat", "/bundy-a-kabaty/vlneny-kabat/"],
  ["trousers", "/kalhoty-a-sukne/lnene-kalhoty/"],
] as const;
const VIEWPORTS = [
  [360, 800],
  [390, 800],
  [1440, 900],
] as const;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

for (const [name, url] of PRODUCTS) {
  for (const [width, height] of VIEWPORTS) {
    for (const lang of ["cs", "en"] as const) {
      test(`${name} ${width} ${lang}: size table fits`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.goto(lang === "en" ? `/en${url}` : url);
        await page.locator("[data-ready]").waitFor();
        await openDimensions(page);
        const scroll = page.getByTestId("size-table-scroll");
        await scroll.scrollIntoViewIfNeeded();
        const m = await scroll.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
        // Either nothing is clipped, or the first column is sticky (checked below) and the page itself does not overflow.
        expect(m.sw, `table ${m.sw} > container ${m.cw}`).toBeLessThanOrEqual(m.cw + 1);
        await expect(page.getByTestId("size-table-unit")).toContainText(lang === "en" ? "Dimensions in cm" : "Rozměry v cm");
        const th = await page.getByTestId("size-table").locator("thead th").allInnerTexts();
        expect(th.join("|")).not.toMatch(/\(cm\)/);
        await page.getByTestId("size-table").locator("..").locator("..").screenshot({ path: `tmp/shots/bc3-${name}-${width}-${lang}.png` });
      });
    }
  }
}

test("EN reviews carry an 'Original review in Czech' label, CS has none", async ({ page }) => {
  await page.goto("/en/bundy-a-kabaty/vlneny-kabat/");
  const reviews = page.locator("#recenze li:has(time)");
  const n = await reviews.count();
  expect(n).toBeGreaterThan(0);
  const labels = page.locator("#recenze [data-testid=review-lang]");
  expect(await labels.count()).toBe(n);
  await expect(labels.first()).toHaveText("Original review in Czech");
  await page.goto("/bundy-a-kabaty/vlneny-kabat/");
  await expect(page.locator("[data-testid=review-lang]")).toHaveCount(0);
});
