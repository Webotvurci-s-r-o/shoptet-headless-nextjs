import { expect, test, type Page } from "@playwright/test";

// Performance budget, kept in its own file: playwright.config.ts runs the "inp-*" projects after the functional
// ones, alone on the machine, so the 4x CPU throttle measures the app and not the load of a parallel suite.
function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

test("INP: the add click paints feedback in under 100 ms at 4x CPU throttle, CLS stays 0", async ({ page, browserName }, testInfo) => {
  const errors = trackErrors(page);
  test.skip(browserName !== "chromium", "CPU throttling needs CDP");
  await page.goto("/doplnky/");
  const add = page.getByTestId("quick-add").first();
  await expect(add).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => {
    const w = window as unknown as { __events: { name: string; duration: number }[]; __cls: number };
    w.__events = [];
    w.__cls = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as (PerformanceEventTiming & { interactionId?: number })[]) {
        if (e.interactionId) w.__events.push({ name: e.name, duration: e.duration });
      }
    }).observe({ type: "event", durationThreshold: 16, buffered: false } as PerformanceObserverInit);
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) {
        if (!e.hadRecentInput) w.__cls += e.value;
      }
    }).observe({ type: "layout-shift", buffered: false });
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await add.click();
  await expect(page.getByTestId("cart-drawer")).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(800);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  const { events, cls } = await page.evaluate(() => {
    const w = window as unknown as { __events: { name: string; duration: number }[]; __cls: number };
    return { events: w.__events, cls: w.__cls };
  });
  // Event Timing only reports interactions >= 16 ms; none reported means the click painted within 16 ms.
  const inp = Math.max(0, ...events.map((e) => e.duration));
  testInfo.annotations.push({ type: "inp-ms", description: String(inp) }, { type: "cls", description: String(cls) });
  console.log(`[AB6] ${testInfo.project.name} add click INP ${inp} ms at 4x CPU, CLS ${cls}`);
  expect(inp).toBeLessThan(100);
  expect(cls).toBe(0);
  expect(errors).toEqual([]);
});
