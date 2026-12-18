import { expect, test, type Page } from "@playwright/test";
import { morphName } from "../../src/components/product/morph";

/** S1 signature moments: arrival lights, card → detail photo flight, dark-case empty states. */

function watchConsole(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

/** Records view-transition names at the old and new snapshot, and how many pseudo animations ran. */
async function recordTransitions(page: Page) {
  await page.addInitScript(() => {
    const names = () =>
      [...document.querySelectorAll<HTMLElement>("*")]
        .map((e) => getComputedStyle(e).viewTransitionName)
        .filter((n) => n && n !== "none" && n !== "auto");
    const log: { old: string[]; next: string[]; anims: number; skipped: boolean; ready: boolean }[] = [];
    (window as unknown as { __vt: typeof log }).__vt = log;
    const orig = document.startViewTransition?.bind(document);
    if (!orig) return;
    document.startViewTransition = ((arg: ViewTransitionUpdateCallback | StartViewTransitionOptions) => {
      const entry = { old: names(), next: [] as string[], anims: 0, skipped: false, ready: false };
      log.push(entry);
      const wrap = (cb?: ViewTransitionUpdateCallback | null) => async () => {
        await cb?.();
        entry.next = names();
      };
      const vt = typeof arg === "function" ? orig(wrap(arg)) : orig({ ...arg, update: wrap(arg?.update) });
      vt.ready
        .then(() => {
          entry.ready = true;
          entry.anims = Math.max(
            0,
            ...document
              .getAnimations()
              .filter((a) => String((a.effect as KeyframeEffect | null)?.pseudoElement ?? "").startsWith("::view-transition"))
              .map((a) => Number(a.effect?.getComputedTiming().duration ?? 0)),
          );
        })
        .catch(() => {
          entry.skipped = true;
          entry.ready = true;
        });
      return vt;
    }) as typeof document.startViewTransition;
  });
}

const transitions = (page: Page) => page.evaluate(() => (window as unknown as { __vt: { old: string[]; next: string[]; anims: number; skipped: boolean; ready: boolean }[] }).__vt);

test.describe("card → detail photo flight", () => {
  async function openFromCard(page: Page) {
    await page.goto("/");
    const card = page.locator("[data-product-card]").first();
    await card.scrollIntoViewIfNeeded();
    const link = card.locator("h3 a");
    const href = (await link.getAttribute("href")) ?? "";
    await link.click();
    await page.waitForURL(`**${href}`);
    await expect(page.locator(".pdp-track figure").first()).toBeVisible();
    return morphName(href);
  }

  test("the card photo and the PDP photo share one name", async ({ page }, testInfo) => {
    const errors = watchConsole(page);
    await recordTransitions(page);
    const name = await openFromCard(page);
    await expect.poll(async () => (await transitions(page)).some((t) => t.ready && t.old.includes(name) && t.next.includes(name))).toBe(true); // ready: the pseudo animations exist only after it
    const vt = (await transitions(page)).find((t) => t.old.includes(name))!;
    expect(vt.skipped).toBe(false);
    expect(vt.next.filter((n) => n === name)).toHaveLength(1);
    expect(vt.anims).toBeGreaterThan(200);
    await page.screenshot({ path: `tmp/shots/s1-flight-${testInfo.project.name}.png`, caret: "initial" });
    // Scroll is not stuck after the flight.
    await page.mouse.wheel(0, 600);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });

  // TODO(S1): from a page without a card of the product React starts no view transition at all
  // (recorded log is empty), so the hand-named megamenu photo never flies. Cards of the same product do pair.
  test.fixme("megamenu photo flies to the detail too", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "megamenu is desktop only");
    await recordTransitions(page);
    await page.goto("/kosik/"); // no product cards here, so the hand-named megamenu photo flies
    await page.locator("nav button[aria-controls^='mega-']").first().click();
    const featured = page.locator(".mega[data-open='true'] a[data-featured]");
    await expect(featured).toBeVisible();
    const href = (await featured.getAttribute("href")) ?? "";
    const name = morphName(href);
    await featured.click();
    await page.waitForURL(`**${href}`);
    await expect.poll(async () => (await transitions(page)).some((t) => t.old.includes(name) && t.next.filter((n) => n === name).length === 1 && !t.skipped)).toBe(true);
    await expect(page.locator(".mega[data-open='true']")).toHaveCount(0);
  });

  test("reduced motion: navigation is instant", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await recordTransitions(page);
    await openFromCard(page);
    const log = await transitions(page);
    expect(log.every((t) => t.anims <= 1)).toBe(true);
  });
});

test.describe("empty states", () => {
  const pages = [
    { key: "404", url: "/tahle-stranka-neexistuje-s1/" },
    { key: "cart", url: "/kosik/" },
  ];
  for (const { key, url } of pages) {
    test(`${key}: plain list of three products, no night case`, async ({ page }, testInfo) => {
      const errors = watchConsole(page);
      await page.goto(url);
      const tips = page.getByTestId("empty-tips");
      await tips.scrollIntoViewIfNeeded();
      await expect(tips.getByRole("link")).toHaveCount(3);
      await expect(page.getByTestId("dark-case")).toHaveCount(0);
      await page.screenshot({ path: `tmp/shots/h5-empty-${key}-${testInfo.project.name}.png`, caret: "initial" });
      expect(errors).toEqual([]);
    });
  }

  test("404: direct entry keeps title, search, home link and tips", async ({ page }) => {
    const res = await page.goto("/tohle-tu-opravdu-neni-g3/");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("main").getByRole("button", { name: /hledat/i }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /domů|úvod/i }).last()).toBeVisible();
    await expect(page.getByTestId("empty-tips").getByRole("link")).toHaveCount(3);
  });
});
