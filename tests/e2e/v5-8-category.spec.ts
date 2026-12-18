import { expect, test, type Page } from "@playwright/test";

// V5-8: category page in design v5 (limewash panel + photo, photo subcategories, text filter row, scene in the grid)
// and every filter path clicked through like a visitor: size, colour, price (CZK, EUR), sort, clearing, Back, phone sheet.

const CATEGORY = "/odevy/";
const SMALL = "/trika-a-kosile/";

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
const headerCount = async (page: Page) => Number((await page.getByTestId("category-count").textContent())?.match(/\d+/)?.[0]);
const settled = (page: Page, q: string) => expect(page.locator(`[data-listing-query="${q}"]:not([data-listing-pending])`)).toHaveCount(1);
const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1440) < 768;

test("v5 category: limewash panel, department photo, photo subcategories, scene on the 7th place", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto(CATEGORY);
  const head = page.getByTestId("category-header");
  await expect(head.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByTestId("category-count")).toHaveText(/^\d+ /);
  // The photo is the department header, and it really loaded.
  const photo = page.getByTestId("category-photo").locator("img");
  await expect(photo).toBeVisible();
  await expect.poll(() => photo.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  // Panel is the limewash, not white.
  const bg = await head.locator("div").nth(1).evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(bg).not.toBe("rgb(255, 255, 255)");
  if (isMobile(page)) {
    const [pb, hb] = await Promise.all([page.getByTestId("category-photo").boundingBox(), head.getByRole("heading", { level: 1 }).boundingBox()]);
    expect(pb!.y).toBeLessThan(hb!.y); // photo above the panel
  }
  // Subcategories: photo squares with names.
  const subs = page.getByRole("navigation", { name: "Podkategorie" }).getByRole("link");
  expect(await subs.count()).toBeGreaterThan(1);
  const firstImg = subs.first().locator("img");
  await expect(firstImg).toHaveCount(1);
  await firstImg.scrollIntoViewIfNeeded();
  await expect.poll(() => firstImg.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  // Scene: exactly one, right after 6 cards, links to a journal article.
  const scene = page.getByTestId("category-scene");
  await expect(scene).toHaveCount(1);
  const before = await scene.evaluate((el) => {
    let n = 0;
    for (let e = el.previousElementSibling; e; e = e.previousElementSibling) if (e.hasAttribute("data-product-card") || e.querySelector("[data-product-card]")) n++;
    return n;
  });
  expect(before).toBe(6);
  await expect(scene.getByRole("link")).toHaveAttribute("href", /\/denik-vylohy\//);
  if (!isMobile(page)) {
    const [sb, cb] = await Promise.all([scene.boundingBox(), cards(page).first().boundingBox()]);
    expect(sb!.width).toBeGreaterThan(cb!.width * 1.8); // 2x2
    expect(sb!.height).toBeGreaterThan(cb!.height * 1.5);
    // seam 4 px between neighbouring cards
    const [c1, c2] = await Promise.all([cards(page).nth(0).boundingBox(), cards(page).nth(1).boundingBox()]);
    expect(Math.round(c2!.x - (c1!.x + c1!.width))).toBe(4);
  }
  await page.screenshot({ path: `tmp/shots/v5-8-category-${testInfo.project.name}.png` });
  await scene.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `tmp/shots/v5-8-scene-${testInfo.project.name}.png` });
  // No scene once a filter is active.
  await page.goto(`${CATEGORY}?instock=1`);
  await expect(page.getByTestId("category-scene")).toHaveCount(0);
  expect(errors.filter((e) => !/Failed to load resource.*(40[34]|429)/.test(e))).toEqual([]);
});

test("v5 filters: size, colour, remove chip, clear, Back and Forward", async ({ page }, testInfo) => {
  test.skip(isMobile(page), "phone path is the bottom sheet test");
  const errors = trackErrors(page);
  await page.goto(CATEGORY);
  const total = await headerCount(page);
  const groups = page.getByTestId("filter-group");
  expect(await groups.count()).toBeGreaterThan(2);
  // Size group: button opens the sheet at that group.
  const sizeBtn = page.getByRole("button", { name: "Velikost", exact: true });
  await sizeBtn.click();
  await expect(sheet(page)).toBeVisible();
  const sizeBox = sheet(page).locator("fieldset[data-group^='p-']").filter({ hasText: "Velikost" }).first();
  await expect(sizeBox).toBeInViewport();
  const sizes = sizeBox.getByRole("checkbox");
  await sizes.first().click();
  await expect(page).toHaveURL(/\?p\.[\w-]+=/);
  await expect(sizeBtn).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => headerCount(page)).toBeLessThan(total);
  const afterSize = await headerCount(page);
  await expect(cards(page)).toHaveCount(afterSize);
  await page.screenshot({ path: `tmp/shots/v5-8-filters-open-${testInfo.project.name}.png` });
  // Colour (swatches) when the shop has the group.
  const colourBtn = page.getByRole("button", { name: "Barva", exact: true });
  if (await colourBtn.count()) {
    await colourBtn.click();
    const sw = sheet(page).locator("fieldset[data-group^='p-']").filter({ hasText: "Barva" }).getByRole("button", { pressed: false, disabled: false }).first();
    await sw.click();
    await expect(page).toHaveURL(/p\..*&p\.|p\.[\w-]+=[^&]+,|p\.[\w-]+=.*&/);
  }
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  // Remove through the active chip, then clear everything.
  const chips = page.getByTestId("active-chip");
  const n = await chips.count();
  expect(n).toBeGreaterThan(0);
  await chips.first().click();
  await expect(chips).toHaveCount(n - 1);
  if (n - 1 > 0) {
    await page.getByTestId("active-chips-clear").or(chips.first()).first().click();
  }
  // Back restores previous states one at a time, never an empty page.
  await page.goBack();
  await expect(cards(page).first()).toBeVisible();
  await page.goBack();
  await expect(cards(page).first()).toBeVisible();
  await page.goForward();
  await expect(cards(page).first()).toBeVisible();
  expect(errors.filter((e) => !/Failed to load resource.*(40[34]|429)/.test(e))).toEqual([]);
});

