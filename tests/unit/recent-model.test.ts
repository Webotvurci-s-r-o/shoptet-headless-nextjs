import { describe, expect, it } from "vitest";
import { parseRecent, remembered, serializeRecent } from "@/lib/favorites/recent-model";

describe("recent model", () => {
  it("reads legacy slugs and full objects", () => {
    expect(parseRecent('["a","b"]')).toEqual([{ slug: "a" }, { slug: "b" }]);
    expect(parseRecent('[{"key":"lampa","name":"x","price":"1 Kč"}]')).toEqual([{ slug: "lampa" }]);
  });
  it("round-trips variants, plain strings without one", () => {
    const list = [{ slug: "mug", variant: "NAD-02-ENAMEL" }, { slug: "lamp" }];
    const raw = serializeRecent(list);
    expect(JSON.parse(raw)).toEqual([{ s: "mug", v: "NAD-02-ENAMEL" }, "lamp"]);
    expect(parseRecent(raw)).toEqual(list);
  });
  it("drops garbage, bad ids and duplicates", () => {
    expect(parseRecent("nope")).toEqual([]);
    expect(parseRecent('[{"s":"a","v":"bad id!"},"a","BAD SLUG"]')).toEqual([{ slug: "a" }]);
  });
  it("remembered moves the product first and replaces its variant", () => {
    const list = [{ slug: "a", variant: "1" }, { slug: "b", variant: "2" }];
    expect(remembered(list, "b", "3")).toEqual([{ slug: "b", variant: "3" }, { slug: "a", variant: "1" }]);
    expect(remembered(list, "b", null)).toEqual([{ slug: "b" }, { slug: "a", variant: "1" }]);
  });
});
