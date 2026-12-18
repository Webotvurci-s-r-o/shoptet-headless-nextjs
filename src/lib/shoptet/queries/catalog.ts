import { graphql } from "../gql";

// Measured with scripts/gql.py (odevy, perPage 20): cost 1 241, about 62 per card (see ProductCardFields:
// lean flags, no brand). The first-variant lookup (strikethrough price, quick-add id) is about 13 of it.
export const CategoryProductsDocument = graphql(`
  query CategoryProducts(
    $indexName: String!
    $page: Int!
    $perPage: Int!
    $sortBy: String
    $minPrice: Decimal
    $maxPrice: Decimal
    $parametricFilters: [ParametricFilterInput!]
    $flags: [ID!]
    $brands: [ID!]
    $inStock: Boolean
  ) {
    filteredCategoryProducts(
      input: {
        indexName: $indexName
        page: $page
        perPage: $perPage
        sortBy: $sortBy
        minPrice: $minPrice
        maxPrice: $maxPrice
        parametricFilters: $parametricFilters
        flags: $flags
        brands: $brands
        inStock: $inStock
      }
    ) {
      pageInfo {
        hasNextPage
        page
        totalPages
        totalCount
      }
      edges {
        node {
          ...ProductCardFields
        }
      }
    }
  }
`);

// Measured with scripts/gql.py (odevy, perPage 1): cost 671 (filters dominate, products are not selected).
// Trimmed on purpose: no group labels/ids (the UI has its own), no value `type`/`image` (a swatch is
// a value with `color`), no `selectedRange` (the selection comes from the URL). Full shape cost 893.
// Together with CategoryProducts (1 241 for 20 cards) a category page costs about 1 910.
// Separate from the listing on purpose; cached per category and selection.
export const CategoryFiltersDocument = graphql(`
  query CategoryFilters(
    $indexName: String!
    $minPrice: Decimal
    $maxPrice: Decimal
    $parametricFilters: [ParametricFilterInput!]
    $flags: [ID!]
    $brands: [ID!]
    $inStock: Boolean
  ) {
    filteredCategoryProducts(
      input: {
        indexName: $indexName
        page: 1
        perPage: 1
        minPrice: $minPrice
        maxPrice: $maxPrice
        parametricFilters: $parametricFilters
        flags: $flags
        brands: $brands
        inStock: $inStock
      }
    ) {
      sortOptions {
        code
        label
        isSelected
      }
      filters {
        price {
          range {
            min {
              ...MoneyFields
            }
            max {
              ...MoneyFields
            }
          }
        }
        inStock {
          values {
            id
            label
            productCount
            isSelected
          }
        }
        flags {
          values {
            id
            label
            productCount
            isSelected
          }
        }
        brands {
          values {
            id
            label
            productCount
            isSelected
          }
        }
        parametric {
          code
          label
          values {
            id
            label
            productCount
            isSelected
            color
          }
        }
      }
    }
  }
`);

// Measured with scripts/gql.py (obleceni, 3 subcategories): cost 70.
export const CategoryDocument = graphql(`
  query Category($indexName: String!) {
    category(input: { indexName: $indexName }) {
      id
      name
      indexName
      description
      secondDescription
      image
      metaTitle
      metaDescription
      canonicalLinkUrl
      subcategories {
        name
        indexName
        image
      }
      breadcrumbs {
        name
        indexName
      }
    }
  }
`);

