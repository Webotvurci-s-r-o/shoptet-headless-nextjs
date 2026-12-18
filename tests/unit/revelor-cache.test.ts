import { afterEach, describe, expect, it, vi } from "vitest";
import { revelorSearch } from "@/lib/search/revelor-client";

describe("revelorSearch data cache", () => {
  afterEach(() => vi.unstubAllGlobals());

  async function initOf(q: string): Promise<RequestInit> {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await revelorSearch({ q, page: 1, pageSize: 5, lang: "cs" } as Parameters<typeof revelorSearch>[0]);
    return (fetchMock.mock.calls[0] as unknown as [unknown, RequestInit])[1];
  }

  it("free text is fetched without the Next data cache", async () => {
    expect((await initOf("len")).cache).toBe("no-store");
  });
  it("an empty query (category scope) keeps the 60 s cache", async () => {
    const init = await initOf("  ");
    expect(init.cache).toBeUndefined();
    expect((init as { next?: { revalidate?: number } }).next?.revalidate).toBe(60);
  });
});
