import { describe, expect, it } from "vitest";
import { freshData, staleData, type SuggestState } from "@/components/search/suggest-state";
import type { Suggestions } from "@/lib/search/types";

const data = { products: [], categories: [], totalCount: 0 } as unknown as Suggestions;
const ok = (q: string): SuggestState => ({ kind: "ok", q, data });

describe("suggest state", () => {
  it("serves only a response for the exact current term", () => {
    expect(freshData(ok("len"), "len")).toBe(data);
    expect(freshData(ok("len"), "lampa")).toBeNull();
    expect(staleData(ok("len"), "lampa")).toBe(data);
    expect(staleData(ok("len"), "len")).toBeNull();
  });
  it("has nothing in loading, idle or error", () => {
    for (const s of [{ kind: "idle" }, { kind: "loading" }, { kind: "error" }] as SuggestState[]) {
      expect(freshData(s, "x")).toBeNull();
      expect(staleData(s, "x")).toBeNull();
    }
  });
});
