import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

for (const url of ["/trika-a-kosile/?p.5=5:1", "/trika-a-kosile/?p.99999=1:1&brands=424242&flags=nope&min=abc&max=x", "/odevy/?p.5=5:6,5:1"]) {
  test(`stale filter URL does not crash: ${url}`, async ({ page }) => {
    const res = await page.goto(url);
    expect(res?.status()).toBe(200);
    await expect(page.locator("h1")).toBeVisible();
    await expect(page).not.toHaveURL(/5:1(&|$|,)/);
    await expect(page).not.toHaveURL(/p\.99999|brands=|flags=|min=abc/);
    const chips = page.getByTestId("active-chip");
    await expect(chips).toHaveCount(url.startsWith("/odevy") ? 1 : 0);
  });
}
