import { expect, test, type Page } from "@playwright/test";

/** V5-7: lower part of the homepage (table mosaic, news rail, material, sale, journal, wine newsletter). Shots tmp/shots/v5-7-*. */

const acceptCookies = (page: Page) =>
  page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));

test("lower home: sections render, no H2 rules, no console errors", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await acceptCookies(page);
  await page.goto("/");
  await expect(page.getByTestId("table-mosaic")).toBeAttached();
  await expect(page.locator("#novinky")).toBeAttached();
  await expect(page.locator("#material")).toBeAttached();
  await expect(page.getByTestId("newsletter-home")).toBeAttached();
  // v5: headings stand alone, no rule under them
  const ruled = await page.locator("main h2").evaluateAll((els) =>
    els.filter((h) => h.parentElement && getComputedStyle(h.parentElement).borderBottomWidth !== "0px").length,
  );
  expect(ruled).toBe(0);
  for (const id of ["table-mosaic", "novinky", "material", "akce", "blog-title", "newsletter-home"]) {
    const el = page.locator(id === "table-mosaic" ? '[data-testid="table-mosaic"]' : id === "newsletter-home" ? '[data-testid="newsletter-home"]' : `#${id}`).first();
    if (await el.count()) {
      await el.scrollIntoViewIfNeeded();
      await page.waitForTimeout(250);
    }
  }
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: `tmp/shots/v5-7-full-${testInfo.project.name}.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test("news rail scrolls with arrow keys", async ({ page, isMobile }) => {
  await acceptCookies(page);
  await page.goto("/");
  const list = page.locator(".news-rail__list");
  await list.scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await list.focus();
  const before = await list.evaluate((el) => el.scrollLeft);
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(700);
  const after = await list.evaluate((el) => el.scrollLeft);
  expect(after).toBeGreaterThan(before);
  if (!isMobile) await expect(page.getByRole("button", { name: /další|next/i }).first()).toBeVisible();
});

test("wine newsletter shows the form without submitting", async ({ page }, testInfo) => {
  await acceptCookies(page);
  await page.goto("/");
  const form = page.getByTestId("newsletter-home");
  await form.scrollIntoViewIfNeeded();
  await expect(form.getByRole("button", { name: "Přihlásit se" })).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `tmp/shots/v5-7-news-${testInfo.project.name}.png` });
});
