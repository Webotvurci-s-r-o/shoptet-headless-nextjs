import { expect, test, type Locator, type Page } from "@playwright/test";

// Listing controls on a static (ISR) category page. Run against a production build (`next start`):
// the client router reuses the static page for any search string, so every control must re-render the body itself.

const CATEGORY = "/trika-a-kosile/"; // 7 products: Havran 6 / Soukenka 1, Výprodej 2, len 1
const BIG_CATEGORY = "/odevy/"; // more than one page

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
const sheet = (page: Page) => page.getByRole("dialog");
const box = (page: Page, name: string) => sheet(page).getByRole("checkbox", { name: new RegExp(`^${name}`) });
const applyCount = async (page: Page) => Number((await page.getByTestId("filters-apply").textContent())?.match(/\d+/)?.[0]);
const headerCount = async (page: Page) => Number((await page.getByTestId("category-count").textContent())?.match(/\d+/)?.[0]);

/** Waits until the listing body shows the canonical query `q` and nothing is loading. */
async function settled(page: Page, q: string) {
  await expect(page.locator(`[data-listing-query="${q}"]:not([data-listing-pending])`)).toHaveCount(1);
}

async function open(page: Page) {
  await page.getByTestId("more-filters").click();
  await expect(sheet(page)).toBeVisible();
}

async function close(page: Page) {
  await page.getByTestId("filters-apply").click();
  await expect(sheet(page)).toBeHidden();
}

/** Grid, header and the sheet button agree on `n` products. */
async function expectCount(page: Page, n: number) {
  await expect(page.getByTestId("filters-apply")).toHaveText(new RegExp(`Zobrazit ${n} `));
  await expect(page.getByTestId("category-count")).toHaveText(new RegExp(`^${n} `));
  await expect(cards(page)).toHaveCount(n);
}

async function toggle(page: Page, cb: Locator, checked: boolean) {
  await cb.click();
  // Optimistic: the box flips before the server answers.
  await expect(cb).toBeChecked({ checked, timeout: 300 });
}

test("filters: brand, back and forward", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto(CATEGORY);
  await expectCount(page, 7);
  await open(page);
  await toggle(page, box(page, "Soukenka"), true);
  await expect(page).toHaveURL(/\?brands=\d+$/);
  await expectCount(page, 1);
  await expect(page.getByTestId("filter-count")).toHaveText("1");
  await page.screenshot({ path: `tmp/shots/filters-brand-${testInfo.project.name}.png` });
  await close(page);

  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`${CATEGORY}$`));
  await expectCount(page, 7);
  await expect(page.getByTestId("filter-count")).toHaveCount(0);
  await page.goForward();
  await expect(page).toHaveURL(/\?brands=/);
  await expectCount(page, 1);
  await open(page);
  await expect(box(page, "Soukenka")).toBeChecked();
  expect(errors).toEqual([]);
});

test("filters: flag, parameter, both, clear", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto(CATEGORY);
  await open(page);
  await toggle(page, box(page, "Výprodej"), true);
  await expect(page).toHaveURL(/flags=/);
  await expectCount(page, 2);
  await toggle(page, box(page, "Výprodej"), false);
  await expectCount(page, 7);
  await toggle(page, box(page, "len"), true);
  await expect(page).toHaveURL(/p\.[\w-]+=/);
  await expectCount(page, 1);
  await toggle(page, box(page, "Havran"), true);
  await expect(box(page, "len")).toBeChecked();
  const both = await applyCount(page);
  expect(both).toBeLessThanOrEqual(1);
  await sheet(page).getByRole("button", { name: "Zrušit filtry" }).click();
  await expect(page).toHaveURL(new RegExp(`${CATEGORY}$`));
  await expectCount(page, 7);
  await expect(box(page, "len")).not.toBeChecked();
  await expect(box(page, "Havran")).not.toBeChecked();
  expect(errors).toEqual([]);
});

