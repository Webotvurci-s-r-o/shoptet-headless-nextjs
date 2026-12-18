import { expect, test, type Page } from "@playwright/test";

const DEPARTMENTS = ["Oděvy", "Doplňky", "Domov", "Stůl a kuchyně", "Psací stůl"];

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

test.beforeEach(async ({ page }) => {
  // Hide the cookie bar for screenshots; it has its own test.
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

test("header, megamenu and footer render without errors", async ({ page, isMobile }, testInfo) => {
  test.skip(isMobile, "desktop navigation");
  const errors = trackErrors(page);
  await page.goto("/");

  const nav = page.getByRole("navigation", { name: "Oddělení" });
  for (const name of DEPARTMENTS) await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();

  // Closed panels are inert and out of the tab order.
  const panel = page.locator("#mega-odevy");
  await expect(panel).toHaveAttribute("inert", "");

  const toggle = (n: string) => nav.getByRole("button", { name: `Rozbalit nabídku ${n}` });
  // v5: the visible item is a link opened by hover; the toggle button is visually hidden (keyboard and screen readers).
  await nav.getByRole("link", { name: "Oděvy", exact: true }).hover();
  await expect(toggle("Oděvy")).toHaveAttribute("aria-expanded", "true");
  await expect(panel).not.toHaveAttribute("inert", "");
  await expect(panel.getByRole("link", { name: /Trika a košile/ })).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `tmp/shots/layout-mega-${testInfo.project.name}.png`, caret: "initial" });

  await page.keyboard.press("Escape");
  await expect(panel).toHaveAttribute("inert", "");

  await nav.getByRole("link", { name: "Domov", exact: true }).hover();
  await expect(page.locator("#mega-domov")).not.toHaveAttribute("inert", "");
  await page.locator("#mega-domov").getByRole("link", { name: /^Domov$/ }).click();
  await expect(page).toHaveURL(/\/domov\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Domov");

  await page.goto("/");
  // No networkidle here: after a soft navigation the router's prefetches of every menu link stay open for seconds.
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "Doprava a platba" })).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `tmp/shots/layout-${testInfo.project.name}.png`, fullPage: true, caret: "initial" });
  expect(errors).toEqual([]);
});

test("mobile menu opens a drawer with departments", async ({ page, isMobile }, testInfo) => {
  test.skip(!isMobile, "mobile navigation");
  const errors = trackErrors(page);
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: `tmp/shots/layout-${testInfo.project.name}.png`, fullPage: true, caret: "initial" });

  // Touch targets in the header and footer: at least 44 px high.
  const small = await page.locator("header a:visible, header button:visible, footer a:visible, footer button:visible").evaluateAll((els) =>
    els.filter((el) => el.getBoundingClientRect().height < 44).map((el) => el.textContent?.trim() || el.getAttribute("aria-label")),
  );
  expect(small).toEqual([]);

  await page.getByRole("button", { name: "Menu" }).click();
  const drawer = page.getByRole("dialog", { name: "Menu" });
  await expect(drawer).toBeVisible();
  for (const name of DEPARTMENTS) await expect(drawer.getByRole("link", { name, exact: true })).toBeVisible();
  // Page under the drawer: inert (modal dialog) and not scrollable.
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe("hidden");
  // Accordion: subcategories only after the chevron.
  const sub = drawer.getByRole("link", { name: /Trika a košile/ });
  await expect(sub).toBeHidden();
  const toggle = drawer.getByRole("button", { name: "Podkategorie oddělení Oděvy" });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(sub).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `tmp/shots/layout-drawer-${testInfo.project.name}.png`, caret: "initial" });

  await drawer.getByRole("link", { name: "Oděvy", exact: true }).click();
  await expect(page).toHaveURL(/\/odevy\/$/);
  await expect(drawer).toBeHidden();
  expect(errors).toEqual([]);
});

test("drawer search opens the search sheet", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile navigation");
  await page.goto("/");
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("dialog", { name: "Menu" }).getByRole("button", { name: /Hledat/ }).click();
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeHidden();
  await expect(page.getByRole("dialog", { name: "Hledat produkty" })).toBeVisible();
});

test("theme toggle switches to dark and persists", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("button", { name: "Tmavý režim" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
});

test("search overlay shows suggestions", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Hledat/ }).filter({ visible: true }).first().click();
  const dialog = page.getByRole("dialog", { name: "Hledat produkty" });
  await dialog.getByRole("combobox").fill("triko");
  await expect(dialog.getByRole("option").first()).toBeVisible({ timeout: 15_000 });
});

