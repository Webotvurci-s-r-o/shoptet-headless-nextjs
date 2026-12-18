import { expect, test, type Page } from "@playwright/test";

const PDP = "/en/tasky-a-batohy/mestsky-batoh/";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

async function variantOfCode(page: Page, code: string): Promise<string> {
  await page.goto(`/en/vyhledavani/?q=${code}`);
  const href = await page.locator("[data-product-card]").first().getByRole("link").first().getAttribute("href");
  return /variant=(\d+)/.exec(href ?? "")![1]!;
}

test("search suggester link without ?variant= drops the sold-out selection", async ({ page }, info) => {
  const tangerine = await variantOfCode(page, "TAS-03-TANGERINE");
  await page.goto(`${PDP}?variant=${tangerine}`);
  await expect(page.getByTestId("pdp-code")).toHaveText("TAS-03-TANGERINE");
  await page.locator("header").getByRole("button", { name: /^Search/ }).locator("visible=true").first().click();
  const dlg = page.locator("dialog[data-search-dialog]");
  await expect(dlg).toBeVisible();
  const input = dlg.getByRole("combobox");
  await input.fill("City backpack");
  const option = dlg.getByRole("option").filter({ hasText: /City backpack/i }).first();
  await expect(option).toBeVisible();
  await option.click();
  await expect(page).not.toHaveURL(/variant=/);
  await expect(page.getByTestId("pdp-code")).not.toHaveText("TAS-03-TANGERINE");
  await expect(page.getByTestId("pdp-availability")).not.toContainText(/sold out/i);
  await expect(page.getByTestId("pdp-add")).toBeVisible();
  await page.screenshot({ path: `tmp/shots/ax2-reset-after-${info.project.name}.png` });
});

test("sold-out product: sticky bar offers the watchdog and focuses its email", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "sticky bar is a mobile control");
  await page.goto("/cs/vyhledavani/?q=Di%C3%A1%C5%99%202027");
  const card = page.locator("[data-product-card]").filter({ hasText: /Diář 2027/ }).first();
  await card.getByRole("link").first().click();
  await expect(page.locator("main h1")).toContainText(/Diář 2027/);
  await expect(page.locator("main [data-ready]")).toBeVisible();
  const sticky = page.getByTestId("pdp-sticky");
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight / 2));
  await expect(sticky.getByRole("button")).toContainText("Hlídat dostupnost");
  await sticky.getByRole("button").click();
  const email = page.locator("[data-stock-watch-email]");
  await expect(email).toBeFocused();
  await expect(email).toBeInViewport();
  await page.screenshot({ path: `tmp/shots/ax2-watch-${info.project.name}.png` });
});