test("filters: price range and empty state", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto(CATEGORY);
  await open(page);
  const from = sheet(page).getByLabel("Od", { exact: true });
  const to = sheet(page).getByLabel("Do", { exact: true });
  const lo = Number((await from.getAttribute("placeholder"))?.match(/\d+/)?.[0]);
  const hi = Number((await to.getAttribute("placeholder"))?.match(/\d+/)?.[0]);
  await to.fill(String(Math.floor((lo + hi) / 2)));
  await to.press("Enter");
  await expect(page).toHaveURL(/max=\d+/);
  await expect(page.getByTestId("filter-count")).toHaveText("1");
  await expect.poll(() => applyCount(page)).toBeLessThan(7);
  const n = await applyCount(page);
  expect(n).toBeGreaterThan(0);
  await expectCount(page, n);

  await to.fill("");
  await from.fill("999999");
  await from.press("Enter");
  await expect(page).toHaveURL(/min=999999$/);
  const apply = page.getByTestId("filters-apply");
  await expect(apply).toHaveAttribute("aria-disabled", "true");
  await expect(apply).toHaveText("Nic nesedí, upravte filtry");
  await expect(sheet(page).getByRole("button", { name: "Zrušit filtry" })).toBeVisible();
  await page.screenshot({ path: `tmp/shots/filters-zero-${testInfo.project.name}.png` });
  await apply.click({ force: true });
  await expect(sheet(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  await expect(page.getByTestId("empty-shelf")).toBeVisible();
  await page.screenshot({ path: `tmp/shots/filters-empty-${testInfo.project.name}.png` });
  await page.getByTestId("empty-shelf").getByRole("link", { name: "Zrušit filtry" }).click();
  await expect(page).toHaveURL(new RegExp(`${CATEGORY}$`));
  await expectCount(page, 7);
  expect(errors).toEqual([]);
});

test("filters: inverted price bounds are swapped, never a 500", async ({ page }) => {
  const errors = trackErrors(page);
  const res = await page.goto(`${BIG_CATEGORY}?min=1000&max=500`);
  expect(res?.status()).toBe(200);
  await open(page);
  await expect(sheet(page).getByLabel("Od", { exact: true })).toHaveValue("500");
  await expect(sheet(page).getByLabel("Do", { exact: true })).toHaveValue("1000");
  for (const q of ["min=-5&max=abc", "min=99999999999999", "max=NaN&min=1e9"]) {
    expect((await page.goto(`${BIG_CATEGORY}?${q}`))?.status()).toBe(200);
  }

  // UI path: Od 1000, then Do 500 must neither swap nor confirm; the message stays and the URL is unchanged.
  await page.goto(BIG_CATEGORY);
  await open(page);
  const from = sheet(page).getByLabel("Od", { exact: true });
  const to = sheet(page).getByLabel("Do", { exact: true });
  await from.fill("1000");
  await from.press("Enter");
  await expect(page).toHaveURL(/min=1000$/);
  await to.fill("500");
  await to.press("Enter");
  await to.press("Tab");
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/min=1000$/);
  await expect(from).toHaveValue("1000");
  await expect(to).toHaveValue("500");
  await expect(sheet(page).getByText("Musí být vyšší než Od")).toBeVisible();
  await expect(page.getByTestId("filters-apply")).toHaveText("Opravte cenu");
  expect(errors).toEqual([]);
});

test("filters: in-stock chip and sheet checkbox stay in sync", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto(CATEGORY);
  const chip = page.getByTestId("filter-instock");
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true", { timeout: 300 });
  await expect(page).toHaveURL(/instock=1/);
  const n = await headerCount(page);
  await expect(cards(page)).toHaveCount(n);
  await open(page);
  const cb = sheet(page).getByRole("checkbox", { name: "Skladem" });
  await expect(cb).toBeChecked();
  await toggle(page, cb, false);
  await expect(page).toHaveURL(new RegExp(`${CATEGORY}$`));
  await expectCount(page, 7);
  await close(page);
  await expect(chip).toHaveAttribute("aria-pressed", "false");
  expect(errors).toEqual([]);
});

test("filters: sort changes the order and survives back", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto(CATEGORY);
  const names = () => cards(page).locator("h3").allTextContents();
  await page.getByTestId("sort").selectOption("price");
  await expect(page).toHaveURL(/sort=price$/);
  await settled(page, "sort=price");
  const asc = await names();
  await page.getByTestId("sort").selectOption("-price");
  await expect(page).toHaveURL(/sort=-price$/);
  // Same set, cheapest-first now last-ish; equal prices keep the API order, so not an exact reverse.
  await expect.poll(async () => (await names())[0]).toBe(asc.at(-1));
  expect([...(await names())].sort()).toEqual([...asc].sort());
  await page.goBack();
  await expect(page).toHaveURL(/sort=price$/);
  await expect(page.getByTestId("sort")).toHaveValue("price");
  await expect.poll(names).toEqual(asc);
  expect(errors).toEqual([]);
});

test("filters: load more and pagination", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto(BIG_CATEGORY);
  const total = await headerCount(page);
  expect(total).toBeGreaterThan(20);
  const first = await cards(page).count();
  await page.getByTestId("load-more").click();
  await expect.poll(() => cards(page).count()).toBeGreaterThan(first);
  await expect(page).toHaveURL(new RegExp(`${BIG_CATEGORY}\\?nacteno=2$`));

  await page.getByRole("link", { name: /^Strana 2/ }).click();
  await expect(page).toHaveURL(/\?page=2$/);
  await expect(page.getByRole("link", { name: /^Strana 2/ })).toHaveAttribute("aria-current", "page");
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`${BIG_CATEGORY}\\?nacteno=2$`));
  await expect(page.getByRole("link", { name: /^Strana 1/ })).toHaveAttribute("aria-current", "page");
  expect(errors).toEqual([]);
});

test("filters: direct filtered URL renders the state", async ({ page }) => {
  await page.goto(`${CATEGORY}?brands=48`);
  await expectCount(page, 1);
  await open(page);
  await expect(box(page, "Soukenka")).toBeChecked();
  await toggle(page, box(page, "Soukenka"), false);
  await expect(page).toHaveURL(new RegExp(`${CATEGORY}$`));
  await expectCount(page, 7);
});

