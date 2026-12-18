import { expect, test, type Page } from "@playwright/test";

// "Pod kapotou" (K2a): never opens by itself; K key, ?kapota=1 or the hood:open event open it.
const BAG = "/tasky-a-batohy/mestsky-batoh/";
const PANEL_MARKER = "data-hood-panel";

// The cookie bar would cover the page bottom on mobile; the choice is not what these tests are about.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

/** Collects bodies of all JS responses (to prove the panel chunk is not loaded). */
function trackScripts(page: Page): Promise<string>[] {
  const bodies: Promise<string>[] = [];
  page.on("response", (r) => {
    if (r.request().resourceType() === "script") bodies.push(r.text().catch(() => ""));
  });
  return bodies;
}

/** On mobile the panel opens collapsed (handle + summary only); tap the handle to expand. */
async function expandPanel(page: Page) {
  const panel = page.locator(`[${PANEL_MARKER}]`);
  await expect(panel).toBeVisible();
  if ((await panel.getAttribute("data-min")) !== null) await panel.getByRole("button", { name: "Rozbalit panel" }).first().click();
  await expect(panel.locator("[data-hood-intro]")).toBeVisible();
}

async function readPayload(page: Page) {
  const raw = await page.locator('script[data-hood="page"]').textContent();
  return JSON.parse(raw ?? "null") as {
    mode: string;
    entries: Array<{ name: string; cost: number | null }>;
    totals: { cost: number };
  };
}

test("customer page ships the data but not the panel chunk; K opens it", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  const scripts = trackScripts(page);
  const res = await page.goto(BAG);
  await page.locator("[data-ready]").waitFor();
  await page.waitForLoadState("networkidle");

  const html = (await res?.text()) ?? "";
  expect(html).toContain('data-hood="page"');
  expect(html).not.toMatch(/cartId|access_token|Bearer |Shoptet-Private-API-Token/);
  const payload = await readPayload(page);
  expect(payload.mode).toBe("isr");
  expect(payload.entries.length).toBeGreaterThanOrEqual(1);

  await expect(page.locator(`[${PANEL_MARKER}]`)).toHaveCount(0);
  const bodies = await Promise.all(scripts);
  expect(bodies.some((b) => b.includes(PANEL_MARKER))).toBe(false);

  await page.locator("body").click({ position: { x: 5, y: 300 } });
  await page.keyboard.press("k");
  const panel = page.locator(`[${PANEL_MARKER}]`);
  await expect(panel).toBeVisible();
  await expect(panel.locator("[data-hood-queries] > li")).toHaveCount(new Set(payload.entries.map((e) => e.name)).size);
  await expect(panel.locator('[data-vital="TTFB"]')).not.toHaveText("–");
  await page.keyboard.press("k");
  await expect(panel).toHaveCount(0);
  expect(errors, testInfo.title).toEqual([]);
});

test("?kapota=1 opens the panel and it stays open across pages", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto(`${BAG}?kapota=1`);
  const panel = page.locator(`[${PANEL_MARKER}]`);
  await expect(panel).toBeVisible();
  await expandPanel(page);
  await panel.locator("[data-hood-queries-details] > summary").click();
  await expect(panel.locator("[data-hood-queries] li").first()).toBeVisible();
  await expect(panel.locator("[data-hood-total]")).toContainText(/\d/);
  await expect(panel.locator('[data-vital="FCP"]')).not.toHaveText("–");
  await expect(panel.locator('[data-vital="LCP"]')).not.toHaveText("–");
  await page.screenshot({ path: `tmp/review-k2a/hood-pdp-${testInfo.project.name}.png`, caret: "initial" });

  // sessionStorage keeps it open on the next page (no parameter).
  await page.goto("/");
  await expect(panel).toBeVisible();
  await expect(panel.locator("[data-hood-mode]")).toHaveAttribute("data-hood-mode", "isr");
  await page.screenshot({ path: `tmp/review-k2a/hood-home-${testInfo.project.name}.png`, caret: "initial" });

  // The cart page is dynamic.
  await page.goto("/kosik/");
  await expect(panel.locator("[data-hood-mode]")).toHaveAttribute("data-hood-mode", "dynamic");

  // AI1: Esc only collapses; the close button turns the panel off.
  await page.keyboard.press("Escape");
  await expect(panel).toHaveAttribute("data-min", "");
  await page.keyboard.press("k"); // K toggles the panel off (the collapsed chip has no close button)
  await expect(panel).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem("vt-hood"))).toBeNull();
  await page.reload();
  await page.waitForLoadState("load");
  await expect(panel).toHaveCount(0);
  expect(errors, testInfo.title).toEqual([]);
});

test("K inside a text field types instead of opening the panel", async ({ page }) => {
  await page.goto("/vyhledavani/");
  const input = page.locator('main input[type="search"]');
  await input.fill("");
  await input.press("k");
  await expect(input).toHaveValue("k");
  await expect(page.locator(`[${PANEL_MARKER}]`)).toHaveCount(0);
});

