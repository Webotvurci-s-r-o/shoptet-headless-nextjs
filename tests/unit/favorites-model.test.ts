import { describe, expect, it } from "vitest";
import { parseFavorites, serializeFavorites, toggled } from "@/components/favorites/model";

describe("favorites model", () => {
  it("reads legacy slug strings", () => {
    expect(parseFavorites('["a","b"]')).toEqual([{ slug: "a" }, { slug: "b" }]);
  });
  it("round-trips variants and writes variant-less entries as plain strings", () => {
    const list = [{ slug: "a", variant: "v1", label: "Kobaltová" }, { slug: "b" }];
    const raw = serializeFavorites(list);
    expect(JSON.parse(raw)).toEqual([{ s: "a", v: "v1", l: "Kobaltová" }, "b"]);
    expect(parseFavorites(raw)).toEqual(list);
  });
  it("survives garbage and drops bad variant ids and duplicates", () => {
    expect(parseFavorites("nope")).toEqual([]);
    expect(parseFavorites('{"a":1}')).toEqual([]);
    expect(parseFavorites('[1,null,{"s":"a","v":"bad id!"},"a"]')).toEqual([{ slug: "a" }]);
  });
  it("toggles: add, remove, and re-pick another variant keeps one entry", () => {
    let list = toggled([], { slug: "a", variant: "v1" });
    expect(list).toEqual([{ slug: "a", variant: "v1" }]);
    list = toggled(list, { slug: "a", variant: "v2", label: "Černá" });
    expect(list).toEqual([{ slug: "a", variant: "v2", label: "Černá" }]);
    list = toggled(list, { slug: "a", variant: "v2", label: "Černá" });
    expect(list).toEqual([]);
  });
  it("card heart (no variant) removes a saved product", () => {
    expect(toggled([{ slug: "a", variant: "v1" }], { slug: "a" })).toEqual([]);
  });
});
