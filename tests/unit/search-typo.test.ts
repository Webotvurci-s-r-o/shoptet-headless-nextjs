import { describe, expect, it } from "vitest";
import { createLocalEngine } from "@/lib/search/local-index";

const doc = (id: string, name: string) => ({ id, name, brand: "", category: "", text: "", path: `/${id}/` });
const engine = createLocalEngine({
  products: [doc("svetr", "Vlněný svetr"), doc("kabat", "Dlouhý kabát"), doc("hrnek", "Keramický hrnek"), doc("lampa", "Stolní lampa")],
  categories: [],
  builtAt: "t",
});
const ids = (q: string) => engine.searchProducts(q).map((h) => h.id);

describe("Czech typo tolerance (one edit, tokens of 4+ characters)", () => {
  it("transposition: svert -> svetr", () => expect(ids("svert")).toContain("svetr"));
  it("transposition: kabta -> kabát", () => expect(ids("kabta")).toContain("kabat"));
  it("deletion: hrnk -> hrnek", () => expect(ids("hrnk")).toContain("hrnek"));
  it("substitution: lampe -> lampa", () => expect(ids("lampe")).toContain("lampa"));
  it("insertion: svettr -> svetr", () => expect(ids("svettr")).toContain("svetr"));
  it("does not match unrelated words", () => expect(ids("zebra")).toEqual([]));
});
