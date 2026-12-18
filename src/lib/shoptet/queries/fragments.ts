import { graphql } from "../gql";

// Shared fragments. Cost is counted per query that uses them (see catalog.ts, cart.ts).

export const MoneyFragmentDoc = graphql(`
  fragment MoneyFields on Money {
    amount
    currencyCode
  }
`);

export const ImageFragmentDoc = graphql(`
  fragment ImageFields on Image {
    src
    description
    width
    height
  }
`);

// Product card, kept lean on purpose (measured on `odevy`, 20 products): `flags` is the expensive part
// (about 11 points per card for `id`, +10 for each further field), so only `id` + `name` are selected, no
// `brand`, no image description. The first variant supplies the strikethrough price (discount.from)
// and the variant id for quick add of products without variants. `ratingSummary` (average + count) adds
// about 2.5 points per card (odevy, 20 cards: 70 -> 121 for the name+ratingSummary probe).
export const ProductCardFragmentDoc = graphql(`
  fragment ProductCardFields on Product {
    id
    name
    indexName
    url
    hasVariants
    isOrderable
    image {
      src
      width
      height
    }
    flags {
      id
      name
    }
    priceRange {
      min {
        ...MoneyFields
      }
      max {
        ...MoneyFields
      }
    }
    earliestAvailability {
      type
      label
      isAvailable
    }
    ratingSummary {
      averageRating
      voteCount
    }
    variants(input: { page: 1, perPage: 1 }) {
      edges {
        node {
          id
          price {
            current {
              ...MoneyFields
            }
            discount {
              from {
                ...MoneyFields
              }
              inPercent
            }
          }
        }
      }
    }
  }
`);
