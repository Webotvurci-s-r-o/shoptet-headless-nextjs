import { graphql } from "../gql";

// Cards for one page of search results (same fields as the category listing).
// Measured with scripts/gql.py (2 indexNames): cost 159, about 80 per card (about 1 600 for perPage 20).
export const SearchCardsDocument = graphql(`
  query SearchCards($indexNames: [String!]!) {
    products(input: { indexNames: $indexNames }) {
      ...ProductCardFields
    }
  }
`);

// Lean variant for the suggest dropdown: name, url, image and the lowest price only.
// Measured with scripts/gql.py (3 indexNames, one unknown): cost 70, about 23 per product (6 products about 140).
// With the first variant's discount (strikethrough price): 1 product cost 70 (measured 2026-12-12).
export const SuggestProductsDocument = graphql(`
  query SuggestProducts($indexNames: [String!]!) {
    products(input: { indexNames: $indexNames }) {
      name
      indexName
      url
      image {
        ...ImageFields
      }
      priceRange {
        min {
          ...MoneyFields
        }
      }
      variants(input: { page: 1, perPage: 1 }) {
        edges {
          node {
            price {
              current {
                ...MoneyFields
              }
              discount {
                from {
                  ...MoneyFields
                }
              }
            }
          }
        }
      }
    }
  }
`);

// Real id, code, photo and own stock of a product's variants, only for hits the query narrows to one variant
// (colour or exact code). Measured with scripts/gql.py (2 products, up to 10 variants each, with availability): cost 245.
export const SearchVariantsDocument = graphql(`
  query SearchVariants($indexNames: [String!]!) {
    products(input: { indexNames: $indexNames }) {
      indexName
      variants(input: { page: 1, perPage: 10 }) {
        edges {
          node {
            id
            code
            image {
              ...ImageFields
            }
            availability {
              type
              label
            }
          }
        }
      }
    }
  }
`);
