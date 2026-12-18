import { expect, test } from "@playwright/test";

// E2a: English under /en/ with EUR, Czech unprefixed with CZK (docs/decisions/2026-12-12-locale-currency.md).
// Names verified 12. 12. with `scripts/gql.py … --lang en --cur EUR` (domov: "Incense sticks", "Soy candle in glass").

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

const cards = "[data-product-card]";

test("EN category and PDP: English names, EUR prices, html lang, hreflang", async ({ page }, testInfo) => {
  const res = await page.goto("/en/domov/");
  expect(res?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator(cards).first()).toBeVisible();
  await expect(page.locator(cards).filter({ hasText: /Incense sticks|Soy candle in glass|Key dish/ }).first()).toBeVisible();
  await expect(page.locator(cards).first().locator("span[data-price]").first()).toContainText("€");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/en\/domov\/$/);
  await expect(page.locator('link[rel="alternate"][hreflang="cs"]')).toHaveAttribute("href", /\/domov\/$/);
  await page.screenshot({ path: testInfo.outputPath("en-category.png") });

  const href = await page.locator(cards).first().locator("a").first().getAttribute("href");
  expect(href).toMatch(/^\/en\//);
  await page.goto(href!);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("main")).toContainText("€");
  await expect(page.locator("main")).not.toContainText("Kč");
  await page.screenshot({ path: testInfo.outputPath("en-pdp.png") });
});

test("direct /cs/ prefix redirects to the unprefixed Czech URL", async ({ page }) => {
  const res = await page.goto("/cs/odevy/");
  expect(new URL(page.url()).pathname).toBe("/odevy/");
  expect(res?.status()).toBe(200);
});

test("Czech pages unchanged: no prefix, lang cs, CZK", async ({ page }, testInfo) => {
  await page.goto("/odevy/");
  expect(new URL(page.url()).pathname).toBe("/odevy/");
  await expect(page.locator("html")).toHaveAttribute("lang", "cs");
  await expect(page.locator(cards).first().locator("span[data-price]").first()).toContainText("Kč");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/odevy\/$/);
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute("href", /\/en\/odevy\/$/);
  await page.screenshot({ path: testInfo.outputPath("cs-category.png") });
});

