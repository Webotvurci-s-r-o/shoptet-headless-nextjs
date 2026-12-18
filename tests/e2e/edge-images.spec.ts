import { expect, test, type Page } from "@playwright/test";

// PERF-6: images are served from `/img/<w>/<q>/<source>/<path>.avif|.webp` (Cloudflare caches by extension):
// `<picture>` with an AVIF source and a WebP `<img>`, the LCP preload carries the AVIF set, and the route rejects
// anything outside next.config.ts.
const PAGES = ["/", "/odevy/", "/tasky-a-batohy/mestsky-batoh/"];

async function imageReport(page: Page) {
  return page.evaluate(() => {
    const imgs = [...document.querySelectorAll<HTMLImageElement>("img[srcset]")];
    const preloads = [...document.querySelectorAll<HTMLLinkElement>('link[rel="preload"][as="image"]')];
    return {
      srcsets: imgs.map((i) => i.getAttribute("srcset") ?? ""),
      avifSets: imgs.map((i) => i.parentElement?.querySelector('source[type="image/avif"]')?.getAttribute("srcset") ?? ""),
      preloads: preloads.map((l) => l.getAttribute("imagesrcset") ?? l.getAttribute("href") ?? ""),
      inDom: [...document.querySelectorAll("img[srcset], picture source[srcset]")].flatMap((e) =>
        (e.getAttribute("srcset") ?? "").split(", ").map((c) => c.split(" ")[0]),
      ),
      broken: imgs.filter((i) => i.complete && i.naturalWidth === 0 && i.loading !== "lazy").map((i) => i.currentSrc),
      loadedFromEdge: imgs.filter((i) => i.complete && i.naturalWidth > 0 && i.currentSrc.includes("/img/")).length,
    };
  });
}

for (const path of PAGES) {
  test(`images on ${path} use the edge route and load`, async ({ page }) => {
    const failed: string[] = [];
    const requested: string[] = [];
    page.on("response", (r) => {
      if (!r.url().includes("/img/")) return;
      requested.push(new URL(r.url()).pathname);
      if (r.status() !== 200) failed.push(`${r.status()} ${r.url()}`);
    });
    await page.goto(path);
    await page.waitForLoadState("load");
    const report = await imageReport(page);
    expect(report.srcsets.length).toBeGreaterThan(0);
    for (const set of report.srcsets) expect(set).toMatch(/^\/img\/\d+\/\d+\/(cdn|shop|editorial)\/.+\.webp \d+w/);
    expect(report.preloads.length).toBeGreaterThan(0);
    for (const set of report.avifSets) expect(set).toMatch(/^\/img\/\d+\/\d+\/(cdn|shop|editorial)\/.+\.avif \d+w/);
    expect(report.preloads.some((p) => p.includes(".avif "))).toBe(true);
    expect(report.loadedFromEdge).toBeGreaterThan(0);
    expect(report.broken).toEqual([]);
    expect(failed).toEqual([]);
    // Only this page's images: no LCP preloads leaking in from prefetched routes.
    expect(requested.filter((u) => !report.inDom.includes(u))).toEqual([]);
  });
}

test("route answers WebP with cache headers and rejects foreign parameters", async ({ request }) => {
  const html = await (await request.get("/")).text();
  const first = /\/img\/640\/75\/[a-z]+\/[^" ,]+\.webp(?= \d+w)/.exec(html)?.[0];
  expect(first).toBeTruthy();
  if (!first) return;
  for (const [url, type] of [[first, "image/webp"], [first.replace(/\.webp$/, ".avif"), "image/avif"]] as const) {
    // The format follows the extension, whatever the browser accepts.
    const ok = await request.get(url, { headers: { Accept: "image/png" } });
    expect(ok.status()).toBe(200);
    expect(ok.headers()["content-type"]).toBe(type);
    expect(ok.headers()["cache-control"]).toMatch(/^public, max-age=\d+/);
    expect(ok.headers()["vary"] ?? "").not.toMatch(/accept/i);
  }

  for (const bad of [
    first.replace("/640/", "/641/"),
    first.replace("/75/", "/90/"),
    "/img/640/75/evil/x.jpg.webp",
    "/img/640/75/cdn/user%2F..%2Fx.jpg.webp",
    `${first}?x=1`,
  ]) {
    const r = await request.get(bad, { maxRedirects: 0 });
    expect(r.status(), bad).toBe(400);
    expect(r.headers()["cache-control"]).toBe("no-store");
  }
});
