import { describe, expect, it } from "vitest";
import { pickPartners, relevanceTo, type Piece } from "@/lib/domain/complements";

const p = (code: string, world: string, defaultCategory: string): Piece => ({ code, world, defaultCategory });
const catalog: Piece[] = [
  p("PSA-05", "desk", "psaci-potreby"),
  p("PSA-06", "desk", "psaci-potreby"),
  p("PSA-07", "desk", "psaci-potreby"),
  p("PSA-02", "desk", "psaci-potreby"),
  p("ZAP-01", "desk", "zapisniky-a-papir"),
  p("BUN-01", "wear", "bundy-a-kabaty"),
  p("BUN-07", "wear", "bundy-a-kabaty"),
  p("TRK-05", "wear", "trika-a-kosile"),
  p("SVE-01", "wear", "svetry-a-mikiny"),
  p("SAT-03", "acc", "satky-a-cepice"),
  p("SAT-05", "acc", "satky-a-cepice"),
  p("SPE-03", "acc", "sperky-a-hodinky"),
  p("NAD-02", "table", "nadobi"),
  p("KUC-07", "table", "kuchynske-pomucky"),
  p("KUC-08", "table", "kuchynske-pomucky"),
  p("NAD-01", "table", "nadobi"),
  p("TEX-02", "home", "bytovy-textil"),
];
const byCode = (c: string) => catalog.find((x) => x.code === c)!;

describe("pickPartners", () => {
  it("gives a lamp only desk pieces, never clothing", () => {
    const picks = pickPartners(byCode("PSA-05"), catalog, { limit: 8 });
    expect(picks.length).toBeGreaterThan(0);
    for (const x of picks) expect(byCode(x.code).world).toBe("desk");
    expect(picks.map((x) => x.code).slice(0, 3)).toEqual(["PSA-06", "ZAP-01", "PSA-07"]); // hand-picked partners first
    expect(picks.map((x) => x.code)).not.toContain("PSA-05");
  });

  it("gives a coat accessories first, then more wear, no table or desk pieces", () => {
    const picks = pickPartners(byCode("BUN-01"), catalog, { limit: 8 });
    expect(picks.slice(0, 2).map((x) => x.code)).toEqual(["SAT-03", "SAT-05"]);
    const worlds = new Set(picks.map((x) => byCode(x.code).world));
    expect([...worlds].every((w) => w === "wear" || w === "acc")).toBe(true);
  });

  it("gives a sweater no tableware", () => {
    const picks = pickPartners(byCode("SVE-01"), catalog, { limit: 8 });
    expect(picks.map((x) => byCode(x.code).world)).not.toContain("table");
    expect(picks[0]?.source).toBe("complement");
  });

  it("gives a mug a teapot and coasters", () => {
    const picks = pickPartners(byCode("NAD-02"), catalog, { limit: 3 });
    expect(picks.map((x) => x.code)).toEqual(["KUC-07", "KUC-08", "NAD-01"]);
  });

  it("puts scene mates first and curated pairs before them", () => {
    const picks = pickPartners(byCode("PSA-05"), catalog, { limit: 3, curated: ["PSA-02"], corners: [["PSA-05", "ZAP-01", "PSA-07"]] });
    expect(picks).toEqual([
      { code: "PSA-02", source: "curated" },
      { code: "ZAP-01", source: "corner" },
      { code: "PSA-07", source: "corner" },
    ]);
  });

  it("falls back to the same subcategory, then the department, when no pairs exist", () => {
    const small = [p("A-1", "home", "bytovy-textil"), p("A-2", "home", "bytovy-textil"), p("B-1", "home", "ostatni"), p("X-1", "wear", "trika-a-kosile")];
    const picks = pickPartners(small[0]!, small, { limit: 5 });
    expect(picks).toEqual([
      { code: "A-2", source: "category" },
      { code: "B-1", source: "department" },
    ]);
  });

  it("skips excluded codes (already in the cart)", () => {
    const picks = pickPartners(byCode("PSA-05"), catalog, { limit: 8, exclude: new Set(["PSA-06"]) });
    expect(picks.map((x) => x.code)).not.toContain("PSA-06");
  });
});

describe("relevanceTo", () => {
  it("rejects unrelated departments", () => {
    expect(relevanceTo(byCode("TRK-05"), [byCode("PSA-05")])).toBeNull();
    expect(relevanceTo(byCode("SPE-03"), [byCode("PSA-05")])).toBeNull();
    expect(relevanceTo(byCode("KUC-07"), [byCode("SVE-01")])).toBeNull();
  });
  it("accepts scarf and gloves for a coat, ranks hand-picked partners first", () => {
    expect(relevanceTo(byCode("SAT-03"), [byCode("BUN-01")])).toBe(0);
    expect(relevanceTo(byCode("SAT-05"), [byCode("BUN-07")])).toBe(1);
  });
  it("takes the best match over all cart items", () => {
    expect(relevanceTo(byCode("ZAP-01"), [byCode("SVE-01"), byCode("PSA-05")])).toBe(0);
  });
});
