import { expect, test } from "@playwright/test";

const COAT = "/bundy-a-kabaty/vlneny-kabat/";
const cookies = () => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 }));

test("home: H1 is Newsreader display, no Bricolage anywhere", async ({ page }, testInfo) => {
  await page.addInitScript(cookies);
  await page.goto("/");
  const h1 = page.locator("h1").first();
  await expect(h1).toBeVisible();
  const style = await h1.evaluate((el) => {
    const s = getComputedStyle(el);
    return { family: s.fontFamily, weight: s.fontWeight, tracking: s.letterSpacing, size: parseFloat(s.fontSize) };
  });
  expect(style.family).toMatch(/newsreader/i);
  expect(style.family).not.toMatch(/bricolage/i);
  expect(style.weight).toBe("300");
  expect(parseFloat(style.tracking)).toBeCloseTo(-0.01 * style.size, 0);
  const faces = await page.evaluate(() => [...document.fonts].map((f) => f.family));
  expect(faces.join(" ")).not.toMatch(/bricolage/i);
  await page.screenshot({ caret: "initial", path: `tmp/shots/h1-home-${testInfo.project.name}.png` });
});

test("detail: Newsreader title and price, tabular numbers, square radii", async ({ page }, testInfo) => {
  await page.addInitScript(cookies);
  await page.goto(COAT);
  await page.locator("[data-ready]").waitFor();
  const title = page.locator("[data-pdp-title]");
  await expect(title).toHaveCSS("font-family", /newsreader/i);
  const price = page.getByTestId("pdp-price");
  await expect(price).toHaveCSS("font-variant-numeric", /tabular-nums/);
  await expect(price).toHaveCSS("font-family", /newsreader/i);
  const radii = await page.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    return [cs.getPropertyValue("--radius-photo").trim(), cs.getPropertyValue("--radius-control").trim(), cs.getPropertyValue("--radius-sheet").trim()];
  });
  expect(radii).toEqual(["0px", "0px", "0px"]);
  await page.screenshot({ caret: "initial", path: `tmp/shots/h1-pdp-${testInfo.project.name}.png` });
});
