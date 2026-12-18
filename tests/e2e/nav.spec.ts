import { expect, test } from "@playwright/test";

const dept = (page: import("@playwright/test").Page) =>
  page.getByRole("navigation", { name: "Oddělení" }).getByRole("link", { name: "Oděvy", exact: true });

test("desktop: department link navigates, hover opens the megamenu", async ({ page, isMobile }, testInfo) => {
  test.skip(isMobile, "desktop navigation");
  await page.goto("/");
  const panel = page.locator("#mega-odevy");
  await expect(panel).toHaveAttribute("inert", "");

  await dept(page).hover();
  await expect(panel).not.toHaveAttribute("inert", "");
  await expect(panel.getByRole("link", { name: /^Vše v oddělení Oděvy/ })).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `tmp/shots/nav-mega-${testInfo.project.name}.png`, caret: "initial" });

  // Moving from the item down into the panel keeps it open.
  await panel.getByRole("link", { name: /Trika a košile/ }).first().hover();
  await page.waitForTimeout(500);
  await expect(panel).not.toHaveAttribute("inert", "");

  await dept(page).click();
  await expect(page).toHaveURL(/\/odevy\/$/);
  await expect(panel).toHaveAttribute("inert", "");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Oděvy");
});

test("desktop: keyboard opens with ArrowDown or chevron, Esc closes and restores focus", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop navigation");
  await page.goto("/");
  const panel = page.locator("#mega-odevy");
  await dept(page).focus();
  await page.keyboard.press("ArrowDown");
  await expect(panel).not.toHaveAttribute("inert", "");
  await expect(panel.locator("a").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveAttribute("inert", "");
  await expect(dept(page)).toBeFocused();

  const chevron = page.getByRole("button", { name: "Rozbalit nabídku Oděvy" });
  await chevron.focus();
  await page.keyboard.press("Enter");
  await expect(chevron).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(chevron).toHaveAttribute("aria-expanded", "false");
});

test("desktop: megamenu closes after a client-side navigation and on outside click", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop navigation");
  await page.goto("/");
  const panel = page.locator("#mega-odevy");
  await page.getByRole("navigation", { name: "Oddělení" }).getByRole("link", { name: "Oděvy", exact: true }).hover();
  await expect(panel).not.toHaveAttribute("inert", "");
  // Outside click on a neutral spot just below the panel (the hero scene further down holds product links).
  const box = await panel.boundingBox();
  await page.mouse.click(4, Math.min((box?.y ?? 0) + (box?.height ?? 0) + 24, 700));
  await expect(panel).toHaveAttribute("inert", "");
  await page.getByRole("navigation", { name: "Oddělení" }).getByRole("link", { name: "Oděvy", exact: true }).hover();
  await panel.getByRole("link", { name: /Trika a košile/ }).first().click();
  await expect(page).toHaveURL(/\/trika-a-kosile\//);
  await expect(panel).toHaveAttribute("inert", "");
});

test("mobile: drawer departments are links and expandable", async ({ page, isMobile }, testInfo) => {
  test.skip(!isMobile, "mobile navigation");
  await page.goto("/");
  await page.getByRole("button", { name: "Menu" }).click();
  const drawer = page.getByRole("dialog", { name: "Menu" });
  await drawer.getByRole("button", { name: "Podkategorie oddělení Oděvy" }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `tmp/shots/nav-drawer-${testInfo.project.name}.png`, caret: "initial" });
  await drawer.getByRole("link", { name: /Trika a košile/ }).click();
  await expect(page).toHaveURL(/\/trika-a-kosile\//);
  await expect(drawer).toBeHidden();
  await page.getByRole("button", { name: "Menu" }).click();
  await drawer.getByRole("link", { name: "Doplňky", exact: true }).click();
  await expect(page).toHaveURL(/\/doplnky\/$/);
});

test("titles carry no shop name suffix", async ({ page }) => {
  await page.goto("/odevy/");
  await expect(page).toHaveTitle("Oděvy | vitrína");
  await page.goto("/trika-a-kosile/");
  await expect(page).toHaveTitle("Trika a košile | vitrína");
});