test("Rentgen outlines blocks by source and survives clicks", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto(`${BAG}?kapota=1`);
  const panel = page.locator(`[${PANEL_MARKER}]`);
  await expect(panel).toBeVisible();
  await expandPanel(page);
  await expect(page.locator("[data-hood-xray]")).toHaveCount(0);

  const toggle = panel.locator("[data-hood-xray-toggle]");
  if (testInfo.project.name === "mobile") await expect(panel.locator("[data-hood-intro]")).toBeVisible();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  const frames = page.locator("[data-hood-frame]");
  await expect(frames.first()).toBeVisible();
  expect(await frames.count()).toBeGreaterThanOrEqual(2);
  await expect(page.locator('[data-hood-frame="headless"]', { hasText: "ProductDetail" }).first()).toContainText(/(Headless, )?ProductDetail(, \d+ b)?, ISR/);
  // frames never intercept the page
  expect(await page.locator("[data-hood-xray]").evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");
  await page.screenshot({ path: `tmp/review-k2b/xray-pdp-${testInfo.project.name}.png`, caret: "initial" });

  await page.goto("/");
  await expect(page.locator("[data-hood-frame]").first()).toBeVisible();
  await page.screenshot({ path: `tmp/review-k2b/xray-home-${testInfo.project.name}.png`, caret: "initial" });

  await expandPanel(page); // the panel returns to collapsed after navigation
  await toggle.click();
  await expect(page.locator("[data-hood-xray]")).toHaveCount(0);
  expect(errors, testInfo.title).toEqual([]);
});

test("same-name queries are grouped and expandable", async ({ page }) => {
  await page.goto("/?kapota=1");
  await expandPanel(page);
  const payload = await readPayload(page);
  const names = payload.entries.map((e) => e.name);
  const dupes = names.filter((n, i) => names.indexOf(n) !== i);
  const list = page.locator("[data-hood-queries]");
  await page.locator("[data-hood-queries-details] > summary").click();
  await expect(list).toBeVisible();
  await expect(list.locator(":scope > li")).toHaveCount(new Set(names).size);
  if (dupes.length > 0) {
    const group = list.locator("[data-hood-group]").first();
    await expect(group.locator("[data-hood-group-items]")).toHaveCount(0);
    await group.getByRole("button").click();
    await expect(group.locator("[data-hood-group-items] li").first()).toBeVisible();
  }
});

test("footer link opens the panel; collapse works", async ({ page }, testInfo) => {
  await page.goto("/");
  await page.waitForLoadState("load");
  await expect(page.locator(`[${PANEL_MARKER}]`)).toHaveCount(0);
  const link = page.getByTestId("hood-open");
  await link.scrollIntoViewIfNeeded();
  await link.click();
  const panel = page.locator(`[${PANEL_MARKER}]`);
  await expect(panel).toBeVisible();
  // An explicit open (footer link) is expanded on mobile too (AD1).
  await expandPanel(page);
  await expect(panel.locator("[data-hood-how]")).toContainText("cache");
  await page.screenshot({ path: `tmp/review-p1/panel-footer-${testInfo.project.name}.png`, caret: "initial" });
  const box = await panel.boundingBox();
  const vw = page.viewportSize()!.width;
  if (testInfo.project.name === "mobile") expect(box!.width).toBeGreaterThanOrEqual(vw - 1);
  await panel.getByRole("button", { name: "Sbalit panel" }).last().click();
  await expect(panel.locator("[data-hood-intro]")).toBeHidden();
  await panel.getByRole("button", { name: "Rozbalit panel" }).last().click();
  await expect(panel.locator("[data-hood-intro]")).toBeVisible();
});

test("homepage signature opens the panel; panel links to the agency and separates visit from generation", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto("/");
  await page.waitForLoadState("load");
  const sig = page.getByTestId("agency-signature");
  await expect(sig).toBeVisible();
  await expect(sig).toContainText("Postavili Webotvůrci nad Shoptetem");
  await expect(page.getByTestId("agency-signature-agency")).toHaveAttribute("href", /utm_source=vitrina-demo.*utm_medium=signature/);
  const box = await sig.boundingBox();
  expect(box!.y).toBeLessThan(page.viewportSize()!.height * 1.3); // below the fold on a phone by design (V5-6)
  if (testInfo.project.name === "mobile") expect(box!.height).toBeLessThan(80); // up to two lines at 12 px (V3b)
  await page.screenshot({ path: `tmp/review-q2/signature-${testInfo.project.name}.png`, caret: "initial" });

  await expect(page.locator(`[${PANEL_MARKER}]`)).toHaveCount(0);
  await page.getByTestId("signature-hood-open").click();
  const panel = page.locator(`[${PANEL_MARKER}]`);
  await expect(panel).toBeVisible();
  await expandPanel(page);

  await expect(panel.locator("[data-hood-total]")).toContainText(/\d/);
  await expect(panel.getByText("Při vygenerování stránky")).toBeVisible();
  await expect(panel.locator("[data-hood-visit]")).toBeVisible();
  await expect(panel.getByText("Tato návštěva")).toBeVisible();
  await expect(panel).not.toContainText("b teď");
  const cta = panel.getByTestId("hood-agency-cta");
  await cta.scrollIntoViewIfNeeded();
  await expect(cta).toHaveAttribute("href", /utm_source=vitrina-demo.*utm_medium=hood/);
  await page.screenshot({ path: `tmp/review-q2/panel-${testInfo.project.name}.png`, caret: "initial" });
  expect(errors, testInfo.title).toEqual([]);
});

