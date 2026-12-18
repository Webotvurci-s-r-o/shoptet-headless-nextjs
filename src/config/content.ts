import type { World } from "@/config/catalog";

/** Information pages rendered as an FAQ accordion (h3 = question). */
export const FAQ_PAGES: readonly string[] = ["caste-dotazy", "faq"];

/** Custom block layout of an information page (by `indexName`); other pages get the plain text layout. */
export type PageTemplate = "about" | "shipping" | "faq" | "contact" | "legal" | "plain";

export interface PageConfig {
  template: PageTemplate;
  /** Editorial scene (src/content/editorial.ts) in the small window of the header. */
  scene: string;
  world: World;
}

export const PAGE_CONFIG: Readonly<Record<string, PageConfig>> = {
  "o-nas": { template: "about", scene: "about", world: "home" },
  "doprava-a-platba": { template: "shipping", scene: "corner-table-wide", world: "table" },
  "caste-dotazy": { template: "faq", scene: "corner-reading-wide", world: "home" },
  kontakty: { template: "contact", scene: "corner-desk-wide", world: "desk" },
  "vraceni-a-reklamace": { template: "plain", scene: "corner-reading-wide", world: "home" },
  // English pages (Shoptet /en/) have their own indexName.
  "about-us": { template: "about", scene: "about", world: "home" },
  "shipping-and-payment": { template: "shipping", scene: "corner-table-wide", world: "table" },
  faq: { template: "faq", scene: "corner-reading-wide", world: "home" },
  contact: { template: "contact", scene: "corner-desk-wide", world: "desk" },
  "contact-us": { template: "contact", scene: "corner-desk-wide", world: "desk" },
  "returns-and-complaints": { template: "plain", scene: "corner-reading-wide", world: "home" },
  "terms-and-conditions": { template: "legal", scene: "about", world: "acc" },
  "privacy-policy": { template: "legal", scene: "about", world: "acc" },
  "obchodni-podminky": { template: "legal", scene: "about", world: "acc" },
  "podminky-ochrany-osobnich-udaju": { template: "legal", scene: "about", world: "acc" },
  cookies: { template: "legal", scene: "about", world: "acc" },
};

/** Czech page indexName (REST route index is Czech) -> the indexName Shoptet uses under X-Language: en. Verified 12. 12. 2026. */
export const PAGE_INDEX_EN: Readonly<Record<string, string>> = {
  "o-nas": "about-us",
  "doprava-a-platba": "shipping-and-payment",
  "caste-dotazy": "faq",
  kontakty: "contact",
  "vraceni-a-reklamace": "returns-and-complaints",
  "obchodni-podminky": "terms-and-conditions",
  "podminky-ochrany-osobnich-udaju": "privacy-policy",
  "velikostni-tabulka": "size-guide",
  "pece-o-materialy": "material-care",
};

/** English indexName -> Czech one (route index is Czech). `contact-us` is a menu alias of the contact page. */
export const PAGE_INDEX_FROM_EN: Readonly<Record<string, string>> = {
  ...Object.fromEntries(Object.entries(PAGE_INDEX_EN).map(([cs, en]) => [en, cs])),
  "contact-us": "kontakty",
};

export const DEFAULT_PAGE_CONFIG: PageConfig = { template: "plain", scene: "about", world: "acc" };

/** Scenes between the sections of "O nás": after the 1st and the 3rd h2 section. */
export const ABOUT_SCENES: readonly string[] = ["corner-reading-wide", "corner-table-wide"];

/** Brands shown as a row on "O nás" (0 = all the shop offers, up to this many). */
export const ABOUT_BRANDS_MAX = 9;

/** Blog section indexName per locale (Czech `denik-vylohy`, English `journal`). */
/** URL word of a blog list page per locale (`strana-2`, `page-2`). */
export const PAGE_WORD = { cs: "strana", en: "page" } as const;
export const BLOG_INDEX = { cs: "denik-vylohy", en: "journal" } as const;

/** Czech article indexName -> its English one (each language is its own article entity in Shoptet). */
export const ARTICLE_INDEX_EN: Readonly<Record<string, string>> = {
  "jak-vybrat-merino": "how-to-choose-merino",
  "rucni-nebo-lita-keramika": "handmade-vs-cast-ceramics",
  "pracovni-kout-doma": "home-office-corner",
  "pece-o-len": "caring-for-linen",
  "darky-do-1000-kc": "gifts-under-40-eur",
  "pribeh-znacky-oliva-works": "story-of-oliva-works",
  "vlastni-eshop-nad-shoptetem": "your-own-storefront-on-shoptet",
  "jak-jsme-postavili-headless-demo": "how-we-built-the-headless-demo",
};

export const ARTICLE_INDEX_FROM_EN: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(ARTICLE_INDEX_EN).map(([cs, en]) => [en, cs]),
);
