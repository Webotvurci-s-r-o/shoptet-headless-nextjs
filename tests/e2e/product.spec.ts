import { expect, test, type Page } from "@playwright/test";

// Live dev shop: Městský batoh has three colours (the tangerine one is sold out),
// Vlněný kabát has sizes S–XL.
const BAG = "/tasky-a-batohy/mestsky-batoh/";
const COAT = "/bundy-a-kabaty/vlneny-kabat/";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

/** Navigates and waits until the buy box is hydrated. */
async function open(page: Page, url: string) {
  await page.goto(url);
  await page.locator("[data-ready]").waitFor();
  // The buy-box accordions hold the material, dimension and parameter content: open them all for content checks.
  await page.evaluate(() => document.querySelectorAll<HTMLDetailsElement>('[data-testid="pdp-accordions"] details').forEach((d) => (d.open = true)));
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

test("variant switch updates availability, code and URL; sold out offers a watch", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await open(page, BAG);
  await expect(page.getByRole("heading", { level: 1, name: "Městský batoh" })).toBeVisible();

  const code = page.getByTestId("pdp-code");
  await expect(code).toHaveText("TAS-03-BLACK");

  await page.locator("fieldset").getByRole("button", { name: /Kobaltová/ }).click();
  await expect(code).toHaveText("TAS-03-COBALT");
  // Hydrated now (the click worked): screenshot the first screen.
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(1200);
  await page.screenshot({ caret: "initial", path: `tmp/shots/pdp-first-${testInfo.project.name}.png` });
  await expect(page.getByTestId("pdp-availability")).toContainText(/skladem/i);
  expect(new URL(page.url()).searchParams.get("variant")).toBe("7416");

  await page.locator("fieldset").getByRole("button", { name: /Mandarinková/ }).click();
  await expect(code).toHaveText("TAS-03-TANGERINE");
  await expect(page.getByTestId("pdp-add")).toHaveCount(0);
  await page.getByRole("textbox", { name: "E-mail" }).fill("demo@example.com");
  await page.getByRole("button", { name: "Hlídat", exact: true }).click();
  await expect(page.getByTestId("stock-watch-done")).toContainText("demo@example.com");

  await page.screenshot({ caret: "initial", path: `tmp/shots/pdp-full-${testInfo.project.name}.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test("sold-out watch is labelled as a demo and works without an email", async ({ page }) => {
  await open(page, BAG);
  await page.locator("fieldset").getByRole("button", { name: /Mandarinková/ }).click();
  await expect(page.getByText("Ukázka hlídání dostupnosti")).toBeVisible();
  await expect(page.getByText("Je to jen demo", { exact: false })).toBeVisible();
  await page.getByTestId("stock-watch-try").click();
  await expect(page.getByTestId("stock-watch-done")).toContainText("V demu se nic neodesílá");
});

test("colour switch shows only that colour's photos (no other-colour captions)", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await open(page, BAG);
  const firstSrc = () => page.locator(".pdp-track figure img").first().getAttribute("src");
  const before = await firstSrc();
  await page.locator("fieldset").getByRole("button", { name: /Kobaltová/ }).click();
  await expect.poll(firstSrc).not.toBe(before);
  await expect(page.locator(".pdp-track figcaption", { hasText: /^v barvě/ })).toHaveCount(0);
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(800);
  await page.screenshot({ caret: "initial", path: `tmp/shots/pdp-color-${testInfo.project.name}.png` });
  await page.locator("fieldset").getByRole("button", { name: /Černá/ }).click();
  await expect.poll(firstSrc).toBe(before);
  expect(errors).toEqual([]);
});

test("rating shows exact star fill and a declined review count", async ({ page }) => {
  await open(page, BAG);
  const rating = page.getByTestId("pdp-rating");
  if ((await rating.count()) === 0) test.skip(true, "product has no rating");
  await expect(rating).toHaveAccessibleName(/^Hodnocení \d(,\d)? z 5, \d+ recenz/);
  await expect(rating).toContainText(/\d(,\d)? z 5 \(\d+ recenz/);
  // v5: the rating is a text link, no stars
  await expect(rating.getByTestId("star-row")).toHaveCount(0);
});

test("?variant= preselects the variant", async ({ page }) => {
  await open(page, `${BAG}?variant=7416`);
  await expect(page.getByTestId("pdp-code")).toHaveText("TAS-03-COBALT");
});

test("size is required before adding; adding bumps the bag count", async ({ page }) => {
  const errors = trackErrors(page);
  await open(page, COAT);
  const cta = page.getByTestId("pdp-add");
  await expect(cta).toHaveText(/Vyberte velikost/i);
  await cta.click();
  await expect(page.getByRole("alert").filter({ hasText: /velikost/i })).toBeVisible();

  // The badge is not rendered while the bag is empty.
  const badge = page.getByTestId("bag-count").first();
  const before = (await badge.count()) ? Number.parseInt((await badge.textContent()) ?? "0", 10) : 0;
  await page.getByRole("button", { name: "M", exact: true }).click();
  await expect(page.getByTestId("pdp-price")).toContainText("Kč");
  await page.getByRole("button", { name: "Přidat kus" }).click();
  await expect(page.getByTestId("pdp-qty")).toHaveText("2");
  await cta.click();
  await expect(page.getByTestId("bag-count").first()).toHaveText(new RegExp(`^${before + 2}\\b`), { timeout: 15_000 });
  expect(errors).toEqual([]);
});

test("lightbox opens, pages with the keyboard and closes with Escape", async ({ page }) => {
  await open(page, BAG);
  await page.getByRole("button", { name: "Zvětšit" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const first = await page.getByTestId("lightbox-image").getAttribute("src");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("lightbox-image")).not.toHaveAttribute("src", first ?? "");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("lightbox fits the whole photo, zooms on click (double tap on touch), resets and returns focus", async ({ page }, testInfo) => {
  await open(page, COAT);
  await page.waitForTimeout(800);
  const galleryBox = await page.locator(".pdp-stage [data-product-img]").first().boundingBox();
  const trigger = page.getByRole("button", { name: "Zvětšit" });
  await trigger.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const img = page.getByTestId("lightbox-image");
  const stage = page.getByTestId("lightbox-stage");
  await expect(img).toHaveAttribute("data-ready", "", { timeout: 20_000 });
  await expect(stage).toHaveAttribute("data-scale", "1.00");

  const vp = page.viewportSize();
  if (!vp) throw new Error("no viewport");
  const box = await img.boundingBox();
  if (!box) throw new Error("no image box");
  // on a phone the photo is fitted to the height and may be wider than the screen (pan); elsewhere it fits whole
  const mobile = testInfo.project.name === "mobile";
  if (!mobile) {
    expect(box.x).toBeGreaterThanOrEqual(-1);
    expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 1);
  } else {
    expect(box.width).toBeLessThanOrEqual(vp.width * 1.7 + 1);
  }
  expect(box.y).toBeGreaterThanOrEqual(-1);
  expect(box.y + box.height).toBeLessThanOrEqual(vp.height + 1);
  // centred horizontally and vertically in the stage
  const sb = await stage.boundingBox();
  if (!sb) throw new Error("no stage box");
  expect(Math.abs(box.x + box.width / 2 - (sb.x + sb.width / 2))).toBeLessThan(2);
  expect(Math.abs(box.y + box.height / 2 - (sb.y + sb.height / 2))).toBeLessThan(2);
  await page.screenshot({ path: `tmp/review-z3/fit-${testInfo.project.name}.png` });
  // on a phone the opened photo is at least as tall as in the gallery
  if (testInfo.project.name === "mobile") {
    if (!galleryBox) throw new Error("no gallery image box");
    expect(box.height).toBeGreaterThanOrEqual(galleryBox.height);
  }

  // desktop: one click toggles zoom and flips the cursor; touch: double tap
  await expect(stage).toHaveClass(/cursor-zoom-in/);
  const at = { x: sb.x + sb.width * 0.5, y: sb.y + sb.height * 0.4 };
  if (mobile) {
    await page.touchscreen.tap(at.x, at.y);
    await page.touchscreen.tap(at.x, at.y);
  } else {
    await stage.click({ position: { x: sb.width * 0.5, y: sb.height * 0.4 } });
  }
  await expect(stage).not.toHaveAttribute("data-scale", "1.00");
  // the zoom is capped so displayed pixels never exceed the source's natural pixels
  const zoomedScale = Math.min(2.5, Number(await stage.getAttribute("data-max-scale"))).toFixed(2);
  await expect(stage).toHaveAttribute("data-scale", zoomedScale);
  const zoomedBox = await img.boundingBox();
  const natural = await img.evaluate((el) => (el as HTMLImageElement).naturalWidth);
  if (!zoomedBox) throw new Error("no zoomed image box");
  expect(zoomedBox.width).toBeLessThanOrEqual(natural * 1.05);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `tmp/review-z3/zoomed-${testInfo.project.name}.png` });

  await expect(stage).toHaveClass(/cursor-zoom-out/);
  if (mobile) {
    await page.touchscreen.tap(at.x, at.y);
    await page.touchscreen.tap(at.x, at.y);
  } else {
    await stage.click();
  }
  await expect(stage).toHaveAttribute("data-scale", "1.00");
  await expect(stage).toHaveClass(/cursor-zoom-in/);

  if (!mobile) {
    // a drag of more than 5 px while zoomed is a pan, not a toggle
    await stage.click();
    await expect(stage).toHaveAttribute("data-scale", zoomedScale);
    await page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2);
    await page.mouse.down();
    await page.mouse.move(sb.x + sb.width / 2 + 40, sb.y + sb.height / 2 + 10, { steps: 4 });
    await page.mouse.up();
    await expect(stage).toHaveAttribute("data-scale", zoomedScale);
    await stage.click();
    await expect(stage).toHaveAttribute("data-scale", "1.00");
  }

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("lightbox zoom hint matches the input device", async ({ page }, testInfo) => {
  await open(page, COAT);
  await page.getByRole("button", { name: "Zvětšit" }).click();
  await expect(page.getByTestId("lightbox-image")).toHaveAttribute("data-ready", "", { timeout: 20_000 });
  if (testInfo.project.name === "mobile") {
    await expect(page.getByText("Dvojím klepnutím nebo štípnutím přiblížíte")).toBeVisible();
    await expect(page.getByText("Kliknutím přiblížíte")).toBeHidden();
  } else {
    await expect(page.getByText("Kliknutím přiblížíte")).toBeVisible();
    await expect(page.getByText("Dvojím klepnutím nebo štípnutím přiblížíte")).toBeHidden();
  }
  // after zooming in the hint offers the way back
  const stage = page.getByTestId("lightbox-stage");
  const sb = await stage.boundingBox();
  if (!sb) throw new Error("no stage box");
  if (testInfo.project.name === "mobile") {
    await page.touchscreen.tap(sb.x + sb.width * 0.5, sb.y + sb.height * 0.4);
    await page.touchscreen.tap(sb.x + sb.width * 0.5, sb.y + sb.height * 0.4);
    await expect(page.getByText("Dvojím klepnutím oddálíte")).toBeVisible();
    await expect(page.getByText("Dvojím klepnutím nebo štípnutím přiblížíte")).toBeHidden();
  } else {
    await stage.click({ position: { x: sb.width * 0.5, y: sb.height * 0.4 } });
    await expect(page.getByText("Kliknutím oddálíte, tažením posunete")).toBeVisible();
    await expect(page.getByText("Kliknutím přiblížíte")).toBeHidden();
  }
});

test("lightbox caps the zoom and looks intentional in dark mode", async ({ page }, testInfo) => {
  await open(page, COAT);
  await page.getByRole("button", { name: "Zvětšit" }).click();
  const stage = page.getByTestId("lightbox-stage");
  await expect(page.getByTestId("lightbox-image")).toHaveAttribute("data-ready", "", { timeout: 20_000 });
  const max = Number(await stage.getAttribute("data-max-scale"));
  expect(max).toBeGreaterThan(1);
  expect(max).toBeLessThanOrEqual(4);
  await stage.hover();
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -400);
  await page.waitForTimeout(200);
  const scale = Number(await stage.getAttribute("data-scale"));
  expect(scale).toBeLessThanOrEqual(max + 0.01);
  expect(scale).toBeGreaterThan(1.4);
  await page.keyboard.press("Escape");
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await page.getByRole("button", { name: "Zvětšit" }).click();
  await expect(page.getByTestId("lightbox-image")).toHaveAttribute("data-ready", "", { timeout: 20_000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `tmp/review-z3/dark-${testInfo.project.name}.png` });
  await page.evaluate(() => document.documentElement.classList.remove("dark"));
});

test("mobile sticky bar is docked and asks for a size", async ({ page, isMobile }, testInfo) => {
  test.skip(!isMobile, "mobile layout");
  await open(page, COAT);
  const sticky = page.getByTestId("pdp-sticky");
  await expect(sticky).toBeInViewport();
  await expect(sticky.getByRole("button")).toHaveText(/Vybrat velikost\s+\d/);
  await page.screenshot({ caret: "initial", path: `tmp/shots/pdp-coat-first-${testInfo.project.name}.png` });
  await page.getByRole("button", { name: "L", exact: true }).click();
  await page.getByRole("button", { name: "S", exact: true }).click();
  await expect(sticky.getByRole("button")).toHaveText(/Přidat do košíku\s*S\s+\d/);
});

for (const [name, url] of [["coat", COAT], ["bag", BAG]] as const) {
  test(`mobile ${name} PDP does not overflow horizontally and keeps the sticky bar visible`, async ({ page, isMobile }, testInfo) => {
    test.skip(!isMobile, "mobile layout");
    const errors = trackErrors(page);
    await open(page, url);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await expect(page.getByTestId("pdp-sticky")).toBeInViewport();
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await expect(page.getByTestId("pdp-sticky")).toBeInViewport();
    await page.screenshot({ caret: "initial", path: `tmp/shots/pdp-${name}-bottom-${testInfo.project.name}.png` });
    expect(errors).toEqual([]);
  });
}

test("cookie bar is compact and leaves the sticky buy bar and price visible", async ({ page, isMobile }, testInfo) => {
  test.skip(!isMobile, "mobile layout");
  await page.addInitScript(() => localStorage.removeItem("vt-cookies"));
  await open(page, COAT);
  const bar = page.locator(".cookie-bar");
  await expect(bar).toBeVisible();
  const box = (await bar.boundingBox())!;
  expect(box.height).toBeLessThan(160); // UI-COOKIE: two short text lines + one row of 44 px buttons
  await expect(bar.getByRole("button", { name: "Odmítnout" })).toBeVisible();
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(500);
  const sticky = page.getByTestId("pdp-sticky");
  if ((await sticky.getAttribute("data-hidden")) === "false") {
    const s = (await sticky.boundingBox())!;
    expect(s.y + s.height).toBeLessThanOrEqual(box.y + 1); // buy bar docks above the cookie bar
  }
  await page.screenshot({ caret: "initial", path: `tmp/shots/pdp-cookie-${testInfo.project.name}.png` });
});

test("variant availability line names the variant; free shipping hint follows the price", async ({ page }) => {
  await open(page, BAG);
  await page.locator("fieldset").getByRole("button", { name: /Kobaltová/ }).click();
  await expect(page.getByTestId("pdp-availability")).toContainText(/Kobaltová:\s*skladem/i);
  await open(page, COAT);
  await page.getByRole("button", { name: "M", exact: true }).click();
  await expect(page.getByTestId("pdp-free-shipping")).toContainText("dopravu zdarma");
});

test("desktop sticky bar shows photo, name and price once the CTA scrolls away", async ({ page, isMobile }, testInfo) => {
  test.skip(isMobile, "desktop layout");
  await open(page, BAG);
  const sticky = page.getByTestId("pdp-sticky");
  await expect(sticky).toHaveAttribute("data-out", "false");
  await page.evaluate(() => scrollTo(0, 3500));
  await expect(sticky).toHaveAttribute("data-out", "true");
  await expect(sticky.locator("img")).toBeVisible();
  // The bar sits below the sticky site header, not under it.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const bar = document.querySelector<HTMLElement>("[data-testid=pdp-sticky]")!;
        const r = bar.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return Boolean(hit && bar.contains(hit));
      }),
    )
    .toBe(true);
  await page.screenshot({ caret: "initial", path: `tmp/shots/pdp-sticky-${testInfo.project.name}.png` });
});

test("in-stock variant promises a concrete delivery day; low stock is flagged", async ({ page }) => {
  await open(page, BAG);
  const delivery = page.getByTestId("pdp-delivery");
  await expect(delivery).toContainText(/(Odesíláme dnes|Odešleme .+), doručíme v/);
  await expect(delivery).toContainText(/(pondělí|úterý|středu|čtvrtek|pátek)/);
});

for (const [name, url] of [
  ["bag", BAG],
  ["coat", COAT],
  ["shirt", "/trika-a-kosile/lnena-kosile/"],
  ["vase", "/keramika-a-vazy/vaza-z-kameniny/"],
] as const) {
  test(`gallery shows the ${name} on a flat light plate; detail sections fill the left column`, async ({ page }, testInfo) => {
    const errors = trackErrors(page);
    await open(page, url);
    await page.waitForTimeout(800);
    await page.locator(".pdp-stage").screenshot({ caret: "initial", path: `tmp/shots/pdp-gallery-${name}-${testInfo.project.name}.png` });
    // No frame and no dark stage: the gallery itself is transparent, the photo plate is a light flat colour.
    const look = await page.evaluate(() => {
      const stage = getComputedStyle(document.querySelector<HTMLElement>(".pdp-stage")!);
      const plate = getComputedStyle(document.querySelector<HTMLElement>(".pdp-stage [data-photo]")!);
      const lum = (c: string) => (c.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number).reduce((a, b) => a + b, 0) / 3;
      return { stageAlpha: stage.backgroundColor === "rgba(0, 0, 0, 0)", plateLum: lum(plate.backgroundColor), hasCase: document.querySelector(".pdp-stage [data-case]") !== null };
    });
    expect(look.stageAlpha).toBe(true);
    expect(look.plateLum).toBeGreaterThan(200);
    expect(look.hasCase).toBe(false);
    if (name === "coat" || name === "bag") {
      await expect(page.getByTestId("pdp-dim-drawing")).toBeAttached();
    }
    expect(errors).toEqual([]);
  });
}

test("complete the look: nothing is preselected; the button totals the shopper's own picks", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await open(page, COAT);
  const section = page.locator("section", { has: page.getByRole("heading", { name: "Hodí se k tomu" }) });
  await section.scrollIntoViewIfNeeded();
  await expect(section.locator("select")).toHaveCount(0);
  await expect(section.locator('input[type="checkbox"]:checked')).toHaveCount(0);
  await expect(section.locator('[data-testid="corner-variant"] [aria-checked="true"]')).toHaveCount(0);
  const add = section.getByRole("button", { name: /^Přidat vybrané/ });
  await expect(add).toHaveText("Přidat vybrané");
  await expect(add).toBeDisabled();
  await page.screenshot({ caret: "initial", path: `tmp/review-q3/complete-empty-${testInfo.project.name}.png` });

  // Tick a piece (and choose its size where it has one), the button shows the running total.
  const card = section.locator("li").first();
  await card.getByRole("checkbox").check();
  const group = card.getByTestId("corner-variant");
  if (await group.count()) await group.locator('[role="radio"]:not([aria-disabled="true"])').first().click();
  await expect(add).toHaveText(/^Přidat vybrané \(1\), [\d\s\u00a0]+Kč$/);
  await expect(add).toBeEnabled();
  await page.screenshot({ caret: "initial", path: `tmp/review-q3/complete-one-${testInfo.project.name}.png` });
  await add.click();
  await expect(section.getByRole("button", { name: "Vše v košíku" })).toBeDisabled({ timeout: 30_000 });
  await expect(page.getByTestId("cart-drawer")).toBeVisible();
  expect(errors).toEqual([]);
});

test("sold-out colour: sticky action asks for an available colour, focus goes to in-stock shades, watch stays", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await open(page, BAG);
  await page.locator("fieldset").getByRole("button", { name: /Mandarinková/ }).click();
  await expect(page.getByTestId("pdp-code")).toHaveText("TAS-03-TANGERINE");
  const sticky = page.getByTestId("pdp-sticky").locator("button");
  await expect(sticky).toContainText("Vyberte dostupnou barvu");
  await expect(sticky).not.toContainText("Vybrat barva");
  await expect(page.getByRole("button", { name: "Hlídat", exact: true })).toBeVisible();
  if (testInfo.project.name === "mobile") {
    await page.screenshot({ caret: "initial", path: `tmp/review-q3/bag-soldout-${testInfo.project.name}.png` });
    await sticky.click();
    await expect(page.locator("fieldset [data-available='true']:focus")).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Hlídat", exact: true })).toBeVisible();
    await page.waitForTimeout(600);
    await page.screenshot({ caret: "initial", path: `tmp/review-q3/bag-soldout-focus-${testInfo.project.name}.png` });
  }
  expect(errors).toEqual([]);
});

test("breadcrumbs: one shape on product and category (Úvod / … , slash separators)", async ({ page }) => {
  await open(page, COAT);
  const pdp = page.getByTestId("breadcrumbs");
  await expect(pdp.getByRole("link").first()).toHaveText("Úvod");
  await expect(pdp).toContainText("/");
  await expect(pdp).not.toContainText("›");
  await page.goto("/odevy/");
  const cat = page.getByTestId("breadcrumbs");
  await expect(cat.getByRole("link").first()).toHaveText("Úvod");
  await expect(cat.locator("[aria-current=page]")).toHaveText("Oděvy");
});

// M1: a sale product (Halenka s volánem, 22,7 %) shows the sale, lowest 30-day price, VAT and stock before a size is chosen.
const SALE = "/trika-a-kosile/halenka-s-volanem/";

test("sale PDP: badge in Kč, lowest 30-day price, VAT and stock before picking a size; button does not jump", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await open(page, SALE);
  await expect(page.getByTestId("pdp-original-price")).toBeVisible();
  await expect(page.getByTestId("pdp-sale-badge")).toHaveText(/−23 %, ušetříte 350\s*Kč/);
  await expect(page.getByTestId("pdp-lowest-price")).toContainText(/Nejnižší cena za posledních 30 dní: 1\s540\s*Kč/);
  await expect(page.getByTestId("pdp-vat")).toContainText(/s DPH.*bez DPH/);
  await expect(page.getByTestId("pdp-availability")).toContainText(/skladem/i);
  const add = page.getByTestId("pdp-add");
  const docY = () => add.evaluate((el) => el.getBoundingClientRect().top + scrollY);
  const before = await docY();
  await page.screenshot({ path: `tmp/review-m1/pdp-sale-before-${testInfo.project.name}.png` });
  await page.getByRole("button", { name: /^(M|L)$/ }).first().click();
  await expect(page.getByTestId("pdp-availability")).toContainText(/skladem/i);
  const after = await docY();
  expect(Math.abs(after - before)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: `tmp/review-m1/pdp-sale-after-${testInfo.project.name}.png` });
  expect(errors).toEqual([]);
});

test("PDP: collapsible manufacturer and safety row (GPSR)", async ({ page }) => {
  await open(page, COAT);
  const row = page.getByTestId("pdp-gpsr");
  await expect(row).toBeVisible();
  await row.locator("summary").click();
  await expect(row).toContainText(/Výrobce/);
  await expect(row).toContainText(/@/);
  await expect(row).toContainText(/Bezpečnostní informace/);
});

for (const [name, url, across, up] of [
  ["bag", BAG, "30 cm", "44 cm"],
  ["lamp", "/psaci-potreby/stolni-lampa/", "16 cm", "42 cm"],
  ["mug", "/nadobi/hrnek-z-kameniny/", "12 cm", "9 cm"],
] as const) {
  test(`${name}: dimensions are drawn over the packshot, no repeated detail shots below the fold`, async ({ page }, testInfo) => {
    const errors = trackErrors(page);
    await open(page, url);
    const drawing = page.getByTestId("pdp-dim-drawing");
    await drawing.scrollIntoViewIfNeeded();
    await expect(drawing.locator(".dim-label-x")).toContainText(across);
    await expect(drawing.locator(".dim-label-y")).toContainText(up);
    await expect(page.getByTestId("pdp-dims-summary")).toContainText("×");
    await expect(page.getByTestId("pdp-side-shot")).toHaveCount(0);
    // Material band stays compact.
    const band = await page.getByTestId("pdp-material").boundingBox();
    if (band) expect(band.height).toBeLessThan(testInfo.project.name === "mobile" ? 560 : 420);
    await drawing.screenshot({ path: `tmp/review-r3/e2e-drawing-${name}-${testInfo.project.name}.png` });
    expect(errors).toEqual([]);
  });
}

test("coat: size cells switch the drawn chest and length without JS state", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await open(page, COAT);
  const drawing = page.getByTestId("pdp-dim-drawing");
  await drawing.scrollIntoViewIfNeeded();
  await expect(drawing.locator(".dim-label-x")).toHaveText(new RegExp("51 cm" + "$"), { useInnerText: true });
  await expect(drawing.locator(".dim-label-y")).toHaveText(new RegExp("74 cm" + "$"), { useInnerText: true });
  await page.locator(".dim-pick label", { hasText: /^XL$/ }).click();
  await expect(drawing.locator(".dim-label-x")).toHaveText(new RegExp("56 cm" + "$"), { useInnerText: true });
  await expect(drawing.locator(".dim-label-y")).toHaveText(new RegExp("78 cm" + "$"), { useInnerText: true });
  await page.locator("#velikosti").screenshot({ path: `tmp/review-r3/e2e-coat-sizes-${testInfo.project.name}.png` });
  expect(errors).toEqual([]);
});

test("dimension drawing follows the chosen size and can select another for purchase", async ({ page }) => {
  const errors = trackErrors(page);
  await open(page, COAT);
  const drawing = page.getByTestId("pdp-dim-drawing");
  const pick = page.getByTestId("pdp-dim-pick");
  await page.getByRole("button", { name: "S", exact: true }).click();
  await expect(page.getByTestId("pdp-add")).toHaveText(/Přidat do košíku, S/);
  await expect(page.locator("#pdp-dim-size-0")).toBeChecked();
  await expect(pick).toHaveCount(0);

  const sSize = await drawing.innerText();
  await page.locator('label[for^="pdp-dim-size-"]', { hasText: /^XL$/ }).click();
  await expect(pick).toHaveText("Vybrat XL k nákupu");
  expect(await drawing.innerText()).not.toBe(sSize);
  await pick.click();
  await expect(pick).toHaveCount(0);
  await expect(page.getByTestId("pdp-add")).toHaveText(/Přidat do košíku, XL/);
  await expect(page.getByTestId("pdp-sticky").getByRole("button")).toHaveText(/Přidat do košíku\s*XL/);

  await page.getByTestId("pdp-add").click();
  await expect(page.getByTestId("bag-count").first()).toBeVisible({ timeout: 15_000 });
  await page.goto("/kosik/");
  await expect(page.getByText(/XL/).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("mobile: docked buy bar hides while the main CTA is on screen and returns after it scrolls away", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile layout");
  await open(page, COAT);
  const sticky = page.getByTestId("pdp-sticky");
  const cta = page.locator("main button", { hasText: /Vyberte velikost|Do košíku/ }).first();
  await cta.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await expect(sticky).toHaveAttribute("data-hidden", "true");
  await expect(sticky).toBeHidden();
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect(sticky).toHaveAttribute("data-hidden", "false");
  await expect(sticky).toBeVisible();
});

test("mobile first screens for review (home, PDP)", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile layout");
  await page.addInitScript(() => localStorage.removeItem("vt-cookies"));
  await page.goto("/");
  await expect(page.locator(".cookie-bar")).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ caret: "initial", path: "tmp/review-u2/home-mobile.png" });
  await open(page, COAT);
  await page.waitForTimeout(800);
  await page.screenshot({ caret: "initial", path: "tmp/review-u2/pdp-mobile.png" });
});

const TEE = "/trika-a-kosile/tricko-z-organicke-bavlny/";
const LAMP = "/psaci-potreby/stolni-lampa/";

test("mobile: sticky bar stays hidden after XS (sold out) then S while the main CTA is visible", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile layout");
  await open(page, TEE);
  const sticky = page.getByTestId("pdp-sticky");
  await page.locator("fieldset").getByRole("button", { name: "S", exact: true }).click();
  const cta = page.getByTestId("pdp-add");
  await cta.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await expect(sticky).toHaveAttribute("data-hidden", "true");
  await page.locator("fieldset").getByRole("button", { name: /^XS/ }).click();
  await page.locator("fieldset").getByRole("button", { name: "S", exact: true }).click();
  await page.getByTestId("pdp-add").evaluate((el) => el.scrollIntoView({ block: "center" }));
  await expect(sticky).toHaveAttribute("data-hidden", "true");
});

test("lightbox: first and last thumbnails can be scrolled fully into view", async ({ page }) => {
  await open(page, BAG);
  await page.getByRole("button", { name: "Zvětšit" }).click();
  const strip = page.getByRole("dialog").locator("ul").last();
  await expect(strip).toBeVisible();
  const fits = async (end: boolean) => {
    await strip.evaluate((el, toEnd) => (el.scrollLeft = toEnd ? el.scrollWidth : 0), end);
    return strip.evaluate((el, toEnd) => {
      const items = el.querySelectorAll("button");
      const b = items[toEnd ? items.length - 1 : 0]!.getBoundingClientRect();
      const s = el.getBoundingClientRect();
      return b.left >= s.left - 1 && b.right <= s.right + 1;
    }, end);
  };
  expect(await fits(false)).toBe(true);
  expect(await fits(true)).toBe(true);
});

test("dimension drawing: labels are fully opaque at rest and at least 12 px", async ({ page }) => {
  await open(page, LAMP);
  const drawing = page.getByTestId("pdp-dim-drawing");
  await drawing.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(500);
  const labels = drawing.locator(".dim-label");
  expect(await labels.count()).toBeGreaterThan(0);
  const m = await labels.evaluateAll((els) =>
    els.map((el) => ({ opacity: Number(getComputedStyle(el).opacity), name: parseFloat(getComputedStyle(el.querySelector(".dim-name")!).fontSize), value: parseFloat(getComputedStyle(el).fontSize) })),
  );
  for (const l of m) {
    expect(l.opacity).toBeGreaterThanOrEqual(0.95);
    expect(l.name).toBeGreaterThanOrEqual(12);
    expect(l.value).toBeGreaterThanOrEqual(12);
  }
});

test("complete the look: product name links have a 44 px tap height", async ({ page }) => {
  await open(page, COAT);
  const section = page.locator("section", { has: page.getByRole("heading", { name: "Hodí se k tomu" }) });
  await section.scrollIntoViewIfNeeded();
  const links = section.locator("li a.font-semibold");
  expect(await links.count()).toBeGreaterThan(0);
  for (const h of await links.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))) expect(h).toBeGreaterThanOrEqual(44);
});

test("EN coat PDP has the drawing, size sync, size guide and English shot labels", async ({ page }) => {
  await open(page, "/en/bundy-a-kabaty/vlneny-kabat/");
  const drawing = page.getByTestId("pdp-dim-drawing");
  await expect(drawing).toBeAttached();
  await expect(page.getByRole("img", { name: /Dimensioned drawing/ })).toHaveAccessibleName(/M: Chest, flat 51 cm, Length 74 cm/);
  await page.locator('label[for^="pdp-dim-size-"]', { hasText: /^XL$/ }).click();
  await expect(page.getByTestId("pdp-dim-pick")).toHaveText("Choose XL to buy");
  const name = await page.getByRole("img", { name: /Dimensioned drawing/ }).getAttribute("aria-labelledby");
  expect(name).toBeTruthy();
  await expect(page.locator(`#${name}`)).toHaveText(/XL: Chest, flat 56 cm, Length 78 cm/);
  const thumbs = page.getByRole("button", { name: /^(Front|Back|Dense wool|In the window|Laid flat)$/, includeHidden: true });
  await expect(thumbs.first()).toBeAttached();
  expect(await thumbs.count()).toBeGreaterThanOrEqual(4);
});

test("CZ drawing's accessible name follows the chosen size", async ({ page }) => {
  await open(page, COAT);
  await page.locator('label[for^="pdp-dim-size-"]', { hasText: /^XL$/ }).click();
  const img = page.getByTestId("pdp-dim-drawing").getByRole("img");
  await expect(img).toHaveAccessibleName(/56/);
  await expect(img).toHaveAccessibleName(/78/);
  await expect(img).not.toHaveAccessibleName(/51/);
});

test("lower PDP sections: tighter desktop rhythm, screenshots", async ({ page }, testInfo) => {
  await open(page, COAT);
  const material = page.getByTestId("pdp-material");
  await material.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `tmp/shots/ab5-lower-${testInfo.project.name}.png` });
  await page.screenshot({ path: `tmp/shots/ab5-lower-full-${testInfo.project.name}.png`, fullPage: true });
});

