import "server-only";
import { DEFAULT_LOCALE } from "@/config/locales";
import { CATALOG_WHITELIST } from "@/config/catalog";
import { FOCUS_CANDIDATES, TABLE_FEATURES, featureNames } from "@/config/home";
import { FLAG_IDS } from "@/config/showcase";
import { REVALIDATE, categoryTag, productTag } from "@/lib/cache/tags";
import { getBlogSection } from "@/lib/content/server";
import { getProductStoryByName, type Lang } from "@/lib/content/product-story";
import type { ArticleSummary } from "@/lib/domain/content";
import { interleave } from "@/lib/domain/home";
import type { ProductCard } from "@/lib/domain/product";
import { headlessQuery } from "@/lib/shoptet/headless";
import { mapProductCard } from "@/lib/shoptet/mappers/product";
import { CategoryProductsDocument } from "@/lib/shoptet/queries/catalog";
import { HomeFeatureDocument, HomeSceneDocument } from "@/lib/shoptet/queries/home";
import { HOME_SCENE, mobileX } from "@/content/home-scene";
import { mapMoney } from "@/lib/shoptet/mappers/common";
import type { Money } from "@/lib/domain/money";

export const BLOG_SECTION = "denik-vylohy"; // Czech name; getBlogSection maps it per locale

/** "Materiál zblízka": one product with its macro, the sentence that picks it, composition and care. */
export interface MaterialFocusData {
  product: ProductCard;
  /** The next candidate that is ready, shown beside the product as the second card. */
  related: ProductCard | null;
  pick: string;
  care: string | null;
  materials: Array<{ name: string; pct: number | null }>;
}

/** A thing in the hero scene with the variant the photo shows (real id, price and stock from the API). */
export interface SceneItemData {
  product: ProductCard;
  variantId: string;
  price: Money;
  available: boolean;
  x: number;
  y: number;
  /** Hotspot x in the mobile crop; null = outside the crop (no hotspot on a phone). */
  mx: number | null;
}

export interface HomeData {
  scene: SceneItemData[];
  /** Feature products by indexName (hero, department index, focus candidates). */
  features: Record<string, ProductCard>;
  focus: MaterialFocusData | null;
  /** The mug and the carafe beside the table scene. */
  table: ProductCard[];
  fresh: ProductCard[];
  sale: ProductCard[];
  posts: ArticleSummary[];
}

/** Flagged products of one department; a failure only empties that department's share. */
async function flagged(indexName: string, flag: string, perPage: number, locale: string): Promise<ProductCard[]> {
  try {
    const { filteredCategoryProducts: r } = await headlessQuery(
      CategoryProductsDocument,
      { indexName, page: 1, perPage, flags: [flag], inStock: true },
      { lang: locale === DEFAULT_LOCALE ? undefined : locale, tags: [categoryTag(indexName)], revalidate: REVALIDATE.catalog },
    );
    return r ? r.edges.map((e) => mapProductCard(e.node, locale)) : [];
  } catch (err) {
    console.warn(`[home] ${indexName} flag ${flag} failed:`, err instanceof Error ? err.message : err);
    return [];
  }
}

/** Day number (UTC), so the focus product changes daily and every regeneration of the same day agrees. */
function dayNumber(now: Date): number {
  return Math.floor(now.getTime() / 86_400_000);
}

/** The product of the day among the candidates that have a macro, a `pick` sentence and a care note. */
export function chooseFocus(features: Record<string, ProductCard>, lang: Lang, now: Date = new Date()): MaterialFocusData | null {
  const ready: MaterialFocusData[] = [];
  for (const name of FOCUS_CANDIDATES) {
    const product = features[name];
    const story = product ? getProductStoryByName(product.name, lang) : null;
    if (product?.macro && story?.pick) ready.push({ product, related: null, pick: story.pick, care: story.careNote, materials: story.materials });
  }
  if (!ready.length) return null;
  const at = dayNumber(now) % ready.length;
  const chosen = ready[at];
  if (!chosen) return null;
  return { ...chosen, related: ready.length > 1 ? (ready[(at + 1) % ready.length]?.product ?? null) : null };
}

/**
 * Everything below the layout, cached in the fetch cache (ISR, tags per category/product/section).
 * Measured with scripts/gql.py on a cold cache:
 * - HomeFeature (13 product cards for the scene, table mosaic and focus): about 760 (V5-7: +1 card, the carafe)
 * - CategoryProducts flag "new", 2 per department: about 150 × 5 = 750
 * - CategoryProducts flag "sale", 2 per department: 125 × 5 = 625
 * - blog section (3 articles of page 1): about 150
 * Together about 2 260, with the layout (640) about 3 100 per regeneration, 0 on a cache hit.
 */
export async function getHomeData(locale: string = DEFAULT_LOCALE): Promise<HomeData> {
  const names = featureNames();
  const lang: Lang = locale === "en" ? "en" : "cs";

  const showcase = headlessQuery(
    HomeFeatureDocument,
    { names },
    { lang: locale === DEFAULT_LOCALE ? undefined : locale, tags: names.map(productTag), revalidate: REVALIDATE.catalog },
  ).catch((err: unknown) => {
    console.warn("[home] features failed:", err instanceof Error ? err.message : err);
    return null;
  });

  const sceneNames = HOME_SCENE.items.map((i) => i.indexName);
  const sceneVariants = headlessQuery(
    HomeSceneDocument,
    { names: sceneNames },
    { lang: locale === DEFAULT_LOCALE ? undefined : locale, tags: sceneNames.map(productTag), revalidate: REVALIDATE.catalog },
  ).catch((err: unknown) => {
    console.warn("[home] scene failed:", err instanceof Error ? err.message : err);
    return null;
  });

  const blog = getBlogSection(BLOG_SECTION, 1, locale).catch((err: unknown) => {
    console.warn("[home] blog failed:", err instanceof Error ? err.message : err);
    return null;
  });

  const [show, sceneData, freshLists, saleLists, section] = await Promise.all([
    showcase,
    sceneVariants,
    Promise.all(CATALOG_WHITELIST.map((d) => flagged(d, FLAG_IDS.new, 2, locale))),
    Promise.all(CATALOG_WHITELIST.map((d) => flagged(d, FLAG_IDS.sale, 2, locale))),
    blog,
  ]);

  const features: Record<string, ProductCard> = {};
  for (const p of show?.products ?? []) features[p.indexName] = mapProductCard(p, locale);

  const scene: SceneItemData[] = [];
  for (const item of HOME_SCENE.items) {
    const product = features[item.indexName];
    const node = sceneData?.products
      .find((p) => p.indexName === item.indexName)
      ?.variants.edges.map((e) => e.node)
      .find((v) => v.code === item.variantCode);
    if (!product || !node) continue;
    scene.push({
      product,
      variantId: node.id,
      price: mapMoney(node.price.current),
      available: node.availability?.isAvailable ?? false,
      x: item.x,
      y: item.y,
      mx: mobileX(HOME_SCENE, item.x),
    });
  }

  const byId = (p: ProductCard) => p.id;
  const fresh = interleave(freshLists, 8, byId);
  const taken = new Set(fresh.map(byId));
  // Only products with a documented discount (strikethrough price) belong under "sale".
  const sale = interleave(saleLists.map((l) => l.filter((p) => !taken.has(p.id) && p.originalPrice)), 4, byId);

  const table = TABLE_FEATURES.flatMap((n) => (features[n] ? [features[n]] : []));
  return { scene, features, focus: chooseFocus(features, lang), table, fresh, sale, posts: section?.list.articles.slice(0, 3) ?? [] };
}