test("Rentgen marks sections across the PDP and the panel does not cover the buy box", async ({ page }, testInfo) => {
  await page.goto(`${BAG}?kapota=1`);
  const panel = page.locator(`[${PANEL_MARKER}]`);
  await expect(panel).toBeVisible();
  await expandPanel(page);
  await panel.locator("[data-hood-xray-toggle]").click();
  expect(await page.locator("[data-hood-src]").count()).toBeGreaterThanOrEqual(8);
  await page.mouse.wheel(0, 2400);
  await page.waitForTimeout(500);
  expect(await page.locator("[data-hood-frame]").count()).toBeGreaterThanOrEqual(1);
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(500);
  expect(await page.locator("[data-hood-frame]").count()).toBeGreaterThanOrEqual(1);
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(400);
  if (testInfo.project.name === "desktop") {
    const p = await panel.boundingBox();
    const buy = await page.locator("[data-hood-src='headless:ProductDetail,rest:GET /api/products/:id']").first().boundingBox();
    expect(p!.x + p!.width).toBeLessThanOrEqual(buy!.x + 1);
  }
  await page.screenshot({ path: `tmp/review-q2/xray-pdp-${testInfo.project.name}.png`, caret: "initial" });
});

test("panel follows a client-side listing change and stays legible with 44 px targets", async ({ page, isMobile }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto("/odevy/?kapota=1");
  await expandPanel(page);
  const panel = page.locator(`[${PANEL_MARKER}]`);
  await expect(panel.locator("[data-hood-mode]")).toHaveAttribute("data-hood-mode", "isr");

  await panel.locator("[data-hood-queries-details] > summary").click();
  // Minimum text size (12 px) for everything the panel and Rentgen print.
  await panel.locator("[data-hood-xray-toggle]").click();
  await expect(page.locator("[data-hood-frame]").first()).toBeVisible();
  const sizes = await page.evaluate(() => {
    const els = [...document.querySelectorAll<HTMLElement>("[data-hood-panel] *, [data-hood-xray] *")];
    return els
      .filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? "").trim()))
      .filter((el) => el.getClientRects().length > 0 && !el.closest("[hidden]"))
      .map((el) => ({ size: parseFloat(getComputedStyle(el).fontSize), text: (el.textContent ?? "").slice(0, 30) }));
  });
  expect(sizes.length).toBeGreaterThan(5);
  expect(sizes.filter((s) => s.size < 12)).toEqual([]);

  // Every control resolves a 44 x 44 box around its centre to itself (hit areas may be padded pseudo-elements).
  const hit = await page.evaluate(() => {
    const out: string[] = [];
    const visible = [...document.querySelectorAll<HTMLElement>("[data-hood-panel] button")].filter((b) => b.getClientRects().length > 0 && getComputedStyle(b).visibility !== "hidden");
    for (const b of visible) {
      b.scrollIntoView({ block: "center" });
      const r = b.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      for (const [dx, dy] of [[-21, -21], [21, -21], [-21, 21], [21, 21]] as const) {
        const hitEl = document.elementFromPoint(cx + dx, cy + dy);
        if (!hitEl || (hitEl !== b && !b.contains(hitEl))) out.push(`${b.getAttribute("aria-label") ?? b.textContent}@${dx},${dy}`);
      }
    }
    return out;
  });
  if (isMobile) expect(hit).toEqual([]);
  // Mobile: Rentgen on shrinks the panel to a low bar with its own switch.
  await panel.locator("[data-hood-bar-toggle], [data-hood-xray-toggle]:visible").first().click();

  // Listing change without a reload: the panel switches to the server action's data.
  // dispatchEvent: on mobile the open panel sits over the filter bar
  await page.getByTestId("filter-instock").dispatchEvent("click");
  await expect(panel.locator("[data-hood-mode]")).toHaveAttribute("data-hood-mode", "dynamic");
  await expect(panel.locator("[data-hood-visit]")).toHaveAttribute("data-hood-visit", "dynamic");
  await expect(panel.locator("[data-hood-queries]")).toContainText("CategoryProducts"); // text of a closed disclosure
  await page.screenshot({ path: `tmp/shots/hood-listing-${testInfo.project.name}.png`, caret: "initial" });
  expect(errors, testInfo.title).toEqual([]);
});

