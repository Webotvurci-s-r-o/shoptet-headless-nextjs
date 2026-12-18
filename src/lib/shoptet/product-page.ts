import "server-only";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { DEFAULT_LOCALE } from "@/config/locales";
import { worldOf, type World } from "@/config/catalog";
import { REVALIDATE, productTag } from "@/lib/cache/tags";
import {
  catalogGuid,
  catalogStoryIndex,
  getProductStory,
  mapStory,
  pairingCodes,
  resolveShots,
  type Lang,
  type ProductStory,
  type Shot,
} from "@/lib/content/product-story";
import type { Pairing, PairingScene } from "@/lib/domain/pairing";
import type { ProductDetail, VariantOption } from "@/lib/domain/product";
import { getRevelorPicks } from "@/lib/search/recommend";
import { getRouteIndex } from "@/lib/routing/server";
import { editorialImages } from "@/content/editorial";
import { headlessQuery } from "./headless";
import { mapPairingProduct } from "./mappers/pairing";
import { attachVariantOptions, mapProductDetail } from "./mappers/product";
import { ProductDetailDocument, ProductPairingsDocument } from "./queries/catalog";
import { getVariantParameters } from "./variant-parameters";

export interface ProductPageData {
  product: ProductDetail;
  story: ProductStory | null;
  shots: Shot[];
  world: World | undefined;
  pairings: Pairing[];
  /** Editorial corner scene that contains this product (or its world), the lead tile of "Complete the look". */
  scene: PairingScene | null;
}

// REST runs with `no-store`; the cache keeps the page static and is purged with the product tag.
function cachedVariantOptions(indexName: string, code: string): Promise<Array<[string, VariantOption[]]>> {
  return unstable_cache(async () => [...(await getVariantParameters(code)).entries()], ["variant-params-v1", code], {
    tags: [productTag(indexName)],
    revalidate: REVALIDATE.catalog,
  })();
}

/**
 * Variant parameters are an enrichment (colour hex, axis names): when REST is rate limited
 * (429 during a parallel build) the page still renders with axes derived from variant names.
 */
async function variantOptionsOrNone(indexName: string, code: string): Promise<Array<[string, VariantOption[]]>> {
  try {
    return await cachedVariantOptions(indexName, code);
  } catch (e) {
    console.warn(`[pdp] variant parameters unavailable for ${code}: ${e instanceof Error ? e.message : String(e)}`);
    return [];
  }
}

const MAX_PAIRINGS = 3;
const MAX_PAIRING_CANDIDATES = 4;

/** Product codes of each editorial scene (a "corner"): things photographed together belong together. */
function editorialCorners(): string[][] {
  return editorialImages.flatMap((i) => (i.group === "corner" && i.format === "wide" && i.products ? [i.products] : []));
}

async function loadPairings(story: ProductStory, locale: string, lang: Lang): Promise<Pairing[]> {
  const index = catalogStoryIndex();
  const picks = pairingCodes(story, index, 8, editorialCorners());
  // Revelor goes first as soon as its index answers; until then the local rules decide.
  const recommended = await getRevelorPicks("product_detail", { productGuid: catalogGuid(story.code), lang: locale });
  if (!picks.length && !recommended.length) return [];
  const routes = Object.values((await getRouteIndex(locale)).routes);
  const byGuid = new Map(routes.flatMap((r) => (r.type === "product" && r.guid ? [[r.guid, r.indexName] as const] : [])));
  const local = picks.flatMap((p) => {
    const guid = catalogGuid(p.code);
    const indexName = guid ? byGuid.get(guid) : undefined;
    return indexName ? [{ ...p, indexName }] : [];
  });
  const fromRevelor = recommended.map((indexName) => ({ code: "", reason: null, source: "revelor" as const, indexName }));
  const seen = new Set<string>();
  // Revelor leads with its best pick; the local rules (corner, department) keep the rest on topic, so a coat still gets accessories.
  const wanted = [...fromRevelor.slice(0, 1), ...local, ...fromRevelor.slice(1)].filter((w) => !seen.has(w.indexName) && seen.add(w.indexName)).slice(0, MAX_PAIRING_CANDIDATES); // spare candidates cover products outside the route index and sold-out ones
  if (!wanted.length) return [];
  const { products } = await headlessQuery(
    ProductPairingsDocument,
    { indexNames: wanted.map((w) => w.indexName) },
    {
      lang: locale === DEFAULT_LOCALE ? undefined : locale,
      tags: wanted.map((w) => productTag(w.indexName)),
      revalidate: REVALIDATE.catalog,
    },
  );
  return wanted.flatMap((w) => {
    const api = products.find((p) => p.indexName === w.indexName);
    if (!api) return [];
    const raw = w.code ? index.find([w.code]) : null;
    const reason = w.reason ?? (raw ? mapStory(raw, lang).highlight?.text ?? null : null);
    const product = mapPairingProduct(api, locale);
    // Sold out (no orderable variant) never completes a look.
    return product.variants.some((v) => v.available) ? [{ product, reason, source: w.source, world: raw?.world ?? null }] : [];
  }).slice(0, MAX_PAIRINGS);
}

const WORLD_CORNER: Partial<Record<World, string>> = { desk: "desk", table: "table", home: "reading" };

function sceneFor(code: string | undefined, world: World | undefined): PairingScene | null {
  const corners = editorialImages.filter((i) => i.group === "corner" && i.format === "wide");
  const hit = (code ? corners.find((i) => i.products?.includes(code)) : undefined) ?? corners.find((i) => world && i.corner === WORLD_CORNER[world]);
  return hit ? { src: hit.src, width: hit.width, height: hit.height, alt: hit.alt } : null;
}

/** Everything the product page renders. Headless detail ~570 points + pairings (4 candidates) ~540 points. */
export const getProductPage = cache(async (indexName: string, locale: string): Promise<ProductPageData | null> => {
  const lang: Lang = locale === "en" ? "en" : "cs";
  const { product: api } = await headlessQuery(
    ProductDetailDocument,
    { indexName, variantPage: 1 },
    {
      lang: locale === DEFAULT_LOCALE ? undefined : locale,
      tags: [productTag(indexName)],
      revalidate: REVALIDATE.catalog,
    },
  );
  const mapped = mapProductDetail(api, locale);
  if (!mapped) return null;

  const firstCode = mapped.variants.find((v) => v.code)?.code;
  const product =
    mapped.hasVariants && firstCode
      ? { ...mapped, variants: attachVariantOptions(mapped.variants, new Map(await variantOptionsOrNone(indexName, firstCode)), locale) }
      : mapped;

  const story = getProductStory(product.variants.map((v) => v.code), lang);
  const world = story?.world ?? worldOf(product.breadcrumbs[0]?.slug);
  const pairings = story ? await loadPairings(story, locale, lang).catch(() => []) : [];

  return { product, story, shots: resolveShots(product.images, story, product.name), world, pairings, scene: pairings.length ? sceneFor(story?.code, world) : null };
});
