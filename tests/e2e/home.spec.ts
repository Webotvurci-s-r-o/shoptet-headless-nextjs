import { expect, test, type Page } from "@playwright/test";

/** H3 homepage "Zblízka": macro hero, department index, new products, material of the day. Shots in tmp/shots/. */

const acceptCookies = (page: Page) =>
  page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));

test("home page renders every section from the live API", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await acceptCookies(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Čtecí kout");
  await expect(page.getByTestId("hero")).toBeVisible();
  await expect(page.getByTestId("dept-index")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Novinky" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Materiál zblízka" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Deník" })).toBeVisible();
  await expect(page.getByTestId("agency-signature")).toBeVisible();
  await page.waitForLoadState("networkidle");
  const name = testInfo.project.name;
  await page.screenshot({ caret: "initial", path: `tmp/shots/h3-home-${name}-first.png` });
  for (const id of ["oddeleni", "novinky", "material"]) {
    await page.locator(`#${id}`).scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
  }
  await page.waitForTimeout(800);
  await page.screenshot({ caret: "initial", path: `tmp/shots/h3-home-${name}.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test("a product is above the fold on 390 px", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile fold");
  await acceptCookies(page);
  await page.goto("/");
  const box = (await page.getByTestId("scene-rail").boundingBox())!;
  expect(box.y + 80, "rail inside first viewport").toBeLessThanOrEqual(844);
});

test("department squares lead to their department", async ({ page }) => {
  await acceptCookies(page);
  await page.goto("/");
  await expect(page.getByTestId("dept-square").first()).toHaveAttribute("href", /\/[a-z-]+\/$/);
});
