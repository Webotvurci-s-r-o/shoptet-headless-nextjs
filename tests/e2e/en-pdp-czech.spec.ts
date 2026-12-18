import { expect, test } from "@playwright/test";

// AD3: the English PDP must not leak Czech strings (variant names, GPSR notes, cross-sell labels).
// Customer reviews (user content, Czech by origin) are excluded, and so are proper nouns: the product name (h1), brand and manufacturer identity (name, company, address).

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

const PDPS = [
  "/en/bundy-a-kabaty/vlneny-kabat/",
  "/en/trika-a-kosile/lnena-kosile/",
  "/en/psaci-potreby/stolni-lampa/",
  "/en/nadobi/hrnek-z-kameniny/",
];

for (const path of PDPS) {
  test(`EN PDP has no Czech diacritics in visible text: ${path}`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await page.waitForLoadState("networkidle");
    const text = await page.evaluate(() => {
      const root = document.querySelector("main")!.cloneNode(true) as HTMLElement;
      root.querySelectorAll("script, style, noscript, h1, #recenze, blockquote").forEach((e) => e.remove());
      // Manufacturer identity is a proper noun; keep the safety note (last dd) only.
      root.querySelectorAll("details dl").forEach((dl) => {
        const dds = dl.querySelectorAll("dd");
        dds.forEach((dd, i) => i < dds.length - 1 && dd.remove());
      });
      // Brand names are proper nouns ("Linka & Tuš", "Pomněnka"), whatever element shows them.
      return (root.textContent ?? "").replace(/Piqué|Linka & Tuš|Tuš|Pomněnka|Kámen & Len|Studio Mlha|Zdeněk/g, "");
    });
    const hits = [...text.matchAll(/[^\s]*[ěščřžýáíéůúĚŠČŘŽÝÁÍÉÚŮ][^\s]*/g)].map((m) => m[0]);
    expect(hits, `Czech words on ${path}`).toEqual([]);
  });
}

// AG4: category pages too (weekly case, editorial text); text marked lang="cs" (user content) is excluded.
for (const path of ["/en/odevy/", "/en/doplnky/", "/en/bundy-a-kabaty/", "/en/trika-a-kosile/", "/en/tasky-a-batohy/"]) {
  test(`EN category has no Czech diacritics in visible text: ${path}`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await page.waitForLoadState("networkidle");
    const text = await page.evaluate(() => {
      const root = document.querySelector("main")!.cloneNode(true) as HTMLElement;
      root.querySelectorAll("script, style, noscript, [lang=cs]").forEach((e) => e.remove());
      return (root.textContent ?? "").replace(/Piqué|Linka & Tuš|Tuš|Pomněnka|Kámen & Len|Studio Mlha|Zdeněk/g, "");
    });
    const hits = [...text.matchAll(/[^\s]*[ěščřžýáíéůúĚŠČŘŽÝÁÍÉÚŮ][^\s]*/g)].map((m) => m[0]);
    expect(hits, `Czech words on ${path}`).toEqual([]);
  });
}
