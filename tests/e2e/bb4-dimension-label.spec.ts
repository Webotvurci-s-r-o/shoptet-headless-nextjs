import { expect, test } from "@playwright/test";
import { openDimensions } from "./pdp-helpers";

// The flat-width label on the coat drawing stays inside the stage and clear of the tick marks.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  for (const lang of ["cs", "en"] as const) {
    test(`bb4 coat label ${width} ${lang}: inside the stage, off the ticks`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(lang === "en" ? "/en/bundy-a-kabaty/vlneny-kabat/" : "/bundy-a-kabaty/vlneny-kabat/");
      await openDimensions(page);
      const drawing = page.getByTestId("pdp-dim-drawing");
      await drawing.scrollIntoViewIfNeeded();
      await page.waitForTimeout(1200);
      const label = drawing.locator(".dim-label-x");
      await expect(label).toContainText(lang === "en" ? "Chest, flat" : "Hrudník naplocho");
      await drawing.screenshot({ path: `tmp/shots/bb4-coat-${width}-${lang}.png` });
      const stage = await drawing.boundingBox();
      const lb = await label.boundingBox();
      expect(stage && lb).toBeTruthy();
      if (!stage || !lb) return;
      expect(lb.x).toBeGreaterThanOrEqual(stage.x);
      expect(lb.x + lb.width).toBeLessThanOrEqual(stage.x + stage.width);
      expect(lb.y).toBeGreaterThanOrEqual(stage.y);
      expect(lb.y + lb.height).toBeLessThanOrEqual(stage.y + stage.height);
      const ticks = await drawing.locator("line.dim-line:not([data-dim]), line.dim-ext").evaluateAll((els) =>
        els.map((e) => {
          const r = e.getBoundingClientRect();
          return { x: r.x, y: r.y, w: r.width, h: r.height };
        }),
      );
      for (const t of ticks) {
        const hit = t.x < lb.x + lb.width && t.x + t.w > lb.x && t.y < lb.y + lb.height && t.y + t.h > lb.y;
        expect(hit, `label ${JSON.stringify(lb)} overlaps ${JSON.stringify(t)}`).toBe(false);
      }
    });
  }
}
