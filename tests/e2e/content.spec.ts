import { expect, test, type Page } from "@playwright/test";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

async function shot(page: Page, name: string, project: string, fullPage = true) {
  await page.waitForTimeout(300);
  await page.screenshot({ caret: "initial", path: `tmp/shots/content-${name}-${project}.png`, fullPage });
}

const INFO_PAGES = [
  "/o-nas/",
  "/obchodni-podminky/",
  "/podminky-ochrany-osobnich-udaju/",
  "/cookies/",
  "/doprava-a-platba/",
  "/vraceni-a-reklamace/",
  "/kontakty/",
  "/caste-dotazy/",
  "/pece-o-materialy/",
  "/velikostni-tabulka/",
];

test("every information page and the blog resolve", async ({ request }) => {
  for (const path of [...INFO_PAGES, "/denik-vylohy/", "/denik-vylohy/pece-o-len/"]) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(200);
  }
});

test("terms page has prose, side navigation and breadcrumbs", async ({ page, isMobile }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto("/obchodni-podminky/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Drobečková navigace" })).toBeVisible();
  const info = page.getByRole("navigation", { name: "Informace o nákupu" });
  await expect(info).toBeVisible();
  await expect(info.locator("[aria-current=page]")).toHaveCount(1);
  if (!isMobile) await expect(info).toBeInViewport();
  await shot(page, "terms", testInfo.project.name);
  expect(errors).toEqual([]);
});

test("FAQ is an accordion", async ({ page }, testInfo) => {
  await page.goto("/caste-dotazy/");
  const items = page.locator("details.faq");
  expect(await items.count()).toBeGreaterThan(2);
  const first = items.first();
  await expect(first).not.toHaveAttribute("open", "");
  await first.locator("summary").click();
  await expect(first).toHaveAttribute("open", "");
  await shot(page, "faq", testInfo.project.name);
  await first.locator("summary").click();
  await expect(first).not.toHaveAttribute("open", "");
});

test("size table does not overflow the page", async ({ page }, testInfo) => {
  await page.goto("/velikostni-tabulka/");
  const table = page.locator(".prose-table table").first();
  await expect(table).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await shot(page, "sizes", testInfo.project.name);
});

test("blog list shows posts and paginates", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto("/denik-vylohy/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await page.locator("main article, main li a[href^='/denik-vylohy/']").count()).toBeGreaterThan(1);
  await shot(page, "blog", testInfo.project.name);
  const next = page.getByRole("navigation", { name: "Stránkování článků" });
  await expect(next).toBeVisible();
  await page.goto("/denik-vylohy/strana-2/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(errors).toEqual([]);
  expect((await page.goto("/denik-vylohy/strana-99/"))?.status()).toBe(404);
});

test("article has hero, reading column and more posts", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto("/denik-vylohy/pece-o-len/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("time").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Další články z deníku" })).toBeVisible();
  await shot(page, "article", testInfo.project.name);
  expect(errors).toEqual([]);
});

test("unknown URL shows the empty window", async ({ page }, testInfo) => {
  const res = await page.goto("/tohle-neexistuje/");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Tuhle stránku jsme nenašli." })).toBeVisible();
  await page.getByRole("button", { name: "Hledat v obchodě" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await shot(page, "404", testInfo.project.name, false);
});

test("about page has scenes and a brand row linking to search", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto("/o-nas/");
  await expect(page.locator("main figure img")).toHaveCount(2);
  const brands = page.getByTestId("brand-row").getByRole("link");
  expect(await brands.count()).toBeGreaterThanOrEqual(5);
  await expect(brands.first()).toHaveAttribute("href", /^\/vyhledavani\/\?q=/);
  await shot(page, "about", testInfo.project.name);
  expect(errors).toEqual([]);
});

test("shipping page shows carrier cards and the free shipping band", async ({ page }, testInfo) => {
  await page.goto("/doprava-a-platba/");
  await expect(page.getByTestId("free-band")).toContainText("1 500");
  // Without a cart the band stays informative only; with one it reports the real gap.
  await expect(page.getByTestId("free-band-status")).toHaveCount(0);
  await page.request.get("/e2e-add?variantId=7482");
  await page.reload();
  await expect(page.getByTestId("free-band-status")).toContainText("Do dopravy zdarma vám chybí");
  await expect(page.locator("main")).not.toContainText("do dvou pracovních dnů");
  const cards = page.getByTestId("ship-card");
  expect(await cards.count()).toBe(2);
  await expect(cards.first()).toContainText("Kč");
  // Prices come from src/config/delivery.ts, not from the page text.
  const shipText = (await cards.allInnerTexts()).join(" ").replace(/\s/g, " ");
  expect(shipText).toMatch(/79/);
  expect(shipText).toMatch(/99/);
  expect(shipText).not.toContain("BoxNow");
  expect(shipText).toMatch(/1 až 3 pracovní dny/);
  await expect(page.locator("main .prose-table")).toHaveCount(0);
  await expect(page.getByTestId("pay-card").filter({ hasText: "kartou" })).toContainText("Zdarma");
  expect(await page.getByTestId("pay-card").count()).toBeGreaterThanOrEqual(3);
  await shot(page, "shipping", testInfo.project.name);
});

test("FAQ accordion opens with the keyboard", async ({ page }) => {
  await page.goto("/caste-dotazy/");
  const first = page.locator("details.faq").first();
  await first.locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(first).toHaveAttribute("open", "");
});

test("contact page matches the footer", async ({ page }, testInfo) => {
  await page.goto("/kontakty/");
  const card = page.getByTestId("contact-card");
  const footer = page.getByRole("contentinfo");
  for (const value of ["hello@vitrina.webotvurci.cz"]) {
    await expect(card).toContainText(value);
    await expect(footer).toContainText(value);
  }
  await expect(page.locator("main")).not.toContainText("vitrina.example");
  await shot(page, "contact", testInfo.project.name);
});

test("legal page has a table of contents with anchors", async ({ page }, testInfo) => {
  await page.goto("/obchodni-podminky/");
  const toc = page.getByTestId("page-toc");
  await expect(toc).toBeVisible();
  const href = await toc.getByRole("link").first().getAttribute("href");
  expect(href).toMatch(/^#/);
  await expect(page.locator(`[id="${href!.slice(1)}"]`)).toHaveCount(1);
  await shot(page, "legal", testInfo.project.name);
});

test("FAQ, terms and shipping pages mention no BoxNow (cs and en)", async ({ page }) => {
  for (const path of ["/caste-dotazy/", "/obchodni-podminky/", "/doprava-a-platba/", "/en/faq/", "/en/terms-and-conditions/", "/en/shipping-and-payment/"]) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(200);
    const text = await page.locator("main").innerText();
    expect(text.match(/[^]{0,60}box\s?now[^]{0,60}/i)?.[0] ?? "", path).toBe("");
  }
});
