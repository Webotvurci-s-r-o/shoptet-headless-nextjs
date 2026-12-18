import { describe, expect, it } from "vitest";
import { swapLine, type SwapStepResult } from "@/lib/cart/swap";

const ok = (cart: string): SwapStepResult<string> => ({ cart, errors: [] });

function setup(add: SwapStepResult<string> | null, remove: SwapStepResult<string> | null = ok("after-remove")) {
  const calls: string[] = [];
  return {
    calls,
    deps: {
      add: async (v: string, q: number) => {
        calls.push(`add:${v}:${q}`);
        return add;
      },
      remove: async (id: string) => {
        calls.push(`remove:${id}`);
        return remove;
      },
    },
  };
}

describe("swapLine", () => {
  it("adds the new variant in the old quantity first, removes the old line after", async () => {
    const s = setup(ok("after-add"));
    const r = await swapLine(s.deps, "line-1", "var-new", 2);
    expect(s.calls).toEqual(["add:var-new:2", "remove:line-1"]);
    expect(r).toEqual({ cart: "after-remove", added: true, removed: true, error: null });
  });

  it("keeps the old line untouched when the add fails", async () => {
    const s = setup({ cart: "cart", errors: ["Not in stock"] });
    const r = await swapLine(s.deps, "line-1", "var-new", 2);
    expect(s.calls).toEqual(["add:var-new:2"]);
    expect(r.added).toBe(false);
    expect(r.removed).toBe(false);
    expect(r.error).toBe("Not in stock");
  });

  it("treats a thrown/null add as a failure without removing", async () => {
    const s = setup(null);
    const r = await swapLine(s.deps, "line-1", "var-new", 3);
    expect(s.calls).toEqual(["add:var-new:3"]);
    expect(r).toEqual({ cart: null, added: false, removed: false, error: "" });
  });

  it("reports a failed remove after a successful add", async () => {
    const s = setup(ok("after-add"), { cart: "x", errors: ["Boom"] });
    const r = await swapLine(s.deps, "line-1", "var-new", 1);
    expect(r).toEqual({ cart: "after-add", added: true, removed: false, error: "Boom" });
  });

  it("never sends a quantity below 1 or a fraction", async () => {
    const s = setup(ok("a"));
    await swapLine(s.deps, "l", "v", 2.7);
    await swapLine(s.deps, "l", "v", 0);
    expect(s.calls.filter((c) => c.startsWith("add"))).toEqual(["add:v:2", "add:v:1"]);
  });
});
