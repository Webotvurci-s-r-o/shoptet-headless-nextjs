import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

test("home: newsletter with a concrete benefit", async ({ page }) => {
  await page.goto("/");
  const form = page.getByTestId("newsletter-home");
  await form.scrollIntoViewIfNeeded();
  await expect(form).toContainText("Nové zboží e-mailem");
  await expect(form.getByRole("button", { name: "Přihlásit se" })).toBeVisible();
  await expect(page.getByText(/Žádný spam/)).toHaveCount(0);
});

test("legal pages answer 200 and are linked from the footer", async ({ page }) => {
  for (const [name, path, h1] of [
    ["Prohlášení o přístupnosti", "/prohlaseni-o-pristupnosti/", "Prohlášení o přístupnosti"],
    ["Pravidla zveřejňování recenzí", "/pravidla-zverejnovani-recenzi/", "Pravidla zveřejňování recenzí"],
  ] as const) {
    await page.goto("/kosik/");
    const link = page.getByRole("contentinfo").getByRole("link", { name });
    await expect(link).toHaveAttribute("href", path);
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(h1);
  }
});
