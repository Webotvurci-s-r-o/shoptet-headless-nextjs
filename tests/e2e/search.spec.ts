import { expect, test, type Page } from "@playwright/test";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

const dialog = (page: Page) => page.locator("dialog[data-search-dialog]");

async function openSearch(page: Page) {
  await page.locator("header").getByRole("button", { name: /^(Hledat|Search)/ }).locator("visible=true").first().click();
  await expect(dialog(page)).toBeVisible();
  const input = dialog(page).getByRole("combobox");
  await expect(input).toBeFocused();
  return input;
}

test("first open keeps every keystroke typed right after the click (cold page)", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/");
  // No waiting for the panel chunk: type at once, 85 ms per key like a fast human.
  await page.locator("header").getByRole("button", { name: /^Hledat/ }).locator("visible=true").first().click();
  await page.keyboard.type("merino", { delay: 85 });
  const input = dialog(page).getByRole("combobox");
  await expect(input).toHaveValue("merino");
  await expect(input).toBeFocused();
  await expect(dialog(page).getByRole("option").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("suggest: merino shows products, Enter goes to results", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto("/");
  const input = await openSearch(page);
  await input.fill("merino");
  const options = dialog(page).getByRole("option");
  await expect(options.first()).toBeVisible();
  expect(await options.count()).toBeGreaterThan(1);
  await expect(dialog(page).locator("img").first()).toBeVisible();
  await expect(dialog(page).locator("mark").first()).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ caret: "initial", path: `tmp/review-k7/suggest-merino-${testInfo.project.name}.png` });
  await page.screenshot({ caret: "initial", path: `tmp/shots/search-suggest-${testInfo.project.name}.png` });

  await input.press("Enter");
  await expect(page).toHaveURL(/\/vyhledavani\/\?q=merino/);
  await expect(page.getByTestId("search-title")).toHaveText("Výsledky pro „merino“");
  await expect(page.locator("[data-product-card]").first()).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ caret: "initial", path: `tmp/shots/search-results-${testInfo.project.name}.png` });
  expect(errors).toEqual([]);
});

test("suggest: vitrines with big photos, departments with counts, one keyboard order", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto("/");
  const input = await openSearch(page);
  await input.fill("len");
  const d = dialog(page);
  await expect(d.getByRole("option").first()).toBeVisible();
  const vitrines = d.locator("[role=option]:has([data-photo])");
  expect(await vitrines.count()).toBeGreaterThanOrEqual(2);
  expect(await vitrines.count()).toBeLessThanOrEqual(4);
  await expect(vitrines.first().locator("img")).toBeVisible();
  const src = await vitrines.first().locator("img").getAttribute("src");
  expect(src ?? "").toMatch(/big|_next\/image/);
  const depts = d.locator("[role=option][href*=\"dept=\"]");
  expect(await depts.count()).toBeGreaterThan(0);
  // Arrow order: first product (vitrine), second, ... then departments, categories, "all".
  const total = await d.getByRole("option").count();
  await input.press("ArrowDown");
  const first = d.locator("[role=option][aria-selected=true]");
  await expect(first).toHaveCount(1);
  expect(await first.getAttribute("href")).toBe(await d.getByRole("option").first().getAttribute("href"));
  for (let i = 1; i < total; i++) await input.press("ArrowDown");
  await expect(d.getByRole("option").last()).toHaveAttribute("aria-selected", "true");
  await input.press("ArrowUp");
  await expect(d.getByRole("option").last()).toHaveAttribute("aria-selected", "false");
  await expect(input).toHaveAttribute("aria-activedescendant", /.+/);
  await page.waitForTimeout(300);
  await page.screenshot({ caret: "initial", path: `tmp/review-k7/suggest-len-${testInfo.project.name}.png` });
  // A department row opens the results already on that tab.
  await depts.first().click();
  await expect(page).toHaveURL(/vyhledavani\/\?q=len&dept=/);
  await expect(page.getByRole("tab", { selected: true })).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("suggest: empty query shows chips and the showcase vitrines", async ({ page }, testInfo) => {
  await page.goto("/");
  await openSearch(page);
  const d = dialog(page);
  await expect(d.getByRole("option", { name: "svíčka" })).toBeVisible();
  await expect(d.getByText("Doporučujeme")).toBeVisible();
  await expect(d.locator("img").first()).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ caret: "initial", path: `tmp/review-k7/suggest-idle-${testInfo.project.name}.png` });
});

