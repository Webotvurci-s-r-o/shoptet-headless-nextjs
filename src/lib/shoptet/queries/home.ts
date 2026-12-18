import { graphql } from "../gql";

// H3: the homepage features (hero, department index, "Materiál zblízka") are plain product cards by indexName; the
// macro photo is derived from the card (cardExtras). Measured with scripts/gql.py: 10 products cost 581 (about 58
// each), the 12 used on the page about 700.
export const HomeFeatureDocument = graphql(`
  query HomeFeature($names: [String!]!) {
    products(input: { indexNames: $names }) {
      ...ProductCardFields
    }
  }
`);

// V5-6: the variant of each product that is in the hero scene (the photo shows one colour), with its real id, price and
// stock, so "Nakoupit scénu" adds exactly what the photo shows. Measured with scripts/gql.py (4 products, up to 4
// variants each): cost 185.
export const HomeSceneDocument = graphql(`
  query HomeScene($names: [String!]!) {
    products(input: { indexNames: $names }) {
      indexName
      variants(input: { page: 1, perPage: 4 }) {
        edges {
          node {
            id
            code
            availability {
              type
              isAvailable
            }
            price {
              current {
                ...MoneyFields
              }
            }
          }
        }
      }
    }
  }
`);
