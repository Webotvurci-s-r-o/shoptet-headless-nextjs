import { expect, test, type Page } from "@playwright/test";

// L1 QA fixes. Run against a production build (`next build && next start`), like filters.spec.ts.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem("vt-cookies")) localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 }));
  });
});

async function dark(page: Page) {
  await page.addInitScript(() => localStorage.setItem("vt-theme", "dark"));
}

/** Worst contrast of text elements matching `selector` (computed colours, translucent layers composited). */
async function worstContrast(page: Page, selector: string): Promise<{ worst: number; sample: string }> {
  return page.evaluate((sel) => {
    // Rasterise one pixel so any CSS colour syntax (rgb, lab, oklab, color-mix) becomes sRGB.
    const cv = document.createElement("canvas");
    cv.width = cv.height = 1;
    const ctx = cv.getContext("2d", { willReadFrequently: true })!;
    const parse = (c: string): [number, number, number, number] => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = "#000";
      ctx.fillStyle = c;
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      // Un-premultiply alpha so translucent colours keep their hue.
      const a = d[3]! / 255;
      return a === 0 ? [0, 0, 0, 0] : [d[0]!, d[1]!, d[2]!, a];
    };
    const lum = ([r, g, b]: number[]) => {
      const f = (x: number) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!);
    };
    const backdrop = (el: Element): [number, number, number] => {
      const layers: [number, number, number, number][] = [];
      for (let e: Element | null = el; e; e = e.parentElement) {
        const c = parse(getComputedStyle(e).backgroundColor);
        if (c[3] > 0) layers.push(c);
        if (c[3] === 1) break;
      }
      let [r, g, b] = [255, 255, 255];
      for (const [lr, lg, lb, la] of layers.reverse()) [r, g, b] = [lr * la + r * (1 - la), lg * la + g * (1 - la), lb * la + b * (1 - la)];
      return [r, g, b];
    };
    let worst = 99;
    let sample = "";
    for (const el of document.querySelectorAll(sel)) {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
      if (!own) continue;
      const fg = parse(getComputedStyle(el).color);
      const bg = backdrop(el);
      const mixed = [fg[0] * fg[3] + bg[0] * (1 - fg[3]), fg[1] * fg[3] + bg[1] * (1 - fg[3]), fg[2] * fg[3] + bg[2] * (1 - fg[3])];
      const [a, b] = [lum(mixed), lum(bg)];
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (ratio < worst) {
        worst = ratio;
        sample = `${el.tagName} "${el.textContent!.trim().slice(0, 30)}"`;
      }
    }
    return { worst, sample };
  }, selector);
}

test("dark mode: PDP material and care band is readable", async ({ page }) => {
  await dark(page);
  await page.goto("/trika-a-kosile/tricko-z-organicke-bavlny/");
  const { worst, sample } = await worstContrast(page, "section[aria-labelledby=pdp-material] *");
  expect(worst, sample).toBeGreaterThanOrEqual(4.5);
});

test("dark mode: key pages have no text under 4.5:1", async ({ page }) => {
  await dark(page);
  for (const path of ["/", "/odevy/", "/trika-a-kosile/tricko-z-organicke-bavlny/", "/kosik/", "/vyhledavani/?q=tricko", "/cookies/", "/neexistuje-xyz/"]) {
    await page.goto(path);
    await page.waitForLoadState("load");
    const { worst, sample } = await worstContrast(page, "main :is(p,span,a,h1,h2,h3,h4,li,button,label,dt,dd,td,th,figcaption,blockquote)");
    expect(worst, `${path}: ${sample}`).toBeGreaterThanOrEqual(4.5);
  }
});

test("dark mode: cart cross-sell is readable", async ({ page }) => {
  await dark(page);
  const res = await page.request.get("/e2e-add?variantId=7680");
  expect(await res.text()).toBe("ok");
  await page.goto("/kosik/");
  await expect(page.getByTestId("cross-sell")).toBeVisible();
  const { worst, sample } = await worstContrast(page, "[data-testid=cross-sell] *");
  expect(worst, sample).toBeGreaterThanOrEqual(4.5);
});

test("cookie settings panel opens from footer and Cookies page, saves a custom choice", async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("fresh")) {
      sessionStorage.setItem("fresh", "1");
      localStorage.removeItem("vt-cookies");
    }
  });
  await page.goto("/cookies/");
  // No overlay bar on the Cookies page.
  await expect(page.getByRole("region", { name: "Cookies" })).toHaveCount(0);
  await page.getByTestId("cookie-settings").last().click();
  const panel = page.getByTestId("cookie-panel");
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("switch").first()).toBeDisabled();
  await panel.getByRole("switch", { name: /Analytické/ }).check();
  await page.getByTestId("cookie-save").click();
  await expect(panel).toBeHidden();
  await page.reload();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("vt-cookies") ?? "null"));
  expect(stored).toMatchObject({ choice: "custom", analytics: true, marketing: false });
  // Footer link reopens with the saved choice preloaded.
  await page.goto("/");
  await page.getByTestId("cookie-settings").first().click();
  await expect(page.getByTestId("cookie-panel").getByRole("switch", { name: /Analytické/ })).toBeChecked();
  await expect(page.getByTestId("cookie-panel").getByRole("switch", { name: /Marketingové/ })).not.toBeChecked();
});

test("cookie bar offers Nastavit on a normal page", async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("fresh")) {
      sessionStorage.setItem("fresh", "1");
      localStorage.removeItem("vt-cookies");
    }
  });
  await page.goto("/");
  await page.getByTestId("cookie-customize").click();
  await expect(page.getByTestId("cookie-panel")).toBeVisible();
  await page.getByTestId("cookie-save").click();
  await expect(page.getByRole("region", { name: "Cookies" })).toHaveCount(0);
});

test("mobile filter sheet stays open across selections", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "mobile only");
  await page.goto("/odevy/");
  await page.getByTestId("more-filters").click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  const boxes = sheet.getByRole("checkbox");
  await boxes.nth(0).click();
  await expect(page).toHaveURL(/\?/);
  await page.waitForTimeout(1500);
  await expect(sheet).toBeVisible();
  await boxes.nth(1).click();
  await page.waitForTimeout(1500);
  await expect(sheet).toBeVisible();
  await page.getByTestId("filters-apply").click();
  await expect(sheet).toBeHidden();
});

test("mobile tap targets are at least 44 px", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "mobile only");
  await page.goto("/odevy/");
  const heart = await page.locator("[data-product-card]").first().getByTestId("favorite-toggle").boundingBox();
  expect(heart!.width).toBeGreaterThanOrEqual(44);
  expect(heart!.height).toBeGreaterThanOrEqual(44);
  await page.goto("/trika-a-kosile/tricko-z-organicke-bavlny/");
  const chart = await page.getByTestId("size-chart-open").boundingBox();
  expect(chart!.height).toBeGreaterThanOrEqual(44);
  const chip = await page.locator("[role=radio]").first().boundingBox();
  expect(chip!.height).toBeGreaterThanOrEqual(44);
  expect(chip!.width).toBeGreaterThanOrEqual(44);
});
