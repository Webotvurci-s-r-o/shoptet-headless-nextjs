import { expect, test, type Page } from "@playwright/test";
import { openDimensions } from "./pdp-helpers";

// AY4: every dimension is one continuous line between two extension lines, ticks sit exactly on both ends.

const PRODUCTS = [
  ["shirt", "/trika-a-kosile/lnena-kosile/"],
  ["tee", "/trika-a-kosile/tricko-z-organicke-bavlny/"],
  ["coat", "/bundy-a-kabaty/vlneny-kabat/"],
  ["trousers", "/kalhoty-a-sukne/lnene-kalhoty/"],
  ["bag", "/tasky-a-batohy/mestsky-batoh/"],
  ["lamp", "/psaci-potreby/stolni-lampa/"],
] as const;
const VIEWPORTS = [
  ["1440", 1440, 900],
  ["1024", 1024, 800],
  ["390", 390, 800],
] as const;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

type Box = { x: number; y: number; width: number; height: number };

async function boxes(page: Page, sel: string): Promise<Box[]> {
  return page.getByTestId("pdp-dim-drawing").locator(sel).evaluateAll((els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    }),
  );
}

const cx = (b: Box) => b.x + b.width / 2;
const cy = (b: Box) => b.y + b.height / 2;

for (const [name, url] of PRODUCTS) {
  for (const [vp, width, height] of VIEWPORTS) {
    for (const lang of ["cs", "en"] as const) {
      if (lang === "en" && vp !== "1440") continue;
      test(`${name} ${vp} ${lang}: lines meet extension lines and ticks`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.goto(lang === "en" ? `/en${url}` : url);
        await page.locator("[data-ready]").waitFor();
        await openDimensions(page);
        const drawing = page.getByTestId("pdp-dim-drawing");
        await drawing.scrollIntoViewIfNeeded();
        await drawing.hover();
        await page.waitForTimeout(500);

        const lines = await boxes(page, "line.dim-line[data-dim]");
        const ticks = await boxes(page, "line.dim-line:not([data-dim])");
        const exts = await boxes(page, "line.dim-ext");
        expect(lines.length).toBeGreaterThan(0);
        expect(ticks.length).toBe(lines.length * 2);

        const stage = await drawing.boundingBox();
        if (!stage) throw new Error("no stage");
        for (const b of [...ticks, ...lines, ...exts]) {
          expect(b.x - stage.x, "left clearance").toBeGreaterThanOrEqual(24);
          expect(b.y - stage.y, "top clearance").toBeGreaterThanOrEqual(24);
          expect(stage.x + stage.width - (b.x + b.width), "right clearance").toBeGreaterThanOrEqual(24);
          expect(stage.y + stage.height - (b.y + b.height), "bottom clearance").toBeGreaterThanOrEqual(24);
        }
        for (const [i, ln] of lines.entries()) {
          const horizontal = ln.width > ln.height;
          const [t1, t2] = [ticks[i * 2], ticks[i * 2 + 1]];
          if (!t1 || !t2) throw new Error("missing tick");
          // Ticks are centred on the line ends.
          if (horizontal) {
            expect(Math.abs(cx(t1) - ln.x)).toBeLessThanOrEqual(1);
            expect(Math.abs(cx(t2) - (ln.x + ln.width))).toBeLessThanOrEqual(1);
            expect(Math.abs(cy(t1) - cy(ln))).toBeLessThanOrEqual(1);
            // Both ends touch an extension line (vertical ext lines that cross this y).
            const vert = exts.filter((e) => e.height > e.width && e.y - 1 <= cy(ln) && e.y + e.height + 1 >= cy(ln));
            for (const end of [ln.x, ln.x + ln.width]) expect(vert.some((e) => Math.abs(cx(e) - end) <= 1), `h end ${end}`).toBe(true);
          } else {
            expect(Math.abs(cy(t1) - ln.y)).toBeLessThanOrEqual(1);
            expect(Math.abs(cy(t2) - (ln.y + ln.height))).toBeLessThanOrEqual(1);
            expect(Math.abs(cx(t1) - cx(ln))).toBeLessThanOrEqual(1);
            const hor = exts.filter((e) => e.width > e.height && e.x - 1 <= cx(ln) && e.x + e.width + 1 >= cx(ln));
            for (const end of [ln.y, ln.y + ln.height]) expect(hor.some((e) => Math.abs(cy(e) - end) <= 1), `v end ${end}`).toBe(true);
          }
        }
        await drawing.screenshot({ path: `tmp/shots/ay4-${name}-${vp}-${lang}.png` });
      });
    }
  }
}

test("shirt dark stage: drawing keeps its lit wall", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/trika-a-kosile/lnena-kosile/");
  await page.locator("[data-ready]").waitFor();
  await openDimensions(page);
  const drawing = page.getByTestId("pdp-dim-drawing");
  await drawing.scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await drawing.screenshot({ path: "tmp/shots/ay4-shirt-dark.png" });
});
