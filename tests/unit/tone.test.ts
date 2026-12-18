import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PRODUCT_TONES, SCENE_PRODUCTS, SCENE_TONES, toneOfCode, toneOfScene } from "@/config/tones";
import { editorialImages } from "@/content/editorial";
import { cardExtras } from "@/lib/content/card-extras";
import { TONES, TONE_CLASSES, TONE_VARS, isTone, toneClasses } from "@/lib/domain/tone";

const css = readFileSync("src/app/globals.css", "utf8");

/** Value of a CSS custom property inside one block (":root {" or ".dark {"). */
function varIn(block: string, name: string): string | undefined {
  const start = css.indexOf(`\n${block} {`);
  const end = css.indexOf("\n}", start);
  const body = css.slice(start, end);
  return new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`).exec(body)?.[1];
}
/** Dark mode overrides only some variables; the rest comes from :root. */
function resolve(mode: ":root" | ".dark", name: string): string {
  const v = (mode === ".dark" ? varIn(".dark", name) : undefined) ?? varIn(":root", name);
  if (!v) throw new Error(`missing ${name}`);
  return v;
}
function luminance(hex: string): number {
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r = 0, g = 0, b = 0] = ch.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

describe("tone lookup", () => {
  it("maps a product code and its variant codes", () => {
    expect(toneOfCode("TEX-02")).toBe("ochre");
    expect(toneOfCode("tex-01-ter")).toBe("brick");
  });
  it("falls back to neutral (undefined) for unknown or empty codes", () => {
    expect(toneOfCode("XXX-99")).toBeUndefined();
    expect(toneOfCode(null)).toBeUndefined();
    expect(toneOfScene("nope")).toBeUndefined();
    expect(toneClasses(undefined)).toBe(TONE_CLASSES.neutral);
    expect(toneClasses("wine")).toBe("bg-tone-wine text-on-wine");
  });
  it("only uses known tones", () => {
    for (const t of [...Object.values(PRODUCT_TONES), ...Object.values(SCENE_TONES)]) expect(isTone(t)).toBe(true);
    expect(isTone("pink")).toBe(false);
  });
  it("every product in every scene has a tone, every scene has one", () => {
    const scenes = new Map<string, readonly string[]>();
    for (const i of editorialImages) if (i.products?.length) scenes.set(i.id, i.products);
    for (const [id, codes] of Object.entries(SCENE_PRODUCTS)) scenes.set(id, codes);
    expect(scenes.size).toBeGreaterThanOrEqual(5);
    for (const [id, codes] of scenes) {
      expect(toneOfScene(id), `scene ${id}`).toBeDefined();
      for (const c of codes) expect(toneOfCode(c), `${id}: ${c}`).toBeDefined();
    }
  });
});

describe("cardExtras tone", () => {
  it("is passed through for a tuned product and absent for others", () => {
    expect(cardExtras("Vlněná deka", null, "cs").tone).toBe("ochre");
    expect(cardExtras("Žebrované tílko", null, "cs").tone).toBeUndefined();
    expect(cardExtras("Neznámý produkt", null, "cs").tone).toBeUndefined();
  });
});

describe("tone contrast (AA, 4.5:1) in light and dark mode", () => {
  for (const mode of [":root", ".dark"] as const) {
    for (const tone of [...TONES, "neutral"] as const) {
      it(`${tone} ${mode}`, () => {
        const { bg, fg } = TONE_VARS[tone];
        expect(contrast(resolve(mode, bg), resolve(mode, fg))).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});