test("v5 filters: price (CZK), instock, sort, one-size filter pre-selects size on the detail", async ({ page }) => {
  test.skip(isMobile(page), "phone path is the bottom sheet test");
  const errors = trackErrors(page);
  await page.goto(SMALL);
  const total = await headerCount(page);
  await page.getByRole("button", { name: "Cena", exact: true }).click();
  const to = sheet(page).getByLabel("Do", { exact: true });
  await expect(to).toBeInViewport();
  const lo = Number((await sheet(page).getByLabel("Od", { exact: true }).getAttribute("placeholder"))?.match(/\d+/)?.[0]);
  const hi = Number((await to.getAttribute("placeholder"))?.match(/\d+/)?.[0]);
  await to.fill(String(Math.floor((lo + hi) / 2)));
  await to.press("Enter");
  await expect(page).toHaveURL(/max=\d+/);
  await expect(page.getByRole("button", { name: "Cena", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => headerCount(page)).toBeLessThan(total);
  await page.keyboard.press("Escape");
  await page.getByTestId("sort").selectOption("-price");
  await expect(page).toHaveURL(/max=\d+&sort=-price$/);
  await page.getByTestId("filter-instock").click();
  await expect(page).toHaveURL(/instock=1/);
  // One size: the card links with ?size= and the detail has it selected.
  await page.goto(SMALL);
  await page.getByRole("button", { name: "Velikost", exact: true }).click();
  await sheet(page).locator("fieldset[data-group^='p-']").filter({ hasText: "Velikost" }).getByRole("checkbox").first().click();
  await page.keyboard.press("Escape");
  const link = cards(page).first().locator("a[href*='size=']").first();
  if (await link.count()) {
    await link.click();
    await expect(page).toHaveURL(/size=/);
    await expect(page.locator("[aria-pressed='true'], [aria-checked='true']").first()).toBeVisible();
  }
  expect(errors.filter((e) => !/Failed to load resource.*(40[34]|429)/.test(e))).toEqual([]);
});

test("v5 filters: EUR decimal price on /en/ through the Price button", async ({ page }) => {
  test.skip(isMobile(page), "phone path is the bottom sheet test");
  await page.goto("/en/odevy/");
  await page.getByRole("button", { name: "Price", exact: true }).click();
  const to = sheet(page).getByLabel("To", { exact: true });
  await expect(to).toBeInViewport();
  await to.fill("19,60");
  await to.press("Enter");
  await expect(page).toHaveURL(/max=19\.60$/);
  await expect(to).toHaveValue("19.60");
  await settled(page, "max=19.60");
  await page.keyboard.press("Escape");
  await expect(cards(page).first()).toBeVisible();
  await page.goBack();
  await expect(page).not.toHaveURL(/max=/);
});

test("v5 filters: phone bottom sheet opens, selects, confirms and closes", async ({ page }, testInfo) => {
  test.skip(!isMobile(page), "desktop uses the drawer");
  const errors = trackErrors(page);
  await page.goto(SMALL);
  const total = await headerCount(page);
  await page.getByTestId("more-filters").click();
  await expect(sheet(page)).toBeVisible();
  // A real bottom sheet: glued to the bottom edge, full width, not full height.
  const vp = page.viewportSize()!;
  await expect.poll(async () => {
    const b = await sheet(page).boundingBox();
    return b ? Math.round(b.y + b.height) : 0;
  }).toBe(vp.height);
  const box = (await sheet(page).boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(vp.width - 1);
  expect(box.height).toBeLessThan(vp.height * 0.92);
  await page.screenshot({ path: `tmp/shots/v5-8-sheet-${testInfo.project.name}.png` });
  await sheet(page).getByRole("checkbox").first().click();
  await expect(page).toHaveURL(/\?/);
  await expect(page.getByTestId("filter-count")).toHaveText("1");
  // The apply button shows the unfiltered count until the filtered result arrives: wait for it before reading.
  await expect.poll(() => headerCount(page)).toBeLessThan(total);
  const shown = await page.getByTestId("filters-apply").textContent();
  const n = Number(shown?.match(/\d+/)?.[0]);
  await page.getByTestId("filters-apply").click();
  await expect(sheet(page)).toBeHidden();
  await expect(cards(page)).toHaveCount(n);
  expect(n).toBeLessThanOrEqual(total);
  // Reopen and close with the X, then Back removes the filter.
  await page.getByTestId("more-filters").click();
  await sheet(page).getByRole("button", { name: "Zavřít" }).click();
  await expect(sheet(page)).toBeHidden();
  await page.goBack();
  await expect(page).not.toHaveURL(/\?/);
  await expect(cards(page)).toHaveCount(total);
  // Sort on the phone.
  await page.getByTestId("sort").selectOption("price");
  await expect(page).toHaveURL(/sort=price$/);
  expect(errors.filter((e) => !/Failed to load resource.*(40[34]|429)/.test(e))).toEqual([]);
});
