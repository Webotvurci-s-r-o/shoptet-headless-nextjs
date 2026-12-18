import { expect, test, type Page } from "@playwright/test";

const CATEGORY = "/bundy-a-kabaty/";
const COAT = "/bundy-a-kabaty/vlneny-kabat/";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 }));
  });
});

test("favourite from a card shows in the header and on /oblibene/", async ({ page, isMobile }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto("/oblibene/");
  await expect(page.getByTestId("favorites-empty")).toBeVisible();
  await page.screenshot({ caret: "initial", path: `tmp/shots/complete-favorites-empty-${testInfo.project.name}.png` });

  await page.goto(CATEGORY);
  const card = page.locator("[data-product-card]").first();
  const name = (await card.getByRole("heading").innerText()).trim();
  const heart = card.getByTestId("favorite-toggle");
  await expect(heart).toHaveAttribute("aria-pressed", "false");
  // Retry until the island is hydrated and the click takes effect.
  await expect(async () => {
    await heart.click();
    await expect(heart).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
  }).toPass();
  await expect(page.getByTestId("fav-count")).toHaveText(/^1/);

  // v5: the header heart is hidden on phones (the drawer links to Oblíbené), so a phone opens the page directly.
  if (isMobile) await page.goto("/oblibene/");
  else await page.getByTestId("fav-link").click();
  await expect(page).toHaveURL(/\/oblibene\/$/);
  await expect(page.getByTestId("favorites-grid").getByRole("heading", { name })).toBeVisible();
  await page.screenshot({ caret: "initial", path: `tmp/shots/complete-favorites-${testInfo.project.name}.png` });

  // Removing the heart empties the list again.
  await page.getByTestId("favorites-grid").getByTestId("favorite-toggle").click();
  await expect(page.getByTestId("favorites-empty")).toBeVisible();
  expect(errors).toEqual([]);
});

test("newsletter: invalid e-mail and missing consent are rejected", async ({ page }, testInfo) => {
  await page.goto("/");
  const form = page.getByTestId("newsletter-home");
  await form.scrollIntoViewIfNeeded();
  const email = form.getByLabel("Adresa pro novinky");
  await expect(async () => {
    await email.fill("neplatny");
    await form.getByRole("button", { name: "Přihlásit se" }).click();
    await expect(form.getByTestId("newsletter-error")).toHaveText("Zadejte platný e-mail.", { timeout: 1500 });
  }).toPass();
  await page.screenshot({ caret: "initial", path: `tmp/shots/complete-newsletter-error-${testInfo.project.name}.png` });

  await email.fill("kdokoli@example.com");
  await form.getByRole("button", { name: "Přihlásit se" }).click();
  await expect(form.getByTestId("newsletter-error")).toHaveText("Potvrďte souhlas se zasíláním.");
});

test("size chart opens in a modal and closes with Esc", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto(COAT);
  await page.locator("[data-ready]").waitFor();
  const open = page.getByTestId("size-chart-open");
  const dialog = page.getByTestId("size-chart-dialog");
  await expect(async () => {
    await open.click();
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(dialog.getByRole("table")).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Tabulka velikostí" })).toBeVisible();
  await page.screenshot({ caret: "initial", path: `tmp/shots/complete-sizechart-${testInfo.project.name}.png` });
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();

  await open.click();
  await dialog.getByTestId("size-chart-close").click();
  await expect(dialog).toBeHidden();
  expect(errors).toEqual([]);
});

test("manifest and icons are served", async ({ request }) => {
  const manifest = await request.get("/manifest.webmanifest");
  expect(manifest.ok()).toBe(true);
  expect((await manifest.json()).short_name).toBe("vitrína");
  expect((await request.get("/icon.svg")).ok()).toBe(true);
  expect((await request.get("/apple-icon.png")).ok()).toBe(true);
});
