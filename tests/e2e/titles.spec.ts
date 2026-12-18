import { expect, test } from "@playwright/test";

// Page titles carry the brand once ("O nás | vitrína"), never twice; the home has a descriptive title.
const PAGES = ["/", "/o-nas/", "/doprava-a-platba/", "/kontakty/", "/denik-vylohy/", "/obchodni-podminky/", "/caste-dotazy/", "/kosik/", "/vyhledavani/", "/odevy/"];

for (const prefix of ["", "/en"]) {
  test(`titles: brand appears at most once (${prefix || "cs"})`, async ({ page }) => {
    for (const path of PAGES) {
      const res = await page.goto(`${prefix}${path}`);
      if (!res || res.status() >= 400) continue; // a page without an English twin is not this test's business
      const title = await page.title();
      expect(title.match(/vitrína/gi)?.length ?? 0, `${prefix}${path}: "${title}"`).toBeLessThanOrEqual(1);
    }
  });
}

test("titles: home is descriptive", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("vitrína – oblečení, doplňky a věci na doma od malých značek");
  await page.goto("/en/");
  await expect(page).toHaveTitle(/^vitrína – clothes, accessories/);
});

test("titles: 404 pages have a title with the brand once", async ({ page }) => {
  await page.goto("/neexistuje-xyz/");
  await expect(page).toHaveTitle("Stránka nenalezena | vitrína");
  await page.goto("/en/neexistuje-xyz/");
  await expect(page).toHaveTitle("Page not found | vitrína");
});
