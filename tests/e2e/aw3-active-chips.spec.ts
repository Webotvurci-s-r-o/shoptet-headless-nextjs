import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

const settled = (page: import("@playwright/test").Page) => expect(page.locator("[data-listing-query]:not([data-listing-pending])")).toHaveCount(1);

test("active filter chips: render from URL, remove one, clear all", async ({ page }, testInfo) => {
  await page.goto("/odevy/?min=500&max=2000&p.5=5:6&sort=price");
  const chips = page.getByTestId("active-chip");
  await expect(chips).toHaveCount(2);
  await expect(chips.nth(0)).toContainText(/500–2\s000\sKč/);
  await expect(chips.nth(1)).toHaveText(/Velikost\s+M/);
  await expect(page.getByRole("button", { name: "Odebrat filtr Velikost M" })).toBeVisible();
  const short = testInfo.project.name === "mobile" ? "m" : "d";
  await page.screenshot({ path: `tmp/shots/aw3-chips-${short}.png` });
  if (testInfo.project.name === "mobile") {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }

  await chips.nth(0).click();
  await expect(page).toHaveURL(/p\.5=5:6/);
  await expect(page).not.toHaveURL(/min=/);
  await expect(page).toHaveURL(/sort=price/);
  await expect(chips).toHaveCount(1);
  await settled(page);
  await expect(chips).toHaveText(/Velikost\s+M/);

  await page.goto("/odevy/?min=500&max=2000&p.5=5:6&sort=price");
  await page.getByTestId("active-chips-clear").click();
  await expect(page).toHaveURL(/\/odevy\/\?sort=price$/);
  await expect(chips).toHaveCount(0);
});

test("single filter has no clear-all link", async ({ page }) => {
  await page.goto("/odevy/?instock=1");
  await expect(page.getByTestId("active-chip")).toHaveCount(1);
  await expect(page.getByTestId("active-chips-clear")).toHaveCount(0);
});
