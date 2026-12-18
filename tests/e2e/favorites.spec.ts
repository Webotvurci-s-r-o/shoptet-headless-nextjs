import { expect, test } from "@playwright/test";

// L1 P0-01: a saved product used to crash /oblibene/ (React error #441).
test("saved favourite renders on /oblibene/, survives reload and can be removed", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/bundy-a-kabaty/");
  const card = page.locator("[data-product-card]").first();
  const name = (await card.getByRole("heading").innerText()).trim();
  const heart = card.getByTestId("favorite-toggle");
  await expect(async () => {
    await heart.click();
    await expect(heart).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
  }).toPass();

  // Hard load (not client navigation), as a returning visitor would.
  await page.goto("/oblibene/");
  const grid = page.getByTestId("favorites-grid");
  await expect(grid.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByText("Stránka se nenačetla")).toHaveCount(0);

  await page.reload();
  await expect(grid.getByRole("heading", { name })).toBeVisible();
  await page.screenshot({ caret: "initial", path: `tmp/shots/l1-favorites-${testInfo.project.name}.png` });

  await grid.getByTestId("favorite-toggle").click();
  await expect(page.getByTestId("favorites-empty")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("favorites-empty")).toBeVisible();
  expect(errors.filter((e) => !/cookie/i.test(e))).toEqual([]);
});

test("empty favourites point to the new arrivals on the home page", async ({ page }) => {
  await page.goto("/oblibene/");
  await expect(page.getByTestId("favorites-empty").getByRole("link")).toHaveAttribute("href", "/#novinky");
  await page.goto("/en/oblibene/");
  await expect(page.getByTestId("favorites-empty").getByRole("link")).toHaveAttribute("href", "/en/#novinky");
});

// AM3: the heart on the detail remembers the picked variant; Favourites link back to it.
test("favourite keeps the chosen colour and reopens the detail with it selected", async ({ page }) => {
  await page.goto("/tasky-a-batohy/mestsky-batoh/");
  await page.locator("[data-ready]").waitFor();
  const kobalt = page.locator("fieldset").getByRole("button", { name: /Kobaltová/ });
  await kobalt.click();
  await expect(kobalt).toHaveAttribute("aria-pressed", "true");
  const heart = page.getByTestId("favorite-toggle");
  await heart.click();
  await expect(heart).toHaveAttribute("aria-pressed", "true");

  await page.goto("/oblibene/");
  const card = page.getByTestId("favorites-grid").locator("[data-product-card]").first();
  await expect(card.getByTestId("card-variant")).toContainText(/Kobaltová/);
  await expect(card.getByRole("link").first()).toHaveAttribute("href", /\?variant=/);
  await card.getByRole("link").first().click();
  await page.locator("[data-ready]").waitFor();
  await expect(page.locator("fieldset").getByRole("button", { name: /Kobaltová/ })).toHaveAttribute("aria-pressed", "true");
});

test("legacy favourites (plain slugs) still load without a variant", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vitrina:favorites", JSON.stringify(["mestsky-batoh"])));
  await page.goto("/oblibene/");
  const card = page.getByTestId("favorites-grid").locator("[data-product-card]").first();
  await expect(card).toBeVisible();
  await expect(card.getByTestId("card-variant")).toHaveCount(0);
  await expect(card.getByRole("link").first()).not.toHaveAttribute("href", /variant=/);
});

// AR2: a favourite with a sold-out variant shows that variant's photo, label, stock and the availability watch.
test("favourite card shows the saved variant: photo, EN label, sold out and watch", async ({ page }, testInfo) => {
  await page.goto("/en/tasky-a-batohy/mestsky-batoh/");
  await page.locator("[data-ready]").waitFor();
  const photoOf = async () => (await page.locator("[data-ready] img").first().getAttribute("src")) ?? "";
  const black = await photoOf();
  const tangerine = page.locator("fieldset").getByRole("button", { name: /Tangerine/ });
  await tangerine.click();
  await expect(tangerine).toHaveAttribute("aria-pressed", "true");
  const heart = page.getByTestId("favorite-toggle");
  await heart.click();
  await expect(heart).toHaveAttribute("aria-pressed", "true");

  await page.goto("/en/oblibene/");
  const card = page.getByTestId("favorites-grid").locator("[data-product-card]").first();
  await expect(card.getByTestId("card-variant")).toHaveText(/Tangerine/);
  await expect(card).toContainText(/sold out/i);
  await expect(card.getByTestId("card-watch")).toBeVisible();
  await expect(card.getByText(/in stock/i)).toHaveCount(0);
  const src = (await card.locator("img").first().getAttribute("src")) ?? "";
  expect(decodeURIComponent(src)).not.toBe(black);
  expect(decodeURIComponent(src)).toContain("4590-6");
  await page.screenshot({ caret: "initial", path: `tmp/shots/ar2-favorites-${testInfo.project.name}.png` });
});
