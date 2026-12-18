import { describe, expect, it } from "vitest";
import { nbsp, nbspHtml } from "@/i18n/typo";

const N = " ";

describe("nbsp", () => {
  it("glues one-letter words to the next word", () => {
    expect(nbsp("Halenka s volánem")).toBe(`Halenka s${N}volánem`);
    expect(nbsp("K nám a v noci")).toBe(`K${N}nám a${N}v${N}noci`);
  });
  it("leaves letters inside words and longer words alone", () => {
    expect(nbsp("Mosazný přívěsek se sklem")).toBe("Mosazný přívěsek se sklem");
    expect(nbsp("Zápisník A5 linkovaný")).toBe("Zápisník A5 linkovaný");
  });
  it("glues a number to its unit and keeps thousands together", () => {
    expect(nbsp("5 490 Kč")).toBe(`5${N}490${N}Kč`);
    expect(nbsp("100 % merino")).toBe(`100${N}% merino`);
    expect(nbsp("Délka 12 cm")).toBe(`Délka 12${N}cm`);
    expect(nbsp("od 1 190–1 490 Kč")).toBe(`od 1${N}190–1${N}490${N}Kč`);
  });
  it("does not glue a unit that is only a word prefix", () => {
    expect(nbsp("12 mincí")).toBe("12 mincí");
    expect(nbsp("3 kusy")).toBe("3 kusy");
  });
  it("skips attributes in HTML", () => {
    expect(nbspHtml('<a href="x a y">Dárek k svatbě</a>')).toBe(`<a href="x a y">Dárek k${N}svatbě</a>`);
  });
});
