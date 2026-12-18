import { expect, test } from "@playwright/test";

// V5-1: header bag is an icon with a count badge, no "Košík" text; the add flow still lands on it.
const BRACELET = "7482";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

test("header bag: empty, full, after add (no text, no CLS, no overflow)", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  const name = testInfo.project.name;

  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const bag = page.locator("header [data-cart-trigger]").locator("visible=true").first();
  await expect(bag).toHaveAttribute("aria-label", "Košík je prázdný");
  await expect(bag).toHaveText("");
  await expect(page.getByTestId("bag-count")).toHaveCount(0);
  const box0 = (await bag.boundingBox())!;
  expect(box0.width).toBeGreaterThanOrEqual(44);
  expect(box0.height).toBeGreaterThanOrEqual(44);
  await page.screenshot({ clip: { x: 0, y: 0, width: testInfo.project.name === "mobile" ? 390 : 1440, height: 140 }, path: `tmp/shots/header-cart-empty-${name}.png` });

  // Fill the cart: badge appears, name carries the Czech plural, nothing moves.
  await page.evaluate(() => dispatchEvent(new CustomEvent("vitrina:cart", { detail: 2 })));
  await expect(page.getByTestId("bag-count").first()).toHaveText("2");
  await expect(bag).toHaveAttribute("aria-label", "Košík, 2 položky");
  const box1 = (await bag.boundingBox())!;
  expect(box1.x).toBe(box0.x);
  expect(box1.width).toBe(box0.width);
  await page.waitForTimeout(500);
  await page.screenshot({ clip: { x: 0, y: 0, width: testInfo.project.name === "mobile" ? 390 : 1440, height: 140 }, path: `tmp/shots/header-cart-full-${name}.png` });

  await page.evaluate(() => dispatchEvent(new CustomEvent("vitrina:cart", { detail: 1 })));
  await expect(bag).toHaveAttribute("aria-label", "Košík, 1 položka");
  await page.evaluate(() => dispatchEvent(new CustomEvent("vitrina:cart", { detail: 7 })));
  await expect(bag).toHaveAttribute("aria-label", "Košík, 7 položek");
  await page.evaluate(() => dispatchEvent(new CustomEvent("vitrina:cart", { detail: 120 })));
  await expect(page.getByTestId("bag-count").first()).toHaveText("99+");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);

  // Add through the server and reload: the badge hydrates from the cart cookie.
  expect(await (await page.request.get(`/e2e-add?variantId=${BRACELET}`)).text()).toBe("ok");
  // No networkidle here: with a cart cookie the page keeps fetching (prod build), so wait on the badge itself.
  await page.goto("/");
  await expect(page.getByTestId("bag-count").locator("visible=true").first()).toHaveText(/[1-9]/);
  await page.screenshot({ clip: { x: 0, y: 0, width: testInfo.project.name === "mobile" ? 390 : 1440, height: 140 }, path: `tmp/shots/header-cart-added-${name}.png` });
  expect(errors).toEqual([]);
});

test("a confirmed add hops the bag", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const bag = page.locator("header [data-cart-trigger]").locator("visible=true").first();
  await page.evaluate(() => dispatchEvent(new CustomEvent("vitrina:cart", { detail: 1 })));
  await expect(bag).toHaveClass(/bag-hop/);
  await expect(bag).not.toHaveClass(/bag-hop/);
});
