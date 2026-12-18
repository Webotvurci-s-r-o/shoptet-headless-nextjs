export interface Image {
  /** Source as delivered by the API (the `detail` rendition). Resize with imageUrl(). */
  src: string;
  alt: string;
  width: number | null;
  height: number | null;
}

export type ImageSize = "orig" | "big" | "detail" | "related";

// https://cdn.myshoptet.com/usr/<shop>/user/<gallery>/<size>/<file>; gallery is `shop` or `categories`.
const CDN_SIZE_RE = /^(https:\/\/cdn\.myshoptet\.com\/usr\/[^/]+\/user\/[^/]+\/)(?:orig|big|detail|related)(\/.+)$/;

/**
 * Image URL without its query string and hash (Shoptet appends a `?<version>` to photo URLs). The image optimizer
 * accepts no query strings (next.config.ts `search: ""`), so each photo has exactly one optimizer URL (SEC-5A).
 */
export function cleanImageSrc(src: string): string {
  const cut = src.search(/[?#]/);
  return cut === -1 ? src : src.slice(0, cut);
}

/** Rewrites a Shoptet CDN image URL to another rendition (query string dropped). Other URLs only lose the query. */
export function imageUrl(src: string, size: ImageSize): string {
  const clean = cleanImageSrc(src);
  const m = CDN_SIZE_RE.exec(clean);
  return m ? `${m[1]}${size}${m[2]}` : clean;
}
