import { expect, test } from "@playwright/test";

// AJ3: on mobile before a cookie choice, at every scroll position the buyer has a reachable CTA:
// either the sticky bar (not covered) or the main CTA fully between the header and the cookie bar.
test.use({ viewport: { width: 390, height: 844 } });

const probe = () => {
  const hit = (el: Element | null) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!top && el.contains(top);
  };
  const sticky = document.querySelector<HTMLElement>('[data-testid="pdp-sticky"]')!;
  const stickyBtn = sticky.querySelector("button");
  const add = document.querySelector('[data-testid="pdp-add"]')!;
  const r = add.getBoundingClientRect();
  const header = document.querySelector("header")!.getBoundingClientRect().bottom;
  const cookie = document.querySelector(".cookie-bar")?.getBoundingClientRect().top ?? window.innerHeight;
  return {
    stickyOk: sticky.dataset.hidden === "false" && hit(stickyBtn),
    mainOk: r.top >= header && r.bottom <= cookie && hit(add),
  };
};

test("PDP mobile before consent always has a reachable CTA while scrolling", async ({ page }) => {
  await page.goto("/trika-a-kosile/halenka-s-volanem/");
  await page.waitForLoadState("networkidle");
  await expect(page.locator(".cookie-bar")).toBeVisible();
  for (let y = 0; y <= 600; y += 50) {
    await page.evaluate((v) => window.scrollTo(0, v), y);
    await page.waitForTimeout(450);
    const s = await page.evaluate(probe);
    expect(s.stickyOk || s.mainOk, `scrollY ${y}: ${JSON.stringify(s)}`).toBe(true);
  }
  await page.screenshot({ path: "tmp/shots/aj3-sticky-cookie.png" });
});

test("accepting cookies recomputes the boundary", async ({ page }) => {
  await page.goto("/trika-a-kosile/halenka-s-volanem/");
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => window.scrollTo(0, 150));
  await page.waitForTimeout(450);
  await page.locator(".cookie-bar button").last().click();
  await expect(page.locator(".cookie-bar")).toHaveCount(0);
  await page.waitForTimeout(450);
  const s = await page.evaluate(probe);
  expect(s.stickyOk || s.mainOk).toBe(true);
});
