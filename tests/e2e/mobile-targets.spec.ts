import { expect, test, type Page } from "@playwright/test";

// Mobile touch targets: every visible link/button/label in main and footer has an effective hit area of at least
// 44x44 px (own box or its centred ::after, see `tap-target` in globals.css) and visible text is at least 12 px.

const PAGES = ["/", "/odevy/", "/kontakty/"];
const MIN_TARGET = 44;
const MIN_FONT = 12;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

interface Finding {
  kind: "target" | "font";
  what: string;
  size: string;
}

async function audit(page: Page, selectors: string[] = ["main", "footer"]): Promise<Finding[]> {
  return page.evaluate(
    ({ minTarget, minFont, selectors }) => {
      const out: Finding[] = [];
      const roots: HTMLElement[] = [];
      for (const sel of selectors) {
        const e = document.querySelector<HTMLElement>(sel);
        if (e) roots.push(e);
      }
      const visible = (el: Element) => {
        const r = el.getBoundingClientRect();
        if (r.width <= 1 || r.height <= 1) return false; // sr-only and collapsed boxes
        for (let n: Element | null = el; n; n = n.parentElement) {
          const s = getComputedStyle(n);
          if (s.display === "none" || s.visibility === "hidden" || s.opacity === "0") return false;
          if (n.hasAttribute("inert") || n.getAttribute("aria-hidden") === "true") return false;
        }
        return true;
      };
      const describe = (el: Element) => `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""} "${(el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40)}" ${el.getAttribute("href") ?? ""}`;
      for (const root of roots) {
        for (const el of root.querySelectorAll("a[href], button, label")) {
          if (!visible(el)) continue;
          const r = el.getBoundingClientRect();
          const after = getComputedStyle(el, "::after");
          const hasAfter = after.content !== "none" && after.content !== "normal" && after.position === "absolute";
          const w = Math.max(r.width, hasAfter ? parseFloat(after.width) || 0 : 0);
          const h = Math.max(r.height, hasAfter ? parseFloat(after.height) || 0 : 0);
          if (w < minTarget - 0.5 || h < minTarget - 0.5) out.push({ kind: "target", what: describe(el), size: `${w.toFixed(1)}x${h.toFixed(1)}` });
        }
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        const seen = new Set<Element>();
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const el = n.parentElement;
          if (!el || seen.has(el) || !(n.textContent ?? "").trim()) continue;
          seen.add(el);
          if (["SCRIPT", "STYLE", "NOSCRIPT"].includes(el.tagName) || !visible(el)) continue;
          const fs = parseFloat(getComputedStyle(el).fontSize);
          if (fs < minFont - 0.01) out.push({ kind: "font", what: describe(el), size: `${fs}px` });
        }
      }
      return out;
    },
    { minTarget: MIN_TARGET, minFont: MIN_FONT, selectors },
  );
}

// Clear exceptions (none yet). Format: substring of the description -> reason.
const ALLOW: Record<string, string> = {};

for (const path of PAGES) {
  test(`touch targets and text size on ${path}`, async ({ page, isMobile }) => {
    test.skip(!isMobile, "mobile project only");
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    // Trigger lazy content (corner scene, footer).
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(500);
    await page.evaluate(() => window.scrollTo(0, 0));
    const findings = (await audit(page)).filter((f) => !Object.keys(ALLOW).some((k) => f.what.includes(k)));
    expect(findings.map((f) => `${f.kind} ${f.size} ${f.what}`)).toEqual([]);
  });
}

test("touch targets in the mobile menu with the language switch", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile project only");
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Menu" }).first().click();
  const lang = page.locator("dialog[open]").getByTestId("lang-switch").locator("a").first();
  await expect(lang).toBeVisible();
  const findings = await audit(page, ["dialog[open]"]);
  expect(findings.map((f) => `${f.kind} ${f.size} ${f.what}`)).toEqual([]);
});

test("touch targets in the empty cart showcase", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile project only");
  await page.goto("/kosik/");
  await page.waitForLoadState("networkidle");
  await expect(page.locator('#main [data-testid="cart-empty"]')).toBeVisible();
  const findings = await audit(page, ['#main [data-testid="cart-empty"]', '#main [data-testid="cart-picks"]']);
  expect(findings.map((f) => `${f.kind} ${f.size} ${f.what}`)).toEqual([]);
});

test("touch targets in the PDP complete-the-look block", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile project only");
  await page.goto("/bundy-a-kabaty/vlneny-kabat/");
  await page.waitForLoadState("networkidle");
  const block = page.locator('section[data-hood-src="headless:ProductPairings"]');
  await block.scrollIntoViewIfNeeded();
  await expect(block).toBeVisible();
  const findings = await audit(page, ['section[data-hood-src="headless:ProductPairings"]']);
  expect(findings.map((f) => `${f.kind} ${f.size} ${f.what}`)).toEqual([]);
});