test("filters: back from a product restores the filtered listing", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto(CATEGORY);
  await page.getByTestId("sort").selectOption("-price");
  await page.getByTestId("filter-instock").click();
  await expect(page).toHaveURL(/instock=1&sort=-price$/);
  await settled(page, "instock=1&sort=-price");
  const n = await headerCount(page);
  await expect(cards(page)).toHaveCount(n);
  const names = await cards(page).locator("h3").allTextContents();
  await cards(page).first().locator("a").first().click();
  await expect(page).not.toHaveURL(new RegExp(`${CATEGORY}(\\?|$)`));
  await page.goBack();
  await expect(page).toHaveURL(/instock=1&sort=-price$/);
  await expect(page.getByTestId("filter-instock")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("sort")).toHaveValue("-price");
  await settled(page, "instock=1&sort=-price");
  await expect.poll(() => cards(page).locator("h3").allTextContents()).toEqual(names);
  expect(errors).toEqual([]);
});

test("filters: decimal max price stays in the input and filters (en, EUR)", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/en/odevy/");
  await open(page);
  const to = sheet(page).getByLabel("To", { exact: true });
  await expect(sheet(page).getByText("€").first()).toBeVisible();
  await to.fill("19,60");
  await to.press("Enter");
  await expect(page).toHaveURL(/max=19\.60$/);
  await expect(to).toHaveValue("19.60");
  await settled(page, "max=19.60");
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  const texts = await cards(page).allTextContents();
  expect(texts.length).toBeGreaterThan(0);
  expect(texts.some((t) => t.includes("19.60"))).toBe(true);
  for (const t of texts) {
    const prices = [...t.matchAll(/€\s?(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
    expect(Math.min(...prices)).toBeLessThanOrEqual(19.6);
  }
  expect(errors).toEqual([]);
});

test("filters: integer max still works in cs", async ({ page }) => {
  await page.goto(`${CATEGORY}?max=500`);
  await open(page);
  await expect(sheet(page).getByLabel("Do", { exact: true })).toHaveValue("500");
  await expect(sheet(page).getByText("Kč").first()).toBeVisible();
});

test("filters: price hints are the real min and max with cents (en, EUR); the max hint keeps every product", async ({ page }) => {
  const priceOf = async (q: string) => {
    await page.goto(`/en/odevy/${q}`);
    const t = (await cards(page).first().textContent()) ?? "";
    return [...t.matchAll(/€\s?(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
  };
  const cheapest = Math.min(...(await priceOf("?sort=price")));
  const dearest = Math.max(...(await priceOf("?sort=-price")));
  await page.goto("/en/odevy/");
  const total = await headerCount(page);
  await open(page);
  const from = await sheet(page).getByLabel("From", { exact: true }).getAttribute("placeholder");
  const to = sheet(page).getByLabel("To", { exact: true });
  const toHint = (await to.getAttribute("placeholder")) ?? "";
  expect(Number(from?.replace(/^From /, ""))).toBeLessThanOrEqual(cheapest);
  expect(Number(from?.replace(/^From /, ""))).toBeGreaterThan(cheapest - 0.01);
  expect(Number(toHint.replace(/^To /, ""))).toBeGreaterThanOrEqual(dearest);
  expect(Number(toHint.replace(/^To /, ""))).toBeLessThan(dearest + 0.01);
  const maxValue = toHint.replace(/^To /, "");
  await to.fill(maxValue);
  await to.press("Enter");
  await settled(page, `max=${maxValue}`);
  await page.keyboard.press("Escape");
  expect(await headerCount(page)).toBe(total);
});

test("filters: price count updates while typing (debounced), without leaving the field", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto(CATEGORY);
  await open(page);
  const to = sheet(page).getByLabel("Do", { exact: true });
  const hi = Number((await to.getAttribute("placeholder"))?.match(/\d+/)?.[0]);
  const lo = Number((await sheet(page).getByLabel("Od", { exact: true }).getAttribute("placeholder"))?.match(/\d+/)?.[0]);
  await to.click();
  await to.pressSequentially(String(Math.floor((lo + hi) / 2)));
  await expect(page).toHaveURL(/max=\d+/);
  await expect.poll(() => applyCount(page)).toBeLessThan(7);
  expect(errors).toEqual([]);
});

test("filters: typing a max below the min never swaps the fields, even on confirm; fixing it does", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto(CATEGORY);
  await open(page);
  const from = sheet(page).getByLabel("Od", { exact: true });
  const to = sheet(page).getByLabel("Do", { exact: true });
  await from.click();
  await from.pressSequentially("100");
  await to.click();
  await to.pressSequentially("2");
  await page.waitForTimeout(500);
  await expect(from).toHaveValue("100");
  await expect(to).toHaveValue("2");
  await to.press("Enter");
  await expect(page).not.toHaveURL(/max=/);
  await expect(from).toHaveValue("100");
  await expect(to).toHaveValue("2");
  await to.pressSequentially("00");
  await to.press("Enter");
  await expect(page).toHaveURL(/min=100&max=200$/);
  await expect(from).toHaveValue("100");
  await expect(to).toHaveValue("200");
  expect(errors).toEqual([]);
});
