import { expect, test } from "@playwright/test";

/** U5: hero tag fits its name, empty states differ, one-time lamp hint. Screenshots in tmp/review-u5/. */

const COOKIES = () => localStorage.setItem("vt-cookies", JSON.stringify({ choice: "all", until: Date.now() + 864e5 }));

test("empty states show different products and headings", async ({ page }, testInfo) => {
  await page.addInitScript(COOKIES);
  const seen: Record<string, { paths: string[]; heading: string }> = {};
  for (const [key, url] of [
    ["cart", "/kosik/"],
    ["notFound", "/tahle-stranka-neexistuje-u5/"],
    ["search", "/vyhledavani/?q=xqzvjw"],
  ] as const) {
    await page.goto(url);
    const box = page.getByTestId("empty-tips");
    await expect(box.getByRole("link")).toHaveCount(3);
    const paths = await box.getByRole("link").evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
    seen[key] = { paths, heading: (await box.locator("h2").textContent()) ?? "" };
    await box.scrollIntoViewIfNeeded();
    await page.screenshot({ caret: "initial", path: `tmp/review-u5/empty-${key}-${testInfo.project.name}.png` });
  }
  const keys = Object.keys(seen);
  for (const a of keys) {
    for (const b of keys) {
      if (a >= b) continue;
      expect(seen[a]!.heading).not.toBe(seen[b]!.heading);
      expect(seen[a]!.paths.join()).not.toBe(seen[b]!.paths.join());
    }
  }
});
