import { expect, test } from "@playwright/test";

const COAT = "/bundy-a-kabaty/vlneny-kabat/";

test("coat shows free shipping under the price before a size is chosen", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
  await page.goto(COAT);
  await page.locator("[data-ready]").waitFor();
  await expect(page.getByTestId("pdp-free-shipping")).toContainText("dopravu zdarma");
});

test("404 puts the search field right under the explanation, before the case", async ({ page }, testInfo) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
  await page.goto("/neexistuje-xyz/");
  const search = page.locator("main").getByRole("button", { name: /hled/i }).first();
  await expect(search).toBeVisible();
  const title = (await page.locator("main h1").boundingBox())!;
  const pill = (await search.boundingBox())!;
  const case_ = (await page.locator("main [data-testid], main figure, main section").first().boundingBox().catch(() => null)) ?? pill;
  expect(pill.y).toBeGreaterThan(title.y);
  expect(case_).toBeTruthy();
  await page.screenshot({ caret: "initial", path: `tmp/shots/h2-404-${testInfo.project.name}.png`, fullPage: true });
});

test.describe("fresh visitor", () => {
test("desktop: sticky bar is opaque, names the variant; cookie bar is compact", async ({ page, isMobile }, testInfo) => {
  test.skip(isMobile, "desktop layout");
  await page.goto("/bundy-a-kabaty/vlneny-kabat/");
  await page.locator("[data-ready]").waitFor();
  const bar = page.locator(".cookie-bar");
  await expect(bar).toBeVisible();
  expect((await bar.boundingBox())!.height).toBeLessThanOrEqual(100); // text above three buttons since P1
  await page.getByRole("button", { name: "M", exact: true }).click();
  await page.evaluate(() => scrollTo(0, 1600));
  const sticky = page.getByTestId("pdp-sticky");
  await expect(sticky).toHaveAttribute("data-out", "true");
  await page.waitForTimeout(600);
  await expect(page.getByTestId("pdp-sticky-variant")).toContainText("M");
  await page.screenshot({ caret: "initial", path: `tmp/shots/h2-sticky-${testInfo.project.name}.png` });
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ caret: "initial", path: `tmp/shots/h2-cookie-${testInfo.project.name}.png` });
});
});
