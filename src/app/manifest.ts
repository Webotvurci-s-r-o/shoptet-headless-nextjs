import type { MetadataRoute } from "next";
import { getDictFor } from "@/i18n";
import { DEFAULT_LOCALE } from "@/i18n/locale";

// One manifest for the whole site: the default locale.
const cs = getDictFor(DEFAULT_LOCALE);

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: cs.layout.brand,
    short_name: cs.layout.brand,
    description: cs.home.heroLead,
    lang: "cs",
    start_url: "/",
    display: "standalone",
    background_color: "#16173a",
    theme_color: "#16173a",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
