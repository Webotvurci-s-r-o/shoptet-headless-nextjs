import type { MetadataRoute } from "next";
import { ROBOTS_DISALLOW, absoluteUrl } from "@/config/site";
import { accessCodeFrom, demoNoindexFrom } from "@/lib/access/gate";

// Read per request: the access gate (DEMO_ACCESS_CODE, DEMO_NOINDEX) are runtime settings.
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  // Gated demo: nothing may be indexed.
  if (accessCodeFrom(process.env)) return { rules: { userAgent: "*", disallow: "/" } };
  // Public but not indexed: crawling stays allowed so crawlers see the noindex header; no sitemap.
  if (demoNoindexFrom(process.env)) return { rules: { userAgent: "*", allow: "/", disallow: [...ROBOTS_DISALLOW] } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: [...ROBOTS_DISALLOW] },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
