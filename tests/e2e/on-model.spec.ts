import { expect, test } from "@playwright/test";

// AS1 (v4): the wool coat gallery ends with the on-model photo, with height and size in a caption under it.
const CASES = [
  { url: "/bundy-a-kabaty/vlneny-kabat/", caption: "Modelka měří 172 cm a má na sobě M", shot: "on-model-coat-cs" },
  { url: "/en/bundy-a-kabaty/vlneny-kabat/", caption: "Model is 172 cm and wears M", shot: "on-model-coat-en" },
];

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 })));
});

for (const c of CASES) {
  test(`coat PDP last photo is on model with caption (${c.url})`, async ({ page }) => {
    await page.goto(c.url);
    const slides = page.locator('figure[aria-roledescription="slide"]');
    const second = slides.last();
    await expect(second.locator("img")).toHaveCount(1);
    await second.scrollIntoViewIfNeeded();
    await expect(page.viewportSize()!.width >= 1024 ? second.locator("figcaption") : page.getByTestId("model-caption")).toHaveText(c.caption);
    await expect.poll(() => second.locator("img").evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    await page.screenshot({ path: `tmp/shots/${c.shot}-desktop.png` });
    await page.setViewportSize({ width: 390, height: 800 });
    await second.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `tmp/shots/${c.shot}-mobile.png` });
  });
}

// AU1 (v4): the portrait photo fills the 4:5 photo plate edge to edge (no sampled backdrop any more).
const BACKDROPS = [
  { name: "coat", url: "/bundy-a-kabaty/vlneny-kabat/" },
  { name: "blouse", url: "/trika-a-kosile/halenka-s-volanem/" },
];

for (const c of BACKDROPS) {
  test(`${c.name} on-model slide fills the photo plate`, async ({ page }) => {
    await page.goto(c.url);
    const second = page.locator('figure[aria-roledescription="slide"]').last();
    await second.scrollIntoViewIfNeeded();
    const img = second.locator("img");
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    const plate = second.locator("[data-photo]");
    const [p, i] = await Promise.all([plate.boundingBox(), img.boundingBox()]);
    expect(p && i).toBeTruthy();
    // Desktop/tablet: 4:5 plate, photo covers it. Phone: square (or 5:4) plate, on-model photo is contained so head and feet stay in view.
    const wide = (page.viewportSize()?.width ?? 0) >= 768;
    const ratio = p!.width / p!.height;
    if (wide) expect(Math.abs(ratio - 0.8)).toBeLessThan(0.02);
    else expect(ratio === 1 ? 0 : Math.abs(ratio - 1.25)).toBeLessThan(0.02);
    expect(Math.abs(i!.width - p!.width)).toBeLessThan(2);
    expect(Math.abs(i!.height - p!.height)).toBeLessThan(2);
    expect(await img.evaluate((el) => getComputedStyle(el).objectFit)).toBe(wide ? "cover" : "contain");
    await page.screenshot({ path: `tmp/shots/au1-${c.name}-desktop.png` });
    await page.setViewportSize({ width: 390, height: 800 });
    await second.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `tmp/shots/au1-${c.name}-mobile.png` });
  });
}
