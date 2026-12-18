import { expect, test, type Page } from "@playwright/test";

// UI-COOKIE: consent bar docked to the bottom edge (full width), equal Reject / Accept all, category dialog,
// choice persists after reload.
const fresh = (page: Page) =>
  page.addInitScript(() => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.removeItem("vt-cookies");
      sessionStorage.setItem("seeded", "1");
    }
  });
const storedChoice = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("vt-cookies") ?? "null"));

test("bar is docked full width to the bottom edge, Reject and Accept all are equal", async ({ page, isMobile }, testInfo) => {
  await fresh(page);
  await page.goto("/");
  const bar = page.getByRole("region", { name: "Cookies" });
  await expect(bar).toBeVisible();
  await page.waitForTimeout(600); // slide-in
  const vp = page.viewportSize()!;
  const box = (await bar.boundingBox())!;
  expect(box.x).toBe(0);
  expect(box.width).toBe(vp.width);
  expect(Math.round(box.y + box.height)).toBe(vp.height);
  expect(box.height / vp.height, "covers at most 40 %").toBeLessThanOrEqual(isMobile ? 0.4 : 0.12);
  await expect(bar.getByRole("heading", { name: "Smíme použít cookies?" })).toBeVisible();
  await expect(bar.getByRole("link", { name: "Zásady cookies" })).toHaveAttribute("href", /\/cookies\/$/);
  const reject = (await bar.getByRole("button", { name: "Odmítnout" }).boundingBox())!;
  const accept = (await bar.getByRole("button", { name: "Přijmout vše" }).boundingBox())!;
  await expect(bar.getByRole("button", { name: "Nastavit" })).toBeVisible();
  expect(Math.abs(reject.height - accept.height)).toBeLessThanOrEqual(1);
  expect(reject.height).toBeGreaterThanOrEqual(44);
  expect(Math.abs(reject.width - accept.width)).toBeLessThanOrEqual(isMobile ? 2 : 40);
  // Bar height is published for the docked elements.
  const h = await page.evaluate(() => parseFloat(document.documentElement.style.getPropertyValue("--cookie-h")));
  expect(Math.abs(h - box.height)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: `tmp/shots/cookie-bar-${testInfo.project.name}.png` });
});

test("reject stores necessary only and survives a reload", async ({ page }) => {
  await fresh(page);
  await page.goto("/");
  const bar = page.getByRole("region", { name: "Cookies" });
  await bar.getByRole("button", { name: "Odmítnout" }).click();
  await expect(bar).toBeHidden();
  expect(await storedChoice(page)).toMatchObject({ choice: "necessary", analytics: false, marketing: false });
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue("--cookie-h"))).toBe("");
  await page.reload();
  await page.waitForTimeout(500);
  await expect(bar).toBeHidden();
});

test("accept all stores everything and survives a reload", async ({ page }) => {
  await fresh(page);
  await page.goto("/");
  const bar = page.getByRole("region", { name: "Cookies" });
  await bar.getByRole("button", { name: "Přijmout vše" }).click();
  await expect(bar).toBeHidden();
  expect(await storedChoice(page)).toMatchObject({ choice: "all", analytics: true, marketing: true });
  await page.reload();
  await page.waitForTimeout(500);
  await expect(bar).toBeHidden();
});

test("settings dialog: necessary locked, custom choice saved, Esc closes, reopened from the footer", async ({ page }, testInfo) => {
  await fresh(page);
  await page.goto("/");
  const bar = page.getByRole("region", { name: "Cookies" });
  await bar.getByRole("button", { name: "Nastavit" }).click();
  const panel = page.getByRole("dialog", { name: "Nastavení cookies" });
  await expect(panel).toBeVisible();
  await page.waitForTimeout(500);
  const necessary = panel.getByRole("switch", { name: /Nezbytné/ });
  await expect(necessary).toBeChecked();
  await expect(necessary).toBeDisabled();
  await page.screenshot({ path: `tmp/shots/cookie-panel-${testInfo.project.name}.png` });
  // Esc closes without deciding; the bar stays.
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(bar).toBeVisible();
  // Focus stays inside the modal while it is open (native modal dialog makes the page inert).
  await bar.getByRole("button", { name: "Nastavit" }).click();
  await expect(panel).toBeVisible();
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("Tab");
    expect(await panel.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  }
  await panel.getByRole("switch", { name: /Analytické/ }).check();
  await panel.getByRole("button", { name: "Uložit volbu" }).click();
  await expect(panel).toBeHidden();
  await expect(bar).toBeHidden();
  expect(await storedChoice(page)).toMatchObject({ choice: "custom", analytics: true, marketing: false });
  await page.reload();
  await expect(bar).toBeHidden();
  // The footer button works once hydrated: retry the click until the dialog opens.
  await expect(async () => {
    await page.getByTestId("cookie-settings").last().click();
    await expect(panel).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await expect(panel.getByRole("switch", { name: /Analytické/ })).toBeChecked();
  await expect(panel.getByRole("switch", { name: /Marketingové/ })).not.toBeChecked();
});

test("EN bar speaks English", async ({ page }) => {
  await fresh(page);
  await page.goto("/en/");
  const bar = page.getByRole("region", { name: "Cookies" });
  await expect(bar.getByRole("heading", { name: "May we use cookies?" })).toBeVisible();
  await expect(bar.getByRole("button", { name: "Reject" })).toBeVisible();
  await expect(bar.getByRole("button", { name: "Accept all" })).toBeVisible();
});