// Measured with scripts/gql.py (mestsky-batoh, 3 variants, incl. star counts, 3 ratings and price without VAT):
// cost 568; nike-the-next with 2 variants was 506, up to 10 variants about 1 600.
// The 10 is the API maximum per page; more variants need another page (pageInfo.hasNextPage).
export const ProductDetailDocument = graphql(`
  query ProductDetail($indexName: String!, $variantPage: Int!) {
    product(input: { indexName: $indexName }) {
      id
      name
      indexName
      url
      description
      shortDescription
      metaTitle
      metaDescription
      hasVariants
      isOrderable
      brand {
        name
        indexName
      }
      defaultCategory {
        name
        indexName
        breadcrumbs {
          name
          indexName
        }
      }
      image {
        ...ImageFields
      }
      images {
        ...ImageFields
      }
      flags {
        id
        code
        name
        color
      }
      earliestAvailability {
        type
        label
        isAvailable
        deliveryTime
        stockAmount
        unit
        color
      }
      priceRange {
        min {
          ...MoneyFields
        }
        max {
          ...MoneyFields
        }
      }
      ratingSummary {
        averageRating
        voteCount
        star1
        star2
        star3
        star4
        star5
      }
      ratings(input: { page: 1, perPage: 3 }) {
        edges {
          node {
            id
            fullName
            description
            score
            createdAt
          }
        }
      }
      descriptiveParameters {
        id
        label
        value
      }
      variants(input: { page: $variantPage, perPage: 10 }) {
        pageInfo {
          hasNextPage
          totalCount
        }
        edges {
          node {
            id
            name
            unit
            code
            image {
              ...ImageFields
            }
            price {
              current {
                ...MoneyFields
              }
              currentWithoutVat {
                ...MoneyFields
              }
              discount {
                from {
                  ...MoneyFields
                }
                inPercent
              }
            }
            availability {
              type
              label
              isAvailable
              stockAmount
              unit
              color
            }
            orderableAmount {
              min
              max
            }
          }
        }
      }
    }
  }
`);

// Compact products for "Complete the look" (by indexName, up to 3).
// Measured with scripts/gql.py (3 products, 1–4 variants each): cost 403.
export const ProductPairingsDocument = graphql(`
  query ProductPairings($indexNames: [String!]!) {
    products(input: { indexNames: $indexNames }) {
      id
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
      variants(input: { page: 1, perPage: 10 }) {
        edges {
          node {
            id
            name
            price {
              current {
                ...MoneyFields
              }
            }
            availability {
              type
              label
              isAvailable
            }
          }
        }
      }
    }
  }
`);

// Lazy variants of one product for the card quick-add chips (not part of the listing, which would cost points
// for every card). Measured with scripts/gql.py (mestsky-batoh, 3 variants): cost 72; 10 variants about 150.
export const CardVariantsDocument = graphql(`
  query CardVariants($indexName: String!) {
    products(input: { indexNames: [$indexName] }) {
      id
      name
      variants(input: { page: 1, perPage: 10 }) {
        edges {
          node {
            id
            code
            name
            availability {
              isAvailable
            }
          }
        }
      }
    }
  }
`);

// Stock of the filtered size for the cards of one listing page (only run while exactly one size is filtered).
// Variant name ends with the size label ("Lněná košile XS"), so only name + id + isAvailable are selected.
// Measured with scripts/gql.py (trika-a-kosile, 7 products, id + name + isAvailable): cost 435, about 62 per card,
// so 20 cards about 1 240. A filtered category page: 1 241 + 671 + 1 240 = about 3 150 (limit 5 000).
// Variants are the API maximum of 10 per product.
export const CardSizeStockDocument = graphql(`
  query CardSizeStock($indexNames: [String!]!) {
    products(input: { indexNames: $indexNames }) {
      indexName
      variants(input: { page: 1, perPage: 10 }) {
        edges {
          node {
            id
            name
            availability {
              isAvailable
            }
          }
        }
      }
    }
  }
`);

// Picked variants of the favourites cards (photo, name, availability). Only for products with a saved variant.
// Measured with scripts/gql.py (mestsky-batoh, 3 variants, --lang en): cost 103; 10 variants about 250.
// Favourites with a pick: at most 24 products, so about 2 500 points worst case, usually well under 500.
export const FavoriteVariantsDocument = graphql(`
  query FavoriteVariants($indexNames: [String!]!) {
    products(input: { indexNames: $indexNames }) {
      indexName
      variants(input: { page: 1, perPage: 10 }) {
        edges {
          node {
            id
            name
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