test("mobile fresh session: cookie bar, hood handle and sticky buy bar stack without overlap", async ({ page, isMobile }) => {
  test.skip(!isMobile, "bottom stack is a mobile concern");
  await page.addInitScript(() => localStorage.removeItem("vt-cookies"));
  await page.goto("/psaci-potreby/stolni-lampa/?kapota=1");
  const panel = page.locator(`[${PANEL_MARKER}]`);
  await expect(panel).toBeAttached();
  const handle = panel.getByRole("button", { name: "Rozbalit panel" }).first();
  const buy = page.getByTestId("pdp-sticky").getByRole("button").first();
  const cookie = page.getByRole("button", { name: "Odmítnout" }).first();
  // Explicit open (AD1): the panel is expanded and the cookie bar steps aside (hidden, not dismissed).
  await expect(panel).toBeVisible();
  await expect(panel).not.toHaveAttribute("data-min", /.*/);
  await expect(cookie).toBeHidden();
  await panel.getByRole("button", { name: "Sbalit panel" }).first().click();
  await expect(cookie).toBeVisible();
  // The collapsed hood bar waits for the consent choice (AB2); the buy bar stacks above the cookie bar (AH2).
  await expect(panel).toBeHidden();
  const sticky = page.getByTestId("pdp-sticky");
  if ((await sticky.getAttribute("data-hidden")) === "false") {
    const sb = (await sticky.boundingBox())!;
    const cb = (await page.locator(".cookie-bar").boundingBox())!;
    expect(sb.y + sb.height, "sticky above cookie bar").toBeLessThanOrEqual(cb.y + 1);
  }
  const topmost = async (loc: typeof handle) => {
    const box = (await loc.boundingBox())!;
    return loc.evaluate((el, c) => {
      const hit = document.elementFromPoint(c.x, c.y);
      return !!hit && (el === hit || el.contains(hit));
    }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
  };
  await cookie.click();
  await expect(cookie).toBeHidden();
  await expect(panel).toBeVisible();
  await page.waitForTimeout(400);
  expect(await topmost(handle), "hood handle topmost").toBe(true);
  expect(await topmost(buy), "sticky add topmost").toBe(true);
});

for (const base of ["", "/en"]) {
  test(`mobile: hood stays above the sticky buy bar after scrolling down and back up (${base || "cs"})`, async ({ page, isMobile }) => {
    test.skip(!isMobile, "bottom stack is a mobile concern");
    await page.addInitScript(() => localStorage.removeItem("vt-cookies"));
    await page.goto(`${base}/bundy-a-kabaty/vlneny-kabat/?kapota=1`);
    const panel = page.locator(`[${PANEL_MARKER}]`);
    await page.getByRole("button", { name: /Odmítnout|Reject/ }).first().click();
    await expect(panel).toBeVisible();
    const sticky = page.getByTestId("pdp-sticky");
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < height; y += 600) {
      await page.evaluate((v) => window.scrollTo(0, v), y);
      await page.waitForTimeout(80);
    }
    for (let y = height; y > 0; y -= 600) {
      await page.evaluate((v) => window.scrollTo(0, v), y);
      await page.waitForTimeout(80);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(1500);
    if ((await sticky.getAttribute("data-hidden")) === "false") {
      const s = (await sticky.boundingBox())!;
      const p = (await panel.boundingBox())!;
      expect(p.y + p.height).toBeLessThanOrEqual(s.y + 1);
      const topmost = (loc: typeof sticky) =>
        loc.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          return !!hit && el.contains(hit);
        });
      expect(await topmost(sticky), "sticky topmost").toBe(true);
      expect(await topmost(panel), "hood topmost").toBe(true);
    }
  });
}

const boxesOverlap =(a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test("desktop: panel sits bottom-right, clear of the hero headline and the cookie bar", async ({ page, isMobile }, testInfo) => {
  test.skip(isMobile, "desktop layout");
  await page.addInitScript(() => localStorage.removeItem("vt-cookies"));
  await page.goto("/?kapota=1");
  const panel = page.locator(`[${PANEL_MARKER}]`);
  await expect(panel).toBeVisible();
  const cookie = page.locator(".cookie-bar");
  await expect(cookie).toBeHidden(); // explicit open wins over the cookie pill (AD1)
  await page.waitForTimeout(500);
  const p = (await panel.boundingBox())!;
  const vw = page.viewportSize()!.width;
  expect(p.x + p.width, "panel hugs the right edge").toBeGreaterThan(vw - 40);
  expect(boxesOverlap(p, (await page.locator("main h1").first().boundingBox())!), "hero h1").toBe(false);
  await page.screenshot({ path: `tmp/review-u3/home-${testInfo.project.name}.png`, caret: "initial" });
});

const measureFrames = (page: Page) =>
  page.evaluate(() => {
    const targets = [...document.querySelectorAll<HTMLElement>("[data-hood-src]")];
    const out: string[] = [];
    let checked = 0;
    document.querySelectorAll<HTMLElement>("[data-hood-frame]").forEach((f) => {
      const t = targets[Number(f.dataset.hoodFrameId)];
      if (!t) return;
      const tr = t.getBoundingClientRect();
      const fr = f.getBoundingClientRect();
      // Only blocks fully inside the viewport: a clipped edge has no room for a margin by design.
      if (tr.top < 8 || tr.bottom > innerHeight - 8 || tr.left < 8 || tr.right > innerWidth - 8) return;
      checked++;
      const m = 4;
      if (fr.left > tr.left - m || fr.top > tr.top - m || fr.right < tr.right + m || fr.bottom < tr.bottom + m) out.push(`frame ${f.dataset.hoodFrame}`);
    });
    document.querySelectorAll<HTMLElement>("[data-hood-label]").forEach((l) => {
      const r = l.getBoundingClientRect();
      if (r.left < 0 || r.right > innerWidth) out.push(`label outside: ${l.textContent}`);
    });
    return { out, checked };
  });

test("Rentgen outlines keep a margin around their blocks and labels stay in the viewport", async ({ page, isMobile }, testInfo) => {
  await page.goto(`${BAG}?kapota=1`);
  const panel = page.locator(`[${PANEL_MARKER}]`);
  await expect(panel).toBeVisible();
  await expandPanel(page);
  await panel.locator("[data-hood-xray-toggle]").click();
  await expect(page.locator("[data-hood-frame]").first()).toBeVisible();
  await page.waitForTimeout(600);
  const bad = await measureFrames(page);
  expect(bad.out).toEqual([]);
  await page.screenshot({ path: `tmp/review-u3/xray-pdp-${testInfo.project.name}.png`, caret: "initial" });
  // The v4 PDP blocks are full-bleed or taller than the screen, so the margin is measured where blocks fit: the category.
  if (!isMobile) await page.setViewportSize({ width: 1440, height: 1600 }); // tall enough for whole cards
  await page.goto("/tasky-a-batohy/");
  await expect(page.locator("[data-hood-frame]").first()).toBeVisible();
  await page.waitForTimeout(600);
  const cat = await measureFrames(page);
  if (!isMobile) expect(cat.checked).toBeGreaterThanOrEqual(1);
  expect(cat.out).toEqual([]);
  await page.goto("/");
  await expect(page.locator("[data-hood-frame]").first()).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `tmp/review-u3/xray-home-${testInfo.project.name}.png`, caret: "initial" });
});

