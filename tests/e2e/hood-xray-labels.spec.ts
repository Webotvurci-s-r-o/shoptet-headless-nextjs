import { expect, test } from "@playwright/test";

// AO3: mobile Rentgen collapses the panel to a low bar; labels never overlap, leave the viewport or cover h1.
const PAGES = ["/", "/odevy/", "/psaci-potreby/stolni-lampa/"];

test("mobile: Rentgen shrinks the panel to a low bar", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile layout");
  await page.addInitScript(() => localStorage.setItem("vt-cookies", "{}"));
  await page.goto("/?kapota=1");
  const panel = page.locator("[data-hood-panel]");
  await expect(panel).toBeVisible();
  await page.locator("[data-hood-xray-toggle]").click();
  await expect(page.locator("[data-hood-bar]")).toBeVisible();
  await expect.poll(async () => (await panel.boundingBox())?.height ?? 999).toBeLessThanOrEqual(100);
  await expect.poll(() => page.locator("[data-hood-frame]").count()).toBeGreaterThanOrEqual(2);
  await expect(page.locator("[data-hood-bar] [data-hood-xray-count]")).toContainText(/\d+ blok/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: "tmp/shots/ao3-mobile-bar.png" });
  await page.locator("[data-hood-bar-expand]").click();
  await expect(page.locator("[data-hood-bar]")).toHaveCount(0);
  await expect.poll(async () => (await panel.boundingBox())?.height ?? 0).toBeGreaterThan(200);
});

for (const path of PAGES) {
  test(`labels clean 390x844 one line ${path}`, async ({ page, isMobile }) => {
    test.skip(isMobile, "sets its own viewport");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => localStorage.setItem("vt-cookies", "{}"));
    await page.goto(`${path}?kapota=1`);
    await page.locator("[data-hood-xray-toggle]").click();
    await expect(page.locator("[data-hood-label]").first()).toBeVisible();
    await page.waitForTimeout(900);
    const res = await page.evaluate(() => {
      const labels = [...document.querySelectorAll<HTMLElement>("[data-hood-label]")].map((e) => ({ t: e.textContent, r: e.getBoundingClientRect() }));
      const heads: DOMRect[] = [];
      document.querySelectorAll("h1, h2").forEach((h) => {
        if (!h.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return;
        const rg = document.createRange();
        rg.selectNodeContents(h);
        heads.push(...rg.getClientRects());
      });
      const hit = (a: DOMRect, b: DOMRect) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      const overlaps: string[] = [];
      const outside: string[] = [];
      const onH1: string[] = [];
      const tall: string[] = [];
      labels.forEach((a, i) => {
        if (a.r.left < 0 || a.r.top < 0 || a.r.right > innerWidth || a.r.bottom > innerHeight) outside.push(a.t ?? "");
        if (a.r.height > 24) tall.push(`${a.t} ${a.r.height}`);
        if (heads.some((hd) => hit(a.r, hd))) onH1.push(a.t ?? "");
        labels.slice(i + 1).forEach((b) => hit(a.r, b.r) && overlaps.push(`${a.t} / ${b.t}`));
      });
      return { n: labels.length, overlaps, outside, onH1, tall };
    });
    await page.screenshot({ path: `tmp/shots/ap1-mobile-${path.replace(/\W+/g, "_")}.png` });
    if (path === "/") await page.screenshot({ path: "tmp/shots/ap1-mobile.png" });
    expect(res.n).toBeGreaterThan(0);
    expect(res.tall).toEqual([]);
    expect(res.overlaps).toEqual([]);
    expect(res.outside).toEqual([]);
    expect(res.onH1).toEqual([]);
  });
}

for (const [w, h] of [[1280, 720], [1440, 900]] as const) {
  for (const path of PAGES) {
    test(`labels clean ${w}x${h} ${path}`, async ({ page, isMobile }) => {
      test.skip(isMobile, "desktop layout");
      await page.setViewportSize({ width: w, height: h });
      await page.addInitScript(() => localStorage.setItem("vt-cookies", "{}"));
      await page.goto(`${path}?kapota=1`);
      await page.locator("[data-hood-xray-toggle]").click();
      await expect(page.locator("[data-hood-label]").first()).toBeVisible();
      await page.waitForTimeout(600);
      const res = await page.evaluate(() => {
        const labels = [...document.querySelectorAll<HTMLElement>("[data-hood-label]")].map((e) => ({ t: e.textContent, r: e.getBoundingClientRect() }));
        const heads: DOMRect[] = [];
        document.querySelectorAll("h1, h2").forEach((h) => {
          if (!h.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return;
          const rg = document.createRange();
          rg.selectNodeContents(h);
          heads.push(...rg.getClientRects());
        });
        const hit = (a: DOMRect, b: DOMRect) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
        const overlaps: string[] = [];
        const outside: string[] = [];
        const onH1: string[] = [];
        labels.forEach((a, i) => {
          if (a.r.left < 0 || a.r.top < 0 || a.r.right > innerWidth || a.r.bottom > innerHeight) outside.push(a.t ?? "");
          if (heads.some((hd) => hit(a.r, hd))) onH1.push(a.t ?? "");
          labels.slice(i + 1).forEach((b) => hit(a.r, b.r) && overlaps.push(`${a.t} / ${b.t}`));
        });
        return { n: labels.length, overlaps, outside, onH1 };
      });
      await page.screenshot({ path: `tmp/shots/ao3-${w}-${path.replace(/\W+/g, "_")}.png` });
      expect(res.n).toBeGreaterThan(0);
      expect(res.overlaps).toEqual([]);
      expect(res.outside).toEqual([]);
      expect(res.onH1).toEqual([]);
    });
  }
}
