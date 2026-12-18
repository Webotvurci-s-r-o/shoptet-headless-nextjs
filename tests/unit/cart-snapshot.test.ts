import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const target = new EventTarget();

async function load() {
  vi.resetModules();
  return import("@/components/cart/snapshot");
}

describe("cart snapshot (PERF-7: one cart read per page view)", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn(async () => Response.json({ count: 3, lines: [{ variantId: "v1", quantity: 3 }] }));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("addEventListener", target.addEventListener.bind(target));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("shares one GET between the bag and the product detail", async () => {
    const { loadCartSnapshot } = await load();
    const [a, b] = await Promise.all([loadCartSnapshot(), loadCartSnapshot()]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(a).toEqual({ count: 3, lines: [{ variantId: "v1", quantity: 3 }] });
    expect(b).toBe(a);
  });

  it("follows cart mutations without another request", async () => {
    const { loadCartSnapshot } = await load();
    const { CART_STATE_EVENT } = await import("@/components/cart/events");
    await loadCartSnapshot();
    target.dispatchEvent(new CustomEvent(CART_STATE_EVENT, { detail: { itemCount: 5, lines: [{ variantId: "v2", quantity: 5 }] } }));
    expect(await loadCartSnapshot()).toEqual({ count: 5, lines: [{ variantId: "v2", quantity: 5 }] });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reads again after 30 s and falls back to an empty cart on failure", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { loadCartSnapshot } = await load();
    await loadCartSnapshot();
    vi.setSystemTime(Date.now() + 31_000);
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    expect(await loadCartSnapshot()).toEqual({ count: 0, lines: [] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("tolerates the old response shape (count only)", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ count: 2 }));
    const { loadCartSnapshot } = await load();
    expect(await loadCartSnapshot()).toEqual({ count: 2, lines: [] });
  });
});