// E2b: locale-aware chrome, language switch, EUR cart.
test("EN home: English chrome and links keep the /en prefix", async ({ page }, testInfo) => {
  await page.goto("/en/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  const cartLink = page.locator("header [data-cart-trigger]");
  await expect(cartLink).toHaveAttribute("aria-label", /Cart/);
  await expect(cartLink).toHaveAttribute("href", "/en/kosik/");
  await expect(page.locator('header a[href="/en/oblibene/"]').first()).toBeAttached();
  await expect(page.locator("header")).not.toContainText("Košík");
  await page.screenshot({ path: testInfo.outputPath("en-home.png") });
});

test("language switch: EN PDP to the same CS PDP and back", async ({ page, isMobile }) => {
  await page.goto("/en/domov/");
  const href = await page.locator(cards).first().locator("a").first().getAttribute("href");
  await page.goto(href!);
  const csPath = href!.replace(/^\/en/, "");
  const openMenu = async () => {
    if (isMobile) await page.getByRole("button", { name: "Menu", exact: true }).first().click();
  };
  await openMenu();
  const toCs = page.locator(`[data-testid$="lang-switch"] a[data-lang="cs"]:visible`).first();
  await expect(toCs).toHaveAttribute("href", csPath);
  await expect(page.locator('[data-testid$="lang-switch"] a[data-lang="en"]:visible').first()).toHaveAttribute("aria-current", "true");
  await toCs.click();
  await expect(page).toHaveURL((u) => u.pathname === csPath);
  await expect(page.locator("html")).toHaveAttribute("lang", "cs");
  await expect(page.locator("main")).toContainText("Kč");
  await openMenu();
  await page.locator('[data-testid$="lang-switch"] a[data-lang="en"]:visible').first().click();
  await expect(page).toHaveURL((u) => u.pathname === href);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("EN cart shows euro prices and the 60 EUR free shipping line", async ({ page }, testInfo) => {
  const res = await page.request.get("/e2e-add?variantId=7482");
  expect(await res.text()).toBe("ok");
  await page.goto("/en/kosik/");
  await expect(page.locator("main")).toContainText("€");
  await expect(page.locator("main")).not.toContainText("Kč");
  await expect(page.locator("main")).toContainText("60");
  await page.screenshot({ path: testInfo.outputPath("en-cart.png"), fullPage: true });
});

test("EN chrome (header, perks band, footer, buttons) has no Czech diacritics", async ({ page }) => {
  await page.goto("/en/");
  const czech = /[ěščřžůťďň]/i;
  const allowed = ["Webotvůrci", "vitrína", "CZ Kč", "Kč", "Čeština"]; // language endonym in the switch link name
  const texts = await page.evaluate(() => {
    const parts = Array.from(document.querySelectorAll("header, footer, [data-testid='perks']"));
    return parts.map((el) => (el as HTMLElement).innerText ?? "").flatMap((t) => t.split("\n"));
  });
  const offenders = texts
    .map((t) => allowed.reduce((s, a) => s.split(a).join(""), t))
    .filter((t) => czech.test(t));
  expect(offenders).toEqual([]);
});

// E2d: shop data (availability, flags, colours, filters) and content pages are English on /en/.
test("EN data labels: no Czech availability/flags, English colours, English about page", async ({ page }) => {
  await page.goto("/en/doplnky/");
  await expect(page.locator(cards).first()).toBeVisible();
  const main = page.locator("main");
  await expect(main).not.toContainText(/Skladem|Vyprodáno|Novinka|Výprodej/);
  await expect(main).toContainText(/In stock/);

  const link = page.locator(`${cards} a[href*="shopper"], ${cards} a[href*="celenka"], ${cards} a[href*="cepice"]`).first();
  await expect(link).toBeVisible();
  await page.goto((await link.getAttribute("href"))!);
  const pdp = page.locator("main");
  await expect(pdp).toContainText("€");
  await expect(pdp).not.toContainText(/Skladem|Novinka|Kobaltová|Okrová|Pistáciová|Terakota|Barva/);
  await expect(pdp).toContainText(/Colou?r|Size/);

  await page.goto("/en/o-nas/");
  await expect(page.locator("h1")).toContainText(/About us/i);
  await expect(page.locator("main")).not.toContainText(/Naše|začala|Jak vybíráme|Doprava/);
});

// V2: EN flows keep the locale (footer links, drawer, search, listing URLs, cross-sell currency, free shipping).
const EN_FOOTER = [
  "about-us", "shipping-and-payment", "returns-and-complaints", "size-guide", "material-care", "faq",
  "terms-and-conditions", "privacy-policy", "contact-us", "contact",
];

test("EN footer information links all resolve (200) and render English", async ({ page }) => {
  for (const slug of EN_FOOTER) {
    const res = await page.goto(`/en/${slug}/`);
    expect(res?.status(), slug).toBe(200);
    await expect(page.locator("h1").first(), slug).not.toContainText(/Naše|Doprava|Kontakty|Časté|Vrácení|Obchodní/);
  }
  await page.goto("/en/");
  const hrefs = await page.locator("footer a[href^='/en/']").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!));
  for (const h of new Set(hrefs)) {
    const res = await page.request.get(h);
    expect(res.status(), h).toBe(200);
  }
});

test("EN information page: switch and hreflang map to the Czech slug", async ({ page }) => {
  await page.goto("/en/about-us/");
  await expect(page.locator('link[rel="alternate"][hreflang="cs"]')).toHaveAttribute("href", /\/o-nas\/$/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/en\/about-us\/$/);
  await page.goto("/o-nas/");
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute("href", /\/en\/about-us\/$/);
});

test("EN search submit keeps /en", async ({ page }) => {
  await page.goto("/en/");
  await page.locator("header").getByRole("button", { name: /^Search/ }).locator("visible=true").first().click();
  const dlg = page.locator("dialog[data-search-dialog]");
  await expect(dlg).toBeVisible();
  const input = dlg.getByRole("combobox");
  await input.fill("merino");
  await input.press("Enter");
  await expect(page).toHaveURL((u) => u.pathname === "/en/vyhledavani/" && u.searchParams.get("q") === "merino");
});

test("EN listing: sort and price URLs keep /en and survive a reload in EUR", async ({ page }) => {
  await page.goto("/en/trika-a-kosile/");
  const cards = page.locator("[data-product-card]");
  await expect(cards.first()).toBeVisible();
  const total = await cards.count();
  await page.getByTestId("sort").selectOption("price");
  await expect(page).toHaveURL((u) => u.pathname === "/en/trika-a-kosile/" && u.search === "?sort=price");
  await page.getByTestId("more-filters").click();
  const dlg = page.getByRole("dialog");
  const to = dlg.getByLabel("To", { exact: true });
  const hi = Number((await to.getAttribute("placeholder"))?.match(/\d+/)?.[0]);
  const lo = Number((await dlg.getByLabel("From", { exact: true }).getAttribute("placeholder"))?.match(/\d+/)?.[0]);
  const max = Math.ceil((lo + hi) / 2);
  await to.fill(String(max));
  await to.press("Enter");
  await expect(page).toHaveURL((u) => u.pathname === "/en/trika-a-kosile/" && u.searchParams.get("max") === String(max));
  await dlg.getByTestId("filters-apply").click();
  await expect(page.locator("[data-listing-query]:not([data-listing-pending])")).toHaveCount(1);
  const before = await cards.count();
  expect(before).toBeGreaterThan(0);
  expect(before).toBeLessThanOrEqual(total);
  const names = await cards.locator("a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  await page.reload();
  await expect(page).toHaveURL((u) => u.pathname === "/en/trika-a-kosile/");
  await expect(cards.first()).toBeVisible();
  expect(await cards.locator("a").evaluateAll((as) => as.map((a) => a.getAttribute("href")))).toEqual(names);
  await expect(cards.first().locator("span[data-price]").first()).toContainText("€");
});

test("EN drawer: full-cart link keeps /en, cross-sell in EUR, free shipping remaining = 60 - subtotal", async ({ page }) => {
  const res = await page.request.get("/e2e-add?variantId=7482");
  expect(await res.text()).toBe("ok");
  await page.goto("/en/");
  await page.locator("header [data-cart-trigger]").click();
  const drawer = page.getByTestId("cart-drawer");
  await expect(drawer).toBeVisible();
  await expect(drawer.getByTestId("view-cart")).toHaveAttribute("href", "/en/kosik/");
  const crossSell = drawer.getByTestId("cross-sell");
  await expect(crossSell).toBeAttached();
  await expect(crossSell).toContainText("€");
  await expect(crossSell).not.toContainText("Kč");
  await expect(drawer).not.toContainText("Kč");
  const num = (t: string | null) => Number((t ?? "").replace(/\u00a0/g, " ").replace(/[^\d.,]/g, "").replace(",", "."));
  const leftOf = async (root: typeof drawer) => num(await root.getByTestId("ship-meter").locator("b").first().textContent());
  const drawerLeft = await leftOf(drawer);
  await page.goto("/en/kosik/");
  const subtotal = num(await page.getByTestId("cart-total").textContent());
  expect(subtotal).toBeGreaterThan(0);
  expect(subtotal).toBeLessThan(60);
  expect(drawerLeft).toBeCloseTo(60 - subtotal, 0);
  expect(await leftOf(page.locator("main"))).toBeCloseTo(60 - subtotal, 0);
});

test("language switch converts the price filter by the shop rate", async ({ page, isMobile }) => {
  await page.goto("/en/trika-a-kosile/?max=40");
  const cards = page.locator("[data-product-card]");
  await expect(cards.first()).toBeVisible();
  const names = await cards.getByRole("heading").allInnerTexts();
  expect(names.length).toBeGreaterThan(0);
  if (isMobile) await page.getByRole("button", { name: "Menu", exact: true }).first().click();
  await page.locator('[data-testid$="lang-switch"] a[data-lang="cs"]:visible').first().click();
  await expect(page).toHaveURL(/\/trika-a-kosile\/\?max=1000$/);
  await expect(cards.first()).toBeVisible();
  expect(await cards.count()).toBeGreaterThanOrEqual(names.length);
});

async function openEnSearch(page: import("@playwright/test").Page) {
  await page.goto("/en/");
  await page.locator("header").getByRole("button", { name: /^Search/ }).locator("visible=true").first().click();
  const dlg = page.locator("dialog[data-search-dialog]");
  await expect(dlg).toBeVisible();
  return { dlg, input: dlg.getByRole("combobox") };
}

test("EN search: 'wool coat' suggests the EN PDP in EUR and the click stays on /en", async ({ page }) => {
  const { dlg, input } = await openEnSearch(page);
  await input.fill("wool coat");
  const row = dlg.locator('a[href^="/en/"][href$="/vlneny-kabat/"]').first();
  await expect(row).toBeVisible();
  await expect(row).toContainText("Wool coat");
  await expect(row).toContainText("€");
  await row.click();
  await expect(page).toHaveURL(/\/en\/[^/]+\/vlneny-kabat\/$/);
});

test("EN search: Enter lists 'wool coat', 'linen' has results, 'lamp' click stays on /en", async ({ page }) => {
  const { input } = await openEnSearch(page);
  await input.fill("wool coat");
  await input.press("Enter");
  await expect(page).toHaveURL((u) => u.pathname === "/en/vyhledavani/");
  await expect(page.locator("main").getByText("Wool coat").first()).toBeVisible();

  await page.goto("/en/vyhledavani/?q=linen");
  await expect(page.locator("[data-product-card]").first()).toBeVisible();
  await expect(page.getByTestId("search-empty")).toHaveCount(0);

  const lamp = await openEnSearch(page);
  await lamp.input.fill("lamp");
  const row = lamp.dlg.locator('a[href^="/en/"][href$="/stolni-lampa/"]').first();
  await expect(row).toContainText("Desk lamp");
  await expect(row).toContainText("€");
  await row.click();
  await expect(page).toHaveURL(/\/en\/[^/]+\/stolni-lampa\/$/);
});

test("EN empty search recommends only terms that find products", async ({ page }) => {
  await page.goto("/en/vyhledavani/?q=zzzqqq");
  const terms = page.getByTestId("search-empty").getByRole("list", { name: /Try, for example/ }).getByRole("link");
  const n = await terms.count();
  expect(n).toBeGreaterThan(0);
  const hrefs = await terms.evaluateAll((els) => els.map((e) => (e as HTMLAnchorElement).getAttribute("href") ?? ""));
  for (const href of hrefs) {
    await page.goto(href);
    await expect(page.locator("[data-product-card]").first()).toBeVisible();
  }
});

// AA2: English leftovers (Astra r9).

test("EN breadcrumbs: every crumb and the JSON-LD trail carry /en", async ({ page }) => {
  await page.goto("/en/bundy-a-kabaty/vlneny-kabat/");
  const crumbs = page.getByTestId("breadcrumbs");
  await expect(crumbs.locator("a").first()).toHaveAttribute("href", "/en/");
  const hrefs = await crumbs.locator("a").evaluateAll((as) => as.map((a) => a.getAttribute("href")!));
  expect(hrefs.length).toBeGreaterThan(1);
  for (const h of hrefs) expect(h).toMatch(/^\/en\//);
  await page.goto(hrefs[1]!);
  expect(new URL(page.url()).pathname).toMatch(/^\/en\//);
  await expect(page.locator("main")).not.toContainText("Kč");
  const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
  const trail = ld.map((t) => JSON.parse(t) as { "@type"?: string; itemListElement?: { item: string }[] }).find((j) => j["@type"] === "BreadcrumbList");
  expect(trail?.itemListElement?.length).toBeGreaterThan(0);
  for (const i of trail!.itemListElement!) expect(new URL(i.item).pathname).toMatch(/^\/en\//);
});

test("EN recently viewed: names, prices and links follow the page locale, old entries migrate", async ({ page }) => {
  // An old-format entry written by a Czech visit (Czech name, Kč, Czech link).
  await page.addInitScript(() => {
    if (localStorage.getItem("vitrina:recent")) return;
    localStorage.setItem("vitrina:recent", JSON.stringify([{ key: "stolni-lampa", name: "Stolní lampa", path: "/psaci-potreby/stolni-lampa/", image: null, price: "2 490 Kč" }]));
  });
  await page.goto("/en/bundy-a-kabaty/vlneny-kabat/");
  const section = page.locator("#pdp-recent").locator("..");
  await expect(section).toContainText("Desk lamp");
  await expect(section).toContainText("€");
  await expect(section).not.toContainText("Kč");
  await expect(section).not.toContainText("Stolní lampa");
  await expect(section.locator("a").first()).toHaveAttribute("href", /^\/en\//);
  expect(await page.evaluate(() => localStorage.getItem("vitrina:recent"))).not.toContain("Kč");
});

test("EN cart: dispatch text on a Saturday says Monday in the drawer and the full cart", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-12T10:00:00+01:00"));
  // Enough items to pass the free-shipping threshold, so the dispatch sentence is shown.
  for (let i = 0; i < 6; i++) expect(await (await page.request.get("/e2e-add?variantId=7482")).text()).toBe("ok");
  await page.goto("/en/kosik/");
  const meter = page.locator("main").getByTestId("ship-meter");
  await expect(meter).toHaveAttribute("data-free", "true");
  await expect(meter).toContainText("Monday");
  await expect(meter).not.toContainText("same day");
  await page.goto("/en/");
  await page.locator("header [data-cart-trigger]").click();
  await expect(page.getByTestId("cart-drawer").getByTestId("ship-meter")).toContainText("Monday");
});

test("EN menu and home: journal link points to /en/journal/, every /en/ link on the home page and in the menu resolves", async ({ page }) => {
  await page.goto("/en/");
  await expect(page.locator('a[href*="denik-vylohy"]')).toHaveCount(0);
  expect(await page.locator('a[href="/en/journal/"]').count()).toBeGreaterThan(0);
  const hrefs = await page.locator("a[href^='/en/']").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!.split("#")[0]!));
  for (const h of new Set(hrefs)) {
    if (h.startsWith("/en/kosik") || h.startsWith("/en/oblibene") || h.startsWith("/en/vyhledavani")) continue;
    const res = await page.request.get(h);
    expect(res.status(), h).toBe(200);
  }
});

test("EN search 'linen': department tabs are shown as in Czech", async ({ page }) => {
  await page.goto("/en/vyhledavani?q=linen");
  const tabs = page.locator("main [role='tab'], main [data-testid*='dept']");
  await expect(tabs.first()).toBeVisible();
  expect(await tabs.count()).toBeGreaterThan(1);
});

test("blog article: the EN switch links to the English article", async ({ page }) => {
  await page.goto("/denik-vylohy/pece-o-len/");
  const en = page.getByTestId("lang-switch").first().locator('a[data-lang="en"]');
  await expect(en).toHaveAttribute("href", "/en/journal/caring-for-linen/");
  await expect(en).toHaveText(/^EN/);
  await expect(en).not.toHaveAttribute("title", /./);
});

test("EN journal URLs with Czech slugs redirect 308 to the English ones", async ({ request }) => {
  const cases: Array<[string, string]> = [
    ["/en/denik-vylohy/", "/en/journal/"],
    ["/en/denik-vylohy/pece-o-len/", "/en/journal/caring-for-linen/"],
  ];
  for (const [from, to] of cases) {
    const res = await request.get(from, { maxRedirects: 0 });
    expect(res.status(), from).toBe(308);
    expect(new URL(res.headers().location ?? "", "http://x").pathname).toBe(to);
  }
});

// AG4: no internal link on an English page may lack the /en prefix (the language switch to Czech is the one intended exception).
for (const path of ["/en/", "/en/odevy/", "/en/doplnky/", "/en/bundy-a-kabaty/vlneny-kabat/", "/en/kosik/", "/en/vyhledavani?q=linen", "/en/journal/", "/en/journal/page-2/"]) {
  test(`EN page has only /en-prefixed internal links: ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const bad = await page.$$eval("a[href]", (as) =>
      as
        .filter((a) => !/^CZ\b/.test((a.textContent ?? "").trim()))
        .map((a) => a.getAttribute("href") ?? "")
        .filter((h) => !/^(\/en(\/|\?|$)|\?|https?:|#|mailto:|tel:)/.test(h)), // "?kapota=1" stays on the page
    );
    expect(bad).toEqual([]);
  });
}

test("EN category: no 404 responses or console errors, no Czech weekly-case text", async ({ page }) => {
  const notFound: string[] = [];
  const errors: string[] = [];
  page.on("response", (r) => r.status() === 404 && notFound.push(r.url()));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("/en/odevy/");
  await page.waitForLoadState("networkidle");
  await page.locator("main a[href^='/en/']").first().hover(); // let prefetches settle
  await page.waitForTimeout(500);
  expect(notFound).toEqual([]);
  expect(errors.filter((e) => /404/.test(e))).toEqual([]);
  await expect(page.locator("main")).not.toContainText("Na horké dny");
});

test("EN coat reviews are marked as Czech: lang=cs and a label", async ({ page }) => {
  await page.goto("/en/bundy-a-kabaty/vlneny-kabat/");
  const reviews = page.locator("#recenze li:has(time)");
  expect(await reviews.count()).toBeGreaterThan(0);
  const texts = page.locator("#recenze li:has(time) p[lang='cs']");
  expect(await texts.count()).toBe(await reviews.count());
  await expect(page.locator("#recenze [data-testid='review-lang']").first()).toHaveText("Original review in Czech");
});
