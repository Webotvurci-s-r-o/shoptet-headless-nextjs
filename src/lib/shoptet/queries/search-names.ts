import type { TypedDocumentNode } from "@graphql-typed-document-node/core";
import { parse } from "graphql";
import { graphql } from "../gql";

// Names and the lowest price, for the search index (the REST lists used for routing are Czech and carry no price).
// Measured with scripts/gql.py (3 indexNames, with priceRange.min.amount, EUR): cost 70 (the floor), the whole catalog
// (about 100 products) stays in the low hundreds.
export const SearchNamesDocument = graphql(`
  query SearchNames($indexNames: [String!]!) {
    products(input: { indexNames: $indexNames }) {
      indexName
      name
      priceRange {
        min {
          amount
        }
      }
    }
  }
`);

export type CategoryNamesResult = Record<string, { name: string } | null>;

const SAFE_INDEX_NAME = /^[a-z0-9-]+$/;

/** Alias of a category field ("stul-a-kuchyne" → "c_stul_a_kuchyne"). */
export function categoryNameAlias(indexName: string): string {
  return `c_${indexName.replace(/[^A-Za-z0-9_]/g, "_")}`;
}

/**
 * Category names in the request language. Aliases are built at runtime (the category list comes from the route index).
 * Measured with scripts/gql.py: 3 categories cost 70 (the floor), about 20 categories stay in the same range.
 */
export function buildCategoryNamesQuery(indexNames: readonly string[]): TypedDocumentNode<CategoryNamesResult, Record<string, never>> {
  const fields = indexNames.map((n) => {
    if (!SAFE_INDEX_NAME.test(n)) throw new Error(`Unsafe indexName: ${n}`);
    return `${categoryNameAlias(n)}: category(input: { indexName: "${n}" }) { name }`;
  });
  return parse(`query CategoryNames { ${fields.join("\n")} }`) as unknown as TypedDocumentNode<CategoryNamesResult, Record<string, never>>;
}
