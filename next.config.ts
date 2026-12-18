import type { NextConfig } from "next";
import { DEVICE_SIZES, IMAGE_SIZES, QUALITIES } from "./src/config/images";

const SHOP_ORIGIN = "https://656562.myshoptet.com";
/** Browser-side Revelor host (src/config/search.ts REVELOR_FE_URL); only its origin goes to connect-src. */
const REVELOR_ORIGIN = new URL(process.env.NEXT_PUBLIC_REVELOR_URL || "https://search.webotvurcidev.cz").origin;

// Enforced in production (live crawl 14. 12. 2026, desktop + mobile incl. PDP and add to cart: no violations),
// report-only in dev (HMR needs eval). No nonce (a nonce would make every page dynamic and break ISR). Inline scripts are the
// theme script, JSON-LD and the RSC payload, hence 'unsafe-inline'.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https://cdn.myshoptet.com ${SHOP_ORIGIN}`,
  "font-src 'self'",
  `connect-src 'self' ${REVELOR_ORIGIN}`,
  `form-action 'self' ${SHOP_ORIGIN}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
].join("; ");

const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: process.env.NODE_ENV === "production" ? "Content-Security-Policy" : "Content-Security-Policy-Report-Only",
    value: CSP,
  },
  ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Shoptet URLs end with a slash (/obleceni/); keep them identical for SEO.
  trailingSlash: true,
  // The proxy does the trailing-slash 308 itself so the redirect carries X-Robots-Tag (SEC-5A, src/proxy.ts trailingSlashTarget).
  skipTrailingSlashRedirect: true,
  // Fewer static-generation workers keep the Premium REST API (3 connections, 429 bursts) calm during build.
  experimental: { cpus: 3 },
  // View transitions need no flag since Next 16.3 (experimental.viewTransition was removed).
  images: {
    // Pages use the `/img/…webp` route (PERF-6, src/lib/image/edge.ts), which asks for WebP; AVIF stays for direct
    // `/_next/image` requests. Widths and qualities live in src/config/images.ts, the route validates against them.
    formats: ["image/avif", "image/webp"],
    deviceSizes: [...DEVICE_SIZES],
    imageSizes: [...IMAGE_SIZES],
    qualities: [...QUALITIES],
    // Shoptet CDN photos keep their URL per image (a new photo gets a new id): cache optimised
    // copies for 30 days instead of the default 4 h.
    minimumCacheTTL: 2_592_000,
    // No query strings (SEC-5A): every `?x` variant of one photo would be a new optimisation and disk copy.
    // Image URLs from the API are stripped of their `?<version>` suffix (src/lib/domain/image.ts cleanImageSrc).
    remotePatterns: [
      { protocol: "https", hostname: "cdn.myshoptet.com", pathname: "/usr/656562.myshoptet.com/**", search: "" },
      { protocol: "https", hostname: "656562.myshoptet.com", pathname: "/user/**", search: "" },
    ],
    // Local images: only the editorial photos (public/editorial/), no query strings.
    localPatterns: [{ pathname: "/editorial/**", search: "" }],
    // Disk cache cap for shared dev machines (the default takes half of the free space at start).
    maximumDiskCacheSize: 1_000_000_000,
  },
  // Editorial photos have stable names but are not hashed: a week fresh, then served stale while
  // revalidating (the default for public/ is max-age=0, a round trip on every visit).
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      {
        source: "/editorial/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=2592000" }],
      },
    ];
  },
  // Renamed EN journal article (was priced in CZK, now EUR).
  async redirects() {
    return [
      { source: "/en/journal/gifts-under-1000-czk/", destination: "/en/journal/gifts-under-40-eur/", permanent: true },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
