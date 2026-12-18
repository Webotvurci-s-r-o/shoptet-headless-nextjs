import { expect, test } from "@playwright/test";

const WIDTHS = [1024, 1100, 1280, 1366, 1440, 1920];
const PAGES = [
  { name: "cs", path: "/" },
  { name: "en", path: "/en/" },
];

test.describe("header fits every desktop width", () => {
  test.skip(({ isMobile }) => isMobile, "desktop widths only");

  for (const { name, path } of PAGES) {
    for (const width of WIDTHS) {
      test(`${name} @ ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(path);
        // Non-empty cart badge is the widest state of the bag icon.
        await page.waitForLoadState("networkidle");
        await page.evaluate(() => dispatchEvent(new CustomEvent("vitrina:cart", { detail: 12 })));
        await expect(page.getByTestId("bag-count")).toBeVisible();

        const header = page.locator("header").first();
        const bag = header.locator("[data-cart-trigger]");
        const fav = header.getByTestId("fav-link");

        const bagBox = (await bag.boundingBox())!;
        expect(bagBox.x + bagBox.width).toBeLessThanOrEqual(width - 8);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await expect(bag).toBeVisible();
        await bag.click({ trial: true });
        await fav.click({ trial: true });

        // Search is reachable: either the pill or the icon button is visible and inside the viewport.
        const searchBtns = header.locator("button[aria-haspopup='dialog']");
        let reachable = 0;
        for (const b of await searchBtns.all()) {
          if (!(await b.isVisible())) continue;
          const box = (await b.boundingBox())!;
          if (box.x >= 0 && box.x + box.width <= width - 8) reachable++;
        }
        expect(reachable).toBeGreaterThanOrEqual(1);
        // Header stays one slim row: no icon or control may blow up (r12: unsized search icon grew to 242 px).
        const headerBox = (await header.boundingBox())!;
        expect(headerBox.height).toBeLessThanOrEqual(80);
        for (const svg of await header.locator("svg:visible").all()) {
          const b = (await svg.boundingBox())!;
          expect(Math.max(b.width, b.height)).toBeLessThanOrEqual(32);
        }

        // Nothing overlaps: every visible direct item of the header row sits strictly left of the next one.
        const boxes = await page.evaluate(() => {
          const row = document.querySelector("header > div")!;
          const out: { x: number; r: number; tag: string }[] = [];
          const walk = (el: Element) => {
            for (const c of Array.from(el.children)) {
              const cs = getComputedStyle(c);
              if (cs.display === "none" || cs.position === "absolute") continue;
              if (cs.display === "contents") { walk(c); continue; }
              const b = c.getBoundingClientRect();
              if (b.width === 0 || c.tagName === "DIALOG") continue;
              if (c.matches("div.ml-auto")) { walk(c); continue; }
              out.push({ x: b.left, r: b.right, tag: c.tagName + (c.getAttribute("aria-label") ?? "") });
            }
          };
          walk(row);
          return out;
        });
        for (let i = 1; i < boxes.length; i++) {
          expect(boxes[i]!.x, `${boxes[i - 1]!.tag} overlaps ${boxes[i]!.tag}`).toBeGreaterThanOrEqual(boxes[i - 1]!.r - 0.5);
        }

        // Department names are not truncated (nav is visible only when it fits).
        const nav = header.getByRole("navigation", { name: /^(Oddělení|Departments)$/ });
        if (await nav.isVisible()) {
          const clipped = await nav.evaluate((n) => n.scrollWidth > n.clientWidth + 1);
          expect(clipped).toBe(false);
        } else {
          await expect(header.getByRole("button", { name: /^(Menu|Nabídka)$/ })).toBeVisible();
        }

        await header.screenshot({ path: `tmp/shots/header-fit-${name}-${width}.png` });
      });
    }
  }
});

test.describe("language and currency switch moved to the footer", () => {
  test.skip(({ isMobile }) => isMobile, "desktop widths only");
  for (const path of ["/", "/en/"]) {
    test(`1024x768 ${path}`, async ({ page }) => {
      await page.setViewportSize({ width: 1024, height: 768 });
      await page.goto(path);
      await expect(page.getByTestId("perk-bar")).toHaveCount(0);
      const sw = page.getByRole("contentinfo").getByTestId("footer-lang-switch");
      await sw.scrollIntoViewIfNeeded();
      await expect(sw).toBeVisible();
      const box = (await sw.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(1024 - 8);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1024);
    });
  }
});
