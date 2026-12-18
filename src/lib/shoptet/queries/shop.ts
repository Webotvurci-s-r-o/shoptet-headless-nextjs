import { graphql } from "../gql";

// Measured with scripts/gql.py: cost 70 (first menu level only, ~90 ms).
export const ShopHomeDocument = graphql(`
  query ShopHome {
    shop {
      title
      url
    }
    menu {
      id
      title
      url
      indexName
    }
  }
`);

// Measured with scripts/gql.py: cost about 10 (scalars only), together with Menu 540.
export const ShopLayoutDocument = graphql(`
  query ShopLayout {
    shop {
      title
      url
      contact {
        email
        phone
      }
      cookieSettings {
        showNotice
        notice
        showRejectAllButton
        consentTtlDays
      }
    }
  }
`);