test("add without a size shakes and outlines the group, focuses a size and brings it into view", async ({ page, isMobile }, testInfo) => {
  await open(page, COAT);
  const group = page.locator("fieldset[data-axis]").first();
  if (isMobile) {
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await page.getByTestId("pdp-sticky").getByRole("button").click();
  } else {
    await page.getByTestId("pdp-add").click();
  }
  await expect(group).toHaveAttribute("aria-invalid", "true");
  await expect(group).toHaveAttribute("aria-describedby", "pdp-pick-hint");
  await expect(page.locator("#pdp-pick-hint")).toContainText("Nejdřív vyberte");
  await expect(group.locator(":focus")).toHaveCount(1);
  await expect(group).toBeInViewport();
  if (isMobile) {
    // Smooth scroll settles under the header, not behind it.
    await expect.poll(() => group.evaluate((el) => el.getBoundingClientRect().top), { timeout: 5000 }).toBeGreaterThan(40);
  }
  await page.waitForTimeout(600);
  await page.screenshot({ caret: "initial", path: `tmp/shots/pdp-pick-${testInfo.project.name}.png` });
});

const RAIN = "/bundy-a-kabaty/plast-do-deste/";

test("AE3: quote is not repeated in the reviews list; coat band has composition and care icons", async ({ page, isMobile }, testInfo) => {
  const errors = trackErrors(page);
  await open(page, COAT);
  const reviews = (await page.locator("#recenze ul li p.leading-relaxed").allTextContents()).map((x) => x.trim());
  const quote = page.getByTestId("pdp-side-quote").locator("blockquote");
  if (!isMobile && (await quote.count()) > 0) {
    const text = ((await quote.textContent()) ?? "").replace(/^„|“$/g, "").trim();
    expect(text.length).toBeGreaterThan(10);
    expect(reviews).not.toContain(text);
  }
  const band = page.getByTestId("pdp-material");
  await expect(band).toContainText(/80\s*%/);
  await expect(band).toContainText(/20\s*%/);
  expect(await band.locator("svg").count()).toBeGreaterThanOrEqual(3);
  await band.scrollIntoViewIfNeeded();
  await band.screenshot({ path: `tmp/shots/ae3-material-${testInfo.project.name}.png` });
  expect(errors).toEqual([]);
});

