import { expect, test, type Page } from "@playwright/test";

// AO5: price fields confirm on Enter / leaving the group (Tab between fields never swaps); EN PDP has no layout shift.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

const sheet = (page: Page) => page.getByRole("dialog");

test("price filter: Tab between fields does not swap, Enter confirms, junk is not typed", async ({ page }) => {
  await page.goto("/odevy/?min=1000&max=2500");
  await page.getByTestId("more-filters").click();
  const from = sheet(page).getByLabel("Od", { exact: true });
  const to = sheet(page).getByLabel("Do", { exact: true });
  await from.fill("3000");
  await from.press("Tab");
  await expect(to).toBeFocused();
  await expect(from).toHaveValue("3000");
  await expect(to).toHaveValue("2500");
  await expect(to).toHaveAttribute("aria-describedby", /.+/);
  await expect(sheet(page).getByText("Musí být vyšší než Od")).toBeVisible();
  await to.fill("5000");
  await expect(sheet(page).getByText("Musí být vyšší než Od")).toHaveCount(0);
  await to.press("Enter");
  await expect(page).toHaveURL(/min=3000&max=5000$/);
  await expect(from).toHaveValue("3000");
  await expect(to).toHaveValue("5000");

  await from.fill("");
  await from.pressSequentially("abc-5,5");
  await expect(from).toHaveValue("5,5");
  await from.fill("");
  await from.pressSequentially("abc");
  await expect(from).toHaveValue("");
});

for (const [name, shot, consent] of [["EN", "/en/trika-a-kosile/halenka-s-volanem/", true], ["CZ", "/trika-a-kosile/halenka-s-volanem/", true], ["EN-fresh", "/en/trika-a-kosile/halenka-s-volanem/", false], ["CZ-fresh", "/trika-a-kosile/halenka-s-volanem/", false]] as const) {
  test(`${name} PDP on mobile has no layout shift when scrolling`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.addInitScript((consent) => {
      if (consent) localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 }));
      const w = window as unknown as { __cls: number; __src: string[] };
      w.__cls = 0;
      w.__src = [];
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean; sources?: { node?: Element }[] }[]) {
          if (e.hadRecentInput) continue;
          w.__cls += e.value;
          for (const s of e.sources ?? []) w.__src.push(`${e.value.toFixed(4)} ${s.node?.nodeName}.${(s.node as HTMLElement | undefined)?.className?.toString().slice(0, 80)}`);
        }
      }).observe({ type: "layout-shift", buffered: true });
    }, consent);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await page.goto(shot, { waitUntil: "domcontentloaded" });
    for (let y = 0; y <= 1200; y += 100) {
      await page.evaluate((top) => window.scrollTo(0, top), y);
      await page.waitForTimeout(80);
    }
    await page.waitForTimeout(800);
    const { cls, src } = await page.evaluate(() => {
      const w = window as unknown as { __cls: number; __src: string[] };
      return { cls: w.__cls, src: w.__src };
    });
    console.log(name, cls, src.join(" | "));
    expect(cls).toBeLessThan(0.01);
    await ctx.close();
  });
}
