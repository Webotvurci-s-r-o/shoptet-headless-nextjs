import { expect, test, type Page } from "@playwright/test";
import { morphName } from "../../src/components/product/morph";

/** Z5 signature motion: card ⇄ detail photo flight (both ways) and the hero light sweep. */

type VtEntry = { old: string[]; next: string[]; skipped: boolean };

function watchConsole(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

/** Records view-transition names at the old and the new snapshot of every view transition. */
async function recordTransitions(page: Page) {
  await page.addInitScript(() => {
    const names = () =>
      [...document.querySelectorAll<HTMLElement>("*")]
        .map((e) => getComputedStyle(e).viewTransitionName)
        .filter((n) => n && n !== "none" && n !== "auto");
    const log: { old: string[]; next: string[]; skipped: boolean }[] = [];
    (window as unknown as { __vt: typeof log }).__vt = log;
    const orig = document.startViewTransition?.bind(document);
    if (!orig) return;
    document.startViewTransition = ((arg: ViewTransitionUpdateCallback | StartViewTransitionOptions) => {
      const entry = { old: names(), next: [] as string[], skipped: false };
      log.push(entry);
      const wrap = (cb?: ViewTransitionUpdateCallback | null) => async () => {
        await cb?.();
        entry.next = names();
      };
      const vt = typeof arg === "function" ? orig(wrap(arg)) : orig({ ...arg, update: wrap(arg?.update) });
      vt.ready.catch(() => (entry.skipped = true));
      return vt;
    }) as typeof document.startViewTransition;
  });
}

const transitions = (page: Page) => page.evaluate(() => (window as unknown as { __vt: VtEntry[] }).__vt);
const flew = (log: VtEntry[], name: string) =>
  log.some((t) => !t.skipped && t.old.filter((n) => n === name).length === 1 && t.next.filter((n) => n === name).length === 1);
const noDuplicates = (log: VtEntry[]) => log.every((t) => new Set(t.old).size === t.old.length && new Set(t.next).size === t.next.length);

async function openFirstCard(page: Page, scope = "[data-product-card]") {
  const card = page.locator(scope).first();
  await card.scrollIntoViewIfNeeded();
  const href = (await card.getAttribute("data-morph-path")) ?? "";
  const listY = await page.evaluate(() => scrollY);
  await (scope.startsWith("a") ? card : card.locator("a").first()).click();
  await page.waitForURL(`**${href}`);
  await expect(page.locator("[data-morph-photo]")).toBeVisible();
  return { href, name: morphName(href), listY };
}

test.describe("card ⇄ detail photo flight", () => {
  test("category card → detail: one shared name, then Back flies the photo home", async ({ page }) => {
    const errors = watchConsole(page);
    await recordTransitions(page);
    // Consent given: the cookie bar would cover the card link and Playwright would scroll on past listY to click it.
    await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
    await page.goto("/odevy/");
    await page.mouse.wheel(0, 500); // the list is scrolled: Back must return there
    const { name, listY } = await openFirstCard(page, "[data-product-card] >> nth=4");
    await expect.poll(async () => flew(await transitions(page), name)).toBe(true);
    // The detail photo carries the name only during the flight.
    await expect.poll(() => page.locator("[data-morph-photo]").evaluate((el) => getComputedStyle(el).viewTransitionName)).toBe("none");
    const forward = (await transitions(page)).length;

    await page.goBack();
    await page.waitForURL("**/odevy/");
    await expect.poll(async () => flew((await transitions(page)).slice(forward), name)).toBe(true);
    await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBeGreaterThan(listY - 40);
    expect(await page.evaluate(() => scrollY)).toBeLessThan(listY + 40);
    await expect(page.locator("[data-product-card]").first()).toBeVisible();
    expect(noDuplicates(await transitions(page))).toBe(true);
    expect(errors).toEqual([]);
  });

  test("search result and homepage tip fly to the detail", async ({ page }) => {
    const errors = watchConsole(page);
    await recordTransitions(page);
    await page.goto("/vyhledavani/?q=tricko");
    const fromSearch = await openFirstCard(page);
    await expect.poll(async () => flew(await transitions(page), fromSearch.name)).toBe(true);

    await page.goto("/");
    const fromHome = await openFirstCard(page);
    await expect.poll(async () => flew(await transitions(page), fromHome.name)).toBe(true);
    expect(noDuplicates(await transitions(page))).toBe(true);
    expect(errors).toEqual([]);
  });

  test("cross-sell photo on the detail flies to its own detail", async ({ page }) => {
    await recordTransitions(page);
    await page.goto("/odevy/");
    await openFirstCard(page);
    const pairing = page.locator("a[data-morph-path]");
    test.skip((await pairing.count()) === 0, "this product has no pairings");
    const { name } = await openFirstCard(page, "a[data-morph-path]");
    await expect.poll(async () => flew(await transitions(page), name)).toBe(true);
    expect(noDuplicates(await transitions(page))).toBe(true);
  });

  test("reduced motion: no names, instant swap, Back works", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await recordTransitions(page);
    await page.goto("/odevy/");
    const { listY } = await openFirstCard(page, "[data-product-card] >> nth=8");
    await page.goBack();
    await page.waitForURL("**/odevy/");
    await expect(page.locator("[data-product-card]").first()).toBeVisible();
    // Scroll restoration is manual under BackMorph: the plain path puts the list back too.
    await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBeGreaterThan(listY - 40);
    const log = await transitions(page);
    expect(log.flatMap((t) => [...t.old, ...t.next]).filter((n) => n.startsWith("p-"))).toEqual([]);
  });

  test("without the View Transitions API, navigation still works", async ({ page }) => {
    await page.addInitScript(() => {
      // Safari < 18 / Firefox < 144 behaviour.
      Object.defineProperty(Document.prototype, "startViewTransition", { value: undefined, configurable: true });
    });
    const errors = watchConsole(page);
    await page.goto("/odevy/");
    await openFirstCard(page);
    await page.goBack();
    await page.waitForURL("**/odevy/");
    await expect(page.locator("[data-product-card]").first()).toBeVisible();
    expect(errors).toEqual([]);
  });
});

