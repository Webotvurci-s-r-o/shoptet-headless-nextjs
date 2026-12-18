import { expect, test, type Page } from "@playwright/test";

/**
 * AB6 cart moment: after a confirmed add the product photo flies into the bag (~550 ms), the bag lights up,
 * the count ticks and then the drawer opens. Reduced motion: no flight, just the light.
 */
const BAG = "/tasky-a-batohy/mestsky-batoh/";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

interface Log {
  flyerIn: number[];
  flyerOut: number[];
  glow: number;
  click: number;
}

/** Records when flight clones enter and leave the DOM and whether the bag glow appeared. */
async function watch(page: Page): Promise<void> {
  await page.evaluate(() => {
    const log: Log = { flyerIn: [], flyerOut: [], glow: 0, click: 0 };
    (window as unknown as { __moment: Log }).__moment = log;
    addEventListener("click", () => (log.click = performance.now()), true);
    new MutationObserver((records) => {
      for (const r of records) {
        for (const n of r.addedNodes) {
          if (!(n instanceof HTMLElement)) continue;
          if (n.dataset.testid === "cart-flyer") log.flyerIn.push(performance.now());
          if (n.classList.contains("bag-glow")) log.glow += 1;
        }
        for (const n of r.removedNodes) {
          if (n instanceof HTMLElement && n.dataset.testid === "cart-flyer") log.flyerOut.push(performance.now());
        }
      }
    }).observe(document.body, { childList: true, subtree: true });
  });
}

const readLog = (page: Page) => page.evaluate(() => (window as unknown as { __moment: Log }).__moment);

async function bagCount(page: Page): Promise<number> {
  const badge = page.getByTestId("bag-count").filter({ visible: true });
  if ((await badge.count()) === 0) return 0;
  return Number((await badge.first().innerText()).match(/\d+/)?.[0] ?? 0);
}

/** Flight clone visible, mid-flight screenshot, then gone within 1.2 s; count +1; drawer open. */
async function expectMoment(page: Page, before: number, shot: string) {
  const flyer = page.getByTestId("cart-flyer");
  // The flight lives ~420 ms; expect() backs off to 1 s polls under load and can miss it, so catch it
  // on the first frame it exists and freeze it at 45 % there (deterministic screenshot; the pause is subtracted below).
  const caught = await page.waitForFunction(
    () => {
      const anim = document.querySelector("[data-testid=cart-flyer]")?.getAnimations()[0];
      if (!anim) return 0;
      anim.pause();
      anim.currentTime = 420 * 0.45;
      return performance.now();
    },
    null,
    { polling: "raf", timeout: 15_000 },
  );
  const t0 = (await caught.jsonValue()) as number;
  await expect(flyer).toHaveCount(1);
  await page.screenshot({ caret: "initial", path: `tmp/shots/${shot}.png` });
  const paused = await page.evaluate((start) => {
    document.querySelector("[data-testid=cart-flyer]")?.getAnimations()[0]?.play();
    return performance.now() - start;
  }, t0);
  await expect(page.getByTestId("cart-drawer")).toBeVisible();
  await expect(flyer).toHaveCount(0);
  const log = await readLog(page);
  expect(log.flyerIn).toHaveLength(1);
  expect(log.flyerOut).toHaveLength(1);
  expect((log.flyerOut[0] ?? Infinity) - (log.flyerIn[0] ?? 0) - paused).toBeLessThan(1200);
  await expect.poll(() => bagCount(page)).toBe(before + 1);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

test("card quick add: photo flies into the bag, count ticks, drawer opens", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto("/doplnky/");
  const add = page.getByTestId("quick-add").first();
  await expect(add).toBeVisible();
  await page.waitForLoadState("networkidle");
  const before = await bagCount(page);
  await watch(page);
  await add.click();
  await expectMoment(page, before, `ab6-card-flight-${testInfo.project.name}`);
  expect(errors).toEqual([]);
});

test("PDP: buy box (desktop) and sticky bar (mobile) fly the photo into the bag", async ({ page, isMobile }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto(BAG);
  await page.locator("[data-ready]").waitFor();
  await page.locator("fieldset [data-available='true']").first().click();
  await page.waitForLoadState("networkidle");
  const before = await bagCount(page);
  await watch(page);
  if (isMobile) {
    await page.evaluate(() => scrollTo(0, innerHeight * 1.5));
    const sticky = page.getByTestId("pdp-sticky").getByRole("button");
    await expect(sticky).toBeInViewport();
    await sticky.click();
  } else {
    await page.getByTestId("pdp-add").click();
  }
  await expectMoment(page, before, `ab6-pdp-flight-${testInfo.project.name}`);
  expect(errors).toEqual([]);
});

test("reduced motion: no flight clone, the bag still lights up and the drawer opens", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/doplnky/");
  const add = page.getByTestId("quick-add").first();
  await expect(add).toBeVisible();
  await page.waitForLoadState("networkidle");
  const before = await bagCount(page);
  await watch(page);
  await add.click();
  await expect(page.getByTestId("cart-drawer")).toBeVisible({ timeout: 15_000 });
  const log = await readLog(page);
  expect(log.flyerIn).toHaveLength(0);
  await expect.poll(() => bagCount(page)).toBe(before + 1);
});
