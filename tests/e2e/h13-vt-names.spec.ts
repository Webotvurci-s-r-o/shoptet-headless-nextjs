import { expect, test } from "@playwright/test";

const COAT = "/bundy-a-kabaty/vlneny-kabat/";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 }));
  });
});

test("detail: a product in both 'Complete the look' and 'Recently viewed' carries each view-transition name once", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));

  // A = a product paired with the coat; visit it first so it lands in the history.
  await page.goto(COAT);
  const pairing = page.locator('section[data-hood-src="headless:ProductPairings"] a[data-morph-path]').first();
  await expect(pairing).toBeVisible();
  const aPath = (await pairing.getAttribute("data-morph-path"))!;
  await page.goto(aPath);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  // B = the coat again: A is now both in its pairings and in the history.
  await page.goto(COAT);
  const recent = page.getByTestId("pdp-recent-grid");
  await expect(recent.locator(`[data-morph-path="${aPath}"]`)).toHaveCount(1);
  await expect(page.locator(`[data-morph-path="${aPath}"]`)).toHaveCount(2);

  const names = await page.evaluate(() => {
    const out: string[] = [];
    for (const el of document.querySelectorAll("*")) {
      const n = getComputedStyle(el).viewTransitionName;
      if (n && n !== "none") out.push(n);
    }
    return out;
  });
  expect(names.length).toBeGreaterThan(0);
  expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  expect(errors.filter((e) => /view.?transition/i.test(e))).toEqual([]);
});