// Z4 + AI1: below desktop a navigation returns the panel to its collapsed state; on desktop (>= 64rem) an
// expanded panel stays expanded until the visitor collapses it, and it stays clear of the page's primary content.
const inside = (b: { x: number; y: number; width: number; height: number }, x: number, y: number) =>
  x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height;

for (const fresh of [true, false]) {
  test(`navigating from a category to a PDP keeps the panel off the photo, CTA and cookie bar (${fresh ? "fresh session" : "cookies accepted"})`, async ({ page, isMobile }, testInfo) => {
    if (fresh) await page.addInitScript(() => localStorage.removeItem("vt-cookies"));
    const panel = page.locator(`[${PANEL_MARKER}]`);
    // Mobile, fresh session: the collapsed hood bar waits for the cookie choice (AB2), so it is only attached.
    const shown = () => (fresh && isMobile ? expect(panel).toBeAttached() : expect(panel).toBeVisible());
    await page.goto("/tasky-a-batohy/?kapota=1");
    await expect(panel).toBeVisible(); // explicit open: expanded everywhere (AD1)
    await expect(panel.locator("[data-hood-intro]")).toBeVisible();
    await page.screenshot({ path: `tmp/review-z4/home-${fresh ? "fresh" : "ok"}-${testInfo.project.name}.png`, caret: "initial" });

    // Mobile: the expanded panel covers the product list; collapse it first.
    if (isMobile) await panel.getByRole("button", { name: "Sbalit panel" }).first().click();
    // Client-side navigation.
    await page.getByRole("link", { name: /Městský batoh/ }).first().click();
    await expect(page).toHaveURL(/mestsky-batoh/);
    await expect(page.getByTestId("pdp-add")).toBeVisible();
    await expect(panel).toHaveAttribute("data-min", ""); // desktop below 1600 px: restored panel is the icon (AL2)
    await page.waitForTimeout(900);

    const check = async (label: string) => {
      const p = (await panel.boundingBox())!;
      if (isMobile) {
        await expect(panel).toHaveAttribute("data-min", "");
        const sticky = page.getByTestId("pdp-sticky");
        if (!fresh && (await sticky.getAttribute("data-hidden")) === "false") {
          expect(boxesOverlap(p, (await sticky.boundingBox())!), `${label}: sticky CTA`).toBe(false);
        }
      } else {
        // Restored from the tab state on a PDP below 1600 px: shown as the icon (AL2), clear of photo and CTA.
        await expect(panel).toHaveAttribute("data-min", "");
        const photo = (await page.locator("main img").first().boundingBox())!;
        expect(inside(p, photo.x + photo.width / 2, photo.y + photo.height / 2), `${label}: photo centre`).toBe(false);
        expect(boxesOverlap(p, (await page.getByTestId("pdp-add").boundingBox())!), `${label}: buy box CTA`).toBe(false);
      }
      await page.screenshot({ path: `tmp/review-z4/pdp-${label}-${fresh ? "fresh" : "ok"}-${testInfo.project.name}.png`, caret: "initial" });
    };
    await check("soft");

    // Full navigation to another page keeps the panel on, in the same state.
    await page.goto("/");
    await shown();
    await page.goto(BAG);
    await expect(page.getByTestId("pdp-add")).toBeVisible();
    await page.waitForTimeout(900);
    await check("full");

    // Desktop: once collapsed, the chip stays clear of the photo, CTA and cookie bar.
    if (!isMobile) {
      await page.keyboard.press("Escape");
      await expect(panel).toHaveAttribute("data-min", "");
      await page.waitForTimeout(600);
      const p = (await panel.boundingBox())!;
      if (fresh) {
        const cookie = page.locator(".cookie-bar");
        await expect(cookie).toBeVisible();
        expect(boxesOverlap(p, (await cookie.boundingBox())!), "collapsed: cookie bar").toBe(false);
      }
      expect(boxesOverlap(p, (await page.locator("main img").first().boundingBox())!), "collapsed: main photo").toBe(false);
      expect(boxesOverlap(p, (await page.getByTestId("pdp-add").boundingBox())!), "collapsed: CTA").toBe(false);
    }
  });
}

