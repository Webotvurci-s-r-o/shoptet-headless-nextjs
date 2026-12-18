import { expect, test } from "@playwright/test";

// AT1: while scrolling a category with the Rentgen on, labels never cover card text, never overlap each
// other, the repeated CategoryProducts label appears at most once, and nothing shifts layout.
for (const [w, h] of [[390, 844], [1440, 900]] as const) {
  test(`xray labels stay clean while scrolling ${w}x${h}`, async ({ page, isMobile }) => {
    test.skip(isMobile, "sets its own viewport");
    test.setTimeout(90_000);
    await page.setViewportSize({ width: w, height: h });
    await page.addInitScript(() => {
      localStorage.setItem("vt-cookies", "{}");
      (window as unknown as { __cls: number }).__cls = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) {
          if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value;
        }
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto("/odevy/?kapota=1");
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => ((window as unknown as { __cls: number }).__cls = 0));
    await page.locator("[data-hood-xray-toggle]").click();
    await expect(page.locator("[data-hood-label]").first()).toBeVisible();
    for (let y = 0; y <= 2000; y += 200) {
      await page.evaluate((yy) => scrollTo(0, yy), y);
      await page.waitForTimeout(250);
      const res = await page.evaluate(() => {
        const hit = (a: DOMRect, b: DOMRect) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
        const labels = [...document.querySelectorAll<HTMLElement>("[data-hood-label]")].map((e) => ({ t: e.textContent ?? "", r: e.getBoundingClientRect() }));
        const text: DOMRect[] = [];
        document.querySelectorAll("[data-product-card]").forEach((card) => {
          const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
          for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            if (!n.textContent?.trim() || !n.parentElement?.checkVisibility({ visibilityProperty: true })) continue;
            const rg = document.createRange();
            rg.selectNodeContents(n);
            text.push(...rg.getClientRects());
          }
        });
        const onText = labels.filter((l) => text.some((r) => hit(l.r, r))).map((l) => l.t);
        const overlaps: string[] = [];
        labels.forEach((a, i) => labels.slice(i + 1).forEach((b) => hit(a.r, b.r) && overlaps.push(`${a.t} / ${b.t}`)));
        return { onText, overlaps, products: labels.filter((l) => l.t.includes("CategoryProducts")).length };
      });
      expect(res.onText, `scroll ${y}`).toEqual([]);
      expect(res.overlaps, `scroll ${y}`).toEqual([]);
      expect(res.products, `scroll ${y}`).toBeLessThanOrEqual(1);
      if (y === 0 || y === 600 || y === 1200) await page.screenshot({ path: `tmp/shots/at1-${w}-${y}.png` });
    }
    const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
    expect(cls).toBeLessThan(0.01);
  });
}