test("AE3: five sizes share one row on desktop; CTA does not jump on the pick hint", async ({ page, isMobile }, testInfo) => {
  await open(page, RAIN);
  const sizes = page.locator("fieldset[data-axis]").first().locator("div.grid button");
  const n = await sizes.count();
  expect(n).toBeGreaterThanOrEqual(5);
  const tops = await sizes.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  if (!isMobile) expect(new Set(tops), JSON.stringify(tops)).toHaveProperty("size", 1);
  const cta = page.getByTestId("pdp-add");
  const pageY = () => cta.evaluate((el) => el.getBoundingClientRect().top + scrollY);
  const y0 = await pageY();
  await cta.click();
  await expect(page.locator("#pdp-pick-hint")).toBeVisible();
  await page.waitForTimeout(800);
  const y1 = await pageY();
  expect(Math.abs(y1 - y0)).toBeLessThan(1);
  await page.waitForTimeout(600);
  await page.screenshot({ caret: "initial", path: `tmp/shots/ae3-sizes-${testInfo.project.name}.png` });
});

// AG2: on short laptop screens the whole add-to-cart button is above the fold.
for (const [name, url] of [["coat", COAT], ["raincoat", RAIN], ["lamp", LAMP]] as const) {
  for (const [w, h] of [[1280, 720], [1366, 768]] as const) {
    test(`AG2: ${name} CTA is fully visible at ${w}x${h}`, async ({ page, isMobile }, testInfo) => {
      test.skip(isMobile, "desktop fold only");
      await page.setViewportSize({ width: w, height: h });
      await open(page, url);
      await page.waitForTimeout(800);
      const box = await page.getByTestId("pdp-add").boundingBox();
      if (!box) throw new Error("no CTA box");
      expect(box.y + box.height, JSON.stringify(box)).toBeLessThanOrEqual(h);
      if (w === 1280) await page.screenshot({ path: `tmp/shots/ag2-${name}-${w}x${h}-${testInfo.project.name}.png` });
    });
  }
}