test("K and ?kapota=1 expand the panel again after a navigation", async ({ page, isMobile }) => {
  test.skip(isMobile, "mobile always starts collapsed");
  const panel = page.locator(`[${PANEL_MARKER}]`);
  await page.goto("/?kapota=1");
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveAttribute("data-min", "");
  await page.goto(BAG);
  await expect(panel).toHaveAttribute("data-min", "");
  await page.goto(`${BAG}?kapota=1`);
  await expect(panel.locator("[data-hood-intro]")).toBeVisible();
});

// AE5: x-ray labels sit outside their boxes and never cover the brand name.
const COAT = "/bundy-a-kabaty/vlneny-kabat/";
test("x-ray labels on the coat PDP do not cover the brand name or each other", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop layout");
  await page.goto(`${COAT}?kapota=1`);
  const panel = page.locator(`[${PANEL_MARKER}]`);
  await expect(panel).toBeVisible();
  await panel.locator("[data-hood-xray-toggle]").click();
  await expect(page.locator("[data-hood-label]").first()).toBeVisible();
  await page.waitForTimeout(700);
  const brand = (await page.getByText("Soukenka", { exact: true }).first().boundingBox())!;
  const labels = await page.locator("[data-hood-label]").evaluateAll((els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height, text: e.textContent ?? "" };
    }),
  );
  expect(labels.length).toBeGreaterThan(2);
  for (const l of labels) expect(boxesOverlap(l, brand), `label ${l.text} vs brand`).toBe(false);
  for (let i = 0; i < labels.length; i++) {
    for (let j = i + 1; j < labels.length; j++) expect(boxesOverlap(labels[i]!, labels[j]!), `label ${labels[i]!.text} vs ${labels[j]!.text}`).toBe(false);
  }
  await page.screenshot({ path: `tmp/shots/ae5-xray-coat.png`, caret: "initial" });
});

for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }]) {
  test(`expanded hood leaves the buy CTA free on the PDP (mosaic, no arrows) (${size.width}x${size.height})`, async ({ page, isMobile }) => {
    test.skip(isMobile, "desktop layout");
    await page.setViewportSize(size);
    await page.goto(`${COAT}?kapota=1`);
    const panel = page.locator(`[${PANEL_MARKER}]`);
    await expect(panel).toBeVisible();
    await expect(panel.locator("[data-hood-intro]")).toBeVisible();
    await expect(page.getByTestId("pdp-add")).toBeVisible();
    await page.waitForTimeout(800);
    const p = (await panel.boundingBox())!;
    expect(p.width).toBeLessThanOrEqual(380);
    expect(boxesOverlap(p, (await page.getByTestId("pdp-add").boundingBox())!), "CTA").toBe(false);
    // v5 §9: the desktop gallery is a mosaic without thumbnails or arrows (click = lightbox); nothing to cover there.
    await expect(page.locator(".pdp-arrow:visible")).toHaveCount(0);
    await page.screenshot({ path: `tmp/shots/ae5-panel-${size.width}.png`, caret: "initial" });
  });
}

test("pitch: CTA is on the first screen, disclosures are closed, the proof line matches the data", async ({ page, isMobile }, testInfo) => {
  if (!isMobile) await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`${BAG}?kapota=1`);
  await expandPanel(page);
  const panel = page.locator(`[${PANEL_MARKER}]`);
  const cta = panel.getByTestId("hood-agency-cta");
  await expect(cta).toBeVisible();
  const vh = page.viewportSize()!.height;
  const c = (await cta.boundingBox())!;
  const p = (await panel.boundingBox())!;
  expect(c.y).toBeGreaterThanOrEqual(p.y);
  expect(c.y + c.height).toBeLessThanOrEqual(Math.min(vh, p.y + p.height) + 1); // 1 px for subpixel layout
  if (isMobile) expect(c.y + c.height).toBeLessThanOrEqual(844);
  await expect(panel.locator("[data-hood-how]")).not.toHaveAttribute("open", "");
  await expect(panel.locator("[data-hood-queries-details]")).not.toHaveAttribute("open", "");
  await expect(panel.locator("[data-hood-queries-details] > summary")).toContainText(/\(\d+\)/);

  const payload = await readPayload(page);
  const proof = panel.locator("[data-hood-proof]");
  await expect(proof).toBeVisible();
  await expect(proof).toHaveAttribute("data-hood-proof-cost", String(payload.totals.cost));
  const calls = Number(await proof.getAttribute("data-hood-proof-calls"));
  expect(calls).toBe(payload.mode === "dynamic" ? payload.entries.length : 0);
  await expect(proof).toContainText(`${calls} volání API při této návštěvě`);
  await expect(panel.locator("[data-hood-queries-details] > summary")).toContainText(`(${payload.entries.length})`);
  await page.screenshot({ path: `tmp/shots/hood-pitch-${testInfo.project.name}.png`, caret: "initial" });
});

