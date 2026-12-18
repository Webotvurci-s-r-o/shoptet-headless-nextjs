import { expect, test, type Page } from "@playwright/test";

const PDP = "/en/tasky-a-batohy/mestsky-batoh/";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

async function searchCode(page: Page, code: string) {
  await page.locator("header").getByRole("button", { name: /^Search/ }).locator("visible=true").first().click();
  const dlg = page.locator("dialog[data-search-dialog]");
  await expect(dlg).toBeVisible();
  const input = dlg.getByRole("combobox");
  await input.fill(code);
  await expect(dlg.getByRole("option").first()).toBeVisible();
  await input.press("Enter");
}

async function variantOfCode(page: Page, code: string): Promise<string> {
  await page.goto(`/en/vyhledavani/?q=${code}`);
  const href = await page.locator("[data-product-card]").first().getByRole("link").first().getAttribute("href");
  return /variant=(\d+)/.exec(href ?? "")![1]!;
}

test("same-route navigation to another variant re-selects it (sold out colour)", async ({ page }) => {
  const cobalt = await variantOfCode(page, "TAS-03-COBALT");
  const tangerine = await variantOfCode(page, "TAS-03-TANGERINE");
  await page.goto(`${PDP}?variant=${cobalt}`);
  await expect(page.getByTestId("pdp-code")).toHaveText("TAS-03-COBALT");
  const before = await page.locator("main img").first().getAttribute("src");
  await searchCode(page, "TAS-03-TANGERINE");
  await expect(page).toHaveURL(new RegExp(`variant=${tangerine}`));
  await expect(page.getByTestId("pdp-code")).toHaveText("TAS-03-TANGERINE");
  await expect(page.getByTestId("pdp-availability")).toContainText(/sold out/i);
  await expect(page.getByTestId("pdp-add")).toHaveCount(0);
  await expect(page.getByTestId("stock-watch-try")).toBeVisible();
  expect(await page.locator("main img").first().getAttribute("src")).not.toBe(before);
});

test("same-route navigation between in-stock colours adds the right variant", async ({ page }) => {
  await page.goto(PDP);
  // Discover in-stock colours by clicking each colour swatch.
  const codes: { code: string; ok: boolean; color: string }[] = [];
  const swatches = page.locator("main button:has(span.rounded-full)");
  const n = await swatches.count();
  for (let i = 0; i < n; i++) {
    await swatches.nth(i).click();
    const code = (await page.getByTestId("pdp-code").textContent()) ?? "";
    const ok = (await page.getByTestId("pdp-add").count()) > 0;
    const color = ((await swatches.nth(i).getAttribute("aria-label")) ?? (await swatches.nth(i).innerText())).trim().split(/[,\s(]/)[0]!;
    codes.push({ code, ok, color });
  }
  const stocked = codes.filter((c) => c.ok && c.code);
  test.skip(stocked.length < 2, "needs two colours with an enabled button");
  const [a, b] = [stocked[0]!, stocked[1]!];
  const idA = await variantOfCode(page, a.code);
  await page.goto(`${PDP}?variant=${idA}`);
  await expect(page.getByTestId("pdp-code")).toHaveText(a.code);
  await searchCode(page, b.code);
  await expect(page.getByTestId("pdp-code")).toHaveText(b.code);
  await page.getByTestId("pdp-add").click();
  await expect(page.getByTestId("pdp-msg")).toContainText(/added/i);
  await page.goto("/en/kosik/");
  await expect(page.locator("main")).toContainText(b.color);
  await expect(page.locator("main")).not.toContainText(a.color);
});
