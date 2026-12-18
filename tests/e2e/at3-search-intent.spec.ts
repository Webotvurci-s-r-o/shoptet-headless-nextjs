import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

test("price cap shows a removable chip and keeps results under the cap", async ({ page }) => {
  await page.goto("/vyhledavani/?q=sv%C3%AD%C4%8Dka+do+500");
  const chip = page.getByTestId("search-price-cap");
  await expect(chip).toContainText("Do 500");
  await expect(page.getByTestId("search-title")).toBeVisible();
  await expect(page.getByText("Plášť do deště")).toHaveCount(0);
  await page.screenshot({ path: "tmp/shots/at3-price-cap.png", fullPage: true });
  await chip.getByRole("link").click();
  await expect(page).toHaveURL(/q=sv%C3%AD%C4%8Dka$/);
  await expect(page.getByTestId("search-price-cap")).toHaveCount(0);
});

test("a gift query shows curated gift ideas, not random clothing; a gift for nonsense stays empty", async ({ page }) => {
  await page.goto("/vyhledavani/?q=d%C3%A1rek+pro+t%C3%A1tu");
  await expect(page.getByTestId("search-gift")).toBeVisible();
  await page.goto("/vyhledavani/?q=d%C3%A1rek+pro+xyzqq");
  await expect(page.getByTestId("search-empty")).toBeVisible();
  await expect(page.getByText("Prošívaná vesta")).toHaveCount(0);
});

test("English: wool coat suggests no Kitchen tools category", async ({ page }) => {
  const res = await page.request.get("/api/search/suggest/?q=wool+coat&lang=en");
  const body = (await res.json()) as { categories: { name: string }[] };
  expect(body.categories.map((c) => c.name)).not.toContain("Kitchen tools");
});