// AG5: floating elements stay clear of content.
const rectsOverlap = (a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

for (const vp of [{ width: 1280, height: 720 }, { width: 1366, height: 768 }, { width: 1440, height: 900 }]) {
  test(`collapsed hood chip is a 44 px icon clear of card prices and the PDP stock line at ${vp.width}x${vp.height}`, async ({ page, isMobile }) => {
    test.skip(isMobile, "desktop icon");
    await page.setViewportSize(vp);
    const panel = page.locator(`[${PANEL_MARKER}]`);
    const collapse = async () => {
      await expect(panel).toBeVisible();
      await panel.getByRole("button", { name: "Sbalit panel" }).first().click();
      await expect(panel).toHaveAttribute("data-min", "");
      await page.waitForTimeout(400);
    };
    await page.goto("/tasky-a-batohy/?kapota=1");
    await collapse();
    const chip = (await panel.boundingBox())!;
    expect(chip.width).toBeLessThanOrEqual(46);
    expect(chip.height).toBeLessThanOrEqual(46);
    const prices = page.locator("[data-product-card] h3 + div");
    for (let i = 0; i < Math.min(await prices.count(), 12); i++) {
      const b = await prices.nth(i).boundingBox();
      if (b && b.y + b.height < vp.height) expect(rectsOverlap(chip, b), `card price ${i}`).toBe(false);
    }
    await page.screenshot({ path: `tmp/shots/ag5-chip-category-${vp.width}.png` });
    await page.goto("/psaci-potreby/stolni-lampa/?kapota=1");
    await collapse();
    const stock = page.locator("main").getByText(/^Skladem/).first();
    await expect(stock).toBeVisible();
    expect(rectsOverlap((await panel.boundingBox())!, (await stock.boundingBox())!), "stock line").toBe(false);
    await page.screenshot({ path: `tmp/shots/ag5-chip-pdp-${vp.width}.png` });
    // Clicking the icon expands the panel again.
    // The dev-only Next indicator can sit over the bottom-left chip, so dispatch the click.
    await panel.getByRole("button", { name: "Rozbalit panel" }).first().dispatchEvent("click");
    await expect(panel.locator("[data-hood-intro]")).toBeVisible();
  });
}

test("x-ray header labels stay clear of the logo, and wrap instead of truncating", async ({ page, isMobile }, testInfo) => {
  test.skip(isMobile, "narrow viewports use one-line truncated labels (AP1)");
  await page.goto("/?kapota=1");
  await expandPanel(page);
  await page.getByRole("switch", { name: /Rentgen/ }).click();
  await expect(page.locator("[data-hood-frame]").first()).toBeVisible();
  await page.waitForTimeout(600);
  const logo = (await page.locator("header").first().getByRole("link", { name: /úvodní stránka|home/i }).first().boundingBox())!;
  const labels = page.locator("[data-hood-label]");
  const n = await labels.count();
  for (let i = 0; i < n; i++) {
    const l = labels.nth(i);
    const b = await l.boundingBox();
    if (!b || b.y > 140) continue;
    expect(rectsOverlap(b, logo), `label ${i} vs logo`).toBe(false);
    const trunc = await l.evaluate((e) => e.scrollWidth > e.clientWidth + 1);
    expect(trunc, `label ${i} truncated`).toBe(false);
  }
  await page.screenshot({ path: `tmp/shots/ag5-xray-header-${testInfo.project.name}.png` });
});

test("footer link works when clicked right after goto (before hydration)", async ({ page }) => {
  await page.goto("/", { waitUntil: "commit" });
  const link = page.getByTestId("hood-open");
  await expect(link).toHaveAttribute("href", "?kapota=1");
  await link.scrollIntoViewIfNeeded();
  await link.click();
  await expect(page.locator(`[${PANEL_MARKER}]`)).toBeVisible();
  await expect(page.locator(`[${PANEL_MARKER}]`).locator("[data-hood-intro]")).toBeVisible();
});

// AI1: the panel proves the shop is fast, so it must not shift anything itself (CLS <= 0.01).
async function observeShifts(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __cls: number };
    w.__cls = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as Array<{ value: number; hadRecentInput: boolean }>) if (!e.hadRecentInput) w.__cls += e.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
}
const cls = (page: Page) => page.evaluate(() => (window as unknown as { __cls: number }).__cls);

