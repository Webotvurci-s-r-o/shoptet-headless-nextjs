import { graphql } from "../gql";

// Measured with scripts/gql.py: cost 70 (~110 ms). Fallback for products missing from the route index.
export const ProductRouteDocument = graphql(`
  query ProductRoute($indexName: String!) {
    product(input: { indexName: $indexName }) {
      id
      name
      indexName
      defaultCategory {
        indexName
      }
    }
  }
`);
