import { graphql } from "../gql";

// Cart fragment shared by the cart query and all cart mutations (one cart state per response).
// Measured with scripts/gql.py (one item): cost about 660 including the mutation;
// availability.stockAmount (for the "beyond stock" hint) adds 10 per cart query (262 -> 272).
export const CartFragmentDoc = graphql(`
  fragment CartFields on Cart {
    items {
      id
      amount
      variant {
        id
        name
        code
        image {
          ...ImageFields
        }
        product {
          name
          indexName
          url
        }
      }
      availability {
        type
        label
        stockAmount
      }
      price {
        perUnit {
          ...MoneyFields
        }
        total {
          ...MoneyFields
        }
        unit
      }
      discount {
        value
        descriptions
      }
      issues {
        code
        message
      }
    }
    price {
      items {
        inclVat {
          ...MoneyFields
        }
      }
      total {
        inclVat {
          ...MoneyFields
        }
        exclVat {
          ...MoneyFields
        }
      }
    }
    appliedDiscounts {
      id
      type
      name
      code
      ... on FixedDiscountCoupon {
        fixed: discount {
          ...MoneyFields
        }
      }
      ... on PercentageDiscountCoupon {
        percent: discount
      }
    }
    freeShipping {
      isFree
      remaining {
        ...MoneyFields
      }
      threshold {
        ...MoneyFields
      }
    }
    minimalOrderValue {
      isReached
      remaining {
        ...MoneyFields
      }
      threshold {
        ...MoneyFields
      }
    }
  }
`);

// Cost about 600 for a cart with one item.
export const CartDocument = graphql(`
  query CartGet($cartId: String!) {
    cart(input: { cartId: $cartId }) {
      ...CartFields
    }
  }
`);

// One-time checkout link (valid 10 min). Read only at the moment of redirect, never stored or rendered.
// `items { id }` tells an empty cart apart in the same round trip. Measured with scripts/gql.py: cost 70.
export const CartCheckoutUrlDocument = graphql(`
  query CartCheckoutUrl($cartId: String!) {
    cart(input: { cartId: $cartId }) {
      items {
        id
      }
      checkoutUrl
    }
  }
`);

// Mutations (F1-x cart task) reuse CartFields and add userErrors + warnings:
// cartProductAdd measured at cost 664 for one item.
export const CartProductAddDocument = graphql(`
  mutation CartProductAdd($cartId: String!, $variantId: ID!, $amount: Float!) {
    cartProductAdd(input: { cartId: $cartId, variantId: $variantId, amount: $amount }) {
      userErrors {
        code
        message
        field
      }
      warnings {
        code
        message
      }
      cart {
        ...CartFields
      }
    }
  }
`);

// Cart creation: only the secret id is needed (cost 70, measured with scripts/gql.py).
export const CartCreateDocument = graphql(`
  mutation CartCreate {
    cartCreate {
      userErrors {
        code
        message
        field
      }
      cart {
        id
      }
    }
  }
`);

// Change/remove/coupon mutations cost about 660 for a one-item cart (same shape as cartProductAdd).
export const CartProductChangeDocument = graphql(`
  mutation CartProductChange($cartId: String!, $itemId: ID!, $amount: Float!) {
    cartProductChange(input: { cartId: $cartId, itemId: $itemId, amount: $amount }) {
      userErrors {
        code
        message
        field
      }
      warnings {
        code
        message
      }
      cart {
        ...CartFields
      }
    }
  }
`);

export const CartProductRemoveDocument = graphql(`
  mutation CartProductRemove($cartId: String!, $itemId: ID!) {
    cartProductRemove(input: { cartId: $cartId, itemId: $itemId }) {
      userErrors {
        code
        message
        field
      }
      warnings {
        code
        message
      }
      cart {
        ...CartFields
      }
    }
  }
`);

export const CartCouponAddDocument = graphql(`
  mutation CartCouponAdd($cartId: String!, $couponCode: String!) {
    cartDiscountCouponAdd(input: { cartId: $cartId, couponCode: $couponCode }) {
      userErrors {
        code
        message
        field
      }
      warnings {
        code
        message
      }
      cart {
        ...CartFields
      }
    }
  }
`);

export const CartCouponRemoveDocument = graphql(`
  mutation CartCouponRemove($cartId: String!, $couponCode: String!) {
    cartDiscountCouponRemove(input: { cartId: $cartId, couponCode: $couponCode }) {
      userErrors {
        code
        message
        field
      }
      warnings {
        code
        message
      }
      cart {
        ...CartFields
      }
    }
  }
`);

// Cross-sell pool: cheapest in-stock products of one root department (the cart's dominant one),
// filtered for relevance and ranked in rankCrossSell (not by the API). Variant `code` ties them to the
// catalog story (department, subcategory). Measured with scripts/gql.py (perPage 20): cost 441 (was 185 for 14 products without code).
export const CartCrossSellDocument = graphql(`
  query CartCrossSell($indexName: String!) {
    filteredCategoryProducts(
      input: { indexName: $indexName, page: 1, perPage: 20, sortBy: "price", inStock: true }
    ) {
      edges {
        node {
          id
          indexName
          name
          url
          hasVariants
          isOrderable
          image {
            ...ImageFields
          }
          variants(input: { page: 1, perPage: 1 }) {
            edges {
              node {
                id
                code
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
    }
  }
`);