for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }]) {
  for (const [name, path] of [["PDP", BAG], ["home", "/"], ["category", "/tasky-a-batohy/"]] as const) {
    test(`opening the panel and toggling Rentgen keep CLS <= 0.01 on the ${name} (${size.width}x${size.height})`, async ({ page, isMobile }) => {
      test.skip(isMobile, "desktop sizes");
      await page.setViewportSize(size);
      await observeShifts(page);
      await page.goto(`${path}?kapota=1`);
      const panel = page.locator(`[${PANEL_MARKER}]`);
      await expect(panel.locator("[data-hood-intro]")).toBeVisible();
      await page.waitForTimeout(1200);
      const opened = await cls(page);
      expect(opened, "open").toBeLessThanOrEqual(0.01);
      // Programmatic clicks: a real click would mark the shifts as caused by input and hide them.
      const toggle = () => page.evaluate(() => document.querySelector<HTMLElement>("[data-hood-xray-toggle]")!.click());
      await toggle();
      await expect(page.locator("[data-hood-label]").first()).toBeVisible();
      await page.waitForTimeout(800);
      await toggle();
      await page.waitForTimeout(500);
      expect(await cls(page), "Rentgen on and off").toBeLessThanOrEqual(0.01);
      // An open on an already loaded page (the footer link / hood:open event) does not shift either.
      await page.evaluate(() => document.querySelector<HTMLElement>('[data-hood-panel] [aria-label="Zavřít panel"]')!.click());
      await expect(panel).toHaveCount(0);
      await page.evaluate(() => dispatchEvent(new Event("hood:open")));
      await expect(panel.locator("[data-hood-intro]")).toBeVisible();
      await page.waitForTimeout(800);
      expect(await cls(page), "open via event").toBeLessThanOrEqual(0.01);
    });
  }
}

for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }]) {
  test(`desktop: an expanded panel stays expanded across navigation and keeps CTAs free (${size.width}x${size.height})`, async ({ page, isMobile }) => {
    test.skip(isMobile, "desktop keeps the state; mobile starts collapsed (Z4)");
    await page.setViewportSize(size);
    const panel = page.locator(`[${PANEL_MARKER}]`);
    const expanded = async () => {
      await expect(panel).toBeVisible();
      await expect(panel).not.toHaveAttribute("data-min", /.*/);
      await expect(panel.locator("[data-hood-intro]")).toBeVisible();
    };
    const clear = async (cta: ReturnType<Page["locator"]>, label: string) => {
      await expect(cta).toBeVisible();
      await page.waitForTimeout(500);
      expect(boxesOverlap((await panel.boundingBox())!, (await cta.boundingBox())!), label).toBe(false);
    };
    await page.goto("/tasky-a-batohy/?kapota=1");
    await expanded();
    const categoryMode = await panel.locator("[data-hood-mode]").getAttribute("data-hood-mode");
    // Client-side navigation to the PDP: only the icon (AL2), so it cannot cover the gallery; the expanded
    // variant is checked via the explicit open (?kapota=1) below.
    await page.getByRole("link", { name: /Městský batoh/ }).first().click();
    await expect(page).toHaveURL(/mestsky-batoh/);
    await expect(panel).toHaveAttribute("data-min", "");
    await page.goto(`${BAG}?kapota=1`);
    await expanded();
    await clear(page.getByTestId("pdp-add"), "PDP buy CTA");
    for (const b of await page.locator(".pdp-arrow:visible").all()) expect(boxesOverlap((await panel.boundingBox())!, (await b.boundingBox())!), "gallery arrow").toBe(false);
    await page.screenshot({ path: `tmp/shots/ai1-pdp-${size.width}.png`, caret: "initial" });
    // Back to the category: expanded again (the stored state was never overwritten).
    await page.goto("/tasky-a-batohy/");
    await expanded();
    expect(await panel.locator("[data-hood-mode]").getAttribute("data-hood-mode")).toBe(categoryMode);
    await page.screenshot({ path: `tmp/shots/ai1-category-${size.width}.png`, caret: "initial" });
    // Cart with an item: dynamic page, checkout CTA stays free.
    await page.goto(BAG);
    await expect(panel).toBeVisible();
    await expect(panel).toHaveAttribute("data-min", ""); // restored on a PDP below 1600 px: icon only (AL2)
    await page.getByTestId("pdp-add").click();
    await expect(page.getByTestId("cart-drawer")).toBeVisible();
    await page.getByTestId("cart-close").click();
    await page.goto("/kosik/");
    await expanded();
    await expect(panel.locator("[data-hood-mode]")).toHaveAttribute("data-hood-mode", "dynamic");
    await clear(page.locator('[data-testid^="checkout-link"]:visible').first(), "cart checkout CTA");
    await page.screenshot({ path: `tmp/shots/ai1-cart-${size.width}.png`, caret: "initial" });
  });
}

test("Esc collapses the panel instead of closing it, and the state survives a navigation", async ({ page, isMobile }) => {
  const panel = page.locator(`[${PANEL_MARKER}]`);
  await page.goto("/tasky-a-batohy/?kapota=1");
  await expandPanel(page);
  await page.keyboard.press("Escape");
  await expect(panel).toBeVisible();
  await expect(panel).toHaveAttribute("data-min", "");
  await page.getByRole("link", { name: /Městský batoh/ }).first().click();
  await expect(page).toHaveURL(/mestsky-batoh/);
  await expect(panel).toHaveAttribute("data-min", "");
  if (!isMobile) await expect(panel.locator("[data-hood-icon]")).toBeVisible();
});
