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

const cards = (page: Page) => page.locator("[data-product-card]");
const firstNames = (page: Page) => cards(page).locator("h3").allTextContents();

test("category: header, first prices above the fold, screenshot", async ({ page, isMobile }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto("/odevy/");
  await expect(page.getByRole("heading", { level: 1, name: "Oděvy" })).toBeVisible();
  await expect(cards(page).first()).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Podkategorie" }).getByRole("link")).not.toHaveCount(0);

  // v5 (V5-8): limewash panel beside a department photo; the grid starts right below the subcategory tiles.
  const vh = page.viewportSize()?.height ?? 0;
  const header = await page.getByTestId("category-header").boundingBox();
  expect(header?.height ?? 999).toBeLessThanOrEqual(isMobile ? vh * 0.75 : vh * 0.6);
  await expect(page.getByTestId("category-photo").locator("img")).toHaveCount(1);
  if (!isMobile) {
    // Desktop: the grid starts within the first screen and a half (header, tiles, filter row come first).
    const box = await cards(page).first().boundingBox();
    expect(box?.y ?? 9999).toBeLessThan(vh * 1.2);
  }

  await page.waitForTimeout(500);
  await page.screenshot({ caret: "initial", path: `tmp/shots/category-${testInfo.project.name}.png` });
  await page.screenshot({ caret: "initial", path: `tmp/shots/category-full-${testInfo.project.name}.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test("category: sort, filter, load more and page 2 change the results", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto("/odevy/");
  await expect(cards(page).first()).toBeVisible();
  const initial = await firstNames(page);
  expect(initial.length).toBeGreaterThanOrEqual(19);

  // Sort by price: URL carries the state, the first card changes.
  await page.getByTestId("sort").selectOption("-price");
  await expect(page).toHaveURL(/sort=-price/);
  await expect.poll(async () => (await firstNames(page))[0]).not.toBe(initial[0]);
  const cheapest = await cards(page).first().locator("span[data-price]").first().innerText();

  // Filter: in stock chip, then a brand in the panel.
  await page.getByTestId("more-filters").click();
  const dialog = page.getByRole("dialog", { name: "Filtry" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("group", { name: "Značka" }).getByRole("checkbox").first().check();
  await expect(page).toHaveURL(/brands=/);
  await expect(page.getByTestId("filter-count")).toBeVisible();
  await page.screenshot({ caret: "initial", path: `tmp/shots/category-filters-${testInfo.project.name}.png` });
  await dialog.getByTestId("filters-apply").click();
  await expect(dialog).toBeHidden();
  // The filter count is optimistic; the grid follows when the server answers.
  await expect.poll(() => cards(page).count()).toBeLessThan(20);
  expect(await cards(page).count()).toBeGreaterThan(0);
  void cheapest;

  // Page 2 straight from the URL (dynamic route) differs from page 1.
  await page.goto("/odevy/?page=2");
  await expect(cards(page).first()).toBeVisible();
  const second = await firstNames(page);
  expect(second.length).toBeLessThanOrEqual(8);
  expect(second.length).toBeGreaterThan(0);
  expect(second).not.toContain(initial[0]);

  // "Zobrazit další" appends the next page and keeps the first cards.
  await page.goto("/odevy/");
  await page.getByTestId("load-more").click();
  await expect.poll(async () => (await cards(page).count()) + (await page.getByTestId("weekly-case").count())).toBe(28);
  await expect(page.getByTestId("load-more")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("category: empty state names the filters and cancels them", async ({ page }, testInfo) => {
  await page.goto("/odevy/?min=900000&max=900001&instock=1");
  const empty = page.getByTestId("empty-shelf");
  await expect(empty).toBeVisible();
  await expect(empty.getByRole("link", { name: /Zrušit filtr/ })).not.toHaveCount(0);
  await page.screenshot({ caret: "initial", path: `tmp/shots/category-empty-${testInfo.project.name}.png` });
  await empty.getByRole("link", { name: "Zrušit filtry" }).click();
  await expect(cards(page).first()).toBeVisible();
  await expect(page).not.toHaveURL(/min=/);
});

test("category: quick add raises the bag count and opens the drawer", async ({ page }) => {
  await page.goto("/doplnky/");
  const add = page.getByTestId("quick-add").first();
  await expect(add).toBeVisible();
  await add.click();
  await expect(add).toHaveAttribute("data-status", "done");
  await expect(page.getByTestId("bag-count").first()).toHaveText(/[1-9]/);
  // Every add, quick add included, opens the drawer with the new line.
  await expect(page.getByTestId("cart-drawer")).toBeVisible();
});

test("category: variant pill opens chips, an available size goes to the bag and opens the drawer", async ({ page, isMobile }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto("/odevy/");
  await expect(cards(page).first()).toBeVisible();

  // Card heights stay equal within a row (the quick add sits under the price).
  const heights = await cards(page).evaluateAll((els) => els.slice(0, 2).map((e) => Math.round(e.getBoundingClientRect().height)));
  expect(heights[0]).toBe(heights[1]);

  const card = cards(page).filter({ has: page.getByTestId("variant-pill") }).first();
  const pill = card.getByTestId("variant-pill");
  await pill.scrollIntoViewIfNeeded();
  await expect(pill).toBeVisible();
  const pillBox = await pill.boundingBox();
  expect(pillBox?.height).toBeGreaterThanOrEqual(43);
  if (isMobile) {
    await expect(pill).toHaveAccessibleName(/Vybrat/);
  }
  await page.screenshot({ caret: "initial", path: `tmp/shots/cards-${testInfo.project.name}.png` });

  await pill.click();
  const chips = card.getByTestId("variant-chip");
  await expect(chips.first()).toBeVisible();
  await expect(pill).toHaveAttribute("aria-expanded", "true");
  if (isMobile) {
    // The chips open over the photo and leave the card's name and price visible.
    const group = await card.getByRole("group").boundingBox();
    for (const part of [card.getByRole("heading"), card.locator("[data-price], .price").first()]) {
      if (!(await part.count())) continue;
      const b = await part.boundingBox();
      if (!b || !group) continue;
      const overlap = b.y < group.y + group.height && b.y + b.height > group.y && b.x < group.x + group.width && b.x + b.width > group.x;
      expect(overlap).toBe(false);
    }
  }
  await page.screenshot({ caret: "initial", path: `tmp/shots/cards-chips-${testInfo.project.name}.png` });

  await card.locator("[data-testid=variant-chip]:not([disabled])").first().click();
  await expect(page.getByTestId("cart-drawer")).toBeVisible();
  await expect(page.getByTestId("bag-count").first()).toHaveText(/[1-9]/);
  expect(errors).toEqual([]);
});

// M1: sale cards carry the lowest 30-day price and a rounded percent flag; size filter leads and is ordered.
test("category: sale card shows lowest 30-day price; size filter is first and ordered XS to XXL", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto("/trika-a-kosile/");
  await page.waitForLoadState("networkidle"); // screenshots touch the DOM, so hydrate first
  const sale = cards(page).filter({ has: page.getByTestId("card-lowest-price") }).first();
  await expect(sale).toBeVisible();
  await expect(sale.getByTestId("card-lowest-price")).toContainText(/Nejnižší cena za 30 dní: \d[\d\s]*\s*Kč/);
  await expect(sale).toContainText(/−\d+ %/);
  await page.screenshot({ path: `tmp/review-m1/category-${testInfo.project.name}.png` });

  await page.getByTestId("more-filters").click();
  const sizes = page.locator("dialog[open] fieldset").first();
  await expect(sizes.locator("legend")).toHaveText(/Velikost/i);
  const order = (await sizes.locator("label, button").allInnerTexts()).map((t) => t.replace(/\s*\(\d+\)\s*$/, "").trim());
  const rank = ["XS", "S", "M", "L", "XL", "XXL"];
  const idx = order.map((t) => rank.indexOf(t)).filter((i) => i >= 0);
  expect(idx).toEqual([...idx].sort((x, y) => x - y));
  await page.screenshot({ path: `tmp/review-m1/filters-${testInfo.project.name}.png` });
  expect(errors).toEqual([]);
});

test("category: load more survives open product -> Back and a reload (?nacteno)", async ({ page }) => {
  const errors = trackErrors(page);
  const total = async () => (await cards(page).count()) + (await page.getByTestId("weekly-case").count());
  await page.goto("/odevy/");
  await page.getByTestId("load-more").click();
  await expect.poll(total).toBe(28);
  await expect(page).toHaveURL(/nacteno=2/);

  const last = cards(page).last();
  await last.scrollIntoViewIfNeeded();
  const href = (await last.getAttribute("data-morph-path")) ?? "";
  await last.locator("a").first().click();
  await page.waitForURL(`**${href}`);

  await page.goBack();
  await expect.poll(total).toBe(28);
  const back = cards(page).last();
  await expect(back).toHaveAttribute("data-morph-path", href);
  await expect(back).toBeInViewport();
  await expect(page.getByTestId("load-more")).toHaveCount(0);

  await page.reload();
  await expect.poll(total).toBe(28);
  expect(errors).toEqual([]);
});
