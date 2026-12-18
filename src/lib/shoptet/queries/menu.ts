import { graphql } from "../gql";

// Measured with scripts/gql.py: cost 451 (+ nested imageUrl, whole layout query 540 with ShopLayout) for header with one nested level (a third level raises it to
// 6 771, so it is not requested), footer + information add about 120.
export const MenuDocument = graphql(`
  query Menu {
    header: menu {
      title
      url
      indexName
      type
      openInNewTab
      items {
        title
        url
        indexName
        type
        openInNewTab
        imageUrl
      }
    }
    footer: menu(input: { group: "footer" }) {
      title
      url
      indexName
      type
      openInNewTab
    }
    information: menu(input: { group: "information" }) {
      title
      url
      indexName
      type
      openInNewTab
    }
  }
`);
