import { expect, test, type Page } from "@playwright/test";

/**
 * V5-11: footer (direction-v5 6.10) and the dark mode walk. Every key surface is opened in dark mode, a script
 * checks text contrast (AA) and looks for big pure-white holes, screenshots go to tmp/shots/v5-11-*.
 */

const BAG = "/tasky-a-batohy/mestsky-batoh/";

test.use({ actionTimeout: 10_000 });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

async function setTheme(page: Page, theme: "dark" | "light") {
  await page.addInitScript((t) => localStorage.setItem("vt-theme", t), theme);
}

interface Finding {
  kind: string;
  text: string;
  info: string;
}

/** Text contrast (AA) of every visible text node on its effective background, plus pure-white holes. */
async function audit(page: Page, scope?: string, holes = true): Promise<Finding[]> {
  return page.evaluate(([scopeSel, holes]) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    const parse = (c: string): [number, number, number, number] => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = "#000";
      ctx.fillStyle = c;
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      // alpha via a second draw on transparent: getImageData returns premultiplied-unaware values
      return [d[0] ?? 0, d[1] ?? 0, d[2] ?? 0, (d[3] ?? 0) / 255];
    };
    const lum = ([r = 0, g = 0, b = 0]: number[]) => {
      const f = (v: number) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const over = (top: number[], bottom: number[]) => {
      const [tr = 0, tg = 0, tb = 0, a = 1] = top;
      const [br = 0, bg = 0, bb = 0] = bottom;
      return [tr * a + br * (1 - a), tg * a + bg * (1 - a), tb * a + bb * (1 - a), 1];
    };
    const root = scopeSel ? document.querySelector(scopeSel) : document.body;
    const out: { kind: string; text: string; info: string }[] = [];
    if (!root) return [{ kind: "scope", text: scopeSel ?? "", info: "missing" }];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const seen = new Set<Element>();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = (n.textContent ?? "").trim();
      const el = n.parentElement;
      if (!text || !el || seen.has(el)) continue;
      seen.add(el);
      if (el.closest("script,style,noscript,[aria-hidden='true'],[hidden],.sr-only")) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.display === "none") continue;
      let opacity = 1;
      let skip = false;
      let bg: number[] = [0, 0, 0, 0];
      const chain: Element[] = [];
      for (let p: Element | null = el; p; p = p.parentElement) chain.push(p);
      for (const p of chain) {
        const s = getComputedStyle(p);
        opacity *= Number(s.opacity);
        if (s.visibility === "hidden") skip = true;
      }
      if (skip || opacity < 0.5) continue;
      // Effective background: composite ancestors from the nearest up to the first opaque one.
      const layers: number[][] = [];
      for (const p of chain) {
        const s = getComputedStyle(p);
        if (s.backgroundImage !== "none") {
          skip = true; // photo or gradient behind the text: judged by eye on the screenshot
          break;
        }
        const c = parse(s.backgroundColor);
        if (c[3] > 0) layers.push(c);
        if (c[3] >= 0.999) break;
      }
      if (skip) continue;
      bg = [255, 255, 255, 1];
      for (const l of layers.reverse()) bg = over(l, bg);
      const fg = over(parse(cs.color), bg);
      const l1 = lum(fg);
      const l2 = lum(bg);
      const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      const size = parseFloat(cs.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
      const need = large ? 3 : 4.5;
      if (ratio < need) {
        out.push({ kind: "contrast", text: text.slice(0, 40), info: `${ratio.toFixed(2)} < ${need} (${cs.color} on rgb(${bg.slice(0, 3).map(Math.round)})) <${el.tagName.toLowerCase()} class="${String(el.className).slice(0, 60)}">` });
      }
    }
    // White holes: opaque pure white boxes larger than 12000 px2 in the viewport-or-page.
    for (const el of holes ? root.querySelectorAll("*") : []) {
      const s = getComputedStyle(el);
      if (s.backgroundColor !== "rgb(255, 255, 255)") continue;
      if (el.closest("[aria-hidden='true'],picture,img,svg,[data-photo],.scene-card__photo")) continue;
      const r = el.getBoundingClientRect();
      if (r.width * r.height > 12000) {
        out.push({ kind: "white-hole", text: "", info: `${Math.round(r.width)}x${Math.round(r.height)} <${el.tagName.toLowerCase()} class="${String(el.className).slice(0, 80)}">` });
      }
    }
    return out;
  }, [scope ?? null, holes] as const);
}

async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
}

function shot(page: Page, name: string, theme: string, projectName: string) {
  return page.screenshot({ path: `tmp/shots/v5-11-${name}-${theme}-${projectName}.png`, fullPage: false });
}

test("footer v5: four text columns, wordmark, switches, CTA and signature", async ({ page, isMobile }, testInfo) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/kosik/");
  await settle(page);
  const footer = page.getByRole("contentinfo");
  // four columns: departments, shopping, shop, contact
  const headings = footer.getByRole("heading", { level: 2 });
  expect(await headings.count()).toBeGreaterThanOrEqual(4);   // + the newsletter heading outside home
  await expect(headings.last()).toHaveText("Kontakt");
  await expect(footer.getByRole("link", { name: "hello@vitrina.webotvurci.cz" })).toBeVisible();
  // white plane, hairline above, big wordmark that is not a second landmark or link
  const bg = await footer.locator(":scope > div").first().evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(bg).toBe("rgb(255, 255, 255)");
  const mark = footer.getByTestId("footer-wordmark");
  await expect(mark).toHaveText(/^vitrína$/i);
  const size = await mark.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(size).toBeGreaterThanOrEqual(isMobile ? 64 : 120);
  // kept: switches, CTA, signature
  await expect(footer.getByTestId("footer-lang-switch")).toBeVisible();
  await expect(footer.getByRole("button", { name: "Tmavý režim" })).toBeVisible();
  await expect(footer.getByTestId("agency-cta")).toHaveText(/Chci takový e-shop/);
  await expect(footer.getByTestId("signature-agency")).toContainText("Webotvůrci");
  expect(await footer.evaluate((el) => el.lastElementChild?.getAttribute("data-testid"))).toBe("agency-strip");
  expect(await audit(page, "footer", false)).toEqual([]);
  await footer.screenshot({ path: `tmp/shots/v5-11-footer-light-${testInfo.project.name}.png` });
  expect(errors).toEqual([]);
});

