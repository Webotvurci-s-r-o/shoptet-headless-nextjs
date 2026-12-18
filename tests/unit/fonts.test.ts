import { readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Self-hosted cuts from scripts/fonts.py. Budget guards against shipping the full variable font again
// (Google's latin + latin-ext pair of one display family was 185 kB).
const FONTS = [
  ["src/fonts/newsreader-display.woff2", 52],
  ["src/fonts/newsreader-italic.woff2", 35],
  ["src/fonts/archivo-text.woff2", 60],
] as const;

describe("web fonts", () => {
  it.each(FONTS)("%s is a woff2 within %i kB", (path, maxKB) => {
    expect(readFileSync(path).subarray(0, 4).toString("latin1")).toBe("wOF2");
    expect(statSync(path).size / 1024).toBeLessThan(maxKB);
  });

  it("layout loads exactly these files", () => {
    const layout = readFileSync("src/app/[locale]/layout.tsx", "utf8");
    for (const [path] of FONTS) expect(layout).toContain(`"../../fonts/${path.split("/").pop()}"`);
  });
});
