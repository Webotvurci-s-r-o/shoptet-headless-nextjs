import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

test("desktop: logo centred, no utility bar, megamenu lazy photos, Esc and focus", async ({ page, isMobile }, testInfo) => {
  test.skip(isMobile, "desktop");
  const mediaRequests: string[] = [];
  page.on("request", (r) => {
    if (/editorial\/v5\/header-|\/_next\/image|\.(avif|webp|jpg)(\?|$)/.test(r.url()) && r.resourceType() === "image") mediaRequests.push(r.url());
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await expect(page.getByTestId("perk-bar")).toHaveCount(0);

  // Demo notice stays above the header; logo sits in the middle of the viewport.
  const [nb, hb] = [await page.getByTestId("demo-notice").boundingBox(), await page.locator("header").first().boundingBox()];
  expect(nb!.y).toBeLessThan(hb!.y);
  const logo = (await page.locator("header").first().getByRole("link", { name: /úvodní stránka/i }).boundingBox())!;
  expect(Math.abs(logo.x + logo.width / 2 - 720)).toBeLessThan(3);

  // Nothing of the megamenu is fetched before it opens.
  expect(mediaRequests.filter((u) => /header-[a-z-]+-1024\./.test(u))).toHaveLength(0);

  const nav = page.getByRole("navigation", { name: "Oddělení" });
  const panel = page.locator("#mega-odevy");
  await nav.getByRole("link", { name: "Oděvy", exact: true }).hover();
  await expect(panel).not.toHaveAttribute("inert", "");
  await expect(panel.locator("img[src*='header-odevy']")).toBeVisible();
  await expect.poll(() => panel.locator("img[src*='header-odevy']").evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `tmp/shots/v5-3-mega-${testInfo.project.name}.png` });
  // Panel does not overflow the viewport.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440);
  // Other departments still have no photos.
  await expect(page.locator("#mega-domov img")).toHaveCount(0);

  // Switch department by hover, then Esc closes.
  await nav.getByRole("link", { name: "Domov", exact: true }).hover();
  await expect(page.locator("#mega-domov")).not.toHaveAttribute("inert", "");
  await expect(panel).toHaveAttribute("inert", "");
  await page.keyboard.press("Escape");
  await expect(page.locator("#mega-domov")).toHaveAttribute("inert", "");
});

test("desktop: keyboard path through the hidden toggle, Esc returns focus", async ({ page, isMobile }, testInfo) => {
  test.skip(isMobile, "desktop");
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Oddělení" });
  const link = nav.getByRole("link", { name: "Doplňky", exact: true });
  await link.focus();
  await page.keyboard.press("Tab");
  const toggle = nav.getByRole("button", { name: /Doplňky/ });
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Tab");
  await expect(page.locator("#mega-doplnky a").first()).toBeFocused();
  await page.screenshot({ path: `tmp/shots/v5-3-mega-kbd-${testInfo.project.name}.png` });
  await page.keyboard.press("Escape");
  await expect(page.locator("#mega-doplnky")).toHaveAttribute("inert", "");
  await expect(toggle).toBeFocused();
});

test("desktop: clicking a subcategory in the megamenu navigates", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop");
  await page.goto("/");
  await page.getByRole("navigation", { name: "Oddělení" }).getByRole("link", { name: "Oděvy", exact: true }).hover();
  const sub = page.locator("#mega-odevy ul a").first();
  await expect(sub).toBeVisible();
  const href = await sub.getAttribute("href");
  await sub.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await expect(page.locator("#mega-odevy")).toHaveAttribute("inert", "");
});

test("mobile: hamburger drawer with departments, language and Esc", async ({ page, isMobile }, testInfo) => {
  test.skip(!isMobile, "mobile");
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const header = page.locator("header").first();
  await expect(header.getByRole("navigation", { name: "Oddělení" })).toBeHidden();
  const logo = (await header.getByRole("link", { name: /úvodní stránka/i }).boundingBox())!;
  expect(Math.abs(logo.x + logo.width / 2 - 195)).toBeLessThan(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: `tmp/shots/v5-3-mobile-header-${testInfo.project.name}.png`, clip: { x: 0, y: 0, width: 390, height: 140 } });

  const burger = header.getByRole("button", { name: "Menu" });
  await burger.click();
  const dlg = page.locator("dialog[open]");
  await expect(dlg).toBeVisible();
  await expect(dlg.getByTestId("lang-switch")).toBeVisible();
  await dlg.getByRole("button", { name: /Oděvy/ }).click();
  await expect(dlg.getByRole("link", { name: /Trika a košile/ })).toBeVisible();
  await page.screenshot({ path: `tmp/shots/v5-3-mobile-menu-${testInfo.project.name}.png` });
  await page.keyboard.press("Escape");
  await expect(dlg).toHaveCount(0);
  await expect(burger).toBeFocused();
});
