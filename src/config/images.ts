/**
 * Image optimisation settings shared by next.config.ts (`images`), the edge-cacheable image route
 * (`/img/<w>/<q>/<source>/<path>.avif|.webp`, src/app/img) and its next/image loader (PERF-6).
 * Plain constants without imports: next.config.ts loads this file directly.
 */

/** Next defaults, listed so the route accepts exactly the widths next/image puts into `srcset`. */
export const DEVICE_SIZES = [640, 750, 828, 1080, 1200, 1920, 2048, 3840] as const;
export const IMAGE_SIZES = [32, 48, 64, 96, 128, 256, 384] as const;
/** 55 is for the large homepage macro (texture, hides compression); everything else stays at the default 75. */
export const QUALITIES = [55, 75] as const;
export const DEFAULT_QUALITY = 75;

/** URL prefix of the edge-cacheable image route. */
export const EDGE_IMAGE_PREFIX = "/img/";
/**
 * Output formats of the route, fixed by the URL extension (no `Accept` negotiation): Cloudflare caches both
 * `.avif` and `.webp` by default ("Default cached file extensions"). Pages offer AVIF with a WebP fallback.
 */
export const EDGE_IMAGE_FORMATS = { avif: "image/avif", webp: "image/webp" } as const;

/**
 * Image sources by short URL key. Each origin + path prefix matches one entry of `images.remotePatterns` /
 * `images.localPatterns`; the route can only build URLs under these prefixes (no host in the URL, no SSRF).
 * `immutable`: Shoptet gives a new photo a new file name; editorial files keep their names, so they revalidate.
 */
export const IMAGE_SOURCES = {
  cdn: { base: "https://cdn.myshoptet.com/usr/656562.myshoptet.com/", immutable: true },
  shop: { base: "https://656562.myshoptet.com/user/", immutable: true },
  editorial: { base: "/editorial/", immutable: false },
} as const;
