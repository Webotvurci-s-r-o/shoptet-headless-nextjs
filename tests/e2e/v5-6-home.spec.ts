import { expect, test, type Page } from "@playwright/test";

/** V5-6: hero scene with hotspots, "Nakoupit scénu", scene strip, department squares. Shots in tmp/shots/v5-6-*. */

const acceptCookies = (page: Page) =>
  page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));

test("hero scene: H1, hotspots, strip and department squares render without console errors", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await acceptCookies(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Čtecí kout");
  await expect(page.getByTestId("hero")).toBeVisible();
  await expect(page.getByTestId("scene-strip")).toBeAttached();
  await expect(page.getByTestId("dept-square")).toHaveCount(5);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `tmp/shots/v5-6-fold-${testInfo.project.name}.png` });
  await page.getByTestId("scene-strip").scrollIntoViewIfNeeded();
  await page.getByTestId("dept-index").scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `tmp/shots/v5-6-full-${testInfo.project.name}.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test("hotspot opens a card, Esc closes it and returns focus, card adds to cart", async ({ page, isMobile }, testInfo) => {
  await acceptCookies(page);
  await page.goto("/");
  await page.waitForTimeout(1200);
  const dot = page.locator('[data-testid="scene-spot"]:visible').first();
  await expect(dot).toBeVisible();
  await dot.click();
  const card = page.getByTestId("scene-card");
  await expect(card).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `tmp/shots/v5-6-card-${testInfo.project.name}.png` });
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
  await expect(dot).toBeFocused();
  await dot.click();
  await page.getByTestId("scene-card-add").click();
  await expect(page.getByRole("dialog")).toBeVisible({ timeout: 15000 });
  expect(isMobile !== undefined).toBe(true);
});

test("Nakoupit scénu adds every product and shows them in the drawer", async ({ page }, testInfo) => {
  await acceptCookies(page);
  await page.goto("/");
  await page.waitForTimeout(800);
  await page.getByTestId("buy-scene").click();
  const drawer = page.getByRole("dialog");
  await expect(drawer).toBeVisible({ timeout: 30000 });
  for (const name of ["Lněný povlak", "Vlněná deka", "Sójová svíčka", "Váza z kameniny"]) {
    await expect(drawer.getByText(name).first()).toBeVisible({ timeout: 30000 });
  }
  await page.screenshot({ path: `tmp/shots/v5-6-buy-${testInfo.project.name}.png` });
});

test("strip card leads to the detail", async ({ page }) => {
  await acceptCookies(page);
  await page.goto("/");
  const link = page.getByTestId("scene-strip").locator("a").nth(1);
  const href = await link.getAttribute("href");
  await link.click();
  await expect(page).toHaveURL(new RegExp(href!.replace(/\/$/, "")));
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("mobile fold has H1 and a product", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile fold");
  await acceptCookies(page);
  await page.goto("/");
  const h1 = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
  expect(h1.y + h1.height).toBeLessThanOrEqual(844);
  const rail = (await page.getByTestId("scene-rail").boundingBox())!;
  expect(rail.y + 80).toBeLessThanOrEqual(844);
});
