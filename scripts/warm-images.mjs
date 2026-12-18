// Warms the Next image optimiser (through the `/img/…avif|webp` route, PERF-6) after a deploy: crawls the shop from the home page and requests
// optimised images, so the first real visitor does not wait for an on-demand encode
// (cold category/PDP LCP 3.2 s in Lighthouse mobile, warm 1.4–1.6 s; PERF-5: 7 of 11 card photos
// on a mobile category were cold, 300–470 ms each, because only preloaded images were warmed).
//   node scripts/warm-images.mjs http://localhost:3100 [maxPages=200] [--all] [--dry]
// Default: preloaded (priority / LCP) images in all srcset widths.
// --all: every <img> srcset entry on every crawled page (cards, galleries, thumbnails). Already cached
//        images answer in a few ms, so a re-run after a deploy only pays for new photos.
// --dry: only count the URLs.
const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith("--")));
const [baseArg, pagesArg] = args.filter((a) => !a.startsWith("--"));
const base = (baseArg ?? "http://localhost:3000").replace(/\/$/, "");
const maxPages = Number(pagesArg ?? 200);
const all = flags.has("--all");
const ACCEPT = "image/avif,image/webp,image/*";
const CONCURRENCY = 4;

const seen = new Set(["/"]);
const queue = ["/"];
const images = new Set();
const preloaded = new Set();
const decode = (s) => s.replaceAll("&amp;", "&");
const fromSet = (set) => set.split(", ").map((e) => decode(e.trim().split(" ")[0]));

while (queue.length) {
  const path = queue.shift();
  const res = await fetch(base + path).catch(() => null);
  if (!res?.ok || !res.headers.get("content-type")?.includes("text/html")) continue;
  const html = await res.text();
  for (const [, attrs] of html.matchAll(/<link([^>]*rel="preload"[^>]*as="image"[^>]*)>/g)) {
    const set = /imageSrcSet="([^"]+)"/i.exec(attrs)?.[1];
    const href = /href="([^"]+)"/.exec(attrs)?.[1];
    for (const u of set ? fromSet(set) : href ? [decode(href)] : []) {
      // The LCP preload is the AVIF set (PERF-6); warm its WebP fallback too.
      for (const v of u.endsWith(".avif") ? [u, u.replace(/\.avif$/, ".webp")] : [u]) {
        images.add(v);
        preloaded.add(v);
      }
    }
  }
  if (all) {
    // `<picture>`: browsers with AVIF (most) take the `<source>`; the WebP `<img>` set is only the fallback,
    // warmed for `/_next/image` fallbacks (no `<source>`) and the preloads above.
    for (const [, set] of html.matchAll(/<source[^>]*?srcSet="([^"]+)"/gi)) for (const u of fromSet(set)) images.add(u);
    for (const [, set] of html.matchAll(/<img[^>]*?srcSet="([^"]+)"/gi)) {
      for (const u of fromSet(set)) if (!u.startsWith("/img/")) images.add(u);
    }
  }
  for (const [, href] of html.matchAll(/href="(\/[a-z0-9-]+\/(?:[a-z0-9-]+\/)?)"/g)) {
    if (!seen.has(href) && seen.size < maxPages) {
      seen.add(href);
      queue.push(href);
    }
  }
}

// --all skips 1920+ widths (only 2x desktop heroes ask for them; those are preloaded and warmed anyway).
const MAX_W = 1200;
// Pages use `/img/<w>/<q>/<source>/<path>.webp` (PERF-6); `/_next/image?…&w=` is the fallback for other sources.
const widthOf = (u) =>
  u.startsWith("/img/") ? Number(u.split("/")[2]) : Number(new URLSearchParams(u.split("?")[1]).get("w"));
const isImage = (u) => u.startsWith("/img/") || u.startsWith("/_next/image");
const list = [...images].filter((u) => isImage(u) && (!all || widthOf(u) <= MAX_W || preloaded.has(u)));
if (flags.has("--dry")) {
  console.log(`pages ${seen.size}, images ${list.length} (dry run)`);
  process.exit(0);
}

const started = Date.now();
let ok = 0;
let miss = 0;
let next = 0;
async function worker() {
  while (next < list.length) {
    const u = list[next++];
    const r = await fetch(base + u, { headers: { Accept: ACCEPT } }).catch(() => null);
    if (!r?.ok) continue;
    await r.arrayBuffer();
    ok += 1;
    if (r.headers.get("x-nextjs-cache") !== "HIT") miss += 1;
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
console.log(`pages ${seen.size}, images ${list.length}, warmed ${ok} (${miss} encoded now) in ${Math.round((Date.now() - started) / 1000)} s`);
