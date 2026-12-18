import { expect, test, type Page } from "@playwright/test";

// BB2: a gallery image tied to one colour selects that colour (URL, code, price, buy action, sticky label);
// neutral images keep the selection; a sold-out colour switches the buy area to the sold-out state.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

const thumbs = (page: Page) => page.locator('section[aria-label] ul button[aria-label]');
/** Phones hide the thumbnail strip (swipe + counter): pick by scrolling the track to that slide. */
async function pickShot(page: Page, i: number) {
  const thumb = thumbs(page).nth(i);
  if (await thumb.isVisible()) return thumb.click();
  await page.locator(".pdp-track").evaluate((el, n) => el.scrollTo({ left: el.clientWidth * n, behavior: "auto" }), i);
}
const colorButtons = (page: Page) => page.locator("fieldset[data-axis]").first().locator("button");
const thumbSrc = (page: Page, i: number) => thumbs(page).nth(i).locator("img").getAttribute("src");

interface Colour {
  label: string;
  code: string;
  firstThumb: string;
}

async function openAndCollect(page: Page, path: string): Promise<Colour[]> {
  await page.goto(path);
  await page.locator("[data-ready]").first().waitFor({ state: "attached" });
  const n = await colorButtons(page).count();
  const out: Colour[] = [];
  for (let i = 0; i < n; i++) {
    const btn = colorButtons(page).nth(i);
    if (await btn.isDisabled()) continue;
    await btn.click();
    await expect(btn).toHaveAttribute("aria-pressed", "true");
    out.push({ label: ((await btn.textContent()) ?? "").trim(), code: ((await page.getByTestId("pdp-code").textContent()) ?? "").trim(), firstThumb: (await thumbSrc(page, 0)) ?? "" });
  }
  return out;
}

test("thumbnail of another colour selects that colour; neutral image keeps it", async ({ page }, testInfo) => {
  test.skip(true, "V5-9b: the gallery shows only the chosen colour, so there are no other-colour thumbnails to pick; colour by photo swatch is covered by v5-9-pdp and v5-9b-pdp");
  test.setTimeout(90_000);
  const colours = await openAndCollect(page, "/tasky-a-batohy/mestsky-batoh/");
  expect(colours.length).toBeGreaterThan(2);
  const [first, second] = [colours[0]!, colours[1]!];
  // Back to the first colour, then tap the second colour's own photo.
  await colorButtons(page).filter({ hasText: first.label }).click();
  await expect(page.getByTestId("pdp-code")).toHaveText(first.code);
  const idx = await thumbs(page).evaluateAll((els, src) => els.findIndex((e) => e.querySelector("img")?.getAttribute("src") === src), second.firstThumb);
  expect(idx).toBeGreaterThan(0);
  const allSrc = () => thumbs(page).evaluateAll((els) => els.map((e) => e.querySelector("img")?.getAttribute("src")));
  const before = await allSrc();
  await pickShot(page, idx);
  await expect(page.getByTestId("pdp-code")).toHaveText(second.code);
  // The gallery does not reorder on its own pick: same order, the tapped photo stays the current one.
  await page.waitForTimeout(500);
  expect(await allSrc()).toEqual(before);
  await expect(thumbs(page).nth(idx)).toHaveAttribute("aria-current", "true");
  await expect(colorButtons(page).filter({ hasText: second.label })).toHaveAttribute("aria-pressed", "true");
  expect(page.url()).toContain("variant=");
  await expect(page.getByTestId("pdp-sticky").locator("button")).toContainText(second.label, { ignoreCase: true });
  await page.screenshot({ path: `tmp/shots/bb2-select-${testInfo.project.name}.png` });

  // Neutral image (not any colour's own photo): selection stays.
  const own = new Set(colours.map((c) => c.firstThumb));
  const neutral = await thumbs(page).evaluateAll((els, ownSrc) => els.findIndex((e) => !ownSrc.includes(e.querySelector("img")?.getAttribute("src") ?? "")), [...own]);
  if (neutral >= 0) {
    const url = page.url();
    await pickShot(page, neutral);
    await page.waitForTimeout(500);
    await expect(page.getByTestId("pdp-code")).toHaveText(second.code);
    expect(page.url()).toBe(url);
  }
});

test("sticky label names the colour at 360 px without overflow", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile");
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/tasky-a-batohy/mestsky-batoh/");
  await page.locator("[data-ready]").first().waitFor({ state: "attached" });
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight / 2));
  const btn = page.getByTestId("pdp-sticky").locator("button");
  await expect(btn).toContainText(/Přidat .+/);
  const fits = await btn.evaluate((b) => b.scrollWidth <= b.clientWidth + 1);
  expect(fits).toBe(true);
  await page.screenshot({ path: "tmp/shots/bb2-sticky-360.png" });
});

test("sold-out colour photo switches to the sold-out state", async ({ page }, testInfo) => {
  test.skip(true, "V5-9b: the gallery shows only the chosen colour, so there are no other-colour thumbnails to pick; colour by photo swatch is covered by v5-9-pdp and v5-9b-pdp");
  test.setTimeout(90_000);
  await page.goto("/nadobi/hrnek-z-kameniny/");
  await page.locator("[data-ready]").first().waitFor({ state: "attached" });
  // Find the sold-out colour: its swatch is enabled but carries the sr-only sold-out note.
  const soldBtn = colorButtons(page).filter({ has: page.locator(".sr-only") });
  test.skip((await soldBtn.count()) === 0, "no sold-out colour on this product");
  await soldBtn.first().click();
  await expect(page.getByText("Tahle varianta je teď vyprodaná.").first()).toBeVisible();
  const soldThumb = await thumbSrc(page, 0);
  const soldLabel = ((await soldBtn.first().textContent()) ?? "").replace(/,.*/, "").trim();
  // Switch to an in-stock colour, then tap the sold-out colour's photo.
  const ok = colorButtons(page).and(page.locator('[data-available="true"]')).first();
  await ok.click();
  await expect(page.getByTestId("pdp-add")).toHaveCount(1);
  const idx = await thumbs(page).evaluateAll((els, src) => els.findIndex((e) => e.querySelector("img")?.getAttribute("src") === src), soldThumb);
  expect(idx).toBeGreaterThan(0);
  await pickShot(page, idx);
  await expect(page.getByText("Tahle varianta je teď vyprodaná.").first()).toBeVisible();
  await expect(page.getByTestId("pdp-add")).toHaveCount(0);
  await expect(page.getByTestId("pdp-sticky").locator("button")).not.toContainText("Přidat");
  expect(soldLabel.length).toBeGreaterThan(0);
  await page.screenshot({ path: `tmp/shots/bb2-soldout-${testInfo.project.name}.png` });
});
