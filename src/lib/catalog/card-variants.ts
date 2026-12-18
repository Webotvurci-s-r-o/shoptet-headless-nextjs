import "server-only";
import { unstable_cache } from "next/cache";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@/config/locales";
import { REVALIDATE, productTag } from "@/lib/cache/tags";
import type { VariantOption } from "@/lib/domain/product";
import { variantLabel } from "@/lib/domain/variant-select";
import { headlessQuery } from "@/lib/shoptet/headless";
import { CardVariantsDocument } from "@/lib/shoptet/queries/catalog";
import { localizeVariantName, localizeVariantOptions } from "@/lib/shoptet/mappers/localize";
import { getVariantParameters } from "@/lib/shoptet/variant-parameters";

export type CardVariantKind = "size" | "color" | "other";

export interface CardVariantChip {
  /** Headless variant id (goes straight into the cart). */
  id: string;
  label: string;
  available: boolean;
  /** CSS hex of a color parameter (from REST variant parameters), otherwise null. */
  color: string | null;
}

export interface CardVariants {
  kind: CardVariantKind;
  chips: CardVariantChip[];
}

function kindOf(options: VariantOption[][]): CardVariantKind {
  const first = options[0];
  if (!first || first.length !== 1 || !first[0]) return "other";
  const o = first[0];
  if (o.color || /barva|colou?r/i.test(o.code)) return "color";
  if (/velikost|size/i.test(o.code)) return "size";
  return "other";
}

/** REST is `no-store`; parameters (axis names) are an enrichment, so a failure falls back to variant names. */
const cachedOptions = (indexName: string, code: string) =>
  unstable_cache(async () => [...(await getVariantParameters(code)).entries()], ["card-variant-params-v1", code], {
    tags: [productTag(indexName)],
    revalidate: REVALIDATE.catalog,
  })();

/** Variants of one product for the card chips. Headless ~72–150 points per call, loaded only when a card is opened. */
export async function getCardVariants(indexName: string, locale: string): Promise<CardVariants | null> {
  const lang = ENABLED_LOCALES.includes(locale) ? locale : DEFAULT_LOCALE;
  const { products } = await headlessQuery(
    CardVariantsDocument,
    { indexName },
    { lang: lang === DEFAULT_LOCALE ? undefined : lang, tags: [productTag(indexName)], revalidate: REVALIDATE.catalog },
  );
  const product = products[0];
  if (!product) return null;
  const variants = product.variants.edges.map((e) => e.node);
  const code = variants.find((v) => v.code)?.code;
  let params = new Map<string, VariantOption[]>();
  if (code) {
    try {
      params = new Map(await cachedOptions(indexName, code));
    } catch {
      params = new Map();
    }
  }
  const options = variants.map((v) => localizeVariantOptions((v.code ? params.get(v.code) : undefined) ?? [], lang));
  const complete = options.every((o) => o.length > 0);
  return {
    kind: complete ? kindOf(options) : "other",
    chips: variants.map((v, i) => ({
      id: v.id,
      label: complete ? (options[i] ?? []).map((o) => o.value).join(" / ") : variantLabel({ ...v, name: localizeVariantName(v.name, lang) }, localizeVariantName(product.name, lang)),
      available: v.availability?.isAvailable ?? false,
      color: complete && kindOf(options) === "color" ? ((options[i] ?? [])[0]?.color ?? null) : null,
    })),
  };
}
