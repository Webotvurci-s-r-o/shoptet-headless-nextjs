import { expect, test, type Page } from "@playwright/test";

// AW5: the proof sentence, "API queries (N)" and the mobile bar tell one story per page type.
const COOKIES = () => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 }));

const PAGES: Array<{ name: string; path: string; en?: boolean }> = [
  { name: "home", path: "/" },
  { name: "category", path: "/odevy/" },
  { name: "pdp", path: "/trika-a-kosile/lnena-kosile/" },
  { name: "search", path: "/vyhledavani/?q=len" },
  { name: "favorites", path: "/oblibene/" },
  { name: "content", path: "/o-nas/" },
  { name: "journal", path: "/denik-vylohy/" },
  { name: "404", path: "/neexistuje-xyz/" },
  { name: "home-en", path: "/en/", en: true },
  { name: "category-en", path: "/en/odevy/", en: true },
  { name: "search-en", path: "/en/vyhledavani/?q=linen", en: true },
  { name: "journal-en", path: "/en/journal/", en: true },
  { name: "cart-en", path: "/en/kosik/", en: true },
];

async function check(page: Page, path: string, en: boolean, name: string, project: string) {
  await page.goto(`${path}${path.includes("?") ? "&" : "?"}kapota=1`);
  const proof = page.locator("[data-hood-proof]");
  await proof.waitFor({ state: "attached" });
  const text = (await proof.textContent()) ?? "";
  const num = (re: RegExp, s: string) => Number(re.exec(s)?.[1] ?? 0);
  const live = (s: string) => num(en ? /(\d+) API calls? on this visit/ : /(\d+) volání API při této návštěvě/, s);
  const cached = (s: string) => num(en ? /(\d+) (?:queries|query) from cache/ : /(\d+) dot\S+ z cache/, s);
  const local = (s: string) => num(en ? /(\d+) local search/ : /(\d+) lokální hledání/, s);
  const calls = live(text);
  const queries = (await page.locator("[data-hood-queries-details] > summary").textContent()) ?? "";
  const n = Number(/\((\d+)\)/.exec(queries)?.[1] ?? 0);
  const dynamic = await page.locator("[data-hood-mode]").evaluate((el) => el.getAttribute("data-hood-mode") === "dynamic").catch(() => false);
  if (dynamic) {
    // live + cached + local parts add up to the length of the query list
    expect(calls + cached(text) + local(text), `${name}: summary vs queries`).toBe(n);
    expect(text).not.toMatch(/při generování|when generated/);
    expect(text).toMatch(en ? /this visit \d/ : /tato návštěva \d/);
  } else {
    expect(calls).toBe(0);
    expect(text).toMatch(en ? /when generated/ : /při generování/);
  }
  const bar = page.locator("[data-hood-summary]");
  if (await bar.count()) {
    const b = (await bar.textContent()) ?? "";
    if (dynamic) {
      const bl = num(/^(\d+) (?:volání|calls?)/, b);
      expect(bl, `${name}: bar "${b}" vs summary`).toBe(calls);
      expect(num(en ? /(\d+) cached/ : /(\d+) z cache/, b), `${name}: bar cache`).toBe(cached(text));
      expect(num(en ? /(\d+) local/ : /(\d+) lokálně/, b), `${name}: bar local`).toBe(local(text));
    } else {
      expect(Number(/^(\d+) /.exec(b)?.[1]), `${name}: bar "${b}" vs summary`).toBe(calls);
    }
    expect(b.includes("generat")).toBe(!dynamic);
  }
  await page.screenshot({ path: `tmp/shots/aw5-${name}-${project}.png` });
  return { calls, n, dynamic };
}

for (const p of PAGES) {
  test(`hood summary agrees: ${p.name}`, async ({ page }, info) => {
    await page.addInitScript(COOKIES);
    await check(page, p.path, !!p.en, p.name, info.project.name);
  });
}

test("hood summary on the cart with an item: N calls everywhere, no 'při generování'", async ({ page }, info) => {
  await page.addInitScript(COOKIES);
  await page.goto("/trika-a-kosile/lnena-kosile/");
  await page.waitForLoadState("networkidle");
  await page.locator("[data-axis] button", { hasText: /^XS$/ }).first().click();
  await page.getByTestId("pdp-add").click();
  await expect(page.getByTestId("cart-added")).toBeVisible({ timeout: 15_000 });
  const r = await check(page, "/kosik/", false, "cart", info.project.name);
  expect(r.dynamic).toBe(true);
  expect(r.calls).toBeGreaterThan(0);
});
