import type { TypedDocumentNode } from "@graphql-typed-document-node/core";
import { parse } from "graphql";

/**
 * Department stats for the header: one featured product per department and product counts
 * for departments and their subcategories. Built at runtime because the list of categories
 * comes from the whitelist and the menu (aliases cannot be static).
 * Measured with scripts/gql.py: 5 departments + 16 subcategories cost about 95 (counts ~1 each,
 * featured product ~14 each), ~700 ms.
 * The featured product also carries its first variant's discount (search sheet strikethrough price):
 * measured 2026-12-12, no extra cost (70 for one featured field with and without it).
 * Megamenu extras per department (3 newest "new"-flag products + brand filter values): about 75 each,
 * so ~375 more for 5 departments (measured for "odevy": 76 for brands + 3 products).
 */
export interface StatsFeaturedNode {
  name: string;
  url: string;
  image: { src: string; description: string | null; width: number | null; height: number | null } | null;
  priceRange: { min: { amount: unknown; currencyCode: string } };
  /** Only on the department's featured product (first variant, for the strikethrough price). */
  variants?: {
    edges: Array<{
      node: {
        price: {
          current: { amount: unknown; currencyCode: string };
          discount: { from: { amount: unknown; currencyCode: string } } | null;
        };
      };
    }>;
  };
}

export interface StatsEntry {
  pageInfo: { totalCount: number };
  edges?: Array<{ node: StatsFeaturedNode }>;
  filters?: { brands?: { values: Array<{ id: string; label: string; productCount: number }> } | null } | null;
}

export type DepartmentStatsResult = Record<string, StatsEntry | null>;

/** GraphQL alias for an indexName ("stul-a-kuchyne" → "c_stul_a_kuchyne"). */
export function statsAlias(indexName: string): string {
  return `c_${indexName.replace(/[^A-Za-z0-9_]/g, "_")}`;
}

/** Alias of the "newest products" field of a department. */
export function newAlias(indexName: string): string {
  return `n_${indexName.replace(/[^A-Za-z0-9_]/g, "_")}`;
}

/** Shoptet flag id of "Novinka". */
const NEW_FLAG_ID = "2";

const SAFE_INDEX_NAME = /^[a-z0-9-]+$/;

export function buildDepartmentStatsQuery(
  departments: readonly string[],
  subcategories: readonly string[],
): TypedDocumentNode<DepartmentStatsResult, Record<string, never>> {
  const field = (indexName: string, featured: boolean) => {
    if (!SAFE_INDEX_NAME.test(indexName)) throw new Error(`Unsafe indexName: ${indexName}`);
    const edges = featured ? " edges { node { ...FeaturedWithSale } } filters { brands { values { id label productCount } } }" : "";
    return `${statsAlias(indexName)}: filteredCategoryProducts(input: { indexName: "${indexName}", page: 1, perPage: 1 }) { pageInfo { totalCount }${edges} }`;
  };
  const newest = (indexName: string) =>
    `${newAlias(indexName)}: filteredCategoryProducts(input: { indexName: "${indexName}", page: 1, perPage: 3, flags: ["${NEW_FLAG_ID}"] }) { pageInfo { totalCount } edges { node { ...Featured } } }`;
  const fields = [
    ...departments.map((d) => field(d, true)),
    ...departments.map(newest),
    ...subcategories.filter((s) => !departments.includes(s)).map((s) => field(s, false)),
  ];
  const source = `
    fragment Featured on Product {
      name url
      image { src description width height }
      priceRange { min { amount currencyCode } }
    }
    fragment FeaturedWithSale on Product {
      name url
      image { src description width height }
      priceRange { min { amount currencyCode } }
      variants(input: { page: 1, perPage: 1 }) { edges { node { price { current { amount currencyCode } discount { from { amount currencyCode } } } } } }
    }
    query DepartmentStats { ${fields.join("\n")} }`;
  return parse(source) as unknown as TypedDocumentNode<DepartmentStatsResult, Record<string, never>>;
}