test("results: department tabs filter the whole result set", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto("/vyhledavani/?q=len");
  const tabs = page.getByRole("tablist", { name: "Oddělení výsledků" });
  await expect(tabs).toBeVisible();
  const all = tabs.getByRole("tab").first();
  await expect(all).toHaveText(/^Vše\s*\d+$/);
  const total = Number((await all.textContent())?.replace(/\D/g, ""));
  const cards = page.locator("[data-results] [data-product-card]");
  expect(await cards.count()).toBe(Math.min(total, 20));
  expect(await tabs.getByRole("tab").count()).toBeGreaterThan(2);
  const second = tabs.getByRole("tab").nth(1);
  const n = Number((await second.textContent())?.replace(/\D/g, ""));
  await second.click();
  await expect(page).toHaveURL(/dept=/);
  await expect(tabs.getByRole("tab", { selected: true })).toHaveCount(1);
  await expect(tabs.getByRole("tab").first()).toHaveText(new RegExp(`^Vše\\s*${total}$`));
  await expect(cards).toHaveCount(Math.min(n, 20));
  expect(n).toBeLessThan(total);
  await page.screenshot({ caret: "initial", path: `tmp/review-k7/results-len-tab-${testInfo.project.name}.png` });
  // Deep link to a department tab.
  const slug = new URL(page.url()).searchParams.get("dept");
  await page.goto(`/vyhledavani/?q=len&dept=${slug}`);
  await expect(page.getByRole("tab", { selected: true })).toHaveAttribute("id", `dept-tab-${slug}`);
  expect(errors).toEqual([]);
});

async function tabCounts(page: Page): Promise<Record<string, number>> {
  const tabs = page.getByRole("tablist", { name: "Oddělení výsledků" }).getByRole("tab");
  const out: Record<string, number> = {};
  for (const t of await tabs.all()) {
    const text = ((await t.textContent()) ?? "").trim();
    out[text.replace(/\d+$/, "").trim()] = Number(text.match(/\d+$/)?.[0]);
  }
  return out;
}

test("results: tab counts cover all pages, dept survives pagination and reload (q=na)", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/vyhledavani/?q=na");
  const total = Number((await page.getByTestId("search-count").textContent())?.replace(/\D/g, ""));
  expect(total).toBeGreaterThan(20);
  const counts = await tabCounts(page);
  expect(counts["Vše"]).toBe(total);
  const depts = Object.entries(counts).filter(([k]) => k !== "Vše");
  expect(depts.reduce((sum, [, c]) => sum + c, 0)).toBeLessThanOrEqual(total);
  // Largest department: more than one page of it must be reachable with dept kept in the URL.
  const [name, count] = depts.sort((a, b) => b[1] - a[1])[0]!;
  await page.getByRole("tab", { name: new RegExp(`^${name}`) }).click();
  await expect(page).toHaveURL(/dept=/);
  const cards = page.locator("[data-results] [data-product-card]");
  await expect(cards).toHaveCount(Math.min(count, 20));
  const pages = Math.ceil(count / 20);
  if (pages > 1) {
    await page.getByRole("link", { name: /^Stránka 2/ }).click();
    await expect(page).toHaveURL(/dept=.*page=2|page=2.*dept=/);
    await expect(cards).toHaveCount(count - 20);
  }
  // Same URL after a reload shows the same state.
  const url = page.url();
  await page.goto(url);
  await expect(page.getByRole("tab", { selected: true })).toContainText(name);
  await expect(cards).toHaveCount(pages > 1 ? count - 20 : count);
  expect(errors).toEqual([]);
});

test("results: page 3 of the whole result set keeps a consistent state (q=na)", async ({ page }) => {
  await page.goto("/vyhledavani/?q=na&page=3");
  const total = Number((await page.getByTestId("search-count").textContent())?.replace(/\D/g, ""));
  const cards = page.locator("[data-results] [data-product-card]");
  await expect(cards).toHaveCount(total - 40);
  await expect(page.getByRole("tab", { selected: true })).toContainText("Vše");
});

