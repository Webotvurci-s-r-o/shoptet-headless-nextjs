import { expect, test } from "@playwright/test";

const cases = [
  { path: "/odevy/", type: "category", title: "Oděvy" },
  { path: "/trika-a-kosile/lnena-kosile/", type: "product", title: "Lněná košile" },
  { path: "/obchodni-podminky/", type: "page", title: "Obchodní podmínky" },
];

for (const c of cases) {
  test(`resolves ${c.path} as ${c.type}`, async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    const res = await page.goto(c.path);
    expect(res?.status()).toBe(200);
    await expect(page.locator(`[data-route-type="${c.type}"]`)).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(c.title);
    // caret "initial": the default caret hiding writes inline styles into inputs and trips hydration before it finishes.
    await page.screenshot({ path: `tmp/shots/route-${c.type}-${testInfo.project.name}.png`, caret: "initial" });
    expect(errors).toEqual([]);
  });
}

test("adds the trailing slash like Shoptet", async ({ page }) => {
  await page.goto("/odevy");
  expect(new URL(page.url()).pathname).toBe("/odevy/");
});

test("unknown URL answers 404", async ({ request }) => {
  for (const path of ["/neexistujici-stranka-xyz/", "/odevy/neexistujici-produkt-xyz/", "/en/neexistujici-stranka-xyz/"]) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(404);
  }
});
