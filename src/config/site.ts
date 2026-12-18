/** Public origin of the site (no trailing slash). Not a secret; used for canonical, sitemap and JSON-LD. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");

/** Absolute URL of a site path ("/a/b/") or an already absolute URL. */
export function absoluteUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return `${SITE_URL}${pathOrUrl.startsWith("/") ? "" : "/"}${pathOrUrl}`;
}

/** Paths crawlers must not visit. Single source for robots.ts. */
export const ROBOTS_DISALLOW: readonly string[] = ["/kosik/", "/checkout/", "/oblibene/", "/api/", "/e2e-add", "/vyhledavani", "/filtered/"];
