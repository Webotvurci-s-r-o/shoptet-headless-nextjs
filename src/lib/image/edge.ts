import {
  DEFAULT_QUALITY,
  DEVICE_SIZES,
  EDGE_IMAGE_FORMATS,
  EDGE_IMAGE_PREFIX,
  IMAGE_SIZES,
  IMAGE_SOURCES,
  QUALITIES,
} from "@/config/images";

/**
 * Edge-cacheable image URLs (PERF-6). Cloudflare caches by file extension and does not cache `/_next/image?…`
 * (no extension, DYNAMIC). `/img/<w>/<q>/<source>/<path>.avif|.webp` has one, and the route behind it calls the built-in
 * optimizer, so the same encoder, limits and disk cache are used. Pure functions: used by the client-side
 * next/image loader and by the route.
 */

export type ImageSourceKey = keyof typeof IMAGE_SOURCES;
export type EdgeImageFormat = keyof typeof EDGE_IMAGE_FORMATS;

export interface EdgeImageRequest {
  width: number;
  quality: number;
  format: EdgeImageFormat;
  source: ImageSourceKey;
  /** Path under the source base, as in the original URL (percent-encoding kept). */
  path: string;
  /** Original image URL (absolute for remote sources, `/editorial/…` for local). */
  src: string;
}

const WIDTHS: ReadonlySet<number> = new Set([...DEVICE_SIZES, ...IMAGE_SIZES]);
const QUALITY_SET: ReadonlySet<number> = new Set(QUALITIES);
const SOURCE_KEYS = Object.keys(IMAGE_SOURCES) as ImageSourceKey[];
/** One path segment: URL-safe characters or a percent escape; must not start with a dot (no `.`, `..`, dotfiles). */
const SEGMENT = /^(?!\.)(?:[A-Za-z0-9._~()+,!*'-]|%[0-9A-Fa-f]{2})+$/;
/** Encoded slash, backslash or dot would let a segment turn into `/` or `..` after decoding. */
const ENCODED_SEPARATOR = /%(?:2f|5c|2e|00)/i;
const SOURCE_FILE = /\.(?:jpe?g|png|webp|avif|gif)$/i;
const MAX_PATH = 400;

/** Closest configured quality (next/image passes 75 when unset; the route accepts only `QUALITIES`). */
export function snapQuality(quality: number | undefined): number {
  const q = quality ?? DEFAULT_QUALITY;
  return QUALITIES.reduce((best: number, cur) => (Math.abs(cur - q) < Math.abs(best - q) ? cur : best), QUALITIES[0]);
}

/** Splits an image URL into its source key and the path under it, or null when it is not from an allowed source. */
export function splitImageSrc(src: string): { source: ImageSourceKey; path: string } | null {
  for (const source of SOURCE_KEYS) {
    const { base } = IMAGE_SOURCES[source];
    if (src.startsWith(base)) {
      const path = src.slice(base.length);
      return validPath(path) ? { source, path } : null;
    }
  }
  return null;
}

function validPath(path: string): boolean {
  if (!path || path.length > MAX_PATH || ENCODED_SEPARATOR.test(path) || !SOURCE_FILE.test(path)) return false;
  return path.split("/").every((s) => SEGMENT.test(s));
}

/**
 * next/image loader: `/img/<w>/<q>/<source>/<path>.<format>` (WebP by default). Sources outside `IMAGE_SOURCES`
 * (and SVGs) fall back to the built-in optimizer URL, which applies its own patterns.
 */
export function edgeImageLoader(
  { src, width, quality }: { src: string; width: number; quality?: number },
  format: EdgeImageFormat = "webp",
): string {
  const q = snapQuality(quality);
  const split = splitImageSrc(src);
  if (!split) {
    if (src.toLowerCase().endsWith(".svg")) return src;
    return `/_next/image?url=${encodeURIComponent(src)}&w=${width}&q=${q}`;
  }
  return `${EDGE_IMAGE_PREFIX}${width}/${q}/${split.source}/${split.path}.${format}`;
}

/**
 * Parses and validates a route pathname. Only widths and qualities from next.config.ts, only the configured
 * sources, only image files, no traversal or encoded separators; anything else is null (400).
 */
export function parseEdgeImagePath(pathname: string): EdgeImageRequest | null {
  if (!pathname.startsWith(EDGE_IMAGE_PREFIX)) return null;
  const m = /^([1-9][0-9]{0,3})\/([1-9][0-9]?|100)\/([a-z]+)\/(.+)\.(avif|webp)$/.exec(pathname.slice(EDGE_IMAGE_PREFIX.length));
  if (!m) return null;
  const width = Number(m[1]);
  const quality = Number(m[2]);
  const source = m[3] as ImageSourceKey;
  const path = m[4]!;
  const format = m[5] as EdgeImageFormat;
  if (!WIDTHS.has(width) || !QUALITY_SET.has(quality) || !SOURCE_KEYS.includes(source) || !validPath(path)) return null;
  return { width, quality, format, source, path, src: `${IMAGE_SOURCES[source].base}${path}` };
}

/** Optimizer URL (`/_next/image?…`) for a validated request; the route fetches it from its own server. */
export function optimizerPath({ src, width, quality }: EdgeImageRequest): string {
  return `/_next/image?url=${encodeURIComponent(src)}&w=${width}&q=${quality}`;
}

/** Browser and CDN cache policy of a successful response. */
export function edgeCacheControl(source: ImageSourceKey): string {
  return IMAGE_SOURCES[source].immutable
    ? "public, max-age=31536000, immutable"
    : "public, max-age=604800, stale-while-revalidate=2592000";
}
