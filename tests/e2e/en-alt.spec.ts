import { expect, test, type Page } from "@playwright/test";

// AR5: no Czech in img[alt], [aria-label] or [title] on the English site (brand/product names whitelisted).
const CZ = /[ěščřžýáíéúůťďňĚŠČŘŽÝÁÍÉÚŮŤĎŇ]/;
// Brand name and the language's own name (endonym) stay Czech.
const WHITELIST: RegExp[] = [/^a\[aria-label\]=vitrína, /, /^a\[aria-label\]=Čeština, /, /Piqué/];

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

async function czechAttrs(page: Page): Promise<string[]> {
  const found = await page.evaluate(() => {
    const out: string[] = [];
    for (const el of document.querySelectorAll("img[alt], [aria-label], [title]")) {
      for (const a of ["alt", "aria-label", "title"]) {
        const v = el.getAttribute(a);
        if (v) out.push(`${el.tagName.toLowerCase()}[${a}]=${v}`);
      }
    }
    return out;
  });
  return found.filter((v) => CZ.test(v) && !WHITELIST.some((w) => w.test(v)));
}

test("EN home: hero, department index and focus have no Czech attributes", async ({ page }) => {
  await page.goto("/en/");
  await expect(page.getByTestId("hero")).toBeVisible();
  expect(await czechAttrs(page)).toEqual([]);
});

for (const path of ["/en/odevy/", "/en/about/"]) {
  test(`EN ${path}: no Czech attributes`, async ({ page }) => {
    await page.goto(path);
    expect(await czechAttrs(page)).toEqual([]);
  });
}

test("EN PDP: no Czech attributes", async ({ page }) => {
  await page.goto("/en/domov/");
  const href = await page.locator("[data-product-card] a").first().getAttribute("href");
  await page.goto(href!);
  expect(await czechAttrs(page)).toEqual([]);
});
