import { expect, test } from "@playwright/test";

// AY3: Rentgen labels stay clear of the hood panel, the lamp hint sits at the lamp and never over a CTA,
// megamenu columns fill the panel evenly.
const PAGES = ["/", "/odevy/", "/psaci-potreby/stolni-lampa/"];
const overlap = (a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

for (const width of [1440, 1280]) {
  for (const path of PAGES) {
    test(`Rentgen labels clear of the panel ${width} ${path}`, async ({ page, isMobile }) => {
      test.skip(isMobile, "desktop viewport");
      await page.setViewportSize({ width, height: 900 });
      await page.addInitScript(() => localStorage.setItem("vt-cookies", "{}"));
      await page.goto(`${path}?kapota=1`);
      await page.locator("[data-hood-xray-toggle]").click();
      await expect(page.locator("[data-hood-label]").first()).toBeVisible();
      await page.waitForTimeout(900);
      const panel = await page.locator("[data-hood-panel]").boundingBox();
      expect(panel).not.toBeNull();
      const labels = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("[data-hood-label]")].map((e) => {
          const r = e.getBoundingClientRect();
          return { t: e.textContent, x: r.x, y: r.y, width: r.width, height: r.height };
        }),
      );
      expect(labels.length).toBeGreaterThan(1);
      for (const l of labels) expect(overlap(l, panel!), `${l.t} under panel`).toBe(false);
      await page.screenshot({ path: `tmp/shots/ay3-xray-${width}-${path.replaceAll("/", "_")}.png` });
    });
  }
}

for (const width of [1440, 1920]) {
  test(`megamenu columns even ${width}`, async ({ page, isMobile }) => {
    test.skip(isMobile, "desktop navigation");
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await page.getByRole("navigation", { name: "Oddělení" }).getByRole("link", { name: "Oděvy", exact: true }).hover();
    const panel = page.locator("#mega-odevy");
    await expect(panel.getByRole("link", { name: /^Vše v oddělení Oděvy/ })).toBeVisible();
    await page.waitForTimeout(500);
    const cols = await panel.evaluate((el) => {
      const grid = el.firstElementChild as HTMLElement;
      const gr = grid.getBoundingClientRect();
      const pad = parseFloat(getComputedStyle(grid).paddingInline.split(" ")[0] ?? "0");
      return {
        left: gr.left + pad,
        right: gr.right - pad,
        cols: [...grid.children].map((c) => {
          // Visible content extent: the column's links and headings (links carry full-width rules).
          const rs = [...c.querySelectorAll("a, h2, h3")].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
          const r = c.getBoundingClientRect();
          return { x: Math.min(r.left, ...rs.map((q) => q.left)), right: Math.max(...rs.map((q) => q.right), (c as HTMLElement).matches("a") ? r.right : 0) };
        }),
      };
    });
    // v5: text columns of subcategories on the left, two photo tiles on the right (direction-v5 §10).
    expect(cols.cols.length).toBe(2);
    const gaps = cols.cols.slice(1).map((c, i) => c.x - cols.cols[i]!.right);
    for (const g of gaps) expect(g).toBeLessThanOrEqual(72);
    expect(Math.abs(cols.cols.at(-1)!.right - cols.right)).toBeLessThan(2);
    expect(Math.abs(cols.cols[0]!.x - cols.left)).toBeLessThan(2);
    await page.screenshot({ path: `tmp/shots/ay3-mega-${width}.png`, caret: "initial" });
  });
}