test("results: unknown department explains itself and offers Zobrazit vše", async ({ page }) => {
  await page.goto("/vyhledavani/?q=na&dept=neexistuje");
  await expect(page.getByTestId("search-dept-notice")).toBeVisible();
  await expect(page.locator("[data-results] [data-product-card]").first()).toBeVisible();
  await page.getByRole("link", { name: "Zobrazit vše" }).click();
  await expect(page).toHaveURL(/q=na$/);
  await expect(page.getByTestId("search-dept-notice")).toHaveCount(0);
});

test("results: Havran tab counts cover both pages", async ({ page }) => {
  await page.goto("/vyhledavani/?q=Havran");
  const total = Number((await page.getByTestId("search-count").textContent())?.replace(/\D/g, ""));
  const counts = await tabCounts(page);
  expect(counts["Vše"]).toBe(total);
  expect(total).toBeGreaterThan(20);
  if (counts["Doplňky"] !== undefined) {
    await page.getByRole("tab", { name: /^Doplňky/ }).click();
    await expect(page.locator("[data-results] [data-product-card]")).toHaveCount(counts["Doplňky"]);
  }
});

test("suggest: keyboard selects a row, Escape closes, recent searches are kept", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/");
  const input = await openSearch(page);
  await input.fill("hrnek");
  await expect(dialog(page).getByRole("option").first()).toBeVisible();
  await input.press("ArrowDown");
  await expect(dialog(page).locator("[role=option][aria-selected=true]")).toHaveCount(1);
  await input.press("Escape");
  await expect(dialog(page)).toBeHidden();

  await page.goto("/vyhledavani/?q=hrnek");
  const again = await openSearch(page);
  await again.fill("batoh");
  await again.press("Enter");
  await expect(page).toHaveURL(/q=batoh/);
  await openSearch(page);
  await expect(dialog(page).getByText("Poslední hledání")).toBeVisible();
  await expect(dialog(page).getByRole("option", { name: "batoh" }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("results: terms with and without diacritics find products", async ({ page }) => {
  for (const q of ["cerna", "len", "hrnek", "batoh"]) {
    await page.goto(`/vyhledavani/?q=${q}`);
    await expect(page.locator("[data-product-card]").first()).toBeVisible();
  }
});

test("results: empty query lists the whole assortment with pagination", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto("/vyhledavani/");
  await expect(page.getByTestId("search-title")).toHaveText("Celý sortiment");
  await expect(page.getByTestId("search-count")).toContainText("Všech 100 produktů");
  await expect(page.locator("[data-product-card]")).toHaveCount(20);
  await page.waitForTimeout(500);
  await page.screenshot({ caret: "initial", path: `tmp/shots/search-all-${testInfo.project.name}.png` });
  await page.getByRole("navigation", { name: "Stránkování výsledků" }).getByRole("link", { name: "Strana 2" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.locator("[data-product-card]")).toHaveCount(20);
  expect(errors).toEqual([]);
});

test("results: nonsense shows the playful empty state", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto("/vyhledavani/?q=xqzvjw");
  await expect(page.getByTestId("search-empty")).toBeVisible();
  await expect(page.getByTestId("search-count")).toContainText("0 výsledků");
  await expect(page.getByRole("navigation", { name: "Projděte oddělení" }).getByRole("link")).not.toHaveCount(0);
  await expect(page.getByText("bez diakritiky")).toHaveCount(0);
  // A plain list of three products instead of results.
  await expect(page.getByTestId("empty-tips").getByRole("link")).toHaveCount(3);
  await expect(page.getByTestId("dark-case")).toHaveCount(0);
  await page.screenshot({ caret: "initial", path: `tmp/shots/search-empty-${testInfo.project.name}.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test("results: a typo is searched as the corrected word and says so", async ({ page }) => {
  await page.goto("/vyhledavani/?q=mikyba");
  await expect(page.getByText("Na „mikyba“ jsme nic nenašli, ukazujeme „mikina“.")).toBeVisible();
  await expect(page.locator("[data-product-card]").first()).toBeVisible();
});

test("results: a word that matches nothing at all offers Mysleli jste or the empty state", async ({ page }) => {
  await page.goto("/vyhledavani/?q=qwxzqwxz");
  await expect(page.getByTestId("search-empty")).toBeVisible();
});

test("results: material query keeps loose matches under Mohlo by se hodit", async ({ page }) => {
  await page.goto("/vyhledavani/?q=len");
  const names = await page.locator("[data-results] [data-product-card] h3").allTextContents();
  expect(names.length).toBeGreaterThan(0);
  for (const n of names) expect(n).not.toMatch(/svícen|difuzér|šálk/i);
});

test("suggest: nonsense shows a friendly message", async ({ page }) => {
  await page.goto("/");
  const input = await openSearch(page);
  await input.fill("xqzvjw");
  await expect(dialog(page).getByRole("status")).toContainText("nic nemáme");
});

test("suggest: one hit reads in the singular (cs)", async ({ page }) => {
  await page.goto("/");
  const input = await openSearch(page);
  await input.fill("oxford");
  await expect(dialog(page).getByText("Zobrazit 1 výsledek", { exact: true })).toBeVisible();
  await expect(dialog(page)).not.toContainText("1 výsledků");
});

test("suggest: one hit reads in the singular (en), with departments", async ({ page }, testInfo) => {
  await page.goto("/en/");
  const input = await openSearch(page);
  await input.fill("oxford");
  await expect(dialog(page).getByText("Show 1 result", { exact: true })).toBeVisible();
  await expect(dialog(page).getByText("Departments", { exact: true })).toBeVisible();
  await page.screenshot({ path: `tmp/shots/ab3-suggest-en-${testInfo.project.name}.png` });
});

test("suggest: sale items show the struck price and the percent badge", async ({ page }, testInfo) => {
  await page.goto("/");
  const input = await openSearch(page);
  await input.fill("košile");
  const badge = dialog(page).getByTestId("suggest-sale").first();
  await expect(badge).toHaveText(/^−\d+ %$/);
  await expect(dialog(page).locator("s, del").first()).toBeVisible();
  await page.screenshot({ path: `tmp/shots/ab3-suggest-sale-${testInfo.project.name}.png` });
});

test("suggest: nothing found offers departments and products", async ({ page }, testInfo) => {
  await page.goto("/");
  const input = await openSearch(page);
  await input.fill("xqzvjw");
  const box = dialog(page).getByTestId("suggest-nothing");
  await expect(box).toContainText("nic nemáme");
  await expect(box.getByRole("option").first()).toBeVisible();
  expect(await box.getByTestId("suggest-nothing-product").count()).toBeGreaterThanOrEqual(3);
  await page.screenshot({ path: `tmp/shots/ab3-suggest-empty-${testInfo.project.name}.png` });
});

test("suggest: empty input shows showcase tiles with prices and no hint; one character brings the hint", async ({ page }, testInfo) => {
  await page.goto("/");
  await openSearch(page);
  const d = dialog(page);
  const tiles = d.getByTestId("suggest-showcase-product");
  await expect(tiles.first()).toBeVisible();
  expect(await tiles.count()).toBeGreaterThanOrEqual(3);
  await expect(tiles.first().locator("[data-photo]")).toHaveCount(1);
  await expect(tiles.first()).toContainText(/\d\s*Kč/);
  await expect(d.getByTestId("suggest-hint")).toHaveCount(0);
  await page.waitForTimeout(500);
  await page.screenshot({ caret: "initial", path: `tmp/shots/ae2-suggest-idle-${testInfo.project.name}.png` });
  await d.getByRole("combobox").fill("s");
  await expect(d.getByTestId("suggest-hint")).toBeVisible();
  await d.getByRole("combobox").fill("");
  await expect(d.getByTestId("suggest-hint")).toHaveCount(0);
});

test("results: transposed and misspelled words still find products (svert, kabta, hrnk)", async ({ page }) => {
  for (const q of ["svert", "kabta", "hrnk"]) {
    await page.goto(`/vyhledavani/?q=${q}`);
    await expect(page.locator("[data-product-card]").first()).toBeVisible();
  }
});