test("footer toggle switches the theme and the label", async ({ page }, testInfo) => {
  await setTheme(page, "light");
  await page.goto("/kosik/");
  await settle(page);
  const footer = page.getByRole("contentinfo");
  await footer.getByRole("button", { name: "Tmavý režim" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(footer.getByRole("button", { name: "Světlý režim" })).toBeVisible();
  await page.waitForTimeout(500);   // colour transitions (.sig-link, buttons) settle
  expect(await audit(page, "footer")).toEqual([]);
  await footer.screenshot({ path: `tmp/shots/v5-11-footer-dark-${testInfo.project.name}.png` });
  await footer.getByRole("button", { name: "Světlý režim" }).click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
});

const PAGES: [name: string, url: string][] = [
  ["home", "/"],
  ["category", "/odevy/"],
  ["detail", BAG],
  ["cart", "/kosik/"],
  ["search", "/vyhledavani/?q=len"],
  ["journal", "/denik-vylohy/pece-o-len/"],
  ["favorites", "/oblibene/"],
  ["404", "/tahle-stranka-neexistuje/"],
  ["hood", "/tasky-a-batohy/?kapota=1"],
];

for (const [name, url] of PAGES) {
  test(`dark mode page: ${name}`, async ({ page }, testInfo) => {
    test.setTimeout(90_000);
    await setTheme(page, "dark");
    await page.goto(url);
    await settle(page);
    await expect(page.locator("html")).toHaveClass(/dark/);
    // Scroll through so lazy sections render, then audit the whole page.
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < height; y += 700) {
      await page.evaluate((v) => window.scrollTo(0, v), y);
      await page.waitForTimeout(80);
    }
    await page.waitForTimeout(400);
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, name, "dark", testInfo.project.name);
    await page.screenshot({ path: `tmp/shots/v5-11-${name}-dark-full-${testInfo.project.name}.png`, fullPage: true });
    expect(await audit(page)).toEqual([]);
  });
}

test("dark mode overlays: megamenu, search, mobile menu, cart drawer, lightbox, cookie bar", async ({ page, isMobile }, testInfo) => {
  test.setTimeout(120_000);
  const p = testInfo.project.name;
  await setTheme(page, "dark");

  // cookie bar (no stored choice)
  await page.addInitScript(() => localStorage.removeItem("vt-cookies"));
  await page.goto("/");
  await settle(page);
  const bar = page.locator(".cookie-bar");
  await expect(bar).toBeVisible();
  await shot(page, "cookie", "dark", p);
  expect(await audit(page, ".cookie-bar")).toEqual([]);
  await page.getByRole("button", { name: "Odmítnout" }).first().click();

  // menu
  if (isMobile) {
    await page.getByRole("button", { name: "Menu" }).first().click();
    const dlg = page.getByRole("dialog", { name: "Menu" });
    await expect(dlg).toBeVisible();
    await page.waitForTimeout(400);
    await shot(page, "mobile-menu", "dark", p);
    expect(await audit(page, "dialog[open], [role=dialog]")).toEqual([]);
    await page.keyboard.press("Escape");
  } else {
    await page.locator("a.nav-btn").first().hover();
    await page.waitForTimeout(500);
    await shot(page, "megamenu", "dark", p);
    expect(await audit(page, "header")).toEqual([]);
    await page.keyboard.press("Escape");
  }

  // search overlay
  await page.getByRole("button", { name: "Hledat" }).first().click();
  await page.waitForTimeout(500);
  await page.keyboard.type("len");
  await page.waitForTimeout(1200);
  await shot(page, "search-overlay", "dark", p);
  expect(await audit(page, "dialog[open], [role=dialog]")).toEqual([]);
  await page.keyboard.press("Escape");

  // detail: add to cart -> drawer, then lightbox (detail itself is only observed, not changed)
  await page.goto(BAG);
  await page.locator("[data-ready]").waitFor();
  await page.getByRole("button", { name: /^Přidat do košíku/ }).first().click();
  const drawer = page.getByTestId("cart-drawer");
  await expect(drawer).toBeVisible();
  await page.waitForTimeout(600);
  await shot(page, "cart-drawer", "dark", p);
  expect(await audit(page, "[data-testid=cart-drawer]")).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();

  await page.getByRole("button", { name: "Zvětšit" }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.waitForTimeout(500);
  await shot(page, "lightbox", "dark", p);
  expect(await audit(page, "dialog[open], [role=dialog]")).toEqual([]);
  await page.keyboard.press("Escape");

  // cart page with a line in it
  await page.goto("/kosik/");
  await settle(page);
  await shot(page, "cart-full", "dark", p);
  expect(await audit(page, "main")).toEqual([]);
});

test("light mode reference shots", async ({ page }, testInfo) => {
  await setTheme(page, "light");
  for (const [name, url] of [["home", "/"], ["category", "/odevy/"], ["detail", BAG]] as const) {
    await page.goto(url);
    await settle(page);
    await shot(page, name, "light", testInfo.project.name);
  }
});