test("cookie bar follows shop settings and remembers the choice", async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.removeItem("vt-cookies");
      sessionStorage.setItem("seeded", "1");
    }
  });
  await page.goto("/");
  const bar = page.getByRole("region", { name: "Cookies" });
  await expect(bar).toBeVisible();
  await bar.getByRole("button", { name: "Přijmout vše" }).click();
  await expect(bar).toBeHidden();
  await page.reload();
  await expect(bar).toBeHidden();
});

test("cookie bar is docked full width to the bottom edge and stays short", async ({ page, isMobile }, testInfo) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.removeItem("vt-cookies");
      sessionStorage.setItem("seeded", "1");
    }
  });
  await page.goto("/");
  const bar = page.getByRole("region", { name: "Cookies" });
  await expect(bar).toBeVisible();
  await page.waitForTimeout(600); // slide-in
  const box = await bar.boundingBox();
  if (!box) throw new Error("no cookie bar box");
  const vp = page.viewportSize()!;
  expect(box.width).toBe(vp.width);
  expect(Math.round(box.y + box.height)).toBe(vp.height);
  await expect(bar.getByRole("link", { name: "Zásady cookies" })).toBeVisible();
  for (const name of ["Nastavit", "Odmítnout", "Přijmout vše"]) {
    expect((await bar.getByRole("button", { name }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  // UI-COOKIE: mobile sheet <= 40 % of the screen (in practice ~ 15 %), desktop one row of actions.
  expect(box.height).toBeLessThanOrEqual(isMobile ? 160 : 100);
  await page.screenshot({ path: `tmp/shots/cookie-${testInfo.project.name}.png`, caret: "initial" });
});

test("cookie bar does not cover the docked buy bar on a product page", async ({ page, isMobile }, testInfo) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.removeItem("vt-cookies");
      sessionStorage.setItem("seeded", "1");
    }
  });
  await page.goto("/bundy-a-kabaty/vlneny-kabat/");
  await page.locator("[data-ready]").waitFor();
  const bar = page.getByRole("region", { name: "Cookies" });
  await expect(bar).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 1200));
  const sticky = page.getByTestId("pdp-sticky");
  const c = await bar.boundingBox();
  if (!c) throw new Error("missing box");
  if (isMobile) {
    await expect(sticky).toBeVisible(); // AH2: the buy bar stacks above the cookie bar
    const s = await sticky.boundingBox();
    expect(s!.y + s!.height).toBeLessThanOrEqual(c.y + 1);
    expect(c.y + c.height).toBeGreaterThan(838); // full width on the bottom edge
    expect(c.width).toBeGreaterThan(380);
  } else {
    // UI-COOKIE: full-width bottom bar; the desktop buy bar sits at the top, so the two never meet.
    expect(c.width).toBe(1440);
    if (await sticky.isVisible()) {
      const s = await sticky.boundingBox();
      expect(s!.y + s!.height).toBeLessThanOrEqual(c.y + 1);
    }
  }
  await page.screenshot({ path: `tmp/shots/cookie-pdp-${testInfo.project.name}.png`, caret: "initial" });
});

test("mobile menu lists the extra pages", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile navigation");
  await page.goto("/");
  await page.getByRole("button", { name: "Menu" }).click();
  const drawer = page.getByRole("dialog", { name: "Menu" });
  for (const name of ["Akce", "Deník", "Oblíbené", "Kontakt", "Doprava a platba"]) {
    await expect(drawer.getByRole("link", { name, exact: true })).toBeVisible();
  }
});

test("megamenu opened by hover closes when the cursor leaves it", async ({ page, isMobile }) => {
  test.skip(isMobile, "hover navigation");
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const nav = page.getByRole("navigation", { name: "Oddělení" });
  const trigger = nav.getByRole("button", { name: "Rozbalit nabídku Oděvy", includeHidden: true });
  await nav.getByRole("link", { name: "Oděvy", exact: true }).hover();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await page.mouse.move(700, 880);
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
});

test("keyboard-opened megamenu: second Enter, Esc and outside click close it", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard navigation");
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Oddělení" });
  const trigger = nav.getByRole("button", { name: "Rozbalit nabídku Oděvy" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  // Second Enter closes.
  await page.keyboard.press("Enter");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  // Esc closes.
  await page.keyboard.press("Enter");
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  // Outside click closes it too.
  await page.keyboard.press("Enter");
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await page.mouse.move(700, 880);
  await page.mouse.down();
  await page.mouse.up();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
});
